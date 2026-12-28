'use client';

import { useState, useTransition } from 'react';
import { entregarParaLlevar } from '@/lib/acciones';

export function BotonEntregar({ id }: { id: number }) {
  const [error, setError] = useState('');
  const [pendiente, iniciar] = useTransition();

  return (
    <div>
      <button
        disabled={pendiente}
        onClick={() => {
          setError('');
          iniciar(async () => {
            const r = await entregarParaLlevar(id);
            if (!r.ok) setError(r.error ?? 'No se pudo marcar');
          });
        }}
        className="btn-ok py-2"
      >
        Ya se entregó
      </button>
      {error && <p className="mt-1 text-xs text-alerta">{error}</p>}
    </div>
  );
}
