import Link from 'next/link';
import { AutoRefresco } from '@/components/AutoRefresco';
import { BotonEnviar } from '@/components/BotonEnviar';
import { exigir, puede } from '@/lib/sesion';
import {
  cajaAbierta,
  controlDomiciliarios,
  efectivoDomiciliarios,
  entregasDelTurno,
  listarPedidos,
  pagosSinFoto,
  type ControlDomiciliario,
  type EfectivoDomiciliario,
  type EntregaDelTurno,
  type ResumenPedido,
} from '@/lib/consultas';
import { crearUsuario } from '@/lib/acciones';
import { cuantos, dinero, hora, nombreMetodo, numeroOrden, transcurrido } from '@/lib/formato';
import { EstadoChip } from '@/components/EstadoChip';
import { EfectivoPorRecibir } from '@/components/EfectivoPorRecibir';
import { BotonDesactivar } from '@/components/BotonDesactivar';

export const dynamic = 'force-dynamic';

const ACTIVOS = ['abierto', 'en_cocina', 'listo', 'en_camino', 'entregado'];

export default async function Domiciliarios() {
  const usuario = await exigir('domiciliarios');
  const abrePedido = puede(usuario, 'domicilios');

  // El corte es el turno de caja, que abre y cierra el dueño: puede pasar de
  // la medianoche y no tiene por que coincidir con la fecha.
  const caja = await cajaAbierta();
  const gente = await controlDomiciliarios(caja?.id ?? null);
  const efectivo = await efectivoDomiciliarios(caja?.id ?? null);
  const sinFoto = await pagosSinFoto(caja?.id ?? null);
  const entregas = await entregasDelTurno(caja?.id ?? null);
  const pedidos = await listarPedidos('domicilio', ACTIVOS);

  const porPersona = pedidos.reduce<Record<number, ResumenPedido[]>>((acc, p) => {
    if (p.domiciliario_id) (acc[p.domiciliario_id] ??= []).push(p);
    return acc;
  }, {});
  const sinAsignar = pedidos.filter((p) => !p.domiciliario_id);

  // Totales del turno sumando a todo el mundo.
  const totales = gente.reduce(
    (acc, d) => {
      acc.cobrado += d.cobrado_turno;
      acc.digital += d.digital_turno;
      acc.enCalle += d.por_cobrar;
      acc.entregas += d.entregas_turno;
      acc.domicilios += d.domicilios_turno;
      for (const m of d.porMetodo) {
        acc.metodos[m.metodo] = (acc.metodos[m.metodo] ?? 0) + m.monto;
      }
      return acc;
    },
    {
      cobrado: 0,
      digital: 0,
      enCalle: 0,
      entregas: 0,
      domicilios: 0,
      metodos: {} as Record<string, number>,
    },
  );

  const metodosOrdenados = Object.entries(totales.metodos).sort((a, b) => b[1] - a[1]);

  return (
    <div className="mx-auto grid max-w-7xl gap-4 p-4 lg:grid-cols-[340px_1fr]">
      <AutoRefresco />
      <section className="min-w-0 space-y-4">
        <div className="tarjeta p-5">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-suave">
            Cuentas de domicilios del turno
          </h2>
          <p className="mt-1 text-3xl font-bold text-marca">{dinero(totales.cobrado)}</p>
          <p className="text-xs text-suave">{cuantos(totales.entregas, 'entrega cobrada', 'entregas cobradas')}</p>

          {metodosOrdenados.length > 0 ? (
            <dl className="mt-4 space-y-1 border-t border-borde pt-3 text-sm">
              {metodosOrdenados.map(([metodo, monto]) => (
                <div key={metodo} className="flex justify-between">
                  <dt className="text-suave">{nombreMetodo(metodo)}</dt>
                  <dd className="font-semibold">{dinero(monto)}</dd>
                </div>
              ))}
            </dl>
          ) : (
            <p className="mt-4 border-t border-borde pt-3 text-sm text-suave">
              Todavía no han cobrado nada en este turno.
            </p>
          )}

          <dl className="mt-3 space-y-1 border-t border-borde pt-3 text-sm">
            <div className="flex justify-between">
              <dt className="text-suave">Efectivo que falta recibir</dt>
              <dd className="font-bold text-ok">{dinero(efectivo.personas.reduce((s, p) => s + Math.max(0, p.pendiente), 0))}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-suave">Pagado por medios digitales</dt>
              <dd className="font-semibold">{dinero(totales.digital)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-suave">Les falta cobrar</dt>
              <dd className="font-bold text-marca">{dinero(totales.enCalle)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-suave">Domicilios de ellos</dt>
              <dd className="font-semibold">{dinero(totales.domicilios)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-suave">Sin domiciliario</dt>
              <dd className="font-semibold">{cuantos(sinAsignar.length, 'pedido')}</dd>
            </div>
          </dl>

          {!caja && (
            <p className="mt-3 text-xs text-marca">
              La caja está cerrada: nadie puede cobrar ahora mismo.
            </p>
          )}
        </div>
      </section>

      <section className="min-w-0 space-y-4">
        {caja && (
          <EfectivoPorRecibir control={efectivo} puedeRecibir={puede(usuario, 'caja')} />
        )}

        {sinFoto.length > 0 && (
          <div className="tarjeta border-marca/40 p-4">
            <h2 className="font-semibold text-marca">
              Pagos digitales sin foto ({sinFoto.length})
            </h2>
            <p className="mb-2 text-xs text-suave">
              Los marcó el domiciliario. Revisa que el dinero sí haya llegado a la
              cuenta.
            </p>
            <ul className="space-y-1 text-sm">
              {sinFoto.map((g, i) => {
                const texto = `${numeroOrden(g.numero, g.pedido_id)} · ${g.domiciliario} · ${nombreMetodo(g.metodo)} ${dinero(g.monto)}`;
                return (
                  <li key={i}>
                    {puede(usuario, 'cobrar') ? (
                      <Link
                        href={`/pedido/${g.pedido_id}/cobrar`}
                        className="hover:text-marca"
                      >
                        {texto} →
                      </Link>
                    ) : (
                      texto
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        {sinAsignar.length > 0 && (
          <div className="tarjeta border-marca/40 p-4">
            <h2 className="mb-2 font-semibold text-marca">
              {cuantos(sinAsignar.length, 'domicilio')} sin domiciliario
            </h2>
            <ul className="space-y-1 text-sm">
              {sinAsignar.map((p) => (
                <li key={p.id}>
                  {abrePedido ? (
                    <Link href={`/pedido/${p.id}`} className="hover:text-marca">
                      {numeroOrden(p.numero, p.id)} · {p.cliente_nombre} · {dinero(p.total)}
                    </Link>
                  ) : (
                    <span>
                      {numeroOrden(p.numero, p.id)} · {p.cliente_nombre} · {dinero(p.total)}
                    </span>
                  )}
                </li>
              ))}
            </ul>
            <Link
              href="/asignacion"
              className="mt-3 inline-block text-xs text-suave hover:text-marca"
            >
              Asignarlos en Despachar →
            </Link>
          </div>
        )}

        {gente.length === 0 ? (
          <div className="tarjeta p-10 text-center text-sm text-suave">
            Todavía no hay domiciliarios. Agrégalos en «Nuevo domiciliario».
          </div>
        ) : (
          <div className="grid gap-3 xl:grid-cols-2">
            {gente.map((d) => (
              <Ficha
                key={d.id}
                d={d}
                efectivo={efectivo.personas.find((p) => p.id === d.id)}
                abrePedido={abrePedido}
                verCodigo={puede(usuario, 'usuarios')}
                enRuta={porPersona[d.id] ?? []}
                entregas={entregas.filter((e) => e.domiciliario_id === d.id)}
              />
            ))}
          </div>
        )}

        <details className="tarjeta p-4" open={gente.length === 0}>
          <summary className="cursor-pointer font-semibold">Nuevo domiciliario</summary>
          <form action={crearUsuario} className="mt-4 max-w-sm space-y-3">
            <input type="hidden" name="rol" value="domiciliario" />
            <div>
              <label className="etiqueta" htmlFor="nombre">
                Nombre
              </label>
              <input
                id="nombre"
                name="nombre"
                className="campo"
                placeholder="Como lo llaman"
                required
              />
            </div>
            <div>
              <label className="etiqueta" htmlFor="telefono">
                Teléfono
              </label>
              <input
                id="telefono"
                name="telefono"
                className="campo"
                inputMode="tel"
                placeholder="300 000 0000"
              />
            </div>
            <BotonEnviar>Agregar</BotonEnviar>
            <p className="text-xs text-suave">
              Al crearlo se genera su código de acceso. El administrador lo ve en
              Equipo.
            </p>
          </form>
        </details>
      </section>
    </div>
  );
}

function Ficha({
  d,
  verCodigo,
  efectivo,
  abrePedido,
  enRuta,
  entregas,
}: {
  d: ControlDomiciliario;
  /** Con el codigo se entra como esa persona: solo lo ve el administrador. */
  verCodigo: boolean;
  efectivo: EfectivoDomiciliario | undefined;
  abrePedido: boolean;
  enRuta: ResumenPedido[];
  entregas: EntregaDelTurno[];
}) {
  return (
    <div className="tarjeta flex flex-col p-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 className="font-bold">{d.nombre}</h3>
          {d.telefono && <p className="text-xs text-suave">{d.telefono}</p>}
          {verCodigo && d.codigo && (
            <p className="mt-1 text-xs text-suave">
              Código:{' '}
              <span className="font-mono text-base font-bold tracking-widest text-marca">
                {d.codigo}
              </span>
            </p>
          )}
        </div>
        <BotonDesactivar id={d.id} nombre={d.nombre} />
      </div>

      <div className="mt-4 flex items-end justify-between border-t border-borde pt-3">
        <div>
          <p className="text-xs text-suave">Total de sus entregas</p>
          <p className="text-2xl font-bold text-marca">{dinero(d.cobrado_turno)}</p>
        </div>
        <p className="text-sm text-suave">
          {d.entregas_turno} entrega{d.entregas_turno === 1 ? '' : 's'} · {d.en_ruta} por cobrar
        </p>
      </div>

      {d.porMetodo.length > 0 && (
        <dl className="mt-3 space-y-1 text-sm">
          <dt className="etiqueta">Cómo pagaron los clientes</dt>
          {d.porMetodo.map((m) => (
            <div key={m.metodo} className="flex justify-between">
              <dt className="text-suave">
                {nombreMetodo(m.metodo)}{' '}
                <span className="text-xs text-suave/70">({m.n})</span>
              </dt>
              <dd className="font-semibold">{dinero(m.monto)}</dd>
            </div>
          ))}
        </dl>
      )}

      <dl className="mt-3 space-y-1 border-t border-borde pt-3 text-sm">
        <div className="flex justify-between">
          <dt className="text-suave">Efectivo que debe entregar</dt>
          <dd className="text-base font-bold text-ok">
            {dinero(Math.max(0, efectivo?.pendiente ?? 0))}
          </dd>
        </div>
        <div className="flex justify-between">
          <dt className="text-suave">Le falta cobrar</dt>
          <dd className="font-bold text-marca">{dinero(d.por_cobrar)}</dd>
        </div>
        <div className="flex justify-between">
          <dt className="text-suave">Ganó en domicilios</dt>
          <dd className="font-semibold">{dinero(d.domicilios_turno)}</dd>
        </div>
      </dl>

      {enRuta.length > 0 && (
        <div className="mt-3 border-t border-borde pt-3">
          <p className="etiqueta">Pedidos que tiene ahora</p>
          <ul className="space-y-1 text-xs">
            {enRuta.map((p) => {
              const fila = (
                <>
                  <span className="min-w-0 flex-1 truncate">
                    {numeroOrden(p.numero, p.id)} {p.cliente_direccion}
                  </span>
                  <EstadoChip estado={p.estado} />
                  <span className="whitespace-nowrap text-suave">
                    {transcurrido(p.creado_en)}
                  </span>
                </>
              );
              return (
                <li key={p.id}>
                  {abrePedido ? (
                    <Link
                      href={`/pedido/${p.id}`}
                      className="flex items-center gap-2 hover:text-marca"
                    >
                      {fila}
                    </Link>
                  ) : (
                    <div className="flex items-center gap-2">{fila}</div>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {entregas.length > 0 && (
        <details className="mt-3 border-t border-borde pt-3">
          <summary className="cursor-pointer text-xs font-semibold text-suave">
            Ver {cuantos(entregas.length, 'entrega')} del turno
          </summary>
          <ul className="mt-2 space-y-1 text-xs">
            {entregas.map((e) => (
              <li key={e.id} className="flex items-center gap-2">
                <span className="w-10 shrink-0 text-suave">{hora(e.cerrado_en)}</span>
                <span className="min-w-0 flex-1 truncate">
                  {numeroOrden(e.numero, e.id)} {e.cliente_nombre}
                  {e.valor_domicilio > 0 && (
                    <span className="text-suave">
                      {' '}
                      · domicilio {dinero(e.valor_domicilio)}
                    </span>
                  )}
                </span>
                <span className="shrink-0 text-suave">
                  {(e.metodos ?? '')
                    .split(',')
                    .filter(Boolean)
                    .map(nombreMetodo)
                    .join(' + ')}
                </span>
                <span className="w-20 shrink-0 text-right font-semibold">
                  {dinero(e.total)}
                </span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
