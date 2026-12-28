import type { Metadata } from 'next';
import { negocio } from '@/lib/db';

const nombre = negocio()?.nombre ?? 'Restaurante';

export const metadata: Metadata = {
  title: `${nombre}: haz tu pedido`,
  description: 'Mira la carta y pide a domicilio o para recoger.',
};

export default function LayoutTienda({ children }: { children: React.ReactNode }) {
  return children;
}
