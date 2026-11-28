import { DataTypes } from 'sequelize';
import { sequelize } from '../db.js';
const WorkSchedule = sequelize.define('WorkSchedule', {
  worker_id: { type: DataTypes.INTEGER, allowNull: false },
  work_date: { type: DataTypes.DATEONLY, allowNull: false },
  start_time: { type: DataTypes.TIME, allowNull: false },
  end_time: { type: DataTypes.TIME, allowNull: false },
  shift_type: DataTypes.ENUM('Morning', 'Afternoon', 'Night'),
  schedule_status: DataTypes.ENUM('Scheduled', 'Completed', 'Cancelled'),
  notes: DataTypes.TEXT
}, { tableName: 'work_schedules', underscored: true });
export default WorkSchedule;
