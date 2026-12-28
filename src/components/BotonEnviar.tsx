'use client';

import { useFormStatus } from 'react-dom';

/** Boton de formulario que se bloquea al enviar: un doble toque no crea dos. */
export function BotonEnviar({
  children,
  className = 'btn-marca w-full',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className={className}>
      {pending ? 'Un momento...' : children}
    </button>
  );
}
