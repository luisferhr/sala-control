let onUnauthorizedHandler = null;

export function setUnauthorizedHandler(handler) {
  onUnauthorizedHandler = handler;
}

function buildQuery(params = {}) {
  const qs = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && String(value).trim() !== '') {
      qs.set(key, String(value).trim());
    }
  });
  const str = qs.toString();
  return str ? `?${str}` : '';
}

async function request(path, { method = 'GET', body = undefined, skipAuthCallback = false } = {}) {
  const headers = {
    Accept: 'application/json'
  };

  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  const response = await fetch(`/api${path}`, {
    method,
    headers,
    credentials: 'same-origin',
    body: body !== undefined ? JSON.stringify(body) : undefined
  });

  const contentType = response.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await response.json() : null;

  if (!response.ok) {
    if (response.status === 401 && !skipAuthCallback && typeof onUnauthorizedHandler === 'function') {
      onUnauthorizedHandler();
    }
    const message = data?.error?.message || `Error HTTP ${response.status}`;
    const error = new Error(message);
    error.status = response.status;
    error.code = data?.error?.code || 'HTTP_ERROR';
    throw error;
  }

  return data;
}

export const api = {
  // Autenticación y Usuarios
  login: (credentials) =>
    request('/auth/login', { method: 'POST', body: credentials, skipAuthCallback: true }),
  logout: () => request('/auth/logout', { method: 'POST', skipAuthCallback: true }),
  me: () => request('/auth/me', { skipAuthCallback: true }),
  getUsers: (filters = {}) => request(`/auth/users${buildQuery(filters)}`),
  createUser: (payload) => request('/auth/users', { method: 'POST', body: payload }),
  updateUser: (id, payload) => request(`/auth/users/${id}`, { method: 'PUT', body: payload }),
  deleteUser: (id) => request(`/auth/users/${id}`, { method: 'DELETE' }),

  // Resumen
  getSummary: (filters = {}) => request(`/summary${buildQuery(filters)}`),

  // Salas
  getSalas: (filters = {}) => request(`/salas${buildQuery(filters)}`),
  getSala: (id) => request(`/salas/${id}`),
  createSala: (payload) => request('/salas', { method: 'POST', body: payload }),
  updateSala: (id, payload) => request(`/salas/${id}`, { method: 'PUT', body: payload }),
  deleteSala: (id) => request(`/salas/${id}`, { method: 'DELETE' }),

  // Equipos
  getEquipos: (filters = {}) => request(`/equipos${buildQuery(filters)}`),
  getEquipo: (id) => request(`/equipos/${id}`),
  createEquipo: (payload) => request('/equipos', { method: 'POST', body: payload }),
  updateEquipo: (id, payload) => request(`/equipos/${id}`, { method: 'PUT', body: payload }),
  uploadEquipoFoto: (id, dataUrl) =>
    request(`/equipos/${id}/foto`, { method: 'POST', body: { dataUrl } }),
  deleteEquipoFoto: (id) => request(`/equipos/${id}/foto`, { method: 'DELETE' }),
  updateEquipoCaracteristicas: (id, caracteristicas) =>
    request(`/equipos/${id}/caracteristicas`, { method: 'PATCH', body: { caracteristicas } }),
  deleteEquipo: (id) => request(`/equipos/${id}`, { method: 'DELETE' }),

  // Registros
  getRegistroFilters: () => request('/registros/filters'),
  getRegistros: (filters = {}) => request(`/registros${buildQuery(filters)}`),
  getRegistro: (id) => request(`/registros/${id}`),
  createRegistro: (payload) => request('/registros', { method: 'POST', body: payload }),
  updateRegistro: (id, payload) => request(`/registros/${id}`, { method: 'PUT', body: payload }),
  changeRegistroStatus: (id, payload) =>
    request(`/registros/${id}/estado`, { method: 'PATCH', body: payload }),
  addRegistroNote: (id, payload) =>
    request(`/registros/${id}/notas`, { method: 'POST', body: payload }),
  deleteRegistro: (id) => request(`/registros/${id}`, { method: 'DELETE' }),
  syncSheets: () => request('/registros/sync-sheets', { method: 'POST' })
};

export default api;
