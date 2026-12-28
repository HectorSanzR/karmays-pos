import type { FormaPago } from './tipos';

const pesos = new Intl.NumberFormat('es-CO', {
  style: 'currency',
  currency: 'COP',
  maximumFractionDigits: 0,
});

/**
 * La hora del negocio. El servidor de Netlify corre en UTC: sin esto, lo que
 * se pinta alla (recibo, comanda, caja) saldria cinco horas adelantado.
 */
const ZONA = 'America/Bogota';

export function dinero(v: number): string {
  return pesos.format(v ?? 0);
}

export const NOMBRE_METODO: Record<string, string> = {
  efectivo: 'Efectivo',
  nequi: 'Nequi',
  daviplata: 'Daviplata',
  bre_b: 'Bre-B',
  tarjeta: 'Tarjeta',
  transferencia: 'Transferencia',
};

/** Las respuestas a "¿como va a pagar?" al tomar un domicilio. */
export const FORMAS_PAGO: [FormaPago, string][] = [
  ['efectivo_entrega', 'Efectivo al recibir'],
  ['digital_entrega', 'Nequi u otro medio al recibir'],
  ['anticipado', 'Paga en el local o antes de que salga'],
];

export function nombreMetodo(m: string): string {
  return NOMBRE_METODO[m] ?? m;
}


/** 1 producto, 2 productos. */
export function cuantos(n: number, uno: string, varios = `${uno}s`): string {
  return `${n} ${n === 1 ? uno : varios}`;
}

export function hora(iso: string | null): string {
  if (!iso) return '';
  return new Date(iso).toLocaleTimeString('es-CO', {
    timeZone: ZONA,
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function fecha(iso: string | null): string {
  if (!iso) return '';
  return new Date(iso).toLocaleString('es-CO', {
    timeZone: ZONA,
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

// El mes va a mano: es-CO abrevia septiembre como "sept" y aqui se quieren
// siempre tres letras, como se escribe en una comanda.
const MESES = [
  'ene',
  'feb',
  'mar',
  'abr',
  'may',
  'jun',
  'jul',
  'ago',
  'sep',
  'oct',
  'nov',
  'dic',
];

/** 10/sep/2026 */
export function fechaCorta(iso: string | null): string {
  if (!iso) return '';
  // en-CA entrega la fecha como 2026-09-10, facil de partir.
  const [anio, mes, dia] = new Date(iso)
    .toLocaleDateString('en-CA', { timeZone: ZONA })
    .split('-');
  return `${dia}/${MESES[Number(mes) - 1]}/${anio}`;
}

/**
 * Como se nombra un pedido en voz alta: "Pedido #3 · 10/sep/2026". El numero
 * arranca de nuevo en cada turno, asi que sin la fecha dos ordenes distintas
 * se llamarian igual.
 */
export function etiquetaOrden(
  numero: number | null,
  creadoEn: string | null,
  id?: number,
): string {
  return `Pedido #${numero ?? id ?? 0} · ${fechaCorta(creadoEn)}`;
}

/** Solo el numero, para donde no cabe la fecha. */
export function numeroOrden(numero: number | null, id?: number): string {
  return `#${numero ?? id ?? 0}`;
}

export function transcurrido(iso: string | null): string {
  if (!iso) return '';
  const min = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  if (min < 1) return 'recién';
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  return `${h}h ${min % 60}m`;
}
