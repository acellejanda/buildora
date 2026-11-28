import { DataTypes } from 'sequelize';
import { sequelize } from '../db.js';

export const WorkerCertification = sequelize.define('WorkerCertification', {
  id: { type: DataTypes.INTEGER, allowNull: false, primaryKey: true, autoIncrement: true },
  worker_id: { type: DataTypes.INTEGER, allowNull: false },
  certification_name: { type: DataTypes.STRING(150), allowNull: false },
  certificate_number: { type: DataTypes.STRING(100), allowNull: true },
  issuing_organization: { type: DataTypes.STRING(150), allowNull: true },
  issue_date: { type: DataTypes.DATEONLY, allowNull: false },
  expiration_date: { type: DataTypes.DATEONLY, allowNull: true },
  certification_status: { type: DataTypes.ENUM('Active', 'Expired', 'Revoked', 'Active'), allowNull: false },
  certificate_file: { type: DataTypes.STRING(255), allowNull: true },
  remarks: { type: DataTypes.TEXT, allowNull: true },
  created_at: { type: DataTypes.DATE, allowNull: false },
  updated_at: { type: DataTypes.DATE, allowNull: false }
}, { tableName: 'worker_certifications', timestamps: false });
