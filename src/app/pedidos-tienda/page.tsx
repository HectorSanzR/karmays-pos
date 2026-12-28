import Link from 'next/link';
import { AjustesTienda } from '@/components/AjustesTienda';
import { AvisoWhatsApp } from '@/components/AvisoWhatsApp';
import { SolicitudTienda } from '@/components/SolicitudTienda';
import { cajaAbierta } from '@/lib/consultas';
import { negocio } from '@/lib/db';
import { dinero, hora, numeroOrden } from '@/lib/formato';
import { exigir, puede } from '@/lib/sesion';
import {
  configTienda,
  datosPago,
  pagosInstalados,
  productosParaAjustar,
  solicitudesNuevas,
  solicitudesRespondidas,
  tiendaInstalada,
} from '@/lib/tienda';

export const dynamic = 'force-dynamic';

export default async function PedidosTienda() {
  const usuario = await exigir('tienda');

  if (!(await tiendaInstalada())) {
    return (
      <p className="mx-auto max-w-2xl p-4 text-marca">
        Para usar la tienda online falta actualizar la base de datos con «npm run db:esquema».
      </p>
    );
  }

  const nuevas = await solicitudesNuevas();
  const respondidas = await solicitudesRespondidas();
  const pago = await datosPago();
  const nombre = negocio()?.nombre ?? '';

  return (
    <div className="mx-auto grid max-w-7xl gap-4 p-4 lg:grid-cols-[1fr_360px]">
      <div className="min-w-0 space-y-4">
        <h1 className="text-lg font-bold">Por responder ({nuevas.length})</h1>
        {nuevas.length === 0 ? (
          <p className="tarjeta px-4 py-10 text-center text-sm text-suave">
            No hay pedidos por responder. Cuando entre uno, suena un aviso.
          </p>
        ) : (
          nuevas.map((p) => <SolicitudTienda key={p.id} solicitud={p} />)
        )}

        {respondidas.length > 0 && (
          <section className="tarjeta overflow-hidden">
            <h2 className="border-b border-borde px-4 py-3 font-semibold">Últimos respondidos</h2>
            <ul className="divide-y divide-borde">
              {respondidas.map((p) => (
                <li key={p.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                  <div className="min-w-0 flex-1 basis-48">
                    <p className="truncate font-semibold">{p.cliente_nombre}</p>
                    <p className="text-xs text-suave">
                      {p.estado === 'rechazado'
                        ? `Rechazado${p.motivo ? `: ${p.motivo}` : ''}`
                        : `Pedido ${numeroOrden(p.numero, p.pedido_id ?? undefined)}`}{' '}
                      · {hora(p.respondido_en)} · {dinero(p.subtotal + p.valor_domicilio)}
                    </p>
                  </div>
                  <AvisoWhatsApp solicitud={p} negocio={nombre} pago={pago} />
                  {p.pedido_id && (
                    <Link href={`/pedido/${p.pedido_id}`} className="btn-neutro py-2">
                      Abrir pedido
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>

      <AjustesTienda
        config={await configTienda()}
        pago={pago}
        pagosListos={await pagosInstalados()}
        puedeCambiarPago={puede(usuario, 'usuarios')}
        productos={await productosParaAjustar()}
        hayCaja={(await cajaAbierta()) !== null}
      />
    </div>
  );
}
