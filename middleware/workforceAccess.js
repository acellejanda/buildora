import { QueryTypes } from 'sequelize';
import { sequelize } from '../models/db.js';
import { allowRoles } from './authMiddleware.js';

// Local development can open the workforce workspace as the seeded admin.
// Production always uses the regular authenticated role checks.
export const requireRoles = (...allowedRoles) => async (req, res, next) => {
  if (!req.session?.userId && process.env.NODE_ENV !== 'production') {
    try {
      const [admin] = await sequelize.query(
        `SELECT u.id
         FROM users u
         JOIN user_roles ur ON ur.user_id = u.id
         JOIN roles r ON r.id = ur.role_id
         WHERE r.role_name = 'System Administrator'
         ORDER BY u.id
         LIMIT 1`,
        { type: QueryTypes.SELECT }
      );

      if (admin) req.session.userId = admin.id;
    } catch (error) {
      return next(error);
    }
  }

  return allowRoles(...allowedRoles)(req, res, next);
};

