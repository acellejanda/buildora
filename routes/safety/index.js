import { Router } from 'express';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { sequelize } from '../../models/db.js';
import { records } from '../../models/safety/records.js';
import { requireAuth, allowRoles } from '../../middleware/authMiddleware.js';
const router = Router();
router.get(
  "/safety",
  (req, res, next) => {

    if (!req.session?.userId) {
      return res.redirect("/login");
    }

    next();
  },
  allowRoles(
    "Safety Officer",
    "System Administrator"
  ),
  (req, res) => {
    return res.render("safety/index");
  }
);
router.use('/api/safety', requireAuth, allowRoles('System Administrator','Safety Officer'));
router.get('/api/safety/config', (req,res) => {
 req.session.safetyToken ||= randomBytes(32).toString('hex');
 res.json({records,token:req.session.safetyToken});
});
router.use('/api/safety', (req,res,next) => {
 if (req.method==='GET') return next();
 const a=Buffer.from(req.get('X-Safety-Token')||''); const b=Buffer.from(req.session.safetyToken||'');
 if (!b.length || a.length!==b.length || !timingSafeEqual(a,b)) return res.status(403).json({message:'Refresh the page and try again.'});
 next();
});
router.param('kind',(req,res,next,kind)=>{
 if (!records[kind]) return res.status(404).json({message:'Unknown record type'});
 req.record=records[kind];next();
});
router.get('/api/safety/:kind',async(req,res)=>{
 try {const [rows]=await sequelize.query(`SELECT * FROM ${req.record.table} ORDER BY id DESC LIMIT 1000`);res.json({rows});}
 catch(e){console.error(e);res.status(500).json({message:'Cannot load records. Check MySQL and database import.'});}
});
const save=async(req,res)=>{
 const r=req.record;const data={};
 try {
  if(req.params.id && !/^[1-9][0-9]*$/.test(req.params.id)) return res.status(400).json({message:'Invalid record ID'});
  for(const f of r.fields){
   let v=req.body[f.name];
   if(v===undefined || v===null || v===''){if(f.required) throw Error(f.label+' is required'); if(v!==undefined)data[f.name]=null;continue;}
   if(typeof v!=='string' && typeof v!=='number') throw Error('Invalid '+f.label);
   if(f.type==='number'){v=Number(v);if(!Number.isSafeInteger(v)||v<1)throw Error(f.label+' must be a positive integer');}
   else {v=String(v).trim(); if(f.required&&!v)throw Error(f.label+' is required');}
   if(f.max && v.length>f.max)throw Error(f.label+' is too long');
   if(f.options&&!f.options.includes(v))throw Error('Invalid '+f.label);
   if(['date','datetime-local'].includes(f.type)&&!Number.isFinite(Date.parse(v)))throw Error('Invalid '+f.label);
   if(f.type==='datetime-local')v=v.replace('T',' ');
   if(f.type==='time'&&!/^([01][0-9]|2[0-3]):[0-5][0-9](:[0-5][0-9])?$/.test(v))throw Error('Invalid time');
   data[f.name]=v;
  }
  if(data.end_time&&data.start_time&&data.end_time<=data.start_time)throw Error('End time must be after start time');
  if(req.params.id){
   const [found]=await sequelize.query(`SELECT id FROM ${r.table} WHERE id=:id`,{replacements:{id:req.params.id}});
   if(!found.length)return res.status(404).json({message:'Record no longer exists'});
   if(!Object.keys(data).length)throw Error('No fields to update');
   await sequelize.query(`UPDATE ${r.table} SET ${Object.keys(data).map(k=>k+'=:'+k).join(',')} WHERE id=:recordId`,{replacements:{...data,recordId:req.params.id}});
  }else{
   data[r.actor]=req.session.userId;
   await sequelize.query(`INSERT INTO ${r.table} (${Object.keys(data).join(',')}) VALUES (${Object.keys(data).map(k=>':'+k).join(',')})`,{replacements:data});
  }
  res.status(req.params.id?200:201).json({message:'Record saved'});
 }catch(e){console.error(e);res.status(400).json({message:e.original?'Could not save. Check linked project, worker or user IDs and required fields.':e.message});}
};
router.post('/api/safety/:kind',save);
router.put('/api/safety/:kind/:id',save);
export default router;
