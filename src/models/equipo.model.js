import { query } from '../db/pool.js';

export async function findAll({
  search = '',
  salaId = null,
  estado = '',
  criticidad = '',
  tipo = ''
} = {}) {
  const conditions = [];
  const params = [];

  if (search && search.trim()) {
    params.push(`%${search.trim()}%`);
    const p = `$${params.length}`;
    conditions.push(
      `(e.codigo ILIKE ${p} OR e.nombre ILIKE ${p} OR e.tipo ILIKE ${p} OR COALESCE(e.marca, '') ILIKE ${p} OR COALESCE(e.modelo, '') ILIKE ${p} OR COALESCE(e.numero_serie, '') ILIKE ${p} OR s.nombre ILIKE ${p} OR s.codigo ILIKE ${p})`
    );
  }

  if (salaId) {
    params.push(salaId);
    conditions.push(`e.sala_id = $${params.length}`);
  }

  if (estado && estado.trim()) {
    params.push(estado.trim());
    conditions.push(`e.estado = $${params.length}`);
  }

  if (criticidad && criticidad.trim()) {
    params.push(criticidad.trim());
    conditions.push(`e.criticidad = $${params.length}`);
  }

  if (tipo && tipo.trim()) {
    params.push(tipo.trim());
    conditions.push(`LOWER(e.tipo) = LOWER($${params.length})`);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const { rows } = await query(
    `SELECT
       e.id,
       e.codigo,
       e.nombre,
       e.tipo,
       e.marca,
       e.modelo,
       e.numero_serie,
       e.sala_id,
       s.codigo AS sala_codigo,
       s.nombre AS sala_nombre,
       e.criticidad,
       e.estado,
       e.ultimo_mantenimiento,
       e.proximo_mantenimiento,
       e.foto_url,
       e.caracteristicas,
       e.observaciones,
       e.created_at,
       e.updated_at,
       COALESCE(r.registros_abiertos, 0)::int AS registros_abiertos
     FROM equipos e
     INNER JOIN salas s ON s.id = e.sala_id
     LEFT JOIN (
       SELECT
         equipo_id,
         COUNT(*) FILTER (WHERE estado IN ('abierta', 'en_proceso', 'diferida')) AS registros_abiertos
       FROM registros
       WHERE equipo_id IS NOT NULL
       GROUP BY equipo_id
     ) r ON r.equipo_id = e.id
     ${whereClause}
     ORDER BY e.codigo ASC`,
    params
  );

  return rows;
}

export async function findById(id) {
  const { rows } = await query(
    `SELECT
       e.id,
       e.codigo,
       e.nombre,
       e.tipo,
       e.marca,
       e.modelo,
       e.numero_serie,
       e.sala_id,
       s.codigo AS sala_codigo,
       s.nombre AS sala_nombre,
       s.ubicacion AS sala_ubicacion,
       e.criticidad,
       e.estado,
       e.ultimo_mantenimiento,
       e.proximo_mantenimiento,
       e.foto_url,
       e.caracteristicas,
       e.observaciones,
       e.created_at,
       e.updated_at
     FROM equipos e
     INNER JOIN salas s ON s.id = e.sala_id
     WHERE e.id = $1`,
    [id]
  );

  const equipo = rows[0];
  if (!equipo) {
    return null;
  }

  const registrosRes = await query(
    `SELECT
       r.id,
       r.codigo,
       r.sala_id,
       s.codigo AS sala_codigo,
       s.nombre AS sala_nombre,
       r.equipo_id,
       e.codigo AS equipo_codigo,
       e.nombre AS equipo_nombre,
       r.prioridad,
       r.estado,
       r.numero_aviso,
       r.numero_tarjeta,
       r.tarjeta_color,
       r.empresa_ejecutora,
       r.titulo,
       r.updated_at,
       COALESCE(n.total_notas, 0)::int AS total_notas
     FROM registros r
     INNER JOIN salas s ON s.id = r.sala_id
     LEFT JOIN equipos e ON e.id = r.equipo_id
     LEFT JOIN (
       SELECT registro_id, COUNT(*) AS total_notas
       FROM registro_notas
       GROUP BY registro_id
     ) n ON n.registro_id = r.id
     WHERE r.equipo_id = $1
     ORDER BY r.updated_at DESC, r.id DESC`,
    [id]
  );

  return {
    ...equipo,
    registros: registrosRes.rows
  };
}

export async function create({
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
  foto_url = null,
  caracteristicas = [],
  observaciones = null
}) {
  const { rows } = await query(
    `INSERT INTO equipos (
       codigo, nombre, tipo, marca, modelo, numero_serie, sala_id,
       criticidad, estado, ultimo_mantenimiento, proximo_mantenimiento,
       foto_url, caracteristicas, observaciones
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13::jsonb, $14)
     RETURNING id`,
    [
      codigo.trim().toUpperCase(),
      nombre.trim(),
      tipo.trim(),
      marca ? marca.trim() : null,
      modelo ? modelo.trim() : null,
      numero_serie ? numero_serie.trim() : null,
      sala_id,
      criticidad,
      estado,
      ultimo_mantenimiento || null,
      proximo_mantenimiento || null,
      foto_url || null,
      JSON.stringify(Array.isArray(caracteristicas) ? caracteristicas : []),
      observaciones ? observaciones.trim() : null
    ]
  );
  return findById(rows[0].id);
}

export async function update(
  id,
  {
    codigo,
    nombre,
    tipo,
    marca = null,
    modelo = null,
    numero_serie = null,
    sala_id,
    criticidad,
    estado,
    ultimo_mantenimiento = null,
    proximo_mantenimiento = null,
    caracteristicas = [],
    observaciones = null
  }
) {
  const { rows } = await query(
    `UPDATE equipos
     SET
       codigo = $1,
       nombre = $2,
       tipo = $3,
       marca = $4,
       modelo = $5,
       numero_serie = $6,
       sala_id = $7,
       criticidad = $8,
       estado = $9,
       ultimo_mantenimiento = $10,
       proximo_mantenimiento = $11,
       caracteristicas = $12::jsonb,
       observaciones = $13,
       updated_at = NOW()
     WHERE id = $14
     RETURNING id`,
    [
      codigo.trim().toUpperCase(),
      nombre.trim(),
      tipo.trim(),
      marca ? marca.trim() : null,
      modelo ? modelo.trim() : null,
      numero_serie ? numero_serie.trim() : null,
      sala_id,
      criticidad,
      estado,
      ultimo_mantenimiento || null,
      proximo_mantenimiento || null,
      JSON.stringify(Array.isArray(caracteristicas) ? caracteristicas : []),
      observaciones ? observaciones.trim() : null,
      id
    ]
  );
  if (!rows[0]) {
    return null;
  }
  return findById(rows[0].id);
}

export async function updateFoto(id, fotoUrl) {
  const { rows } = await query(
    `UPDATE equipos
     SET foto_url = $1, updated_at = NOW()
     WHERE id = $2
     RETURNING id`,
    [fotoUrl || null, id]
  );
  if (!rows[0]) {
    return null;
  }
  return findById(rows[0].id);
}

export async function updateCaracteristicas(id, caracteristicas = []) {
  const { rows } = await query(
    `UPDATE equipos
     SET caracteristicas = $1::jsonb, updated_at = NOW()
     WHERE id = $2
     RETURNING id`,
    [JSON.stringify(Array.isArray(caracteristicas) ? caracteristicas : []), id]
  );
  if (!rows[0]) {
    return null;
  }
  return findById(rows[0].id);
}

export async function remove(id) {
  const { rows } = await query(
    'DELETE FROM equipos WHERE id = $1 RETURNING id, codigo, nombre, foto_url',
    [id]
  );
  return rows[0] || null;
}

export default {
  findAll,
  findById,
  create,
  update,
  updateFoto,
  updateCaracteristicas,
  remove
};
