import { notifications, supervisorNotifications, safetyReviews } from '../../controllers/workforce/notificationController.js';

import express from "express";

import {
  requireAuth,
  requireCsrf,
  getCsrfToken
} from "../../middleware/auth.js";

import {
  allowRoles,
  requirePermission
} from "../../middleware/role.js";

import {
  listWorkers,
  workerStatistics,
  createWorker,
  updateWorker,
  changeWorkerStatus,
  createWorkerAccount
} from "../../controllers/workforce/workerController.js";

import {
  listAttendance,
  createAttendance,
  updateAttendance,
  verifyAttendance,
  deleteAttendance
} from "../../controllers/workforce/attendanceController.js";

import { schedules, scheduleAssignments } from '../../controllers/workforce/scheduleController.js';
import { assignments } from '../../controllers/workforce/assignmentController.js';
import { skills, workerSkills, certifications } from '../../controllers/workforce/skillController.js';
import { reports } from '../../controllers/workforce/reportController.js';
import { lookups, workerPortal, supervisorApi } from '../../services/buildoraApi.js';
import { personalWorker, siteWorker } from '../../controllers/workforce/workerController.js';
import { personalAttendance, siteAttendance } from '../../controllers/workforce/attendanceController.js';
import { personalSchedule, siteSchedule } from '../../controllers/workforce/scheduleController.js';
import { personalAssignment, siteAssignment } from '../../controllers/workforce/assignmentController.js';
import { personalSkill } from '../../controllers/workforce/skillController.js';
import { personalReport, siteReport } from '../../controllers/workforce/reportController.js';
import { inventory as inventoryController } from '../../controllers/workforce/inventoryController.js';
import { fileURLToPath } from 'node:url';
const router = express.Router();

// Shared browser helpers and all Workforce role routes live in this file.
router.get('/ui.js', (req,res) => res.type('application/javascript').sendFile(fileURLToPath(new URL('../../views/workforce/ui.js', import.meta.url))));
const personalWorkerRoutes = express.Router();
personalWorkerRoutes.use(workerPortal.requireWorker);
for (const [path, handler] of Object.entries({
  profile:personalWorker.getProfile, dashboard:personalReport.getDashboard,
  attendance:personalAttendance.getAttendance, schedules:personalSchedule.getSchedules,
  assignments:personalAssignment.getAssignments, tasks:personalAssignment.getTasks,
  skills:personalSkill.getSkills, qualifications:personalSkill.getQualifications,
  notifications:personalWorker.getNotifications
})) personalWorkerRoutes.get('/'+path,handler);
personalWorkerRoutes.use((req,res)=>res.status(404).json({success:false,code:'NOT_FOUND',message:'Personal workforce endpoint not found.'}));
router.use('/api/me',personalWorkerRoutes);
const supervisorRoutes = express.Router();
supervisorRoutes.use(supervisorApi.requireSupervisor);
for (const [path, handler] of Object.entries({
  context:siteWorker.context, dashboard:siteReport.dashboard, workers:siteWorker.listWorkers,
  'eligible-workers':siteWorker.eligibleWorkers, attendance:siteAttendance.listAttendance,
  schedules:siteSchedule.listSchedules, assignments:siteAssignment.listAssignments,
  tasks:siteAssignment.listTasks, reports:siteReport.reports
})) supervisorRoutes.get('/'+path,handler);
supervisorRoutes.get('/notifications',supervisorNotifications);
supervisorRoutes.get('/workers/:id',siteWorker.workerDetails);
supervisorRoutes.post('/attendance',requireCsrf,siteAttendance.recordAttendance);
supervisorRoutes.use((req,res)=>res.status(req.method==='GET'?404:405).json({success:false,code:'UNSUPPORTED_REQUEST',message:'This site workforce operation is not available.'}));
router.use('/api/supervisor',supervisorRoutes);

// ========================================
// REQUIRE AUTHENTICATION
// ========================================

router.use(requireAuth);
router.get('/api/notifications', allowRoles('HR Manager'), notifications);
router.get('/api/inventory', allowRoles('HR Manager'), inventoryController.list);
router.post('/api/inventory', allowRoles('HR Manager'), requireCsrf, inventoryController.save);
router.put('/api/inventory/:id', allowRoles('HR Manager'), requireCsrf, inventoryController.save);
router.get('/api/inventory/reservations', allowRoles('HR Manager'), inventoryController.reservations);
router.post('/api/inventory/reservations', allowRoles('HR Manager'), requireCsrf, inventoryController.reserve);
router.patch('/api/inventory/reservations/:id/release', allowRoles('HR Manager'), requireCsrf, inventoryController.release);
router.get('/api/safety-reviews', allowRoles('HR Manager'), safetyReviews);
router.post('/api/workers/:id/account', requirePermission('users.manage'), requireCsrf, createWorkerAccount);
router.get('/api/workers/:id/schedule-assignments', allowRoles('HR Manager'), scheduleAssignments);
router.get('/api/lookups', allowRoles('HR Manager'), lookups);
router.get('/api/reports', allowRoles('HR Manager'), reports);
for (const [path, controller, removable] of [
  ['schedules', schedules, true], ['assignments', assignments, true],
  ['skills', skills, true], ['worker-skills', workerSkills, true], ['certifications', certifications, true]
]) {
  router.get(`/api/${path}`, allowRoles('HR Manager'), controller.list);
  router.post(`/api/${path}`, allowRoles('HR Manager'), requireCsrf, controller.save);
  router.put(`/api/${path}/:id`, allowRoles('HR Manager'), requireCsrf, controller.save);
  if (removable) router.delete(`/api/${path}/:id`, allowRoles('HR Manager'), requireCsrf, controller.remove);
}

// ========================================
// HR MANAGER WORKER API
// ========================================

// List workers
router.get(
  "/api/workers",
  allowRoles("HR Manager"),
  listWorkers
);

// Workforce statistics
router.get(
  "/api/workers/statistics",
  allowRoles("HR Manager"),
  workerStatistics
);

// Add worker
router.post(
  "/api/workers",
  allowRoles("HR Manager"),
  requireCsrf,
  createWorker
);

// Edit worker
router.put(
  "/api/workers/:id",
  allowRoles("HR Manager"),
  requireCsrf,
  updateWorker
);

// Activate or deactivate
router.patch(
  "/api/workers/:id/status",
  allowRoles("HR Manager"),
  requireCsrf,
  changeWorkerStatus
);


/*
==========================================
BUILDORA ATTENDANCE MANAGEMENT API
==========================================

Temporary access:
HR Manager only.

Site Supervisor access will be enabled
after assigned-worker authorization
has been implemented.
*/

// GET — View attendance records
router.get(
  "/api/attendance",
  allowRoles("HR Manager"),
  listAttendance
);

// POST — Record attendance
router.post(
  "/api/attendance",
  allowRoles("HR Manager"),
  requireCsrf,
  createAttendance
);

// PUT — Edit pending attendance
router.put(
  "/api/attendance/:id",
  allowRoles("HR Manager"),
  requireCsrf,
  updateAttendance
);

// PATCH — Verify or reject attendance
router.delete('/api/attendance/:id', allowRoles('HR Manager'), requireCsrf, deleteAttendance);

router.patch(
  "/api/attendance/:id/verify",
  allowRoles("HR Manager"),
  requireCsrf,
  verifyAttendance
);

// ========================================
// DASHBOARD RENDER HELPER
// ========================================

const renderDashboard = (view, role) => {
  return (req, res, next) => {
    try {
      const csrfToken = getCsrfToken(req);
      const welcomeMessage = req.session.welcomeMessage || null;
      delete req.session.welcomeMessage;

      req.session.save(error => {
        if (error) return next(error);

        res.set("Cache-Control", "no-store");

        return res.render(view, {
          title: `${role} Dashboard`,
          name: req.currentUser.name,
          role,
          welcomeMessage,
          csrfToken
        });
      });
    } catch (error) {
      return next(error);
    }
  };
};

// ========================================
// HR MANAGER DASHBOARD
// ========================================

router.get(
  "/hr-manager",
  allowRoles("HR Manager"),
  renderDashboard(
    "workforce/hr-manager",
    "HR Manager"
  )
);

// ========================================
// SITE SUPERVISOR DASHBOARD
// ========================================

router.get(
  "/site-supervisor",
  allowRoles("Site Supervisor"),
  renderDashboard(
    "workforce/site-supervisor",
    "Site Supervisor"
  )
);

// ========================================
// WORKER DASHBOARD
// ========================================

router.get(
  "/worker",
  allowRoles("Worker"),
  renderDashboard(
    "workforce/worker",
    "Worker"
  )
);

export default router;

