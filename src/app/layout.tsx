import type { Metadata, Viewport } from 'next';
import './globals.css';
import { BarraNav } from '@/components/BarraNav';
import { AvisoTienda } from '@/components/AvisoTienda';
import { PERMISOS, puede, usuarioActual } from '@/lib/sesion';

export const metadata: Metadata = {
  title: "POS KarMay's",
  description: 'Mesas, domicilios y caja',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  themeColor: '#0e1116',
};

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const usuario = await usuarioActual();
  const permiso = usuario ? PERMISOS[usuario.rol] : null;

  return (
    <html lang="es" className="h-full antialiased">
      <body className="flex min-h-full flex-col">
        {process.env.POS_PRUEBA && (
          <p className="bg-info py-1 text-center text-xs font-semibold text-white print:hidden">
            Datos de prueba
          </p>
        )}
        {usuario && permiso && (
          <BarraNav
            nombre={usuario.nombre}
            rol={permiso.etiqueta}
            inicio={permiso.inicio}
            secciones={permiso.secciones}
          />
        )}
        {usuario && puede(usuario, 'tienda') && <AvisoTienda />}
        <main className="flex-1">{children}</main>
      </body>
    </html>
  );
}
