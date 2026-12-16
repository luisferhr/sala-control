import { state, isAdmin } from './state.js';

const LABELS = {
  // Estados de sala
  operativa: 'Operativa',
  // Estados de equipo
  operativo: 'Operativo',
  observacion: 'Observación',
  mantenimiento: 'Mantenimiento',
  fuera_servicio: 'Fuera de servicio',
  // Estados de registro
  abierta: 'Abierta',
  en_proceso: 'En proceso',
  diferida: 'Diferida',
  cerrada: 'Cerrada',
  // Prioridad de registro (1, 2, 3)
  '1': 'Prioridad 1',
  '2': 'Prioridad 2',
  '3': 'Prioridad 3',
  // Criticidad de equipo
  baja: 'Baja',
  media: 'Media',
  alta: 'Alta',
  critica: 'Crítica',
  // Roles
  admin: 'Administrador',
  operator: 'Operador',
  // Entregas de turno
  '8001': '8001 · Noche',
  '8002': '8002 · Mañana',
  '8003': '8003 · Tarde',
  pendiente: 'Pendiente',
  visto: 'Visto',
  realizado: 'Realizado',
  cerrado: 'Cerrado',
  // Niveles de comunicado de equipo
  info: 'Informativo',
  importante: 'Importante',
  urgente: 'Urgente'
};

const TONES = {
  operativa: 'emerald',
  operativo: 'emerald',
  cerrada: 'emerald',
  abierta: 'blue',
  en_proceso: 'amber',
  diferida: 'orange',
  observacion: 'amber',
  mantenimiento: 'amber',
  fuera_servicio: 'red',
  '1': 'red',
  '2': 'amber',
  '3': 'blue',
  baja: 'slate',
  media: 'blue',
  alta: 'orange',
  critica: 'red',
  admin: 'amber',
  operator: 'blue',
  pendiente: 'blue',
  visto: 'amber',
  realizado: 'emerald',
  cerrado: 'slate',
  info: 'blue',
  importante: 'amber',
  urgente: 'red'
};

const VIEW_META = {
  dashboard: {
    title: 'Panel Operativo',
    subtitle: 'Indicadores KPI, gráficos operativos y tabla única de registros PServicios'
  },
  salas: {
    title: 'Salas Técnicas',
    subtitle: 'Selecciona una sala para explorar sus equipos, características y registros'
  },
  'sala-detail': {
    title: 'Detalle de Sala',
    subtitle: 'Equipos instalados en la sala y registros operativos asociados'
  },
  'equipo-detail': {
    title: 'Ficha Técnica de Equipo',
    subtitle: 'Fotografía, características técnicas e historial de registros del equipo'
  },
  entregas: {
    title: 'Entregas de Turno',
    subtitle: 'Mensajes entre turnos (8001 Noche, 8002 Mañana, 8003 Tarde) con seguimiento y notas'
  },
  usuarios: {
    title: 'Gestión de Usuarios',
    subtitle: 'Administración de operadores y administradores habilitados en PServicios'
  }
};

export function escapeHtml(value) {
  if (value === null || value === undefined) {
    return '';
  }
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function formatLabel(key) {
  return LABELS[String(key)] || key || '—';
}

export function renderBadge(key, customLabel = null) {
  const tone = TONES[String(key)] || 'slate';
  return `<span class="badge badge-${tone}">${escapeHtml(customLabel || formatLabel(key))}</span>`;
}

export function renderTarjetaTag(numeroTarjeta, color) {
  if (!numeroTarjeta) {
    return '<span class="cell-sub">—</span>';
  }
  const colorClass =
    color === 'roja' ? 'code-tag-roja' : color === 'azul' ? 'code-tag-azul' : '';
  const colorTitle =
    color === 'roja'
      ? 'Tarjeta MA Roja'
      : color === 'azul'
        ? 'Tarjeta MA Azul'
        : 'Tarjeta MA';
  return `<span class="code-tag ${colorClass}" title="${escapeHtml(colorTitle)}">${escapeHtml(numeroTarjeta)}</span>`;
}

export function formatDateTime(value) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${dd}/${mm}/${yyyy} ${hh}:${min}`;
}

export function formatDateOnly(value) {
  if (!value) return '—';
  const raw = String(value).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    const [y, m, d] = raw.split('-');
    return `${d}/${m}/${y}`;
  }
  const dt = new Date(raw);
  if (!Number.isNaN(dt.getTime())) {
    const dd = String(dt.getDate()).padStart(2, '0');
    const mm = String(dt.getMonth() + 1).padStart(2, '0');
    const yyyy = dt.getFullYear();
    return `${dd}/${mm}/${yyyy}`;
  }
  return raw;
}

export function toInputDate(value) {
  if (!value) return '';
  return String(value).slice(0, 10);
}

export function showToast(message, type = 'info') {
  const container = document.getElementById('toast-container');
  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;
  toast.textContent = message;
  container.appendChild(toast);

  window.setTimeout(() => {
    toast.remove();
  }, 4200);
}

export function openMobileSidebar() {
  document.getElementById('sidebar')?.classList.add('open');
  document.getElementById('sidebar-backdrop')?.classList.remove('hidden');
}

export function closeMobileSidebar() {
  document.getElementById('sidebar')?.classList.remove('open');
  document.getElementById('sidebar-backdrop')?.classList.add('hidden');
}

export function showAuthScreen() {
  document.getElementById('login-view').classList.remove('hidden');
  document.getElementById('app-shell').classList.add('hidden');
  closeModal();
  closeUpdatesDrawer();
  closeMobileSidebar();
}

function getUserInitials(user) {
  return (
    (user?.full_name || user?.username || 'PS')
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0].toUpperCase())
      .join('') || 'PS'
  );
}

export function renderSidebarUserProfile() {
  const user = state.user;
  if (!user) return;
  const avatarEl = document.getElementById('user-avatar');
  if (avatarEl) {
    if (user.avatar_url) {
      avatarEl.innerHTML = `<img src="${escapeHtml(user.avatar_url)}" alt="${escapeHtml(user.full_name || user.username)}" />`;
    } else {
      avatarEl.textContent = getUserInitials(user);
    }
  }
  document.getElementById('user-fullname').textContent = user.full_name || user.username;
  document.getElementById('user-role-badge').textContent = formatLabel(user.role);
}

export function showAppShell() {
  document.getElementById('login-view').classList.add('hidden');
  document.getElementById('app-shell').classList.remove('hidden');

  renderSidebarUserProfile();

  document.querySelectorAll('.admin-only').forEach((el) => {
    el.classList.toggle('hidden', !isAdmin());
  });
}

export function setActiveView(viewName, customHeader = null) {
  state.activeView = viewName;
  const navHighlight =
    viewName === 'sala-detail' || viewName === 'equipo-detail' ? 'salas' : viewName;

  document.querySelectorAll('.nav-item').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.view === navHighlight);
  });

  document.querySelectorAll('.view-section').forEach((sec) => {
    sec.classList.toggle('hidden', sec.id !== `view-${viewName}`);
  });

  const meta = customHeader || VIEW_META[viewName] || VIEW_META.dashboard;
  document.getElementById('topbar-title').textContent = meta.title;
  document.getElementById('topbar-subtitle').textContent = meta.subtitle;

  closeMobileSidebar();
}

export function renderNavCounters() {
  const summary = state.summary;
  if (!summary) return;

  const sheetsPill = document.getElementById('sheets-pill');
  const sheets = summary.sheets;
  if (sheetsPill && sheets) {
    sheetsPill.classList.remove('hidden');
    if (sheets.configured) {
      sheetsPill.className = 'status-chip status-chip-ok';
      sheetsPill.textContent = `Sheets: ${sheets.tabName}`;
    } else {
      sheetsPill.className = 'status-chip status-chip-muted';
      sheetsPill.textContent = 'Sheets: Opcional';
    }
  }
}

export function populateRegistroFilterEquipos(salaId = '') {
  const eqSelect = document.getElementById('filter-reg-equipo');
  if (!eqSelect) return;

  const equipos = salaId
    ? state.allEquipos.filter((eq) => String(eq.sala_id) === String(salaId))
    : state.allEquipos;

  eqSelect.innerHTML = [
    '<option value="">Todos los equipos</option>',
    ...equipos.map(
      (eq) =>
        `<option value="${eq.id}">${escapeHtml(eq.codigo)} — ${escapeHtml(eq.nombre)}</option>`
    )
  ].join('');

  const currentVal = state.filters.registros.equipo_id;
  if (currentVal && equipos.some((eq) => String(eq.id) === String(currentVal))) {
    eqSelect.value = currentVal;
  } else {
    eqSelect.value = '';
    state.filters.registros.equipo_id = '';
  }
}

export function populateFilterSelects() {
  const salaOptionsHtml = [
    '<option value="">Todas las salas</option>',
    ...state.allSalas.map(
      (s) => `<option value="${s.id}">${escapeHtml(s.codigo)} — ${escapeHtml(s.nombre)}</option>`
    )
  ].join('');

  const regSala = document.getElementById('filter-reg-sala');
  regSala.innerHTML = salaOptionsHtml;
  regSala.value = state.filters.registros.sala_id;

  populateRegistroFilterEquipos(state.filters.registros.sala_id);

  const opSelect = document.getElementById('filter-reg-operador');
  const operadores = state.filterOptions.operadores || [];
  opSelect.innerHTML = [
    '<option value="">Todos los operadores</option>',
    ...operadores.map(
      (u) =>
        `<option value="${u.id}">${escapeHtml(u.full_name)} (${escapeHtml(u.username)})</option>`
    )
  ].join('');
  opSelect.value = state.filters.registros.operador_id;

  const empSelect = document.getElementById('filter-reg-empresa');
  const empresas = state.filterOptions.empresas || [];
  empSelect.innerHTML = [
    '<option value="">Todas las empresas</option>',
    ...empresas.map(
      (emp) => `<option value="${escapeHtml(emp)}">${escapeHtml(emp)}</option>`
    )
  ].join('');
  empSelect.value = state.filters.registros.empresa;
}

function renderBars(
  containerId,
  items,
  { emptyMessage = 'Sin datos disponibles.', isPercentage = false } = {}
) {
  const container = document.getElementById(containerId);
  if (!items || items.length === 0) {
    container.innerHTML = `<div class="empty-state">${escapeHtml(emptyMessage)}</div>`;
    return;
  }

  const maxVal = isPercentage ? 100 : Math.max(...items.map((i) => i.value), 1);

  container.innerHTML = items
    .map((item) => {
      const pct = isPercentage
        ? Math.min(Math.max(Math.round(item.value), 0), 100)
        : Math.max(Math.round((item.value / maxVal) * 100), item.value > 0 ? 6 : 0);
      return `
        <div class="bar-row">
          <div class="bar-meta">
            <span class="bar-label">${escapeHtml(item.label)}</span>
            <span class="bar-value">${escapeHtml(item.displayValue ?? String(item.value))}</span>
          </div>
          <div class="bar-track">
            <div class="bar-fill tone-${escapeHtml(item.tone || 'amber')}" style="width: ${pct}%"></div>
          </div>
        </div>
      `;
    })
    .join('');
}

export function renderDashboard() {
  const summary = state.summary;
  if (!summary) return;

  const { salas, equipos, registros } = summary;
  const pctCerrados =
    typeof registros.porcentaje_cerrados === 'number'
      ? registros.porcentaje_cerrados
      : registros.total > 0
        ? Math.round((registros.cerradas / registros.total) * 100)
        : 0;

  document.querySelectorAll('[data-stats-tarjeta]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.statsTarjeta === state.filters.statsTarjeta);
  });

  const kpiHtml = `
    <article class="kpi-card accent-emerald">
      <div class="kpi-label">Salas Operativas</div>
      <div class="kpi-value">${salas.operativas}/${salas.total}</div>
      <div class="kpi-meta">${salas.mantenimiento} en mantenimiento · ${salas.fuera_servicio} fuera de servicio</div>
    </article>
    <article class="kpi-card accent-blue">
      <div class="kpi-label">Equipos Operativos</div>
      <div class="kpi-value">${equipos.operativos}/${equipos.total}</div>
      <div class="kpi-meta">${equipos.observacion} en observación · ${equipos.mantenimiento} en mant. · ${equipos.fuera_servicio} fuera de servicio</div>
    </article>
    <article class="kpi-card accent-amber">
      <div class="kpi-label">Registros Creados / Cerrados</div>
      <div class="kpi-value">${registros.cerradas}/${registros.total}</div>
      <div class="kpi-meta">${pctCerrados}% cerrados · ${registros.activos} activos</div>
    </article>
    <article class="kpi-card accent-red">
      <div class="kpi-label">Prioridad 1 Activos</div>
      <div class="kpi-value">${registros.criticos_activos}</div>
      <div class="kpi-meta">${registros.abiertas} abiertas · ${registros.en_proceso} en proceso · ${registros.diferidas} diferidas</div>
    </article>
  `;
  document.getElementById('kpi-grid').innerHTML = kpiHtml;

  const closureTag = document.getElementById('closure-pct-tag');
  if (closureTag) {
    closureTag.textContent = `${pctCerrados}% cerrados`;
  }

  const closureContainer = document.getElementById('chart-registros-estado');
  if (registros.total === 0) {
    closureContainer.innerHTML =
      '<div class="empty-state">No hay registros para el filtro de tarjeta seleccionado.</div>';
  } else {
    closureContainer.innerHTML = `
      <div class="closure-hero">
        <span class="closure-percent-big">${pctCerrados}%</span>
        <span class="closure-fraction">${registros.cerradas} cerrados de ${registros.total} creados</span>
      </div>
      <div class="closure-track" role="progressbar" aria-valuenow="${pctCerrados}" aria-valuemin="0" aria-valuemax="100">
        <div class="closure-fill" style="width: ${pctCerrados}%">${pctCerrados >= 12 ? `${pctCerrados}%` : ''}</div>
      </div>
      <div class="closure-breakdown">
        <div class="closure-mini-stat">
          <strong>${registros.abiertas}</strong>
          <span>Abiertas</span>
        </div>
        <div class="closure-mini-stat">
          <strong>${registros.en_proceso}</strong>
          <span>En proceso</span>
        </div>
        <div class="closure-mini-stat">
          <strong>${registros.diferidas}</strong>
          <span>Diferidas</span>
        </div>
        <div class="closure-mini-stat">
          <strong>${registros.cerradas}</strong>
          <span>Cerradas</span>
        </div>
      </div>
    `;
  }

  const totalEquipos = equipos.total || 0;
  renderBars(
    'chart-equipos-estado',
    (summary.distribucion_equipos_estado || []).map((row) => {
      const pct = totalEquipos > 0 ? Math.round((row.cantidad / totalEquipos) * 100) : 0;
      return {
        label: formatLabel(row.estado),
        value: pct,
        displayValue: `${row.cantidad}/${totalEquipos} (${pct}%)`,
        tone: TONES[row.estado] || 'blue'
      };
    }),
    { emptyMessage: 'Aún no hay equipos registrados.', isPercentage: true }
  );

  renderAvancesPorSala(summary.carga_por_sala || []);
}

function renderAvancesPorSala(rows) {
  const container = document.getElementById('chart-carga-salas');
  if (!container) return;

  if (!rows || rows.length === 0) {
    container.innerHTML = '<div class="empty-state">No hay salas registradas.</div>';
    return;
  }

  const legendHtml = `
    <div class="sala-progress-legend">
      <span class="legend-item"><i class="legend-dot tone-emerald"></i> Cerrada</span>
      <span class="legend-item"><i class="legend-dot tone-amber"></i> En proceso</span>
      <span class="legend-item"><i class="legend-dot tone-orange"></i> Diferida</span>
      <span class="legend-item"><i class="legend-dot tone-blue"></i> Abierta</span>
    </div>
  `;

  const rowsHtml = rows
    .map((row) => {
      const totales = row.registros_totales ?? 0;
      const cerrados = row.registros_cerrados ?? 0;
      const enProceso = row.registros_en_proceso ?? 0;
      const diferidas = row.registros_diferidas ?? 0;
      const abiertas = row.registros_abiertas ?? 0;

      const pctCerrada =
        row.porcentajes_estado?.cerrada ?? (totales > 0 ? Math.round((cerrados / totales) * 100) : 0);
      const pctEnProceso =
        row.porcentajes_estado?.en_proceso ??
        (totales > 0 ? Math.round((enProceso / totales) * 100) : 0);
      const pctDiferida =
        row.porcentajes_estado?.diferida ??
        (totales > 0 ? Math.round((diferidas / totales) * 100) : 0);
      const pctAbierta =
        row.porcentajes_estado?.abierta ?? (totales > 0 ? Math.round((abiertas / totales) * 100) : 0);

      const segments = [
        { label: 'Cerrada', pct: pctCerrada, count: cerrados, tone: 'emerald' },
        { label: 'En proceso', pct: pctEnProceso, count: enProceso, tone: 'amber' },
        { label: 'Diferida', pct: pctDiferida, count: diferidas, tone: 'orange' },
        { label: 'Abierta', pct: pctAbierta, count: abiertas, tone: 'blue' }
      ];

      const segmentsHtml =
        totales > 0
          ? segments
              .filter((s) => s.count > 0)
              .map((s) => {
                const exactWidth = (s.count / totales) * 100;
                return `<div class="stacked-segment tone-${s.tone}" style="width: ${exactWidth.toFixed(2)}%" title="${s.label}: ${s.pct}% (${s.count}/${totales})">${s.pct >= 12 ? `${s.pct}%` : ''}</div>`;
              })
              .join('')
          : '';

      const tooltipLines =
        totales > 0
          ? segments.map((s) => `${s.label}: ${s.pct}% (${s.count})`).join(' · ')
          : 'Sin registros creados en esta sala';

      return `
        <div class="sala-stacked-row">
          <div class="bar-meta">
            <span class="bar-label">${escapeHtml(row.codigo)} · ${escapeHtml(row.nombre)}</span>
            <span class="bar-value">${totales > 0 ? `${pctCerrada}% cerrados (${cerrados}/${totales})` : 'Sin registros (0%)'}</span>
          </div>
          <div class="stacked-bar-wrap" tabindex="0">
            <div class="sala-status-tooltip">
              <div class="sala-status-tooltip-title">Porcentaje por estado (${totales} total)</div>
              <div>${escapeHtml(tooltipLines)}</div>
            </div>
            <div class="stacked-bar-track">${segmentsHtml}</div>
          </div>
        </div>
      `;
    })
    .join('');

  container.innerHTML = `${legendHtml}${rowsHtml}`;
}

function buildRegistrosRowsHtml(rows, emptyMessage = 'No se encontraron registros.') {
  const admin = isAdmin();
  const colCount = admin ? 8 : 7;

  if (!rows || rows.length === 0) {
    return `<tr><td colspan="${colCount}" class="empty-state">${escapeHtml(emptyMessage)}</td></tr>`;
  }

  return rows
    .map(
      (r) => `
        <tr>
          <td>
            <button
              type="button"
              class="code-tag code-tag-link"
              data-action="view-registro"
              data-id="${r.id}"
              title="Abrir detalle de ${escapeHtml(r.codigo)}"
            >
              ${escapeHtml(r.codigo)}
            </button>
          </td>
          <td>
            <span class="cell-title">${escapeHtml(r.titulo)}</span>
            <span class="cell-sub">${r.total_notas ?? 0} nota(s) · Act. ${escapeHtml(formatDateTime(r.updated_at))}</span>
          </td>
          <td>
            <span class="cell-title">${escapeHtml(r.sala_codigo)}</span>
            <span class="cell-sub">${escapeHtml(r.equipo_codigo ? `${r.equipo_codigo} · ${r.equipo_nombre}` : 'General de sala')}</span>
          </td>
          <td>${renderBadge(r.prioridad, `P${r.prioridad}`)}</td>
          <td>${renderBadge(r.estado)}</td>
          <td>${r.numero_aviso ? `<span class="code-tag">${escapeHtml(r.numero_aviso)}</span>` : '<span class="cell-sub">—</span>'}</td>
          <td>${renderTarjetaTag(r.numero_tarjeta, r.tarjeta_color)}</td>
          ${
            admin
              ? `
                <td class="col-actions">
                  <div class="row-actions">
                    <button type="button" class="btn btn-ghost btn-xs" data-action="edit-registro" data-id="${r.id}">Editar</button>
                    <button type="button" class="btn btn-danger btn-xs" data-action="delete-registro" data-id="${r.id}" data-label="${escapeHtml(r.codigo)}">Eliminar</button>
                  </div>
                </td>
              `
              : ''
          }
        </tr>
      `
    )
    .join('');
}

function buildRegistrosTableHtml(rows, emptyMessage) {
  const admin = isAdmin();
  return `
    <div class="table-wrap table-wrap-noflow">
      <table class="data-table registros-table">
        <thead>
          <tr>
            <th class="col-reg-code">Código</th>
            <th class="col-reg-title">Título</th>
            <th class="col-reg-sala">Sala / Equipo</th>
            <th class="col-reg-prio">Prioridad</th>
            <th class="col-reg-status">Estado</th>
            <th class="col-reg-aviso">N° Aviso</th>
            <th class="col-reg-tarjeta">N° Tarjeta</th>
            ${admin ? '<th class="col-actions col-reg-actions">Acciones</th>' : ''}
          </tr>
        </thead>
        <tbody>${buildRegistrosRowsHtml(rows, emptyMessage)}</tbody>
      </table>
    </div>
  `;
}

export function renderRegistrosTable() {
  const tbody = document.getElementById('registros-tbody');
  const countLabel = document.getElementById('registros-count-label');
  const rows = state.registros || [];

  if (countLabel) {
    countLabel.textContent = `${rows.length} registro(s) · ordenados por última actualización`;
  }

  tbody.innerHTML = buildRegistrosRowsHtml(
    rows,
    'No se encontraron registros con los filtros actuales.'
  );
}

/* ============================================================================
   Salas -> Detalle de Sala (Equipos en Cards + Registros de la Sala)
   ============================================================================ */
export function renderSalasGrid() {
  const grid = document.getElementById('salas-grid');
  const rows = state.salas || [];

  if (rows.length === 0) {
    grid.innerHTML =
      '<div class="panel empty-state">No se encontraron salas con los filtros actuales.</div>';
    return;
  }

  const admin = isAdmin();

  grid.innerHTML = rows
    .map(
      (s) => `
        <article class="sala-card estado-${escapeHtml(s.estado)}" data-action="open-sala" data-id="${s.id}">
          <div class="sala-card-head">
            <div>
              <span class="code-tag">${escapeHtml(s.codigo)}</span>
              <h4>${escapeHtml(s.nombre)}</h4>
              <p class="muted-text">${escapeHtml(s.ubicacion)}${s.planta ? ` · ${escapeHtml(s.planta)}` : ''}</p>
            </div>
            ${renderBadge(s.estado)}
          </div>

          <div class="sala-stats">
            <div>
              <span class="sala-stat-num">${s.equipos_operativos}/${s.total_equipos}</span>
              <span class="sala-stat-lbl">Eq. Operativos</span>
            </div>
            <div>
              <span class="sala-stat-num">${s.capacidad_equipos}</span>
              <span class="sala-stat-lbl">Capacidad</span>
            </div>
            <div>
              <span class="sala-stat-num">${s.registros_abiertos}</span>
              <span class="sala-stat-lbl">Reg. Activos</span>
            </div>
          </div>

          <p class="muted-text">
            <strong>Responsable:</strong> ${escapeHtml(s.responsable || 'Sin asignar')}
          </p>
          ${s.descripcion ? `<p class="muted-text">${escapeHtml(s.descripcion)}</p>` : ''}

          <div class="sala-card-footer">
            <button type="button" class="btn btn-primary btn-xs" data-action="open-sala" data-id="${s.id}">
              Ver equipos y registros &rarr;
            </button>
            ${
              admin
                ? `
                  <div class="row-actions">
                    <button type="button" class="btn btn-ghost btn-xs" data-action="edit-sala" data-id="${s.id}">Editar</button>
                    <button type="button" class="btn btn-danger btn-xs" data-action="delete-sala" data-id="${s.id}" data-label="${escapeHtml(s.codigo)}">Eliminar</button>
                  </div>
                `
                : ''
            }
          </div>
        </article>
      `
    )
    .join('');
}

function filterRegistrosInline(rows = [], { tarjeta = '', prioridad = '' } = {}) {
  let result = rows;
  if (tarjeta === 'azul') {
    result = result.filter((r) => Boolean(r.numero_tarjeta) && r.tarjeta_color === 'azul');
  } else if (tarjeta === 'roja') {
    result = result.filter((r) => Boolean(r.numero_tarjeta) && r.tarjeta_color === 'roja');
  } else if (tarjeta === 'sin_tarjeta') {
    result = result.filter((r) => !r.numero_tarjeta);
  }
  if (prioridad) {
    result = result.filter((r) => String(r.prioridad) === String(prioridad));
  }
  return result;
}

export function renderSalaDetailView(sala) {
  state.selectedSala = sala;
  const root = document.getElementById('sala-detail-root');
  const admin = isAdmin();
  const equipos = sala.equipos || [];
  const tarjetaFilter = state.filters.salaRegistrosTarjeta || '';
  const prioridadFilter = state.filters.salaRegistrosPrioridad || '';
  const registros = filterRegistrosInline(sala.registros || [], {
    tarjeta: tarjetaFilter,
    prioridad: prioridadFilter
  });

  const equiposCardsHtml =
    equipos.length === 0
      ? '<div class="panel empty-state">Esta sala aún no tiene equipos registrados.</div>'
      : `<div class="equipos-cards-grid">${equipos
          .map((eq) => {
            const specs = Array.isArray(eq.caracteristicas) ? eq.caracteristicas : [];
            const topSpecs = specs.slice(0, 3);
            const mediaHtml = eq.foto_url
              ? `<img src="${escapeHtml(eq.foto_url)}" alt="${escapeHtml(eq.nombre)}" />`
              : `<div class="equipo-media-placeholder"><strong>${escapeHtml(eq.codigo)}</strong><span>${escapeHtml(eq.tipo)}</span></div>`;

            const specsHtml =
              topSpecs.length > 0
                ? topSpecs
                    .map(
                      (sp) =>
                        `<div class="spec-row"><span>${escapeHtml(sp.nombre)}</span><strong>${escapeHtml(sp.valor)}</strong></div>`
                    )
                    .join('')
                : `<div class="spec-row"><span>Marca / Modelo</span><strong>${escapeHtml([eq.marca, eq.modelo].filter(Boolean).join(' · ') || 'Sin especificar')}</strong></div>`;

            return `
              <article class="equipo-card" data-action="open-equipo" data-id="${eq.id}">
                <div class="equipo-card-media">${mediaHtml}</div>
                <div class="equipo-card-body">
                  <div class="equipo-card-head">
                    <div>
                      <span class="code-tag">${escapeHtml(eq.codigo)}</span>
                      <h4>${escapeHtml(eq.nombre)}</h4>
                      <span class="cell-sub">${escapeHtml(eq.tipo)}${eq.marca ? ` · ${escapeHtml(eq.marca)}` : ''}</span>
                    </div>
                    ${renderBadge(eq.estado)}
                  </div>

                  <div class="specs-summary">
                    ${specsHtml}
                  </div>

                  <div class="equipo-card-footer">
                    <span class="cell-sub"><strong>${eq.registros_abiertos}</strong> reg. activos · Criticidad ${escapeHtml(formatLabel(eq.criticidad))}</span>
                    <div class="row-actions">
                      <button
                        type="button"
                        class="btn btn-secondary btn-xs"
                        data-action="open-equipo-notas"
                        data-id="${eq.id}"
                        title="Ver y agregar notas importantes de este equipo"
                      >
                        Notas (${eq.total_notas_equipo ?? 0})
                      </button>
                      ${
                        admin
                          ? `
                            <button type="button" class="btn btn-ghost btn-xs" data-action="edit-equipo" data-id="${eq.id}">Editar</button>
                            <button type="button" class="btn btn-danger btn-xs" data-action="delete-equipo" data-id="${eq.id}" data-label="${escapeHtml(eq.codigo)}">Eliminar</button>
                          `
                          : ''
                      }
                    </div>
                  </div>
                </div>
              </article>
            `;
          })
          .join('')}</div>`;

  root.innerHTML = `
    <div class="detail-topbar">
      <button type="button" class="btn btn-secondary btn-sm" data-action="back-to-salas">
        &larr; Volver a Salas
      </button>
      <div class="toolbar-actions">
        <button type="button" class="btn btn-secondary btn-sm" data-action="new-registro-context" data-sala-id="${sala.id}">
          + Nuevo Registro en esta Sala
        </button>
        ${
          admin
            ? `
              <button type="button" class="btn btn-primary btn-sm" data-action="new-equipo-in-sala" data-sala-id="${sala.id}">
                + Nuevo Equipo
              </button>
              <button type="button" class="btn btn-ghost btn-sm" data-action="edit-sala" data-id="${sala.id}">
                Editar Sala
              </button>
              <button type="button" class="btn btn-danger btn-sm" data-action="delete-sala" data-id="${sala.id}" data-label="${escapeHtml(sala.codigo)}">
                Eliminar Sala
              </button>
            `
            : ''
        }
      </div>
    </div>

    <section class="detail-hero">
      <div class="detail-hero-head">
        <div>
          <span class="code-tag">${escapeHtml(sala.codigo)}</span>
          <h3>${escapeHtml(sala.nombre)}</h3>
          <p class="muted-text">${escapeHtml(sala.ubicacion)}${sala.planta ? ` · ${escapeHtml(sala.planta)}` : ''} · Responsable: <strong>${escapeHtml(sala.responsable || 'Sin asignar')}</strong></p>
        </div>
        ${renderBadge(sala.estado)}
      </div>
      ${sala.descripcion ? `<p class="muted-text">${escapeHtml(sala.descripcion)}</p>` : ''}
    </section>

    <div class="section-heading-row">
      <h3>Equipos de la Sala (${equipos.length})</h3>
      <span class="muted-text">Haz clic en un equipo para ver su ficha completa, foto y registros</span>
    </div>
    ${equiposCardsHtml}

    <div class="section-heading-row">
      <h3>Registros de los Equipos de esta Sala (${registros.length})</h3>
      <div class="row-actions" style="flex-wrap: wrap;">
        <div class="table-inline-filter">
          <label for="filter-sala-reg-prioridad">Prioridad:</label>
          <select id="filter-sala-reg-prioridad" class="input-control">
            <option value="" ${prioridadFilter === '' ? 'selected' : ''}>Todas</option>
            <option value="1" ${prioridadFilter === '1' ? 'selected' : ''}>Prioridad 1</option>
            <option value="2" ${prioridadFilter === '2' ? 'selected' : ''}>Prioridad 2</option>
            <option value="3" ${prioridadFilter === '3' ? 'selected' : ''}>Prioridad 3</option>
          </select>
        </div>
        <div class="table-inline-filter">
          <label for="filter-sala-reg-tarjeta">Tarjeta MA:</label>
          <select id="filter-sala-reg-tarjeta" class="input-control">
            <option value="" ${tarjetaFilter === '' ? 'selected' : ''}>Todas</option>
            <option value="azul" ${tarjetaFilter === 'azul' ? 'selected' : ''}>Tarjeta Azul</option>
            <option value="roja" ${tarjetaFilter === 'roja' ? 'selected' : ''}>Tarjeta Roja</option>
            <option value="sin_tarjeta" ${tarjetaFilter === 'sin_tarjeta' ? 'selected' : ''}>Sin tarjeta</option>
          </select>
        </div>
      </div>
    </div>
    <article class="panel">
      ${buildRegistrosTableHtml(registros, 'No hay registros asociados a esta sala para el filtro seleccionado.')}
    </article>
  `;
}

/* ============================================================================
   Detalle de Equipo (Foto + Características + Registros del Equipo)
   ============================================================================ */
export function renderEquipoDetailView(equipo) {
  state.selectedEquipo = equipo;
  const root = document.getElementById('equipo-detail-root');
  const admin = isAdmin();
  const specs = Array.isArray(equipo.caracteristicas) ? equipo.caracteristicas : [];
  const tarjetaFilter = state.filters.equipoRegistrosTarjeta || '';
  const prioridadFilter = state.filters.equipoRegistrosPrioridad || '';
  const registros = filterRegistrosInline(equipo.registros || [], {
    tarjeta: tarjetaFilter,
    prioridad: prioridadFilter
  });

  const photoHtml = equipo.foto_url
    ? `<img src="${escapeHtml(equipo.foto_url)}" alt="${escapeHtml(equipo.nombre)}" />`
    : `<div class="equipo-media-placeholder"><strong>${escapeHtml(equipo.codigo)}</strong><span>Sin fotografía cargada</span></div>`;

  const specsHtml =
    specs.length > 0
      ? `<div class="specs-table-grid">${specs
          .map(
            (sp) => `
              <div class="spec-card-item">
                <span>${escapeHtml(sp.nombre)}</span>
                <strong>${escapeHtml(sp.valor)}</strong>
              </div>
            `
          )
          .join('')}</div>`
      : '<div class="empty-state">No se han registrado características técnicas adicionales para este equipo.</div>';

  root.innerHTML = `
    <div class="detail-topbar">
      <button type="button" class="btn btn-secondary btn-sm" data-action="open-sala" data-id="${equipo.sala_id}">
        &larr; Volver a ${escapeHtml(equipo.sala_codigo)} (${escapeHtml(equipo.sala_nombre)})
      </button>
      <div class="toolbar-actions">
        <button
          type="button"
          class="btn btn-secondary btn-sm"
          data-action="open-equipo-notas"
          data-id="${equipo.id}"
        >
          Notas del Equipo (${equipo.total_notas_equipo ?? 0})
        </button>
        <button
          type="button"
          class="btn btn-primary btn-sm"
          data-action="new-registro-context"
          data-sala-id="${equipo.sala_id}"
          data-equipo-id="${equipo.id}"
        >
          + Nuevo Registro para este Equipo
        </button>
        ${
          admin
            ? `
              <button type="button" class="btn btn-secondary btn-sm" data-action="edit-equipo" data-id="${equipo.id}">
                Editar Equipo
              </button>
              <button type="button" class="btn btn-danger btn-sm" data-action="delete-equipo" data-id="${equipo.id}" data-label="${escapeHtml(equipo.codigo)}">
                Eliminar Equipo
              </button>
            `
            : ''
        }
      </div>
    </div>

    <section class="detail-hero">
      <div class="detail-hero-head">
        <div>
          <span class="code-tag">${escapeHtml(equipo.codigo)}</span>
          <h3>${escapeHtml(equipo.nombre)}</h3>
          <p class="muted-text">${escapeHtml(equipo.tipo)} · Sala ${escapeHtml(equipo.sala_codigo)} — ${escapeHtml(equipo.sala_nombre)}</p>
        </div>
        <div class="row-actions">
          ${renderBadge(equipo.criticidad)}
          ${renderBadge(equipo.estado)}
        </div>
      </div>
      ${equipo.observaciones ? `<p class="muted-text">${escapeHtml(equipo.observaciones)}</p>` : ''}
    </section>

    <div class="equipo-detail-layout">
      <!-- Fotografía del equipo -->
      <article class="equipo-photo-panel">
        <div class="panel-header">
          <h3>Fotografía del Equipo</h3>
          <span class="panel-tag">Activo</span>
        </div>
        <div class="equipo-photo-frame">${photoHtml}</div>
        ${
          admin
            ? `
              <div class="equipo-photo-actions">
                <label class="btn btn-primary btn-sm btn-block" for="equipo-photo-input">
                  ${equipo.foto_url ? 'Cambiar foto del equipo' : 'Cargar foto del equipo'}
                </label>
                <input
                  id="equipo-photo-input"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  class="hidden"
                  data-equipo-id="${equipo.id}"
                />
                ${
                  equipo.foto_url
                    ? `<button type="button" class="btn btn-ghost btn-xs btn-block" data-action="delete-equipo-foto" data-id="${equipo.id}">Quitar fotografía</button>`
                    : ''
                }
                <span class="cell-sub" style="text-align: center;">Formatos JPG, PNG o WEBP (máx. 5 MB)</span>
              </div>
            `
            : ''
        }
      </article>

      <!-- Ficha técnica y Características -->
      <div class="form-stack">
        <article class="panel">
          <div class="panel-header">
            <h3>Información General</h3>
            <span class="panel-tag">${escapeHtml(equipo.codigo)}</span>
          </div>
          <div class="specs-table-grid">
            <div class="spec-card-item">
              <span>Tipo de equipo</span>
              <strong>${escapeHtml(equipo.tipo)}</strong>
            </div>
            <div class="spec-card-item">
              <span>Marca / Modelo</span>
              <strong>${escapeHtml([equipo.marca, equipo.modelo].filter(Boolean).join(' · ') || '—')}</strong>
            </div>
            <div class="spec-card-item">
              <span>Número de serie</span>
              <strong>${escapeHtml(equipo.numero_serie || '—')}</strong>
            </div>
            <div class="spec-card-item">
              <span>Ubicación / Sala</span>
              <strong>${escapeHtml(equipo.sala_codigo)} — ${escapeHtml(equipo.sala_nombre)}</strong>
            </div>
          </div>
        </article>

        <article class="panel">
          <div class="panel-header">
            <h3>Características Técnicas (${specs.length})</h3>
            ${
              admin
                ? `<button type="button" class="btn btn-secondary btn-xs" data-action="edit-equipo-specs" data-id="${equipo.id}">Editar características</button>`
                : '<span class="panel-tag">Solo lectura</span>'
            }
          </div>
          ${specsHtml}
        </article>
      </div>
    </div>

    <div class="section-heading-row">
      <h3>Registros de este Equipo (${registros.length})</h3>
      <div class="row-actions" style="flex-wrap: wrap;">
        <div class="table-inline-filter">
          <label for="filter-equipo-reg-prioridad">Prioridad:</label>
          <select id="filter-equipo-reg-prioridad" class="input-control">
            <option value="" ${prioridadFilter === '' ? 'selected' : ''}>Todas</option>
            <option value="1" ${prioridadFilter === '1' ? 'selected' : ''}>Prioridad 1</option>
            <option value="2" ${prioridadFilter === '2' ? 'selected' : ''}>Prioridad 2</option>
            <option value="3" ${prioridadFilter === '3' ? 'selected' : ''}>Prioridad 3</option>
          </select>
        </div>
        <div class="table-inline-filter">
          <label for="filter-equipo-reg-tarjeta">Tarjeta MA:</label>
          <select id="filter-equipo-reg-tarjeta" class="input-control">
            <option value="" ${tarjetaFilter === '' ? 'selected' : ''}>Todas</option>
            <option value="azul" ${tarjetaFilter === 'azul' ? 'selected' : ''}>Tarjeta Azul</option>
            <option value="roja" ${tarjetaFilter === 'roja' ? 'selected' : ''}>Tarjeta Roja</option>
            <option value="sin_tarjeta" ${tarjetaFilter === 'sin_tarjeta' ? 'selected' : ''}>Sin tarjeta</option>
          </select>
        </div>
      </div>
    </div>
    <article class="panel">
      ${buildRegistrosTableHtml(registros, 'No hay registros para este equipo con el filtro seleccionado.')}
    </article>
  `;
}

export function renderUsuariosTable() {
  const tbody = document.getElementById('usuarios-tbody');
  if (!tbody) return;
  const rows = state.usuarios || [];

  if (rows.length === 0) {
    tbody.innerHTML =
      '<tr><td colspan="7" class="empty-state">No se encontraron usuarios con los filtros actuales.</td></tr>';
    return;
  }

  const currentUserId = state.user?.id;

  tbody.innerHTML = rows
    .map((u) => {
      const isSelf = u.id === currentUserId;
      return `
        <tr>
          <td>
            <span class="code-tag">${escapeHtml(u.username)}</span>
            ${isSelf ? '<span class="cell-sub">Sesión actual</span>' : ''}
          </td>
          <td><span class="cell-title">${escapeHtml(u.full_name)}</span></td>
          <td>${escapeHtml(u.email || '—')}</td>
          <td>${renderBadge(u.role)}</td>
          <td>
            <span class="badge ${u.is_active ? 'badge-emerald' : 'badge-red'}">
              ${u.is_active ? 'Activo' : 'Inactivo'}
            </span>
          </td>
          <td><span class="cell-sub">${escapeHtml(formatDateTime(u.created_at))}</span></td>
          <td class="col-actions">
            <div class="row-actions">
              <button type="button" class="btn btn-ghost btn-xs" data-action="edit-user" data-id="${u.id}">
                Editar
              </button>
              ${
                !isSelf
                  ? `<button type="button" class="btn btn-danger btn-xs" data-action="delete-user" data-id="${u.id}" data-label="${escapeHtml(u.username)}">Eliminar</button>`
                  : ''
              }
            </div>
          </td>
        </tr>
      `;
    })
    .join('');
}

/* ============================================================================
   Modales
   ============================================================================ */
export function openModal({ title, subtitle = '', bodyHtml, large = false, extraLarge = false }) {
  const modalRoot = document.getElementById('modal-root');
  const dialog = document.getElementById('modal-dialog');
  document.getElementById('modal-title').textContent = title;
  document.getElementById('modal-subtitle').textContent = subtitle;
  document.getElementById('modal-body').innerHTML = bodyHtml;
  dialog.classList.toggle('modal-lg', Boolean(large && !extraLarge));
  dialog.classList.toggle('modal-xl', Boolean(extraLarge));
  modalRoot.classList.remove('hidden');
}

export function closeModal() {
  document.getElementById('modal-root').classList.add('hidden');
  document.getElementById('modal-body').innerHTML = '';
  state.selectedNotaImportante = null;
  state.equipoNotas.equipo = null;
  state.equipoNotas.showNewForm = false;
}

export function renderProfileModal() {
  const user = state.user;
  if (!user) return;

  const avatarContent = user.avatar_url
    ? `<img src="${escapeHtml(user.avatar_url)}" alt="${escapeHtml(user.full_name)}" />`
    : escapeHtml(getUserInitials(user));

  const bodyHtml = `
    <div class="profile-avatar-row">
      <div class="profile-avatar-large">${avatarContent}</div>
      <div class="profile-avatar-controls">
        <strong>Fotografía de perfil</strong>
        <span class="cell-sub">Formatos JPG, PNG o WEBP (máx. 5 MB)</span>
        <div class="row-actions" style="justify-content: flex-start; margin-top: 4px;">
          <label class="btn btn-primary btn-xs" for="profile-avatar-input">
            ${user.avatar_url ? 'Cambiar foto' : 'Cargar foto'}
          </label>
          <input
            id="profile-avatar-input"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            class="hidden"
          />
          ${
            user.avatar_url
              ? '<button type="button" class="btn btn-ghost btn-xs" data-action="delete-profile-avatar">Quitar foto</button>'
              : ''
          }
        </div>
      </div>
    </div>

    <form id="profile-form" class="form-stack">
      <div class="form-grid">
        <div class="field">
          <label for="profile-username">Usuario (solo lectura)</label>
          <input id="profile-username" value="${escapeHtml(user.username)}" disabled />
        </div>
        <div class="field">
          <label for="profile-role">Rol asignado (solo administrador)</label>
          <input id="profile-role" value="${escapeHtml(formatLabel(user.role))}" disabled />
        </div>
        <div class="field field-full">
          <label for="profile-fullname">Nombre completo (solo administrador)</label>
          <input id="profile-fullname" value="${escapeHtml(user.full_name)}" disabled />
          <span class="cell-sub">El cambio de nombre o rol solo puede realizarlo un administrador.</span>
        </div>
        <div class="field field-full">
          <label for="profile-email">Correo electrónico</label>
          <input
            id="profile-email"
            name="email"
            type="email"
            placeholder="tu.correo@pservicios.local"
            value="${escapeHtml(user.email || '')}"
          />
        </div>
      </div>

      <hr class="profile-divider" />
      <h4 class="sub-section-title" style="margin-bottom: 0;">Cambiar Contraseña (opcional)</h4>
      <div class="form-grid">
        <div class="field field-full">
          <label for="profile-current-password">Contraseña actual</label>
          <input
            id="profile-current-password"
            name="current_password"
            type="password"
            autocomplete="current-password"
            placeholder="Ingresa tu contraseña actual solo si deseas cambiarla"
          />
        </div>
        <div class="field">
          <label for="profile-new-password">Nueva contraseña</label>
          <input
            id="profile-new-password"
            name="new_password"
            type="password"
            minlength="6"
            autocomplete="new-password"
            placeholder="Mínimo 6 caracteres"
          />
        </div>
        <div class="field">
          <label for="profile-confirm-password">Confirmar nueva contraseña</label>
          <input
            id="profile-confirm-password"
            name="confirm_password"
            type="password"
            minlength="6"
            autocomplete="new-password"
            placeholder="Repite la nueva contraseña"
          />
        </div>
      </div>

      <div id="modal-form-error" class="form-error hidden"></div>
      <div class="form-actions">
        <button type="button" class="btn btn-secondary" data-close-modal>Cerrar</button>
        <button type="submit" class="btn btn-primary">Guardar cambios</button>
      </div>
    </form>
  `;

  openModal({
    title: 'Mi Perfil',
    subtitle: `${user.full_name} (@${user.username})`,
    bodyHtml
  });
}

export function renderUserFormModal(user = null) {
  const isEdit = Boolean(user);
  const bodyHtml = `
    <form id="user-form" class="form-stack" data-id="${user?.id || ''}">
      <div class="form-grid">
        <div class="field">
          <label for="user-username">Usuario *</label>
          <input id="user-username" name="username" required minlength="3" placeholder="Ej. jperez" value="${escapeHtml(user?.username || '')}" />
        </div>
        <div class="field">
          <label for="user-role">Rol *</label>
          <select id="user-role" name="role">
            <option value="operator" ${!user || user?.role === 'operator' ? 'selected' : ''}>Operador</option>
            <option value="admin" ${user?.role === 'admin' ? 'selected' : ''}>Administrador</option>
          </select>
        </div>
        <div class="field field-full">
          <label for="user-fullname-input">Nombre completo *</label>
          <input id="user-fullname-input" name="full_name" required minlength="3" placeholder="Nombre y apellido" value="${escapeHtml(user?.full_name || '')}" />
        </div>
        <div class="field">
          <label for="user-email">Correo electrónico</label>
          <input id="user-email" name="email" type="email" placeholder="usuario@pservicios.local" value="${escapeHtml(user?.email || '')}" />
        </div>
        <div class="field">
          <label for="user-active">Estado *</label>
          <select id="user-active" name="is_active">
            <option value="true" ${!user || user?.is_active ? 'selected' : ''}>Activo</option>
            <option value="false" ${user && !user.is_active ? 'selected' : ''}>Inactivo</option>
          </select>
        </div>
        <div class="field field-full">
          <label for="user-password">${isEdit ? 'Nueva contraseña (dejar vacío para mantener la actual)' : 'Contraseña *'}</label>
          <input id="user-password" name="password" type="password" ${isEdit ? '' : 'required'} minlength="6" placeholder="Mínimo 6 caracteres" />
        </div>
      </div>
      <div id="modal-form-error" class="form-error hidden"></div>
      <div class="form-actions">
        <button type="button" class="btn btn-secondary" data-close-modal>Cancelar</button>
        <button type="submit" class="btn btn-primary">${isEdit ? 'Guardar cambios' : 'Crear usuario'}</button>
      </div>
    </form>
  `;

  openModal({
    title: isEdit ? `Editar usuario "${user.username}"` : 'Nuevo Usuario / Operador',
    subtitle: 'Puedes crear operadores o habilitar múltiples administradores.',
    bodyHtml
  });
}

export function renderSalaFormModal(sala = null) {
  const isEdit = Boolean(sala);
  const bodyHtml = `
    <form id="sala-form" class="form-stack" data-id="${sala?.id || ''}">
      <div class="form-grid">
        <div class="field">
          <label for="sala-codigo">Código *</label>
          <input id="sala-codigo" name="codigo" required placeholder="Ej. SALA-COMP-01" value="${escapeHtml(sala?.codigo || '')}" />
        </div>
        <div class="field">
          <label for="sala-estado">Estado *</label>
          <select id="sala-estado" name="estado">
            <option value="operativa" ${sala?.estado === 'operativa' ? 'selected' : ''}>Operativa</option>
            <option value="mantenimiento" ${sala?.estado === 'mantenimiento' ? 'selected' : ''}>En mantenimiento</option>
            <option value="fuera_servicio" ${sala?.estado === 'fuera_servicio' ? 'selected' : ''}>Fuera de servicio</option>
          </select>
        </div>
        <div class="field field-full">
          <label for="sala-nombre">Nombre *</label>
          <input id="sala-nombre" name="nombre" required placeholder="Nombre técnico de la sala" value="${escapeHtml(sala?.nombre || '')}" />
        </div>
        <div class="field">
          <label for="sala-ubicacion">Ubicación *</label>
          <input id="sala-ubicacion" name="ubicacion" required placeholder="Nave / Sector" value="${escapeHtml(sala?.ubicacion || '')}" />
        </div>
        <div class="field">
          <label for="sala-planta">Planta</label>
          <input id="sala-planta" name="planta" placeholder="Ej. Planta 1" value="${escapeHtml(sala?.planta || '')}" />
        </div>
        <div class="field">
          <label for="sala-responsable">Responsable</label>
          <input id="sala-responsable" name="responsable" placeholder="Nombre del encargado" value="${escapeHtml(sala?.responsable || '')}" />
        </div>
        <div class="field">
          <label for="sala-capacidad">Capacidad de equipos</label>
          <input id="sala-capacidad" name="capacidad_equipos" type="number" min="0" value="${escapeHtml(sala?.capacidad_equipos ?? 0)}" />
        </div>
        <div class="field field-full">
          <label for="sala-descripcion">Descripción</label>
          <textarea id="sala-descripcion" name="descripcion" placeholder="Detalles técnicos y servicios de la sala...">${escapeHtml(sala?.descripcion || '')}</textarea>
        </div>
      </div>
      <div id="modal-form-error" class="form-error hidden"></div>
      <div class="form-actions">
        <button type="button" class="btn btn-secondary" data-close-modal>Cancelar</button>
        <button type="submit" class="btn btn-primary">${isEdit ? 'Guardar cambios' : 'Crear sala'}</button>
      </div>
    </form>
  `;

  openModal({
    title: isEdit ? `Editar Sala ${sala.codigo}` : 'Nueva Sala Técnica',
    subtitle: 'Completa los parámetros operativos de la sala.',
    bodyHtml
  });
}

export function buildSpecEditorRowHtml(nombre = '', valor = '') {
  return `
    <div class="spec-editor-row">
      <input type="text" class="input-control spec-name-input" placeholder="Ej. Potencia, Presión, Voltaje" value="${escapeHtml(nombre)}" />
      <input type="text" class="input-control spec-value-input" placeholder="Ej. 75 kW, 7.5 bar, 380V" value="${escapeHtml(valor)}" />
      <button type="button" class="btn btn-danger btn-xs" data-action="remove-spec-row">&times;</button>
    </div>
  `;
}

export function renderEquipoSpecsModal(equipo) {
  const specs = Array.isArray(equipo.caracteristicas) ? equipo.caracteristicas : [];
  const rowsHtml =
    specs.length > 0
      ? specs.map((sp) => buildSpecEditorRowHtml(sp.nombre, sp.valor)).join('')
      : buildSpecEditorRowHtml('', '');

  const bodyHtml = `
    <form id="equipo-specs-form" class="form-stack" data-id="${equipo.id}">
      <div id="specs-rows-container" class="form-stack">${rowsHtml}</div>
      <div>
        <button type="button" class="btn btn-secondary btn-xs" data-action="add-spec-row">
          + Agregar característica
        </button>
      </div>
      <div id="modal-form-error" class="form-error hidden"></div>
      <div class="form-actions">
        <button type="button" class="btn btn-secondary" data-close-modal>Cancelar</button>
        <button type="submit" class="btn btn-primary">Guardar características</button>
      </div>
    </form>
  `;

  openModal({
    title: `Características de ${equipo.codigo}`,
    subtitle: `${equipo.nombre} — Solo el administrador puede modificar características técnicas.`,
    bodyHtml
  });
}

export function renderEquipoFormModal(equipo = null, defaultSalaId = null) {
  const isEdit = Boolean(equipo);
  const selectedSalaId = equipo?.sala_id || defaultSalaId || state.allSalas[0]?.id || '';
  const salaOptions = state.allSalas
    .map(
      (s) =>
        `<option value="${s.id}" ${Number(selectedSalaId) === s.id ? 'selected' : ''}>${escapeHtml(s.codigo)} — ${escapeHtml(s.nombre)}</option>`
    )
    .join('');

  const specs = Array.isArray(equipo?.caracteristicas) ? equipo.caracteristicas : [];
  const specsRowsHtml =
    specs.length > 0
      ? specs.map((sp) => buildSpecEditorRowHtml(sp.nombre, sp.valor)).join('')
      : buildSpecEditorRowHtml('', '');

  const bodyHtml = `
    <form id="equipo-form" class="form-stack" data-id="${equipo?.id || ''}">
      <div class="form-grid">
        <div class="field">
          <label for="eq-codigo">Código *</label>
          <input id="eq-codigo" name="codigo" required placeholder="Ej. EQ-COMP-101" value="${escapeHtml(equipo?.codigo || '')}" />
        </div>
        <div class="field">
          <label for="eq-sala">Sala asignada *</label>
          <select id="eq-sala" name="sala_id" required>
            <option value="">Selecciona una sala...</option>
            ${salaOptions}
          </select>
        </div>
        <div class="field field-full">
          <label for="eq-nombre">Nombre del equipo *</label>
          <input id="eq-nombre" name="nombre" required placeholder="Ej. Compresor de Tornillo GA-75" value="${escapeHtml(equipo?.nombre || '')}" />
        </div>
        <div class="field">
          <label for="eq-tipo">Tipo *</label>
          <input id="eq-tipo" name="tipo" required placeholder="Compresor, Bomba, UPS, Tablero..." value="${escapeHtml(equipo?.tipo || '')}" />
        </div>
        <div class="field">
          <label for="eq-serie">Número de serie</label>
          <input id="eq-serie" name="numero_serie" value="${escapeHtml(equipo?.numero_serie || '')}" />
        </div>
        <div class="field">
          <label for="eq-marca">Marca</label>
          <input id="eq-marca" name="marca" value="${escapeHtml(equipo?.marca || '')}" />
        </div>
        <div class="field">
          <label for="eq-modelo">Modelo</label>
          <input id="eq-modelo" name="modelo" value="${escapeHtml(equipo?.modelo || '')}" />
        </div>
        <div class="field">
          <label for="eq-criticidad">Criticidad *</label>
          <select id="eq-criticidad" name="criticidad">
            <option value="baja" ${equipo?.criticidad === 'baja' ? 'selected' : ''}>Baja</option>
            <option value="media" ${!equipo || equipo?.criticidad === 'media' ? 'selected' : ''}>Media</option>
            <option value="alta" ${equipo?.criticidad === 'alta' ? 'selected' : ''}>Alta</option>
            <option value="critica" ${equipo?.criticidad === 'critica' ? 'selected' : ''}>Crítica</option>
          </select>
        </div>
        <div class="field">
          <label for="eq-estado">Estado *</label>
          <select id="eq-estado" name="estado">
            <option value="operativo" ${!equipo || equipo?.estado === 'operativo' ? 'selected' : ''}>Operativo</option>
            <option value="observacion" ${equipo?.estado === 'observacion' ? 'selected' : ''}>Observación</option>
            <option value="mantenimiento" ${equipo?.estado === 'mantenimiento' ? 'selected' : ''}>Mantenimiento</option>
            <option value="fuera_servicio" ${equipo?.estado === 'fuera_servicio' ? 'selected' : ''}>Fuera de servicio</option>
          </select>
        </div>
        <div class="field field-full">
          <label for="eq-foto-file">Fotografía del equipo (opcional, JPG/PNG/WEBP máx. 5 MB)</label>
          <input id="eq-foto-file" name="foto_file" type="file" accept="image/jpeg,image/png,image/webp" />
        </div>
        <div class="field field-full conditional-box">
          <label>Características técnicas</label>
          <div id="specs-rows-container" class="form-stack">${specsRowsHtml}</div>
          <div>
            <button type="button" class="btn btn-secondary btn-xs" data-action="add-spec-row">
              + Agregar característica
            </button>
          </div>
        </div>
        <div class="field field-full">
          <label for="eq-obs">Observaciones</label>
          <textarea id="eq-obs" name="observaciones">${escapeHtml(equipo?.observaciones || '')}</textarea>
        </div>
      </div>
      <div id="modal-form-error" class="form-error hidden"></div>
      <div class="form-actions">
        <button type="button" class="btn btn-secondary" data-close-modal>Cancelar</button>
        <button type="submit" class="btn btn-primary">${isEdit ? 'Guardar cambios' : 'Crear equipo'}</button>
      </div>
    </form>
  `;

  openModal({
    title: isEdit ? `Editar Equipo ${equipo.codigo}` : 'Nuevo Equipo Industrial',
    subtitle: 'Registra las características técnicas, fotografía y estado del activo.',
    bodyHtml,
    large: true
  });
}

export function buildEquiposOptionsForSala(salaId, selectedEquipoId = null) {
  const filtered = salaId
    ? state.allEquipos.filter((eq) => Number(eq.sala_id) === Number(salaId))
    : [];

  return [
    '<option value="">Sin equipo específico (general de sala)</option>',
    ...filtered.map(
      (eq) =>
        `<option value="${eq.id}" ${Number(selectedEquipoId) === eq.id ? 'selected' : ''}>${escapeHtml(eq.codigo)} — ${escapeHtml(eq.nombre)}</option>`
    )
  ].join('');
}

export function syncRegistroFormConditionals() {
  const tieneAviso = document.querySelector('input[name="tiene_aviso"]:checked')?.value === 'si';
  const avisoWrap = document.getElementById('reg-aviso-wrap');
  const avisoInput = document.getElementById('reg-numero-aviso');
  if (avisoWrap && avisoInput) {
    avisoWrap.classList.toggle('hidden', !tieneAviso);
    avisoInput.required = tieneAviso;
    if (!tieneAviso) {
      avisoInput.value = '';
    }
  }

  const tieneTarjeta = document.querySelector('input[name="tiene_tarjeta"]:checked')?.value === 'si';
  const tarjetaWrap = document.getElementById('reg-tarjeta-wrap');
  const tarjetaInput = document.getElementById('reg-numero-tarjeta');
  const color = document.querySelector('input[name="tarjeta_color"]:checked')?.value || 'azul';

  if (tarjetaWrap && tarjetaInput) {
    tarjetaWrap.classList.toggle('hidden', !tieneTarjeta);
    tarjetaInput.required = tieneTarjeta;
    tarjetaInput.classList.remove('tarjeta-input-azul', 'tarjeta-input-roja');
    if (tieneTarjeta) {
      tarjetaInput.classList.add(color === 'roja' ? 'tarjeta-input-roja' : 'tarjeta-input-azul');
    } else {
      tarjetaInput.value = '';
    }
  }
}

export function renderRegistroFormModal(registro = null, defaults = {}) {
  const isEdit = Boolean(registro);
  const selectedSalaId = registro?.sala_id || defaults.salaId || state.allSalas[0]?.id || '';
  const selectedEquipoId = registro?.equipo_id || defaults.equipoId || null;

  const salaOptions = state.allSalas
    .map(
      (s) =>
        `<option value="${s.id}" ${Number(selectedSalaId) === s.id ? 'selected' : ''}>${escapeHtml(s.codigo)} — ${escapeHtml(s.nombre)}</option>`
    )
    .join('');

  const hasAviso = Boolean(registro?.numero_aviso);
  const hasTarjeta = Boolean(registro?.numero_tarjeta);
  const tarjetaColor = registro?.tarjeta_color === 'roja' ? 'roja' : 'azul';
  const prioridad = String(registro?.prioridad || '2');

  const bodyHtml = `
    <form id="registro-form" class="form-stack" data-id="${registro?.id || ''}">
      <div class="form-grid">
        <div class="field">
          <label for="reg-sala">Sala *</label>
          <select id="reg-sala" name="sala_id" required>
            <option value="">Selecciona una sala...</option>
            ${salaOptions}
          </select>
        </div>
        <div class="field">
          <label for="reg-equipo">Equipo (opcional)</label>
          <select id="reg-equipo" name="equipo_id">
            ${buildEquiposOptionsForSala(selectedSalaId, selectedEquipoId)}
          </select>
        </div>

        <div class="field field-full conditional-box">
          <div class="conditional-inline-row">
            <div class="conditional-inline-trigger">
              <label>¿Tiene número de aviso?</label>
              <div class="radio-group">
                <label class="radio-pill">
                  <input type="radio" name="tiene_aviso" value="no" ${!hasAviso ? 'checked' : ''} />
                  No
                </label>
                <label class="radio-pill">
                  <input type="radio" name="tiene_aviso" value="si" ${hasAviso ? 'checked' : ''} />
                  Sí
                </label>
              </div>
            </div>
            <div id="reg-aviso-wrap" class="conditional-inline-fields ${hasAviso ? '' : 'hidden'}">
              <div class="field">
                <label for="reg-numero-aviso">Número de aviso *</label>
                <input
                  id="reg-numero-aviso"
                  name="numero_aviso"
                  placeholder="Ej. AV-2026-1045"
                  value="${escapeHtml(registro?.numero_aviso || '')}"
                  ${hasAviso ? 'required' : ''}
                />
              </div>
            </div>
          </div>
        </div>

        <div class="field field-full conditional-box">
          <div class="conditional-inline-row">
            <div class="conditional-inline-trigger">
              <label>¿Tiene tarjeta MA?</label>
              <div class="radio-group">
                <label class="radio-pill">
                  <input type="radio" name="tiene_tarjeta" value="no" ${!hasTarjeta ? 'checked' : ''} />
                  No
                </label>
                <label class="radio-pill">
                  <input type="radio" name="tiene_tarjeta" value="si" ${hasTarjeta ? 'checked' : ''} />
                  Sí
                </label>
              </div>
            </div>
            <div id="reg-tarjeta-wrap" class="conditional-inline-fields ${hasTarjeta ? '' : 'hidden'}">
              <div class="field field-auto">
                <label>Color MA *</label>
                <div class="radio-group">
                  <label class="radio-pill radio-pill-azul">
                    <input type="radio" name="tarjeta_color" value="azul" ${tarjetaColor === 'azul' ? 'checked' : ''} />
                    Azul
                  </label>
                  <label class="radio-pill radio-pill-roja">
                    <input type="radio" name="tarjeta_color" value="roja" ${tarjetaColor === 'roja' ? 'checked' : ''} />
                    Roja
                  </label>
                </div>
              </div>
              <div class="field">
                <label for="reg-numero-tarjeta">Número de tarjeta MA *</label>
                <input
                  id="reg-numero-tarjeta"
                  name="numero_tarjeta"
                  class="${hasTarjeta ? (tarjetaColor === 'roja' ? 'tarjeta-input-roja' : 'tarjeta-input-azul') : ''}"
                  placeholder="N° de tarjeta MA..."
                  value="${escapeHtml(registro?.numero_tarjeta || '')}"
                  ${hasTarjeta ? 'required' : ''}
                />
              </div>
            </div>
          </div>
        </div>

        <div class="field">
          <label>Prioridad *</label>
          <div class="radio-group">
            <label class="radio-pill">
              <input type="radio" name="prioridad" value="1" ${prioridad === '1' ? 'checked' : ''} />
              1
            </label>
            <label class="radio-pill">
              <input type="radio" name="prioridad" value="2" ${prioridad === '2' ? 'checked' : ''} />
              2
            </label>
            <label class="radio-pill">
              <input type="radio" name="prioridad" value="3" ${prioridad === '3' ? 'checked' : ''} />
              3
            </label>
          </div>
        </div>

        <div class="field">
          <label for="reg-estado">Estado *</label>
          <select id="reg-estado" name="estado">
            <option value="abierta" ${!registro || registro?.estado === 'abierta' ? 'selected' : ''}>Abierta</option>
            <option value="en_proceso" ${registro?.estado === 'en_proceso' ? 'selected' : ''}>En proceso</option>
            <option value="diferida" ${registro?.estado === 'diferida' ? 'selected' : ''}>Diferida</option>
            <option value="cerrada" ${registro?.estado === 'cerrada' ? 'selected' : ''}>Cerrada</option>
          </select>
        </div>

        <div class="field field-full">
          <label for="reg-empresa">Quién lo está ejecutando (Empresa)</label>
          <input id="reg-empresa" name="empresa_ejecutora" placeholder="Ej. PServicios Mantenimiento / Empresa contratista" value="${escapeHtml(registro?.empresa_ejecutora || '')}" />
        </div>

        <div class="field field-full">
          <label for="reg-titulo">Título *</label>
          <input id="reg-titulo" name="titulo" required placeholder="Resumen breve del evento o intervención" value="${escapeHtml(registro?.titulo || '')}" />
        </div>
        <div class="field field-full">
          <label for="reg-descripcion">Descripción detallada *</label>
          <textarea id="reg-descripcion" name="descripcion" required placeholder="Describe síntomas, lecturas, acciones requeridas...">${escapeHtml(registro?.descripcion || '')}</textarea>
        </div>
        ${
          isEdit
            ? `
              <div class="field field-full">
                <label for="reg-comentario-estado">Comentario si cambia el estado (opcional)</label>
                <input id="reg-comentario-estado" name="comentario_estado" placeholder="Motivo del cambio de estado..." />
              </div>
            `
            : ''
        }
      </div>
      <div id="modal-form-error" class="form-error hidden"></div>
      <div class="form-actions">
        <button type="button" class="btn btn-secondary" data-close-modal>Cancelar</button>
        <button type="submit" class="btn btn-primary">${isEdit ? 'Guardar cambios' : 'Generar registro'}</button>
      </div>
    </form>
  `;

  openModal({
    title: isEdit ? `Editar ${registro.codigo}` : 'Nuevo Registro Operativo',
    subtitle: isEdit
      ? 'Actualiza los datos del registro (acción exclusiva de administrador).'
      : 'Se asignará automáticamente el correlativo REG-XXXX. Las notas se agregan después de crear el registro.',
    bodyHtml,
    large: true
  });

  syncRegistroFormConditionals();
}

export function renderRegistroDetailModal(registro) {
  state.selectedRegistro = registro;

  const historialHtml =
    registro.historial && registro.historial.length > 0
      ? registro.historial
          .map(
            (h) => `
              <div class="timeline-item">
                <div>
                  ${h.estado_anterior ? `${renderBadge(h.estado_anterior)} &rarr; ` : ''}
                  ${renderBadge(h.estado_nuevo)}
                </div>
                <p style="margin: 6px 0 3px;">${escapeHtml(h.comentario || 'Sin comentario.')}</p>
                <span class="cell-sub">Por: <strong>${escapeHtml(h.autor_nombre)}</strong> · ${escapeHtml(formatDateTime(h.created_at))}</span>
              </div>
            `
          )
          .join('')
      : '<div class="empty-state">Sin historial registrado.</div>';

  const notasHtml =
    registro.notas && registro.notas.length > 0
      ? registro.notas
          .map(
            (n) => `
              <div class="note-item">
                <div class="note-header">
                  <strong>${escapeHtml(n.autor_nombre)}</strong>
                  <span>${escapeHtml(formatDateTime(n.created_at))}</span>
                </div>
                <div>${escapeHtml(n.contenido)}</div>
              </div>
            `
          )
          .join('')
      : '<div class="empty-state">Aún no hay notas en este aviso.</div>';

  const ultimaActualizacionAutor =
    registro.updated_by_nombre || registro.created_by_nombre || 'Sistema';

  const bodyHtml = `
    <div class="detail-meta-grid">
      <div class="detail-meta-item">
        <span>N° Registro</span>
        <strong><span class="code-tag">${escapeHtml(registro.codigo)}</span></strong>
      </div>
      <div class="detail-meta-item">
        <span>Estado</span>
        <strong>${renderBadge(registro.estado)}</strong>
      </div>
      <div class="detail-meta-item">
        <span>Prioridad</span>
        <strong>${renderBadge(registro.prioridad)}</strong>
      </div>
      <div class="detail-meta-item">
        <span>Número de Aviso</span>
        <strong>${registro.numero_aviso ? `<span class="code-tag">${escapeHtml(registro.numero_aviso)}</span>` : 'Sin aviso'}</strong>
      </div>
      <div class="detail-meta-item">
        <span>Tarjeta MA</span>
        <strong>${registro.numero_tarjeta ? `${renderTarjetaTag(registro.numero_tarjeta, registro.tarjeta_color)} ${registro.tarjeta_color ? `<span class="cell-sub">Color ${escapeHtml(registro.tarjeta_color)}</span>` : ''}` : 'Sin tarjeta MA'}</strong>
      </div>
      <div class="detail-meta-item">
        <span>Empresa Ejecutora</span>
        <div class="meta-value-inline">
          <strong>${escapeHtml(registro.empresa_ejecutora || 'Sin asignar')}</strong>
          <button
            type="button"
            class="btn btn-secondary btn-xs"
            data-action="toggle-empresa-editor"
          >
            ${registro.empresa_ejecutora ? 'Cambiar' : 'Asignar'}
          </button>
        </div>
        <form id="change-empresa-form" class="inline-empresa-form hidden" data-id="${registro.id}">
          <input
            id="detail-empresa-input"
            name="empresa_ejecutora"
            list="empresas-datalist"
            required
            placeholder="Nombre de la empresa..."
            value="${escapeHtml(registro.empresa_ejecutora || '')}"
          />
          <datalist id="empresas-datalist">
            ${(state.filterOptions.empresas || [])
              .map((emp) => `<option value="${escapeHtml(emp)}"></option>`)
              .join('')}
          </datalist>
          <div class="row-actions" style="justify-content: flex-start;">
            <button type="submit" class="btn btn-primary btn-xs">Guardar</button>
            <button type="button" class="btn btn-ghost btn-xs" data-action="toggle-empresa-editor">Cancelar</button>
          </div>
        </form>
      </div>
      <div class="detail-meta-item">
        <span>Sala / Equipo</span>
        <strong>${escapeHtml(registro.sala_codigo)} — ${escapeHtml(registro.equipo_codigo ? `${registro.equipo_codigo} (${registro.equipo_nombre})` : 'General de sala')}</strong>
      </div>
      <div class="detail-meta-item">
        <span>Creada por</span>
        <strong>${escapeHtml(registro.created_by_nombre || 'Sistema')}<span class="cell-sub">${escapeHtml(formatDateTime(registro.created_at))}</span></strong>
      </div>
      <div class="detail-meta-item">
        <span>Última actualización</span>
        <strong>${escapeHtml(ultimaActualizacionAutor)}<span class="cell-sub">${escapeHtml(formatDateTime(registro.updated_at))}</span></strong>
      </div>
    </div>

    <h4 class="sub-section-title">Descripción Técnica</h4>
    <div class="detail-description">${escapeHtml(registro.descripcion)}</div>

    <form id="change-status-form" class="panel" style="padding: 14px;" data-id="${registro.id}">
      <h4 class="sub-section-title">Cambiar Estado</h4>
      <div class="form-grid">
        <div class="field">
          <label for="status-select">Nuevo estado</label>
          <select id="status-select" name="estado">
            <option value="abierta" ${registro.estado === 'abierta' ? 'selected' : ''}>Abierta</option>
            <option value="en_proceso" ${registro.estado === 'en_proceso' ? 'selected' : ''}>En proceso</option>
            <option value="diferida" ${registro.estado === 'diferida' ? 'selected' : ''}>Diferida</option>
            <option value="cerrada" ${registro.estado === 'cerrada' ? 'selected' : ''}>Cerrada</option>
          </select>
        </div>
        <div class="field">
          <label for="status-comment">Comentario del cambio</label>
          <input id="status-comment" name="comentario" placeholder="Ej. Empresa en sitio, pasa a ejecución..." />
        </div>
      </div>
      <div class="form-actions" style="border-top: none; padding-top: 8px;">
        <button type="submit" class="btn btn-primary btn-sm">Registrar cambio de estado</button>
      </div>
    </form>

    <div class="detail-columns">
      <div>
        <h4 class="sub-section-title">Historial de Estados (${registro.historial?.length || 0})</h4>
        <div class="timeline">${historialHtml}</div>
      </div>
      <div>
        <h4 class="sub-section-title">Notas del Aviso (${registro.notas?.length || 0})</h4>
        <div class="notes-list">${notasHtml}</div>
        <form id="add-note-form" class="form-stack" data-id="${registro.id}">
          <div class="field">
            <label for="note-content">Nueva nota operativa (quedará registrada a tu nombre)</label>
            <textarea id="note-content" name="contenido" required placeholder="Escribe una observación o avance de turno..."></textarea>
          </div>
          <button type="submit" class="btn btn-secondary btn-sm">Agregar nota</button>
        </form>
      </div>
    </div>
  `;

  openModal({
    title: `${registro.codigo} — ${registro.titulo}`,
    subtitle: `Creada por ${registro.created_by_nombre || 'Sistema'} · Última actualización por ${ultimaActualizacionAutor} (${formatDateTime(registro.updated_at)})`,
    bodyHtml,
    large: true
  });
}

/* ============================================================================
   Entregas de Turno (8001 Noche, 8002 Mañana, 8003 Tarde) y Campanita
   ============================================================================ */
function formatTimeOnly(value) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${hh}:${min}`;
}

export function renderTurnoBadge(turno) {
  return `<span class="badge badge-turno-${escapeHtml(turno)}">${escapeHtml(formatLabel(turno))}</span>`;
}

export function renderEntregasTable() {
  const tbody = document.getElementById('entregas-tbody');
  if (!tbody) return;
  const rows = state.entregas || [];

  if (rows.length === 0) {
    tbody.innerHTML =
      '<tr><td colspan="6" class="empty-state">No hay entregas de turno registradas con los filtros actuales.</td></tr>';
    return;
  }

  const admin = isAdmin();

  tbody.innerHTML = rows
    .map((e) => {
      const preview =
        e.mensaje && e.mensaje.length > 110 ? `${e.mensaje.slice(0, 110)}...` : e.mensaje || '';
      return `
        <tr>
          <td>
            <span class="cell-title">${escapeHtml(formatDateOnly(e.created_at || e.fecha_turno))}</span>
            <span class="cell-sub">${escapeHtml(formatTimeOnly(e.created_at))} hrs</span>
          </td>
          <td>${renderTurnoBadge(e.turno)}</td>
          <td>
            <button type="button" class="entrega-msg-link" data-action="view-entrega" data-id="${e.id}">
              <span class="cell-title">${escapeHtml(e.asunto || preview)}</span>
              ${e.asunto ? `<span class="cell-sub">${escapeHtml(preview)}</span>` : ''}
              <span class="cell-sub">${e.total_notas ?? 0} nota(s)</span>
            </button>
          </td>
          <td>
            <span class="cell-title">${escapeHtml(e.created_by_nombre || 'Sistema')}</span>
            ${
              e.updated_by_nombre && e.updated_by_nombre !== e.created_by_nombre
                ? `<span class="cell-sub">Act. ${escapeHtml(e.updated_by_nombre)}</span>`
                : ''
            }
          </td>
          <td>
            <select
              class="status-inline-select estado-${escapeHtml(e.estado)}"
              data-entrega-estado-id="${e.id}"
              aria-label="Cambiar estado de entrega"
            >
              <option value="pendiente" ${e.estado === 'pendiente' ? 'selected' : ''}>Pendiente</option>
              <option value="visto" ${e.estado === 'visto' ? 'selected' : ''}>Visto</option>
              <option value="realizado" ${e.estado === 'realizado' ? 'selected' : ''}>Realizado</option>
              <option value="cerrado" ${e.estado === 'cerrado' ? 'selected' : ''}>Cerrado</option>
            </select>
          </td>
          <td class="col-actions">
            <div class="row-actions">
              <button type="button" class="btn btn-secondary btn-xs" data-action="view-entrega" data-id="${e.id}">
                Notas (${e.total_notas ?? 0})
              </button>
              ${
                admin
                  ? `<button type="button" class="btn btn-danger btn-xs" data-action="delete-entrega" data-id="${e.id}">Eliminar</button>`
                  : ''
              }
            </div>
          </td>
        </tr>
      `;
    })
    .join('');
}

function buildNotasImportantesRowsHtml(rows, emptyMessage) {
  if (!rows || rows.length === 0) {
    return `<tr><td colspan="6" class="empty-state">${escapeHtml(emptyMessage)}</td></tr>`;
  }

  const admin = isAdmin();
  const myUserId = state.user?.id;

  return rows
    .map((n) => {
      const canDelete = admin || n.created_by === myUserId;
      const isClosed = n.estado === 'cerrada';
      const replies = Array.isArray(n.respuestas) ? n.respuestas : [];
      const preview =
        n.contenido && n.contenido.length > 105
          ? `${n.contenido.slice(0, 105)}...`
          : n.contenido || '';
      const lastReply = replies.length > 0 ? replies[replies.length - 1] : null;
      const rowClasses = [
        n.is_favorite ? 'row-favorite' : '',
        isClosed ? 'row-closed-note' : ''
      ]
        .filter(Boolean)
        .join(' ');

      return `
        <tr id="nota-imp-row-${n.id}" class="${rowClasses}">
          <td class="col-ni-fav-cell">
            <button
              type="button"
              class="btn-fav-star ${n.is_favorite ? 'active' : ''}"
              data-action="toggle-nota-fav"
              data-id="${n.id}"
              title="${n.is_favorite ? 'Quitar de favoritos' : 'Agregar a favoritos'}"
            >
              ${n.is_favorite ? '&#9733;' : '&#9734;'}${n.total_favoritos > 0 ? ` ${n.total_favoritos}` : ''}
            </button>
          </td>
          <td>
            <span class="cell-title">${escapeHtml(formatDateTime(n.created_at))}</span>
            <span class="cell-sub">Act. ${escapeHtml(formatDateTime(n.updated_at || n.created_at))}</span>
          </td>
          <td>
            <button type="button" class="entrega-msg-link" data-action="view-nota-imp" data-id="${n.id}">
              <span class="cell-title">${escapeHtml(n.titulo || preview || 'Nota importante')}</span>
              ${n.titulo ? `<span class="cell-sub">${escapeHtml(preview)}</span>` : ''}
              <span class="cell-sub">
                ${replies.length} respuesta(s)${
                  lastReply
                    ? ` · Última de ${escapeHtml(lastReply.autor_nombre)}`
                    : ''
                }
              </span>
            </button>
          </td>
          <td>
            <span class="cell-title">${escapeHtml(n.autor_nombre || 'Sistema')}</span>
          </td>
          <td>
            ${renderBadge(isClosed ? 'cerrada' : 'abierta')}
            ${
              isClosed
                ? `<span class="cell-sub">Por ${escapeHtml(n.closed_by_nombre || 'Sistema')}</span>
                   <span class="cell-sub">${escapeHtml(formatDateTime(n.closed_at || n.updated_at))}</span>`
                : ''
            }
          </td>
          <td class="col-actions">
            <div class="row-actions">
              <button type="button" class="btn btn-secondary btn-xs" data-action="view-nota-imp" data-id="${n.id}">
                Ver (${replies.length})
              </button>
              ${
                isClosed
                  ? `<button type="button" class="btn btn-secondary btn-xs" data-action="reopen-nota-imp" data-id="${n.id}" title="Reabrir nota">Reabrir</button>`
                  : `<button type="button" class="btn btn-success btn-xs" data-action="close-nota-imp" data-id="${n.id}" title="Marcar nota como cerrada">Cerrar</button>`
              }
              ${
                canDelete
                  ? `<button type="button" class="btn btn-danger btn-xs" data-action="delete-nota-imp" data-id="${n.id}" title="Eliminar nota">Eliminar</button>`
                  : ''
              }
            </div>
          </td>
        </tr>
      `;
    })
    .join('');
}

export function renderNotasImportantes() {
  const tbody = document.getElementById('notas-importantes-tbody');
  const countLabel = document.getElementById('notas-imp-count-label');
  if (!tbody) return;

  const onlyFavs = Boolean(state.filters.notasImportantes.favoritos);
  const sortMode = state.filters.notasImportantes.sort || 'updated';
  document.querySelectorAll('[data-notas-fav]').forEach((btn) => {
    btn.classList.toggle('active', (btn.dataset.notasFav === 'true') === onlyFavs);
  });
  const sortSelect = document.getElementById('filter-notas-imp-sort');
  if (sortSelect && sortSelect.value !== sortMode) {
    sortSelect.value = sortMode;
  }

  const rows = state.notasImportantes || [];
  if (countLabel) {
    const orderText =
      sortMode === 'created'
        ? 'ordenadas por fecha de creación'
        : 'ordenadas por fecha de actualización y creación';
    countLabel.textContent = `${rows.length} nota(s) ${onlyFavs ? 'en favoritos' : 'publicadas'} · ${orderText}`;
  }

  tbody.innerHTML = buildNotasImportantesRowsHtml(
    rows,
    onlyFavs
      ? 'No tienes notas marcadas como favoritas todavía.'
      : 'Aún no hay notas importantes publicadas. Usa "+ Nueva Nota Importante" para iniciar una conversación.'
  );
}

export function renderEquipoNotasModal({ tbodyOnly = false } = {}) {
  const equipo = state.equipoNotas.equipo;
  if (!equipo) return;

  const { favoritos, search, sort } = state.equipoNotas.filters;
  const rows = state.equipoNotas.items || [];
  const showForm = Boolean(state.equipoNotas.showNewForm);

  const rowsHtml = buildNotasImportantesRowsHtml(
    rows,
    favoritos
      ? 'No tienes notas marcadas como favoritas para este equipo.'
      : 'Aún no hay apuntes registrados para este equipo. Usa "+ Nueva Nota" para dejar el primero.'
  );

  if (tbodyOnly) {
    const tbody = document.getElementById('equipo-notas-tbody');
    if (tbody) {
      tbody.innerHTML = rowsHtml;
      const subtitleEl = document.getElementById('modal-subtitle');
      if (subtitleEl) {
        subtitleEl.textContent = `${rows.length} apunte(s) registrado(s) · Todos los operadores pueden publicar notas, conversar, marcar favoritos y cerrar`;
      }
      return;
    }
  }

  const newFormHtml = showForm
    ? `
      <form id="nota-equipo-form" class="panel form-stack equipo-nota-new-form" data-equipo-id="${equipo.id}">
        <div class="panel-header" style="padding: 0 0 10px; border-bottom: 1px solid var(--steel-200); margin-bottom: 4px;">
          <h3 style="margin: 0; font-size: 0.94rem;">Nuevo Apunte para ${escapeHtml(equipo.codigo)}</h3>
          <button type="button" class="btn btn-ghost btn-xs" data-action="toggle-new-equipo-nota">Cancelar</button>
        </div>
        <div class="field">
          <label for="nota-eq-titulo">Título / Tema (opcional)</label>
          <input id="nota-eq-titulo" name="titulo" placeholder="Ej. Presión recomendada, detalle de válvula, repuesto..." />
        </div>
        <div class="field">
          <label for="nota-eq-contenido">Nota importante del equipo *</label>
          <textarea id="nota-eq-contenido" name="contenido" required rows="3" placeholder="Escribe un apunte importante sobre este equipo para todos los operadores..."></textarea>
        </div>
        <div id="modal-form-error" class="form-error hidden"></div>
        <div class="form-actions" style="margin-top: 2px;">
          <button type="button" class="btn btn-secondary btn-sm" data-action="toggle-new-equipo-nota">Cancelar</button>
          <button type="submit" class="btn btn-primary btn-sm">Publicar nota</button>
        </div>
      </form>
    `
    : '';

  const bodyHtml = `
    <div class="toolbar notas-imp-toolbar" style="margin-bottom: 12px;">
      <div class="stats-filter-pills">
        <button type="button" class="filter-pill-btn ${!favoritos ? 'active' : ''}" data-eq-notas-fav="false">
          Todas
        </button>
        <button type="button" class="filter-pill-btn ${favoritos ? 'active' : ''}" data-eq-notas-fav="true">
          &#9733; Favoritos
        </button>
      </div>
      <div class="filters-row" style="flex: 1 1 320px; max-width: 540px;">
        <select id="filter-eq-notas-sort" class="input-control" aria-label="Ordenar notas del equipo">
          <option value="updated" ${sort !== 'created' ? 'selected' : ''}>Orden: Última actualización</option>
          <option value="created" ${sort === 'created' ? 'selected' : ''}>Orden: Fecha de creación</option>
        </select>
        <input
          type="search"
          id="filter-eq-notas-search"
          class="input-control"
          value="${escapeHtml(search || '')}"
          placeholder="Buscar en apuntes y respuestas..."
        />
      </div>
      <div class="toolbar-actions">
        <button type="button" class="btn btn-primary btn-sm" data-action="toggle-new-equipo-nota">
          ${showForm ? 'Ocultar formulario' : '+ Nueva Nota'}
        </button>
      </div>
    </div>

    ${newFormHtml}

    <article class="panel">
      <div class="table-wrap table-wrap-noflow">
        <table class="data-table notas-imp-table">
          <thead>
            <tr>
              <th class="col-ni-fav" title="Favorito">&#9733;</th>
              <th class="col-ni-fecha">Creación / Act.</th>
              <th class="col-ni-nota">Apunte del Equipo</th>
              <th class="col-ni-autor">Publicado por</th>
              <th class="col-ni-estado">Estado</th>
              <th class="col-actions col-ni-actions">Acciones</th>
            </tr>
          </thead>
          <tbody id="equipo-notas-tbody">${rowsHtml}</tbody>
        </table>
      </div>
    </article>
  `;

  openModal({
    title: `Notas del Equipo — ${equipo.codigo} · ${equipo.nombre}`,
    subtitle: `${rows.length} apunte(s) registrado(s) · Todos los operadores pueden publicar notas, conversar, marcar favoritos y cerrar`,
    bodyHtml,
    extraLarge: true
  });
}

export function renderNotaImportanteDetailModal(nota) {
  if (!nota) return;
  state.selectedNotaImportante = nota;

  const replies = Array.isArray(nota.respuestas) ? nota.respuestas : [];
  const admin = isAdmin();
  const canDelete = admin || nota.created_by === state.user?.id;
  const isClosed = nota.estado === 'cerrada';
  const equipoBackHtml = nota.equipo_id
    ? `
      <div style="margin-bottom: 14px;">
        <button
          type="button"
          class="btn btn-secondary btn-sm"
          data-action="back-to-equipo-notas"
          data-id="${nota.equipo_id}"
        >
          &larr; Volver a notas de ${escapeHtml(nota.equipo_codigo || state.equipoNotas.equipo?.codigo || 'este equipo')}
        </button>
      </div>
    `
    : '';

  const repliesHtml =
    replies.length > 0
      ? replies
          .map(
            (r) => `
              <div class="note-item">
                <div class="note-header">
                  <strong>${escapeHtml(r.autor_nombre)}</strong>
                  <span>${escapeHtml(formatDateTime(r.created_at))}</span>
                </div>
                <div style="white-space: pre-wrap;">${escapeHtml(r.contenido)}</div>
              </div>
            `
          )
          .join('')
      : '<div class="empty-state">Sin respuestas aún. Sé el primero en comentar en esta conversación.</div>';

  const bodyHtml = `
    ${equipoBackHtml}
    <div class="detail-meta-grid">
      <div class="detail-meta-item">
        <span>Estado</span>
        <strong>
          ${renderBadge(isClosed ? 'cerrada' : 'abierta')}
          ${
            isClosed
              ? `<span class="cell-sub">Cerrada por <strong>${escapeHtml(nota.closed_by_nombre || 'Sistema')}</strong> · ${escapeHtml(formatDateTime(nota.closed_at || nota.updated_at))}</span>`
              : ''
          }
        </strong>
      </div>
      <div class="detail-meta-item">
        <span>Publicado por</span>
        <strong>${escapeHtml(nota.autor_nombre || 'Sistema')}</strong>
      </div>
      <div class="detail-meta-item">
        <span>Fecha de Creación</span>
        <strong>${escapeHtml(formatDateTime(nota.created_at))} hrs</strong>
      </div>
      <div class="detail-meta-item">
        <span>Última Actualización</span>
        <strong>${escapeHtml(formatDateTime(nota.updated_at || nota.created_at))} hrs</strong>
      </div>
      <div class="detail-meta-item">
        <span>Favorito</span>
        <strong>
          <button
            type="button"
            class="btn-fav-star ${nota.is_favorite ? 'active' : ''}"
            data-action="toggle-nota-fav"
            data-id="${nota.id}"
            title="${nota.is_favorite ? 'Quitar de favoritos' : 'Agregar a favoritos'}"
          >
            ${nota.is_favorite ? '&#9733; En favoritos' : '&#9734; Marcar favorito'}${nota.total_favoritos > 0 ? ` (${nota.total_favoritos})` : ''}
          </button>
        </strong>
      </div>
      <div class="detail-meta-item">
        <span>Conversación</span>
        <strong>${replies.length} respuesta(s)</strong>
      </div>
    </div>

    <div class="panel" style="padding: 12px 14px; margin-bottom: 16px; display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap;">
      <div>
        ${
          isClosed
            ? `<strong>Nota cerrada</strong> <span class="cell-sub">Cerrada por ${escapeHtml(nota.closed_by_nombre || 'Sistema')} el ${escapeHtml(formatDateTime(nota.closed_at || nota.updated_at))} hrs.</span>`
            : `<strong>Nota abierta</strong> <span class="cell-sub">Al cerrar quedará registrado tu nombre y la fecha/hora de cierre.</span>`
        }
      </div>
      <div>
        ${
          isClosed
            ? `<button type="button" class="btn btn-secondary btn-sm" data-action="reopen-nota-imp" data-id="${nota.id}">Reabrir nota</button>`
            : `<button type="button" class="btn btn-success btn-sm" data-action="close-nota-imp" data-id="${nota.id}">Cerrar nota</button>`
        }
      </div>
    </div>

    <h4 class="sub-section-title">${nota.equipo_id ? 'Apunte del Equipo' : 'Nota Importante'}</h4>
    <div class="detail-description">${escapeHtml(nota.contenido)}</div>

    <div>
      <h4 class="sub-section-title">Conversación (${replies.length})</h4>
      <div class="notes-list">${repliesHtml}</div>
      <form class="form-stack" data-nota-reply-id="${nota.id}">
        <div class="field">
          <label for="nota-imp-reply-content">Agregar nota a esta conversación (quedará registrada a tu nombre)</label>
          <textarea
            id="nota-imp-reply-content"
            name="contenido"
            required
            rows="3"
            placeholder="Escribe tu respuesta o comentario para el equipo..."
          ></textarea>
        </div>
        <div class="form-actions" style="justify-content: space-between; margin-top: 6px;">
          ${
            canDelete
              ? `<button type="button" class="btn btn-danger btn-sm" data-action="delete-nota-imp" data-id="${nota.id}">Eliminar nota</button>`
              : '<span></span>'
          }
          <button type="submit" class="btn btn-primary btn-sm">Responder en conversación</button>
        </div>
      </form>
    </div>
  `;

  const equipoLabel = nota.equipo_id
    ? `${nota.equipo_codigo || state.equipoNotas.equipo?.codigo || 'Equipo'} · `
    : '';

  openModal({
    title: `${equipoLabel}${nota.titulo || (nota.equipo_id ? 'Apunte del Equipo' : 'Nota Importante del Equipo')}`,
    subtitle: `Publicada el ${formatDateOnly(nota.created_at)} a las ${formatTimeOnly(nota.created_at)} hrs por ${nota.autor_nombre || 'Sistema'}`,
    bodyHtml,
    large: true
  });
}

export function renderNotaImportanteFormModal() {
  const bodyHtml = `
    <form id="nota-importante-form" class="form-stack">
      <div class="field">
        <label for="nota-imp-titulo">Título / Tema (opcional)</label>
        <input id="nota-imp-titulo" name="titulo" placeholder="Ej. Cambio de procedimiento, coordinación repuestos..." />
      </div>
      <div class="field">
        <label for="nota-imp-contenido">Nota importante para todo el equipo *</label>
        <textarea id="nota-imp-contenido" name="contenido" required rows="5" placeholder="Escribe la información importante para compartir y conversar con el equipo..."></textarea>
      </div>
      <div id="modal-form-error" class="form-error hidden"></div>
      <div class="form-actions">
        <button type="button" class="btn btn-secondary" data-close-modal>Cancelar</button>
        <button type="submit" class="btn btn-primary">Publicar nota</button>
      </div>
    </form>
  `;

  openModal({
    title: 'Nueva Nota Importante',
    subtitle: 'Visible para todo el equipo dentro de Entregas de Turno. Todos pueden responder y marcar como favorita.',
    bodyHtml
  });
}

export function renderEntregaFormModal() {
  const now = new Date();
  const nowDisplay = `${formatDateTime(now)} hrs`;
  const hour = now.getHours();
  const defaultTurno = hour >= 6 && hour < 14 ? '8002' : hour >= 14 && hour < 22 ? '8003' : '8001';

  const bodyHtml = `
    <form id="entrega-form" class="form-stack">
      <div class="form-grid">
        <div class="field">
          <label for="ent-fecha-auto">Fecha y hora del registro (automática)</label>
          <input id="ent-fecha-auto" type="text" value="${escapeHtml(nowDisplay)}" disabled />
          <span class="cell-sub">Se registra automáticamente con la fecha y hora exacta del momento.</span>
        </div>
        <div class="field">
          <label>Turno *</label>
          <div class="radio-group">
            <label class="radio-pill radio-pill-turno-8002">
              <input type="radio" name="turno" value="8002" ${defaultTurno === '8002' ? 'checked' : ''} />
              8002 — Mañana
            </label>
            <label class="radio-pill radio-pill-turno-8003">
              <input type="radio" name="turno" value="8003" ${defaultTurno === '8003' ? 'checked' : ''} />
              8003 — Tarde
            </label>
            <label class="radio-pill radio-pill-turno-8001">
              <input type="radio" name="turno" value="8001" ${defaultTurno === '8001' ? 'checked' : ''} />
              8001 — Noche
            </label>
          </div>
        </div>
        <div class="field field-full">
          <label for="ent-asunto">Asunto breve (opcional)</label>
          <input id="ent-asunto" name="asunto" placeholder="Ej. Novedades de turno, accesos, llaves, pendientes..." />
        </div>
        <div class="field field-full">
          <label for="ent-mensaje">Mensaje importante de entrega de turno *</label>
          <textarea id="ent-mensaje" name="mensaje" required rows="5" placeholder="Escribe la información clave para el siguiente turno..."></textarea>
        </div>
      </div>
      <div id="modal-form-error" class="form-error hidden"></div>
      <div class="form-actions">
        <button type="button" class="btn btn-secondary" data-close-modal>Cancelar</button>
        <button type="submit" class="btn btn-primary">Guardar entrega de turno</button>
      </div>
    </form>
  `;

  openModal({
    title: 'Nueva Entrega de Turno',
    subtitle: 'La fecha y hora quedan fijadas automáticamente al momento de guardar.',
    bodyHtml,
    large: true
  });
}

export function renderEntregaDetailModal(entrega) {
  state.selectedEntrega = entrega;

  const notasHtml =
    entrega.notas && entrega.notas.length > 0
      ? entrega.notas
          .map(
            (n) => `
              <div class="note-item">
                <div class="note-header">
                  <strong>${escapeHtml(n.autor_nombre)}</strong>
                  <span>${escapeHtml(formatDateTime(n.created_at))}</span>
                </div>
                <div>${escapeHtml(n.contenido)}</div>
              </div>
            `
          )
          .join('')
      : '<div class="empty-state">Aún no hay notas en esta entrega de turno.</div>';

  const bodyHtml = `
    <div class="detail-meta-grid">
      <div class="detail-meta-item">
        <span>Día y Hora</span>
        <strong>${escapeHtml(formatDateOnly(entrega.created_at || entrega.fecha_turno))} · ${escapeHtml(formatTimeOnly(entrega.created_at))} hrs</strong>
      </div>
      <div class="detail-meta-item">
        <span>Turno</span>
        <strong>${renderTurnoBadge(entrega.turno)}</strong>
      </div>
      <div class="detail-meta-item">
        <span>Estado</span>
        <strong>${renderBadge(entrega.estado)}</strong>
      </div>
      <div class="detail-meta-item">
        <span>Registrado por</span>
        <strong>${escapeHtml(entrega.created_by_nombre || 'Sistema')}</strong>
      </div>
      <div class="detail-meta-item">
        <span>Última actualización</span>
        <strong>${escapeHtml(entrega.updated_by_nombre || entrega.created_by_nombre || 'Sistema')}<span class="cell-sub">${escapeHtml(formatDateTime(entrega.updated_at))}</span></strong>
      </div>
    </div>

    <h4 class="sub-section-title">Mensaje de Entrega</h4>
    <div class="detail-description">${escapeHtml(entrega.mensaje)}</div>

    <form id="entrega-status-form" class="panel" style="padding: 14px; margin-bottom: 18px;" data-id="${entrega.id}">
      <div class="conditional-inline-row" style="justify-content: space-between;">
        <div class="field" style="flex: 1 1 220px;">
          <label for="entrega-detail-estado">Actualizar estado de entrega</label>
          <select id="entrega-detail-estado" name="estado">
            <option value="pendiente" ${entrega.estado === 'pendiente' ? 'selected' : ''}>Pendiente</option>
            <option value="visto" ${entrega.estado === 'visto' ? 'selected' : ''}>Visto</option>
            <option value="realizado" ${entrega.estado === 'realizado' ? 'selected' : ''}>Realizado</option>
            <option value="cerrado" ${entrega.estado === 'cerrado' ? 'selected' : ''}>Cerrado</option>
          </select>
        </div>
        <button type="submit" class="btn btn-primary btn-sm">Guardar estado</button>
      </div>
    </form>

    <div>
      <h4 class="sub-section-title">Notas de Seguimiento (${entrega.notas?.length || 0})</h4>
      <div class="notes-list">${notasHtml}</div>
      <form id="entrega-note-form" class="form-stack" data-id="${entrega.id}">
        <div class="field">
          <label for="entrega-note-content">Agregar nota (quedará registrada a tu nombre)</label>
          <textarea id="entrega-note-content" name="contenido" required placeholder="Escribe una respuesta o seguimiento para el equipo..."></textarea>
        </div>
        <button type="submit" class="btn btn-secondary btn-sm">Agregar nota</button>
      </form>
    </div>
  `;

  openModal({
    title: `${formatLabel(entrega.turno)} — ${entrega.asunto || 'Entrega de Turno'}`,
    subtitle: `Registrado el ${formatDateOnly(entrega.created_at || entrega.fecha_turno)} a las ${formatTimeOnly(entrega.created_at)} hrs por ${entrega.created_by_nombre || 'Sistema'}`,
    bodyHtml,
    large: true
  });
}

function getUpdatesSeenStorageKey() {
  return `pservicios_updates_seen_${state.user?.id || 'anon'}`;
}

export function markUpdatesAsSeen() {
  const latest = state.updates?.[0]?.created_at || new Date().toISOString();
  try {
    window.localStorage.setItem(getUpdatesSeenStorageKey(), latest);
  } catch {
    // ignorar si localStorage no está disponible
  }
  const badge = document.getElementById('updates-badge');
  if (badge) {
    badge.textContent = '0';
    badge.classList.add('hidden');
  }
}

export function renderUpdatesFeed() {
  const items = state.updates || [];
  const badge = document.getElementById('updates-badge');
  const listEl = document.getElementById('drawer-updates-list');
  const subEl = document.getElementById('drawer-updates-subtitle');

  let lastSeen = '';
  try {
    lastSeen = window.localStorage.getItem(getUpdatesSeenStorageKey()) || '';
  } catch {
    lastSeen = '';
  }

  const lastSeenMs = lastSeen ? new Date(lastSeen).getTime() : 0;
  const unreadCount = lastSeenMs
    ? items.filter((item) => new Date(item.created_at).getTime() > lastSeenMs).length
    : items.length;

  if (badge) {
    badge.textContent = String(unreadCount);
    badge.classList.toggle('hidden', unreadCount <= 0);
  }

  if (subEl) {
    subEl.textContent = `${items.length} actualización(es) recientes`;
  }

  if (!listEl) return;

  if (items.length === 0) {
    listEl.innerHTML = '<div class="empty-state">Aún no hay actualizaciones registradas.</div>';
    return;
  }

  listEl.innerHTML = items
    .map(
      (item) => `
        <div
          class="update-item type-${escapeHtml(item.entity_type)}"
          data-update-type="${escapeHtml(item.entity_type)}"
          data-update-id="${item.entity_id}"
          data-update-code="${escapeHtml(item.code || '')}"
        >
          <div class="alert-head">
            <span class="code-tag">${escapeHtml(item.code)}</span>
            <span class="badge ${item.entity_type === 'entrega' ? 'badge-blue' : 'badge-amber'}">
              ${escapeHtml(item.action_label)}
            </span>
          </div>
          <div class="alert-title">${escapeHtml(item.title)}</div>
          <div class="alert-detail">${escapeHtml(item.detail)}</div>
          <div class="update-meta-line">
            <span>Por: <strong>${escapeHtml(item.actor || 'Sistema')}</strong></span>
            <span>${escapeHtml(formatDateTime(item.created_at))}</span>
          </div>
        </div>
      `
    )
    .join('');
}

function getDismissedTeamMessagesKey() {
  return `pservicios_dismissed_team_msgs_${state.user?.id || 'anon'}`;
}

function getDismissedTeamMessageIds() {
  try {
    const raw = window.localStorage.getItem(getDismissedTeamMessagesKey());
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

export function dismissTeamMessageLocally(id) {
  const current = new Set(getDismissedTeamMessageIds());
  current.add(String(id));
  try {
    window.localStorage.setItem(getDismissedTeamMessagesKey(), JSON.stringify([...current]));
  } catch {
    // ignorar si localStorage no está disponible
  }
  renderTeamMessagesBanner();
}

export function restoreTeamMessageLocally(id) {
  const current = new Set(getDismissedTeamMessageIds());
  current.delete(String(id));
  try {
    window.localStorage.setItem(getDismissedTeamMessagesKey(), JSON.stringify([...current]));
  } catch {
    // ignorar si localStorage no está disponible
  }
  renderTeamMessagesBanner();
}

export function renderTeamMessagesBanner() {
  const container = document.getElementById('team-announcements-bar');
  if (!container) return;

  const dismissed = new Set(getDismissedTeamMessageIds());
  const messages = (state.teamMessages || []).filter((m) => !dismissed.has(String(m.id)));
  if (messages.length === 0) {
    container.innerHTML = '';
    container.classList.add('hidden');
    return;
  }

  const admin = isAdmin();
  container.classList.remove('hidden');
  container.innerHTML = messages
    .map(
      (m) => `
        <article class="team-banner nivel-${escapeHtml(m.nivel || 'info')}">
          <div class="team-banner-body">
            <div class="team-banner-head">
              ${renderBadge(m.nivel || 'info')}
              <span class="team-banner-title">${escapeHtml(m.titulo || 'Mensaje para todo el equipo')}</span>
            </div>
            <p class="team-banner-text">${escapeHtml(m.mensaje)}</p>
            <div class="team-banner-meta">
              Publicado por <strong>${escapeHtml(m.autor_nombre)}</strong> · ${escapeHtml(formatDateTime(m.created_at))}
            </div>
          </div>
          <div class="row-actions">
            <button
              type="button"
              class="btn btn-ghost btn-xs"
              data-action="dismiss-team-message"
              data-id="${m.id}"
              title="Cerrar aviso (puedes volver a abrirlo desde la campanita)"
            >
              Cerrar &times;
            </button>
            ${
              admin
                ? `<button type="button" class="btn btn-danger btn-xs" data-action="delete-team-message" data-id="${m.id}" title="Eliminar comunicado para todos">Eliminar</button>`
                : ''
            }
          </div>
        </article>
      `
    )
    .join('');
}

export function renderTeamMessageDetailModal(message) {
  const bodyHtml = `
    <div class="detail-meta-grid">
      <div class="detail-meta-item">
        <span>Nivel</span>
        <strong>${renderBadge(message.nivel || 'info')}</strong>
      </div>
      <div class="detail-meta-item">
        <span>Publicado por</span>
        <strong>${escapeHtml(message.autor_nombre || 'Administrador')}</strong>
      </div>
      <div class="detail-meta-item">
        <span>Fecha y Hora</span>
        <strong>${escapeHtml(formatDateTime(message.created_at))}</strong>
      </div>
    </div>

    <h4 class="sub-section-title">Mensaje para todo el equipo</h4>
    <div class="detail-description">${escapeHtml(message.mensaje)}</div>

    <div class="form-actions">
      <button type="button" class="btn btn-secondary" data-close-modal>Cerrar ventana</button>
    </div>
  `;

  openModal({
    title: message.titulo || 'Comunicado para todo el equipo',
    subtitle: `Publicado por ${message.autor_nombre || 'Administrador'} · ${formatDateTime(message.created_at)}`,
    bodyHtml
  });
}

export function renderTeamMessagesModal() {
  const messages = state.teamMessages || [];
  const activeListHtml =
    messages.length > 0
      ? messages
          .map(
            (m) => `
              <div class="note-item">
                <div class="note-header">
                  <span>${renderBadge(m.nivel || 'info')} <strong>${escapeHtml(m.titulo || 'Comunicado general')}</strong></span>
                  <button type="button" class="btn btn-danger btn-xs" data-action="delete-team-message" data-id="${m.id}">
                    Eliminar
                  </button>
                </div>
                <div style="white-space: pre-wrap; margin-bottom: 6px;">${escapeHtml(m.mensaje)}</div>
                <span class="cell-sub">Por ${escapeHtml(m.autor_nombre)} · ${escapeHtml(formatDateTime(m.created_at))}</span>
              </div>
            `
          )
          .join('')
      : '<div class="empty-state">No hay comunicados activos en este momento.</div>';

  const bodyHtml = `
    <form id="team-message-form" class="form-stack">
      <div class="form-grid">
        <div class="field">
          <label for="tm-titulo">Título / Asunto (opcional)</label>
          <input id="tm-titulo" name="titulo" placeholder="Ej. Aviso importante para todos los turnos" />
        </div>
        <div class="field">
          <label for="tm-nivel">Nivel de aviso *</label>
          <select id="tm-nivel" name="nivel">
            <option value="info">Informativo</option>
            <option value="importante" selected>Importante</option>
            <option value="urgente">Urgente</option>
          </select>
        </div>
        <div class="field field-full">
          <label for="tm-mensaje">Mensaje para todo el equipo *</label>
          <textarea id="tm-mensaje" name="mensaje" required rows="4" placeholder="Este mensaje se mostrará en la parte superior de todas las pestañas para todos los usuarios..."></textarea>
        </div>
      </div>
      <div id="modal-form-error" class="form-error hidden"></div>
      <div class="form-actions">
        <button type="button" class="btn btn-secondary" data-close-modal>Cerrar</button>
        <button type="submit" class="btn btn-primary">Publicar mensaje al equipo</button>
      </div>
    </form>

    <hr class="profile-divider" style="margin: 18px 0 12px;" />
    <h4 class="sub-section-title">Mensajes Activos (${messages.length})</h4>
    <div class="notes-list">${activeListHtml}</div>
  `;

  openModal({
    title: 'Mensajes para Todo el Equipo',
    subtitle: 'Los mensajes publicados aquí son visibles para todos los usuarios en todas las pestañas.',
    bodyHtml,
    large: true
  });
}

export function openUpdatesDrawer() {
  document.getElementById('updates-drawer')?.classList.remove('hidden');
  markUpdatesAsSeen();
}

export function closeUpdatesDrawer() {
  document.getElementById('updates-drawer')?.classList.add('hidden');
}

export default {
  escapeHtml,
  showToast,
  showAuthScreen,
  showAppShell,
  renderSidebarUserProfile,
  setActiveView,
  renderNavCounters,
  populateRegistroFilterEquipos,
  populateFilterSelects,
  renderDashboard,
  renderRegistrosTable,
  renderSalasGrid,
  renderSalaDetailView,
  renderEquipoDetailView,
  renderEntregasTable,
  renderNotasImportantes,
  renderUsuariosTable,
  openModal,
  closeModal,
  openUpdatesDrawer,
  closeUpdatesDrawer,
  openMobileSidebar,
  closeMobileSidebar,
  renderUpdatesFeed,
  dismissTeamMessageLocally,
  restoreTeamMessageLocally,
  renderTeamMessagesBanner,
  renderTeamMessageDetailModal,
  renderTeamMessagesModal,
  renderProfileModal,
  renderUserFormModal,
  renderSalaFormModal,
  buildSpecEditorRowHtml,
  renderEquipoSpecsModal,
  renderEquipoFormModal,
  buildEquiposOptionsForSala,
  syncRegistroFormConditionals,
  renderRegistroFormModal,
  renderRegistroDetailModal,
  renderEntregaFormModal,
  renderEntregaDetailModal,
  renderNotaImportanteFormModal,
  renderNotaImportanteDetailModal,
  renderEquipoNotasModal
};
