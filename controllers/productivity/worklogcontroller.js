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

import WorkLog from "../../models/productivity/WorkLog.js";
import Task from "../../models/productivity/Task.js";
import Worker from "../../models/productivity/Worker.js";

// ==========================================
// BUILDORA - WORK LOG CONTROLLER
// ==========================================

const allowedStatuses = [
  "Pending",
  "In Progress",
  "Completed"
];

const validDate = (value) => {
  if (typeof value !== "string" ||
      !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const date = new Date(value + "T00:00:00Z");

  return !Number.isNaN(date.getTime()) &&
    date.toISOString().slice(0, 10) === value;
};

const validateLog = async (body = {}) => {
  const {
    taskId,
    workerId,
    workDate,
    hoursWorked,
    description,
    status = "Pending"
  } = body;

  const task = Number(taskId);
  const worker = Number(workerId);
  const hours = Number(hoursWorked);

  if (!Number.isSafeInteger(task) || task <= 0 ||
      !Number.isSafeInteger(worker) || worker <= 0) {
    return { error: "Valid task and worker are required." };
  }

  if (!validDate(workDate)) {
    return { error: "Valid work date is required." };
  }

  if (hoursWorked == null || hoursWorked === "" ||
      !Number.isFinite(hours) || hours <= 0 || hours > 24 ||
      Math.abs(hours * 100 - Math.round(hours * 100)) > 1e-8) {
    return {
      error: "Hours worked must be between 0.01 and 24."
    };
  }

  if (!allowedStatuses.includes(status)) {
    return { error: "Invalid work log status." };
  }

  if (description != null &&
      typeof description !== "string") {
    return { error: "Description must be text." };
  }

  const [existingTask, existingWorker] = await Promise.all([
    Task.findByPk(task),
    Worker.findByPk(worker)
  ]);

  if (!existingTask || !existingWorker) {
    return {
      error: "Selected task or worker does not exist."
    };
  }

  return {
    data: {
      taskId: task,
      workerId: worker,
      workDate,
      hoursWorked: hours,
      description: description?.trim() || null,
      status
    }
  };
};

// ==========================================
// GET ALL WORK LOGS
// ==========================================

export const getWorkLogs = async (req, res) => {
  try {
    const { startDate, endDate } = req.query;

    if ((startDate && !validDate(startDate)) ||
        (endDate && !validDate(endDate))) {
      return res.status(400).json({
        success: false,
        message: "Invalid date filter."
      });
    }

    if (startDate && endDate && startDate > endDate) {
      return res.status(400).json({
        success: false,
        message: "Start date cannot exceed end date."
      });
    }

    const where = {};

    if (startDate || endDate) {
      where.workDate = {};

      if (startDate) {
        where.workDate[Op.gte] = startDate;
      }

      if (endDate) {
        where.workDate[Op.lte] = endDate;
      }
    }

    const [logs, tasks, workers] = await Promise.all([
      WorkLog.findAll({
        where,
        order: [
          ["workDate", "DESC"],
          ["id", "DESC"]
        ]
      }),
      Task.findAll({
        attributes: ["id", "title"]
      }),
      Worker.findAll({
        attributes: ["id", "name"]
      })
    ]);

    const taskMap = new Map(
      tasks.map(t => [Number(t.id), t.title])
    );

    const workerMap = new Map(
      workers.map(w => [Number(w.id), w.name])
    );

    const data = logs.map(log => {
      const record = log.toJSON();

      return {
        ...record,
        taskTitle: taskMap.get(Number(record.taskId))
          || "Unknown Task",
        workerName: workerMap.get(Number(record.workerId))
          || "Unknown Worker"
      };
    });

    return res.status(200).json({
      success: true,
      message: "Work logs loaded successfully.",
      data
    });

  } catch (error) {
    console.error("[PRODUCTIVITY] Work Logs:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to load work logs."
    });
  }
};

// ==========================================
// CREATE WORK LOG
// ==========================================

export const createWorkLog = async (req, res) => {
  try {
    const validation = await validateLog(req.body);

    if (validation.error) {
      return res.status(400).json({
        success: false,
        message: validation.error
      });
    }

    const workLog = await WorkLog.create(validation.data);

    return res.status(201).json({
      success: true,
      message: "Work log created successfully.",
      data: workLog
    });

  } catch (error) {
    console.error("[PRODUCTIVITY] Create Work Log:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to create work log."
    });
  }
};

// ==========================================
// UPDATE WORK LOG
// ==========================================

export const updateWorkLog = async (req, res) => {
  try {
    const workLog = await WorkLog.findByPk(req.params.id);

    if (!workLog) {
      return res.status(404).json({
        success: false,
        message: "Work log not found."
      });
    }

    const validation = await validateLog(req.body);

    if (validation.error) {
      return res.status(400).json({
        success: false,
        message: validation.error
      });
    }

    await workLog.update(validation.data);

    return res.status(200).json({
      success: true,
      message: "Work log updated successfully.",
      data: workLog
    });

  } catch (error) {
    console.error("[PRODUCTIVITY] Update Work Log:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to update work log."
    });
  }
};

// ==========================================
// DELETE WORK LOG
// ==========================================

export const deleteWorkLog = async (req, res) => {
  try {
    const workLog = await WorkLog.findByPk(req.params.id);

    if (!workLog) {
      return res.status(404).json({
        success: false,
        message: "Work log not found."
      });
    }

    await workLog.destroy();

    return res.status(200).json({
      success: true,
      message: "Work log deleted successfully."
    });

  } catch (error) {
    console.error("[PRODUCTIVITY] Delete Work Log:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to delete work log."
    });
  }
};
