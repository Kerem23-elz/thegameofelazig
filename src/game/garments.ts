import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { plain, type Collector } from './landmarkmodels'

/** Clothes on hangers, folded piles, shoes and bags: real shapes with folds, not boards. */
type Ring = [x: number, y: number, z: number, rx: number, rz: number]

/** skin over a row of oval rings; `wave` ripples the cloth, more towards the hem */
function loft(rings: Ring[], seg: number, wave: number, f: number, cap = true): THREE.BufferGeometry {
  const pos: number[] = [], uv: number[] = [], idx: number[] = []
  const n = rings.length
  rings.forEach(([x, y, z, rx, rz], r) => {
    const t = r / (n - 1)
    for (let i = 0; i <= seg; i++) {
      const a = (i / seg) * Math.PI * 2
      const c = Math.cos(a), s = Math.sin(a)
      const k = wave * (0.25 + t) * (Math.sin(c * f + t * 2.1) + 0.5 * Math.sin(c * f * 2.3 + 1 + t * 3))
      // flattened sides: cloth, not a pipe
      pos.push(x + Math.sign(c) * Math.abs(c) ** 0.8 * rx, y, z + s * rz + k * Math.sign(s || 1) * 0.6 + k * 0.4)
      uv.push(i / seg, t)
    }
  })
  for (let r = 0; r < n - 1; r++)
    for (let i = 0; i < seg; i++) {
      const a = r * (seg + 1) + i, b = a + seg + 1
      idx.push(a, a + 1, b, a + 1, b + 1, b)
    }
  if (cap)
    for (const r of [0, n - 1]) {
      const m = pos.length / 3
      pos.push(rings[r][0], rings[r][1], rings[r][2])
      uv.push(0.5, r ? 1 : 0)
      for (let i = 0; i < seg; i++) {
        const a = r * (seg + 1) + i
        if (r) idx.push(a, a + 1, m)
        else idx.push(a + 1, a, m)
      }
    }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}
export type Wear = 'tee' | 'shirt' | 'coat' | 'trousers' | 'dress'
const cache = new Map<string, THREE.BufferGeometry>()
/** hangs from y = 0, shoulders along x */
function wear(k: Wear, v: number): THREE.BufferGeometry {
  const key = k + v
  let g = cache.get(key)
  if (g) return g
  const f = 7 + v * 2.3
  const parts: THREE.BufferGeometry[] = []
  if (k === 'trousers') {
    // folded over the bar of the hanger
    for (const s of [-1, 1]) parts.push(loft([[0, -0.13, 0, 0.15, 0.012], [0, -0.17, s * 0.022, 0.155, 0.014], [0, -0.45, s * 0.03, 0.15, 0.015], [0.004 * s, -0.74 - s * 0.03, s * 0.026, 0.14, 0.014]], 12, 0.004, f))
  } else {
    const H = k === 'coat' ? 1.02 : k === 'dress' ? 1.08 : 0.72, w = k === 'coat' ? 0.235 : 0.215, d = k === 'coat' ? 0.05 : 0.034
    const hem = k === 'dress' ? 1.35 : 1.03
    parts.push(
      loft([[0, -0.065, 0, 0.06, 0.03], [0, -0.085, 0, 0.105, 0.032], [0, -0.13, 0, w * 0.93, d * 0.8], [0, -0.2, 0, w, d], [0, -0.3, 0, w * 0.96, d * 1.1], [0, -H * 0.55 - 0.05, 0, w * (k === 'dress' ? 0.84 : 0.95), d], [0, -H * 0.78 - 0.05, 0, w * (k === 'dress' ? 1.05 : 0.98), d * 1.1], [0, -H - 0.05, 0, w * hem, d * 1.2]], 20, 0.006, f),
    )
    const L = k === 'tee' || k === 'dress' ? 0.2 : 0.56
    for (const s of [-1, 1]) parts.push(loft([[s * (w - 0.055), -0.135, 0, 0.05, 0.035], [s * (w + 0.005), -0.21, 0, 0.066, 0.036], [s * (w + 0.03), -0.14 - L * 0.55, 0.008, 0.058, 0.032], [s * (w + 0.03), -0.14 - L, 0.014, 0.05, 0.028]], 10, 0.0035, f))
    if (k !== 'tee' && k !== 'dress') {
      // collar and the button band
      parts.push(new THREE.TorusGeometry(0.066, 0.014, 5, 14).rotateX(Math.PI / 2).scale(1, 1.5, 0.6).translate(0, -0.066, 0).toNonIndexed())
      const b = new THREE.BoxGeometry(0.022, H - 0.1, 0.006).translate(0, -0.1 - H / 2, d * 1.1 + 0.006)
      parts.push(b)
    } else parts.push(new THREE.TorusGeometry(0.06, 0.008, 5, 14).rotateX(Math.PI / 2).scale(1, 1, 0.55).translate(0, -0.068, 0))
  }
  g = mergeGeometries(parts.map((p) => (p.index ? p.toNonIndexed() : p)))!
  cache.set(key, g)
  return g
}
let hangerG: THREE.BufferGeometry | null = null
const hanger = () =>
  (hangerG ??= mergeGeometries([
    new THREE.TorusGeometry(0.022, 0.0025, 5, 12, Math.PI * 1.25).rotateZ(-0.5).translate(0, -0.014, 0),
    new THREE.CylinderGeometry(0.0025, 0.0025, 0.045, 5).translate(0, -0.055, 0),
    ...[-1, 1].map((s) => new THREE.BoxGeometry(0.2, 0.014, 0.01).rotateZ(-s * 0.3).translate(s * 0.095, -0.107, 0)),
    new THREE.BoxGeometry(0.36, 0.006, 0.006).translate(0, -0.135, 0),
  ]))

/** one piece on a hanger hooked to (x,y,z); ry turns the shoulders */
export function hung(c: Collector, x: number, y: number, z: number, ry: number, k: Wear, hex: string, v = 0) {
  const tilt = Math.sin(v * 5.1 + x * 7 + z * 3) * 0.07
  c.add(hanger(), plain('#3a3532', 0.4, 0.3), c.place(x, y, z, ry + tilt))
  c.add(wear(k, v % 3), plain(hex, 0.93), c.place(x, y, z, ry + tilt))
}
const SETS: Record<string, [Wear, string][]> = {
  men: [['shirt', '#e9ecef'], ['shirt', '#9db7d3'], ['coat', '#2a2f38'], ['tee', '#3d5a45'], ['trousers', '#33415a'], ['shirt', '#c9bfa8'], ['coat', '#5a4632'], ['tee', '#1d1f22'], ['trousers', '#8a7a5e']],
  women: [['dress', '#8a2f4a'], ['shirt', '#f1ebe0'], ['dress', '#2d3a5c'], ['coat', '#b08a62'], ['tee', '#d9a7a0'], ['dress', '#4f6b52'], ['trousers', '#23262b'], ['shirt', '#b9c9d6'], ['coat', '#6d6a70']],
  fan: [['tee', '#6d1429'], ['tee', '#f4f1ea'], ['coat', '#6d1429'], ['tee', '#6d1429'], ['shirt', '#1b1c20'], ['tee', '#f4f1ea'], ['trousers', '#1b1c20']],
}
export type WearSet = 'men' | 'women' | 'fan'
/** a full rail of `len` metres from the middle; `along` x or z. Pieces hang in runs of two or three of a kind */
export function rail(c: Collector, x: number, y: number, z: number, len: number, along: 'x' | 'z', set: WearSet, seed = 0, gap = 0.09) {
  if (window.matchMedia?.('(pointer: coarse)').matches) gap *= 1.5
  const steel = plain('#b9bec2', 0.3, 0.7), q = SETS[set]
  const p = (d: number): [number, number] => (along === 'x' ? [x + d, z] : [x, z + d])
  for (const s of [-1, 1]) {
    const [a, b] = p((s * len) / 2)
    c.cyl(0.018, 0.018, y, a, 0, b, steel, 8)
    c.box(along === 'x' ? 0.05 : 0.5, 0.03, along === 'x' ? 0.5 : 0.05, a, 0, b, steel, steel)
  }
  c.box(along === 'x' ? len : 0.024, 0.024, along === 'x' ? 0.024 : len, x, y - 0.012, z, steel, steel)
  const n = Math.floor((len - 0.16) / gap)
  for (let i = 0; i < n; i++) {
    if ((i * 7 + seed * 3) % 17 === 4) continue // a gap where something was taken out
    const [k, hex] = q[(Math.floor(i / 3) * 4 + seed * 2) % q.length]
    const [a, b] = p(-len / 2 + 0.1 + i * gap)
    hung(c, a, y + 0.008, b, along === 'x' ? Math.PI / 2 : 0, k, hex, i + seed)
  }
}
let foldG: THREE.BufferGeometry | null = null
/** pile of folded pullovers, fronts to the room (+z turned by ry) */
export function folded(c: Collector, x: number, y: number, z: number, ry: number, n: number, hexes: string[], seed = 0) {
  foldG ??= mergeGeometries([0, 1, 2].map((i) => new THREE.CapsuleGeometry(0.0115, 0.24, 3, 8).rotateZ(Math.PI / 2).scale(1, 1, 13 - i * 0.3).translate(0, 0.0115 + i * 0.0165, -i * 0.004)))!
  for (let i = 0; i < n; i++) {
    const s = Math.sin(seed * 3.7 + i * 5.3)
    c.add(foldG, plain(hexes[(seed + (i >> 1)) % hexes.length], 0.95), c.place(x + s * 0.006, y + i * 0.052, z, ry + s * 0.05))
  }
}
let shoeG: [THREE.BufferGeometry, THREE.BufferGeometry] | null = null
/** a pair of trainers, toes to +z */
export function shoes(c: Collector, x: number, y: number, z: number, ry: number, hex: string, sole = '#f2f1ec') {
  if (!shoeG) {
    const up = loft([[0, 0.02, 0, 0.042, 0.13], [0, 0.045, -0.002, 0.041, 0.126], [0, 0.07, -0.035, 0.036, 0.085], [0, 0.1, -0.062, 0.032, 0.052], [0, 0.112, -0.068, 0.03, 0.046]], 16, 0, 1)
    const so = loft([[0, 0.022, 0, 0.046, 0.136], [0, 0.0, 0, 0.044, 0.132]], 16, 0, 1)
    shoeG = [up.toNonIndexed(), so.toNonIndexed()]
  }
  const s = Math.sin(ry), k = Math.cos(ry)
  for (const q of [-0.055, 0.055]) {
    const m = () => c.place(x + q * k, y, z - q * s, ry)
    c.add(shoeG[0], plain(hex, 0.7), m())
    c.add(shoeG[1], plain(sole, 0.8), m())
  }
}
let bagG: THREE.BufferGeometry | null = null
export function bag(c: Collector, x: number, y: number, z: number, ry: number, hex: string) {
  bagG ??= mergeGeometries([
    loft([[0, 0, 0, 0.15, 0.055], [0, 0.02, 0, 0.165, 0.065], [0, 0.14, 0, 0.15, 0.055], [0, 0.21, 0, 0.13, 0.022]], 16, 0.002, 5).toNonIndexed(),
    new THREE.TorusGeometry(0.075, 0.007, 6, 16, Math.PI).translate(0, 0.205, 0.012).toNonIndexed(),
  ])!
  c.add(bagG, plain(hex, 0.5), c.place(x, y, z, ry))
}
/** somebody without a head, dressed for the window */
export function dummy(c: Collector, x: number, z: number, ry: number, set: WearSet, v = 0) {
  const skin = plain('#e8e2d6', 0.45), q = SETS[set], top = q[(v * 2) % q.length], low = q.find(([k]) => k === 'trousers')!
  const s = Math.sin(ry), k = Math.cos(ry)
  c.cyl(0.19, 0.2, 0.02, x, 0, z, plain('#9aa0a6', 0.3, 0.6), 20)
  c.add(loft([[0, 1.62, 0, 0.005, 0.005], [0, 1.6, 0.005, 0.055, 0.07], [0, 1.52, 0.005, 0.072, 0.092], [0, 1.43, 0, 0.055, 0.07], [0, 1.37, -0.01, 0.047, 0.05], [0, 1.26, -0.01, 0.06, 0.055]].map((r) => [r[0], r[1] + 0.06, r[2], r[3], r[4]] as Ring), 16, 0, 1), skin, c.place(x, 0, z, ry))
  if (top[0] !== 'dress') for (const q2 of [-0.09, 0.09]) c.add(loft([[0, 0.92, 0, 0.088, 0.1], [0, 0.5, 0.01, 0.07, 0.08], [0, 0.06, 0, 0.066, 0.08]], 12, 0.004, 6), plain(low[1], 0.93), c.place(x + q2 * k, 0, z - q2 * s, ry))
  c.add(wear(top[0] === 'trousers' ? 'shirt' : top[0], v % 3), plain(top[1], 0.93), c.place(x, 1.42, z, ry, 0, 0, 0.92, 0.86, 2.3))
  shoes(c, x, 0.02, z, ry, v % 2 ? '#2a2420' : '#efece6')
}
