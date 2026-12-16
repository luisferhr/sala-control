import entregaTurnoModel from '../models/entregaTurno.model.js';
import { AppError } from '../middleware/error.middleware.js';

const ALLOWED_TURNOS = new Set(['8001', '8002', '8003']);
const ALLOWED_ESTADOS = new Set(['pendiente', 'visto', 'realizado', 'cerrado']);
const ALLOWED_NIVELES = new Set(['info', 'importante', 'urgente']);
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

function parsePositiveId(value, label = 'ID') {
  const parsed = Number.parseInt(String(value), 10);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new AppError(`${label} inválido.`, 400, 'INVALID_ID');
  }
  return parsed;
}

function validateOptionalDate(value, label) {
  if (!value || !String(value).trim()) {
    return '';
  }
  const str = String(value).trim();
  if (!DATE_REGEX.test(str)) {
    throw new AppError(`${label} debe tener formato YYYY-MM-DD.`, 400, 'VALIDATION_ERROR');
  }
  return str;
}

export async function list(req, res, next) {
  try {
    const search = typeof req.query.search === 'string' ? req.query.search : '';
    const turno = typeof req.query.turno === 'string' ? req.query.turno.trim() : '';
    const estado = typeof req.query.estado === 'string' ? req.query.estado.trim() : '';
    const fechaDesde = validateOptionalDate(req.query.fecha_desde, 'Fecha desde');
    const fechaHasta = validateOptionalDate(req.query.fecha_hasta, 'Fecha hasta');

    if (turno && !ALLOWED_TURNOS.has(turno)) {
      throw new AppError('Turno inválido (8001, 8002 o 8003).', 400, 'VALIDATION_ERROR');
    }
    if (estado && !ALLOWED_ESTADOS.has(estado)) {
      throw new AppError(
        'Estado inválido (pendiente, visto, realizado, cerrado).',
        400,
        'VALIDATION_ERROR'
      );
    }
    if (fechaDesde && fechaHasta && fechaDesde > fechaHasta) {
      throw new AppError(
        'La fecha inicial no puede ser posterior a la fecha final.',
        400,
        'VALIDATION_ERROR'
      );
    }

    const entregas = await entregaTurnoModel.findAll({
      search,
      turno,
      estado,
      fechaDesde,
      fechaHasta
    });

    return res.status(200).json({ data: entregas });
  } catch (error) {
    return next(error);
  }
}

export async function getById(req, res, next) {
  try {
    const id = parsePositiveId(req.params.id, 'ID de entrega de turno');
    const entrega = await entregaTurnoModel.findById(id);
    if (!entrega) {
      throw new AppError('Entrega de turno no encontrada.', 404, 'NOT_FOUND');
    }
    return res.status(200).json({ data: entrega });
  } catch (error) {
    return next(error);
  }
}

export async function create(req, res, next) {
  try {
    const { turno, asunto = null, mensaje } = req.body || {};

    if (!turno || !ALLOWED_TURNOS.has(String(turno).trim())) {
      throw new AppError(
        'Debes seleccionar un turno válido: 8001 (Noche), 8002 (Mañana) o 8003 (Tarde).',
        400,
        'VALIDATION_ERROR'
      );
    }

    if (!mensaje || String(mensaje).trim().length < 3) {
      throw new AppError('El mensaje de entrega de turno es obligatorio.', 400, 'VALIDATION_ERROR');
    }

    // La fecha y hora se asignan siempre automáticamente en el servidor (momento actual)
    const created = await entregaTurnoModel.create(
      {
        turno: String(turno).trim(),
        asunto: asunto ? String(asunto) : null,
        mensaje: String(mensaje)
      },
      req.user
    );

    return res.status(201).json({ data: created });
  } catch (error) {
    return next(error);
  }
}

export async function updateEstado(req, res, next) {
  try {
    const id = parsePositiveId(req.params.id, 'ID de entrega de turno');
    const { estado } = req.body || {};

    if (!estado || !ALLOWED_ESTADOS.has(String(estado).trim())) {
      throw new AppError(
        'Estado inválido. Valores permitidos: pendiente, visto, realizado, cerrado.',
        400,
        'VALIDATION_ERROR'
      );
    }

    const updated = await entregaTurnoModel.updateEstado(
      id,
      { estado: String(estado).trim() },
      req.user
    );
    if (!updated) {
      throw new AppError('Entrega de turno no encontrada.', 404, 'NOT_FOUND');
    }

    return res.status(200).json({ data: updated });
  } catch (error) {
    return next(error);
  }
}

export async function addNote(req, res, next) {
  try {
    const id = parsePositiveId(req.params.id, 'ID de entrega de turno');
    const { contenido } = req.body || {};

    if (!contenido || !String(contenido).trim()) {
      throw new AppError('El contenido de la nota es obligatorio.', 400, 'VALIDATION_ERROR');
    }

    const nota = await entregaTurnoModel.addNote(id, { contenido: String(contenido) }, req.user);
    if (!nota) {
      throw new AppError('Entrega de turno no encontrada.', 404, 'NOT_FOUND');
    }

    return res.status(201).json({ data: nota });
  } catch (error) {
    return next(error);
  }
}

export async function remove(req, res, next) {
  try {
    const id = parsePositiveId(req.params.id, 'ID de entrega de turno');
    const deleted = await entregaTurnoModel.remove(id);
    if (!deleted) {
      throw new AppError('Entrega de turno no encontrada.', 404, 'NOT_FOUND');
    }
    return res.status(200).json({
      message: 'Entrega de turno eliminada correctamente.',
      data: deleted
    });
  } catch (error) {
    return next(error);
  }
}

export async function recentUpdates(req, res, next) {
  try {
    const rawLimit = Number.parseInt(String(req.query.limit ?? 30), 10);
    const limit = Number.isNaN(rawLimit) ? 30 : Math.min(Math.max(rawLimit, 1), 100);
    const items = await entregaTurnoModel.getRecentUpdates(limit);
    return res.status(200).json({ data: items });
  } catch (error) {
    return next(error);
  }
}

export async function listTeamMessages(_req, res, next) {
  try {
    const data = await entregaTurnoModel.listTeamMessages();
    return res.status(200).json({ data });
  } catch (error) {
    return next(error);
  }
}

export async function createTeamMessage(req, res, next) {
  try {
    const { titulo = null, mensaje, nivel = 'info' } = req.body || {};

    if (!mensaje || String(mensaje).trim().length < 3) {
      throw new AppError(
        'El mensaje para el equipo debe tener al menos 3 caracteres.',
        400,
        'VALIDATION_ERROR'
      );
    }

    const cleanNivel = String(nivel || 'info').trim().toLowerCase();
    if (!ALLOWED_NIVELES.has(cleanNivel)) {
      throw new AppError('Nivel inválido (info, importante, urgente).', 400, 'VALIDATION_ERROR');
    }

    const created = await entregaTurnoModel.createTeamMessage(
      {
        titulo: titulo ? String(titulo) : null,
        mensaje: String(mensaje),
        nivel: cleanNivel
      },
      req.user
    );

    return res.status(201).json({ data: created });
  } catch (error) {
    return next(error);
  }
}

export async function deleteTeamMessage(req, res, next) {
  try {
    const id = parsePositiveId(req.params.id, 'ID de comunicado');
    const deleted = await entregaTurnoModel.deleteTeamMessage(id);
    if (!deleted) {
      throw new AppError('Comunicado no encontrado.', 404, 'NOT_FOUND');
    }
    return res.status(200).json({
      message: 'Comunicado eliminado correctamente.',
      data: deleted
    });
  } catch (error) {
    return next(error);
  }
}

export async function listNotasImportantes(req, res, next) {
  try {
    const search = typeof req.query.search === 'string' ? req.query.search : '';
    const onlyFavorites = req.query.favoritos === 'true';
    const sortBy = req.query.sort === 'created' ? 'created' : 'updated';
    const equipoId = req.query.equipo_id
      ? parsePositiveId(req.query.equipo_id, 'ID de equipo')
      : null;
    const data = await entregaTurnoModel.listNotasImportantes({
      userId: req.user.id,
      onlyFavorites,
      search,
      sortBy,
      equipoId
    });
    return res.status(200).json({ data });
  } catch (error) {
    return next(error);
  }
}

export async function createNotaImportante(req, res, next) {
  try {
    const { titulo = null, contenido, equipo_id = null } = req.body || {};
    if (!contenido || String(contenido).trim().length < 2) {
      throw new AppError('El contenido de la nota es obligatorio.', 400, 'VALIDATION_ERROR');
    }

    const equipoId =
      equipo_id !== null && equipo_id !== undefined && String(equipo_id).trim() !== ''
        ? parsePositiveId(equipo_id, 'ID de equipo')
        : null;

    const created = await entregaTurnoModel.createNotaImportante(
      {
        titulo: titulo ? String(titulo) : null,
        contenido: String(contenido),
        equipoId
      },
      req.user
    );
    return res.status(201).json({ data: created });
  } catch (error) {
    return next(error);
  }
}

export async function addRespuestaNotaImportante(req, res, next) {
  try {
    const notaId = parsePositiveId(req.params.notaId, 'ID de nota importante');
    const { contenido } = req.body || {};
    if (!contenido || !String(contenido).trim()) {
      throw new AppError('El contenido de la respuesta es obligatorio.', 400, 'VALIDATION_ERROR');
    }

    const created = await entregaTurnoModel.addRespuestaNotaImportante(
      notaId,
      { contenido: String(contenido) },
      req.user
    );
    if (!created) {
      throw new AppError('Nota importante no encontrada.', 404, 'NOT_FOUND');
    }
    return res.status(201).json({ data: created });
  } catch (error) {
    return next(error);
  }
}

export async function updateEstadoNotaImportante(req, res, next) {
  try {
    const notaId = parsePositiveId(req.params.notaId, 'ID de nota importante');
    const cleanEstado = String(req.body?.estado || '').trim().toLowerCase();
    if (!['abierta', 'cerrada'].includes(cleanEstado)) {
      throw new AppError('Estado inválido (abierta o cerrada).', 400, 'VALIDATION_ERROR');
    }

    const updated = await entregaTurnoModel.updateEstadoNotaImportante(notaId, cleanEstado, req.user);
    if (!updated) {
      throw new AppError('Nota importante no encontrada.', 404, 'NOT_FOUND');
    }

    return res.status(200).json({ data: updated });
  } catch (error) {
    return next(error);
  }
}

export async function toggleFavoritoNotaImportante(req, res, next) {
  try {
    const notaId = parsePositiveId(req.params.notaId, 'ID de nota importante');
    const result = await entregaTurnoModel.toggleFavoritoNotaImportante(notaId, req.user.id);
    if (!result) {
      throw new AppError('Nota importante no encontrada.', 404, 'NOT_FOUND');
    }
    return res.status(200).json({ data: result });
  } catch (error) {
    return next(error);
  }
}

export async function deleteNotaImportante(req, res, next) {
  try {
    const notaId = parsePositiveId(req.params.notaId, 'ID de nota importante');
    const existing = await entregaTurnoModel.findNotaImportanteById(notaId);
    if (!existing) {
      throw new AppError('Nota importante no encontrada.', 404, 'NOT_FOUND');
    }

    if (req.user.role !== 'admin' && existing.created_by !== req.user.id) {
      throw new AppError(
        'Solo un administrador o el autor de la nota puede eliminarla.',
        403,
        'FORBIDDEN'
      );
    }

    const deleted = await entregaTurnoModel.deleteNotaImportante(notaId);
    return res.status(200).json({
      message: 'Nota importante eliminada correctamente.',
      data: deleted
    });
  } catch (error) {
    return next(error);
  }
}

export default {
  list,
  getById,
  create,
  updateEstado,
  addNote,
  remove,
  recentUpdates,
  listTeamMessages,
  createTeamMessage,
  deleteTeamMessage,
  listNotasImportantes,
  createNotaImportante,
  updateEstadoNotaImportante,
  addRespuestaNotaImportante,
  toggleFavoritoNotaImportante,
  deleteNotaImportante
};
