import { Worker, LeaveRequest, WorkforceNotification } from '../../models/workforce/index.js';

export const index = async (req, res) => {
  const requests = await LeaveRequest.findAll({ include: [Worker], order: [['id', 'DESC']] });
  res.render('workforce/leave/index', { requests, error: req.query.error });
};

export const create = async (req, res) => {
  const worker = await Worker.findOne({ where: { userId: req.session.userId, employmentStatus: 'Active' } });
  if (!worker) return res.status(403).send('Your account is not linked to an active worker profile.');
  const { startDate, endDate, reason } = req.body;
  if (!startDate || !endDate || endDate < startDate || !reason?.trim()) {
    return res.redirect('/workforce/me?error=' + encodeURIComponent('Enter a valid date range and reason for leave.'));
  }
  await LeaveRequest.create({ workerId: worker.id, startDate, endDate, reason: reason.trim() });
  res.redirect('/workforce/me?message=' + encodeURIComponent('Leave request submitted for review.'));
};

export const setStatus = async (req, res) => {
  const status = ['Approved', 'Rejected'].includes(req.body.status) ? req.body.status : null;
  if (!status) return res.status(400).send('Invalid leave decision');
  const request = await LeaveRequest.findByPk(req.params.id, { include: [Worker] });
  if (!request) return res.status(404).send('Leave request not found');
  if (request.requestStatus !== 'Pending') return res.status(409).send('This leave request has already been reviewed.');
  await request.update({ requestStatus: status, reviewedBy: req.session.userId, reviewedAt: new Date() });
  if (request.Worker?.userId) await WorkforceNotification.create({
    workerId: request.workerId,
    title: 'Leave request ' + status.toLowerCase(),
    message: 'Your leave request from ' + request.startDate + ' to ' + request.endDate + ' was ' + status.toLowerCase() + '.'
  });
  res.redirect('/workforce/leave');
};


