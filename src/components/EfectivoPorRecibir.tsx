'use client';

import { useState, useTransition } from 'react';
import {
  anularEntregaEfectivo,
  anularPagoDomicilios,
  pagarDomicilios,
  recibirEfectivo,
} from '@/lib/acciones';
import { CampoDinero } from './CampoDinero';
import { COMO_SE_PAGO, CuentaDomiciliario } from './CuentaDomiciliario';
import { dinero, hora } from '@/lib/formato';
import type { ControlEfectivo, EfectivoDomiciliario, FormaPagoDomi } from '@/lib/consultas';

/**
 * El efectivo que cobraron los domiciliarios y que todavia no entra a la
 * caja. Despacho lo ve; recibirlo es de quien maneja la caja.
 */
export function EfectivoPorRecibir({
  control,
  puedeRecibir,
}: {
  control: ControlEfectivo;
  puedeRecibir: boolean;
}) {
  return (
    <div className="tarjeta overflow-hidden">
      <h2 className="border-b border-borde px-4 py-3 font-semibold">
        Cuentas con los domiciliarios
      </h2>
      {(!control.listo || !control.puedePagar) && (
        <p className="border-b border-borde px-4 py-3 text-sm text-marca">
          Para anotar {control.listo ? 'los pagos de domicilios' : 'las entregas'} falta actualizar la base de datos con
          «npm run db:esquema».
        </p>
      )}
      {control.personas.length === 0 ? (
        <p className="px-4 py-6 text-center text-sm text-suave">
          Ningún domiciliario tiene cuentas en este turno.
        </p>
      ) : (
        <ul className="divide-y divide-borde">
          {control.personas.map((p) => (
            // La llave cambia con el pendiente: el valor sugerido se reinicia.
            <Persona
              key={`${p.id}-${p.pendiente}`}
              p={p}
              puedeRecibir={puedeRecibir && control.listo}
              puedePagar={puedeRecibir && control.puedePagar}
            />
          ))}
        </ul>
      )}
    </div>
  );
}

function Persona({
  p,
  puedeRecibir,
  puedePagar,
}: {
  p: EfectivoDomiciliario;
  puedeRecibir: boolean;
  puedePagar: boolean;
}) {
  const [monto, setMonto] = useState(String(p.pendiente));
  const [error, setError] = useState('');
  const [guardando, iniciar] = useTransition();
  const n = Number(monto) || 0;

  const recibir = () => {
    setError('');
    iniciar(async () => {
      const r = await recibirEfectivo(p.id, n);
      if (!r.ok) setError(r.error ?? 'No se pudo anotar');
    });
  };

  const pagar = (forma: FormaPagoDomi, valor: number) => {
    if (!confirm(`${p.nombre}: domicilios por ${dinero(valor)}, ${COMO_SE_PAGO[forma]}. ¿Confirmas?`))
      return;
    setError('');
    iniciar(async () => {
      const r = await pagarDomicilios(p.id, forma);
      if (!r.ok) setError(r.error ?? 'No se pudo anotar');
    });
  };
  const descontable = Math.min(p.aFavor, p.pendiente);

  return (
    <li className="space-y-3 px-4 py-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="font-semibold">{p.nombre}</p>
        {p.pendiente > 0 ? (
          <p className="text-lg font-bold text-marca">Falta {dinero(p.pendiente)}</p>
        ) : p.pendiente < 0 ? (
          <p className="font-bold text-alerta">Devolverle {dinero(-p.pendiente)}</p>
        ) : (
          <span className="chip bg-ok/15 text-ok">
            {p.cobrado > 0 ? 'Entregó todo' : 'Sin efectivo'}
          </span>
        )}
      </div>

      <CuentaDomiciliario cuenta={p} />

      {puedePagar && p.aFavor > 0 && (
        <div>
          <p className="etiqueta">¿Cómo le pagas esos domicilios?</p>
          <div className="flex flex-wrap gap-2">
            {descontable > 0 && (
              <button
                disabled={guardando}
                onClick={() => pagar('descuento', descontable)}
                className="btn-neutro flex-1 basis-44"
              >
                Descontar {dinero(descontable)} de lo que entrega
              </button>
            )}
            <button
              disabled={guardando}
              onClick={() => pagar('caja', p.aFavor)}
              className="btn-neutro flex-1 basis-44"
            >
              Pagar {dinero(p.aFavor)} con efectivo de caja
            </button>
            <button
              disabled={guardando}
              onClick={() => pagar('digital', p.aFavor)}
              className="btn-neutro flex-1 basis-44"
            >
              Pagar {dinero(p.aFavor)} por Nequi u otro medio
            </button>
          </div>
        </div>
      )}

      {p.pendiente < 0 && puedeRecibir && (
        <p className="text-xs text-suave">
          Entregó más de lo que debía. Devuélvele la diferencia, anula la entrega
          y anótala por el valor correcto.
        </p>
      )}

      {puedeRecibir && p.pendiente > 0 && (
        <div className="flex flex-wrap items-end gap-2">
          <div className="min-w-0 flex-1 basis-40">
            <label className="etiqueta" htmlFor={`recibe-${p.id}`}>
              ¿Cuánto entrega?
            </label>
            <CampoDinero
              id={`recibe-${p.id}`}
              valor={monto}
              alCambiar={setMonto}
              className="text-lg font-bold"
            />
          </div>
          <button
            disabled={guardando || n <= 0 || n > p.pendiente}
            onClick={recibir}
            className="btn-ok flex-1 basis-40"
          >
            {guardando ? 'Anotando...' : `Recibir ${dinero(n)}`}
          </button>
          {n !== p.pendiente && (
            <p className="w-full text-xs text-suave">
              {n > p.pendiente
                ? `Es más de lo que falta: ${dinero(p.pendiente)}`
                : `Quedaría debiendo ${dinero(p.pendiente - n)}`}
            </p>
          )}
        </div>
      )}
      {error && <p className="text-sm text-alerta">{error}</p>}

      {p.pagos.length > 0 && (
        <ul className="space-y-1 text-xs text-suave">
          {p.pagos.map((g) => (
            <li key={g.id} className="flex items-center gap-3">
              <span className="flex-1">
                {hora(g.creado_en)} · domicilios por {dinero(g.monto)},{' '}
                {COMO_SE_PAGO[g.forma]}
                {g.pago ? ` · ${g.pago}` : ''}
              </span>
              {puedePagar && (
                <button
                  disabled={guardando}
                  onClick={() => {
                    if (confirm(`¿Anular el pago de domicilios de ${dinero(g.monto)} a ${p.nombre}?`))
                      iniciar(() => void anularPagoDomicilios(g.id));
                  }}
                  className="text-alerta hover:underline"
                >
                  anular
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      {p.entregas.length > 0 && (
        <ul className="space-y-1 text-xs text-suave">
          {p.entregas.map((e) => (
            <li key={e.id} className="flex items-center gap-3">
              <span className="flex-1">
                {hora(e.creado_en)} · entregó {dinero(e.monto)}
                {e.recibio ? ` a ${e.recibio}` : ''}
              </span>
              {puedeRecibir && (
                <button
                  disabled={guardando}
                  onClick={() => {
                    if (confirm(`¿Anular la entrega de ${dinero(e.monto)} de ${p.nombre}?`))
                      iniciar(() => void anularEntregaEfectivo(e.id));
                  }}
                  className="text-alerta hover:underline"
                >
                  anular
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}
