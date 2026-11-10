
/*
 * MIT License
 *
 * Copyright (c) 2025 Christian I. Cabrera || XianFire Framework
 * Mindoro State University - Philippines
 *
 * Permission is hereby granted, free of charge, to any person
 * obtaining a copy of this software and associated documentation
 * files (the "Software"), to deal in the Software without
 * restriction, including without limitation the rights to use,
 * copy, modify, merge, publish, distribute, sublicense, and/or
 * sell copies of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND,
 * EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE
 * WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR
 * PURPOSE AND NONINFRINGEMENT.
 */

import express from "express";

// ======================================
// EXISTING SHARED CONTROLLERS
// ======================================

import {
  homePage
} from "../controllers/homeController.js";

import {
  register,
  login,
  logout
} from "../controllers/authController.js";

// ======================================
// EXISTING AUTH MIDDLEWARE
// ======================================

import {
  requireAuth,
  allowRoles
} from "../middleware/authMiddleware.js";

// ======================================
// WORKFORCE MODULE
// DO NOT CHANGE
// ======================================

import {
  getWorkers,
  getWorker,
  addWorker,
  updateWorker,
  deleteWorker
} from "../controllers/workforce/workercontroller.js";

// ======================================
// PROJECT & RESOURCE MANAGEMENT MODULE
// ======================================

// Backend API
import projectResourceApi
  from "./project-resource/index.js";

// Role-based frontend pages
import projectResourceUI
  from "./project-resource/ui.js";

import payrollFinanceRoutes from "./payroll-finance/index.js";
import safetyRouter from "./safety/index.js";

const router = express.Router();
router.use(safetyRouter);

// ======================================
// HOME
// ======================================
router.get("/", homePage);

// ======================================
// BUILDORA UNIFIED LOGIN
// ======================================

router.get("/login", (req, res) => {
  return res.render("login");
});

// Redirect old Project & Resource login links
// to the shared BUILDORA login page.
router.get("/project-resource/login", (req, res) => {
  return res.redirect("/login");
});

// ======================================
// AUTHENTICATION
// ======================================

router.post("/api/register", register);

router.post("/api/login", login);

router.post("/api/logout", logout);

// ======================================
// USER PROFILE
// ======================================

router.get(
  "/api/profile",
  requireAuth,
  (req, res) => {
    res.json({
      message: "Authenticated",
      userId: req.session.userId
    });
  }
);

// ======================================
// ADMIN - SYSTEM ADMINISTRATOR
// ======================================

router.get(
  "/api/admin",
  allowRoles("System Administrator"),
  (req, res) => {
    res.json({
      message: "Welcome, Admin!"
    });
  }
);

// ======================================
// WORKER ROLE
// ======================================

router.get(
  "/api/worker",
  allowRoles("Worker"),
  (req, res) => {
    res.json({
      message: "Welcome, Worker!"
    });
  }
);

// ======================================
// WORKFORCE MANAGEMENT API
// EXISTING ROUTES - UNCHANGED
// ======================================

// View all workers
router.get(
  "/api/workers",
  allowRoles(
    "System Administrator",
    "Site Supervisor"
  ),
  getWorkers
);

// View one worker
router.get(
  "/api/workers/:id",
  allowRoles(
    "System Administrator",
    "Site Supervisor"
  ),
  getWorker
);

// Add worker
router.post(
  "/api/workers",
  allowRoles(
    "System Administrator",
    "Site Supervisor"
  ),
  addWorker
);

// Update worker
router.put(
  "/api/workers/:id",
  allowRoles(
    "System Administrator",
    "Site Supervisor"
  ),
  updateWorker
);

// Delete worker
router.delete(
  "/api/workers/:id",
  allowRoles("System Administrator"),
  deleteWorker
);

// ======================================
// PROJECT & RESOURCE MANAGEMENT
// BACKEND API
// ======================================

router.use(
  "/project-resource/api",
  projectResourceApi
);

// ======================================
// PROJECT & RESOURCE MANAGEMENT
// ROLE-BASED FRONTEND
// ======================================

router.use(
  "/project-resource",
  projectResourceUI
);

// ======================================
// EXPORT MAIN ROUTER
// ======================================
// PRODUCTIVITY MANAGEMENT MODULE
// ======================================

router.use(
  "/productivity",
  productivityRoutes
);

router.use("/payroll-finance", payrollFinanceRoutes);

export default router;
