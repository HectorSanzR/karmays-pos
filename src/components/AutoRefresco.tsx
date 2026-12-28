'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

/**
 * Trae lo nuevo sin recargar a mano: al volver a la pantalla y cada tanto
 * mientras se este mirando. Con la pantalla oculta no consulta nada, para no
 * tener la base despierta de balde.
 */
export function AutoRefresco({ segundos = 30 }: { segundos?: number }) {
  const router = useRouter();

  useEffect(() => {
    const traer = () => {
      if (document.visibilityState === 'visible') router.refresh();
    };
    const reloj = setInterval(traer, segundos * 1000);
    document.addEventListener('visibilitychange', traer);
    return () => {
      clearInterval(reloj);
      document.removeEventListener('visibilitychange', traer);
    };
  }, [router, segundos]);

  return null;
}
