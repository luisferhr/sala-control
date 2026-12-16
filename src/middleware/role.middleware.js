import { AppError } from './error.middleware.js';

export function requireRole(...allowedRoles) {
  return (req, _res, next) => {
    if (!req.user) {
      return next(new AppError('Autenticación requerida.', 401, 'UNAUTHORIZED'));
    }

    if (!allowedRoles.includes(req.user.role)) {
      return next(
        new AppError(
          'No tienes permisos suficientes para realizar esta acción.',
          403,
          'FORBIDDEN'
        )
      );
    }

    return next();
  };
}

export default {
  requireRole
};
