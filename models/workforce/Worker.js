
import { DataTypes } from "sequelize";
import { sequelize } from "../db.js";

// ========================================
// BUILDORA WORKFORCE MANAGEMENT
// WORKER MODEL
// ========================================

const Worker = sequelize.define(
  "Worker",
  {
    id: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true
    },

    user_id: {
      type: DataTypes.INTEGER,
      allowNull: true,
      unique: true
    },

    worker_code: {
      type: DataTypes.STRING(30),
      allowNull: false,
      unique: true
    },

    first_name: {
      type: DataTypes.STRING(100),
      allowNull: false
    },

    middle_name: {
      type: DataTypes.STRING(100),
      allowNull: true
    },

    last_name: {
      type: DataTypes.STRING(100),
      allowNull: false
    },

    contact_number: {
      type: DataTypes.STRING(20),
      allowNull: true
    },

    address: {
      type: DataTypes.TEXT,
      allowNull: true
    },

    date_of_birth: {
      type: DataTypes.DATEONLY,
      allowNull: true
    },

    employment_type: {
      type: DataTypes.ENUM(
        "Regular",
        "Contractual",
        "Daily"
      ),
      allowNull: false,
      defaultValue: "Daily"
    },

    hire_date: {
      type: DataTypes.DATEONLY,
      allowNull: false
    },

    employment_status: {
      type: DataTypes.ENUM(
        "Active",
        "Inactive",
        "Terminated"
      ),
      allowNull: false,
      defaultValue: "Active"
    }
  },
  {
    tableName: "workers",
    freezeTableName: true,
    timestamps: true,
    underscored: true
  }
);

// Support both named and default imports.
export { Worker };
export default Worker;