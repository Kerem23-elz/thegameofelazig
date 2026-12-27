import basicSsl from '@vitejs/plugin-basic-ssl'
import react from '@vitejs/plugin-react'
import { resolve } from 'node:path'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig(({ mode }) => ({
  // self-signed HTTPS so phones on the LAN can install the PWA
  plugins: mode === 'nossl' ? [react()] : [react(), basicSsl()],
  // dev and preview are both reachable from the LAN (same as `--host`)
  server: { host: true, port: 5173, strictPort: true, allowedHosts: true },
  // landing page at / and the game at /play/
  build: { rollupOptions: { input: { main: resolve(__dirname, 'index.html'), about: resolve(__dirname, 'hakkinda.html'), gallery: resolve(__dirname, 'galeri.html'), download: resolve(__dirname, 'indir.html'), privacy: resolve(__dirname, 'privacy.html'), play: resolve(__dirname, 'play/index.html') } } },
  preview: { host: true, port: 4173, strictPort: true },
}))
