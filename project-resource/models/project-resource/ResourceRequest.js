import { DataTypes as T } from "sequelize";
import { sequelize } from "../db.js";

export const ResourceRequest = sequelize.define("ResourceRequest", {
  id: { type: T.INTEGER, primaryKey: true, autoIncrement: true },
  request_code: T.STRING(50),
  project_id: T.INTEGER,
  requested_by: T.INTEGER,
  request_date: T.DATEONLY,
  needed_date: T.DATEONLY,
  request_status: T.ENUM(
    "Pending", "Approved", "Rejected",
    "Partially Fulfilled", "Fulfilled", "Cancelled"
  ),
  priority: T.ENUM("Low", "Medium", "High", "Urgent"),
  approved_by: T.INTEGER,
  approved_at: T.DATE,
  purpose: T.TEXT,
  remarks: T.TEXT,
  created_at: T.DATE,
  updated_at: T.DATE
}, {
  tableName: "resource_requests",
  timestamps: false
});

export default ResourceRequest;