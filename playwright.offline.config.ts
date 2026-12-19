import { defineConfig, devices } from '@playwright/test';

// Prueba del service worker: necesita el build de produccion (en desarrollo no
// se registra). Se prueba en los DOS destinos, porque la ruta base cambia:
//   - GitHub Pages: /juicio-de-los-dioses/  (build normal, carpeta dist)
//   - Vercel:       /                       (VERCEL=1, carpeta dist-vercel)
//   npx playwright test -c playwright.offline.config.ts
export default defineConfig({
  testDir: './e2e-offline',
  workers: 1,
  retries: 0,
  reporter: 'list',
  use: { serviceWorkers: 'allow' },
  webServer: [
    {
      command: 'npm run build && npx vite preview --port 5182 --strictPort',
      url: 'http://localhost:5182/juicio-de-los-dioses/',
      reuseExistingServer: false,
      timeout: 120000,
    },
    {
      command: 'npx vite build --outDir dist-vercel --emptyOutDir && npx vite preview --outDir dist-vercel --port 5183 --strictPort',
      env: { VERCEL: '1' },
      url: 'http://localhost:5183/',
      reuseExistingServer: false,
      timeout: 120000,
    },
  ],
  projects: [
    { name: 'github-pages', use: { ...devices['Desktop Chrome'], baseURL: 'http://localhost:5182/juicio-de-los-dioses/' } },
    { name: 'vercel', use: { ...devices['Desktop Chrome'], baseURL: 'http://localhost:5183/' } },
  ],
});
