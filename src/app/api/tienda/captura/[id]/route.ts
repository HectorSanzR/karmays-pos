import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { puede, usuarioActual } from '@/lib/sesion';

export const dynamic = 'force-dynamic';

/** La captura que subio el cliente, para quien responde los pedidos. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const usuario = await usuarioActual();
  if (!usuario || !puede(usuario, 'tienda')) return new NextResponse('Sin permiso', { status: 403 });

  const fila = await db.get<{ bytes: Buffer; mime: string }>(
    'SELECT bytes, mime FROM capturas_tienda WHERE pedido_tienda_id = ?',
    Number((await params).id) || 0,
  );
  if (!fila) return new NextResponse('No existe', { status: 404 });
  return new NextResponse(new Uint8Array(fila.bytes), {
    headers: {
      'Content-Type': fila.mime,
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'private, no-store',
    },
  });
}
