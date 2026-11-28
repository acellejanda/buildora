
  /*
    MIT License
    
    Copyright (c) 2025 Christian I. Cabrera || XianFire Framework
    Mindoro State University - Philippines

    Permission is hereby granted, free of charge, to any person obtaining a copy
    of this software and associated documentation files (the "Software"), to deal
    in the Software without restriction, including without limitation the rights
    to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
    copies of the Software, and to permit persons to whom the Software is
    furnished to do so, subject to the following conditions:

    The above copyright notice and this permission notice shall be included in all
    copies or substantial portions of the Software.

    THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
    IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
    FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
    AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
    LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
    OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
    SOFTWARE.
    */
    
import { Router } from "express";

import auth from "./auth.js";
import projectResource from "./project-resource/index.js";

import {
  home
} from "../controllers/homeController.js";

import {
  loginPage
} from "../controllers/authController.js";

import { sequelize } from "../models/db.js";

import {
  wrap,
  ok
} from "../controllers/project-resource/helpers.js";

const router = Router();

// ===================================
// PUBLIC ROUTES
// ===================================

router.get("/", home);

router.get("/login", loginPage);

// ===================================
// HEALTH CHECK
// ===================================

router.get(
  "/api/health",
  wrap(async (req, res) => {
    await sequelize.authenticate();

    return ok(res, {
      status: "ok",
      module: "Project & Resource Management",
      database: "connected"
    });
  })
);

// ===================================
// AUTHENTICATION ROUTES
// ===================================

router.use(auth);

// ===================================
// PROJECT & RESOURCE ROUTES
// ===================================

router.use(
  "/project-resource",
  projectResource
);

export default router;
