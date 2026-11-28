import { DataTypes as T } from "sequelize";
import { sequelize } from "../db.js";

export const Equipment = sequelize.define("Equipment", {
  id: { type: T.INTEGER, primaryKey: true, autoIncrement: true },
  equipment_code: T.STRING(50),
  equipment_name: T.STRING(150),
  equipment_type: T.STRING(100),
  description: T.TEXT,
  brand: T.STRING(100),
  model: T.STRING(100),
  serial_number: T.STRING(100),
  purchase_date: T.DATEONLY,
  purchase_cost: T.DECIMAL(12, 2),
  equipment_status: T.ENUM(
    "Available", "In Use", "Under Maintenance", "Damaged", "Retired"
  ),
  condition_status: T.ENUM(
    "Excellent", "Good", "Fair", "Poor"
  ),
  last_maintenance_date: T.DATEONLY,
  next_maintenance_date: T.DATEONLY,
  created_at: T.DATE,
  updated_at: T.DATE
}, {
  tableName: "equipment",
  timestamps: false
});

export default Equipment;