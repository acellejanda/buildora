import { Op } from 'sequelize';
import { sequelize } from '../../models/db.js';
import { Worker, WorkerSkill, Skill, ProjectRef, WorkforceAllocation, WorkforceNotification, WorkerAssignment } from '../../models/workforce/index.js';

const ACTIVE = ['Pending', 'Approved'];
const today = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
};

export const index = async (req, res) => {
  const allocations = await WorkforceAllocation.findAll({
    include: [Worker, { model: ProjectRef, as: 'project' }, { model: WorkerAssignment, as: 'assignment' }],
    order: [['id', 'DESC']]
  });
  const workers = await Worker.findAll({
    where: { employmentStatus: 'Active' },
    include: [{ model: Skill, as: 'skills' }],
    order: [['lastName', 'ASC']]
  });
  const [projects, skills] = await Promise.all([
    ProjectRef.findAll({ where: { projectStatus: ['Planning', 'Ongoing'] } }),
    Skill.findAll({ order: [['skillName', 'ASC']] })
  ]);
  res.render('workforce/allocations/index', { allocations, workers, projects, skills, today: today(), error: req.query.error });
};

export const create = async (req, res) => {
  const { workerId, projectId, startDate, endDate, assignedHours, workload, skillId, notes } = req.body;
  const back = (message) => res.redirect('/workforce/allocations?error=' + encodeURIComponent(message));
  const worker = await Worker.findByPk(workerId);
  const project = await ProjectRef.findByPk(projectId);
  const hours = Number(assignedHours), percent = Number(workload);
  if (!worker || worker.employmentStatus !== 'Active') return back('Choose an active worker.');
  if (!project || !['Planning', 'Ongoing'].includes(project.projectStatus)) return back('Choose an open project.');
  if (!startDate || (endDate && endDate < startDate)) return back('Enter a valid allocation date range.');
  if (!Number.isFinite(hours) || hours <= 0 || hours > 168) return back('Allocated hours must be between 1 and 168.');
  if (!Number.isFinite(percent) || percent <= 0 || percent > 100) return back('Workload must be between 1% and 100%.');

  if (!skillId) return back('Choose the skill required by this project.');
  let requiredSkill = null;
  if (skillId) {
    const skill = await Skill.findByPk(skillId);
    const qualified = skill && await WorkerSkill.findOne({ where: { workerId, skillId } });
    if (!qualified) return back('This worker does not have the selected skill.');
    requiredSkill = skill.skillName;
  }

  const existing = await WorkforceAllocation.findAll({
    where: {
      workerId,
      allocationStatus: { [Op.in]: ACTIVE },
      startDate: { [Op.lte]: endDate || '9999-12-31' },
      [Op.or]: [{ endDate: null }, { endDate: { [Op.gte]: startDate } }]
    },
    attributes: ['workload']
  });
  const committed = existing.reduce((sum, item) => sum + Number(item.workload), 0);
  if (committed + percent > 100) return back(`This worker already has ${committed}% committed workload during those dates.`);

  await WorkforceAllocation.create({
    workerId, projectId, startDate, endDate: endDate || null,
    assignedHours: hours, workload: percent, requiredSkill, notes: notes || null,
    assignedBy: req.session.userId, allocationStatus: 'Pending'
  });
  res.redirect('/workforce/allocations');
};

export const setStatus = async (req, res) => {
  const allowed = ['Approved', 'Rejected', 'Suspended', 'Completed'];
  if (!allowed.includes(req.body.status)) return res.status(400).send('Invalid allocation status');
  const allocation = await WorkforceAllocation.findByPk(req.params.id, { include: [Worker, { model: ProjectRef, as: 'project' }, { model: WorkerAssignment, as: 'assignment' }] });
  if (!allocation) return res.status(404).send('Allocation not found');
  if (allocation.allocationStatus !== 'Pending') return res.status(409).send('This allocation has already been reviewed.');
  if (allocation.assignment?.approvalStatus === 'Pending') return res.status(409).send('Review this allocation through its job assignment first.');
  if (req.body.status === 'Approved') {
    const existing = await WorkforceAllocation.findAll({ where: {
      id: { [Op.ne]: allocation.id }, workerId: allocation.workerId,
      allocationStatus: { [Op.in]: ACTIVE }, startDate: { [Op.lte]: allocation.endDate || '9999-12-31' },
      [Op.or]: [{ endDate: null }, { endDate: { [Op.gte]: allocation.startDate } }]
    }, attributes: ['workload'] });
    const committed = existing.reduce((sum, item) => sum + Number(item.workload), 0);
    if (committed + Number(allocation.workload) > 100) return res.redirect('/workforce/allocations?error=' + encodeURIComponent('This worker is no longer available at the proposed workload.'));
  }
  await allocation.update({ allocationStatus: req.body.status });
  if (req.body.status === 'Approved' && allocation.Worker.userId) {
    await WorkforceNotification.create({ workerId: allocation.workerId, title: 'Project allocation approved', message: `Your ${allocation.workload}% allocation to ${allocation.project?.projectName || 'a project'} has been approved.` });
  }
  res.redirect('/workforce/allocations');
};


