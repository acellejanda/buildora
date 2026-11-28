
import { QueryTypes } from "sequelize";
import { sequelize } from "../models/db.js";

// Resolve grants from the existing shared permission tables; never infer them
// from worker-management access or accept roles/permissions from the browser.
export const hasPermission = async (userId, permission) => {
  if (!userId) return false;
  const rows = await sequelize.query(
    `SELECT 1 FROM user_roles ur
     JOIN role_permissions rp ON rp.role_id = ur.role_id
     JOIN permissions p ON p.id = rp.permission_id
     WHERE ur.user_id = :userId AND p.permission_name = :permission LIMIT 1`,
    { replacements: { userId, permission }, type: QueryTypes.SELECT }
  );
  return rows.length > 0;
};

export const requirePermission = permission => async (req, res, next) => {
  if (!req.currentUser || req.session?.userId !== req.currentUser.id) {
    return res.status(401).json({ success: false, message: "Your session expired. Please sign in again." });
  }
  try {
    if (!await hasPermission(req.currentUser.id, permission)) {
      return res.status(403).json({ success: false, message: `This operation requires the existing ${permission} permission. Contact your System Administrator.` });
    }
    return next();
  } catch {
    return res.status(503).json({ success: false, message: "Unable to verify account permissions. Please try again." });
  }
};

export const allowRoles = (...allowedRoles) => {
  return (req, res, next) => {

    // User must be logged in.
    if (!req.currentUser) {
      return res.redirect("/login");
    }

    // Check assigned roles.
    const hasPermission = req.currentUser.roles.some(
      role => allowedRoles.includes(role)
    );

    if (!hasPermission) {
      return res.status(403).send(
        "Access Denied: You do not have permission."
      );
    }

    next();
  };
};
