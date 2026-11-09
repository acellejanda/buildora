import { DataTypes } from 'sequelize';
import { sequelize } from '../db.js';

export const Attendance = sequelize.define('Attendance', {
  workerId:           { type: DataTypes.INTEGER, allowNull: false },
  scheduleId:         { type: DataTypes.INTEGER },
  attendanceDate:     { type: DataTypes.DATEONLY, allowNull: false },
  timeIn:             { type: DataTypes.DATE },
  timeOut:            { type: DataTypes.DATE },
  totalWorkHours:     { type: DataTypes.DECIMAL(5, 2), defaultValue: 0 },
  attendanceStatus:   { type: DataTypes.ENUM('Present', 'Absent', 'Late', 'Half Day', 'On Leave'), defaultValue: 'Absent' },
  verificationStatus: { type: DataTypes.ENUM('Pending', 'Verified', 'Rejected'), defaultValue: 'Pending' },
  verifiedBy:         { type: DataTypes.INTEGER },
  verifiedAt:         { type: DataTypes.DATE },
  remarks:            { type: DataTypes.TEXT }
}, { tableName: 'attendance', underscored: true });