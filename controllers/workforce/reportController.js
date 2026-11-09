import { Op } from 'sequelize';
import { Worker, Attendance, WorkSchedule, WorkerAssignment, WorkforceAllocation, ProjectRef } from '../../models/workforce/index.js';

const today = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
};

export const index = async (req, res) => {
  const date = req.query.date || today();
  const [workers, attendance, schedules, assignments, allocations] = await Promise.all([
    Worker.count({ where: { employmentStatus: 'Active' } }),
    Attendance.findAll({ where: { attendanceDate: date }, include: [Worker], order: [['id', 'ASC']] }),
    WorkSchedule.findAll({ where: { workDate: date }, include: [Worker], order: [['startTime', 'ASC']] }),
    WorkerAssignment.findAll({ where: { approvalStatus: 'Approved', assignmentStatus: { [Op.in]: ['Assigned', 'Accepted', 'In Progress', 'Suspended'] } }, include: [Worker, { model: ProjectRef, as: 'project' }] }),
    WorkforceAllocation.findAll({ where: { allocationStatus: 'Approved', startDate: { [Op.lte]: date }, [Op.or]: [{ endDate: null }, { endDate: { [Op.gte]: date } }] }, include: [Worker, { model: ProjectRef, as: 'project' }] })
  ]);
  const counts = { present: 0, late: 0, absent: 0, other: 0 };
  for (const record of attendance) {
    if (record.attendanceStatus === 'Present') counts.present++;
    else if (record.attendanceStatus === 'Late') counts.late++;
    else if (record.attendanceStatus === 'Absent') counts.absent++;
    else counts.other++;
  }
  counts.absent = Math.max(0, workers - counts.present - counts.late - counts.other);
  res.render('workforce/reports/index', { date, workers, attendance, schedules, assignments, allocations, counts });
};


