import { query, withTransaction } from '../db/pool.js';

function formatRegistroCode(sequenceNumber) {
  return `REG-${String(sequenceNumber).padStart(4, '0')}`;
}

export async function getFilterOptions() {
  const [operadoresRes, empresasRes] = await Promise.all([
    query(
      `SELECT id, username, full_name, role
       FROM users
       ORDER BY full_name ASC`
    ),
    query(
      `SELECT DISTINCT TRIM(empresa_ejecutora) AS empresa
       FROM registros
       WHERE empresa_ejecutora IS NOT NULL AND TRIM(empresa_ejecutora) <> ''
       ORDER BY empresa ASC`
    )
  ]);

  return {
    operadores: operadoresRes.rows,
    empresas: empresasRes.rows.map((r) => r.empresa)
  };
}

const ALLOWED_TARJETA_FILTERS = new Set(['azul', 'roja', 'sin_tarjeta']);

function buildTarjetaSqlCondition(tarjeta, alias = 'r') {
  if (tarjeta === 'azul') {
    return `${alias}.numero_tarjeta IS NOT NULL AND TRIM(${alias}.numero_tarjeta) <> '' AND ${alias}.tarjeta_color = 'azul'`;
  }
  if (tarjeta === 'roja') {
    return `${alias}.numero_tarjeta IS NOT NULL AND TRIM(${alias}.numero_tarjeta) <> '' AND ${alias}.tarjeta_color = 'roja'`;
  }
  if (tarjeta === 'sin_tarjeta') {
    return `(${alias}.numero_tarjeta IS NULL OR TRIM(${alias}.numero_tarjeta) = '')`;
  }
  return '';
}

export async function findAll({
  search = '',
  salaId = null,
  equipoId = null,
  operadorId = null,
  empresa = '',
  estado = '',
  prioridad = '',
  tarjeta = '',
  fechaDesde = '',
  fechaHasta = '',
  limit = 200,
  offset = 0
} = {}) {
  const conditions = [];
  const params = [];

  if (search && search.trim()) {
    params.push(`%${search.trim()}%`);
    const p = `$${params.length}`;
    conditions.push(
      `(r.codigo ILIKE ${p} OR r.titulo ILIKE ${p} OR r.descripcion ILIKE ${p} OR COALESCE(r.numero_aviso, '') ILIKE ${p} OR COALESCE(r.numero_tarjeta, '') ILIKE ${p} OR COALESCE(r.empresa_ejecutora, '') ILIKE ${p} OR s.nombre ILIKE ${p} OR s.codigo ILIKE ${p} OR COALESCE(e.nombre, '') ILIKE ${p} OR COALESCE(e.codigo, '') ILIKE ${p})`
    );
  }

  if (salaId) {
    params.push(salaId);
    conditions.push(`r.sala_id = $${params.length}`);
  }

  if (equipoId) {
    params.push(equipoId);
    conditions.push(`r.equipo_id = $${params.length}`);
  }

  if (operadorId) {
    params.push(operadorId);
    const p = `$${params.length}`;
    conditions.push(`(r.created_by = ${p} OR r.updated_by = ${p})`);
  }

  if (empresa && empresa.trim()) {
    params.push(`%${empresa.trim()}%`);
    conditions.push(`COALESCE(r.empresa_ejecutora, '') ILIKE $${params.length}`);
  }

  if (estado && estado.trim()) {
    params.push(estado.trim());
    conditions.push(`r.estado = $${params.length}`);
  }

  if (prioridad && prioridad.trim()) {
    params.push(prioridad.trim());
    conditions.push(`r.prioridad = $${params.length}`);
  }

  if (tarjeta && ALLOWED_TARJETA_FILTERS.has(tarjeta.trim())) {
    conditions.push(buildTarjetaSqlCondition(tarjeta.trim(), 'r'));
  }

  if (fechaDesde && fechaDesde.trim()) {
    params.push(fechaDesde.trim());
    conditions.push(`r.updated_at >= $${params.length}::date`);
  }

  if (fechaHasta && fechaHasta.trim()) {
    params.push(fechaHasta.trim());
    conditions.push(`r.updated_at < ($${params.length}::date + INTERVAL '1 day')`);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  params.push(limit);
  const limitParam = `$${params.length}`;
  params.push(offset);
  const offsetParam = `$${params.length}`;

  const { rows } = await query(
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
       r.descripcion,
       r.responsable,
       r.fecha_programada,
       r.fecha_cierre,
       r.created_by,
       uc.full_name AS created_by_nombre,
       r.updated_by,
       uu.full_name AS updated_by_nombre,
       r.sheets_synced_at,
       r.created_at,
       r.updated_at,
       COALESCE(n.total_notas, 0)::int AS total_notas
     FROM registros r
     INNER JOIN salas s ON s.id = r.sala_id
     LEFT JOIN equipos e ON e.id = r.equipo_id
     LEFT JOIN users uc ON uc.id = r.created_by
     LEFT JOIN users uu ON uu.id = r.updated_by
     LEFT JOIN (
       SELECT registro_id, COUNT(*) AS total_notas
       FROM registro_notas
       GROUP BY registro_id
     ) n ON n.registro_id = r.id
     ${whereClause}
     ORDER BY r.updated_at DESC, r.id DESC
     LIMIT ${limitParam} OFFSET ${offsetParam}`,
    params
  );

  return rows;
}

export async function findById(id) {
  const { rows } = await query(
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
       r.descripcion,
       r.responsable,
       r.fecha_programada,
       r.fecha_cierre,
       r.created_by,
       uc.full_name AS created_by_nombre,
       r.updated_by,
       uu.full_name AS updated_by_nombre,
       r.sheets_synced_at,
       r.created_at,
       r.updated_at
     FROM registros r
     INNER JOIN salas s ON s.id = r.sala_id
     LEFT JOIN equipos e ON e.id = r.equipo_id
     LEFT JOIN users uc ON uc.id = r.created_by
     LEFT JOIN users uu ON uu.id = r.updated_by
     WHERE r.id = $1`,
    [id]
  );

  const registro = rows[0];
  if (!registro) {
    return null;
  }

  const [notasRes, historialRes] = await Promise.all([
    query(
      `SELECT id, registro_id, user_id, autor_nombre, contenido, created_at
       FROM registro_notas
       WHERE registro_id = $1
       ORDER BY created_at ASC, id ASC`,
      [id]
    ),
    query(
      `SELECT id, registro_id, estado_anterior, estado_nuevo, comentario, user_id, autor_nombre, created_at
       FROM registro_historial
       WHERE registro_id = $1
       ORDER BY created_at DESC, id DESC`,
      [id]
    )
  ]);

  return {
    ...registro,
    notas: notasRes.rows,
    historial: historialRes.rows
  };
}

export async function create(
  {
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
    fecha_programada = null
  },
  actor
) {
  const createdId = await withTransaction(async (client) => {
    const seqRes = await client.query("SELECT nextval('registro_codigo_seq') AS seq");
    const codigo = formatRegistroCode(seqRes.rows[0].seq);
    const isClosed = estado === 'cerrada';

    const insertRes = await client.query(
      `INSERT INTO registros (
         codigo, sala_id, equipo_id, prioridad, estado,
         numero_aviso, numero_tarjeta, tarjeta_color, empresa_ejecutora,
         titulo, descripcion, responsable, fecha_programada, fecha_cierre,
         created_by, updated_by
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $15)
       RETURNING id`,
      [
        codigo,
        sala_id,
        equipo_id || null,
        prioridad,
        estado,
        numero_aviso ? numero_aviso.trim() : null,
        numero_tarjeta ? numero_tarjeta.trim() : null,
        numero_tarjeta ? tarjeta_color : null,
        empresa_ejecutora ? empresa_ejecutora.trim() : null,
        titulo.trim(),
        descripcion.trim(),
        responsable ? responsable.trim() : null,
        fecha_programada || null,
        isClosed ? new Date() : null,
        actor?.id || null
      ]
    );

    const registroId = insertRes.rows[0].id;
    const autorNombre = actor?.full_name || actor?.username || 'Sistema';

    await client.query(
      `INSERT INTO registro_historial (
         registro_id, estado_anterior, estado_nuevo, comentario, user_id, autor_nombre
       )
       VALUES ($1, NULL, $2, $3, $4, $5)`,
      [registroId, estado, 'Registro generado en bitácora operativa.', actor?.id || null, autorNombre]
    );

    return registroId;
  });

  return findById(createdId);
}

export async function update(
  id,
  {
    sala_id,
    equipo_id = null,
    prioridad,
    estado,
    numero_aviso = null,
    numero_tarjeta = null,
    tarjeta_color = null,
    empresa_ejecutora = null,
    titulo,
    descripcion,
    responsable = null,
    fecha_programada = null,
    comentario_estado = null
  },
  actor
) {
  const updatedId = await withTransaction(async (client) => {
    const existingRes = await client.query(
      'SELECT id, estado, fecha_cierre FROM registros WHERE id = $1 FOR UPDATE',
      [id]
    );
    const existing = existingRes.rows[0];
    if (!existing) {
      return null;
    }

    const nextEstado = estado || existing.estado;
    const statusChanged = nextEstado !== existing.estado;
    const isClosing = nextEstado === 'cerrada';
    const nextFechaCierre = isClosing ? existing.fecha_cierre || new Date() : null;

    await client.query(
      `UPDATE registros
       SET
         sala_id = $1,
         equipo_id = $2,
         prioridad = $3,
         estado = $4,
         numero_aviso = $5,
         numero_tarjeta = $6,
         tarjeta_color = $7,
         empresa_ejecutora = $8,
         titulo = $9,
         descripcion = $10,
         responsable = $11,
         fecha_programada = $12,
         fecha_cierre = $13,
         updated_by = $14,
         updated_at = NOW()
       WHERE id = $15`,
      [
        sala_id,
        equipo_id || null,
        prioridad,
        nextEstado,
        numero_aviso ? numero_aviso.trim() : null,
        numero_tarjeta ? numero_tarjeta.trim() : null,
        numero_tarjeta ? tarjeta_color : null,
        empresa_ejecutora ? empresa_ejecutora.trim() : null,
        titulo.trim(),
        descripcion.trim(),
        responsable ? responsable.trim() : null,
        fecha_programada || null,
        nextFechaCierre,
        actor?.id || null,
        id
      ]
    );

    if (statusChanged) {
      const autorNombre = actor?.full_name || actor?.username || 'Sistema';
      await client.query(
        `INSERT INTO registro_historial (
           registro_id, estado_anterior, estado_nuevo, comentario, user_id, autor_nombre
         )
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [
          id,
          existing.estado,
          nextEstado,
          comentario_estado?.trim() || 'Estado actualizado durante edición del registro.',
          actor?.id || null,
          autorNombre
        ]
      );
    }

    return id;
  });

  if (!updatedId) {
    return null;
  }
  return findById(updatedId);
}

export async function changeStatus(id, { estado, comentario = null }, actor) {
  const updatedId = await withTransaction(async (client) => {
    const existingRes = await client.query(
      'SELECT id, estado, fecha_cierre FROM registros WHERE id = $1 FOR UPDATE',
      [id]
    );
    const existing = existingRes.rows[0];
    if (!existing) {
      return null;
    }

    const isClosing = estado === 'cerrada';
    const nextFechaCierre = isClosing ? existing.fecha_cierre || new Date() : null;
    const autorNombre = actor?.full_name || actor?.username || 'Sistema';

    await client.query(
      `UPDATE registros
       SET
         estado = $1,
         fecha_cierre = $2,
         updated_by = $3,
         updated_at = NOW()
       WHERE id = $4`,
      [estado, nextFechaCierre, actor?.id || null, id]
    );

    await client.query(
      `INSERT INTO registro_historial (
         registro_id, estado_anterior, estado_nuevo, comentario, user_id, autor_nombre
       )
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [
        id,
        existing.estado,
        estado,
        comentario ? comentario.trim() : null,
        actor?.id || null,
        autorNombre
      ]
    );

    return id;
  });

  if (!updatedId) {
    return null;
  }
  return findById(updatedId);
}

export async function addNote(registroId, { contenido }, actor) {
  return withTransaction(async (client) => {
    const exists = await client.query('SELECT id FROM registros WHERE id = $1', [registroId]);
    if (exists.rowCount === 0) {
      return null;
    }

    const autorNombre = actor?.full_name || actor?.username || 'Sistema';
    const noteRes = await client.query(
      `INSERT INTO registro_notas (registro_id, user_id, autor_nombre, contenido)
       VALUES ($1, $2, $3, $4)
       RETURNING id, registro_id, user_id, autor_nombre, contenido, created_at`,
      [registroId, actor?.id || null, autorNombre, contenido.trim()]
    );

    await client.query(
      'UPDATE registros SET updated_by = $1, updated_at = NOW() WHERE id = $2',
      [actor?.id || null, registroId]
    );

    return noteRes.rows[0];
  });
}

export async function changeEmpresa(id, { empresa_ejecutora }, actor) {
  const updatedId = await withTransaction(async (client) => {
    const existingRes = await client.query(
      'SELECT id, empresa_ejecutora FROM registros WHERE id = $1 FOR UPDATE',
      [id]
    );
    const existing = existingRes.rows[0];
    if (!existing) {
      return null;
    }

    const prevEmpresa = existing.empresa_ejecutora ? existing.empresa_ejecutora.trim() : '';
    const nextEmpresa = empresa_ejecutora ? empresa_ejecutora.trim() : '';

    await client.query(
      `UPDATE registros
       SET
         empresa_ejecutora = $1,
         updated_by = $2,
         updated_at = NOW()
       WHERE id = $3`,
      [nextEmpresa || null, actor?.id || null, id]
    );

    const autorNombre = actor?.full_name || actor?.username || 'Sistema';
    let noteText = '';
    if (!prevEmpresa && nextEmpresa) {
      noteText = `Empresa ejecutora asignada: ${nextEmpresa}.`;
    } else if (prevEmpresa && nextEmpresa && prevEmpresa !== nextEmpresa) {
      noteText = `Empresa ejecutora cambiada de "${prevEmpresa}" a "${nextEmpresa}".`;
    } else if (prevEmpresa && !nextEmpresa) {
      noteText = `Empresa ejecutora removida (anterior: "${prevEmpresa}").`;
    } else {
      noteText = `Empresa ejecutora confirmada: ${nextEmpresa}.`;
    }

    await client.query(
      `INSERT INTO registro_notas (registro_id, user_id, autor_nombre, contenido)
       VALUES ($1, $2, $3, $4)`,
      [id, actor?.id || null, autorNombre, noteText]
    );

    return id;
  });

  if (!updatedId) {
    return null;
  }
  return findById(updatedId);
}

export async function markSynced(id) {
  await query('UPDATE registros SET sheets_synced_at = NOW() WHERE id = $1', [id]);
}

export async function remove(id) {
  const { rows } = await query('DELETE FROM registros WHERE id = $1 RETURNING id, codigo, titulo', [
    id
  ]);
  return rows[0] || null;
}

export async function getSummary({ tarjeta = '' } = {}) {
  const cleanTarjeta = ALLOWED_TARJETA_FILTERS.has(tarjeta) ? tarjeta : '';
  const regCond = buildTarjetaSqlCondition(cleanTarjeta, 'r');
  const regWhere = regCond ? `WHERE ${regCond}` : '';
  const salaJoinCond = regCond ? `AND ${regCond}` : '';

  const [
    salasStatsRes,
    equiposStatsRes,
    registrosStatsRes,
    registrosPorEstadoRes,
    equiposPorEstadoRes,
    cargaPorSalaRes
  ] = await Promise.all([
    query(
      `SELECT
         COUNT(*)::int AS total,
         COUNT(*) FILTER (WHERE estado = 'operativa')::int AS operativas,
         COUNT(*) FILTER (WHERE estado = 'mantenimiento')::int AS mantenimiento,
         COUNT(*) FILTER (WHERE estado = 'fuera_servicio')::int AS fuera_servicio
       FROM salas`
    ),
    query(
      `SELECT
         COUNT(*)::int AS total,
         COUNT(*) FILTER (WHERE estado = 'operativo')::int AS operativos,
         COUNT(*) FILTER (WHERE estado = 'observacion')::int AS observacion,
         COUNT(*) FILTER (WHERE estado = 'mantenimiento')::int AS mantenimiento,
         COUNT(*) FILTER (WHERE estado = 'fuera_servicio')::int AS fuera_servicio
       FROM equipos`
    ),
    query(
      `SELECT
         COUNT(*)::int AS total,
         COUNT(*) FILTER (WHERE r.estado IN ('abierta', 'en_proceso', 'diferida'))::int AS activos,
         COUNT(*) FILTER (WHERE r.estado = 'abierta')::int AS abiertas,
         COUNT(*) FILTER (WHERE r.estado = 'en_proceso')::int AS en_proceso,
         COUNT(*) FILTER (WHERE r.estado = 'diferida')::int AS diferidas,
         COUNT(*) FILTER (WHERE r.estado = 'cerrada')::int AS cerradas,
         COUNT(*) FILTER (WHERE r.prioridad = '1' AND r.estado IN ('abierta', 'en_proceso', 'diferida'))::int AS criticos_activos
       FROM registros r
       ${regWhere}`
    ),
    query(
      `SELECT r.estado, COUNT(*)::int AS cantidad
       FROM registros r
       ${regWhere}
       GROUP BY r.estado
       ORDER BY cantidad DESC`
    ),
    query(
      `SELECT estado, COUNT(*)::int AS cantidad
       FROM equipos
       GROUP BY estado
       ORDER BY cantidad DESC`
    ),
    query(
      `SELECT
         s.id,
         s.codigo,
         s.nombre,
         s.estado,
         COUNT(DISTINCT e.id)::int AS total_equipos,
         COUNT(DISTINCT r.id) FILTER (WHERE r.estado IN ('abierta', 'en_proceso', 'diferida'))::int AS registros_activos,
         COUNT(DISTINCT r.id) FILTER (WHERE r.estado = 'abierta')::int AS registros_abiertas,
         COUNT(DISTINCT r.id) FILTER (WHERE r.estado = 'en_proceso')::int AS registros_en_proceso,
         COUNT(DISTINCT r.id) FILTER (WHERE r.estado = 'diferida')::int AS registros_diferidas,
         COUNT(DISTINCT r.id) FILTER (WHERE r.estado = 'cerrada')::int AS registros_cerrados,
         COUNT(DISTINCT r.id)::int AS registros_totales
       FROM salas s
       LEFT JOIN equipos e ON e.sala_id = s.id
       LEFT JOIN registros r ON r.sala_id = s.id ${salaJoinCond}
       GROUP BY s.id, s.codigo, s.nombre, s.estado
       ORDER BY s.codigo ASC`
    )
  ]);

  const regStats = registrosStatsRes.rows[0];
  const porcentajeCerrados =
    regStats.total > 0 ? Math.round((regStats.cerradas / regStats.total) * 100) : 0;

  const pctOf = (part, total) => (total > 0 ? Math.round((part / total) * 100) : 0);

  const cargaPorSala = cargaPorSalaRes.rows.map((row) => ({
    ...row,
    porcentaje_cerrados: pctOf(row.registros_cerrados, row.registros_totales),
    porcentajes_estado: {
      abierta: pctOf(row.registros_abiertas, row.registros_totales),
      en_proceso: pctOf(row.registros_en_proceso, row.registros_totales),
      diferida: pctOf(row.registros_diferidas, row.registros_totales),
      cerrada: pctOf(row.registros_cerrados, row.registros_totales)
    }
  }));

  return {
    filtro_tarjeta: cleanTarjeta || 'todas',
    salas: salasStatsRes.rows[0],
    equipos: equiposStatsRes.rows[0],
    registros: {
      ...regStats,
      porcentaje_cerrados: porcentajeCerrados
    },
    distribucion_registros_estado: registrosPorEstadoRes.rows,
    distribucion_equipos_estado: equiposPorEstadoRes.rows,
    carga_por_sala: cargaPorSala
  };
}

export async function getNotifications() {
  const [registrosCriticosRes, equiposAlertaRes, salasAlertaRes] = await Promise.all([
    query(
      `SELECT
         r.id,
         r.codigo,
         r.titulo,
         r.prioridad,
         r.estado,
         r.numero_aviso,
         s.codigo AS sala_codigo,
         s.nombre AS sala_nombre,
         e.codigo AS equipo_codigo,
         r.updated_at
       FROM registros r
       INNER JOIN salas s ON s.id = r.sala_id
       LEFT JOIN equipos e ON e.id = r.equipo_id
       WHERE r.estado IN ('abierta', 'en_proceso', 'diferida')
         AND r.prioridad IN ('1', '2')
       ORDER BY
         r.prioridad ASC,
         r.updated_at DESC
       LIMIT 15`
    ),
    query(
      `SELECT
         e.id,
         e.codigo,
         e.nombre,
         e.estado,
         e.criticidad,
         s.codigo AS sala_codigo,
         s.nombre AS sala_nombre
       FROM equipos e
       INNER JOIN salas s ON s.id = e.sala_id
       WHERE e.estado IN ('fuera_servicio', 'mantenimiento', 'observacion')
       ORDER BY
         CASE e.estado
           WHEN 'fuera_servicio' THEN 1
           WHEN 'mantenimiento' THEN 2
           ELSE 3
         END,
         e.codigo ASC
       LIMIT 15`
    ),
    query(
      `SELECT id, codigo, nombre, estado, ubicacion, updated_at
       FROM salas
       WHERE estado IN ('fuera_servicio', 'mantenimiento')
       ORDER BY
         CASE estado WHEN 'fuera_servicio' THEN 1 ELSE 2 END,
         codigo ASC`
    )
  ]);

  const items = [];

  for (const reg of registrosCriticosRes.rows) {
    items.push({
      id: `reg-${reg.id}`,
      entityType: 'registro',
      entityId: reg.id,
      severity: reg.prioridad === '1' ? 'critical' : 'warning',
      code: reg.codigo,
      title: reg.titulo,
      detail: `${reg.sala_codigo}${reg.equipo_codigo ? ` · ${reg.equipo_codigo}` : ''}${reg.numero_aviso ? ` · Aviso ${reg.numero_aviso}` : ''} — Prioridad ${reg.prioridad} · ${reg.estado}`,
      timestamp: reg.updated_at
    });
  }

  for (const eq of equiposAlertaRes.rows) {
    const severity = eq.estado === 'fuera_servicio' ? 'critical' : 'warning';
    const reason = `Estado ${eq.estado.replace('_', ' ')}`;

    items.push({
      id: `eq-${eq.id}`,
      entityType: 'equipo',
      entityId: eq.id,
      severity,
      code: eq.codigo,
      title: eq.nombre,
      detail: `${eq.sala_codigo} — ${reason}`,
      timestamp: new Date().toISOString()
    });
  }

  for (const sala of salasAlertaRes.rows) {
    items.push({
      id: `sala-${sala.id}`,
      entityType: 'sala',
      entityId: sala.id,
      severity: sala.estado === 'fuera_servicio' ? 'critical' : 'warning',
      code: sala.codigo,
      title: sala.nombre,
      detail: `Sala en estado ${sala.estado.replace('_', ' ')} (${sala.ubicacion})`,
      timestamp: sala.updated_at
    });
  }

  return {
    total: items.length,
    critical: items.filter((i) => i.severity === 'critical').length,
    warning: items.filter((i) => i.severity === 'warning').length,
    items
  };
}

export default {
  getFilterOptions,
  findAll,
  findById,
  create,
  update,
  changeStatus,
  changeEmpresa,
  addNote,
  markSynced,
  remove,
  getSummary,
  getNotifications
};
