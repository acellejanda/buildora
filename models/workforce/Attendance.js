
import { DataTypes, Model } from "sequelize";
import { sequelize } from "../db.js";

class Attendance extends Model {}

// Store attendance clock values in Philippine time while keeping API Dates
// as actual UTC instants. The shared database connection uses UTC.
const manilaClock = field => ({
  type: DataTypes.DATE,
  allowNull: true,
  set(value) {
    this.setDataValue(field, value == null ? null : new Date(+new Date(value) + 8 * 3600000));
  },
  get() {
    const value = this.getDataValue(field);
    return value == null ? null : new Date(+new Date(value) - 8 * 3600000);
  }
});

Attendance.init(
  {
    id: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true
    },

    worker_id: {
      type: DataTypes.INTEGER,
      allowNull: false
    },

    schedule_id: {
      type: DataTypes.INTEGER,
      allowNull: true
    },

    attendance_date: {
      type: DataTypes.DATEONLY,
      allowNull: false
    },

    time_in: manilaClock('time_in'),

    time_out: manilaClock('time_out'),

    total_work_hours: {
      type: DataTypes.DECIMAL(5, 2),
      allowNull: false,
      defaultValue: 0
    },

    attendance_status: {
      type: DataTypes.ENUM(
        "Present",
        "Absent",
        "Late",
        "Half Day",
        "On Leave"
      ),
      allowNull: false,
      defaultValue: "Absent"
    },

    verification_status: {
      type: DataTypes.ENUM(
        "Pending",
        "Verified",
        "Rejected"
      ),
      allowNull: false,
      defaultValue: "Pending"
    },

    verified_by: {
      type: DataTypes.INTEGER,
      allowNull: true
    },

    verified_at: {
      type: DataTypes.DATE,
      allowNull: true
    },

    remarks: {
      type: DataTypes.TEXT,
      allowNull: true
    }
  },
  {
    sequelize,
    modelName: "Attendance",
    tableName: "attendance",
    timestamps: true,
    underscored: true
  }
);

export { Attendance };
export default Attendance;
