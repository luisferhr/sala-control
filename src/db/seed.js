import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import env from '../config/env.js';
import { withTransaction, query, waitForDatabase, closePool } from './pool.js';
import { hashPassword } from '../models/user.model.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export async function applySchema() {
  const schemaPath = path.join(__dirname, 'schema.sql');
  const sql = await fs.readFile(schemaPath, 'utf8');
  await query(sql);
}

export async function runSeed() {
  return withTransaction(async (client) => {
    // 1. Usuarios iniciales (idempotente por username)
    const usersData = [
      {
        username: 'admin',
        full_name: 'Administrador PServicios',
        email: 'admin@pservicios.local',
        password: env.seed.adminPassword,
        role: 'admin'
      },
      {
        username: 'operador',
        full_name: 'Operador de Turno',
        email: 'operador@pservicios.local',
        password: env.seed.operatorPassword,
        role: 'operator'
      }
    ];

    const userIds = {};
    for (const u of usersData) {
      const passwordHash = hashPassword(u.password);
      await client.query(
        `INSERT INTO users (username, full_name, email, password_hash, role, is_active)
         VALUES ($1, $2, $3, $4, $5, TRUE)
         ON CONFLICT (username) DO NOTHING`,
        [u.username, u.full_name, u.email, passwordHash, u.role]
      );
      const res = await client.query('SELECT id, full_name FROM users WHERE username = $1', [
        u.username
      ]);
      userIds[u.username] = res.rows[0];
    }

    // 2. Salas industriales iniciales (idempotente por codigo)
    const salasData = [
      {
        codigo: 'SALA-COMP-01',
        nombre: 'Sala de Compresores Norte',
        ubicacion: 'Nave A — Sector Servicios Auxiliares',
        planta: 'Planta 1',
        responsable: 'Carlos Mendoza',
        estado: 'operativa',
        capacidad_equipos: 8,
        descripcion: 'Generación de aire comprimido industrial de alta y media presión.'
      },
      {
        codigo: 'SALA-ELEC-02',
        nombre: 'Subestación Eléctrica Principal',
        ubicacion: 'Edificio Técnico Oeste',
        planta: 'Planta 1',
        responsable: 'Laura Paredes',
        estado: 'operativa',
        capacidad_equipos: 12,
        descripcion: 'Celdas de media tensión, transformadores secos y tableros generales BT.'
      },
      {
        codigo: 'SALA-CTRL-03',
        nombre: 'Sala de Control SCADA',
        ubicacion: 'Edificio Central — Nivel 2',
        planta: 'Planta 1',
        responsable: 'Diego Salazar',
        estado: 'operativa',
        capacidad_equipos: 10,
        descripcion: 'Monitoreo continuo de telemetría, PLCs, servidores redundantes y UPS.'
      },
      {
        codigo: 'SALA-BOMB-04',
        nombre: 'Sala de Bombeo y Tratamiento',
        ubicacion: 'Nave B — Zona Hidráulica',
        planta: 'Planta 2',
        responsable: 'Sofía Herrera',
        estado: 'mantenimiento',
        capacidad_equipos: 6,
        descripcion: 'Sistema contra incendios, bombeo de agua de enfriamiento y filtrado.'
      },
      {
        codigo: 'SALA-CLIM-05',
        nombre: 'Sala HVAC y Chillers',
        ubicacion: 'Azotea Técnica Sur',
        planta: 'Planta 2',
        responsable: 'Martín Rojas',
        estado: 'operativa',
        capacidad_equipos: 6,
        descripcion: 'Climatización de precisión para salas eléctricas y de servidores.'
      }
    ];

    const salaMap = {};
    for (const s of salasData) {
      await client.query(
        `INSERT INTO salas (
           codigo, nombre, ubicacion, planta, responsable, estado, capacidad_equipos, descripcion
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         ON CONFLICT (codigo) DO NOTHING`,
        [
          s.codigo,
          s.nombre,
          s.ubicacion,
          s.planta,
          s.responsable,
          s.estado,
          s.capacidad_equipos,
          s.descripcion
        ]
      );
      const res = await client.query('SELECT id FROM salas WHERE codigo = $1', [s.codigo]);
      salaMap[s.codigo] = res.rows[0].id;
    }

    // 3. Equipos iniciales (idempotente por codigo + características técnicas)
    const equiposData = [
      {
        codigo: 'EQ-COMP-101',
        nombre: 'Compresor de Tornillo GA-75',
        tipo: 'Compresor',
        marca: 'Atlas Copco',
        modelo: 'GA 75 VSD+',
        numero_serie: 'AC-75-2023-0881',
        sala_codigo: 'SALA-COMP-01',
        criticidad: 'critica',
        estado: 'operativo',
        caracteristicas: [
          { nombre: 'Potencia', valor: '75 kW' },
          { nombre: 'Presión nominal', valor: '7.5 bar' },
          { nombre: 'Caudal FAD', valor: '13.4 m³/min' },
          { nombre: 'Alimentación', valor: '380V / 50Hz Trifásico' }
        ],
        observaciones: 'Presión nominal 7.5 bar. Revisar filtro separador en próximo servicio.'
      },
      {
        codigo: 'EQ-SEC-102',
        nombre: 'Secador Frigorífico FD-120',
        tipo: 'Secador de Aire',
        marca: 'Atlas Copco',
        modelo: 'FD 120',
        numero_serie: 'AC-FD-2022-0412',
        sala_codigo: 'SALA-COMP-01',
        criticidad: 'alta',
        estado: 'observacion',
        caracteristicas: [
          { nombre: 'Punto de rocío', valor: '3 °C nominal' },
          { nombre: 'Refrigerante', valor: 'R-410A' },
          { nombre: 'Capacidad', valor: '120 l/s' }
        ],
        observaciones: 'Temperatura de punto de rocío levemente elevada en turno tarde.'
      },
      {
        codigo: 'EQ-TAB-201',
        nombre: 'Tablero General BT-01',
        tipo: 'Tablero Eléctrico',
        marca: 'Schneider Electric',
        modelo: 'BlokSeT 4000A',
        numero_serie: 'SE-BT-2021-1904',
        sala_codigo: 'SALA-ELEC-02',
        criticidad: 'critica',
        estado: 'operativo',
        caracteristicas: [
          { nombre: 'Corriente nominal', valor: '4000 A' },
          { nombre: 'Tensión', valor: '400V AC' },
          { nombre: 'Grado IP', valor: 'IP54' }
        ],
        observaciones: 'Termografía reciente dentro de parámetros normales.'
      },
      {
        codigo: 'EQ-GEN-202',
        nombre: 'Grupo Electrógeno 500 kVA',
        tipo: 'Generador',
        marca: 'Caterpillar',
        modelo: 'DE550 GC',
        numero_serie: 'CAT-550-2020-3321',
        sala_codigo: 'SALA-ELEC-02',
        criticidad: 'critica',
        estado: 'operativo',
        caracteristicas: [
          { nombre: 'Potencia Standby', valor: '550 kVA' },
          { nombre: 'Combustible', valor: 'Diésel (Estanque 1200 L)' },
          { nombre: 'Transferencia', valor: 'Automática ATS' }
        ],
        observaciones: 'Prueba con carga programada mensualmente.'
      },
      {
        codigo: 'EQ-UPS-301',
        nombre: 'UPS Industrial Redundante 40 kVA',
        tipo: 'UPS',
        marca: 'APC by Schneider',
        modelo: 'Galaxy VS 40kVA',
        numero_serie: 'APC-GVS-2023-7741',
        sala_codigo: 'SALA-CTRL-03',
        criticidad: 'critica',
        estado: 'operativo',
        caracteristicas: [
          { nombre: 'Capacidad', valor: '40 kVA / 40 kW' },
          { nombre: 'Autonomía', valor: '25 min a carga nominal' },
          { nombre: 'Topología', valor: 'Doble conversión online' }
        ],
        observaciones: 'Banco de baterías al 98% de salud.'
      },
      {
        codigo: 'EQ-PLC-302',
        nombre: 'Rack PLC Maestro S7-1500',
        tipo: 'Controlador PLC',
        marca: 'Siemens',
        modelo: 'SIMATIC S7-1517',
        numero_serie: 'SIE-1517-2023-0192',
        sala_codigo: 'SALA-CTRL-03',
        criticidad: 'alta',
        estado: 'operativo',
        caracteristicas: [
          { nombre: 'Protocolo', valor: 'PROFINET / Modbus TCP' },
          { nombre: 'Redundancia', valor: 'CPU Dual H-System' },
          { nombre: 'Alimentación', valor: '24V DC Redundante' }
        ],
        observaciones: 'Respaldo de firmware actualizado.'
      },
      {
        codigo: 'EQ-BOM-401',
        nombre: 'Bomba Centrífuga Principal P-01',
        tipo: 'Bomba Hidráulica',
        marca: 'Grundfos',
        modelo: 'NK 100-200',
        numero_serie: 'GF-NK-2021-5520',
        sala_codigo: 'SALA-BOMB-04',
        criticidad: 'critica',
        estado: 'mantenimiento',
        caracteristicas: [
          { nombre: 'Caudal nominal', valor: '180 m³/h' },
          { nombre: 'Altura manométrica', valor: '45 mca' },
          { nombre: 'Potencia motor', valor: '37 kW' }
        ],
        observaciones: 'En cambio de sello mecánico y alineación láser.'
      },
      {
        codigo: 'EQ-BOM-402',
        nombre: 'Bomba de Respaldo P-02',
        tipo: 'Bomba Hidráulica',
        marca: 'Grundfos',
        modelo: 'NK 100-200',
        numero_serie: 'GF-NK-2021-5521',
        sala_codigo: 'SALA-BOMB-04',
        criticidad: 'alta',
        estado: 'operativo',
        caracteristicas: [
          { nombre: 'Caudal nominal', valor: '180 m³/h' },
          { nombre: 'Altura manométrica', valor: '45 mca' },
          { nombre: 'Potencia motor', valor: '37 kW' }
        ],
        observaciones: 'Operando como bomba primaria temporal mientras se interviene P-01.'
      },
      {
        codigo: 'EQ-CHI-501',
        nombre: 'Chiller Enfriado por Aire CH-01',
        tipo: 'Chiller HVAC',
        marca: 'York',
        modelo: 'YLAA0155',
        numero_serie: 'YK-155-2022-8840',
        sala_codigo: 'SALA-CLIM-05',
        criticidad: 'alta',
        estado: 'fuera_servicio',
        caracteristicas: [
          { nombre: 'Capacidad térmica', valor: '155 TR' },
          { nombre: 'Refrigerante', valor: 'R-410A (2 circuitos)' },
          { nombre: 'Temperatura agua', valor: '7 °C / 12 °C' }
        ],
        observaciones: 'Falla en transductor de presión de succión circuito B.'
      }
    ];

    const equipoMap = {};
    for (const eq of equiposData) {
      await client.query(
        `INSERT INTO equipos (
           codigo, nombre, tipo, marca, modelo, numero_serie, sala_id,
           criticidad, estado, caracteristicas, observaciones
         )
         VALUES (
           $1, $2, $3, $4, $5, $6, $7,
           $8, $9, $10::jsonb, $11
         )
         ON CONFLICT (codigo) DO NOTHING`,
        [
          eq.codigo,
          eq.nombre,
          eq.tipo,
          eq.marca,
          eq.modelo,
          eq.numero_serie,
          salaMap[eq.sala_codigo],
          eq.criticidad,
          eq.estado,
          JSON.stringify(eq.caracteristicas || []),
          eq.observaciones
        ]
      );
      const res = await client.query(
        'SELECT id, caracteristicas FROM equipos WHERE codigo = $1',
        [eq.codigo]
      );
      const row = res.rows[0];
      equipoMap[eq.codigo] = row.id;

      // Si el equipo ya existía sin características técnicas, poblarlas por defecto
      if (
        (!Array.isArray(row.caracteristicas) || row.caracteristicas.length === 0) &&
        eq.caracteristicas?.length > 0
      ) {
        await client.query('UPDATE equipos SET caracteristicas = $1::jsonb WHERE id = $2', [
          JSON.stringify(eq.caracteristicas),
          row.id
        ]);
      }
    }

    // 4. Registros iniciales (idempotente por código)
    const registrosData = [
      {
        codigo: 'REG-0001',
        sala_codigo: 'SALA-CLIM-05',
        equipo_codigo: 'EQ-CHI-501',
        prioridad: '1',
        estado: 'abierta',
        numero_aviso: 'AV-2026-1001',
        numero_tarjeta: 'MA-5012',
        tarjeta_color: 'roja',
        empresa_ejecutora: 'ClimaInd Servicios SpA',
        titulo: 'Detención por alarma de baja presión en circuito B',
        descripcion:
          'El chiller CH-01 registró falla de transductor de presión de succión y pasó a fuera de servicio automático. Se requiere reemplazo de sensor y verificación de carga de refrigerante.',
        responsable: 'Martín Rojas',
        created_by: userIds.operador,
        nota: 'Se deriva carga térmica temporal a unidad auxiliar y se solicita repuesto urgente a bodega.'
      },
      {
        codigo: 'REG-0002',
        sala_codigo: 'SALA-BOMB-04',
        equipo_codigo: 'EQ-BOM-401',
        prioridad: '1',
        estado: 'en_proceso',
        numero_aviso: 'AV-2026-1002',
        numero_tarjeta: 'MA-4088',
        tarjeta_color: 'roja',
        empresa_ejecutora: 'HidroTec Industrial Ltda.',
        titulo: 'Reemplazo de sello mecánico y alineación de eje',
        descripcion:
          'Intervención correctiva programada en bomba P-01 tras detectarse filtración menor y vibración sobre 4.5 mm/s en rodamiento lado motor.',
        responsable: 'Sofía Herrera',
        created_by: userIds.admin,
        nota: 'Sello mecánico instalado. Pendiente alineación láser y prueba hidrostática en vacío.'
      },
      {
        codigo: 'REG-0003',
        sala_codigo: 'SALA-COMP-01',
        equipo_codigo: 'EQ-SEC-102',
        prioridad: '2',
        estado: 'diferida',
        numero_aviso: 'AV-2026-1003',
        numero_tarjeta: 'MA-1094',
        tarjeta_color: 'azul',
        empresa_ejecutora: 'PServicios Mantenimiento',
        titulo: 'Desviación en temperatura de punto de rocío',
        descripcion:
          'Durante ronda vespertina el secador FD-120 marcó 8.4 °C de punto de rocío (umbral máximo 5 °C). Se solicita limpieza de condensador y revisión de válvula de drenaje.',
        responsable: 'Carlos Mendoza',
        created_by: userIds.operador,
        nota: 'Diferida hasta la ventana de parada programada de línea para limpieza del intercambiador.'
      },
      {
        codigo: 'REG-0004',
        sala_codigo: 'SALA-ELEC-02',
        equipo_codigo: 'EQ-TAB-201',
        prioridad: '2',
        estado: 'cerrada',
        numero_aviso: 'AV-2026-1004',
        numero_tarjeta: 'MA-2041',
        tarjeta_color: 'azul',
        empresa_ejecutora: 'ElectroSur Ingeniería S.A.',
        titulo: 'Inspección termográfica mensual de barras BT',
        descripcion:
          'Barrido termográfico completo en interruptores principales y barras de distribución. Temperaturas máximas registradas en 41 °C con carga al 72%.',
        responsable: 'Laura Paredes',
        created_by: userIds.admin,
        nota: 'Informe termográfico archivado sin puntos calientes anómalos.'
      },
      {
        codigo: 'REG-0005',
        sala_codigo: 'SALA-CTRL-03',
        equipo_codigo: 'EQ-UPS-301',
        prioridad: '3',
        estado: 'cerrada',
        numero_aviso: null,
        numero_tarjeta: null,
        tarjeta_color: null,
        empresa_ejecutora: 'PServicios Automatización',
        titulo: 'Verificación de autonomía y alarmas SNMP en UPS',
        descripcion:
          'Comprobación de transferencia a baterías, lectura de voltaje por celda y envío de alertas al servidor SCADA.',
        responsable: 'Diego Salazar',
        created_by: userIds.admin,
        nota: 'Validación completada al 100% sin observaciones.'
      }
    ];

    for (const reg of registrosData) {
      const existing = await client.query(
        'SELECT id, numero_tarjeta, tarjeta_color FROM registros WHERE codigo = $1',
        [reg.codigo]
      );
      if (existing.rowCount > 0) {
        const row = existing.rows[0];
        if (row.numero_tarjeta && !row.tarjeta_color && reg.tarjeta_color) {
          await client.query('UPDATE registros SET tarjeta_color = $1 WHERE id = $2', [
            reg.tarjeta_color,
            row.id
          ]);
        }
        continue;
      }

      const isClosed = reg.estado === 'cerrada';
      const inserted = await client.query(
        `INSERT INTO registros (
           codigo, sala_id, equipo_id, prioridad, estado,
           numero_aviso, numero_tarjeta, tarjeta_color, empresa_ejecutora,
           titulo, descripcion, responsable, fecha_cierre, created_by, updated_by
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $14)
         RETURNING id`,
        [
          reg.codigo,
          salaMap[reg.sala_codigo],
          reg.equipo_codigo ? equipoMap[reg.equipo_codigo] : null,
          reg.prioridad,
          reg.estado,
          reg.numero_aviso,
          reg.numero_tarjeta,
          reg.tarjeta_color,
          reg.empresa_ejecutora,
          reg.titulo,
          reg.descripcion,
          reg.responsable,
          isClosed ? new Date() : null,
          reg.created_by.id
        ]
      );

      const registroId = inserted.rows[0].id;

      await client.query(
        `INSERT INTO registro_historial (
           registro_id, estado_anterior, estado_nuevo, comentario, user_id, autor_nombre
         )
         VALUES ($1, NULL, 'abierta', 'Registro creado inicialmente en sistema PServicios.', $2, $3)`,
        [registroId, reg.created_by.id, reg.created_by.full_name]
      );

      if (reg.estado !== 'abierta') {
        await client.query(
          `INSERT INTO registro_historial (
             registro_id, estado_anterior, estado_nuevo, comentario, user_id, autor_nombre
           )
           VALUES ($1, 'abierta', $2, 'Actualización de estado durante seguimiento operativo.', $3, $4)`,
          [registroId, reg.estado, reg.created_by.id, reg.created_by.full_name]
        );
      }

      if (reg.nota) {
        await client.query(
          `INSERT INTO registro_notas (registro_id, user_id, autor_nombre, contenido)
           VALUES ($1, $2, $3, $4)`,
          [registroId, reg.created_by.id, reg.created_by.full_name, reg.nota]
        );
      }
    }

    // 5. Sincronizar la secuencia de correlativos REG-XXXX con el máximo existente
    const maxSeqRes = await client.query(
      `SELECT COALESCE(
         MAX(CAST(SUBSTRING(codigo FROM 5) AS INTEGER)),
         0
       ) AS max_num
       FROM registros
       WHERE codigo ~ '^REG-[0-9]+$'`
    );
    const maxNum = Number(maxSeqRes.rows[0]?.max_num || 0);
    if (maxNum > 0) {
      await client.query("SELECT setval('registro_codigo_seq', $1, true)", [maxNum]);
    } else {
      await client.query("SELECT setval('registro_codigo_seq', 1, false)");
    }

    // 6. Entregas de turno iniciales (solo si la tabla está vacía)
    const entregasCountRes = await client.query('SELECT COUNT(*)::int AS total FROM entregas_turno');
    if ((entregasCountRes.rows[0]?.total ?? 0) === 0) {
      const entregasSeed = [
        {
          turno: '8001',
          asunto: 'Control de presiones y ronda nocturna',
          mensaje:
            'Se entrega planta sin novedades eléctricas mayores. Queda pendiente seguimiento de temperatura en secador FD-120 al inicio del turno mañana.',
          estado: 'visto',
          autor: userIds.operador,
          nota: 'Recibido conforme por turno 8002, se programa revisión en primera ronda.'
        },
        {
          turno: '8002',
          asunto: 'Coordinación acceso contratista HidroTec',
          mensaje:
            'Personal de HidroTec ingresa a las 10:30 hrs para continuar trabajos en Sala de Bombeo. Permiso de trabajo validado en portería.',
          estado: 'realizado',
          autor: userIds.admin,
          nota: 'Ingreso coordinado y supervisión completada sin incidentes.'
        },
        {
          turno: '8003',
          asunto: 'Entrega de llaves y verificación de stock de tarjetas MA',
          mensaje:
            'Quedan 12 tarjetas MA rojas y 18 azules en tablero de control. Verificar reposición de sensor del Chiller CH-01 en el próximo turno.',
          estado: 'pendiente',
          autor: userIds.operador,
          nota: null
        }
      ];

      for (const item of entregasSeed) {
        const ins = await client.query(
          `INSERT INTO entregas_turno (
             fecha_turno, turno, asunto, mensaje, estado,
             created_by, created_by_nombre, updated_by, updated_by_nombre
           )
           VALUES (CURRENT_DATE, $1, $2, $3, $4, $5, $6, $5, $6)
           RETURNING id`,
          [
            item.turno,
            item.asunto,
            item.mensaje,
            item.estado,
            item.autor.id,
            item.autor.full_name
          ]
        );

        if (item.nota) {
          await client.query(
            `INSERT INTO entrega_turno_notas (entrega_id, user_id, autor_nombre, contenido)
             VALUES ($1, $2, $3, $4)`,
            [ins.rows[0].id, userIds.admin.id, userIds.admin.full_name, item.nota]
          );
        }
      }
    }

    return { seeded: true, maxRegistroNumber: maxNum };
  });
}

// Permite ejecutar `npm run seed` directamente desde CLI
const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);

if (isDirectRun) {
  (async () => {
    try {
      await waitForDatabase();
      await applySchema();
      const result = await runSeed();
      console.log('[SEED] Carga inicial completada correctamente:', result);
    } catch (error) {
      console.error('[SEED] Error al ejecutar seed:', error);
      process.exitCode = 1;
    } finally {
      await closePool();
    }
  })();
}
