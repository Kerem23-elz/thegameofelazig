import * as THREE from 'three'
import { surface } from '../graphics/surfaces'
import { mulberry, type Heightfield, type PlaceData, type RoadData, type WorldData } from './data'
import { crownGeometry, leafMaterial, leafTexture } from './props'
import type { BuildingIndex, RoadIndex } from './roadnet'
import { shared } from './shared'
import type { NpcDef } from './shops'
import { later } from './streaming'
import { makeCanvas } from './util'

/**
 * The villages of the province (scripts/villages.mjs): real street plans and, where OpenStreetMap knows them, real houses.
 * Mapillary has photos of two villages only (Meşeli and Salkaya); the kinds of houses, the walls of rough stone, the pale
 * summer ground and the poles along the road are modelled after those. Nothing here exists until somebody comes near.
 */
interface Raw {
  labels: PlaceData[]
  villages: { n: string; d: string; k: number; x: number; z: number; r: number; e?: 1; m?: 1; h: number[]; s: (number | string)[][] }[]
  links: (number | string)[][]
}
export interface House {
  x: number
  z: number
  w: number
  l: number
  a: number
  /** 0 house, 1 mosque, 2 school, 3 barn */
  t: number
  f: number
}
export interface Village {
  n: string
  /** its district */
  d: string
  /** a hamlet belongs to a village and has neither mosque nor muhtar */
  hamlet: boolean
  x: number
  z: number
  r: number
  homes: House[]
  roads: RoadData[]
}

/** unpacks the file into the world: streets, names and houses */
export async function loadVillages(data: WorldData, file: Promise<Raw | null>): Promise<void> {
  const raw = await file
  data.villages = []
  if (!raw) return
  const have = new Set(data.places.map((p) => p.n))
  for (const p of raw.labels) if (!have.has(p.n)) data.places.push(p)
  for (const v of raw.villages) {
    const homes: House[] = []
    for (let i = 0; i < v.h.length; i += 7) homes.push({ x: v.x + v.h[i] / 10, z: v.z + v.h[i + 1] / 10, w: v.h[i + 2] / 10, l: v.h[i + 3] / 10, a: v.h[i + 4] / 100, t: v.h[i + 5], f: v.h[i + 6] })
    const roads = v.s.map((s): RoadData => {
      const p: number[] = []
      for (let i = 3; i < s.length; i += 2) p.push(Math.round(v.x * 10 + (s[i] as number)) / 10, Math.round(v.z * 10 + (s[i + 1] as number)) / 10)
      return { c: 5, w: (s[0] as number) / 10, o: 0, k: s[1] ? 2 : 1, p, ...(s[2] ? { n: s[2] as string } : { n: v.n + ' Köy Yolu', g: 1 }) }
    })
    for (const r of roads) data.roads.push(r)
    data.villages.push({ n: v.n, d: v.d, hamlet: v.k === 1, x: v.x, z: v.z, r: v.r, homes, roads })
    data.places.push({ n: v.m ? `${v.n} (${v.d})` : v.n, k: v.k ? 'hamlet' : 'village', x: v.x, z: v.z })
  }
  for (const l of raw.links) data.roads.push({ c: 5, w: 5.4, o: 0, k: 1, n: l[0] + ' Köy Yolu', g: 1, p: l.slice(1).map((q) => (q as number) / 10) })
}
export const fetchVillages = (): Promise<Raw | null> =>
  fetch(import.meta.env.BASE_URL + 'data/koyler.json?v=1')
    .then((r) => (r.ok ? r.json() : null))
    .catch(() => null)

// ---- materials: a handful, shared by all villages --------------------------------------------------------------------
type Mat = 'wall' | 'stone' | 'tile' | 'tin' | 'paint' | 'glass'
let mats: Record<Mat, THREE.MeshStandardMaterial> | null = null
function stoneTexture(): THREE.CanvasTexture {
  // rough field stones in pale mortar, 2 m to the tile
  const S = 512
  const [c, g] = makeCanvas(S, S)
  const r = mulberry(23)
  g.fillStyle = '#a39a88'
  g.fillRect(0, 0, S, S)
  for (let row = 0, y = 0; row < 12; row++, y += S / 12)
    for (let x = -r() * 30; x < S; ) {
      const w = 34 + r() * 46,
        v = 140 + r() * 66,
        warm = r() * 18
      g.fillStyle = `rgb(${v + warm},${v + warm * 0.4 - 4},${v - 20})`
      for (const o of [0, S]) {
        g.beginPath()
        g.roundRect(x + 2 - o, y + 2 + r() * 2, w - 5, S / 12 - 5 - r() * 4, 7 + r() * 5)
        g.fill()
      }
      x += w
    }
  for (let i = 0; i < 9000; i++) {
    g.fillStyle = r() > 0.5 ? 'rgba(255,250,235,.08)' : 'rgba(20,14,6,.12)'
    g.fillRect(r() * S, r() * S, 2, 2)
  }
  const t = new THREE.CanvasTexture(c)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return t
}
function tinTexture(): THREE.CanvasTexture {
  const [c, g] = makeCanvas(256, 256)
  const r = mulberry(8)
  for (let x = 0; x < 256; x++) {
    const v = 176 + 62 * Math.sin((x / 256) * Math.PI * 2 * 8)
    g.fillStyle = `rgb(${v},${v},${v})`
    g.fillRect(x, 0, 1, 256)
  }
  for (let i = 0; i < 46; i++) {
    g.fillStyle = `rgba(${110 + r() * 40},${62 + r() * 20},34,${0.05 + r() * 0.12})`
    g.fillRect(r() * 256, r() * 256, 3 + r() * 14, 20 + r() * 90)
  }
  const t = new THREE.CanvasTexture(c)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return t
}
function materials() {
  if (mats) return mats
  const tint = (m: THREE.MeshStandardMaterial) => {
    const q = m.clone()
    q.vertexColors = true
    return q
  }
  const st = stoneTexture()
  const glass = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.12, metalness: 0.2 })
  glass.onBeforeCompile = (sh) => {
    sh.uniforms.uNight = shared.uNight
    // the red of the vertex colour says whether somebody is at home in the evening
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uNight;')
      .replace('#include <color_fragment>', 'float vOn = step(0.5, vColor.r); diffuseColor.rgb = vec3(0.045, 0.06, 0.075);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(1.0, 0.72, 0.38) * vOn * uNight * 0.9;')
  }
  mats = {
    wall: tint(surface('plaster', '#ffffff')),
    stone: new THREE.MeshStandardMaterial({ map: st, bumpMap: st, bumpScale: 2.5, roughness: 0.95, vertexColors: true }),
    tile: tint(surface('tile', '#ffffff')),
    tin: new THREE.MeshStandardMaterial({ map: tinTexture(), roughness: 0.5, metalness: 0.35, vertexColors: true, side: THREE.DoubleSide }),
    paint: new THREE.MeshStandardMaterial({ roughness: 0.85, vertexColors: true, side: THREE.DoubleSide }),
    glass,
  }
  return mats
}

// ---- geometry --------------------------------------------------------------------------------------------------------
type V3 = [number, number, number]
class Part {
  pos: number[] = []
  nor: number[] = []
  uv: number[] = []
  col: number[] = []
  idx: number[] = []
}
const col = new THREE.Color()
const colours = new Map<string, V3>()
const rgb = (h: string): V3 => {
  let c = colours.get(h)
  if (!c) {
    col.set(h)
    colours.set(h, (c = [col.r, col.g, col.b]))
  }
  return c
}
/** builds in the frame of one house: x along its front, z out of the front door, y up from its floor */
class Mason {
  parts: Record<Mat, Part> = { wall: new Part(), stone: new Part(), tile: new Part(), tin: new Part(), paint: new Part(), glass: new Part() }
  private ox = 0
  oy = 0
  private oz = 0
  private c = 1
  private s = 0
  /** metres of wall to one tile of texture */
  private static SIZE: Record<Mat, number> = { wall: 2.4, stone: 2, tile: 2.2, tin: 1.6, paint: 1, glass: 1 }
  at(x: number, y: number, z: number, yaw: number) {
    this.ox = x
    this.oy = y
    this.oz = z
    this.c = Math.cos(yaw)
    this.s = Math.sin(yaw)
    return this
  }
  world(x: number, z: number): [number, number] {
    return [this.ox + x * this.c + z * this.s, this.oz - x * this.s + z * this.c]
  }
  /** flat polygon, corners anticlockwise seen from its outside */
  face(m: Mat, hex: string, ...p: V3[]) {
    const P = this.parts[m],
      b = P.pos.length / 3,
      [r, g, bl] = rgb(hex),
      k = Mason.SIZE[m]
    const [a, q, e] = p
    const ux = q[0] - a[0], uy = q[1] - a[1], uz = q[2] - a[2]
    const vx = e[0] - a[0], vy = e[1] - a[1], vz = e[2] - a[2]
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx
    const nl = Math.hypot(nx, ny, nz) || 1
    nx /= nl
    ny /= nl
    nz /= nl
    const ul = Math.hypot(ux, uy, uz) || 1
    const tx = ux / ul, ty = uy / ul, tz = uz / ul
    const wx = ny * tz - nz * ty, wy = nz * tx - nx * tz, wz = nx * ty - ny * tx
    const wn = [nx * this.c + nz * this.s, ny, -nx * this.s + nz * this.c]
    for (const [x, y, z] of p) {
      const [X, Z] = this.world(x, z)
      P.pos.push(X, this.oy + y, Z)
      P.nor.push(wn[0], wn[1], wn[2])
      P.uv.push((x * tx + y * ty + z * tz) / k, (x * wx + y * wy + z * wz) / k)
      P.col.push(r, g, bl)
    }
    for (let i = 2; i < p.length; i++) P.idx.push(b, b + i - 1, b + i)
  }
  box(m: Mat, hex: string, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, lid = true, floor = false) {
    this.face(m, hex, [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1])
    this.face(m, hex, [x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0])
    this.face(m, hex, [x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1])
    this.face(m, hex, [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0])
    if (lid) this.face(m, hex, [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0])
    if (floor) this.face(m, hex, [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1])
  }
  /** upright round thing; r1 at the top */
  tube(m: Mat, hex: string, x: number, z: number, y0: number, y1: number, r0: number, r1: number, n = 8, lid = true) {
    const p = (i: number, r: number, y: number): V3 => [x + Math.cos((i / n) * 6.2832) * r, y, z - Math.sin((i / n) * 6.2832) * r]
    for (let i = 0; i < n; i++) {
      if (r1 > 0.01) this.face(m, hex, p(i, r0, y0), p(i + 1, r0, y0), p(i + 1, r1, y1), p(i, r1, y1))
      else this.face(m, hex, p(i, r0, y0), p(i + 1, r0, y0), p(i, 0, y1))
    }
    if (lid && r1 > 0.01) this.face(m, hex, ...Array.from({ length: n }, (_, i) => p(i, r1, y1)))
  }
  dome(m: Mat, hex: string, x: number, z: number, y: number, r: number, h: number, n = 14) {
    const R = 5
    for (let k = 0; k < R; k++) {
      const a = (k / R) * Math.PI * 0.5, b = ((k + 1) / R) * Math.PI * 0.5
      this.tube(m, hex, x, z, y + Math.sin(a) * h, y + Math.sin(b) * h, Math.cos(a) * r, k === R - 1 ? 0 : Math.cos(b) * r, n, false)
    }
  }
  /** roof with four slopes, or two when `gable` is set (then the ends are closed in `end`) */
  roof(m: Mat, hex: string, w: number, l: number, y: number, h: number, over: number, gable: string | null, soffit = '#d9d2c4') {
    let a = w / 2 + over, b = l / 2 + over
    const flip = l > w
    if (flip) [a, b] = [b, a]
    const q = (x: number, yy: number, z: number): V3 => (flip ? [z, yy, -x] : [x, yy, z])
    const rx = gable ? a : Math.max(0.05, a - b)
    const top = y + h, eave = y - 0.02
    this.face(m, hex, q(-a, eave, b), q(a, eave, b), q(rx, top, 0), q(-rx, top, 0))
    this.face(m, hex, q(a, eave, -b), q(-a, eave, -b), q(-rx, top, 0), q(rx, top, 0))
    if (gable) {
      const g = (flip ? l : w) / 2, d = (flip ? w : l) / 2, hh = h * (d / b)
      this.face('wall', gable, q(g, y, d), q(g, y, -d), q(g, y + hh, 0))
      this.face('wall', gable, q(-g, y, -d), q(-g, y, d), q(-g, y + hh, 0))
    } else {
      this.face(m, hex, q(a, eave, b), q(a, eave, -b), q(rx, top, 0))
      this.face(m, hex, q(-a, eave, -b), q(-a, eave, b), q(-rx, top, 0))
    }
    this.face('paint', soffit, q(-a, eave - 0.03, -b), q(a, eave - 0.03, -b), q(a, eave - 0.03, b), q(-a, eave - 0.03, b))
    for (const s of [1, -1]) this.box('paint', soffit, ...(flip ? ([s > 0 ? b - 0.05 : -b, s > 0 ? b : -b + 0.05, eave - 0.16, eave + 0.03, -a, a] as const) : ([-a, a, eave - 0.16, eave + 0.03, s > 0 ? b - 0.05 : -b, s > 0 ? b : -b + 0.05] as const)))
  }
  /** a window or door on side 0 front, 1 right, 2 back, 3 left; u along the wall, v up */
  open(side: number, w: number, l: number, u: number, v: number, ww: number, hh: number, frame: string, lit: boolean, door?: string) {
    const d = (side % 2 ? w : l) / 2
    const q = (a: number, y: number, o: number): V3 => (side === 0 ? [a, y, d + o] : side === 1 ? [d + o, y, -a] : side === 2 ? [-a, y, -d - o] : [-d - o, y, a])
    const pane = (m: Mat, hex: string, u0: number, u1: number, v0: number, v1: number, o: number) => this.face(m, hex, q(u0, v0, o), q(u1, v0, o), q(u1, v1, o), q(u0, v1, o))
    const bar = (hex: string, u0: number, u1: number, v0: number, v1: number, o: number) => {
      pane('paint', hex, u0, u1, v0, v1, o)
      this.face('paint', hex, q(u0, v1, o), q(u1, v1, o), q(u1, v1, 0), q(u0, v1, 0))
      this.face('paint', hex, q(u0, v0, 0), q(u0, v0, o), q(u0, v1, o), q(u0, v1, 0))
      this.face('paint', hex, q(u1, v0, o), q(u1, v0, 0), q(u1, v1, 0), q(u1, v1, o))
    }
    const a = u - ww / 2, b = u + ww / 2, t = 0.07
    if (door) {
      pane('paint', door, a, b, v, v + hh, 0.02)
      bar(door, a + 0.12, b - 0.12, v + 0.15, v + hh * 0.42, 0.05)
      bar(door, a + 0.12, b - 0.12, v + hh * 0.5, v + hh - 0.15, 0.05)
    } else {
      pane('glass', lit ? '#ffffff' : '#000000', a, b, v, v + hh, 0.015)
      bar(frame, u - 0.03, u + 0.03, v, v + hh, 0.05)
      this.face('paint', '#cfc8ba', q(a - 0.12, v - 0.07, 0.16), q(b + 0.12, v - 0.07, 0.16), q(b + 0.12, v, 0.16), q(a - 0.12, v, 0.16))
      this.face('paint', '#cfc8ba', q(a - 0.12, v, 0.16), q(b + 0.12, v, 0.16), q(b + 0.12, v, 0), q(a - 0.12, v, 0))
    }
    bar(frame, a - t, a, v, v + hh + t, 0.06)
    bar(frame, b, b + t, v, v + hh + t, 0.06)
    bar(frame, a, b, v + hh, v + hh + t, 0.06)
  }
}

const PLASTER = ['#efe9dc', '#f3efe6', '#e6dcc4', '#e9d7b4', '#d9e2dd', '#e8cdb0', '#dcd6c8', '#cfdbe2', '#ece2cf']
const TILE = ['#a4482f', '#b1553a', '#984330', '#b8644a']
const TIN = ['#b9bdbf', '#a7adb0', '#8f3b30', '#5f7f98', '#c5c7c4', '#7f9486']
const WOOD = ['#5b3c22', '#6d4a2b', '#3f5b46', '#2f4f6b', '#7b2f26']
const SIDES = 4

interface Yard {
  trees: { x: number; y: number; z: number; h: number; r: number; k: 0 | 1; c: number }[]
}

export class Villages {
  readonly group = new THREE.Group()
  /** the people of the villages that exist right now */
  folk: NpcDef[] = []
  /** told whenever that changes */
  onFolk: () => void = () => undefined
  private live = new Map<Village, NpcDef[]>()
  constructor(
    readonly list: Village[],
    private hf: Heightfield,
    private roads: RoadIndex,
    index: BuildingIndex,
  ) {
    this.group.name = 'st:villages'
    for (const v of list) {
      v.homes = v.homes.filter((h) => roads.surface(h.x, h.z) < 0)
      for (const h of v.homes) {
        const c = Math.cos(h.a), s = Math.sin(h.a), p: number[] = []
        for (const [u, w] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) p.push(h.x + (u * h.w * c - w * h.l * s) / 2, h.z + (u * h.w * s + w * h.l * c) / 2)
        index.addSolid(p)
      }
      later(this.group, {
        kind: 'village',
        x: v.x,
        z: v.z,
        r: v.r + 20,
        make: (into) => this.raise(v, into),
        drop: () => {
          if (this.live.delete(v)) this.gather()
        },
      })
    }
  }
  private gather() {
    this.folk = [...this.live.values()].flat()
    this.onFolk()
  }

  private *raise(v: Village, into: THREE.Group): Generator<void, void> {
    this.now = v.homes
    const M = new Mason()
    const rnd = mulberry(Math.round(v.x * 7 + v.z * 13))
    const yard: Yard = { trees: [] }
    const free = (x: number, z: number, r: number) => this.roads.clearance(x, z, r + 6) > r - 1.2 && v.homes.every((h) => Math.hypot(h.x - x, h.z - z) > r + Math.hypot(h.w, h.l) * 0.5)
    const homes = v.homes
    // the house nearest to the middle is where the men play okey
    const mid = homes.filter((h) => h.t === 0).sort((a, b) => Math.hypot(a.x - v.x, a.z - v.z) - Math.hypot(b.x - v.x, b.z - v.z))
    const signs: { x: number; y: number; z: number; yaw: number; w: number; h: number; text: string; bg: string; sub?: string }[] = []
    for (const h of homes) {
      this.now = homes
      const front = this.settle(M, h)
      if (h.t === 1) this.mosque(M, h, front)
      else if (h.t === 2) this.school(M, h, front)
      else if (h.t === 3) this.barn(M, h, front, rnd)
      else this.house(M, h, front, rnd, yard)
      const role = v.hamlet ? -1 : mid.indexOf(h)
      if (role === 0 || role === 1) {
        const [x, z] = M.world(0, front.l / 2 + 0.72)
        signs.push({ x, y: front.y + 2.68, z, yaw: front.yaw, w: 3.2, h: 0.55, text: role ? 'MUHTARLIK' : 'KÖY KAHVESİ', bg: role ? '#b3151b' : '#5a2f16' })
      }
      yield
    }
    // ---- along the streets: poles with their wires, trees, walls of field stone ----
    for (const r of v.roads) {
      let along = 10 + rnd() * 10, last: V3 | null = null
      const side = rnd() < 0.5 ? 1 : -1
      for (let i = 0; i + 3 < r.p.length; i += 2) {
        const dx = r.p[i + 2] - r.p[i], dz = r.p[i + 3] - r.p[i + 1], l = Math.hypot(dx, dz) || 1
        for (; along < l; along += 34) {
          const o = (r.w / 2 + 1.3) * side, x = r.p[i] + (dx * along) / l - (dz / l) * o, z = r.p[i + 1] + (dz * along) / l + (dx / l) * o
          if (this.roads.clearance(x, z, 8) < -0.2 || !v.homes.every((h) => Math.hypot(h.x - x, h.z - z) > Math.max(h.w, h.l) * 0.5 + 0.6)) {
            last = null
            continue
          }
          const y = this.hf.at(x, z)
          M.at(x, y, z, Math.atan2(dx, dz))
          M.tube('paint', '#6a5138', 0, 0, -0.4, 7.6, 0.13, 0.09, 6)
          M.box('paint', '#5a4530', -0.7, 0.7, 7.0, 7.1, -0.05, 0.05)
          for (const q of [-0.6, 0.6]) M.tube('paint', '#e8e8e4', q, 0, 7.1, 7.24, 0.04, 0.03, 5)
          if (last) this.wire(M, last, [x, y + 7.2, z])
          last = [x, y + 7.2, z]
        }
        along -= l
      }
      yield
    }
    const n = Math.round(v.r / (v.hamlet ? 11 : 8))
    for (let i = 0; i < n * 3 && yard.trees.length < n + homes.length; i++) {
      const a = rnd() * 6.283, d = v.r * Math.sqrt(rnd()) * 1.08, x = v.x + Math.cos(a) * d, z = v.z + Math.sin(a) * d
      if (free(x, z, 2.4)) this.tree(yard, x, z, rnd)
    }
    yield
    this.extras(M, v, rnd, free)
    yield
    // ---- meshes ----
    const mat = materials()
    for (const k of Object.keys(M.parts) as Mat[]) {
      const p = M.parts[k]
      if (!p.idx.length) continue
      const g = new THREE.BufferGeometry()
      g.setAttribute('position', new THREE.Float32BufferAttribute(p.pos, 3))
      g.setAttribute('normal', new THREE.Float32BufferAttribute(p.nor, 3))
      g.setAttribute('uv', new THREE.Float32BufferAttribute(p.uv, 2))
      g.setAttribute('color', new THREE.Float32BufferAttribute(p.col, 3))
      g.setIndex(p.idx)
      const m = new THREE.Mesh(g, mat[k])
      m.castShadow = k !== 'glass'
      m.receiveShadow = true
      into.add(m)
      yield
    }
    this.plant(into, yard)
    yield
    this.boards(into, v, signs)
    if (!v.hamlet) {
      this.live.set(v, this.people(v, mid, rnd))
      this.gather()
    }
  }

  /** the side that looks to the street becomes the front; the floor lies level on a plinth */
  private settle(M: Mason, h: House) {
    let best = { d: 1e9, k: 0 }
    for (let k = 0; k < SIDES; k++) {
      const a = h.a + (k * Math.PI) / 2, d = (k % 2 ? h.w : h.l) / 2 + 1.5
      const c = this.roads.clearance(h.x - Math.sin(a) * d, h.z + Math.cos(a) * d, 30)
      if (c < best.d) best = { d: c, k }
    }
    const a = h.a + (best.k * Math.PI) / 2
    const w = best.k % 2 ? h.l : h.w, l = best.k % 2 ? h.w : h.l
    const yaw = -a
    let lo = 1e9, hi = -1e9
    for (const [u, q] of [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 1]]) {
      const x = h.x + (u * w * Math.cos(a) - q * l * Math.sin(a)) / 2, z = h.z + (u * w * Math.sin(a) + q * l * Math.cos(a)) / 2, y = this.hf.at(x, z)
      lo = Math.min(lo, y)
      hi = Math.max(hi, y)
    }
    const y = hi + 0.3
    M.at(h.x, y, h.z, yaw)
    return { w, l, y, base: lo - y - 0.6, yaw }
  }

  private steps(M: Mason, x: number, z: number, w: number, base: number) {
    // down to the ground before the door
    const n = Math.min(9, Math.max(1, Math.ceil((-base - 0.6) / 0.2) + 1))
    for (let i = 0; i < n; i++) M.box('paint', '#a8a298', x - w / 2, x + w / 2, base, -0.02 - i * 0.2, z + i * 0.3, z + (i + 1) * 0.3)
  }

  private house(M: Mason, h: House, f: { w: number; l: number; base: number; y: number; yaw: number }, rnd: () => number, yard: Yard) {
    const { w, l, base } = f
    const small = w * l < 42
    const kind = small ? (rnd() < 0.6 ? 1 : 2) : rnd() < 0.5 ? 0 : rnd() < 0.55 ? 2 : 1
    const floors = h.f ? Math.min(3, h.f) : kind === 0 ? (rnd() < 0.62 ? 2 : 1) : kind === 2 && !small && rnd() < 0.7 ? 2 : 1
    const H = 2.85
    const plaster = PLASTER[Math.floor(rnd() * PLASTER.length)]
    const frame = rnd() < 0.6 ? '#f4f4f0' : WOOD[Math.floor(rnd() * 3)]
    const door = WOOD[Math.floor(rnd() * WOOD.length)]
    const lit = () => rnd() < 0.55
    const top = floors * H
    const a = w / 2, b = l / 2
    M.box('stone', '#ffffff', -a - 0.06, a + 0.06, base, 0, -b - 0.06, b + 0.06)
    for (let i = 0; i < floors; i++) {
      // stone below, plaster above; the oldest are stone or mud plaster all the way up
      const stone = kind === 1 ? (h.w * 10) % 2 < 1.3 : kind === 2 && i === 0
      M.box(stone ? 'stone' : 'wall', stone ? '#f3ead9' : kind === 1 ? '#c9ad83' : plaster, -a, a, i * H, (i + 1) * H, -b, b, false)
      if (kind === 0 && i) M.box('paint', '#d8d2c6', -a - 0.05, a + 0.05, i * H - 0.12, i * H + 0.1, -b - 0.05, b + 0.05)
      const ww = kind === 1 ? 0.75 : 1.25, hh = kind === 1 ? 0.95 : 1.25
      for (let s = 0; s < SIDES; s++) {
        const len = s % 2 ? l : w, n = Math.max(1, Math.floor((len - 1.2) / (kind === 1 ? 3.4 : 3)))
        for (let k = 0; k < n; k++) {
          const u = ((k + 0.5) / n - 0.5) * (len - 0.8)
          if (s === 0 && i === 0 && Math.abs(u - (n % 2 ? 0 : len / n / 2)) < 0.9) continue // the door is here
          if (s === 2 && rnd() < 0.4) continue
          M.open(s, w, l, u, i * H + 1, ww, hh, frame, lit())
        }
      }
    }
    const n0 = Math.max(1, Math.floor((w - 1.2) / (kind === 1 ? 3.4 : 3))), du = n0 % 2 ? 0 : (w / n0 / 2) * ((w - 0.8) / w)
    M.open(0, w, l, du, 0.02, 1, 2.05, frame, false, door)
    this.steps(M, du, b + 0.06, 1.7, base)
    if (kind === 0 && floors > 1 && w > 6) {
      // balcony over the door, on two posts
      const bw = Math.min(w * 0.5, 4.4), x0 = Math.max(-a, du - bw / 2), x1 = Math.min(a, x0 + bw)
      M.box('paint', '#d8d2c6', x0, x1, H - 0.14, H, b, b + 1.5, true, true)
      for (const x of [x0 + 0.12, x1 - 0.12]) M.box('paint', '#e4dfd4', x - 0.1, x + 0.1, base, H - 0.14, b + 1.26, b + 1.46)
      for (const yy of [0.45, 0.7, 0.95]) M.box('paint', '#e9e9e4', x0, x1, H + yy, H + yy + 0.04, b + 1.44, b + 1.48)
      for (const x of [x0, x1 - 0.04]) M.box('paint', '#e9e9e4', x, x + 0.04, H, H + 0.99, b, b + 1.48)
    } else if (kind !== 1 || rnd() < 0.5) {
      // a small porch
      M.box('tin', TIN[Math.floor(rnd() * TIN.length)], du - 1.2, du + 1.2, 2.32, 2.38, b, b + 1.4, true, true)
      for (const x of [du - 1.1, du + 1.1]) M.tube('paint', '#6d5338', x, b + 1.3, base, 2.32, 0.05, 0.05, 5, false)
    }
    if (kind === 1) {
      // earth roof on poplar beams
      M.box('paint', '#8d7a5b', -a - 0.35, a + 0.35, top, top + 0.34, -b - 0.35, b + 0.35, true, true)
      for (let x = -a + 0.4; x < a; x += 0.75) for (const s of [1, -1]) M.box('paint', '#5a4026', x - 0.07, x + 0.07, top - 0.16, top - 0.02, s > 0 ? b : -b - 0.55, s > 0 ? b + 0.55 : -b)
    } else {
      const tin = kind === 2 ? rnd() < 0.75 : rnd() < 0.2
      const rise = Math.min(w, l) * (tin ? 0.2 : 0.26)
      M.roof(tin ? 'tin' : 'tile', (tin ? TIN : TILE)[Math.floor(rnd() * 4)], w, l, top, rise, 0.5, tin && rnd() < 0.5 ? plaster : null)
      if (rnd() < 0.55) this.boiler(M, a * 0.45, top + rise * 0.55, 0)
    }
    const cx = (rnd() - 0.5) * w * 0.5, cz = -b * 0.35
    M.box('paint', '#9b5a43', cx - 0.25, cx + 0.25, top, top + 1.75 + (kind === 1 ? -0.6 : 0.5), cz - 0.25, cz + 0.25)
    if (rnd() < 0.6) this.dish(M, -a + 0.5, top + 0.35, b * 0.2)
    // ---- the yard ----
    if (rnd() < 0.5) {
      const x = a + 1.2 + rnd(), z = -b + 1.2
      for (let i = 0; i < 4; i++) for (let k = 0; k < 7 - i; k++) this.log(M, x, z + k * 0.24 + i * 0.12, i * 0.22)
    }
    if (rnd() < 0.7) {
      const [x, z] = M.world((rnd() < 0.5 ? -1 : 1) * (a + 3.2), b * (rnd() - 0.2) + 1)
      if (this.roads.clearance(x, z, 6) > 1) this.tree(yard, x, z, rnd)
    }
    if (rnd() < 0.6 && !small) this.wall(M, a, b, f, rnd)
  }

  private ground(M: Mason, x: number, z: number, y: number) {
    const [X, Z] = M.world(x, z)
    return this.hf.at(X, Z) - y
  }
  private log(M: Mason, x: number, z: number, up: number) {
    const [X, Z] = M.world(x, z)
    const y = this.hf.at(X, Z) - M.oy + up
    M.box('paint', up > 0.3 ? '#8a6a45' : '#765637', x - 0.45, x + 0.45, y, y + 0.2, z - 0.1, z + 0.1)
  }
  /** a low wall of field stones round the garden behind the house */
  private wall(M: Mason, a: number, b: number, f: { y: number }, rnd: () => number) {
    const x0 = -a - 2.5 - rnd() * 2, x1 = a + 2.5 + rnd() * 2, z1 = b * 0.2, z0 = -b - 5 - rnd() * 4
    const run = (xa: number, za: number, xb: number, zb: number) => {
      const n = Math.ceil(Math.hypot(xb - xa, zb - za) / 2.2)
      for (let i = 0; i < n; i++) {
        const x = xa + ((xb - xa) * (i + 0.5)) / n, z = za + ((zb - za) * (i + 0.5)) / n
        const [X, Z] = M.world(x, z)
        if (this.roads.clearance(X, Z, 6) < 0.3 || this.taken(X, Z)) continue
        const y = this.ground(M, x, z, f.y), hx = Math.abs(xb - xa) / n / 2 + 0.2, hz = Math.abs(zb - za) / n / 2 + 0.2
        M.box('stone', '#e9dfca', x - hx, x + hx, y - 0.7, y + 0.95 + (i % 3) * 0.05, z - hz, z + hz)
      }
    }
    run(x0, z1, x0, z0)
    run(x0, z0, x1, z0)
    run(x1, z0, x1, z1)
    // beds of beans and tomatoes
    if (rnd() < 0.7)
      for (let z = z0 + 1.2; z < -b - 1; z += 1.1)
        for (let x = x0 + 1; x < x1 - 1; x += 0.8) {
          const y = this.ground(M, x, z, f.y)
          M.tube('paint', rnd() < 0.5 ? '#4d6b2c' : '#5f7a35', x, z, y - 0.05, y + 0.35 + rnd() * 0.3, 0.26, 0.03, 5, false)
        }
  }
  private taken(x: number, z: number) {
    for (const h of this.now) {
      const dx = x - h.x, dz = z - h.z, c = Math.cos(h.a), s = Math.sin(h.a)
      if (Math.abs(dx * c + dz * s) < h.w / 2 + 0.3 && Math.abs(-dx * s + dz * c) < h.l / 2 + 0.3) return true
    }
    return false
  }
  /** the houses of the village that is being built */
  private now: House[] = []

  /** the sun heats the water: tank and two panels, on nearly every roof of the region */
  private boiler(M: Mason, x: number, y: number, z: number) {
    M.box('paint', '#e8eaec', x - 0.9, x + 0.9, y + 0.95, y + 1.45, z - 0.25, z + 0.25, true, true)
    M.face('glass', '#000000', [x - 0.95, y + 0.05, z + 1.5], [x + 0.95, y + 0.05, z + 1.5], [x + 0.95, y + 1.0, z + 0.3], [x - 0.95, y + 1.0, z + 0.3])
    for (const q of [-0.85, 0.85]) M.box('paint', '#8d9296', x + q - 0.03, x + q + 0.03, y - 0.6, y + 1, z - 0.2, z - 0.14)
  }
  private dish(M: Mason, x: number, y: number, z: number) {
    M.box('paint', '#8d9296', x - 0.03, x + 0.03, y - 0.3, y + 0.7, z - 0.03, z + 0.03)
    const p: V3[] = []
    for (let i = 0; i < 10; i++) p.push([x + Math.cos((i / 10) * 6.283) * 0.45, y + 0.8 + Math.sin((i / 10) * 6.283) * 0.42, z + 0.1 - Math.sin((i / 10) * 6.283) * 0.18])
    M.face('paint', '#d6d8d8', ...p)
  }

  private barn(M: Mason, h: House, f: { w: number; l: number; base: number }, rnd: () => number) {
    const { w, l, base } = f, a = w / 2, b = l / 2, H = Math.min(4.2, 2.7 + (w * l) / 160)
    // whitewashed blocks with a blue foot, as beside the road at Salkaya
    const white = rnd() < 0.55
    M.box('stone', '#ffffff', -a - 0.05, a + 0.05, base, 0, -b - 0.05, b + 0.05)
    M.box(white ? 'wall' : 'stone', white ? '#eef0ee' : '#efe5d2', -a, a, 0, H, -b, b, false)
    if (white) M.box('paint', '#3f78a8', -a - 0.02, a + 0.02, 0, 0.55, -b - 0.02, b + 0.02, false)
    const dw = Math.min(2.8, w * 0.4)
    M.open(0, w, l, 0, 0.02, dw, Math.min(2.6, H - 0.4), '#5c636a', false, rnd() < 0.5 ? '#4d6a80' : '#6d4a2b')
    for (let x = -a + 1; x < a - 0.6; x += 2.6) if (Math.abs(x) > dw / 2 + 0.6) M.open(0, w, l, x, H - 1, 0.9, 0.5, '#5c636a', false)
    M.roof('tin', TIN[Math.floor(rnd() * TIN.length)], w, l, H, Math.min(w, l) * 0.2, 0.4, white ? '#eef0ee' : '#d9cbb0')
  }

  private school(M: Mason, _h: House, f: { w: number; l: number; base: number; y: number }) {
    const { w, l, base } = f, a = w / 2, b = l / 2, H = 3.3
    M.box('stone', '#ffffff', -a - 0.06, a + 0.06, base, 0, -b - 0.06, b + 0.06)
    M.box('wall', '#f0d489', -a, a, 0, H, -b, b, false)
    M.box('paint', '#a8442f', -a - 0.02, a + 0.02, 0, 0.8, -b - 0.02, b + 0.02, false)
    for (const s of [0, 1, 2, 3]) {
      const len = s % 2 ? l : w, n = Math.max(1, Math.floor(len / 2.6))
      for (let k = 0; k < n; k++) {
        const u = ((k + 0.5) / n - 0.5) * len
        if (s || Math.abs(u) > 1.4) M.open(s, w, l, u, 1.05, 1.6, 1.5, '#f6f6f2', false)
      }
    }
    M.open(0, w, l, 0, 0.02, 1.7, 2.3, '#f6f6f2', false, '#2f4f6b')
    this.steps(M, 0, b + 0.06, 2.6, base)
    M.roof('tile', TILE[0], w, l, H, Math.min(w, l) * 0.24, 0.6, null)
    // the flag in the yard
    const x = Math.min(a, 4), z = b + 5, y = this.ground(M, x, z, f.y)
    M.tube('paint', '#e6e6e2', x, z, y - 0.3, y + 7.5, 0.06, 0.04, 6)
    this.flag(M, x, y + 6.1, z)
  }
  private flag(M: Mason, x: number, y: number, z: number) {
    M.face('paint', '#c8102e', [x + 0.05, y, z], [x + 2.05, y, z], [x + 2.05, y + 1.33, z], [x + 0.05, y + 1.33, z])
    const ring = (cx: number, r: number, hex: string, d: number) => {
      for (const s of [1, -1]) {
        const p: V3[] = []
        for (let i = 0; i < 14; i++) p.push([cx + Math.cos((i / 14) * 6.283) * r * s, y + 0.665 + Math.sin((i / 14) * 6.283) * r, z + d * s])
        M.face('paint', hex, ...p)
      }
    }
    ring(x + 0.72, 0.33, '#ffffff', 0.01)
    ring(x + 0.8, 0.265, '#c8102e', 0.02)
    ring(x + 1.17, 0.12, '#ffffff', 0.01)
  }

  private mosque(M: Mason, _h: House, f: { w: number; l: number; base: number }) {
    const { w, l, base } = f, a = w / 2, b = l / 2, H = 4.6
    M.box('stone', '#ffffff', -a - 0.08, a + 0.08, base, 0, -b - 0.08, b + 0.08)
    M.box('wall', '#f2ede1', -a, a, 0, H, -b, b, false)
    for (const x of [-a, a - 0.35]) for (const z of [-b, b - 0.35]) M.box('stone', '#fff4e0', x - 0.03, x + 0.38, 0, H, z - 0.03, z + 0.38, false)
    for (const s of [1, 2, 3]) {
      const len = s % 2 ? l : w, n = Math.max(1, Math.floor(len / 3))
      for (let k = 0; k < n; k++) M.open(s, w, l, ((k + 0.5) / n - 0.5) * len, 1.3, 0.95, 2.1, '#e8e2d2', true)
    }
    for (const u of [-a * 0.6, a * 0.6]) M.open(0, w, l, u, 1.3, 0.9, 1.9, '#e8e2d2', true)
    M.open(0, w, l, 0, 0.02, 1.5, 2.5, '#8d6b45', false, '#4a2f1a')
    this.steps(M, 0, b + 0.1, 3, base)
    // porch for the shoes and late comers
    M.box('paint', '#e8e2d2', -a, a, 3.2, 3.4, b, b + 2.4, true, true)
    for (const x of [-a + 0.15, -a / 3, a / 3, a - 0.15]) M.tube('paint', '#efe9db', x, b + 2.2, base, 3.2, 0.13, 0.13, 8, false)
    if (Math.min(w, l) > 7.5) {
      M.box('paint', '#e0d9ca', -a - 0.2, a + 0.2, H, H + 0.25, -b - 0.2, b + 0.2)
      const r = Math.min(a, b) * 0.78
      M.tube('wall', '#f2ede1', 0, 0, H + 0.25, H + 1.1, r, r, 16, false)
      M.dome('paint', '#7f8f94', 0, 0, H + 1.1, r * 1.04, r * 0.86, 18)
      M.tube('paint', '#d1a642', 0, 0, H + 1.1 + r * 0.86, H + 2 + r * 0.86, 0.06, 0.03, 5)
    } else M.roof('tile', TILE[1], w, l, H, Math.min(w, l) * 0.28, 0.5, null)
    // the minaret at the right hand of the door
    const x = a + 0.9, z = b - 0.9
    M.box('stone', '#fff4e0', x - 0.95, x + 0.95, base, 4.2, z - 0.95, z + 0.95)
    M.tube('wall', '#f4efe4', x, z, 4.2, 13.4, 0.78, 0.68, 12, false)
    M.tube('paint', '#e8e2d2', x, z, 13.0, 13.5, 0.7, 1.25, 12)
    M.tube('paint', '#e8e2d2', x, z, 13.5, 14.4, 1.25, 1.25, 12, false)
    M.tube('wall', '#f4efe4', x, z, 13.5, 16.4, 0.6, 0.58, 12, false)
    M.tube('paint', '#6f7f84', x, z, 16.3, 19.6, 0.78, 0, 12, false)
    M.tube('paint', '#d1a642', x, z, 19.4, 20.3, 0.05, 0.03, 5)
  }

  private wire(M: Mason, a: V3, b: V3) {
    M.at(0, 0, 0, 0)
    const n = 6, d = Math.hypot(b[0] - a[0], b[2] - a[2])
    if (d > 60) return
    const ox = (-(b[2] - a[2]) / d) * 0.6, oz = ((b[0] - a[0]) / d) * 0.6
    for (const s of [1, -1])
      for (let i = 0; i < n; i++) {
        const p = (t: number): V3 => [a[0] + (b[0] - a[0]) * t + ox * s, a[1] + (b[1] - a[1]) * t - Math.sin(t * Math.PI) * 0.7, a[2] + (b[2] - a[2]) * t + oz * s]
        const q = p(i / n), e = p((i + 1) / n)
        M.face('paint', '#1c1c1c', q, e, [e[0], e[1] + 0.03, e[2]], [q[0], q[1] + 0.03, q[2]])
      }
  }

  private tree(yard: Yard, x: number, z: number, rnd: () => number) {
    const popl = rnd() < 0.34, s = 0.75 + rnd() * 0.6
    yard.trees.push({ x, y: this.hf.at(x, z), z, h: (popl ? 11 : 6) * s, r: (popl ? 1.25 : 2.7) * s, k: popl ? 1 : 0, c: rnd() })
  }
  private static crowns: THREE.BufferGeometry[] | null = null
  private static trunk: THREE.BufferGeometry
  private static bark: THREE.MeshStandardMaterial
  private static leaf: THREE.MeshStandardMaterial
  private plant(into: THREE.Group, yard: Yard) {
    if (!Villages.crowns) {
      const lite = !!window.matchMedia?.('(pointer: coarse)').matches
      Villages.crowns = [crownGeometry('round', lite), crownGeometry('popl', lite)]
      Villages.trunk = new THREE.CylinderGeometry(0.13, 0.22, 1, 6).translate(0, 0.5, 0)
      for (const g of [...Villages.crowns, Villages.trunk]) g.userData.shared = true
      Villages.bark = new THREE.MeshStandardMaterial({ color: '#5c4630', roughness: 0.95 })
      Villages.leaf = leafMaterial(leafTexture('leaf'))
    }
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), p = new THREE.Vector3(), s = new THREE.Vector3()
    const put = (g: THREE.BufferGeometry, m: THREE.Material, l: Yard['trees'], f: (t: Yard['trees'][number]) => void, tint: boolean) => {
      if (!l.length) return
      const im = new THREE.InstancedMesh(g, m, l.length)
      l.forEach((t, i) => {
        f(t)
        im.setMatrixAt(i, m4.compose(p, q.setFromAxisAngle(up, t.c * 40), s))
        // walnut and mulberry dark, apricot and poplar lighter
        if (tint) im.setColorAt(i, col.setHSL(0.235 + t.c * 0.05, 0.42, 0.2 + t.c * 0.13))
      })
      im.castShadow = im.receiveShadow = true
      into.add(im)
    }
    put(Villages.trunk, Villages.bark, yard.trees, (t) => (p.set(t.x, t.y - 0.2, t.z), s.set(t.h / 7, t.h * (t.k ? 0.9 : 0.62), t.h / 7)), false)
    for (const k of [0, 1] as const)
      put(Villages.crowns[k], Villages.leaf, yard.trees.filter((t) => t.k === k), (t) => (k ? (p.set(t.x, t.y + t.h * 0.58, t.z), s.set(t.r, t.h * 0.5, t.r)) : (p.set(t.x, t.y + t.h * 0.68, t.z), s.set(t.r, t.r * 0.85, t.r))), true)
  }

  // ---- hay, tractor, sheep, fountain -----------------------------------------------------------------------------------
  private extras(M: Mason, v: Village, rnd: () => number, free: (x: number, z: number, r: number) => boolean) {
    const spot = (r: number, lo: number, hi: number): [number, number] | null => {
      for (let i = 0; i < 40; i++) {
        const a = rnd() * 6.283, d = v.r * (lo + rnd() * (hi - lo)), x = v.x + Math.cos(a) * d, z = v.z + Math.sin(a) * d
        if (free(x, z, r)) return [x, z]
      }
      return null
    }
    const stand = (r: number, lo: number, hi: number) => {
      const s = spot(r, lo, hi)
      if (!s) return false
      M.at(s[0], this.hf.at(s[0], s[1]), s[1], rnd() * 6.283)
      return true
    }
    for (let i = 0; i < (v.hamlet ? 1 : 3); i++)
      if (stand(4, 0.3, 1)) {
        // bales under a sheet, or an old round stack
        if (rnd() < 0.6) {
          for (let y = 0; y < 3; y++) for (let x = -2; x <= 2 - y; x++) for (let z = -1; z <= 1; z++) M.box('paint', (x + z + y) & 1 ? '#c9a94f' : '#d6b85e', x + y / 2 - 0.48, x + y / 2 + 0.48, y * 0.5 - (y ? 0 : 0.4), y * 0.5 + 0.48, z * 0.62 - 0.29, z * 0.62 + 0.29)
        } else {
          M.tube('paint', '#c4a34a', 0, 0, -0.5, 1.9, 2, 2.1, 12, false)
          M.tube('paint', '#b8963f', 0, 0, 1.9, 4, 2.2, 0, 12, false)
        }
      }
    for (let i = 0; i < (v.hamlet ? 1 : 2); i++) if (stand(3.4, 0.15, 0.85)) this.tractor(M, rnd() < 0.6 ? '#b3261e' : rnd() < 0.5 ? '#1f5fa8' : '#2f7a3a')
    // the flock at the edge of the village
    const flock = spot(9, 0.75, 1.1)
    if (flock)
      for (let i = 0; i < (v.hamlet ? 9 : 18); i++) {
        const x = flock[0] + (rnd() - 0.5) * 17, z = flock[1] + (rnd() - 0.5) * 17
        if (!free(x, z, 1.4)) continue
        M.at(x, this.hf.at(x, z), z, rnd() * 6.283)
        this.sheep(M, rnd() < 0.86 ? '#d9cfb8' : '#4a3a2c', rnd() < 0.7)
      }
    for (let i = 0; i < 8; i++) if (stand(1, 0.1, 0.8)) this.hen(M, rnd() < 0.6 ? '#8a4a24' : '#efe9dd')
    if (!v.hamlet && stand(3, 0.05, 0.5)) {
      // the fountain everybody drinks from
      M.box('stone', '#fff4e0', -1.4, 1.4, -0.6, 2.2, -0.35, 0.35)
      M.box('stone', '#e9dfca', -1.6, 1.6, 2.2, 2.42, -0.5, 0.5)
      M.box('stone', '#efe5d2', -1.3, 1.3, -0.6, 0.55, 0.35, 1.25, false)
      M.face('glass', '#000000', [-1.2, 0.47, 1.18], [1.2, 0.47, 1.18], [1.2, 0.47, 0.36], [-1.2, 0.47, 0.36])
      M.box('paint', '#b08d3c', -0.04, 0.04, 1.05, 1.13, 0.35, 0.68)
      M.box('paint', '#3f8fc0', -0.9, 0.9, 1.45, 1.9, 0.35, 0.37)
    }
  }
  private tractor(M: Mason, hex: string) {
    const wheel = (x: number, z: number, r: number, w: number) => {
      const n = 14
      for (let i = 0; i < n; i++) {
        const a = (i / n) * 6.283, b = ((i + 1) / n) * 6.283
        const p = (t: number, rr: number, o: number): V3 => [x + o, r + Math.sin(t) * rr, z + Math.cos(t) * rr]
        M.face('paint', '#1b1b1b', p(a, r, w), p(a, r, -w), p(b, r, -w), p(b, r, w))
        for (const s of [1, -1]) {
          M.face('paint', '#232323', p(a, r, w * s), p(b, r, w * s), p(b, r * 0.55, w * s), p(a, r * 0.55, w * s))
          M.face('paint', '#d9b43a', p(a, r * 0.55, w * s * 0.8), p(b, r * 0.55, w * s * 0.8), [x + w * s * 0.8, r, z])
        }
      }
    }
    for (const s of [-1, 1]) {
      wheel(s * 0.78, -0.75, 0.75, 0.2)
      wheel(s * 0.68, 1.35, 0.42, 0.13)
      M.box('paint', hex, s * 0.78 - 0.26, s * 0.78 + 0.26, 1.5, 1.56, -1.4, -0.1, true, true)
    }
    M.box('paint', hex, -0.34, 0.34, 0.75, 1.42, 0.1, 1.75)
    M.box('paint', '#2a2d30', -0.28, 0.28, 0.45, 0.8, -1.1, 1.7, true, true)
    M.box('paint', '#d8d8d2', -0.3, 0.3, 0.85, 1.32, 1.75, 1.78)
    M.box('paint', '#1f1f1f', -0.28, 0.28, 1.2, 1.32, -1.05, -0.55)
    M.box('paint', '#1f1f1f', -0.28, 0.28, 1.3, 1.75, -1.12, -1.02)
    M.tube('paint', '#3a3a3a', 0.2, 1.1, 1.42, 2.2, 0.035, 0.035, 6)
    M.box('paint', '#2a2d30', -0.02, 0.02, 1.42, 1.75, 0, 0.05)
    M.tube('paint', '#1f1f1f', 0, -0.05, 1.72, 1.75, 0.2, 0.2, 10)
    for (const x of [-0.6, 0.56]) M.box('paint', '#2a2d30', x, x + 0.04, 1.5, 2.55, -1.25, -1.2)
    M.box('paint', hex, -0.75, 0.75, 2.55, 2.61, -1.5, 0.35, true, true)
  }
  private sheep(M: Mason, hex: string, graze: boolean) {
    const ring = (z: number, r: number, y: number) => Array.from({ length: 8 }, (_, i): V3 => [Math.cos((i / 8) * 6.283) * r, y + Math.sin((i / 8) * 6.283) * r * 0.95, z])
    const R = [[-0.52, 0.07], [-0.42, 0.24], [-0.1, 0.29], [0.25, 0.27], [0.45, 0.17], [0.52, 0.05]].map(([z, r]) => ring(z, r, 0.62))
    for (let k = 0; k + 1 < R.length; k++) for (let i = 0; i < 8; i++) M.face('paint', hex, R[k][i], R[k][(i + 1) % 8], R[k + 1][(i + 1) % 8], R[k + 1][i])
    for (const x of [-0.14, 0.14]) for (const z of [-0.33, 0.3]) M.box('paint', '#3b3028', x - 0.035, x + 0.035, -0.05, 0.45, z - 0.035, z + 0.035, false)
    const y = graze ? 0.22 : 0.86
    M.box('paint', '#3b3028', -0.075, 0.075, y - 0.1, y + 0.1, 0.56, 0.86, true, true)
    M.box('paint', hex, -0.09, 0.09, graze ? 0.25 : 0.62, graze ? 0.72 : 0.9, 0.44, 0.62, true, true)
    M.box('paint', '#3b3028', -0.17, 0.17, y + 0.04, y + 0.08, 0.58, 0.64, true, true)
  }
  private hen(M: Mason, hex: string) {
    M.tube('paint', hex, 0, 0, 0.1, 0.24, 0.05, 0.13, 7, false)
    M.tube('paint', hex, 0, 0, 0.24, 0.34, 0.13, 0.04, 7)
    M.box('paint', hex, -0.035, 0.035, 0.28, 0.45, 0.08, 0.15)
    M.box('paint', '#c4211c', -0.012, 0.012, 0.44, 0.5, 0.08, 0.15)
    M.box('paint', '#e0a02c', -0.012, 0.012, 0.37, 0.4, 0.15, 0.19, true, true)
    M.box('paint', hex, -0.02, 0.02, 0.25, 0.42, -0.2, -0.1)
    for (const x of [-0.04, 0.04]) M.box('paint', '#e0a02c', x - 0.008, x + 0.008, 0, 0.12, -0.008, 0.008, false)
  }

  // ---- lettering -------------------------------------------------------------------------------------------------------
  private boards(into: THREE.Group, v: Village, signs: { x: number; y: number; z: number; yaw: number; w: number; h: number; text: string; bg: string; sub?: string }[]) {
    // the blue board where the road comes in
    const inn = v.roads.flatMap((r) => [[r.p[0], r.p[1], r.p[2], r.p[3], r.w], [r.p[r.p.length - 2], r.p[r.p.length - 1], r.p[r.p.length - 4], r.p[r.p.length - 3], r.w]]).sort((a, b) => b[4] - a[4] || Math.hypot(b[0] - v.x, b[1] - v.z) - Math.hypot(a[0] - v.x, a[1] - v.z))
    const done: number[][] = []
    const post = new Mason()
    for (const [x, z, qx, qz, w] of inn) {
      if (done.length >= 2 || Math.hypot(x - v.x, z - v.z) < v.r * 0.55 || done.some((d) => Math.hypot(d[0] - x, d[1] - z) < v.r)) continue
      const l = Math.hypot(qx - x, qz - z) || 1, dx = (qx - x) / l, dz = (qz - z) / l
      // on the right of whoever drives in
      const px = x + dx * 3 - dz * (w / 2 + 3.2), pz = z + dz * 3 + dx * (w / 2 + 3.2)
      if (this.roads.clearance(px, pz, 8) < -0.4) continue
      done.push([x, z])
      const y = this.hf.at(px, pz), yaw = Math.atan2(-dx, -dz)
      signs.push({ x: px + Math.sin(yaw) * 0.04, y: y + 2.15, z: pz + Math.cos(yaw) * 0.04, yaw, w: 2.5, h: 1.15, text: v.n.toLocaleUpperCase('tr'), bg: '#0b4ea2', sub: v.hamlet ? 'Mezrası' : v.d === 'Merkez' ? 'Köyü · Elazığ' : `Köyü · ${v.d}` })
      post.at(px, y, pz, yaw)
      for (const q of [-0.9, 0.9]) post.tube('paint', '#8d9296', q, -0.06, -0.4, 2.7, 0.045, 0.045, 6)
      post.box('paint', '#9aa0a4', -1.25, 1.25, 1.575, 2.725, -0.03, 0, true, true)
    }
    const p = post.parts.paint
    if (p.idx.length) {
      const g = new THREE.BufferGeometry()
      g.setAttribute('position', new THREE.Float32BufferAttribute(p.pos, 3))
      g.setAttribute('normal', new THREE.Float32BufferAttribute(p.nor, 3))
      g.setAttribute('uv', new THREE.Float32BufferAttribute(p.uv, 2))
      g.setAttribute('color', new THREE.Float32BufferAttribute(p.col, 3))
      g.setIndex(p.idx)
      into.add(new THREE.Mesh(g, materials().paint))
    }
    if (!signs.length) return
    // all lettering of one village on one sheet
    const [c, g] = makeCanvas(512, signs.length * 128)
    const pos: number[] = [], uv: number[] = [], nor: number[] = [], idx: number[] = []
    signs.forEach((s, i) => {
      const y = i * 128
      g.fillStyle = s.bg
      g.fillRect(0, y, 512, 128)
      g.strokeStyle = '#ffffff'
      g.lineWidth = 5
      g.strokeRect(8, y + 8, 496, 112)
      g.fillStyle = '#ffffff'
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      let px = s.sub ? 58 : 70
      do g.font = `700 ${px}px "Segoe UI", Arial, sans-serif`
      while (g.measureText(s.text).width > 460 && (px -= 3) > 18)
      g.fillText(s.text, 256, y + (s.sub ? 50 : 67))
      if (s.sub) {
        g.font = '600 27px "Segoe UI", Arial, sans-serif'
        g.fillText(s.sub, 256, y + 97)
      }
      const cx = Math.cos(s.yaw), sx = Math.sin(s.yaw), b = pos.length / 3
      for (const [u, w] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        pos.push(s.x + (u * s.w * cx) / 2, s.y + (w * s.h) / 2, s.z - (u * s.w * sx) / 2)
        nor.push(sx, 0, cx)
        uv.push((u + 1) / 2, 1 - (i + (1 - w) / 2) / signs.length)
      }
      idx.push(b, b + 1, b + 2, b, b + 2, b + 3)
    })
    const t = new THREE.CanvasTexture(c)
    t.colorSpace = THREE.SRGBColorSpace
    t.anisotropy = 8
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
    geo.setIndex(idx)
    const m = new THREE.MeshStandardMaterial({ map: t, roughness: 0.5 })
    // thrown away together with the village
    geo.addEventListener('dispose', () => {
      t.dispose()
      m.dispose()
    })
    into.add(new THREE.Mesh(geo, m))
  }

  // ---- people ----------------------------------------------------------------------------------------------------------
  private people(v: Village, mid: House[], rnd: () => number): NpcDef[] {
    const out: NpcDef[] = []
    const men = ['Hasan', 'Hüseyin', 'Mustafa', 'İbrahim', 'Ali Rıza', 'Bekir', 'Şükrü', 'Halil', 'Osman', 'Cemal'],
      women = ['Fatma', 'Zeynep', 'Hatice', 'Emine', 'Gülizar', 'Sultan', 'Elif', 'Hanife'],
      last = ['Yıldız', 'Aydın', 'Karataş', 'Bulut', 'Polat', 'Çelik', 'Doğan', 'Şahin', 'Koç', 'Aslan']
    const pick = <T,>(l: T[]) => l[Math.floor(rnd() * l.length)]
    mid.slice(0, 4).forEach((h, i) => {
      const f = this.settle(new Mason(), h)
      const d = f.l / 2 + 2.6 + (i === 3 ? 1.5 : 0), u = (i % 2 ? 1 : -1) * 1.9
      const x = h.x + Math.sin(f.yaw) * d + Math.cos(f.yaw) * u, z = h.z + Math.cos(f.yaw) * d - Math.sin(f.yaw) * u
      if (this.roads.clearance(x, z, 6) < -0.6) return
      const female = i === 2 || (i === 3 && rnd() < 0.5), old = i < 2 || rnd() < 0.5
      out.push({
        x, z, yaw: f.yaw + (rnd() - 0.5) * 0.8, name: pick(female ? women : men) + ' ' + pick(last), role: i === 1 ? `${v.n} Köyü muhtarı` : 'Köylü', shopId: -1,
        shirt: pick(['#6b7a5a', '#8a5a3a', '#5a6a80', '#7a2f3a', '#b8ae98']), coat: !female && old, female, scarf: female, skin: Math.floor(rnd() * 4), hair: Math.floor(rnd() * 4), old, ...(old ? { hairHex: '#c9c6c0' } : {}),
      })
    })
    return out
  }
}
