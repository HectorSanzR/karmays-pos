'use client';

import { dinero } from '@/lib/formato';
import type { PedidoTienda } from '@/lib/tienda';

/** Los celulares de Colombia van con el 57; si ya trae indicativo, se respeta. */
function numeroWhatsApp(telefono: string): string {
  const n = telefono.replace(/\D/g, '');
  return n.length === 10 ? `57${n}` : n;
}

function mensaje(p: PedidoTienda, negocio: string, enlace: string): string {
  const nombre = p.cliente_nombre.split(' ')[0];
  if (p.estado === 'rechazado') {
    return `Hola ${nombre}, te escribimos de ${negocio}. Esta vez no pudimos tomar tu pedido${
      p.motivo ? `: ${p.motivo}` : '.'
    }`;
  }
  const total = dinero(p.subtotal + p.valor_domicilio);
  const partes = [
    `Hola ${nombre}, aceptamos tu pedido en ${negocio}.`,
    p.tipo === 'domicilio'
      ? `Total: ${total}, con ${dinero(p.valor_domicilio)} de domicilio.`
      : `Total: ${total}.`,
    p.forma_pago === 'anticipado'
      ? 'Te paso los datos para el pago:'
      : `Tiempo estimado: ${p.minutos} minutos.`,
    `Mira cómo va: ${enlace}`,
  ];
  return partes.join('\n');
}

/** Abre el chat del cliente con el mensaje escrito; lo envia la persona. */
export function AvisoWhatsApp({
  solicitud,
  negocio,
}: {
  solicitud: PedidoTienda;
  negocio: string;
}) {
  return (
    <button
      className="btn-neutro py-2"
      onClick={() => {
        const enlace = `${window.location.origin}/tienda/pedido/${solicitud.token}`;
        const texto = encodeURIComponent(mensaje(solicitud, negocio, enlace));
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
