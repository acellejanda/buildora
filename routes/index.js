
/*
 * MIT License
 *
 * Copyright (c) 2025 Christian I. Cabrera || XianFire Framework
 * Mindoro State University - Philippines
 *
 * Permission is hereby granted, free of charge, to any person obtaining
 * a copy of this software and associated documentation files (the
 * "Software"), to deal in the Software without restriction, including
 * without limitation the rights to use, copy, modify, merge, publish,
 * distribute, sublicense, and/or sell copies of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND,
 * EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES
 * OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND
 * NONINFRINGEMENT.
 */

import express from "express";

import {
  register,
  login,
  logout
} from "../controllers/authController.js";

import {
  requireAuth,
  allowRoles,
  getUserRoles
} from "../middleware/authMiddleware.js";

import {
  getProjects,
  getProject,
  addProject,
  updateProject,
  deleteProject
} from "../controllers/project-resource/projectcontroller.js";

import workforceRoutes from "./workforce/index.js";

const router = express.Router();

// HOME
router.get("/", (req, res) => {
  res.render("home", { title: "Buildora | Construction Management" });
});
router.get("/login", (req, res) => {
  if (req.session?.userId) return res.redirect("/dashboard");
  const errors = {
    required: "Enter your email address and password to sign in.",
    invalid: "We couldn't sign you in with those details. Check your email and password, then try again.",
    server: "Sign in is temporarily unavailable. Please try again in a moment."
  };
  res.render("login", {
    title: "Sign in | Buildora",
    registered: req.query.registered === "1",
    error: Object.hasOwn(errors, req.query.error) ? errors[req.query.error] : undefined
  });
});
router.get("/register", (req, res) => {
  const errors = {
    invalid: "Enter your name, a valid email address, and a password with at least 8 characters.",
    exists: "An account with that email already exists. Sign in or use another email address.",
    server: "We couldn't create your account right now. Please try again in a moment."
  };
  res.render("register", {
    title: "Create account | Buildora",
    error: Object.hasOwn(errors, req.query.error) ? errors[req.query.error] : undefined
  });
});
router.post("/login", login);
router.post("/register", register);
router.get("/dashboard", requireAuth, async (req, res, next) => {
  try {
    const roles = await getUserRoles(req.session.userId);
    const workforceRoles = ["System Administrator", "Project Manager", "Site Supervisor", "Worker"];
    res.render("dashboard", {
      roles,
      workforceAccess: roles.some(role => workforceRoles.includes(role))
    });
  } catch (error) { next(error); }
});

// WORKFORCE MANAGEMENT (pages)
router.use("/workforce", workforceRoutes);

// AUTHENTICATION
router.post("/api/register", register);
router.post("/api/login", login);
router.post("/api/logout", logout);

// USER PROFILE - Logged-in users only
router.get("/api/profile", requireAuth, (req, res) => {
  res.json({
    message: "Authenticated",
    userId: req.session.userId
  });
});

// ADMIN - System Administrator only
router.get("/api/admin", allowRoles("System Administrator"), (req, res) => {
  res.json({ message: "Welcome, Admin!" });
});

// WORKER - Worker only
router.get("/api/worker", allowRoles("Worker"), (req, res) => {
  res.json({ message: "Welcome, Worker!" });
});

// PROJECT MANAGEMENT API
router.get("/api/projects", requireAuth, getProjects);
router.get("/api/projects/:id", requireAuth, getProject);
router.post("/api/projects", requireAuth, allowRoles("System Administrator", "Project Manager"), addProject);
router.put("/api/projects/:id", requireAuth, allowRoles("System Administrator", "Project Manager"), updateProject);
router.delete("/api/projects/:id", requireAuth, allowRoles("System Administrator", "Project Manager"), deleteProject);

export default router;
