'use client';

import { useMemo, useState, useTransition } from 'react';
import Link from 'next/link';
import {
  agregarItem,
  anularPedido,
  cambiarCantidad,
  cambiarEstadoPedido,
  editarNotas,
  enviarACocina,
  quitarItem,
  actualizarPedido,
} from '@/lib/acciones';
import { FORMAS_PAGO, cuantos, dinero, etiquetaOrden, transcurrido } from '@/lib/formato';
import { BotonEnviar } from './BotonEnviar';
import { CampoDinero } from './CampoDinero';
import { EstadoChip } from './EstadoChip';
import { SelectorDomiciliario, type OpcionDomiciliario } from './SelectorDomiciliario';
import type {
  Categoria,
  Domiciliario,
  PedidoCompleto,
  PedidoItem,
  Producto,
} from '@/lib/tipos';

interface Props {
  pedido: PedidoCompleto;
  categorias: Categoria[];
  productos: Producto[];
  ingredientes: Record<number, string[]>;
  domiciliarios: Domiciliario[];
  /** Cobrar e imprimir la cuenta son de caja; al resto no se le muestran. */
  puedeCobrar: boolean;
  /** Entre quienes repartir el domicilio; null si a esta persona no le toca. */
  despacho: OpcionDomiciliario[] | null;
}

export function TomaPedido({
  pedido,
  categorias,
  productos,
  ingredientes,
  domiciliarios,
  puedeCobrar,
  despacho,
}: Props) {
  const [cat, setCat] = useState<number | null>(null);
  const [busqueda, setBusqueda] = useState('');
  const [editando, setEditando] = useState<PedidoItem | null>(null);
  const [verDatos, setVerDatos] = useState(false);
  const [pendiente, iniciar] = useTransition();

  const visibles = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return productos.filter((p) => {
      if (cat !== null && p.categoria_id !== cat) return false;
      if (!q) return true;
      return `${p.nombre} ${p.categoria ?? ''}`.toLowerCase().includes(q);
    });
  }, [productos, cat, busqueda]);

  const sinEnviar = pedido.items.filter((i) => i.estado === 'pendiente').length;
  const hayEnviados = pedido.items.some((i) => i.estado === 'enviado');

  /**
   * La pestaña se abre antes de esperar al servidor: si se abre despues, el
   * navegador la toma por una ventana emergente y la bloquea.
   */
  const enviarEImprimir = () => {
    const hoja = window.open('', '_blank');
    iniciar(async () => {
      try {
        const ids = await enviarACocina(pedido.id);
        if (ids.length === 0) {
          hoja?.close();
          return;
        }
        const ruta = `/pedido/${pedido.id}/comanda?items=${ids.join(',')}&imprimir=1`;
        if (hoja) hoja.location.href = ruta;
        else window.location.href = ruta;
      } catch {
        hoja?.close();
        alert('No se pudo enviar a cocina. Revisa el internet e intenta otra vez.');
      }
    });
  };

  const cerrado = pedido.estado === 'pagado' || pedido.estado === 'anulado';
  const titulo =
    pedido.mesa_nombre ??
    pedido.cliente_nombre ??
    etiquetaOrden(pedido.numero, pedido.creado_en, pedido.id);

  const lista =
    pedido.tipo === 'mesa'
      ? { href: '/mesas', texto: 'Mesas' }
      : pedido.tipo === 'llevar'
        ? { href: '/llevar', texto: 'Para llevar' }
        : { href: '/domicilios', texto: 'Domicilios' };

  return (
    <div className="mx-auto grid max-w-7xl gap-4 p-4 lg:grid-cols-[1fr_380px]">
      <Link
        href={lista.href}
        className="justify-self-start py-1 text-sm font-semibold text-suave hover:text-texto lg:col-span-2"
      >
        ← {lista.texto}
      </Link>
      {/* ------------------------------------------------------------ carta */}
      <section className="order-2 min-w-0 space-y-3 lg:order-1">
        <input
          className="campo"
          placeholder="Buscar en la carta..."
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
        />

        <div className="flex gap-2 overflow-x-auto pb-1">
          <Pestana activa={cat === null} onClick={() => setCat(null)}>
            Todo
          </Pestana>
          {categorias.map((c) => (
            <Pestana key={c.id} activa={cat === c.id} onClick={() => setCat(c.id)}>
              {c.nombre}
            </Pestana>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
          {visibles.map((p) => (
            <button
              key={p.id}
              disabled={cerrado || pendiente}
              onClick={() => iniciar(() => void agregarItem(pedido.id, p.id))}
              className="flex h-28 flex-col justify-between rounded-xl border border-borde bg-panel p-3 text-left transition hover:border-marca active:scale-[.98] disabled:opacity-40"
            >
              <span className="min-w-0">
                <span className="line-clamp-2 block text-sm font-semibold">
                  {p.nombre}
                </span>
                {/* Muchos nombres se repiten entre categorias (Pollo, Mixta...),
                    asi que la categoria se muestra siempre que no este filtrada. */}
                {cat === null && p.categoria && (
                  <span className="mt-0.5 block truncate text-[11px] text-suave">
                    {p.categoria}
                  </span>
                )}
              </span>
              <span className="text-sm font-bold text-marca">{dinero(p.precio)}</span>
            </button>
          ))}
          {visibles.length === 0 && (
            <p className="col-span-full py-10 text-center text-sm text-suave">
              Sin resultados.
            </p>
          )}
        </div>
      </section>

      {/* ---------------------------------------------------------- comanda */}
      <aside className="order-1 min-w-0 lg:order-2">
        <div className="tarjeta sticky top-20 flex max-h-[55vh] flex-col lg:max-h-[calc(100vh-6rem)]">
          <header className="flex items-start justify-between gap-2 border-b border-borde p-4">
            <div className="min-w-0">
              <h1 className="truncate text-lg font-bold">{titulo}</h1>
              <p className="text-xs text-suave">
                {etiquetaOrden(pedido.numero, pedido.creado_en, pedido.id)} ·{' '}
                {transcurrido(pedido.creado_en)}
                {pedido.comensales ? ` · ${cuantos(pedido.comensales, 'persona')}` : ''}
              </p>
              {pedido.tipo === 'domicilio' && (
                <p className="mt-0.5 text-xs">
                  {pedido.domiciliario_nombre ? (
                    <span className="text-info">🛵 {pedido.domiciliario_nombre}</span>
                  ) : (
                    <span className="text-marca">Sin domiciliario asignado</span>
                  )}
                </p>
              )}
            </div>
            <EstadoChip estado={pedido.estado} />
          </header>

          <div className="flex-1 overflow-y-auto">
            {pedido.items.length === 0 ? (
              <p className="px-4 py-12 text-center text-sm text-suave">
                Toca un producto de la carta para agregarlo.
              </p>
            ) : (
              <ul className="divide-y divide-borde">
                {pedido.items.map((it) => (
                  <li key={it.id} className="flex items-start gap-2 px-3 py-2.5">
                    <div className="flex items-center gap-1">
                      <button
                        disabled={cerrado || pendiente}
                        onClick={() =>
                          confirmaQuitar(it) &&
                          iniciar(() => void cambiarCantidad(it.id, -1))
                        }
                        className="h-8 w-8 rounded-lg border border-borde text-lg leading-none disabled:opacity-40"
                        aria-label="Quitar uno"
                      >
                        −
                      </button>
                      <span className="w-6 text-center font-bold">{it.cantidad}</span>
                      <button
                        disabled={cerrado || pendiente}
                        onClick={() => iniciar(() => void cambiarCantidad(it.id, 1))}
                        className="h-8 w-8 rounded-lg border border-borde text-lg leading-none disabled:opacity-40"
                        aria-label="Agregar uno"
                      >
                        +
                      </button>
                    </div>

                    <button
                      disabled={cerrado}
                      onClick={() => setEditando(it)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <p className="truncate text-sm font-semibold">{it.nombre}</p>
                      {it.notas ? (
                        <p className="truncate text-xs text-marca">✎ {it.notas}</p>
                      ) : (
                        // El aviso estaba escondido: nadie adivinaba que
                        // tocando el plato se le ponen las modificaciones.
                        !cerrado && (
                          <p className="text-xs text-suave underline decoration-dotted">
                            Quitar ingredientes o poner nota
                          </p>
                        )
                      )}
                      {it.estado === 'pendiente' && (
                        <p className="text-xs font-semibold text-marca">falta enviar a cocina</p>
                      )}
                    </button>

                    <span className="w-20 text-right text-sm font-semibold">
                      {dinero(it.precio_unit * it.cantidad)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <footer className="space-y-3 border-t border-borde p-4">
            <Totales pedido={pedido} />

            {!cerrado && (
              <div className={`grid gap-2 ${puedeCobrar ? 'grid-cols-2' : ''}`}>
                <button
                  disabled={sinEnviar === 0 || pendiente}
                  onClick={enviarEImprimir}
                  className={puedeCobrar ? 'btn-neutro' : 'btn-marca'}
                >
                  {sinEnviar > 0
                    ? `Enviar e imprimir comanda (${sinEnviar})`
                    : pedido.items.length > 0
                      ? 'Todo enviado a cocina'
                      : 'Enviar e imprimir comanda'}
                </button>
                {puedeCobrar && (
                  <Link
                    href={`/pedido/${pedido.id}/cobrar`}
                    className={`btn-marca ${
                      pedido.items.length === 0 ? 'pointer-events-none opacity-40' : ''
                    }`}
                  >
                    Cobrar
                  </Link>
                )}
              </div>
            )}

            {despacho && !cerrado && hayEnviados && sinEnviar === 0 && (
              <div>
                <p className="etiqueta">¿Quién lo lleva?</p>
                <SelectorDomiciliario
                  pedidoId={pedido.id}
                  asignadoA={pedido.domiciliario_id}
                  asignadoNombre={pedido.domiciliario_nombre}
                  estado={pedido.estado}
                  domiciliarios={despacho}
                  conDespacho
                />
              </div>
            )}

            {pedido.tipo === 'domicilio' && !cerrado && (
              <SelectorEstado pedido={pedido} onCambio={iniciar} />
            )}

            <details>
              <summary className="cursor-pointer py-1 text-sm font-semibold text-suave">
                Más opciones
              </summary>
              <div className="mt-2 grid grid-cols-2 gap-2">
                <button onClick={() => setVerDatos(true)} className="btn-neutro py-2">
                  Datos y descuento
                </button>
                {/* La cuenta para la mesa antes de cobrar; ya cobrado, el
                    recibo. Se abre en otra pestaña para no perder el pedido. */}
                {puedeCobrar && (
                  <Link
                    href={`/pedido/${pedido.id}/recibo?imprimir=1${
                      cerrado ? '' : '&cuenta=1'
                    }`}
                    target="_blank"
                    className="btn-neutro py-2"
                  >
                    {cerrado ? 'Imprimir recibo' : 'Imprimir cuenta'}
                  </Link>
                )}
                {hayEnviados && (
                  <Link
                    href={`/pedido/${pedido.id}/comanda?copia=1&imprimir=1`}
                    target="_blank"
                    className="btn-neutro py-2"
                  >
                    Reimprimir comanda
                  </Link>
                )}
                {!cerrado && (
                  <button
                    onClick={() => {
                      if (confirm('¿Anular este pedido? No se podrá cobrar.'))
                        iniciar(() => void anularPedido(pedido.id));
                    }}
                    className="btn-peligro py-2"
                  >
                    Anular pedido
                  </button>
                )}
              </div>
            </details>
          </footer>
        </div>
      </aside>

      {editando && (
        <ModalItem
          item={editando}
          ingredientes={
            editando.producto_id ? (ingredientes[editando.producto_id] ?? []) : []
          }
          onCerrar={() => setEditando(null)}
        />
      )}

      {verDatos && (
        <ModalDatos
          pedido={pedido}
          domiciliarios={domiciliarios}
          onCerrar={() => setVerDatos(false)}
        />
      )}
    </div>
  );
}

/* -------------------------------------------------------------- auxiliares */

/** Lo ya enviado esta en papel en la cocina: quitarlo aqui no les avisa. */
function confirmaQuitar(item: PedidoItem): boolean {
  return (
    item.estado !== 'enviado' ||
    confirm(`${item.nombre} ya se envió a cocina. Si lo quitas, avísales. ¿Quitarlo?`)
  );
}

function Pestana({
  activa,
  onClick,
  children,
}: {
  activa: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      className={`shrink-0 rounded-lg px-4 py-2 text-sm font-semibold transition ${
        activa ? 'bg-marca text-black' : 'border border-borde bg-panel text-suave'
      }`}
    >
      {children}
    </button>
  );
}

function Totales({ pedido }: { pedido: PedidoCompleto }) {
  const c = pedido.cuenta;
  return (
    <dl className="space-y-1 text-sm">
      <Fila k="Subtotal" v={dinero(c.subtotal)} />
      {c.descuento > 0 && <Fila k="Descuento" v={`- ${dinero(c.descuento)}`} />}
      {c.domicilio > 0 && <Fila k="Domicilio" v={dinero(c.domicilio)} />}
      {c.propina > 0 && <Fila k="Propina" v={dinero(c.propina)} />}
      <div className="flex justify-between border-t border-borde pt-2 text-lg font-bold">
        <dt>Total</dt>
        <dd className="text-marca">{dinero(c.total)}</dd>
      </div>
      {c.pagado > 0 && (
        <>
          <Fila k="Pagado" v={dinero(c.pagado)} />
          <Fila k="Falta por pagar" v={dinero(c.saldo)} />
        </>
      )}
    </dl>
  );
}

function Fila({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex justify-between text-suave">
      <dt>{k}</dt>
      <dd>{v}</dd>
    </div>
  );
}

const ESTADOS_DOM = [
  ['en_cocina', 'En cocina'],
  ['listo', 'Listo para salir'],
  ['en_camino', 'En camino'],
  ['entregado', 'Entregado'],
] as const;

function SelectorEstado({
  pedido,
  onCambio,
}: {
  pedido: PedidoCompleto;
  onCambio: (fn: () => void) => void;
}) {
  return (
    <label className="block">
      <span className="etiqueta">Estado del domicilio</span>
      <select
        className="campo py-2 text-sm"
        value={pedido.estado}
        onChange={(e) =>
          onCambio(() => void cambiarEstadoPedido(pedido.id, e.target.value))
        }
      >
        <option value="abierto">Tomando pedido</option>
        {ESTADOS_DOM.map(([v, t]) => (
          <option key={v} value={v}>
            {t}
          </option>
        ))}
      </select>
    </label>
  );
}

function Modal({
  titulo,
  onCerrar,
  children,
}: {
  titulo: string;
  onCerrar: () => void;
  children: React.ReactNode;
}) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 sm:items-center sm:p-4"
      onClick={onCerrar}
    >
      <div
        className="tarjeta max-h-[90vh] w-full max-w-lg overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="flex items-center justify-between border-b border-borde p-4">
          <h2 className="font-bold">{titulo}</h2>
          <button onClick={onCerrar} className="text-suave hover:text-texto">
            ✕
          </button>
        </header>
        <div className="p-4">{children}</div>
      </div>
    </div>
  );
}

function ModalItem({
  item,
  ingredientes,
  onCerrar,
}: {
  item: PedidoItem;
  ingredientes: string[];
  onCerrar: () => void;
}) {
  const inicial = item.notas ?? '';
  const [texto, setTexto] = useState(inicial);
  const [pendiente, iniciar] = useTransition();

  const partes = () =>
    texto
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

  /**
   * Cada ingrediente da la vuelta: nada → "sin lechuga" → "con lechuga" →
   * nada. Asi se arma de un toque "sin lechuga, con cebolla", que es como se
   * pide de verdad.
   */
  const rotar = (ing: string) => {
    const sin = `sin ${ing.toLowerCase()}`;
    const con = `con ${ing.toLowerCase()}`;

    // Se calcula sobre el valor anterior y no sobre el del render: tocando dos
    // ingredientes seguidos, el segundo toque pisaba al primero.
    setTexto((previo) => {
      const lista = previo
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const tenia = lista.includes(sin) ? 'sin' : lista.includes(con) ? 'con' : null;
      const resto = lista.filter((x) => x !== sin && x !== con);

      if (tenia === null) resto.push(sin);
      else if (tenia === 'sin') resto.push(con);

      return resto.join(', ');
    });
  };

  const estadoDe = (ing: string): 'sin' | 'con' | null => {
    const lista = partes();
    if (lista.includes(`sin ${ing.toLowerCase()}`)) return 'sin';
    if (lista.includes(`con ${ing.toLowerCase()}`)) return 'con';
    return null;
  };

  return (
    <Modal titulo={item.nombre} onCerrar={onCerrar}>
      <div className="space-y-4">
        {ingredientes.length > 0 && (
          <div>
            <p className="etiqueta">Ingredientes</p>
            <p className="mb-2 text-xs text-suave">
              Toca una vez para quitarlo y otra vez para pedirlo con más.
            </p>
            <div className="flex flex-wrap gap-2">
              {ingredientes.map((ing) => {
                const estado = estadoDe(ing);
                return (
                  <button
                    key={ing}
                    onClick={() => rotar(ing)}
                    className={`rounded-lg border px-3 py-2 text-sm ${
                      estado === 'sin'
                        ? 'border-alerta bg-alerta/15 text-alerta'
                        : estado === 'con'
                          ? 'border-ok bg-ok/15 text-ok'
                          : 'border-borde bg-panel2 text-suave'
                    }`}
                  >
                    {estado === null ? ing : `${estado} ${ing.toLowerCase()}`}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div>
          <label className="etiqueta" htmlFor="notas">
            Nota para cocina
          </label>
          <textarea
            id="notas"
            className="campo"
            rows={3}
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            placeholder="sin lechuga, con cebolla, salsa aparte, bien caliente..."
          />
          <p className="mt-1 text-xs text-suave">
            {item.estado === 'enviado'
              ? 'Este producto ya se envió: si cambias la nota, avísale a cocina o reimprime la comanda.'
              : 'Sale tal cual en la comanda de cocina.'}
          </p>
        </div>

        <div className="flex gap-2">
          <button
            className="btn-peligro"
            disabled={pendiente}
            onClick={() =>
              confirmaQuitar(item) &&
              iniciar(() => {
                void quitarItem(item.id);
                onCerrar();
              })
            }
          >
            Quitar del pedido
          </button>
          <button
            className="btn-marca flex-1"
            disabled={pendiente}
            onClick={() =>
              iniciar(() => {
                void editarNotas(item.id, texto);
                onCerrar();
              })
            }
          >
            Guardar
          </button>
        </div>
      </div>
    </Modal>
  );
}

function ModalDatos({
  pedido,
  domiciliarios,
  onCerrar,
}: {
  pedido: PedidoCompleto;
  domiciliarios: Domiciliario[];
  onCerrar: () => void;
}) {
  const esDomicilio = pedido.tipo === 'domicilio';

  return (
    <Modal titulo="Datos y descuento" onCerrar={onCerrar}>
      <form
        action={async (fd) => {
          await actualizarPedido(fd);
          onCerrar();
        }}
        className="space-y-3"
      >
        <input type="hidden" name="pedido_id" value={pedido.id} />

        {esDomicilio ? (
          <>
            <Campo name="cliente_nombre" label="Cliente" def={pedido.cliente_nombre} />
            <Campo
              name="cliente_telefono"
              label="Teléfono"
              def={pedido.cliente_telefono}
            />
            <Campo
              name="cliente_direccion"
              label="Dirección"
              def={pedido.cliente_direccion}
            />
            <div>
              <label className="etiqueta" htmlFor="domiciliario_id">
                Domiciliario
              </label>
              <select
                id="domiciliario_id"
                name="domiciliario_id"
                defaultValue={pedido.domiciliario_id ?? ''}
                className="campo"
              >
                <option value="">Sin asignar</option>
                {domiciliarios.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.nombre}
                  </option>
                ))}
              </select>
            </div>
            {pedido.forma_pago !== undefined && (
              <div>
                <label className="etiqueta" htmlFor="forma_pago">
                  ¿Cómo va a pagar?
                </label>
                <select
                  id="forma_pago"
                  name="forma_pago"
                  defaultValue={pedido.forma_pago ?? ''}
                  className="campo"
                >
                  <option value="">Sin definir</option>
                  {FORMAS_PAGO.map(([v, t]) => (
                    <option key={v} value={v}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <Campo
              name="valor_domicilio"
              label="Valor del domicilio"
              def={String(pedido.valor_domicilio)}
              tipo="dinero"
            />
          </>
        ) : pedido.tipo === 'llevar' ? (
          <>
            <Campo name="cliente_nombre" label="Cliente" def={pedido.cliente_nombre} />
            <Campo
              name="cliente_telefono"
              label="Teléfono"
              def={pedido.cliente_telefono}
            />
          </>
        ) : (
          <Campo
            name="comensales"
            label="Personas en la mesa"
            def={String(pedido.comensales ?? '')}
            tipo="number"
          />
        )}

        <Campo
          name="descuento"
          label="Descuento"
          def={String(pedido.descuento)}
          tipo="dinero"
        />
        <Campo
          name="cliente_notas"
          label={esDomicilio ? 'Indicaciones para llegar' : 'Observaciones'}
          def={pedido.cliente_notas} />

        {/* Campos no mostrados se envian vacios; los conservamos aqui. */}
        {!esDomicilio && (
          <>
            {pedido.tipo === 'mesa' && (
              <>
                <input
                  type="hidden"
                  name="cliente_nombre"
                  value={pedido.cliente_nombre ?? ''}
                />
                <input
                  type="hidden"
                  name="cliente_telefono"
                  value={pedido.cliente_telefono ?? ''}
                />
              </>
            )}
            <input
              type="hidden"
              name="cliente_direccion"
              value={pedido.cliente_direccion ?? ''}
            />
            <input
              type="hidden"
              name="domiciliario_id"
              value={pedido.domiciliario_id ?? ''}
            />
            <input type="hidden" name="valor_domicilio" value={pedido.valor_domicilio} />
          </>
        )}
        {esDomicilio && (
          <input type="hidden" name="comensales" value={pedido.comensales ?? ''} />
        )}

        <BotonEnviar>Guardar</BotonEnviar>
      </form>
    </Modal>
  );
}

function Campo({
  name,
  label,
  def,
  tipo = 'text',
}: {
  name: string;
  label: string;
  def?: string | null;
  tipo?: string;
}) {
  return (
    <div>
      <label className="etiqueta" htmlFor={name}>
        {label}
      </label>
      {tipo === 'dinero' ? (
        <CampoDinero id={name} name={name} inicial={Number(def ?? 0)} />
      ) : (
        <input
          id={name}
          name={name}
          type={tipo}
          defaultValue={def ?? ''}
          className="campo"
        />
      )}
    </div>
  );
}
