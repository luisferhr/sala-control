# Control de Equipos y Salas — PServicios

Aplicación web industrial para la gestión de **Salas Técnicas**, **Equipos** y **Bitácora Operativa de Registros** (`REG-0001`, historial de estados, notas y alertas), construida con **Node.js 20+ (ES Modules)**, **Express** y **PostgreSQL** bajo arquitectura estricta **MVC (Modelo – Vista – Controlador)**, lista para ejecutarse directamente en Node.js sin Docker en el puerto `8080`.

## Requisitos previos

- **Node.js 20+** (`node -v`)
- **PostgreSQL 14+** en ejecución y una base de datos creada (por ejemplo `control_equipos_salas`)

## Puesta en marcha (sin Docker)

1. Instala las dependencias:
   ```bash
   npm install
   ```
2. Copia el archivo de variables de entorno y configura tus credenciales de PostgreSQL:
   ```bash
   cp .env.example .env
   ```
3. Crea la base de datos en PostgreSQL (si aún no existe):
   ```sql
   CREATE DATABASE control_equipos_salas;
   ```
4. Inicia el servidor:
   ```bash
   npm start
   ```
   Para desarrollo con recarga automática:
   ```bash
   npm run dev
   ```
5. Abre en tu navegador:
   - `http://localhost:8080`

Al iniciar, `src/server.js` espera a PostgreSQL, aplica `src/db/schema.sql` (`IF NOT EXISTS`) y ejecuta `src/db/seed.js` de forma idempotente (configurable con `RUN_SEED_ON_BOOT=true|false`).

## Credenciales iniciales (seed)

| Usuario | Contraseña por defecto | Rol | Permisos |
| --- | --- | --- | --- |
| `admin` | `Admin1234!` | `admin` | Gestión total de salas, equipos, registros, usuarios y sincronización Sheets |
| `operador` | `Oper1234!` | `operator` | Consulta general, creación/edición de registros, cambios de estado y notas |

## Endpoints REST (`/api`)

- `GET /api/health` — Estado del servicio y conectividad PostgreSQL
- `POST /api/auth/login` · `POST /api/auth/logout` · `GET /api/auth/me`
- `GET /api/auth/users` · `POST /api/auth/users` (`admin`)
- `GET /api/summary` · `GET /api/summary/notifications`
- `GET|POST|PUT|DELETE /api/salas` (escritura `admin`)
- `GET|POST|PUT|DELETE /api/equipos` (escritura `admin`)
- `GET|POST|PUT /api/registros` · `PATCH /api/registros/:id/estado` · `POST /api/registros/:id/notas` · `DELETE /api/registros/:id` (`admin`) · `POST /api/registros/sync-sheets` (`admin`)

## Sincronización opcional con Google Sheets

Para habilitar la sincronización automática/manual hacia la pestaña `Registros` de una hoja de Google Sheets, configura en `.env`:

- `GOOGLE_SHEETS_ENABLED=true`
- `GOOGLE_SHEETS_SPREADSHEET_ID=<ID de tu hoja>`
- `GOOGLE_SHEETS_TAB_NAME=Registros`
- Credenciales de cuenta de servicio (`GOOGLE_SERVICE_ACCOUNT_EMAIL` + `GOOGLE_PRIVATE_KEY` o `GOOGLE_APPLICATION_CREDENTIALS`).

Si `GOOGLE_SHEETS_ENABLED=false`, la aplicación opera normalmente sin requerir credenciales externas.
