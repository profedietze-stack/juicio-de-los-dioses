import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Direccion publica de cada destino: og:image tiene que ser una URL absoluta para que WhatsApp, Telegram, etc. la lean.
const SITIO = process.env.VERCEL
  ? 'https://juicio-de-los-dioses.vercel.app'
  : 'https://profedietze-stack.github.io/juicio-de-los-dioses'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    { name: 'sitio-en-meta', transformIndexHtml: { order: 'pre', handler: html => html.replaceAll('__SITIO__', SITIO) } },
  ],
  // GitHub Pages sirve el juego en /juicio-de-los-dioses/; Vercel (define VERCEL=1 al construir) en la raiz.
  base: process.env.VERCEL ? '/' : '/juicio-de-los-dioses/',
})
