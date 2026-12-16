import { google } from 'googleapis';
import env from '../config/env.js';

const HEADERS = [
  'N° Registro',
  'Fecha Creación',
  'Fecha Actualización',
  'Última Actualización Por',
  'N° Aviso',
  'N° Tarjeta MA',
  'Color Tarjeta MA',
  'Empresa Ejecutora',
  'Sala',
  'Equipo',
  'Prioridad',
  'Estado',
  'Título',
  'Descripción',
  'Creada Por',
  'Fecha Cierre'
];

const LAST_COLUMN = 'P';

let cachedSheetsClient = null;

export function isConfigured() {
  const cfg = env.googleSheets;
  if (!cfg.enabled || !cfg.spreadsheetId) {
    return false;
  }
  const hasInlineCredentials = Boolean(cfg.serviceAccountEmail && cfg.privateKey);
  const hasKeyFile = Boolean(cfg.credentialsPath);
  return hasInlineCredentials || hasKeyFile;
}

export function getStatus() {
  const cfg = env.googleSheets;
  return {
    enabled: cfg.enabled,
    configured: isConfigured(),
    spreadsheetId: cfg.spreadsheetId ? `${cfg.spreadsheetId.slice(0, 6)}...` : null,
    tabName: cfg.tabName
  };
}

async function getSheetsClient() {
  if (cachedSheetsClient) {
    return cachedSheetsClient;
  }

  const cfg = env.googleSheets;
  const scopes = ['https://www.googleapis.com/auth/spreadsheets'];

  const authOptions = cfg.credentialsPath
    ? { keyFile: cfg.credentialsPath, scopes }
    : {
        credentials: {
          client_email: cfg.serviceAccountEmail,
          private_key: cfg.privateKey
        },
        scopes
      };

  const auth = new google.auth.GoogleAuth(authOptions);
  const authClient = await auth.getClient();
  cachedSheetsClient = google.sheets({ version: 'v4', auth: authClient });
  return cachedSheetsClient;
}

function formatDateValue(value) {
  if (!value) {
    return '';
  }
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) {
    return String(value);
  }
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const yyyy = date.getFullYear();
  const hh = String(date.getHours()).padStart(2, '0');
  const min = String(date.getMinutes()).padStart(2, '0');
  return `${dd}/${mm}/${yyyy} ${hh}:${min}`;
}

function mapRegistroToRow(registro) {
  return [
    registro.codigo || '',
    formatDateValue(registro.created_at),
    formatDateValue(registro.updated_at),
    registro.updated_by_nombre || registro.created_by_nombre || '',
    registro.numero_aviso || '',
    registro.numero_tarjeta || '',
    registro.tarjeta_color || '',
    registro.empresa_ejecutora || '',
    registro.sala_codigo ? `${registro.sala_codigo} - ${registro.sala_nombre || ''}`.trim() : '',
    registro.equipo_codigo
      ? `${registro.equipo_codigo} - ${registro.equipo_nombre || ''}`.trim()
      : 'General de sala',
    registro.prioridad || '',
    registro.estado || '',
    registro.titulo || '',
    registro.descripcion || '',
    registro.created_by_nombre || '',
    formatDateValue(registro.fecha_cierre)
  ];
}

async function ensureHeaders(sheets) {
  const { spreadsheetId, tabName } = env.googleSheets;
  const headerRange = `${tabName}!A1:${LAST_COLUMN}1`;
  const existing = await sheets.spreadsheets.values.get({
    spreadsheetId,
    range: headerRange
  });

  const firstRow = existing.data.values?.[0] || [];
  if (firstRow.length === 0) {
    await sheets.spreadsheets.values.update({
      spreadsheetId,
      range: headerRange,
      valueInputOption: 'USER_ENTERED',
      requestBody: {
        values: [HEADERS]
      }
    });
  }
}

export async function syncRegistro(registro) {
  if (!isConfigured()) {
    return {
      synced: false,
      skipped: true,
      reason: 'Sincronización con Google Sheets deshabilitada o sin credenciales configuradas.'
    };
  }

  const sheets = await getSheetsClient();
  const { spreadsheetId, tabName } = env.googleSheets;

  await ensureHeaders(sheets);

  const columnA = await sheets.spreadsheets.values.get({
    spreadsheetId,
    range: `${tabName}!A:A`
  });

  const rows = columnA.data.values || [];
  const rowIndex = rows.findIndex((row) => row[0] === registro.codigo);
  const rowValues = mapRegistroToRow(registro);

  if (rowIndex >= 1) {
    const sheetRowNumber = rowIndex + 1;
    await sheets.spreadsheets.values.update({
      spreadsheetId,
      range: `${tabName}!A${sheetRowNumber}:${LAST_COLUMN}${sheetRowNumber}`,
      valueInputOption: 'USER_ENTERED',
      requestBody: {
        values: [rowValues]
      }
    });
    return { synced: true, action: 'updated', row: sheetRowNumber, tabName };
  }

  await sheets.spreadsheets.values.append({
    spreadsheetId,
    range: `${tabName}!A:${LAST_COLUMN}`,
    valueInputOption: 'USER_ENTERED',
    insertDataOption: 'INSERT_ROWS',
    requestBody: {
      values: [rowValues]
    }
  });

  return { synced: true, action: 'appended', tabName };
}

export async function syncAllRegistros(registros = []) {
  if (!isConfigured()) {
    return {
      synced: false,
      skipped: true,
      count: 0,
      reason: 'Sincronización con Google Sheets deshabilitada o sin credenciales configuradas.'
    };
  }

  const sheets = await getSheetsClient();
  const { spreadsheetId, tabName } = env.googleSheets;

  const values = [HEADERS, ...registros.map(mapRegistroToRow)];

  await sheets.spreadsheets.values.clear({
    spreadsheetId,
    range: `${tabName}!A:${LAST_COLUMN}`
  });

  await sheets.spreadsheets.values.update({
    spreadsheetId,
    range: `${tabName}!A1:${LAST_COLUMN}${values.length}`,
    valueInputOption: 'USER_ENTERED',
    requestBody: {
      values
    }
  });

  return {
    synced: true,
    count: registros.length,
    tabName
  };
}

export default {
  isConfigured,
  getStatus,
  syncRegistro,
  syncAllRegistros
};
