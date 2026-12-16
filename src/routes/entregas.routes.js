import { Router } from 'express';
import entregaTurnoController from '../controllers/entregaTurno.controller.js';
import { requireAuth } from '../middleware/auth.middleware.js';
import { requireRole } from '../middleware/role.middleware.js';

const router = Router();

router.use(requireAuth);

router.get('/', entregaTurnoController.list);
router.get('/updates', entregaTurnoController.recentUpdates);
router.get('/anuncios', entregaTurnoController.listTeamMessages);
router.post('/anuncios', requireRole('admin'), entregaTurnoController.createTeamMessage);
router.delete('/anuncios/:id', requireRole('admin'), entregaTurnoController.deleteTeamMessage);

// Notas importantes colaborativas con hilo de conversación y favoritos
router.get('/notas-importantes', entregaTurnoController.listNotasImportantes);
router.post(
  '/notas-importantes',
  requireRole('admin', 'operator'),
  entregaTurnoController.createNotaImportante
);
router.post(
  '/notas-importantes/:notaId/respuestas',
  requireRole('admin', 'operator'),
  entregaTurnoController.addRespuestaNotaImportante
);
router.post(
  '/notas-importantes/:notaId/favorito',
  requireRole('admin', 'operator'),
  entregaTurnoController.toggleFavoritoNotaImportante
);
router.patch(
  '/notas-importantes/:notaId/estado',
  requireRole('admin', 'operator'),
  entregaTurnoController.updateEstadoNotaImportante
);
router.delete(
  '/notas-importantes/:notaId',
  requireRole('admin', 'operator'),
  entregaTurnoController.deleteNotaImportante
);

router.get('/:id', entregaTurnoController.getById);
router.post('/', requireRole('admin', 'operator'), entregaTurnoController.create);
router.patch('/:id/estado', requireRole('admin', 'operator'), entregaTurnoController.updateEstado);
router.post('/:id/notas', requireRole('admin', 'operator'), entregaTurnoController.addNote);
router.delete('/:id', requireRole('admin'), entregaTurnoController.remove);

export default router;
