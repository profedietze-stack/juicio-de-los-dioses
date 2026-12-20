import { test, expect, type Page } from '@playwright/test';

// El boton «Atras» del celular a mitad de una partida: un cartel con «Salir de la partida» y «Salir del juego»,
// en vez de sacar al alumno del juego sin avisar. page.goBack() hace lo mismo que el Atras del sistema.

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => {
    if (!sessionStorage.getItem('limpio')) {
      localStorage.clear();
      sessionStorage.setItem('limpio', '1');
      localStorage.setItem('audioMuted', 'true');
    }
  });
});

async function empezar(page: Page) {
  await page.goto('/');
  await page.locator('.splash-continue').tap();
  await page.getByRole('button', { name: 'Partida Corta' }).tap();
  await page.getByRole('button', { name: 'Comenzar el Juicio' }).tap();
  for (const f of ['Immanuel Kant', 'John Stuart Mill', 'Friedrich Nietzsche']) await page.getByText(f).tap();
  await page.getByRole('button', { name: 'Comenzar el Juicio' }).tap();
  await expect(page.locator('#screen-event')).toBeVisible();
}
const cartel = (page: Page) => page.locator('#salida-dialog');

test('Atras en un dilema abre el cartel con las dos salidas y no saca del juego', async ({ page }) => {
  await empezar(page);
  const url = page.url();
  const texto = await page.locator('#ev-desc').textContent();
  await page.goBack();
  await expect(cartel(page)).toBeVisible();
  await expect(cartel(page).getByRole('button', { name: 'Salir de la partida' })).toBeVisible();
  await expect(cartel(page).getByRole('button', { name: 'Salir del juego' })).toBeVisible();
  await expect(cartel(page).getByRole('button', { name: 'Seguir jugando' })).toBeVisible();
  expect(page.url()).toBe(url);
  await expect(page.locator('#ev-desc')).toHaveText(texto!);
});

test('«Seguir jugando» cierra el cartel y el siguiente Atras lo vuelve a abrir', async ({ page }) => {
  await empezar(page);
  await page.goBack();
  await cartel(page).getByRole('button', { name: 'Seguir jugando' }).tap();
  await expect(cartel(page)).toHaveCount(0);
  await expect(page.locator('#screen-event')).toBeVisible();
  await page.goBack();
  await expect(cartel(page)).toBeVisible();
});

test('con el cartel abierto, otro Atras lo cierra (como cualquier ventana del sistema)', async ({ page }) => {
  await empezar(page);
  await page.goBack();
  await expect(cartel(page)).toBeVisible();
  await page.goBack();
  await expect(cartel(page)).toHaveCount(0);
  await expect(page.locator('#screen-event')).toBeVisible();
});

test('«Salir de la partida» vuelve al menu, y desde ahi Atras ya sale normal (no queda una entrada muerta)', async ({ page }) => {
  await empezar(page);
  await page.goBack();
  await cartel(page).getByRole('button', { name: 'Salir de la partida' }).tap();
  await expect(page.locator('#screen-menu')).toBeVisible();
  await expect(cartel(page)).toHaveCount(0);
  await page.goBack();
  expect(page.url()).toBe('about:blank');
});

test('«Salir del juego» deja la pagina del juego', async ({ page }) => {
  await empezar(page);
  await page.goBack();
  await cartel(page).getByRole('button', { name: 'Salir del juego' }).tap();
  await expect.poll(() => page.url()).toBe('about:blank');
});

test('el boton ☰ Salir del juego retira la entrada extra: despues Atras no abre ningun cartel', async ({ page }) => {
  await empezar(page);
  await page.getByRole('button', { name: '☰ Salir' }).tap();
  await expect(page.locator('#screen-menu')).toBeVisible();
  await page.goBack();
  expect(page.url()).toBe('about:blank');
});

// Recargar a mitad de partida deja la entrada extra en el historial, y esa entrada ya no es del mismo documento:
// retirarla con history.back() volvia a cargar la pagina al llegar al menu y no se podia retomar.
test('recargar a mitad de partida: el menu se queda quieto, se retoma y Atras vuelve a abrir el cartel', async ({ page }) => {
  await empezar(page);
  await page.locator('.option-card').first().tap({ position: { x: 6, y: 6 } });
  await page.locator('.fb-continue').tap();
  await expect(page.locator('.hud-prog')).toContainText('2 / 15');
  await page.reload();
  await page.locator('.splash-continue').tap();
  await expect(page.locator('#screen-menu')).toBeVisible();
  await page.evaluate(() => { (window as unknown as { __sigue: boolean }).__sigue = true; });
  await page.waitForTimeout(800);
  expect(await page.evaluate(() => (window as unknown as { __sigue?: boolean }).__sigue), 'la pagina no se volvio a cargar sola').toBe(true);
  await page.getByRole('button', { name: 'Continuar Partida' }).tap();
  await expect(page.locator('#screen-event')).toBeVisible();
  await page.goBack();
  await expect(cartel(page)).toBeVisible();
});
