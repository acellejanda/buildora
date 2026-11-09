
import { QueryTypes } from 'sequelize';
import { sequelize } from '../models/db.js';

export const getUserRoles = async (userId) => {
  const rows = await sequelize.query(
    `SELECT r.role_name
     FROM user_roles ur
     JOIN roles r ON r.id = ur.role_id
     WHERE ur.user_id = ?`,
    {
      replacements: [userId],
      type: QueryTypes.SELECT
    }
  );

  return rows.map(row => row.role_name);
};

export const requireAuth = (req, res, next) => {
  if (!req.session?.userId) {
    if (req.originalUrl.startsWith('/api')) {
      return res.status(401).json({
        message: 'Not logged in'
      });
    }

    return res.redirect('/login');
  }

  return next();
};

export const allowRoles = (...allowedRoles) => {
  return async (req, res, next) => {
    try {
      if (!req.session?.userId) {
        if (req.originalUrl.startsWith('/api')) {
          return res.status(401).json({
            message: 'Not logged in'
          });
        }

        return res.redirect('/login');
      }

      const roles = await getUserRoles(req.session.userId);

      req.userRoles = roles;

      res.locals.userId = req.session.userId;
      res.locals.userRoles = roles;

      if (!roles.some(role => allowedRoles.includes(role))) {
        if (req.originalUrl.startsWith('/workforce')) {
          return res.status(403).render(
            'workforce/access-denied',
            {
              currentRoles: roles,
              requiredRoles: allowedRoles,
              requestedPath: req.originalUrl
            }
          );
        }

        return res.status(403).json({
          message: 'Access denied'
        });
      }

      return next();

    } catch (error) {
      console.error('allowRoles error:', error);

      return res.status(500).json({
        message: 'Server error'
      });
    }
  };
};
