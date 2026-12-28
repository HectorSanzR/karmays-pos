import { NextResponse } from 'next/server';
import { db, ahora } from '@/lib/db';
import { tiendaInstalada } from '@/lib/tienda';

export const dynamic = 'force-dynamic';

/** El celular la achica antes de subirla; esto es solo el tope duro. */
const TOPE_BYTES = 3 * 1024 * 1024;
const MAX_INTENTOS = 6;

/** Por el contenido y no por lo que diga el navegador: esto lo sube cualquiera. */
function tipoDeImagen(b: Buffer): string | null {
  if (b.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return 'image/jpeg';
  if (b.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]))) return 'image/png';
  if (b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP') {
    return 'image/webp';
  }
  return null;
}

/** El cliente sube la captura de su pago. Su llave es el token del pedido. */
export async function POST(req: Request, { params }: { params: Promise<{ token: string }> }) {
  const mal = (error: string, status: number) => NextResponse.json({ error }, { status });
  if (!(await tiendaInstalada())) return mal('No disponible', 404);
  if (Number(req.headers.get('content-length')) > TOPE_BYTES) {
    return mal('La imagen pesa demasiado.', 413);
  }

  const pedido = await db.get<{ id: number }>(
    `SELECT id FROM pedidos_tienda
      WHERE token = ? AND estado = 'nuevo' AND medio_pago IS NOT NULL`,
    (await params).token,
  );
  if (!pedido) return mal('Este pedido ya no espera un pago.', 409);

  const bytes = Buffer.from(await req.arrayBuffer());
  if (bytes.length > TOPE_BYTES) return mal('La imagen pesa demasiado.', 413);
  const mime = tipoDeImagen(bytes);
  if (!mime) return mal('Eso no es una imagen.', 415);

  const puesta = await db.get(
    `INSERT INTO capturas_tienda (pedido_tienda_id, mime, bytes, tamano, creado_en)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT (pedido_tienda_id) DO UPDATE
        SET mime = excluded.mime, bytes = excluded.bytes, tamano = excluded.tamano,
            creado_en = excluded.creado_en, rechazada_en = NULL,
            intentos = capturas_tienda.intentos + 1
      WHERE capturas_tienda.intentos < ?
     RETURNING intentos`,
    pedido.id,
    mime,
    bytes,
    bytes.length,
    ahora(),
    MAX_INTENTOS,
  );
  return puesta ? NextResponse.json({ ok: true }) : mal('Ya enviaste varias. Llámanos.', 429);
}
