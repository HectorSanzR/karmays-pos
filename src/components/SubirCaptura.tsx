'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { achicar } from '@/lib/imagen';

/** El boton con el que el cliente manda la captura de su pago. */
export function SubirCaptura({ token, cambiar = false }: { token: string; cambiar?: boolean }) {
  const router = useRouter();
  const [subiendo, setSubiendo] = useState(false);
  const [error, setError] = useState('');

  const subir = async (archivo: File) => {
    setError('');
    setSubiendo(true);
    try {
      const imagen = await achicar(archivo).catch(() => {
        throw new Error('No pudimos abrir esa imagen. Prueba con otra.');
      });
      const r = await fetch(`/tienda/pedido/${token}/captura`, { method: 'POST', body: imagen });
      if (!r.ok) {
        const datos = (await r.json().catch(() => ({}))) as { error?: string };
        throw new Error(datos.error ?? 'No se pudo enviar. Intenta otra vez.');
      }
      router.refresh();
    } catch (e) {
      setError(
        e instanceof TypeError
          ? 'No se pudo enviar. Revisa tu internet e intenta otra vez.'
          : (e as Error).message,
      );
    }
    setSubiendo(false);
  };

  return (
    <div>
      <label
        className={`w-full cursor-pointer has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-marca ${
          cambiar ? 'btn-neutro' : 'btn-marca py-4 text-base'
        } ${subiendo ? 'pointer-events-none opacity-60' : ''}`}
      >
        {subiendo ? 'Enviando la captura...' : cambiar ? 'Enviar otra captura' : 'Subir la captura'}
        <input
          type="file"
          accept="image/*"
          className="sr-only"
          disabled={subiendo}
          onChange={(e) => {
            const archivo = e.target.files?.[0];
            e.target.value = '';
            if (archivo) void subir(archivo);
          }}
        />
      </label>
      {error && (
        <p role="alert" className="mt-2 text-sm text-alerta">
          {error}
        </p>
      )}
    </div>
  );
}
