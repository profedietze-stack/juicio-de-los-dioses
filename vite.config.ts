import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // GitHub Pages sirve el juego en /juicio-de-los-dioses/; Vercel (define VERCEL=1 al construir) en la raiz.
  base: process.env.VERCEL ? '/' : '/juicio-de-los-dioses/',
})
