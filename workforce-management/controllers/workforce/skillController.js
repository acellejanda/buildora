import WorkerSkill from '../../models/workforce/WorkerSkill.js';
import { workerPortal, supervisorApi } from '../../services/buildoraApi.js';
import { Op } from 'sequelize';
import Model, {Skill,Certification} from '../../models/workforce/WorkerSkill.js';
import {resource,worker,choice,text,date,id,problem,workerNames} from '../../services/buildoraApi.js';
export const skills=resource(Skill,async b=>({skill_name:text(b.skill_name,'Skill name',100,true),description:text(b.description,'Description')}),{searchFields:['skill_name']});
export const workerSkills=resource(Model,async(b,req,row)=>{
  const worker_id=await worker(b.worker_id,false,req.workforceTransaction), skill_id=id(b.skill_id);
  if(!await Skill.findByPk(skill_id)) throw problem('Skill not found.',404);
  const years_experience=Number(b.years_experience);
  if(!Number.isInteger(years_experience)||years_experience<0||years_experience>80) throw problem('Experience must be between 0 and 80 years.');
  if(await Model.findOne({transaction:req.workforceTransaction,where:{worker_id,skill_id,...(row?{id:{[Op.ne]:row.id}}:{})}})) throw problem('This worker already has this skill.',409);
  return {worker_id,skill_id,years_experience,proficiency_level:choice(b.proficiency_level,['Beginner','Intermediate','Advanced'],'proficiency')};
},{enrich:async rows=>{const named=await workerNames(rows);const catalog=await Skill.findAll({raw:true});return named.map(r=>({...r,skill_name:catalog.find(s=>s.id===r.skill_id)?.skill_name}));}});
export const certifications=resource(Certification,async(b,req)=>{
  const issue_date=date(b.issue_date,'issue date'),expiration_date=date(b.expiration_date,'expiration date',true);
  if(expiration_date && expiration_date<issue_date) throw problem('Expiration cannot precede issue date.');
  const certification_status=choice(b.certification_status,['Active','Expired','Revoked'],'certification status');
  const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Manila',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
  if(issue_date>today) throw problem('Issue date cannot be in the future.');
  if(certification_status==='Active'&&expiration_date&&expiration_date<today) throw problem('An expired qualification cannot be marked Active.');
  if(certification_status==='Expired'&&(!expiration_date||expiration_date>=today)) throw problem('Mark a qualification Expired only when its expiration date has passed.');
  return {worker_id:await worker(b.worker_id,false,req.workforceTransaction),certification_name:text(b.certification_name,'Certification name',150,true),certificate_number:text(b.certificate_number,'Certificate number',100),issuing_organization:text(b.issuing_organization,'Issuing organization',150),issue_date,expiration_date,certification_status,remarks:text(b.remarks,'Remarks')};
},{enrich:workerNames});

// Worker account endpoints.
export const personalSkill = (() => {
const {select,error,today,validDate,enumFilter,pagination,sendPage,endpoint} = workerPortal;
const getSkills = endpoint(['page'], async (req, res, profile) => {
  const pg = pagination(req), replacements = { worker: profile.id, limit: pg.limit, offset: pg.offset };
  const [rows, count] = await Promise.all([
    select(`SELECT ws.id, ws.proficiency_level, ws.years_experience, s.skill_name, s.description FROM worker_skills ws JOIN skills s ON s.id=ws.skill_id
      WHERE ws.worker_id=:worker ORDER BY s.skill_name,ws.id LIMIT :limit OFFSET :offset`, replacements),
    WorkerSkill.count({ where: { worker_id: profile.id } })
  ]);
  sendPage(res, rows, count, pg);
});

const getQualifications = endpoint(['page'], async (req, res, profile) => {
  const pg = pagination(req);
  const { rows, count } = await Certification.findAndCountAll({ where: { worker_id: profile.id }, attributes: ['id','certification_name','certificate_number','issuing_organization','issue_date','expiration_date','certification_status','remarks'], limit: pg.limit, offset: pg.offset, order: [['issue_date','DESC'],['id','DESC']] });
  sendPage(res, rows, count, pg);
});

// Notifications are a read-only activity feed from existing records. No fabricated
// notifications table, read receipts, or delivery claims are introduced.
return {getSkills,getQualifications};
})();
