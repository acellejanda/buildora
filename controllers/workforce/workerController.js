import { QueryTypes } from 'sequelize';
import { sequelize } from '../../models/db.js';
import { Op } from 'sequelize';
import { Worker, Skill, WorkerSkill, WorkSchedule, Attendance, WorkerAssignment, ProjectRef, WorkforceAllocation, LeaveRequest, WorkforceNotification } from '../../models/workforce/index.js';

const nextCode = async () => 'WKR-' + String(((await Worker.max('id')) || 0) + 1).padStart(4, '0');
const allSkills = () => Skill.findAll({ order: [['skillName', 'ASC']] });
const syncSkills = async (workerId, ids) => {
  const list = [].concat(ids || []).map(Number);
  await WorkerSkill.destroy({ where: { workerId } });
  if (list.length) await WorkerSkill.bulkCreate(list.map(skillId => ({ workerId, skillId })));
};
const workerAccounts = (currentWorkerId = 0) => sequelize.query(
  `SELECT u.id, u.name, u.email FROM users u
   JOIN user_roles ur ON ur.user_id = u.id
   JOIN roles r ON r.id = ur.role_id AND r.role_name = 'Worker'
   LEFT JOIN workers w ON w.user_id = u.id
   WHERE w.id IS NULL OR w.id = ? ORDER BY u.name`,
  { replacements: [currentWorkerId], type: QueryTypes.SELECT }
);
const validateWorkerAccount = async (userId, workerId = 0) => {
  if (!userId) return null;
  const accounts = await workerAccounts(workerId);
  if (!accounts.some(account => Number(account.id) === Number(userId))) throw new Error('Select an unlinked account with the Worker role.');
  return Number(userId);
};
const fields = (b) => ({
  firstName: b.firstName, middleName: b.middleName || null, lastName: b.lastName,
  contactNumber: b.contactNumber || null, address: b.address || null,
  dateOfBirth: b.dateOfBirth || null, employmentType: b.employmentType, hireDate: b.hireDate
});

export const index = async (req, res) => {
  const q = (req.query.q || '').trim();
  const where = q ? { [Op.or]: [
    { firstName: { [Op.like]: `%${q}%` } },
    { lastName: { [Op.like]: `%${q}%` } },
    { workerCode: { [Op.like]: `%${q}%` } }
  ] } : {};
  const [workers, totalWorkers, activeWorkers] = await Promise.all([
    Worker.findAll({ where, include: [{ model: Skill, as: 'skills' }], order: [['lastName', 'ASC']] }),
    Worker.count(),
    Worker.count({ where: { employmentStatus: 'Active' } })
  ]);
  res.render('workforce/workers/index', { workers, q, totalWorkers, activeWorkers, inactiveWorkers: totalWorkers - activeWorkers });
};

export const newForm = async (req, res) =>
  res.render('workforce/workers/form', { worker: null, skills: await allSkills(), accounts: await workerAccounts(), selected: [], error: req.query.error });

export const create = async (req, res) => {
  try {
    const userId = await validateWorkerAccount(req.body.userId);
    const worker = await Worker.create({ ...fields(req.body), userId, workerCode: req.body.workerCode || await nextCode() });
    await syncSkills(worker.id, req.body.skills);
    res.redirect('/workforce/workers');
  } catch (e) {
    res.redirect('/workforce/workers/new?error=' + encodeURIComponent((e.errors && e.errors[0] && e.errors[0].message) || e.message));
  }
};

export const editForm = async (req, res) => {
  const worker = await Worker.findByPk(req.params.id, { include: [{ model: Skill, as: 'skills' }] });
  if (!worker) return res.status(404).send('Worker not found');
  res.render('workforce/workers/form', { worker, skills: await allSkills(), accounts: await workerAccounts(worker.id), selected: worker.skills.map(s => s.id), error: req.query.error });
};

export const update = async (req, res) => {
  try {
    const worker = await Worker.findByPk(req.params.id);
    if (!worker) return res.status(404).send('Worker not found');
    const userId = await validateWorkerAccount(req.body.userId, worker.id);
    await worker.update({ ...fields(req.body), userId, employmentStatus: req.body.employmentStatus });
    await syncSkills(worker.id, req.body.skills);
    res.redirect('/workforce/workers');
  } catch (e) {
    res.redirect(`/workforce/workers/${req.params.id}/edit?error=` + encodeURIComponent(e.message));
  }
};

// Deactivate instead of delete, because deleting a worker would also delete their attendance
export const deactivate = async (req, res) => {
  await Worker.update({ employmentStatus: 'Inactive' }, { where: { id: req.params.id } });
  res.redirect('/workforce/workers');
};



const localToday = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export const mine = async (req, res) => {
  const worker = await Worker.findOne({ where: { userId: req.session.userId } });
  if (!worker) return res.status(403).render('workforce/workers/mine', { error: 'Your login is not linked to a worker profile yet.' });
  const date = localToday();
  const [attendance, schedules, assignments, allocations, leaveRequests, notifications, attendanceHistory] = await Promise.all([
    Attendance.findOne({ where: { workerId: worker.id, attendanceDate: date } }),
    WorkSchedule.findAll({ where: { workerId: worker.id, workDate: { [Op.gte]: date } }, order: [['workDate', 'ASC'], ['startTime', 'ASC']] }),
    WorkerAssignment.findAll({ where: { workerId: worker.id, approvalStatus: 'Approved' }, include: [{ model: ProjectRef, as: 'project' }], order: [['id', 'DESC']] }),
    WorkforceAllocation.findAll({ where: { workerId: worker.id, allocationStatus: 'Approved' }, include: [{ model: ProjectRef, as: 'project' }], order: [['id', 'DESC']] }),
    LeaveRequest.findAll({ where: { workerId: worker.id }, order: [['id', 'DESC']] }),
    WorkforceNotification.findAll({ where: { workerId: worker.id }, order: [['id', 'DESC']], limit: 10 }),
    Attendance.findAll({ where: { workerId: worker.id }, order: [['attendanceDate', 'DESC']], limit: 14 })
  ]);
  res.render('workforce/workers/mine', { worker, attendance, schedules, assignments, allocations, leaveRequests, notifications, attendanceHistory, date, error: req.query.error, message: req.query.message });
};

export const clock = async (req, res) => {
  const worker = await Worker.findOne({ where: { userId: req.session.userId, employmentStatus: 'Active' } });
  if (!worker) return res.status(403).send('Your account is not linked to an active worker profile.');
  const date = localToday();
  let record = await Attendance.findOne({ where: { workerId: worker.id, attendanceDate: date } });
  if (!record) {
    const now = new Date();
    const schedule = await WorkSchedule.findOne({ where: { workerId: worker.id, workDate: date, scheduleStatus: 'Scheduled' }, order: [['startTime', 'ASC']] });
    const time = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    const late = schedule && time > String(schedule.startTime).slice(0, 5);
    await Attendance.create({ workerId: worker.id, scheduleId: schedule?.id || null, attendanceDate: date, timeIn: now, attendanceStatus: late ? 'Late' : 'Present' });
  } else if (!record.timeIn) {
    const now = new Date();
    const schedule = await WorkSchedule.findOne({ where: { workerId: worker.id, workDate: date, scheduleStatus: 'Scheduled' }, order: [['startTime', 'ASC']] });
    const time = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    await record.update({ timeIn: now, scheduleId: schedule?.id || null, attendanceStatus: schedule && time > String(schedule.startTime).slice(0, 5) ? 'Late' : 'Present' });
  } else if (!record.timeOut) {
    const timeOut = new Date();
    const hours = Math.max(0, Math.round(((timeOut - new Date(record.timeIn)) / 36e5) * 100) / 100);
    await record.update({ timeOut, totalWorkHours: hours });
  } else {
    return res.redirect('/workforce/me?message=' + encodeURIComponent('Your time-out is already recorded for today.'));
  }
  res.redirect('/workforce/me');
};




