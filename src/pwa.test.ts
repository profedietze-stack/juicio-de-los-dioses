import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

// iOS ignora los iconos SVG y Android pide PNG de 192 y 512: sin ellos «Agregar a inicio» muestra un icono generico.
// og:image tiene que ser absoluta y no puede llevar pegada la ruta de un solo destino (en Vercel daba 404).

const raiz = process.cwd();
const manifest = JSON.parse(readFileSync(join(raiz, 'public/manifest.json'), 'utf8')) as { icons: { src: string; sizes: string; type: string; purpose?: string }[] };
const html = readFileSync(join(raiz, 'index.html'), 'utf8');

const medidaPng = (ruta: string) => {
  const b = readFileSync(ruta);
  expect(b.subarray(1, 4).toString()).toBe('PNG');
  return `${b.readUInt32BE(16)}x${b.readUInt32BE(20)}`;
};

describe('iconos de la app instalable', () => {
  it('el manifest declara PNG de 192 y 512, y uno maskable de 512', () => {
    const png = manifest.icons.filter(i => i.type === 'image/png');
    expect(png.some(i => i.sizes === '192x192' && (i.purpose ?? 'any') === 'any')).toBe(true);
    expect(png.some(i => i.sizes === '512x512' && (i.purpose ?? 'any') === 'any')).toBe(true);
    expect(png.some(i => i.sizes === '512x512' && i.purpose === 'maskable')).toBe(true);
  });

  it('cada icono PNG del manifest existe y mide lo que dice', () => {
    for (const i of manifest.icons.filter(x => x.type === 'image/png')) {
      const ruta = join(raiz, 'public', i.src);
      expect(existsSync(ruta), i.src).toBe(true);
      expect(medidaPng(ruta), i.src).toBe(i.sizes);
    }
  });

  it('apple-touch-icon es un PNG de 180x180 que existe', () => {
    const href = /rel="apple-touch-icon"[^>]*href="\/([^"]+)"/.exec(html)?.[1];
    expect(href, 'apple-touch-icon').toMatch(/\.png$/);
    expect(medidaPng(join(raiz, 'public', href!))).toBe('180x180');
  });

  it('og:image es una URL absoluta sin la ruta de un destino pegada', () => {
    const og = /property="og:image"\s+content="([^"]+)"/.exec(html)?.[1] ?? '';
    expect(og).toMatch(/^(https:\/\/|__SITIO__)/);
    expect(og).not.toContain('juicio-de-los-dioses/');
  });
});
