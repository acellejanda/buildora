
import express from "express";

// ======================================
// TASK CONTROLLER
// ======================================

import {
  tasksPage,
  createTask
} from "../../controllers/productivity/taskController.js";

// ======================================
// WORKER CONTROLLER
// ======================================

import {
  workersPage,
  createWorker
} from "../../controllers/productivity/workerController.js";

// ======================================
// WORK LOG CONTROLLER
// ======================================

import {
  getWorkLogs,
  createWorkLog,
  updateWorkLog,
  deleteWorkLog
} from "../../controllers/productivity/worklogcontroller.js";

// ======================================
// REPORT CONTROLLER
// ======================================

import {
  getProductivityReport,
  exportProductivityReport
} from "../../controllers/productivity/reportcontroller.js";

// ======================================
// INITIALIZE PRODUCTIVITY ROUTER
// ======================================

const router = express.Router();

// ======================================
// PRODUCTIVITY DASHBOARD
// ======================================

router.get("/", (req, res) => {
  return res.render("productivity/dashboard", {
    title: "BUILDORA | Productivity Dashboard"
  });
});

// ======================================
// PRODUCTIVITY PAGES
// ======================================

// Task Management Page
router.get("/tasks", (req, res) => {
  return res.render("productivity/dashboard", {
    title: "BUILDORA | Task Management"
  });
});

// Work Logs Page
router.get("/worklogs", (req, res) => {
  return res.render("productivity/worklogs", {
    title: "BUILDORA | Work Logs Management"
  });
});

// Productivity Reports Page
router.get("/reports", (req, res) => {
  return res.render("productivity/reports", {
    title: "BUILDORA | Productivity Reports"
  });
});

// ======================================
// TASK MANAGEMENT API
// ======================================

// GET ALL TASKS
router.get("/api/tasks", tasksPage);

// CREATE NEW TASK
router.post("/api/tasks", createTask);

// ======================================
// WORKER MANAGEMENT API
// ======================================

// GET ALL WORKERS
router.get("/api/workers", workersPage);

// CREATE NEW WORKER
router.post("/api/workers", createWorker);

// ======================================
// WORK LOG MANAGEMENT API
// ======================================

// GET ALL WORK LOGS
router.get("/api/worklogs", getWorkLogs);

// CREATE NEW WORK LOG
router.post("/api/worklogs", createWorkLog);

// UPDATE EXISTING WORK LOG
router.put("/api/worklogs/:id", updateWorkLog);

// DELETE EXISTING WORK LOG
router.delete("/api/worklogs/:id", deleteWorkLog);

// ======================================
// PRODUCTIVITY REPORTS API
// ======================================

// GENERATE PRODUCTIVITY REPORT
router.get(
  "/api/reports",
  getProductivityReport
);

// EXPORT PRODUCTIVITY REPORT TO CSV
router.get(
  "/api/reports/export",
  exportProductivityReport
);

// ======================================
// EXPORT ROUTER
// ======================================

export default router;
