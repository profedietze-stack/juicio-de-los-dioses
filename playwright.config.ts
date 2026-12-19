import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  // Cada test juega varias pantallas; con la maquina cargada (o el runner de CI) 30 s se quedaba corto.
  timeout: 60_000,
  reporter: 'list',
  use: {
    baseURL: 'http://localhost:5181',
    // Si un test falla en CI (donde no se puede mirar), que quede la evidencia: traza y captura.
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  webServer: {
    command: 'npm run dev -- --port 5181 --strictPort',
    url: 'http://localhost:5181',
    reuseExistingServer: !process.env.CI,
    timeout: 90000,
  },
  projects: [
    { name: 'chromium', testIgnore: /movil\.spec/, use: { ...devices['Desktop Chrome'] } },
    // El celular es el soporte principal: seis tamanos, vertical y horizontal, con tacto. Cada describe fija su
    // propio viewport; aca solo va el motor (Chromium) y el user agent de un Android.
    { name: 'mobile', testMatch: /movil\.spec/, use: { ...devices['Pixel 5'] } },
  ],
});
