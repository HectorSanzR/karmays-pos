'use client';

import { useLayoutEffect, useRef, useState } from 'react';

const miles = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 0 });

const soloDigitos = (v: string) => v.replace(/\D/g, '').replace(/^0+(?=\d)/, '').slice(0, 9);
const conPuntos = (digitos: string) => (digitos ? miles.format(Number(digitos)) : '');

interface Props {
  id: string;
  /** Con nombre viaja en el formulario, ya sin puntos. */
  name?: string;
  /** Solo digitos. Si no viene, el campo se maneja solo desde `inicial`. */
  valor?: string;
  alCambiar?: (digitos: string) => void;
  inicial?: number | null;
  required?: boolean;
  placeholder?: string;
  className?: string;
}

/**
 * Campo para escribir plata: muestra el signo y los puntos mientras se teclea
 * ("33000" se ve "$ 33.000"), que es como se evita cobrar un cero de mas.
 * Hacia afuera siempre entrega digitos limpios.
 */
export function CampoDinero({
  id,
  name,
  valor,
  alCambiar,
  inicial,
  required,
  placeholder = '0',
  className = '',
}: Props) {
  const [propio, setPropio] = useState(inicial == null ? '' : String(inicial));
  const digitos = valor ?? propio;
  const entrada = useRef<HTMLInputElement>(null);
  // Cuantos digitos quedan a la derecha del cursor: al entrar o salir un punto
  // el texto cambia de largo y sin esto el cursor saltaria.
  const aLaDerecha = useRef<number | null>(null);

  useLayoutEffect(() => {
    const el = entrada.current;
    if (!el || aLaDerecha.current === null || document.activeElement !== el) return;
    let pos = el.value.length;
    for (let faltan = aLaDerecha.current; pos > 0 && faltan > 0; pos--) {
      if (/\d/.test(el.value[pos - 1])) faltan--;
    }
    el.setSelectionRange(pos, pos);
    aLaDerecha.current = null;
  });

  return (
    <div className="relative">
      <span
        aria-hidden
        className={`pointer-events-none absolute inset-y-0 left-3 flex items-center text-suave ${className}`}
      >
        $
      </span>
      <input
        ref={entrada}
        id={id}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        required={required}
        placeholder={placeholder}
        className={`campo campo-dinero ${className}`}
        value={conPuntos(digitos)}
        onChange={(e) => {
          const { value, selectionStart } = e.target;
          aLaDerecha.current = value.slice(selectionStart ?? value.length).replace(/\D/g, '').length;
          const limpio = soloDigitos(value);
          if (valor === undefined) setPropio(limpio);
          alCambiar?.(limpio);
        }}
      />
      {name && <input type="hidden" name={name} value={digitos} />}
    </div>
  );
}
