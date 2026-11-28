import express from 'express';
import { requireCsrf } from '../middleware/auth.js';
import { requirePermission } from '../middleware/role.js';
import { adminPage, adminStats, adminNotifications, listAdminUsers, createAdminUser, updateAdminUser, resetAdminPassword, listAdminWorkers, availableWorkerUsers, linkAdminWorker, listAdminRoles, listAdminActivity } from '../controllers/adminController.js';

const router = express.Router();
router.use((req, res, next) => {
  res.set('Cache-Control', 'no-store');
  if (!req.currentUser || req.session?.userId !== req.currentUser.id) {
    return req.path.startsWith('/api/') ? res.status(401).json({ success: false, message: 'Sign in as a System Administrator.' }) : res.redirect('/login');
  }
  if (!req.currentUser.roles.includes('System Administrator')) return res.status(403).json({ success: false, message: 'System Administrator access is required.' });
  next();
});
router.get('/', requirePermission('users.manage'), adminPage);
router.get('/api/notifications', requirePermission('audit.view'), adminNotifications);
router.get('/api/stats', requirePermission('users.manage'), adminStats);
router.get('/api/users', requirePermission('users.manage'), listAdminUsers);
router.post('/api/users', requirePermission('users.manage'), requirePermission('roles.manage'), requirePermission('workers.manage'), requireCsrf, createAdminUser);
router.put('/api/users/:id', requirePermission('users.manage'), requirePermission('roles.manage'), requireCsrf, updateAdminUser);
router.post('/api/users/:id/password', requirePermission('users.manage'), requireCsrf, resetAdminPassword);
router.get('/api/workers', requirePermission('users.manage'), listAdminWorkers);
router.get('/api/available-worker-users', requirePermission('users.manage'), availableWorkerUsers);
router.post('/api/workers/:id/link', requirePermission('users.manage'), requirePermission('workers.manage'), requireCsrf, linkAdminWorker);
router.get('/api/roles', requirePermission('roles.manage'), listAdminRoles);
router.get('/api/activity', requirePermission('audit.view'), listAdminActivity);
export default router;
