'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { enviarPedidoTienda } from '@/lib/accionesTienda';
import { cuantos, dinero } from '@/lib/formato';
import type { Producto } from '@/lib/tipos';

interface Linea {
  producto_id: number;
  cantidad: number;
  notas: string;
}

interface Props {
  nombre: string;
  telefonos: string[];
  productos: Producto[];
  /** false: se puede mirar la carta, pero no pedir. */
  recibe: boolean;
  domicilio: boolean;
  recoger: boolean;
  /** Si se puede pagar por ahi; los datos salen al enviar el pedido. */
  nequi: boolean;
  breB: boolean;
  valorDomicilio: number;
}

const CLAVE_CARRITO = 'tienda_carrito';
const CLAVE_ULTIMO = 'tienda_ultimo';
const MAX_CANTIDAD = 20;

/** randomUUID no existe si la pagina se abre sin https, como en la red local. */
function nuevoToken(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) =>
    b.toString(16).padStart(2, '0'),
  ).join('');
}

const esAdicional = (p: Producto) => /^adicional/i.test(p.categoria ?? '');

export function Tienda({
  nombre,
  telefonos,
  productos,
  recibe,
  domicilio,
  recoger,
  nequi,
  breB,
  valorDomicilio,
}: Props) {
  const [carrito, setCarrito] = useState<Linea[]>([]);
  const [cargado, setCargado] = useState(false);
  const [ultimo, setUltimo] = useState<string | null>(null);
  const [eligiendo, setEligiendo] = useState<Producto | null>(null);
  const [paso, setPaso] = useState<'carta' | 'pedido'>('carta');

  const porId = useMemo(() => new Map(productos.map((p) => [p.id, p])), [productos]);
  const grupos = useMemo(() => {
    const g = new Map<string, Producto[]>();
    for (const p of productos) {
      const c = p.categoria ?? 'Otros';
      g.set(c, [...(g.get(c) ?? []), p]);
    }
    return [...g];
  }, [productos]);

  // El carrito vive en el celular del cliente: si se le cierra la pagina, sigue ahi.
  useEffect(() => {
    try {
      const guardado = JSON.parse(localStorage.getItem(CLAVE_CARRITO) ?? '[]') as Linea[];
      // Lo que ya no se vende se cae solo.
      setCarrito(guardado.filter((l) => porId.has(l.producto_id)));
      setUltimo(localStorage.getItem(CLAVE_ULTIMO));
    } catch {
      // Carrito dañado o navegador sin almacenamiento: se empieza vacio.
    }
    setCargado(true);
  }, [porId]);

  useEffect(() => {
    if (!cargado) return;
    try {
      localStorage.setItem(CLAVE_CARRITO, JSON.stringify(carrito));
    } catch {
      // Sin almacenamiento el carrito dura lo que dure la pagina.
    }
  }, [carrito, cargado]);

  const agregar = (id: number, cantidad: number, notas: string) =>
    setCarrito((c) => {
      const i = c.findIndex((l) => l.producto_id === id && l.notas === notas);
      if (i < 0) return [...c, { producto_id: id, cantidad, notas }];
      return c.map((l, j) =>
        j === i ? { ...l, cantidad: Math.min(MAX_CANTIDAD, l.cantidad + cantidad) } : l,
      );
    });

  const cambiar = (i: number, delta: number) =>
    setCarrito((c) =>
      c
        .map((l, j) =>
          j === i ? { ...l, cantidad: Math.min(MAX_CANTIDAD, l.cantidad + delta) } : l,
        )
        .filter((l) => l.cantidad > 0),
    );

  const unidades = carrito.reduce((s, l) => s + l.cantidad, 0);
  const subtotal = carrito.reduce(
    (s, l) => s + (porId.get(l.producto_id)?.precio ?? 0) * l.cantidad,
    0,
  );

  const irA = (p: 'carta' | 'pedido') => {
    setPaso(p);
    window.scrollTo(0, 0);
  };

  return (
    <div className="mx-auto max-w-2xl pb-28">
      <header className="px-4 pb-4 pt-6">
        <h1 className="text-2xl font-bold">{nombre}</h1>
        <p className="mt-1 text-sm text-suave">
          {[domicilio && 'Domicilio', recoger && 'Recoger en el local'].filter(Boolean).join(' · ')}
        </p>
        {ultimo && (
          <Link
            href={`/tienda/pedido/${ultimo}`}
            className="mt-3 inline-block text-sm font-semibold text-marca underline"
          >
            Ver cómo va mi último pedido
          </Link>
        )}
        {!recibe && (
          <div className="mt-4 rounded-xl border border-marca/40 bg-marca/10 px-4 py-3 text-sm">
            <p className="font-semibold text-marca">Ahora no estamos recibiendo pedidos por aquí.</p>
            <p className="mt-1">Puedes mirar la carta mientras tanto.</p>
            <Telefonos telefonos={telefonos} />
          </div>
        )}
      </header>

      {paso === 'carta' ? (
        <>
          <nav
            aria-label="Categorías"
            className="sticky top-0 z-10 flex gap-2 overflow-x-auto border-b border-borde bg-fondo px-4 py-3"
          >
            {grupos.map(([c], i) => (
              <a
                key={c}
                href={`#cat-${i}`}
                className="shrink-0 rounded-lg border border-borde bg-panel px-3 py-2 text-sm font-semibold"
              >
                {c}
              </a>
            ))}
          </nav>

          {grupos.length === 0 && (
            <p className="px-4 py-12 text-center text-suave">La carta no está disponible ahora.</p>
          )}
          {grupos.map(([c, lista], i) => (
            <section key={c} id={`cat-${i}`} className="scroll-mt-16 px-4 pt-6">
              <h2 className="mb-1 text-lg font-bold">{c}</h2>
              <ul className="divide-y divide-borde">
                {lista.map((p) => (
                  <li key={p.id}>
                    <button
                      disabled={!recibe}
                      onClick={() => setEligiendo(p)}
                      className="flex w-full items-center gap-3 py-3.5 text-left"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block font-semibold">{p.nombre}</span>
                        {p.descripcion && (
                          <span className="block text-sm text-suave">{p.descripcion}</span>
                        )}
                      </span>
                      <span className="font-semibold">{dinero(p.precio)}</span>
                      {recibe && (
                        <span
                          aria-hidden
                          className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-marca text-xl leading-none text-black"
                        >
                          +
                        </span>
                      )}
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </>
      ) : (
        <Pedido
          carrito={carrito}
          porId={porId}
          subtotal={subtotal}
          domicilio={domicilio}
          recoger={recoger}
          nequi={nequi}
          breB={breB}
          valorDomicilio={valorDomicilio}
          recibe={recibe}
          alCambiar={cambiar}
          alVolver={() => irA('carta')}
          alEnviar={(token) => {
            setCarrito([]);
            try {
              localStorage.setItem(CLAVE_CARRITO, '[]');
              localStorage.setItem(CLAVE_ULTIMO, token);
            } catch {
              // Igual se le lleva a la pagina de su pedido.
            }
          }}
        />
      )}

      {paso === 'carta' && unidades > 0 && recibe && (
        <div className="fixed inset-x-0 bottom-0 z-20 border-t border-borde bg-panel p-3">
          <button
            onClick={() => irA('pedido')}
            className="btn-marca mx-auto flex w-full max-w-2xl justify-between py-4 text-base"
          >
            <span>Ver mi pedido ({unidades})</span>
            <span>{dinero(subtotal)}</span>
          </button>
        </div>
      )}

      {eligiendo && (
        <Elegir
          key={eligiendo.id}
          producto={eligiendo}
          alCerrar={() => setEligiendo(null)}
          alAgregar={(cantidad, notas) => {
            agregar(eligiendo.id, cantidad, notas);
            setEligiendo(null);
          }}
        />
      )}
    </div>
  );
}

export function Telefonos({ telefonos }: { telefonos: string[] }) {
  if (telefonos.length === 0) return null;
  return (
    <p className="mt-1">
      Llámanos:{' '}
      {telefonos.map((t, i) => (
        <span key={t}>
          {i > 0 && ' o '}
          <a href={`tel:${t}`} className="font-semibold underline">
            {t}
          </a>
        </span>
      ))}
    </p>
  );
}

function Cantidad({
  valor,
  menos,
  mas,
}: {
  valor: number;
  menos: () => void;
  mas: () => void;
}) {
  const boton = 'h-11 w-11 rounded-lg border border-borde bg-panel2 text-xl leading-none';
  return (
    <div className="flex items-center gap-1">
      <button type="button" onClick={menos} className={boton} aria-label="Quitar uno">
        −
      </button>
      <span className="w-8 text-center font-bold">{valor}</span>
      <button type="button" onClick={mas} className={boton} aria-label="Agregar uno">
        +
      </button>
    </div>
  );
}

function Elegir({
  producto,
  alCerrar,
  alAgregar,
}: {
  producto: Producto;
  alCerrar: () => void;
  alAgregar: (cantidad: number, notas: string) => void;
}) {
  const ventana = useRef<HTMLDialogElement>(null);
  const [cantidad, setCantidad] = useState(1);
  const [notas, setNotas] = useState('');
  const adicional = esAdicional(producto);

  useEffect(() => {
    if (!ventana.current?.open) ventana.current?.showModal();
  }, []);

  return (
    <dialog
      ref={ventana}
      aria-label={producto.nombre}
      onClose={alCerrar}
      onClick={(e) => {
        if (e.target === e.currentTarget) e.currentTarget.close();
      }}
      className="mx-auto mb-0 mt-auto w-full max-w-lg rounded-t-2xl border border-borde bg-panel text-texto backdrop:bg-black/60 sm:mb-auto sm:rounded-2xl"
    >
      <div className="space-y-4 p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-sm text-suave">{producto.categoria}</p>
            <h2 className="text-xl font-bold">{producto.nombre}</h2>
            {producto.descripcion && <p className="text-sm text-suave">{producto.descripcion}</p>}
          </div>
          <button
            type="button"
            onClick={() => ventana.current?.close()}
            className="-mr-2 -mt-2 px-3 py-2 text-sm text-suave"
          >
            Cerrar
          </button>
        </div>
        <div>
          <label className="etiqueta" htmlFor="notas">
            {adicional ? '¿A cuál producto se lo ponemos?' : '¿Algo especial? (opcional)'}
          </label>
          <input
            id="notas"
            className="campo text-base"
            maxLength={140}
            value={notas}
            onChange={(e) => setNotas(e.target.value)}
            placeholder={adicional ? 'A la hamburguesa mixta' : 'Sin cebolla, salsa aparte...'}
          />
        </div>
        <div className="flex items-center gap-3">
          <Cantidad
            valor={cantidad}
            menos={() => setCantidad((c) => Math.max(1, c - 1))}
            mas={() => setCantidad((c) => Math.min(MAX_CANTIDAD, c + 1))}
          />
          <button
            type="button"
            onClick={() => alAgregar(cantidad, notas.replace(/\s+/g, ' ').trim())}
            className="btn-marca flex-1"
          >
            Agregar {dinero(producto.precio * cantidad)}
          </button>
        </div>
      </div>
    </dialog>
  );
}

function Pedido({
  carrito,
  porId,
  subtotal,
  domicilio,
  recoger,
  nequi,
  breB,
  valorDomicilio,
  recibe,
  alCambiar,
  alVolver,
  alEnviar,
}: {
  carrito: Linea[];
  porId: Map<number, Producto>;
  subtotal: number;
  domicilio: boolean;
  recoger: boolean;
  nequi: boolean;
  breB: boolean;
  valorDomicilio: number;
  recibe: boolean;
  alCambiar: (i: number, delta: number) => void;
  alVolver: () => void;
  alEnviar: (token: string) => void;
}) {
  const router = useRouter();
  const [tipo, setTipo] = useState<'domicilio' | 'llevar'>(domicilio ? 'domicilio' : 'llevar');
  const [pago, setPago] = useState<'efectivo' | 'nequi' | 'bre_b' | null>(null);
  const [error, setError] = useState('');
  const [enviando, setEnviando] = useState(false);
  // El mismo en cada reintento, para que un doble toque no pida dos veces.
  const token = useRef('');

  const esDomicilio = tipo === 'domicilio';
  const envio = esDomicilio ? valorDomicilio : 0;
  const digital = pago === 'nequi' || pago === 'bre_b';

  if (carrito.length === 0 && !enviando) {
    return (
      <div className="px-4 py-12 text-center">
        <p className="text-suave">Tu pedido está vacío.</p>
        <button onClick={alVolver} className="btn-marca mt-4">
          Ver la carta
        </button>
      </div>
    );
  }

  const enviar = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const dato = (n: string) => String(fd.get(n) ?? '');
    setError('');
    setEnviando(true);
    token.current ||= nuevoToken();
    try {
      const r = await enviarPedidoTienda({
        token: token.current,
        tipo,
        nombre: dato('nombre'),
        telefono: dato('telefono'),
        direccion: dato('direccion'),
        notas: dato('notas'),
        pago: pago ?? 'efectivo',
        subtotal,
        valor_domicilio: envio,
        items: carrito,
      });
      if (r.ok) {
        alEnviar(token.current);
        router.push(`/tienda/pedido/${token.current}`);
        return;
      }
      setError(r.error);
    } catch {
      setError('No se pudo enviar. Revisa tu internet y toca otra vez: no se va a pedir dos veces.');
    }
    setEnviando(false);
  };

  return (
    <form onSubmit={enviar} className="space-y-6 px-4">
      <button type="button" onClick={alVolver} className="text-sm font-semibold text-suave">
        ← Seguir mirando la carta
      </button>

      <section>
        <h2 className="text-lg font-bold">Tu pedido</h2>
        <ul className="divide-y divide-borde">
          {carrito.map((l, i) => {
            const p = porId.get(l.producto_id);
            if (!p) return null;
            return (
              <li key={`${l.producto_id}-${l.notas}`} className="flex items-center gap-3 py-3">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{p.nombre}</p>
                  <p className="text-sm text-suave">{p.categoria}</p>
                  {l.notas && <p className="break-words text-sm text-marca">{l.notas}</p>}
                  <p className="text-sm">{dinero(p.precio * l.cantidad)}</p>
                </div>
                <Cantidad
                  valor={l.cantidad}
                  menos={() => alCambiar(i, -1)}
                  mas={() => alCambiar(i, 1)}
                />
              </li>
            );
          })}
        </ul>
      </section>

      <fieldset>
        <legend className="mb-2 text-lg font-bold">¿Cómo lo quieres recibir?</legend>
        <div className="grid grid-cols-2 gap-2">
          {domicilio && (
            <Opcion
              nombre="tipo"
              valor="domicilio"
              marcada={esDomicilio}
              alElegir={() => setTipo('domicilio')}
            >
              A domicilio
            </Opcion>
          )}
          {recoger && (
            <Opcion
              nombre="tipo"
              valor="llevar"
              marcada={!esDomicilio}
              alElegir={() => setTipo('llevar')}
            >
              Lo recojo
            </Opcion>
          )}
        </div>
      </fieldset>

      <section className="space-y-3">
        <h2 className="text-lg font-bold">Tus datos</h2>
        <Campo id="nombre" etiqueta="Nombre" autoComplete="name" maxLength={80} required />
        <Campo
          id="telefono"
          etiqueta="Celular con WhatsApp"
          autoComplete="tel-national"
          inputMode="tel"
          maxLength={20}
          placeholder="300 000 0000"
          required
        />
        {esDomicilio && (
          <>
            <Campo
              id="direccion"
              etiqueta="Dirección y barrio"
              autoComplete="street-address"
              maxLength={200}
              placeholder="Calle 00 # 00-00, barrio"
              ayuda="Si no es en Soledad, escribe también el municipio."
              required
            />
            <Campo
              id="notas"
              etiqueta="Indicaciones para llegar (opcional)"
              maxLength={200}
              placeholder="Torre 2, apto 301, casa de rejas negras"
            />
          </>
        )}
        <p className="text-xs text-suave">
          Usamos estos datos solo para entregarte el pedido y comunicarnos contigo.
        </p>
      </section>

      <fieldset>
        <legend className="mb-2 text-lg font-bold">¿Cómo vas a pagar?</legend>
        <div className="space-y-2">
          <Opcion
            nombre="pago"
            valor="efectivo"
            marcada={pago === 'efectivo'}
            alElegir={() => setPago('efectivo')}
          >
            {esDomicilio ? 'Efectivo al recibir' : 'En el local, cuando lo recoja'}
          </Opcion>
          {nequi && (
            <Opcion
              nombre="pago"
              valor="nequi"
              marcada={pago === 'nequi'}
              alElegir={() => setPago('nequi')}
            >
              Nequi
            </Opcion>
          )}
          {breB && (
            <Opcion
              nombre="pago"
              valor="bre_b"
              marcada={pago === 'bre_b'}
              alElegir={() => setPago('bre_b')}
            >
              Llave Bre-B
            </Opcion>
          )}
        </div>
        {digital && (
          <p className="mt-2 text-sm text-suave">
            En la pantalla que sigue te damos los datos y subes la captura del pago.
          </p>
        )}
      </fieldset>

      <dl className="space-y-1 border-t border-borde pt-4">
        <div className="flex justify-between text-suave">
          <dt>Productos</dt>
          <dd>{dinero(subtotal)}</dd>
        </div>
        {esDomicilio && (
          <div className="flex justify-between text-suave">
            <dt>Domicilio</dt>
            <dd>{dinero(envio)}</dd>
          </div>
        )}
        <div className="flex justify-between text-xl font-bold">
          <dt>Total</dt>
          <dd>{dinero(subtotal + envio)}</dd>
        </div>
        {esDomicilio && !digital && (
          <p className="text-sm text-suave">
            El valor del domicilio puede cambiar según tu barrio. Te lo confirmamos al aceptar.
          </p>
        )}
      </dl>

      {error && (
        <p role="alert" className="rounded-lg border border-alerta/40 bg-alerta/10 p-3 text-alerta">
          {error}
        </p>
      )}
      <button disabled={enviando || !recibe} className="btn-marca w-full py-4 text-base">
        {enviando
          ? 'Enviando...'
          : digital
            ? `Enviar pedido y pagar ${dinero(subtotal + envio)}`
            : `Enviar pedido de ${cuantos(carrito.reduce((s, l) => s + l.cantidad, 0), 'producto')}`}
      </button>
    </form>
  );
}

function Opcion({
  nombre,
  valor,
  marcada,
  alElegir,
  children,
}: {
  nombre: string;
  valor: string;
  marcada?: boolean;
  alElegir?: () => void;
  children: React.ReactNode;
}) {
  return (
    <label className="flex cursor-pointer items-center gap-3 rounded-lg border border-borde bg-panel2 px-3 py-3 has-[:checked]:border-marca has-[:checked]:bg-marca/10">
      <input
        type="radio"
        name={nombre}
        value={valor}
        required
        {...(alElegir ? { checked: marcada, onChange: alElegir } : {})}
      />
      {children}
    </label>
  );
}

function Campo({
  id,
  etiqueta,
  ayuda,
  ...resto
}: { id: string; etiqueta: string; ayuda?: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div>
      <label className="etiqueta" htmlFor={id}>
        {etiqueta}
      </label>
      <input id={id} name={id} className="campo text-base" {...resto} />
      {ayuda && <p className="mt-1 text-xs text-suave">{ayuda}</p>}
    </div>
  );
}
