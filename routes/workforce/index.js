import { Router } from 'express';
import { requireRoles } from '../../middleware/workforceAccess.js';
import * as workers from '../../controllers/workforce/workerController.js';
import * as schedules from '../../controllers/workforce/scheduleController.js';
import * as attendance from '../../controllers/workforce/attendanceController.js';
import * as assignments from '../../controllers/workforce/assignmentController.js';
import * as allocations from '../../controllers/workforce/allocationController.js';
import * as reports from '../../controllers/workforce/reportController.js';
import * as leave from '../../controllers/workforce/leaveController.js';

const router = Router();

const ADMIN = 'System Administrator', PM = 'Project Manager', SS = 'Site Supervisor';

router.get('/', requireRoles(ADMIN, PM, SS, 'Worker'), (req, res) => res.redirect(res.locals.userRoles.includes('Worker') ? '/workforce/me' : '/workforce/workers'));
router.get('/me', requireRoles('Worker'), workers.mine);
router.post('/me/clock', requireRoles('Worker'), workers.clock);
router.post('/me/assignments/:id/status', requireRoles('Worker'), assignments.workerSetStatus);
router.post('/me/leave', requireRoles('Worker'), leave.create);
router.get('/leave', requireRoles(ADMIN), leave.index);
router.post('/leave/:id/status', requireRoles(ADMIN), leave.setStatus);

router.get('/workers', requireRoles(ADMIN, PM, SS), workers.index);
router.get('/workers/new', requireRoles(ADMIN), workers.newForm);
router.post('/workers', requireRoles(ADMIN), workers.create);
router.get('/workers/:id/edit', requireRoles(ADMIN), workers.editForm);
router.post('/workers/:id/update', requireRoles(ADMIN), workers.update);
router.post('/workers/:id/deactivate', requireRoles(ADMIN), workers.deactivate);

router.get('/schedules', requireRoles(ADMIN, SS), schedules.index);
router.post('/schedules', requireRoles(ADMIN, SS), schedules.create);
router.post('/schedules/:id/status', requireRoles(ADMIN, SS), schedules.setStatus);

router.get('/attendance', requireRoles(ADMIN, SS), attendance.index);
router.post('/attendance', requireRoles(ADMIN, SS), attendance.record);
router.post('/attendance/:id/verify', requireRoles(ADMIN, SS), attendance.verify);
router.post('/attendance/:id/delete', requireRoles(ADMIN, SS), attendance.remove);

router.get('/assignments', requireRoles(ADMIN, PM, SS), assignments.index);
router.post('/assignments', requireRoles(ADMIN, PM, SS), assignments.create);
router.post('/assignments/:id/status', requireRoles(ADMIN, SS), assignments.setStatus);
router.post('/assignments/:id/approval', requireRoles(ADMIN, SS), assignments.review);
router.post('/assignments/:id/reassign', requireRoles(ADMIN, SS), assignments.reassign);

router.get('/allocations', requireRoles(ADMIN, PM, SS), allocations.index);
router.post('/allocations', requireRoles(ADMIN, PM, SS), allocations.create);
router.post('/allocations/:id/status', requireRoles(ADMIN, SS), allocations.setStatus);
router.get('/reports', requireRoles(ADMIN, PM, SS), reports.index);

export default router;





