'use client';

import { useEffect, useState, useTransition } from 'react';
import { cambiarEstadoPedido, cobrarEnRuta } from '@/lib/acciones';
import { CampoDinero } from './CampoDinero';
import { dinero, nombreMetodo } from '@/lib/formato';
import type { MetodoPago, PedidoCompleto } from '@/lib/tipos';

/** Lo que un domiciliario puede recibir en la calle. */
const METODOS: [MetodoPago, string][] = [
  ['efectivo', 'Efectivo'],
  ['nequi', 'Nequi'],
  ['bre_b', 'Bre-B'],
  ['transferencia', 'Transferencia'],
];

/**
 * El cuanto y los botones de una entrega. Se usa igual en la lista de la ruta
 * y en el detalle del pedido, para que no haya dos formas de cobrar.
 *
 * La cuenta se puede pagar por partes: una en efectivo y el resto por Nequi,
 * o con un abono hecho antes de salir. Por eso lo que manda es el saldo y no
 * el total, y lo ya abonado se muestra siempre: es lo que evita que en la
 * puerta le cobren al cliente algo que ya pago.
 */
export function AccionesEntrega({ pedido }: { pedido: PedidoCompleto }) {
  const { cuenta } = pedido;
  const [cobrando, setCobrando] = useState(false);
  const [parcial, setParcial] = useState(false);
  const [monto, setMonto] = useState(String(cuenta.saldo));
  // Si ya se acordo efectivo viene marcado; si no, que lo elija a conciencia.
  const acordado: MetodoPago | null =
    pedido.forma_pago === 'efectivo_entrega' ? 'efectivo' : null;
  const [metodo, setMetodo] = useState<MetodoPago | null>(acordado);
  const [error, setError] = useState('');
  const [pendiente, iniciar] = useTransition();

  // Tras registrar un abono el saldo baja: el monto sugerido lo sigue.
  useEffect(() => {
    setMonto(String(cuenta.saldo));
    setParcial(false);
    setMetodo(acordado);
  }, [cuenta.saldo, acordado]);

  const yaPagado = cuenta.saldo <= 0;
  const enCamino = pedido.estado === 'en_camino';
  const nMonto = Number(monto) || 0;
  const sirve = nMonto > 0 && nMonto <= cuenta.saldo;

  const cobrar = () => {
    if (!metodo) return;
    setError('');
    iniciar(async () => {
      const r = await cobrarEnRuta(pedido.id, metodo, nMonto);
      if (!r.ok) setError(r.error ?? 'No se pudo registrar');
      else if (r.cerrado) setCobrando(false);
      // Si quedo saldo, la pantalla se queda abierta para el segundo medio.
    });
  };

  return (
    <div className="space-y-3">
      {/* ------------------------------------------------ lo que ya se pago */}
      {cuenta.pagado > 0 && (
        <ul className="space-y-1 border-t border-borde pt-3 text-sm">
          {pedido.pagos.map((p) => (
            <li key={p.id} className="flex justify-between gap-2 text-ok">
              <span>
                {p.metodo === 'efectivo' && !p.en_calle
                  ? 'Pagó en efectivo en el local'
                  : `Ya pagó por ${nombreMetodo(p.metodo)}`}
              </span>
              <span className="font-semibold">{dinero(p.monto)}</span>
            </li>
          ))}
        </ul>
      )}

      {yaPagado ? (
        <div
          className={`flex flex-wrap items-baseline justify-between gap-2 ${
            cuenta.pagado > 0 ? '' : 'border-t border-borde pt-3'
          }`}
        >
          <span className="text-sm text-suave">Ya está pagado</span>
          <span className="chip bg-ok/15 text-ok">No cobrar nada</span>
          <p className="w-full text-xs text-suave">
            Ese dinero ya lo tiene el negocio; solo entrega el pedido. Si el cliente
            te va a dar dinero, avisa a caja antes de recibirlo.
          </p>
        </div>
      ) : (
        <div
          className={`flex flex-wrap items-baseline justify-between gap-2 ${
            cuenta.pagado > 0 ? '' : 'border-t border-borde pt-3'
          }`}
        >
          <span className="text-sm text-suave">
            {/* Lo del domicilio solo se aclara si no se ha abonado nada: con
                la cuenta a medias ya no se sabe que parte quedo cubierta. */}
            {cuenta.pagado > 0
              ? 'Cóbrale solo'
              : `${
                  pedido.forma_pago === 'efectivo_entrega'
                    ? 'Recibe en efectivo'
                    : pedido.forma_pago === 'digital_entrega'
                      ? 'Paga por Nequi u otro medio'
                      : 'A cobrar'
                }${
                  cuenta.domicilio > 0
                    ? ` (incluye ${dinero(cuenta.domicilio)} de tu domicilio)`
                    : ''
                }`}
          </span>
          <span className="text-2xl font-bold text-marca">
            {dinero(cuenta.saldo)}
          </span>
        </div>
      )}

      {error && <p className="text-sm text-alerta">{error}</p>}

      {!cobrando ? (
        <div className="grid grid-cols-2 gap-2">
          {!enCamino && (
            <button
              disabled={pendiente}
              onClick={() =>
                iniciar(() => void cambiarEstadoPedido(pedido.id, 'en_camino'))
              }
              className="btn-neutro py-4"
            >
              Voy en camino
            </button>
          )}
          {yaPagado ? (
            <button
              disabled={pendiente}
              onClick={() =>
                iniciar(() => void cambiarEstadoPedido(pedido.id, 'entregado'))
              }
              className={`btn-ok py-4 ${enCamino ? 'col-span-2' : ''}`}
            >
              Entregado
            </button>
          ) : (
            <button
              onClick={() => setCobrando(true)}
              className={`btn-ok py-4 ${enCamino ? 'col-span-2' : ''}`}
            >
              {pedido.forma_pago === 'efectivo_entrega'
                ? 'Entregar y recibir dinero'
                : 'Entregar y cobrar'}
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {/* Elegir no cobra: lo unico que registra plata es el boton verde.
              Antes todos se veian iguales y no se sabia cual era cual. */}
          <div>
            <p className="etiqueta">¿Cómo te pagó?</p>
            <div className="grid grid-cols-2 gap-2">
              {METODOS.map(([v, t]) => (
                <button
                  key={v}
                  aria-pressed={metodo === v}
                  disabled={pendiente}
                  onClick={() => setMetodo(v)}
                  className={metodo === v ? 'btn-marca' : 'btn-neutro'}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>

          {parcial && (
            <div>
              <label className="etiqueta" htmlFor={`monto-${pedido.id}`}>
                ¿Cuánto te dio?
              </label>
              <CampoDinero
                id={`monto-${pedido.id}`}
                valor={monto}
                alCambiar={setMonto}
                className="text-2xl font-bold"
              />
              <p className="mt-1 text-xs text-suave">
                {nMonto > cuenta.saldo
                  ? `Es más de lo que debe: solo faltan ${dinero(cuenta.saldo)}`
                  : `Faltarían ${dinero(cuenta.saldo - nMonto)}, que cobras después con otro medio`}
              </p>
            </div>
          )}

          <button
            disabled={pendiente || !sirve || !metodo}
            onClick={cobrar}
            className="btn-ok w-full py-5 text-base"
          >
            {pendiente
              ? 'Guardando...'
              : !metodo
                ? 'Elige cómo te pagó'
                : metodo === 'efectivo'
                  ? `Recibí ${dinero(nMonto)} en efectivo`
                  : `Confirmar ${dinero(nMonto)} por ${nombreMetodo(metodo)}`}
          </button>

          <button
            disabled={pendiente}
            onClick={() => {
              setMonto(parcial ? String(cuenta.saldo) : '');
              setParcial(!parcial);
            }}
            className="w-full py-2 text-sm font-semibold text-marca"
          >
            {parcial
              ? `Me dio todo: ${dinero(cuenta.saldo)}`
              : 'Me dio solo una parte'}
          </button>

          <p className="text-xs text-suave">
            Lo que recibas en efectivo queda a tu nombre hasta que lo entregues en
            caja. Si te pagan por otro medio, agrega la foto del pago en «Ver el
            pedido completo».
          </p>

          <button
            onClick={() => setCobrando(false)}
            className="btn-neutro w-full py-2 text-xs"
          >
            Cancelar
          </button>
        </div>
      )}
    </div>
  );
}
