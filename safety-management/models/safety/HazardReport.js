import { DataTypes } from 'sequelize';
import { sequelize } from '../db.js';

export const HazardReport = sequelize.define('HazardReport', {
  id: { type: DataTypes.INTEGER, allowNull: false, primaryKey: true, autoIncrement: true },
  project_id: { type: DataTypes.INTEGER, allowNull: false },
  reported_by: { type: DataTypes.INTEGER, allowNull: false },
  assigned_to: { type: DataTypes.INTEGER, allowNull: true },
  hazard_title: { type: DataTypes.STRING(150), allowNull: false },
  hazard_description: { type: DataTypes.TEXT, allowNull: false },
  location: { type: DataTypes.STRING(255), allowNull: true },
  severity_level: { type: DataTypes.ENUM('Low', 'Medium', 'High', 'Critical', 'Medium'), allowNull: false },
  hazard_status: { type: DataTypes.ENUM('Reported', 'Under Review', 'In Progress', 'Resolved', 'Closed', 'Reported'), allowNull: false },
  reported_at: { type: DataTypes.DATE, allowNull: false },
  resolved_at: { type: DataTypes.DATE, allowNull: true },
  corrective_action: { type: DataTypes.TEXT, allowNull: true },
  created_at: { type: DataTypes.DATE, allowNull: false },
  updated_at: { type: DataTypes.DATE, allowNull: false }
}, { tableName: 'hazard_reports', timestamps: false });
