import { DataTypes } from 'sequelize';
import { sequelize } from '../db.js';

export const ProjectRef = sequelize.define('ProjectRef', {
  projectCode:   { type: DataTypes.STRING(30) },
  projectName:   { type: DataTypes.STRING(150) },
  projectStatus: { type: DataTypes.STRING(30) }
}, { tableName: 'projects', underscored: true });