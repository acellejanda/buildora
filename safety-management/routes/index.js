import { Router } from 'express';
import auth from './auth.js';
import safety from './safety/index.js';
import { home, loginPage } from '../controllers/homeController.js';

const router = Router();
router.get('/', home);
router.get('/login', loginPage);
router.use(auth);
router.use(safety);
export default router;
