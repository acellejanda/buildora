import { DataTypes } from "sequelize";
import { sequelize } from "../db.js";

export const MaterialReceiptItem = sequelize.define("MaterialReceiptItem", {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  receipt_id: { type: DataTypes.INTEGER, allowNull: false },
  material_id: { type: DataTypes.INTEGER, allowNull: false },
  ordered_quantity: { type: DataTypes.DECIMAL(12, 2), allowNull: false },
  received_quantity: { type: DataTypes.DECIMAL(12, 2), allowNull: false },
  unit_cost: { type: DataTypes.DECIMAL(12, 2), allowNull: false },
  total_cost: {
    type: DataTypes.DECIMAL(14, 2),
    set() {
      throw new Error("Generated database column is read-only");
    }
  },
  item_condition: {
    type: DataTypes.ENUM("Good", "Damaged", "Rejected"),
    allowNull: false
  },
  remarks: DataTypes.TEXT,
  created_at: { type: DataTypes.DATE, allowNull: false },
  updated_at: { type: DataTypes.DATE, allowNull: false }
}, {
  tableName: "material_receipt_items",
  timestamps: false
});

export default MaterialReceiptItem;