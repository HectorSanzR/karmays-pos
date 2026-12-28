import { NextResponse } from 'next/server';
import { cuantasNuevas, tiendaInstalada, tiendaRecibe } from '@/lib/tienda';
import { puede, usuarioActual } from '@/lib/sesion';

export const dynamic = 'force-dynamic';

/** Cuantos pedidos de la tienda esperan respuesta, para el aviso. */
export async function GET() {
  const usuario = await usuarioActual();
  if (!usuario || !puede(usuario, 'tienda')) {
    return NextResponse.json({ error: 'Sin permiso' }, { status: 403 });
  }
  if (!(await tiendaInstalada())) return NextResponse.json({ nuevas: 0, esperando: 0, recibe: false });
  return NextResponse.json({ ...(await cuantasNuevas()), recibe: await tiendaRecibe() });
}
