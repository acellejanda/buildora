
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
// PUBLIC LANDING PAGE
// =====================================

router.get("/", (req, res) => {
  // Keep the public landing page available whether or not a session exists.
  return res.set("Cache-Control", "no-store").render("home", {
    title: "BUILDORA | Workforce management"
  });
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
