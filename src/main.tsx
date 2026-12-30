import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'

const root = document.getElementById('root')!
// the page as it was written, for browsers that cannot draw the game
const about = root.innerHTML
createRoot(root).render(
  <StrictMode>
    <App about={about} />
  </StrictMode>,
)

// PWA: only in production builds, so dev HMR is never cached
if ('serviceWorker' in navigator && !import.meta.env.PROD) {
  navigator.serviceWorker.register('/sw-dev.js').catch(() => undefined)
}
if ('serviceWorker' in navigator && import.meta.env.PROD && import.meta.env.BASE_URL === '/') {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').then((reg) => {
      reg.addEventListener('updatefound', () => {
        const w = reg.installing
        w?.addEventListener('statechange', () => {
          if (w.state === 'installed' && navigator.serviceWorker.controller) location.reload()
        })
      })
    }).catch(() => undefined)
  })
}
