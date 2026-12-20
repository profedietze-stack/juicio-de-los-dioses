import { test, expect, type Page } from '@playwright/test';

// Un termino subrayado dentro de una opcion: un toque elige la opcion; mantenerlo apretado abre la definicion.

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => {
    localStorage.setItem('audioMuted', 'true');
  });
});

// Los dilemas salen al azar: se avanza hasta uno cuyas opciones traigan un termino del glosario.
async function hastaUnTermino(page: Page) {
  await page.goto('/');
  await page.locator('.splash-continue').tap();
  await page.getByRole('button', { name: 'Nueva Partida' }).tap();
  await page.getByRole('button', { name: 'Comenzar el Juicio' }).tap();
  for (const f of ['Immanuel Kant', 'John Stuart Mill', 'Friedrich Nietzsche']) await page.getByText(f).tap();
  await page.getByRole('button', { name: 'Comenzar el Juicio' }).tap();
  const termino = page.locator('.option-card .tip').first();
  for (let i = 0; i < 38; i++) {
    await expect(page.locator('#screen-event .option-card').first()).toBeVisible();
    if (await termino.count()) { await termino.scrollIntoViewIfNeeded(); await page.waitForTimeout(400); return termino; }
    await page.locator('.option-card').first().tap({ position: { x: 6, y: 6 } });
    await page.locator('.fb-continue').tap();
  }
  throw new Error('ningun dilema trajo un termino del glosario en sus opciones');
}

test('un toque sobre el termino elige la opcion y no deja la definicion abierta', async ({ page }) => {
  test.setTimeout(120_000);
  const termino = await hastaUnTermino(page);
  await termino.tap();
  await expect(page.locator('#feedback-panel')).toBeVisible();
  await expect(page.locator('#tip-box')).not.toHaveClass(/tip-visible/);
});

test('mantener apretado el termino abre la definicion y no elige', async ({ page }) => {
  test.setTimeout(120_000);
  const termino = await hastaUnTermino(page);
  const c = (await termino.boundingBox())!;
  const punto = { x: c.x + c.width / 2, y: c.y + c.height / 2 };
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [punto] });
  await page.waitForTimeout(900);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForTimeout(500);
  await expect(page.locator('#tip-box')).toHaveClass(/tip-visible/);
  await expect(page.locator('#tip-def')).not.toBeEmpty();
  await expect(page.locator('#feedback-panel')).toHaveCount(0);
});
