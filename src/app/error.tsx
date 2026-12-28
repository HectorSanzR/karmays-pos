'use client';

export default function ErrorDePantalla({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="mx-auto max-w-md p-4 pt-16">
      <div className="tarjeta space-y-4 p-6 text-center">
        <h1 className="text-xl font-bold">No se pudo completar</h1>
        <p className="text-sm text-suave">
          Revisa que haya internet y vuelve a intentar. Antes de repetir un cobro,
          mira si ya quedó registrado.
        </p>
        <button onClick={reset} className="btn-marca w-full">
          Volver a intentar
        </button>
        <a href="/" className="btn-neutro w-full">
          Ir a mi pantalla principal
        </a>
      </div>
    </div>
  );
}
