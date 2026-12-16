import registroModel from '../models/registro.model.js';
import salaModel from '../models/sala.model.js';
import equipoModel from '../models/equipo.model.js';
import sheetsSyncModel from '../models/sheetsSync.model.js';
import { AppError } from '../middleware/error.middleware.js';

const ALLOWED_PRIORIDADES = new Set(['1', '2', '3']);
const ALLOWED_ESTADOS = new Set(['abierta', 'en_proceso', 'cerrada', 'diferida']);
const ALLOWED_TARJETA_COLORS = new Set(['azul', 'roja']);
const ALLOWED_TARJETA_FILTERS = new Set(['azul', 'roja', 'sin_tarjeta']);
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

function parsePositiveId(value, label = 'ID') {
  const parsed = Number.parseInt(String(value), 10);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new AppError(`${label} inválido.`, 400, 'INVALID_ID');
  }
  return parsed;
}

function validateOptionalDateParam(value, label) {
  if (!value || !String(value).trim()) {
    return '';
  }
  const str = String(value).trim();
  if (!DATE_REGEX.test(str)) {
    throw new AppError(`${label} debe tener formato YYYY-MM-DD.`, 400, 'VALIDATION_ERROR');
  }
  return str;
}

async function validateRegistroPayload(body, { isCreate = false } = {}) {
  const {
    sala_id,
    equipo_id = null,
    prioridad = '2',
    estado = 'abierta',
    numero_aviso = null,
    numero_tarjeta = null,
    tarjeta_color = null,
    empresa_ejecutora = null,
    titulo,
    descripcion,
    responsable = null,
    fecha_programada = null,
    comentario_estado = null
  } = body || {};

  const parsedSalaId = parsePositiveId(sala_id, 'ID de sala');
  const sala = await salaModel.findById(parsedSalaId);
  if (!sala) {
    throw new AppError('La sala especificada no existe.', 400, 'INVALID_SALA');
  }

  let parsedEquipoId = null;
  if (equipo_id !== null && equipo_id !== undefined && String(equipo_id).trim() !== '') {
    parsedEquipoId = parsePositiveId(equipo_id, 'ID de equipo');
    const equipo = await equipoModel.findById(parsedEquipoId);
    if (!equipo) {
      throw new AppError('El equipo especificado no existe.', 400, 'INVALID_EQUIPO');
    }
    if (equipo.sala_id !== parsedSalaId) {
      throw new AppError(
        'El equipo seleccionado no pertenece a la sala indicada.',
        400,
        'EQUIPO_SALA_MISMATCH'
      );
    }
  }

  const normalizedPrioridad = String(prioridad).trim();
  if (!ALLOWED_PRIORIDADES.has(normalizedPrioridad)) {
    throw new AppError('Prioridad inválida. Valores permitidos: 1, 2 o 3.', 400, 'VALIDATION_ERROR');
  }

  if (!ALLOWED_ESTADOS.has(estado)) {
    throw new AppError(
      'Estado inválido (abierta, en_proceso, cerrada, diferida).',
      400,
      'VALIDATION_ERROR'
    );
  }

  const cleanAviso =
    numero_aviso !== null && numero_aviso !== undefined && String(numero_aviso).trim() !== ''
      ? String(numero_aviso).trim()
      : null;

  const cleanTarjeta =
    numero_tarjeta !== null && numero_tarjeta !== undefined && String(numero_tarjeta).trim() !== ''
      ? String(numero_tarjeta).trim()
      : null;

  let cleanColor = null;
  if (cleanTarjeta) {
    const normalizedColor = tarjeta_color ? String(tarjeta_color).trim().toLowerCase() : '';
    if (!ALLOWED_TARJETA_COLORS.has(normalizedColor)) {
      throw new AppError(
        'Cuando se ingresa tarjeta MA debes seleccionar el color (azul o roja).',
        400,
        'VALIDATION_ERROR'
      );
    }
    cleanColor = normalizedColor;
  }

  if (!titulo || String(titulo).trim().length < 3) {
    throw new AppError('El título debe tener al menos 3 caracteres.', 400, 'VALIDATION_ERROR');
  }
  if (!descripcion || String(descripcion).trim().length < 5) {
    throw new AppError('La descripción debe tener al menos 5 caracteres.', 400, 'VALIDATION_ERROR');
  }

  let parsedFechaProgramada = null;
  if (fecha_programada && String(fecha_programada).trim() !== '') {
    const dt = new Date(fecha_programada);
    if (Number.isNaN(dt.getTime())) {
      throw new AppError('Fecha programada inválida.', 400, 'VALIDATION_ERROR');
    }
    parsedFechaProgramada = dt.toISOString();
  }

  return {
    sala_id: parsedSalaId,
    equipo_id: parsedEquipoId,
    prioridad: normalizedPrioridad,
    estado,
    numero_aviso: cleanAviso,
    numero_tarjeta: cleanTarjeta,
    tarjeta_color: cleanColor,
    empresa_ejecutora:
      empresa_ejecutora && String(empresa_ejecutora).trim()
        ? String(empresa_ejecutora).trim()
        : null,
    titulo: String(titulo),
    descripcion: String(descripcion),
    responsable: responsable ? String(responsable) : null,
    fecha_programada: parsedFechaProgramada,
    ...(!isCreate
      ? { comentario_estado: comentario_estado ? String(comentario_estado) : null }
      : {})
  };
}

async function tryAutoSyncSheets(registro) {
  if (!sheetsSyncModel.isConfigured() || !registro) {
    return { synced: false, skipped: true };
  }
  try {
    const result = await sheetsSyncModel.syncRegistro(registro);
    if (result.synced) {
      await registroModel.markSynced(registro.id);
    }
    return result;
  } catch (error) {
    console.warn(`[SHEETS] Error sincronizando ${registro.codigo}:`, error.message);
    return { synced: false, error: error.message };
  }
}

export async function filterOptions(_req, res, next) {
  try {
    const data = await registroModel.getFilterOptions();
    return res.status(200).json({ data });
  } catch (error) {
    return next(error);
  }
}

export async function list(req, res, next) {
  try {
    const search = typeof req.query.search === 'string' ? req.query.search : '';
    const empresa = typeof req.query.empresa === 'string' ? req.query.empresa : '';
    const estado = typeof req.query.estado === 'string' ? req.query.estado : '';
    const prioridad = typeof req.query.prioridad === 'string' ? req.query.prioridad : '';
    const tarjeta = typeof req.query.tarjeta === 'string' ? req.query.tarjeta.trim().toLowerCase() : '';
    const salaId = req.query.sala_id ? parsePositiveId(req.query.sala_id, 'Filtro sala_id') : null;
    const equipoId = req.query.equipo_id
      ? parsePositiveId(req.query.equipo_id, 'Filtro equipo_id')
      : null;
    const operadorId = req.query.operador_id
      ? parsePositiveId(req.query.operador_id, 'Filtro operador_id')
      : null;
    const fechaDesde = validateOptionalDateParam(req.query.fecha_desde, 'Fecha desde');
    const fechaHasta = validateOptionalDateParam(req.query.fecha_hasta, 'Fecha hasta');

    if (estado && !ALLOWED_ESTADOS.has(estado)) {
      throw new AppError('Filtro de estado inválido.', 400, 'VALIDATION_ERROR');
    }
    if (prioridad && !ALLOWED_PRIORIDADES.has(prioridad)) {
      throw new AppError('Filtro de prioridad inválido (1, 2 o 3).', 400, 'VALIDATION_ERROR');
    }
    if (tarjeta && !ALLOWED_TARJETA_FILTERS.has(tarjeta)) {
      throw new AppError(
        'Filtro de tarjeta inválido (azul, roja o sin_tarjeta).',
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

    const rawLimit = Number.parseInt(String(req.query.limit ?? 200), 10);
    const rawOffset = Number.parseInt(String(req.query.offset ?? 0), 10);
    const limit = Number.isNaN(rawLimit) ? 200 : Math.min(Math.max(rawLimit, 1), 500);
    const offset = Number.isNaN(rawOffset) ? 0 : Math.max(rawOffset, 0);

    const registros = await registroModel.findAll({
      search,
      salaId,
      equipoId,
      operadorId,
      empresa,
      estado,
      prioridad,
      tarjeta,
      fechaDesde,
      fechaHasta,
      limit,
      offset
    });

    return res.status(200).json({ data: registros });
  } catch (error) {
    return next(error);
  }
}

export async function getById(req, res, next) {
  try {
    const id = parsePositiveId(req.params.id, 'ID de registro');
    const registro = await registroModel.findById(id);
    if (!registro) {
      throw new AppError('Registro no encontrado.', 404, 'NOT_FOUND');
    }
    return res.status(200).json({ data: registro });
  } catch (error) {
    return next(error);
  }
}

export async function create(req, res, next) {
  try {
    const payload = await validateRegistroPayload(req.body, { isCreate: true });
    const created = await registroModel.create(payload, req.user);
    const sheetsSync = await tryAutoSyncSheets(created);

    return res.status(201).json({
      data: created,
      sheetsSync
    });
  } catch (error) {
    return next(error);
  }
}

export async function update(req, res, next) {
  try {
    const id = parsePositiveId(req.params.id, 'ID de registro');
    const payload = await validateRegistroPayload(req.body, { isCreate: false });
    const updated = await registroModel.update(id, payload, req.user);
    if (!updated) {
      throw new AppError('Registro no encontrado.', 404, 'NOT_FOUND');
    }

    const sheetsSync = await tryAutoSyncSheets(updated);
    return res.status(200).json({
      data: updated,
      sheetsSync
    });
  } catch (error) {
    return next(error);
  }
}

export async function changeStatus(req, res, next) {
  try {
    const id = parsePositiveId(req.params.id, 'ID de registro');
    const { estado, comentario = null } = req.body || {};

    if (!estado || !ALLOWED_ESTADOS.has(estado)) {
      throw new AppError(
        'Estado inválido (abierta, en_proceso, cerrada, diferida).',
        400,
        'VALIDATION_ERROR'
      );
    }

    const updated = await registroModel.changeStatus(
      id,
      { estado, comentario: comentario ? String(comentario) : null },
      req.user
    );
    if (!updated) {
      throw new AppError('Registro no encontrado.', 404, 'NOT_FOUND');
    }

    const sheetsSync = await tryAutoSyncSheets(updated);
    return res.status(200).json({
      data: updated,
      sheetsSync
    });
  } catch (error) {
    return next(error);
  }
}

export async function changeEmpresa(req, res, next) {
  try {
    const id = parsePositiveId(req.params.id, 'ID de registro');
    const rawEmpresa = req.body?.empresa_ejecutora;
    const cleanEmpresa =
      rawEmpresa !== undefined && rawEmpresa !== null ? String(rawEmpresa).trim() : '';

    if (!cleanEmpresa) {
      throw new AppError(
        'Debes ingresar el nombre de la empresa que ejecutará el trabajo.',
        400,
        'VALIDATION_ERROR'
      );
    }

    const updated = await registroModel.changeEmpresa(
      id,
      { empresa_ejecutora: cleanEmpresa },
      req.user
    );
    if (!updated) {
      throw new AppError('Registro no encontrado.', 404, 'NOT_FOUND');
    }

    const sheetsSync = await tryAutoSyncSheets(updated);
    return res.status(200).json({
      message: 'Empresa ejecutora actualizada y registrada en notas.',
      data: updated,
      sheetsSync
    });
  } catch (error) {
    return next(error);
  }
}

export async function addNote(req, res, next) {
  try {
    const id = parsePositiveId(req.params.id, 'ID de registro');
    const { contenido } = req.body || {};

    if (!contenido || !String(contenido).trim()) {
      throw new AppError('El contenido de la nota es obligatorio.', 400, 'VALIDATION_ERROR');
    }

    const nota = await registroModel.addNote(id, { contenido: String(contenido) }, req.user);
    if (!nota) {
      throw new AppError('Registro no encontrado.', 404, 'NOT_FOUND');
    }

    return res.status(201).json({ data: nota });
  } catch (error) {
    return next(error);
  }
}

export async function syncSheets(_req, res, next) {
  try {
    if (!sheetsSyncModel.isConfigured()) {
      throw new AppError(
        'La sincronización con Google Sheets no está habilitada o faltan credenciales en .env.',
        400,
        'SHEETS_NOT_CONFIGURED'
      );
    }

    const registros = await registroModel.findAll({ limit: 500, offset: 0 });
    const result = await sheetsSyncModel.syncAllRegistros(registros);
    for (const reg of registros) {
      await registroModel.markSynced(reg.id);
    }

    return res.status(200).json({
      message: `Sincronizados ${result.count} registros con la pestaña "${result.tabName}".`,
      data: result
    });
  } catch (error) {
    return next(error);
  }
}

export async function remove(req, res, next) {
  try {
    const id = parsePositiveId(req.params.id, 'ID de registro');
    const deleted = await registroModel.remove(id);
    if (!deleted) {
      throw new AppError('Registro no encontrado.', 404, 'NOT_FOUND');
    }
    return res.status(200).json({
      message: `Registro ${deleted.codigo} eliminado correctamente.`,
      data: deleted
    });
  } catch (error) {
    return next(error);
  }
}

export default {
  filterOptions,
  list,
  getById,
  create,
  update,
  changeStatus,
  changeEmpresa,
  addNote,
  syncSheets,
  remove
};
