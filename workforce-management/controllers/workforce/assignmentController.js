import { workerPortal, supervisorApi } from '../../services/buildoraApi.js';
import Model from '../../models/workforce/WorkerAssignment.js';
import { requireAssignmentEligibility } from '../../services/assignmentEligibility.js';
import { resource, worker, date, choice, text, id, select, problem, workerNames } from '../../services/buildoraApi.js';
export const assignments = resource(Model,async(b,req,row)=>{
  const worker_id = await worker(b.worker_id,!row || row.worker_id!==Number(b.worker_id),req.workforceTransaction);
  const project_id = id(b.project_id);
  const [project] = await select('SELECT id, project_status FROM projects WHERE id=:id FOR UPDATE',{id:project_id},req.workforceTransaction);
  if(!project) throw problem('Project not found.',404);
  const assignment_status=choice(b.assignment_status,['Assigned','In Progress','Completed','Cancelled'],'assignment status');
  if(['Assigned','In Progress'].includes(assignment_status) && ['Completed','Cancelled'].includes(project.project_status)) throw problem('Cannot assign workers to a closed project.',409);
  const assignment_date=date(b.assignment_date,'assignment date'), start_date=date(b.start_date,'start date'),end_date=date(b.end_date,'end date',true);
  if(assignment_date>supervisorApi.manilaDate()) throw problem('Assignment date cannot be in the future.');
  if(end_date && end_date<start_date) throw problem('End date cannot precede start date.');
  if (['Assigned','In Progress'].includes(assignment_status)) {
    await requireAssignmentEligibility(worker_id, project_id, start_date, req.workforceTransaction);
    const overlapParams={worker:worker_id,project:project_id,start:start_date,end:end_date||'9999-12-31',...(row?{assignment:row.id}:{})};
    const [overlap]=await select(`SELECT id FROM worker_assignments WHERE worker_id=:worker AND project_id=:project
      AND assignment_status IN ('Assigned','In Progress') AND start_date<=:end
      AND (end_date IS NULL OR end_date>=:start) ${row?'AND id<>:assignment':''} LIMIT 1 FOR UPDATE`,overlapParams,req.workforceTransaction);
    if(overlap) throw problem('This worker already has an active assignment to this project during those dates.',409);
  }
  return {worker_id,project_id,assignment_date,start_date,end_date,assignment_status,notes:text(b.notes,'Notes'),...(!row?{assigned_by:req.currentUser.id}:{})};
},{enrich:async rows=>{
  const named=await workerNames(rows);
  
  const projects=await select('SELECT id,project_name FROM projects');
  return named.map(r=>({...r,project_name:projects.find(p=>p.id===r.project_id)?.project_name}));
}});

// Worker account endpoints.
export const personalAssignment = (() => {
const {select,error,today,validDate,enumFilter,pagination,sendPage,endpoint} = workerPortal;
const getAssignments = endpoint(['page','status'], async (req, res, profile) => {
  const pg = pagination(req), worker = profile.id;
  const status = req.query.status ? enumFilter(req.query.status, ['Assigned','In Progress','Completed','Cancelled']) : null;
  const replacements = { worker, status, limit: pg.limit, offset: pg.offset };
  const condition = 'wa.worker_id=:worker' + (status ? ' AND wa.assignment_status=:status' : '');
  const [rows, count] = await Promise.all([
    select(`SELECT wa.id, wa.assignment_date, wa.start_date, wa.end_date, wa.assignment_status, wa.notes,
      p.project_code, p.project_name, p.location, p.project_status FROM worker_assignments wa
      JOIN projects p ON p.id=wa.project_id WHERE ${condition} ORDER BY wa.start_date DESC,wa.id DESC LIMIT :limit OFFSET :offset`, replacements),
    select(`SELECT COUNT(*) AS total FROM worker_assignments wa WHERE ${condition}`, replacements)
  ]);
  sendPage(res, rows, count[0].total, pg);
});

const getTasks = endpoint(['page','status'], async (req, res, profile) => {
  const pg = pagination(req), worker = profile.id;
  const status = req.query.status ? enumFilter(req.query.status, ['Assigned','In Progress','Completed','Removed']) : null;
  const replacements = { worker, status, limit: pg.limit, offset: pg.offset };
  const condition = 'ta.worker_id=:worker' + (status ? ' AND ta.assignment_status=:status' : '');
  const [rows, count] = await Promise.all([
    select(`SELECT ta.id,ta.assigned_date,ta.assignment_status,ta.remarks,t.task_name,t.task_description,t.start_date,t.due_date,t.priority,t.task_status,t.progress_percentage,p.project_name,p.project_code
      FROM task_assignments ta JOIN project_tasks t ON t.id=ta.task_id JOIN projects p ON p.id=t.project_id
      WHERE ${condition} ORDER BY t.due_date ASC,ta.id DESC LIMIT :limit OFFSET :offset`, replacements),
    select(`SELECT COUNT(*) AS total FROM task_assignments ta WHERE ${condition}`, replacements)
  ]);
  sendPage(res, rows, count[0].total, pg);
});
return {getAssignments,getTasks};
})();

// Site Supervisor project endpoints.
export const siteAssignment = (() => {
const {STATUSES,failure,select,manilaDate,date,id,choice,page,text,sendPage,currentSupervisor,projectScope,workerScope,params,endpoint} = supervisorApi;
const listAssignments = endpoint(['page','project_id'],async(req,res,p)=>{
  const pg=page(req),condition=`${projectScope('wa.project_id')} AND ${workerScope('wa.worker_id',':today')} AND wa.assignment_status IN ('Assigned','In Progress') AND wa.start_date<=:today AND (wa.end_date IS NULL OR wa.end_date>=:today)`;
  const [rows,count]=await Promise.all([
    select(`SELECT wa.id,wa.start_date,wa.end_date,wa.assignment_status,wa.notes,p.project_name,p.project_code,w.worker_code,CONCAT(w.first_name,' ',w.last_name) AS worker_name FROM worker_assignments wa
      JOIN workers w ON w.id=wa.worker_id JOIN projects p ON p.id=wa.project_id WHERE ${condition} ORDER BY p.project_name,w.last_name,wa.id DESC LIMIT :limit OFFSET :offset`,{...p,...pg}),
    select(`SELECT COUNT(*) AS total FROM worker_assignments wa WHERE ${condition}`,p)
  ]);sendPage(res,rows,count[0].total,pg);
});

const listTasks = endpoint(['page','project_id'],async(req,res,p)=>{
  const pg=page(req),condition=projectScope('t.project_id');
  const [rows,count]=await Promise.all([
    select(`SELECT t.id,t.task_name,t.task_description,t.start_date,t.due_date,t.priority,t.task_status,t.progress_percentage,p.project_name FROM project_tasks t JOIN projects p ON p.id=t.project_id WHERE ${condition} ORDER BY t.due_date,t.id LIMIT :limit OFFSET :offset`,{...p,...pg}),
    select(`SELECT COUNT(*) AS total FROM project_tasks t WHERE ${condition}`,p)
  ]);sendPage(res,rows,count[0].total,pg);
});
return {listAssignments,listTasks};
})();
