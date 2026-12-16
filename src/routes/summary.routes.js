import { Router } from 'express';
import summaryController from '../controllers/summary.controller.js';
import { requireAuth } from '../middleware/auth.middleware.js';

const router = Router();

router.get('/health', summaryController.healthCheck);

router.use(requireAuth);

router.get('/', summaryController.getSummary);
router.get('/notifications', summaryController.getNotifications);

export default router;
