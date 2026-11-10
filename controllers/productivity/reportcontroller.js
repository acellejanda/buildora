/*
    MIT License
    
    Copyright (c) 2025 Christian I. Cabrera || XianFire Framework
    Mindoro State University - Philippines

    Permission is hereby granted, free of charge, to any person obtaining a copy
    of this software and associated documentation files (the "Software"), to deal
    in the Software without restriction, including without limitation the rights
    to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
    copies of the Software, and to permit persons to whom the Software is
    furnished to do so, subject to the following conditions:

    The above copyright notice and this permission notice shall be included in all
    copies or substantial portions of the Software.

    THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
    IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
    FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
    AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
    LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
    OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
    SOFTWARE.
    */

import { Op } from "sequelize";

import Task from "../../models/productivity/Task.js";
import Worker from "../../models/productivity/Worker.js";
import WorkLog from "../../models/productivity/WorkLog.js";

// ==========================================
// BUILDORA - PRODUCTIVITY REPORT CONTROLLER
// ==========================================

const validDate = value => {
  if (typeof value !== "string" ||
      !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const date = new Date(value + "T00:00:00Z");

  return !Number.isNaN(date.getTime()) &&
    date.toISOString().slice(0, 10) === value;
};

// ==========================================
// GENERATE REPORT DATA
// ==========================================

const generateReport = async (query = {}) => {
  const { startDate, endDate } = query;

  if ((startDate && !validDate(startDate)) ||
      (endDate && !validDate(endDate))) {
    const error = new Error("Invalid date filter.");
    error.status = 400;
    throw error;
  }

  if (startDate && endDate && startDate > endDate) {
    const error = new Error(
      "Start date cannot exceed end date."
    );
    error.status = 400;
    throw error;
  }

  const where = {};

  if (startDate || endDate) {
    where.workDate = {};

    if (startDate) where.workDate[Op.gte] = startDate;
    if (endDate) where.workDate[Op.lte] = endDate;
  }

  const [tasks, workers, logs] = await Promise.all([
    Task.findAll(),
    Worker.findAll(),
    WorkLog.findAll({ where })
  ]);

  const totalTasks = tasks.length;

  const countTasks = status =>
    tasks.filter(t => t.status === status).length;

  const completedTasks = countTasks("Completed");

  const totalHours = logs.reduce(
    (total, log) => total + Number(log.hoursWorked || 0),
    0
  );

  const workerPerformance = workers.map(worker => {
    const workerLogs = logs.filter(
      log => Number(log.workerId) === Number(worker.id)
    );

    const completedLogs = workerLogs.filter(
      log => log.status === "Completed"
    ).length;

    const hours = workerLogs.reduce(
      (total, log) => total + Number(log.hoursWorked || 0),
      0
    );

    return {
      workerId: worker.id,
      workerName: worker.name,
      totalWorkLogs: workerLogs.length,
      completedWorkLogs: completedLogs,
      totalHours: Number(hours.toFixed(2))
    };
  });

  return {
    period: {
      startDate: startDate || null,
      endDate: endDate || null
    },

    summary: {
      totalTasks,
      pendingTasks: countTasks("Pending"),
      inProgressTasks: countTasks("In Progress"),
      completedTasks,
      completionRate: totalTasks
        ? Number(
            ((completedTasks / totalTasks) * 100).toFixed(2)
          )
        : 0,
      totalWorkers: workers.length,
      totalWorkLogs: logs.length,
      totalHours: Number(totalHours.toFixed(2))
    },

    workerPerformance
  };
};

// ==========================================
// GET PRODUCTIVITY REPORT
// ==========================================

export const getProductivityReport = async (req, res) => {
  try {
    const report = await generateReport(req.query);

    return res.status(200).json({
      success: true,
      message: "Productivity report generated successfully.",
      data: report
    });

  } catch (error) {
    console.error("[PRODUCTIVITY] Reports:", error);

    return res.status(error.status || 500).json({
      success: false,
      message: error.status
        ? error.message
        : "Failed to generate productivity report."
    });
  }
};

// ==========================================
// EXPORT REPORT TO CSV
// ==========================================

const escapeCSV = value => {
  let text = String(value ?? "");

  if (/^\s*[=+\-@]/.test(text)) {
    text = "'" + text;
  }

  return `"${text.replace(/"/g, '""')}"`;
};

export const exportProductivityReport = async (req, res) => {
  try {
    const report = await generateReport(req.query);

    const rows = [
      ["BUILDORA Productivity Report"],
      ["Start Date", report.period.startDate || "All"],
      ["End Date", report.period.endDate || "All"],
      [],
      ["Metric", "Value"],
      ...Object.entries(report.summary),
      [],
      [
        "Worker ID",
        "Worker Name",
        "Work Logs",
        "Completed Logs",
        "Hours Worked"
      ],
      ...report.workerPerformance.map(worker => [
        worker.workerId,
        worker.workerName,
        worker.totalWorkLogs,
        worker.completedWorkLogs,
        worker.totalHours
      ])
    ];

    const csv = rows
      .map(row => row.map(escapeCSV).join(","))
      .join("\r\n");

    res.setHeader(
      "Content-Type",
      "text/csv; charset=utf-8"
    );

    res.setHeader(
      "Content-Disposition",
      'attachment; filename="buildora-productivity-report.csv"'
    );

    return res.send("\uFEFF" + csv);

  } catch (error) {
    console.error("[PRODUCTIVITY] Export Report:", error);

    return res.status(error.status || 500).json({
      success: false,
      message: error.status
        ? error.message
        : "Failed to export report."
    });
  }
};
