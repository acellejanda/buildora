import { QueryTypes } from 'sequelize';
import { sequelize } from '../models/db.js';

export async function requireAuth(req, res, next) {
  if (!req.session?.userId) {
    return req.path.startsWith('/api/') ? res.status(401).json({ message: 'Please sign in.' }) : res.redirect('/login');
  }
  try {
    const users = await sequelize.query('SELECT id, name, email FROM users WHERE id = :id LIMIT 1', {
      replacements: { id: req.session.userId }, type: QueryTypes.SELECT
    });
    if (!users.length) return res.status(401).json({ message: 'Account not found. Sign in again.' });
    const roles = await sequelize.query(`SELECT r.role_name FROM user_roles ur
      JOIN roles r ON r.id = ur.role_id WHERE ur.user_id = :id`, {
      replacements: { id: req.session.userId }, type: QueryTypes.SELECT
    });
    const permissions = await sequelize.query(`SELECT DISTINCT p.permission_name FROM user_roles ur
      JOIN role_permissions rp ON rp.role_id = ur.role_id
      JOIN permissions p ON p.id = rp.permission_id WHERE ur.user_id = :id`, {
      replacements: { id: req.session.userId }, type: QueryTypes.SELECT
    });
    req.identity = {
      ...users[0], roles: roles.map(x => x.role_name),
      permissions: permissions.map(x => x.permission_name)
    };
    next();
  } catch (e) { next(e); }
}

export function requireCsrf(req, res, next) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  const got = req.get('X-CSRF-Token') || '';
  if (!got || got !== req.session?.csrf) return res.status(403).json({ message: 'Security token invalid. Refresh the page.' });
  next();
}
