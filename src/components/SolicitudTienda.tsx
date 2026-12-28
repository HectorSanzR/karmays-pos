'use client';

import { useState, useTransition } from 'react';
import { aceptarPedidoTienda, rechazarPedidoTienda } from '@/lib/accionesTienda';
import { dinero, nombreMetodo, transcurrido } from '@/lib/formato';
import { CampoDinero } from './CampoDinero';
import { ContactoCliente } from './ContactoCliente';
import type { PedidoTienda } from '@/lib/tienda';

const MINUTOS = [20, 30, 40, 60, 90];
const MOTIVOS = [
  'No llegamos hasta esa dirección',
  'Se agotó algo de lo que pediste',
  'Tenemos muchos pedidos en este momento',
  'Ya vamos a cerrar',
];

/** Un pedido de la tienda esperando respuesta. */
export function SolicitudTienda({ solicitud: p }: { solicitud: PedidoTienda }) {
  const [minutos, setMinutos] = useState(40);
  const [domicilio, setDomicilio] = useState(String(p.valor_domicilio));
  const [rechazando, setRechazando] = useState(false);
  const [motivo, setMotivo] = useState(MOTIVOS[0]);
  const [error, setError] = useState('');
  const [pendiente, iniciar] = useTransition();

  const esDomicilio = p.tipo === 'domicilio';
  const anticipado = p.forma_pago === 'anticipado';
  const valorDomicilio = esDomicilio ? Number(domicilio) : 0;

  const aceptar = (aCocina: boolean) => {
    // Igual que al tomar un pedido: la pestaña se abre antes de esperar al
    // servidor, o el navegador la bloquea.
    const hoja = aCocina ? window.open('', '_blank') : null;
    setError('');
    iniciar(async () => {
      try {
        const r = await aceptarPedidoTienda(p.id, minutos, valorDomicilio, aCocina);
        if (!r.ok) {
          hoja?.close();
          setError(r.error ?? 'No se pudo aceptar');
          return;
        }
        if (aCocina) {
          const ruta = `/pedido/${r.pedidoId}/comanda?items=${r.enviados?.join(',')}&imprimir=1`;
          if (hoja) hoja.location.href = ruta;
          else window.location.href = ruta;
        }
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
          {anticipado
            ? `Paga por adelantado${p.medio_pago ? `: ${nombreMetodo(p.medio_pago)}` : ''}`
            : esDomicilio
              ? 'Efectivo al recibir'
              : 'Paga en el local al recoger'}
        </p>
        <p className="text-xl font-bold text-marca">{dinero(p.subtotal + valorDomicilio)}</p>
      </div>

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
            {esDomicilio && (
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
          {anticipado && (
            <p className="text-sm text-marca">
              {p.medio_pago
                ? `Ya le salieron los datos para pagar ${dinero(p.subtotal + p.valor_domicilio)}. Si cambias el valor del domicilio, avísale la diferencia.`
                : 'Quiere pagar por adelantado: envíale los datos por WhatsApp.'}{' '}
              Imprime la comanda cuando veas el dinero en la cuenta.
            </p>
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
              disabled={pendiente}
              onClick={() => aceptar(!anticipado)}
            >
              {anticipado ? 'Aceptar y esperar el pago' : 'Aceptar e imprimir comanda'}
            </button>
          </div>
        </>
      )}
      {error && <p className="text-sm text-alerta">{error}</p>}
    </article>
  );
}
