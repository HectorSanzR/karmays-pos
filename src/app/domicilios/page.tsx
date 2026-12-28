import Link from 'next/link';
import { AutoRefresco } from '@/components/AutoRefresco';
import { BotonEnviar } from '@/components/BotonEnviar';
import { CampoDinero } from '@/components/CampoDinero';
import { exigir, puede } from '@/lib/sesion';
import { baseAlDia, listarPedidos } from '@/lib/consultas';
import { crearPedidoDirecto } from '@/lib/acciones';
import { FORMAS_PAGO, cuantos, dinero, hora, numeroOrden, transcurrido } from '@/lib/formato';
import { EstadoChip } from '@/components/EstadoChip';
import { ChipCuenta } from '@/components/ChipCuenta';

export const dynamic = 'force-dynamic';

export default async function Domicilios() {
  const usuario = await exigir('domicilios');
  const imprime = puede(usuario, 'cobrar');

  const alDia = await baseAlDia();
  const activos = await listarPedidos('domicilio', [
    'abierto',
    'en_cocina',
    'listo',
    'en_camino',
    'entregado',
  ]);
  const cerrados = (await listarPedidos('domicilio', ['pagado'])).slice(0, 20);

  return (
    <div className="mx-auto grid max-w-7xl gap-4 p-4 lg:grid-cols-[380px_1fr]">
      <AutoRefresco />
      <section className="tarjeta h-fit min-w-0 p-4">
        <h2 className="mb-4 text-lg font-bold">Nuevo domicilio</h2>
        <form action={crearPedidoDirecto} className="space-y-3">
          <input type="hidden" name="tipo" value="domicilio" />
          <div>
            <label className="etiqueta" htmlFor="cliente_nombre">
              Cliente
            </label>
            <input
              id="cliente_nombre"
              name="cliente_nombre"
              className="campo"
              placeholder="Nombre de quien pide"
              required
            />
          </div>
          <div>
            <label className="etiqueta" htmlFor="cliente_telefono">
              Teléfono
            </label>
            <input
              id="cliente_telefono"
              name="cliente_telefono"
              className="campo"
              inputMode="tel"
              placeholder="300 000 0000"
              required
            />
          </div>
          <div>
            <label className="etiqueta" htmlFor="cliente_direccion">
              Dirección
            </label>
            <textarea
              id="cliente_direccion"
              name="cliente_direccion"
              className="campo"
              rows={2}
              placeholder="Calle 00 # 00-00, apto / barrio"
              required
            />
            <p className="mt-1 text-xs text-suave">
              Si no es en Soledad, escribe también el municipio.
            </p>
          </div>
          <div>
            <label className="etiqueta" htmlFor="valor_domicilio">
              Valor del domicilio
            </label>
            <CampoDinero id="valor_domicilio" name="valor_domicilio" inicial={5000} />
          </div>
          <div>
            <label className="etiqueta" htmlFor="cliente_notas">
              Indicaciones para llegar
            </label>
            <input
              id="cliente_notas"
              name="cliente_notas"
              className="campo"
              placeholder="Torre 2, timbre dañado, etc."
            />
          </div>
          {alDia ? (
            <fieldset>
              <legend className="etiqueta">¿Cómo va a pagar?</legend>
              <div className="space-y-2">
                {FORMAS_PAGO.map(([v, t]) => (
                  <label
                    key={v}
                    className="flex cursor-pointer items-center gap-3 rounded-lg border border-borde bg-panel2 px-3 py-2.5 text-sm has-[:checked]:border-marca has-[:checked]:bg-marca/10"
                  >
                    <input type="radio" name="forma_pago" value={v} required />
                    {t}
                  </label>
                ))}
              </div>
            </fieldset>
          ) : (
            <p className="text-xs text-marca">
              Para preguntar cómo va a pagar el cliente, falta actualizar la base
              de datos con «npm run db:esquema».
            </p>
          )}
          <BotonEnviar>Seguir: elegir productos</BotonEnviar>
        </form>
      </section>

      <section className="min-w-0 space-y-4">
        <div className="tarjeta overflow-hidden">
          <h2 className="flex flex-wrap items-center justify-between gap-2 border-b border-borde px-4 py-3 font-semibold">
            <span>En curso ({activos.length})</span>
            <span className="text-xs font-normal text-suave">
              El domiciliario se asigna en Despachar
            </span>
          </h2>
          {activos.length === 0 ? (
            <p className="px-4 py-10 text-center text-sm text-suave">
              No hay domicilios activos.
            </p>
          ) : (
            <ul className="divide-y divide-borde">
              {activos.map((p) => (
                <li key={p.id} className="px-4 py-3">
                  <Link href={`/pedido/${p.id}`} className="block group">
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="min-w-0 flex-1 basis-40">
                        <p className="truncate font-semibold group-hover:text-marca">
                          {p.cliente_nombre ?? `Pedido ${numeroOrden(p.numero, p.id)}`}
                          <span className="ml-2 text-xs font-normal text-suave">
                            {p.cliente_telefono}
                          </span>
                        </p>
                        <p className="truncate text-xs text-suave">
                          {p.cliente_direccion}
                        </p>
                      </div>
                      <EstadoChip estado={p.estado} />
                      <ChipCuenta pagado={p.pagado} total={p.total} forma={p.forma_pago} />
                      <span className="w-24 text-right font-semibold">
                        {dinero(p.total)}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-suave">
                      {numeroOrden(p.numero, p.id)} · {transcurrido(p.creado_en)}
                  {p.pedido_tienda_id ? ' · Tienda online' : ''} · {cuantos(p.items, 'producto')}
                      {p.domiciliario_nombre ? ` · 🛵 ${p.domiciliario_nombre}` : ''}
                    </p>
                    {p.cliente_notas && (
                      <p className="truncate text-xs text-marca">{p.cliente_notas}</p>
                    )}
                  </Link>

                  {/* El recibo solo lo abre quien cobra. */}
                  {imprime && (
                    <Link
                      href={`/pedido/${p.id}/recibo?imprimir=1`}
                      target="_blank"
                      className="mt-2 inline-block rounded-lg border border-borde px-3 py-1.5 text-xs text-suave hover:border-marca hover:text-marca"
                    >
                      Imprimir para la bolsa
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>

        {cerrados.length > 0 && (
          <div className="tarjeta overflow-hidden">
            <h2 className="border-b border-borde px-4 py-3 font-semibold">
              Ya entregados
            </h2>
            <ul className="divide-y divide-borde">
              {cerrados.map((p) => (
                <li key={p.id}>
                  <Link
                    href={`/pedido/${p.id}`}
                    className="group block px-4 py-3 transition hover:bg-panel2"
                  >
                    <div className="flex items-center gap-3">
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-semibold group-hover:text-marca">
                          {p.cliente_nombre ?? `Pedido ${numeroOrden(p.numero, p.id)}`}
                          <span className="ml-2 text-xs font-normal text-suave">
                            {p.cliente_telefono}
                          </span>
                        </p>
                        <p className="truncate text-xs text-suave">
                          {p.cliente_direccion}
                        </p>
                      </div>
                      <span className="w-24 text-right font-semibold">
                        {dinero(p.total)}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-suave">
                      {numeroOrden(p.numero, p.id)} · entregado {hora(p.cerrado_en)} · {cuantos(p.items, 'producto')}
                      {p.domiciliario_nombre ? ` · 🛵 ${p.domiciliario_nombre}` : ''}
                    </p>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>
    </div>
  );
}
