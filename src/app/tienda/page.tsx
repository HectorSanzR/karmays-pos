import { Tienda } from '@/components/Tienda';
import { negocio } from '@/lib/db';
import { configTienda, datosPago, productosTienda, tiendaInstalada, tiendaRecibe } from '@/lib/tienda';

export const dynamic = 'force-dynamic';

/** La tienda que ve el cliente. Es publica: aqui no va nada del negocio. */
export default async function PaginaTienda() {
  const datos = negocio();
  const nombre = datos?.nombre ?? 'Restaurante';
  const telefonos = datos?.telefonos ?? [];

  if (!(await tiendaInstalada())) {
    return (
      <div className="mx-auto max-w-md p-4 pt-16 text-center">
        <h1 className="text-xl font-bold">{nombre}</h1>
        <p className="mt-2 text-suave">Todavía no recibimos pedidos por aquí.</p>
      </div>
    );
  }

  const config = await configTienda();
  const pago = await datosPago();
  return (
    <Tienda
      nombre={nombre}
      telefonos={telefonos}
      productos={await productosTienda()}
      recibe={await tiendaRecibe()}
      domicilio={config.domicilio}
      recoger={config.recoger}
      nequi={pago.nequi !== null}
      breB={pago.bre_b !== null}
      valorDomicilio={config.valor_domicilio}
    />
  );
}
