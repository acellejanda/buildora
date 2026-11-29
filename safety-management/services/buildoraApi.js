import { QueryTypes } from 'sequelize';
import { sequelize } from '../models/db.js';
import { canReport, isOfficer, isSupervisor, isWorker } from '../middleware/role.js';

const f = (name, label, type = 'text', required = false, options = null, max = null) => ({ name, label, type, required, ...(options ? { options } : {}), ...(max ? { max } : {}) });
const risk = ['Low', 'Medium', 'High', 'Critical'];
export const kinds = {
  incidents: {
    title: 'Safety incidents', table: 'safety_incidents', actor: 'reported_by', projectColumn: 'project_id',
    fields: [f('project_id','Project','project',true),f('incident_title','Incident title','text',true,null,150),
      f('incident_description','Description','textarea',true),f('incident_type','Incident type','select',false,['Injury','Near Miss','Equipment Accident','Property Damage','Other']),
      f('severity_level','Severity','select',false,risk),f('incident_date','Incident date','datetime-local',true),
      f('incident_location','Location','text',false,null,255),f('incident_status','Status','select',false,['Reported','Under Investigation','Resolved','Closed']),
      f('investigated_by','Investigated by','user'),f('immediate_action','Immediate action','textarea'),
      f('investigation_findings','Investigation findings','textarea'),f('preventive_measures','Preventive measures','textarea')]
  },
  inspections: {
    title: 'Site inspections', table: 'safety_inspections', actor: 'inspected_by', projectColumn: 'project_id',
    fields: [f('project_id','Project','project',true),f('inspection_date','Inspection date','date',true),
      f('inspection_type','Inspection type','text',true,null,100),f('findings','Findings','textarea'),
      f('recommendations','Recommendations','textarea'),f('inspection_status','Status','select',false,['Pending','Passed','Failed','Needs Improvement'])]
  },
  hazards: {
    title: 'Hazard reports', table: 'hazard_reports', actor: 'reported_by', projectColumn: 'project_id',
    fields: [f('project_id','Project','project',true),f('hazard_title','Hazard title','text',true,null,150),
      f('hazard_description','Description','textarea',true),f('location','Location','text',false,null,255),
      f('severity_level','Severity','select',false,risk),f('hazard_status','Status','select',false,['Reported','Under Review','In Progress','Resolved','Closed']),
      f('assigned_to','Assigned to','user'),f('corrective_action','Corrective action','textarea')]
  },
  actions: {
    title: 'Corrective actions', table: 'corrective_actions', actor: 'created_by',
    fields: [f('hazard_id','Related hazard ID','positive-int'),f('incident_id','Related incident ID','positive-int'),
      f('inspection_id','Related inspection ID','positive-int'),f('assigned_to','Assigned to','user',true),
      f('action_title','Action title','text',true,null,150),f('action_description','Description','textarea',true),
      f('priority_level','Priority','select',false,risk),f('due_date','Due date','date'),
      f('action_status','Status','select',false,['Pending','In Progress','Completed','Cancelled']),
      f('completion_date','Completion date','date'),f('resolution_notes','Resolution notes','textarea')]
  },
  trainings: {
    title: 'Safety training', table: 'safety_trainings', actor: 'conducted_by', projectColumn: 'project_id',
    fields: [f('project_id','Project','project'),f('training_title','Training title','text',true,null,150),
      f('training_description','Description','textarea'),f('training_type','Training type','select',false,['Safety Orientation','Toolbox Meeting','Fire Safety','First Aid','Equipment Safety','Other']),
      f('training_date','Training date','date',true),f('start_time','Start time','time',true),f('end_time','End time','time',true),
      f('training_location','Location','text',false,null,255),f('training_status','Status','select',false,['Scheduled','Ongoing','Completed','Cancelled']),
      f('remarks','Remarks','textarea')]
  },
  ppe: {
    title: 'PPE issuance', table: 'ppe_issuances', actor: 'issued_by', workerColumn: 'worker_id',
    fields: [f('worker_id','Worker','worker',true),f('ppe_name','PPE item','text',true,null,150),
      f('quantity','Quantity','positive-int',true),f('issue_date','Issue date','date',true),f('return_date','Return date','date'),
      f('ppe_condition','Condition','select',false,['New','Good','Damaged','Lost']),
      f('issuance_status','Status','select',false,['Issued','Returned','Replaced','Lost']),f('remarks','Remarks','textarea')]
  },
  certifications: {
    title: 'Worker certifications', table: 'worker_certifications', workerColumn: 'worker_id',
    fields: [f('worker_id','Worker','worker',true),f('certification_name','Certificate','text',true,null,150),
      f('certificate_number','Certificate number','text',false,null,100),f('issuing_organization','Issued by','text',false,null,150),
      f('issue_date','Issue date','date',true),f('expiration_date','Expiry date','date'),
      f('certification_status','Status','select',false,['Active','Expired','Revoked']),f('certificate_file','File reference','text',false,null,255),
      f('remarks','Remarks','textarea')]
  }
};

export function allowedKinds(req) {
  if (isOfficer(req)) return Object.keys(kinds);
  if (isSupervisor(req)) return Object.keys(kinds);
  if (isWorker(req)) return ['incidents', 'hazards', 'actions', 'trainings', 'ppe', 'certifications'];
  return [];
}
export function canCreate(req, kind) { return isOfficer(req) || (['incidents','hazards'].includes(kind) && canReport(req)); }
export function canManage(req) { return isOfficer(req); }
function known(req, kind) {
  if (!kinds[kind] || !allowedKinds(req).includes(kind)) {
    const e = new Error('This safety section is unavailable for your role.'); e.status = 403; throw e;
  }
  return kinds[kind];
}

// All table names, column names, and SQL fragments below are code-owned allowlists.
export function scope(req, kind) {
  const uid = req.identity.id;
  const refs = { uid };
  if (isOfficer(req)) return { clause: '1=1', refs };
  if (isSupervisor(req)) {
    const sites = '(SELECT ps.project_id FROM project_supervisors ps WHERE ps.supervisor_id=:uid AND ps.assignment_status=\'Active\')';
    const workerIds = `(SELECT wa.worker_id FROM worker_assignments wa WHERE wa.project_id IN ${sites} AND wa.assignment_status IN ('Assigned','In Progress'))`;
    if (['incidents','hazards','inspections','trainings'].includes(kind)) return { clause: `(t.project_id IN ${sites}${['incidents','hazards'].includes(kind) ? ' OR t.reported_by=:uid' : ''})`, refs };
    if (['ppe','certifications'].includes(kind)) return { clause: `t.worker_id IN ${workerIds}`, refs };
    if (kind === 'actions') return { clause: `(t.assigned_to=:uid OR t.hazard_id IN (SELECT h.id FROM hazard_reports h WHERE h.project_id IN ${sites}) OR t.incident_id IN (SELECT i.id FROM safety_incidents i WHERE i.project_id IN ${sites}) OR t.inspection_id IN (SELECT i.id FROM safety_inspections i WHERE i.project_id IN ${sites}))`, refs };
  }
  if (isWorker(req)) {
    if (['incidents','hazards'].includes(kind)) return { clause: 't.reported_by=:uid', refs };
    if (kind==='actions') return { clause: 't.assigned_to=:uid', refs };
    if (['ppe','certifications'].includes(kind)) return { clause: 't.worker_id IN (SELECT w.id FROM workers w WHERE w.user_id=:uid)', refs };
    if (kind==='trainings') return { clause: 't.id IN (SELECT ta.training_id FROM training_attendance ta INNER JOIN workers w ON w.id=ta.worker_id WHERE w.user_id=:uid)', refs };
  }
  return { clause: '1=0', refs };
}

function activeWhere(req, kind, archived = false) {
  const sc = scope(req, kind);
  return { clause: `${sc.clause} AND ${archived ? 'EXISTS' : 'NOT EXISTS'} (SELECT 1 FROM safety_archives ar WHERE ar.record_type=:kind AND ar.record_id=t.id)`, refs: { ...sc.refs, kind } };
}
export async function list(req, kind, { page = 1, pageSize = 12, archived = false, maxRows = null } = {}) {
  const d = known(req, kind);
  const filt = activeWhere(req, kind, archived);
  const safePage = Math.max(1, Math.min(99999, Number.parseInt(page, 10) || 1));
  const safeSize = maxRows ?? Math.max(5, Math.min(50, Number.parseInt(pageSize, 10) || 12));
  const count = await sequelize.query(`SELECT COUNT(*) AS total FROM ${d.table} t WHERE ${filt.clause}`, { replacements: filt.refs, type: QueryTypes.SELECT });
  const rows = await sequelize.query(`SELECT t.* FROM ${d.table} t WHERE ${filt.clause} ORDER BY t.id DESC LIMIT :lim OFFSET :offset`, {
    replacements: { ...filt.refs, lim: safeSize, offset: maxRows ? 0 : (safePage - 1) * safeSize }, type: QueryTypes.SELECT
  });
  return { rows, total: Number(count[0].total), page: safePage, pageSize: safeSize };
}

export async function getOne(req, kind, id, archived = false) {
  const d = known(req, kind);
  const filt = activeWhere(req, kind, archived);
  const rows = await sequelize.query(`SELECT t.* FROM ${d.table} t WHERE t.id=:id AND ${filt.clause} LIMIT 1`, {
    replacements: { ...filt.refs, id }, type: QueryTypes.SELECT
  });
  return rows[0] || null;
}

async function validProjectForReporter(req, projectId) {
  const sql = isSupervisor(req) ? 'SELECT 1 FROM project_supervisors WHERE project_id=:projectId AND supervisor_id=:uid AND assignment_status=\'Active\' LIMIT 1' :
    `SELECT 1 FROM worker_assignments wa INNER JOIN workers w ON w.id=wa.worker_id
     WHERE wa.project_id=:projectId AND w.user_id=:uid AND wa.assignment_status IN ('Assigned','In Progress') LIMIT 1`;
  const r = await sequelize.query(sql, { replacements: { uid: req.identity.id, projectId }, type: QueryTypes.SELECT });
  return r.length > 0;
}

function strictDate(str) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(str)) return false;
  const value = new Date(str + 'T00:00:00.000Z');
  return !Number.isNaN(value.valueOf()) && value.toISOString().slice(0,10) === str;
}

function sanitize(d, body, { partial = false, reporter = false } = {}) {
  if (!body || Array.isArray(body) || typeof body !== 'object') throw Object.assign(new Error('Invalid form data.'), { status:400 });
  const valid = d.fields.filter(x => !reporter || !['incident_status','hazard_status','investigated_by','assigned_to','immediate_action','investigation_findings','preventive_measures','corrective_action'].includes(x.name));
  const allowed = new Set(valid.map(x => x.name));
  if (Object.keys(body).some(k => !allowed.has(k))) throw Object.assign(new Error('Some fields are not permitted for your role.'), { status:403 });
  const data = {};
  for (const field of valid) {
    let raw = body[field.name];
    if (raw === undefined) {
      if (!partial && field.required) throw Object.assign(new Error(`${field.label} is required.`), { status:400 });
      continue;
    }
    if (raw === null || raw === '') {
      if (field.required) throw Object.assign(new Error(`${field.label} is required.`), { status:400 });
      data[field.name] = null; continue;
    }
    if (typeof raw !== 'string' && typeof raw !== 'number') throw Object.assign(new Error(`Invalid ${field.label}.`), { status:400 });
    raw = String(raw).trim();
    if (field.required && !raw) throw Object.assign(new Error(`${field.label} is required.`), { status:400 });
    if (['positive-int','project','worker','user'].includes(field.type)) {
      if (!/^[1-9]\d*$/.test(raw) || !Number.isSafeInteger(Number(raw))) throw Object.assign(new Error(`${field.label} must be a positive ID.`), { status:400 });
      data[field.name] = Number(raw);
    } else if (field.type === 'select') {
      if (!field.options.includes(raw)) throw Object.assign(new Error(`Invalid ${field.label}.`), { status:400 });
      data[field.name] = raw;
    } else if (field.type === 'date') {
      if (!strictDate(raw)) throw Object.assign(new Error(`Invalid ${field.label}.`), { status:400 });
      data[field.name] = raw;
    } else if (field.type === 'datetime-local') {
      if (!/^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d$/.test(raw) || !strictDate(raw.slice(0,10))) throw Object.assign(new Error(`Invalid ${field.label}.`), { status:400 });
      data[field.name] = raw.replace('T', ' ') + ':00';
    } else if (field.type === 'time') {
      if (!/^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(raw)) throw Object.assign(new Error(`Invalid ${field.label}.`), { status:400 });
      data[field.name] = raw;
    } else {
      if (field.max && raw.length > field.max) throw Object.assign(new Error(`${field.label} must be ${field.max} characters or fewer.`), { status:400 });
      if (raw.length > 10000) throw Object.assign(new Error(`${field.label} is too long.`), { status:400 });
      data[field.name] = raw;
    }
  }
  if ('start_time' in data && 'end_time' in data && data.start_time >= data.end_time) throw Object.assign(new Error('End time must be after start time.'), { status:400 });
  if (data.due_date && data.completion_date && data.completion_date < data.due_date) { /* Early completion is valid. */ }
  return data;
}

export async function audit(req, action, kind, id, detail = '', transaction = undefined) {
  await sequelize.query(`INSERT INTO audit_logs (user_id, action, module_name, record_id, description, ip_address)
    VALUES (:uid,:action,'Safety',:id,:detail,:ip)`, {
    replacements: { uid: req.identity.id, action, id, detail: `${kind}: ${detail}`.slice(0,1500), ip: req.ip?.slice(0,45) || null }, transaction
  });
}

export async function save(req, kind, body, id = null) {
  const d = known(req, kind);
  if (!canCreate(req, kind)) throw Object.assign(new Error('You cannot create this type of record.'), { status:403 });
  const reporter = !isOfficer(req);
  let prior = null;
  if (id != null) {
    prior = await getOne(req, kind, id);
    if (!prior) throw Object.assign(new Error('Record not found.'), { status:404 });
    if (reporter && (prior[d.actor] !== req.identity.id || (kind==='incidents' && prior.incident_status !== 'Reported') || (kind==='hazards' && prior.hazard_status !== 'Reported'))) {
      throw Object.assign(new Error('Only your own newly reported item can be edited.'), { status:403 });
    }
  }
  const data = sanitize(d, body, { partial: id != null, reporter });
  if (reporter && (data.project_id || (!id && d.projectColumn))) {
    const pid = data.project_id || prior?.project_id;
    if (!pid || !(await validProjectForReporter(req, pid))) throw Object.assign(new Error('Choose a project assigned to your account.'), { status:403 });
  }
  if (reporter && id && prior?.project_id && data.project_id && prior.project_id !== data.project_id) throw Object.assign(new Error('You cannot move reports between projects.'), { status:403 });
  const combined = { ...(prior || {}), ...data };
  if (kind==='trainings' && combined.start_time && combined.end_time && combined.start_time >= combined.end_time)
    throw Object.assign(new Error('Training end time must be after start time.'), { status:400 });
  if (kind==='ppe' && combined.issue_date && combined.return_date && combined.return_date < combined.issue_date)
    throw Object.assign(new Error('PPE return date cannot be before issue date.'), { status:400 });
  if (kind==='certifications' && combined.issue_date && combined.expiration_date && combined.expiration_date < combined.issue_date)
    throw Object.assign(new Error('Certification expiry date cannot be before issue date.'), { status:400 });
  if (!id && d.actor) data[d.actor] = req.identity.id;
  if (!Object.keys(data).length) throw Object.assign(new Error('No changes to save.'), { status:400 });
  const transaction = await sequelize.transaction();
  try {
    let savedId = id;
    if (id) {
      await sequelize.query(`UPDATE ${d.table} SET ${Object.keys(data).map(k=>`\`${k}\`= :${k}`).join(', ')} WHERE id=:record_id`, {
        replacements: { ...data, record_id:id }, transaction
      });
    } else {
      const [result] = await sequelize.query(`INSERT INTO ${d.table} (${Object.keys(data).map(k=>`\`${k}\``).join(',')}) VALUES (${Object.keys(data).map(k=>`:${k}`).join(',')})`, { replacements: data, transaction });
      savedId = typeof result === 'number' ? result : (result?.insertId || result);
    }
    await audit(req, id ? 'UPDATE' : 'CREATE', kind, Number(savedId) || id, '', transaction);
    await transaction.commit();
    return { id: savedId, message: id ? 'Record updated.' : 'Record created.' };
  } catch (e) { await transaction.rollback(); throw e; }
}

export async function archive(req, kind, id) {
  known(req, kind);
  if (!canManage(req)) throw Object.assign(new Error('Only the Safety Officer can archive records.'), { status:403 });
  const r = await getOne(req, kind, id);
  if (!r) throw Object.assign(new Error('Record not found or already archived.'), { status:404 });
  const transaction = await sequelize.transaction();
  try {
    await sequelize.query('INSERT INTO safety_archives(record_type,record_id,archived_by) VALUES (:kind,:id,:uid)', { replacements:{kind,id,uid:req.identity.id},transaction });
    await audit(req, 'ARCHIVE', kind, id, '', transaction);
    await transaction.commit();
  } catch (e) { await transaction.rollback(); throw e; }
}
export async function restore(req, kind, id) {
  known(req, kind);
  if (!canManage(req)) throw Object.assign(new Error('Not allowed.'), { status:403 });
  const r = await getOne(req, kind, id, true);
  if (!r) throw Object.assign(new Error('Archived record not found.'), { status:404 });
  const transaction = await sequelize.transaction();
  try {
    await sequelize.query('DELETE FROM safety_archives WHERE record_type=:kind AND record_id=:id', { replacements:{kind,id},transaction });
    await audit(req, 'RESTORE', kind, id, '', transaction);
    await transaction.commit();
  } catch (e) { await transaction.rollback(); throw e; }
}
export async function purge(req, kind, id) {
  const d = known(req, kind);
  if (!canManage(req)) throw Object.assign(new Error('Not allowed.'), { status:403 });
  const r = await getOne(req, kind, id, true);
  if (!r) throw Object.assign(new Error('Only archived records may be permanently deleted.'), { status:404 });
  const transaction = await sequelize.transaction();
  try {
    // Only one parent row is deleted. FK-restricted linked records are deliberately protected.
    await sequelize.query(`DELETE FROM ${d.table} WHERE id=:id`, { replacements:{id}, transaction });
    await sequelize.query('DELETE FROM safety_archives WHERE record_type=:kind AND record_id=:id', { replacements:{kind,id},transaction });
    await audit(req, 'PERMANENT_DELETE', kind, id, '', transaction);
    await transaction.commit();
  } catch (e) { await transaction.rollback(); throw e; }
}

export async function recentWorkers() {
  return sequelize.query(`
    SELECT id, CONCAT_WS(' ', first_name, last_name) AS name,
           UNIX_TIMESTAMP(created_at) * 1000 AS created_ms
    FROM workers
    WHERE created_at >= CURRENT_TIMESTAMP - INTERVAL 14 DAY
    ORDER BY created_at DESC, id DESC
    LIMIT 70
  `, { type: QueryTypes.SELECT });
}

export async function lookups(req) {
  const uid = req.identity.id;
  const admin = isOfficer(req);
  let projects;
  let workers;
  if (admin) {
    projects = await sequelize.query('SELECT id, project_name AS name FROM projects ORDER BY project_name LIMIT 1000', {type:QueryTypes.SELECT});
    workers = await sequelize.query("SELECT id, CONCAT(first_name,' ',last_name) AS name FROM workers ORDER BY last_name LIMIT 1000", {type:QueryTypes.SELECT});
  } else if (isSupervisor(req)) {
    projects = await sequelize.query("SELECT DISTINCT p.id,p.project_name AS name FROM projects p INNER JOIN project_supervisors ps ON ps.project_id=p.id WHERE ps.supervisor_id=:uid AND ps.assignment_status='Active' ORDER BY p.project_name", {replacements:{uid},type:QueryTypes.SELECT});
    workers = await sequelize.query("SELECT DISTINCT w.id,CONCAT(w.first_name,' ',w.last_name) AS name FROM workers w INNER JOIN worker_assignments wa ON wa.worker_id=w.id INNER JOIN project_supervisors ps ON ps.project_id=wa.project_id WHERE ps.supervisor_id=:uid AND ps.assignment_status='Active' AND wa.assignment_status IN ('Assigned','In Progress') ORDER BY name", {replacements:{uid},type:QueryTypes.SELECT});
  } else {
    projects = await sequelize.query("SELECT DISTINCT p.id,p.project_name AS name FROM projects p JOIN worker_assignments wa ON wa.project_id=p.id JOIN workers w ON w.id=wa.worker_id WHERE w.user_id=:uid AND wa.assignment_status IN ('Assigned','In Progress') ORDER BY p.project_name",{replacements:{uid},type:QueryTypes.SELECT});
    workers = await sequelize.query("SELECT id,CONCAT(first_name,' ',last_name) AS name FROM workers WHERE user_id=:uid",{replacements:{uid},type:QueryTypes.SELECT});
  }
  const users = admin ? await sequelize.query('SELECT id,name FROM users ORDER BY name LIMIT 1000',{type:QueryTypes.SELECT}) : [{id:uid,name:req.identity.name}];
  return { projects, workers, users };
}

export async function summary(req) {
  const counts = {};
  for (const kind of allowedKinds(req)) {
    const d = kinds[kind]; const filt = activeWhere(req,kind);
    const rows=await sequelize.query(`SELECT COUNT(*) AS count FROM ${d.table} t WHERE ${filt.clause}`,{replacements:filt.refs,type:QueryTypes.SELECT});
    counts[kind]=Number(rows[0].count);
  }
  const recent = isOfficer(req) ? await sequelize.query("SELECT a.action,a.description,a.created_at,u.name AS actor FROM audit_logs a LEFT JOIN users u ON u.id=a.user_id WHERE a.module_name='Safety' ORDER BY a.id DESC LIMIT 6",{type:QueryTypes.SELECT}) : [];
  return { counts, recent };
}

const csvValue = v => {
  let s = v === null || v === undefined ? '' : String(v);
  if (/^[\s]*[=+\-@]/.test(s)) s = "'" + s;
  return `"${s.replaceAll('"','""')}"`;
};
export async function exportCsv(req, kind) {
  const d = known(req, kind);
  const result = await list(req,kind,{maxRows:5000});
  const columns = ['id',...d.fields.map(x=>x.name)];
  const labels = ['Record ID',...d.fields.map(x=>x.label)];
  const csv = [labels.map(csvValue).join(','),...result.rows.map(row=>columns.map(k=>csvValue(row[k])).join(','))].join('\r\n');
  return { csv: '\ufeff'+csv, capped: result.total>5000 };
}

export function errorResponse(err, res) {
  if (err.name === 'SequelizeForeignKeyConstraintError') return res.status(409).json({ message: 'This record is linked to another record. Check its project, worker, user, or dependent safety records.' });
  if (err.name === 'SequelizeUniqueConstraintError') return res.status(409).json({message:'This record already exists.'});
  if (err.status) return res.status(err.status).json({message:err.message});
  console.error(err);
  return res.status(500).json({message:'Could not complete the request. Check the database and server logs.'});
}
