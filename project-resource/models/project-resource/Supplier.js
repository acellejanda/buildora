import { DataTypes as T } from "sequelize";
import { sequelize } from "../db.js";

export const Supplier = sequelize.define("Supplier", {
  id: { type: T.INTEGER, primaryKey: true, autoIncrement: true },
  supplier_code: T.STRING(50),
  supplier_name: T.STRING(150),
  contact_person: T.STRING(150),
  contact_number: T.STRING(30),
  email: T.STRING(150),
  address: T.TEXT,
  supplier_status: T.ENUM("Active", "Inactive"),
  notes: T.TEXT,
  created_at: T.DATE,
  updated_at: T.DATE
}, {
  tableName: "suppliers",
  timestamps: false
});

export default Supplier;