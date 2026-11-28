import { DataTypes } from "sequelize";
import { sequelize } from "../db.js";

export const TaskUpdate = sequelize.define("TaskUpdate", {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  task_id: { type: DataTypes.INTEGER, allowNull: false },
  updated_by: { type: DataTypes.INTEGER, allowNull: false },
  progress_percentage: { type: DataTypes.DECIMAL(5, 2), allowNull: false },
  update_description: { type: DataTypes.TEXT, allowNull: false },
  update_date: { type: DataTypes.DATE, allowNull: false },
  remarks: DataTypes.TEXT,
  created_at: { type: DataTypes.DATE, allowNull: false }
}, {
  tableName: "task_updates",
  timestamps: false
});

export default TaskUpdate;