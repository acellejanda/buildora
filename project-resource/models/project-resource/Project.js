import { DataTypes as T } from "sequelize";
import { sequelize } from "../db.js";

export const Project = sequelize.define("Project", {
  id: { type: T.INTEGER, primaryKey: true, autoIncrement: true },
  project_code: T.STRING(30),
  project_name: T.STRING(150),
  description: T.TEXT,
  client_name: T.STRING(150),
  location: T.STRING(255),
  start_date: T.DATEONLY,
  expected_end_date: T.DATEONLY,
  actual_end_date: T.DATEONLY,
  project_status: T.ENUM(
    "Planning", "Ongoing", "On Hold", "Completed", "Cancelled"
  ),
  project_manager_id: T.INTEGER,
  created_at: T.DATE,
  updated_at: T.DATE
}, {
  tableName: "projects",
  timestamps: false
});

export default Project;