import { Router } from 'express';
import authRoutes from './auth.routes.js';
import salasRoutes from './salas.routes.js';
import equiposRoutes from './equipos.routes.js';
import registrosRoutes from './registros.routes.js';
import entregasRoutes from './entregas.routes.js';
import summaryRoutes from './summary.routes.js';
import summaryController from '../controllers/summary.controller.js';

const router = Router();

router.get('/health', summaryController.healthCheck);
router.use('/auth', authRoutes);
router.use('/salas', salasRoutes);
router.use('/equipos', equiposRoutes);
router.use('/registros', registrosRoutes);
router.use('/entregas', entregasRoutes);
router.use('/summary', summaryRoutes);

export default router;
