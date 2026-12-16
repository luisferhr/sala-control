import registroModel from '../models/registro.model.js';
import sheetsSyncModel from '../models/sheetsSync.model.js';
import { query } from '../db/pool.js';
import { AppError } from '../middleware/error.middleware.js';

const ALLOWED_TARJETA_FILTERS = new Set(['azul', 'roja', 'sin_tarjeta']);

export async function getSummary(req, res, next) {
  try {
    const tarjeta =
      typeof req.query.tarjeta === 'string' ? req.query.tarjeta.trim().toLowerCase() : '';

    if (tarjeta && !ALLOWED_TARJETA_FILTERS.has(tarjeta)) {
      throw new AppError(
        'Filtro de tarjeta inválido (azul, roja o sin_tarjeta).',
        400,
        'VALIDATION_ERROR'
      );
    }

    const summary = await registroModel.getSummary({ tarjeta });

    return res.status(200).json({
      data: {
        ...summary,
        sheets: sheetsSyncModel.getStatus()
      }
    });
  } catch (error) {
    return next(error);
  }
}

export async function getNotifications(_req, res, next) {
  try {
    const notifications = await registroModel.getNotifications();
    return res.status(200).json({ data: notifications });
  } catch (error) {
    return next(error);
  }
}

export async function healthCheck(_req, res, next) {
  try {
    const dbRes = await query('SELECT NOW() AS server_time');
    return res.status(200).json({
      status: 'ok',
      service: 'control-equipos-salas',
      brand: 'PServicios',
      uptimeSeconds: Math.floor(process.uptime()),
      databaseTime: dbRes.rows[0].server_time
    });
  } catch (error) {
    return next(error);
  }
}

export default {
  getSummary,
  getNotifications,
  healthCheck
};
