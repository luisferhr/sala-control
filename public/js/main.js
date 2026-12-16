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

async function loadRegistros() {
  const res = await api.getRegistros(state.filters.registros);
  state.registros = res.data || [];
  ui.renderRegistrosTable();
}

async function loadSalas() {
  const res = await api.getSalas(state.filters.salas);
  state.salas = res.data || [];
  ui.renderSalasGrid();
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
  const tasks = [loadCatalogs(), loadDashboardData(), loadRegistros(), loadSalas()];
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
      ultimo_mantenimiento: fd.get('ultimo_mantenimiento') || null,
      proximo_mantenimiento: fd.get('proximo_mantenimiento') || null,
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
  }
}

async function handleActionClick(target) {
  const action = target.dataset.action;
  const id = target.dataset.id;
  const label = target.dataset.label || id;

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
    document.getElementById('sidebar').classList.toggle('open');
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

  // Subida directa de foto en el detalle de Equipo (solo admin) y filtros de tarjeta en tablas de Sala/Equipo
  document.addEventListener('change', async (event) => {
    const el = event.target;
    if (el.id === 'filter-sala-reg-tarjeta' && state.selectedSala) {
      state.filters.salaRegistrosTarjeta = el.value;
      ui.renderSalaDetailView(state.selectedSala);
      return;
    }

    if (el.id === 'filter-equipo-reg-tarjeta' && state.selectedEquipo) {
      state.filters.equipoRegistrosTarjeta = el.value;
      ui.renderEquipoDetailView(state.selectedEquipo);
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

  // Delegación global de clicks (modales, cards y botones de acción)
  document.addEventListener('click', async (event) => {
    const closeBtn = event.target.closest('[data-close-modal]');
    if (closeBtn) {
      ui.closeModal();
      return;
    }

    const actionEl = event.target.closest('[data-action]');
    if (!actionEl) return;

    await handleActionClick(actionEl);
  });

  // Eventos dinámicos dentro del modal (cambio de sala -> equipos; radios de aviso y tarjeta MA)
  document.getElementById('modal-root').addEventListener('change', (event) => {
    const el = event.target;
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

  // Tecla Escape cierra modal
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      ui.closeModal();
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
