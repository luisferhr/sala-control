import { Router } from 'express';
import authController from '../controllers/auth.controller.js';
import { requireAuth } from '../middleware/auth.middleware.js';
import { requireRole } from '../middleware/role.middleware.js';

const router = Router();

router.post('/login', authController.login);
router.post('/logout', authController.logout);
router.get('/me', requireAuth, authController.me);

// Perfil propio (disponible para cualquier usuario autenticado: cambio de correo, clave y foto)
router.put('/profile', requireAuth, authController.updateProfile);
router.post('/profile/avatar', requireAuth, authController.uploadProfileAvatar);
router.delete('/profile/avatar', requireAuth, authController.deleteProfileAvatar);

// Gestión de usuarios (exclusivo para administradores)
router.get('/users', requireAuth, requireRole('admin'), authController.listUsers);
router.post('/users', requireAuth, requireRole('admin'), authController.createUser);
router.put('/users/:id', requireAuth, requireRole('admin'), authController.updateUser);
router.delete('/users/:id', requireAuth, requireRole('admin'), authController.deleteUser);

export default router;
