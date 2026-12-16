import { query } from '../db/pool.js';

export async function findAll({ search = '', estado = '' } = {}) {
  const conditions = [];
  const params = [];

  if (search && search.trim()) {
    params.push(`%${search.trim()}%`);
    const p = `$${params.length}`;
    conditions.push(
      `(s.codigo ILIKE ${p} OR s.nombre ILIKE ${p} OR s.ubicacion ILIKE ${p} OR COALESCE(s.planta, '') ILIKE ${p} OR COALESCE(s.responsable, '') ILIKE ${p})`
    );
  }

  if (estado && estado.trim()) {
    params.push(estado.trim());
    conditions.push(`s.estado = $${params.length}`);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const { rows } = await query(
    `SELECT
       s.id,
       s.codigo,
       s.nombre,
       s.ubicacion,
       s.planta,
       s.responsable,
       s.estado,
       s.capacidad_equipos,
       s.descripcion,
       s.created_at,
       s.updated_at,
       COALESCE(eq.total_equipos, 0)::int AS total_equipos,
       COALESCE(eq.equipos_operativos, 0)::int AS equipos_operativos,
       COALESCE(eq.equipos_criticos_alerta, 0)::int AS equipos_criticos_alerta,
       COALESCE(reg.registros_abiertos, 0)::int AS registros_abiertos
     FROM salas s
     LEFT JOIN (
       SELECT
         sala_id,
         COUNT(*) AS total_equipos,
         COUNT(*) FILTER (WHERE estado = 'operativo') AS equipos_operativos,
         COUNT(*) FILTER (WHERE estado IN ('mantenimiento', 'fuera_servicio')) AS equipos_criticos_alerta
       FROM equipos
       GROUP BY sala_id
     ) eq ON eq.sala_id = s.id
     LEFT JOIN (
       SELECT
         sala_id,
         COUNT(*) FILTER (WHERE estado IN ('abierta', 'en_proceso', 'diferida')) AS registros_abiertos
       FROM registros
       GROUP BY sala_id
     ) reg ON reg.sala_id = s.id
     ${whereClause}
     ORDER BY s.codigo ASC`,
    params
  );

  return rows;
}

export async function findById(id) {
  const { rows } = await query(
    `SELECT
       s.id,
       s.codigo,
       s.nombre,
       s.ubicacion,
       s.planta,
       s.responsable,
       s.estado,
       s.capacidad_equipos,
       s.descripcion,
       s.created_at,
       s.updated_at,
       (SELECT COUNT(*)::int FROM equipos e WHERE e.sala_id = s.id) AS total_equipos,
       (SELECT COUNT(*)::int FROM equipos e WHERE e.sala_id = s.id AND e.estado = 'operativo') AS equipos_operativos,
       (SELECT COUNT(*)::int FROM registros r WHERE r.sala_id = s.id AND r.estado IN ('abierta', 'en_proceso', 'diferida')) AS registros_abiertos
     FROM salas s
     WHERE s.id = $1`,
    [id]
  );

  const sala = rows[0];
  if (!sala) {
    return null;
  }

  const [equiposRes, registrosRes] = await Promise.all([
    query(
      `SELECT
         e.id,
         e.codigo,
         e.nombre,
         e.tipo,
         e.marca,
         e.modelo,
         e.numero_serie,
         e.sala_id,
         e.criticidad,
         e.estado,
         e.foto_url,
         e.caracteristicas,
         e.observaciones,
         COALESCE(r.registros_abiertos, 0)::int AS registros_abiertos,
         COALESCE(ne.total_notas_equipo, 0)::int AS total_notas_equipo
       FROM equipos e
       LEFT JOIN (
         SELECT
           equipo_id,
           COUNT(*) FILTER (WHERE estado IN ('abierta', 'en_proceso', 'diferida')) AS registros_abiertos
         FROM registros
         WHERE equipo_id IS NOT NULL
         GROUP BY equipo_id
       ) r ON r.equipo_id = e.id
       LEFT JOIN (
         SELECT equipo_id, COUNT(*) AS total_notas_equipo
         FROM notas_importantes
         WHERE equipo_id IS NOT NULL
         GROUP BY equipo_id
       ) ne ON ne.equipo_id = e.id
       WHERE e.sala_id = $1
       ORDER BY e.codigo ASC`,
      [id]
    ),
    query(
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
       WHERE r.sala_id = $1
       ORDER BY r.updated_at DESC, r.id DESC`,
      [id]
    )
  ]);

  return {
    ...sala,
    equipos: equiposRes.rows,
    registros: registrosRes.rows
  };
}

export async function create({
  codigo,
  nombre,
  ubicacion,
  planta = null,
  responsable = null,
  estado = 'operativa',
  capacidad_equipos = 0,
  descripcion = null
}) {
  const { rows } = await query(
    `INSERT INTO salas (
       codigo, nombre, ubicacion, planta, responsable, estado, capacidad_equipos, descripcion
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     RETURNING *`,
    [
      codigo.trim().toUpperCase(),
      nombre.trim(),
      ubicacion.trim(),
      planta ? planta.trim() : null,
      responsable ? responsable.trim() : null,
      estado,
      capacidad_equipos,
      descripcion ? descripcion.trim() : null
    ]
  );
  return rows[0];
}

export async function update(
  id,
  {
    codigo,
    nombre,
    ubicacion,
    planta = null,
    responsable = null,
    estado,
    capacidad_equipos = 0,
    descripcion = null
  }
) {
  const { rows } = await query(
    `UPDATE salas
     SET
       codigo = $1,
       nombre = $2,
       ubicacion = $3,
       planta = $4,
       responsable = $5,
       estado = $6,
       capacidad_equipos = $7,
       descripcion = $8,
       updated_at = NOW()
     WHERE id = $9
     RETURNING *`,
    [
      codigo.trim().toUpperCase(),
      nombre.trim(),
      ubicacion.trim(),
      planta ? planta.trim() : null,
      responsable ? responsable.trim() : null,
      estado,
      capacidad_equipos,
      descripcion ? descripcion.trim() : null,
      id
    ]
  );
  return rows[0] || null;
}

export async function remove(id) {
  const { rows } = await query('DELETE FROM salas WHERE id = $1 RETURNING id, codigo, nombre', [id]);
  return rows[0] || null;
}

export default {
  findAll,
  findById,
  create,
  update,
  remove
};
