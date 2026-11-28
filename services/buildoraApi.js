import { Op, QueryTypes } from 'sequelize';
import { sequelize } from '../models/db.js';
import Worker from '../models/workforce/Worker.js';
export const problem = (message, status = 400) => Object.assign(new Error(message), { status });
export function date(value, label, optional = false) {
  if (!value && optional) return null;
  const parsed = new Date(`${value}T00:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || '') || Number.isNaN(+parsed) || parsed.toISOString().slice(0,10) !== value) throw problem(`Valid ${label} is required.`);
  return value;
}
export function text(value, label, max = 5000, required = false) {
  const result = String(value ?? '').trim();
  if ((required && !result) || result.length > max) throw problem(`${label} ${required ? 'is required and ' : ''}must not exceed ${max} characters.`);
  return result || null;
}
export function choice(value, values, label) {
  if (!values.includes(value)) throw problem(`Invalid ${label}.`);
  return value;
}
export function id(value) {
  const n = Number(value);
  if (!Number.isSafeInteger(n) || n < 1) throw problem('Invalid record ID.');
  return n;
}
export const select = (sql, replacements = {}, transaction) => sequelize.query(sql, { replacements, type: QueryTypes.SELECT, transaction });
export function endpoint(fn) {
  return async (req,res) => {
    try { await fn(req,res); } catch(e) {
      const status = e.status || (/UniqueConstraint|ForeignKeyConstraint/.test(e.name) ? 409 : 500);
      if (status === 500) console.error('[WORKFORCE]',e);
      res.status(status).json({success:false,message: status === 500 ? 'Unable to process workforce records.' : e.status ? e.message : 'Record conflicts with existing or linked records.'});
    }
  };
}
export async function worker(value, active = false, transaction) {
  const row = await Worker.findByPk(id(value), { transaction, ...(transaction ? { lock: transaction.LOCK.UPDATE } : {}) });
  if (!row) throw problem('Worker not found.',404);
  if (active && row.employment_status !== 'Active') throw problem('Choose an active worker.',409);
  return row.id;
}
export function resource(Model, validate, {searchFields = [], enrich = async rows => rows} = {}) {
  return {
    list: endpoint(async (req,res) => {
      const page = Math.max(1, Math.min(100000, Number.parseInt(req.query.page,10) || 1));
      const where = {};
      if(req.query.worker_id) where.worker_id = id(req.query.worker_id);
      if(req.query.date && Model.rawAttributes.work_date) where.work_date = date(req.query.date,'date');
      const search = String(req.query.search || '').trim().slice(0,100);
      if(search && searchFields.length) where[Op.or] = searchFields.map(key=>({[key]:{[Op.like]:`%${search}%`}}));
      const {rows,count} = await Model.findAndCountAll({where,limit:15,offset:(page-1)*15,order:[['id','DESC']]});
      res.json({success:true,data:await enrich(rows.map(r=>r.toJSON())),pagination:{page,total:count,totalPages:Math.ceil(count/15),limit:15}});
    }),
    save: endpoint(async (req,res) => {
      const saved = await sequelize.transaction(async transaction => {
        req.workforceTransaction = transaction;
        const row = req.params.id ? await Model.findByPk(id(req.params.id), { transaction, lock: transaction.LOCK.UPDATE }) : null;
        if(req.params.id && !row) throw problem('Record not found.',404);
        const data = await validate(req.body || {},req,row);
        return row ? row.update(data, { transaction }) : Model.create(data, { transaction });
      });
      res.status(req.params.id?200:201).json({success:true,message:'Record saved successfully.',data:saved});
    }),
    remove: endpoint(async(req,res)=>{
      const row = await Model.findByPk(id(req.params.id));
      if(!row) throw problem('Record not found.',404);
      await row.destroy();
      res.json({success:true,message:'Record removed.'});
    })
  };
}
export async function workerNames(rows) {
  if(!rows.length) return rows;
  const workers = await Worker.findAll({where:{id:{[Op.in]:[...new Set(rows.map(r=>r.worker_id))]}},raw:true});
  return rows.map(r=>{const w=workers.find(w=>w.id===r.worker_id);return {...r,worker_name:w?`${w.first_name} ${w.last_name}`:'Unknown worker',worker_code:w?.worker_code};});
}
export const lookups = endpoint(async(req,res)=>{
  const [workers,projects,skills] = await Promise.all([
    Worker.findAll({attributes:['id','worker_code','first_name','last_name','employment_status'],order:[['last_name','ASC']],raw:true}),
    select('SELECT id, project_code, project_name, project_status FROM projects ORDER BY project_name'),
    select('SELECT id, skill_name FROM skills ORDER BY skill_name')
  ]);
  res.json({success:true,data:{workers,projects,skills}});
});

// Shared account-scoped validation for Worker endpoints.
export const workerPortal = (() => {
const select = (sql, replacements) => sequelize.query(sql, { type: QueryTypes.SELECT, replacements });
const error = (message, status = 400, code = 'INVALID_REQUEST') => Object.assign(new Error(message), { status, code });
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const validDate = value => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) throw error('Enter a valid date in YYYY-MM-DD format.');
  const parsed = new Date(value + 'T00:00:00Z');
  if (Number.isNaN(+parsed) || parsed.toISOString().slice(0, 10) !== value) throw error('Invalid calendar date.');
  return value;
};
const enumFilter = (value, values) => {
  if (typeof value !== 'string' || !values.includes(value)) throw error('Invalid status filter.');
  return value;
};
const pagination = req => {
  const value = req.query.page ?? '1';
  if (typeof value !== 'string' || !/^[1-9]\d*$/.test(value) || Number(value) > 100000) throw error('Page must be an integer between 1 and 100000.');
  const page = Number(value), limit = 15;
  return { page, limit, offset: (page - 1) * limit };
};
const sendPage = (res, data, total, { page, limit }) => res.json({ success: true, data, pagination: { page, limit, total: Number(total), totalPages: Math.ceil(Number(total) / limit) } });
const PROFILE_FIELDS = ['id', 'worker_code', 'first_name', 'middle_name', 'last_name', 'contact_number', 'address', 'date_of_birth', 'employment_type', 'hire_date', 'employment_status'];

// This namespace is read-only and never accepts a worker or account ID from the client.
const requireWorker = (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  if (!req.currentUser) return res.status(401).json({ success: false, code: 'UNAUTHENTICATED', message: 'Sign in to view your workforce records.' });
  if (!req.currentUser.roles.includes('Worker')) return res.status(403).json({ success: false, code: 'FORBIDDEN', message: 'Worker access is required.' });
  if (req.method !== 'GET') return res.status(405).set('Allow', 'GET').json({ success: false, code: 'READ_ONLY', message: 'Personal workforce records are read-only. Contact HR for corrections.' });
  next();
};
const endpoint = (allowedQuery, handler, requireProfile = true) => async (req, res) => {
  try {
    for (const key of Object.keys(req.query)) if (!allowedQuery.includes(key)) throw error('Unsupported filter. Personal records are selected from your signed-in account.');
    const profile = await Worker.findOne({ where: { user_id: req.currentUser.id }, attributes: PROFILE_FIELDS, raw: true });
    if (!profile && requireProfile) throw error('Your account is not linked to a worker profile. Ask HR to link your account before personal records can be displayed.', 409, 'PROFILE_NOT_LINKED');
    await handler(req, res, profile);
  } catch (e) {
    if (!e.status) console.error('[WORKER PORTAL]', e);
    res.status(e.status || 500).json({ success: false, code: e.code || 'SERVER_ERROR', message: e.status ? e.message : 'Unable to load your workforce records. Please try again.' });
  }
};


return {select,error,today,validDate,enumFilter,pagination,sendPage,endpoint,requireWorker};
})();

// Shared project/date authorization for Site Supervisor endpoints.
export const supervisorApi = (() => {
const STATUSES = ['Present', 'Absent', 'Late', 'Half Day', 'On Leave'];
const failure = (message, status = 400, code = 'INVALID_REQUEST') => Object.assign(new Error(message), { status, code });
const select = (sql, replacements, transaction) => sequelize.query(sql, { type: QueryTypes.SELECT, replacements, transaction });
const manilaDate = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
function date(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) throw failure('Enter a date in YYYY-MM-DD format.');
  const parsed = new Date(value + 'T00:00:00Z');
  if (value < '1000-01-01' || Number.isNaN(+parsed) || parsed.toISOString().slice(0, 10) !== value) throw failure('Invalid calendar date.');
  return value;
}
function id(value) {
  if (!['string', 'number'].includes(typeof value) || !/^[1-9]\d*$/.test(String(value)) || !Number.isSafeInteger(Number(value))) throw failure('Invalid record ID.');
  return Number(value);
}
function choice(value, values) {
  if (typeof value !== 'string' || !values.includes(value)) throw failure('Invalid status filter.');
  return value;
}
function page(req) {
  const current = req.query.page === undefined ? 1 : id(req.query.page);
  if (current > 100000) throw failure('Page must not exceed 100000.');
  return { page: current, limit: 15, offset: (current - 1) * 15 };
}
function text(value, max = 100) {
  if (value === undefined || value === '') return '';
  if (typeof value !== 'string' || value.length > max) throw failure(`Text must not exceed ${max} characters.`);
  return value.trim();
}
const sendPage = (res, data, total, pg) => res.json({ success: true, data, pagination: { page: pg.page, limit: pg.limit, total: Number(total), totalPages: Math.ceil(Number(total) / pg.limit) } });
// A current, active supervisor link is always required. Dated worker records
// additionally have to fall inside both assignment periods. EXISTS avoids
// duplicating a worker's daily attendance across multiple project assignments.
const currentSupervisor = alias => `${alias}.supervisor_id=:supervisor AND ${alias}.assignment_status='Active' AND ${alias}.assigned_date<=:today AND (${alias}.end_date IS NULL OR ${alias}.end_date>=:today)`;
const projectScope = project => `EXISTS (SELECT 1 FROM project_supervisors ps WHERE ps.project_id=${project} AND ${currentSupervisor('ps')}) AND (:project IS NULL OR ${project}=:project)`;
const workerScope = (worker, day, openOnly = false) => `EXISTS (
  SELECT 1 FROM worker_assignments wa JOIN project_supervisors ps ON ps.project_id=wa.project_id
  WHERE wa.worker_id=${worker} AND ${currentSupervisor('ps')}
  AND wa.assignment_status IN ('Assigned','In Progress')
  AND wa.start_date<=${day} AND (wa.end_date IS NULL OR wa.end_date>=${day})
  AND ps.assigned_date<=${day} AND (ps.end_date IS NULL OR ps.end_date>=${day})
  AND (:project IS NULL OR wa.project_id=:project)
  ${openOnly ? "AND EXISTS (SELECT 1 FROM projects allowed_project WHERE allowed_project.id=wa.project_id AND allowed_project.project_status NOT IN ('Completed','Cancelled'))" : ""})`;
const params = req => ({ supervisor: req.currentUser.id, today: manilaDate(), project: req.query.project_id ? id(req.query.project_id) : null });
async function projectsFor(req, transaction) {
  const replacements = params(req);
  return select(`SELECT DISTINCT p.id,p.project_code,p.project_name,p.location,p.project_status
    FROM projects p JOIN project_supervisors ps ON ps.project_id=p.id WHERE ${currentSupervisor('ps')} ORDER BY p.project_name,p.id`, replacements, transaction);
}
const requireSupervisor = (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  if (!req.currentUser) return res.status(401).json({ success: false, code: 'UNAUTHENTICATED', message: 'Sign in to access your site workforce.' });
  if (!req.currentUser.roles.includes('Site Supervisor')) return res.status(403).json({ success: false, code: 'FORBIDDEN', message: 'Site Supervisor access is required.' });
  next();
};
function endpoint(allowed, handler, requireProjects = true) {
  return async (req, res) => {
    try {
      for (const key of Object.keys(req.query)) if (!allowed.includes(key)) throw failure('Unsupported filter. Site access is selected from your signed-in account.');
      const projects = await projectsFor(req);
      const p = params(req);
      if (p.project && !projects.some(project => project.id === p.project)) throw failure('This project is outside your current supervisor assignments.', 403, 'OUTSIDE_ASSIGNMENT');
      if (requireProjects && !projects.length) throw failure('No active project is linked to your supervisor account. Ask your project manager to assign you before site records can be accessed.', 409, 'PROJECT_NOT_ASSIGNED');
      await handler(req, res, p, projects);
    } catch (e) {
      if (!e.status && e.name !== 'SequelizeUniqueConstraintError') console.error('[SITE SUPERVISOR]', e);
      const duplicate = e.name === 'SequelizeUniqueConstraintError';
      res.status(e.status || (duplicate ? 409 : 500)).json({ success: false, code: e.code || (duplicate ? 'DUPLICATE_ATTENDANCE' : 'SERVER_ERROR'), message: e.status ? e.message : duplicate ? 'Attendance already exists for this worker and date.' : 'Unable to process site workforce records. Please try again.' });
    }
  };
}

return {STATUSES,failure,select,manilaDate,date,id,choice,page,text,sendPage,currentSupervisor,projectScope,workerScope,params,endpoint,requireSupervisor};
})();
