import { flushSync } from 'react-dom';

// Fundido entre lo que habia y lo que viene (View Transitions). Sin soporte en el
// navegador, o si se pide menos movimiento, el cambio se aplica directo.
export function hayAnimacion(): boolean {
  return Boolean(document.startViewTransition) && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

export function transicion(cambio: () => void): void {
  if (!hayAnimacion()) {
    cambio();
    return;
  }
  // `ready` rechaza si el navegador saltea la animacion (p. ej. al girar el telefono): no es un error.
  document.startViewTransition(() => flushSync(cambio)).ready.catch(() => {});
}
