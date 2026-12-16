import salaModel from '../models/sala.model.js';
import { AppError } from '../middleware/error.middleware.js';

const ALLOWED_ESTADOS = new Set(['operativa', 'mantenimiento', 'fuera_servicio']);

function parsePositiveId(value, label = 'ID') {
  const parsed = Number.parseInt(String(value), 10);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new AppError(`${label} inválido.`, 400, 'INVALID_ID');
  }
  return parsed;
}

function validateSalaPayload(body) {
  const {
    codigo,
    nombre,
    ubicacion,
    planta = null,
    responsable = null,
    estado = 'operativa',
    capacidad_equipos = 0,
    descripcion = null
  } = body || {};

  if (!codigo || !String(codigo).trim()) {
    throw new AppError('El código de la sala es obligatorio.', 400, 'VALIDATION_ERROR');
  }
  if (!nombre || !String(nombre).trim()) {
    throw new AppError('El nombre de la sala es obligatorio.', 400, 'VALIDATION_ERROR');
  }
  if (!ubicacion || !String(ubicacion).trim()) {
    throw new AppError('La ubicación de la sala es obligatoria.', 400, 'VALIDATION_ERROR');
  }
  if (!ALLOWED_ESTADOS.has(estado)) {
    throw new AppError(
      'Estado de sala inválido. Valores permitidos: operativa, mantenimiento, fuera_servicio.',
      400,
      'VALIDATION_ERROR'
    );
  }

  const capacidad = Number.parseInt(String(capacidad_equipos ?? 0), 10);
  if (Number.isNaN(capacidad) || capacidad < 0) {
    throw new AppError('La capacidad de equipos debe ser un número mayor o igual a 0.', 400, 'VALIDATION_ERROR');
  }

  return {
    codigo: String(codigo),
    nombre: String(nombre),
    ubicacion: String(ubicacion),
    planta: planta ? String(planta) : null,
    responsable: responsable ? String(responsable) : null,
    estado,
    capacidad_equipos: capacidad,
    descripcion: descripcion ? String(descripcion) : null
  };
}

export async function list(req, res, next) {
  try {
    const search = typeof req.query.search === 'string' ? req.query.search : '';
    const estado = typeof req.query.estado === 'string' ? req.query.estado : '';

    if (estado && !ALLOWED_ESTADOS.has(estado)) {
      throw new AppError('Filtro de estado de sala inválido.', 400, 'VALIDATION_ERROR');
    }

    const salas = await salaModel.findAll({ search, estado });
    return res.status(200).json({ data: salas });
  } catch (error) {
    return next(error);
  }
}

export async function getById(req, res, next) {
  try {
    const id = parsePositiveId(req.params.id, 'ID de sala');
    const sala = await salaModel.findById(id);
    if (!sala) {
      throw new AppError('Sala no encontrada.', 404, 'NOT_FOUND');
    }
    return res.status(200).json({ data: sala });
  } catch (error) {
    return next(error);
  }
}

export async function create(req, res, next) {
  try {
    const payload = validateSalaPayload(req.body);
    const created = await salaModel.create(payload);
    return res.status(201).json({ data: created });
  } catch (error) {
    return next(error);
  }
}

export async function update(req, res, next) {
  try {
    const id = parsePositiveId(req.params.id, 'ID de sala');
    const payload = validateSalaPayload(req.body);
    const updated = await salaModel.update(id, payload);
    if (!updated) {
      throw new AppError('Sala no encontrada.', 404, 'NOT_FOUND');
    }
    return res.status(200).json({ data: updated });
  } catch (error) {
    return next(error);
  }
}

export async function remove(req, res, next) {
  try {
    const id = parsePositiveId(req.params.id, 'ID de sala');
    const deleted = await salaModel.remove(id);
    if (!deleted) {
      throw new AppError('Sala no encontrada.', 404, 'NOT_FOUND');
    }
    return res.status(200).json({
      message: `Sala ${deleted.codigo} eliminada correctamente.`,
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
  update,
  remove
};
