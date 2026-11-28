
import express from "express";

import {
  loadCurrentUser
} from "../middleware/auth.js";

import authRoutes from "./auth.js";

import workforceRoutes from "./workforce/index.js";
import adminRoutes from "./admin.js";

const router = express.Router();

// =====================================
// BUILDORA USER AUTHENTICATION
// =====================================

router.use(loadCurrentUser);

// =====================================
// DISABLE PUBLIC REGISTRATION
// =====================================

router.all("/register", (req, res) => {
  return res.status(404).send(
    "BUILDORA: Registration is disabled."
  );
});

// =====================================
// DEFAULT HOME PAGE
// =====================================

router.get("/", (req, res) => {

  // Already logged in.
  if (req.currentUser) {
    return res.redirect("/dashboard");
  }

  // Not logged in.
  return res.redirect("/login");
});

// =====================================
// AUTHENTICATION ROUTES
// =====================================

router.use("/", authRoutes);

// =====================================
// WORKFORCE MANAGEMENT ROUTES
// =====================================

router.use("/workforce", workforceRoutes);
router.use("/admin", adminRoutes);

// =====================================
// EXPORT ROUTER
// =====================================

export default router;
