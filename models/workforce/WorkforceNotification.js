import { DataTypes } from 'sequelize';
import { sequelize } from '../db.js';

export const WorkforceNotification = sequelize.define('WorkforceNotification', {
  workerId: { type: DataTypes.INTEGER, allowNull: false },
  title: { type: DataTypes.STRING(160), allowNull: false },
  message: { type: DataTypes.TEXT, allowNull: false },
  readAt: { type: DataTypes.DATE }
}, { tableName: 'workforce_notifications', underscored: true });
