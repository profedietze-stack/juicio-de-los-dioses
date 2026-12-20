// Huella del contenido que el service worker maneja: su propio codigo (sin la
// linea del nombre de cache) y los archivos fijos que precachea. La usan el test
// y el sellador, para que cambiar algo sin subir la version de cache no pase.
import { createHash } from 'node:crypto';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

export function leerSw(raiz) {
  const sw = readFileSync(join(raiz, 'public', 'sw.js'), 'utf8').replace(/\r\n/g, '\n');
  const nombre = /const CACHE_NAME = '([^']+)'/.exec(sw)?.[1];
  const fijos = [...sw.matchAll(/\$\{BASE\}([^`]+)`/g)].map(m => m[1]);
  return { sw, nombre, fijos };
}

export function huella(raiz) {
  const { sw, fijos } = leerSw(raiz);
  const h = createHash('sha256');
  h.update(sw.replace(/const CACHE_NAME = '[^']+'/, 'const CACHE_NAME = ""'));
  for (const f of [...fijos].sort()) {
    const ruta = join(raiz, 'public', f);
    h.update(f);
    if (!existsSync(ruta)) continue;
    // En los de texto se ignora el fin de linea: Windows los tiene con CRLF y el CI (Linux) con LF, y el sello
    // hecho en una maquina no coincidia en la otra. Los binarios van tal cual.
    const contenido = readFileSync(ruta);
    h.update(/\.(json|svg|js|css|html|txt)$/.test(f) ? contenido.toString('utf8').replace(/\r\n/g, '\n') : contenido);
  }
  return h.digest('hex');
}
