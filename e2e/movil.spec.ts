import { test, expect, type Page } from '@playwright/test';

// El celular es el soporte principal: alumnos de secundaria, Android de gama media/baja e iPhone.
// Este spec recorre el juego en seis tamanos, en vertical y en horizontal, y en cada pantalla mide
// (no mira a ojo): sin scroll horizontal, objetivos tactiles de al menos 44 px, modales dentro de la
// ventana. Corre en el proyecto `mobile` de playwright.config.ts.

const TAMANOS = [
  { n: '360x640', w: 360, h: 640 },
  { n: '360x800', w: 360, h: 800 },
  { n: '375x667', w: 375, h: 667 }, // iPhone SE
  { n: '390x844', w: 390, h: 844 },
  { n: '412x915', w: 412, h: 915 },
  { n: '768x1024', w: 768, h: 1024 }, // tablet
];

// Silenciado y con guardado limpio la primera vez que se abre la pestana: hay una persona delante.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    if (!sessionStorage.getItem('limpio')) {
      localStorage.clear();
      sessionStorage.setItem('limpio', '1');
      localStorage.setItem('audioMuted', 'true');
    }
  });
});

function vigilar(page: Page) {
  const errores: string[] = [];
  page.on('pageerror', e => errores.push(`pageerror: ${e.message}`));
  page.on('console', m => { if (m.type() === 'error') errores.push(`console: ${m.text()}`); });
  // ERR_ABORTED: el navegador cancela las imagenes de una pantalla cuando el alumno ya paso a la siguiente.
  page.on('requestfailed', r => { if (r.failure()?.errorText !== 'net::ERR_ABORTED') errores.push(`requestfailed: ${r.url()} ${r.failure()?.errorText}`); });
  return errores;
}

// Lo que se mide en cada pantalla. Devuelve una lista de problemas ya redactados.
// - Scroll horizontal: del documento y de #main (que tiene overflow-x:hidden y por eso oculta lo que se corta).
// - Objetivos tactiles: tamano real (con la zona extra de un ::after absoluto); los terminos subrayados del
//   glosario (.tip) viven dentro de una oracion y quedan fuera, como los enlaces en linea.
function medirPantalla() {
  const problemas: string[] = [];
  const W = window.innerWidth;
  if (document.documentElement.scrollWidth > W) problemas.push(`documento con scroll horizontal: ${document.documentElement.scrollWidth} > ${W}`);
  const main = document.getElementById('main');
  if (main && main.scrollWidth > main.clientWidth) {
    // se nombra al que se pasa: sin eso el aviso no dice donde arreglar
    const culpables = [...main.querySelectorAll('*')]
      .filter(e => !(e instanceof SVGElement) && e.getBoundingClientRect().width > 0 && e.getBoundingClientRect().right > main.clientWidth + 0.5)
      .slice(0, 3).map(e => `${e.tagName.toLowerCase()}.${String((e as HTMLElement).className).split(' ')[0]}`);
    problemas.push(`#main corta contenido a la derecha: ${main.scrollWidth} > ${main.clientWidth} (${culpables.join(', ')})`);
  }
  const visible = (el: Element) => {
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none' && +cs.opacity > 0.01;
  };
  const nombre = (el: Element) => {
    const t = (el.getAttribute('aria-label') || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 28);
    return `${el.tagName.toLowerCase()}.${String((el as HTMLElement).className).split(' ')[0]} «${t}»`;
  };
  const tocables = document.querySelectorAll('button, a[href], [role=button], input, select, textarea, summary, label');
  for (const el of tocables) {
    if (!visible(el) || el.closest('.tip, #tip-box')) continue;
    // un enlace dentro de una oracion es texto en linea: no se mide como boton
    if (getComputedStyle(el).display === 'inline') continue;
    if (el instanceof HTMLInputElement && el.closest('label') && el.type !== 'range' && el.type !== 'color') continue;
    if (el.tagName === 'LABEL' && !el.querySelector('input,select,textarea')) continue;
    // un elemento dentro de otro tocable cuenta una vez (el de afuera)
    if (el.parentElement?.closest('button, a[href], [role=button]')) continue;
    const r = el.getBoundingClientRect();
    let w = r.width, h = r.height;
    const despues = getComputedStyle(el, '::after');
    if (despues.content !== 'none' && despues.position === 'absolute') {
      w = Math.max(w, parseFloat(despues.width) || 0);
      h = Math.max(h, parseFloat(despues.height) || 0);
    }
    if (w < 43.5 || h < 43.5) problemas.push(`objetivo tactil chico ${Math.round(w)}x${Math.round(h)}: ${nombre(el)}`);
  }
  return problemas;
}

// Espera a que terminen las animaciones finitas (el fundido de cada pantalla dura 0,55 s): medir en pleno
// fundido da medidas de otra pantalla.
async function esperarQuieto(page: Page) {
  await page.evaluate(() => Promise.all(
    document.getAnimations()
      .filter(a => a.effect?.getComputedTiming().iterations !== Infinity)
      .map(a => a.finished.catch(() => undefined)),
  ));
}

async function revisar(page: Page, donde: string, fallos: string[]) {
  await esperarQuieto(page);
  const problemas = await page.evaluate(medirPantalla);
  // Cada problema se informa una vez, en la primera pantalla donde aparece (el pie y el Tribunal se repiten en todas).
  for (const p of problemas) if (!fallos.some(f => f.endsWith(p))) fallos.push(`[${donde}] ${p}`);
}

// Un modal es position:fixed: tiene que caer entero en la ventana, abrirse mostrando su principio
// y no dejar scrollear la pantalla de atras.
async function revisarModal(page: Page, sel: string, donde: string, fallos: string[]) {
  const r = await page.evaluate((s) => {
    const m = document.querySelector(s) as HTMLElement | null;
    if (!m) return { falta: true };
    const caja = m.getBoundingClientRect();
    const panel = (m.firstElementChild as HTMLElement) ?? m;
    const pr = panel.getBoundingClientRect();
    const titulo = m.querySelector('[class*="title"]')?.getBoundingClientRect();
    return {
      falta: false, top: caja.top, bottom: caja.bottom, alto: window.innerHeight,
      scrollDelPanel: Math.round(Math.max(panel.scrollTop, m.scrollTop)),
      tituloTop: titulo ? Math.round(titulo.top) : null, tituloBottom: titulo ? Math.round(titulo.bottom) : null,
      panelTop: Math.round(pr.top), alto2: window.innerHeight,
    };
  }, sel);
  if (r.falta) { fallos.push(`[${donde}] el modal ${sel} no esta`); return; }
  if (r.top! < -1 || r.bottom! > r.alto! + 1) fallos.push(`[${donde}] modal fuera de la ventana: ${r.top}..${r.bottom} de ${r.alto}`);
  if (r.scrollDelPanel! > 0) fallos.push(`[${donde}] el modal se abre scrolleado ${r.scrollDelPanel}px (cortado arriba)`);
  if (r.tituloTop !== null && r.tituloTop! < 0) fallos.push(`[${donde}] el titulo del modal queda fuera de la ventana (top ${r.tituloTop})`);
}

async function elegirAteneo(page: Page) {
  for (const id of ['Immanuel Kant', 'John Stuart Mill', 'Friedrich Nietzsche']) await page.getByText(id).tap();
}

// Se toca la esquina de la tarjeta: un termino subrayado del glosario en el centro abriria su definicion
// en vez de elegir la opcion.
async function elegir(page: Page, i = 0) {
  await page.locator('.option-card').nth(i).tap({ position: { x: 6, y: 6 } });
}
async function decidir(page: Page, i = 0) {
  await elegir(page, i);
  await page.locator('.fb-continue').tap();
  // con el fundido el cambio se aplica un cuadro despues: esperar antes de tocar el guardado
  await expect(page.locator('.fb-continue')).toHaveCount(0);
}

// Deja el guardado a un dilema de terminar: se juega uno de verdad (para que el guardado tenga la forma real)
// y se completa el resto copiando esa decision. Es lo unico que evita jugar quince dilemas en cada tamano.
async function casiTerminada(page: Page) {
  await decidir(page, 0);
  await decidir(page, 1);
  await page.evaluate(() => {
    const g = JSON.parse(localStorage.getItem('gameInProgress') || 'null');
    const d = g.data; const n = d.eventIds.length;
    while (d.decisions.length < n - 1) {
      d.decisions.push(d.decisions[0]); d.decisionTimes.push(5);
      d.ateneoConsultCounts.push(0); d.ateneoLeidos.push([]);
    }
    d.current = n - 1;
    localStorage.setItem('gameInProgress', JSON.stringify(g));
  });
  await page.reload();
  await page.getByRole('button', { name: 'Continuar' }).tap();
  await page.getByRole('button', { name: 'Continuar Partida' }).tap();
  await expect(page.locator('.hud-prog')).toContainText('15 / 15');
}

for (const t of TAMANOS) {
  for (const horizontal of [false, true]) {
    const w = horizontal ? t.h : t.w, h = horizontal ? t.w : t.h;
    test.describe(`${t.n} ${horizontal ? 'horizontal' : 'vertical'}`, () => {
      test.use({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });

      test('recorrido completo: sin scroll horizontal, objetivos de 44 px y modales dentro de la ventana', async ({ page }) => {
        test.setTimeout(120_000);
        const errores = vigilar(page);
        const fallos: string[] = [];

        await page.goto('/');
        await expect(page.locator('.splash-continue')).toBeVisible();
        await revisar(page, 'splash', fallos);
        await page.locator('.splash-continue').tap();

        await expect(page.locator('#screen-menu')).toBeVisible();
        await revisar(page, 'menu', fallos);
        await page.getByRole('button', { name: 'Partida Corta' }).tap();

        await expect(page.locator('#screen-intro')).toBeVisible();
        await revisar(page, 'intro', fallos);
        await page.getByRole('button', { name: 'Comenzar el Juicio' }).tap();

        await expect(page.locator('#screen-ateneo')).toBeVisible();
        await elegirAteneo(page);
        await revisar(page, 'seleccion del Ateneo', fallos);
        await page.getByRole('button', { name: 'Comenzar el Juicio' }).tap();

        await expect(page.locator('#screen-event')).toBeVisible();
        await expect(page.locator('.tr-court')).toBeVisible();
        await revisar(page, 'dilema 1 (Tribunal abierto)', fallos);

        await elegir(page, 0);
        await expect(page.locator('.fb-continue')).toBeVisible();
        await revisar(page, 'feedback', fallos);
        await page.locator('.fb-continue').tap();

        await expect(page.locator('.hud-prog')).toContainText('2 / 15');
        await revisar(page, 'dilema 2 (Tribunal plegado)', fallos);

        // Ateneo, con la pantalla scrolleada hasta abajo
        await page.evaluate(() => { const m = document.getElementById('main')!; m.scrollTop = m.scrollHeight; });
        await page.locator('.ateneo-open-btn').tap();
        await expect(page.locator('#ateneo-modal')).toBeVisible();
        await revisarModal(page, '#ateneo-modal', 'modal del Ateneo', fallos);
        await revisar(page, 'modal del Ateneo', fallos);
        await page.locator('#ateneo-modal').getByRole('button', { name: 'Cerrar' }).tap();
        await expect(page.locator('#ateneo-modal')).toHaveCount(0);

        // Opciones
        await page.getByRole('button', { name: 'Opciones' }).tap();
        await expect(page.locator('#options-modal')).toBeVisible();
        await revisarModal(page, '#options-modal', 'modal de Opciones', fallos);
        await revisar(page, 'modal de Opciones', fallos);
        await page.locator('#options-modal').getByText('Cerrar').tap();

        // Resultado, Repaso, Logros, Guia
        await casiTerminada(page);
        await decidir(page, 0);
        await expect(page.locator('#screen-result')).toBeVisible();
        await revisar(page, 'resultado', fallos);
        await page.getByRole('button', { name: 'Guardar Informe' }).tap();
        await page.getByRole('button', { name: 'Modo Repaso' }).tap();
        await expect(page.locator('#screen-review')).toBeVisible();
        await revisar(page, 'repaso', fallos);
        await page.getByRole('button', { name: '☰ Menú' }).tap();

        await page.getByRole('button', { name: 'Galería de Logros' }).tap();
        await expect(page.locator('#screen-achievements')).toBeVisible();
        await revisar(page, 'logros', fallos);
        const informe = page.locator('.saved-result-card').first();
        if (await informe.count()) {
          await informe.scrollIntoViewIfNeeded();
          await informe.tap();
          await expect(page.locator('#saved-modal')).toBeVisible();
          await revisarModal(page, '#saved-modal', 'detalle del informe', fallos);
          await revisar(page, 'detalle del informe', fallos);
          await page.locator('.saved-modal-close').first().tap();
        }
        await page.getByRole('button', { name: '☰ Menú' }).tap();

        await page.getByRole('button', { name: 'Guía Pedagógica' }).tap();
        await expect(page.locator('#screen-info')).toBeVisible();
        const pestanas = page.locator('#screen-info .tab-btn');
        for (let i = 0; i < await pestanas.count(); i++) {
          await pestanas.nth(i).tap();
          await revisar(page, `guia, pestana ${i + 1}`, fallos);
        }

        expect(fallos).toEqual([]);
        expect(errores).toEqual([]);
      });
    });
  }
}

// ── Casos que no dependen del tamano de la lista ─────────────────────────────────────────────────

async function empezarPartidaCorta(page: Page) {
  await page.goto('/');
  await page.locator('.splash-continue').tap();
  await page.getByRole('button', { name: 'Partida Corta' }).tap();
  await page.getByRole('button', { name: 'Comenzar el Juicio' }).tap();
  await elegirAteneo(page);
  await page.getByRole('button', { name: 'Comenzar el Juicio' }).tap();
  await expect(page.locator('#screen-event')).toBeVisible();
}

test.describe('pantallas chicas y texto grande', () => {
  // 320 px: iPhone SE de primera generacion y telefonos Android con «tamano de pantalla» grande.
  // El 150 % es el tamano de texto del sistema (Accesibilidad) que usa mucha gente.
  const casos = [
    { nombre: '320x568 con texto normal', w: 320, h: 568, escala: '100%' },
    { nombre: '360x640 con texto al 130 %', w: 360, h: 640, escala: '130%' },
    { nombre: '360x640 con texto al 150 %', w: 360, h: 640, escala: '150%' },
  ];
  for (const c of casos) {
    test(`${c.nombre}: el Tribunal y el resultado entran en la pantalla`, async ({ page }) => {
      test.setTimeout(90_000);
      await page.setViewportSize({ width: c.w, height: c.h });
      await page.addInitScript(esc => {
        const poner = () => { document.documentElement.style.setProperty('font-size', esc, 'important'); };
        poner(); document.addEventListener('DOMContentLoaded', poner);
      }, c.escala);
      const fallos: string[] = [];
      await empezarPartidaCorta(page);
      await esperarQuieto(page);
      // el Tribunal abierto es lo que se cortaba: la tercera balanza (Corazon / Razon) quedaba fuera
      await revisarTribunal(page, 'dilema 1', fallos);
      await page.evaluate(medirPantalla).then(p => p.filter(x => x.startsWith('#main') || x.startsWith('documento')).forEach(x => fallos.push(`[dilema 1] ${x}`)));
      await casiTerminada(page);
      await decidir(page, 0);
      await expect(page.locator('#screen-result')).toBeVisible();
      await esperarQuieto(page);
      await revisarTribunal(page, 'resultado', fallos);
      await page.evaluate(medirPantalla).then(p => p.filter(x => x.startsWith('#main') || x.startsWith('documento')).forEach(x => fallos.push(`[resultado] ${x}`)));
      await page.getByRole('button', { name: 'Menú Principal' }).tap();
      await page.getByRole('button', { name: 'Galería de Logros' }).tap();
      await expect(page.locator('#screen-achievements')).toBeVisible();
      await esperarQuieto(page);
      await page.evaluate(medirPantalla).then(p => p.filter(x => x.startsWith('#main') || x.startsWith('documento')).forEach(x => fallos.push(`[logros] ${x}`)));
      expect(fallos).toEqual([]);
    });
  }
});

// Cada tarjeta del Tribunal tiene que caer entera dentro de la ventana.
async function revisarTribunal(page: Page, donde: string, fallos: string[]) {
  const cajas = await page.evaluate(() => [...document.querySelectorAll('.tr-card')].map(e => {
    const r = e.getBoundingClientRect();
    return { t: (e.textContent || '').trim().slice(0, 12), izq: Math.round(r.left), der: Math.round(r.right), W: window.innerWidth };
  }));
  if (cajas.length === 0) fallos.push(`[${donde}] no hay Tribunal para medir`);
  for (const c of cajas) if (c.izq < 0 || c.der > c.W) fallos.push(`[${donde}] tarjeta del Tribunal «${c.t}» fuera de la ventana: ${c.izq}..${c.der} de ${c.W}`);
}

// El notch y la barra de gestos: con viewport-fit=cover el contenido llega hasta el borde fisico.
// Chromium puede simular las areas seguras (CDP), asi que se mide con las de un iPhone con notch.
test.describe('areas seguras (notch y barra de gestos)', () => {
  const casos = [
    { nombre: 'vertical (iPhone con notch)', w: 390, h: 844, insets: { top: 47, bottom: 34, left: 0, right: 0 } },
    { nombre: 'horizontal (notch a un costado)', w: 844, h: 390, insets: { top: 0, bottom: 21, left: 47, right: 47 } },
  ];
  for (const c of casos) {
    test(`${c.nombre}: nada importante queda debajo del notch ni de los costados`, async ({ page }) => {
      await page.setViewportSize({ width: c.w, height: c.h });
      const cdp = await page.context().newCDPSession(page);
      await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: c.insets });
      const fallos: string[] = [];
      const medir = async (donde: string) => {
        await esperarQuieto(page);
        // desde el principio de la pantalla: lo que quedo arriba por haber desplazado no cuenta
        await page.evaluate(() => { document.querySelectorAll('#app, #app *').forEach(e => { if (e.scrollTop) e.scrollTop = 0; }); });
        const m = await page.evaluate(() => {
          // se mira cada elemento que muestra algo propio (texto, boton, imagen): arriba, a la izquierda y a la derecha
          const base = document.getElementById('app') ?? document.body;
          const hojas = [...base.querySelectorAll('button, img, h1, h2, h3, p, span, div')].filter(e => {
            const r = e.getBoundingClientRect(); const cs = getComputedStyle(e);
            if (r.width < 2 || r.height < 2 || cs.visibility === 'hidden' || cs.display === 'none') return false;
            if (e.closest('.menu-screen') && e.className === 'menu-screen') return false;
            const propio = (e.tagName === 'IMG') || [...e.childNodes].some(n => n.nodeType === 3 && (n.textContent || '').trim().length > 1);
            return propio || e.tagName === 'BUTTON';
          });
          const rs = hojas.map(e => e.getBoundingClientRect()).filter(r => r.top < innerHeight && r.bottom > 0);
          return { izq: Math.round(Math.min(...rs.map(r => r.left))), der: Math.round(Math.max(...rs.map(r => r.right))), arriba: Math.round(Math.min(...rs.map(r => r.top))), W: innerWidth };
        });
        if (m.izq < c.insets.left - 0.5) fallos.push(`[${donde}] contenido a ${m.izq} px del borde izquierdo (area segura ${c.insets.left})`);
        if (m.der > m.W - c.insets.right + 0.5) fallos.push(`[${donde}] contenido llega a ${m.der} de ${m.W} (area segura derecha ${c.insets.right})`);
        if (m.arriba < c.insets.top - 0.5) fallos.push(`[${donde}] contenido a ${m.arriba} px del borde de arriba (area segura ${c.insets.top})`);
      };
      await page.goto('/');
      await expect(page.locator('.splash-continue')).toBeVisible();
      await medir('splash');
      await page.locator('.splash-continue').tap();
      await expect(page.locator('#screen-menu')).toBeVisible();
      await medir('menu');
      await page.getByRole('button', { name: 'Partida Corta' }).tap();
      await page.getByRole('button', { name: 'Comenzar el Juicio' }).tap();
      await elegirAteneo(page);
      await medir('seleccion del Ateneo');
      await page.getByRole('button', { name: 'Comenzar el Juicio' }).tap();
      await expect(page.locator('#screen-event')).toBeVisible();
      await medir('dilema 1');
      // el pie: el boton mas bajo no puede pasar de la barra de gestos
      const pie = await page.evaluate(() => { const bs = [...document.querySelectorAll('#footer button')].map(b => b.getBoundingClientRect().bottom); return { abajo: Math.round(Math.max(...bs)), H: innerHeight }; });
      if (pie.abajo > pie.H - c.insets.bottom + 0.5) fallos.push(`[pie] los botones llegan a ${pie.abajo} de ${pie.H} (barra de gestos ${c.insets.bottom})`);
      expect(fallos).toEqual([]);
    });
  }
});

// prefers-reduced-motion: quien lo activa no quiere pulsos ni destellos infinitos.
test.describe('movimiento reducido', () => {
  test('ninguna animacion infinita corre con prefers-reduced-motion', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const infinitas = () => page.evaluate(() => document.getAnimations()
      .filter(a => a.playState === 'running' && a.effect?.getComputedTiming().iterations === Infinity)
      .map(a => `${(a.effect as KeyframeEffect).target?.className || (a.effect as KeyframeEffect).target?.tagName}:${(a as CSSAnimation).animationName}`));
    await page.goto('/');
    await expect(page.locator('.splash-continue')).toBeVisible();
    expect(await infinitas(), 'splash').toEqual([]);
    await page.locator('.splash-continue').tap();
    await expect(page.locator('#screen-menu')).toBeVisible();
    await page.waitForTimeout(300);
    expect(await infinitas(), 'menu').toEqual([]);
    await page.getByRole('button', { name: 'Partida Corta' }).tap();
    await page.getByRole('button', { name: 'Comenzar el Juicio' }).tap();
    await elegirAteneo(page);
    await page.getByRole('button', { name: 'Comenzar el Juicio' }).tap();
    await expect(page.locator('#screen-event')).toBeVisible();
    await page.waitForTimeout(500);
    expect(await infinitas(), 'dilema').toEqual([]);
  });
});

// Silenciado es silenciado: en el aula nadie quiere que el celular suene, y en datos moviles
// tampoco se quiere bajar 6 MB de musica que no se va a escuchar.
test.describe('audio silenciado', () => {
  test('con el sonido apagado no se reproduce ni se descarga ningun audio', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.addInitScript(() => {
      (window as unknown as { __play: number }).__play = 0;
      const orig = HTMLMediaElement.prototype.play;
      HTMLMediaElement.prototype.play = function (...a) { (window as unknown as { __play: number }).__play++; return orig.apply(this, a); };
    });
    const audios: string[] = [];
    page.on('request', r => { if (/\.(mp3|ogg|wav|m4a)(\?|$)/i.test(r.url())) audios.push(r.url()); });
    await empezarPartidaCorta(page);
    await page.waitForTimeout(1500);
    expect(await page.evaluate(() => (window as unknown as { __play: number }).__play), 'llamadas a play()').toBe(0);
    expect(audios, 'archivos de audio pedidos').toEqual([]);
  });
});

// Celular acostado: el alto es lo que falta. HUD en una fila con simbolos y los botones del pie en una columna
// al costado, para que el dilema entre en la primera vista.
test.describe('celular acostado', () => {
  for (const [w, h] of [[568, 320], [640, 360], [844, 390]]) {
    test(`${w}x${h}: HUD de una fila y pie en columna a la derecha`, async ({ page }) => {
      await page.setViewportSize({ width: w, height: h });
      await empezarPartidaCorta(page);
      await decidir(page, 0);
      await expect(page.locator('.hud-prog')).toContainText('2 / 15');
      await esperarQuieto(page);
      const m = await page.evaluate(() => {
        const r = (s: string) => document.querySelector(s)!.getBoundingClientRect();
        const botones = [...document.querySelectorAll('#footer button')].map(b => b.getBoundingClientRect());
        const main = document.getElementById('main')!;
        return {
          hud: Math.round(r('.hud-top-sticky').height),
          pie: { izq: Math.round(r('#footer').left), ancho: Math.round(r('#footer').width), alto: Math.round(r('#footer').height) },
          botonesDentro: botones.every(b => b.top >= 0 && b.bottom <= innerHeight && b.right <= innerWidth && b.width >= 43.5 && b.height >= 43.5),
          mainAlto: main.clientHeight, W: innerWidth, H: innerHeight,
          desborde: main.scrollWidth - main.clientWidth,
        };
      });
      expect(m.hud, 'alto del HUD').toBeLessThanOrEqual(64);
      expect(m.pie.ancho, 'ancho del pie').toBeLessThanOrEqual(70);
      expect(m.pie.izq + m.pie.ancho).toBeGreaterThanOrEqual(m.W - 1);
      expect(m.mainAlto, 'alto para el juego').toBeGreaterThanOrEqual(m.H - 1);
      expect(m.botonesDentro, 'los cuatro botones del pie, enteros y de 44 px').toBe(true);
      expect(m.desborde, 'desborde horizontal').toBeLessThanOrEqual(0);
      await expect(page.getByRole('button', { name: '☰ Salir' })).toBeVisible();
      await expect(page.getByRole('button', { name: '☰ Menú' })).toBeVisible();
      await expect(page.getByRole('button', { name: '⚙ Opciones' })).toBeVisible();
    });
  }
});
