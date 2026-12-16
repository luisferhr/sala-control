import env from '../config/env.js';

export class AppError extends Error {
  constructor(message, statusCode = 400, code = 'APP_ERROR', details = null) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

export function notFoundHandler(req, res) {
  res.status(404).json({
    error: {
      code: 'NOT_FOUND',
      message: `Ruta no encontrada: ${req.method} ${req.originalUrl}`
    }
  });
}

export function errorHandler(err, req, res, _next) {
  // Error de sintaxis JSON en el cuerpo de la petición
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    return res.status(400).json({
      error: {
        code: 'INVALID_JSON',
        message: 'El cuerpo JSON de la petición es inválido.'
      }
    });
  }

  // Errores controlados de la aplicación
  if (err instanceof AppError) {
    return res.status(err.statusCode).json({
      error: {
        code: err.code,
        message: err.message,
        ...(err.details ? { details: err.details } : {})
      }
    });
  }

  // Mapeo de errores de PostgreSQL
  if (err && typeof err.code === 'string') {
    if (err.code === '23505') {
      return res.status(409).json({
        error: {
          code: 'DUPLICATE_RECORD',
          message: 'Ya existe un registro con ese código o valor único.',
          detail: env.isProduction ? undefined : err.detail
        }
      });
    }
    if (err.code === '23503') {
      return res.status(409).json({
        error: {
          code: 'FOREIGN_KEY_VIOLATION',
          message:
            'No se puede completar la operación porque existen elementos asociados o la referencia indicada no existe.',
          detail: env.isProduction ? undefined : err.detail
        }
      });
    }
    if (err.code === '23514' || err.code === '22P02' || err.code === '22007') {
      return res.status(400).json({
        error: {
          code: 'INVALID_DATA',
          message: 'Los datos enviados no cumplen el formato o las restricciones permitidas.',
          detail: env.isProduction ? undefined : err.message
        }
      });
    }
  }

  console.error(`[ERROR] ${req.method} ${req.originalUrl}:`, err);

  return res.status(500).json({
    error: {
      code: 'INTERNAL_SERVER_ERROR',
      message: 'Error interno del servidor.',
      ...(env.isProduction ? {} : { detail: err?.message })
    }
  });
}

export default {
  AppError,
  notFoundHandler,
  errorHandler
};
