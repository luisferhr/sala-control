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
  entregas: [],
  notasImportantes: [],
  teamMessages: [],
  updates: [],
  usuarios: [],
  selectedSala: null,
  selectedEquipo: null,
  selectedRegistro: null,
  selectedEntrega: null,
  selectedNotaImportante: null,
  equipoNotas: {
    equipo: null,
    items: [],
    showNewForm: false,
    filters: {
      favoritos: false,
      search: '',
      sort: 'updated'
    }
  },
  filters: {
    statsTarjeta: '',
    salaRegistrosTarjeta: '',
    salaRegistrosPrioridad: '',
    equipoRegistrosTarjeta: '',
    equipoRegistrosPrioridad: '',
    registros: {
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
    },
    salas: {
      search: '',
      estado: ''
    },
    entregas: {
      search: '',
      turno: '',
      estado: '',
      fecha_desde: '',
      fecha_hasta: ''
    },
    notasImportantes: {
      favoritos: false,
      search: '',
      sort: 'updated'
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
  state.entregas = [];
  state.notasImportantes = [];
  state.teamMessages = [];
  state.updates = [];
  state.usuarios = [];
  state.selectedSala = null;
  state.selectedEquipo = null;
  state.selectedRegistro = null;
  state.selectedEntrega = null;
  state.filters.statsTarjeta = '';
  state.filters.salaRegistrosTarjeta = '';
  state.filters.salaRegistrosPrioridad = '';
  state.filters.equipoRegistrosTarjeta = '';
  state.filters.equipoRegistrosPrioridad = '';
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
  state.filters.salas = { search: '', estado: '' };
  state.filters.entregas = { search: '', turno: '', estado: '', fecha_desde: '', fecha_hasta: '' };
  state.filters.notasImportantes = { favoritos: false, search: '' };
  state.filters.usuarios = { search: '', role: '', is_active: '' };
}

export default state;
