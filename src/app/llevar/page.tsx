import Link from 'next/link';
import { AutoRefresco } from '@/components/AutoRefresco';
import { BotonEnviar } from '@/components/BotonEnviar';
import { exigir, puede } from '@/lib/sesion';
import { listarPedidos, type ResumenPedido } from '@/lib/consultas';
import { crearPedidoDirecto } from '@/lib/acciones';
import { cuantos, dinero, hora, numeroOrden, transcurrido } from '@/lib/formato';
import { EstadoChip } from '@/components/EstadoChip';
import { ChipCuenta } from '@/components/ChipCuenta';
import { BotonEntregar } from '@/components/BotonEntregar';

export const dynamic = 'force-dynamic';

/**
 * Pedidos que el cliente recoge en el local. Pagar y recibir son dos momentos
 * distintos: lo pagado sigue aqui hasta que alguien marca que se entrego.
 */
export default async function ParaLlevar() {
  const usuario = await exigir('llevar');
  const cobra = puede(usuario, 'cobrar');

  const activos = await listarPedidos('llevar', [
    'abierto',
    'en_cocina',
    'listo',
    'entregado',
  ]);
  const cerrados = (await listarPedidos('llevar', ['pagado'])).slice(0, 20);

  const pagado = (p: ResumenPedido) => p.total > 0 && p.pagado >= p.total;
  const porEntregar = activos.filter(pagado);
  const porCobrar = activos.filter((p) => !pagado(p));

  return (
    <div className="mx-auto grid max-w-7xl gap-4 p-4 lg:grid-cols-[380px_1fr]">
      <AutoRefresco />
      <section className="tarjeta h-fit min-w-0 p-4">
        <h2 className="text-lg font-bold">Nuevo pedido para llevar</h2>
        <p className="mb-4 mt-1 text-sm text-suave">
          El cliente lo recoge aquí. Si hay que llevárselo, va en Domicilios.
        </p>
        <form action={crearPedidoDirecto} className="space-y-3">
          <input type="hidden" name="tipo" value="llevar" />
          <div>
            <label className="etiqueta" htmlFor="cliente_nombre">
              Cliente
            </label>
            <input
              id="cliente_nombre"
              name="cliente_nombre"
              className="campo"
              placeholder="A nombre de quién"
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
              placeholder="Opcional"
            />
          </div>
          <BotonEnviar>Seguir: elegir productos</BotonEnviar>
        </form>
      </section>

      <section className="min-w-0 space-y-4">
        <Grupo
          titulo="Pagados, falta entregar"
          vacio="Nadie está esperando un pedido pagado."
          pedidos={porEntregar}
          resaltado
          accion={(p) => <BotonEntregar id={p.id} />}
        />
        <Grupo
          titulo="Falta cobrar"
          vacio="No hay pedidos por cobrar."
          pedidos={porCobrar}
          accion={(p) =>
            cobra && p.total > 0 ? (
              <Link href={`/pedido/${p.id}/cobrar`} className="btn-marca py-2">
                Cobrar
              </Link>
            ) : null
          }
        />

        {cerrados.length > 0 && (
          <div className="tarjeta overflow-hidden">
            <h2 className="border-b border-borde px-4 py-3 font-semibold">
              Ya entregados
            </h2>
            <ul className="divide-y divide-borde text-sm">
              {cerrados.map((p) => (
                <li key={p.id}>
                  <Link
                    href={`/pedido/${p.id}`}
                    className="flex items-center gap-3 px-4 py-2.5 hover:bg-panel2"
                  >
                    <span className="min-w-0 flex-1 truncate">
                      {numeroOrden(p.numero, p.id)} · {p.cliente_nombre}
                    </span>
                    <span className="text-xs text-suave">{hora(p.cerrado_en)}</span>
                    <span className="font-semibold">{dinero(p.total)}</span>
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

function Grupo({
  titulo,
  vacio,
  pedidos,
  accion,
  resaltado = false,
}: {
  titulo: string;
  vacio: string;
  pedidos: ResumenPedido[];
  accion: (p: ResumenPedido) => React.ReactNode;
  resaltado?: boolean;
}) {
  const llama = resaltado && pedidos.length > 0;
  return (
    <div className={`tarjeta overflow-hidden ${llama ? 'border-marca/50' : ''}`}>
      <h2
        className={`border-b border-borde px-4 py-3 font-semibold ${
          llama ? 'text-marca' : ''
        }`}
      >
        {titulo} ({pedidos.length})
      </h2>
      {pedidos.length === 0 ? (
        <p className="px-4 py-8 text-center text-sm text-suave">{vacio}</p>
      ) : (
        <ul className="divide-y divide-borde">
          {pedidos.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
              <Link
                href={`/pedido/${p.id}`}
                className="group min-w-0 flex-1 basis-48"
              >
                <p className="truncate font-semibold group-hover:text-marca">
                  {p.cliente_nombre ?? `Pedido ${numeroOrden(p.numero, p.id)}`}
                </p>
                <p className="text-xs text-suave">
                  {numeroOrden(p.numero, p.id)} · {transcurrido(p.creado_en)}
                  {p.pedido_tienda_id ? ' · Tienda online' : ''} ·{' '}
                  {cuantos(p.items, 'producto')}
                  {p.cliente_telefono ? ` · ${p.cliente_telefono}` : ''}
                </p>
              </Link>
              {/* Pagado y sin enviar: el cliente espera algo que cocina no sabe. */}
              {p.estado === 'abierto' && p.items > 0 ? (
                <span className="chip bg-alerta/15 text-alerta">
                  Falta enviar a cocina
                </span>
              ) : (
                <EstadoChip estado={p.estado} />
              )}
              <ChipCuenta pagado={p.pagado} total={p.total} />
              <span className="font-semibold">{dinero(p.total)}</span>
              {accion(p)}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
