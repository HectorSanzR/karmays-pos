import Link from 'next/link';

export default function NoExiste() {
  return (
    <div className="mx-auto max-w-md p-4 pt-16">
      <div className="tarjeta space-y-4 p-6 text-center">
        <h1 className="text-xl font-bold">Eso ya no está aquí</h1>
        <p className="text-sm text-suave">El pedido o la página no existe.</p>
        <Link href="/" className="btn-marca w-full">
          Ir a mi pantalla principal
        </Link>
      </div>
    </div>
  );
}
