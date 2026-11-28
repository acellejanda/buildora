import { DataTypes } from "sequelize";
import { sequelize } from "../db.js";

export const TaskAssignment = sequelize.define("TaskAssignment", {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  task_id: { type: DataTypes.INTEGER, allowNull: false },
  worker_id: { type: DataTypes.INTEGER, allowNull: false },
  assigned_by: { type: DataTypes.INTEGER, allowNull: false },
  assigned_date: { type: DataTypes.DATEONLY, allowNull: false },
  assignment_status: {
    type: DataTypes.ENUM("Assigned", "In Progress", "Completed", "Removed"),
    allowNull: false
  },
  remarks: DataTypes.TEXT,
  created_at: { type: DataTypes.DATE, allowNull: false },
  updated_at: { type: DataTypes.DATE, allowNull: false }
}, {
  tableName: "task_assignments",
  timestamps: false
});

export default TaskAssignment;