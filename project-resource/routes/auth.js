import { Router } from "express";

import {
  login,
  logout,
  me
} from "../controllers/authController.js";

import {
  authenticate,
  csrf
} from "../middleware/auth.js";

import {
  wrap
} from "../controllers/project-resource/helpers.js";

const router = Router();

router.post("/auth/login", wrap(login));

router.get(
  "/api/me",
  authenticate,
  wrap(me)
);

router.post(
  "/api/logout",
  authenticate,
  csrf,
  wrap(logout)
);

export default router;