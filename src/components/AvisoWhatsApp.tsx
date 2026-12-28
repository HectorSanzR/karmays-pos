'use client';

import { dinero } from '@/lib/formato';
import type { DatosPago, PedidoTienda } from '@/lib/tienda';

/** Los celulares de Colombia van con el 57; si ya trae indicativo, se respeta. */
function numeroWhatsApp(telefono: string): string {
  const n = telefono.replace(/\D/g, '');
  return n.length === 10 ? `57${n}` : n;
}

function mensaje(p: PedidoTienda, negocio: string, pago: DatosPago, enlace: string): string {
  const nombre = p.cliente_nombre.split(' ')[0];
  if (p.estado === 'rechazado') {
    return `Hola ${nombre}, te escribimos de ${negocio}. Esta vez no pudimos tomar tu pedido${
      p.motivo ? `: ${p.motivo}` : '.'
    }`;
  }
  const total = dinero(p.subtotal + p.valor_domicilio);
  const cuenta = p.medio_pago ? pago[p.medio_pago] : null;
  const partes = [
    `Hola ${nombre}, aceptamos tu pedido en ${negocio}.`,
    p.tipo === 'domicilio'
      ? `Total: ${total}, con ${dinero(p.valor_domicilio)} de domicilio.`
      : `Total: ${total}.`,
    p.forma_pago === 'anticipado'
      ? p.pagado >= p.subtotal + p.valor_domicilio
        ? 'Ya recibimos tu pago.'
        : cuenta
          ? `Puedes pagar ${p.medio_pago === 'nequi' ? 'por Nequi al' : 'a la llave Bre-B'} ${cuenta}.`
          : 'Te paso los datos para el pago:'
      : `Tiempo estimado: ${p.minutos} minutos.`,
    `Mira cómo va: ${enlace}`,
  ];
  return partes.join('\n');
}

/** Abre el chat del cliente con el mensaje escrito; lo envia la persona. */
export function AvisoWhatsApp({
  solicitud,
  negocio,
  pago,
}: {
  solicitud: PedidoTienda;
  negocio: string;
  pago: DatosPago;
}) {
  return (
    <button
      className="btn-neutro py-2"
      onClick={() => {
        const enlace = `${window.location.origin}/tienda/pedido/${solicitud.token}`;
        const texto = encodeURIComponent(mensaje(solicitud, negocio, pago, enlace));
        window.open(
          `https://wa.me/${numeroWhatsApp(solicitud.cliente_telefono)}?text=${texto}`,
          '_blank',
          'noopener',
        );
      }}
    >
      Avisar por WhatsApp
    </button>
  );
}
