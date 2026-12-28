'use client';

import { useState } from 'react';

export function BotonCopiar({ texto, children }: { texto: string; children: React.ReactNode }) {
  const [aviso, setAviso] = useState('');
  return (
    <button
      type="button"
      className="btn-neutro w-full"
      onClick={() =>
        navigator.clipboard.writeText(texto).then(
          () => setAviso('Copiado'),
          () => setAviso('Mantén presionado el dato para copiarlo'),
        )
      }
    >
      <span role="status">{aviso || children}</span>
    </button>
  );
}
