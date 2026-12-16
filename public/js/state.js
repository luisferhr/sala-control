export const state = {
  user: null,
  activeView: 'dashboard',
  summary: null,
  // Catálogos completos para selects de formularios y filtros
  allSalas: [],
  allEquipos: [],
  filterOptions: {
    operadores: [],
    empresas: []
  },
  // Listados visibles y entidades seleccionadas
  salas: [],
  registros: [],
  usuarios: [],
  selectedSala: null,
  selectedEquipo: null,
  selectedRegistro: null,
  filters: {
    statsTarjeta: '',
    salaRegistrosTarjeta: '',
    equipoRegistrosTarjeta: '',
    registros: {
      search: '',
      sala_id: '',
      equipo_id: '',
      operador_id: '',
      empresa: '',
      estado: '',
      tarjeta: '',
      fecha_desde: '',
      fecha_hasta: ''
    },
    salas: {
      search: '',
      estado: ''
    },
    usuarios: {
      search: '',
      role: '',
      is_active: ''
    }
  }
};

export function isAdmin() {
  return state.user?.role === 'admin';
}

export function resetState() {
  state.user = null;
  state.activeView = 'dashboard';
  state.summary = null;
  state.allSalas = [];
  state.allEquipos = [];
  state.filterOptions = { operadores: [], empresas: [] };
  state.salas = [];
  state.registros = [];
  state.usuarios = [];
  state.selectedSala = null;
  state.selectedEquipo = null;
  state.selectedRegistro = null;
  state.filters.statsTarjeta = '';
  state.filters.salaRegistrosTarjeta = '';
  state.filters.equipoRegistrosTarjeta = '';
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
  state.filters.salas = { search: '', estado: '' };
  state.filters.usuarios = { search: '', role: '', is_active: '' };
}

export default state;
