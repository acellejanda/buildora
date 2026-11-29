import { DataTypes } from 'sequelize';
import { sequelize } from '../db.js';

export const SafetyIncident = sequelize.define('SafetyIncident', {
  id: { type: DataTypes.INTEGER, allowNull: false, primaryKey: true, autoIncrement: true },
  project_id: { type: DataTypes.INTEGER, allowNull: false },
  reported_by: { type: DataTypes.INTEGER, allowNull: false },
  investigated_by: { type: DataTypes.INTEGER, allowNull: true },
  incident_title: { type: DataTypes.STRING(150), allowNull: false },
  incident_description: { type: DataTypes.TEXT, allowNull: false },
  incident_type: { type: DataTypes.ENUM('Injury', 'Near Miss', 'Equipment Accident', 'Property Damage', 'Other', 'Other'), allowNull: false },
  severity_level: { type: DataTypes.ENUM('Low', 'Medium', 'High', 'Critical', 'Medium'), allowNull: false },
  incident_date: { type: DataTypes.DATE, allowNull: false },
  incident_location: { type: DataTypes.STRING(255), allowNull: true },
  incident_status: { type: DataTypes.ENUM('Reported', 'Under Investigation', 'Resolved', 'Closed', 'Reported'), allowNull: false },
  immediate_action: { type: DataTypes.TEXT, allowNull: true },
  investigation_findings: { type: DataTypes.TEXT, allowNull: true },
  preventive_measures: { type: DataTypes.TEXT, allowNull: true },
  resolved_at: { type: DataTypes.DATE, allowNull: true },
  created_at: { type: DataTypes.DATE, allowNull: false },
  updated_at: { type: DataTypes.DATE, allowNull: false }
}, { tableName: 'safety_incidents', timestamps: false });
