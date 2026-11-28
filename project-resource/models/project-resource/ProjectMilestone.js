import { DataTypes as T } from "sequelize";
import { sequelize } from "../db.js";

export const ProjectMilestone = sequelize.define("ProjectMilestone", {
  id: { type: T.INTEGER, primaryKey: true, autoIncrement: true },
  project_id: T.INTEGER,
  milestone_name: T.STRING(150),
  description: T.TEXT,
  target_date: T.DATEONLY,
  completed_date: T.DATEONLY,
  milestone_status: T.ENUM(
    "Pending", "In Progress", "Completed", "Delayed", "Cancelled"
  ),
  progress_percentage: T.DECIMAL(5, 2),
  created_at: T.DATE,
  updated_at: T.DATE
}, {
  tableName: "project_milestones",
  timestamps: false
});

export default ProjectMilestone;