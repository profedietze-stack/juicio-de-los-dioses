import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

// ?raw pasa por el procesador de CSS de vitest y vuelve vacio: se lee el archivo tal cual
const css = readFileSync(resolve(process.cwd(), 'src/index.css'), 'utf8');

// Legibilidad en celular: el texto que el alumno LEE (no las etiquetas) no baja de 14 px,
// y el color «apagado» —que usan el pie, el HUD y los metadatos— llega a 4,5:1 (WCAG AA).

const variable = (nombre: string) => {
  const m = css.match(new RegExp(`--${nombre}:\\s*(#[0-9a-fA-F]{6})`));
  if (!m) throw new Error(`no encuentro --${nombre} en index.css`);
  return m[1];
};
const luz = (hex: string) => {
  const c = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(x => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
const contraste = (a: string, b: string) => {
  const [x, y] = [luz(a), luz(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};

describe('color apagado', () => {
  it('--muted contrasta 4,5:1 con el fondo del juego', () => {
    expect(contraste(variable('muted'), variable('bg'))).toBeGreaterThanOrEqual(4.5);
  });
  it('--muted contrasta 4,5:1 con las tarjetas (superficie #121223)', () => {
    expect(contraste(variable('muted'), '#121223')).toBeGreaterThanOrEqual(4.5);
  });
});

describe('texto de lectura', () => {
  const lectura = ['.afin-resumen', '.triad-body', '.triad-authors', '.fb-argument', '.fb-tension',
    '.engagement-disclaimer', '.engagement-grupo ul', '.engagement-deliberated-item-title', '#tip-def'];
  for (const sel of lectura) {
    it(`${sel} se lee a 14 px o más`, () => {
      const esc = sel.replace(/[.#[\]]/g, '\\$&');
      const regla = css.match(new RegExp(`(?:^|\\})\\s*${esc}\\s*\\{([^}]*)\\}`, 'm'));
      expect(regla, `regla de ${sel}`).not.toBeNull();
      const f = regla![1].match(/font-size:\s*([\d.]+)rem/);
      expect(f, `font-size de ${sel}`).not.toBeNull();
      expect(parseFloat(f![1]) * 16).toBeGreaterThanOrEqual(14);
    });
  }
});
