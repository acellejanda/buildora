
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
 

import bcrypt from "bcryptjs";
import { isDatabaseUnavailable } from "../models/db.js";

import {
  User,
  Role
} from "../models/userModel.js";

import {
  getCsrfToken
} from "../middleware/auth.js";

// ========================================
// WORKFORCE DASHBOARD BY ROLE
// ========================================

const getDashboard = (roles = []) => {
  if (roles.includes("System Administrator")) {
    return "/admin";
  }
  if (roles.includes("HR Manager")) {
    return "/workforce/hr-manager";
  }

  if (roles.includes("Site Supervisor")) {
    return "/workforce/site-supervisor";
  }

  if (roles.includes("Worker")) {
    return "/workforce/worker";
  }

  return null;
};

// ========================================
// RENDER LOGIN WITH SAVED CSRF TOKEN
// ========================================

const renderLogin = (
  req,
  res,
  next,
  errorMessage = null,
  status = 200
) => {
  try {
    const csrfToken = getCsrfToken(req);

    req.session.save(error => {
      if (error) {
        return next(error);
      }

      res.set("Cache-Control", "no-store");

      return res.status(status).render("login", {
        title: "BUILDORA Workforce Login",
        csrfToken,
        errorMessage,
        signedOut: req.query.signed_out === "1" && !errorMessage,
        email: typeof req.body?.email === "string"
          ? req.body.email.trim()
          : ""
      });
    });

  } catch (error) {
    return next(error);
  }
};

// ========================================
// LOGIN PAGE
// ========================================

export const loginPage = (req, res, next) => {
  if (req.currentUser) {
    return res.redirect("/dashboard");
  }

  const errorMessage =
    req.query.session === "expired"
      ? "Your session expired. Please sign in again."
      : null;

  return renderLogin(
    req,
    res,
    next,
    errorMessage
  );
};

// ========================================
// LOGIN AUTHENTICATION
// ========================================

export const loginUser = async (req, res, next) => {
  try {
    const email = String(
      req.body?.email || ""
    ).trim().toLowerCase();

    const password = req.body?.password;

    if (
      !email ||
      typeof password !== "string" ||
      password.length === 0
    ) {
      return renderLogin(
        req,
        res,
        next,
        "Email and password are required.",
        400
      );
    }

    // Find the account and its roles.
    const user = await User.findOne({
      where: { email },

      include: [
        {
          model: Role,
          as: "roles",
          attributes: ["role_name"],
          through: {
            attributes: []
          }
        }
      ]
    });

    // Check the hashed password.
    const validPassword = user
      ? await bcrypt.compare(
          password,
          user.password
        )
      : false;

    if (!validPassword) {
      return renderLogin(
        req,
        res,
        next,
        "Invalid email or password.",
        401
      );
    }

    const roles = user.roles.map(
      role => role.role_name
    );

    const dashboard = getDashboard(roles);

    if (!dashboard) {
      return renderLogin(
        req,
        res,
        next,
        "Your account does not have Workforce access.",
        403
      );
    }

    // Generate a new session after login.
    req.session.regenerate(error => {
      if (error) {
        return next(error);
      }

      req.session.userId = user.id;
      req.session.welcomeMessage = `Welcome back, ${user.name}! You are signed in to your workforce workspace.`;

      // A new CSRF token will be generated
      // when the dashboard renders.
      req.session.save(saveError => {
        if (saveError) {
          return next(saveError);
        }

        return res.redirect(dashboard);
      });
    });

  } catch (error) {
    if (isDatabaseUnavailable(error)) {
      res.set("Retry-After", "15");
      return renderLogin(req, res, next,
        "The database server is currently unavailable. Please try again shortly or contact your system administrator.",
        503);
    }
    return next(error);
  }
};

// ========================================
// ROLE-BASED DASHBOARD REDIRECTION
// ========================================

export const dashboardPage = (req, res) => {
  if (!req.currentUser) {
    return res.redirect("/login");
  }

  const dashboard = getDashboard(
    req.currentUser.roles
  );

  if (!dashboard) {
    return res.status(403).send(
      "Access denied: No Workforce role assigned."
    );
  }

  return res.redirect(dashboard);
};

// ========================================
// LOGOUT
// ========================================

export const logoutUser = (req, res, next) => {
  if (!req.session) {
    return res.redirect("/login?signed_out=1");
  }

  req.session.destroy(error => {
    if (error) {
      return next(error);
    }

    res.clearCookie("buildora.sid", {
      path: "/",
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production"
    });

    return res.redirect("/login?signed_out=1");
  });
};
