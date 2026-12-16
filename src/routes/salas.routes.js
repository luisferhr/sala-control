import { Router } from 'express';
import salaController from '../controllers/sala.controller.js';
import { requireAuth } from '../middleware/auth.middleware.js';
import { requireRole } from '../middleware/role.middleware.js';

const router = Router();

router.use(requireAuth);

router.get('/', salaController.list);
router.get('/:id', salaController.getById);
router.post('/', requireRole('admin'), salaController.create);
router.put('/:id', requireRole('admin'), salaController.update);
router.delete('/:id', requireRole('admin'), salaController.remove);

export default router;
