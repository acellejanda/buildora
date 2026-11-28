import { Router } from 'express';
import { csrf, login, logout } from '../controllers/authController.js';
import { requireAuth, requireCsrf } from '../middleware/auth.js';
const router = Router();
router.get('/api/auth/csrf', csrf);
router.post('/api/auth/login', requireCsrf, login);
router.post('/api/auth/logout', requireAuth, requireCsrf, logout);
export default router;
