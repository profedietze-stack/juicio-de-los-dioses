import { afterEach, describe, expect, it, vi } from 'vitest';
import { transicion } from './transicion';

afterEach(() => { vi.unstubAllGlobals(); delete (document as { startViewTransition?: unknown }).startViewTransition; });

function conSoporte() {
  const api = vi.fn((cb: () => void) => { cb(); return { ready: Promise.resolve() }; });
  Object.assign(document, { startViewTransition: api });
  return api;
}

describe('transicion', () => {
  it('sin View Transitions aplica el cambio directo', () => {
    const cambio = vi.fn();
    transicion(cambio);
    expect(cambio).toHaveBeenCalledOnce();
  });

  it('con soporte, el cambio pasa por el fundido', () => {
    const api = conSoporte();
    const cambio = vi.fn();
    transicion(cambio);
    expect(api).toHaveBeenCalledOnce();
    expect(cambio).toHaveBeenCalledOnce();
  });

  it('si se pide menos movimiento, no hay fundido', () => {
    const api = conSoporte();
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    const cambio = vi.fn();
    transicion(cambio);
    expect(api).not.toHaveBeenCalled();
    expect(cambio).toHaveBeenCalledOnce();
  });
});
