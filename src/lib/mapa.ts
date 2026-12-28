/** Donde se reparte casi siempre. */
const MUNICIPIO = 'Soledad';
const REGION = 'Atlántico, Colombia';

/** Si la direccion ya nombra uno de estos, se respeta ese. */
const MUNICIPIOS = [
  'Soledad',
  'Barranquilla',
  'Malambo',
  'Galapa',
  'Puerto Colombia',
  'Sabanagrande',
  'Santo Tomas',
  'Palmar de Varela',
  'Baranoa',
];

const sinTildes = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '');

const NOMBRA_MUNICIPIO = new RegExp(`\\b(${MUNICIPIOS.join('|')})\\b`, 'i');

/**
 * Enlace que abre Google Maps con la ruta hasta el cliente. Es un enlace
 * comun: no usa clave ni cobra. Se le agrega el municipio porque la misma
 * calle y numero existen en varias ciudades.
 */
export function enlaceMapa(direccion: string): string {
  const limpia = direccion.replace(/\s+/g, ' ').trim();
  const destino = NOMBRA_MUNICIPIO.test(sinTildes(limpia))
    ? `${limpia}, ${REGION}`
    : `${limpia}, ${MUNICIPIO}, ${REGION}`;
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(destino)}`;
}
