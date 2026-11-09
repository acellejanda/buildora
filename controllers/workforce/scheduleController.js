import { Op } from 'sequelize';
import { Worker, WorkSchedule } from '../../models/workforce/index.js';

const today = () => new Date().toLocaleDateString('en-CA');

export const index = async (req, res) => {
  const date = req.query.date || today();
  const schedules = await WorkSchedule.findAll({ where: { workDate: date }, include: [Worker], order: [['startTime', 'ASC']] });
  const workers = await Worker.findAll({ where: { employmentStatus: 'Active' }, order: [['lastName', 'ASC']] });
  res.render('workforce/schedules/index', { schedules, workers, date, error: req.query.error });
};

export const create = async (req, res) => {
  const { workerId, workDate, startTime, endTime, shiftType, notes } = req.body;
  const back = (m) => res.redirect(`/workforce/schedules?date=${workDate}&error=${encodeURIComponent(m)}`);
  if (endTime <= startTime) return back('End time must be after start time.');
  const overlap = await WorkSchedule.findOne({ where: {
    workerId, workDate, scheduleStatus: 'Scheduled',
    startTime: { [Op.lt]: endTime }, endTime: { [Op.gt]: startTime }
  } });
  if (overlap) return back('This worker already has a schedule that overlaps this time.');
  await WorkSchedule.create({ workerId, workDate, startTime, endTime, shiftType, notes: notes || null });
  res.redirect(`/workforce/schedules?date=${workDate}`);
};

export const setStatus = async (req, res) => {
  const status = ['Completed', 'Cancelled'].includes(req.body.status) ? req.body.status : null;
  if (status) await WorkSchedule.update({ scheduleStatus: status }, { where: { id: req.params.id } });
  res.redirect(req.get('Referer') || '/workforce/schedules');
};