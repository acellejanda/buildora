import { DataTypes } from 'sequelize';
import { sequelize } from '../db.js';

export const WorkerAssignment = sequelize.define('WorkerAssignment', {
  workerId:         { type: DataTypes.INTEGER, allowNull: false },
  projectId:        { type: DataTypes.INTEGER, allowNull: false },
  assignedBy:       { type: DataTypes.INTEGER },
  requiredSkill:    { type: DataTypes.STRING(100), allowNull: false },
  approvalStatus:   { type: DataTypes.ENUM('Pending', 'Approved', 'Rejected'), allowNull: false, defaultValue: 'Approved' },
  shiftType:        { type: DataTypes.ENUM('Morning', 'Afternoon', 'Night'), allowNull: false, defaultValue: 'Morning' },
  shiftStartTime:   { type: DataTypes.TIME, allowNull: false },
  shiftEndTime:     { type: DataTypes.TIME, allowNull: false },
  assignedHours:    { type: DataTypes.DECIMAL(6, 2), allowNull: false },
  workload:         { type: DataTypes.DECIMAL(5, 2), allowNull: false },
  assignmentDate:   { type: DataTypes.DATEONLY, allowNull: false },
  startDate:        { type: DataTypes.DATEONLY, allowNull: false },
  endDate:          { type: DataTypes.DATEONLY },
  assignmentStatus: { type: DataTypes.ENUM('Assigned', 'Accepted', 'Reassigned', 'In Progress', 'Suspended', 'Completed', 'Closed', 'Cancelled'), defaultValue: 'Assigned' },
  notes:            { type: DataTypes.TEXT }
}, { tableName: 'worker_assignments', underscored: true });

