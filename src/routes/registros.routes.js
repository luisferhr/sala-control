import { Router } from 'express';
import registroController from '../controllers/registro.controller.js';
import { requireAuth } from '../middleware/auth.middleware.js';
import { requireRole } from '../middleware/role.middleware.js';

const router = Router();

router.use(requireAuth);

router.get('/', registroController.list);
router.get('/filters', registroController.filterOptions);
router.post('/sync-sheets', requireRole('admin'), registroController.syncSheets);
router.get('/:id', registroController.getById);
router.post('/', requireRole('admin', 'operator'), registroController.create);
router.put('/:id', requireRole('admin'), registroController.update);
router.patch('/:id/estado', requireRole('admin', 'operator'), registroController.changeStatus);
router.patch('/:id/empresa', requireRole('admin', 'operator'), registroController.changeEmpresa);
router.post('/:id/notas', requireRole('admin', 'operator'), registroController.addNote);
router.delete('/:id', requireRole('admin'), registroController.remove);

export default router;
