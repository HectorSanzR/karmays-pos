'use client';

import { useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { GUIAS, type Guia, type Paso } from '@/lib/ayuda';

/** El manual: primero la pantalla donde esta, luego las otras que usa su rol. */
export function Ayuda({ secciones }: { secciones: string[] }) {
  const ruta = usePathname();
  const ventana = useRef<HTMLDialogElement>(null);
  const [abierta, setAbierta] = useState(false);

  const mias = GUIAS.filter((g) => g.secciones.some((s) => secciones.includes(s)));
  const actual = mias.find((g) => g.ruta.test(ruta));
  const otras = mias.filter((g) => g !== actual);

  // Al cambiar de pantalla la guia abierta ya no corresponde.
  useEffect(() => ventana.current?.close(), [ruta]);

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setAbierta(true);
          ventana.current?.showModal();
        }}
        className="shrink-0 rounded-lg border border-marca/50 px-3 py-2 text-sm font-semibold text-marca hover:bg-marca/10"
      >
        <span aria-hidden>?</span>
        <span className="ml-1.5">Ayuda</span>
      </button>

      <dialog
        ref={ventana}
        aria-label="Manual de uso"
        onClose={() => setAbierta(false)}
        // Tocar el fondo tambien cierra.
        onClick={(e) => {
          if (e.target === e.currentTarget) e.currentTarget.close();
        }}
        className="m-0 ml-auto h-dvh max-h-none w-full max-w-md border-l border-borde bg-panel text-left text-texto backdrop:bg-black/60"
      >
        <div className="flex h-full flex-col">
          <header className="flex items-center justify-between border-b border-borde px-5 py-4">
            <h2 className="text-lg font-bold">Cómo se usa</h2>
            <button
              type="button"
              onClick={() => ventana.current?.close()}
              className="btn-neutro py-2"
            >
              Cerrar
            </button>
          </header>

          <div className="flex-1 space-y-6 overflow-y-auto p-5">
            {abierta && actual && (
              <section>
                <h3 className="text-xl font-bold text-marca">{actual.titulo}</h3>
                <Contenido guia={actual} secciones={secciones} />
              </section>
            )}

            {abierta && otras.length > 0 && (
              <section>
                <h3 className="etiqueta">Otras pantallas que usas</h3>
                <div className="divide-y divide-borde border-y border-borde">
                  {otras.map((g) => (
                    <details key={g.titulo} className="py-3">
                      <summary className="cursor-pointer font-semibold">
                        {g.titulo}
                      </summary>
                      <Contenido guia={g} secciones={secciones} />
                    </details>
                  ))}
                </div>
              </section>
            )}
          </div>
        </div>
      </dialog>
    </>
  );
}

function Contenido({ guia, secciones }: { guia: Guia; secciones: string[] }) {
  const leToca = (p: Paso) => !p.si || secciones.includes(p.si);
  const ojo = (guia.ojo ?? []).filter(leToca);

  return (
    <div className="space-y-4">
      <p className="mt-1 text-suave">{guia.para}</p>
      <ol className="space-y-3">
        {guia.pasos.filter(leToca).map((p, i) => (
          <li key={p.texto} className="flex gap-3">
            <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-marca text-sm font-bold text-black">
              {i + 1}
            </span>
            <span className="pt-0.5">{p.texto}</span>
          </li>
        ))}
      </ol>
      {ojo.length > 0 && (
        <div className="rounded-lg border border-marca/40 bg-marca/10 p-3">
          <p className="font-semibold text-marca">Ten en cuenta</p>
          <ul className="mt-1 list-disc space-y-1.5 pl-5 text-sm">
            {ojo.map((p) => (
              <li key={p.texto}>{p.texto}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
