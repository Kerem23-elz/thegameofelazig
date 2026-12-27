import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { surface } from '../graphics/surfaces'
import { poolWater } from '../graphics/water'
import type { Heightfield, WorldData } from './data'
import type { RoadIndex } from './roadnet'
import { makeCanvas } from './util'

/**
 * Keban Dam and its reservoir. The wall stands where the Fırat valley narrows north of the town; the lake is found by letting
 * water rise behind it to the crest, so its shore follows the real relief.
 */
export const KEBAN = { x: -9480, level: 728, crest: 732, z0: -4135, z1: -3345 }
const STEP = 25

export interface Reservoir {
  has(x: number, z: number): boolean
  cells: [number, number][]
  outline: number[]
}
export function kebanReservoir(hf: Heightfield): Reservoir {
  const X = KEBAN.x + STEP / 2
  const key = (i: number, j: number) => i * 1000 + j
  const seen = new Set<number>()
  const cells: [number, number][] = []
  const q: [number, number][] = [[1, 40]]
  seen.add(key(1, 40))
  const at = (i: number, j: number): [number, number] => [X + i * STEP, -5000 + j * STEP]
  while (q.length && cells.length < 2500) {
    const [i, j] = q.pop()!
    cells.push(at(i, j))
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const m = i + a,
        n = j + b
      if (m < 0 || m > 60 || n < 0 || n > 90 || seen.has(key(m, n))) continue
      const [x, z] = at(m, n)
      if (hf.at(x, z) >= KEBAN.level) continue
      seen.add(key(m, n))
      q.push([m, n])
    }
  }
  const has = (x: number, z: number) => seen.has(key(Math.round((x - X) / STEP), Math.round((z + 5000) / STEP)))
  // west and east end of every row: enough for the map and the painted ground
  const rows = new Map<number, [number, number]>()
  for (const [x, z] of cells) {
    const r = rows.get(z)
    if (r) rows.set(z, [Math.min(r[0], x), Math.max(r[1], x)])
    else rows.set(z, [x, x])
  }
  const zs = [...rows.keys()].sort((a, b) => a - b)
  const outline: number[] = []
  for (const z of zs) outline.push(rows.get(z)![1] + STEP / 2, z)
  for (const z of zs.reverse()) outline.push(rows.get(z)![0] - STEP / 2, z)
  return { has, cells, outline }
}

const std = (color: string, roughness: number, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness })

export function buildKeban(hf: Heightfield, res: Reservoir): { group: THREE.Group; solids: { x: number; z: number; r: number }[] } {
  const group = new THREE.Group()
  const { x: X, crest, level } = KEBAN
  const parts = new Map<THREE.Material, THREE.BufferGeometry[]>()
  const add = (m: THREE.Material, g: THREE.BufferGeometry) => {
    const l = parts.get(m)
    const n = g.index ? g.toNonIndexed() : g
    if (l) l.push(n)
    else parts.set(m, [n])
  }
  const box = (m: THREE.Material, w: number, h: number, d: number, x: number, y: number, z: number, rz = 0) => add(m, new THREE.BoxGeometry(w, h, d).rotateZ(rz).translate(x, y + h / 2, z))
  const concrete = surface('plaster', '#b9b4a8')
  const old = surface('plaster', '#8f8a7e')
  const steel = std('#5b6b74', 0.45, 0.6),
    dark = std('#20262a', 0.6),
    red = std('#a8322a', 0.5, 0.3),
    lamp = std('#e9e6da', 0.4)

  // ---- wall: vertical towards the lake, falling away in a long slope towards the river ----
  const W = 11,
    SL = 0.78
  const n = Math.round((KEBAN.z1 - KEBAN.z0) / 10)
  const foot = (z: number): [number, number] => {
    let y = crest
    for (; y > crest - 60; y -= 1) if (y <= hf.at(X - W - (crest - y) * SL, z)) break
    return [X - W - (crest - y + 3) * SL, y - 3]
  }
  const pos: number[] = [],
    uv: number[] = [],
    idx: number[] = []
  const rows: [number, number, number][][] = []
  for (let i = 0; i <= n; i++) {
    const z = KEBAN.z0 + i * 10
    const [fx, fy] = foot(z)
    rows.push([
      [X, Math.min(hf.at(X, z) - 3, crest - 1), z],
      [X, crest, z],
      [X - W, crest, z],
      [fx, fy, z],
    ])
  }
  const T = 6 // metres per texture tile
  for (let i = 0; i < n; i++)
    for (let k = 0; k < 3; k++) {
      const a = rows[i][k],
        b = rows[i][k + 1],
        c = rows[i + 1][k],
        d = rows[i + 1][k + 1]
      const o = pos.length / 3
      for (const p of [a, b, c, d]) {
        pos.push(...p)
        uv.push(p[2] / T, (k === 1 ? p[0] : p[1]) / T)
      }
      idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2)
    }
  const wall = new THREE.BufferGeometry()
  wall.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  wall.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  wall.setIndex(idx)
  wall.computeVertexNormals()
  add(concrete, wall)
  // joints between the blocks the wall was poured in
  const onFace = (z: number, y: number, off = 0): [number, number, number] => [X - W - (crest - y) * SL - off, y, z]
  const slab = (m: THREE.Material, z: number, w: number, y0: number, y1: number, h: number) => {
    const [ax, ay] = onFace(z, y0),
      [bx, by] = onFace(z, y1)
    const len = Math.hypot(bx - ax, by - ay),
      ang = Math.atan2(by - ay, bx - ax)
    add(m, new THREE.BoxGeometry(len, h, w).rotateZ(ang).translate((ax + bx) / 2 - Math.sin(ang) * h * 0.4, (ay + by) / 2 + Math.cos(ang) * h * 0.4, z))
  }
  for (let i = 1; i < n; i += 2) {
    const z = KEBAN.z0 + i * 10
    const [, fy] = foot(z)
    if (crest - fy > 7) slab(old, z, 0.35, fy + 2, crest - 0.6, 0.12)
  }
  // ---- crest road, parapets, lamps ----
  const len = KEBAN.z1 - KEBAN.z0,
    zc = (KEBAN.z0 + KEBAN.z1) / 2
  box(surface('plaster', '#6d6b66'), W - 1.6, 0.12, len, X - W / 2, crest, zc)
  for (const x of [X - 0.35, X - W + 0.35]) box(concrete, 0.5, 1.05, len, x, crest, zc)
  for (let z = KEBAN.z0 + 15; z < KEBAN.z1; z += 30) {
    add(steel, new THREE.CylinderGeometry(0.09, 0.13, 8, 8).translate(X - W + 0.9, crest + 4, z))
    box(steel, 2.2, 0.1, 0.12, X - W + 1.9, crest + 7.9, z)
    box(lamp, 0.8, 0.12, 0.3, X - W + 2.8, crest + 7.8, z)
  }
  // ---- spillway: six gates between piers, chute with training walls, white water ----
  const zS = -3985
  const [, sy] = foot(zS)
  for (let i = 0; i <= 6; i++) {
    const z = zS - 45 + i * 15
    box(concrete, W + 5, 9, 2.6, X - W / 2, crest - 2, z)
    slab(concrete, z, i === 0 || i === 6 ? 2.4 : 1.2, sy + 2, crest - 0.5, i === 0 || i === 6 ? 6 : 2.4)
  }
  box(concrete, W + 1, 1.2, 94, X - W / 2, crest + 7, zS)
  for (let i = 0; i < 6; i++) {
    const z = zS - 37.5 + i * 15
    box(red, 0.6, 6.4, 12.4, X + 0.7, crest - 5.6, z)
    for (let r = 0; r < 4; r++) box(steel, 0.35, 0.3, 12.4, X + 1.1, crest - 5 + r * 1.6, z)
    box(steel, 3.4, 2.4, 3, X - W / 2, crest + 8.2, z)
  }
  const foam = new THREE.MeshStandardMaterial({ color: '#e8f0f2', roughness: 0.55, transparent: true, opacity: 0.8 })
  for (const i of [1, 2, 4]) slab(foam, zS - 37.5 + i * 15, 12, sy + 2, crest - 3, 0.5)
  // ---- penstocks and power house at the foot ----
  const zP = -3810
  const [px, py] = foot(zP)
  const base = Math.max(hf.at(px - 12, zP), hf.at(px - 12, zP - 50), hf.at(px - 12, zP + 50)) - 0.5
  for (let i = 0; i < 8; i++) {
    const z = zP - 52 + i * 15
    const [ax, ay] = onFace(z, py + 3, -0.5),
      [bx, by] = onFace(z, crest - 6, -0.5)
    const l = Math.hypot(bx - ax, by - ay)
    add(steel, new THREE.CylinderGeometry(2.3, 2.3, l, 20).rotateZ(Math.atan2(by - ay, bx - ax) - Math.PI / 2).translate((ax + bx) / 2, (ay + by) / 2, z))
    for (let r = 1; r < 6; r++) add(old, new THREE.CylinderGeometry(2.75, 2.75, 0.8, 20).rotateZ(Math.atan2(by - ay, bx - ax) - Math.PI / 2).translate(ax + ((bx - ax) * r) / 6, ay + ((by - ay) * r) / 6, z))
  }
  const hx = px - 13
  box(old, 28, 14, 134, hx, base - 13, zP)
  box(concrete, 22, 15, 128, hx, base, zP)
  box(old, 23.4, 0.9, 129.4, hx, base + 15, zP)
  for (let i = 0; i < 16; i++) {
    const z = zP - 58 + i * 7.75
    box(dark, 0.3, 8, 4.6, hx - 11.05, base + 4.6, z)
    for (const q of [-1.1, 1.1]) box(steel, 0.4, 8, 0.16, hx - 11.1, base + 4.6, z + q)
    box(concrete, 0.8, 15, 0.9, hx - 11.3, base, z + 3.85)
  }
  for (let i = 0; i < 6; i++) {
    const z = zP - 45 + i * 18,
      x = hx - 20,
      y = hf.at(x, z)
    box(steel, 3.4, 3.4, 5, x, y, z)
    for (let r = -1; r <= 1; r++) add(lamp, new THREE.CylinderGeometry(0.18, 0.26, 2.2, 10).translate(x, y + 4.5, z + r * 1.4))
  }
  // ---- name on the face ----
  {
    const [cv, c] = makeCanvas(1024, 160)
    c.fillStyle = '#f2efe6'
    c.font = '900 128px Arial'
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillText('KEBAN BARAJI', 512, 86)
    const t = new THREE.CanvasTexture(cv)
    t.colorSpace = THREE.SRGBColorSpace
    t.anisotropy = 8
    const m = new THREE.Mesh(new THREE.PlaneGeometry(92, 14.4), new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -2 }))
    const [x, y, z] = onFace(-3650, crest - 11, 0.45)
    m.position.set(x, y, z)
    // reads from the river side, leaning back with the wall
    m.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, 1), new THREE.Vector3(SL, 1, 0).normalize(), new THREE.Vector3(-1, SL, 0).normalize()))
    group.add(m)
  }
  for (const [m, l] of parts) {
    for (const g of l) for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k)
    const me = new THREE.Mesh(mergeGeometries(l), m)
    me.castShadow = me.receiveShadow = true
    group.add(me)
  }
  // ---- water, one cell past the shore so the ground cuts it ----
  const cov = new Map<string, [number, number]>()
  for (const [x, z] of res.cells) for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if (x + a * STEP > X) cov.set(x + a * STEP + ',' + (z + b * STEP), [x + a * STEP, z + b * STEP])
  const wp: number[] = [],
    wn: number[] = [],
    wu: number[] = []
  for (const [x, z] of cov.values()) {
    const h = STEP / 2
    for (const [a, b] of [[-h, -h], [-h, h], [h, -h], [h, -h], [-h, h], [h, h]]) {
      wp.push(x + a, level, z + b)
      wn.push(0, 1, 0)
      wu.push((x + a) / 20, (z + b) / 20)
    }
  }
  const wg = new THREE.BufferGeometry()
  wg.setAttribute('position', new THREE.Float32BufferAttribute(wp, 3))
  wg.setAttribute('normal', new THREE.Float32BufferAttribute(wn, 3))
  wg.setAttribute('uv', new THREE.Float32BufferAttribute(wu, 2))
  const water = new THREE.Mesh(wg, poolWater('#17505f', 0.92))
  water.receiveShadow = true
  group.add(water)
  const solids: { x: number; z: number; r: number }[] = []
  for (let z = zP - 60; z <= zP + 60; z += 12) solids.push({ x: hx, z, r: 12 })
  return { group, solids }
}

/** "welcome" boards over the roads that lead into each district town */
export function buildWelcome(data: WorldData, hf: Heightfield, roads: RoadIndex): THREE.Group {
  const group = new THREE.Group()
  const steel = std('#7d858a', 0.45, 0.7),
    back = std('#5d6468', 0.6, 0.4)
  const geo: THREE.BufferGeometry[] = [],
    backs: THREE.BufferGeometry[] = []
  for (const d of data.districts ?? []) {
    const found: { x: number; z: number; yaw: number; w: number; a: number; c: number }[] = []
    for (const r of data.roads) {
      if (r.c > 4 || r.b || r.u) continue
      for (let i = 0; i + 3 < r.p.length; i += 2) {
        const [ax, az, bx, bz] = [r.p[i], r.p[i + 1], r.p[i + 2], r.p[i + 3]]
        const da = Math.hypot(ax - d.x, az - d.z),
          db = Math.hypot(bx - d.x, bz - d.z)
        if (da < 760 === db < 760) continue
        const t = (760 - da) / (db - da),
          x = ax + (bx - ax) * t,
          z = az + (bz - az) * t
        // board faces outwards, towards whoever arrives
        const s = da > db ? -1 : 1
        found.push({ x, z, yaw: Math.atan2((bx - ax) * s, (bz - az) * s), w: r.w, a: Math.atan2(z - d.z, x - d.x), c: r.c })
      }
    }
    found.sort((a, b) => a.c - b.c)
    const used: number[] = []
    let mat: THREE.MeshStandardMaterial | null = null
    for (const f of found) {
      if (used.length >= 3) break
      if (used.some((a) => Math.abs(Math.atan2(Math.sin(a - f.a), Math.cos(a - f.a))) < 0.9)) continue
      used.push(f.a)
      if (!mat) {
        const [cv, c] = makeCanvas(768, 224)
        c.fillStyle = '#0d4f9e'
        c.fillRect(0, 0, 768, 224)
        c.strokeStyle = '#ffffff'
        c.lineWidth = 7
        c.strokeRect(12, 12, 744, 200)
        c.fillStyle = '#ffffff'
        c.textAlign = 'center'
        c.font = '900 104px Arial'
        c.fillText(d.n.toLocaleUpperCase('tr'), 384, 118, 700)
        c.font = '700 42px Arial'
        c.fillText('Hoş geldiniz  ·  Rakım ' + Math.round(hf.at(d.x, d.z) / 10) * 10 + ' m', 384, 180, 700)
        const t = new THREE.CanvasTexture(cv)
        t.colorSpace = THREE.SRGBColorSpace
        t.anisotropy = 8
        mat = new THREE.MeshStandardMaterial({ map: t, roughness: 0.42, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: 0.06 })
      }
      const y = hf.at(f.x, f.z),
        half = f.w / 2 + 1.6
      const M = new THREE.Matrix4().makeRotationY(f.yaw).setPosition(f.x, y, f.z)
      const clear = [-1, 1].every((s) => (roads.surface(f.x + Math.cos(f.yaw) * s * half, f.z - Math.sin(f.yaw) * s * half) ?? -1) < 0)
      if (!clear) {
        used.pop()
        continue
      }
      for (const s of [-1, 1]) geo.push(new THREE.CylinderGeometry(0.13, 0.17, 8.6, 10).translate(s * half, 3.6, 0).applyMatrix4(M))
      for (const h of [6.1, 7.7]) geo.push(new THREE.CylinderGeometry(0.08, 0.08, half * 2, 8).rotateZ(Math.PI / 2).translate(0, h, 0).applyMatrix4(M))
      const board = new THREE.Mesh(new THREE.PlaneGeometry(6.9, 2.01), mat)
      board.applyMatrix4(new THREE.Matrix4().multiplyMatrices(M, new THREE.Matrix4().makeTranslation(0, 6.9, 0.16)))
      group.add(board)
      backs.push(new THREE.BoxGeometry(6.96, 2.07, 0.08).translate(0, 6.9, 0.11).applyMatrix4(M))
    }
  }
  for (const [g, m] of [[geo, steel], [backs, back]] as const) {
    if (!g.length) continue
    const me = new THREE.Mesh(mergeGeometries(g as THREE.BufferGeometry[]), m)
    me.castShadow = true
    group.add(me)
  }
  return group
}
