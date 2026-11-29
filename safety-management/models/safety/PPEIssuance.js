import { DataTypes } from 'sequelize';
import { sequelize } from '../db.js';

export const PPEIssuance = sequelize.define('PPEIssuance', {
  id: { type: DataTypes.INTEGER, allowNull: false, primaryKey: true, autoIncrement: true },
  worker_id: { type: DataTypes.INTEGER, allowNull: false },
  issued_by: { type: DataTypes.INTEGER, allowNull: false },
  ppe_name: { type: DataTypes.STRING(150), allowNull: false },
  quantity: { type: DataTypes.INTEGER, allowNull: false },
  issue_date: { type: DataTypes.DATEONLY, allowNull: false },
  return_date: { type: DataTypes.DATEONLY, allowNull: true },
  ppe_condition: { type: DataTypes.ENUM('New', 'Good', 'Damaged', 'Lost', 'New'), allowNull: false },
  issuance_status: { type: DataTypes.ENUM('Issued', 'Returned', 'Replaced', 'Lost', 'Issued'), allowNull: false },
  remarks: { type: DataTypes.TEXT, allowNull: true },
  created_at: { type: DataTypes.DATE, allowNull: false },
  updated_at: { type: DataTypes.DATE, allowNull: false }
}, { tableName: 'ppe_issuances', timestamps: false });
