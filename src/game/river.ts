import * as THREE from 'three'
import type { Heightfield, RoadData, WorldData } from './data'
import { surface } from '../graphics/surfaces'
import { RIVER_MID, riverWater } from '../graphics/water'

/**
 * Fırat (Euphrates) below Keban Dam and Murat, its eastern arm, at Palu. Both follow the line OpenStreetMap gives them; where
 * that line is cut off at the edge of a town's map they run on through a gorge to the edge of the world.
 * The ground is only ever lowered: banks that already stand at the water keep their shape.
 */
interface Course {
  n: string
  p: number[] // x, z every ~30 m
  s: number[] // metres from the start
  w: number[] // half width
  y: number[] // water level, never rising downstream
}
const CELL = 64
const REACH = 340 // how far from the water the banks can reach
const BANK = 0.62 // steepness of the gorge

export interface Deck {
  ax: number
  az: number
  bx: number
  bz: number
  hw: number
  ya: number
  yb: number
}

export class Rivers {
  courses: Course[] = []
  decks: Deck[] = []
  private grid = new Map<number, number[]>()
  private gap = [0, 0]

  add(n: string, raw: number[], half: number, y0: number, y1: number, taper = 0) {
    // even steps, bends rounded off
    const pts: number[] = []
    let carry = 0
    for (let i = 0; i + 3 < raw.length; i += 2) {
      const dx = raw[i + 2] - raw[i],
        dz = raw[i + 3] - raw[i + 1],
        l = Math.hypot(dx, dz)
      let d = carry
      for (; d < l; d += 30) pts.push(raw[i] + (dx * d) / l, raw[i + 1] + (dz * d) / l)
      carry = d - l
    }
    for (let k = 0; k < 4; k++) for (let i = 2; i + 3 < pts.length; i++) pts[i] = pts[i] * 0.5 + (pts[i - 2] + pts[i + 2]) * 0.25
    const c: Course = { n, p: pts, s: [], w: [], y: [] }
    let s = 0
    for (let i = 0; i < pts.length; i += 2) {
      if (i) s += Math.hypot(pts[i] - pts[i - 2], pts[i + 1] - pts[i - 1])
      c.s.push(s)
    }
    c.s.forEach((v) => {
      const t = v / s
      c.w.push(half * (1 + 0.16 * Math.sin(v / 210) + 0.1 * Math.sin(v / 87 + 2)) * (taper ? Math.min(1, (s - v) / taper) : 1))
      c.y.push(y0 + (y1 - y0) * t)
    })
    const ci = this.courses.length
    this.courses.push(c)
    for (let i = 0; i + 1 < c.s.length; i++) {
      const x0 = Math.min(pts[i * 2], pts[i * 2 + 2]) - REACH,
        x1 = Math.max(pts[i * 2], pts[i * 2 + 2]) + REACH,
        z0 = Math.min(pts[i * 2 + 1], pts[i * 2 + 3]) - REACH,
        z1 = Math.max(pts[i * 2 + 1], pts[i * 2 + 3]) + REACH
      for (let a = Math.floor(x0 / CELL); a <= Math.floor(x1 / CELL); a++)
        for (let b = Math.floor(z0 / CELL); b <= Math.floor(z1 / CELL); b++) {
          const k = (a + 4096) * 8192 + b + 4096
          const l = this.grid.get(k)
          if (l) l.push(ci * 4096 + i)
          else this.grid.set(k, [ci * 4096 + i])
        }
    }
    if (!ci) this.gap = [Math.max(...pts.filter((_, i) => !(i % 2))) + REACH, 1e9]
    else this.gap[1] = Math.min(...pts.filter((_, i) => !(i % 2))) - REACH
  }

  private hit = { d: -1e9, y: 0, c: 0, i: 0, t: 0 }
  /** metres inside the bank (negative on land), with the water level there; d = -1e9 far from any river */
  near(x: number, z: number) {
    const h = this.hit
    h.d = -1e9
    if (x > this.gap[0] && x < this.gap[1]) return h // the whole middle of the province has no big river
    const l = this.grid.get((Math.floor(x / CELL) + 4096) * 8192 + Math.floor(z / CELL) + 4096)
    if (!l) return h
    for (const q of l) {
      const c = this.courses[q >> 12],
        i = q & 4095
      const ax = c.p[i * 2],
        az = c.p[i * 2 + 1],
        dx = c.p[i * 2 + 2] - ax,
        dz = c.p[i * 2 + 3] - az
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)))
      const d = c.w[i] + (c.w[i + 1] - c.w[i]) * t - Math.hypot(ax + dx * t - x, az + dz * t - z)
      if (d > h.d) {
        h.d = d
        h.y = c.y[i] + (c.y[i + 1] - c.y[i]) * t
        h.c = q >> 12
        h.i = i
        h.t = t
      }
    }
    return h
  }
  carve(x: number, z: number, v: number): number {
    const h = this.near(x, z)
    if (h.d < -REACH) return v
    if (h.d >= 0) return Math.min(v, h.y - 0.25 - 6.5 * (1 - Math.exp(-h.d / 9)))
    // a strip of shingle, then the slope
    const o = -h.d
    return Math.min(v, h.y - 0.25 + Math.min(o, 7) * 0.13 + Math.max(0, o - 7) * BANK)
  }

  /** bridges over the water: what drives on them must not drive on the river bed */
  bridges(roads: RoadData[], hf: Heightfield) {
    for (const r of roads) {
      if (!r.b) continue
      const p = r.p,
        n = p.length
      let over = false
      for (let i = 0; i + 3 < n && !over; i += 2) for (let k = 0; k <= 8 && !over; k++) over = this.near(p[i] + ((p[i + 2] - p[i]) * k) / 8, p[i + 1] + ((p[i + 3] - p[i + 1]) * k) / 8).d > 0
      if (!over) continue
      const ya = hf.at(p[0], p[1]) + 0.3,
        yb = hf.at(p[n - 2], p[n - 1]) + 0.3
      let L = 0
      for (let i = 0; i + 3 < n; i += 2) L += Math.hypot(p[i + 2] - p[i], p[i + 3] - p[i + 1])
      let s = 0
      for (let i = 0; i + 3 < n; i += 2) {
        const l = Math.hypot(p[i + 2] - p[i], p[i + 3] - p[i + 1])
        this.decks.push({ ax: p[i], az: p[i + 1], bx: p[i + 2], bz: p[i + 3], hw: r.w / 2 + 1.1, ya: ya + ((yb - ya) * s) / L, yb: ya + ((yb - ya) * (s + l)) / L })
        s += l
      }
    }
  }
  deckAt(x: number, z: number): number | null {
    for (const d of this.decks) {
      const dx = d.bx - d.ax,
        dz = d.bz - d.az,
        l2 = dx * dx + dz * dz
      const t = ((x - d.ax) * dx + (z - d.az) * dz) / l2
      if (t < -0.02 || t > 1.02) continue
      if (Math.abs((x - d.ax) * dz - (z - d.az) * dx) / Math.sqrt(l2) < d.hw) return d.ya + (d.yb - d.ya) * t
    }
    return null
  }
}

/** the real lines out of the map data, trimmed to where they are true, plus the way out to the edge of the world */
export function makeRivers(data: WorldData): Rivers {
  const R = new Rivers()
  const longest = (n: string) => data.areas.filter((a) => a.t === 'river' && a.n === n).sort((a, b) => b.p.length - a.p.length)[0]
  const cut = (p: number[], from: [number, number], to: [number, number]) => {
    const at = (q: [number, number]) => {
      let b = 0,
        bd = 1e9
      for (let i = 0; i < p.length; i += 2) {
        const d = Math.hypot(p[i] - q[0], p[i + 1] - q[1])
        if (d < bd) (bd = d), (b = i)
      }
      return b
    }
    return p.slice(at(from), at(to) + 2)
  }
  const f = longest('Fırat')
  if (f) {
    const a = cut(f.p, [-9597, -3844], [-11438, -3923]),
      b = cut(f.p, [-11492, -3013], [-11250, -2059])
    // between the two pieces the river swings round just outside the mapped square
    const p = [-9546, -3872, ...a, -11600, -3820, -11690, -3560, -11680, -3280, ...b, -11300, -1850, -11520, -1660, -12000, -1560, -12700, -1520, -13600, -1500]
    R.add('Fırat Nehri', p, 44, 691.5, 684)
    f.p = p
    f.w = 88
  }
  const m = longest('Murat Nehri')
  if (m) {
    const p = [19800, -2260, 19000, -2250, 18200, -2130, 17600, -2010, ...cut(m.p, [17250, -1968], [13855, 125]), 13740, 95]
    // of the many passes of the raw line along the edge of its square only the piece above is the river
    R.add('Murat Nehri', p, 40, 868, 855.5, 260)
    m.p = p
    m.w = 80
  }
  return R
}

export function buildRivers(R: Rivers, hf: Heightfield): THREE.Group {
  const g = new THREE.Group()
  g.name = 'st:rivers'
  const mid = R.courses[0]
  if (mid) RIVER_MID.set(mid.p[60], mid.p[61])
  for (const c of R.courses) {
    const n = c.s.length
    const across = [-1.3, -1.12, -1.0, -0.94, -0.84, -0.66, -0.36, 0, 0.36, 0.66, 0.84, 0.94, 1.0, 1.12, 1.3]
    for (let from = 0; from < n - 1; from += 16) {
      const to = Math.min(n - 1, from + 16)
      const pos: number[] = [],
        nor: number[] = [],
        col: number[] = [],
        riv: number[] = [],
        idx: number[] = []
      for (let i = from; i <= to; i++) {
        const a = Math.max(0, i - 1),
          b = Math.min(n - 1, i + 1)
        let tx = c.p[b * 2] - c.p[a * 2],
          tz = c.p[b * 2 + 1] - c.p[a * 2 + 1]
        const l = Math.hypot(tx, tz) || 1
        tx /= l
        tz /= l
        for (const q of across) {
          const o = q * (c.w[i] + 2)
          const x = c.p[i * 2] - tz * o,
            z = c.p[i * 2 + 1] + tx * o
          pos.push(x, c.y[i], z)
          nor.push(0, 1, 0)
          col.push(1, 1, 1, Math.max(0, Math.min(1, (R.near(x, z).d + 1.6) / 60)))
          riv.push(o, c.s[i], tx, tz)
        }
      }
      const W = across.length
      for (let i = 0; i < to - from; i++) for (let k = 0; k + 1 < W; k++) {
        const a = i * W + k
        idx.push(a, a + 1, a + W, a + 1, a + W + 1, a + W)
      }
      const geo = new THREE.BufferGeometry()
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
      geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 4))
      geo.setAttribute('aRiv', new THREE.Float32BufferAttribute(riv, 4))
      geo.setIndex(idx)
      const m = new THREE.Mesh(geo, riverWater())
      m.renderOrder = 2
      g.add(m)
    }
  }
  // piers and railings of the bridges
  const concrete = surface('plaster', '#aaa69b'),
    steel = new THREE.MeshStandardMaterial({ color: '#8d979d', roughness: 0.4, metalness: 0.6 })
  for (const d of R.decks) {
    const dx = d.bx - d.ax,
      dz = d.bz - d.az,
      l = Math.hypot(dx, dz)
    if (l < 1) continue
    const ry = Math.atan2(dx, dz),
      pitch = -Math.atan2(d.yb - d.ya, l)
    const put = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, rx = pitch) => {
      const m = new THREE.Mesh(geo, mat)
      m.position.set(x, y, z)
      m.rotation.set(rx, ry, 0, 'YXZ')
      m.castShadow = m.receiveShadow = true
      g.add(m)
    }
    const mx = (d.ax + d.bx) / 2,
      mz = (d.az + d.bz) / 2,
      my = (d.ya + d.yb) / 2
    put(new THREE.BoxGeometry(d.hw * 2 + 0.7, 1.3, l + 0.3), concrete, mx, my - 0.72, mz)
    for (const s of [-1, 1]) {
      const ox = Math.cos(ry) * (d.hw + 0.1) * s,
        oz = -Math.sin(ry) * (d.hw + 0.1) * s
      put(new THREE.BoxGeometry(0.34, 0.55, l + 0.3), concrete, mx + ox, my + 0.2, mz + oz)
      put(new THREE.BoxGeometry(0.09, 0.09, l), steel, mx + ox, my + 1.05, mz + oz)
      for (let q = 1.5; q < l; q += 3) {
        const t = q / l
        put(new THREE.BoxGeometry(0.08, 0.7, 0.08), steel, d.ax + dx * t + ox, d.ya + (d.yb - d.ya) * t + 0.75, d.az + dz * t + oz, 0)
      }
    }
    const k = Math.max(1, Math.round(l / 32))
    for (let i = 0; i < k; i++) {
      const t = (i + 0.5) / k
      const x = d.ax + dx * t,
        z = d.az + dz * t,
        top = d.ya + (d.yb - d.ya) * t - 1.3,
        bot = hf.at(x, z) - 1
      if (top - bot > 2.5) put(new THREE.BoxGeometry(d.hw * 1.5, top - bot, 2.2), concrete, x, (top + bot) / 2, z, 0)
    }
  }
  return g
}
