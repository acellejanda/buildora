import { DataTypes } from 'sequelize';
import { sequelize } from '../db.js';

export const LeaveRequest = sequelize.define('LeaveRequest', {
  workerId: { type: DataTypes.INTEGER, allowNull: false },
  startDate: { type: DataTypes.DATEONLY, allowNull: false },
  endDate: { type: DataTypes.DATEONLY, allowNull: false },
  reason: { type: DataTypes.TEXT, allowNull: false },
  requestStatus: { type: DataTypes.ENUM('Pending', 'Approved', 'Rejected'), allowNull: false, defaultValue: 'Pending' },
  reviewedBy: { type: DataTypes.INTEGER },
  reviewedAt: { type: DataTypes.DATE }
}, { tableName: 'leave_requests', underscored: true });
