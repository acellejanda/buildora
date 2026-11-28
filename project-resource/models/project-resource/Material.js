import { DataTypes as T } from "sequelize";
import { sequelize } from "../db.js";

export const Material = sequelize.define("Material", {
  id: { type: T.INTEGER, primaryKey: true, autoIncrement: true },
  material_code: T.STRING(50),
  material_name: T.STRING(150),
  description: T.TEXT,
  category: T.STRING(100),
  unit_of_measure: T.STRING(50),
  current_stock: T.DECIMAL(12, 2),
  minimum_stock: T.DECIMAL(12, 2),
  unit_cost: T.DECIMAL(12, 2),
  material_status: T.ENUM("Active", "Inactive"),
  created_at: T.DATE,
  updated_at: T.DATE
}, {
  tableName: "materials",
  timestamps: false
});

export default Material;