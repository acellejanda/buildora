import { QueryTypes } from 'sequelize';
import { sequelize } from '../../models/db.js';
import { endpoint, problem, text, id, select } from '../../services/buildoraApi.js';

// Inventory tables are provisioned by scripts/inventory-schema.sql. Quantities
// are changed only by item updates and the reservation endpoints below.
const inventoryDate = () => new Intl.DateTimeFormat('en-CA', { timeZone:'Asia/Manila', year:'numeric', month:'2-digit', day:'2-digit' }).format(new Date());
export const inventory = {
  list: endpoint(async (req,res) => {
    const page=Math.max(1,Number.parseInt(req.query.page,10)||1), limit=25, offset=(page-1)*limit;
    const search=String(req.query.search||'').trim().slice(0,100);
    const where=search ? 'WHERE item_name LIKE :search OR sku LIKE :search OR category LIKE :search' : '';
    const [data,count]=await Promise.all([
      select(`SELECT i.id,i.sku,i.item_name,i.category,i.unit,i.quantity_on_hand,i.reorder_level,i.created_at,
        COALESCE(SUM(CASE WHEN r.status='Reserved' THEN r.quantity ELSE 0 END),0) AS quantity_reserved
        FROM inventory_items i LEFT JOIN inventory_reservations r ON r.item_id=i.id ${where}
        GROUP BY i.id ORDER BY i.item_name LIMIT :limit OFFSET :offset`,{search:`%${search}%`,limit,offset}),
      select(`SELECT COUNT(*) AS total FROM inventory_items ${where}`,{search:`%${search}%`})
    ]);
    res.json({success:true,data,pagination:{page,total:count[0].total,totalPages:Math.ceil(count[0].total/limit),limit}});
  }),
  save: endpoint(async(req,res)=>{
    const b=req.body||{}, sku=text(b.sku,'SKU',50,true), item_name=text(b.item_name,'Item name',150,true), category=text(b.category,'Category',100), unit=text(b.unit,'Unit',30,true);
    const onHand=Number(b.quantity_on_hand), reorder=Number(b.reorder_level);
    if(!Number.isSafeInteger(onHand)||onHand<0||!Number.isSafeInteger(reorder)||reorder<0)throw problem('Stock and reorder level must be whole numbers greater than or equal to zero.');
    await sequelize.transaction(async transaction=>{
      if(req.params.id){
        const itemId=id(req.params.id), rows=await sequelize.query('SELECT id FROM inventory_items WHERE id=:itemId FOR UPDATE',{replacements:{itemId},type:QueryTypes.SELECT,transaction});
        if(!rows.length)throw problem('Inventory item not found.',404);
        const reserved=await sequelize.query("SELECT COALESCE(SUM(quantity),0) AS total FROM inventory_reservations WHERE item_id=:itemId AND status='Reserved'",{replacements:{itemId},type:QueryTypes.SELECT,transaction});
        if(onHand<Number(reserved[0].total))throw problem('Stock cannot be lower than the quantity currently reserved.',409);
        await sequelize.query('UPDATE inventory_items SET sku=:sku,item_name=:item_name,category=:category,unit=:unit,quantity_on_hand=:onHand,reorder_level=:reorder WHERE id=:itemId',{replacements:{sku,item_name,category,unit,onHand,reorder,itemId},transaction});
      } else await sequelize.query('INSERT INTO inventory_items (sku,item_name,category,unit,quantity_on_hand,reorder_level) VALUES (:sku,:item_name,:category,:unit,:onHand,:reorder)',{replacements:{sku,item_name,category,unit,onHand,reorder},transaction});
    });
    res.status(req.params.id?200:201).json({success:true,message:'Stock item saved.'});
  }),
  reservations: endpoint(async(req,res)=>{
    const rows=await select(`SELECT r.id,r.item_id,i.item_name,i.sku,r.project_name,r.quantity,r.reserved_for,r.status,r.notes,r.created_at
      FROM inventory_reservations r JOIN inventory_items i ON i.id=r.item_id ORDER BY (r.status='Reserved') DESC,r.id DESC`);
    res.json({success:true,data:rows});
  }),
  reserve: endpoint(async(req,res)=>{
    const b=req.body||{}, itemId=id(b.item_id), quantity=Number(b.quantity), project=text(b.project_name,'Project or work area',150,true), reservedFor=text(b.reserved_for,'Reserved for',120), notes=text(b.notes,'Notes',1000);
    if(!Number.isSafeInteger(quantity)||quantity<1)throw problem('Reservation quantity must be a whole number greater than zero.');
    await sequelize.transaction(async transaction=>{
      const [item]=await sequelize.query('SELECT id,quantity_on_hand FROM inventory_items WHERE id=:itemId FOR UPDATE',{replacements:{itemId},type:QueryTypes.SELECT,transaction});
      if(!item)throw problem('Inventory item not found.',404);
      const [reserved]=await sequelize.query("SELECT COALESCE(SUM(quantity),0) AS total FROM inventory_reservations WHERE item_id=:itemId AND status='Reserved'",{replacements:{itemId},type:QueryTypes.SELECT,transaction});
      if(Number(item.quantity_on_hand)-Number(reserved.total)<quantity)throw problem('Not enough unreserved stock is available.',409);
      await sequelize.query("INSERT INTO inventory_reservations (item_id,project_name,quantity,reserved_for,status,notes,reserved_date) VALUES (:itemId,:project,:quantity,:reservedFor,'Reserved',:notes,:today)",{replacements:{itemId,project,quantity,reservedFor,notes,today:inventoryDate()},transaction});
    });
    res.status(201).json({success:true,message:'Stock reserved.'});
  }),
  release: endpoint(async(req,res)=>{
    const reservationId=id(req.params.id);
    const [affected]=await sequelize.query("UPDATE inventory_reservations SET status='Released', released_at=NOW() WHERE id=:reservationId AND status='Reserved'",{replacements:{reservationId}});
    if(!affected?.affectedRows)throw problem('Active reservation not found.',404);
    res.json({success:true,message:'Reservation released.'});
  })
};
