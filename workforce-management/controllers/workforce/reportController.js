import { Op } from 'sequelize';
import WorkSchedule from '../../models/workforce/WorkSchedule.js';
import { workerPortal, supervisorApi } from '../../services/buildoraApi.js';
import {endpoint,select,date,problem} from '../../services/buildoraApi.js';
export const reports=endpoint(async(req,res)=>{
  const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Manila',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
  const from=date(req.query.from||today.slice(0,7)+'-01','start date');
  const to=date(req.query.to||today,'end date');
  if(from>to) throw problem('Start date cannot follow end date.');
  if(to>today) throw problem('Report end date cannot be in the future.');
  const [workforce,attendance,daily,operations]=await Promise.all([
    select('SELECT employment_type, employment_status, COUNT(*) AS total FROM workers GROUP BY employment_type, employment_status'),
    select('SELECT attendance_status, verification_status, COUNT(*) AS total, COALESCE(SUM(total_work_hours),0) AS hours FROM attendance WHERE attendance_date BETWEEN :from AND :to GROUP BY attendance_status,verification_status',{from,to}),
    select('SELECT attendance_date, COUNT(*) AS records, SUM(verification_status = \'Verified\') AS verified, COALESCE(SUM(CASE WHEN verification_status = \'Verified\' THEN total_work_hours ELSE 0 END),0) AS verified_hours FROM attendance WHERE attendance_date BETWEEN :from AND :to GROUP BY attendance_date ORDER BY attendance_date DESC',{from,to}),
    select(`SELECT (SELECT COUNT(*) FROM attendance WHERE verification_status='Pending') AS pendingAttendance, (SELECT COUNT(*) FROM work_schedules WHERE work_date=:today AND schedule_status='Scheduled') AS scheduledToday, (SELECT COUNT(*) FROM worker_assignments WHERE assignment_status IN ('Assigned','In Progress')) AS openAssignments, (SELECT COUNT(*) FROM attendance WHERE attendance_date=:today AND verification_status='Verified' AND attendance_status IN ('Present','Late','Half Day')) AS presentToday`,{today})
  ]);
  res.json({success:true,data:{from,to,today,workforce,attendance,daily,operations:operations[0],generatedAt:new Date().toISOString()}});
});

// Worker account endpoints.
export const personalReport = (() => {
const {select,error,today,validDate,enumFilter,pagination,sendPage,endpoint} = workerPortal;
const getDashboard = endpoint([], async (req, res, profile) => {
  const day = today(), month = day.slice(0, 7) + '-01', worker = profile.id;
  const [attendance, upcoming, projects, tasks, summary, upcomingSchedules, activeAssignments] = await Promise.all([
    select(`SELECT COUNT(*) AS records, COALESCE(SUM(verification_status='Verified'),0) AS verified_records,
      COALESCE(SUM(verification_status='Pending'),0) AS pending_records,
      COALESCE(SUM(verification_status='Verified' AND attendance_status IN ('Present','Late','Half Day')),0) AS attended_days,
      COALESCE(SUM(CASE WHEN verification_status='Verified' THEN total_work_hours ELSE 0 END),0) AS verified_hours
      FROM attendance WHERE worker_id=:worker AND attendance_date BETWEEN :month AND :day`, { worker, month, day }),
    WorkSchedule.count({ where: { worker_id: worker, work_date: { [Op.gte]: day }, schedule_status: 'Scheduled' } }),
    select("SELECT COUNT(DISTINCT project_id) AS total FROM worker_assignments WHERE worker_id=:worker AND assignment_status IN ('Assigned','In Progress')", { worker }),
    select("SELECT COUNT(*) AS total FROM task_assignments WHERE worker_id=:worker AND assignment_status IN ('Assigned','In Progress')", { worker }),
    select(`SELECT COUNT(*) AS submitted_records, COALESCE(SUM(accomplishment_status='Verified'),0) AS verified_records,
      COALESCE(SUM(CASE WHEN accomplishment_status='Verified' THEN work_hours ELSE 0 END),0) AS verified_hours
      FROM work_accomplishments WHERE worker_id=:worker AND accomplishment_date BETWEEN :month AND :day`, { worker, month, day }),
    WorkSchedule.findAll({ where: { worker_id: worker, work_date: { [Op.gte]: day }, schedule_status: 'Scheduled' }, order: [['work_date','ASC'],['start_time','ASC'],['id','ASC']], limit: 5, raw: true }),
    select(`SELECT wa.id, wa.start_date, wa.end_date, wa.assignment_status, p.project_code, p.project_name, p.location
      FROM worker_assignments wa JOIN projects p ON p.id=wa.project_id
      WHERE wa.worker_id=:worker AND wa.assignment_status IN ('Assigned','In Progress') ORDER BY wa.start_date DESC,wa.id DESC LIMIT 5`, { worker })
  ]);
  res.json({ success: true, data: { today: day, from: month, attendance: attendance[0], upcomingShifts: upcoming, activeProjects: Number(projects[0].total), openTasks: Number(tasks[0].total), workSummary: summary[0], upcomingSchedules, activeAssignments } });
});
return {getDashboard};
})();

// Site Supervisor project endpoints.
export const siteReport = (() => {
const {STATUSES,failure,select,manilaDate,date,id,choice,page,text,sendPage,currentSupervisor,projectScope,workerScope,params,endpoint} = supervisorApi;
const dashboard = endpoint(['project_id'], async (req, res, p) => {
  const [workers, attendance, schedules, tasks, upcoming, recentTasks] = await Promise.all([
    select(`SELECT COUNT(*) AS total FROM workers w WHERE ${workerScope('w.id', ':today')}`, p),
    select(`SELECT COUNT(*) AS records,COALESCE(SUM(attendance_status IN ('Present','Late','Half Day')),0) AS present,
      COALESCE(SUM(verification_status='Pending'),0) AS pending,COALESCE(SUM(CASE WHEN verification_status='Verified' THEN total_work_hours ELSE 0 END),0) AS verified_hours
      FROM attendance a WHERE a.attendance_date=:today AND ${workerScope('a.worker_id','a.attendance_date')}`, p),
    select(`SELECT COUNT(*) AS total FROM work_schedules s WHERE s.work_date=:today AND s.schedule_status='Scheduled' AND ${workerScope('s.worker_id','s.work_date')}`, p),
    select(`SELECT COUNT(*) AS total FROM project_tasks t WHERE t.task_status IN ('Pending','In Progress','On Hold') AND ${projectScope('t.project_id')}`, p),
    select(`SELECT s.id,s.work_date,s.start_time,s.end_time,s.shift_type,s.schedule_status,w.worker_code,CONCAT(w.first_name,' ',w.last_name) AS worker_name
      FROM work_schedules s JOIN workers w ON w.id=s.worker_id WHERE s.work_date>=:today AND s.schedule_status='Scheduled' AND ${workerScope('s.worker_id','s.work_date')} ORDER BY s.work_date,s.start_time,s.id LIMIT 5`, p),
    select(`SELECT t.id,t.task_name,t.due_date,t.task_status,t.priority,p.project_name FROM project_tasks t JOIN projects p ON p.id=t.project_id
      WHERE t.task_status IN ('Pending','In Progress','On Hold') AND ${projectScope('t.project_id')} ORDER BY t.due_date,t.id LIMIT 5`, p)
  ]);
  res.json({ success: true, data: { today:p.today, assignedWorkers:Number(workers[0].total), attendance:attendance[0], scheduledToday:Number(schedules[0].total), pendingTasks:Number(tasks[0].total), upcomingSchedules:upcoming, tasks:recentTasks } });
});

const reports = endpoint(['project_id','from','to'],async(req,res,p)=>{
  p.from=req.query.from?date(req.query.from):p.today.slice(0,7)+'-01';p.to=req.query.to?date(req.query.to):p.today;
  if(p.from>p.to)throw failure('Start date cannot follow end date.');
  if(p.to>p.today)throw failure('Report end date cannot be in the future.');
  const condition=`a.attendance_date BETWEEN :from AND :to AND ${workerScope('a.worker_id','a.attendance_date')}`;
  const [attendance,daily,progress]=await Promise.all([
    select(`SELECT a.attendance_status,a.verification_status,COUNT(*) AS records,COALESCE(SUM(a.total_work_hours),0) AS recorded_hours FROM attendance a WHERE ${condition} GROUP BY a.attendance_status,a.verification_status ORDER BY a.attendance_status,a.verification_status`,p),
    select(`SELECT a.attendance_date,COUNT(*) AS records,SUM(a.verification_status='Verified') AS verified_records,COALESCE(SUM(CASE WHEN a.verification_status='Verified' THEN a.total_work_hours ELSE 0 END),0) AS verified_hours FROM attendance a WHERE ${condition} GROUP BY a.attendance_date ORDER BY a.attendance_date DESC`,p),
    select(`SELECT p.id,p.project_name,p.project_status,
      (SELECT COUNT(DISTINCT wa.worker_id) FROM worker_assignments wa WHERE wa.project_id=p.id AND wa.assignment_status IN ('Assigned','In Progress') AND wa.start_date<=:today AND (wa.end_date IS NULL OR wa.end_date>=:today)) AS assigned_workers,
      COUNT(t.id) AS tasks,COALESCE(SUM(t.task_status='Completed'),0) AS completed_tasks,
      COALESCE(AVG(t.progress_percentage),0) AS average_task_progress FROM projects p LEFT JOIN project_tasks t ON t.project_id=p.id AND t.task_status<>'Cancelled'
      WHERE ${projectScope('p.id')} GROUP BY p.id,p.project_name,p.project_status ORDER BY p.project_name,p.id`,p)
  ]);
  res.json({success:true,data:{from:p.from,to:p.to,today:p.today,attendance,daily,progress}});
});
return {dashboard,reports};
})();
