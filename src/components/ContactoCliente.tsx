import { enlaceMapa } from '@/lib/mapa';

/** Lo que el domiciliario necesita para llegar: la ruta y el telefono. */
export function ContactoCliente({
  direccion,
  telefono,
}: {
  direccion: string | null;
  telefono: string | null;
}) {
  if (!direccion?.trim() && !telefono) return null;

  return (
    <div className="flex gap-2">
      {direccion?.trim() && (
        <a
          href={enlaceMapa(direccion)}
          target="_blank"
          rel="noopener noreferrer"
          className="btn-neutro flex-1 py-3"
        >
          Cómo llegar
        </a>
      )}
      {telefono && (
        <a
          href={`tel:${telefono.replace(/\s/g, '')}`}
          className="btn-neutro flex-1 py-3 text-center"
        >
          Llamar {telefono}
        </a>
      )}
    </div>
  );
}
