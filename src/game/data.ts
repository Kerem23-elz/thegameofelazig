import { loadPeople } from './people'
import { fetchVillages, loadVillages, type Village } from './villages'
import type { Rivers } from './river'
import { fbm2, smoothstep } from './util'
export interface RoadData {
  c: number // 0 trunk .. 5 service
  w: number
  o: number // oneway: 1 forward, -1 reverse, 0 two-way
  p: number[]
  n?: string
  /** 1: OpenStreetMap has no name for it, n is a number we gave it inside its neighbourhood */
  g?: number
  b?: number
  u?: number
  /** country road of a village: 1 asphalt without pavement, 2 gravel */
  k?: 1 | 2
}
export interface BuildingData {
  p: number[]
  l: number
  t?: number
  n?: string
}
export interface PoiData {
  n: string
  k: string
  x: number
  z: number
  m?: number
  b?: string
}
export interface AreaData {
  t: string
  p: number[]
  /** width of a river, metres */
  w?: number
  n?: string
}
export interface PlaceData {
  n: string
  k: string
  x: number
  z: number
}
export interface WorldData {
  origin: { lat: number; lon: number }
  bounds: { x0: number; x1: number; z0: number; z1: number }
  roads: RoadData[]
  buildings: BuildingData[]
  pois: PoiData[]
  areas: AreaData[]
  landmarks?: { n: string; a: string; x: number; z: number; src: string }[]
  places: PlaceData[]
  /** villages and hamlets (public/data/koyler.json) */
  villages?: Village[]
  /** ilçe blokları (merkez dışındaki kasabalar) ve gerçek Merkez haritasının sınırı */
  districts?: { id: string; n: string; x: number; z: number; h: number }[]
  merkez?: { x0: number; x1: number; z0: number; z1: number }
  elev: { n: number; data: number[] }
}

/** the city and the bodies of its people arrive together */
export async function loadWorldData(onProgress?: (p: number) => void): Promise<WorldData> {
  const villages = fetchVillages()
  const [d] = await Promise.all([loadCity(onProgress), loadPeople()])
  await loadVillages(d, villages)
  return d
}
async function loadCity(onProgress?: (p: number) => void): Promise<WorldData> {
  const res = await fetch(import.meta.env.BASE_URL + 'data/elazig.json?v=8')
  const total = Number(res.headers.get('content-length')) || 0
  if (!res.body || !total) return res.json()
  const reader = res.body.getReader()
  const chunks: Uint8Array[] = []
  let got = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    chunks.push(value)
    got += value.length
    onProgress?.(Math.min(1, got / total))
  }
  const buf = new Uint8Array(got)
  let o = 0
  for (const c of chunks) {
    buf.set(c, o)
    o += c.length
  }
  return JSON.parse(new TextDecoder().decode(buf))
}

export class Heightfield {
  readonly x0: number
  readonly z0: number
  readonly dx: number
  readonly dz: number
  constructor(
    private n: number,
    private data: Float32Array,
    public bounds: WorldData['bounds'],
  ) {
    this.x0 = bounds.x0
    this.z0 = bounds.z0
    this.dx = (bounds.x1 - bounds.x0) / (n - 1)
    this.dz = (bounds.z1 - bounds.z0) / (n - 1)
  }
  private g(i: number, j: number) {
    const n = this.n
    i = i < 0 ? 0 : i >= n ? n - 1 : i
    j = j < 0 ? 0 : j >= n ? n - 1 : j
    return this.data[j * n + i]
  }
  at(x: number, z: number): number {
    const b = this.bounds
    if (x < b.x0 || x > b.x1 || z < b.z0 || z > b.z1) return this.farAt(x, z)
    let v = this.inner(x, z)
    if (this.patches.length) v = this.applyPatches(x, z, v)
    if (this.lake) v = this.applyLake(x, z, v)
    return this.rivers ? this.rivers.carve(x, z, v) : v
  }
  /** Fırat and Murat: they cut their valley into the ground */
  rivers: Rivers | null = null
  /** level of the open water here, or null on dry land; margin as in inLake */
  waterAt(x: number, z: number, margin = 0): number | null {
    if (this.lake && this.lakeDist(x, z) > -margin) return this.lake.W
    const r = this.rivers?.near(x, z)
    return r && r.d > -margin ? r.y : null
  }
  /** the same ground, but with the decks of the river bridges on it: for whatever drives or walks */
  driving(): Heightfield {
    const o = Object.create(this) as Heightfield
    o.at = (x, z) => this.rivers?.deckAt(x, z) ?? this.at(x, z)
    return o
  }
  /** Hazar Gölü: one big irregular basin. Ground is graded to the water level W around the shore and drops D metres into the lake. */
  lake: { cx: number; cz: number; a: number; b: number; W: number; D: number; sIn: number; sOut: number } | null = null
  /** metres inside the shoreline (negative on land); -1e9 when clearly away from the lake */
  lakeDist(x: number, z: number): number {
    const L = this.lake
    if (!L) return -1e9
    const nx = (x - L.cx) / L.a,
      nz = (z - L.cz) / L.b
    const rho = Math.hypot(nx, nz)
    if (rho > 1.5) return -1e9
    const th = Math.atan2(nz, nx)
    const f = 1 + 0.09 * Math.sin(3 * th + 1) + 0.06 * Math.sin(5 * th + 2) + 0.03 * Math.sin(9 * th) + 0.025 * Math.sin(13 * th + 4)
    return (f - rho) * Math.sqrt(L.a * L.b)
  }
  private applyLake(x: number, z: number, v: number): number {
    const L = this.lake!
    const s = this.lakeDist(x, z)
    if (s <= -L.sOut) return v
    if (s < 0) return v + (L.W - v) * smoothstep(-L.sOut, 0, s)
    return L.W - L.D * smoothstep(0, L.sIn, s)
  }
  /** true when the point is under the lake (plus a margin in metres) */
  inLake(x: number, z: number, margin = 0): boolean {
    if (this.lake !== null && this.lakeDist(x, z) > -margin) return true
    return this.rivers !== null && this.rivers.near(x, z).d > -Math.min(margin, 9)
  }
  /** hand-shaped ground under nature landmarks: a flat pad (optionally with a lake basin) that blends into the surrounding slope */
  patches: { cx: number; cz: number; R: number; B: number; P: number; rb: number; d: number }[] = []
  private patchCells = new Map<number, Heightfield['patches']>()
  private patchN = 0
  /** the patches that reach into the 250 m square of this place */
  private patchesAt(x: number, z: number) {
    const S = 250
    if (this.patchN !== this.patches.length) {
      this.patchN = this.patches.length
      this.patchCells.clear()
      for (const p of this.patches) {
        const r = p.R + p.B
        for (let i = Math.floor((p.cx - r) / S); i <= Math.floor((p.cx + r) / S); i++)
          for (let j = Math.floor((p.cz - r) / S); j <= Math.floor((p.cz + r) / S); j++) {
            const k = i * 65536 + j,
              l = this.patchCells.get(k)
            if (l) l.push(p)
            else this.patchCells.set(k, [p])
          }
      }
    }
    return this.patchCells.get(Math.floor(x / S) * 65536 + Math.floor(z / S))
  }
  private applyPatches(x: number, z: number, v: number): number {
    const near = this.patchesAt(x, z)
    if (!near) return v
    for (const p of near) {
      const r = Math.hypot(x - p.cx, z - p.cz)
      if (r >= p.R + p.B) continue
      const s = smoothstep(p.R, p.R + p.B, r)
      const dip = p.d > 0 ? p.d * (1 - smoothstep(p.rb - 10, p.rb + 4, r)) : 0
      v = (p.P - dip) * (1 - s) + v * s
    }
    return v
  }
  /** terrain beyond the mapped area: the mountain ring the far-terrain mesh draws, so cars cannot drive through it */
  farAt(x: number, z: number): number {
    const b = this.bounds
    const qx = Math.min(b.x1, Math.max(b.x0, x)),
      qz = Math.min(b.z1, Math.max(b.z0, z))
    const outside = Math.hypot(x - qx, z - qz)
    const edgeH = this.inner(qx, qz)
    const ridge = fbm2(x * 0.00012 + 3, z * 0.00012 + 9, 5)
    const rise = smoothstep(500, 9000, outside) * (250 + 1500 * ridge * ridge * 2) + smoothstep(0, 1200, outside) * 40 * fbm2(x * 0.001, z * 0.001, 3)
    return edgeH - 3 * smoothstep(0, 60, outside) + rise
  }
  private inner(x: number, z: number): number {
    const fx = (x - this.x0) / this.dx
    const fz = (z - this.z0) / this.dz
    const i = Math.floor(fx),
      j = Math.floor(fz)
    const tx = fx - i,
      tz = fz - j
    const row = (jj: number) => cubic(this.g(i - 1, jj), this.g(i, jj), this.g(i + 1, jj), this.g(i + 2, jj), tx)
    return cubic(row(j - 1), row(j), row(j + 1), row(j + 2), tz)
  }
  /** level a rotated rectangle (centre cx,cz, half sizes hw,hl, rotation ang) to height y, blending into the slope over `margin` metres */
  flatten(cx: number, cz: number, ang: number, hw: number, hl: number, y: number, margin: number) {
    const ca = Math.cos(ang),
      sa = Math.sin(ang)
    const r = Math.hypot(hw, hl) + margin
    const i0 = Math.max(0, Math.floor((cx - r - this.x0) / this.dx)),
      i1 = Math.min(this.n - 1, Math.ceil((cx + r - this.x0) / this.dx))
    const j0 = Math.max(0, Math.floor((cz - r - this.z0) / this.dz)),
      j1 = Math.min(this.n - 1, Math.ceil((cz + r - this.z0) / this.dz))
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        const px = this.x0 + i * this.dx - cx,
          pz = this.z0 + j * this.dz - cz
        const lx = Math.abs(px * ca + pz * sa),
          lz = Math.abs(-px * sa + pz * ca)
        const ox = Math.max(0, lx - hw),
          oz = Math.max(0, lz - hl)
        const t = Math.min(1, Math.hypot(ox, oz) / margin)
        if (t >= 1) continue
        const w = 1 - t * t * (3 - 2 * t)
        const k = j * this.n + i
        this.data[k] += (y - this.data[k]) * w
      }
  }
  slope(x: number, z: number): [number, number] {
    const e = 2
    return [(this.at(x + e, z) - this.at(x - e, z)) / (2 * e), (this.at(x, z + e) - this.at(x, z - e)) / (2 * e)]
  }
}
function cubic(a: number, b: number, c: number, d: number, t: number) {
  return b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)))
}

export function pointInPoly(p: number[], x: number, z: number): boolean {
  let inside = false
  const n = p.length / 2
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const xi = p[i * 2],
      zi = p[i * 2 + 1],
      xj = p[j * 2],
      zj = p[j * 2 + 1]
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside
  }
  return inside
}

export function polyCentroid(p: number[]): [number, number] {
  let x = 0,
    z = 0
  const n = p.length / 2
  for (let i = 0; i < n; i++) {
    x += p[i * 2]
    z += p[i * 2 + 1]
  }
  return [x / n, z / n]
}

export function hash(n: number) {
  n = Math.sin(n * 127.1 + 311.7) * 43758.5453
  return n - Math.floor(n)
}

export function mulberry(seed: number) {
  return () => {
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Uniform grid hash for items with integer ids. */
export class SpatialGrid {
  private cells = new Map<number, number[]>()
  private scratch = new Set<number>()
  constructor(public cell: number) {}
  private key(cx: number, cz: number) {
    return (cx + 32768) * 65536 + (cz + 32768)
  }
  insertBox(id: number, x0: number, z0: number, x1: number, z1: number) {
    const c = this.cell
    for (let cx = Math.floor(x0 / c); cx <= Math.floor(x1 / c); cx++)
      for (let cz = Math.floor(z0 / c); cz <= Math.floor(z1 / c); cz++) {
        const k = this.key(cx, cz)
        const a = this.cells.get(k)
        if (a) a.push(id)
        else this.cells.set(k, [id])
      }
  }
  insertPoint(id: number, x: number, z: number) {
    this.insertBox(id, x, z, x, z)
  }
  query(x0: number, z0: number, x1: number, z1: number, out: number[] = [], seen?: Set<number>): number[] {
    const c = this.cell
    if (!seen && Math.floor(x0 / c) === Math.floor(x1 / c) && Math.floor(z0 / c) === Math.floor(z1 / c)) {
      // one cell holds nothing twice
      const a = this.cells.get(this.key(Math.floor(x0 / c), Math.floor(z0 / c)))
      if (a) for (const id of a) out.push(id)
      return out
    }
    const s = seen ?? this.scratch
    if (!seen) s.clear()
    for (let cx = Math.floor(x0 / c); cx <= Math.floor(x1 / c); cx++)
      for (let cz = Math.floor(z0 / c); cz <= Math.floor(z1 / c); cz++) {
        const a = this.cells.get(this.key(cx, cz))
        if (!a) continue
        for (const id of a)
          if (!s.has(id)) {
            s.add(id)
            out.push(id)
          }
      }
    return out
  }
}

export function polyArea(p: number[]): number {
  let a = 0
  const n = p.length / 2
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n
    a += p[i * 2] * p[j * 2 + 1] - p[j * 2] * p[i * 2 + 1]
  }
  return Math.abs(a / 2)
}
