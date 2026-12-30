import basicSsl from '@vitejs/plugin-basic-ssl'
import react from '@vitejs/plugin-react'
import { Buffer } from 'node:buffer'
import { resolve } from 'node:path'
import { defineConfig, loadEnv, type Connect, type Plugin } from 'vite'
import guard, { adminPath } from './middleware.ts'
import { seo } from './seo.ts'

/** the login that stands before /admin on the host stands before it here too, in dev and preview */
function adminGuard(): Plugin {
  const use: Connect.NextHandleFunction = (req, res, next) => {
    const path = (req.url ?? '').split('?')[0]
    if (adminPath(path) === null) return next()
    const run = async () => {
      const chunks: Uint8Array[] = []
      if (req.method === 'POST') for await (const c of req) chunks.push(c as Uint8Array)
      const secure = 'encrypted' in req.socket
      const headers = new Headers()
      for (const [k, v] of Object.entries(req.headers)) if (typeof v === 'string' && !k.startsWith(':')) headers.set(k, v)
      const host = req.headers.host ?? String(req.headers[':authority'] ?? 'localhost')
      headers.set('host', host)
      const out = await guard(new Request(`${secure ? 'https' : 'http'}://${host}${(req.url ?? '/').replace(/^\/+/, '/')}`, { method: req.method, headers, body: chunks.length ? Buffer.concat(chunks) : undefined }))
      if (!out) return next()
      res.statusCode = out.status
      out.headers.forEach((v, k) => res.setHeader(k, v))
      res.end(Buffer.from(await out.arrayBuffer()))
    }
    run().catch(next)
  }
  return {
    name: 'admin-guard',
    configureServer: (s) => void s.middlewares.use(use),
    configurePreviewServer: (s) => void s.middlewares.use(use),
  }
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  // only for the guard above; names without VITE_ never reach the browser
  Object.assign(process.env, loadEnv(mode, import.meta.dirname, 'ADMIN_'))
  const page = (p: string) => resolve(import.meta.dirname, p)
  return {
    // self-signed HTTPS so phones on the LAN can install the PWA
    plugins: [adminGuard(), seo(), react(), ...(mode === 'nossl' ? [] : [basicSsl()])],
    // dev and preview are both reachable from the LAN (same as `--host`)
    server: { host: true, port: 5173, strictPort: true, allowedHosts: true },
    // landing page at /, the game at /play/ and the locked panel at /admin/
    build: {
      rollupOptions: {
        input: { main: page('index.html'), about: page('hakkinda.html'), gallery: page('galeri.html'), download: page('indir.html'), privacy: page('privacy.html'), play: page('play/index.html'), lost: page('404.html'), admin: page('admin/index.html') },
        output: {
          // the panel's own files lie under /admin/ as well, behind the login
          entryFileNames: (c) => (c.name === 'admin' ? 'admin/app/[name]-[hash].js' : 'assets/[name]-[hash].js'),
          assetFileNames: (a) => (a.names.some((n) => /^(admin|panel)\.css$/.test(n)) ? 'admin/app/[name]-[hash][extname]' : 'assets/[name]-[hash][extname]'),
        },
      },
    },
    preview: { host: true, port: 4173, strictPort: true },
  }
})
