import { Router } from "express";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  authenticate,
  csrf
} from "../../middleware/auth.js";

import {
  PM,
  SS,
  RM,
  permit
} from "../../middleware/role.js";

import {
  wrap
} from "../../controllers/project-resource/helpers.js";

import {
  me
} from "../../controllers/authController.js";

import * as project from "../../controllers/project-resource/projectcontroller.js";
import * as resource from "../../controllers/project-resource/resourceController.js";
import * as report from "../../controllers/project-resource/reportController.js";

const router = Router();

router.use(authenticate);

const dashboard = (url, role, view) => {
  router.get(
    url,
    permit(role),
    (req, res) =>
      res.render(`project-resource/${view}`)
  );
};

dashboard(
  "/project-manager",
  PM,
  "project-manager"
);

dashboard(
  "/site-supervisor",
  SS,
  "site-supervisor"
);

dashboard(
  "/resource-manager",
  RM,
  "resource-manager"
);

router.get("/assets/ui.js", (req, res) => {
  const directory = path.dirname(
    fileURLToPath(import.meta.url)
  );

  return res.sendFile(
    path.resolve(
      directory,
      "../../views/project-resource/ui.js"
    )
  );
});

const api = Router();

api.use(csrf);

const get = (url, roles, handler) =>
  api.get(url, permit(...roles), wrap(handler));

const post = (url, roles, handler) =>
  api.post(url, permit(...roles), wrap(handler));

const patch = (url, roles, handler) =>
  api.patch(url, permit(...roles), wrap(handler));

const remove = (url, roles, handler) =>
  api.delete(url, permit(...roles), wrap(handler));

const ALL = [PM, SS, RM];

// Current user
get("/me", ALL, me);

// Dashboard and reports
get("/dashboard", ALL, report.dashboard);
get("/reports", ALL, report.reports);

// Projects
get("/projects", ALL, project.getProjects);
get("/projects/next-code", [PM], project.nextProjectCode);
get("/projects/:id", ALL, project.getProject);

post("/projects", [PM], project.createProject);
patch("/projects/:id", [PM], project.updateProject);
remove("/projects/:id", [PM], project.deleteProject);

post(
  "/projects/:id/supervisors",
  [PM],
  project.assignSupervisor
);

get(
  "/supervisor-users",
  [PM],
  project.supervisorUsers
);

get(
  "/workers",
  [PM, SS],
  project.workerUsers
);

// Project tasks
get("/tasks", [PM, SS], project.getTasks);
post("/tasks", [PM], project.createTask);
patch("/tasks/:id", [PM], project.updateTask);
remove("/tasks/:id", [PM], project.deleteTask);

post(
  "/tasks/:id/assignments",
  [PM, SS],
  project.assignWorker
);

post(
  "/tasks/:id/progress",
  [PM, SS],
  project.updateProgress
);

get(
  "/daily-progress",
  [PM, SS],
  project.getDailyProgress
);

// Milestones
get("/milestones", [PM, SS], project.getMilestones);
post("/milestones", [PM], project.createMilestone);
patch("/milestones/:id", [PM], project.updateMilestone);
remove("/milestones/:id", [PM], project.deleteMilestone);

// Financials
get("/budgets", [PM], project.getBudgets);
post("/budgets", [PM], project.createBudget);

post(
  "/budgets/:id/approve",
  [PM],
  project.approveBudget
);

get("/expenses", [PM], project.getExpenses);
post("/expenses", [PM], project.createExpense);

// Material inventory
get("/materials", ALL, resource.getMaterials);
post("/materials", [RM], resource.createMaterial);

patch(
  "/materials/:id",
  [RM],
  resource.updateMaterial
);

remove(
  "/materials/:id",
  [RM],
  resource.deleteMaterial
);

post(
  "/materials/:id/movements",
  [RM],
  resource.moveStock
);

// Equipment
get("/equipment", ALL, resource.getEquipment);
post("/equipment", [RM], resource.createEquipment);

patch(
  "/equipment/:id",
  [RM],
  resource.updateEquipment
);

remove(
  "/equipment/:id",
  [RM],
  resource.deleteEquipment
);

get(
  "/equipment-checks",
  [SS, RM],
  resource.getEquipmentChecks
);

// Resource requests
get("/requests", ALL, resource.getRequests);
post("/requests", [SS], resource.createRequest);

post(
  "/requests/:id/approve",
  [PM],
  (req, res) => {
    req.params.decision = "approve";
    return resource.decideRequest(req, res);
  }
);

post(
  "/requests/:id/reject",
  [PM],
  (req, res) => {
    req.params.decision = "reject";
    return resource.decideRequest(req, res);
  }
);

post(
  "/request-items/:id/fulfill",
  [RM],
  resource.fulfillItem
);

// Stock movements
get(
  "/movements",
  [RM],
  resource.getMovements
);

// Equipment allocations
get(
  "/allocations",
  ALL,
  resource.getAllocations
);

post(
  "/allocations",
  [RM],
  resource.allocateEquipment
);

post(
  "/allocations/:id/return",
  [RM],
  resource.returnEquipment
);

// Suppliers
get(
  "/suppliers",
  [RM],
  resource.getSuppliers
);

post(
  "/suppliers",
  [RM],
  resource.createSupplier
);

// Material receipts
get(
  "/receipts",
  [RM],
  resource.getReceipts
);

post(
  "/receipts",
  [RM],
  resource.createReceipt
);

router.use("/api", api);

export default router;