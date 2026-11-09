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

import bcrypt from "bcrypt";
import { User, Role } from "../models/associations.js";

const isBrowserForm = req => (req.get("content-type") || "").includes("application/x-www-form-urlencoded");
const redirectWithError = (req, res, page, error) => {
  if (isBrowserForm(req)) return res.redirect(`/${page}?error=${error}`);
  return null;
};
const sendAuthError = (req, res, page, status, error, message) => {
  if (res.headersSent || res.writableEnded) return;
  if (isBrowserForm(req)) return res.redirect(`/${page}?error=${error}`);
  return res.status(status).json({ message });
};

// REGISTER
export const register = async (req, res) => {
  try {
    const { name, email, password } = req.body || {};

    if (
      typeof name !== "string" ||
      typeof email !== "string" ||
      typeof password !== "string" ||
      !name.trim() ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ||
      password.length < 8
    ) {
      const redirect = redirectWithError(req, res, "register", "invalid");
      if (redirect) return redirect;
      return res.status(400).json({
        message: "Valid name, email, and password (minimum 8 characters) required"
      });
    }

    const cleanEmail = email.trim().toLowerCase();

    const existing = await User.findOne({
      where: { email: cleanEmail }
    });

    if (existing) {
      const redirect = redirectWithError(req, res, "register", "exists");
      if (redirect) return redirect;
      return res.status(409).json({
        message: "Email already registered"
      });
    }

    const hashedPassword = await bcrypt.hash(password, 12);

    const user = await User.create({
      name: name.trim(),
      email: cleanEmail,
      password: hashedPassword
    });

    if (isBrowserForm(req)) {
      return res.redirect("/login?registered=1");
    }

    return res.status(201).json({
      message: "Registration successful",
      user: {
        id: user.id,
        name: user.name,
        email: user.email
      }
    });
  } catch (error) {
    console.error("Register error:", error);
    const redirect = redirectWithError(req, res, "register", "server");
    if (redirect) return redirect;
    return res.status(500).json({
      message: "Registration failed"
    });
  }
};

// LOGIN
export const login = async (req, res) => {
  try {
    const { email, password } = req.body || {};

    if (typeof email !== "string" || typeof password !== "string") {
      return sendAuthError(req, res, "login", 400, "required", "Email and password required");
    }

    const user = await User.findOne({
      where: { email: email.trim().toLowerCase() },
      include: [{
        model: Role,
        as: "roles",
        attributes: ["id", "role_name"],
        through: { attributes: [] }
      }]
    });

    if (!user || !(await bcrypt.compare(password, user.password))) {
      return sendAuthError(req, res, "login", 401, "invalid", "Invalid email or password");
    }

    if (!req.session) {
      return sendAuthError(req, res, "login", 500, "server", "Session is not configured");
    }

    await new Promise((resolve, reject) => {
      req.session.regenerate(error => error ? reject(error) : resolve());
    });
    req.session.userId = user.id;
    await new Promise((resolve, reject) => {
      req.session.save(error => error ? reject(error) : resolve());
    });

    if (res.headersSent || res.writableEnded) return;
    if (isBrowserForm(req)) {
      const roles = user.roles.map(role => role.role_name);
      const workforceRoles = ["System Administrator", "Project Manager", "Site Supervisor"];
      const destination = roles.includes("Worker")
        ? "/workforce/me"
        : roles.some(role => workforceRoles.includes(role)) ? "/workforce" : "/dashboard";
      return res.redirect(destination);
    }

    return res.json({
      message: "Login successful",
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        roles: user.roles.map(role => role.role_name)
      }
    });
  } catch (error) {
    console.error("Login error:", error);
    return sendAuthError(req, res, "login", 500, "server", "Login failed");
  }
};

// LOGOUT
export const logout = (req, res) => {
  if (!req.session) {
    return res.status(500).json({
      message: "Session is not configured"
    });
  }

  req.session.destroy((error) => {
    if (error) {
      return res.status(500).json({
        message: "Logout failed"
      });
    }

    res.clearCookie("buildora.sid");
    if (isBrowserForm(req)) return res.redirect("/workforce");
    return res.json({ message: "Logout successful" });
  });
};



