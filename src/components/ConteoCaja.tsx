'use client';

import { useState } from 'react';
import { CampoDinero } from './CampoDinero';
import { dinero } from '@/lib/formato';

/** El conteo empieza vacio a proposito: hay que contar, no aceptar el esperado. */
export function ConteoCaja({ esperado }: { esperado: number }) {
  const [contado, setContado] = useState('');
  const diferencia = Number(contado) - esperado;

  return (
    <div>
      <label className="etiqueta" htmlFor="conteo_final">
        Cuenta el efectivo y escríbelo
      </label>
      <CampoDinero
        id="conteo_final"
        name="conteo_final"
        valor={contado}
        alCambiar={setContado}
        required
        className="text-2xl font-bold"
      />
      <p className="mt-2 flex justify-between text-sm text-suave">
        <span>Debe haber</span>
        <span>{dinero(esperado)}</span>
      </p>
      {contado !== '' && (
        <p
          className={`mt-1 flex justify-between font-bold ${
            diferencia === 0 ? 'text-ok' : 'text-alerta'
          }`}
        >
          <span>
            {diferencia === 0 ? 'Cuadra' : diferencia < 0 ? 'Faltan' : 'Sobran'}
          </span>
          {diferencia !== 0 && <span>{dinero(Math.abs(diferencia))}</span>}
        </p>
      )}
    </div>
  );
}
