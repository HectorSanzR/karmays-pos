-- Esquema del POS en Postgres (Supabase).
-- Se corre una sola vez con: npm run db:esquema
-- Es idempotente: se puede volver a correr sin romper lo que ya existe.
--
-- Las fechas se guardan como texto ISO (2026-09-09T17:36:07.909Z), igual que
-- antes, para que la hora no dependa de la zona horaria del servidor.
-- La plata siempre son pesos enteros: nada de decimales.

CREATE TABLE IF NOT EXISTS categorias (
  id     integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
  nombre text NOT NULL UNIQUE,
  orden  integer NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS productos (
  id           integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
  categoria_id integer REFERENCES categorias(id),
  nombre       text NOT NULL,
  descripcion  text,
  precio       integer NOT NULL,
  activo       integer NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS ingredientes (
  id     integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
  nombre text NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS producto_ingredientes (
  producto_id    integer NOT NULL REFERENCES productos(id) ON DELETE CASCADE,
  ingrediente_id integer NOT NULL REFERENCES ingredientes(id) ON DELETE CASCADE,
  removible      integer NOT NULL DEFAULT 1,
  PRIMARY KEY (producto_id, ingrediente_id)
);

CREATE TABLE IF NOT EXISTS mesas (
  id        integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
  nombre    text NOT NULL UNIQUE,
  zona      text NOT NULL DEFAULT 'Salon',
  capacidad integer NOT NULL DEFAULT 4
);

CREATE TABLE IF NOT EXISTS domiciliarios (
  id       integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
  nombre   text NOT NULL UNIQUE,
  telefono text,
  activo   integer NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS usuarios (
  id              integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
  nombre          text NOT NULL,
  rol             text NOT NULL,
  codigo          text NOT NULL UNIQUE,
  telefono        text,
  domiciliario_id integer REFERENCES domiciliarios(id),
  activo          integer NOT NULL DEFAULT 1,
  creado_en       text NOT NULL
);

CREATE TABLE IF NOT EXISTS sesiones (
  token      text PRIMARY KEY,
  usuario_id integer NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  creada_en  text NOT NULL
);

-- Expuesto a internet, un codigo de 4 numeros se adivina probando. Aqui queda
-- el rastro de cada intento fallido para poder frenar a quien insiste.
CREATE TABLE IF NOT EXISTS intentos (
  id        integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
  origen    text NOT NULL,
  creado_en timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ix_intentos ON intentos (origen, creado_en DESC);

CREATE TABLE IF NOT EXISTS caja_sesiones (
  id           integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
  base         integer NOT NULL DEFAULT 0,
  abierta_en   text NOT NULL,
  cerrada_en   text,
  conteo_final integer,
  notas        text
);

CREATE TABLE IF NOT EXISTS pedidos (
  id                integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
  tipo              text NOT NULL,
  estado            text NOT NULL DEFAULT 'abierto',
  mesa_id           integer REFERENCES mesas(id),
  comensales        integer,
  cliente_nombre    text,
  cliente_telefono  text,
  cliente_direccion text,
  cliente_notas     text,
  repartidor        text,
  domiciliario_id   integer REFERENCES domiciliarios(id),
  valor_domicilio   integer NOT NULL DEFAULT 0,
  descuento         integer NOT NULL DEFAULT 0,
  propina           integer NOT NULL DEFAULT 0,
  caja_sesion_id    integer REFERENCES caja_sesiones(id),
  usuario_id        integer REFERENCES usuarios(id),
  creado_en         text NOT NULL,
  cerrado_en        text
);

CREATE TABLE IF NOT EXISTS pedido_items (
  id          integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
  pedido_id   integer NOT NULL REFERENCES pedidos(id) ON DELETE CASCADE,
  producto_id integer REFERENCES productos(id),
  nombre      text NOT NULL,
  precio_unit integer NOT NULL,
  cantidad    integer NOT NULL DEFAULT 1,
  notas       text,
  estado      text NOT NULL DEFAULT 'pendiente',
  creado_en   text NOT NULL
);

CREATE TABLE IF NOT EXISTS pagos (
  id             integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
  pedido_id      integer NOT NULL REFERENCES pedidos(id) ON DELETE CASCADE,
  metodo         text NOT NULL,
  monto          integer NOT NULL,
  recibido       integer,
  cambio         integer,
  referencia     text,
  caja_sesion_id integer REFERENCES caja_sesiones(id),
  usuario_id     integer REFERENCES usuarios(id),
  creado_en      text NOT NULL
);

-- El numero que ve la gente. El id sigue siendo la llave interna, pero en el
-- mostrador se habla de "la orden 3": un consecutivo que arranca de nuevo en
-- cada turno de caja, para que no se confundan los dias.
ALTER TABLE pedidos ADD COLUMN IF NOT EXISTS numero integer;
-- Turno en el que se tomo el pedido, que es el que define su serie de
-- numeracion. Distinto de caja_sesion_id, que es el turno donde se cobro.
ALTER TABLE pedidos ADD COLUMN IF NOT EXISTS turno_id integer REFERENCES caja_sesiones(id);

-- Los pedidos que ya existian se numeran de una vez, por turno y en el orden
-- en que se tomaron.
WITH numerados AS (
  SELECT id,
         ROW_NUMBER() OVER (PARTITION BY COALESCE(caja_sesion_id, 0) ORDER BY id) AS n
    FROM pedidos
   WHERE numero IS NULL
)
UPDATE pedidos p
   SET numero = numerados.n,
       turno_id = COALESCE(p.turno_id, p.caja_sesion_id)
  FROM numerados
 WHERE numerados.id = p.id;

-- La foto del comprobante de un pago digital: la pantalla de Nequi, Bre-B o
-- la transferencia. Se guarda en la base para no depender de otro servicio;
-- la aplicacion la achica antes de subirla.
CREATE TABLE IF NOT EXISTS comprobantes (
  id         integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
  pedido_id  integer NOT NULL REFERENCES pedidos(id) ON DELETE CASCADE,
  pago_id    integer REFERENCES pagos(id) ON DELETE SET NULL,
  mime       text NOT NULL,
  bytes      bytea NOT NULL,
  tamano     integer NOT NULL,
  nota       text,
  usuario_id integer REFERENCES usuarios(id),
  creado_en  text NOT NULL
);

-- Como va a pagar el cliente de un domicilio, preguntado al tomar el pedido:
-- 'efectivo_entrega', 'digital_entrega' o 'anticipado'. Es lo acordado, no el
-- pago: el pago solo existe cuando alguien recibe la plata.
ALTER TABLE pedidos ADD COLUMN IF NOT EXISTS forma_pago text;

-- El efectivo que un domiciliario cobro en la calle y ya entrego en caja. Va
-- por turno y puede ser en varias entregas. Una entrega mal anotada no se
-- borra, se anula: queda el rastro de quien la recibio.
CREATE TABLE IF NOT EXISTS entregas_efectivo (
  id              integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
  domiciliario_id integer NOT NULL REFERENCES domiciliarios(id),
  caja_sesion_id  integer NOT NULL REFERENCES caja_sesiones(id),
  monto           integer NOT NULL,
  usuario_id      integer REFERENCES usuarios(id),
  creado_en       text NOT NULL,
  anulada_en      text
);

-- Los domicilios que el cliente pago por medios digitales o en el local los
-- tiene el negocio, y se los paga al domiciliario de una de estas formas:
-- 'descuento' (los saca del efectivo que entrega), 'caja' (efectivo del cajon)
-- o 'digital'. Queda escrito para no pagarlos dos veces.
CREATE TABLE IF NOT EXISTS pagos_domiciliario (
  id              integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
  domiciliario_id integer NOT NULL REFERENCES domiciliarios(id),
  caja_sesion_id  integer NOT NULL REFERENCES caja_sesiones(id),
  forma           text NOT NULL,
  monto           integer NOT NULL,
  usuario_id      integer REFERENCES usuarios(id),
  creado_en       text NOT NULL,
  anulada_en      text
);

-- La tienda online. Lo que manda un cliente NO es un pedido todavia: queda
-- aqui hasta que alguien del local lo acepta, y solo entonces se crea el pedido
-- con su numero. Asi, lo que llegue de internet no toca la caja ni las cuentas.
-- `items` guarda el precio que vio el cliente: [{producto_id, categoria,
-- nombre, precio, cantidad, notas}]. `token` es la llave con la que el cliente
-- mira su pedido.
CREATE TABLE IF NOT EXISTS pedidos_tienda (
  id                integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
  token             text NOT NULL UNIQUE,
  tipo              text NOT NULL,
  estado            text NOT NULL DEFAULT 'nuevo',
  cliente_nombre    text NOT NULL,
  cliente_telefono  text NOT NULL,
  cliente_direccion text,
  cliente_notas     text,
  forma_pago        text,
  items             jsonb NOT NULL,
  subtotal          integer NOT NULL,
  valor_domicilio   integer NOT NULL DEFAULT 0,
  minutos           integer,
  motivo            text,
  origen            text,
  usuario_id        integer REFERENCES usuarios(id),
  creado_en         text NOT NULL,
  respondido_en     text
);

-- La captura del pago que sube el cliente, una por solicitud. Al confirmar el
-- pago pasa a `comprobantes`. `rechazada_en`: el dinero no aparecio y se le
-- pidio otra.
CREATE TABLE IF NOT EXISTS capturas_tienda (
  pedido_tienda_id integer PRIMARY KEY REFERENCES pedidos_tienda(id) ON DELETE CASCADE,
  mime             text NOT NULL,
  bytes            bytea NOT NULL,
  tamano           integer NOT NULL,
  intentos         integer NOT NULL DEFAULT 1,
  creado_en        text NOT NULL,
  rechazada_en     text
);

-- Una sola fila. Arranca cerrada: se enciende desde la aplicacion.
CREATE TABLE IF NOT EXISTS tienda_config (
  id              integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  abierta         integer NOT NULL DEFAULT 0,
  domicilio       integer NOT NULL DEFAULT 1,
  recoger         integer NOT NULL DEFAULT 1,
  valor_domicilio integer NOT NULL DEFAULT 5000
);
-- A donde paga el cliente. Vacio: esa opcion no le sale.
ALTER TABLE tienda_config ADD COLUMN IF NOT EXISTS nequi text;
ALTER TABLE tienda_config ADD COLUMN IF NOT EXISTS llave_bre_b text;
-- 'nequi' o 'bre_b' si eligio pagar al enviar el pedido.
ALTER TABLE pedidos_tienda ADD COLUMN IF NOT EXISTS medio_pago text;
INSERT INTO tienda_config (id) VALUES (1) ON CONFLICT DO NOTHING;

-- De que solicitud de la tienda salio el pedido. Unico: no se acepta dos veces.
ALTER TABLE pedidos ADD COLUMN IF NOT EXISTS pedido_tienda_id integer UNIQUE REFERENCES pedidos_tienda(id);
-- Para esconder de la tienda lo que se agoto, sin quitarlo de la carta.
ALTER TABLE productos ADD COLUMN IF NOT EXISTS en_tienda integer NOT NULL DEFAULT 1;

CREATE INDEX IF NOT EXISTS ix_tienda_estado ON pedidos_tienda (estado, id);
CREATE INDEX IF NOT EXISTS ix_pagos_domi_caja ON pagos_domiciliario (caja_sesion_id, domiciliario_id);
CREATE INDEX IF NOT EXISTS ix_entregas_caja ON entregas_efectivo (caja_sesion_id, domiciliario_id);
CREATE INDEX IF NOT EXISTS ix_comprobantes_pedido ON comprobantes (pedido_id);
CREATE INDEX IF NOT EXISTS ix_pedidos_turno  ON pedidos (turno_id, numero);
CREATE INDEX IF NOT EXISTS ix_pedidos_estado ON pedidos (estado);
CREATE INDEX IF NOT EXISTS ix_pedidos_domi   ON pedidos (domiciliario_id, estado);
CREATE INDEX IF NOT EXISTS ix_pedidos_mesa   ON pedidos (mesa_id, estado);
CREATE INDEX IF NOT EXISTS ix_pedidos_caja   ON pedidos (caja_sesion_id);
CREATE INDEX IF NOT EXISTS ix_items_pedido   ON pedido_items (pedido_id);
CREATE INDEX IF NOT EXISTS ix_pagos_pedido   ON pagos (pedido_id);
CREATE INDEX IF NOT EXISTS ix_pagos_caja     ON pagos (caja_sesion_id);

-- Un salon de arranque, solo si no hay ninguna mesa todavia. Se renombran, se
-- agregan o se quitan segun como sea el local de verdad.
INSERT INTO mesas (nombre, zona, capacidad)
SELECT * FROM (VALUES
  ('Mesa 1', 'Salon', 4),
  ('Mesa 2', 'Salon', 4),
  ('Mesa 3', 'Salon', 4),
  ('Mesa 4', 'Salon', 4),
  ('Mesa 5', 'Salon', 4),
  ('Mesa 6', 'Salon', 4),
  ('Mesa 7', 'Salon', 6),
  ('Mesa 8', 'Salon', 6),
  ('Terraza 1', 'Terraza', 4),
  ('Terraza 2', 'Terraza', 4),
  ('Terraza 3', 'Terraza', 4),
  ('Terraza 4', 'Terraza', 4),
  ('Barra 1', 'Barra', 2),
  ('Barra 2', 'Barra', 2)
) AS nuevas(nombre, zona, capacidad)
WHERE NOT EXISTS (SELECT 1 FROM mesas);

-- Solo aplica en Supabase: alli la base queda ademas detras de una API publica
-- y sin esto la llave anonima alcanzaria para leer las ventas. El POS entra
-- con la contraseña del proyecto y no se ve afectado. En Neon o en cualquier
-- Postgres sin API publica no existe el rol 'anon' y este bloque no hace nada.
DO $$
DECLARE t text;
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    FOREACH t IN ARRAY ARRAY[
      'categorias', 'productos', 'ingredientes', 'producto_ingredientes',
      'mesas', 'domiciliarios', 'usuarios', 'sesiones', 'intentos',
      'caja_sesiones', 'pedidos', 'pedido_items', 'pagos', 'comprobantes',
      'entregas_efectivo', 'pagos_domiciliario', 'pedidos_tienda',
      'tienda_config', 'capturas_tienda'
    ] LOOP
      EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    END LOOP;
  END IF;
END $$;
