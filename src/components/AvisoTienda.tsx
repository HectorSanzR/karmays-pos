'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';

let audio: AudioContext | undefined;

/** Dos pitidos. El navegador solo deja sonar si ya hubo un toque en la pagina. */
function sonar() {
  try {
    audio ??= new AudioContext();
    void audio.resume();
    for (const [cuando, tono] of [[0, 880], [0.25, 1175]]) {
      const nota = audio.createOscillator();
      const volumen = audio.createGain();
      nota.frequency.value = tono;
      volumen.gain.value = 0.3;
      nota.connect(volumen).connect(audio.destination);
      nota.start(audio.currentTime + cuando);
      nota.stop(audio.currentTime + cuando + 0.2);
    }
  } catch {
    // Sin sonido queda la franja.
  }
}

/**
 * Avisa en cualquier pantalla que entro un pedido de la tienda, e insiste
 * hasta que alguien lo responda. Con la tienda recibiendo consulta aunque la
 * pestaña este oculta, porque quien atiende suele estar en WhatsApp; el resto
 * del tiempo solo con la pantalla a la vista, para no despertar la base.
 */
export function AvisoTienda() {
  const ruta = usePathname();
  const router = useRouter();
  const [nuevas, setNuevas] = useState(0);
  const enTienda = ruta === '/tienda' || ruta.startsWith('/tienda/');

  useEffect(() => {
    if (enTienda) return;
    let vivo = true;
    let reloj: ReturnType<typeof setTimeout>;
    let recibe = false;
    let antes = 0;

    const mirar = async () => {
      clearTimeout(reloj);
      if (recibe || antes > 0 || document.visibilityState === 'visible') {
        try {
          const r = await fetch('/api/tienda', { cache: 'no-store' });
          if (r.ok && vivo) {
            const d = (await r.json()) as { nuevas: number; recibe: boolean };
            recibe = d.recibe;
            setNuevas(d.nuevas);
            if (d.nuevas > 0) sonar();
            if (d.nuevas !== antes) router.refresh();
            antes = d.nuevas;
          }
        } catch {
          // Sin internet un momento: se intenta en la proxima vuelta.
        }
      }
      if (vivo) reloj = setTimeout(mirar, recibe || antes > 0 ? 20_000 : 60_000);
    };

    const alVolver = () => {
      if (document.visibilityState === 'visible') void mirar();
    };
    void mirar();
    document.addEventListener('visibilitychange', alVolver);
    return () => {
      vivo = false;
      clearTimeout(reloj);
      document.removeEventListener('visibilitychange', alVolver);
    };
    // Al cambiar de pantalla tambien se mira: asi la franja se quita apenas se responde.
  }, [enTienda, ruta, router]);

  if (enTienda || nuevas === 0 || ruta === '/pedidos-tienda') return null;

  return (
    <Link
      href="/pedidos-tienda"
      role="status"
      className="flex items-center justify-between gap-3 bg-marca px-4 py-3 font-semibold text-black print:hidden"
    >
      <span>
        {nuevas === 1
          ? 'Entró un pedido de la tienda online'
          : `${nuevas} pedidos de la tienda online sin responder`}
      </span>
      <span className="shrink-0 underline">Ver y responder</span>
    </Link>
  );
}
