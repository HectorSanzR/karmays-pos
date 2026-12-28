import {
  cajaAbierta,
  controlDomiciliarios,
  efectivoDomiciliarios,
  entregasDelTurno,
  pedidosDeDomiciliario,
} from '@/lib/consultas';
import { exigir } from '@/lib/sesion';
import { MiRuta } from '@/components/MiRuta';

export const dynamic = 'force-dynamic';

export default async function PaginaMiRuta() {
  const usuario = await exigir('mi-ruta');

  if (!usuario.domiciliario_id) {
    return (
      <p className="p-8 text-center text-sm text-suave">
        Tu usuario no tiene ficha de domiciliario. Avísale al administrador.
      </p>
    );
  }

  const caja = await cajaAbierta();
  const mio = (await controlDomiciliarios(caja?.id ?? null)).find(
    (d) => d.id === usuario.domiciliario_id,
  );

  const efectivo = (await efectivoDomiciliarios(caja?.id ?? null)).personas.find(
    (p) => p.id === usuario.domiciliario_id,
  );

  return (
    <MiRuta
      pedidos={await pedidosDeDomiciliario(usuario.domiciliario_id)}
      porCobrar={mio?.por_cobrar ?? 0}
      efectivo={efectivo}
      cobradoTurno={mio?.cobrado_turno ?? 0}
      entregasTurno={mio?.entregas_turno ?? 0}
      porMetodo={mio?.porMetodo ?? []}
      entregas={(await entregasDelTurno(caja?.id ?? null)).filter(
        (e) => e.domiciliario_id === usuario.domiciliario_id,
      )}
      hayCaja={!!caja}
    />
  );
}
