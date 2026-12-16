import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import equipoModel from '../models/equipo.model.js';
import salaModel from '../models/sala.model.js';
import { AppError } from '../middleware/error.middleware.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const UPLOADS_EQUIPOS_DIR = path.resolve(__dirname, '..', '..', 'public', 'uploads', 'equipos');

const ALLOWED_ESTADOS = new Set(['operativo', 'observacion', 'mantenimiento', 'fuera_servicio']);
const ALLOWED_CRITICIDADES = new Set(['baja', 'media', 'alta', 'critica']);
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB
const MIME_TO_EXT = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp'
};

function parsePositiveId(value, label = 'ID') {
  const parsed = Number.parseInt(String(value), 10);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new AppError(`${label} inválido.`, 400, 'INVALID_ID');
  }
  return parsed;
}

function normalizeOptionalDate(value, fieldLabel) {
  if (value === undefined || value === null || String(value).trim() === '') {
    return null;
  }
  const str = String(value).trim().slice(0, 10);
  if (!DATE_REGEX.test(str)) {
    throw new AppError(`${fieldLabel} debe tener formato YYYY-MM-DD.`, 400, 'VALIDATION_ERROR');
  }
  return str;
}

function normalizeCaracteristicas(raw) {
  if (raw === undefined || raw === null) {
    return [];
  }
  if (!Array.isArray(raw)) {
    throw new AppError('Las características deben enviarse como una lista.', 400, 'VALIDATION_ERROR');
  }

  const cleaned = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const nombre = String(item.nombre || '').trim();
    const valor = String(item.valor || '').trim();
    if (!nombre && !valor) continue;
    if (!nombre || !valor) {
      throw new AppError(
        'Cada característica técnica debe incluir nombre y valor.',
        400,
        'VALIDATION_ERROR'
      );
    }
    cleaned.push({
      nombre: nombre.slice(0, 80),
      valor: valor.slice(0, 160)
    });
  }
  return cleaned;
}

async function deleteUploadedPhotoFile(fotoUrl) {
  if (!fotoUrl || typeof fotoUrl !== 'string' || !fotoUrl.startsWith('/uploads/equipos/')) {
    return;
  }
  const filename = path.basename(fotoUrl);
  const fullPath = path.join(UPLOADS_EQUIPOS_DIR, filename);
  try {
    await fs.unlink(fullPath);
  } catch (error) {
    if (error.code !== 'ENOENT') {
      console.warn('[UPLOAD] No se pudo eliminar foto anterior:', error.message);
    }
  }
}

async function saveBase64Photo(equipoId, dataUrl) {
  if (!dataUrl || typeof dataUrl !== 'string') {
    throw new AppError('Debes seleccionar una imagen válida.', 400, 'VALIDATION_ERROR');
  }

  const match = dataUrl.match(/^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=\s]+)$/i);
  if (!match) {
    throw new AppError(
      'Formato de imagen no soportado. Usa JPG, PNG o WEBP.',
      400,
      'INVALID_IMAGE_FORMAT'
    );
  }

  const mime = match[1].toLowerCase();
  const ext = MIME_TO_EXT[mime];
  const base64Body = match[2].replace(/\s+/g, '');
  const buffer = Buffer.from(base64Body, 'base64');

  if (buffer.length === 0) {
    throw new AppError('La imagen está vacía.', 400, 'EMPTY_IMAGE');
  }
  if (buffer.length > MAX_IMAGE_BYTES) {
    throw new AppError('La imagen supera el tamaño máximo permitido (5 MB).', 400, 'IMAGE_TOO_LARGE');
  }

  await fs.mkdir(UPLOADS_EQUIPOS_DIR, { recursive: true });
  const filename = `equipo-${equipoId}-${Date.now()}.${ext}`;
  const fullPath = path.join(UPLOADS_EQUIPOS_DIR, filename);
  await fs.writeFile(fullPath, buffer);

  return `/uploads/equipos/${filename}`;
}

async function validateEquipoPayload(body) {
  const {
    codigo,
    nombre,
    tipo,
    marca = null,
    modelo = null,
    numero_serie = null,
    sala_id,
    criticidad = 'media',
    estado = 'operativo',
    ultimo_mantenimiento = null,
    proximo_mantenimiento = null,
    caracteristicas = [],
    observaciones = null
  } = body || {};

  if (!codigo || !String(codigo).trim()) {
    throw new AppError('El código del equipo es obligatorio.', 400, 'VALIDATION_ERROR');
  }
  if (!nombre || !String(nombre).trim()) {
    throw new AppError('El nombre del equipo es obligatorio.', 400, 'VALIDATION_ERROR');
  }
  if (!tipo || !String(tipo).trim()) {
    throw new AppError('El tipo de equipo es obligatorio.', 400, 'VALIDATION_ERROR');
  }

  const parsedSalaId = parsePositiveId(sala_id, 'ID de sala');
  const salaExists = await salaModel.findById(parsedSalaId);
  if (!salaExists) {
    throw new AppError('La sala seleccionada no existe.', 400, 'INVALID_SALA');
  }

  if (!ALLOWED_CRITICIDADES.has(criticidad)) {
    throw new AppError('Criticidad inválida (baja, media, alta, critica).', 400, 'VALIDATION_ERROR');
  }
  if (!ALLOWED_ESTADOS.has(estado)) {
    throw new AppError(
      'Estado de equipo inválido (operativo, observacion, mantenimiento, fuera_servicio).',
      400,
      'VALIDATION_ERROR'
    );
  }

  return {
    codigo: String(codigo),
    nombre: String(nombre),
    tipo: String(tipo),
    marca: marca ? String(marca) : null,
    modelo: modelo ? String(modelo) : null,
    numero_serie: numero_serie ? String(numero_serie) : null,
    sala_id: parsedSalaId,
    criticidad,
    estado,
    ultimo_mantenimiento: normalizeOptionalDate(ultimo_mantenimiento, 'Último mantenimiento'),
    proximo_mantenimiento: normalizeOptionalDate(proximo_mantenimiento, 'Próximo mantenimiento'),
    caracteristicas: normalizeCaracteristicas(caracteristicas),
    observaciones: observaciones ? String(observaciones) : null
  };
}

export async function list(req, res, next) {
  try {
    const search = typeof req.query.search === 'string' ? req.query.search : '';
    const estado = typeof req.query.estado === 'string' ? req.query.estado : '';
    const criticidad = typeof req.query.criticidad === 'string' ? req.query.criticidad : '';
    const tipo = typeof req.query.tipo === 'string' ? req.query.tipo : '';
    const salaId = req.query.sala_id ? parsePositiveId(req.query.sala_id, 'Filtro sala_id') : null;

    if (estado && !ALLOWED_ESTADOS.has(estado)) {
      throw new AppError('Filtro de estado de equipo inválido.', 400, 'VALIDATION_ERROR');
    }
    if (criticidad && !ALLOWED_CRITICIDADES.has(criticidad)) {
      throw new AppError('Filtro de criticidad inválido.', 400, 'VALIDATION_ERROR');
    }

    const equipos = await equipoModel.findAll({ search, salaId, estado, criticidad, tipo });
    return res.status(200).json({ data: equipos });
  } catch (error) {
    return next(error);
  }
}

export async function getById(req, res, next) {
  try {
    const id = parsePositiveId(req.params.id, 'ID de equipo');
    const equipo = await equipoModel.findById(id);
    if (!equipo) {
      throw new AppError('Equipo no encontrado.', 404, 'NOT_FOUND');
    }
    return res.status(200).json({ data: equipo });
  } catch (error) {
    return next(error);
  }
}

export async function create(req, res, next) {
  try {
    const payload = await validateEquipoPayload(req.body);
    let created = await equipoModel.create(payload);

    if (req.body?.foto_data_url) {
      const fotoUrl = await saveBase64Photo(created.id, req.body.foto_data_url);
      created = await equipoModel.updateFoto(created.id, fotoUrl);
    }

    return res.status(201).json({ data: created });
  } catch (error) {
    return next(error);
  }
}

export async function update(req, res, next) {
  try {
    const id = parsePositiveId(req.params.id, 'ID de equipo');
    const existing = await equipoModel.findById(id);
    if (!existing) {
      throw new AppError('Equipo no encontrado.', 404, 'NOT_FOUND');
    }

    const payload = await validateEquipoPayload(req.body);
    let updated = await equipoModel.update(id, payload);

    if (req.body?.foto_data_url) {
      const fotoUrl = await saveBase64Photo(id, req.body.foto_data_url);
      await deleteUploadedPhotoFile(existing.foto_url);
      updated = await equipoModel.updateFoto(id, fotoUrl);
    }

    return res.status(200).json({ data: updated });
  } catch (error) {
    return next(error);
  }
}

export async function uploadFoto(req, res, next) {
  try {
    const id = parsePositiveId(req.params.id, 'ID de equipo');
    const existing = await equipoModel.findById(id);
    if (!existing) {
      throw new AppError('Equipo no encontrado.', 404, 'NOT_FOUND');
    }

    const fotoUrl = await saveBase64Photo(id, req.body?.dataUrl);
    await deleteUploadedPhotoFile(existing.foto_url);
    const updated = await equipoModel.updateFoto(id, fotoUrl);

    return res.status(200).json({
      message: 'Foto del equipo actualizada correctamente.',
      data: updated
    });
  } catch (error) {
    return next(error);
  }
}

export async function deleteFoto(req, res, next) {
  try {
    const id = parsePositiveId(req.params.id, 'ID de equipo');
    const existing = await equipoModel.findById(id);
    if (!existing) {
      throw new AppError('Equipo no encontrado.', 404, 'NOT_FOUND');
    }

    await deleteUploadedPhotoFile(existing.foto_url);
    const updated = await equipoModel.updateFoto(id, null);

    return res.status(200).json({
      message: 'Foto eliminada correctamente.',
      data: updated
    });
  } catch (error) {
    return next(error);
  }
}

export async function updateCaracteristicas(req, res, next) {
  try {
    const id = parsePositiveId(req.params.id, 'ID de equipo');
    const caracteristicas = normalizeCaracteristicas(req.body?.caracteristicas);
    const updated = await equipoModel.updateCaracteristicas(id, caracteristicas);
    if (!updated) {
      throw new AppError('Equipo no encontrado.', 404, 'NOT_FOUND');
    }

    return res.status(200).json({
      message: 'Características técnicas actualizadas.',
      data: updated
    });
  } catch (error) {
    return next(error);
  }
}

export async function remove(req, res, next) {
  try {
    const id = parsePositiveId(req.params.id, 'ID de equipo');
    const deleted = await equipoModel.remove(id);
    if (!deleted) {
      throw new AppError('Equipo no encontrado.', 404, 'NOT_FOUND');
    }
    await deleteUploadedPhotoFile(deleted.foto_url);

    return res.status(200).json({
      message: `Equipo ${deleted.codigo} eliminado correctamente.`,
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
  uploadFoto,
  deleteFoto,
  updateCaracteristicas,
  remove
};
