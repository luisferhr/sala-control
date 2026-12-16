import pg from 'pg';
import env from '../config/env.js';

const { Pool } = pg;

const poolConfig = env.db.connectionString
  ? {
      connectionString: env.db.connectionString,
      ssl: env.db.ssl,
      max: env.db.max,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 5000
    }
  : {
      host: env.db.host,
      port: env.db.port,
      database: env.db.database,
      user: env.db.user,
      password: env.db.password,
      ssl: env.db.ssl,
      max: env.db.max,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 5000
    };

export const pool = new Pool(poolConfig);

pool.on('error', (err) => {
  console.error('[DB] Error inesperado en cliente inactivo del pool PostgreSQL:', err.message);
});

export async function query(text, params = []) {
  return pool.query(text, params);
}

export async function withTransaction(callback) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await callback(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    try {
      await client.query('ROLLBACK');
    } catch (rollbackError) {
      console.error('[DB] Error durante ROLLBACK:', rollbackError.message);
    }
    throw error;
  } finally {
    client.release();
  }
}

export async function waitForDatabase({
  retries = env.db.waitRetries,
  delayMs = env.db.waitDelayMs
} = {}) {
  let lastError = null;
  for (let attempt = 1; attempt <= retries; attempt += 1) {
    try {
      await pool.query('SELECT 1');
      if (attempt > 1) {
        console.log(`[DB] Conexión a PostgreSQL establecida en el intento ${attempt}/${retries}.`);
      }
      return true;
    } catch (error) {
      lastError = error;
      console.warn(
        `[DB] Esperando PostgreSQL (intento ${attempt}/${retries}): ${error.message}`
      );
      if (attempt < retries) {
        await new Promise((resolve) => setTimeout(resolve, delayMs));
      }
    }
  }
  throw new Error(
    `No se pudo conectar a PostgreSQL tras ${retries} intentos: ${lastError?.message || 'Error desconocido'}`
  );
}

export async function closePool() {
  await pool.end();
}
