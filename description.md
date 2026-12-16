Crea desde cero la aplicación web "Control de Equipos y Salas" (con identidad visual industrial "PServicios") utilizando **JavaScript moderno (ES Modules, `"type": "module"`)**, **Node.js 20+**, **Express** y **PostgreSQL**, organizada estrictamente bajo el patrón **MVC (Modelo – Vista – Controlador)** y diseñada para ejecutarse **directamente en Node.js sin Docker** en el puerto `8080` (dejando la estructura limpia para poder añadir Docker más adelante).

### 1. Arquitectura MVC: Backend (`src/`) vs Vista (`public/`)
- **`src/` (Backend en Node.js + Express):**
  - `src/models/`: **Modelo** — consultas SQL 100% parametrizadas (`$1, $2...`) a PostgreSQL, transacciones y lógica de persistencia.
  - `src/controllers/`: **Controlador** — recibe peticiones HTTP, valida entradas (`req.body`, `req.query`, `req.params`), coordina con los modelos y devuelve respuestas JSON con códigos HTTP adecuados.
  - `src/routes/`: enrutamiento REST bajo `/api/*` conectado a los controladores.
  - `src/middleware/`: autenticación por sesión, autorización por rol (`admin` | `operator`) y manejo centralizado de errores.
  - `src/config/` y `src/db/`: variables de entorno, pool de conexiones PostgreSQL, esquema (`schema.sql`) y carga inicial (`seed.js`).
- **`public/` (Vista / Frontend en el navegador):**
  - Interfaz web industrial servida como archivos estáticos por Express (`index.html`, `css/styles.css` y módulos ES en `public/js/`) que consume la API REST `/api/*` mediante `fetch`.

### 2. Estructura de carpetas obligatoria
```text
control-equipos-salas/
├── package.json
├── .env.example
├── .gitignore
├── src/                               # BACKEND (Node.js + Express + PostgreSQL)
│   ├── server.js                      # Arranque HTTP, espera de BD, ejecución de schema/seed y cierre limpio
│   ├── app.js                         # Configuración de Express, middlewares, estáticos de public/, rutas y errores
│   ├── config/
│   │   └── env.js                     # Lectura y validación centralizada de variables de entorno
│   ├── db/
│   │   ├── pool.js                    # Pool PostgreSQL (pg), query, withTransaction, waitForDatabase, closePool
│   │   ├── schema.sql                 # Tablas, restricciones, claves foráneas e índices (IF NOT EXISTS)
│   │   └── seed.js                    # Datos iniciales idempotentes (usuarios, salas, equipos, registros)
│   ├── models/                        # MODELO
│   │   ├── user.model.js
│   │   ├── session.model.js
│   │   ├── sala.model.js
│   │   ├── equipo.model.js
│   │   ├── registro.model.js          # Correlativo REG-0001, notas, historial de estados, summary y notificaciones
│   │   └── sheetsSync.model.js        # Sincronización opcional con pestaña "Registros" de Google Sheets (googleapis)
│   ├── controllers/                   # CONTROLADOR
│   │   ├── auth.controller.js
│   │   ├── sala.controller.js
│   │   ├── equipo.controller.js
│   │   ├── registro.controller.js
│   │   └── summary.controller.js
│   ├── middleware/
│   │   ├── auth.middleware.js         # Verifica sesión activa en PostgreSQL y adjunta req.user
│   │   ├── role.middleware.js         # Restringe acciones según rol ('admin' | 'operator')
│   │   └── error.middleware.js        # Manejador centralizado de errores JSON
│   └── routes/
│       ├── index.js
│       ├── auth.routes.js
│       ├── salas.routes.js
│       ├── equipos.routes.js
│       ├── registros.routes.js
│       └── summary.routes.js
└── public/                            # VISTA (Frontend estático en el navegador)
    ├── index.html
    ├── css/
    │   └── styles.css
    └── js/
        ├── api.js                     # Cliente HTTP centralizado hacia /api/*
        ├── state.js                   # Estado de la interfaz y filtros activos
        ├── ui.js                      # Renderizado de vistas, tarjetas KPI, barras, modales y tablas
        └── main.js                    # Inicialización y eventos de usuario