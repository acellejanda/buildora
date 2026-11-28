import { DataTypes as T } from "sequelize";
import { sequelize } from "../db.js";

export const EquipmentAllocation = sequelize.define(
  "EquipmentAllocation",
  {
    id: { type: T.INTEGER, primaryKey: true, autoIncrement: true },
    equipment_id: T.INTEGER,
    project_id: T.INTEGER,
    allocated_by: T.INTEGER,
    assigned_to: T.INTEGER,
    allocation_date: T.DATEONLY,
    expected_return_date: T.DATEONLY,
    actual_return_date: T.DATEONLY,
    allocation_status: T.ENUM(
      "Allocated", "In Use", "Returned", "Cancelled"
    ),
    condition_on_release: T.STRING(100),
    condition_on_return: T.STRING(100),
    remarks: T.TEXT,
    created_at: T.DATE,
    updated_at: T.DATE
  },
  {
    tableName: "equipment_allocations",
    timestamps: false
  }
);

export default EquipmentAllocation;