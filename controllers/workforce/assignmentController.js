import { Op } from 'sequelize';
import { sequelize } from '../../models/db.js';
import { Worker, WorkerAssignment, ProjectRef, Skill, WorkerSkill, WorkforceAllocation, WorkforceNotification, WorkSchedule } from '../../models/workforce/index.js';

const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const ACTIVE = ['Assigned', 'Accepted', 'In Progress', 'Suspended'];
const ALLOCATIONS = ['Pending', 'Approved'];

export const index = async (req, res) => {
  const [assignments, workers, projects, skills] = await Promise.all([
    WorkerAssignment.findAll({ include: [Worker, { model: ProjectRef, as: 'project' }], order: [['id', 'DESC']] }),
    Worker.findAll({ where: { employmentStatus: 'Active' }, include: [{ model: Skill, as: 'skills' }], order: [['lastName', 'ASC']] }),
    ProjectRef.findAll({ where: { projectStatus: ['Planning', 'Ongoing'] } }),
    Skill.findAll({ order: [['skillName', 'ASC']] })
  ]);
  const summary = {};
  assignments.filter(a => a.approvalStatus === 'Approved' && ACTIVE.includes(a.assignmentStatus)).forEach(a => {
    const name = a.project ? a.project.projectName : 'Unknown';
    summary[name] = (summary[name] || 0) + 1;
  });
  res.render('workforce/assignments/index', { assignments, workers, projects, skills, summary, error: req.query.error, message: req.query.message });
};

const checkCapacity = async (workerId, startDate, endDate, workload, excludeAllocationId = null) => {
  const where = {
    workerId, allocationStatus: { [Op.in]: ALLOCATIONS }, startDate: { [Op.lte]: endDate || '9999-12-31' },
    [Op.or]: [{ endDate: null }, { endDate: { [Op.gte]: startDate } }]
  };
  if (excludeAllocationId) where.id = { [Op.ne]: excludeAllocationId };
  const current = await WorkforceAllocation.findAll({ where, attributes: ['workload'] });
  return current.reduce((sum, item) => sum + Number(item.workload), 0) + Number(workload);
};

const isQualified = async (workerId, requiredSkill) => {
  const skill = await Skill.findOne({ where: { skillName: requiredSkill } });
  return Boolean(skill && await WorkerSkill.findOne({ where: { workerId, skillId: skill.id } }));
};

export const create = async (req, res) => {
  const { workerId, projectId, startDate, endDate, skillId, shiftType, shiftStartTime, shiftEndTime, assignedHours, workload, notes } = req.body;
  const back = message => res.redirect('/workforce/assignments?error=' + encodeURIComponent(message));
  const worker = await Worker.findByPk(workerId);
  const project = await ProjectRef.findByPk(projectId);
  const hours = Number(assignedHours), percent = Number(workload);
  if (!worker || worker.employmentStatus !== 'Active') return back('Choose an active worker.');
  if (!project || !['Planning', 'Ongoing'].includes(project.projectStatus)) return back('Choose an open project.');
  if (!startDate || (endDate && endDate < startDate)) return back('Enter a valid assignment date range.');
  if (!shiftStartTime || !shiftEndTime || shiftEndTime <= shiftStartTime) return back('Enter a valid shift start and end time.');
  if (!Number.isFinite(hours) || hours <= 0 || hours > 168) return back('Assigned hours must be between 1 and 168.');
  if (!Number.isFinite(percent) || percent <= 0 || percent > 100) return back('Workload must be between 1% and 100%.');
  if (!skillId) return back('Choose the skill required for this project.');
  const skill = await Skill.findByPk(skillId);
  if (!skill || !await isQualified(workerId, skill.skillName)) return back('The selected worker does not have the required skill. Choose a qualified worker.');
  const requiredSkill = skill.skillName;
  const shiftConflict = await WorkSchedule.findOne({ where: { workerId, workDate: startDate, scheduleStatus: 'Scheduled', startTime: { [Op.lt]: shiftEndTime }, endTime: { [Op.gt]: shiftStartTime } } });
  if (shiftConflict) return back('This worker already has a schedule during that shift.');
  const through = endDate || '9999-12-31';
  const overlapping = await WorkerAssignment.findOne({ where: {
    workerId, approvalStatus: { [Op.in]: ['Pending', 'Approved'] }, assignmentStatus: { [Op.in]: ACTIVE },
    startDate: { [Op.lte]: through }, [Op.or]: [{ endDate: null }, { endDate: { [Op.gte]: startDate } }]
  } });
  if (overlapping) return back('This worker already has an active assignment during those dates.');
  if (await checkCapacity(workerId, startDate, endDate, percent) > 100) return back('This worker does not have enough available workload during those dates.');

  await sequelize.transaction(async transaction => {
    const assignment = await WorkerAssignment.create({
      workerId, projectId, requiredSkill, startDate, endDate: endDate || null,
      shiftType, shiftStartTime, shiftEndTime, assignedHours: hours, workload: percent,
      notes: notes || null, assignedBy: req.session.userId, assignmentDate: today(),
      assignmentStatus: 'Assigned', approvalStatus: 'Pending'
    }, { transaction });
    await WorkforceAllocation.create({
      workerId, assignmentId: assignment.id, projectId, assignedBy: req.session.userId,
      startDate, endDate: endDate || null, assignedHours: hours, workload: percent,
      requiredSkill, allocationStatus: 'Pending', notes: notes || null
    }, { transaction });
  });
  res.redirect('/workforce/assignments?message=' + encodeURIComponent('Assignment and allocation submitted for approval.'));
};

export const review = async (req, res) => {
  const decision = req.body.status;
  if (!['Approved', 'Rejected'].includes(decision)) return res.status(400).send('Invalid approval decision');
  const assignment = await WorkerAssignment.findByPk(req.params.id, { include: [Worker, { model: ProjectRef, as: 'project' }] });
  if (!assignment) return res.status(404).send('Assignment not found');
  if (assignment.approvalStatus !== 'Pending') return res.status(409).send('This assignment has already been reviewed.');
  const allocation = await WorkforceAllocation.findOne({ where: { assignmentId: assignment.id } });
  if (!allocation) return res.status(409).send('The assignment allocation is missing.');

  if (decision === 'Approved') {
    if (!await isQualified(assignment.workerId, assignment.requiredSkill)) return res.redirect('/workforce/assignments?error=' + encodeURIComponent('The worker no longer has the required skill.'));
    const overlap = await WorkerAssignment.findOne({ where: {
      id: { [Op.ne]: assignment.id }, workerId: assignment.workerId, approvalStatus: 'Approved',
      assignmentStatus: { [Op.in]: ACTIVE }, startDate: { [Op.lte]: assignment.endDate || '9999-12-31' },
      [Op.or]: [{ endDate: null }, { endDate: { [Op.gte]: assignment.startDate } }]
    } });
    if (overlap) return res.redirect('/workforce/assignments?error=' + encodeURIComponent('The worker is no longer available for those dates.'));
    if (await checkCapacity(assignment.workerId, assignment.startDate, assignment.endDate, allocation.workload, allocation.id) > 100) return res.redirect('/workforce/assignments?error=' + encodeURIComponent('The worker is no longer available at the required workload.'));
    const shiftConflict = await WorkSchedule.findOne({ where: {
      workerId: assignment.workerId, workDate: assignment.startDate, scheduleStatus: 'Scheduled',
      startTime: { [Op.lt]: assignment.shiftEndTime }, endTime: { [Op.gt]: assignment.shiftStartTime }
    } });
    if (shiftConflict) return res.redirect('/workforce/assignments?error=' + encodeURIComponent('The worker schedule changed before approval.'));
  }

  await sequelize.transaction(async transaction => {
    if (decision === 'Approved') {
      await WorkSchedule.create({
        workerId: assignment.workerId, workDate: assignment.startDate,
        startTime: assignment.shiftStartTime, endTime: assignment.shiftEndTime,
        shiftType: assignment.shiftType, notes: `Assignment #${assignment.id}`
      }, { transaction });
    }
    await assignment.update({
      approvalStatus: decision,
      assignmentStatus: decision === 'Approved' ? (assignment.assignmentStatus === 'Reassigned' ? 'Reassigned' : 'Assigned') : 'Cancelled'
    }, { transaction });
    await allocation.update({ allocationStatus: decision }, { transaction });
  });
  if (assignment.Worker.userId) {
    await WorkforceNotification.create({
      workerId: assignment.workerId,
      title: decision === 'Approved' ? 'New job assignment' : 'Job assignment not approved',
      message: decision === 'Approved'
        ? `You have been assigned to ${assignment.project?.projectName || 'a project'} from ${assignment.startDate}${assignment.endDate ? ` to ${assignment.endDate}` : ''}.`
        : `Your job assignment for ${assignment.project?.projectName || 'a project'} was not approved.`
    });
  }
  res.redirect('/workforce/assignments');
};

export const reassign = async (req, res) => {
  const assignment = await WorkerAssignment.findByPk(req.params.id);
  const workerId = Number(req.body.workerId);
  if (!assignment || assignment.approvalStatus !== 'Approved') return res.status(404).send('Approved assignment not found');
  const worker = await Worker.findByPk(workerId);
  if (!worker || worker.employmentStatus !== 'Active' || worker.id === assignment.workerId) return res.redirect('/workforce/assignments?error=' + encodeURIComponent('Choose a different active worker.'));
  if (!await isQualified(worker.id, assignment.requiredSkill)) return res.redirect('/workforce/assignments?error=' + encodeURIComponent('The replacement worker does not have the required skill.'));
  const conflict = await WorkSchedule.findOne({ where: { workerId: worker.id, workDate: assignment.startDate, scheduleStatus: 'Scheduled', startTime: { [Op.lt]: assignment.shiftEndTime }, endTime: { [Op.gt]: assignment.shiftStartTime } } });
  if (conflict) return res.redirect('/workforce/assignments?error=' + encodeURIComponent('The replacement worker already has a schedule during that shift.'));
  const overlaps = await WorkerAssignment.findOne({ where: {
    workerId: worker.id, approvalStatus: { [Op.in]: ['Pending', 'Approved'] }, assignmentStatus: { [Op.in]: ACTIVE },
    startDate: { [Op.lte]: assignment.endDate || '9999-12-31' }, [Op.or]: [{ endDate: null }, { endDate: { [Op.gte]: assignment.startDate } }]
  } });
  if (overlaps || await checkCapacity(worker.id, assignment.startDate, assignment.endDate, assignment.workload) > 100) return res.redirect('/workforce/assignments?error=' + encodeURIComponent('The replacement worker is not available for this job.'));
  const allocation = await WorkforceAllocation.findOne({ where: { assignmentId: assignment.id } });
  if (!allocation) return res.status(409).send('The assignment allocation is missing.');
  await sequelize.transaction(async transaction => {
    await WorkSchedule.update({ scheduleStatus: 'Cancelled' }, { where: { workerId: assignment.workerId, workDate: assignment.startDate, startTime: assignment.shiftStartTime, endTime: assignment.shiftEndTime, notes: `Assignment #${assignment.id}`, scheduleStatus: 'Scheduled' }, transaction });
    await assignment.update({ workerId: worker.id, approvalStatus: 'Pending', assignmentStatus: 'Reassigned', assignedBy: req.session.userId, assignmentDate: today() }, { transaction });
    await allocation.update({ workerId: worker.id, allocationStatus: 'Pending', assignedBy: req.session.userId }, { transaction });
  });
  res.redirect('/workforce/assignments?message=' + encodeURIComponent('Reassignment sent for HR/Admin approval.'));
};

export const setStatus = async (req, res) => {
  const assignment = await WorkerAssignment.findByPk(req.params.id);
  if (!assignment || assignment.approvalStatus !== 'Approved') return res.status(404).send('Approved assignment not found');
  const canCancel = req.body.status === 'Cancelled' && ['Assigned', 'Accepted', 'In Progress', 'Suspended'].includes(assignment.assignmentStatus);
  const canClose = req.body.status === 'Closed' && assignment.assignmentStatus === 'Completed';
  if (!canCancel && !canClose) return res.status(400).send('Invalid assignment status transition');
  await assignment.update({ assignmentStatus: req.body.status });
  res.redirect('/workforce/assignments');
};

export const workerSetStatus = async (req, res) => {
  const worker = await Worker.findOne({ where: { userId: req.session.userId, employmentStatus: 'Active' } });
  if (!worker) return res.status(403).send('Your account is not linked to an active worker profile.');
  const assignment = await WorkerAssignment.findOne({ where: { id: req.params.id, workerId: worker.id, approvalStatus: 'Approved' } });
  if (!assignment) return res.status(404).send('Assignment not found');
  const transitions = {
    Assigned: ['Accepted'], Reassigned: ['Accepted'], Accepted: ['In Progress'],
    'In Progress': ['Suspended', 'Completed'], Suspended: ['In Progress']
  };
  if (!(transitions[assignment.assignmentStatus] || []).includes(req.body.status)) return res.status(400).send('Invalid assignment status transition');
  await assignment.update({ assignmentStatus: req.body.status });
  res.redirect('/workforce/me');
};
