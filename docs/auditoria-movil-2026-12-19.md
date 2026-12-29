# Auditoría para celular — 19 de diciembre de 2026

Rama `auditoria-movil` (sale de `master` @ 48bcd05, **sin push, sin merge**). Se jugó el recorrido completo con Playwright
(Chromium con tacto + WebKit 26.5 del propio Playwright), sonido silenciado, sobre los dos builds de producción
(GitHub Pages `/juicio-de-los-dioses/` y Vercel `/`) y sobre el servidor de desarrollo.

Capturas y datos crudos: `auditoria-capturas/` (carpeta ignorada por git, ~600 archivos; `datos/*.json` trae las
mediciones por tamaño). Las capturas «después» están en `auditoria-capturas/final/`.

## Cómo se midió

- Tamaños: 360×640, 360×800, 375×667, 390×844, 412×915, 768×1024, cada uno vertical y horizontal; además 320×568 (iPhone SE 1.ª gen.)
  y texto del sistema al 130 % y 150 %.
- Recorrido: splash → menú → Partida Corta → intro → selección del Ateneo → dilemas → feedback → resultado → Repaso → Logros →
  informe guardado → Guía; modales abiertos con la pantalla desplazada.
- En cada pantalla: scroll horizontal (de `documentElement` **y de `#main`**, que tiene `overflow-x:hidden` y esconde el recorte),
  objetivos táctiles, modales dentro de la ventana, errores de consola.
- Áreas seguras con el override de CDP `Emulation.setSafeAreaInsetsOverride` (notch de 47 px arriba, barra de gestos de 34 px, notch lateral de 47 px).
- Rendimiento con CPU ×4/×6 y red «4G lenta» (4 Mbps/60 ms) y «3G» (1,6 Mbps/150 ms).

## Hallazgos

Gravedad: **A** = impide jugar o rompe el contenido · **M** = se nota y molesta · **B** = menor.

### Arreglados (cada uno con test que falla con el código viejo)

| # | Gr. | Pantalla / dispositivo | Hallazgo | Evidencia medida | Commit |
|---|---|---|---|---|---|
| 1 | M | Modales (Ateneo, Opciones, Confirmar) · todos | El modal abría **desplazado hacia abajo**: el foco iba al botón «Cerrar», que está al final, y el navegador lo traía a la vista. | 360×640: scrollTop 244/805, título a −179 px; iPhone SE (WebKit): 411/909, título a −350 px | 89e357b |
| 2 | M | Juez Estricto · todos | **El reloj seguía corriendo con la app en segundo plano** (mirar WhatsApp 10 s costaba 10 s del dilema). | 20 s → 9 s tras 9 s en segundo plano | 89e357b |
| 3 | M | Pie, Tribunal, Guía, Opciones, Logros · todos | **Objetivos táctiles por debajo de 44 px.** | Botones del pie 34×34 (411 apariciones en la matriz), «i» del Tribunal 22 px, pestañas de la Guía 32 px, `.btn` 29 px, sliders 16 px, selectores de color 38 px, filas de sonido 18 px. Con el CSS viejo el proyecto `mobile` falla 12/12. | 653da3c |
| 4 | **A** | **Menú, celular acostado** · 844×390 | El menú era más alto que la ventana y, con `overflow:hidden` y la pantalla encogida, **el emblema, el título y los botones quedaban cortados sin forma de llegar** (no se puede desplazar con el dedo una región `overflow:hidden`). | emblema a −125 px, título a −50 px, botones hasta 369 px en una ventana de 302; después: emblema a 19 px y `#main` desplaza (scrollHeight 591 / 323) | f8f47df |
| 5 | M | Resultado · 320 px y texto grande | **La 3.ª balanza del Tribunal (Corazón/Razón) quedaba fuera de la pantalla**: `repeat(3,1fr)` no encoge debajo del contenido. | `#main` 351/320 px en iPhone SE; la tarjeta llegaba a 351 de 320 | f8f47df |
| 6 | M | Todas · iPhone con notch | El HUD «☰ Salir» quedaba **debajo de la barra de estado/notch** y en horizontal el texto debajo del notch (`viewport-fit=cover` sin respetar `env(safe-area-*)`). | HUD a 7 px del borde con 47 px de área segura; texto a 16–19 px con 47 px de notch lateral | f8f47df |
| 7 | M | Todas | **Contraste del color apagado** (`--muted`, usado en pie, HUD, etiquetas, metadatos): 3,8:1 (< AA 4,5). | 3,81:1 sobre el fondo y 3,51:1 sobre las tarjetas → 5,12:1 y 4,71:1 (`#8f7f5c`, mismo matiz) | f8f47df |
| 8 | M | Dilema, feedback, Info, Guía, tooltip | Texto de lectura de **12–13,8 px** (`.fb-tension`, `.triad-body`, `.triad-authors`, avisos del compromiso, `#tip-def`, `#r-ach-body`). | 10 reglas subidas a ≥ 14 px; test sobre `index.css` | f8f47df |
| 9 | B | Menú, splash · con «reducir movimiento» | El emblema y «cargando…» seguían pulsando para siempre. | 3 animaciones infinitas con `prefers-reduced-motion`; 0 después | f8f47df |
| 10 | M | Autoguardado · modo privado / almacenamiento lleno | **Decía «Partida guardada» sin haber guardado nada.** | `setItem` lanzando → el aviso salía igual; ahora `autosave` devuelve si escribió | 933af0c |
| 11 | B | Opciones · guardado editado | `uiPrefs` con `bg:'rojo'` o `text:'#zzz'` se aplicaba tal cual como variable CSS → pantalla ilegible. | 2 tests rojos con el código viejo | 933af0c |

### Verificado sin hallazgo

- Sin scroll horizontal ni desbordes a ≥ 360 px en los 12 tamaño/orientación, ni a 320 px después del arreglo 5; sin errores de consola (sólo «Service Worker registration blocked by Playwright», artefacto del arnés).
- Guardados corruptos (tipos cambiados en `gameInProgress`, `gameHistory`, `unlockedAchievements`, volumen; `null`): ninguno rompe el arranque.
- Cerrar y reabrir la pestaña a mitad de partida retoma en el dilema correcto; rotar a mitad de dilema conserva el dilema y no desborda; reducir la altura (barra de URL) deja «Continuar» alcanzable (el pie es fijo).
- **Sin conexión**: tras dos visitas la partida corta arranca con el servidor caído, en **los dos destinos** (GitHub Pages y Vercel). La prueba `npm run test:offline` ahora corre en ambos.
- **Audio silenciado**: con `audioMuted=true` hay 0 llamadas a `play()` y 0 archivos de audio pedidos (el test falla con el sonido encendido: comprobado).
- Vercel (raíz `/`): recorrido 390×844 vertical y horizontal, 320×568, áreas seguras, movimiento reducido y audio pasan sobre el build de producción.
- Manifest instalable: `Page.getInstallabilityErrors` = `[]` en los dos builds.

### Rendimiento (Chromium, 375×667, build de GitHub Pages, carga en frío)

| Condición | Splash listo | FCP | Primer dilema jugable | Tareas largas | fps |
|---|---|---|---|---|---|
| sin estrangular | 0,55–0,6 s | ~0,4 s | 3,8–4,1 s (incluye los toques del guion) | 2–3 (máx. ~170 ms: parseo del bundle) | 60 |
| CPU ×4 + 4G lenta | 1,6–1,8 s | ~1,0–1,1 s | 6,5–6,9 s | 17–18 (máx. 368–402 ms) | ~54 |
| CPU ×6 + 3G | 3,1–3,2 s | 1,9–2,4 s | 9–11,9 s | 18–22 (máx. ~600 ms) | 49–54 |

- Peso: 1444 KB en 27 pedidos hasta el primer dilema (JS 204 kB gzip; fondos 127 + 282 kB). Bundle ~660 kB / ~208 kB gzip, sin code-splitting (la auditoría anterior decidió no partirlo).
- Memoria a lo largo de 39 dilemas: heap 3,6 → 4,2 MB (estable); nodos DOM 476 → 1823 y listeners 224 → 381 (crecimiento pequeño, no es una fuga que afecte).
- Banner de cada dilema (canvas → dataURL): 22 ms en 1×, 92 ms en 6×.
- Con el sonido encendido el comportamiento es el mismo; **la música no se pausa con la app en segundo plano** (por lectura del código, sin oírlo en un dispositivo; ver propuestas) y la primera pista pesa 6,2 MB.

## Decididas y hechas después del primer informe

| Pedido | Qué se hizo | Commit |
|---|---|---|
| Botón «Atrás» de Android | Durante un dilema abre un cartel con «Salir de la partida», «Salir del juego» y «Seguir jugando»; otro Atrás lo cierra y el reloj del Juez Estricto espera. | 9958dff, b7de227 |
| Pantalla acostada (opciones A+B) | HUD en una fila con símbolos (110 px → ≤ 64) y el pie en una columna a la derecha. | 4a8806a |
| Glosario dentro de una opción (opción 1) | Un toque elige la opción; mantener apretado (450 ms) abre la definición. En enunciado y cita sigue con un toque. | 7ea39cc |
| Íconos PNG | 192, 512, maskable y apple-touch 180; `og:image` absoluta por destino; service worker v5. | 80cc8ab |

Al agregar el botón Atrás metí un error que la corrida completa de e2e detectó (recargar a mitad de partida volvía a cargar la página al llegar al menú); quedó arreglado con su test (b7de227). Última corrida: 47 e2e en verde y 348 tests de vitest.

## Propuestas que siguen esperando tu decisión

1. **Etiquetas chicas** (HUD, chips, rótulos de 7,7–11 px). Sólo se subió el texto de lectura; un piso de ~11–12 px cambia la densidad visual.
2. **Aviso de que existe «mantener apretado»**: hoy nada se lo dice al alumno. Podría ser una línea en la Guía o bajo las opciones la primera vez.
3. **Música en segundo plano**: pausarla con `visibilitychange` (por lectura del código, hoy sigue en una pestaña oculta) y no precargar los 6,2 MB de la pista del menú en datos móviles.
4. **Aviso cuando NO se pudo guardar**: hoy simplemente no aparece «Partida guardada».
5. **Dos pestañas abiertas**: gana la última en escribir y el progreso puede retroceder.
6. **`:hover` fuera de `@media (hover:hover)`**: en iOS real puede quedar pegado; no comprobado.
7. **Textos del cartel de «Atrás»** (los escribí yo): «¿Querés salir?», «Tu partida queda guardada en el último dilema que empezaste.», «Todavía no hay nada guardado: si salís ahora, empezás de nuevo.», «Un toque más».

## No se pudo verificar

- **Ningún dispositivo físico**: no se probó iPhone ni Android reales. WebKit 26.5 de Playwright **no es Safari**: comparte motor, no la barra de URL dinámica, el teclado, la memoria ni el compositor de iOS.
- La barra de URL que sube y baja (`100vh` vs `dvh`) se simuló cambiando el alto; el comportamiento real del gesto no.
- Notch y barra de gestos: simulados con `setSafeAreaInsetsOverride`, no con hardware.
- **Instalación como app** (WebAPK en Android, «Agregar a inicio» en iOS) y cómo se ven los íconos: sólo se comprobó que Chromium no reporta errores de instalabilidad.
- **Service worker en iOS** y su política de borrado de caché tras días sin uso; el Browser pane de Claude ni siquiera registra service workers, por eso se usó Chromium de Playwright.
- Audio real en segundo plano / bloqueo de pantalla / política de autoplay de iOS: sólo se verificó que, silenciado, no se pide ni se reproduce nada.
- CPU y red estranguladas son una **aproximación en Chromium**, no un Android de gama baja real; el escritorio donde corrí tiene la máquina bastante cargada por otras sesiones, así que los tiempos absolutos son pesimistas.
- Sticky hover en iOS, el botón Atrás y el «mantener apretado» en un Android real y el comportamiento de los toques reales (aquí son clics sintetizados con `hasTouch`).
- Las pruebas 130 % / 150 % del texto: las de 360×640 **pasan también con el CSS viejo**; el caso que sí falla con el CSS viejo es 320×568. Se dejan como guardia de regresión, no como prueba del arreglo.

## Qué quedó en el repo

- `e2e/movil.spec.ts` y proyecto `mobile` en `playwright.config.ts` (corre en CI con `npm run test:e2e`): 6 tamaños × vertical/horizontal con recorrido completo, 320 px y texto al 130/150 %, áreas seguras, movimiento reducido, audio silenciado.
- `src/estilos.test.ts`: contraste de `--muted` y piso de 14 px del texto de lectura (lee `index.css` tal cual; `?raw` de vitest lo devuelve vacío).
- `playwright.offline.config.ts`: dos proyectos (GitHub Pages y Vercel) con su propio build.
- Tests nuevos en `modalA11y`, `EventScreen`, `GameContext`, `persistence`, `uiPrefs`.
