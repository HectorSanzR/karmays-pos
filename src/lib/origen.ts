import { headers } from 'next/headers';

/**
 * De donde viene la peticion. En Netlify la IP real llega en cabecera; si no
 * hay ninguna, todos caen en el mismo cubo, que es el lado seguro.
 */
export async function origen(): Promise<string> {
  const h = await headers();
  return (
    h.get('x-nf-client-connection-ip') ??
    h.get('x-forwarded-for')?.split(',')[0]?.trim() ??
    'desconocido'
  );
}
