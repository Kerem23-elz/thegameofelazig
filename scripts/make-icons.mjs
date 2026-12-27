// Generates PWA icons (pure node, no deps).
import { deflateSync } from 'node:zlib'
import { writeFileSync, mkdirSync } from 'node:fs'
const crcT = new Uint32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0 })
const crc = (b) => { let c = ~0; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return ~c >>> 0 }
const chunk = (t, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]) }
function png(S, maskable) {
  const raw = Buffer.alloc((S * 4 + 1) * S)
  const pad = maskable ? 0.18 : 0.06
  for (let y = 0; y < S; y++) {
    raw[y * (S * 4 + 1)] = 0
    for (let x = 0; x < S; x++) {
      const u = x / S, v = y / S
      let r = 5 + 12 * v, g = 8 + 18 * v, b = 14 + 40 * v, a = 255
      // rounded corners for non-maskable
      if (!maskable) { const cx = Math.min(u, 1 - u), cy = Math.min(v, 1 - v), R = 0.2; if (cx < R && cy < R && Math.hypot(R - cx, R - cy) > R) a = 0 }
      const d = Math.hypot(u - 0.5, v - 0.5)
      const R0 = 0.5 - pad - 0.04
      if (d < R0 && d > R0 - 0.045) { r = 56; g = 214; b = 255 } // cyan ring
      // road chevron (perspective road to horizon)
      const hy = 0.34
      if (v > hy && v < 0.5 - pad + 0.3) {
        const t = (v - hy) / (0.78 - hy), half = 0.02 + 0.2 * t
        if (Math.abs(u - 0.5) < half && d < R0 - 0.06) { r = 52; g = 58; b = 70 }
        if (Math.abs(u - 0.5) < 0.012 + 0.006 * t && d < R0 - 0.06 && Math.floor(t * 7) % 2 === 0) { r = 255; g = 214; b = 90 }
      }
      // sun
      if (Math.hypot(u - 0.5, v - 0.27) < 0.07) { r = 255; g = 180; b = 70 }
      const o = y * (S * 4 + 1) + 1 + x * 4
      raw[o] = r; raw[o + 1] = g; raw[o + 2] = b; raw[o + 3] = a
    }
  }
  const ih = Buffer.alloc(13); ih.writeUInt32BE(S, 0); ih.writeUInt32BE(S, 4); ih[8] = 8; ih[9] = 6
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))])
}
mkdirSync('public/icons', { recursive: true })
writeFileSync('public/icons/icon-192.png', png(192, false))
writeFileSync('public/icons/icon-512.png', png(512, false))
writeFileSync('public/icons/maskable-512.png', png(512, true))
writeFileSync('public/icons/apple-touch-icon.png', png(180, true))
console.log('icons ok')
