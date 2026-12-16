-- ============================================================================
-- Esquema PostgreSQL — Control de Equipos y Salas (PServicios)
-- Script idempotente seguro para ejecutarse en cada arranque (incluye migraciones).
-- ============================================================================

CREATE SEQUENCE IF NOT EXISTS registro_codigo_seq START WITH 1 INCREMENT BY 1;

CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  username VARCHAR(60) NOT NULL UNIQUE,
  full_name VARCHAR(120) NOT NULL,
  email VARCHAR(150) UNIQUE,
  password_hash TEXT NOT NULL,
  role VARCHAR(20) NOT NULL DEFAULT 'operator'
    CHECK (role IN ('admin', 'operator')),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS sessions (
  id CHAR(64) PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  user_agent TEXT,
  ip_address VARCHAR(64),
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS salas (
  id SERIAL PRIMARY KEY,
  codigo VARCHAR(40) NOT NULL UNIQUE,
  nombre VARCHAR(120) NOT NULL,
  ubicacion VARCHAR(160) NOT NULL,
  planta VARCHAR(80),
  responsable VARCHAR(120),
  estado VARCHAR(25) NOT NULL DEFAULT 'operativa'
    CHECK (estado IN ('operativa', 'mantenimiento', 'fuera_servicio')),
  capacidad_equipos INTEGER NOT NULL DEFAULT 0 CHECK (capacidad_equipos >= 0),
  descripcion TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS equipos (
  id SERIAL PRIMARY KEY,
  codigo VARCHAR(50) NOT NULL UNIQUE,
  nombre VARCHAR(150) NOT NULL,
  tipo VARCHAR(80) NOT NULL,
  marca VARCHAR(80),
  modelo VARCHAR(80),
  numero_serie VARCHAR(100),
  sala_id INTEGER NOT NULL REFERENCES salas(id) ON DELETE RESTRICT,
  criticidad VARCHAR(20) NOT NULL DEFAULT 'media'
    CHECK (criticidad IN ('baja', 'media', 'alta', 'critica')),
  estado VARCHAR(25) NOT NULL DEFAULT 'operativo'
    CHECK (estado IN ('operativo', 'observacion', 'mantenimiento', 'fuera_servicio')),
  ultimo_mantenimiento DATE,
  proximo_mantenimiento DATE,
  foto_url TEXT,
  caracteristicas JSONB NOT NULL DEFAULT '[]'::jsonb,
  observaciones TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS registros (
  id SERIAL PRIMARY KEY,
  codigo VARCHAR(20) NOT NULL UNIQUE,
  sala_id INTEGER NOT NULL REFERENCES salas(id) ON DELETE RESTRICT,
  equipo_id INTEGER REFERENCES equipos(id) ON DELETE SET NULL,
  prioridad VARCHAR(10) NOT NULL DEFAULT '2'
    CHECK (prioridad IN ('1', '2', '3')),
  estado VARCHAR(25) NOT NULL DEFAULT 'abierta'
    CHECK (estado IN ('abierta', 'en_proceso', 'cerrada', 'diferida')),
  numero_aviso VARCHAR(60),
  numero_tarjeta VARCHAR(60),
  tarjeta_color VARCHAR(10)
    CHECK (tarjeta_color IS NULL OR tarjeta_color IN ('azul', 'roja')),
  empresa_ejecutora VARCHAR(150),
  titulo VARCHAR(200) NOT NULL,
  descripcion TEXT NOT NULL,
  responsable VARCHAR(120),
  fecha_programada TIMESTAMPTZ,
  fecha_cierre TIMESTAMPTZ,
  created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  updated_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  sheets_synced_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS registro_notas (
  id SERIAL PRIMARY KEY,
  registro_id INTEGER NOT NULL REFERENCES registros(id) ON DELETE CASCADE,
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  autor_nombre VARCHAR(120) NOT NULL,
  contenido TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS registro_historial (
  id SERIAL PRIMARY KEY,
  registro_id INTEGER NOT NULL REFERENCES registros(id) ON DELETE CASCADE,
  estado_anterior VARCHAR(25),
  estado_nuevo VARCHAR(25) NOT NULL
    CHECK (estado_nuevo IN ('abierta', 'en_proceso', 'cerrada', 'diferida')),
  comentario TEXT,
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  autor_nombre VARCHAR(120) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Migraciones idempotentes para bases de datos ya creadas
ALTER TABLE equipos ADD COLUMN IF NOT EXISTS foto_url TEXT;
ALTER TABLE equipos ADD COLUMN IF NOT EXISTS caracteristicas JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE registros ADD COLUMN IF NOT EXISTS numero_aviso VARCHAR(60);
ALTER TABLE registros ADD COLUMN IF NOT EXISTS numero_tarjeta VARCHAR(60);
ALTER TABLE registros ADD COLUMN IF NOT EXISTS tarjeta_color VARCHAR(10);
ALTER TABLE registros ADD COLUMN IF NOT EXISTS empresa_ejecutora VARCHAR(150);

DO $$
DECLARE
  c_name TEXT;
BEGIN
  -- 1. Estados de registros ('abierta', 'en_proceso', 'cerrada', 'diferida')
  FOR c_name IN
    SELECT con.conname
    FROM pg_constraint con
    JOIN pg_class rel ON rel.oid = con.conrelid
    WHERE rel.relname = 'registros'
      AND con.contype = 'c'
      AND pg_get_constraintdef(con.oid) LIKE '%estado%'
  LOOP
    EXECUTE format('ALTER TABLE registros DROP CONSTRAINT %I', c_name);
  END LOOP;

  UPDATE registros SET estado = 'abierta' WHERE estado = 'abierto';
  UPDATE registros SET estado = 'diferida' WHERE estado = 'en_espera';
  UPDATE registros SET estado = 'cerrada' WHERE estado IN ('resuelto', 'cerrado');

  ALTER TABLE registros ALTER COLUMN estado SET DEFAULT 'abierta';
  ALTER TABLE registros
    ADD CONSTRAINT registros_estado_check
    CHECK (estado IN ('abierta', 'en_proceso', 'cerrada', 'diferida'));

  -- 2. Prioridad de registros ('1', '2', '3')
  FOR c_name IN
    SELECT con.conname
    FROM pg_constraint con
    JOIN pg_class rel ON rel.oid = con.conrelid
    WHERE rel.relname = 'registros'
      AND con.contype = 'c'
      AND pg_get_constraintdef(con.oid) LIKE '%prioridad%'
  LOOP
    EXECUTE format('ALTER TABLE registros DROP CONSTRAINT %I', c_name);
  END LOOP;

  UPDATE registros SET prioridad = '1' WHERE prioridad IN ('critica', 'alta');
  UPDATE registros SET prioridad = '2' WHERE prioridad = 'media';
  UPDATE registros SET prioridad = '3' WHERE prioridad = 'baja';
  UPDATE registros SET prioridad = '2' WHERE prioridad NOT IN ('1', '2', '3');

  ALTER TABLE registros ALTER COLUMN prioridad SET DEFAULT '2';
  ALTER TABLE registros
    ADD CONSTRAINT registros_prioridad_check
    CHECK (prioridad IN ('1', '2', '3'));

  -- 3. Color de tarjeta MA ('azul', 'roja' o NULL)
  FOR c_name IN
    SELECT con.conname
    FROM pg_constraint con
    JOIN pg_class rel ON rel.oid = con.conrelid
    WHERE rel.relname = 'registros'
      AND con.contype = 'c'
      AND pg_get_constraintdef(con.oid) LIKE '%tarjeta_color%'
  LOOP
    EXECUTE format('ALTER TABLE registros DROP CONSTRAINT %I', c_name);
  END LOOP;

  UPDATE registros
  SET tarjeta_color = NULL
  WHERE tarjeta_color IS NOT NULL AND tarjeta_color NOT IN ('azul', 'roja');

  UPDATE registros
  SET tarjeta_color = 'azul'
  WHERE numero_tarjeta IS NOT NULL AND TRIM(numero_tarjeta) <> '' AND tarjeta_color IS NULL;

  ALTER TABLE registros
    ADD CONSTRAINT registros_tarjeta_color_check
    CHECK (tarjeta_color IS NULL OR tarjeta_color IN ('azul', 'roja'));

  -- 4. Si existe columna heredada 'tipo', volverla opcional
  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_name = 'registros' AND column_name = 'tipo'
  ) THEN
    FOR c_name IN
      SELECT con.conname
      FROM pg_constraint con
      JOIN pg_class rel ON rel.oid = con.conrelid
      WHERE rel.relname = 'registros'
        AND con.contype = 'c'
        AND pg_get_constraintdef(con.oid) LIKE '%tipo%'
    LOOP
      EXECUTE format('ALTER TABLE registros DROP CONSTRAINT %I', c_name);
    END LOOP;
    ALTER TABLE registros ALTER COLUMN tipo DROP NOT NULL;
    ALTER TABLE registros ALTER COLUMN tipo DROP DEFAULT;
  END IF;

  -- 5. Estados de registro_historial
  FOR c_name IN
    SELECT con.conname
    FROM pg_constraint con
    JOIN pg_class rel ON rel.oid = con.conrelid
    WHERE rel.relname = 'registro_historial'
      AND con.contype = 'c'
      AND pg_get_constraintdef(con.oid) LIKE '%estado_nuevo%'
  LOOP
    EXECUTE format('ALTER TABLE registro_historial DROP CONSTRAINT %I', c_name);
  END LOOP;

  UPDATE registro_historial SET estado_anterior = 'abierta' WHERE estado_anterior = 'abierto';
  UPDATE registro_historial SET estado_anterior = 'diferida' WHERE estado_anterior = 'en_espera';
  UPDATE registro_historial SET estado_anterior = 'cerrada' WHERE estado_anterior IN ('resuelto', 'cerrado');

  UPDATE registro_historial SET estado_nuevo = 'abierta' WHERE estado_nuevo = 'abierto';
  UPDATE registro_historial SET estado_nuevo = 'diferida' WHERE estado_nuevo = 'en_espera';
  UPDATE registro_historial SET estado_nuevo = 'cerrada' WHERE estado_nuevo IN ('resuelto', 'cerrado');

  ALTER TABLE registro_historial
    ADD CONSTRAINT registro_historial_estado_nuevo_check
    CHECK (estado_nuevo IN ('abierta', 'en_proceso', 'cerrada', 'diferida'));
END $$;

-- Índices para consultas frecuentes
CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_expires_at ON sessions(expires_at);

CREATE INDEX IF NOT EXISTS idx_salas_estado ON salas(estado);

CREATE INDEX IF NOT EXISTS idx_equipos_sala_id ON equipos(sala_id);
CREATE INDEX IF NOT EXISTS idx_equipos_estado ON equipos(estado);
CREATE INDEX IF NOT EXISTS idx_equipos_criticidad ON equipos(criticidad);
CREATE INDEX IF NOT EXISTS idx_equipos_proximo_mantenimiento ON equipos(proximo_mantenimiento);

CREATE INDEX IF NOT EXISTS idx_registros_sala_id ON registros(sala_id);
CREATE INDEX IF NOT EXISTS idx_registros_equipo_id ON registros(equipo_id);
CREATE INDEX IF NOT EXISTS idx_registros_estado ON registros(estado);
CREATE INDEX IF NOT EXISTS idx_registros_prioridad ON registros(prioridad);
CREATE INDEX IF NOT EXISTS idx_registros_numero_aviso ON registros(numero_aviso);
CREATE INDEX IF NOT EXISTS idx_registros_numero_tarjeta ON registros(numero_tarjeta);
CREATE INDEX IF NOT EXISTS idx_registros_updated_at ON registros(updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_registros_created_by ON registros(created_by);

CREATE INDEX IF NOT EXISTS idx_registro_notas_registro_id ON registro_notas(registro_id);
CREATE INDEX IF NOT EXISTS idx_registro_historial_registro_id ON registro_historial(registro_id);
