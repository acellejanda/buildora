import { DataTypes } from 'sequelize';
import { sequelize } from '../db.js';

export const SafetyTraining = sequelize.define('SafetyTraining', {
  id: { type: DataTypes.INTEGER, allowNull: false, primaryKey: true, autoIncrement: true },
  project_id: { type: DataTypes.INTEGER, allowNull: true },
  conducted_by: { type: DataTypes.INTEGER, allowNull: false },
  training_title: { type: DataTypes.STRING(150), allowNull: false },
  training_description: { type: DataTypes.TEXT, allowNull: true },
  training_type: { type: DataTypes.ENUM('Safety Orientation', 'Toolbox Meeting', 'Fire Safety', 'First Aid', 'Equipment Safety', 'Other', 'Other'), allowNull: false },
  training_date: { type: DataTypes.DATEONLY, allowNull: false },
  start_time: { type: DataTypes.TIME, allowNull: false },
  end_time: { type: DataTypes.TIME, allowNull: false },
  training_location: { type: DataTypes.STRING(255), allowNull: true },
  training_status: { type: DataTypes.ENUM('Scheduled', 'Ongoing', 'Completed', 'Cancelled', 'Scheduled'), allowNull: false },
  remarks: { type: DataTypes.TEXT, allowNull: true },
  created_at: { type: DataTypes.DATE, allowNull: false },
  updated_at: { type: DataTypes.DATE, allowNull: false }
}, { tableName: 'safety_trainings', timestamps: false });
