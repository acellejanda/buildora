import { sequelize } from './models/db.js';
import { DataTypes } from 'sequelize';
import { WorkforceAllocation, LeaveRequest, WorkforceNotification } from './models/workforce/index.js';

try {
  await sequelize.authenticate();
  await WorkforceAllocation.sync();
  await LeaveRequest.sync();
  await WorkforceNotification.sync();
  const allocationColumns = await sequelize.getQueryInterface().describeTable('workforce_allocations');
  if (!allocationColumns.assignment_id) await sequelize.getQueryInterface().addColumn('workforce_allocations', 'assignment_id', { type: DataTypes.INTEGER, allowNull: true });
  const tables = await sequelize.getQueryInterface().showAllTables();
  const assignmentTable = tables.find(table => String(typeof table === 'string' ? table : table.tableName || table).toLowerCase() === 'worker_assignments');
  if (assignmentTable) {
    const columns = await sequelize.getQueryInterface().describeTable('worker_assignments');
    if (!columns.required_skill) await sequelize.getQueryInterface().addColumn('worker_assignments', 'required_skill', { type: DataTypes.STRING(100), allowNull: true });
    if (!columns.approval_status) await sequelize.getQueryInterface().addColumn('worker_assignments', 'approval_status', { type: DataTypes.ENUM('Pending', 'Approved', 'Rejected'), allowNull: false, defaultValue: 'Approved' });
    if (!columns.shift_type) await sequelize.getQueryInterface().addColumn('worker_assignments', 'shift_type', { type: DataTypes.ENUM('Morning', 'Afternoon', 'Night'), allowNull: false, defaultValue: 'Morning' });
    if (!columns.shift_start_time) await sequelize.getQueryInterface().addColumn('worker_assignments', 'shift_start_time', { type: DataTypes.TIME, allowNull: false, defaultValue: '08:00:00' });
    if (!columns.shift_end_time) await sequelize.getQueryInterface().addColumn('worker_assignments', 'shift_end_time', { type: DataTypes.TIME, allowNull: false, defaultValue: '17:00:00' });
    if (!columns.assigned_hours) await sequelize.getQueryInterface().addColumn('worker_assignments', 'assigned_hours', { type: DataTypes.DECIMAL(6, 2), allowNull: false, defaultValue: 8 });
    if (!columns.workload) await sequelize.getQueryInterface().addColumn('worker_assignments', 'workload', { type: DataTypes.DECIMAL(5, 2), allowNull: false, defaultValue: 100 });
    if (columns.assignment_status) await sequelize.getQueryInterface().changeColumn('worker_assignments', 'assignment_status', { type: DataTypes.ENUM('Assigned', 'Accepted', 'Reassigned', 'In Progress', 'Suspended', 'Completed', 'Closed', 'Cancelled'), allowNull: false, defaultValue: 'Assigned' });
  }
  console.log('Workforce allocation, leave, notifications, and assignment approval schema are ready.');
} catch (error) {
  console.error('Workforce migration failed:', error.message);
  process.exitCode = 1;
} finally {
  await sequelize.close();
}






