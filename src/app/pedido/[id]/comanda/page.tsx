import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { exigir, puede, PERMISOS } from '@/lib/sesion';
import { obtenerPedido, tomadoPor } from '@/lib/consultas';
import { ahora } from '@/lib/db';
import { fechaCorta, hora, numeroOrden } from '@/lib/formato';
import { BotonImprimir } from '@/components/BotonImprimir';

export const dynamic = 'force-dynamic';

/**
 * El papel que recibe cocina: que preparar y para quien, sin precios. Con
 * ?items=1,2 trae solo lo que se acaba de enviar; con ?copia=1, todo lo que
 * ya se habia enviado. Esta pensada para impresora termica de 80 mm.
 */
export default async function Comanda({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ items?: string; copia?: string; imprimir?: string }>;
}) {
  const usuario = await exigir();
  const { id } = await params;
  const { items, copia, imprimir } = await searchParams;
  const pedido = await obtenerPedido(Number(id));
  if (!pedido) notFound();

  // La imprime quien puede tomar ese pedido, igual que en la pantalla del pedido.
  const seccion = pedido.tipo === 'mesa' ? 'mesas' : 'domicilios';
  if (!puede(usuario, seccion)) redirect(PERMISOS[usuario.rol].inicio);

  const enviados = pedido.items.filter((i) => i.estado === 'enviado');
  const pedidos = new Set((items ?? '').split(',').filter(Boolean).map(Number));
  const esCopia = copia === '1' || pedidos.size === 0;
  const lineas = esCopia ? enviados : enviados.filter((i) => pedidos.has(i.id));
  // Si cocina ya tenia algo de este pedido, esto es un agregado y no el pedido
  // completo.
  const esAdicion = !esCopia && lineas.length < enviados.length;

  const momento = ahora();
  const quien = await tomadoPor(pedido.id);

  return (
    <div className="mx-auto max-w-md space-y-4 p-4 print:m-0 print:max-w-none print:p-0">
      {/* El ancho del papel lo pone la impresora; aqui solo se quitan los
          margenes del navegador, que en 80 mm se comen media hoja. */}
      <style>{'@page { margin: 0 }'}</style>

      <div className="flex items-center justify-between gap-3 print:hidden">
        <Link
          href={`/pedido/${pedido.id}`}
          className="text-sm text-suave hover:text-texto"
        >
          ← Volver al pedido
        </Link>
        {lineas.length > 0 && <BotonImprimir auto={imprimir === '1'} />}
      </div>

      {lineas.length === 0 ? (
        <p className="tarjeta p-8 text-center text-sm text-suave">
          Este pedido no tiene productos enviados a cocina.
        </p>
      ) : (
        <div className="mx-auto w-[72mm] bg-white p-[3mm] font-mono text-[14px] leading-snug text-black print:mx-[4mm] print:px-0">
          <div className="text-center">
            <p className="text-base font-bold">COCINA</p>
            {(esAdicion || esCopia) && (
              <p className="my-1 border-2 border-black py-1 text-lg font-bold">
                {esCopia ? 'COPIA' : 'ADICIÓN'}
              </p>
            )}
            <p className="text-2xl font-bold">
              {pedido.mesa_nombre ??
                (pedido.tipo === 'domicilio' ? 'DOMICILIO' : 'PARA LLEVAR')}
            </p>
            <p className="font-bold">Pedido {numeroOrden(pedido.numero, pedido.id)}</p>
            {pedido.cliente_nombre && <p>{pedido.cliente_nombre}</p>}
            <p className="text-[12px]">
              {fechaCorta(momento)} · {hora(momento)}
            </p>
            {quien && <p className="text-[12px]">Tomó el pedido: {quien}</p>}
          </div>

          <ul className="mt-2 border-t-2 border-dashed border-black">
            {lineas.map((i) => (
              <li
                key={i.id}
                className="flex gap-2 border-b border-dashed border-black py-2 [break-inside:avoid]"
              >
                <span className="shrink-0 text-lg font-bold leading-tight">
                  {i.cantidad}×
                </span>
                <div className="min-w-0 flex-1 break-words">
                  {i.categoria && <p className="text-[12px]">{i.categoria}</p>}
                  <p className="text-base font-bold leading-tight">{i.nombre}</p>
                  {i.notas && <p className="mt-0.5 font-bold">→ {i.notas}</p>}
                </div>
              </li>
            ))}
          </ul>

          {/* En un domicilio esto son indicaciones para llegar: no van. */}
          {pedido.tipo === 'mesa' && pedido.cliente_notas && (
            <p className="mt-2 font-bold">Observaciones: {pedido.cliente_notas}</p>
          )}
        </div>
      )}
    </div>
  );
}
