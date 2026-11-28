import { DataTypes as T } from "sequelize";
import { sequelize } from "../db.js";

export const ProjectTask = sequelize.define("ProjectTask", {
  id: { type: T.INTEGER, primaryKey: true, autoIncrement: true },
  project_id: T.INTEGER,
  milestone_id: T.INTEGER,
  created_by: T.INTEGER,
  task_name: T.STRING(150),
  task_description: T.TEXT,
  start_date: T.DATEONLY,
  due_date: T.DATEONLY,
  priority: T.ENUM("Low", "Medium", "High", "Critical"),
  task_status: T.ENUM(
    "Pending", "In Progress", "Completed", "On Hold", "Cancelled"
  ),
  progress_percentage: T.DECIMAL(5, 2),
  created_at: T.DATE,
  updated_at: T.DATE
}, {
  tableName: "project_tasks",
  timestamps: false
});

export default ProjectTask;