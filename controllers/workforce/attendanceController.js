import { Worker, WorkSchedule, Attendance } from '../../models/workforce/index.js';

const today = () => new Date().toLocaleDateString('en-CA');

export const index = async (req, res) => {
  const date = req.query.date || today();
  const records = await Attendance.findAll({ where: { attendanceDate: date }, include: [Worker], order: [['id', 'ASC']] });
  const workers = await Worker.findAll({ where: { employmentStatus: 'Active' }, order: [['lastName', 'ASC']] });
  res.render('workforce/attendance/index', { records, workers, date, error: req.query.error });
};

export const record = async (req, res) => {
  const { workerId, attendanceDate, attendanceStatus, timeIn, timeOut, remarks } = req.body;
  const back = (m) => res.redirect(`/workforce/attendance?date=${attendanceDate}&error=${encodeURIComponent(m)}`);
  let status = attendanceStatus, hours = 0, tin = null, tout = null;

  const schedule = await WorkSchedule.findOne({ where: { workerId, workDate: attendanceDate, scheduleStatus: 'Scheduled' } });

  if (['Present', 'Late', 'Half Day'].includes(status)) {
    if (!timeIn) return back('Time in is required.');
    tin = new Date(`${attendanceDate}T${timeIn}:00`);
    if (timeOut) {
      tout = new Date(`${attendanceDate}T${timeOut}:00`);
      if (tout <= tin) return back('Time out must be after time in.');
      hours = Math.round(((tout - tin) / 36e5) * 100) / 100;
    }
    if (status === 'Present' && schedule && timeIn > schedule.startTime.slice(0, 5)) status = 'Late';
  }

  try {
    await Attendance.create({
      workerId, scheduleId: schedule ? schedule.id : null, attendanceDate,
      timeIn: tin, timeOut: tout, totalWorkHours: hours,
      attendanceStatus: status, remarks: remarks || null
    });
    res.redirect(`/workforce/attendance?date=${attendanceDate}`);
  } catch (e) {
    back(e.name === 'SequelizeUniqueConstraintError'
      ? 'Attendance for this worker and date already exists.' : e.message);
  }
};

export const verify = async (req, res) => {
  const decision = req.body.decision === 'Rejected' ? 'Rejected' : 'Verified';
  const rec = await Attendance.findByPk(req.params.id);
  if (rec) await rec.update({ verificationStatus: decision, verifiedBy: req.session.userId, verifiedAt: new Date() });
  res.redirect(req.get('Referer') || '/workforce/attendance');
};

export const remove = async (req, res) => {
  await Attendance.destroy({ where: { id: req.params.id, verificationStatus: 'Pending' } });
  res.redirect(req.get('Referer') || '/workforce/attendance');
};