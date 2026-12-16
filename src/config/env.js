import dotenv from 'dotenv';

dotenv.config();

function parseInteger(value, fallback, { min = Number.MIN_SAFE_INTEGER, max = Number.MAX_SAFE_INTEGER } = {}) {
  if (value === undefined || value === null || value === '') {
    return fallback;
  }
  const parsed = Number.parseInt(String(value), 10);
  if (Number.isNaN(parsed) || parsed < min || parsed > max) {
    throw new Error(`Variable de entorno numérica inválida: "${value}" (rango permitido ${min}..${max})`);
  }
  return parsed;
}

function parseBoolean(value, fallback = false) {
  if (value === undefined || value === null || value === '') {
    return fallback;
  }
  const normalized = String(value).trim().toLowerCase();
  if (['true', '1', 'yes', 'si', 'on'].includes(normalized)) {
    return true;
  }
  if (['false', '0', 'no', 'off'].includes(normalized)) {
    return false;
  }
  return fallback;
}

const nodeEnv = (process.env.NODE_ENV || 'development').trim();
const isProduction = nodeEnv === 'production';

const databaseUrl = process.env.DATABASE_URL?.trim() || '';
const pgHost = process.env.PGHOST?.trim() || 'localhost';
const pgPort = parseInteger(process.env.PGPORT, 5432, { min: 1, max: 65535 });
const pgDatabase = process.env.PGDATABASE?.trim() || 'control_equipos_salas';
const pgUser = process.env.PGUSER?.trim() || 'postgres';
const pgPassword = process.env.PGPASSWORD ?? 'postgres';
const pgSsl = parseBoolean(process.env.PGSSL, false);

if (!databaseUrl && (!pgHost || !pgDatabase || !pgUser)) {
  throw new Error('Configuración de PostgreSQL incompleta. Define DATABASE_URL o PGHOST, PGDATABASE y PGUSER.');
}

const env = Object.freeze({
  nodeEnv,
  isProduction,
  host: process.env.HOST?.trim() || '0.0.0.0',
  port: parseInteger(process.env.PORT, 8080, { min: 1, max: 65535 }),
  db: Object.freeze({
    connectionString: databaseUrl || undefined,
    host: pgHost,
    port: pgPort,
    database: pgDatabase,
    user: pgUser,
    password: pgPassword,
    ssl: pgSsl ? { rejectUnauthorized: false } : false,
    max: parseInteger(process.env.PG_POOL_MAX, 10, { min: 1, max: 100 }),
    waitRetries: parseInteger(process.env.DB_WAIT_RETRIES, 10, { min: 1, max: 60 }),
    waitDelayMs: parseInteger(process.env.DB_WAIT_DELAY_MS, 2000, { min: 200, max: 30000 }),
    runSeedOnBoot: parseBoolean(process.env.RUN_SEED_ON_BOOT, true)
  }),
  session: Object.freeze({
    cookieName: process.env.SESSION_COOKIE_NAME?.trim() || 'pservicios_sid',
    ttlHours: parseInteger(process.env.SESSION_TTL_HOURS, 12, { min: 1, max: 720 }),
    cookieSecure: parseBoolean(process.env.SESSION_COOKIE_SECURE, isProduction)
  }),
  seed: Object.freeze({
    adminPassword: process.env.SEED_ADMIN_PASSWORD || 'Admin1234!',
    operatorPassword: process.env.SEED_OPERATOR_PASSWORD || 'Oper1234!'
  }),
  googleSheets: Object.freeze({
    enabled: parseBoolean(process.env.GOOGLE_SHEETS_ENABLED, false),
    spreadsheetId: process.env.GOOGLE_SHEETS_SPREADSHEET_ID?.trim() || '',
    tabName: process.env.GOOGLE_SHEETS_TAB_NAME?.trim() || 'Registros',
    serviceAccountEmail: process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL?.trim() || '',
    privateKey: (process.env.GOOGLE_PRIVATE_KEY || '').replace(/\\n/g, '\n').trim(),
    credentialsPath: process.env.GOOGLE_APPLICATION_CREDENTIALS?.trim() || ''
  })
});

export default env;
