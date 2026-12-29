import { test, expect } from '@playwright/test';

test('cambiar de pantalla y abrir un modal pasan por un fundido', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('audioMuted', 'true');
    const original = document.startViewTransition.bind(document);
    const w = window as unknown as { fundidos: number };
    w.fundidos = 0;
    document.startViewTransition = ((cb: () => void) => { w.fundidos++; return original(cb); }) as typeof original;
  });
  const fundidos = () => page.evaluate(() => (window as unknown as { fundidos: number }).fundidos);

  await page.goto('./');
  await page.getByRole('button', { name: 'Continuar' }).click();
  await expect(page.locator('#footer')).toBeVisible();
  expect(await fundidos()).toBe(1);

  await page.getByRole('button', { name: '⚙ Opciones' }).click();
  await expect(page.locator('.options-panel')).toBeVisible();
  expect(await fundidos()).toBe(2);
});
