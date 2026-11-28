import { DataTypes } from 'sequelize';
import { sequelize } from '../db.js';
export const Skill = sequelize.define('WorkforceSkill', {
  skill_name: { type: DataTypes.STRING(100), allowNull: false }, description: DataTypes.TEXT
}, { tableName: 'skills', underscored: true });
export const Certification = sequelize.define('WorkforceCertification', {
  worker_id: { type: DataTypes.INTEGER, allowNull: false },
  certification_name: { type: DataTypes.STRING(150), allowNull: false },
  certificate_number: DataTypes.STRING(100), issuing_organization: DataTypes.STRING(150),
  issue_date: { type: DataTypes.DATEONLY, allowNull: false }, expiration_date: DataTypes.DATEONLY,
  certification_status: DataTypes.ENUM('Active', 'Expired', 'Revoked'), remarks: DataTypes.TEXT
}, { tableName: 'worker_certifications', underscored: true });
const WorkerSkill = sequelize.define('WorkerSkill', {
  worker_id: { type: DataTypes.INTEGER, allowNull: false },
  skill_id: { type: DataTypes.INTEGER, allowNull: false },
  proficiency_level: DataTypes.ENUM('Beginner', 'Intermediate', 'Advanced'),
  years_experience: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 }
}, { tableName: 'worker_skills', underscored: true });
export default WorkerSkill;
