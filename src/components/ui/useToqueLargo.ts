import { useEffect, useRef, type MouseEvent, type PointerEvent } from 'react';

export const TOQUE_LARGO_MS = 450;
const TOLERANCIA_PX = 10; // mas que esto ya es desplazar la pantalla

const termino = (e: { target: EventTarget | null }) => (e.target as Element | null)?.closest<HTMLElement>('.tip') ?? null;
const mostrar = (el: HTMLElement) => {
  el.classList.add('tip-open');
  window._showTip?.(el, el.dataset.term ?? '', el.dataset.def ?? '');
};

// Terminos del glosario dentro de una tarjeta que se elige con un toque: la definicion se abre
// manteniendo apretado el termino (o pasando el raton), y ese gesto no elige la tarjeta.
export function useToqueLargo() {
  const reloj = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inicio = useRef({ x: 0, y: 0 });
  const largo = useRef(false);

  const cancelar = () => {
    if (reloj.current) clearTimeout(reloj.current);
    reloj.current = null;
  };
  useEffect(() => cancelar, []);

  const manejadores = {
    onPointerDown: (e: PointerEvent) => {
      cancelar();
      largo.current = false;
      const el = termino(e);
      if (!el) return;
      inicio.current = { x: e.clientX, y: e.clientY };
      reloj.current = setTimeout(() => { largo.current = true; mostrar(el); }, TOQUE_LARGO_MS);
    },
    onPointerMove: (e: PointerEvent) => {
      if (Math.hypot(e.clientX - inicio.current.x, e.clientY - inicio.current.y) > TOLERANCIA_PX) cancelar();
    },
    onPointerUp: cancelar,
    onPointerCancel: cancelar,
    onPointerOver: (e: PointerEvent) => {
      const el = termino(e);
      if (el && e.pointerType === 'mouse') mostrar(el);
    },
    onPointerOut: (e: PointerEvent) => {
      if (termino(e) && e.pointerType === 'mouse') window._hideTip?.();
    },
    onContextMenu: (e: MouseEvent) => { if (termino(e)) e.preventDefault(); },
  };

  // El click que llega al soltar despues de mantener apretado no elige la opcion.
  const fueToqueLargo = () => {
    const fue = largo.current;
    largo.current = false;
    return fue;
  };

  return { manejadores, fueToqueLargo };
}
