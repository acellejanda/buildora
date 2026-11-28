import WorkSchedule from '../../models/workforce/WorkSchedule.js';
import Attendance from '../../models/workforce/Attendance.js';
import { id } from '../../services/buildoraApi.js';
import { workerPortal, supervisorApi } from '../../services/buildoraApi.js';
import { Op } from 'sequelize';
import Model from '../../models/workforce/WorkSchedule.js';
import { resource, worker, date, choice, text, problem, workerNames, endpoint, select } from '../../services/buildoraApi.js';
export const schedules = resource(Model, async (b,req,row) => {
  const worker_id = await worker(b.worker_id, !row || row.worker_id !== Number(b.worker_id), req.workforceTransaction);
  const work_date = date(b.work_date,'work date');
  const time = value => {if(!/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(value||'')) throw problem('Enter valid shift times.');return value.length===5?`${value}:00`:value;};
  const start_time = time(b.start_time), end_time = time(b.end_time);
  const shift_type = choice(b.shift_type,['Morning','Afternoon','Night'],'shift');
  if(start_time===end_time || (shift_type !== 'Night' && start_time>end_time)) throw problem('End time must follow start time; overnight shifts must use Night.');
  const schedule_status = choice(b.schedule_status,['Scheduled','Completed','Cancelled'],'schedule status');
  if(schedule_status !== 'Cancelled') {
    // The locked worker serializes conflict checks. Include adjacent days for overnight shifts.
    const day = new Date(work_date + 'T00:00:00Z');
    const adjacent = delta => new Date(+day + delta * 86400000).toISOString().slice(0,10);
    const existing = await Model.findAll({transaction:req.workforceTransaction,where:{worker_id,work_date:{[Op.between]:[adjacent(-1),adjacent(1)]},schedule_status:{[Op.ne]:'Cancelled'},...(row?{id:{[Op.ne]:row.id}}:{})}});
    const interval = (day,start,end) => {
      const a = +new Date(`${day}T${start}Z`);
      let b = +new Date(`${day}T${end}Z`);
      if(b<=a) b+=86400000;
      return [a,b];
    };
    const [a,b] = interval(work_date,start_time,end_time);
    if(existing.some(r=>{const [c,d]=interval(r.work_date,r.start_time,r.end_time);return a<d&&c<b;})) throw problem('This worker already has an overlapping shift.',409);
  }
  return {worker_id,work_date,start_time,end_time,shift_type,schedule_status,notes:text(b.notes,'Notes')};
}, {enrich:workerNames});
schedules.remove = endpoint(async (req, res) => {
  await Model.sequelize.transaction(async transaction => {
    const row = await Model.findByPk(id(req.params.id), { transaction, lock: transaction.LOCK.UPDATE });
    if (!row) throw problem('Schedule not found.', 404);
    if (await Attendance.findOne({ where: { schedule_id: row.id }, transaction })) {
      throw problem('This schedule has attendance records and cannot be deleted.', 409);
    }
    await row.destroy({ transaction });
  });
  res.json({ success: true, message: 'Schedule deleted.' });
});

// Worker account endpoints.
export const personalSchedule = (() => {
const {select,error,today,validDate,enumFilter,pagination,sendPage,endpoint} = workerPortal;
const getSchedules = endpoint(['page','date','status'], async (req, res, profile) => {
  const pg = pagination(req), where = { worker_id: profile.id };
  if (req.query.date) where.work_date = validDate(req.query.date);
  if (req.query.status) where.schedule_status = enumFilter(req.query.status, ['Scheduled','Completed','Cancelled']);
  const { rows, count } = await WorkSchedule.findAndCountAll({ where, limit: pg.limit, offset: pg.offset, order: [['work_date','DESC'],['start_time','ASC'],['id','DESC']], attributes: ['id','work_date','start_time','end_time','shift_type','schedule_status','notes'] });
  sendPage(res, rows, count, pg);
});
return {getSchedules};
})();

// Site Supervisor project endpoints.
export const siteSchedule = (() => {
const {STATUSES,failure,select,manilaDate,date,id,choice,page,text,sendPage,currentSupervisor,projectScope,workerScope,params,endpoint} = supervisorApi;
const listSchedules = endpoint(['page','project_id','date','status'],async(req,res,p)=>{
  const pg=page(req);let condition=workerScope('s.worker_id','s.work_date');
  if(req.query.date){p.day=date(req.query.date);condition+=' AND s.work_date=:day';}
  if(req.query.status){p.status=choice(req.query.status,['Scheduled','Completed','Cancelled']);condition+=' AND s.schedule_status=:status';}
  const [rows,count]=await Promise.all([
    select(`SELECT s.id,s.work_date,s.start_time,s.end_time,s.shift_type,s.schedule_status,s.notes,w.worker_code,CONCAT(w.first_name,' ',w.last_name) AS worker_name
      FROM work_schedules s JOIN workers w ON w.id=s.worker_id WHERE ${condition} ORDER BY s.work_date DESC,s.start_time,s.id DESC LIMIT :limit OFFSET :offset`,{...p,...pg}),
    select(`SELECT COUNT(*) AS total FROM work_schedules s WHERE ${condition}`,p)
  ]);sendPage(res,rows,count[0].total,pg);
});
return {listSchedules};
})();

// Assignment dates are suggestions; the HR manager can still choose another work date.
export const scheduleAssignments = endpoint(async(req,res)=>{
 const workerId=await worker(req.params.id,true);
 const data=await select(`SELECT wa.id,wa.project_id,p.project_name,wa.start_date,wa.end_date
 FROM worker_assignments wa JOIN projects p ON p.id=wa.project_id
 WHERE wa.worker_id=:worker AND wa.assignment_status IN ('Assigned','In Progress')
 AND (wa.end_date IS NULL OR wa.end_date>=:today) AND p.project_status NOT IN ('Completed','Cancelled')
 ORDER BY wa.start_date ASC,wa.id ASC`,{worker:workerId,today:supervisorApi.manilaDate()});
 res.json({success:true,data});
});
