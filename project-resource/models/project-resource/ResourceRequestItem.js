import { DataTypes as T } from "sequelize";
import { sequelize } from "../db.js";

export const ResourceRequestItem = sequelize.define(
  "ResourceRequestItem",
  {
    id: { type: T.INTEGER, primaryKey: true, autoIncrement: true },
    request_id: T.INTEGER,
    resource_type: T.ENUM("Material", "Equipment"),
    material_id: T.INTEGER,
    equipment_id: T.INTEGER,
    requested_quantity: T.DECIMAL(12, 2),
    approved_quantity: T.DECIMAL(12, 2),
    fulfilled_quantity: T.DECIMAL(12, 2),
    remarks: T.TEXT,
    created_at: T.DATE,
    updated_at: T.DATE
  },
  {
    tableName: "resource_request_items",
    timestamps: false
  }
);

export default ResourceRequestItem;