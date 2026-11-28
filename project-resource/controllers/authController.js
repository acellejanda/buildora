
/*
MIT License

Copyright (c) 2025 Christian I. Cabrera || XianFire Framework
Mindoro State University - Philippines

Permission is hereby granted, free of charge, to any person
obtaining a copy of this software and associated documentation
files (the "Software"), to deal in the Software without
restriction, including without limitation the rights to use,
copy, modify, merge, publish, distribute, sublicense, and/or
sell copies of the Software.

The above copyright notice and this permission notice shall
be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF
ANY KIND, EXPRESS OR IMPLIED.
*/

import bcrypt from "bcrypt";
import { randomBytes } from "node:crypto";
import { QueryTypes } from "sequelize";

import {
  sequelize
} from "../models/userModel.js";

// Final BUILDORA Project & Resource roles
const MODULE_ROLES = [
  "Project Manager",
  "Site Supervisor",
  "Resource Manager"
];

// ======================================
// PAGES
// ======================================

export const loginPage = (req, res) => {
  if (req.session?.user?.id) {
    return res.redirect(
      nextRolePage(req.session.user.roles)
    );
  }

  res.render("login", {
    title: "BUILDORA | Login"
  });
};

// Registration is administrator-managed.
// Do not let visitors assign privileged roles to themselves.
export const registerPage = (req, res) => {
  res.status(403).send(
    "BUILDORA registration is managed by the administrator."
  );
};

export const forgotPasswordPage = (req, res) => {
  res.render("forgotpassword", {
    title: "BUILDORA | Forgot Password"
  });
};

export const dashboardPage = (req, res) => {
  if (!req.session?.user?.id) {
    return res.redirect("/login");
  }

  return res.redirect(
    nextRolePage(req.session.user.roles)
  );
};

// ======================================
// ROLE REDIRECTION
// ======================================

export function nextRolePage(roles = []) {
  if (roles.includes("Project Manager")) {
    return "/project-resource/project-manager";
  }

  if (roles.includes("Site Supervisor")) {
    return "/project-resource/site-supervisor";
  }

  if (roles.includes("Resource Manager")) {
    return "/project-resource/resource-manager";
  }

  return "/login?error=role";
}

// ======================================
// LOGIN
// ======================================


export const loginUser = async (req, res, next) => {
  try {
    const email = String(
      req.body?.email || ""
    ).trim().toLowerCase();

    const password = String(
      req.body?.password || ""
    );

    if (!email || !password) {
      return res.redirect("/login?error=required");
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.redirect("/login?error=email");
    }

    // Direct query to the existing buildora_system.users table.
    // This avoids mismatched Sequelize User model columns.
    const users = await sequelize.query(
      `SELECT id, name, email, password
       FROM users
       WHERE email = :email
       LIMIT 1`,
      {
        replacements: { email },
        type: QueryTypes.SELECT
      }
    );

    const user = users[0];

    if (!user) {
      return res.redirect("/login?error=invalid");
    }

    const match = await bcrypt.compare(
      password,
      user.password
    );

    if (!match) {
      return res.redirect("/login?error=invalid");
    }

    // Get assigned BUILDORA roles.
    const records = await sequelize.query(
      `SELECT DISTINCT r.role_name
       FROM user_roles ur
       INNER JOIN roles r
         ON r.id = ur.role_id
       WHERE ur.user_id = :userId`,
      {
        replacements: {
          userId: user.id
        },
        type: QueryTypes.SELECT
      }
    );

    const roles = records.map(
      record => record.role_name
    );

    const allowedRoles = [
      "Project Manager",
      "Site Supervisor",
      "Resource Manager"
    ];

    if (!roles.some(role => allowedRoles.includes(role))) {
      return res.redirect("/login?error=role");
    }

    // Prevent session fixation.
    await new Promise((resolve, reject) => {
      req.session.regenerate(error => {
        if (error) reject(error);
        else resolve();
      });
    });

    // Preserve original XianFire compatibility.
    req.session.userId = user.id;

    // Add role-based BUILDORA session.
    req.session.user = {
      id: user.id,
      name: user.name,
      email: user.email,
      roles
    };

    req.session.csrfToken =
      randomBytes(32).toString("hex");

    await new Promise((resolve, reject) => {
      req.session.save(error => {
        if (error) reject(error);
        else resolve();
      });
    });

    return res.redirect(nextRolePage(roles));

  } catch (error) {
    console.error(
      "[BUILDORA LOGIN ERROR]",
      error.parent?.sqlMessage || error.message
    );

    return next(error);
  }
};


// Alias for custom Project & Resource API routes.
export const login = loginUser;

// ======================================
// REGISTRATION
// ======================================

// Keep the generated export for routing compatibility.
// Privileged accounts must be provisioned by an administrator.
export const registerUser = (req, res) => {
  return res.status(403).send(
    "Public registration is disabled. Contact the BUILDORA administrator."
  );
};

// ======================================
// CURRENT AUTHENTICATED USER
// ======================================

export const me = (req, res) => {
  const user = req.session?.user;

  if (!user?.id) {
    return res.status(401).json({
      success: false,
      message: "Login required"
    });
  }

  return res.json({
    success: true,
    data: {
      id: user.id,
      name: user.name,
      email: user.email,
      roles: user.roles,
      csrfToken: req.session.csrfToken
    }
  });
};

// ======================================
// LOGOUT
// ======================================

function destroySession(req, res, next, asJson = false) {
  req.session.destroy(error => {
    if (error) {
      return next(error);
    }

    // The default XianFire/Express session cookie is
    // connect.sid. buildora.sid is supported if the
    // standalone server was configured with that name.
    res.clearCookie("connect.sid", { path: "/" });
    res.clearCookie("buildora.sid", { path: "/" });

    if (asJson) {
      return res.json({
        success: true,
        data: {
          message: "Logged out successfully"
        }
      });
    }

    return res.redirect("/login?message=logout");
  });
}

export const logoutUser = (req, res, next) => {
  destroySession(req, res, next, false);
};

// API logout used by the Project & Resource UI.
export const logout = (req, res, next) => {
  destroySession(req, res, next, true);
};
