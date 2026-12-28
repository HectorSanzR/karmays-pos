'use client';

import Link, { useLinkStatus } from 'next/link';
import { usePathname } from 'next/navigation';
import { useTransition } from 'react';
import { salir } from '@/lib/acciones';
import { Ayuda } from './Ayuda';

interface Pantalla {
  seccion: string;
  href: string;
  texto: string;
}

/**
 * El menu, agrupado por lo que la persona va a hacer. Cada rol ve solo sus
 * pantallas; una entrada con varias muestra debajo una segunda fila.
 */
const MENU: { texto: string; pantallas: Pantalla[] }[] = [
  {
    texto: 'Mis entregas',
    pantallas: [{ seccion: 'mi-ruta', href: '/mi-ruta', texto: 'Mis entregas' }],
  },
  {
    texto: 'Inicio',
    pantallas: [{ seccion: 'inicio', href: '/', texto: 'Inicio' }],
  },
  {
    texto: 'Mesas',
    pantallas: [{ seccion: 'mesas', href: '/mesas', texto: 'Mesas' }],
  },
  {
    texto: 'Para llevar',
    pantallas: [{ seccion: 'llevar', href: '/llevar', texto: 'Para llevar' }],
  },
  {
    texto: 'Domicilios',
    pantallas: [
      { seccion: 'domicilios', href: '/domicilios', texto: 'Pedidos' },
      { seccion: 'asignacion', href: '/asignacion', texto: 'Despachar' },
      { seccion: 'domiciliarios', href: '/domiciliarios', texto: 'Cuentas' },
    ],
  },
  {
    texto: 'Tienda online',
    pantallas: [{ seccion: 'tienda', href: '/pedidos-tienda', texto: 'Tienda online' }],
  },
  {
    texto: 'Caja',
    pantallas: [
      { seccion: 'caja', href: '/caja', texto: 'Turno actual' },
      { seccion: 'historial', href: '/historial', texto: 'Ventas' },
    ],
  },
  {
    texto: 'Equipo',
    pantallas: [{ seccion: 'usuarios', href: '/usuarios', texto: 'Equipo' }],
  },
];

interface Props {
  nombre: string;
  rol: string;
  inicio: string;
  secciones: string[];
}

export function BarraNav({ nombre, rol, inicio, secciones }: Props) {
  const ruta = usePathname();
  const [pendiente, iniciar] = useTransition();

  // En la tienda se ve lo mismo que ve el cliente.
  if (ruta === '/tienda' || ruta.startsWith('/tienda/')) return null;

  const visibles = MENU.map((g) => ({
    ...g,
    pantallas: g.pantallas.filter((p) => secciones.includes(p.seccion)),
  })).filter((g) => g.pantallas.length > 0);

  // Exacto o subruta: /domicilios no debe encender /domiciliarios.
  const estaEn = (p: Pantalla) => ruta === p.href || ruta.startsWith(`${p.href}/`);

  const grupoActual = visibles.find((g) => g.pantallas.some(estaEn));
  const submenu =
    grupoActual && grupoActual.pantallas.length > 1 ? grupoActual.pantallas : [];

  const entradas = visibles.map((g) => (
    <Link
      key={g.texto}
      href={g.pantallas[0].href}
      className={`rounded-lg px-3 py-2 text-sm font-semibold transition sm:px-4 ${
        g === grupoActual
          ? 'bg-marca text-black'
          : 'text-suave hover:bg-panel2 hover:text-texto'
      }`}
    >
      <span className="flex items-center gap-2">
        <Icono nombre={g.texto} />
        <Texto>{g.texto}</Texto>
      </span>
    </Link>
  ));

  return (
    <header className="sticky top-0 z-20 border-b border-borde bg-panel/95 backdrop-blur print:hidden">
      <div className="mx-auto max-w-7xl px-3 py-2 sm:px-4 sm:py-3">
        <div className="flex items-center gap-2">
          <Link href={inicio} aria-label="Ir al inicio" className="flex items-center font-bold">
            <span className="grid h-9 w-9 place-items-center rounded-lg bg-marca text-black">
              ●
            </span>
          </Link>

          {/* En pantalla ancha las entradas caben al lado del logo. En celular
              y tablet bajan a su propia fila, para que ninguna quede fuera de
              la pantalla. */}
          <nav className="hidden flex-1 gap-1 lg:flex">{entradas}</nav>

          <div className="ml-auto min-w-0 text-right lg:ml-0">
            <p className="truncate text-sm font-semibold leading-tight">{nombre}</p>
            <p className="truncate text-xs leading-tight text-suave">{rol}</p>
          </div>

          <Ayuda secciones={secciones} />

          <button
            disabled={pendiente}
            onClick={() => iniciar(() => void salir())}
            className="shrink-0 rounded-lg border border-borde px-3 py-2 text-sm text-suave hover:border-alerta hover:text-alerta"
          >
            Salir
          </button>
        </div>

        {visibles.length > 1 && (
          <nav className="mt-2 flex flex-wrap gap-1 lg:hidden">{entradas}</nav>
        )}

        {submenu.length > 0 && (
          <nav
            aria-label={grupoActual?.texto}
            className="mt-2 flex flex-wrap gap-4 border-t border-borde px-2 pt-2 lg:pl-14"
          >
            {submenu.map((p) => (
              <Link
                key={p.href}
                href={p.href}
                aria-current={estaEn(p) ? 'page' : undefined}
                className={`border-b-2 px-1 py-1.5 text-sm font-semibold transition ${
                  estaEn(p)
                    ? 'border-marca text-marca'
                    : 'border-transparent text-suave hover:text-texto'
                }`}
              >
                <Texto>{p.texto}</Texto>
              </Link>
            ))}
          </nav>
        )}
      </div>
    </header>
  );
}

/** Se atenua mientras carga: sin eso parece que el toque no hizo nada. */
function Texto({ children }: { children: React.ReactNode }) {
  const { pending } = useLinkStatus();
  return <span className={pending ? 'animate-pulse opacity-60' : ''}>{children}</span>;
}

const TRAZOS: Record<string, string> = {
  'Mis entregas': 'M3 7h11v9H3zM14 10h4l3 3v3h-7zM7 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM17 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4z',
  Inicio: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z',
  Mesas: 'M3 8h18M5 8v11M19 8v11M8 13h8',
  'Para llevar': 'M6 8h12l1 12H5zM9 8V6a3 3 0 0 1 6 0v2',
  Domicilios: 'M3 7h11v9H3zM14 10h4l3 3v3h-7zM7 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM17 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4z',
  'Tienda online': 'M4 10v10h16V10M3 10l2-6h14l2 6zM10 20v-6h4v6',
  Caja: 'M3 7h18v11H3zM12 15a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM6 10v5M18 10v5',
  Equipo: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 6.5M18 14a6.5 6.5 0 0 1 3.5 6',
};

function Icono({ nombre }: { nombre: string }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      className="h-4 w-4 shrink-0"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={TRAZOS[nombre]} />
    </svg>
  );
}
