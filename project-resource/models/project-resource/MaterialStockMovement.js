import { DataTypes } from "sequelize";
import { sequelize } from "../db.js";

export const MaterialStockMovement = sequelize.define("MaterialStockMovement", {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  material_id: { type: DataTypes.INTEGER, allowNull: false },
  project_id: DataTypes.INTEGER,
  recorded_by: { type: DataTypes.INTEGER, allowNull: false },
  movement_type: {
    type: DataTypes.ENUM("Stock In", "Stock Out", "Adjustment", "Return"),
    allowNull: false
  },
  quantity: { type: DataTypes.DECIMAL(12, 2), allowNull: false },
  movement_date: { type: DataTypes.DATE, allowNull: false },
  reference_number: DataTypes.STRING(100),
  remarks: DataTypes.TEXT,
  created_at: { type: DataTypes.DATE, allowNull: false }
}, {
  tableName: "material_stock_movements",
  timestamps: false
});

export default MaterialStockMovement;