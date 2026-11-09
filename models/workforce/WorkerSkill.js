import { DataTypes } from 'sequelize';
import { sequelize } from '../db.js';

export const WorkerSkill = sequelize.define('WorkerSkill', {
  workerId:         { type: DataTypes.INTEGER, allowNull: false },
  skillId:          { type: DataTypes.INTEGER, allowNull: false },
  proficiencyLevel: { type: DataTypes.ENUM('Beginner', 'Intermediate', 'Advanced'), defaultValue: 'Beginner' },
  yearsExperience:  { type: DataTypes.INTEGER, defaultValue: 0 }
}, { tableName: 'worker_skills', underscored: true });