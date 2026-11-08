
import { Router } from "express";
import { fileURLToPath } from "node:url";

import {
  one,
  rows
} from "../../models/project-resource/database.js";

const router = Router();

const BASE = "/project-resource";

const UI_SCRIPT = fileURLToPath(
  new URL(
    "../../views/project-resource/ui.js",
    import.meta.url
  )
);

const ROLE_PAGES = [
  ["Project Manager", "project-manager"],
  ["Site Supervisor", "site-supervisor"],
  ["Resource Manager", "resource-manager"]
];

// ======================================
// HTML ESCAPING
// ======================================

function escapeHtml(value) {
  return String(value ?? "").replace(
    /[&<>"']/g,
    char => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    })[char]
  );
}

// ======================================
// GET LOGGED-IN USER AND ROLES
// ======================================

async function loadAccount(req, res, next) {
  try {
    const trusted =
      req.user ??
      req.session?.user;

    let userId =
      trusted?.id ??
      trusted?.user_id ??
      req.session?.userId;

    // Support sessions that store only email.
    if (userId == null && trusted?.email) {
      const account = await one(
        `SELECT id
         FROM users
         WHERE email = :email
         LIMIT 1`,
        { email: trusted.email }
      );

      userId = account?.id;
    }

    if (userId == null) {
      return res.redirect(`${BASE}/login`);
    }

    const numericId = Number(userId);

    if (
      !Number.isSafeInteger(numericId) ||
      numericId <= 0
    ) {
      return res.redirect(`${BASE}/login`);
    }

    const user = await one(
      `SELECT id, name, email
       FROM users
       WHERE id = :id
       LIMIT 1`,
      { id: numericId }
    );

    if (!user) {
      return res.redirect(`${BASE}/login`);
    }

    // Read assigned roles from MySQL.
    const assignedRoles = await rows(
      `SELECT r.role_name
       FROM user_roles ur
       INNER JOIN roles r
         ON r.id = ur.role_id
       WHERE ur.user_id = :userId`,
      { userId: numericId }
    );

    req.projectResourcePageUser = {
      ...user,
      roles: assignedRoles.map(
        row => row.role_name
      )
    };

    next();

  } catch (error) {
    next(error);
  }
}

// ======================================
// PROFESSIONAL ACCESS DENIED PAGE
// ======================================

function accessDenied(res, user) {
  return res.status(403).type("html").send(`
    <!DOCTYPE html>
    <html lang="en">
    <head>
      <meta charset="UTF-8">
      <meta
        name="viewport"
        content="width=device-width, initial-scale=1"
      >

      <title>BUILDORA - Access Required</title>

      <style>
        * {
          box-sizing: border-box;
        }

        body {
          margin: 0;
          font-family: Arial, sans-serif;
          background: #f5f7fa;
          color: #15253b;
          min-height: 100vh;
          display: flex;
          align-items: center;
          justify-content: center;
        }

        .card {
          width: 90%;
          max-width: 470px;
          background: white;
          padding: 36px;
          border-radius: 20px;
          border: 1px solid #e2e8f0;
          box-shadow: 0 18px 50px rgba(0,0,0,.06);
        }

        .brand {
          display: flex;
          align-items: center;
          gap: 12px;
          font-size: 20px;
          font-weight: 800;
          letter-spacing: 2px;
        }

        .brand-icon {
          width: 42px;
          height: 42px;
          background: #f97316;
          color: white;
          border-radius: 10px;
          display: flex;
          align-items: center;
          justify-content: center;
        }

        h1 {
          margin-top: 30px;
          font-size: 25px;
        }

        p {
          font-size: 14px;
          line-height: 1.7;
          color: #64748b;
        }

        .button {
          display: inline-block;
          margin-top: 18px;
          padding: 12px 20px;
          border-radius: 10px;
          background: #f97316;
          color: white;
          font-size: 14px;
          font-weight: bold;
          text-decoration: none;
        }

        .button:hover {
          background: #ea580c;
        }
      </style>
    </head>

    <body>
      <div class="card">

        <div class="brand">
          <div class="brand-icon">B</div>
          BUILDORA
        </div>

        <h1>Access Required</h1>

        <p>
          Signed in as
          <strong>${escapeHtml(user.name)}</strong>.
        </p>

        <p>
          Your account does not currently have a
          Project Manager, Site Supervisor, or
          Resource Manager role.
        </p>

        <p>
          Ask your BUILDORA administrator to assign
          the correct role, then sign in again.
        </p>

        <a
          href="${BASE}/login"
          class="button"
        >
          Back to Login
        </a>

      </div>
    </body>
    </html>
  `);
}

// ======================================
// LOGIN PAGE
// ======================================

router.get("/login", (req, res) => {
  return res.render("project-resource/login");
});

// ======================================
// REGISTER PAGE
// ======================================

router.get("/register", (req, res) => {
  return res.render("project-resource/register");
});

// ======================================
// SERVE PROJECT RESOURCE JAVASCRIPT
// ======================================

router.get(
  "/assets/ui.js",
  loadAccount,
  (req, res) => {
    const user = req.projectResourcePageUser;

    const authorized = ROLE_PAGES.some(
      ([role]) => user.roles.includes(role)
    );

    if (!authorized) {
      return res.sendStatus(403);
    }

    res.set("Cache-Control", "no-store");

    return res
      .type("application/javascript")
      .sendFile(UI_SCRIPT);
  }
);

// ======================================
// AUTOMATIC ROLE REDIRECT
// ======================================

router.get(
  "/",
  loadAccount,
  (req, res) => {
    const user = req.projectResourcePageUser;

    const destination = ROLE_PAGES.find(
      ([role]) => user.roles.includes(role)
    );

    if (!destination) {
      return accessDenied(res, user);
    }

    return res.redirect(
      `${BASE}/${destination[1]}`
    );
  }
);

// ======================================
// ROLE-SPECIFIC DASHBOARDS
// ======================================

for (const [roleName, path] of ROLE_PAGES) {
  router.get(
    `/${path}`,
    loadAccount,
    (req, res) => {
      const user = req.projectResourcePageUser;

      if (!user.roles.includes(roleName)) {
        return accessDenied(res, user);
      }

      return res.render(
        `project-resource/${path}`
      );
    }
  );
}

export default router;
