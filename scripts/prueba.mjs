/**
 * La app completa en este computador, con una base de datos de prueba propia.
 *   npm run dev      mientras se programa
 *   npm run prueba   como quedaria publicada
 *
 * No lee .env.local ni usa DATABASE_URL: la base vive en datos/prueba y solo
 * se puede abrir desde este mismo equipo. Para empezar de cero, se cierra y se
 * borra esa carpeta.
 */
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import EmbeddedPostgres from 'embedded-postgres';
import pg from 'pg';

const PUERTO_BASE = 5455;
const PUERTO_APP = 3000;
const DIRECCION = `http://localhost:${PUERTO_APP}`;
const CARPETA = path.join(process.cwd(), 'datos', 'prueba');
const URL_BASE = `postgresql://postgres:prueba@127.0.0.1:${PUERTO_BASE}/pos`;
// Lo que ya esta en el entorno le gana a .env.local, tambien dentro de Next.
const entorno = { ...process.env, DATABASE_URL: URL_BASE, POS_PRUEBA: '1' };

const correr = (...args) => {
  const r = spawnSync(process.execPath, args, { env: entorno, stdio: 'inherit' });
  if (r.status !== 0) throw new Error(`Fallo: ${args.join(' ')}`);
};

let ultimo = '';
const servidor = new EmbeddedPostgres({
  databaseDir: CARPETA,
  user: 'postgres',
  password: 'prueba',
  port: PUERTO_BASE,
  persistent: true,
  initdbFlags: ['--encoding=UTF8', '--locale=C'],
  postgresFlags: ['-c', 'listen_addresses=127.0.0.1'],
  onLog: (texto) => {
    ultimo = String(texto);
  },
});

let app;
let cerrando = false;
async function cerrar(codigo = 0) {
  if (cerrando) return;
  cerrando = true;
  app?.kill();
  await servidor.stop().catch(() => {});
  process.exit(codigo);
}
process.on('SIGINT', () => void cerrar());
process.on('SIGTERM', () => void cerrar());
process.on('SIGHUP', () => void cerrar());

try {
  // Con dos abiertas a la vez no se sabria cual contesta, ni con que datos.
  for (const equipo of ['localhost', '127.0.0.1']) {
    if (await fetch(`http://${equipo}:${PUERTO_APP}`).then(() => true, () => false)) {
      throw new Error(`Ya hay algo abierto en ${DIRECCION}. Ciérralo y vuelve a intentar.`);
    }
  }

  const primera = !fs.existsSync(path.join(CARPETA, 'PG_VERSION'));
  if (primera) {
    console.log('Creando la base de datos de prueba...');
    await servidor.initialise();
  }
  // Si la ventana anterior se cerro a la fuerza, la base puede seguir prendida.
  const sonda = new pg.Client({ connectionString: URL_BASE });
  const prendida = await sonda.connect().then(() => true, () => false);
  await sonda.end().catch(() => {});
  if (!prendida) await servidor.start();
  if (primera) await servidor.createDatabase('pos');

  correr('scripts/esquema.mjs');
  correr('scripts/cargar-carta.mjs');
  if (primera) {
    const db = new pg.Client({ connectionString: URL_BASE });
    await db.connect();
    const ya = new Date().toISOString();
    await db.query(
      "INSERT INTO usuarios (nombre, rol, codigo, creado_en) VALUES ('Prueba', 'admin', '1111', $1)",
      [ya],
    );
    await db.query('INSERT INTO caja_sesiones (base, abierta_en) VALUES (50000, $1)', [ya]);
    await db.query('UPDATE tienda_config SET abierta = 1');
    await db.end();
  }

  // Datos inventados, solo en esta base: en la real se escriben desde la app.
  const datos = new pg.Client({ connectionString: URL_BASE });
  await datos.connect();
  await datos.query(
    `UPDATE tienda_config SET nequi = COALESCE(nequi, '123456789'),
            llave_bre_b = COALESCE(llave_bre_b, '@prueba123')`,
  );
  // Sin un domiciliario no hay a quien despacharle los pedidos de prueba.
  await datos.query(
    `WITH d AS (
       INSERT INTO domiciliarios (nombre)
       SELECT 'Domiciliario de prueba' WHERE NOT EXISTS (SELECT 1 FROM domiciliarios)
       RETURNING id, nombre
     )
     INSERT INTO usuarios (nombre, rol, codigo, domiciliario_id, creado_en)
     SELECT nombre, 'domiciliario', '2222', id, $1 FROM d
     ON CONFLICT (codigo) DO NOTHING`,
    [new Date().toISOString()],
  );
  await datos.end();

  const next = 'node_modules/next/dist/bin/next';
  const programando = process.argv.includes('--dev');
  if (!programando) correr(next, 'build');
  app = spawn(
    process.execPath,
    [next, programando ? 'dev' : 'start', '-H', '127.0.0.1', '-p', String(PUERTO_APP)],
    { env: entorno, stdio: 'inherit' },
  );
  app.on('exit', (codigo) => void cerrar(codigo ?? 0));

  for (let i = 0; i < 60; i++) {
    if (await fetch(`${DIRECCION}/tienda`).then((r) => r.ok, () => false)) break;
    await new Promise((listo) => setTimeout(listo, 500));
  }
  if (process.argv.includes('--abrir') && process.platform === 'win32') {
    spawn('cmd', ['/c', 'start', '', `${DIRECCION}/tienda`], { stdio: 'ignore' });
  }

  console.log(`
  Tienda de los clientes:  ${DIRECCION}/tienda
  App del local:           ${DIRECCION}  (código 1111; domiciliario de prueba, 2222)

  Son datos de prueba: nada de esto llega a la base de datos real.
  Para apagarla, cierra esta ventana.
`);
} catch (e) {
  console.error(e?.message ?? `No se pudo abrir la base de prueba. ${ultimo}`);
  await cerrar(1);
}
