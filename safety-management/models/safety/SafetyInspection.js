import { DataTypes } from 'sequelize';
import { sequelize } from '../db.js';

export const SafetyInspection = sequelize.define('SafetyInspection', {
  id: { type: DataTypes.INTEGER, allowNull: false, primaryKey: true, autoIncrement: true },
  project_id: { type: DataTypes.INTEGER, allowNull: false },
  inspected_by: { type: DataTypes.INTEGER, allowNull: false },
  inspection_date: { type: DataTypes.DATEONLY, allowNull: false },
  inspection_type: { type: DataTypes.STRING(100), allowNull: false },
  findings: { type: DataTypes.TEXT, allowNull: true },
  recommendations: { type: DataTypes.TEXT, allowNull: true },
  inspection_status: { type: DataTypes.ENUM('Pending', 'Passed', 'Failed', 'Needs Improvement', 'Pending'), allowNull: false },
  created_at: { type: DataTypes.DATE, allowNull: false },
  updated_at: { type: DataTypes.DATE, allowNull: false }
}, { tableName: 'safety_inspections', timestamps: false });
