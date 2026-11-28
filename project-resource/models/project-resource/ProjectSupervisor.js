import { DataTypes as T } from "sequelize";
import { sequelize } from "../db.js";

export const ProjectSupervisor = sequelize.define("ProjectSupervisor", {
  id: { type: T.INTEGER, primaryKey: true, autoIncrement: true },
  project_id: T.INTEGER,
  supervisor_id: T.INTEGER,
  assigned_date: T.DATEONLY,
  end_date: T.DATEONLY,
  assignment_status: T.ENUM("Active", "Completed", "Removed"),
  created_at: T.DATE,
  updated_at: T.DATE
}, {
  tableName: "project_supervisors",
  timestamps: false
});

export default ProjectSupervisor;