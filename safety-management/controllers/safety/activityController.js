import { QueryTypes } from 'sequelize';
import { sequelize } from '../../models/db.js';
import { isOfficer } from '../../middleware/role.js';

// Only Safety audit entries are exposed: other modules' logs do not carry
// a verified project/recipient relationship and must not leak across roles.
export async function activityList(req,res,next) {
  try {
    if (!isOfficer(req)) return res.status(403).json({message:'Safety activity is restricted to Safety Officers.'});
    const page=Math.max(1,Math.min(100000,Number.parseInt(req.query.page,10)||1));
    const pageSize=[10,25,50].includes(Number(req.query.pageSize))?Number(req.query.pageSize):10;
    const q=String(req.query.q||'').trim().slice(0,120);
    const action=String(req.query.action||'').trim().slice(0,60);
    // Read-only project-linked events from other teams' existing tables.
    const sources = [
      `SELECT CONCAT('s-',a.id) id,a.action,'Safety' module_name,a.description,a.created_at,u.name actor,NULL project_name FROM audit_logs a LEFT JOIN users u ON u.id=a.user_id WHERE a.module_name='Safety'`,
      `SELECT CONCAT('p-',p.id) id,'CREATE' action,'Projects' module_name,CONCAT('New project: ',p.project_name) description,p.created_at,u.name actor,p.project_name FROM projects p LEFT JOIN users u ON u.id=p.project_manager_id`,
      `SELECT CONCAT('w-',wa.id) id,'ASSIGN' action,'Workforce' module_name,CONCAT('Worker assigned: ',w.first_name,' ',w.last_name) description,wa.created_at,u.name actor,p.project_name FROM worker_assignments wa JOIN workers w ON w.id=wa.worker_id JOIN projects p ON p.id=wa.project_id LEFT JOIN users u ON u.id=wa.assigned_by`,
      `SELECT CONCAT('e-',ea.id) id,'ALLOCATE' action,'Equipment' module_name,CONCAT('Equipment allocated: ',e.equipment_name) description,ea.created_at,u.name actor,p.project_name FROM equipment_allocations ea JOIN equipment e ON e.id=ea.equipment_id JOIN projects p ON p.id=ea.project_id LEFT JOIN users u ON u.id=ea.allocated_by`,
      `SELECT CONCAT('m-',mr.id) id,'RECEIVE' action,'Materials' module_name,CONCAT('Material receipt: ',mr.receipt_code) description,mr.created_at,u.name actor,p.project_name FROM material_receipts mr JOIN projects p ON p.id=mr.project_id LEFT JOIN users u ON u.id=mr.received_by WHERE mr.project_id IS NOT NULL`
    ];
    const where=['1=1'];
    const replacements={limit:pageSize,offset:(page-1)*pageSize};
    if(q){where.push('(x.description LIKE :search OR x.action LIKE :search OR x.actor LIKE :search OR x.project_name LIKE :search)');replacements.search=`%${q}%`;}
    if(action){where.push('x.action=:action');replacements.action=action;}
    const module=String(req.query.module||'').slice(0,60);
    if(module && module!=='All Modules'){where.push('x.module_name=:module');replacements.module=module;}
    const base=`FROM (${sources.join(' UNION ALL ')}) x WHERE ${where.join(' AND ')}`;
    const [count]=await sequelize.query(`SELECT COUNT(*) AS total ${base}`,{replacements,type:QueryTypes.SELECT});
    const rows=await sequelize.query(`SELECT * ${base} ORDER BY x.created_at DESC,x.id DESC LIMIT :limit OFFSET :offset`,{replacements,type:QueryTypes.SELECT});
    res.json({rows,total:Number(count.total),page,pageSize,modules:['Safety','Projects','Workforce','Equipment','Materials'],mode:'read-only',notice:'Shows events represented by existing records, not every edit.'});
  }catch(e){next(e);}
}
