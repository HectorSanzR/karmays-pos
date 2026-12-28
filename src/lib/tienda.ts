import { db } from './db';
import { cajaAbierta } from './consultas';
import type { EstadoPedido, FormaPago, Producto } from './tipos';

export interface ConfigTienda {
  abierta: boolean;
  domicilio: boolean;
  recoger: boolean;
  /** Valor inicial; quien acepta el pedido lo puede cambiar segun el barrio. */
  valor_domicilio: number;
}

export interface ItemTienda {
  producto_id: number;
  categoria: string | null;
  nombre: string;
  precio: number;
  cantidad: number;
  notas: string | null;
}

export interface PedidoTienda {
  id: number;
  token: string;
  tipo: 'domicilio' | 'llevar';
  estado: 'nuevo' | 'aceptado' | 'rechazado';
  cliente_nombre: string;
  cliente_telefono: string;
  cliente_direccion: string | null;
  cliente_notas: string | null;
  forma_pago: FormaPago | null;
  items: ItemTienda[];
  subtotal: number;
  valor_domicilio: number;
  minutos: number | null;
  motivo: string | null;
  creado_en: string;
  respondido_en: string | null;
  /** Del pedido que se creo al aceptarlo. */
  pedido_id: number | null;
  numero: number | null;
  estado_pedido: EstadoPedido | null;
}

let lista = false;

/** Si la base ya tiene lo de la tienda. Sin eso, el resto del POS sigue igual. */
export async function tiendaInstalada(): Promise<boolean> {
  if (lista) return true;
  const fila = await db.get(
    `SELECT 1 FROM information_schema.columns
      WHERE table_schema = current_schema()
        AND table_name = 'productos' AND column_name = 'en_tienda'`,
  );
  lista = !!fila;
  return lista;
}

export async function configTienda(): Promise<ConfigTienda> {
  const f = await db.get<Record<keyof ConfigTienda, number>>(
    'SELECT abierta, domicilio, recoger, valor_domicilio FROM tienda_config WHERE id = 1',
  );
  return {
    abierta: !!f?.abierta,
    domicilio: !!f?.domicilio,
    recoger: !!f?.recoger,
    valor_domicilio: f?.valor_domicilio ?? 0,
  };
}

/**
 * Recibe pedidos si esta encendida y ademas hay turno de caja: sin turno no
 * hay nadie que los conteste, y asi no hay que mantener un horario aparte.
 */
export async function tiendaRecibe(): Promise<boolean> {
  if (!(await tiendaInstalada())) return false;
  const c = await configTienda();
  return c.abierta && (c.domicilio || c.recoger) && (await cajaAbierta()) !== null;
}

/** Lo que ve el cliente. Lo que esta en $0 no sale: se venderia gratis. */
export async function productosTienda(): Promise<Producto[]> {
  const filas = await db.all<Producto>(
    `SELECT p.id, p.categoria_id, p.nombre, p.descripcion, p.precio, p.activo,
            c.nombre AS categoria
       FROM productos p
       LEFT JOIN categorias c ON c.id = p.categoria_id
      WHERE p.activo = 1 AND p.en_tienda = 1 AND p.precio > 0
      ORDER BY c.orden, c.nombre, p.precio, p.nombre`,
  );
  return filas.map((f) => ({ ...f }));
}

export type ProductoAjuste = Producto & { en_tienda: number };

/** Todos los activos, para prenderlos y apagarlos en la tienda. */
export async function productosParaAjustar(): Promise<ProductoAjuste[]> {
  const filas = await db.all<ProductoAjuste>(
    `SELECT p.*, c.nombre AS categoria
       FROM productos p
       LEFT JOIN categorias c ON c.id = p.categoria_id
      WHERE p.activo = 1
      ORDER BY c.orden, c.nombre, p.precio, p.nombre`,
  );
  return filas.map((f) => ({ ...f }));
}

const CAMPOS = `t.id, t.token, t.tipo, t.estado, t.cliente_nombre, t.cliente_telefono,
  t.cliente_direccion, t.cliente_notas, t.forma_pago, t.items, t.subtotal,
  COALESCE(p.valor_domicilio, t.valor_domicilio) AS valor_domicilio,
  t.minutos, t.motivo, t.creado_en, t.respondido_en,
  p.id AS pedido_id, p.numero, p.estado AS estado_pedido`;
const TABLAS = 'pedidos_tienda t LEFT JOIN pedidos p ON p.pedido_tienda_id = t.id';

export async function solicitudesNuevas(): Promise<PedidoTienda[]> {
  const filas = await db.all<PedidoTienda>(
    `SELECT ${CAMPOS} FROM ${TABLAS} WHERE t.estado = 'nuevo' ORDER BY t.id`,
  );
  return filas.map((f) => ({ ...f }));
}

export async function solicitudesRespondidas(): Promise<PedidoTienda[]> {
  const filas = await db.all<PedidoTienda>(
    `SELECT ${CAMPOS} FROM ${TABLAS} WHERE t.estado <> 'nuevo'
      ORDER BY t.respondido_en DESC LIMIT 20`,
  );
  return filas.map((f) => ({ ...f }));
}

export async function solicitudPorToken(token: string): Promise<PedidoTienda | null> {
  const fila = await db.get<PedidoTienda>(
    `SELECT ${CAMPOS} FROM ${TABLAS} WHERE t.token = ?`,
    token,
  );
  return fila ? { ...fila } : null;
}

export async function cuantasNuevas(): Promise<number> {
  const f = await db.get<{ n: number }>(
    "SELECT COUNT(*) AS n FROM pedidos_tienda WHERE estado = 'nuevo'",
  );
  return f?.n ?? 0;
}
