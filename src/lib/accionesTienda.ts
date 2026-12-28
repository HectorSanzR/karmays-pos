'use server';

import { revalidatePath } from 'next/cache';
import { db, ahora } from './db';
import { SIGUIENTE_NUMERO, cajaAbierta } from './consultas';
import { enviarACocina } from './acciones';
import { origen } from './origen';
import { puede, usuarioActual } from './sesion';
import {
  configTienda,
  datosPago,
  pagosInstalados,
  productosTienda,
  tiendaRecibe,
  type ConfigTienda,
  type DatosPago,
  type ItemTienda,
} from './tienda';
import type { FormaPago, Usuario } from './tipos';

/* -------------------------------------------------------------- cliente -- */

/** Topes de lo que puede mandar alguien que no ha entrado con codigo. */
const MAX_LINEAS = 40;
const MAX_CANTIDAD = 20;
/** Por conexion el tope es holgado: con datos moviles muchos comparten IP. */
const MAX_POR_ORIGEN = 10;
const MAX_POR_TELEFONO = 2;
const VENTANA_MINUTOS = 15;

export interface EnvioTienda {
  /** Lo genera el celular: si reintenta por mala señal, no se crea dos veces. */
  token: string;
  tipo: 'domicilio' | 'llevar';
  nombre: string;
  telefono: string;
  direccion: string;
  notas: string;
  /** 'efectivo' es al recibir; los otros se pagan al enviar el pedido. */
  pago: 'efectivo' | keyof DatosPago;
  /** Lo que el cliente vio en pantalla, para no cobrarle otra cosa. */
  subtotal: number;
  valor_domicilio: number;
  items: { producto_id: number; cantidad: number; notas: string }[];
}

type Resultado = { ok: true } | { ok: false; error: string };

const texto = (v: unknown, tope: number) =>
  String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, tope);

/**
 * La unica escritura abierta a cualquiera. No confia en nada de lo que llega:
 * los precios y los nombres salen de la base.
 */
export async function enviarPedidoTienda(envio: EnvioTienda): Promise<Resultado> {
  const mal = (error: string): Resultado => ({ ok: false, error });

  const token = String(envio?.token ?? '');
  if (!/^[0-9a-f]{32}$/.test(token) || !Array.isArray(envio.items)) {
    return mal('Recarga la página e intenta otra vez.');
  }
  if (!(await tiendaRecibe())) {
    return mal('En este momento no estamos recibiendo pedidos por aquí.');
  }
  if (await db.get('SELECT 1 FROM pedidos_tienda WHERE token = ?', token)) return { ok: true };

  const config = await configTienda();
  const tipo = envio.tipo === 'domicilio' ? 'domicilio' : 'llevar';
  if (tipo === 'domicilio' ? !config.domicilio : !config.recoger) {
    return mal('Esa forma de entrega no está disponible ahora.');
  }

  const nombre = texto(envio.nombre, 80);
  const telefono = texto(envio.telefono, 20).replace(/\D/g, '');
  const direccion = texto(envio.direccion, 200);
  if (nombre.length < 2) return mal('Escribe tu nombre.');
  if (telefono.length < 10 || telefono.length > 13) {
    return mal('Revisa el celular: deben ser 10 números.');
  }
  if (tipo === 'domicilio' && direccion.length < 8) {
    return mal('Escribe la dirección completa, con el barrio.');
  }
  const medio = envio.pago === 'nequi' || envio.pago === 'bre_b' ? envio.pago : null;
  if (!medio && envio.pago !== 'efectivo') return mal('Elige cómo vas a pagar.');
  if (medio && !(await datosPago())[medio]) {
    return mal('Ese medio de pago no está disponible ahora. Elige otro.');
  }
  // Lo que se recoge se paga en el local, asi que ahi el efectivo no se anota.
  const forma: FormaPago | null = medio
    ? 'anticipado'
    : tipo === 'domicilio'
      ? 'efectivo_entrega'
      : null;

  if (envio.items.length === 0) return mal('Tu pedido está vacío.');
  if (envio.items.length > MAX_LINEAS) return mal('El pedido es muy grande. Llámanos.');

  const carta = new Map((await productosTienda()).map((p) => [p.id, p]));
  const items: ItemTienda[] = [];
  for (const i of envio.items) {
    const p = carta.get(Number(i?.producto_id));
    if (!p) return mal('Un producto de tu pedido se agotó. Recarga la página y revísalo.');
    const cantidad = Number(i.cantidad);
    if (!Number.isInteger(cantidad) || cantidad < 1 || cantidad > MAX_CANTIDAD) {
      return mal('Revisa las cantidades del pedido.');
    }
    items.push({
      producto_id: p.id,
      categoria: p.categoria,
      nombre: p.nombre,
      precio: p.precio,
      cantidad,
      notas: texto(i.notas, 140) || null,
    });
  }

  const subtotal = items.reduce((s, i) => s + i.precio * i.cantidad, 0);
  const valorDomicilio = tipo === 'domicilio' ? config.valor_domicilio : 0;
  if (subtotal !== envio.subtotal || valorDomicilio !== envio.valor_domicilio) {
    return mal('Los precios cambiaron. Recarga la página y revisa el total.');
  }

  const quien = await origen();
  const desde = new Date(Date.now() - VENTANA_MINUTOS * 60_000).toISOString();
  const previos = await db.get<{ del_origen: number; del_telefono: number }>(
    `SELECT COUNT(*) FILTER (WHERE origen = ?) AS del_origen,
            COUNT(*) FILTER (WHERE cliente_telefono = ? AND estado = 'nuevo') AS del_telefono
       FROM pedidos_tienda WHERE creado_en > ?`,
    quien,
    telefono,
    desde,
  );
  if (
    (previos?.del_origen ?? 0) >= MAX_POR_ORIGEN ||
    (previos?.del_telefono ?? 0) >= MAX_POR_TELEFONO
  ) {
    return mal('Ya tenemos pedidos tuyos por responder. Espera un momento o llámanos.');
  }

  await db.run(
    `INSERT INTO pedidos_tienda
         (token, tipo, cliente_nombre, cliente_telefono, cliente_direccion,
          cliente_notas, forma_pago, items, subtotal, valor_domicilio, origen, creado_en
          ${medio ? ', medio_pago' : ''})
     VALUES (?, ?, ?, ?, ?, ?, ?, ?::jsonb, ?, ?, ?, ?${medio ? ', ?' : ''})
     ON CONFLICT (token) DO NOTHING`,
    token,
    tipo,
    nombre,
    telefono,
    tipo === 'domicilio' ? direccion : null,
    tipo === 'domicilio' ? texto(envio.notas, 200) || null : null,
    forma,
    JSON.stringify(items),
    subtotal,
    valorDomicilio,
    quien,
    ahora(),
    ...(medio ? [medio] : []),
  );
  return { ok: true };
}

/* ---------------------------------------------------------------- local -- */

async function encargado(): Promise<Usuario | null> {
  const usuario = await usuarioActual();
  return usuario && puede(usuario, 'tienda') ? usuario : null;
}

export interface ResultadoAceptar {
  ok: boolean;
  error?: string;
  pedidoId?: number;
  /** Lo que se envio a cocina, para imprimir la comanda. */
  enviados?: number[];
}

/**
 * Convierte la solicitud en un pedido de verdad. Todo va en una sola sentencia:
 * si dos personas aceptan a la vez, solo una encuentra la fila en 'nuevo'.
 */
export async function aceptarPedidoTienda(
  id: number,
  minutos: number,
  valorDomicilio: number,
  aCocina: boolean,
): Promise<ResultadoAceptar> {
  const usuario = await encargado();
  if (!usuario) return { ok: false, error: 'Sin permiso' };

  const momento = ahora();
  const turno = (await cajaAbierta())?.id ?? null;
  const fila = await db.get<{ id: number }>(
    `WITH s AS (
       UPDATE pedidos_tienda
          SET estado = 'aceptado', minutos = ?, usuario_id = ?, respondido_en = ?
        WHERE id = ? AND estado = 'nuevo'
        RETURNING *
     ), p AS (
       INSERT INTO pedidos
         (tipo, estado, cliente_nombre, cliente_telefono, cliente_direccion,
          cliente_notas, forma_pago, valor_domicilio, usuario_id, creado_en,
          pedido_tienda_id, turno_id, numero)
       SELECT s.tipo, 'abierto', s.cliente_nombre, s.cliente_telefono,
              s.cliente_direccion, s.cliente_notas, s.forma_pago,
              CASE WHEN s.tipo = 'domicilio' THEN ?::int ELSE 0 END,
              s.usuario_id, s.respondido_en, s.id, ?::int, ${SIGUIENTE_NUMERO}
         FROM s
       RETURNING id
     ), i AS (
       INSERT INTO pedido_items
         (pedido_id, producto_id, nombre, precio_unit, cantidad, notas, creado_en)
       SELECT p.id, (e.v->>'producto_id')::int, e.v->>'nombre', (e.v->>'precio')::int,
              (e.v->>'cantidad')::int, e.v->>'notas', s.respondido_en
         FROM p, s, jsonb_array_elements(s.items) WITH ORDINALITY AS e(v, orden)
        ORDER BY e.orden
     )
     SELECT id FROM p`,
    Math.min(240, Math.max(5, Math.round(minutos) || 40)),
    usuario.id,
    momento,
    id,
    Math.max(0, Math.round(valorDomicilio) || 0),
    turno,
    turno,
  );
  if (!fila) {
    revalidatePath('/', 'layout');
    return { ok: false, error: 'Alguien más ya respondió este pedido.' };
  }

  const enviados = aCocina ? await enviarACocina(fila.id) : [];
  revalidatePath('/', 'layout');
  return { ok: true, pedidoId: fila.id, enviados };
}

export async function rechazarPedidoTienda(id: number, motivo: string): Promise<Resultado> {
  const usuario = await encargado();
  if (!usuario) return { ok: false, error: 'Sin permiso' };
  const fila = await db.get(
    `UPDATE pedidos_tienda
        SET estado = 'rechazado', motivo = ?, usuario_id = ?, respondido_en = ?
      WHERE id = ? AND estado = 'nuevo' RETURNING id`,
    texto(motivo, 200) || null,
    usuario.id,
    ahora(),
    id,
  );
  revalidatePath('/', 'layout');
  return fila ? { ok: true } : { ok: false, error: 'Alguien más ya respondió este pedido.' };
}

export async function guardarTienda(config: ConfigTienda): Promise<Resultado> {
  if (!(await encargado())) return { ok: false, error: 'Sin permiso' };
  await db.run(
    `UPDATE tienda_config
        SET abierta = ?, domicilio = ?, recoger = ?, valor_domicilio = ? WHERE id = 1`,
    config.abierta ? 1 : 0,
    config.domicilio ? 1 : 0,
    config.recoger ? 1 : 0,
    Math.max(0, Math.round(config.valor_domicilio) || 0),
  );
  revalidatePath('/', 'layout');
  return { ok: true };
}

/** Solo el administrador: quien cambie esto decide a que cuenta llega la plata. */
export async function guardarDatosPago(datos: DatosPago): Promise<Resultado> {
  const usuario = await usuarioActual();
  if (!usuario || !puede(usuario, 'usuarios')) return { ok: false, error: 'Sin permiso' };
  if (!(await pagosInstalados())) {
    return { ok: false, error: 'Falta actualizar la base de datos.' };
  }
  await db.run(
    'UPDATE tienda_config SET nequi = ?, llave_bre_b = ? WHERE id = 1',
    texto(datos.nequi, 30) || null,
    texto(datos.bre_b, 60) || null,
  );
  revalidatePath('/', 'layout');
  return { ok: true };
}

export async function mostrarEnTienda(productoId: number, si: boolean): Promise<Resultado> {
  if (!(await encargado())) return { ok: false, error: 'Sin permiso' };
  await db.run('UPDATE productos SET en_tienda = ? WHERE id = ?', si ? 1 : 0, productoId);
  revalidatePath('/', 'layout');
  return { ok: true };
}
