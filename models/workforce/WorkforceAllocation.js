import { DataTypes } from 'sequelize';
import { sequelize } from '../db.js';

export const WorkforceAllocation = sequelize.define('WorkforceAllocation', {
  workerId: { type: DataTypes.INTEGER, allowNull: false },
  assignmentId: { type: DataTypes.INTEGER },
  projectId: { type: DataTypes.INTEGER, allowNull: false },
  assignedBy: { type: DataTypes.INTEGER, allowNull: false },
  startDate: { type: DataTypes.DATEONLY, allowNull: false },
  endDate: { type: DataTypes.DATEONLY },
  assignedHours: { type: DataTypes.DECIMAL(6, 2), allowNull: false },
  workload: { type: DataTypes.DECIMAL(5, 2), allowNull: false },
  requiredSkill: { type: DataTypes.STRING(100) },
  allocationStatus: { type: DataTypes.ENUM('Pending', 'Approved', 'Rejected', 'Suspended', 'Completed'), allowNull: false, defaultValue: 'Pending' },
  notes: { type: DataTypes.TEXT }
}, { tableName: 'workforce_allocations', underscored: true });
