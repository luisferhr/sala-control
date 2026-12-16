import http from 'node:http';
import env from './config/env.js';
import app from './app.js';
import { waitForDatabase, closePool } from './db/pool.js';
import { applySchema, runSeed } from './db/seed.js';
import sessionModel from './models/session.model.js';

let server = null;
let isShuttingDown = false;

async function bootstrap() {
  console.log('[BOOT] Iniciando Control de Equipos y Salas — PServicios...');
  await waitForDatabase();

  console.log('[BOOT] Verificando esquema PostgreSQL (schema.sql)...');
  await applySchema();

  if (env.db.runSeedOnBoot) {
    console.log('[BOOT] Ejecutando carga inicial idempotente (seed.js)...');
    const seedResult = await runSeed();
    console.log('[BOOT] Seed listo:', seedResult);
  }

  const purged = await sessionModel.purgeExpiredSessions();
  if (purged > 0) {
    console.log(`[BOOT] Sesiones expiradas limpiadas: ${purged}`);
  }

  server = http.createServer(app);

  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(env.port, env.host, () => {
      server.off('error', reject);
      resolve();
    });
  });

  const displayHost = env.host === '0.0.0.0' ? 'localhost' : env.host;
  console.log(
    `[READY] PServicios activo en http://${displayHost}:${env.port} (${env.nodeEnv}) — Node ${process.version}`
  );
}

async function shutdown(signal) {
  if (isShuttingDown) {
    return;
  }
  isShuttingDown = true;
  console.log(`\n[SHUTDOWN] Señal ${signal} recibida. Cerrando servidor y pool PostgreSQL...`);

  try {
    if (server) {
      await new Promise((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()));
      });
    }
    await closePool();
    console.log('[SHUTDOWN] Cierre limpio completado.');
    process.exit(0);
  } catch (error) {
    console.error('[SHUTDOWN] Error durante el cierre:', error);
    process.exit(1);
  }
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

process.on('unhandledRejection', (reason) => {
  console.error('[FATAL] Promesa rechazada no controlada:', reason);
});

process.on('uncaughtException', (error) => {
  console.error('[FATAL] Excepción no capturada:', error);
  shutdown('uncaughtException');
});

bootstrap().catch(async (error) => {
  console.error('[BOOT] Error crítico al iniciar la aplicación:', error);
  try {
    await closePool();
  } catch {
    // ignorar error secundario al cerrar
  }
  process.exit(1);
});
