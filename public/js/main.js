import api, { setUnauthorizedHandler } from './api.js';
import { state, isAdmin, resetState } from './state.js';
import ui from './ui.js';

function debounce(fn, delayMs = 260) {
  let timer = null;
  return (...args) => {
    window.clearTimeout(timer);
    timer = window.setTimeout(() => fn(...args), delayMs);
  };
}

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('No se pudo leer el archivo de imagen.'));
    reader.readAsDataURL(file);
  });
}

function collectSpecsFromContainer(container) {
  if (!container) return [];
  const rows = container.querySelectorAll('.spec-editor-row');
  const specs = [];
  rows.forEach((row) => {
    const nombre = row.querySelector('.spec-name-input')?.value?.trim() || '';
    const valor = row.querySelector('.spec-value-input')?.value?.trim() || '';
    if (nombre || valor) {
      specs.push({ nombre, valor });
    }
  });
  return specs;
}

async function loadCatalogs() {
  const [salasRes, equiposRes, filterOptsRes] = await Promise.all([
    api.getSalas(),
    api.getEquipos(),
    api.getRegistroFilters()
  ]);
  state.allSalas = salasRes.data || [];
  state.allEquipos = equiposRes.data || [];
  state.filterOptions = filterOptsRes.data || { operadores: [], empresas: [] };
  ui.populateFilterSelects();
}

async function loadDashboardData() {
  const summaryRes = await api.getSummary({ tarjeta: state.filters.statsTarjeta });
  state.summary = summaryRes.data;
  ui.renderNavCounters();
  ui.renderDashboard();
}

function updateFilterBadges() {
  const regCount = Object.values(state.filters.registros).filter(
    (v) => v !== undefined && v !== null && String(v).trim() !== ''
  ).length;
  const regBadge = document.getElementById('reg-filters-badge');
  if (regBadge) {
    regBadge.textContent = String(regCount);
    regBadge.classList.toggle('hidden', regCount === 0);
  }

  const entCount = Object.values(state.filters.entregas).filter(
    (v) => v !== undefined && v !== null && String(v).trim() !== ''
  ).length;
  const entBadge = document.getElementById('ent-filters-badge');
  if (entBadge) {
    entBadge.textContent = String(entCount);
    entBadge.classList.toggle('hidden', entCount === 0);
  }
}

async function loadRegistros() {
  updateFilterBadges();
  const res = await api.getRegistros(state.filters.registros);
  state.registros = res.data || [];
  ui.renderRegistrosTable();
}

async function loadSalas() {
  const res = await api.getSalas(state.filters.salas);
  state.salas = res.data || [];
  ui.renderSalasGrid();
}

async function loadEntregas() {
  updateFilterBadges();
  const res = await api.getEntregas(state.filters.entregas);
  state.entregas = res.data || [];
  ui.renderEntregasTable();
}

async function loadNotasImportantes() {
  const res = await api.getNotasImportantes({
    favoritos: state.filters.notasImportantes.favoritos ? 'true' : '',
    search: state.filters.notasImportantes.search,
    sort: state.filters.notasImportantes.sort || 'updated'
  });
  state.notasImportantes = res.data || [];
  ui.renderNotasImportantes();
}

function findEquipoMetaById(equipoId) {
  const idStr = String(equipoId);
  if (state.selectedEquipo && String(state.selectedEquipo.id) === idStr) {
    return state.selectedEquipo;
  }
  const fromSala = (state.selectedSala?.equipos || []).find((e) => String(e.id) === idStr);
  if (fromSala) return fromSala;
  return (state.allEquipos || []).find((e) => String(e.id) === idStr) || null;
}

async function syncEquipoNotasCountInViews(equipoId) {
  const idStr = String(equipoId);
  const allRes = await api.getNotasImportantes({ equipo_id: equipoId });
  const total = (allRes.data || []).length;

  const eqInAll = (state.allEquipos || []).find((e) => String(e.id) === idStr);
  if (eqInAll) eqInAll.total_notas_equipo = total;

  if (state.selectedSala && Array.isArray(state.selectedSala.equipos)) {
    const eqInSala = state.selectedSala.equipos.find((e) => String(e.id) === idStr);
    if (eqInSala) {
      eqInSala.total_notas_equipo = total;
      if (state.activeView === 'sala-detail') {
        ui.renderSalaDetailView(state.selectedSala);
      }
    }
  }

  if (state.selectedEquipo && String(state.selectedEquipo.id) === idStr) {
    state.selectedEquipo.total_notas_equipo = total;
    if (state.activeView === 'equipo-detail') {
      ui.renderEquipoDetailView(state.selectedEquipo);
    }
  }
}

async function loadEquipoNotas(equipoId, { renderListModal = true, tbodyOnly = false } = {}) {
  let equipo = findEquipoMetaById(equipoId);
  if (!equipo) {
    const eqRes = await api.getEquipo(equipoId);
    equipo = eqRes.data;
  }
  state.equipoNotas.equipo = equipo;
  const res = await api.getNotasImportantes({
    equipo_id: equipo.id,
    favoritos: state.equipoNotas.filters.favoritos ? 'true' : '',
    search: state.equipoNotas.filters.search || '',
    sort: state.equipoNotas.filters.sort || 'updated'
  });
  state.equipoNotas.items = res.data || [];
  if (renderListModal) {
    state.selectedNotaImportante = null;
    ui.renderEquipoNotasModal({ tbodyOnly });
  }
  return state.equipoNotas.items;
}

async function openEquipoNotasModal(equipoId, { resetFilters = true } = {}) {
  if (resetFilters) {
    state.equipoNotas.filters = { favoritos: false, search: '', sort: 'updated' };
    state.equipoNotas.showNewForm = false;
  }
  try {
    await loadEquipoNotas(equipoId, { renderListModal: true });
  } catch (error) {
    ui.showToast(error.message, 'error');
  }
}

async function loadUpdates() {
  const res = await api.getUpdates(30);
  state.updates = res.data || [];
  ui.renderUpdatesFeed();
}

async function loadTeamMessages() {
  const res = await api.getTeamMessages();
  state.teamMessages = res.data || [];
  ui.renderTeamMessagesBanner();
}

async function openEntregaDetail(id) {
  try {
    const res = await api.getEntrega(id);
    ui.renderEntregaDetailModal(res.data);
  } catch (error) {
    ui.showToast(error.message, 'error');
  }
}

async function loadUsuarios() {
  if (!isAdmin()) return;
  const res = await api.getUsers(state.filters.usuarios);
  state.usuarios = res.data || [];
  ui.renderUsuariosTable();
  ui.renderNavCounters();
}

async function openSalaDetail(salaId) {
  try {
    if (String(state.selectedSala?.id || '') !== String(salaId)) {
      state.filters.salaRegistrosTarjeta = '';
      state.filters.salaRegistrosPrioridad = '';
    }
    const res = await api.getSala(salaId);
    const sala = res.data;
    ui.setActiveView('sala-detail', {
      title: `${sala.codigo} — ${sala.nombre}`,
      subtitle: 'Equipos instalados en esta sala y registros operativos asociados'
    });
    ui.renderSalaDetailView(sala);
  } catch (error) {
    ui.showToast(error.message, 'error');
  }
}

async function openEquipoDetail(equipoId) {
  try {
    if (String(state.selectedEquipo?.id || '') !== String(equipoId)) {
      state.filters.equipoRegistrosTarjeta = '';
      state.filters.equipoRegistrosPrioridad = '';
    }
    const res = await api.getEquipo(equipoId);
    const equipo = res.data;
    ui.setActiveView('equipo-detail', {
      title: `${equipo.codigo} — ${equipo.nombre}`,
      subtitle: `Sala ${equipo.sala_codigo} (${equipo.sala_nombre}) · Ficha técnica y registros`
    });
    ui.renderEquipoDetailView(equipo);
  } catch (error) {
    ui.showToast(error.message, 'error');
  }
}

async function refreshActiveDetailIfNeeded() {
  if (state.activeView === 'sala-detail' && state.selectedSala?.id) {
    await openSalaDetail(state.selectedSala.id);
  } else if (state.activeView === 'equipo-detail' && state.selectedEquipo?.id) {
    await openEquipoDetail(state.selectedEquipo.id);
  }
}

async function refreshAll() {
  const tasks = [
    loadCatalogs(),
    loadDashboardData(),
    loadRegistros(),
    loadSalas(),
    loadEntregas(),
    loadNotasImportantes(),
    loadTeamMessages(),
    loadUpdates()
  ];
  if (isAdmin()) {
    tasks.push(loadUsuarios());
  }
  await Promise.all(tasks);
  await refreshActiveDetailIfNeeded();
}

async function openRegistroDetail(id) {
  try {
    const res = await api.getRegistro(id);
    ui.renderRegistroDetailModal(res.data);
  } catch (error) {
    ui.showToast(error.message, 'error');
  }
}

async function handleLoginSubmit(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const errorBox = document.getElementById('login-error');
  const submitBtn = document.getElementById('login-submit-btn');

  errorBox.classList.add('hidden');
  submitBtn.disabled = true;

  const formData = new FormData(form);
  const username = String(formData.get('username') || '').trim();
  const password = String(formData.get('password') || '');

  try {
    const res = await api.login({ username, password });
    state.user = res.user;
    form.reset();
    ui.showAppShell();
    ui.setActiveView('dashboard');
    await refreshAll();
    ui.showToast(`Bienvenido, ${state.user.full_name}.`, 'success');
  } catch (error) {
    errorBox.textContent = error.message || 'No se pudo iniciar sesión.';
    errorBox.classList.remove('hidden');
  } finally {
    submitBtn.disabled = false;
  }
}

async function handleLogout() {
  try {
    await api.logout();
  } catch {
    // Continuar con limpieza local aunque el servidor ya haya invalidado sesión
  }
  resetState();
  ui.showAuthScreen();
  ui.showToast('Sesión cerrada correctamente.', 'info');
}

async function handleModalFormSubmit(event) {
  const form = event.target;
  if (!(form instanceof HTMLFormElement)) return;

  if (form.id === 'profile-form') {
    event.preventDefault();
    const errorEl = document.getElementById('modal-form-error');
    errorEl.classList.add('hidden');

    const fd = new FormData(form);
    const email = String(fd.get('email') || '').trim();
    const current_password = String(fd.get('current_password') || '');
    const new_password = String(fd.get('new_password') || '');
    const confirm_password = String(fd.get('confirm_password') || '');

    if (new_password && new_password !== confirm_password) {
      errorEl.textContent = 'La confirmación de la nueva contraseña no coincide.';
      errorEl.classList.remove('hidden');
      return;
    }

    try {
      const res = await api.updateProfile({
        email,
        ...(new_password ? { current_password, new_password, confirm_password } : {})
      });
      state.user = res.user;
      ui.renderSidebarUserProfile();
      ui.closeModal();
      ui.showToast(res.message || 'Perfil actualizado correctamente.', 'success');
      if (isAdmin()) {
        await loadUsuarios();
      }
    } catch (error) {
      errorEl.textContent = error.message;
      errorEl.classList.remove('hidden');
    }
    return;
  }

  if (form.id === 'user-form') {
    event.preventDefault();
    const errorEl = document.getElementById('modal-form-error');
    errorEl.classList.add('hidden');

    const fd = new FormData(form);
    const password = String(fd.get('password') || '');
    const payload = {
      username: fd.get('username'),
      full_name: fd.get('full_name'),
      email: fd.get('email') || null,
      role: fd.get('role'),
      is_active: fd.get('is_active') === 'true',
      ...(password ? { password } : {})
    };

    try {
      const id = form.dataset.id;
      if (id) {
        await api.updateUser(id, payload);
        ui.showToast('Usuario actualizado correctamente.', 'success');
      } else {
        await api.createUser(payload);
        ui.showToast('Usuario creado correctamente.', 'success');
      }
      ui.closeModal();
      await Promise.all([loadUsuarios(), loadCatalogs()]);
    } catch (error) {
      errorEl.textContent = error.message;
      errorEl.classList.remove('hidden');
    }
    return;
  }

  if (form.id === 'sala-form') {
    event.preventDefault();
    const errorEl = document.getElementById('modal-form-error');
    errorEl.classList.add('hidden');

    const fd = new FormData(form);
    const payload = {
      codigo: fd.get('codigo'),
      nombre: fd.get('nombre'),
      ubicacion: fd.get('ubicacion'),
      planta: fd.get('planta'),
      responsable: fd.get('responsable'),
      estado: fd.get('estado'),
      capacidad_equipos: Number(fd.get('capacidad_equipos') || 0),
      descripcion: fd.get('descripcion')
    };

    try {
      const id = form.dataset.id;
      if (id) {
        await api.updateSala(id, payload);
        ui.showToast('Sala actualizada correctamente.', 'success');
      } else {
        await api.createSala(payload);
        ui.showToast('Sala creada correctamente.', 'success');
      }
      ui.closeModal();
      await refreshAll();
    } catch (error) {
      errorEl.textContent = error.message;
      errorEl.classList.remove('hidden');
    }
    return;
  }

  if (form.id === 'equipo-specs-form') {
    event.preventDefault();
    const errorEl = document.getElementById('modal-form-error');
    errorEl.classList.add('hidden');
    const id = form.dataset.id;
    const container = document.getElementById('specs-rows-container');
    const caracteristicas = collectSpecsFromContainer(container);

    try {
      await api.updateEquipoCaracteristicas(id, caracteristicas);
      ui.closeModal();
      ui.showToast('Características técnicas actualizadas.', 'success');
      await refreshAll();
    } catch (error) {
      errorEl.textContent = error.message;
      errorEl.classList.remove('hidden');
    }
    return;
  }

  if (form.id === 'equipo-form') {
    event.preventDefault();
    const errorEl = document.getElementById('modal-form-error');
    errorEl.classList.add('hidden');

    const fd = new FormData(form);
    const fotoInput = document.getElementById('eq-foto-file');
    const fotoFile = fotoInput?.files?.[0] || null;

    let fotoDataUrl = null;
    if (fotoFile) {
      if (fotoFile.size > 5 * 1024 * 1024) {
        errorEl.textContent = 'La imagen supera el máximo permitido (5 MB).';
        errorEl.classList.remove('hidden');
        return;
      }
      try {
        fotoDataUrl = await readFileAsDataUrl(fotoFile);
      } catch (err) {
        errorEl.textContent = err.message;
        errorEl.classList.remove('hidden');
        return;
      }
    }

    const caracteristicas = collectSpecsFromContainer(
      document.getElementById('specs-rows-container')
    );

    const payload = {
      codigo: fd.get('codigo'),
      nombre: fd.get('nombre'),
      tipo: fd.get('tipo'),
      marca: fd.get('marca'),
      modelo: fd.get('modelo'),
      numero_serie: fd.get('numero_serie'),
      sala_id: Number(fd.get('sala_id')),
      criticidad: fd.get('criticidad'),
      estado: fd.get('estado'),
      caracteristicas,
      observaciones: fd.get('observaciones'),
      ...(fotoDataUrl ? { foto_data_url: fotoDataUrl } : {})
    };

    try {
      const id = form.dataset.id;
      if (id) {
        await api.updateEquipo(id, payload);
        ui.showToast('Equipo actualizado correctamente.', 'success');
      } else {
        await api.createEquipo(payload);
        ui.showToast('Equipo creado correctamente.', 'success');
      }
      ui.closeModal();
      await refreshAll();
    } catch (error) {
      errorEl.textContent = error.message;
      errorEl.classList.remove('hidden');
    }
    return;
  }

  if (form.id === 'registro-form') {
    event.preventDefault();
    const errorEl = document.getElementById('modal-form-error');
    errorEl.classList.add('hidden');

    const fd = new FormData(form);
    const equipoRaw = fd.get('equipo_id');
    const tieneAviso = fd.get('tiene_aviso') === 'si';
    const tieneTarjeta = fd.get('tiene_tarjeta') === 'si';

    const payload = {
      sala_id: Number(fd.get('sala_id')),
      equipo_id: equipoRaw ? Number(equipoRaw) : null,
      numero_aviso: tieneAviso ? String(fd.get('numero_aviso') || '').trim() || null : null,
      numero_tarjeta: tieneTarjeta ? String(fd.get('numero_tarjeta') || '').trim() || null : null,
      tarjeta_color: tieneTarjeta ? String(fd.get('tarjeta_color') || 'azul') : null,
      empresa_ejecutora: fd.get('empresa_ejecutora') || null,
      prioridad: String(fd.get('prioridad') || '2'),
      estado: fd.get('estado'),
      titulo: fd.get('titulo'),
      descripcion: fd.get('descripcion'),
      comentario_estado: fd.get('comentario_estado') || null
    };

    try {
      const id = form.dataset.id;
      if (id) {
        await api.updateRegistro(id, payload);
        ui.showToast('Registro actualizado correctamente.', 'success');
      } else {
        const res = await api.createRegistro(payload);
        ui.showToast(`Registro ${res.data.codigo} creado correctamente.`, 'success');
      }
      ui.closeModal();
      await refreshAll();
    } catch (error) {
      errorEl.textContent = error.message;
      errorEl.classList.remove('hidden');
    }
    return;
  }

  if (form.id === 'change-empresa-form') {
    event.preventDefault();
    const id = form.dataset.id;
    const fd = new FormData(form);
    try {
      const res = await api.changeRegistroEmpresa(id, {
        empresa_ejecutora: fd.get('empresa_ejecutora')
      });
      ui.renderRegistroDetailModal(res.data);
      await refreshAll();
      ui.showToast('Empresa actualizada y registrada en notas.', 'success');
    } catch (error) {
      ui.showToast(error.message, 'error');
    }
    return;
  }

  if (form.id === 'change-status-form') {
    event.preventDefault();
    const id = form.dataset.id;
    const fd = new FormData(form);
    try {
      const res = await api.changeRegistroStatus(id, {
        estado: fd.get('estado'),
        comentario: fd.get('comentario')
      });
      ui.renderRegistroDetailModal(res.data);
      await refreshAll();
      ui.showToast('Estado actualizado correctamente.', 'success');
    } catch (error) {
      ui.showToast(error.message, 'error');
    }
    return;
  }

  if (form.id === 'add-note-form') {
    event.preventDefault();
    const id = form.dataset.id;
    const fd = new FormData(form);
    try {
      await api.addRegistroNote(id, { contenido: fd.get('contenido') });
      await openRegistroDetail(id);
      await refreshAll();
      ui.showToast('Nota operativa agregada.', 'success');
    } catch (error) {
      ui.showToast(error.message, 'error');
    }
    return;
  }

  if (form.id === 'entrega-form') {
    event.preventDefault();
    const errorEl = document.getElementById('modal-form-error');
    errorEl.classList.add('hidden');
    const fd = new FormData(form);
    const payload = {
      turno: fd.get('turno'),
      asunto: fd.get('asunto') || null,
      mensaje: fd.get('mensaje')
    };

    try {
      await api.createEntrega(payload);
      ui.closeModal();
      await Promise.all([loadEntregas(), loadUpdates()]);
      ui.showToast('Entrega de turno registrada correctamente.', 'success');
    } catch (error) {
      errorEl.textContent = error.message;
      errorEl.classList.remove('hidden');
    }
    return;
  }

  if (form.id === 'entrega-status-form') {
    event.preventDefault();
    const id = form.dataset.id;
    const fd = new FormData(form);
    try {
      const res = await api.updateEntregaEstado(id, { estado: fd.get('estado') });
      ui.renderEntregaDetailModal(res.data);
      await Promise.all([loadEntregas(), loadUpdates()]);
      ui.showToast('Estado de entrega actualizado.', 'success');
    } catch (error) {
      ui.showToast(error.message, 'error');
    }
    return;
  }

  if (form.id === 'entrega-note-form') {
    event.preventDefault();
    const id = form.dataset.id;
    const fd = new FormData(form);
    try {
      await api.addEntregaNote(id, { contenido: fd.get('contenido') });
      await openEntregaDetail(id);
      await Promise.all([loadEntregas(), loadUpdates()]);
      ui.showToast('Nota agregada a la entrega de turno.', 'success');
    } catch (error) {
      ui.showToast(error.message, 'error');
    }
    return;
  }

  if (form.id === 'nota-equipo-form') {
    event.preventDefault();
    const errorEl = document.getElementById('modal-form-error');
    if (errorEl) errorEl.classList.add('hidden');
    const equipoId = form.dataset.equipoId || state.equipoNotas.equipo?.id;
    const fd = new FormData(form);
    try {
      await api.createNotaImportante({
        equipo_id: Number(equipoId),
        titulo: fd.get('titulo') || null,
        contenido: fd.get('contenido')
      });
      state.equipoNotas.showNewForm = false;
      await Promise.all([
        loadEquipoNotas(equipoId, { renderListModal: true }),
        syncEquipoNotasCountInViews(equipoId),
        loadUpdates()
      ]);
      ui.showToast('Nota agregada al equipo.', 'success');
    } catch (error) {
      if (errorEl) {
        errorEl.textContent = error.message;
        errorEl.classList.remove('hidden');
      } else {
        ui.showToast(error.message, 'error');
      }
    }
    return;
  }

  if (form.id === 'nota-importante-form') {
    event.preventDefault();
    const errorEl = document.getElementById('modal-form-error');
    errorEl.classList.add('hidden');
    const fd = new FormData(form);

    try {
      await api.createNotaImportante({
        titulo: fd.get('titulo') || null,
        contenido: fd.get('contenido')
      });
      ui.closeModal();
      await Promise.all([loadNotasImportantes(), loadUpdates()]);
      ui.showToast('Nota importante publicada.', 'success');
    } catch (error) {
      errorEl.textContent = error.message;
      errorEl.classList.remove('hidden');
    }
    return;
  }

  if (form.id === 'team-message-form') {
    event.preventDefault();
    const errorEl = document.getElementById('modal-form-error');
    errorEl.classList.add('hidden');
    const fd = new FormData(form);

    try {
      await api.createTeamMessage({
        titulo: fd.get('titulo') || null,
        nivel: fd.get('nivel') || 'importante',
        mensaje: fd.get('mensaje')
      });
      await Promise.all([loadTeamMessages(), loadUpdates()]);
      ui.renderTeamMessagesModal();
      ui.showToast('Mensaje publicado para todo el equipo.', 'success');
    } catch (error) {
      errorEl.textContent = error.message;
      errorEl.classList.remove('hidden');
    }
  }
}

async function handleActionClick(target) {
  const action = target.dataset.action;
  const id = target.dataset.id;
  const label = target.dataset.label || id;

  if (action === 'open-equipo-notas') {
    await openEquipoNotasModal(id, { resetFilters: true });
    return;
  }

  if (action === 'back-to-equipo-notas') {
    await openEquipoNotasModal(id, { resetFilters: false });
    return;
  }

  if (action === 'toggle-new-equipo-nota') {
    state.equipoNotas.showNewForm = !state.equipoNotas.showNewForm;
    ui.renderEquipoNotasModal();
    if (state.equipoNotas.showNewForm) {
      document.getElementById('nota-eq-titulo')?.focus();
    }
    return;
  }

  if (action === 'view-nota-imp') {
    const found =
      (state.equipoNotas.equipo
        ? (state.equipoNotas.items || []).find((n) => String(n.id) === String(id))
        : null) || (state.notasImportantes || []).find((n) => String(n.id) === String(id));
    if (found) {
      ui.renderNotaImportanteDetailModal(found);
    } else {
      ui.showToast('No se encontró la nota seleccionada.', 'error');
    }
    return;
  }

  if (action === 'toggle-nota-fav') {
    try {
      const res = await api.toggleFavoritoNotaImportante(id);
      const activeEquipoId = state.equipoNotas.equipo?.id || state.selectedNotaImportante?.equipo_id || null;
      const isDetailOpen = Boolean(
        state.selectedNotaImportante && String(state.selectedNotaImportante.id) === String(id)
      );

      if (activeEquipoId) {
        await loadEquipoNotas(activeEquipoId, { renderListModal: !isDetailOpen });
      } else {
        await loadNotasImportantes();
      }

      if (isDetailOpen) {
        const pool = activeEquipoId ? state.equipoNotas.items : state.notasImportantes;
        const updated = (pool || []).find((n) => String(n.id) === String(id));
        if (updated) {
          ui.renderNotaImportanteDetailModal(updated);
        } else {
          ui.renderNotaImportanteDetailModal({
            ...state.selectedNotaImportante,
            is_favorite: res.data.is_favorite,
            total_favoritos: Math.max(
              0,
              Number(state.selectedNotaImportante.total_favoritos || 0) + (res.data.is_favorite ? 1 : -1)
            )
          });
        }
      }
      ui.showToast(
        res.data.is_favorite ? 'Agregada a tus favoritos.' : 'Quitada de tus favoritos.',
        'info'
      );
    } catch (error) {
      ui.showToast(error.message, 'error');
    }
    return;
  }

  if (action === 'close-nota-imp' || action === 'reopen-nota-imp') {
    const nuevoEstado = action === 'close-nota-imp' ? 'cerrada' : 'abierta';
    try {
      await api.updateEstadoNotaImportante(id, { estado: nuevoEstado });
      const activeEquipoId = state.equipoNotas.equipo?.id || state.selectedNotaImportante?.equipo_id || null;
      const isDetailOpen = Boolean(
        state.selectedNotaImportante && String(state.selectedNotaImportante.id) === String(id)
      );

      if (activeEquipoId) {
        await Promise.all([
          loadEquipoNotas(activeEquipoId, { renderListModal: !isDetailOpen }),
          loadUpdates()
        ]);
      } else {
        await Promise.all([loadNotasImportantes(), loadUpdates()]);
      }

      if (isDetailOpen) {
        const pool = activeEquipoId ? state.equipoNotas.items : state.notasImportantes;
        const updated = (pool || []).find((n) => String(n.id) === String(id));
        if (updated) {
          ui.renderNotaImportanteDetailModal(updated);
        }
      }
      ui.showToast(
        nuevoEstado === 'cerrada'
          ? 'Nota marcada como cerrada con tu registro.'
          : 'Nota reabierta correctamente.',
        'success'
      );
    } catch (error) {
      ui.showToast(error.message, 'error');
    }
    return;
  }

  if (action === 'delete-nota-imp') {
    if (!window.confirm('¿Eliminar esta nota y su conversación?')) return;
    try {
      const activeEquipoId = state.equipoNotas.equipo?.id || state.selectedNotaImportante?.equipo_id || null;
      await api.deleteNotaImportante(id);
      if (activeEquipoId) {
        await Promise.all([
          loadEquipoNotas(activeEquipoId, { renderListModal: true }),
          syncEquipoNotasCountInViews(activeEquipoId),
          loadUpdates()
        ]);
      } else {
        if (state.selectedNotaImportante && String(state.selectedNotaImportante.id) === String(id)) {
          ui.closeModal();
        }
        await Promise.all([loadNotasImportantes(), loadUpdates()]);
      }
      ui.showToast('Nota eliminada.', 'info');
    } catch (error) {
      ui.showToast(error.message, 'error');
    }
    return;
  }

  if (action === 'dismiss-team-message') {
    ui.dismissTeamMessageLocally(id);
    ui.showToast('Mensaje cerrado. Puedes volver a verlo desde la campanita.', 'info');
    return;
  }

  if (action === 'delete-team-message') {
    if (!window.confirm('¿Quitar este mensaje para todo el equipo?')) return;
    try {
      await api.deleteTeamMessage(id);
      await Promise.all([loadTeamMessages(), loadUpdates()]);
      if (document.getElementById('team-message-form')) {
        ui.renderTeamMessagesModal();
      }
      ui.showToast('Mensaje eliminado.', 'info');
    } catch (error) {
      ui.showToast(error.message, 'error');
    }
    return;
  }

  if (action === 'toggle-empresa-editor') {
    const form = document.getElementById('change-empresa-form');
    if (form) {
      form.classList.toggle('hidden');
      if (!form.classList.contains('hidden')) {
        document.getElementById('detail-empresa-input')?.focus();
      }
    }
    return;
  }

  if (action === 'open-profile') {
    ui.renderProfileModal();
    return;
  }

  if (action === 'delete-profile-avatar') {
    if (!window.confirm('¿Quitar tu fotografía de perfil?')) return;
    try {
      const res = await api.deleteProfileAvatar();
      state.user = res.user;
      ui.renderSidebarUserProfile();
      ui.renderProfileModal();
      ui.showToast('Foto de perfil eliminada.', 'info');
    } catch (error) {
      ui.showToast(error.message, 'error');
    }
    return;
  }

  if (action === 'open-sala') {
    await openSalaDetail(id);
    return;
  }

  if (action === 'back-to-salas') {
    state.selectedSala = null;
    state.selectedEquipo = null;
    ui.setActiveView('salas');
    await loadSalas();
    return;
  }

  if (action === 'open-equipo') {
    await openEquipoDetail(id);
    return;
  }

  if (action === 'new-equipo-in-sala') {
    ui.renderEquipoFormModal(null, target.dataset.salaId);
    return;
  }

  if (action === 'new-registro-context') {
    ui.renderRegistroFormModal(null, {
      salaId: target.dataset.salaId || null,
      equipoId: target.dataset.equipoId || null
    });
    return;
  }

  if (action === 'add-spec-row') {
    const container = document.getElementById('specs-rows-container');
    if (container) {
      container.insertAdjacentHTML('beforeend', ui.buildSpecEditorRowHtml('', ''));
    }
    return;
  }

  if (action === 'remove-spec-row') {
    target.closest('.spec-editor-row')?.remove();
    return;
  }

  if (action === 'edit-equipo-specs') {
    try {
      const res = await api.getEquipo(id);
      ui.renderEquipoSpecsModal(res.data);
    } catch (error) {
      ui.showToast(error.message, 'error');
    }
    return;
  }

  if (action === 'delete-equipo-foto') {
    if (!window.confirm('¿Quitar la fotografía actual del equipo?')) return;
    try {
      await api.deleteEquipoFoto(id);
      ui.showToast('Fotografía eliminada.', 'info');
      await refreshAll();
    } catch (error) {
      ui.showToast(error.message, 'error');
    }
    return;
  }

  if (action === 'view-registro') {
    await openRegistroDetail(id);
    return;
  }

  if (action === 'view-entrega') {
    await openEntregaDetail(id);
    return;
  }

  if (action === 'delete-entrega') {
    if (!window.confirm('¿Eliminar esta entrega de turno?')) return;
    try {
      await api.deleteEntrega(id);
      ui.showToast('Entrega de turno eliminada.', 'success');
      await Promise.all([loadEntregas(), loadUpdates()]);
    } catch (error) {
      ui.showToast(error.message, 'error');
    }
    return;
  }

  if (action === 'edit-registro') {
    try {
      const res = await api.getRegistro(id);
      ui.renderRegistroFormModal(res.data);
    } catch (error) {
      ui.showToast(error.message, 'error');
    }
    return;
  }

  if (action === 'delete-registro') {
    if (!window.confirm(`¿Eliminar definitivamente el registro ${label}?`)) return;
    try {
      await api.deleteRegistro(id);
      ui.showToast(`Registro ${label} eliminado.`, 'success');
      await refreshAll();
    } catch (error) {
      ui.showToast(error.message, 'error');
    }
    return;
  }

  if (action === 'edit-user') {
    const user = state.usuarios.find((u) => String(u.id) === String(id));
    if (user) ui.renderUserFormModal(user);
    return;
  }

  if (action === 'delete-user') {
    if (!window.confirm(`¿Eliminar el usuario "${label}"?`)) return;
    try {
      await api.deleteUser(id);
      ui.showToast(`Usuario "${label}" eliminado.`, 'success');
      await Promise.all([loadUsuarios(), loadCatalogs()]);
    } catch (error) {
      ui.showToast(error.message, 'error');
    }
    return;
  }

  if (action === 'edit-equipo') {
    try {
      const res = await api.getEquipo(id);
      ui.renderEquipoFormModal(res.data);
    } catch (error) {
      ui.showToast(error.message, 'error');
    }
    return;
  }

  if (action === 'delete-equipo') {
    if (!window.confirm(`¿Eliminar el equipo ${label}?`)) return;
    const parentSalaId = state.selectedEquipo?.sala_id || state.selectedSala?.id || null;
    try {
      await api.deleteEquipo(id);
      ui.showToast(`Equipo ${label} eliminado.`, 'success');
      if (state.activeView === 'equipo-detail') {
        state.selectedEquipo = null;
        if (parentSalaId) {
          await openSalaDetail(parentSalaId);
        } else {
          ui.setActiveView('salas');
        }
      }
      await refreshAll();
    } catch (error) {
      ui.showToast(error.message, 'error');
    }
    return;
  }

  if (action === 'edit-sala') {
    const sala =
      state.allSalas.find((s) => String(s.id) === String(id)) || state.selectedSala;
    if (sala) ui.renderSalaFormModal(sala);
    return;
  }

  if (action === 'delete-sala') {
    if (!window.confirm(`¿Eliminar la sala ${label}?`)) return;
    try {
      await api.deleteSala(id);
      ui.showToast(`Sala ${label} eliminada.`, 'success');
      if (state.activeView === 'sala-detail') {
        state.selectedSala = null;
        ui.setActiveView('salas');
      }
      await refreshAll();
    } catch (error) {
      ui.showToast(error.message, 'error');
    }
  }
}

function bindEvents() {
  // Login
  document.getElementById('login-form').addEventListener('submit', handleLoginSubmit);

  document.querySelectorAll('[data-demo-user]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const user = btn.dataset.demoUser;
      document.getElementById('login-username').value = user;
      document.getElementById('login-password').value =
        user === 'admin' ? 'Admin1234!' : 'Oper1234!';
    });
  });

  // Logout & Mobile menu
  document.getElementById('logout-btn').addEventListener('click', handleLogout);
  document.getElementById('mobile-menu-btn').addEventListener('click', () => {
    const isOpen = document.getElementById('sidebar').classList.contains('open');
    if (isOpen) {
      ui.closeMobileSidebar();
    } else {
      ui.openMobileSidebar();
    }
  });

  // Navegación
  document.querySelectorAll('.nav-item').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const view = btn.dataset.view;
      ui.setActiveView(view);
      try {
        if (view === 'dashboard') {
          await Promise.all([loadDashboardData(), loadRegistros()]);
        }
        if (view === 'salas') await loadSalas();
        if (view === 'entregas') {
          await Promise.all([loadEntregas(), loadNotasImportantes()]);
        }
        if (view === 'usuarios') await loadUsuarios();
      } catch (error) {
        ui.showToast(error.message, 'error');
      }
    });
  });

  // Topbar actions
  document.getElementById('refresh-btn').addEventListener('click', async () => {
    try {
      await refreshAll();
      ui.showToast('Datos actualizados.', 'info');
    } catch (error) {
      ui.showToast(error.message, 'error');
    }
  });

  // Campanita de actualizaciones recientes
  document.getElementById('updates-bell-btn').addEventListener('click', async () => {
    try {
      await loadUpdates();
    } catch {
      // abrir con la lista actual aunque falle refresco
    }
    ui.openUpdatesDrawer();
  });

  // Botón superior de mensaje al equipo (solo administrador, visible en todas las pestañas)
  document.getElementById('btn-team-message').addEventListener('click', () => {
    ui.renderTeamMessagesModal();
  });

  // Botón nueva entrega de turno y nueva nota importante
  document.getElementById('btn-new-entrega').addEventListener('click', () => {
    ui.renderEntregaFormModal();
  });

  document.getElementById('btn-new-nota-importante').addEventListener('click', () => {
    ui.renderNotaImportanteFormModal();
  });

  // Filtros de Notas Importantes (Todas / Favoritos + búsqueda)
  document.getElementById('notas-imp-fav-filter').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-notas-fav]');
    if (!btn) return;
    state.filters.notasImportantes.favoritos = btn.dataset.notasFav === 'true';
    loadNotasImportantes().catch((err) => ui.showToast(err.message, 'error'));
  });

  const debouncedNotasImp = debounce(() =>
    loadNotasImportantes().catch((err) => ui.showToast(err.message, 'error'))
  );
  document.getElementById('filter-notas-imp-search').addEventListener('input', (e) => {
    state.filters.notasImportantes.search = e.target.value;
    debouncedNotasImp();
  });

  document.getElementById('filter-notas-imp-sort')?.addEventListener('change', (e) => {
    state.filters.notasImportantes.sort = e.target.value || 'updated';
    loadNotasImportantes().catch((err) => ui.showToast(err.message, 'error'));
  });

  // Envío de respuestas en hilo dentro de Notas Importantes y Notas de Equipo
  document.addEventListener('submit', async (event) => {
    const replyForm = event.target.closest('form[data-nota-reply-id]');
    if (!replyForm) return;
    event.preventDefault();
    const notaId = replyForm.dataset.notaReplyId;
    const input = replyForm.querySelector('textarea[name="contenido"], input[name="contenido"]');
    const contenido = input?.value?.trim() || '';
    if (!contenido) return;
    try {
      await api.addRespuestaNotaImportante(notaId, { contenido });
      const activeEquipoId = state.equipoNotas.equipo?.id || state.selectedNotaImportante?.equipo_id || null;
      if (activeEquipoId) {
        await Promise.all([
          loadEquipoNotas(activeEquipoId, { renderListModal: false }),
          loadUpdates()
        ]);
      } else {
        await Promise.all([loadNotasImportantes(), loadUpdates()]);
      }
      if (state.selectedNotaImportante && String(state.selectedNotaImportante.id) === String(notaId)) {
        const pool = activeEquipoId ? state.equipoNotas.items : state.notasImportantes;
        const updated = (pool || []).find((n) => String(n.id) === String(notaId));
        if (updated) {
          ui.renderNotaImportanteDetailModal(updated);
        }
      }
      ui.showToast('Respuesta agregada a la conversación.', 'success');
    } catch (error) {
      ui.showToast(error.message, 'error');
    }
  });

  // Botones de creación y sync
  document.getElementById('btn-new-registro').addEventListener('click', () => {
    const defaults =
      state.activeView === 'equipo-detail' && state.selectedEquipo
        ? { salaId: state.selectedEquipo.sala_id, equipoId: state.selectedEquipo.id }
        : state.activeView === 'sala-detail' && state.selectedSala
          ? { salaId: state.selectedSala.id }
          : {};
    ui.renderRegistroFormModal(null, defaults);
  });
  document.getElementById('btn-new-sala').addEventListener('click', () => {
    ui.renderSalaFormModal(null);
  });
  document.getElementById('btn-new-user').addEventListener('click', () => {
    ui.renderUserFormModal(null);
  });

  document.getElementById('btn-sync-sheets').addEventListener('click', async (event) => {
    const btn = event.currentTarget;
    btn.disabled = true;
    try {
      const res = await api.syncSheets();
      ui.showToast(res.message || 'Sincronización completada.', 'success');
    } catch (error) {
      ui.showToast(error.message, 'error');
    } finally {
      btn.disabled = false;
    }
  });

  // Filtro de estadísticas del Panel Operativo por Tarjeta MA
  document.getElementById('stats-tarjeta-filter').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-stats-tarjeta]');
    if (!btn) return;
    state.filters.statsTarjeta = btn.dataset.statsTarjeta || '';
    loadDashboardData().catch((err) => ui.showToast(err.message, 'error'));
  });

  // Toggle mostrar/ocultar filtros de Registros
  document.getElementById('btn-toggle-reg-filters').addEventListener('click', (e) => {
    const btn = e.currentTarget;
    const panel = document.getElementById('panel-reg-filters');
    const isNowHidden = panel.classList.toggle('hidden');
    btn.setAttribute('aria-expanded', String(!isNowHidden));
    btn.classList.toggle('btn-filter-open', !isNowHidden);
  });

  // Toggle mostrar/ocultar filtros de Entregas de Turno
  document.getElementById('btn-toggle-ent-filters').addEventListener('click', (e) => {
    const btn = e.currentTarget;
    const panel = document.getElementById('panel-ent-filters');
    const isNowHidden = panel.classList.toggle('hidden');
    btn.setAttribute('aria-expanded', String(!isNowHidden));
    btn.classList.toggle('btn-filter-open', !isNowHidden);
  });

  // Filtros de la tabla única de Registros en Panel Operativo
  const debouncedRegistros = debounce(() =>
    loadRegistros().catch((e) => ui.showToast(e.message, 'error'))
  );

  document.getElementById('filter-reg-search').addEventListener('input', (e) => {
    state.filters.registros.search = e.target.value;
    debouncedRegistros();
  });

  document.getElementById('filter-reg-sala').addEventListener('change', (e) => {
    state.filters.registros.sala_id = e.target.value;
    ui.populateRegistroFilterEquipos(e.target.value);
    loadRegistros().catch((err) => ui.showToast(err.message, 'error'));
  });

  document.getElementById('filter-reg-equipo').addEventListener('change', (e) => {
    state.filters.registros.equipo_id = e.target.value;
    loadRegistros().catch((err) => ui.showToast(err.message, 'error'));
  });

  document.getElementById('filter-reg-operador').addEventListener('change', (e) => {
    state.filters.registros.operador_id = e.target.value;
    loadRegistros().catch((err) => ui.showToast(err.message, 'error'));
  });

  document.getElementById('filter-reg-empresa').addEventListener('change', (e) => {
    state.filters.registros.empresa = e.target.value;
    loadRegistros().catch((err) => ui.showToast(err.message, 'error'));
  });

  document.getElementById('filter-reg-estado').addEventListener('change', (e) => {
    state.filters.registros.estado = e.target.value;
    loadRegistros().catch((err) => ui.showToast(err.message, 'error'));
  });

  document.getElementById('filter-reg-prioridad').addEventListener('change', (e) => {
    state.filters.registros.prioridad = e.target.value;
    loadRegistros().catch((err) => ui.showToast(err.message, 'error'));
  });

  document.getElementById('filter-reg-tarjeta').addEventListener('change', (e) => {
    state.filters.registros.tarjeta = e.target.value;
    loadRegistros().catch((err) => ui.showToast(err.message, 'error'));
  });

  document.getElementById('filter-reg-fecha-desde').addEventListener('change', (e) => {
    state.filters.registros.fecha_desde = e.target.value;
    loadRegistros().catch((err) => ui.showToast(err.message, 'error'));
  });

  document.getElementById('filter-reg-fecha-hasta').addEventListener('change', (e) => {
    state.filters.registros.fecha_hasta = e.target.value;
    loadRegistros().catch((err) => ui.showToast(err.message, 'error'));
  });

  document.getElementById('clear-reg-filters').addEventListener('click', () => {
    state.filters.registros = {
      search: '',
      sala_id: '',
      equipo_id: '',
      operador_id: '',
      empresa: '',
      estado: '',
      prioridad: '',
      tarjeta: '',
      fecha_desde: '',
      fecha_hasta: ''
    };
    document.getElementById('filter-reg-search').value = '';
    document.getElementById('filter-reg-sala').value = '';
    ui.populateRegistroFilterEquipos('');
    document.getElementById('filter-reg-equipo').value = '';
    document.getElementById('filter-reg-operador').value = '';
    document.getElementById('filter-reg-empresa').value = '';
    document.getElementById('filter-reg-estado').value = '';
    document.getElementById('filter-reg-prioridad').value = '';
    document.getElementById('filter-reg-tarjeta').value = '';
    document.getElementById('filter-reg-fecha-desde').value = '';
    document.getElementById('filter-reg-fecha-hasta').value = '';
    loadRegistros().catch((err) => ui.showToast(err.message, 'error'));
  });

  // Filtros Salas
  const debouncedSalas = debounce(() => loadSalas().catch((e) => ui.showToast(e.message, 'error')));
  document.getElementById('filter-sala-search').addEventListener('input', (e) => {
    state.filters.salas.search = e.target.value;
    debouncedSalas();
  });
  document.getElementById('filter-sala-estado').addEventListener('change', (e) => {
    state.filters.salas.estado = e.target.value;
    loadSalas().catch((err) => ui.showToast(err.message, 'error'));
  });
  document.getElementById('clear-sala-filters').addEventListener('click', () => {
    state.filters.salas = { search: '', estado: '' };
    document.getElementById('filter-sala-search').value = '';
    document.getElementById('filter-sala-estado').value = '';
    loadSalas().catch((err) => ui.showToast(err.message, 'error'));
  });

  // Filtros Entregas de Turno
  const debouncedEntregas = debounce(() =>
    loadEntregas().catch((e) => ui.showToast(e.message, 'error'))
  );
  document.getElementById('filter-ent-search').addEventListener('input', (e) => {
    state.filters.entregas.search = e.target.value;
    debouncedEntregas();
  });
  document.getElementById('filter-ent-turno').addEventListener('change', (e) => {
    state.filters.entregas.turno = e.target.value;
    loadEntregas().catch((err) => ui.showToast(err.message, 'error'));
  });
  document.getElementById('filter-ent-estado').addEventListener('change', (e) => {
    state.filters.entregas.estado = e.target.value;
    loadEntregas().catch((err) => ui.showToast(err.message, 'error'));
  });
  document.getElementById('filter-ent-fecha-desde').addEventListener('change', (e) => {
    state.filters.entregas.fecha_desde = e.target.value;
    loadEntregas().catch((err) => ui.showToast(err.message, 'error'));
  });
  document.getElementById('filter-ent-fecha-hasta').addEventListener('change', (e) => {
    state.filters.entregas.fecha_hasta = e.target.value;
    loadEntregas().catch((err) => ui.showToast(err.message, 'error'));
  });
  document.getElementById('clear-ent-filters').addEventListener('click', () => {
    state.filters.entregas = { search: '', turno: '', estado: '', fecha_desde: '', fecha_hasta: '' };
    document.getElementById('filter-ent-search').value = '';
    document.getElementById('filter-ent-turno').value = '';
    document.getElementById('filter-ent-estado').value = '';
    document.getElementById('filter-ent-fecha-desde').value = '';
    document.getElementById('filter-ent-fecha-hasta').value = '';
    loadEntregas().catch((err) => ui.showToast(err.message, 'error'));
  });

  // Filtros Usuarios
  const debouncedUsers = debounce(() =>
    loadUsuarios().catch((e) => ui.showToast(e.message, 'error'))
  );
  document.getElementById('filter-user-search').addEventListener('input', (e) => {
    state.filters.usuarios.search = e.target.value;
    debouncedUsers();
  });
  document.getElementById('filter-user-role').addEventListener('change', (e) => {
    state.filters.usuarios.role = e.target.value;
    loadUsuarios().catch((err) => ui.showToast(err.message, 'error'));
  });
  document.getElementById('filter-user-active').addEventListener('change', (e) => {
    state.filters.usuarios.is_active = e.target.value;
    loadUsuarios().catch((err) => ui.showToast(err.message, 'error'));
  });
  document.getElementById('clear-user-filters').addEventListener('click', () => {
    state.filters.usuarios = { search: '', role: '', is_active: '' };
    document.getElementById('filter-user-search').value = '';
    document.getElementById('filter-user-role').value = '';
    document.getElementById('filter-user-active').value = '';
    loadUsuarios().catch((err) => ui.showToast(err.message, 'error'));
  });

  // Subida directa de foto en el detalle de Equipo (solo admin), cambio rápido de estado en Entregas y filtros de tarjeta
  document.addEventListener('change', async (event) => {
    const el = event.target;
    if (el.dataset?.entregaEstadoId) {
      const entregaId = el.dataset.entregaEstadoId;
      try {
        await api.updateEntregaEstado(entregaId, { estado: el.value });
        await Promise.all([loadEntregas(), loadUpdates()]);
        ui.showToast('Estado de entrega de turno actualizado.', 'success');
      } catch (error) {
        ui.showToast(error.message, 'error');
        await loadEntregas();
      }
      return;
    }

    if (el.id === 'filter-sala-reg-tarjeta' && state.selectedSala) {
      state.filters.salaRegistrosTarjeta = el.value;
      ui.renderSalaDetailView(state.selectedSala);
      return;
    }

    if (el.id === 'filter-sala-reg-prioridad' && state.selectedSala) {
      state.filters.salaRegistrosPrioridad = el.value;
      ui.renderSalaDetailView(state.selectedSala);
      return;
    }

    if (el.id === 'filter-equipo-reg-tarjeta' && state.selectedEquipo) {
      state.filters.equipoRegistrosTarjeta = el.value;
      ui.renderEquipoDetailView(state.selectedEquipo);
      return;
    }

    if (el.id === 'filter-equipo-reg-prioridad' && state.selectedEquipo) {
      state.filters.equipoRegistrosPrioridad = el.value;
      ui.renderEquipoDetailView(state.selectedEquipo);
      return;
    }

    if (el.id === 'profile-avatar-input' && el.files?.[0]) {
      const file = el.files[0];
      if (file.size > 5 * 1024 * 1024) {
        ui.showToast('La imagen supera el tamaño máximo (5 MB).', 'error');
        el.value = '';
        return;
      }
      try {
        const dataUrl = await readFileAsDataUrl(file);
        const res = await api.uploadProfileAvatar(dataUrl);
        state.user = res.user;
        ui.renderSidebarUserProfile();
        ui.renderProfileModal();
        ui.showToast('Foto de perfil actualizada.', 'success');
      } catch (error) {
        ui.showToast(error.message, 'error');
      } finally {
        el.value = '';
      }
      return;
    }

    if (el.id === 'equipo-photo-input' && el.files?.[0]) {
      const file = el.files[0];
      const equipoId = el.dataset.equipoId;
      if (file.size > 5 * 1024 * 1024) {
        ui.showToast('La imagen supera el tamaño máximo (5 MB).', 'error');
        el.value = '';
        return;
      }
      try {
        const dataUrl = await readFileAsDataUrl(file);
        await api.uploadEquipoFoto(equipoId, dataUrl);
        ui.showToast('Fotografía cargada correctamente.', 'success');
        await refreshAll();
      } catch (error) {
        ui.showToast(error.message, 'error');
      } finally {
        el.value = '';
      }
    }
  });

  // Delegación global de clicks (modales, drawer de actualizaciones, cards y botones de acción)
  document.addEventListener('click', async (event) => {
    const closeBtn = event.target.closest('[data-close-modal]');
    if (closeBtn) {
      ui.closeModal();
      return;
    }

    const closeDrawerBtn = event.target.closest('[data-close-drawer]');
    if (closeDrawerBtn) {
      ui.closeUpdatesDrawer();
      return;
    }

    const closeSidebarBtn = event.target.closest('[data-close-sidebar]');
    if (closeSidebarBtn) {
      ui.closeMobileSidebar();
      return;
    }

    const updateEl = event.target.closest('[data-update-type]');
    if (updateEl) {
      ui.closeUpdatesDrawer();
      const type = updateEl.dataset.updateType;
      const entityId = updateEl.dataset.updateId;
      if (type === 'registro') {
        await openRegistroDetail(entityId);
      } else if (type === 'entrega') {
        await openEntregaDetail(entityId);
      } else if (type === 'equipo_nota') {
        const eqCode = updateEl.dataset.updateCode || '';
        const eq = (state.allEquipos || []).find((e) => e.codigo === eqCode);
        if (eq) {
          state.equipoNotas.filters = { favoritos: false, search: '', sort: 'updated' };
          state.equipoNotas.showNewForm = false;
          const items = await loadEquipoNotas(eq.id, { renderListModal: false });
          const found = items.find((n) => String(n.id) === String(entityId));
          if (found) {
            ui.renderNotaImportanteDetailModal(found);
          } else {
            ui.renderEquipoNotasModal();
          }
        } else {
          ui.showToast('No se encontró el equipo asociado a esta nota.', 'info');
        }
      } else if (type === 'nota_importante') {
        ui.setActiveView('entregas');
        state.filters.notasImportantes.favoritos = false;
        await Promise.all([loadEntregas(), loadNotasImportantes()]);
        const found = (state.notasImportantes || []).find((n) => String(n.id) === String(entityId));
        if (found) {
          ui.renderNotaImportanteDetailModal(found);
        } else {
          document.getElementById(`nota-imp-row-${entityId}`)?.scrollIntoView({ behavior: 'smooth' });
        }
      } else if (type === 'anuncio') {
        await loadTeamMessages();
        ui.restoreTeamMessageLocally(entityId);
        const msg = (state.teamMessages || []).find((m) => String(m.id) === String(entityId));
        if (msg) {
          ui.renderTeamMessageDetailModal(msg);
        } else {
          ui.showToast('Este comunicado ya no está activo.', 'info');
        }
      }
      return;
    }

    const actionEl = event.target.closest('[data-action]');
    if (!actionEl) return;

    await handleActionClick(actionEl);
  });

  // Eventos dinámicos dentro del modal (cambio de sala -> equipos; radios de aviso y tarjeta MA; filtros notas de equipo)
  const debouncedEqNotasSearch = debounce(() => {
    const eqId = state.equipoNotas.equipo?.id;
    if (!eqId) return;
    loadEquipoNotas(eqId, { renderListModal: true, tbodyOnly: true }).catch((err) =>
      ui.showToast(err.message, 'error')
    );
  });

  document.getElementById('modal-root').addEventListener('click', (event) => {
    const favBtn = event.target.closest('[data-eq-notas-fav]');
    if (favBtn && state.equipoNotas.equipo) {
      state.equipoNotas.filters.favoritos = favBtn.dataset.eqNotasFav === 'true';
      loadEquipoNotas(state.equipoNotas.equipo.id, { renderListModal: true }).catch((err) =>
        ui.showToast(err.message, 'error')
      );
    }
  });

  document.getElementById('modal-root').addEventListener('input', (event) => {
    if (event.target.id === 'filter-eq-notas-search' && state.equipoNotas.equipo) {
      state.equipoNotas.filters.search = event.target.value;
      debouncedEqNotasSearch();
    }
  });

  document.getElementById('modal-root').addEventListener('change', (event) => {
    const el = event.target;
    if (el.id === 'filter-eq-notas-sort' && state.equipoNotas.equipo) {
      state.equipoNotas.filters.sort = el.value || 'updated';
      loadEquipoNotas(state.equipoNotas.equipo.id, { renderListModal: true }).catch((err) =>
        ui.showToast(err.message, 'error')
      );
      return;
    }

    if (el.id === 'reg-sala') {
      const equipoSelect = document.getElementById('reg-equipo');
      if (equipoSelect) {
        equipoSelect.innerHTML = ui.buildEquiposOptionsForSala(el.value, null);
      }
      return;
    }

    if (
      el.name === 'tiene_aviso' ||
      el.name === 'tiene_tarjeta' ||
      el.name === 'tarjeta_color'
    ) {
      ui.syncRegistroFormConditionals();
    }
  });

  // Envío de formularios dentro del modal
  document.getElementById('modal-root').addEventListener('submit', handleModalFormSubmit);

  // Tecla Escape cierra modal, drawer o menú móvil
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      ui.closeModal();
      ui.closeUpdatesDrawer();
      ui.closeMobileSidebar();
    }
  });
}

async function init() {
  setUnauthorizedHandler(() => {
    resetState();
    ui.showAuthScreen();
    ui.showToast('Tu sesión expiró. Inicia sesión nuevamente.', 'error');
  });

  bindEvents();

  try {
    const res = await api.me();
    state.user = res.user;
    ui.showAppShell();
    ui.setActiveView('dashboard');
    await refreshAll();
  } catch {
    ui.showAuthScreen();
  }
}

init();
