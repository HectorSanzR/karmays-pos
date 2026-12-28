import { dinero, hora } from '@/lib/formato';
import type { EfectivoDomiciliario, FormaPagoDomi } from '@/lib/consultas';

export const COMO_SE_PAGO: Record<FormaPagoDomi, string> = {
  descuento: 'descontado del efectivo',
  caja: 'en efectivo de la caja',
  digital: 'por Nequi u otro medio',
};

/**
 * La cuenta del turno: lo que recibio, lo que es suyo y lo que entrega. Es la
 * misma para el domiciliario y para quien le recibe, para que no discutan.
 */
export function CuentaDomiciliario({
  cuenta,
  propia = false,
}: {
  cuenta: EfectivoDomiciliario | undefined;
  /** true cuando la lee el mismo domiciliario. */
  propia?: boolean;
}) {
  const c = cuenta ?? {
    cobrado: 0,
    seQueda: 0,
    aFavor: 0,
    descontado: 0,
    entregado: 0,
    pendiente: 0,
    pagos: [],
  };

  return (
    <dl className="space-y-1 text-sm">
      <Linea k={propia ? 'Recibiste en efectivo' : 'Recibió en efectivo'} v={dinero(c.cobrado)} />
      <Linea
        k={propia ? 'Te quedas con tus domicilios' : 'Se queda con sus domicilios'}
        v={menos(c.seQueda)}
      />
      {c.descontado > 0 && (
        <Linea
          k={
            propia
              ? 'Descuentas domicilios que te debía el negocio'
              : 'Descuenta domicilios que le debía el negocio'
          }
          v={menos(c.descontado)}
        />
      )}
      {c.entregado > 0 && (
        <Linea
          k={propia ? 'Ya entregaste en caja' : 'Ya entregó en caja'}
          v={menos(c.entregado)}
        />
      )}
      <div className="flex justify-between gap-3 border-t border-borde pt-2 font-semibold">
        {c.pendiente < 0 ? (
          <>
            <dt>{propia ? 'Entregaste de más' : 'Entregó de más'}</dt>
            <dd className="text-lg font-bold text-alerta">{dinero(-c.pendiente)}</dd>
          </>
        ) : (
          <>
            <dt>
              {propia ? 'Efectivo que debes entregar' : 'Efectivo que debe entregar'}
            </dt>
            <dd className="text-lg font-bold text-ok">{dinero(c.pendiente)}</dd>
          </>
        )}
      </div>
      {c.aFavor > 0 && (
        <div className="rounded-lg border border-marca/40 bg-marca/10 p-3 text-marca">
          <div className="flex justify-between gap-3 font-semibold">
            <dt>{propia ? 'El negocio te debe' : 'El negocio le debe'}</dt>
            <dd>{dinero(c.aFavor)}</dd>
          </div>
          <p className="mt-1 text-xs">
            Domicilios que el cliente pagó por medios digitales o en el local.
            {propia && ' En caja te los pagan o te los descuentan de lo que entregas.'}
          </p>
        </div>
      )}
      {c.aFavor < 0 && (
        <p className="text-xs text-alerta">
          Se {propia ? 'te' : 'le'} pagó {dinero(-c.aFavor)} de más por domicilios.
          {propia ? 'Avisa en caja.' : 'Anula el pago y vuelve a hacerlo.'}
        </p>
      )}
      {propia &&
        c.pagos.map((g) => (
          <p key={g.id} className="text-xs text-suave">
            {hora(g.creado_en)} · te pagaron domicilios por {dinero(g.monto)},{' '}
            {COMO_SE_PAGO[g.forma]}
          </p>
        ))}
    </dl>
  );
}

const menos = (n: number) => (n > 0 ? `- ${dinero(n)}` : dinero(0));

function Linea({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex justify-between gap-3 text-suave">
      <dt>{k}</dt>
      <dd className="whitespace-nowrap text-texto">{v}</dd>
    </div>
  );
}
