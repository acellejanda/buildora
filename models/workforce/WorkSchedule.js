import { DataTypes } from 'sequelize';
import { sequelize } from '../db.js';

export const WorkSchedule = sequelize.define('WorkSchedule', {
  workerId:       { type: DataTypes.INTEGER, allowNull: false },
  workDate:       { type: DataTypes.DATEONLY, allowNull: false },
  startTime:      { type: DataTypes.TIME, allowNull: false },
  endTime:        { type: DataTypes.TIME, allowNull: false },
  shiftType:      { type: DataTypes.ENUM('Morning', 'Afternoon', 'Night'), defaultValue: 'Morning' },
  scheduleStatus: { type: DataTypes.ENUM('Scheduled', 'Completed', 'Cancelled'), defaultValue: 'Scheduled' },
  notes:          { type: DataTypes.TEXT }
}, { tableName: 'work_schedules', underscored: true });