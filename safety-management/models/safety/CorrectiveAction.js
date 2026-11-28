import { DataTypes } from 'sequelize';
import { sequelize } from '../db.js';

export const CorrectiveAction = sequelize.define('CorrectiveAction', {
  id: { type: DataTypes.INTEGER, allowNull: false, primaryKey: true, autoIncrement: true },
  hazard_id: { type: DataTypes.INTEGER, allowNull: true },
  incident_id: { type: DataTypes.INTEGER, allowNull: true },
  inspection_id: { type: DataTypes.INTEGER, allowNull: true },
  assigned_to: { type: DataTypes.INTEGER, allowNull: false },
  created_by: { type: DataTypes.INTEGER, allowNull: false },
  action_title: { type: DataTypes.STRING(150), allowNull: false },
  action_description: { type: DataTypes.TEXT, allowNull: false },
  priority_level: { type: DataTypes.ENUM('Low', 'Medium', 'High', 'Critical', 'Medium'), allowNull: false },
  due_date: { type: DataTypes.DATEONLY, allowNull: true },
  action_status: { type: DataTypes.ENUM('Pending', 'In Progress', 'Completed', 'Cancelled', 'Pending'), allowNull: false },
  completion_date: { type: DataTypes.DATEONLY, allowNull: true },
  resolution_notes: { type: DataTypes.TEXT, allowNull: true },
  created_at: { type: DataTypes.DATE, allowNull: false },
  updated_at: { type: DataTypes.DATE, allowNull: false }
}, { tableName: 'corrective_actions', timestamps: false });
