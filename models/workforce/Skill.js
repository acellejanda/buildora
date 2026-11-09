import { DataTypes } from 'sequelize';
import { sequelize } from '../db.js';

export const Skill = sequelize.define('Skill', {
  skillName:   { type: DataTypes.STRING(100), allowNull: false },
  description: { type: DataTypes.TEXT }
}, { tableName: 'skills', underscored: true });