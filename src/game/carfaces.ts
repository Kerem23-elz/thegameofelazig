import * as THREE from 'three'

/** Lamps, grilles and lettering of the cars, painted once per style. u runs from the middle of the car outwards, v upwards. */
const W = 512,
  H = 192
type G = CanvasRenderingContext2D
const canvas = (w = W, h = H): [HTMLCanvasElement, G] => {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return [c, c.getContext('2d')!]
}
const tex = (c: HTMLCanvasElement) => {
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return t
}
export interface Pair {
  map: THREE.Texture
  glow: THREE.Texture
}
export interface HeadStyle {
  /** lens type and centres along the lamp */
  lens: 'round' | 'rect' | 'ring' | 'bowl'
  at: number[]
  r: number
  /** running light drawn into the lamp: points 0..1 */
  drl: [number, number][][]
  /** amber indicator from .. to */
  amber?: [number, number]
}
export const HEADS: Record<string, HeadStyle> = {
  egea: { lens: 'bowl', at: [0.3, 0.68], r: 0.36, drl: [[[0.06, 0.12], [0.5, 0.1], [0.92, 0.3]]], amber: [0.84, 0.97] },
  corolla: { lens: 'rect', at: [0.24, 0.46, 0.68], r: 0.2, drl: [[[0.03, 0.2], [0.12, 0.1], [0.8, 0.14], [0.95, 0.62]]] },
  passat: { lens: 'round', at: [0.27, 0.6], r: 0.3, drl: [[[0.03, 0.12], [0.44, 0.12], [0.46, 0.42]], [[0.5, 0.12], [0.84, 0.14], [0.92, 0.5]]] },
  golf: { lens: 'round', at: [0.3, 0.64], r: 0.3, drl: [[[0.03, 0.84], [0.9, 0.86]], [[0.46, 0.14], [0.86, 0.2], [0.92, 0.6]]] },
  megane: { lens: 'rect', at: [0.3, 0.52, 0.74], r: 0.2, drl: [[[0.9, 0.86], [0.08, 0.84], [0.03, 0.4], [0.16, 0.1], [0.6, 0.1]]] },
  clio: { lens: 'round', at: [0.34, 0.68], r: 0.28, drl: [[[0.86, 0.86], [0.1, 0.8], [0.04, 0.4], [0.2, 0.1], [0.7, 0.1]]] },
  m3: { lens: 'ring', at: [0.28, 0.68], r: 0.38, drl: [] },
  mustang: { lens: 'round', at: [0.3], r: 0.36, drl: [[[0.56, 0.12], [0.62, 0.86]], [[0.7, 0.14], [0.76, 0.86]], [[0.84, 0.2], [0.9, 0.86]]] },
  camaro: { lens: 'ring', at: [0.36], r: 0.42, drl: [[[0.62, 0.5], [0.95, 0.56]]] },
  gtr: { lens: 'round', at: [0.26, 0.58], r: 0.27, drl: [[[0.05, 0.1], [0.36, 0.3], [0.5, 0.12], [0.93, 0.7]]] },
  hilux: { lens: 'rect', at: [0.26, 0.52, 0.76], r: 0.22, drl: [[[0.95, 0.12], [0.1, 0.1], [0.03, 0.3]]], amber: [0.86, 0.98] },
  ranger: { lens: 'rect', at: [0.36, 0.64], r: 0.24, drl: [[[0.94, 0.9], [0.06, 0.9], [0.06, 0.1], [0.94, 0.1]]] },
  sahin: { lens: 'bowl', at: [0.5], r: 0.62, drl: [] },
  murat: { lens: 'bowl', at: [0.28, 0.74], r: 0.4, drl: [] },
  van: { lens: 'bowl', at: [0.34, 0.72], r: 0.4, drl: [[[0.04, 0.1], [0.6, 0.08], [0.95, 0.24]]], amber: [0.02, 0.12] },
}
const cache = new Map<string, Pair>()
const pathOf = (g: G, p: [number, number][]) => {
  g.beginPath()
  p.forEach(([x, y], i) => (i ? g.lineTo(x * W, (1 - y) * H) : g.moveTo(x * W, (1 - y) * H)))
}
export function headlight(style: string): Pair {
  const s = HEADS[style] ?? HEADS.egea
  let p = cache.get('h' + style)
  if (p) return p
  const [c, g] = canvas(),
    [d, e] = canvas()
  e.fillStyle = '#000'
  e.fillRect(0, 0, W, H)
  const bg = g.createLinearGradient(0, 0, 0, H)
  bg.addColorStop(0, '#07080a')
  bg.addColorStop(0.55, s.lens === 'bowl' ? '#565d66' : '#1d2126')
  bg.addColorStop(1, '#0b0c0e')
  g.fillStyle = bg
  g.fillRect(0, 0, W, H)
  // steps of the housing behind the glass
  for (let i = 0; i < 22; i++) {
    g.fillStyle = `rgba(210,220,232,${0.03 + 0.04 * (i % 3)})`
    g.fillRect((i / 22) * W, H * (0.16 + 0.02 * (i % 4)), W / 60, H * 0.68)
  }
  if (s.amber) {
    const [a, b] = s.amber
    const am = g.createLinearGradient(a * W, 0, b * W, 0)
    am.addColorStop(0, '#7a3a06')
    am.addColorStop(0.5, '#f08a1c')
    am.addColorStop(1, '#8a4408')
    g.fillStyle = am
    g.beginPath()
    g.roundRect(a * W, H * 0.2, (b - a) * W, H * 0.56, 10)
    g.fill()
  }
  const y = H * 0.52
  for (const u of s.at) {
    const x = u * W,
      r = s.r * H
    const shape = (k: number) => {
      g.beginPath()
      if (s.lens === 'rect') g.roundRect(x - r * k * 1.15, y - r * k, r * k * 2.3, r * k * 2, r * 0.35)
      else g.arc(x, y, r * k, 0, 7)
    }
    // bright bezel
    const ch = g.createLinearGradient(0, y - r * 1.2, 0, y + r * 1.2)
    ch.addColorStop(0, '#f4f7fb')
    ch.addColorStop(0.42, '#8b949e')
    ch.addColorStop(0.5, '#2c3137')
    ch.addColorStop(0.62, '#c9d0d8')
    ch.addColorStop(1, '#4b525a')
    g.fillStyle = ch
    shape(1.2)
    g.fill()
    if (s.lens === 'bowl') {
      // faceted reflector with its bulb
      for (let q = 0; q < 28; q++) {
        g.fillStyle = q % 2 ? '#e9eef3' : q % 4 ? '#99a3ad' : '#c5ccd4'
        g.beginPath()
        g.moveTo(x, y)
        g.arc(x, y, r * 1.08, (q / 28) * 6.2832, ((q + 1) / 28) * 6.2832)
        g.fill()
      }
      const sh = g.createRadialGradient(x, y, r * 0.1, x, y, r * 1.1)
      sh.addColorStop(0, 'rgba(255,255,255,0.75)')
      sh.addColorStop(0.35, 'rgba(120,130,140,0.35)')
      sh.addColorStop(1, 'rgba(10,12,16,0.62)')
      g.fillStyle = sh
      shape(1.08)
      g.fill()
      g.fillStyle = '#20252b'
      g.beginPath()
      g.arc(x, y, r * 0.2, 0, 7)
      g.fill()
      g.fillStyle = '#f6f3e6'
      g.beginPath()
      g.arc(x, y - r * 0.04, r * 0.12, 0, 7)
      g.fill()
    } else {
      g.fillStyle = '#07090b'
      shape(1.04)
      g.fill()
      const le = g.createRadialGradient(x - r * 0.25, y - r * 0.35, r * 0.05, x, y, r * 0.95)
      le.addColorStop(0, '#ffffff')
      le.addColorStop(0.18, '#c4d6e6')
      le.addColorStop(0.5, '#56697b')
      le.addColorStop(0.8, '#1a232d')
      le.addColorStop(1, '#8094a8')
      g.fillStyle = le
      shape(0.84)
      g.fill()
      g.fillStyle = 'rgba(5,7,10,0.55)'
      g.fillRect(x - r * 0.8, y + r * 0.12, r * 1.6, r * 0.06)
    }
    const gl = e.createRadialGradient(x, y, 0, x, y, r)
    gl.addColorStop(0, '#ffffff')
    gl.addColorStop(0.55, '#d8d8d8')
    gl.addColorStop(1, '#2a2a2a')
    e.fillStyle = gl
    e.beginPath()
    if (s.lens === 'rect') e.roundRect(x - r, y - r * 0.85, r * 2, r * 1.7, r * 0.3)
    else e.arc(x, y, r * 0.9, 0, 7)
    e.fill()
    if (s.lens === 'ring') {
      for (const [q, col, lw] of [[g, '#eef4fb', 13], [e, '#ffffff', 13]] as [G, string, number][]) {
        q.strokeStyle = col
        q.lineWidth = lw
        q.beginPath()
        q.arc(x, y, r * 1.12, 0.5, 5.6)
        q.stroke()
      }
    }
  }
  for (const l of s.drl) {
    for (const [q, col, lw] of [[g, 'rgba(20,24,28,0.9)', 22], [g, '#f3f8ff', 11], [e, '#ffffff', 12]] as [G, string, number][]) {
      q.strokeStyle = col
      q.lineWidth = lw
      q.lineJoin = q.lineCap = 'round'
      pathOf(q, l)
      q.stroke()
    }
  }
  // the clear cover mirrors the sky
  const sky = g.createLinearGradient(0, 0, W * 0.3, H)
  sky.addColorStop(0, 'rgba(210,228,245,0.34)')
  sky.addColorStop(0.3, 'rgba(210,228,245,0.06)')
  sky.addColorStop(1, 'rgba(0,0,0,0)')
  g.fillStyle = sky
  g.fillRect(0, 0, W, H)
  p = { map: tex(c), glow: tex(d) }
  cache.set('h' + style, p)
  return p
}

/** bright LED lines of the tail lamps: points 0..1; white and amber fields */
const TAILS: Record<string, { led: [number, number][][]; white: number[]; amber?: number[] }> = {
  egea: { led: [[[0.05, 0.86], [0.95, 0.86], [0.96, 0.16], [0.4, 0.14]]], white: [0.06, 0.3, 0.34, 0.62], amber: [0.42, 0.34, 0.66, 0.62] },
  corolla: { led: [[[0.02, 0.6], [0.5, 0.66], [0.94, 0.86], [0.96, 0.2], [0.55, 0.2]]], white: [0.1, 0.16, 0.42, 0.42] },
  passat: { led: [[[0.05, 0.84], [0.95, 0.84]], [[0.05, 0.6], [0.95, 0.6]], [[0.05, 0.36], [0.95, 0.36]]], white: [0.05, 0.08, 0.4, 0.24] },
  golf: { led: [[[0.95, 0.86], [0.2, 0.84], [0.12, 0.5], [0.2, 0.16], [0.7, 0.16]]], white: [0.3, 0.4, 0.52, 0.62], amber: [0.58, 0.4, 0.86, 0.62] },
  megane: { led: [[[0.0, 0.7], [0.5, 0.78], [0.95, 0.86], [0.96, 0.2], [0.4, 0.3]]], white: [0.08, 0.3, 0.3, 0.52] },
  clio: { led: [[[0.9, 0.88], [0.15, 0.84], [0.08, 0.5], [0.15, 0.14], [0.8, 0.14]]], white: [0.3, 0.38, 0.56, 0.62] },
  m3: { led: [[[0.04, 0.8], [0.7, 0.8], [0.94, 0.64], [0.94, 0.3], [0.1, 0.22]], [[0.12, 0.52], [0.72, 0.52]]], white: [0.05, 0.3, 0.3, 0.42] },
  gtr: { led: [], white: [0.42, 0.3, 0.52, 0.5] },
  camaro: { led: [[[0.08, 0.8], [0.44, 0.8], [0.44, 0.2], [0.08, 0.2], [0.08, 0.8]], [[0.56, 0.8], [0.92, 0.8], [0.92, 0.2], [0.56, 0.2], [0.56, 0.8]]], white: [0.2, 0.42, 0.32, 0.58] },
  tall: { led: [[[0.14, 0.92], [0.86, 0.92], [0.86, 0.5], [0.14, 0.5], [0.14, 0.92]]], white: [0.14, 0.28, 0.86, 0.42], amber: [0.14, 0.08, 0.86, 0.22] },
}
export function taillight(style: string): Pair {
  let p = cache.get('t' + style)
  if (p) return p
  const s = TAILS[style] ?? TAILS.egea
  const [c, g] = canvas(),
    [d, e] = canvas()
  const bg = g.createLinearGradient(0, 0, 0, H)
  bg.addColorStop(0, '#c0131c')
  bg.addColorStop(0.35, '#7d070d')
  bg.addColorStop(0.8, '#46040a')
  bg.addColorStop(1, '#8a0b12')
  g.fillStyle = bg
  g.fillRect(0, 0, W, H)
  e.fillStyle = '#241010'
  e.fillRect(0, 0, W, H)
  // prisms in the plastic
  for (let x = 0; x < W; x += 12)
    for (let y = 0; y < H; y += 12) {
      g.fillStyle = (x + y) % 24 ? 'rgba(255,90,90,0.13)' : 'rgba(0,0,0,0.16)'
      g.fillRect(x, y, 11, 11)
    }
  const field = (b: number[], col: string) => {
    g.fillStyle = 'rgba(15,2,3,0.7)'
    g.beginPath()
    g.roundRect(b[0] * W - 5, (1 - b[3]) * H - 5, (b[2] - b[0]) * W + 10, (b[3] - b[1]) * H + 10, 10)
    g.fill()
    g.fillStyle = col
    g.beginPath()
    g.roundRect(b[0] * W, (1 - b[3]) * H, (b[2] - b[0]) * W, (b[3] - b[1]) * H, 7)
    g.fill()
    g.fillStyle = 'rgba(255,255,255,0.3)'
    for (let x = b[0] * W + 4; x < b[2] * W - 4; x += 10) g.fillRect(x, (1 - b[3]) * H + 3, 4, (b[3] - b[1]) * H - 6)
  }
  field(s.white, '#cfd3d6')
  if (s.amber) field(s.amber, '#d9731a')
  const stroke = (l: [number, number][]) => {
    for (const [q, col, lw] of [[g, 'rgba(25,0,2,0.75)', 26], [g, '#ff4a48', 13], [e, '#ffffff', 14]] as [G, string, number][]) {
      q.strokeStyle = col
      q.lineWidth = lw
      q.lineJoin = q.lineCap = 'round'
      pathOf(q, l)
      q.stroke()
    }
  }
  s.led.forEach(stroke)
  if (style === 'gtr')
    for (const x of [0.2, 0.72])
      for (const [q, col, lw] of [[g, '#16090a', 40], [g, '#ff4038', 20], [e, '#ffffff', 20]] as [G, string, number][]) {
        q.strokeStyle = col
        q.lineWidth = lw
        q.beginPath()
        q.arc(x * W, H / 2, H * 0.33, 0, 7)
        q.stroke()
      }
  const sky = g.createLinearGradient(0, 0, 0, H * 0.4)
  sky.addColorStop(0, 'rgba(255,220,220,0.38)')
  sky.addColorStop(1, 'rgba(255,220,220,0)')
  g.fillStyle = sky
  g.fillRect(0, 0, W, H * 0.4)
  p = { map: tex(c), glow: tex(d) }
  cache.set('t' + style, p)
  return p
}

export type GrilleKind = 'slats' | 'mesh' | 'upright' | 'chrome' | 'bold'
const grilles = new Map<string, THREE.MeshStandardMaterial>()
/** ratio: how much wider than high */
export function grilleMat(kind: GrilleKind, ratio: number): THREE.MeshStandardMaterial {
  const k = Math.max(1, Math.min(8, Math.round(ratio)))
  const key = kind + k
  let m = grilles.get(key)
  if (m) return m
  const h = 160,
    w = h * k
  const [c, g] = canvas(w, h)
  g.fillStyle = '#040506'
  g.fillRect(0, 0, w, h)
  if (kind === 'mesh') {
    const s = 17
    g.lineWidth = 3.4
    for (let r = -1; r * s * 0.87 < h + s; r++)
      for (let q = -1; q * s < w + s; q++) {
        const x = (q + (r & 1 ? 0.5 : 0)) * s,
          y = r * s * 0.87
        g.strokeStyle = '#2a2e33'
        g.beginPath()
        for (let i = 0; i <= 6; i++) g.lineTo(x + Math.sin((i * Math.PI) / 3) * s * 0.55, y + Math.cos((i * Math.PI) / 3) * s * 0.55)
        g.stroke()
        g.strokeStyle = '#5b626b'
        g.lineWidth = 1.4
        g.beginPath()
        g.arc(x, y, s * 0.46, 3.6, 5.6)
        g.stroke()
        g.lineWidth = 3.4
      }
  } else if (kind === 'upright') {
    for (let x = 6; x < w; x += 20) {
      const s = g.createLinearGradient(x, 0, x + 10, 0)
      s.addColorStop(0, '#0d0f11')
      s.addColorStop(0.45, '#6f7780')
      s.addColorStop(1, '#16181b')
      g.fillStyle = s
      g.fillRect(x, 0, 10, h)
    }
  } else {
    const n = kind === 'bold' ? 3 : kind === 'chrome' ? 5 : 7
    for (let i = 0; i < n; i++) {
      const y = ((i + 0.24) / n) * h,
        t = (h / n) * (kind === 'bold' ? 0.62 : 0.46)
      const s = g.createLinearGradient(0, y, 0, y + t)
      const hi = kind === 'chrome' ? '#f2f5f8' : '#59616a'
      s.addColorStop(0, kind === 'chrome' ? '#aeb6be' : '#2b2f34')
      s.addColorStop(0.3, hi)
      s.addColorStop(0.62, kind === 'chrome' ? '#5d656d' : '#1b1e22')
      s.addColorStop(1, '#0a0b0d')
      g.fillStyle = s
      g.fillRect(0, y, w, t)
    }
    for (let x = w / 14; x < w; x += w / 7) {
      g.fillStyle = 'rgba(8,9,11,0.8)'
      g.fillRect(x, 0, 3, h)
    }
  }
  const sh = g.createLinearGradient(0, 0, 0, h)
  sh.addColorStop(0, 'rgba(0,0,0,0.6)')
  sh.addColorStop(0.25, 'rgba(0,0,0,0)')
  g.fillStyle = sh
  g.fillRect(0, 0, w, h)
  m = new THREE.MeshStandardMaterial({ map: tex(c), metalness: kind === 'chrome' ? 0.75 : 0.35, roughness: 0.32 })
  m.userData.flat = '#101214'
  grilles.set(key, m)
  return m
}
