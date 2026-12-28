'use server';

import { randomUUID } from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { db, ahora } from './db';
import {
  baseAlDia,
  cajaAbierta,
  efectivoDomiciliarios,
  obtenerPedido,
  pedidoAbiertoDeMesa,
  resumenCaja,
  type FormaPagoDomi,
} from './consultas';
import { FORMAS_PAGO, dinero } from './formato';
import {
  COOKIE,
  PERMISOS,
  generarCodigo,
  hayUsuarios,
  puede,
  usuarioActual,
  type Seccion,
} from './sesion';
import type { FormaPago, MetodoPago, Rol, TipoPedido, Usuario } from './tipos';

/**
 * Las pantallas ya esconden lo que no le toca a cada rol, pero una accion del
 * servidor se puede llamar sin pasar por la pantalla. Por eso cada una exige
 * aqui el permiso: basta con tener una de las secciones.
 */
async function autorizar(...secciones: Seccion[]): Promise<Usuario> {
  const usuario = await usuarioActual();
  if (!usuario) redirect('/entrar');
  if (!secciones.some((s) => puede(usuario, s))) throw new Error('Sin permiso');
  return usuario;
}

/** Quien puede tomar o tocar un pedido, segun el tipo. */
async function autorizarPedido(pedidoId: number): Promise<Usuario> {
  const fila = await db.get<{ tipo: TipoPedido }>(
    'SELECT tipo FROM pedidos WHERE id = ?',
    pedidoId,
  );
  if (!fila) throw new Error('Pedido no encontrado');
  return autorizar(fila.tipo === 'mesa' ? 'mesas' : 'domicilios');
}

async function autorizarItem(itemId: number): Promise<Usuario | null> {
  const fila = await db.get<{ pedido_id: number }>(
    'SELECT pedido_id FROM pedido_items WHERE id = ?',
    itemId,
  );
  return fila ? autorizarPedido(fila.pedido_id) : null;
}

function refrescar() {
  revalidatePath('/', 'layout');
}

/* -------------------------------------------------------- abrir pedidos -- */

/**
 * El consecutivo que ve la gente. Se calcula dentro del mismo INSERT para que
 * dos pedidos tomados a la vez no se lleven el mismo numero, y arranca de
 * nuevo en cada turno de caja: asi el lunes y el martes no tienen dos "orden
 * 5" que se confundan.
 */
const SIGUIENTE_NUMERO = `(SELECT COALESCE(MAX(numero), 0) + 1 FROM pedidos
     WHERE turno_id IS NOT DISTINCT FROM ?)`;

/** Abre la mesa si esta libre y devuelve el id del pedido. Idempotente. */
export async function abrirMesa(mesaId: number, comensales = 2): Promise<number> {
  await autorizar('mesas');
  const existente = await pedidoAbiertoDeMesa(mesaId);
  if (existente) return existente;

  const turno = (await cajaAbierta())?.id ?? null;
  const id = await db.run(
    `INSERT INTO pedidos
       (tipo, estado, mesa_id, comensales, usuario_id, creado_en, turno_id, numero)
     VALUES ('mesa', 'abierto', ?, ?, ?, ?, ?, ${SIGUIENTE_NUMERO})
     RETURNING id`,
    mesaId,
    comensales,
    (await usuarioActual())?.id ?? null,
    ahora(),
    turno,
    turno,
  );
  refrescar();
  return id!;
}

export async function irAMesa(formData: FormData) {
  const mesaId = Number(formData.get('mesa_id'));
  const comensales = Number(formData.get('comensales') || 2);
  const id = await abrirMesa(mesaId, comensales);
  redirect(`/pedido/${id}`);
}

/** Anota lo acordado con el cliente, si la base ya tiene donde guardarlo. */
async function guardarFormaPago(pedidoId: number, forma: unknown) {
  const valida = FORMAS_PAGO.find(([v]) => v === forma)?.[0] as FormaPago | undefined;
  if (!valida || !(await baseAlDia())) return;
  await db.run('UPDATE pedidos SET forma_pago = ? WHERE id = ?', valida, pedidoId);
}

export async function crearPedidoDirecto(formData: FormData) {
  const tipo: TipoPedido = formData.get('tipo') === 'llevar' ? 'llevar' : 'domicilio';
  await autorizar(tipo === 'llevar' ? 'llevar' : 'domicilios');
  const turno = (await cajaAbierta())?.id ?? null;
  const id = await db.run(
    `INSERT INTO pedidos
         (tipo, estado, cliente_nombre, cliente_telefono, cliente_direccion,
          cliente_notas, valor_domicilio, usuario_id, creado_en,
          turno_id, numero)
       VALUES (?, 'abierto', ?, ?, ?, ?, ?, ?, ?, ?, ${SIGUIENTE_NUMERO})
     RETURNING id`,
    tipo,
    String(formData.get('cliente_nombre') || '').trim() || null,
    String(formData.get('cliente_telefono') || '').trim() || null,
    String(formData.get('cliente_direccion') || '').trim() || null,
    String(formData.get('cliente_notas') || '').trim() || null,
    Number(formData.get('valor_domicilio') || 0),
    (await usuarioActual())?.id ?? null,
    ahora(),
    turno,
    turno,
  );
  await guardarFormaPago(id!, formData.get('forma_pago'));
  refrescar();
  redirect(`/pedido/${id}`);
}

/* ---------------------------------------------------------------- items -- */

export async function agregarItem(
  pedidoId: number,
  productoId: number,
  cantidad = 1,
  notas = '',
) {
  await autorizarPedido(pedidoId);
  const p = await db.get('SELECT nombre, precio FROM productos WHERE id = ?', productoId) as unknown as { nombre: string; precio: number } | undefined;
  if (!p) throw new Error('Producto no encontrado');

  const limpias = notas.trim();

  // Si ya existe una linea identica y aun no se envia a cocina, solo suma.
  const igual = await db.get(`SELECT id, cantidad FROM pedido_items
        WHERE pedido_id = ? AND producto_id = ? AND estado = 'pendiente'
          AND COALESCE(notas, '') = ?
        LIMIT 1`, pedidoId, productoId, limpias) as unknown as
    | { id: number; cantidad: number }
    | undefined;

  if (igual) {
    await db.run('UPDATE pedido_items SET cantidad = cantidad + ? WHERE id = ?', 
      cantidad,
      igual.id,
    );
  } else {
    await db.run(`INSERT INTO pedido_items
         (pedido_id, producto_id, nombre, precio_unit, cantidad, notas, creado_en)
       VALUES (?, ?, ?, ?, ?, ?, ?)`, pedidoId, productoId, p.nombre, p.precio, cantidad, limpias || null, ahora());
  }
  refrescar();
}

export async function cambiarCantidad(itemId: number, delta: number) {
  if (!(await autorizarItem(itemId))) return;
  const it = await db.get(
    'SELECT pedido_id, producto_id, cantidad, notas, estado FROM pedido_items WHERE id = ?',
    itemId,
  ) as unknown as
    | {
        pedido_id: number;
        producto_id: number | null;
        cantidad: number;
        notas: string | null;
        estado: string;
      }
    | undefined;
  if (!it) return;

  // Lo que ya salio en una comanda no se aumenta ahi mismo: cocina no se
  // enteraria. El extra entra como linea nueva, sin enviar.
  if (delta > 0 && it.estado === 'enviado' && it.producto_id) {
    await agregarItem(it.pedido_id, it.producto_id, delta, it.notas ?? '');
    return;
  }

  const nueva = it.cantidad + delta;
  if (nueva <= 0) {
    await db.run('DELETE FROM pedido_items WHERE id = ?', itemId);
  } else {
    await db.run('UPDATE pedido_items SET cantidad = ? WHERE id = ?', nueva, itemId);
  }
  refrescar();
}

export async function quitarItem(itemId: number) {
  if (!(await autorizarItem(itemId))) return;
  await db.run('DELETE FROM pedido_items WHERE id = ?', itemId);
  refrescar();
}

export async function editarNotas(itemId: number, notas: string) {
  if (!(await autorizarItem(itemId))) return;
  await db.run('UPDATE pedido_items SET notas = ? WHERE id = ?', 
    notas.trim() || null,
    itemId,
  );
  refrescar();
}

/* -------------------------------------------------------------- pedidos -- */

/**
 * Marca lo pendiente como enviado y devuelve esas lineas: son las que van en
 * la comanda, para que una adicion no repita lo que cocina ya tiene.
 */
export async function enviarACocina(pedidoId: number): Promise<number[]> {
  await autorizarPedido(pedidoId);
  const enviados = await db.all<{ id: number }>(`UPDATE pedido_items SET estado = 'enviado'
      WHERE pedido_id = ? AND estado = 'pendiente' RETURNING id`, pedidoId);
  await db.run(`UPDATE pedidos SET estado = 'en_cocina'
      WHERE id = ? AND estado = 'abierto'`, pedidoId);
  refrescar();
  return enviados.map((f) => f.id);
}

export async function cambiarEstadoPedido(pedidoId: number, estado: string) {
  if (!['abierto', 'en_cocina', 'listo', 'en_camino', 'entregado'].includes(estado)) return;
  // El domiciliario mueve solo los suyos.
  const quien = await usuarioActual();
  const suyo =
    !!quien?.domiciliario_id &&
    (await obtenerPedido(pedidoId))?.domiciliario_id === quien.domiciliario_id;
  if (!suyo) await autorizarPedido(pedidoId);

  // Al marcar entregado un domicilio que ya estaba pagado por adelantado, no
  // queda nada pendiente: se cierra solo, sin obligar a nadie a cobrar algo
  // que ya se cobro.
  if (estado === 'entregado') {
    const pedido = await obtenerPedido(pedidoId);
    if (pedido && pedido.cuenta.saldo <= 0 && pedido.items.length > 0) {
      await db.run(
        `UPDATE pedidos SET estado = 'pagado', cerrado_en = ?, caja_sesion_id = ?
          WHERE id = ?`,
        ahora(),
        pedido.caja_sesion_id ?? (await cajaAbierta())?.id ?? null,
        pedidoId,
      );
      refrescar();
      return;
    }
  }

  await db.run('UPDATE pedidos SET estado = ? WHERE id = ?', estado, pedidoId);
  refrescar();
}

export async function actualizarPedido(formData: FormData) {
  const id = Number(formData.get('pedido_id'));
  await autorizarPedido(id);
  await db.run(`UPDATE pedidos
        SET cliente_nombre    = ?,
            cliente_telefono  = ?,
            cliente_direccion = ?,
            cliente_notas     = ?,
            domiciliario_id   = ?,
            valor_domicilio   = ?,
            descuento         = ?,
            comensales        = ?
      WHERE id = ?`, 
    String(formData.get('cliente_nombre') || '').trim() || null,
    String(formData.get('cliente_telefono') || '').trim() || null,
    String(formData.get('cliente_direccion') || '').trim() || null,
    String(formData.get('cliente_notas') || '').trim() || null,
    Number(formData.get('domiciliario_id')) || null,
    Number(formData.get('valor_domicilio') || 0),
    Number(formData.get('descuento') || 0),
    Number(formData.get('comensales') || 0) || null,
    id,
  );
  await guardarFormaPago(id, formData.get('forma_pago'));
  refrescar();
}

export async function anularPedido(pedidoId: number) {
  await autorizarPedido(pedidoId);
  await db.run(`UPDATE pedidos SET estado = 'anulado', cerrado_en = ?, caja_sesion_id = ?
      WHERE id = ?`, ahora(), (await cajaAbierta())?.id ?? null, pedidoId);
  refrescar();
  redirect('/');
}

/** El cliente recogio su pedido para llevar. Solo si ya esta pagado. */
export async function entregarParaLlevar(
  pedidoId: number,
): Promise<{ ok: boolean; error?: string }> {
  const usuario = await usuarioActual();
  if (!usuario || !puede(usuario, 'llevar')) return { ok: false, error: 'Sin permiso' };
  const pedido = await obtenerPedido(pedidoId);
  if (!pedido || pedido.tipo !== 'llevar') return { ok: false, error: 'Pedido no encontrado' };
  if (pedido.estado === 'pagado' || pedido.estado === 'anulado') return { ok: true };
  if (pedido.items.length === 0) return { ok: false, error: 'El pedido no tiene productos' };
  if (pedido.cuenta.saldo > 0) {
    return { ok: false, error: `Falta cobrar ${dinero(pedido.cuenta.saldo)}` };
  }
  await cambiarEstadoPedido(pedidoId, 'entregado');
  return { ok: true };
}

/**
 * El cliente paga en efectivo en la puerta: aqui no se registra ningun pago,
 * para que le salga por cobrar al domiciliario y la plata quede a su nombre.
 */
export async function dejarCobroAlDomiciliario(pedidoId: number) {
  const usuario = await usuarioActual();
  if (!usuario || !puede(usuario, 'cobrar')) return;
  await guardarFormaPago(pedidoId, 'efectivo_entrega');
  refrescar();
  redirect('/asignacion');
}

/* ---------------------------------------------------------------- acceso -- */

export interface ResultadoEntrar {
  ok: boolean;
  error?: string;
}

/** Cuantos intentos fallidos se le permiten a un mismo origen, y en cuanto. */
const TOPE_INTENTOS = 8;
const VENTANA_MINUTOS = 15;

/**
 * De donde viene la peticion. En Netlify la IP real llega en cabecera; si no
 * hay ninguna, todos caen en el mismo cubo, que es el lado seguro.
 */
async function origen(): Promise<string> {
  const h = await headers();
  return (
    h.get('x-nf-client-connection-ip') ??
    h.get('x-forwarded-for')?.split(',')[0]?.trim() ??
    'desconocido'
  );
}

export async function entrar(formData: FormData): Promise<ResultadoEntrar> {
  const codigo = String(formData.get('codigo') || '').trim();
  if (!/^\d{4}$/.test(codigo)) return { ok: false, error: 'El código son 4 números' };

  // Un codigo de 4 numeros son 10.000 combinaciones: en internet eso se prueba
  // entero en minutos si no se frena a quien insiste.
  const quien = await origen();
  const { fallidos } = (await db.get(
    `SELECT COUNT(*) AS fallidos FROM intentos
      WHERE origen = ? AND creado_en > now() - make_interval(mins => ?)`,
    quien,
    VENTANA_MINUTOS,
  )) as { fallidos: number };

  if (fallidos >= TOPE_INTENTOS) {
    return {
      ok: false,
      error: `Demasiados intentos. Espera ${VENTANA_MINUTOS} minutos.`,
    };
  }

  const usuario = await db.get('SELECT id, rol FROM usuarios WHERE codigo = ? AND activo = 1', codigo) as unknown as { id: number; rol: Rol } | undefined;

  if (!usuario) {
    await db.run('INSERT INTO intentos (origen) VALUES (?)', quien);
    // Se barre lo viejo aqui mismo: sin cron y sin que la tabla crezca.
    await db.run("DELETE FROM intentos WHERE creado_en < now() - interval '1 day'");

    // Mismo mensaje si el codigo no existe o si esta deshabilitado: no hay
    // por que ayudar a adivinar codigos ajenos.
    return { ok: false, error: 'Código incorrecto o sin acceso hoy' };
  }

  // Entro bien: se le limpia el contador para no castigarlo por dedazos.
  await db.run('DELETE FROM intentos WHERE origen = ?', quien);

  const token = randomUUID();
  await db.run('INSERT INTO sesiones (token, usuario_id, creada_en) VALUES (?, ?, ?)', 
    token,
    usuario.id,
    ahora(),
  );

  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60 * 18,
  });

  redirect(PERMISOS[usuario.rol].inicio);
}

export async function salir() {
  const galletas = await cookies();
  const token = galletas.get(COOKIE)?.value;
  if (token) await db.run('DELETE FROM sesiones WHERE token = ?', token);
  galletas.delete(COOKIE);
  redirect('/entrar');
}

/** Solo funciona mientras no exista ningun usuario: el arranque del sistema. */
export async function crearAdminInicial(formData: FormData): Promise<ResultadoEntrar> {
  if (await hayUsuarios()) return { ok: false, error: 'El sistema ya está configurado' };

  const nombre = String(formData.get('nombre') || '').trim();
  const codigo = String(formData.get('codigo') || '').trim();
  if (!nombre) return { ok: false, error: 'Escribe tu nombre' };
  if (!/^\d{4}$/.test(codigo)) return { ok: false, error: 'El código son 4 números' };

  await db.run(`INSERT INTO usuarios (nombre, rol, codigo, creado_en)
     VALUES (?, 'admin', ?, ?)`, nombre, codigo, ahora());

  refrescar();
  return { ok: true };
}

/* -------------------------------------------------------------- usuarios -- */

export async function crearUsuario(formData: FormData) {
  const nombre = String(formData.get('nombre') || '').trim();
  const rol = String(formData.get('rol') || '') as Rol;
  if (!nombre || !PERMISOS[rol]) return;
  // Despacho y caja pueden dar de alta domiciliarios, y a nadie mas.
  await autorizar('usuarios', ...(rol === 'domiciliario' ? ['domiciliarios' as const] : []));

  const telefono = String(formData.get('telefono') || '').trim() || null;
  const codigo = await generarCodigo();

  // Un domiciliario necesita ademas su ficha, que es a la que se le amarran
  // los pedidos.
  let domiciliarioId: number | null = null;
  if (rol === 'domiciliario') {
    await db.run(`INSERT INTO domiciliarios (nombre, telefono) VALUES (?, ?)
       ON CONFLICT (nombre) DO UPDATE SET activo = 1, telefono = excluded.telefono`, nombre, telefono);
    const fila = await db.get('SELECT id FROM domiciliarios WHERE nombre = ?', nombre) as unknown as { id: number };
    domiciliarioId = fila.id;
  }

  await db.run(`INSERT INTO usuarios (nombre, rol, codigo, telefono, domiciliario_id, creado_en)
     VALUES (?, ?, ?, ?, ?, ?)`, nombre, rol, codigo, telefono, domiciliarioId, ahora());

  refrescar();
}

/** El permiso del dia: al apagarlo, la sesion abierta deja de servir. */
export async function activarUsuario(id: number, activo: boolean) {
  await autorizar('usuarios');
  await db.run('UPDATE usuarios SET activo = ? WHERE id = ?', activo ? 1 : 0, id);
  if (!activo) await db.run('DELETE FROM sesiones WHERE usuario_id = ?', id);

  const fila = await db.get('SELECT domiciliario_id FROM usuarios WHERE id = ?', id) as unknown as { domiciliario_id: number | null } | undefined;
  if (fila?.domiciliario_id) {
    await db.run('UPDATE domiciliarios SET activo = ? WHERE id = ?', 
      activo ? 1 : 0,
      fila.domiciliario_id,
    );
  }
  refrescar();
}

/** Si a alguien se le fue el codigo de las manos, se cambia y se le pasa otro. */
export async function regenerarCodigo(id: number) {
  await autorizar('usuarios');
  await db.run('UPDATE usuarios SET codigo = ? WHERE id = ?', await generarCodigo(), id);
  await db.run('DELETE FROM sesiones WHERE usuario_id = ?', id);
  refrescar();
}

/* -------------------------------------------------------- domiciliarios -- */

/** Asigna o desasigna (domiciliarioId = null) el pedido. */
export async function asignarDomiciliario(
  pedidoId: number,
  domiciliarioId: number | null,
) {
  await autorizar('asignacion');
  await db.run('UPDATE pedidos SET domiciliario_id = ? WHERE id = ?', 
    domiciliarioId,
    pedidoId,
  );
  refrescar();
}

/** Asignar y despachar en un solo gesto: es lo que se hace al entregarle
 *  la bolsa al domiciliario. */
export async function despachar(pedidoId: number, domiciliarioId: number) {
  await autorizar('asignacion');
  await db.run(`UPDATE pedidos SET domiciliario_id = ?, estado = 'en_camino' WHERE id = ?`, domiciliarioId, pedidoId);
  refrescar();
}

export async function activarDomiciliario(id: number, activo: boolean) {
  await autorizar('domiciliarios');
  await db.run('UPDATE domiciliarios SET activo = ? WHERE id = ?', activo ? 1 : 0, id);
  refrescar();
}

/* -------------------------------------------------------------- recaudo -- */

export async function fijarPropina(pedidoId: number, monto: number) {
  await autorizar('cobrar');
  await db.run('UPDATE pedidos SET propina = ? WHERE id = ?', 
    Math.max(0, Math.round(monto)),
    pedidoId,
  );
  refrescar();
}

export interface ResultadoPago {
  ok: boolean;
  error?: string;
  cambio?: number;
  cerrado?: boolean;
  /** Lo que sigue debiendo despues de este pago. */
  saldo?: number;
}

export async function registrarPago(
  pedidoId: number,
  metodo: MetodoPago,
  monto: number,
  recibido?: number,
  referencia?: string,
  /** Solo para domicilios en efectivo: confirma que la plata ya esta en caja. */
  enCaja = false,
): Promise<ResultadoPago> {
  const sesion = (await cajaAbierta());
  if (!sesion) return { ok: false, error: 'La caja está cerrada. Ábrela para poder cobrar.' };

  const pedido = await obtenerPedido(pedidoId);
  if (!pedido) return { ok: false, error: 'Pedido no encontrado' };
  if (pedido.estado === 'pagado') return { ok: false, error: 'El pedido ya está pagado' };
  if (pedido.estado === 'anulado') return { ok: false, error: 'El pedido está anulado' };

  const quien = await usuarioActual();
  const suyo =
    !!quien?.domiciliario_id && quien.domiciliario_id === pedido.domiciliario_id;
  if (!quien || (!suyo && !puede(quien, 'cobrar'))) return { ok: false, error: 'Sin permiso' };

  // El efectivo de un domicilio lo tiene la caja o lo tiene el domiciliario, y
  // eso define quien responde por el. Si cobra alguien distinto al que lo
  // lleva, debe confirmar que ya lo recibio.
  if (pedido.tipo === 'domicilio' && metodo === 'efectivo' && !enCaja && !suyo) {
    return { ok: false, error: 'Confirma si ese efectivo ya está en caja.' };
  }

  const cobro = Math.round(monto);
  if (cobro <= 0) return { ok: false, error: 'El valor debe ser mayor a cero' };
  if (cobro > pedido.cuenta.saldo) {
    return { ok: false, error: 'Es más de lo que falta por pagar' };
  }

  const cambio =
    metodo === 'efectivo' && recibido ? Math.max(0, Math.round(recibido) - cobro) : 0;

  // El pago entra solo si lo abonado sigue siendo lo que se acaba de leer.
  // Con la cuenta partida hay dos pantallas sobre el mismo pedido —la caja y
  // el celular del domiciliario— y sin esta condicion las dos podrian cobrar
  // el mismo saldo con un segundo de diferencia y dejar el pedido pagado dos
  // veces. Si alguien se adelanto no se inserta nada y se avisa.
  const puesto = await db.run(`INSERT INTO pagos
       (pedido_id, metodo, monto, recibido, cambio, referencia,
        caja_sesion_id, usuario_id, creado_en)
     SELECT ?::int, ?::text, ?::int, ?::int, ?::int, ?::text, ?::int, ?::int, ?::text
      WHERE (SELECT COALESCE(SUM(monto), 0) FROM pagos WHERE pedido_id = ?) = ?
     RETURNING id`,
    pedidoId,
    metodo,
    cobro,
    recibido ? Math.round(recibido) : null,
    cambio,
    referencia?.trim() || null,
    sesion.id,
    (await usuarioActual())?.id ?? null,
    ahora(),
    pedidoId,
    pedido.cuenta.pagado,
  );

  if (puesto === undefined) {
    return {
      ok: false,
      error:
        'Alguien más acaba de registrar un pago en este pedido. Mira cuánto ' +
        'falta antes de cobrar.',
    };
  }

  const saldo = pedido.cuenta.saldo - cobro;
  if (saldo <= 0) {
    // Cobrar no es lo mismo que terminar. Un domicilio se puede pagar por
    // adelantado (Bre-B, Nequi) antes de salir: si al cobrarlo se marcara
    // como 'pagado' desapareceria del flujo y ya no habria como asignarle
    // domiciliario. Solo se cierra cuando ademas esta entregado.
    // Lo mismo con lo de llevar: el cliente paga y se queda esperando.
    const cierra = pedido.tipo === 'mesa' || pedido.estado === 'entregado';

    if (cierra) {
      await db.run(`UPDATE pedidos SET estado = 'pagado', cerrado_en = ?, caja_sesion_id = ?
          WHERE id = ?`, ahora(), sesion.id, pedidoId);
    } else {
      // Queda saldado pero sigue su curso; el turno se le apunta desde ya.
      await db.run('UPDATE pedidos SET caja_sesion_id = ? WHERE id = ?', sesion.id, pedidoId);
    }
  }

  refrescar();
  return { ok: true, cambio, cerrado: saldo <= 0, saldo: Math.max(0, saldo) };
}

/**
 * Cobro desde la calle: el domiciliario marca por donde le pagaron. Puede ir
 * por partes —una parte en efectivo y el resto por Nequi es lo corriente— asi
 * que solo se da por entregado cuando ya no queda saldo. Sin `monto` cobra
 * todo lo que falte. Solo puede tocar los suyos.
 */
export async function cobrarEnRuta(
  pedidoId: number,
  metodo: MetodoPago,
  monto?: number,
): Promise<ResultadoPago> {
  const usuario = await usuarioActual();
  if (!usuario?.domiciliario_id) return { ok: false, error: 'Sin permiso' };

  const pedido = await obtenerPedido(pedidoId);
  if (!pedido) return { ok: false, error: 'Pedido no encontrado' };
  if (pedido.domiciliario_id !== usuario.domiciliario_id) {
    return { ok: false, error: 'Ese pedido no es tuyo' };
  }
  if (pedido.cuenta.saldo <= 0) return { ok: false, error: 'Ya estaba pagado' };

  const cobro = monto === undefined ? pedido.cuenta.saldo : Math.round(monto);
  if (cobro > pedido.cuenta.saldo) {
    return {
      ok: false,
      error: `Le falta pagar ${dinero(pedido.cuenta.saldo)}, no cobres de más`,
    };
  }

  const r = await registrarPago(pedidoId, metodo, cobro);
  if (!r.ok) return r;

  // Cobrar en la puerta es entregar, pero solo cuando ya no queda saldo: si
  // fue un abono, el pedido sigue abierto esperando el resto.
  if (r.cerrado) {
    await db.run(
      `UPDATE pedidos SET estado = 'pagado', cerrado_en = COALESCE(cerrado_en, ?)
        WHERE id = ?`,
      ahora(),
      pedidoId,
    );
    refrescar();
  }
  return r;
}

export async function anularPago(pagoId: number) {
  await autorizar('cobrar');
  const pago = await db.get('SELECT pedido_id FROM pagos WHERE id = ?', pagoId) as unknown as { pedido_id: number } | undefined;
  if (!pago) return;

  await db.run('DELETE FROM pagos WHERE id = ?', pagoId);

  const pedido = await obtenerPedido(pago.pedido_id);
  if (!pedido) {
    refrescar();
    return;
  }

  // Anular una de las partes de una cuenta partida no puede borrar el rastro
  // de las otras: mientras quede algun pago, el pedido se queda en su turno.
  if (pedido.cuenta.saldo > 0 && pedido.estado === 'pagado') {
    const quedan = pedido.cuenta.pagado > 0;
    // Un domicilio ya repartido vuelve a 'entregado' y no a 'abierto': la
    // comida ya salio, lo unico que falta es la plata.
    const vuelveA =
      pedido.tipo === 'llevar' || (pedido.tipo === 'domicilio' && pedido.domiciliario_id)
        ? 'entregado'
        : 'abierto';

    await db.run(
      `UPDATE pedidos SET estado = ?, cerrado_en = NULL,
              caja_sesion_id = CASE WHEN ?::boolean THEN caja_sesion_id ELSE NULL END
        WHERE id = ?`,
      vuelveA,
      quedan,
      pago.pedido_id,
    );
  }

  refrescar();
}

/* ------------------------------------------ efectivo de domiciliarios -- */

/** Caja recibe el efectivo que el domiciliario cobro en la calle. */
export async function recibirEfectivo(
  domiciliarioId: number,
  monto: number,
): Promise<{ ok: boolean; error?: string }> {
  const usuario = await usuarioActual();
  if (!usuario || !puede(usuario, 'caja')) return { ok: false, error: 'Sin permiso' };

  const sesion = await cajaAbierta();
  if (!sesion) return { ok: false, error: 'La caja está cerrada.' };

  const recibe = Math.round(monto);
  if (!(recibe > 0)) return { ok: false, error: 'El valor debe ser mayor a cero' };

  const { listo, personas } = await efectivoDomiciliarios(sesion.id);
  if (!listo) return { ok: false, error: 'Falta actualizar la base de datos.' };
  const suyo = personas.find((p) => p.id === domiciliarioId);
  if (!suyo || recibe > suyo.pendiente) {
    return {
      ok: false,
      error: `Solo le falta entregar ${dinero(Math.max(0, suyo?.pendiente ?? 0))}`,
    };
  }

  // Igual que en los pagos: entra solo si lo entregado sigue siendo lo que se
  // acaba de leer, para que un doble toque no lo anote dos veces.
  const puesto = await db.run(
    `INSERT INTO entregas_efectivo
         (domiciliario_id, caja_sesion_id, monto, usuario_id, creado_en)
     SELECT ?::int, ?::int, ?::int, ?::int, ?::text
      WHERE (SELECT COALESCE(SUM(monto), 0) FROM entregas_efectivo
              WHERE domiciliario_id = ? AND caja_sesion_id = ?
                AND anulada_en IS NULL) = ?
     RETURNING id`,
    domiciliarioId,
    sesion.id,
    recibe,
    usuario.id,
    ahora(),
    domiciliarioId,
    sesion.id,
    suyo.entregado,
  );
  refrescar();
  return puesto === undefined
    ? { ok: false, error: 'Alguien más acaba de anotar una entrega. Revisa el valor.' }
    : { ok: true };
}

/** Deshace una entrega mal anotada, solo mientras el turno siga abierto. */
export async function anularEntregaEfectivo(id: number) {
  const usuario = await usuarioActual();
  if (!usuario || !puede(usuario, 'caja')) return;
  const sesion = await cajaAbierta();
  if (!sesion) return;
  await db.run(
    `UPDATE entregas_efectivo SET anulada_en = ?
      WHERE id = ? AND caja_sesion_id = ? AND anulada_en IS NULL`,
    ahora(),
    id,
    sesion.id,
  );
  refrescar();
}

/**
 * Le paga al domiciliario los domicilios que cobro el negocio. 'descuento' los
 * saca del efectivo que aun tiene por entregar, asi que no puede pasar de ahi:
 * si no alcanza, el resto queda pendiente para pagarselo de otra forma.
 */
export async function pagarDomicilios(
  domiciliarioId: number,
  forma: FormaPagoDomi,
): Promise<{ ok: boolean; error?: string }> {
  const usuario = await usuarioActual();
  if (!usuario || !puede(usuario, 'caja')) return { ok: false, error: 'Sin permiso' };
  if (!['descuento', 'caja', 'digital'].includes(forma)) {
    return { ok: false, error: 'Elige cómo se le paga' };
  }

  const sesion = await cajaAbierta();
  if (!sesion) return { ok: false, error: 'La caja está cerrada.' };

  const { puedePagar, personas } = await efectivoDomiciliarios(sesion.id);
  if (!puedePagar) return { ok: false, error: 'Falta actualizar la base de datos.' };
  const suyo = personas.find((p) => p.id === domiciliarioId);
  const debe = suyo?.aFavor ?? 0;
  const monto = forma === 'descuento' ? Math.min(debe, suyo?.pendiente ?? 0) : debe;
  if (!suyo || monto <= 0) return { ok: false, error: 'No hay domicilios por pagarle así.' };

  // Entra solo si lo pagado sigue siendo lo que se acaba de leer: un doble
  // toque no lo paga dos veces.
  const puesto = await db.run(
    `INSERT INTO pagos_domiciliario
         (domiciliario_id, caja_sesion_id, forma, monto, usuario_id, creado_en)
     SELECT ?::int, ?::int, ?::text, ?::int, ?::int, ?::text
      WHERE (SELECT COALESCE(SUM(monto), 0) FROM pagos_domiciliario
              WHERE domiciliario_id = ? AND caja_sesion_id = ?
                AND anulada_en IS NULL) = ?
     RETURNING id`,
    domiciliarioId,
    sesion.id,
    forma,
    monto,
    usuario.id,
    ahora(),
    domiciliarioId,
    sesion.id,
    suyo.pagado,
  );
  refrescar();
  return puesto === undefined
    ? { ok: false, error: 'Alguien más acaba de pagarle. Revisa el valor.' }
    : { ok: true };
}

/** Deshace un pago mal anotado, solo mientras el turno siga abierto. */
export async function anularPagoDomicilios(id: number) {
  const usuario = await usuarioActual();
  if (!usuario || !puede(usuario, 'caja')) return;
  const sesion = await cajaAbierta();
  if (!sesion) return;
  await db.run(
    `UPDATE pagos_domiciliario SET anulada_en = ?
      WHERE id = ? AND caja_sesion_id = ? AND anulada_en IS NULL`,
    ahora(),
    id,
    sesion.id,
  );
  refrescar();
}

/* ----------------------------------------------------------------- caja -- */

export async function abrirCaja(formData: FormData) {
  await autorizar('caja');
  if ((await cajaAbierta())) return;
  await db.run('INSERT INTO caja_sesiones (base, abierta_en) VALUES (?, ?)', 
    Number(formData.get('base') || 0),
    ahora(),
  );
  refrescar();
}

export async function cerrarCaja(formData: FormData) {
  await autorizar('caja');
  const sesion = (await cajaAbierta());
  if (!sesion) return;

  const pendientes = (await db.get(
    `SELECT COUNT(*) AS n FROM pedidos WHERE estado NOT IN ('pagado', 'anulado')`,
  )) as { n: number };
  if (pendientes.n > 0) {
    throw new Error(
      `Hay ${pendientes.n} pedido(s) sin cerrar. Cóbralos o anúlalos antes del cierre.`,
    );
  }

  // Cerrar con plata en la calle se puede, pero a sabiendas y dejandolo
  // escrito: despues del cierre ya no se le puede recibir en este turno.
  const { listo, personas } = await efectivoDomiciliarios(sesion.id);
  const deben = listo ? personas.filter((p) => p.pendiente > 0) : [];
  if (deben.length > 0 && formData.get('cerrar_con_pendiente') !== 'si') {
    throw new Error('Hay domiciliarios que no han entregado el efectivo.');
  }
  const contado = Number(formData.get('conteo_final') || 0);
  const diferencia = contado - (await resumenCaja(sesion)).esperadoEnCaja;

  const notas = [
    diferencia === 0
      ? ''
      : `${diferencia < 0 ? 'Faltaron' : 'Sobraron'} ${dinero(Math.abs(diferencia))}`,
    String(formData.get('notas') || '').trim(),
    ...deben.map((p) => `Sin entregar: ${p.nombre} ${dinero(p.pendiente)}`),
    // Al abrir otro turno las cuentas arrancan en cero: si no queda escrito
    // aqui, esa deuda con el domiciliario se pierde.
    ...personas
      .filter((p) => p.aFavor > 0)
      .map((p) => `Domicilios por pagarle a ${p.nombre}: ${dinero(p.aFavor)}`),
  ]
    .filter(Boolean)
    .join(' · ');

  await db.run('UPDATE caja_sesiones SET cerrada_en = ?, conteo_final = ?, notas = ? WHERE id = ?', 
    ahora(),
    contado,
    notas || null,
    sesion.id,
  );
  refrescar();
}
