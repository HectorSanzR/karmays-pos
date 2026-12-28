import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { AutoRefresco } from '@/components/AutoRefresco';
import { BotonCopiar } from '@/components/BotonCopiar';
import { SubirCaptura } from '@/components/SubirCaptura';
import { Telefonos } from '@/components/Tienda';
import { negocio } from '@/lib/db';
import { dinero, hora, numeroOrden } from '@/lib/formato';
import { datosPago, solicitudPorToken, tiendaInstalada, type PedidoTienda } from '@/lib/tienda';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = { title: 'Tu pedido', robots: { index: false } };

/** Lo que se le dice al cliente segun por donde va su pedido en el POS. */
function situacion(p: PedidoTienda): { titulo: string; detalle: string; vivo: boolean } {
  const recoge = p.tipo === 'llevar';
  if (p.estado === 'nuevo') {
    switch (p.captura) {
      case 'falta':
        return {
          titulo: 'Falta tu pago',
          detalle: 'Son dos pasos. Apenas lo confirmemos, empezamos a prepararlo.',
          vivo: true,
        };
      case 'no_llego':
        return {
          titulo: 'No vemos tu pago',
          detalle: 'Revisa en tu app que sí haya salido y envíanos otra vez la captura.',
          vivo: true,
        };
      case 'enviada':
        return {
          titulo: 'Estamos revisando tu pago',
          detalle: 'Ya tenemos tu captura. No tienes que hacer nada más: aquí te confirmamos.',
          vivo: true,
        };
      default:
        return {
          titulo: 'Recibimos tu pedido',
          detalle: 'Estamos revisándolo. Deja esta página abierta: aquí te confirmamos.',
          vivo: true,
        };
    }
  }
  if (p.estado === 'rechazado' || p.estado_pedido === 'anulado') {
    return {
      titulo: 'No pudimos tomar tu pedido',
      detalle: `${p.motivo ?? 'Llámanos y lo resolvemos'}.${
        p.medio_pago ? ' Si ya pagaste, llámanos para devolverte el dinero.' : ''
      }`,
      vivo: false,
    };
  }
  const listoA =
    p.minutos
      ? `Hora estimada para ${recoge ? 'recogerlo' : 'recibirlo'}: ${hora(
          new Date(new Date(p.respondido_en!).getTime() + p.minutos * 60_000).toISOString(),
        )}`
      : '';
  switch (p.estado_pedido) {
    case 'en_cocina':
      return { titulo: 'Lo estamos preparando', detalle: listoA, vivo: true };
    case 'listo':
      return recoge
        ? { titulo: 'Ya puedes recogerlo', detalle: 'Te esperamos en el local.', vivo: true }
        : { titulo: 'Está listo para salir', detalle: listoA, vivo: true };
    case 'en_camino':
      return { titulo: 'Va en camino', detalle: 'Ten a la mano el celular.', vivo: true };
    case 'entregado':
    case 'pagado':
      return { titulo: 'Entregado', detalle: 'Gracias por pedir con nosotros.', vivo: false };
    default:
      return {
        titulo: 'Aceptamos tu pedido',
        detalle: listoA,
        vivo: true,
      };
  }
}

/** En que parte del recorrido va, para verlo sin leer. */
function pasoActual(p: PedidoTienda): number {
  if (p.estado === 'nuevo') return 0;
  switch (p.estado_pedido) {
    case 'listo':
      return p.tipo === 'llevar' ? 2 : 1;
    case 'en_camino':
      return 2;
    case 'entregado':
    case 'pagado':
      return 3;
    default:
      return 1;
  }
}

function Recorrido({ p }: { p: PedidoTienda }) {
  const actual = pasoActual(p);
  const pasos = [
    p.medio_pago ? 'Pago' : 'Confirmación',
    'Preparación',
    p.tipo === 'llevar' ? 'Listo' : 'En camino',
    'Entregado',
  ];
  return (
    <ol className="grid grid-cols-4 gap-1.5 text-center text-xs">
      {pasos.map((t, i) => (
        <li
          key={t}
          aria-current={i === actual ? 'step' : undefined}
          className={`border-t-4 pt-1.5 ${
            i <= actual ? 'border-marca' : 'border-borde text-suave'
          } ${i === actual ? 'font-bold text-marca' : ''}`}
        >
          {t}
        </li>
      ))}
    </ol>
  );
}

export default async function SeguirPedido({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const p = (await tiendaInstalada()) ? await solicitudPorToken(token) : null;
  if (!p) notFound();

  const s = situacion(p);
  const total = p.subtotal + p.valor_domicilio;
  const cuenta =
    p.medio_pago && p.estado === 'nuevo' ? (await datosPago())[p.medio_pago] : null;
  const porPagar = p.captura === 'falta' || p.captura === 'no_llego';
  return (
    <div className="mx-auto max-w-md space-y-6 p-4 pt-8">
      {s.vivo && <AutoRefresco segundos={20} />}
      {p.estado !== 'rechazado' && p.estado_pedido !== 'anulado' && <Recorrido p={p} />}
      <header aria-live="polite">
        <p className="text-sm text-suave">
          {p.numero ? `Pedido ${numeroOrden(p.numero)} · ` : ''}
          {hora(p.creado_en)}
        </p>
        <h1 className="mt-1 text-2xl font-bold">{s.titulo}</h1>
        <p className="mt-2">{s.detalle}</p>
      </header>

      {p.estado === 'nuevo' && porPagar && (
        <section className="space-y-5 rounded-xl border border-marca/50 bg-marca/10 p-4">
          {cuenta && (
            <div className="space-y-3">
              <p>
                <span className="font-bold">1.</span> Paga{' '}
                <span className="font-bold">{dinero(total)}</span>{' '}
                {p.medio_pago === 'nequi' ? 'por Nequi a este número:' : 'a esta llave Bre-B:'}
              </p>
              <p className="select-all break-all text-3xl font-bold text-marca">{cuenta}</p>
              <BotonCopiar texto={cuenta}>
                {p.medio_pago === 'nequi' ? 'Copiar el número' : 'Copiar la llave'}
              </BotonCopiar>
            </div>
          )}
          <div className="space-y-3">
            <p>
              <span className="font-bold">2.</span> Toma captura del pago y envíala aquí:
            </p>
            <SubirCaptura token={p.token} />
          </div>
        </section>
      )}
      {p.estado === 'nuevo' && p.captura === 'enviada' && <SubirCaptura token={p.token} cambiar />}

      <section className="tarjeta p-4">
        <ul className="space-y-2">
          {p.items.map((i, n) => (
            <li key={n} className="flex gap-3">
              <span className="font-bold">{i.cantidad}×</span>
              <span className="min-w-0 flex-1">
                {i.nombre} <span className="text-sm text-suave">{i.categoria}</span>
                {i.notas && <span className="block break-words text-sm text-marca">{i.notas}</span>}
              </span>
              <span>{dinero(i.precio * i.cantidad)}</span>
            </li>
          ))}
        </ul>
        <dl className="mt-3 border-t border-borde pt-3">
          {p.tipo === 'domicilio' && (
            <div className="flex justify-between text-suave">
              <dt>Domicilio</dt>
              <dd>{dinero(p.valor_domicilio)}</dd>
            </div>
          )}
          <div className="flex justify-between text-lg font-bold">
            <dt>Total</dt>
            <dd>{dinero(total)}</dd>
          </div>
        </dl>
      </section>

      <div className="text-sm text-suave">
        <p>¿Quieres cambiar algo o tienes una duda?</p>
        <Telefonos telefonos={negocio()?.telefonos ?? []} />
      </div>
      <Link href="/tienda" className="btn-neutro w-full">
        Volver a la carta
      </Link>
    </div>
  );
}
