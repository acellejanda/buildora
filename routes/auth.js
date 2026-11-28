
import express from "express";

import {
  loginPage,
  loginUser,
  dashboardPage,
  logoutUser
} from "../controllers/authController.js";

import {
  requireAuth,
  requireCsrf
} from "../middleware/auth.js";

const router = express.Router();

// ========================================
// LOGIN
// ========================================

router.get("/login", loginPage);

router.post(
  "/login",
  requireCsrf,
  loginUser
);

// ========================================
// DASHBOARD
// ========================================

router.get(
  "/dashboard",
  requireAuth,
  dashboardPage
);

// ========================================
// LOGOUT
// ========================================

router.post(
  "/logout",
  requireAuth,
  requireCsrf,
  logoutUser
);

// ========================================
// NO PUBLIC REGISTRATION
// ========================================

router.all("/register", (req, res) => {
  return res.status(404).send(
    "BUILDORA: Registration is disabled."
  );
});

router.get("/logout", (req, res) => {
  return res.status(405).send(
    "Use the logout button."
  );
});

export default router;
