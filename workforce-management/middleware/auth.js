
import crypto from "node:crypto";

import {
  User,
  Role
} from "../models/userModel.js";

// ========================================
// LOAD CURRENT USER AND ROLES
// ========================================

export const loadCurrentUser = async (req, res, next) => {
  try {
    req.currentUser = null;
    res.locals.currentUser = null;

    if (!req.session?.userId) {
      return next();
    }

    const user = await User.findByPk(
      req.session.userId,
      {
        attributes: ["id", "name", "email"],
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
      }
    );

    if (!user) {
      delete req.session.userId;
      return next();
    }

    req.currentUser = {
      id: user.id,
      name: user.name,
      email: user.email,
      roles: (user.roles || []).map(
        role => role.role_name
      )
    };

    res.locals.currentUser = req.currentUser;

    return next();

  } catch (error) {
    return next(error);
  }
};

// ========================================
// REQUIRE AUTHENTICATION
// ========================================

export const requireAuth = (req, res, next) => {
  if (!req.currentUser) {
    return res.redirect("/login");
  }

  return next();
};

// ========================================
// GENERATE CSRF TOKEN
// ========================================
export const getCsrfToken = (req) => {
  if (!req.session) {
    throw new Error("Session is not initialized.");
  }

  if (!req.session.csrfToken) {
    req.session.csrfToken = crypto
      .randomBytes(32)
      .toString("hex");
  }

  return req.session.csrfToken;
};

// ========================================
// VERIFY CSRF TOKEN
// ========================================

export const requireCsrf = (req, res, next) => {
  const expected = req.session?.csrfToken;
  const received = req.body?._csrf;

  const validFormat = value =>
    typeof value === "string" &&
    /^[a-f0-9]{64}$/i.test(value);

  if (
    !validFormat(expected) ||
    !validFormat(received)
  ) {
    return invalidCsrf(req, res);
  }

  const isValid = crypto.timingSafeEqual(
    Buffer.from(expected, "hex"),
    Buffer.from(received, "hex")
  );

  if (!isValid) {
    return invalidCsrf(req, res);
  }

  return next();
};

// ========================================
// HANDLE INVALID CSRF TOKEN
// ========================================

const invalidCsrf = (req, res) => {
  if (req.path === "/login") {
    return res.redirect(
      303,
      "/login?session=expired"
    );
  }

  return res.status(403).send(
    "Invalid form token. Please reload the page."
  );
};
