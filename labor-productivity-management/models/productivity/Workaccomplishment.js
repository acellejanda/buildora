
/*
  MIT License

  Copyright (c) 2025 Christian I. Cabrera
  XianFire Framework
  Mindoro State University - Philippines

  Permission is hereby granted, free of charge, to any person
  obtaining a copy of this software and associated documentation
  files (the "Software"), to deal in the Software without
  restriction, including without limitation the rights to use,
  copy, modify, merge, publish, distribute, sublicense, and/or
  sell copies of the Software, subject to the MIT License.
*/

import { DataTypes } from "sequelize";
import { sequelize } from "../db.js";

// ==========================================
// BUILDORA - WORK ACCOMPLISHMENT MODEL
// Compatible with buildora_system (67 tables)
// ==========================================

export const WorkAccomplishment = sequelize.define(
  "WorkAccomplishment",
  {
    id: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true
    },

    target_id: {
      type: DataTypes.INTEGER,
      allowNull: false
    },

    worker_id: {
      type: DataTypes.INTEGER,
      allowNull: false
    },

    accomplishment_date: {
      type: DataTypes.DATEONLY,
      allowNull: false
    },

    completed_quantity: {
      type: DataTypes.DECIMAL(10, 2),
      allowNull: false,
      validate: {
        min: 0.01
      }
    },

    work_hours: {
      type: DataTypes.DECIMAL(5, 2),
      allowNull: false,
      validate: {
        min: 0.01,
        max: 24
      }
    },

    accomplishment_status: {
      type: DataTypes.ENUM(
        "Submitted",
        "Verified",
        "Rejected"
      ),
      allowNull: false,
      defaultValue: "Submitted"
    },

    verified_by: {
      type: DataTypes.INTEGER,
      allowNull: true,
      defaultValue: null
    },

    verified_at: {
      type: DataTypes.DATE,
      allowNull: true,
      defaultValue: null
    },

    remarks: {
      type: DataTypes.TEXT,
      allowNull: true
    }
  },
  {
    tableName: "work_accomplishments",

    // Match actual MySQL timestamp columns
    timestamps: true,

    createdAt: "created_at",
    updatedAt: "updated_at",

    // Preserve the original column names
    underscored: true,

    // Do not automatically rename the table
    freezeTableName: true
  }
);

export default WorkAccomplishment;
