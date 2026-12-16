import { Router } from 'express';
import equipoController from '../controllers/equipo.controller.js';
import { requireAuth } from '../middleware/auth.middleware.js';
import { requireRole } from '../middleware/role.middleware.js';

const router = Router();

router.use(requireAuth);

router.get('/', equipoController.list);
router.get('/:id', equipoController.getById);
router.post('/', requireRole('admin'), equipoController.create);
router.put('/:id', requireRole('admin'), equipoController.update);
router.post('/:id/foto', requireRole('admin'), equipoController.uploadFoto);
router.delete('/:id/foto', requireRole('admin'), equipoController.deleteFoto);
router.patch('/:id/caracteristicas', requireRole('admin'), equipoController.updateCaracteristicas);
router.delete('/:id', requireRole('admin'), equipoController.remove);

export default router;
