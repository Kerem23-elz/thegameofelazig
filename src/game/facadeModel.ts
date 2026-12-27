import * as THREE from 'three'
import { shared } from './shared'

/**
 * A house front measured from a straightened street photo and rebuilt as real geometry. The photo itself is never shown:
 * it only gives the wall colour, the storey height, the window grid, the balconies and the shop floor.
 */
export interface Opening {
  /** metres: from the wall's left end (seen from the street) and up from the pavement */
  x0: number
  x1: number
  y0: number
  y1: number
  balcony: boolean
}
export interface FacadeModel {
  wall: [number, number, number]
  accent: [number, number, number]
  openings: Opening[]
  shop: boolean
  /** top of the ground floor */
  ground: number
  /** 0..1, how clearly the grid stood out in the photo */
  sure: number
}

const PX = 10 // samples per metre
type RGB = [number, number, number]

/** how strongly a profile repeats every `lag` samples */
function repeat(p: Float32Array, lo: number, hi: number): { lag: number; score: number } {
  const n = p.length
  // take the slow part out (shade, a tree in front of one end)
  const q = new Float32Array(n)
  const R = Math.round(hi / 2)
  for (let i = 0; i < n; i++) {
    let s = 0,
      c = 0
    for (let j = Math.max(0, i - R); j <= Math.min(n - 1, i + R); j++) {
      s += p[j]
      c++
    }
    q[i] = p[i] - s / c
  }
  const sc: number[] = []
  let best = 0
  for (let l = lo; l <= hi && l < n * 0.7; l++) {
    let a = 0,
      b = 0,
      c = 0
    for (let i = 0; i + l < n; i++) {
      a += q[i] * q[i + l]
      b += q[i] * q[i]
      c += q[i + l] * q[i + l]
    }
    sc[l] = a / Math.sqrt(b * c + 1e-9)
    best = Math.max(best, sc[l])
  }
  // the shortest clear repeat, not a multiple of it
  for (let l = lo; l < sc.length; l++) if (sc[l] >= best * 0.85 && sc[l] > 0 && sc[l] >= (sc[l - 1] ?? -1) && sc[l] >= (sc[l + 1] ?? -1)) return { lag: l, score: sc[l] }
  return { lag: 0, score: 0 }
}

/** one averaged period of a profile, starting where it is quietest (the solid wall between two windows) */
function fold(p: Float32Array, lag: number): { start: number; cell: Float32Array } {
  const f = new Float32Array(lag),
    c = new Float32Array(lag)
  for (let i = 0; i < p.length; i++) {
    f[i % lag] += p[i]
    c[i % lag]++
  }
  for (let i = 0; i < lag; i++) f[i] /= c[i] || 1
  let start = 0,
    low = 1e9
  for (let i = 0; i < lag; i++) {
    const s = f[(i + lag - 1) % lag] + f[i] + f[(i + 1) % lag]
    if (s < low) {
      low = s
      start = i
    }
  }
  return { start, cell: Float32Array.from(f, (_, i) => f[(start + i) % lag]) }
}

/** the widest stretch above half height */
function run(cell: Float32Array): [number, number] {
  let mn = 1e9,
    mx = -1e9
  for (const v of cell) {
    mn = Math.min(mn, v)
    mx = Math.max(mx, v)
  }
  const mid = (mn + mx) / 2
  let best: [number, number] = [0, 0],
    s = -1
  for (let i = 0; i <= cell.length; i++) {
    const on = i < cell.length && cell[i] > mid
    if (on && s < 0) s = i
    if (!on && s >= 0) {
      if (i - s > best[1] - best[0]) best = [s, i]
      s = -1
    }
  }
  return best
}

export function analyseFacade(img: { width: number; height: number; data: Uint8ClampedArray }, width: number, height: number): FacadeModel | null {
  const w = Math.max(20, Math.round(width * PX)),
    h = Math.max(20, Math.round(height * PX))
  const col = new Float32Array(w * h * 3)
  // row 0 is the pavement
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const x0 = Math.floor((x * img.width) / w),
        x1 = Math.max(x0 + 1, Math.floor(((x + 1) * img.width) / w))
      const y0 = Math.floor(((h - 1 - y) * img.height) / h),
        y1 = Math.max(y0 + 1, Math.floor(((h - y) * img.height) / h))
      let n = 0
      const o = (y * w + x) * 3
      for (let j = y0; j < y1; j++)
        for (let i = x0; i < x1; i++) {
          const k = (j * img.width + i) * 4
          for (let c = 0; c < 3; c++) col[o + c] += img.data[k + c]
          n++
        }
      for (let c = 0; c < 3; c++) col[o + c] /= n
    }
  // 1 = not the building: sky from the top down, leaves anywhere
  const mask = new Uint8Array(w * h)
  const roof: number[] = []
  for (let x = 0; x < w; x++) {
    let y = h - 1
    for (; y >= 0; y--) {
      const o = (y * w + x) * 3
      const [r, g, b] = [col[o], col[o + 1], col[o + 2]]
      const l = (r + g + b) / 3
      if (!((l > 205 && Math.abs(r - b) < 45) || (l > 105 && b > r + 18 && b >= g))) break
      mask[y * w + x] = 1
    }
    roof.push(y + 1)
  }
  roof.sort((a, b) => a - b)
  const top = roof[w >> 1]
  if (top < 0.4 * h || top < 5 * PX) return null // mostly sky: the photo shows no building here
  let leaves = 0
  for (let i = 0; i < w * h; i++) {
    const [r, g, b] = [col[i * 3], col[i * 3 + 1], col[i * 3 + 2]]
    if (!mask[i] && g > r + 6 && g > b + 14) {
      mask[i] = 1
      leaves++
    }
  }
  if (leaves > 0.35 * w * top) return null

  // wall colour: the commonest colour above the ground floor
  const G = Math.round(3.4 * PX)
  const common = (y0: number, y1: number, skip?: RGB): { c: RGB; share: number } => {
    const bins = new Map<number, [number, number, number, number]>()
    let all = 0
    for (let y = y0; y < y1; y++)
      for (let x = 0; x < w; x++) {
        const i = y * w + x
        if (mask[i]) continue
        const [r, g, b] = [col[i * 3], col[i * 3 + 1], col[i * 3 + 2]]
        if (skip && Math.hypot(r - skip[0], g - skip[1], b - skip[2]) < 60) continue
        const k = (r >> 5) * 64 + (g >> 5) * 8 + (b >> 5)
        const e = bins.get(k) ?? [0, 0, 0, 0]
        e[0] += r
        e[1] += g
        e[2] += b
        // windows and shade are dark; a light patch is more likely the wall
        e[3]++
        bins.set(k, e)
        all++
      }
    let m: [number, number, number, number] = [128, 128, 128, 1],
      s = 0
    for (const e of bins.values()) {
      const lum = (e[0] + e[1] + e[2]) / 3 / e[3]
      const v = e[3] * (0.35 + lum / 255)
      if (v > s) {
        s = v
        m = e
      }
    }
    return { c: [m[0] / m[3], m[1] / m[3], m[2] / m[3]], share: all ? m[3] / all : 0 }
  }
  const lo = Math.min(G, top - 20)
  const wall = common(lo, top).c
  const lum = (wall[0] + wall[1] + wall[2]) / 3
  if (lum < 62) return null // night, deep shade or something parked in front
  const o = new Float32Array(w * h) // how unlike the wall
  for (let i = 0; i < w * h; i++) o[i] = mask[i] ? -1 : Math.min(1, Math.hypot(col[i * 3] - wall[0], col[i * 3 + 1] - wall[1], col[i * 3 + 2] - wall[2]) / 110)
  const mean = (x0: number, x1: number, y0: number, y1: number, none = 0) => {
    let s = 0,
      n = 0
    for (let y = Math.max(0, y0); y < Math.min(h, y1); y++)
      for (let x = Math.max(0, x0); x < Math.min(w, x1); x++) {
        const v = o[y * w + x]
        if (v < 0) continue
        s += v
        n++
      }
    return n ? s / n : none
  }
  const avg = mean(0, w, lo, top)
  const rows = Float32Array.from({ length: top - lo }, (_, i) => mean(0, w, lo + i, lo + i + 1, avg))
  const cols = Float32Array.from({ length: w }, (_, x) => mean(x, x + 1, lo, top, avg))
  const ry = repeat(rows, 26, 44)
  let rx = repeat(cols, 16, 60)
  // clear storeys without columns: windows run along the whole front as a band
  const band = ry.score > 0.3 && rx.score < 0.25
  if (band) rx = { lag: Math.round(w / Math.max(1, Math.round(w / 30))), score: ry.score }
  const sure = Math.max(0, Math.min(1, (ry.score + rx.score) / 2))
  if (ry.score < 0.18 || rx.score < 0.18 || ry.score + rx.score < 0.56) return null // no window grid to be read here
  const fy = fold(rows, ry.lag),
    fx = fold(cols, rx.lag)
  const wy = run(fy.cell),
    wx = run(fx.cell)
  const clampRun = (r: [number, number], lag: number, min: number, edge: number): [number, number] => {
    const m = (r[0] + r[1]) / 2
    const half = Math.min(lag / 2 - edge, Math.max(min / 2, (r[1] - r[0]) / 2))
    const c = Math.max(half + edge, Math.min(lag - half - edge, m))
    return [c - half, c + half]
  }
  const cx: [number, number] = band ? [1.5, rx.lag - 1.5] : clampRun(wx, rx.lag, 8, 2.5),
    cy = clampRun(wy, ry.lag, 11, 4)
  // storey lines: carried on to the roof, also where the photo only shows sky
  const firstLine = (lo + fy.start) % ry.lag
  let ground = firstLine
  while (ground < 24 || Math.abs(ground + ry.lag - 36) < Math.abs(ground - 36)) ground += ry.lag
  const colX: number[] = []
  for (let x = band ? 0 : fx.start - rx.lag; x < w; x += rx.lag) if (x + cx[0] >= (band ? 1 : 4) && x + cx[1] <= w - (band ? 1 : 4)) colX.push(x)
  // a door-height opening on most storeys of one column: balconies
  const balcony = colX.map((x) => {
    if (band) return false
    const p = Float32Array.from({ length: top - lo }, (_, i) => mean(Math.round(x + cx[0]), Math.round(x + cx[1]), lo + i, lo + i + 1, avg))
    const r = run(fold(p, ry.lag).cell)
    return r[1] - r[0] >= 17 && r[1] - r[0] < ry.lag * 0.9
  })
  const typical = mean(0, w, lo, top)
  const openings: Opening[] = []
  for (let y = ground; y + cy[1] < h - 2; y += ry.lag)
    colX.forEach((x, k) => {
      const X0 = x + cx[0],
        X1 = x + cx[1],
        Y0 = y + cy[0],
        Y1 = y + cy[1]
      // solid wall where the grid would have a window
      if (Y1 < top && mean(Math.round(X0), Math.round(X1), Math.round(Y0), Math.round(Y1), 1) < typical * 0.55) return
      openings.push({ x0: X0 / PX, x1: X1 / PX, y0: balcony[k] ? (y + 1.5) / PX : Y0 / PX, y1: Y1 / PX, balcony: balcony[k] })
    })
  if (openings.length < 4) return null
  const accent = common(0, Math.min(ground, top), wall).c
  // most walls are photographed in shade, some are blown out: bring the brightness to that of the game's own walls
  const gain = Math.min(1.35, Math.max(1, 165 / lum)) * Math.min(1, 222 / Math.max(...wall))
  const paint = wall.map((v) => Math.min(235, v * gain)) as RGB
  return { wall: paint, accent, openings, shop: mean(0, w, 5, 26) > 0.42, ground: ground / PX, sure }
}

// ---- geometry --------------------------------------------------------------------------------------------------
const D = 0.24 // the new front stands this far before the old wall, so windows sit in real recesses

class Builder {
  pos: number[] = []
  nor: number[] = []
  col: number[] = []
  private c = new THREE.Color()
  color(r: number, g: number, b: number, k = 1) {
    this.c.setRGB(Math.min(1, (r / 255) * k), Math.min(1, (g / 255) * k), Math.min(1, (b / 255) * k), THREE.SRGBColorSpace)
    return this
  }
  quad(a: number[], b: number[], c: number[], d: number[], n: number[]) {
    for (const p of [a, b, c, a, c, d]) {
      this.pos.push(p[0], p[1], p[2])
      this.nor.push(n[0], n[1], n[2])
      this.col.push(this.c.r, this.c.g, this.c.b)
    }
  }
  /** facing the street */
  front(x0: number, x1: number, y0: number, y1: number, z: number) {
    if (x1 - x0 > 0.005 && y1 - y0 > 0.005) this.quad([x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z], [0, 0, 1])
  }
  /** box without a back */
  box(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) {
    this.front(x0, x1, y0, y1, z1)
    this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0])
    this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0])
    this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0])
    this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0])
  }
  geometry() {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3))
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3))
    return g
  }
}

const solidMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88 })
const glassMat = new THREE.MeshStandardMaterial({ color: '#26323b', roughness: 0.12, metalness: 0.35 })
const litMat = new THREE.MeshStandardMaterial({ color: '#26323b', roughness: 0.2, metalness: 0.2, emissive: '#ffc983', emissiveIntensity: 0 })
for (const m of [solidMat, glassMat, litMat]) m.userData.noOv = true
/** rooms light up with the rest of the town */
export function lightFacades() {
  litMat.emissiveIntensity = shared.uNight.value * 0.8
}

/** the front as meshes in wall space: x along the wall (left to right from the street), y up from the pavement, z outwards */
export function buildFacade(m: FacadeModel, width: number, height: number, seed: number, door: number | null): THREE.Group {
  const s = new Builder(),
    dark = new Builder(),
    lit = new Builder()
  const [r, g, b] = m.wall
  const light = (r + g + b) / 3 > 150
  const trim = () => (light ? s.color(r, g, b, 0.82) : s.color(r, g, b, 1.35))
  const holes: Opening[] = m.openings.filter((q) => q.y1 < height - 0.25)
  const ground = Math.min(m.ground, height)
  const doorHole: Opening | null = door === null ? null : { x0: door - 1.12, x1: door + 1.12, y0: 0, y1: Math.min(3.2, ground - 0.05), balcony: false }
  const shops: Opening[] = []
  if (m.shop) {
    const n = Math.max(1, Math.round(width / 4.2))
    for (let i = 0; i < n; i++) {
      const x0 = (i * width) / n + 0.25,
        x1 = ((i + 1) * width) / n - 0.25
      if (doorHole && x1 > doorHole.x0 - 0.2 && x0 < doorHole.x1 + 0.2) {
        if (doorHole.x0 - 0.3 - x0 > 1) shops.push({ x0, x1: doorHole.x0 - 0.3, y0: 0.35, y1: ground - 0.85, balcony: false })
        if (x1 - doorHole.x1 - 0.3 > 1) shops.push({ x0: doorHole.x1 + 0.3, x1, y0: 0.35, y1: ground - 0.85, balcony: false })
      } else shops.push({ x0, x1, y0: 0.35, y1: ground - 0.85, balcony: false })
    }
  } else {
    // the ground floor repeats the window columns
    const y = Math.min(...holes.map((q) => q.y0))
    for (const q of holes)
      if (q.y0 === y) {
        const o = { ...q, y0: Math.max(0.9, ground - 2), y1: ground - 0.6, balcony: false }
        if (o.y1 - o.y0 > 0.6 && !(doorHole && o.x1 > doorHole.x0 - 0.1 && o.x0 < doorHole.x1 + 0.1)) shops.push(o)
      }
  }
  const all = [...holes, ...shops, ...(doorHole ? [doorHole] : [])]

  // the wall itself, cut around every opening
  const ys = [...new Set([0, height, ...all.flatMap((q) => [q.y0, q.y1])])].sort((p, q) => p - q)
  s.color(r, g, b)
  for (let i = 0; i + 1 < ys.length; i++) {
    const mid = (ys[i] + ys[i + 1]) / 2
    let x = 0
    for (const q of all.filter((q) => q.y0 < mid && q.y1 > mid).sort((p, q) => p.x0 - q.x0)) {
      s.front(x, q.x0, ys[i], ys[i + 1], D)
      x = Math.max(x, q.x1)
    }
    s.front(x, width, ys[i], ys[i + 1], D)
  }
  s.quad([width, 0, D], [width, 0, 0], [width, height, 0], [width, height, D], [1, 0, 0])
  s.quad([0, 0, 0], [0, 0, D], [0, height, D], [0, height, 0], [-1, 0, 0])
  trim()
  s.box(-0.04, width + 0.04, height - 0.22, height + 0.06, 0, D + 0.14)

  const frame = light ? [236, 236, 232] : [52, 54, 58]
  all.forEach((q, i) => {
    const { x0, x1, y0, y1 } = q
    s.color(r, g, b, 0.9)
    s.quad([x0, y0, D], [x0, y0, 0], [x0, y1, 0], [x0, y1, D], [1, 0, 0])
    s.quad([x1, y0, 0], [x1, y0, D], [x1, y1, D], [x1, y1, 0], [-1, 0, 0])
    s.quad([x0, y1, 0], [x1, y1, 0], [x1, y1, D], [x0, y1, D], [0, -1, 0])
    s.quad([x0, y0, D], [x1, y0, D], [x1, y0, 0], [x0, y0, 0], [0, 1, 0])
    if (q === doorHole) return
    const shop = m.shop && i >= holes.length
    const h = Math.sin(seed * 12.9898 + i * 78.233) * 43758.5453
    ;(h - Math.floor(h) < (shop ? 0.6 : 0.36) ? lit : dark).front(x0, x1, y0, y1, 0.06)
    s.color(frame[0], frame[1], frame[2])
    const f = 0.07
    s.box(x0, x0 + f, y0, y1, 0.06, 0.12)
    s.box(x1 - f, x1, y0, y1, 0.06, 0.12)
    s.box(x0 + f, x1 - f, y1 - f, y1, 0.06, 0.12)
    s.box(x0 + f, x1 - f, y0, y0 + f, 0.06, 0.12)
    const n = Math.max(1, Math.round((x1 - x0) / (shop ? 1.6 : 0.85)))
    for (let k = 1; k < n; k++) {
      const x = x0 + ((x1 - x0) * k) / n
      s.box(x - 0.03, x + 0.03, y0 + f, y1 - f, 0.06, 0.11)
    }
    if (shop) return
    if (q.balcony) {
      const a = Math.max(0, x0 - 0.35),
        e = Math.min(width, x1 + 0.35)
      trim()
      s.box(a, e, y0 - 0.16, y0, 0, D + 1.05)
      s.color(frame[0], frame[1], frame[2], 0.8)
      s.box(a, e, y0 + 0.95, y0 + 1.01, D + 0.99, D + 1.05)
      for (const x of [a, e - 0.05]) s.box(x, x + 0.05, y0 + 0.95, y0 + 1.01, D, D + 1.05)
      const bars = Math.round((e - a) / 0.16)
      for (let k = 0; k <= bars; k++) {
        const x = a + ((e - a - 0.03) * k) / bars
        s.box(x, x + 0.03, y0, y0 + 0.95, D + 1.0, D + 1.03)
      }
    } else {
      trim()
      s.box(x0 - 0.08, x1 + 0.08, y0 - 0.09, y0, D, D + 0.12)
    }
  })
  if (m.shop) {
    s.color(m.accent[0], m.accent[1], m.accent[2])
    s.box(0.1, width - 0.1, ground - 0.7, ground - 0.1, D, D + 0.16)
  }
  const out = new THREE.Group()
  for (const [q, mat] of [
    [s, solidMat],
    [dark, glassMat],
    [lit, litMat],
  ] as const) {
    if (!q.pos.length) continue
    const mesh = new THREE.Mesh(q.geometry(), mat)
    mesh.receiveShadow = true
    mesh.castShadow = q === s
    out.add(mesh)
  }
  return out
}
