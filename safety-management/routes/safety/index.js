import { Router } from 'express';
import { requireAuth, requireCsrf } from '../../middleware/auth.js';
import { requireSafety } from '../../middleware/role.js';
import { safetyView } from '../../views/safety/ui.js';
import { incidentController } from '../../controllers/safety/incidentController.js';
import { inspectionController } from '../../controllers/safety/inspectionController.js';
import { hazardController } from '../../controllers/safety/hazardController.js';
import { correctiveActionController } from '../../controllers/safety/correctiveActionController.js';
import { trainingController } from '../../controllers/safety/trainingController.js';
import { ppeController } from '../../controllers/safety/ppeController.js';
import { certificationController } from '../../controllers/safety/certificationController.js';
import { bootstrap, stats, workerNotifications } from '../../controllers/safety/reportController.js';
import { activityList } from '../../controllers/safety/activityController.js';

const router = Router();
router.get('/safety',requireAuth,requireSafety,(req,res)=>{
  const view=safetyView(req);
  res.render(view.template,{...view,name:req.identity.name,email:req.identity.email});
});
router.get('/safety/activity',requireAuth,requireSafety,(req,res)=>res.sendFile('activity.html',{root:'public'}));
const api = Router();
api.use(requireAuth,requireSafety);
api.get('/bootstrap', bootstrap);
api.get('/summary', stats);
api.get('/worker-notifications', workerNotifications);
api.get('/activity', activityList);
const modules = {
  incidents:incidentController, inspections:inspectionController, hazards:hazardController,
  actions:correctiveActionController, trainings:trainingController, ppe:ppeController,
  certifications:certificationController
};
for (const [kind, controller] of Object.entries(modules)) {
  api.get(`/${kind}`, controller.list);
  api.get(`/${kind}/export`, controller.export);
  api.get(`/${kind}/archived`,controller.archived);
  api.post(`/${kind}`,requireCsrf,controller.create);
  api.put(`/${kind}/:id`,requireCsrf,controller.update);
  api.delete(`/${kind}/:id`,requireCsrf,controller.archive);
  api.post(`/${kind}/:id/restore`,requireCsrf,controller.restore);
  api.delete(`/${kind}/:id/permanent`,requireCsrf,controller.purge);
}
router.use('/api/safety',api);
export default router;
