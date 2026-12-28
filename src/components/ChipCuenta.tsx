import { dinero } from '@/lib/formato';
import type { FormaPago } from '@/lib/tipos';

/**
 * Como va la plata de un pedido en las listas. El abono importa tanto como el
 * pago completo: si el cliente adelanto una parte, quien despacha tiene que
 * verlo antes de mandar al domiciliario a cobrar de mas. Y si nadie ha pagado,
 * se dice como quedo de pagar.
 */
export function ChipCuenta({
  pagado,
  total,
  forma,
}: {
  pagado: number;
  total: number;
  forma?: FormaPago | null;
}) {
  if (total <= 0) return null;

  if (pagado >= total) {
    return <span className="chip bg-ok/15 text-ok">Pagado</span>;
  }

  if (pagado > 0) {
    return (
      <span className="chip bg-info/15 text-info">
        Abonado {dinero(pagado)} · falta {dinero(total - pagado)}
      </span>
    );
  }

  if (forma === 'efectivo_entrega') {
    return <span className="chip bg-marca/15 text-marca">Cobrar en efectivo al entregar</span>;
  }
  if (forma === 'digital_entrega') {
    return <span className="chip bg-info/15 text-info">Paga por Nequi u otro al entregar</span>;
  }
  if (forma === 'anticipado') {
    return <span className="chip bg-alerta/15 text-alerta">Debe pagar antes: aún no ha pagado</span>;
  }
  return null;
}
