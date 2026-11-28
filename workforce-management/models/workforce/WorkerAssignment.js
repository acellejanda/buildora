import { DataTypes } from 'sequelize';
import { sequelize } from '../db.js';
const WorkerAssignment = sequelize.define('WorkerAssignment', {
  worker_id: { type: DataTypes.INTEGER, allowNull: false },
  project_id: { type: DataTypes.INTEGER, allowNull: false },
  assigned_by: DataTypes.INTEGER,
  assignment_date: { type: DataTypes.DATEONLY, allowNull: false },
  start_date: { type: DataTypes.DATEONLY, allowNull: false },
  end_date: DataTypes.DATEONLY,
  assignment_status: DataTypes.ENUM('Assigned', 'In Progress', 'Completed', 'Cancelled'),
  notes: DataTypes.TEXT
}, { tableName: 'worker_assignments', underscored: true });
export default WorkerAssignment;
