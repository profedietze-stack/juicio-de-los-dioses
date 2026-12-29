// Genera los PNG del icono a partir de public/favicon.svg (dibujado con trazos, sin depender de ninguna fuente):
//   node scripts/generar-iconos.mjs        (necesita Playwright con Chromium)
// iOS ignora los iconos SVG y Android pide PNG de 192 y 512 (mas una version «maskable» sin esquinas).
import { chromium } from '@playwright/test';
import { readFileSync, mkdirSync } from 'node:fs';

const svg = readFileSync('public/favicon.svg', 'utf8');
const balanza = /<g id="balanza"[\s\S]*<\/g>/.exec(svg)[0];
const FONDO = '#07070f';

// «any»: cuadrado redondeado con esquinas transparentes (es el propio favicon.svg).
const cualquiera = svg;
// Para iOS y para «maskable» el sistema recorta la forma: fondo a sangre y la balanza dentro de la zona segura (80 % central).
const aSangre = (escala) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" fill="${FONDO}"/><g transform="translate(256 256) scale(${escala}) translate(-256 -256)">${balanza}</g></svg>`;

const salidas = [
  ['public/icons/icon-192.png', 192, cualquiera],
  ['public/icons/icon-512.png', 512, cualquiera],
  ['public/icons/icon-maskable-512.png', 512, aSangre(0.88)],
  ['public/icons/apple-touch-icon-180.png', 180, aSangre(0.9)],
];

mkdirSync('public/icons', { recursive: true });
const b = await chromium.launch();
for (const [ruta, px, contenido] of salidas) {
  const p = await b.newPage({ viewport: { width: px, height: px } });
  await p.setContent(`<style>html,body{margin:0;background:transparent}svg{display:block;width:${px}px;height:${px}px}</style>${contenido}`);
  await p.screenshot({ path: ruta, omitBackground: true });
  await p.close();
  console.log('escrito', ruta);
}
await b.close();
