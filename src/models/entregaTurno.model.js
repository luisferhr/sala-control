import { query, withTransaction } from '../db/pool.js';

export async function findAll({
  search = '',
  turno = '',
  estado = '',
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
      `(COALESCE(e.asunto, '') ILIKE ${p} OR e.mensaje ILIKE ${p} OR e.created_by_nombre ILIKE ${p} OR COALESCE(e.updated_by_nombre, '') ILIKE ${p})`
    );
  }

  if (turno && turno.trim()) {
    params.push(turno.trim());
    conditions.push(`e.turno = $${params.length}`);
  }

  if (estado && estado.trim()) {
    params.push(estado.trim());
    conditions.push(`e.estado = $${params.length}`);
  }

  if (fechaDesde && fechaDesde.trim()) {
    params.push(fechaDesde.trim());
    conditions.push(`e.fecha_turno >= $${params.length}::date`);
  }

  if (fechaHasta && fechaHasta.trim()) {
    params.push(fechaHasta.trim());
    conditions.push(`e.fecha_turno <= $${params.length}::date`);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  params.push(limit);
  const limitParam = `$${params.length}`;
  params.push(offset);
  const offsetParam = `$${params.length}`;

  const { rows } = await query(
    `SELECT
       e.id,
       e.fecha_turno,
       e.turno,
       e.asunto,
       e.mensaje,
       e.estado,
       e.created_by,
       e.created_by_nombre,
       e.updated_by,
       e.updated_by_nombre,
       e.created_at,
       e.updated_at,
       COALESCE(n.total_notas, 0)::int AS total_notas
     FROM entregas_turno e
     LEFT JOIN (
       SELECT entrega_id, COUNT(*) AS total_notas
       FROM entrega_turno_notas
       GROUP BY entrega_id
     ) n ON n.entrega_id = e.id
     ${whereClause}
     ORDER BY e.created_at DESC, e.id DESC
     LIMIT ${limitParam} OFFSET ${offsetParam}`,
    params
  );

  return rows;
}

export async function findById(id) {
  const { rows } = await query(
    `SELECT
       id,
       fecha_turno,
       turno,
       asunto,
       mensaje,
       estado,
       created_by,
       created_by_nombre,
       updated_by,
       updated_by_nombre,
       created_at,
       updated_at
     FROM entregas_turno
     WHERE id = $1`,
    [id]
  );

  const entrega = rows[0];
  if (!entrega) {
    return null;
  }

  const notasRes = await query(
    `SELECT id, entrega_id, user_id, autor_nombre, contenido, created_at
     FROM entrega_turno_notas
     WHERE entrega_id = $1
     ORDER BY created_at ASC, id ASC`,
    [id]
  );

  return {
    ...entrega,
    notas: notasRes.rows
  };
}

export async function create({ turno, asunto = null, mensaje }, actor) {
  const autorNombre = actor?.full_name || actor?.username || 'Sistema';
  const { rows } = await query(
    `INSERT INTO entregas_turno (
       fecha_turno, turno, asunto, mensaje, estado,
       created_by, created_by_nombre, updated_by, updated_by_nombre,
       created_at, updated_at
     )
     VALUES (
       CURRENT_DATE,
       $1, $2, $3, 'pendiente',
       $4, $5, $4, $5,
       NOW(), NOW()
     )
     RETURNING id`,
    [
      turno,
      asunto && asunto.trim() ? asunto.trim() : null,
      mensaje.trim(),
      actor?.id || null,
      autorNombre
    ]
  );

  return findById(rows[0].id);
}

export async function updateEstado(id, { estado }, actor) {
  const autorNombre = actor?.full_name || actor?.username || 'Sistema';
  const { rows } = await query(
    `UPDATE entregas_turno
     SET
       estado = $1,
       updated_by = $2,
       updated_by_nombre = $3,
       updated_at = NOW()
     WHERE id = $4
     RETURNING id`,
    [estado, actor?.id || null, autorNombre, id]
  );

  if (!rows[0]) {
    return null;
  }
  return findById(rows[0].id);
}

export async function addNote(entregaId, { contenido }, actor) {
  return withTransaction(async (client) => {
    const exists = await client.query('SELECT id FROM entregas_turno WHERE id = $1', [entregaId]);
    if (exists.rowCount === 0) {
      return null;
    }

    const autorNombre = actor?.full_name || actor?.username || 'Sistema';
    const noteRes = await client.query(
      `INSERT INTO entrega_turno_notas (entrega_id, user_id, autor_nombre, contenido)
       VALUES ($1, $2, $3, $4)
       RETURNING id, entrega_id, user_id, autor_nombre, contenido, created_at`,
      [entregaId, actor?.id || null, autorNombre, contenido.trim()]
    );

    await client.query(
      `UPDATE entregas_turno
       SET updated_by = $1, updated_by_nombre = $2, updated_at = NOW()
       WHERE id = $3`,
      [actor?.id || null, autorNombre, entregaId]
    );

    return noteRes.rows[0];
  });
}

export async function remove(id) {
  const { rows } = await query(
    'DELETE FROM entregas_turno WHERE id = $1 RETURNING id, turno, fecha_turno',
    [id]
  );
  return rows[0] || null;
}

export async function getRecentUpdates(limit = 30) {
  const { rows } = await query(
    `SELECT * FROM (
       SELECT
         'reg-hist-' || h.id AS uid,
         'registro' AS entity_type,
         r.id AS entity_id,
         r.codigo AS code,
         CASE
           WHEN h.estado_anterior IS NULL THEN 'Nuevo registro creado'
           ELSE 'Estado cambiado a ' || h.estado_nuevo
         END AS action_label,
         r.titulo AS title,
         COALESCE(h.comentario, 'Actualización en ' || s.codigo) AS detail,
         h.autor_nombre AS actor,
         h.created_at AS created_at
       FROM registro_historial h
       INNER JOIN registros r ON r.id = h.registro_id
       INNER JOIN salas s ON s.id = r.sala_id

       UNION ALL

       SELECT
         'reg-nota-' || n.id AS uid,
         'registro' AS entity_type,
         r.id AS entity_id,
         r.codigo AS code,
         'Nueva nota en registro' AS action_label,
         r.titulo AS title,
         LEFT(n.contenido, 140) AS detail,
         n.autor_nombre AS actor,
         n.created_at AS created_at
       FROM registro_notas n
       INNER JOIN registros r ON r.id = n.registro_id

       UNION ALL

       SELECT
         'ent-' || e.id AS uid,
         'entrega' AS entity_type,
         e.id AS entity_id,
         'TURNO ' || e.turno AS code,
         'Entrega de turno (' || e.estado || ')' AS action_label,
         COALESCE(e.asunto, LEFT(e.mensaje, 80)) AS title,
         LEFT(e.mensaje, 140) AS detail,
         COALESCE(e.updated_by_nombre, e.created_by_nombre) AS actor,
         e.updated_at AS created_at
       FROM entregas_turno e

       UNION ALL

       SELECT
         'ent-nota-' || en.id AS uid,
         'entrega' AS entity_type,
         e.id AS entity_id,
         'TURNO ' || e.turno AS code,
         'Nota en entrega de turno' AS action_label,
         COALESCE(e.asunto, LEFT(e.mensaje, 80)) AS title,
         LEFT(en.contenido, 140) AS detail,
         en.autor_nombre AS actor,
         en.created_at AS created_at
       FROM entrega_turno_notas en
       INNER JOIN entregas_turno e ON e.id = en.entrega_id

       UNION ALL

       SELECT
         'anuncio-' || m.id AS uid,
         'anuncio' AS entity_type,
         m.id AS entity_id,
         'EQUIPO' AS code,
         'Mensaje para todo el equipo' AS action_label,
         COALESCE(m.titulo, 'Comunicado general') AS title,
         LEFT(m.mensaje, 140) AS detail,
         m.autor_nombre AS actor,
         m.created_at AS created_at
       FROM mensajes_equipo m
       WHERE m.is_active = TRUE

       UNION ALL

       SELECT
         'nota-imp-' || ni.id AS uid,
         CASE WHEN ni.equipo_id IS NOT NULL THEN 'equipo_nota' ELSE 'nota_importante' END AS entity_type,
         ni.id AS entity_id,
         COALESCE(eq.codigo, 'NOTA') AS code,
         CASE WHEN ni.equipo_id IS NOT NULL THEN 'Nota en equipo' ELSE 'Nota importante publicada' END AS action_label,
         COALESCE(ni.titulo, LEFT(ni.contenido, 80)) AS title,
         LEFT(ni.contenido, 140) AS detail,
         ni.autor_nombre AS actor,
         ni.created_at AS created_at
       FROM notas_importantes ni
       LEFT JOIN equipos eq ON eq.id = ni.equipo_id

       UNION ALL

       SELECT
         'nota-imp-resp-' || nr.id AS uid,
         CASE WHEN ni.equipo_id IS NOT NULL THEN 'equipo_nota' ELSE 'nota_importante' END AS entity_type,
         ni.id AS entity_id,
         COALESCE(eq.codigo, 'NOTA') AS code,
         CASE WHEN ni.equipo_id IS NOT NULL THEN 'Respuesta en nota de equipo' ELSE 'Respuesta en nota importante' END AS action_label,
         COALESCE(ni.titulo, LEFT(ni.contenido, 80)) AS title,
         LEFT(nr.contenido, 140) AS detail,
         nr.autor_nombre AS actor,
         nr.created_at AS created_at
       FROM notas_importantes_respuestas nr
       INNER JOIN notas_importantes ni ON ni.id = nr.nota_id
       LEFT JOIN equipos eq ON eq.id = ni.equipo_id

       UNION ALL

       SELECT
         'nota-imp-close-' || ni.id AS uid,
         CASE WHEN ni.equipo_id IS NOT NULL THEN 'equipo_nota' ELSE 'nota_importante' END AS entity_type,
         ni.id AS entity_id,
         COALESCE(eq.codigo, 'NOTA') AS code,
         CASE WHEN ni.equipo_id IS NOT NULL THEN 'Nota de equipo cerrada' ELSE 'Nota importante cerrada' END AS action_label,
         COALESCE(ni.titulo, LEFT(ni.contenido, 80)) AS title,
         'Cerrada por ' || COALESCE(ni.closed_by_nombre, 'Sistema') AS detail,
         COALESCE(ni.closed_by_nombre, 'Sistema') AS actor,
         ni.closed_at AS created_at
       FROM notas_importantes ni
       LEFT JOIN equipos eq ON eq.id = ni.equipo_id
       WHERE ni.estado = 'cerrada' AND ni.closed_at IS NOT NULL
     ) feed
     ORDER BY created_at DESC
     LIMIT $1`,
    [limit]
  );

  return rows;
}

export async function listTeamMessages() {
  const { rows } = await query(
    `SELECT id, titulo, mensaje, nivel, is_active, created_by, autor_nombre, created_at
     FROM mensajes_equipo
     WHERE is_active = TRUE
     ORDER BY created_at DESC, id DESC`
  );
  return rows;
}

export async function createTeamMessage({ titulo = null, mensaje, nivel = 'info' }, actor) {
  const autorNombre = actor?.full_name || actor?.username || 'Administrador';
  const { rows } = await query(
    `INSERT INTO mensajes_equipo (titulo, mensaje, nivel, is_active, created_by, autor_nombre)
     VALUES ($1, $2, $3, TRUE, $4, $5)
     RETURNING id, titulo, mensaje, nivel, is_active, created_by, autor_nombre, created_at`,
    [
      titulo && titulo.trim() ? titulo.trim() : null,
      mensaje.trim(),
      nivel,
      actor?.id || null,
      autorNombre
    ]
  );
  return rows[0];
}

export async function deleteTeamMessage(id) {
  const { rows } = await query(
    `DELETE FROM mensajes_equipo
     WHERE id = $1
     RETURNING id, titulo`,
    [id]
  );
  return rows[0] || null;
}

/* ============================================================================
   Notas Importantes (con hilo de conversación y favoritos por usuario)
   ============================================================================ */
export async function listNotasImportantes({
  userId,
  onlyFavorites = false,
  search = '',
  sortBy = 'updated',
  equipoId = null
} = {}) {
  const params = [userId || 0];
  const conditions = [];

  if (equipoId) {
    params.push(equipoId);
    conditions.push(`ni.equipo_id = $${params.length}`);
  } else {
    conditions.push('ni.equipo_id IS NULL');
  }

  if (onlyFavorites) {
    conditions.push('f_me.user_id IS NOT NULL');
  }

  if (search && search.trim()) {
    params.push(`%${search.trim()}%`);
    const p = `$${params.length}`;
    conditions.push(
      `(COALESCE(ni.titulo, '') ILIKE ${p} OR ni.contenido ILIKE ${p} OR ni.autor_nombre ILIKE ${p} OR COALESCE(ni.closed_by_nombre, '') ILIKE ${p} OR EXISTS (SELECT 1 FROM notas_importantes_respuestas r WHERE r.nota_id = ni.id AND (r.contenido ILIKE ${p} OR r.autor_nombre ILIKE ${p})))`
    );
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const orderClause =
    sortBy === 'created'
      ? 'ORDER BY ni.created_at DESC, ni.updated_at DESC, ni.id DESC'
      : 'ORDER BY ni.updated_at DESC, ni.created_at DESC, ni.id DESC';

  const { rows } = await query(
    `SELECT
       ni.id,
       ni.equipo_id,
       eq.codigo AS equipo_codigo,
       eq.nombre AS equipo_nombre,
       ni.titulo,
       ni.contenido,
       ni.estado,
       ni.created_by,
       ni.autor_nombre,
       ni.closed_by,
       ni.closed_by_nombre,
       ni.closed_at,
       ni.created_at,
       ni.updated_at,
       (f_me.user_id IS NOT NULL) AS is_favorite,
       COALESCE(fc.total_favoritos, 0)::int AS total_favoritos,
       COALESCE(rc.total_respuestas, 0)::int AS total_respuestas
     FROM notas_importantes ni
     LEFT JOIN equipos eq ON eq.id = ni.equipo_id
     LEFT JOIN notas_importantes_favoritos f_me
       ON f_me.nota_id = ni.id AND f_me.user_id = $1
     LEFT JOIN (
       SELECT nota_id, COUNT(*) AS total_favoritos
       FROM notas_importantes_favoritos
       GROUP BY nota_id
     ) fc ON fc.nota_id = ni.id
     LEFT JOIN (
       SELECT nota_id, COUNT(*) AS total_respuestas
       FROM notas_importantes_respuestas
       GROUP BY nota_id
     ) rc ON rc.nota_id = ni.id
     ${whereClause}
     ${orderClause}`,
    params
  );

  if (rows.length === 0) {
    return [];
  }

  const ids = rows.map((r) => r.id);
  const respRes = await query(
    `SELECT id, nota_id, user_id, autor_nombre, contenido, created_at
     FROM notas_importantes_respuestas
     WHERE nota_id = ANY($1::int[])
     ORDER BY created_at ASC, id ASC`,
    [ids]
  );

  const byNota = new Map();
  for (const r of respRes.rows) {
    if (!byNota.has(r.nota_id)) {
      byNota.set(r.nota_id, []);
    }
    byNota.get(r.nota_id).push(r);
  }

  return rows.map((row) => ({
    ...row,
    respuestas: byNota.get(row.id) || []
  }));
}

export async function findNotaImportanteById(id) {
  const { rows } = await query(
    `SELECT ni.id, ni.equipo_id, eq.codigo AS equipo_codigo, eq.nombre AS equipo_nombre,
            ni.titulo, ni.contenido, ni.estado, ni.created_by, ni.autor_nombre,
            ni.closed_by, ni.closed_by_nombre, ni.closed_at, ni.created_at, ni.updated_at
     FROM notas_importantes ni
     LEFT JOIN equipos eq ON eq.id = ni.equipo_id
     WHERE ni.id = $1`,
    [id]
  );
  return rows[0] || null;
}

export async function createNotaImportante({ titulo = null, contenido, equipoId = null }, actor) {
  const autorNombre = actor?.full_name || actor?.username || 'Sistema';
  const { rows } = await query(
    `INSERT INTO notas_importantes (equipo_id, titulo, contenido, estado, created_by, autor_nombre, created_at, updated_at)
     VALUES ($1, $2, $3, 'abierta', $4, $5, NOW(), NOW())
     RETURNING id, equipo_id, titulo, contenido, estado, created_by, autor_nombre,
               closed_by, closed_by_nombre, closed_at, created_at, updated_at`,
    [
      equipoId || null,
      titulo && titulo.trim() ? titulo.trim() : null,
      contenido.trim(),
      actor?.id || null,
      autorNombre
    ]
  );

  return {
    ...rows[0],
    is_favorite: false,
    total_favoritos: 0,
    total_respuestas: 0,
    respuestas: []
  };
}

export async function updateEstadoNotaImportante(notaId, estado, actor) {
  const actorNombre = actor?.full_name || actor?.username || 'Sistema';
  if (estado === 'cerrada') {
    const { rows } = await query(
      `UPDATE notas_importantes
       SET estado = 'cerrada',
           closed_by = $2,
           closed_by_nombre = $3,
           closed_at = NOW(),
           updated_at = NOW()
       WHERE id = $1
       RETURNING id, equipo_id, titulo, contenido, estado, created_by, autor_nombre,
                 closed_by, closed_by_nombre, closed_at, created_at, updated_at`,
      [notaId, actor?.id || null, actorNombre]
    );
    return rows[0] || null;
  }

  const { rows } = await query(
    `UPDATE notas_importantes
     SET estado = 'abierta',
         closed_by = NULL,
         closed_by_nombre = NULL,
         closed_at = NULL,
         updated_at = NOW()
     WHERE id = $1
     RETURNING id, equipo_id, titulo, contenido, estado, created_by, autor_nombre,
               closed_by, closed_by_nombre, closed_at, created_at, updated_at`,
    [notaId]
  );
  return rows[0] || null;
}

export async function addRespuestaNotaImportante(notaId, { contenido }, actor) {
  return withTransaction(async (client) => {
    const exists = await client.query('SELECT id FROM notas_importantes WHERE id = $1', [notaId]);
    if (exists.rowCount === 0) {
      return null;
    }

    const autorNombre = actor?.full_name || actor?.username || 'Sistema';
    const respRes = await client.query(
      `INSERT INTO notas_importantes_respuestas (nota_id, user_id, autor_nombre, contenido)
       VALUES ($1, $2, $3, $4)
       RETURNING id, nota_id, user_id, autor_nombre, contenido, created_at`,
      [notaId, actor?.id || null, autorNombre, contenido.trim()]
    );

    await client.query('UPDATE notas_importantes SET updated_at = NOW() WHERE id = $1', [notaId]);

    return respRes.rows[0];
  });
}

export async function toggleFavoritoNotaImportante(notaId, userId) {
  return withTransaction(async (client) => {
    const exists = await client.query('SELECT id FROM notas_importantes WHERE id = $1', [notaId]);
    if (exists.rowCount === 0) {
      return null;
    }

    const del = await client.query(
      'DELETE FROM notas_importantes_favoritos WHERE nota_id = $1 AND user_id = $2 RETURNING nota_id',
      [notaId, userId]
    );

    let isFavorite = false;
    if (del.rowCount === 0) {
      await client.query(
        `INSERT INTO notas_importantes_favoritos (nota_id, user_id)
         VALUES ($1, $2)
         ON CONFLICT (nota_id, user_id) DO NOTHING`,
        [notaId, userId]
      );
      isFavorite = true;
    }

    const countRes = await client.query(
      'SELECT COUNT(*)::int AS total FROM notas_importantes_favoritos WHERE nota_id = $1',
      [notaId]
    );

    return {
      nota_id: notaId,
      is_favorite: isFavorite,
      total_favoritos: countRes.rows[0]?.total ?? 0
    };
  });
}

export async function deleteNotaImportante(id) {
  const { rows } = await query(
    'DELETE FROM notas_importantes WHERE id = $1 RETURNING id, titulo',
    [id]
  );
  return rows[0] || null;
}

export default {
  findAll,
  findById,
  create,
  updateEstado,
  addNote,
  remove,
  getRecentUpdates,
  listTeamMessages,
  createTeamMessage,
  deleteTeamMessage,
  listNotasImportantes,
  findNotaImportanteById,
  createNotaImportante,
  updateEstadoNotaImportante,
  addRespuestaNotaImportante,
  toggleFavoritoNotaImportante,
  deleteNotaImportante
};
