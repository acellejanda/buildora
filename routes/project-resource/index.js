
import {
  Router,
  json
} from "express";

import {
  randomBytes,
  timingSafeEqual
} from "node:crypto";

import {
  authenticate,
  permit,
  PM,
  SS,
  RM,
  scopeIds
} from "../../controllers/project-resource/auth.js";

import {
  wrap,
  success,
  ApiError,
  pagination
} from "../../controllers/project-resource/helpers.js";

import {
  rows
} from "../../models/project-resource/database.js";

import * as projectController
from "../../controllers/project-resource/projectcontroller.js";

import * as resourceController
from "../../controllers/project-resource/resourceController.js";

import * as createController
from "../../controllers/project-resource/createController.js";

import {
  previewCode
} from "../../controllers/project-resource/autoCodes.js";

import {
  safeDelete
} from "../../controllers/project-resource/safeDelete.js";

const router = Router();

// ======================================
// JSON MIDDLEWARE
// ======================================

router.use(json({ limit: "100kb" }));

// ======================================
// AUTHENTICATION
// ======================================

router.use(authenticate);

// ======================================
// CURRENT LOGGED-IN USER
// ======================================

router.get("/me", (req, res) => {
  if (
    req.session &&
    !req.session.projectResourceCsrf
  ) {
    req.session.projectResourceCsrf =
      randomBytes(32).toString("hex");
  }

  return success(res, {
    id: req.projectResourceUser.id,
    name: req.projectResourceUser.name,
    roles: req.projectResourceUser.roles,
    csrfToken:
      req.session?.projectResourceCsrf ?? null
  });
});

// ======================================
// CSRF PROTECTION
// ======================================

router.use((req, res, next) => {
  if (
    ["GET", "HEAD", "OPTIONS"].includes(req.method)
  ) {
    return next();
  }

  try {
    const expected =
      req.session?.projectResourceCsrf;

    const supplied =
      req.get("X-CSRF-Token");

    if (
      typeof expected !== "string" ||
      typeof supplied !== "string"
    ) {
      throw new ApiError(
        403,
        "Open /me first to initialize the session"
      );
    }

    const a = Buffer.from(expected);
    const b = Buffer.from(supplied);

    if (
      a.length !== b.length ||
      !timingSafeEqual(a, b)
    ) {
      throw new ApiError(
        403,
        "Invalid CSRF token"
      );
    }

    if (
      !req.body ||
      typeof req.body !== "object" ||
      Array.isArray(req.body)
    ) {
      throw new ApiError(
        400,
        "JSON object body is required"
      );
    }

    next();

  } catch (error) {
    next(error);
  }
});

// ======================================
// AUTOMATIC CODE PREVIEW
// ======================================

// Existing code preview endpoint.
// Returns a code for projects, materials,
// equipment, expenses, requests and receipts.

router.get(
  "/codes/:kind/next",
  wrap(async (req, res) => {
    const allowed = {
      project: PM,
      expense: PM,
      material: RM,
      equipment: RM,
      request: SS,
      receipt: RM
    };

    const requiredRole =
      allowed[req.params.kind];

    if (
      !requiredRole ||
      !req.projectResourceUser.roles.includes(requiredRole)
    ) {
      throw new ApiError(
        403,
        "Unauthorized code category"
      );
    }

    return success(res, {
      code: await previewCode(req.params.kind)
    });
  })
);

// ======================================
// DASHBOARD AND REPORTS
// ======================================

router.get(
  "/dashboard",
  wrap(projectController.summary)
);

router.get(
  "/reports",
  wrap(projectController.summary)
);

// ======================================
// PROJECT MANAGEMENT
// ======================================

// LIST PROJECTS

router.get(
  "/projects",
  wrap(projectController.listProjects)
);

// ======================================
// PROJECT CODE PREVIEW
// ======================================

// Used by views/project-resource/ui.js.
//
// The UI displays the actual code value
// in the read-only Project Code field.
//
// This route must be registered BEFORE
// /projects/:id.
//
// Backend:
// controllers/project-resource/autoCodes.js

router.get(
  "/projects/next-code",
  permit(PM),
  wrap(async (req, res) => {
    const projectCode =
      await previewCode("project");

    return success(res, {
      project_code: projectCode
    });
  })
);

// ======================================
// PROJECT DETAILS
// ======================================

router.get(
  "/projects/:id",
  wrap(projectController.projectDetail)
);

// ======================================
// CREATE PROJECT
// ======================================

// Uses createController so automatic
// project code creation remains centralized.

router.post(
  "/projects",
  permit(PM),
  wrap(createController.createProject)
);

// ======================================
// UPDATE PROJECT
// ======================================

// Uses Sequelize Project.js through
// projectcontroller.js.

router.patch(
  "/projects/:id",
  permit(PM),
  wrap(projectController.updateProject)
);

// ======================================
// DELETE PROJECT
// ======================================

router.delete(
  "/projects/:id",
  permit(PM),
  wrap(safeDelete("project"))
);

// ======================================
// ASSIGN SITE SUPERVISOR
// ======================================

router.post(
  "/projects/:projectId/supervisors",
  permit(PM),
  wrap(projectController.assignSupervisor)
);

// ======================================
// AVAILABLE SITE SUPERVISORS
// ======================================

router.get(
  "/supervisor-users",
  permit(PM),
  wrap(async (req, res) => {
    const users = await rows(
      `SELECT DISTINCT
         u.id,
         u.name
       FROM users u
       JOIN user_roles ur
         ON ur.user_id = u.id
       JOIN roles r
         ON r.id = ur.role_id
       WHERE r.role_name = 'Site Supervisor'
       ORDER BY u.name`
    );

    return success(res, users);
  })
);

// ======================================
// TASK MANAGEMENT
// ======================================

// LIST TASKS

router.get(
  "/tasks",
  wrap(projectController.listTasks)
);

// CREATE TASK

router.post(
  "/tasks",
  permit(PM),
  wrap(projectController.createTask)
);

// UPDATE TASK

router.patch(
  "/tasks/:id",
  permit(PM),
  wrap(projectController.updateTask)
);

// DELETE TASK

router.delete(
  "/tasks/:id",
  permit(PM),
  wrap(safeDelete("task"))
);

// ======================================
// TASK WORKER ASSIGNMENTS
// ======================================

router.post(
  "/tasks/:taskId/assignments",
  permit(PM, SS),
  wrap(projectController.assignWorker)
);

// ======================================
// WORKFORCE INTEGRATION
// ======================================

// Retrieves workers assigned to authorized
// projects from Workforce Management.

router.get(
  "/workers",
  permit(PM, SS),
  wrap(async (req, res) => {
    const ids = await scopeIds(req);

    if (!ids.length) {
      return success(res, []);
    }

    const workers = await rows(
      `SELECT DISTINCT
         w.id,
         w.first_name,
         w.last_name,
         w.worker_code
       FROM workers w
       JOIN worker_assignments wa
         ON wa.worker_id = w.id
       WHERE wa.project_id IN (:ids)
         AND wa.assignment_status IN (
           'Assigned',
           'In Progress'
         )
         AND w.employment_status = 'Active'
       ORDER BY w.id DESC
       LIMIT :limit OFFSET :offset`,
      {
        ids,
        ...pagination(req)
      }
    );

    return success(res, workers);
  })
);

// ======================================
// DAILY TASK PROGRESS
// ======================================

router.get(
  "/task-updates",
  permit(PM, SS),
  wrap(projectController.listProgress)
);

router.get(
  "/daily-progress",
  permit(PM, SS),
  wrap(projectController.listProgress)
);

router.post(
  "/tasks/:taskId/progress",
  permit(PM, SS),
  wrap(projectController.updateProgress)
);

// ======================================
// PROJECT MILESTONES
// ======================================

// LIST MILESTONES

router.get(
  "/milestones",
  wrap(projectController.listMilestones)
);

// CREATE MILESTONE

router.post(
  "/milestones",
  permit(PM),
  wrap(projectController.createMilestone)
);

// UPDATE MILESTONE

router.patch(
  "/milestones/:id",
  permit(PM),
  wrap(projectController.updateMilestone)
);

// DELETE MILESTONE

router.delete(
  "/milestones/:id",
  permit(PM),
  wrap(safeDelete("milestone"))
);

// ======================================
// PROJECT BUDGET MANAGEMENT
// ======================================

// LIST BUDGETS

router.get(
  "/budgets",
  permit(PM),
  wrap(projectController.listBudgets)
);

// CREATE BUDGET

router.post(
  "/budgets",
  permit(PM),
  wrap(projectController.createBudget)
);

// APPROVE BUDGET

router.post(
  "/budgets/:id/approve",
  permit(PM),
  wrap(projectController.approveBudget)
);

// ======================================
// PROJECT EXPENSE MANAGEMENT
// ======================================

// LIST EXPENSES

router.get(
  "/expenses",
  permit(PM),
  wrap(projectController.listExpenses)
);

// CREATE EXPENSE

router.post(
  "/expenses",
  permit(PM),
  wrap(createController.createExpense)
);

// ======================================
// MATERIAL INVENTORY MANAGEMENT
// ======================================

// LIST MATERIALS

router.get(
  "/materials",
  wrap(resourceController.listMaterials)
);

// CREATE MATERIAL

router.post(
  "/materials",
  permit(RM),
  wrap(createController.createMaterial)
);

// UPDATE MATERIAL

router.patch(
  "/materials/:id",
  permit(RM),
  wrap(resourceController.updateMaterial)
);

// DELETE MATERIAL

router.delete(
  "/materials/:id",
  permit(RM),
  wrap(safeDelete("material"))
);

// ======================================
// MATERIAL STOCK MOVEMENTS
// ======================================

router.post(
  "/materials/:id/movements",
  permit(RM),
  wrap(resourceController.stock)
);

router.get(
  "/movements",
  wrap(resourceController.listMovements)
);

// ======================================
// EQUIPMENT MANAGEMENT
// ======================================

// LIST EQUIPMENT

router.get(
  "/equipment",
  wrap(resourceController.listEquipment)
);

// CREATE EQUIPMENT

router.post(
  "/equipment",
  permit(RM),
  wrap(createController.createEquipment)
);

// UPDATE EQUIPMENT

router.patch(
  "/equipment/:id",
  permit(RM),
  wrap(resourceController.updateEquipment)
);

// DELETE EQUIPMENT

router.delete(
  "/equipment/:id",
  permit(RM),
  wrap(safeDelete("equipment"))
);

// ======================================
// EQUIPMENT ALLOCATIONS
// ======================================

// LIST ALLOCATIONS

router.get(
  "/allocations",
  wrap(resourceController.listAllocations)
);

// ALLOCATE EQUIPMENT

router.post(
  "/allocations",
  permit(RM),
  wrap(resourceController.allocate)
);

// RETURN EQUIPMENT

router.post(
  "/allocations/:id/return",
  permit(RM),
  wrap(resourceController.returnEquipment)
);

// ======================================
// RESOURCE REQUEST WORKFLOW
// ======================================

// LIST RESOURCE REQUESTS

router.get(
  "/requests",
  wrap(resourceController.listRequests)
);

// CREATE RESOURCE REQUEST

router.post(
  "/requests",
  permit(SS),
  wrap(createController.submitRequest)
);

// REQUEST DETAILS

router.get(
  "/requests/:id",
  wrap(resourceController.requestDetail)
);

// APPROVE OR REJECT REQUEST

router.post(
  "/requests/:id/:decision",
  permit(PM),
  wrap(resourceController.decideRequest)
);

// FULFILL APPROVED REQUEST ITEM

router.post(
  "/request-items/:itemId/fulfill",
  permit(RM),
  wrap(resourceController.fulfillItem)
);

// ======================================
// SUPPLIER MANAGEMENT
// ======================================

router.get(
  "/suppliers",
  permit(RM),
  wrap(resourceController.listSuppliers)
);

// ======================================
// MATERIAL RECEIPTS
// ======================================

// LIST RECEIPTS

router.get(
  "/receipts",
  permit(RM),
  wrap(resourceController.listReceipts)
);

// CREATE RECEIPT

router.post(
  "/receipts",
  permit(RM),
  wrap(createController.receive)
);

// ======================================
// EQUIPMENT STATUS
// ======================================

// Read-only equipment status.
// Inspection history is not yet supported.

router.get(
  "/equipment-checks",
  wrap(async (req, res) => {
    const equipment = await rows(
      `SELECT
         id,
         equipment_code,
         equipment_name,
         equipment_status,
         condition_status,
         last_maintenance_date,
         next_maintenance_date
       FROM equipment`
    );

    return success(res, {
      inspectionHistoryAvailable: false,
      equipment
    });
  })
);

// ======================================
// UNSUPPORTED SITE ISSUES HISTORY
// ======================================

router.all("/site-issues", (req, res) => {
  return res.status(501).json({
    success: false,
    message:
      "Site issues history is not available in the existing schema"
  });
});

// ======================================
// UNSUPPORTED EQUIPMENT INSPECTIONS
// ======================================

router.post("/equipment-checks", (req, res) => {
  return res.status(501).json({
    success: false,
    message:
      "Equipment inspection history is not available"
  });
});

// ======================================
// ERROR HANDLER
// ======================================

router.use((err, req, res, next) => {
  if (res.headersSent) {
    return next(err);
  }

  // Application validation errors.

  if (err instanceof ApiError) {
    return res.status(err.status).json({
      success: false,
      message: err.message
    });
  }

  // Duplicate record codes.

  if (
    err?.name === "SequelizeUniqueConstraintError" ||
    err?.parent?.code === "ER_DUP_ENTRY"
  ) {
    return res.status(409).json({
      success: false,
      message: "A record with this code already exists"
    });
  }

  // Protect records referenced by other modules.

  if (
    err?.name === "SequelizeForeignKeyConstraintError"
  ) {
    return res.status(409).json({
      success: false,
      message:
        "This record is used by another BUILDORA module"
    });
  }

  // Invalid JSON body.

  if (
    err instanceof SyntaxError &&
    err?.status === 400
  ) {
    return res.status(400).json({
      success: false,
      message: "Invalid JSON request"
    });
  }

  // Log unexpected server errors.

  console.error(
    "[Project Resource]",
    req.originalUrl,
    err
  );

  return res.status(500).json({
    success: false,
    message: "Internal database error"
  });
});

// ======================================
// EXPORT PROJECT RESOURCE ROUTER
// ======================================

export default router;
