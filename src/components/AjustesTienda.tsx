'use client';

import { useState, useTransition } from 'react';
import { guardarDatosPago, guardarTienda, mostrarEnTienda } from '@/lib/accionesTienda';
import { dinero } from '@/lib/formato';
import { CampoDinero } from './CampoDinero';
import type { ConfigTienda, DatosPago, ProductoAjuste } from '@/lib/tienda';

/** Encender la tienda, compartir su enlace y decidir que se vende en ella. */
export function AjustesTienda({
  config,
  pago,
  pagosListos,
  puedeCambiarPago,
  productos,
  hayCaja,
}: {
  config: ConfigTienda;
  pago: DatosPago;
  /** false si a la base le falta correr db:esquema. */
  pagosListos: boolean;
  puedeCambiarPago: boolean;
  productos: ProductoAjuste[];
  hayCaja: boolean;
}) {
  const [valor, setValor] = useState(String(config.valor_domicilio));
  const [nequi, setNequi] = useState(pago.nequi ?? '');
  const [breB, setBreB] = useState(pago.bre_b ?? '');
  const [aviso, setAviso] = useState('');
  const [pendiente, iniciar] = useTransition();

  const hacer = (accion: () => Promise<{ ok: boolean; error?: string }>, listo = '') =>
    iniciar(async () => {
      setAviso('');
      try {
        const r = await accion();
        setAviso(r.ok ? listo : (r.error ?? 'No se pudo guardar'));
      } catch {
        setAviso('No se pudo guardar. Revisa el internet.');
      }
    });
  const guardar = (cambio: Partial<ConfigTienda>, listo?: string) =>
    hacer(() => guardarTienda({ ...config, ...cambio }), listo);

  const entrega = config.domicilio || config.recoger;
  const recibe = config.abierta && hayCaja && entrega;
  const porque = !config.abierta
    ? 'Los clientes ven la carta, pero no pueden pedir.'
    : !hayCaja
      ? 'Está encendida, pero falta abrir el turno de caja.'
      : !entrega
        ? 'Activa al menos una forma de entrega.'
        : 'Los clientes ya pueden pedir.';

  const categorias = [...new Set(productos.map((p) => p.categoria ?? 'Otros'))];
  const sinPrecio = productos.filter((p) => p.precio <= 0).length;

  return (
    <aside className="min-w-0 space-y-4">
      <section className="tarjeta space-y-4 p-4">
        <div>
          <h2 className={`text-lg font-bold ${recibe ? 'text-ok' : ''}`}>
            {recibe ? 'Recibiendo pedidos' : 'No está recibiendo pedidos'}
          </h2>
          <p className="text-sm text-suave">{porque}</p>
        </div>
        <button
          disabled={pendiente}
          onClick={() => guardar({ abierta: !config.abierta })}
          className={`w-full ${config.abierta ? 'btn-neutro' : 'btn-marca'}`}
        >
          {config.abierta ? 'Pausar la tienda' : 'Encender la tienda'}
        </button>
        <div className="grid grid-cols-2 gap-2">
          <a href="/tienda" target="_blank" className="btn-neutro py-2">
            Ver la tienda
          </a>
          <button
            className="btn-neutro py-2"
            onClick={() => {
              const enlace = `${window.location.origin}/tienda`;
              navigator.clipboard.writeText(enlace).then(
                () => setAviso('Enlace copiado'),
                () => setAviso(enlace),
              );
            }}
          >
            Copiar enlace
          </button>
        </div>

        <fieldset className="space-y-2" disabled={pendiente}>
          <legend className="etiqueta">Formas de entrega</legend>
          <Interruptor
            texto="A domicilio"
            si={config.domicilio}
            alCambiar={(domicilio) => guardar({ domicilio })}
          />
          <Interruptor
            texto="Recoger en el local"
            si={config.recoger}
            alCambiar={(recoger) => guardar({ recoger })}
          />
        </fieldset>

        <div>
          <label className="etiqueta" htmlFor="valor_tienda">
            Valor del domicilio
          </label>
          <div className="flex gap-2">
            <div className="flex-1">
              <CampoDinero id="valor_tienda" valor={valor} alCambiar={setValor} />
            </div>
            <button
              className="btn-neutro py-2"
              disabled={pendiente || Number(valor) === config.valor_domicilio}
              onClick={() => guardar({ valor_domicilio: Number(valor) }, 'Guardado')}
            >
              Guardar
            </button>
          </div>
          <p className="mt-1 text-xs text-suave">Al aceptar cada pedido lo puedes cambiar.</p>
        </div>

        <div className="space-y-2">
          <p className="etiqueta">Datos para que te paguen</p>
          {!pagosListos ? (
            <p className="text-sm text-marca">
              Para usar Nequi y Bre-B falta actualizar la base de datos con «npm run db:esquema».
            </p>
          ) : puedeCambiarPago ? (
            <>
              <label className="block text-sm">
                Número de Nequi
                <input
                  className="campo mt-1"
                  inputMode="numeric"
                  maxLength={30}
                  value={nequi}
                  onChange={(e) => setNequi(e.target.value)}
                />
              </label>
              <label className="block text-sm">
                Llave Bre-B
                <input
                  className="campo mt-1"
                  maxLength={60}
                  value={breB}
                  onChange={(e) => setBreB(e.target.value)}
                />
              </label>
              <button
                className="btn-neutro w-full py-2"
                disabled={
                  pendiente ||
                  (nequi.trim() === (pago.nequi ?? '') && breB.trim() === (pago.bre_b ?? ''))
                }
                onClick={() =>
                  hacer(() => guardarDatosPago({ nequi, bre_b: breB }), 'Datos de pago guardados')
                }
              >
                Guardar datos de pago
              </button>
              <p className="text-xs text-suave">
                Le salen al cliente al enviar el pedido. Si dejas uno vacío, no se le ofrece.
              </p>
            </>
          ) : (
            <p className="text-sm text-suave">
              Nequi: {pago.nequi ?? 'sin número'} · Bre-B: {pago.bre_b ?? 'sin llave'}. Los cambia
              el administrador.
            </p>
          )}
        </div>
        {aviso && (
          <p role="status" className="break-all text-sm text-marca">
            {aviso}
          </p>
        )}
      </section>

      <details className="tarjeta p-4">
        <summary className="cursor-pointer font-semibold">Productos en la tienda</summary>
        <p className="mt-2 text-sm text-suave">
          Quita lo que se agotó. En la carta del local sigue apareciendo.
        </p>
        {sinPrecio > 0 && (
          <p className="mt-2 text-sm text-marca">
            Lo que está en $ 0 no sale en la tienda. Ponle precio en la carta.
          </p>
        )}
        <fieldset disabled={pendiente} className="mt-3 space-y-4">
          {categorias.map((c) => (
            <div key={c}>
              <p className="etiqueta">{c}</p>
              {productos
                .filter((p) => (p.categoria ?? 'Otros') === c)
                .map((p) => (
                  <Interruptor
                    key={p.id}
                    texto={`${p.nombre} · ${dinero(p.precio)}`}
                    si={p.en_tienda === 1 && p.precio > 0}
                    bloqueado={p.precio <= 0}
                    alCambiar={(si) => hacer(() => mostrarEnTienda(p.id, si))}
                  />
                ))}
            </div>
          ))}
        </fieldset>
      </details>
    </aside>
  );
}

function Interruptor({
  texto,
  si,
  bloqueado = false,
  alCambiar,
}: {
  texto: string;
  si: boolean;
  bloqueado?: boolean;
  alCambiar: (si: boolean) => void;
}) {
  return (
    <label className={`flex items-center gap-3 py-1.5 text-sm ${bloqueado ? 'text-suave' : ''}`}>
      <input
        type="checkbox"
        className="h-5 w-5 accent-marca"
        checked={si}
        disabled={bloqueado}
        onChange={(e) => alCambiar(e.target.checked)}
      />
      {texto}
    </label>
  );
}
