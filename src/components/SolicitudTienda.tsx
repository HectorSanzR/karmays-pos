'use client';

import { useState, useTransition } from 'react';
import { aceptarPedidoTienda, pagoNoLlego, rechazarPedidoTienda } from '@/lib/accionesTienda';
import { dinero, nombreMetodo, transcurrido } from '@/lib/formato';
import { CampoDinero } from './CampoDinero';
import { ContactoCliente } from './ContactoCliente';
import { AvisoWhatsApp } from './AvisoWhatsApp';
import type { DatosPago, PedidoTienda } from '@/lib/tienda';

const MINUTOS = [20, 30, 40, 60, 90];
const MOTIVOS = [
  'No llegamos hasta esa dirección',
  'Se agotó algo de lo que pediste',
  'Tenemos muchos pedidos en este momento',
  'Ya vamos a cerrar',
  'No recibimos el pago',
];

/**
 * Un pedido de la tienda esperando respuesta. Si paga por adelantado, lo que
 * se confirma es el dinero: el mismo boton registra el pago, lo acepta y saca
 * la comanda.
 */
export function SolicitudTienda({
  solicitud: p,
  negocio,
  pago,
  puedeCobrar,
}: {
  solicitud: PedidoTienda;
  negocio: string;
  pago: DatosPago;
  puedeCobrar: boolean;
}) {
  const [minutos, setMinutos] = useState(40);
  const [domicilio, setDomicilio] = useState(String(p.valor_domicilio));
  const [rechazando, setRechazando] = useState(false);
  const [motivo, setMotivo] = useState(MOTIVOS[0]);
  const [error, setError] = useState('');
  const [pendiente, iniciar] = useTransition();

  const esDomicilio = p.tipo === 'domicilio';
  const medio = p.medio_pago;
  // Quien ya pago vio un total: el domicilio no se le cambia aqui.
  const valorDomicilio = !esDomicilio ? 0 : medio ? p.valor_domicilio : Number(domicilio);
  const total = p.subtotal + valorDomicilio;

  const aceptar = () => {
    // Igual que al tomar un pedido: la pestaña se abre antes de esperar al
    // servidor, o el navegador la bloquea.
    const hoja = window.open('', '_blank');
    setError('');
    iniciar(async () => {
      try {
        const r = await aceptarPedidoTienda(p.id, minutos, valorDomicilio);
        if (!r.ok) {
          hoja?.close();
          setError(r.error ?? 'No se pudo aceptar');
          return;
        }
        const ruta = `/pedido/${r.pedidoId}/comanda?items=${r.enviados?.join(',')}&imprimir=1`;
        if (hoja) hoja.location.href = ruta;
        else window.location.href = ruta;
      } catch {
        hoja?.close();
        setError('No se pudo aceptar. Revisa el internet y mira si ya quedó aceptado.');
      }
    });
  };

  return (
    <article className="tarjeta space-y-4 border-marca/50 p-4">
      <header className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-lg font-bold">{p.cliente_nombre}</h2>
          <p className="text-sm">{esDomicilio ? p.cliente_direccion : 'Lo recoge en el local'}</p>
          {p.cliente_notas && <p className="text-sm text-marca">{p.cliente_notas}</p>}
        </div>
        <p className="text-sm text-suave">{transcurrido(p.creado_en)}</p>
      </header>

      <ContactoCliente direccion={p.cliente_direccion} telefono={p.cliente_telefono} />

      <ul className="divide-y divide-borde border-y border-borde">
        {p.items.map((i, n) => (
          <li key={n} className="flex gap-3 py-2">
            <span className="font-bold">{i.cantidad}×</span>
            <span className="min-w-0 flex-1">
              <span className="font-semibold">{i.nombre}</span>{' '}
              <span className="text-sm text-suave">{i.categoria}</span>
              {i.notas && <span className="block break-words text-sm text-marca">{i.notas}</span>}
            </span>
            <span>{dinero(i.precio * i.cantidad)}</span>
          </li>
        ))}
      </ul>

      <div className="flex flex-wrap items-end justify-between gap-3">
        <p className="text-sm">
          {medio
            ? `Paga por ${nombreMetodo(medio)}`
            : esDomicilio
              ? 'Efectivo al recibir'
              : 'Paga en el local al recoger'}
        </p>
        <p className="text-xl font-bold text-marca">{dinero(total)}</p>
      </div>

      {medio && (
        <section className="flex flex-wrap gap-4 rounded-lg bg-panel2 p-3">
          {p.captura === 'enviada' && (
            <a
              href={`/api/tienda/captura/${p.id}`}
              target="_blank"
              rel="noreferrer"
              className="block shrink-0"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={`/api/tienda/captura/${p.id}`}
                alt="Captura del pago que envió el cliente"
                className="h-64 max-w-48 rounded-lg border border-borde bg-black object-contain"
              />
              <span className="mt-1 block text-center text-xs text-suave underline">
                Ver en grande
              </span>
            </a>
          )}
          <div className="min-w-0 flex-1 basis-52 space-y-3">
            {p.captura === 'enviada' ? (
              <>
                <p className="font-semibold">
                  Mira en tu {nombreMetodo(medio)} si llegaron {dinero(total)}
                </p>
                <p className="text-sm text-suave">
                  La captura es una guía: confirma con el dinero en la cuenta.
                </p>
                <button
                  className="btn-neutro py-2"
                  disabled={pendiente}
                  onClick={() => {
                    setError('');
                    iniciar(async () => {
                      const r = await pagoNoLlego(p.id);
                      if (!r.ok) setError(r.error);
                    });
                  }}
                >
                  No ha llegado: pedir otra captura
                </button>
              </>
            ) : (
              <>
                <p className="font-semibold">
                  {p.captura === 'no_llego'
                    ? 'Le pedimos otra captura'
                    : 'El cliente todavía no ha enviado la captura'}
                </p>
                <AvisoWhatsApp solicitud={p} negocio={negocio} pago={pago} />
              </>
            )}
          </div>
        </section>
      )}

      {rechazando ? (
        <div className="space-y-3">
          <div>
            <label className="etiqueta" htmlFor={`motivo-${p.id}`}>
              Motivo (lo ve el cliente)
            </label>
            <input
              id={`motivo-${p.id}`}
              className="campo"
              maxLength={200}
              value={motivo}
              onChange={(e) => setMotivo(e.target.value)}
            />
            <div className="mt-2 flex flex-wrap gap-2">
              {MOTIVOS.map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMotivo(m)}
                  className="rounded-lg border border-borde px-3 py-2 text-sm text-suave"
                >
                  {m}
                </button>
              ))}
            </div>
          </div>
          <div className="flex gap-2">
            <button className="btn-neutro" onClick={() => setRechazando(false)}>
              Volver
            </button>
            <button
              disabled={pendiente}
              className="btn-peligro flex-1"
              onClick={() => {
                setError('');
                iniciar(async () => {
                  const r = await rechazarPedidoTienda(p.id, motivo);
                  if (!r.ok) setError(r.error);
                });
              }}
            >
              Rechazar el pedido
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="etiqueta" htmlFor={`minutos-${p.id}`}>
                {esDomicilio ? 'Le llega en' : 'Estará listo en'}
              </label>
              <select
                id={`minutos-${p.id}`}
                className="campo"
                value={minutos}
                onChange={(e) => setMinutos(Number(e.target.value))}
              >
                {MINUTOS.map((m) => (
                  <option key={m} value={m}>
                    {m} minutos
                  </option>
                ))}
              </select>
            </div>
            {esDomicilio && !medio && (
              <div>
                <label className="etiqueta" htmlFor={`domicilio-${p.id}`}>
                  Valor del domicilio
                </label>
                <CampoDinero
                  id={`domicilio-${p.id}`}
                  valor={domicilio}
                  alCambiar={setDomicilio}
                />
              </div>
            )}
          </div>
          {medio && !puedeCobrar && (
            <p className="text-sm text-marca">El pago lo confirma quien cobra.</p>
          )}
          <div className="flex flex-wrap gap-2">
            <button
              className="btn-peligro"
              disabled={pendiente}
              onClick={() => setRechazando(true)}
            >
              Rechazar
            </button>
            <button
              className="btn-marca flex-1"
              disabled={pendiente || (medio !== null && !puedeCobrar)}
              onClick={aceptar}
            >
              {medio ? 'El pago llegó: aceptar e imprimir comanda' : 'Aceptar e imprimir comanda'}
            </button>
          </div>
        </>
      )}
      {error && <p className="text-sm text-alerta">{error}</p>}
    </article>
  );
}
