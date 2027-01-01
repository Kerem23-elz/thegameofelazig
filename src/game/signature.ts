// Hand-modelled "signature" buildings: 50 real Elazığ landmarks, each with its own silhouette,
// materials and details (based on photos / architectural descriptions of the real places).
import * as THREE from 'three'
import { poolWater } from '../graphics/water'
import { mulberry } from './data'
import { shared } from './shared'
import { cardFoliage } from './props'
import { ataturkStadyumu } from './stadium'
import { huzurlu7 } from './apartments'
import { CELL, clamp, facadeMat, plain, type Collector, type Ctx } from './landmarkmodels'

// ---------- shared helpers ----------
const rub = (h: string) => facadeMat('rubble', h)
const ash = (h: string) => facadeMat('rubble', h)
const brick = (h: string) => facadeMat('brick', h)
const lead = () => plain('#7f7c76', 0.85, 0)
const zinc = () => plain('#8a8780', 0.85, 0)
const copper = () => plain('#5f9c8a', 0.45, 0.5)
const redTile = () => plain('#a4472f', 0.8)
const dark = () => plain('#1d1a17', 0.9)
const gold = () => plain('#c9b25a', 0.3, 0.8)
const cream = () => plain('#ece5d3', 0.8)
const glassM = () => plain('#4d6c86', 0.12, 0.7)

/** cylinder with UVs scaled in metres so brick / stone courses keep their size */
function tcyl(c: Collector, rt: number, rb: number, h: number, x: number, y: number, z: number, m: THREE.Material, seg = 16, rz = 0, ry = 0) {
  const g = new THREE.CylinderGeometry(rt, rb, h, seg, 1, false).translate(0, h / 2, 0)
  const uv = g.attributes.uv
  const circ = Math.PI * 2 * Math.max(rt, rb)
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * circ) / CELL, (uv.getY(i) * h) / CELL)
  c.add(g, m, c.place(x, y, z, ry, 0, rz))
}
/** lumpy boulder (flat shaded) for rock outcrops */
function rock(c: Collector, m: THREE.Material, sx: number, sy: number, sz: number, x: number, y: number, z: number, seed: number, ry = 0) {
  const g = new THREE.IcosahedronGeometry(1, 2)
  const p = g.attributes.position
  const r = mulberry(seed)
  const memo = new Map<string, number>()
  for (let i = 0; i < p.count; i++) {
    const key = `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`
    let d = memo.get(key)
    if (d === undefined) memo.set(key, (d = 0.8 + r() * 0.4))
    p.setXYZ(i, p.getX(i) * d, p.getY(i) * d, p.getZ(i) * d)
  }
  g.computeVertexNormals()
  const uv = g.attributes.uv
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * (sx + sz) * 1.6) / CELL, (uv.getY(i) * sy * 3) / CELL)
  c.add(g, m, c.place(x, y, z, ry, 0, 0, sx, sy, sz))
}
function pine(c: Collector, x: number, z: number, s = 1, y = 0) {
  c.cyl(0.18 * s, 0.26 * s, 2.6 * s, x, y, z, plain('#4d3b2a'), 6)
  const { geo, mat } = cardFoliage('pine', ['#2f5a35', '#35633a', '#2a4f30'][Math.floor((x * 7 + z * 3) % 3 + 3) % 3])
  c.add(geo, mat, c.place(x, y + 1.3 * s, z, (x + z) * 0.37, 0, 0, 3.4 * s, 8 * s, 3.4 * s))
}
function leafTree(c: Collector, x: number, z: number, s = 1, y = 0) {
  c.cyl(0.16 * s, 0.24 * s, 2.8 * s, x, y, z, plain('#5b4331'), 6)
  const { geo, mat } = cardFoliage('round', ['#4f7a35', '#5d8a3c', '#6b9444', '#44702f'][Math.floor((x * 5 + z * 11) % 4 + 4) % 4])
  c.add(geo, mat, c.place(x, y + 4.1 * s, z, (x - z) * 0.31, 0, 0, 2.6 * s, 2.3 * s, 2.6 * s))
}
function lampPost(c: Collector, x: number, z: number) {
  c.cyl(0.07, 0.09, 4.2, x, 0, z, plain('#2d3237', 0.5, 0.6), 6)
  c.sphere(0.22, x, 4.35, z, plain('#fff2c6', 0.4))
}
function steps(c: Collector, w: number, z: number, n: number, y = 0) {
  for (let i = 0; i < n; i++) c.box(w + i * 0.5, 0.18, 0.5, 0, y + i * 0.18, z + (n - i) * 0.5, plain('#bdb6a6'), plain('#bdb6a6'))
}
/** pointed-arch opening: dark panel + half-round top, set on a wall facing +z at depth z */
function archOpen(c: Collector, w: number, h: number, x: number, y: number, z: number, m: THREE.Material = dark(), frame?: THREE.Material) {
  if (frame) {
    c.box(w + 0.7, h + 0.4 + w * 0.5, 0.16, x, y, z - 0.04, frame, frame)
    c.cyl((w + 0.7) / 2, (w + 0.7) / 2, 0.16, x, y + h + 0.2, z - 0.04, frame, 14, false, Math.PI / 2)
  }
  c.box(w, h, 0.2, x, y, z, m, m)
  c.cyl(w / 2, w / 2, 0.2, x, y + h, z, m, 14, false, Math.PI / 2)
}
function tombstones(c: Collector, x0: number, z0: number, cols: number, rows: number, rnd: () => number) {
  for (let i = 0; i < cols; i++)
    for (let j = 0; j < rows; j++) {
      const hh = 0.7 + rnd() * 0.5
      c.box(0.42, hh, 0.12, x0 + i * 1.5 + rnd() * 0.3, 0, z0 + j * 2.0 + rnd() * 0.3, plain('#c9c2b0'), plain('#bdb6a2'), (rnd() - 0.5) * 0.3)
    }
}
function minaretPencil(c: Collector, x: number, z: number, H: number, body: THREE.Material, cap: THREE.Material, rail = cream()) {
  tcyl(c, 1.5, 1.7, 3.2, x, 0, z, body, 8)
  tcyl(c, 0.78, 0.9, H - 3.2, x, 3.2, z, body, 16)
  for (const f of [0.74, 0.9]) {
    const y = 3.2 + (H - 3.2) * f
    c.cyl(1.45, 1.45, 0.3, x, y, z, body, 16)
    c.cyl(1.3, 1.3, 0.85, x, y + 0.3, z, rail, 16, true)
  }
  c.cyl(0.62, 0.7, 2.6, x, H - 1.2, z, body, 12)
  c.cone(0.95, 5.2, x, H + 1.4, z, cap, 12)
  c.cyl(0.04, 0.04, 1.2, x, H + 6.5, z, gold(), 5)
}
function flagBig(c: Collector, x: number, y: number, z: number, h: number, ry = 0) {
  c.flag(x, y, z, h, ry)
}

// ---------- 1. Harput Kalesi (sandstone keep on a rock outcrop, per photo) ----------
function harputKalesi(k: Ctx) {
  const { c, rnd, hf } = k
  const wall = rub('#bfa77f')
  const wallDark = rub('#a98f68')
  const light = ash('#dccdaa')
  const rockM = facadeMat('rock', '#c3a67b')
  const top = plain('#8d7f66')
  const base = hf.at(k.wx(0, 0)[0], k.wx(0, 0)[1])
  // outer ring wall: same outline as the collision footprint in props.ts
  const N = 22
  const pts: [number, number][] = []
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2
    const r = 62 + 22 * Math.sin(a * 2 + 1) + 12 * Math.cos(a * 3)
    pts.push([Math.cos(a) * r * 1.25, Math.sin(a) * r * 0.8])
  }
  for (let i = 0; i < N; i++) {
    const [x0, z0] = pts[i],
      [x1, z1] = pts[(i + 1) % N]
    if (rnd() < 0.14) continue
    const len = Math.hypot(x1 - x0, z1 - z0)
    const [wx0, wz0] = k.wx(x0, z0)
    const [wx1, wz1] = k.wx(x1, z1)
    const y = Math.min(hf.at(wx0, wz0), hf.at(wx1, wz1)) - base
    const h = 5 + rnd() * 2.5 - (rnd() < 0.3 ? 2.5 : 0)
    const ry = -Math.atan2(z1 - z0, x1 - x0)
    c.box(len + 0.4, h + 3, 2.4, (x0 + x1) / 2, y - 3, (z0 + z1) / 2, wall, top, ry)
    for (let t = 0; t < len - 1; t += 2.6) {
      const f = t / len
      c.box(1.3, 1.0, 2.4, x0 + (x1 - x0) * f, y + h, z0 + (z1 - z0) * f, wallDark, top, ry)
    }
  }
  for (let i = 0; i < N; i += 3) {
    const [x, z] = pts[i]
    const [wx, wz] = k.wx(x, z)
    const y = hf.at(wx, wz) - base
    tcyl(c, 4.0, 4.6, 12 + rnd() * 3, x, y - 3, z, wall, 12)
    for (let m = 0; m < 8; m++) {
      const a = (m / 8) * 6.283
      c.box(0.9, 0.9, 1.0, x + Math.cos(a) * 4.1, y + 9, z + Math.sin(a) * 4.1, wallDark, top, -a)
    }
  }
  // --- the keep on its rock, as in the photograph ---
  const ox = 0,
    oz = 0
  const rocks: [number, number, number, number, number, number, number][] = [
    [24, 9, 17, 0, 3.5, 0, 11],
    [14, 6, 11, -17, 1.8, 3, 21],
    [15, 8, 11, 16, 2.6, -2, 31],
    [10, 6, 9, 7, 8.5, 6, 41],
    [11, 5, 8, -9, 8, -4, 51],
    [9, 4, 7, 0, 11, -2, 61],
    [8, 3.5, 7, 22, 1, 5, 71],
  ]
  for (const [sx, sy, sz, x, y, z, sd] of rocks) rock(c, rockM, sx, sy, sz, ox + x, y - 1.5, oz + z, sd, rnd() * 3)
  // main keep: stepped, blocky mass of rubble masonry
  c.box(15, 12, 12, ox - 1, 8.5, oz, wall, top, 0.05)
  c.box(10, 6, 9, ox - 3, 20.5, oz - 1, wall, top, 0.05)
  c.box(7, 4, 6.4, ox - 2.5, 26.5, oz - 1.2, wallDark, top, 0.05)
  for (let i = -3; i <= 3; i++) c.box(1.1, 1.2, 1.2, ox - 2.5 + i * 1.0, 30.5, oz - 4.2, wallDark, top)
  // buttress and wall to the left
  c.box(7, 8, 7, ox - 13, 7, oz + 5, wall, top, -0.1)
  for (let i = 0; i < 5; i++) c.box(1.4, 1.1, 1.8, ox - 16 + i * 1.7, 15, oz + 5, wallDark, top)
  // round ashlar tower, front-left (light cylinder with a flat parapet)
  tcyl(c, 4.0, 4.5, 19, ox - 9, 3.5, oz + 8.5, light, 18)
  c.cyl(4.4, 4.4, 0.5, ox - 9, 22.5, oz + 8.5, plain('#bfae8a'), 18)
  for (let m = 0; m < 12; m++) {
    const a = (m / 12) * 6.283
    c.box(1.3, 1.1, 0.9, ox - 9 + Math.cos(a) * 4.2, 23, oz + 8.5 + Math.sin(a) * 4.2, light, top, -a)
  }
  // stepped wall descending to the right
  for (let i = 0; i < 9; i++) c.box(3.2, 10 - i * 0.9, 5.5, ox + 8 + i * 2.8, 9 + (-i * 0.2), oz - 2 + i * 0.12, i % 2 ? wall : wallDark, top, -0.05)
  // dark gate arch and slit windows in the keep
  c.box(2.6, 4.4, 0.4, ox - 1, 8.5, oz + 6.15, dark(), dark())
  c.cyl(1.3, 1.3, 0.4, ox - 1, 12.9, oz + 6.15, dark(), 12, false, Math.PI / 2)
  for (let i = 0; i < 4; i++) c.box(0.4, 1.6, 0.3, ox - 5.5 + i * 3.2, 15.4, oz + 6.15, dark(), dark())
  // Belek Burcu: oval domed tower in the rear
  tcyl(c, 4.4, 5.0, 15, ox + 17, 1, oz - 9, wall, 14)
  c.dome(4.6, ox + 17, 16, oz - 9, rub('#c2a981'), 0.8)
  // beehive cistern (domed, in the foreground)
  c.dome(6, ox + 4, 3, oz + 21, rub('#c2a981'), 0.7)
  c.box(1.4, 2, 1.4, ox + 4, 3, oz + 21, dark(), dark())
  c.cyl(7, 7.4, 3, ox + 4, 0, oz + 21, wallDark, 18)
  // flag on the roof
  flagBig(c, ox - 2.5, 30.5, oz - 1.2, 15)
  // pines around
  for (const [x, z, s] of [[-28, 14, 1.5], [-23, 20, 1.2], [-33, 8, 1.7], [24, 14, 1.4], [29, 10, 1.1], [14, 28, 1.3]] as [number, number, number][]) pine(c, x, z, s, -1)
}

// ---------- 2. Harput Ulu Camii (rubble box, flat grey roof, tall brick minaret, per photo) ----------
function harputUlu(k: Ctx) {
  const { c, rnd, name } = k
  const w = clamp(k.W, 28, 34),
    l = clamp(k.L, 18, 22)
  const wallM = rub('#b9ab8f')
  const stoneL = ash('#d3c6a6')
  const h = 6.4
  c.box(w, h, l, 0, 0, 0, wallM, zinc())
  c.box(w + 0.3, 0.4, l + 0.3, 0, h, 0, plain('#a2977f'))
  // shallow, flat-looking grey roof (slightly proud of the parapet), plus a long ridge strip
  c.hip(w + 0.4, l + 0.4, 1.6, 0, h + 0.4, 0, zinc())
  c.box(w * 0.5, 0.2, 0.5, 0, h + 1.95, 0, plain('#6f787d', 0.5, 0.5), plain('#6f787d', 0.5, 0.5))
  // portal: tall pointed arch in a framed stone surround, slightly left of centre
  const px = w * 0.16
  c.box(4.6, 6.0, 0.5, px, 0, l / 2 + 0.2, stoneL, stoneL)
  c.box(5.2, 0.5, 0.7, px, 6.0, l / 2 + 0.25, plain('#cbbd9a'))
  archOpen(c, 2.0, 3.2, px, 0.0, l / 2 + 0.5, dark(), stoneL)
  c.box(1.3, 2.4, 0.1, px, 0.2, l / 2 + 0.62, plain('#7a4a28', 0.8), plain('#7a4a28'))
  // side arched windows
  for (const s of [-1, 1])
    for (let i = 0; i < 3; i++) {
      const x = s * (w * 0.2 + i * 3.4) - (s > 0 ? -px * 0.6 : px * 0.4) - (s > 0 ? 6 : 0)
      if (Math.abs(x - px) < 3.2 || Math.abs(x) > w / 2 - 1.6) continue
      archOpen(c, 0.9, 1.7, x, 2.2, l / 2 + 0.12, plain('#2b3c4c'))
    }
  for (const x of [-w * 0.36, -w * 0.18]) archOpen(c, 1.0, 1.8, x, 2.2, l / 2 + 0.12, plain('#2b3c4c'))
  // minaret: tall stone-and-brick cylinder with a 12-sided base, slight lean, conical metal cap
  const mx = -w / 2 + 3.2,
    mz = l / 2 - 3.0
  const lean = 0.09
  const brk = brick('#a96a42')
  tcyl(c, 2.1, 2.4, 3.4, mx, 0, mz, rub('#b9ab8f'), 12)
  c.cyl(2.45, 2.45, 0.3, mx, 3.4, mz, plain('#a2977f'), 12)
  const shaftH = 17
  tcyl(c, 1.35, 1.65, shaftH, mx, 3.7, mz, brk, 18, -lean)
  const topX = mx + Math.sin(lean) * shaftH
  tcyl(c, 1.0, 1.1, 0.8, topX, 3.7 + shaftH - 0.2, mz, stoneL, 18)
  c.cyl(2.0, 1.9, 0.45, topX, 3.7 + shaftH + 0.6, mz, stoneL, 18)
  c.cyl(1.82, 1.82, 1.0, topX, 3.7 + shaftH + 1.05, mz, plain('#c9bf9f', 0.85), 18, true)
  c.cyl(1.9, 1.9, 0.15, topX, 3.7 + shaftH + 2.05, mz, stoneL, 18)
  tcyl(c, 1.0, 1.25, 4.8, topX, 3.7 + shaftH + 0.9, mz, brick('#a96a42'), 16)
  // pale stone bands and a belt of lozenge tiles, as in the Artuqid brick patterns
  for (const f of [0.18, 0.42, 0.66, 0.86]) {
    const yy = 3.7 + shaftH * f
    const cx = mx + Math.sin(lean) * shaftH * f
    const rr = 1.65 - 0.3 * f
    c.cyl(rr + 0.06, rr + 0.06, 0.22, cx, yy, mz, stoneL, 18, false, 0, 0)
  }
  for (const f of [0.3, 0.54, 0.76]) {
    const yy = 3.7 + shaftH * f
    const cx = mx + Math.sin(lean) * shaftH * f
    const rr = 1.62 - 0.3 * f
    for (let q = 0; q < 14; q++) {
      const a = (q / 14) * 6.283
      c.box(0.34, 0.34, 0.12, cx + Math.cos(a) * rr, yy, mz + Math.sin(a) * rr, stoneL, stoneL, -a + 0.78)
    }
  }
  // arcaded side court (brick arches) along the east wall
  for (let i = 0; i < 6; i++) {
    const zz = -l / 2 + 2 + i * ((l - 4) / 5)
    c.box(0.7, 3.6, 0.7, w / 2 + 3.2, 0, zz, brick('#a96a42'), brick('#a96a42'))
    c.cyl(1.4, 1.4, 0.7, w / 2 + 3.2, 3.2, zz + ((l - 4) / 10), brick('#a96a42'), 10, false, Math.PI / 2, 0, Math.PI / 2)
  }
  c.box(3.4, 0.35, l - 2, w / 2 + 1.6, 4.1, 0, plain('#8a8579'), plain('#8a8579'))
  c.cone(1.45, 3.8, topX, 3.7 + shaftH + 5.5, mz, plain('#7d878c', 0.35, 0.6), 12)
  c.cyl(0.05, 0.05, 1.2, topX, 3.7 + shaftH + 9.2, mz, gold(), 5)
  // courtyard: low wall, pines, a leafy tree and the graveyard in front
  c.box(w + 8, 1.0, 0.4, 0, 0, l / 2 + 9, rub('#b0a38a'), plain('#a2977f'))
  for (const [x, z, s] of [[-w / 2 - 3, 2, 1.6], [w / 2 + 3, -4, 1.5], [w / 2 - 2, l / 2 + 5, 1.2]] as [number, number, number][]) (rnd() < 0.5 ? pine : leafTree)(c, x, z, s)
  tombstones(c, w * 0.12, l / 2 + 4.2, 8, 2, rnd)
  steps(c, 5, l / 2 + 0.6, 3)
  void name
}

// ---------- small Harput mosque (rubble walls, short stone minaret) ----------
function harputMosque(k: Ctx, o: { wall: string; min?: number; hipH?: number; wide?: number; dome?: boolean; side?: number; arcade?: number }) {
  const { c, rnd } = k
  const w = clamp(k.W, 11, 17) * (o.wide ?? 1),
    l = clamp(k.L, 11, 16)
  const wm = rub(o.wall)
  c.box(w, 5.4, l, 0, 0, 0, wm, lead())
  c.box(w + 0.3, 0.35, l + 0.3, 0, 5.4, 0, plain('#a39880'))
  if (o.dome) {
    c.cyl(w * 0.24, w * 0.26, 1.8, 0, 5.75, 0, rub(o.wall), 12)
    c.dome(w * 0.25, 0, 7.55, 0, lead(), 0.9)
    c.cone(0.12, 1.4, 0, 9.4, 0, gold(), 5)
  } else c.hip(w + 0.4, l + 0.4, o.hipH ?? 2.2, 0, 5.75, 0, lead())
  archOpen(c, 1.7, 2.8, 0, 0, l / 2 + 0.12, dark(), ash('#d3c6a6'))
  for (const x of [-w * 0.3, w * 0.3]) archOpen(c, 0.8, 1.4, x, 2.0, l / 2 + 0.1, plain('#2b3c4c'))
  if (o.arcade) {
    // son cemaat yeri: stone porch with a row of round arches across the front
    const n = o.arcade,
      pw = w * 0.92,
      seg = pw / n
    const st = rub(o.wall)
    c.box(pw, 0.35, 3.4, 0, 3.7, l / 2 + 1.7, plain('#a39880'), lead())
    for (let i = 0; i <= n; i++) c.box(0.8, 3.7, 0.8, -pw / 2 + i * seg, 0, l / 2 + 3.0, st, st)
    for (let i = 0; i < n; i++) {
      const x = -pw / 2 + (i + 0.5) * seg
      c.cyl(seg / 2 - 0.2, seg / 2 - 0.2, 0.7, x, 3.0, l / 2 + 3.0, st, 12, false, Math.PI / 2, 0, 0)
      c.box(seg - 1.3, 2.6, 0.2, x, 0, l / 2 + 2.9, dark(), dark())
    }
  }
  const mx = (o.side ?? 1) * (w / 2 - 1.2)
  tcyl(c, 1.5, 1.7, 3, mx, 0, l / 2 - 1.2, rub(o.wall), 8)
  tcyl(c, 0.85, 1.1, (o.min ?? 14) - 3, mx, 3, l / 2 - 1.2, rub(o.wall), 14)
  c.cyl(1.4, 1.4, 0.3, mx, (o.min ?? 14) * 0.8, l / 2 - 1.2, plain('#c4b895'), 14)
  c.cyl(1.2, 1.2, 0.8, mx, (o.min ?? 14) * 0.8 + 0.3, l / 2 - 1.2, cream(), 14, true)
  c.cone(1.0, 4, mx, (o.min ?? 14) - 0.2, l / 2 - 1.2, lead(), 12)
  c.cyl(0.04, 0.04, 1, mx, (o.min ?? 14) + 3.8, l / 2 - 1.2, gold(), 5)
  c.box(w + 6, 1.0, 0.4, 0, 0, l / 2 + 6, rub('#b0a38a'), plain('#a2977f'))
  pine(c, -w / 2 - 3, 2, 1.3)
  leafTree(c, w / 2 + 3, l / 2 + 2, 1.1)
  tombstones(c, -w * 0.3, l / 2 + 3, 4, 1, rnd)
}

// ---------- tombs (türbe) ----------
function turbe(k: Ctx, o: { kind: 'oct' | 'cyl' | 'cube'; wall: string; mescit?: boolean }) {
  const { c, rnd } = k
  const wm = rub(o.wall)
  if (o.kind === 'oct') {
    tcyl(c, 3.4, 3.8, 5.8, 0, 0, 0, wm, 8)
    c.cyl(3.7, 3.7, 0.45, 0, 5.8, 0, plain('#a39880'), 8)
    tcyl(c, 2.9, 3.0, 1.8, 0, 6.2, 0, wm, 8)
    c.dome(3.1, 0, 8.0, 0, lead(), 0.85)
    c.cone(0.1, 1.2, 0, 10.6, 0, gold(), 5)
  } else if (o.kind === 'cyl') {
    tcyl(c, 3.0, 3.2, 6.2, 0, 0, 0, wm, 16)
    c.cyl(3.3, 3.3, 0.4, 0, 6.2, 0, plain('#a39880'), 16)
    c.cone(3.3, 5.2, 0, 6.6, 0, plain('#8e8f89', 0.6), 16)
  } else {
    c.box(7.4, 5.6, 7.4, 0, 0, 0, wm, lead())
    c.box(7.8, 0.4, 7.8, 0, 5.6, 0, plain('#a39880'))
    tcyl(c, 2.6, 2.7, 1.6, 0, 6, 0, wm, 8)
    c.dome(2.7, 0, 7.6, 0, lead(), 0.9)
  }
  archOpen(c, 1.1, 2.3, 0, 0, 3.7, dark(), ash('#d3c6a6'))
  if (o.mescit) {
    c.box(9, 4.4, 8, 10, 0, 1, wm, lead())
    c.hip(9.6, 8.6, 1.9, 10, 4.4, 1, lead())
    tcyl(c, 0.7, 0.9, 9, 13.5, 0, 4, wm, 12)
    c.cone(0.9, 2.6, 13.5, 9, 4, lead(), 10)
    archOpen(c, 1.2, 2.2, 10, 0, 5.1, dark(), ash('#d3c6a6'))
  }
  c.box(14, 0.9, 0.35, 3, 0, 8.5, rub('#b0a38a'), plain('#a2977f'))
  c.box(0.35, 0.9, 14, -5.5, 0, 2, rub('#b0a38a'), plain('#a2977f'))
  tombstones(c, -4, 6, 5, 2, rnd)
  leafTree(c, -5, -4, 1.3)
  pine(c, 7, -6, 1.2)
}

// ---------- churches ----------
function kilise(k: Ctx, o: { wall: string; dome?: boolean; ruin?: boolean; tower?: boolean }) {
  const { c, rnd } = k
  const w = clamp(k.W, 10, 14),
    l = clamp(k.L, 16, 22)
  const wm = rub(o.wall)
  if (o.ruin) {
    for (let i = 0; i < 9; i++) {
      const h = 2 + rnd() * 6
      c.box(1.4 + rnd() * 3, h, 1.1, -w / 2 + rnd() * w, 0, -l / 2 + rnd() * l, wm, plain('#8d7f66'), rnd() * 3)
    }
    for (const s of [-1, 1]) {
      c.box(1.4, 7.5, 1.2, s * 3.4, 0, -l / 2 + 2, wm, plain('#8d7f66'))
      c.cyl(3.4, 3.4, 1.2, 0, 7.5, -l / 2 + 2, wm, 12, false, Math.PI / 2)
      c.cyl(2.6, 2.6, 1.3, 0, 7.5, -l / 2 + 2, plain('#3b362c'), 12, false, Math.PI / 2)
    }
    for (let i = 0; i < 16; i++) c.box(0.5 + rnd() * 0.8, 0.4, 0.6, (rnd() - 0.5) * w * 1.3, 0, (rnd() - 0.5) * l, wm, wm, rnd() * 3)
    return
  }
  c.box(w, 6.8, l, 0, 0, 0, wm, lead())
  c.gable(w, l, 3.0, 0, 6.8, 0, o.dome ? plain('#8b4a38', 0.8) : lead())
  // semicircular apse at the east end
  tcyl(c, w * 0.28, w * 0.28, 5.4, 0, 0, -l / 2 - 0.2, wm, 14)
  c.cone(w * 0.3, 2.6, 0, 5.4, -l / 2 - 0.2, lead(), 14)
  if (o.dome) {
    c.cyl(w * 0.28, w * 0.3, 2.4, 0, 9.4, -l * 0.1, wm, 12)
    c.dome(w * 0.28, 0, 11.8, -l * 0.1, lead(), 0.9)
    c.box(0.2, 1.6, 0.2, 0, 13.9, -l * 0.1, gold(), gold())
    c.box(1.0, 0.2, 0.2, 0, 14.5, -l * 0.1, gold(), gold())
  }
  // west door and arched windows, small bell gable
  archOpen(c, 1.6, 2.6, 0, 0, l / 2 + 0.12, plain('#4a3524'), ash('#d3c6a6'))
  for (const x of [-w * 0.3, w * 0.3]) archOpen(c, 0.7, 1.6, x, 3, l / 2 + 0.12, plain('#2b3c4c'))
  for (const s of [-1, 1]) for (let i = -1; i <= 1; i++) c.box(0.1, 2.4, 0.7, s * (w / 2 + 0.03), 2.4, i * (l / 4), plain('#2b3c4c'), plain('#2b3c4c'))
  if (o.tower !== false) {
    c.box(2.2, 3, 1.0, 0, 9.6, l / 2 - 0.5, wm, wm)
    c.box(0.9, 1.2, 0.3, 0, 11.2, l / 2 - 0.5, dark(), dark())
    c.box(0.15, 1.4, 0.15, 0, 12.6, l / 2 - 0.5, gold(), gold())
    c.box(0.7, 0.15, 0.15, 0, 13.1, l / 2 - 0.5, gold(), gold())
  }
  c.box(w + 8, 1.4, 0.4, 0, 0, l / 2 + 7, rub('#a89b82'), plain('#9a8f78'))
  pine(c, w / 2 + 3, 0, 1.4)
  leafTree(c, -w / 2 - 3, l * 0.2, 1.2)
  steps(c, 3, l / 2 + 0.5, 3)
}

// ---------- Harput traditional house (stone ground floor, timber-framed jetty above) ----------
function harputEv(k: Ctx, o: { plaster: string; cup?: boolean; lyre?: boolean }) {
  const { c } = k
  const w = clamp(k.W, 11, 15),
    l = clamp(k.L, 9, 12)
  const wood = plain('#6e4b2f', 0.85)
  c.box(w, 3.6, l, 0, 0, 0, rub('#b7a583'), plain('#7e6a50'))
  // upper floor leans out (cumba)
  c.box(w + 1.2, 3.2, l + 1.0, 0, 3.6, 0.1, facadeMat('plaster', o.plaster), plain('#5e4a38'))
  for (let i = 0; i <= 6; i++) c.box(0.2, 3.2, 0.14, -w / 2 - 0.5 + (i * (w + 1)) / 6, 3.6, l / 2 + 0.68, wood, wood)
  c.box(w + 1.3, 0.22, 0.2, 0, 3.55, l / 2 + 0.66, wood, wood)
  c.box(w + 1.3, 0.22, 0.2, 0, 6.65, l / 2 + 0.66, wood, wood)
  for (let i = 0; i < 4; i++) {
    c.box(1.2, 1.6, 0.12, -w * 0.36 + i * (w * 0.24), 4.2, l / 2 + 0.72, plain('#25384a'), plain('#25384a'))
    c.box(1.45, 0.14, 0.2, -w * 0.36 + i * (w * 0.24), 5.9, l / 2 + 0.74, wood, wood)
  }
  c.box(w + 2.2, 0.5, l + 2.0, 0, 6.8, 0.1, plain('#5a4430'), plain('#6a5a46'))
  c.box(1.2, 2.6, 1.2, w * 0.3, 7.3, -l * 0.2, rub('#a59b88'), plain('#8a8070'))
  archOpen(c, 1.3, 2.2, -w * 0.2, 0, l / 2 + 0.1, plain('#4b3524'), ash('#d3c6a6'))
  for (const x of [w * 0.15, w * 0.34]) c.box(0.9, 1.2, 0.1, x, 1.2, l / 2 + 0.07, plain('#25384a'), plain('#25384a'))
  // garden wall with a gate
  c.box(w + 6, 1.8, 0.45, 0, 0, l / 2 + 4, rub('#b0a38a'), plain('#a2977f'))
  c.box(2.6, 2.6, 0.7, 0, 0, l / 2 + 4, ash('#d3c6a6'), ash('#d3c6a6'))
  leafTree(c, w / 2 + 2.5, l / 2 + 1, 1.2)
  if (o.cup) {
    // giant coffee cup (Kahve Fincanı Müzesi)
    c.cyl(1.3, 0.9, 1.6, -w / 2 - 3.5, 0, l / 2 + 2, plain('#f2f0ea', 0.4), 16)
    c.cyl(1.6, 1.3, 0.2, -w / 2 - 3.5, 0, l / 2 + 2, plain('#e7e2d6', 0.5), 16)
    const hdl = new THREE.TorusGeometry(0.55, 0.14, 8, 14, Math.PI * 1.3)
    c.add(hdl, plain('#f2f0ea', 0.4), c.place(-w / 2 - 2.0, 0.9, l / 2 + 2, 0, 0, -Math.PI / 2 + 0.2))
    c.cyl(1.2, 1.2, 0.1, -w / 2 - 3.5, 1.55, l / 2 + 2, plain('#3b2415', 0.3), 16)
  }
  if (o.lyre) {
    for (const s of [-1, 1]) c.box(0.14, 2.8, 0.14, -w / 2 - 3.5 + s * 0.8, 0, l / 2 + 2, plain('#7a4a24'), plain('#7a4a24'))
    c.box(1.8, 0.14, 0.14, -w / 2 - 3.5, 2.7, l / 2 + 2, plain('#7a4a24'), plain('#7a4a24'))
    for (let i = -2; i <= 2; i++) c.box(0.03, 2.4, 0.03, -w / 2 - 3.5 + i * 0.3, 0.2, l / 2 + 2, plain('#e8d9a0'), plain('#e8d9a0'))
  }
}

// ---------- civic / modern / education ----------
type Civic = {
  floors: number
  wall: string
  glass?: boolean
  portico?: number
  pediment?: boolean
  tower?: 'clock' | 'dome' | 'slab' | 'steeple'
  roof?: 'hip' | 'flat' | 'barrel'
  band?: string
  podium?: boolean
  w?: [number, number]
  l?: [number, number]
}
function civic(k: Ctx, o: Civic) {
  const { c, name, rnd } = k
  const w = clamp(k.W, o.w?.[0] ?? 24, o.w?.[1] ?? 46),
    l = clamp(k.L, o.l?.[0] ?? 14, o.l?.[1] ?? 24)
  const H = o.floors * CELL
  const wallM = o.glass ? facadeMat('glass', o.wall) : facadeMat('plaster', o.wall)
  c.box(w, H, l, 0, 0, 0, wallM, concrete())
  if (o.podium) c.box(w + 6, 4, l + 4, 0, 0, 0, facadeMat('plaster', o.wall), concrete())
  c.box(w + 0.8, 0.7, l + 0.8, 0, H, 0, plain(o.band ?? '#cfc6ae'))
  if (o.band) c.box(w + 0.3, 0.9, l + 0.3, 0, H * 0.5, 0, plain(o.band), plain(o.band))
  if (o.roof === 'hip') c.hip(w + 1.6, l + 1.6, 3.4, 0, H + 0.7, 0, redTile())
  if (o.roof === 'barrel') c.cyl(l * 0.5, l * 0.5, w * 0.96, 0, H, 0, zinc(), 20, false, 0, Math.PI / 2)
  if (o.portico) {
    const pw = w * 0.4
    c.columns(o.portico, pw, 0, 0.6, l / 2 + 2.6, H - 1.4, 0.4, plain('#f2eee3'))
    c.box(pw + 1.6, 1.1, 5.6, 0, H - 0.8, l / 2 + 2.6, plain('#ebe5d3'))
    if (o.pediment) c.gable(pw + 1.6, 5.6, 2.6, 0, H + 0.3, l / 2 + 2.6, plain('#d9d0b9'))
    c.box(pw + 3, 0.6, 7, 0, 0, l / 2 + 3.2, plain('#b9b3a4'))
    c.sign(name, pw * 0.9, 1.0, 0, H - 2.0, l / 2 + 5.5, 0)
  } else c.sign(name, w * 0.4, 1.2, 0, H - 1.6, l / 2 + 0.2, 0)
  if (o.tower === 'clock') {
    c.box(5, 8, 5, 0, H, 0, ash('#d9cfae'), plain('#8d7f66'))
    c.cyl(1.6, 1.6, 0.3, 0, H + 3, 2.55, plain('#f6f3ea'), 20, false, Math.PI / 2)
    c.cone(3.6, 4.6, 0, H + 8, 0, lead(), 4, Math.PI / 4)
    c.cyl(0.05, 0.05, 2, 0, H + 12.6, 0, gold(), 5)
  } else if (o.tower === 'dome') {
    c.cyl(3.2, 3.4, 3, 0, H + 0.7, 0, plain('#e6dfcc'), 16)
    c.dome(3.2, 0, H + 3.7, 0, copper(), 0.9)
    c.cyl(0.05, 0.05, 2.6, 0, H + 6.6, 0, gold(), 5)
  } else if (o.tower === 'slab') {
    c.box(w * 0.26, 5 * CELL, l * 0.72, w * 0.12, H, 0, facadeMat('glass', '#b3bec6'), zinc())
    c.box(w * 0.28, 1.2, l * 0.76, w * 0.12, H + 5 * CELL, 0, zinc(), zinc())
  } else if (o.tower === 'steeple') {
    c.box(4, 10, 4, w * 0.3, H, 0, wallM, zinc())
    c.cone(3, 5, w * 0.3, H + 10, 0, copper(), 4, Math.PI / 4)
  }
  c.flag(-w / 2 + 3, H, l / 2 + 1, 9)
  c.flag(w / 2 - 3, H, l / 2 + 1, 9)
  steps(c, Math.min(10, w * 0.3), l / 2 + 4, 4)
  for (const s of [-1, 1]) {
    lampPost(c, s * w * 0.24, l / 2 + 8)
    leafTree(c, s * w * 0.42, l / 2 + 5, 1 + rnd() * 0.3)
  }
}
const concrete = () => plain('#9a968e', 0.9)

function hospitalLow(k: Ctx) {
  const { c, name } = k
  const w = clamp(k.W, 22, 40),
    l = clamp(k.L, 12, 18)
  const wall = facadeMat('plaster', '#eeece6')
  c.box(w, 7.4, l, 0, 0, 0, wall, concrete())
  c.hip(w + 1.4, l + 1.4, 3, 0, 7.4, 0, redTile())
  c.box(8, 5.4, 3, 0, 0, l / 2 + 1.5, wall, plain('#c9c9c4'))
  c.gable(8.6, 3.2, 1.9, 0, 5.4, l / 2 + 1.5, redTile())
  for (let i = -3; i <= 3; i++) if (Math.abs(i) > 1) for (const y of [1.4, 4.4]) c.box(1.2, 1.4, 0.14, i * w * 0.12, y, l / 2 + 0.1, plain('#2a3f55'), plain('#2a3f55'))
  c.box(w * 0.5, 1.2, 0.2, 0, 5.7, l / 2 + 3.1, plain('#b3262d'), plain('#b3262d'))
  c.sign(name, w * 0.5, 1.2, 0, 5.7, l / 2 + 3.25, 0)
  for (let i = -2; i <= 2; i++) lampPost(c, i * 7, l / 2 + 9)
}

function hospital(k: Ctx, o: { wall: string; towers: number; cross?: boolean }) {
  const { c, name } = k
  const w = clamp(k.W, 30, 70),
    l = clamp(k.L, 18, 32)
  const wall = facadeMat('plaster', o.wall),
    glass = facadeMat('glass', '#e6e7e8')
  c.box(w, 5 * CELL, l, 0, 0, 0, wall, concrete())
  if (o.towers === 0) {
    // low district hospital: two floors under a red-tile hip roof
    c.box(w * 0.7, 2 * CELL + 1, l * 0.7, 0, 5 * CELL, 0, wall, concrete())
  }
  for (let i = 0; i < o.towers; i++) {
    const x = (i - (o.towers - 1) / 2) * w * 0.34
    c.box(w * 0.2, (9 + i * 2) * CELL, l * 0.8, x, 0, 0, i % 2 ? wall : glass, concrete())
    c.box(w * 0.21, 0.6, l * 0.82, x, (9 + i * 2) * CELL, 0, zinc(), zinc())
  }
  c.box(w * 0.34, 0.5, 7, 0, 3.6, l / 2 + 3.5, plain('#c8cdd1', 0.4, 0.4))
  c.columns(4, w * 0.3, 0, 0, l / 2 + 6.5, 3.6, 0.2, plain('#8c969c', 0.4, 0.6))
  c.sign(name, w * 0.4, 1.5, 0, 5 * CELL - 1.6, l / 2 + 0.2, 0)
  c.cyl(5, 5, 0.3, w * 0.3, 5 * CELL, 0, plain('#3d4750', 0.6), 20)
  c.box(2, 0.05, 0.6, w * 0.3, 5 * CELL + 0.32, 0, plain('#f2f2f2'), plain('#f2f2f2'))
  c.box(0.6, 0.05, 2.6, w * 0.3 - 0.7, 5 * CELL + 0.32, 0, plain('#f2f2f2'), plain('#f2f2f2'))
  c.box(0.6, 0.05, 2.6, w * 0.3 + 0.7, 5 * CELL + 0.32, 0, plain('#f2f2f2'), plain('#f2f2f2'))
  if (o.cross) {
    c.box(4, 4, 0.5, -w * 0.3, 5 * CELL + 1, l * 0.4, plain('#d62323'), plain('#d62323'))
    c.box(1, 3, 0.6, -w * 0.3, 5 * CELL + 1.5, l * 0.4 + 0.02, plain('#fff'), plain('#fff'))
    c.box(3, 1, 0.6, -w * 0.3, 5 * CELL + 2.5, l * 0.4 + 0.02, plain('#fff'), plain('#fff'))
  }
  c.box(w * 0.3, 0.2, 10, -w * 0.28, 0, l / 2 + 8, plain('#4a4f55'), plain('#4a4f55'))
  for (let i = -3; i <= 3; i++) lampPost(c, i * 8, l / 2 + 14)
}

function station(k: Ctx) {
  const { c, name } = k
  const w = clamp(k.W, 34, 54),
    l = clamp(k.L, 12, 16)
  c.box(w, 8.4, l, 0, 0, 0, facadeMat('plaster', '#dcb561'), concrete())
  c.gable(l + 1, w + 1, 3.2, 0, 8.4, 0, redTile(), Math.PI / 2, 0.8)
  c.box(w * 0.3, 11, 3.4, 0, 0, l / 2 + 1.5, ash('#cdb98f'), zinc())
  c.gable(w * 0.3, 3.8, 2.6, 0, 11, l / 2 + 1.5, redTile())
  c.box(5, 20, 5, -w * 0.38, 0, l * 0.1, ash('#c8b48f'), concrete())
  c.cyl(1.7, 1.7, 0.4, -w * 0.38, 15, l * 0.1 + 2.55, plain('#f4f1e8'), 20, false, Math.PI / 2)
  c.cone(3.8, 4.4, -w * 0.38, 20, l * 0.1, lead(), 4, Math.PI / 4)
  for (let i = 0; i < 6; i++) archOpen(c, 1.6, 3.4, -w * 0.3 + i * 4 + (i > 2 ? w * 0.18 : 0), 0, l / 2 + 0.12, plain('#2b3c4c'), ash('#e0d3b0'))
  c.box(w * 0.95, 0.5, 9, 0, 4.8, -l / 2 - 5, plain('#4e6a80', 0.5, 0.3))
  c.columns(8, w * 0.9, 0, 0, -l / 2 - 8.5, 4.8, 0.18, plain('#35424d', 0.5, 0.6))
  c.box(w, 0.3, 4, 0, 0, -l / 2 - 14, plain('#6d7276'), plain('#6d7276'))
  c.sign(name, w * 0.34, 1.1, 0, 8.4 - 0.6, l / 2 + 3.4, 0)
}

/** new Elazığ Governorship: cream stone Seljuk-revival block, tall pointed-arch portal filled with blue glass */
function valilik(k: Ctx) {
  const { c, name } = k
  const w = clamp(k.W, 44, 60),
    l = clamp(k.L, 18, 24)
  const H = 5 * CELL
  const stone = facadeMat('plaster', '#ece5d2')
  const blue = plain('#2c5a8c', 0.12, 0.6)
  // two long wings with vertical window strips
  for (const s of [-1, 1]) {
    c.box(w * 0.36, H, l, s * w * 0.32, 0, 0, stone, concrete())
    c.box(w * 0.36 + 0.5, 0.6, l + 0.5, s * w * 0.32, H, 0, plain('#cfc6ae'))
    for (let i = 0; i < 6; i++) c.box(1.1, H - 3, 0.2, s * (w * 0.2 + i * (w * 0.056)) , 1.6, l / 2 + 0.12, blue, blue)
  }
  // central projecting portal, taller than the wings
  const ph = H + 5
  c.box(w * 0.3, ph, l + 4, 0, 0, 2, stone, concrete())
  c.box(w * 0.3 + 0.6, 0.7, l + 4.6, 0, ph, 2, plain('#cfc6ae'))
  // recessed iwan: pale frame, blue curtain wall, pointed head
  c.box(10.4, ph - 2, 0.5, 0, 0, l / 2 + 4.1, plain('#f4efe2'), plain('#f4efe2'))
  c.box(8.4, ph - 4.5, 0.3, 0, 0.5, l / 2 + 4.45, blue, blue)
  c.cyl(4.2, 4.2, 0.3, 0, ph - 4.4, l / 2 + 4.45, blue, 14, false, Math.PI / 2)
  c.cone(0.1, 0.1, 0, ph, l / 2 + 4.4, blue, 4)
  for (let i = -3; i <= 3; i++) c.box(0.12, ph - 4.5, 0.12, i * 1.2, 0.5, l / 2 + 4.65, plain('#e6e1d3'), plain('#e6e1d3'))
  for (let j = 1; j < 6; j++) c.box(8.4, 0.12, 0.12, 0, j * 3.4, l / 2 + 4.65, plain('#e6e1d3'), plain('#e6e1d3'))
  archOpen(c, 3.4, 4.2, 0, 0, l / 2 + 4.7, plain('#1a2733'), plain('#f4efe2'))
  c.sign(name, 7, 1.1, 0, ph - 1.2, l / 2 + 4.8, 0)
  for (const s of [-1, 1]) c.flag(s * (w * 0.5 + 3), 0, l / 2 + 6, 12)
  steps(c, 10, l / 2 + 4.8, 4)
  c.box(w * 0.7, 0.1, 12, 0, 0, l / 2 + 12, plain('#8e8f8c'), plain('#8e8f8c'))
}

/** Fırat University main gate: two sweeping white arches over the road with a red banner */
function firatGate(k: Ctx) {
  const { c, name } = k
  const white = plain('#f2f2ef', 0.5)
  c.add(new THREE.TorusGeometry(11, 0.9, 8, 28, Math.PI), white, c.place(0, 0, 0, 0, 0, 0))
  c.add(new THREE.TorusGeometry(7, 0.7, 8, 24, Math.PI), white, c.place(-5, 0, -2.5, 0.45, 0, 0))
  c.add(new THREE.TorusGeometry(5, 0.6, 8, 20, Math.PI), white, c.place(9, 0, 2.5, -0.5, 0, 0))
  c.box(24, 2.6, 0.6, 0, 12.6, 0, plain('#b3262d', 0.6), plain('#b3262d'))
  c.sign(name, 22, 2.2, 0, 12.6, 0.4, 0)
  c.sign(name, 22, 2.2, 0, 12.6, -0.4, Math.PI)
  for (const s of [-1, 1]) {
    c.box(4, 3.2, 3, s * 16, 0, 0, facadeMat('plaster', '#e5e1d6'), concrete())
    c.box(4.6, 0.4, 3.6, s * 16, 3.2, 0, plain('#8a8a86'))
  }
  c.box(12, 0.15, 0.15, 0, 1.2, 4, plain('#e8e8e8'), plain('#c8352b'))
  c.flag(-20, 0, 2, 13)
  c.flag(20, 0, 2, 13)
}

function schoolHistoric(k: Ctx) {
  const { c, name } = k
  const w = clamp(k.W, 30, 50),
    l = clamp(k.L, 13, 17)
  c.box(w, 8, l, 0, 0, 0, brick('#a8573d'), concrete())
  c.box(w + 0.6, 0.8, l + 0.6, 0, 8, 0, plain('#d8cdb0'))
  c.box(w + 0.3, 0.7, l + 0.3, 0, 4.4, 0, ash('#dccfa9'), ash('#dccfa9'))
  c.hip(w + 1.2, l + 1.2, 3, 0, 8.8, 0, redTile())
  c.box(11, 11, 3.6, 0, 0, l / 2 + 1.6, ash('#dccfa9'), zinc())
  c.gable(11.6, 3.6, 3.2, 0, 11, l / 2 + 1.6, plain('#cfc3a2'))
  archOpen(c, 2.2, 3.6, 0, 0, l / 2 + 3.5, plain('#3a2b20'), ash('#efe6c8'))
  for (let i = 0; i < 6; i++) archOpen(c, 0.9, 1.6, -w * 0.4 + i * (w * 0.16), 2.6, l / 2 + 0.12, plain('#25384a'))
  for (let i = 0; i < 6; i++) c.box(0.9, 1.6, 0.12, -w * 0.4 + i * (w * 0.16), 5.6, l / 2 + 0.1, plain('#25384a'), plain('#25384a'))
  c.sign(name, 8, 1, 0, 8.4, l / 2 + 3.5, 0)
  c.flag(w * 0.3, 0, l / 2 + 9, 11)
  c.box(w * 0.6, 0.1, 14, 0, 0, l / 2 + 14, plain('#3f6b4a'), plain('#3f6b4a'))
  for (const s of [-1, 1]) leafTree(c, s * w * 0.42, l / 2 + 5, 1.1)
}

function schoolBlock(k: Ctx, o: { wall: string; band: string; floors: number }) {
  const { c, name } = k
  const w = clamp(k.W, 28, 56),
    l = clamp(k.L, 12, 18)
  const H = o.floors * CELL
  c.box(w, H, l, 0, 0, 0, facadeMat('plaster', o.wall), concrete())
  c.box(w + 0.6, 0.9, l + 0.6, 0, H, 0, plain(o.band))
  c.box(w + 0.3, 0.5, l + 0.3, 0, CELL, 0, plain(o.band), plain(o.band))
  c.box(7, H + 1.6, 3, 0, 0, l / 2 + 1.4, facadeMat('plaster', o.wall), plain(o.band))
  // ribbon windows per floor, low grey hip roof, projecting entrance canopy and yellow name band as on the real Anatolian/Science lycees
  const glassB = plain('#27405a', 0.2, 0.5)
  for (let f = 0; f < o.floors; f++) for (const s of [-1, 1]) c.box(w * 0.36, 1.5, 0.15, s * w * 0.27, f * CELL + 1.4, l / 2 + 0.1, glassB, glassB)
  c.hip(w + 1.2, l + 1.2, 1.6, 0, H + 0.9, 0, plain('#6c7378'))
  c.box(9, 0.4, 4.5, 0, 3.6, l / 2 + 2.6, plain('#d9d9d4'), plain('#d9d9d4'))
  c.box(w * 0.34, 1.1, 0.2, 0, H - 2.4, l / 2 + 0.15, plain('#e0b320'), plain('#e0b320'))
  c.sign(name, w * 0.4, 1.0, 0, H - 1.2, l / 2 + 3.0, 0)
  c.flag(w * 0.3, 0, l / 2 + 8, 10)
  c.box(w * 0.6, 0.1, 14, 0, 0, l / 2 + 12, plain('#3f6b4a'), plain('#3f6b4a'))
  for (let i = 0; i < 8; i++) c.cyl(0.4, 0.4, 0.05, -w * 0.3 + i * 1.6, 0.05, l / 2 + 12, plain('#f4f4f4'), 8)
}

function university(k: Ctx, o: { tower?: boolean; glass?: string; floors: number }) {
  const { c, name } = k
  const w = clamp(k.W, 30, 60),
    l = clamp(k.L, 16, 26)
  const H = o.floors * CELL
  const glass = facadeMat('glass', o.glass ?? '#cfd2d4')
  c.box(w, H, l, 0, 0, 0, facadeMat('plaster', '#e8e6df'), concrete())
  c.box(w * 0.3, (o.tower ? 11 : 7) * CELL, l * 0.72, 0, 0, l * 0.1, glass, concrete())
  c.box(w * 0.32, 1.4, l * 0.76, 0, (o.tower ? 11 : 7) * CELL, l * 0.1, zinc(), zinc())
  c.box(w * 0.55, 0.5, 5, 0, 3.8, l / 2 + 2.4, plain('#dcd9d0'))
  c.columns(5, w * 0.5, 0, 0, l / 2 + 4.2, 3.8, 0.25, plain('#2f3a44', 0.4, 0.6))
  c.sign(name, w * 0.4, 1.4, 0, H - 1.4, l / 2 + 0.2, 0)
  c.flag(-w / 2 + 2, H, l / 2, 10)
  c.flag(w / 2 - 2, H, l / 2, 10)
  c.box(w * 0.5, 0.2, 12, 0, 0, l / 2 + 12, plain('#b9b3a4'), plain('#b9b3a4'))
  for (let i = -3; i <= 3; i++) lampPost(c, i * (w / 8), l / 2 + 14)
}

/** Fırat Üniversitesi Teknoloji Fakültesi on its true outline (OSM way 1353144287): three long wings on a spine, entrance to the east.
 * No usable photograph of the facade was found, so that follows the look of the campus around it. */
const TEKNOLOJI = [-2640.4, -757.1, -2640.3, -755.6, -2611.2, -755, -2611.6, -762, -2607.1, -762.1, -2606.9, -760.8, -2578.1, -759.9, -2578.1, -761.2, -2573.7, -760.6, -2573.4, -791.8, -2599.8, -792.6, -2600.7, -790.7, -2606, -791.2, -2606, -795.1, -2602, -795.2, -2601.8, -797.4, -2603.3, -797.2, -2603.2, -800.5, -2601.8, -800.9, -2601.5, -801.5, -2603.2, -801.5, -2602.8, -806.9, -2599.3, -807.3, -2598.9, -806.1, -2564.2, -804.2, -2564.1, -805.9, -2560.6, -805, -2560.6, -800.4, -2562.4, -800.4, -2562.5, -799.2, -2560.4, -799.2, -2560.2, -795.7, -2561.7, -795.2, -2561.6, -793.5, -2557.4, -793, -2557.8, -790.1, -2560.3, -789.8, -2560.2, -759.8, -2557.9, -759.4, -2558, -757.2, -2556.2, -757, -2555.7, -760.7, -2543.5, -759.9, -2543.8, -753.7, -2545.9, -753.7, -2546, -726.8, -2565.1, -727, -2564.6, -740.1, -2598.3, -740.9, -2598.4, -733.5, -2602.5, -733.9, -2602.2, -736.6, -2637.2, -737, -2637.5, -734.8, -2640.8, -735.4, -2641.4, -741.5, -2647.1, -741.2, -2647.2, -757]
function teknolojiFakultesi(k: Ctx) {
  const { c, wx } = k
  const [ox, oz] = wx(0, 0),
    [ux, uz] = wx(1, 0)
  const ca = ux - ox,
    sa = uz - oz
  const turn = Math.atan2(sa, ca)
  // from the map into the frame of the model
  const P: [number, number][] = []
  for (let i = 0; i < TEKNOLOJI.length; i += 2) {
    const dx = TEKNOLOJI[i] - ox,
      dz = TEKNOLOJI[i + 1] - oz
    P.push([dx * ca + dz * sa, -dx * sa + dz * ca])
  }
  const H = 3 * CELL
  const wall = facadeMat('plaster', '#dcd3bf'),
    grey = plain('#8f9498', 0.7),
    white = plain('#eceae4', 0.8),
    steel = plain('#2f3a44', 0.4, 0.6)
  let area = 0
  P.forEach(([x, z], i) => {
    const [a, b] = P[(i + 1) % P.length]
    area += x * b - a * z
  })
  const s = area > 0 ? 1 : -1
  P.forEach(([x, z], i) => {
    const [a, b] = P[(i + 1) % P.length]
    const len = Math.hypot(a - x, b - z)
    const nx = (s * (b - z)) / len,
      nz = (-s * (a - x)) / len
    const ry = Math.atan2(nx, nz)
    const mx = (x + a) / 2,
      mz = (z + b) / 2
    const g = new THREE.PlaneGeometry(len, H)
    const uv = g.attributes.uv
    // whole windows only: the texture repeats a round number of times along each wall
    const n = Math.round(len / CELL)
    for (let q = 0; q < uv.count; q++) uv.setXY(q, n ? uv.getX(q) * n : uv.getX(q) * 0.12, (uv.getY(q) * H) / CELL)
    c.add(g, wall, c.place(mx, H / 2, mz, ry))
    c.box(len + 0.3, 0.7, 0.3, mx, 0, mz, grey, grey, ry)
    c.box(len + 0.4, 0.9, 0.36, mx, H - 0.1, mz, white, white, ry)
    if (len > 8) for (let f = 1; f < 3; f++) c.box(len, 0.22, 0.16, mx + nx * 0.06, f * CELL - 0.12, mz + nz * 0.06, white, white, ry)
  })
  const roof = new THREE.ShapeGeometry(new THREE.Shape(P.map(([x, z]) => new THREE.Vector2(x, -z))))
  roof.rotateX(-Math.PI / 2)
  c.add(roof, plain('#8a8782', 0.9), c.place(0, H + 0.02, 0))
  /** a point of the map in the frame of the model */
  const at = (x: number, z: number): [number, number] => [(x - ox) * ca + (z - oz) * sa, -(x - ox) * sa + (z - oz) * ca]
  // machines on the roofs of the wings
  for (const [x, z] of [[-2622, -746], [-2600, -748], [-2580, -750], [-2567, -776], [-2590, -799], [-2574, -798]]) {
    const [lx, lz] = at(x, z)
    c.box(2.4, 1.3, 1.5, lx, H, lz, grey, grey, turn)
  }
  // glazed entrance block on the east side: ry turns its front towards +x of the map
  const east = Math.PI / 2 + turn
  const glass = facadeMat('glass', '#7d95a6')
  const [gx, gz] = at(-2550.6, -740.2)
  c.box(15, H + CELL, 10, gx, 0, gz, glass, zinc(), east)
  c.box(15.6, 0.6, 10.6, gx, H + CELL, gz, white, white, east)
  const [kx, kz] = at(-2543.2, -740.2)
  c.box(11, 0.4, 4.6, kx, 3.5, kz, white, white, east)
  for (const dz of [-4.6, -1.6, 1.6, 4.6]) {
    const [px, pz] = at(-2541.4, -740.2 + dz)
    c.cyl(0.16, 0.16, 3.5, px, 0, pz, steel, 12)
  }
  for (const dz of [-1.05, 1.05]) {
    const [px, pz] = at(-2545.5, -740.2 + dz)
    c.box(1.9, 2.6, 0.08, px, 0.1, pz, plain('#26333d', 0.15, 0.5), steel, east)
  }
  for (const [h, y, w, t] of [[1.3, H + CELL - 1.1, 13.4, 'TEKNOLOJİ FAKÜLTESİ'], [0.8, 4.45, 8.4, 'FIRAT ÜNİVERSİTESİ']] as [number, number, number, string][]) {
    const [px, pz] = at(-2545.35, -740.2)
    c.sign(t, w, h, px, y, pz, east)
  }
  for (const dz of [-9.5, 9.5]) {
    const [px, pz] = at(-2541.2, -740.2 + dz)
    c.flag(px, 0, pz, 9)
  }
  for (const [x, z] of [[-2541.5, -729.5], [-2541.5, -751], [-2612, -770], [-2590, -775], [-2625, -772]]) {
    const [px, pz] = at(x, z)
    leafTree(c, px, pz, 0.9)
  }
}

function glassCubes(k: Ctx, tek = false) {
  const { c, name } = k
  const w = clamp(k.W, 30, 50),
    l = clamp(k.L, 20, 30)
  const glass = facadeMat('glass', tek ? '#2f5a4e' : '#aebdc7')
  if (tek) {
    // Fırat Teknokent: beige wings either side of a dark-green glass tower with red lettering
    const beige = facadeMat('plaster', '#d9c9a6')
    for (const sx of [-1, 1]) c.box(w * 0.34, 3 * CELL, l * 0.7, sx * w * 0.33, 0, 0, beige, zinc())
    c.box(w * 0.32, 5 * CELL, l * 0.66, 0, 0, 0, glass, zinc())
    c.box(w * 0.9, 0.5, 4, 0, 0, l / 2 + 1.4, plain('#a9b4bb', 0.4, 0.5), plain('#a9b4bb', 0.4, 0.5))
    c.sign(name, w * 0.4, 1.3, 0, 5 * CELL - 1, l * 0.33 + 0.2, 0)
    for (const sx of [-1, 1]) lampPost(c, sx * w * 0.3, l / 2 + 8)
    return
  }
  c.box(w * 0.36, 4 * CELL, l * 0.7, -w * 0.3, 0, 0, glass, zinc())
  c.box(w * 0.34, 6 * CELL, l * 0.66, 0.0, 0, -l * 0.04, glass, zinc())
  c.box(w * 0.32, 3 * CELL, l * 0.7, w * 0.3, 0, 0.5, glass, zinc())
  c.box(w * 0.9, 0.5, 4, 0, 0, l / 2 + 1.4, plain('#a9b4bb', 0.4, 0.5), plain('#a9b4bb', 0.4, 0.5))
  c.sign(name, w * 0.4, 1.3, 0, 3.6, l / 2 + 2.2, 0)
  for (const s of [-1, 1]) lampPost(c, s * w * 0.3, l / 2 + 8)
}

function sportHall(k: Ctx) {
  const { c, name } = k
  const w = clamp(k.W, 38, 56),
    l = clamp(k.L, 28, 40)
  c.box(w, 9, l, 0, 0, 0, facadeMat('plaster', '#d9dde0'), concrete())
  c.cyl(l * 0.55, l * 0.55, w * 0.98, 0, 7.5, 0, zinc(), 22, false, 0, Math.PI / 2)
  c.box(w * 0.5, 7, 2, 0, 0, l / 2 + 1, facadeMat('glass', '#9fb2c0'), zinc())
  c.box(w * 0.6, 0.7, 7, 0, 7, l / 2 + 3.5, plain('#c0392b'), plain('#c0392b'))
  c.sign(name, w * 0.4, 1.4, 0, 8.2, l / 2 + 7.2, 0)
  for (const s of [-1, 1]) c.cyl(0.3, 0.3, 14, s * w * 0.46, 0, l / 2 + 4, plain('#c8cdd1', 0.4, 0.6), 8)
}

function hotelTower(k: Ctx, o: { floors: number; wall: string; steps?: boolean; accent: string; solid?: boolean }) {
  const { c, name } = k
  const w = clamp(k.W, 16, 30),
    l = clamp(k.L, 14, 24)
  const H = o.floors * CELL
  const glass = facadeMat(o.solid ? 'plaster' : 'glass', o.wall)
  c.box(w + 4, 3.8, l + 4, 0, 0, 0, facadeMat('plaster', '#e6dcc6'), concrete())
  c.box(w, H, l, 0, 0, 0, glass, concrete())
  if (o.steps) {
    c.box(w * 0.66, 3 * CELL, l * 0.7, 0, H, 0, glass, zinc())
    c.box(w * 0.4, 1.2, l * 0.5, 0, H + 3 * CELL, 0, zinc(), zinc())
  }
  c.box(w + 0.3, 1.1, l + 0.3, 0, H, 0, plain(o.accent), plain(o.accent))
  c.box(w * 0.6, 0.4, 6, 0, 4.4, l / 2 + 5, plain('#2f3a44', 0.4, 0.5))
  c.columns(3, w * 0.5, 0, 0, l / 2 + 7.5, 4.4, 0.2, gold())
  c.sign(name, w * 0.8, 1.6, 0, H - 0.2, l / 2 + 0.15, 0)
  for (const s of [-1, 1]) lampPost(c, s * w * 0.4, l / 2 + 10)
}

// ---------- modern mosques with their own identities ----------
function minaretM(c: Collector, x: number, z: number, H: number, body: THREE.Material, cap: THREE.Material) {
  minaretPencil(c, x, z, H, body, cap)
}
function modernMosque(k: Ctx, o: { wall: string; dome: 'lead' | 'copper' | 'green' | 'grey'; minarets: 1 | 2; minH: number; semis?: boolean; portico?: boolean; sideDomes?: boolean; stripe?: string; stone?: boolean }) {
  const { c, rnd } = k
  const w = clamp(k.W, 17, 30),
    l = clamp(k.L, 17, 30)
  const wall = o.stone ? rub(o.wall) : facadeMat('plaster', o.wall)
  const body = o.stone ? ash(o.wall) : plain(o.wall, 0.75)
  const domeM = { lead: lead(), copper: copper(), green: plain('#2f7a5a', 0.45, 0.45), grey: plain('#8d9395', 0.4, 0.5) }[o.dome]
  const h = 9.5
  c.box(w, h, l, 0, 0, 0, wall, concrete())
  if (o.stripe) c.box(w + 0.2, 0.6, l + 0.2, 0, h * 0.55, 0, plain(o.stripe), plain(o.stripe))
  c.box(w + 0.5, 0.5, l + 0.5, 0, h, 0, plain('#d7cfbc'))
  const R = Math.min(w, l) * 0.34
  c.cyl(R * 1.04, R * 1.08, 3.2, 0, h + 0.4, 0, body, 20)
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * 6.283
    c.box(0.5, 1.4, 0.18, Math.cos(a) * R * 1.05, h + 1.5, Math.sin(a) * R * 1.05, plain('#243746'), plain('#243746'), -a + Math.PI / 2)
  }
  c.dome(R, 0, h + 3.6, 0, domeM, 1.05)
  c.cone(0.12, 3, 0, h + 3.6 + R * 1.05, 0, gold(), 6)
  if (o.semis)
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as [number, number][]) c.dome(R * 0.7, dx * R * 0.95, h + 0.3, dz * R * 0.95, domeM, 0.8)
  if (o.sideDomes)
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      c.cyl(R * 0.32, R * 0.34, 1.6, sx * (w / 2 - R * 0.4), h, sz * (l / 2 - R * 0.4), body, 12)
      c.dome(R * 0.32, sx * (w / 2 - R * 0.4), h + 1.6, sz * (l / 2 - R * 0.4), domeM, 1)
    }
  if (o.portico !== false) {
    const n = Math.max(4, Math.round(w / 3.6))
    c.columns(n, w - 1, 0, 0, l / 2 + 2.4, 4.2, 0.28, plain('#efe9db'))
    c.box(w + 0.6, 0.6, 4.6, 0, 4.2, l / 2 + 2.2, plain('#e4dccb'))
    for (let i = 0; i < n - 1; i++) c.dome(1.4, -(w - 1) / 2 + ((w - 1) * (i + 0.5)) / (n - 1), 4.8, l / 2 + 2.2, domeM, 0.8)
  }
  archOpen(c, 2.2, 3.6, 0, 0, l / 2 + 0.12, dark(), body)
  // tall pointed windows: two rows on the front flanks, one row of paired windows along each side wall (as on the real Elazığ mosques)
  const frame = o.stone ? ash('#e6dcc2') : plain('#f4efe2', 0.7)
  const nF = Math.max(2, Math.round(w / 7))
  for (let i = 0; i < nF; i++) {
    const x = ((i + 0.5) / nF - 0.5) * (w - 4)
    if (Math.abs(x) < 3) continue
    archOpen(c, 1.2, 2.2, x, 1.1, l / 2 + 0.1, dark(), frame)
    archOpen(c, 1, 1.4, x, 6.2, l / 2 + 0.1, dark(), frame)
  }
  const nS = Math.max(3, Math.round(l / 5))
  for (const sx of [-1, 1])
    for (let i = 0; i < nS; i++) {
      const z = ((i + 0.5) / nS - 0.5) * (l - 3)
      for (const [y, hh] of [[1.2, 2.6], [5.6, 2.2]] as [number, number][]) {
        c.box(0.16, hh + 0.6, 1.5, sx * (w / 2 + 0.06), y - 0.3, z, frame, frame)
        c.box(0.2, hh, 1.0, sx * (w / 2 + 0.1), y, z, dark(), dark())
        c.cone(0.5, 0.9, sx * (w / 2 + 0.1), y + hh, z, dark(), 4, Math.PI / 4)
      }
    }
  const mat = o.stone ? ash(o.wall) : plain('#efe9db', 0.7)
  if (o.minarets === 2) for (const s of [-1, 1]) minaretM(c, s * (w / 2 + 1.6), l / 2 - 0.5, o.minH, mat, domeM)
  else minaretM(c, w / 2 + 1.8, l / 2 - 0.5, o.minH, mat, domeM)
  c.box(w + 10, 1.0, 0.4, 0, 0, l / 2 + 10, plain('#cfc8b6'), plain('#cfc8b6'))
  // ablution fountain
  c.cyl(1.6, 1.6, 0.9, 0, 0, l / 2 + 7.2, plain('#d9d2c0'), 8)
  c.cone(1.9, 1.3, 0, 0.9, l / 2 + 7.2, copper(), 8)
  for (const s of [-1, 1]) {
    (rnd() < 0.5 ? leafTree : pine)(c, s * (w / 2 + 4), l / 2 + 3, 1.1)
    lampPost(c, s * 5, l / 2 + 8)
  }
}

// ---------- monuments / small sites ----------
function ataturkAniti(k: Ctx) {
  const { c } = k
  const m = plain('#d8d3c6', 0.6)
  for (let i = 0; i < 4; i++) c.cyl(11 - i * 1.4, 11 - i * 1.4 + 0.2, 0.35, 0, i * 0.35, 0, plain('#bdb6a6'), 28)
  c.box(5.5, 4.6, 3.4, 0, 1.4, 0, m, m)
  c.box(7.2, 0.5, 4.4, 0, 6.0, 0, plain('#c9c2b0'), plain('#c9c2b0'))
  // bronze figure: legs, coat, torso, head, raised hand
  const br = plain('#4b4637', 0.4, 0.7)
  c.cyl(0.55, 0.7, 1.6, 0, 6.5, 0, br, 10)
  c.cone(0.95, 2.2, 0, 7.4, 0, br, 10)
  c.cyl(0.5, 0.62, 1.2, 0, 8.4, 0, br, 10)
  c.sphere(0.42, 0, 9.85, 0, br)
  c.cyl(0.12, 0.14, 1.5, 0.75, 8.6, 0.1, br, 6, false, 0, -0.5)
  // relief walls behind
  for (const s of [-1, 1]) {
    c.box(0.8, 5.5, 8, s * 7.8, 0, -3.4, m, plain('#c9c2b0'))
    c.box(0.9, 2.6, 5.4, s * 7.85, 1.4, -3.4, plain('#8a8068', 0.6), plain('#8a8068'))
  }
  c.box(16.4, 0.8, 0.8, 0, 5.5, -7.4, m, m)
  for (const s of [-1, 1]) c.flag(s * 12, 0, 6, 12)
  for (const s of [-1, 1]) leafTree(c, s * 14, -4, 1.4)
}
function beyazCesme(k: Ctx) {
  const { c } = k
  const m = plain('#f1eee6', 0.5)
  c.cyl(4.4, 4.6, 0.6, 0, 0, 0, m, 8)
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * 6.283
    c.cyl(0.22, 0.26, 4.4, Math.cos(a) * 3.5, 0.6, Math.sin(a) * 3.5, m, 8)
  }
  c.cyl(4.0, 4.0, 0.4, 0, 5, 0, m, 8)
  c.cone(4.4, 3.2, 0, 5.4, 0, plain('#9aa6aa', 0.4, 0.5), 8)
  c.cyl(1.2, 1.4, 1.3, 0, 0.6, 0, m, 10)
  c.cyl(2.8, 2.8, 0.15, 0, 0.5, 0, plain('#4a99b8', 0.1, 0.4), 16)
  for (const [x, z] of [[-6, 0], [6, 0]] as [number, number][]) c.box(1.8, 0.4, 0.6, x, 0, z, plain('#b4a98f'), plain('#b4a98f'))
  leafTree(c, -7, -4, 1.2)
}
function carsi50(k: Ctx) {
  const { c, name, rnd } = k
  const w = clamp(k.W, 40, 70),
    l = clamp(k.L, 12, 16)
  c.box(w, 4.6, l, 0, 0, 0, facadeMat('plaster', '#e6d9bd'), concrete())
  const n = Math.floor(w / 4.4)
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + 2.2 + i * 4.4
    c.box(3.2, 2.6, 0.2, x, 0.1, l / 2 + 0.12, glassM(), glassM())
    c.box(3.8, 0.12, 2.1, x, 3.2, l / 2 + 1.0, plain(['#c0392b', '#2c6e49', '#c98a1b', '#2d5aa0', '#7a3b8c', '#d98324'][i % 6], 0.9), plain('#555'), 0)
    c.box(0.1, 3.2, 0.1, x - 1.8, 0, l / 2 + 1.9, plain('#555'), plain('#555'))
    c.box(0.1, 3.2, 0.1, x + 1.8, 0, l / 2 + 1.9, plain('#555'), plain('#555'))
    c.box(1.6, 0.9, 0.6, x + (rnd() - 0.5), 0, l / 2 + 1.4, plain('#7a5a3a'), plain('#6a4a2a'))
  }
  c.box(w + 0.6, 0.7, l + 0.6, 0, 4.6, 0, plain('#cfc6ae'))
  c.sign(name, 12, 1.3, 0, 5.4, l / 2 + 0.3, 0)
}
function ferris(k: Ctx) {
  const { c } = k
  const R = 15,
    cy = R + 3.2
  const steel = plain('#d94a3a', 0.5, 0.4)
  const rim = new THREE.TorusGeometry(R, 0.28, 8, 40)
  c.add(rim, steel, c.place(0, cy, 0))
  c.add(new THREE.TorusGeometry(R * 0.6, 0.18, 8, 32), plain('#e8e8e8', 0.5, 0.4), c.place(0, cy, 0))
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * 6.283
    c.add(new THREE.CylinderGeometry(0.08, 0.08, R, 5).translate(0, R / 2, 0), plain('#e8e8e8', 0.5, 0.4), c.place(0, cy, 0, 0, 0, a))
    c.box(1.7, 1.5, 1.5, Math.sin(a) * -R - 0.85, cy + Math.cos(a) * R - 1.5, -0.75, plain(['#f2c230', '#2d9cdb', '#e0483c', '#37b36b'][i % 4], 0.5), plain('#fff'))
  }
  for (const s of [-1, 1]) {
    c.add(new THREE.CylinderGeometry(0.4, 0.5, cy + 1.5, 6).translate(0, (cy + 1.5) / 2, 0), steel, c.place(s * 2.4 - 0.0, 0, s * 3.4, 0, 0, 0.35 * s))
    c.add(new THREE.CylinderGeometry(0.4, 0.5, cy + 1.5, 6).translate(0, (cy + 1.5) / 2, 0), steel, c.place(s * 2.4, 0, -s * 3.4, 0, 0, 0.35 * s))
  }
  c.cyl(1.0, 1.0, 1.6, 0, cy - 0.8, 0, plain('#ffffff'), 10)
  c.box(6, 0.2, 16, 0, 0, 0, plain('#8d8f93'), plain('#8d8f93'))
}
function gateParkI(k: Ctx) {
  const { c, name } = k
  const w = clamp(k.W, 16, 24)
  const st = ash('#c8bb98')
  for (const s of [-1, 1]) {
    c.box(2.8, 7.4, 2.8, s * (w / 2 - 1.4), 0, 0, st, plain('#9a8c70'))
    c.cyl(1.9, 2.1, 0.5, s * (w / 2 - 1.4), 7.4, 0, plain('#b8aa8a'), 8)
    c.cone(1.8, 2.4, s * (w / 2 - 1.4), 7.9, 0, copper(), 8)
    c.box(0.1, 3.6, 0.1, s * (w / 2 - 3.4), 0, 0, dark(), dark())
  }
  c.box(w - 3, 1.5, 1.8, 0, 6.2, 0, st, plain('#9a8c70'))
  c.cyl((w - 5) / 2, (w - 5) / 2, 1.8, 0, 4.7, 0, plain('#2a2622'), 18, false, Math.PI / 2, 0)
  c.sign(name, w * 0.5, 1.0, 0, 6.8, 0.95, 0)
  c.sign(name, w * 0.5, 1.0, 0, 6.8, -0.95, Math.PI)
  for (let i = -5; i <= 5; i++) {
    if (Math.abs(i) < 2) continue
    c.box(0.06, 2.2, 0.06, i * 2.2, 0, 0, dark(), dark())
  }
  for (const s of [-1, 1]) c.flag(s * (w / 2 + 2), 0, 0, 9)
}


// ---------- batch 2: 50 more landmarks ----------
function radioMast(k: Ctx) {
  const { c } = k
  const steel = plain('#c7c9cc', 0.5, 0.5)
  const red = plain('#c8352b', 0.6, 0.2)
  const H = 62
  const seg = 8
  for (let i = 0; i < seg; i++) {
    const y0 = (i / seg) * H,
      y1 = ((i + 1) / seg) * H
    const r0 = 3.4 * (1 - 0.82 * (i / seg)),
      r1 = 3.4 * (1 - 0.82 * ((i + 1) / seg))
    const m = i % 2 ? red : steel
    for (const [sx, sz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]] as [number, number][]) {
      const dx = (r1 - r0) * sx,
        dy = y1 - y0
      const len = Math.hypot(dx, dy)
      c.cyl(0.12, 0.12, len, sx * r0 * 0.7, y0, sz * r0 * 0.7, m, 5, false, 0, -Math.atan2(dx, dy) * 0 + (sx * Math.atan2(r1 - r0, dy)))
    }
    c.box(r0 * 1.4, 0.1, 0.1, 0, y0, r0 * 0.7, m, m)
    c.box(r0 * 1.4, 0.1, 0.1, 0, y0, -r0 * 0.7, m, m)
    c.box(0.1, 0.1, r0 * 1.4, r0 * 0.7, y0, 0, m, m)
    c.box(0.1, 0.1, r0 * 1.4, -r0 * 0.7, y0, 0, m, m)
  }
  c.cyl(0.18, 0.22, 10, 0, H, 0, steel, 6)
  for (const a of [0, 2.1, 4.2]) c.box(2.2, 0.25, 0.25, Math.cos(a) * 1.2, H - 6, Math.sin(a) * 1.2, steel, steel, a)
  c.cyl(1.3, 0.2, 0.7, 2, 40, 0, plain('#eee'), 12, false, 0, Math.PI / 2 - 0.2)
  c.box(7, 3.4, 5, 8, 0, 4, facadeMat('plaster', '#cfc9b9'), concrete())
  c.box(8, 0.5, 6, 8, 3.4, 4, plain('#6d6a62'), plain('#6d6a62'))
  for (const [x, z] of [[-6, -6], [6, -6], [-6, 6], [6, 6]] as [number, number][]) c.cyl(0.2, 0.2, 1.2, x, 0, z, plain('#777'), 6)
}
function cemeteryGate(k: Ctx) {
  const { c, rnd, name } = k
  const st = ash('#c3b896')
  for (const s of [-1, 1]) {
    c.box(2, 4.4, 2, s * 6, 0, 0, st, plain('#9a8c70'))
    c.cone(1.5, 1.8, s * 6, 4.4, 0, copper(), 6)
  }
  c.box(10, 1, 1.4, 0, 3.6, 0, st, plain('#9a8c70'))
  c.sign(name, 9, 0.9, 0, 3.9, 0.75, 0)
  tombstones(c, -9, -14, 13, 6, rnd)
  for (let i = 0; i < 6; i++) pine(c, -10 + i * 4, -17, 0.85)
  for (let i = 0; i < 4; i++) pine(c, -10 + i * 6, 2, 0.8)
  c.box(0.15, 1.6, 26, 11, 0, -7, dark(), dark())
  c.box(0.15, 1.6, 26, -11, 0, -7, dark(), dark())
}
function mesire(k: Ctx) {
  const { c, rnd, name } = k
  const wood = plain('#8a5e36', 0.85)
  for (const s of [-1, 1]) for (const t of [-1, 1]) c.box(0.35, 3.2, 0.35, s * 4, 0, t * 3, wood, wood)
  c.hip(10.4, 8.4, 2.2, 0, 3.2, 0, plain('#7a3b2a', 0.85))
  c.box(5, 0.12, 1.2, 0, 0.8, 0, wood, wood)
  for (const [x, z] of [[-9, 6], [9, 6], [-9, -7], [10, -7], [0, 10]] as [number, number][]) {
    c.box(2.2, 0.1, 0.9, x, 0.75, z, wood, wood)
    c.box(2.2, 0.1, 0.4, x, 0.4, z + 0.9, wood, wood)
    c.box(2.2, 0.1, 0.4, x, 0.4, z - 0.9, wood, wood)
  }
  for (let i = 0; i < 9; i++) (rnd() < 0.5 ? leafTree : pine)(c, -16 + i * 4, -12 - rnd() * 4, 1.2)
  c.sign(name, 8, 1, 0, 4.2, 4.6, 0)
}
function kisla(k: Ctx, o: { wall: string; floors: number; flagH?: number }) {
  const { c, name } = k
  const w = clamp(k.W, 30, 54),
    l = clamp(k.L, 12, 16)
  const H = o.floors * CELL
  c.box(w, H, l, 0, 0, -6, facadeMat('plaster', o.wall), concrete())
  c.hip(w + 1.4, l + 1.4, 3, 0, H, -6, redTile())
  c.box(w * 0.34, H + 1.2, 2.2, 0, 0, l / 2 - 5, facadeMat('plaster', o.wall), concrete())
  c.box(w + 2, 0.3, 0.3, 0, 2.2, l / 2 + 6, dark(), dark())
  for (const s of [-1, 1]) {
    c.box(1.2, 3.6, 1.2, s * 6, 0, l / 2 + 6, ash('#b9ad90'), plain('#9a8c70'))
    c.box(3, 3, 3, s * 10, 0, l / 2 + 4, facadeMat('plaster', '#d9d4c6'), concrete())
  }
  c.box(12, 0.14, 0.14, 0, 1.1, l / 2 + 6, plain('#e8e8e8'), plain('#c8352b'))
  c.flag(0, 0, l / 2 + 1, o.flagH ?? 14)
  c.sign(name, 14, 1.1, 0, H + 0.2, l / 2 - 3.8, 0)
  for (const s of [-1, 1]) c.box(0.5, 2.6, w + 6, s * (w / 2 + 3.4), 0, -3, ash('#b7ab8e'), plain('#9a8c70'))
}
function helperBlocks(k: Ctx, floors: number, wall: string, band: string) {
  const { c } = k
  const w = clamp(k.W, 22, 40),
    l = clamp(k.L, 12, 16)
  for (let i = 0; i < 2; i++) {
    const x = (i - 0.5) * (w * 0.55)
    c.box(w * 0.46, floors * CELL, l, x, 0, 0, facadeMat('plaster', wall), concrete())
    c.box(w * 0.46 + 0.5, 0.5, l + 0.5, x, floors * CELL, 0, plain(band), plain(band))
  }
  c.box(w * 0.2, floors * CELL + 1, 3, 0, 0, 0, facadeMat('plaster', wall), concrete())
}

// ---------- signature registry ----------
// ---------- ilçe yapıtları: doğa ve kasaba simgeleri ----------
const mkWater = (color: string, opacity: number, rough: number, metal: number) => {
  let m: THREE.MeshStandardMaterial | null = null
  return () => (m ??= new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, transparent: true, opacity, side: THREE.DoubleSide }))
}
const waterMat = () => poolWater('#1c5260', 0.86)
const foamMat = mkWater('#f4fbff', 0.8, 0.9, 0)
const sheetMat = mkWater('#e4f3fa', 0.78, 0.2, 0.1)
const wood = () => plain('#7a5a3a', 0.85)
const stoneCache = new Map<string, THREE.MeshStandardMaterial>()
/** faceted natural stone: no brick courses, just lumpy boulders */
function stoneM(hex: string) {
  let m = stoneCache.get(hex)
  if (!m) stoneCache.set(hex, (m = new THREE.MeshStandardMaterial({ color: hex, roughness: 0.88, metalness: 0, flatShading: true })))
  return m
}
const ROCKS = () => [stoneM('#8a8068'), stoneM('#756c58'), stoneM('#9b9078'), stoneM('#69604f')]

function deck(c: Collector, w: number, l: number, x: number, y: number, z: number, ry = 0) {
  c.box(w, 0.25, l, x, y, z, wood(), wood(), ry)
}
function railPosts(c: Collector, x0: number, z0: number, x1: number, z1: number, n: number, y = 0) {
  for (let i = 0; i <= n; i++) c.cyl(0.06, 0.06, 1.1, x0 + ((x1 - x0) * i) / n, y, z0 + ((z1 - z0) * i) / n, wood(), 6)
}
let fallM: THREE.MeshStandardMaterial | null = null
/** water sheet whose streaks scroll downward (uv.y = 0 at the bottom, 1 at the lip) */
function fallMat() {
  if (fallM) return fallM
  const m = new THREE.MeshStandardMaterial({ color: '#e9f6fb', roughness: 0.25, metalness: 0.05, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false })
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = shared.uTime
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vFu;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvFu = uv;')
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vFu; uniform float uTime;\nfloat fH(float x){ return fract(sin(x * 127.1) * 43758.5453); }')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        { float col = floor(vFu.x * 14.0); float sp = 1.2 + fH(col) * 1.4;
          float y = vFu.y * 7.0 + uTime * sp + fH(col + 3.0) * 9.0;
          float st = smoothstep(0.35, 0.95, fract(y)) * (0.55 + 0.45 * fH(col + 7.0));
          diffuseColor.rgb = mix(vec3(0.55, 0.78, 0.9), vec3(1.0), st);
          float edge = smoothstep(0.0, 0.12, vFu.x) * smoothstep(1.0, 0.88, vFu.x);
          diffuseColor.a *= (0.55 + 0.45 * st) * edge; }`,
      )
  }
  return (fallM = m)
}
let mistM: THREE.MeshBasicMaterial | null = null
const mistMat = () => (mistM ??= new THREE.MeshBasicMaterial({ color: '#f4f9fc', transparent: true, opacity: 0.07, depthWrite: false, fog: true }))
const mossM = () => plain('#4f6f2c', 1)
/** a pale sheet of falling water with darker streaks, hanging from y to y-h */
function fall(c: Collector, w: number, h: number, x: number, y: number, z: number) {
  c.add(new THREE.PlaneGeometry(w, h, 1, 1).translate(0, -h / 2, 0), fallMat(), c.place(x, y, z, 0, 0.08))
  c.add(new THREE.PlaneGeometry(w * 0.96, h, 1, 1).translate(0, -h / 2, 0), fallMat(), c.place(x, y, z + 0.12, 0, 0.08))
}
function waterfall(k: Ctx, s: number, title: string) {
  const { c, rnd } = k
  const M = ROCKS()
  const pick = () => M[Math.floor(rnd() * M.length)]
  // massifs either side and a back wall: lumpy boulders buried deep so they sit on any slope
  for (const sx of [-1, 1])
    for (let i = 0; i < 7; i++) {
      const h = (13 - i * 1.1 + rnd() * 3) * s
      rock(c, pick(), (3.4 + rnd() * 1.6) * s, h * 0.6, (3.6 + rnd() * 1.5) * s, sx * (6.2 + i * 2.5) * s + (rnd() - 0.5) * s, h * 0.35 - 2.2, (-11 + i * 0.9 + (rnd() - 0.5) * 2) * s, 200 + i + (sx > 0 ? 9 : 0), rnd() * 3)
    }
  for (let i = 0; i < 6; i++) rock(c, pick(), 3.2 * s, 5 * s, 3.6 * s, (i - 2.5) * 2.7 * s, 2.2 * s - 2, -15 * s + rnd() * s, 260 + i, rnd() * 3)
  // three stepped ledges, the water spills from lip to lip
  const top = [10.2 * s, 5.8 * s, 2.2 * s]
  const zs = [-11 * s, -8 * s, -4.8 * s]
  for (let i = 0; i < 3; i++) {
    rock(c, M[1], 5.8 * s, 1.6 * s, 3.4 * s, 0, top[i] - 1.5 * s, zs[i], 300 + i)
    c.box(3.8 * s, 0.1, 6 * s, 0, top[i] + 0.04, zs[i], waterMat(), waterMat())
    const lip = zs[i] + 3.1 * s
    const bot = i < 2 ? top[i + 1] + 0.1 : 0.15
    fall(c, 4 * s, top[i] - bot, 0, top[i], lip)
    for (let j = 0; j < 6; j++) c.sphere((0.3 + rnd() * 0.4) * s, (rnd() - 0.5) * 4 * s, bot + 0.15, lip + 0.6 + rnd() * 1.2 * s, foamMat())
  }
  c.box(3.4 * s, 0.1, 8 * s, 0, top[0] + 0.04, -17 * s, waterMat(), waterMat())
  // plunge pool, outflow stream, boulders
  c.cyl(7.4 * s, 7.4 * s, 0.12, 0, 0.06, 1.2 * s, waterMat(), 28)
  for (let j = 0; j < 14; j++) {
    const a = rnd() * 6.283
    rock(c, pick(), (0.5 + rnd() * 0.8) * s, (0.4 + rnd() * 0.5) * s, (0.5 + rnd() * 0.8) * s, Math.cos(a) * 7.8 * s, 0.1, 1.2 * s + Math.sin(a) * 7.8 * s, 400 + j)
  }
  for (let j = 0; j < 8; j++) c.sphere((0.4 + rnd() * 0.5) * s, (rnd() - 0.5) * 5 * s, 0.3, -2.4 * s + rnd() * 3 * s, foamMat())
  c.box(2.4 * s, 0.1, 22 * s, 0, 0.05, 17 * s, waterMat(), waterMat())
  // moss on the ledges and boulders, mist over the plunge pool, ferns, fallen log, stepping stones
  for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) rock(c, M[0], (1.1 + rnd()) * s, 0.25 * s, (0.9 + rnd()) * s, (rnd() - 0.5) * 7 * s, top[i] - 0.5 * s, zs[i] - 1.2 * s + rnd() * s, 520 + i * 5 + j)
  for (let j = 0; j < 12; j++) c.add(new THREE.SphereGeometry(1, 8, 6), mossM(), c.place((rnd() - 0.5) * 22 * s, 0.1, 1.2 * s + (rnd() - 0.3) * 9 * s, 0, 0, 0, (0.6 + rnd() * 0.8) * s, 0.35 * s, (0.6 + rnd() * 0.8) * s))
  for (let j = 0; j < 7; j++) c.add(new THREE.SphereGeometry(1, 10, 8), mistMat(), c.place((rnd() - 0.5) * 7 * s, (1.2 + rnd() * 2.4) * s, -1 + (rnd() - 0.5) * 5 * s, 0, 0, 0, (2.2 + rnd() * 1.6) * s, (1.3 + rnd()) * s, (2.2 + rnd() * 1.6) * s))
  for (let j = 0; j < 26; j++) {
    const a = rnd() * 6.283, r = (8.8 + rnd() * 9) * s
    const fx = Math.cos(a) * r, fz = 1.2 * s + Math.sin(a) * r * 0.8
    for (let b = 0; b < 6; b++) c.add(new THREE.ConeGeometry(0.1 * s, (1 + rnd() * 0.7) * s, 3).translate(0, 0.5 * s, 0), mossM(), c.place(fx, 0.1, fz, b * 1.05, 0.9 + rnd() * 0.3, 0))
  }
  c.add(new THREE.CylinderGeometry(0.35 * s, 0.4 * s, 7 * s, 8).rotateZ(Math.PI / 2), plain('#5b4331'), c.place(11 * s, 0.4 * s, 6 * s, 0.5))
  for (let j = 0; j < 7; j++) rock(c, pick(), (0.55 + rnd() * 0.25) * s, 0.2 * s, (0.55 + rnd() * 0.25) * s, (rnd() - 0.5) * 1.5 * s, 0.1, 8 * s + j * 2.6 * s, 600 + j)
  // viewing deck, trees, sign
  const dz = 14 * s + 3
  deck(c, 7, 4.6, -5, 0.3, dz - 2.3)
  railPosts(c, -8.5, dz, -1.5, dz, 7, 0.3)
  c.box(7, 0.07, 0.07, -5, 1.3, dz, wood(), wood())
  for (let i = 0; i < 9; i++) {
    const a = 0.3 + (i / 8) * 2.6
    ;(i % 3 ? pine : leafTree)(c, Math.cos(a) * 24 * s * (0.9 + rnd() * 0.3), Math.sin(a) * 18 * s + 4, 1 + rnd() * 0.5)
  }
  c.sign(title, 6.5, 1, 3.5, 2, dz + 0.3, 0)
}
const cirCirSelalesi = (k: Ctx) => waterfall(k, 1, k.name)
const erimliSelalesi = (k: Ctx) => waterfall(k, 0.62, k.name)

function paluKalesi(k: Ctx) {
  const { c, rnd } = k
  const M = ROCKS()
  const wall = facadeMat('stone', '#b5a584')
  const ruin = facadeMat('stone', '#a39573')
  // a broad rocky knoll with a flattish crown (not a spike)
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * 6.283
    rock(c, M[i % 4], (13 + rnd() * 3) * 1, (7 + rnd() * 2), (11 + rnd() * 3), Math.cos(a) * 9, 3 + rnd() * 2, Math.sin(a) * 8, 500 + i, rnd() * 3)
  }
  rock(c, M[0], 17, 8.5, 15, 0, 5, 0, 520)
  tcyl(c, 13.5, 15.5, 4, 0, 8.5, 0, M[2], 20)
  const top = 12.4
  // curtain wall with breaks: real Palu is a ruin
  const seg = (x: number, z: number, w: number, d: number, h: number) => c.box(w, h, d, x, top, z, wall, wall)
  seg(-6, -9, 10, 1.5, 6)
  seg(8, -9, 6, 1.5, 4.2)
  seg(-9, 9, 8, 1.5, 5.4)
  seg(5, 9, 11, 1.5, 6.2)
  seg(-12.5, -3, 1.5, 7, 5.6)
  seg(-12.5, 5, 1.5, 3, 3.4)
  seg(12.5, 1, 1.5, 12, 6)
  for (let i = 0; i < 6; i++) for (const z of [-9, 9]) c.box(1, 0.8, 1.5, -10 + i * 3.8, top + (z < 0 ? 6 : 6.2), z, wall, wall)
  // round towers, two broken
  for (const [x, z, h] of [[-12.5, -9, 10], [12.5, -9, 6.5], [-12.5, 9, 9], [12.5, 9, 11.5]] as [number, number, number][]) {
    tcyl(c, 2.9, 3.2, h, x, top, z, wall, 16)
    if (h > 9.5) c.cone(3.4, 3.2, x, top + h, z, plain('#7b4a36', 0.8), 16)
    else c.cyl(3.1, 3.1, 0.5, x, top + h, z, ruin, 16)
  }
  // keep
  c.box(7.5, 11, 6, 0, top, -1.5, wall, plain('#6b4a3a', 0.8))
  c.box(2.4, 3.2, 0.4, 0, top, 1.6, dark(), dark())
  for (let i = 0; i < 3; i++) c.box(0.8, 1.6, 0.3, -2.4 + i * 2.4, top + 6, 1.55, dark(), dark())
  c.hip(8.2, 6.8, 2.6, 0, top + 11, -1.5, plain('#8a4b34', 0.8))
  c.flag(8.5, top + 13, -1.5, 8, 0)
  // stairs winding up the knoll
  for (let i = 0; i < 14; i++) c.box(3, 0.4, 1.6, 8 - i * 0.3, 1 + i * 0.85, 22 - i * 0.95, M[2], M[2], -0.35)
  for (const [x, z, s2] of [[-24, 14, 1.2], [26, 10, 1.1], [-26, -10, 1], [22, -18, 1.3], [-4, 26, 1.2]] as [number, number, number][]) pine(c, x, z, s2)
  c.sign(k.name, 9, 1.2, 8, 1.6, 24, 0)
}

function saklikapiKanyonu(k: Ctx) {
  const { c, rnd } = k
  const M = ROCKS()
  for (const sx of [-1, 1])
    for (let i = 0; i < 9; i++) {
      const z = -24 + i * 6
      const hgt = 17 + rnd() * 11 + (i === 3 || i === 4 ? 5 : 0)
      rock(c, M[(i + (sx > 0 ? 2 : 0)) % 4], 6 + rnd() * 2, hgt * 0.62, 5.2 + rnd(), sx * (10 + rnd() * 1.5), hgt * 0.4 - 2, z, 600 + i + (sx > 0 ? 20 : 0), rnd() * 3)
      rock(c, M[(i + 1) % 4], 4 + rnd() * 2, hgt * 0.4, 4, sx * (8.4 + rnd()), hgt * 0.65, z + 2, 640 + i + (sx > 0 ? 20 : 0), rnd() * 3)
    }
  c.box(6, 0.12, 54, 0, 0.06, 0, waterMat(), waterMat())
  for (let j = 0; j < 16; j++) rock(c, M[j % 4], 0.5 + rnd() * 0.6, 0.35, 0.5 + rnd() * 0.5, (rnd() - 0.5) * 5, 0.1, -24 + rnd() * 48, 700 + j)
  deck(c, 8, 1.6, 0, 6.8, 4)
  railPosts(c, -4, 3.4, 4, 3.4, 8, 6.8)
  railPosts(c, -4, 4.6, 4, 4.6, 8, 6.8)
  for (const [x, z] of [[-16, 30], [15, 28], [-6, 34], [7, 36], [-22, -4]] as [number, number][]) (rnd() > 0.4 ? leafTree : pine)(c, x, z, 1.1)
  c.sign(k.name, 9, 1.2, 0, 2.6, 30, 0)
}

function golanKaplicalari(k: Ctx) {
  const { c, rnd } = k
  const wall = facadeMat('plaster', '#e3d6bb')
  c.box(16, 4.4, 9, -6, 0, 0, wall, plain('#b0482f', 0.8))
  c.gable(9.4, 16.8, 2.2, -6, 4.4, 0, plain('#a4472f', 0.8), Math.PI / 2, 0.4)
  c.dome(2.4, -2, 4.4, 4.6, plain('#8aa6a9', 0.4, 0.5), 1)
  for (let i = 0; i < 4; i++) c.box(1.5, 1.7, 0.1, -11 + i * 3.4, 1.2, 4.55, glassM(), glassM())
  c.box(1.8, 2.8, 0.2, -6, 0, 4.55, dark(), dark())
  for (const [x, z, r] of [[9, 2, 5.2], [14.5, -3, 3.2]] as [number, number, number][]) {
    tcyl(c, r + 0.5, r + 0.6, 0.6, x, 0, z, facadeMat('stone', '#c8bfa9'), 22)
    c.cyl(r, r, 0.05, x, 0.55, z, plain('#69c1c7', 0.05, 0.2), 22)
    for (let j = 0; j < 7; j++) c.add(new THREE.SphereGeometry(0.9 + rnd() * 1.2, 8, 6), foamMat(), c.place(x + (rnd() - 0.5) * r, 1.9 + rnd() * 3.5, z + (rnd() - 0.5) * r))
  }
  for (let i = 0; i < 4; i++) c.box(0.7, 0.12, 2, 4.4, 0.5, i * 2.2, plain('#f0f0ee', 0.7), plain('#f0f0ee', 0.7))
  for (const [x, z] of [[-12, -8], [2, -9], [18, 6]] as [number, number][]) leafTree(c, x, z, 1.1)
  c.sign(k.name, 11, 1.4, -6, 5.2, 4.8, 0)
}

function golalanGolcugu(k: Ctx) {
  const { c, rnd } = k
  const M = ROCKS()
  c.cyl(27, 27, 0.2, 0, -0.35, 0, waterMat(), 40)
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * 6.283
    rock(c, M[i % 4], 1.1 + rnd(), 0.5 + rnd() * 0.4, 1.1 + rnd(), Math.cos(a) * (19.5 + rnd() * 1.5), -0.1, Math.sin(a) * (19.5 + rnd() * 1.5), 800 + i)
  }
  deck(c, 2.2, 15, 0, 0.3, 12.5, 0)
  railPosts(c, -1.1, 5, -1.1, 20, 7, 0.3)
  railPosts(c, 1.1, 5, 1.1, 20, 7, 0.3)
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) c.cyl(0.1, 0.1, 3, 8 + x * 2.2, 0, 27 + z * 2.2, wood(), 6)
  c.hip(6.6, 6.6, 1.6, 8, 3, 27, plain('#8a4b34', 0.8))
  c.box(5, 0.15, 5, 8, 0.5, 27, wood(), wood())
  for (const [x, z, s] of [[-22, -8, 1.3], [24, 4, 1.4], [-18, 20, 1.2], [18, 22, 1], [0, -24, 1.5], [-25, 8, 1.2]] as [number, number, number][]) leafTree(c, x, z, s)
  c.sign(k.name, 8, 1.1, -5, 2.2, 24, 0)
}

function mermerOcagi(k: Ctx) {
  const { c, rnd } = k
  const white = facadeMat('stone', '#e8e4da')
  const grey = facadeMat('stone', '#cfcabd')
  for (let i = 0; i < 5; i++) c.box(46 - i * 6.5, 3.4, 26 - i * 3.4, 0, i * 3.4, -6 - i * 4.2, i % 2 ? grey : white, white)
  for (let i = 0; i < 11; i++) c.box(2.4 + rnd() * 1.6, 1.6 + rnd() * 0.8, 1.5 + rnd(), -14 + rnd() * 28, 0, 8 + rnd() * 6, white, white, rnd() * 0.6)
  const st = plain('#e2b229', 0.55, 0.3)
  for (const x of [-9, 9]) c.box(0.6, 13, 0.6, x, 0, 6, st, st)
  c.box(19, 0.7, 0.9, 0, 13, 6, st, st)
  c.cyl(0.05, 0.05, 6, 3, 7, 6, dark(), 5)
  c.box(2.2, 1.4, 1.4, 3, 5.6, 6, white, white)
  c.box(7, 3, 4, 20, 0, 7, plain('#2f5d86', 0.7), plain('#274d70', 0.7))
  for (const [x, z] of [[-24, 16], [24, 18]] as [number, number][]) pine(c, x, z, 1.1)
  c.sign(k.name, 12, 1.5, 0, 4, 18, 0)
}

// ---- Hazar Gölü: the lake itself is world terrain + water (lake.ts); this is the shore resort on its south bank.
// Local frame: origin on the beach, +z runs out over the water, the water surface sits at local y = -0.2.
const WY = -0.2
const reedM = () => plain('#8c9a45', 0.9)
const sailM = mkWater('#f6f3ea', 1, 0.8, 0)

/** flat strip between z0..z1 across x, split in colour bands (shared plain materials: the collector drops vertex colours) */
function strip(c: Collector, x0: number, x1: number, z0: number, z1: number, y: number, hexes: string[], rnd: () => number) {
  const NB = hexes.length,
    NX = 12
  for (let b = 0; b < NB; b++)
    for (let i = 0; i < NX; i++) {
      const base = new THREE.Color(hexes[b])
      const sh = [0.93, 1, 1.06][Math.floor(rnd() * 3)]
      const hex = '#' + base.multiplyScalar(sh).getHexString()
      const w = (x1 - x0) / NX,
        d = (z1 - z0) / NB
      c.add(new THREE.PlaneGeometry(w + 0.05, d + 0.05).rotateX(-Math.PI / 2), plain(hex, 1), c.place(x0 + w * (i + 0.5), y, z0 + d * (b + 0.5)))
    }
}

function hazarGolu(k: Ctx) {
  const { c, rnd } = k
  const M = ROCKS()
  // ---- beach (dry sand to wet sand) and the paved promenade behind it ----
  strip(c, -90, 90, -15, 2.2, 0.03, ['#b9aa82', '#a99a72', '#8a7c5e', '#5d5340'], rnd)
  strip(c, -90, 90, -27, -15, 0.03, ['#cfc7b3', '#c4bca7'], rnd)
  // ---- shoreline rocks + pebbles (leaving a clear bathing beach in front of the pier) ----
  for (let i = 0; i < 46; i++) {
    const x = -88 + rnd() * 176
    if (Math.abs(x) < 16) continue
    rock(c, M[i % 4], 0.5 + rnd() * 1.1, 0.35 + rnd() * 0.45, 0.5 + rnd() * 1.1, x, -0.3, 1.5 + rnd() * 2, 900 + i)
  }
  for (let i = 0; i < 90; i++) rock(c, M[i % 4], 0.12 + rnd() * 0.18, 0.08 + rnd() * 0.1, 0.12 + rnd() * 0.18, -85 + rnd() * 170, -0.1, -6 + rnd() * 8, 2000 + i)
  // ---- reed beds along both ends of the beach ----
  for (let i = 0; i < 46; i++) {
    const side = i % 2 ? 1 : -1
    const cx = side * (22 + rnd() * 66),
      cz = -1 + rnd() * 3.5
    for (let j = 0; j < 9; j++) {
      const h = 1.3 + rnd() * 1.5
      const ox = (rnd() - 0.5) * 1.6,
        oz = (rnd() - 0.5) * 1.6
      c.add(new THREE.ConeGeometry(0.05, h, 3).translate(0, h / 2, 0), reedM(), c.place(cx + ox, -0.2, cz + oz, rnd() * 6, (rnd() - 0.5) * 0.35, (rnd() - 0.5) * 0.35))
      if (j % 4 === 0) c.add(new THREE.CylinderGeometry(0.05, 0.05, 0.38, 5).translate(0, h - 0.1, 0), plain('#5b3f27', 0.9), c.place(cx + ox, -0.2, cz + oz))
    }
  }
  // ---- pier: long, with a T head, lamps, mooring piles, life rings ----
  deck(c, 3, 46, 0, 0.35, 28, 0)
  deck(c, 10, 6, 0, 0.35, 54, 0)
  railPosts(c, -1.5, 6, -1.5, 50, 22, 0.35)
  railPosts(c, 1.5, 6, 1.5, 50, 22, 0.35)
  railPosts(c, -5, 51, 5, 51, 8, 0.35)
  railPosts(c, -5, 57, 5, 57, 8, 0.35)
  for (let i = 0; i < 12; i++) c.cyl(0.14, 0.14, 2.4, i % 2 ? 1.3 : -1.3, -1.9, 6 + i * 4.2, wood(), 6)
  for (let i = 0; i < 7; i++) {
    const z = 8 + i * 7
    c.cyl(0.05, 0.06, 3.2, -1.5, 0.35, z, plain('#2d3237', 0.5, 0.6), 6)
    c.sphere(0.2, -1.5, 3.65, z, plain('#fff2c6', 0.4))
  }
  for (const z of [16, 40]) c.add(new THREE.TorusGeometry(0.4, 0.09, 8, 16), plain('#e8553a', 0.6), c.place(1.55, 1.0, z, Math.PI / 2))
  // ---- boats: moored rowboats, sailboats, kayaks, a motor launch ----
  for (const [x, z, r] of [[-6, 16, 0.12], [6.5, 22, -0.1], [-6.5, 32, 0.15], [6, 38, 0], [-18, 24, 0.5], [20, 14, -0.7]] as [number, number, number][]) {
    c.add(new THREE.BoxGeometry(1.6, 0.5, 4.2), plain('#f2f0ea', 0.6), c.place(x, WY - 0.05, z, r))
    c.add(new THREE.BoxGeometry(1.5, 0.1, 4), plain('#c94b3a', 0.7), c.place(x, WY + 0.3, z, r))
    c.add(new THREE.BoxGeometry(1.1, 0.06, 0.34), wood(), c.place(x, WY + 0.44, z, r))
  }
  for (const [sx, sz, sr] of [[-44, 62, 0.3], [-70, 110, -0.2], [52, 90, 0.5], [90, 150, 0.1]] as [number, number, number][]) {
    c.add(new THREE.BoxGeometry(1.9, 0.8, 6.8), plain('#f4f1e8', 0.5), c.place(sx, WY - 0.15, sz, sr))
    c.add(new THREE.BoxGeometry(1.8, 0.08, 6.5), plain('#2f5d86', 0.6), c.place(sx, WY + 0.25, sz, sr))
    c.cyl(0.07, 0.09, 10, sx, WY + 0.2, sz, plain('#d8d4c8', 0.4, 0.6), 8)
    const sail = new THREE.BufferGeometry()
    sail.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0, 8.8, 0, 0, 0.3, 3.8], 3))
    sail.setIndex([0, 1, 2])
    sail.computeVertexNormals()
    c.add(sail, sailM(), c.place(sx + 0.1, WY + 1, sz - 0.5, sr))
  }
  for (const [x, z, r] of [[22, 20, 0.9], [26, 26, 1.1], [-26, 18, 0.7]] as [number, number, number][])
    c.add(new THREE.CapsuleGeometry(0.2, 2.6, 4, 8).rotateX(Math.PI / 2), plain(x > 23 ? '#e2b229' : '#c94b3a', 0.5), c.place(x, WY + 0.15, z, r))
  c.add(new THREE.BoxGeometry(2.2, 0.8, 6.5), plain('#f2f0ea', 0.5), c.place(14, WY - 0.1, 50, 0.4))
  c.add(new THREE.BoxGeometry(1.6, 0.9, 2.4), glassM(), c.place(14.2, WY + 0.7, 49.5, 0.4))
  // ---- swim-area buoys ----
  for (let i = 0; i < 14; i++) c.sphere(0.3, -26 + i * 4, WY + 0.25, 70, plain(i % 2 ? '#e8553a' : '#f4f4f0', 0.6))
  // ---- ducks ----
  for (let i = 0; i < 16; i++) {
    const x = -60 + rnd() * 120,
      z = 12 + rnd() * 60
    c.add(new THREE.SphereGeometry(0.2, 8, 6), plain(i % 3 ? '#8a6f4d' : '#f2f0ea', 0.8), c.place(x, WY + 0.1, z, 0, 0, 0, 1.2, 0.8, 1.7))
    c.sphere(0.1, x, WY + 0.32, z + 0.28, plain('#2f6a4a', 0.7))
  }
  // ---- promenade: benches facing the water, lamps, bins ----
  for (let i = -5; i <= 5; i++) {
    const x = i * 15
    if (Math.abs(x) < 12) continue
    c.box(1.8, 0.1, 0.5, x, 0.45, -18.5, wood(), wood())
    c.box(1.8, 0.45, 0.08, x, 0.75, -19, wood(), wood())
    c.cyl(0.05, 0.06, 4.4, x + 7.5, -0.1, -22, plain('#2d3237', 0.5, 0.6), 6)
    c.sphere(0.22, x + 7.5, 4.5, -22, plain('#fff2c6', 0.4))
  }
  // ---- lakeside cafe, ice-cream kiosk, parasols ----
  c.box(14, 3.8, 8, 26, -0.1, -38, facadeMat('plaster', '#efe4cc'), plain('#a4472f', 0.8))
  c.gable(8.4, 14.8, 2.2, 26, 3.7, -38, plain('#a4472f', 0.8), Math.PI / 2, 0.5)
  c.box(14.6, 0.14, 2.6, 26, 2.9, -33, wood(), wood())
  c.box(6, 0.1, 2, 26, 0.4, -33, wood(), wood())
  for (let i = 0; i < 5; i++) {
    c.cyl(0.55, 0.55, 0.05, 17 + i * 4, 0.75, -27, plain('#f2f0ea', 0.6), 10)
    c.cyl(0.04, 0.04, 0.75, 17 + i * 4, -0.1, -27, plain('#3a3f45', 0.5, 0.6), 6)
    c.cone(1.5, 0.5, 17 + i * 4, 2.4, -27, plain(i % 2 ? '#e8553a' : '#2f5d86', 0.7), 10)
    c.cyl(0.03, 0.03, 2.4, 17 + i * 4, -0.1, -27, plain('#3a3f45', 0.5, 0.6), 6)
  }
  c.box(4, 2.6, 3, -30, -0.1, -34, plain('#e8553a', 0.6), plain('#f4f4f0', 0.6))
  // ---- trees: broadleaf and pines behind the promenade ----
  for (let i = 0; i < 28; i++) {
    const x = -88 + rnd() * 176,
      z = -34 - rnd() * 36
    if (Math.abs(x - 26) < 14 && z > -48) continue
    if (rnd() < 0.3) pine(c, x, z, 1.1 + rnd() * 0.5, -0.1)
    else richTree(c, rnd, x, z, 1 + rnd() * 0.6, -0.1)
  }
  c.sign(k.name, 11, 1.4, -6, 2.4, -22, 0)
}

/** broadleaf tree (bigger, leafier crown) */
function richTree(c: Collector, _rnd: () => number, x: number, z: number, s: number, y: number) {
  leafTree(c, x, z, s * 1.15, y)
}

function bakirMadeni(k: Ctx) {
  const { c, rnd } = k
  const M = ROCKS()
  const steel = plain('#4f5c68', 0.55, 0.6)
  const rust = plain('#9a5a34', 0.8, 0.3)
  const yellow = plain('#e2b229', 0.6, 0.3)
  const conc = facadeMat('plaster', '#bdb8aa')
  // terraced pit wall behind: stepped benches of copper-stained rock
  for (let i = 0; i < 4; i++) {
    c.box(52 - i * 8, 2.6, 14 - i * 1.5, 0, i * 2.6, -26 - i * 5, i % 2 ? stoneM('#8d5f43') : stoneM('#a07050'), stoneM('#8a6a50'))
    for (let j = 0; j < 5; j++) rock(c, M[(i + j) % 4], 2 + rnd() * 2, 1 + rnd(), 2 + rnd() * 2, (j - 2) * (9 - i * 1.4) + rnd() * 3, i * 2.6 + 2.8, -21 - i * 5, 950 + i * 7 + j)
  }
  // winding haul road up the benches
  for (let i = 0; i < 12; i++) c.box(5, 0.15, 5.2, -18 + i * 1.2 + (i % 2) * 0.4, 0.1 + i * 0.85, -14 - i * 1.5, plain('#6d5a46', 1), plain('#6d5a46', 1), -0.5)
  // headframe: two splayed legs, cross braces, winding wheels
  for (const z of [0, -6]) for (const sx of [-1, 1]) c.add(new THREE.BoxGeometry(0.8, 30, 0.8).translate(0, 15, 0), steel, c.place(sx * 3, 0, z, 0, 0, -sx * 0.2))
  for (let i = 0; i < 6; i++) { c.box(5.6 - i * 0.7, 0.3, 0.3, 0, 3 + i * 4.6, 0, steel, steel); c.box(5.6 - i * 0.7, 0.3, 0.3, 0, 3 + i * 4.6, -6, steel, steel) }
  for (let i = 0; i < 5; i++) c.add(new THREE.BoxGeometry(0.2, 5.6, 0.2), steel, c.place(0.5 * (i % 2 ? 1 : -1), 4 + i * 4.6, -3, 0, 0, (i % 2 ? 1 : -1) * 0.5))
  for (const x of [-1.4, 1.4]) c.add(new THREE.TorusGeometry(2.4, 0.3, 8, 28), plain('#d3a230', 0.5, 0.5), c.place(x, 29, -3, Math.PI / 2))
  c.box(3.2, 1.2, 8, 0, 31.2, -3, steel, steel)
  c.cyl(0.1, 0.1, 27, 0, 1, -3, dark(), 5)
  // hoist house, workshop, offices
  c.box(10, 6, 8, 11, 0, -3, conc, plain('#5f6a72', 0.7))
  c.box(9, 0.6, 7, 11, 6, -3, plain('#5f6a72', 0.7), plain('#5f6a72', 0.7))
  for (let i = 0; i < 3; i++) c.box(1.4, 1.6, 0.1, 7.5 + i * 3.4, 2.6, 1.05, glassM(), glassM())
  c.box(14, 3.4, 6, 14, 0, 12, plain('#6f7a82', 0.7), plain('#5b656c', 0.7))
  c.gable(6.4, 14.4, 1.4, 14, 3.4, 12, plain('#4f5a62', 0.7), Math.PI / 2, 0.4)
  c.box(10, 3, 5, -8, 0, 14, plain('#2f5d86', 0.7), plain('#274d70', 0.7))
  // conveyor into a silo with ore stockpiles
  c.add(new THREE.BoxGeometry(1.4, 0.5, 30), steel, c.place(-14, 6, 2, 0.15, -0.3))
  for (let i = 0; i < 6; i++) c.cyl(0.1, 0.1, 6 + i * 0.9, -14 + i * 0.4, 0, -10 + i * 5, steel, 5)
  tcyl(c, 3, 3.4, 12, -26, 0, 22, plain('#b9b4a6', 0.8, 0.2), 16)
  c.cone(3.4, 2.4, -26, 12, 22, plain('#8a867a', 0.7, 0.3), 16)
  for (const [x, z, r, col] of [[-30, 8, 6, '#7a4a2f'], [-22, 6, 4.6, '#4d7f5a'], [-36, 14, 4, '#7a4a2f'], [-8, 26, 5, '#5b4a3c']] as [number, number, number, string][]) c.cone(r, r * 0.8, x, 0, z, plain(col, 0.95), 14)
  // haul trucks and stacked ore bins
  for (const [x, z, r] of [[2, 20, 0.4], [-14, 28, -0.3], [20, 24, 1.2]] as [number, number, number][]) {
    c.add(new THREE.BoxGeometry(3.6, 1.2, 7), yellow, c.place(x, 1.5, z, r))
    c.add(new THREE.BoxGeometry(3.2, 1.6, 4.2), yellow, c.place(x, 2.9, z - 0.8, r, -0.18))
    c.add(new THREE.BoxGeometry(2.4, 1.8, 2), plain('#2c3a44', 0.5), c.place(x, 2.5, z + 3.3, r))
    for (const wx of [-1.8, 1.8]) for (const wz of [-2.3, 2.3]) c.add(new THREE.CylinderGeometry(1.1, 1.1, 0.9, 12).rotateZ(Math.PI / 2), dark(), c.place(x, 1.1, z, r).clone().multiply(new THREE.Matrix4().makeTranslation(wx, 0, wz)))
  }
  for (let i = 0; i < 8; i++) c.box(1.4, 1.4, 1.4, 22 + (i % 4) * 1.5, Math.floor(i / 4) * 1.4, -4 + rnd() * 2, rust, rust, rnd() * 0.3)
  // tailings pond
  c.cyl(9, 9, 0.12, 30, 0.08, -4, mkWater('#b5683a', 0.9, 0.3, 0.1)(), 24)
  // lamp masts + fence
  for (const [x, z] of [[6, 8], [-4, 20], [22, 10], [-18, -2]] as [number, number][]) { c.cyl(0.1, 0.1, 9, x, 0, z, steel, 6); c.box(1.2, 0.3, 0.6, x, 9, z, plain('#fff6d0', 0.4), plain('#fff6d0', 0.4)) }
  for (let i = -8; i <= 8; i++) c.cyl(0.06, 0.06, 1.9, i * 4, 0, 36, plain('#6b6b66', 0.8), 5)
  c.box(64, 0.07, 0.07, 0, 1.7, 36, plain('#6b6b66', 0.8), plain('#6b6b66', 0.8))
  c.box(64, 0.07, 0.07, 0, 0.8, 36, plain('#6b6b66', 0.8), plain('#6b6b66', 0.8))
  c.sign(k.name, 12, 1.5, 0, 3.6, 35.4, 0)
}

function saatKulesi(k: Ctx) {
  const { c, rnd } = k
  const stone = facadeMat('stone', '#cdbf9d')
  const trim = facadeMat('stone', '#e3d8bd')
  for (let i = 0; i < 3; i++) c.box(9 - i * 1.2, 0.35, 9 - i * 1.2, 0, i * 0.35, 0, trim, trim)
  c.box(4.2, 16, 4.2, 0, 1.05, 0, stone, stone)
  c.box(5.2, 0.7, 5.2, 0, 17.05, 0, trim, trim)
  c.box(4.4, 3.6, 4.4, 0, 17.75, 0, stone, stone)
  const face = plain('#f6f1e0', 0.5)
  for (const [x, z, ry] of [[0, 2.25, 0], [0, -2.25, Math.PI], [2.25, 0, Math.PI / 2], [-2.25, 0, -Math.PI / 2]] as [number, number, number][]) {
    c.add(new THREE.CircleGeometry(1.4, 28), face, c.place(x, 19.55, z, ry))
    c.add(new THREE.BoxGeometry(0.1, 1.1, 0.04).translate(0, 0.5, 0), dark(), c.place(x * 1.012, 19.55, z * 1.012, ry, 0, 0.5))
    c.add(new THREE.BoxGeometry(0.1, 0.8, 0.04).translate(0, 0.35, 0), dark(), c.place(x * 1.012, 19.55, z * 1.012, ry, 0, -1.9))
  }
  c.hip(5.4, 5.4, 3.6, 0, 21.35, 0, plain('#8b4a36', 0.75))
  c.cone(0.18, 1.6, 0, 24.9, 0, gold(), 8)
  tcyl(c, 3.4, 3.6, 0.7, 10, 0, 6, trim, 24)
  c.cyl(3, 3, 0.08, 10, 0.62, 6, waterMat(), 24)
  c.cyl(0.35, 0.5, 1.6, 10, 0.6, 6, trim, 10)
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * 6.283 + 0.4
    c.box(2.2, 0.45, 0.6, Math.cos(a) * 8, 0, Math.sin(a) * 8 + 1, wood(), wood(), a + 1.57)
  }
  for (const [x, z] of [[-9, -3], [-9, 8], [10, -8], [-3, -10]] as [number, number][]) leafTree(c, x, z, 1 + rnd() * 0.3)
  c.sign(k.name, 8, 1.2, 0, 2.6, 5.6, 0)
}

/** Government square of a district town: the hükümet konağı, bust of Atatürk, tea garden and an emblem of what the town is known for. */
function ilceMeydani(k: Ctx) {
  const { c, rnd } = k
  const town = k.name.replace(' Cumhuriyet Meydanı', '')
  const pave = facadeMat('stone', '#c9c2b2')
  const trim = plain('#d8d2c4', 0.7)
  c.box(46, 0.18, 36, 0, 0, 0, pave, plain('#b9b2a2', 0.85))
  for (const x of [-15, -5, 5, 15]) c.box(0.5, 0.03, 36, x, 0.18, 0, plain('#8f5a48', 0.85), plain('#8f5a48', 0.85))
  // hükümet konağı
  const walls = ['#e9dcc0', '#dfe3e2', '#e6cfb4', '#d9dfd4', '#ead8c6']
  const wall = facadeMat('plaster', walls[town.length % walls.length])
  const F = 3,
    H = F * CELL,
    z = -11.5
  c.box(30, H, 11, 0, 0.18, z, wall, concrete())
  c.box(31, 0.6, 12, 0, H + 0.18, z, trim, trim)
  c.hip(31.6, 12.6, 3.2, 0, H + 0.78, z, redTile())
  c.box(30.3, 0.9, 11.3, 0, 0.18, z, facadeMat('stone', '#8d8370'), trim)
  c.columns(4, 8, 0, 0.7, z + 7.4, 6.2, 0.32, plain('#f0ece0', 0.6))
  c.box(10, 0.8, 4.4, 0, 6.8, z + 7.2, trim, trim)
  c.box(11, 0.5, 5.4, 0, 0.18, z + 7.6, plain('#b3ac9c', 0.8), plain('#b3ac9c', 0.8))
  c.box(2.6, 3.2, 0.2, 0, 0.68, z + 5.6, dark(), dark())
  c.sign(town + ' Hükümet Konağı', 9, 0.75, 0, 7.2, z + 9.5, 0)
  c.flag(0, H + 3.6, z, 6)
  for (const s of [-1, 1]) c.flag(s * 6.6, 0.18, z + 10.4, 9)
  // bust on a marble plinth
  const marble = plain('#e7e3da', 0.45)
  const bronze = plain('#4b4637', 0.4, 0.7)
  for (let i = 0; i < 3; i++) c.box(4.4 - i, 0.22, 4.4 - i, 0, 0.18 + i * 0.22, 3.5, marble, marble)
  c.box(1.3, 2.4, 1.1, 0, 0.84, 3.5, marble, marble)
  c.sphere(0.62, 0, 3.55, 3.5, bronze)
  c.cyl(0.17, 0.22, 0.4, 0, 3.95, 3.5, bronze, 12)
  c.sphere(0.31, 0, 4.55, 3.52, bronze)
  // tea garden on one side
  for (const [x, q] of [[-18, 0], [-13.5, 3], [-18.5, 6], [-13, 9]] as [number, number][]) {
    const col = plain(q % 2 ? '#8e1f33' : '#f0e9d8', 0.8)
    c.cyl(0.04, 0.04, 2.6, x, 0.18, q, plain('#8a8d90', 0.4, 0.7), 8)
    c.cone(1.9, 0.7, x, 2.5, q, col, 8)
    c.cyl(0.5, 0.5, 0.05, x, 0.9, q, wood(), 16)
    for (let i = 0; i < 3; i++) {
      const a = i * 2.1 + q
      c.box(0.4, 0.45, 0.4, x + Math.cos(a) * 1.05, 0.18, q + Math.sin(a) * 1.05, wood(), wood(), a)
    }
  }
  // emblem on the other side, on its own plinth
  const ex = 15,
    ez = 5
  tcyl(c, 3, 3.3, 0.7, ex, 0.18, ez, facadeMat('stone', '#b9ad94'), 28)
  const y = 0.88
  const M = ROCKS()
  if (town === 'Baskil') {
    for (const [dx, dy, dz, r] of [[-0.8, 1, 0, 1], [0.85, 0.95, 0.35, 0.95], [0.05, 2.35, 0.1, 0.9]]) c.sphere(r, ex + dx, y + dy, ez + dz, plain('#e8963a', 0.6))
    for (const a of [0.5, 2.6]) c.add(new THREE.SphereGeometry(0.7, 14, 8).scale(1, 0.1, 0.5), plain('#4f7a34', 0.7), c.place(ex + Math.cos(a) * 0.8, y + 3.3, ez, a, 0, 0.4))
  } else if (town === 'Keban') {
    // runner of a Francis turbine
    c.cyl(1.9, 1.9, 0.25, ex, y + 0.2, ez, plain('#8d989e', 0.35, 0.85), 32)
    c.cyl(1.2, 1.5, 0.3, ex, y + 2, ez, plain('#8d989e', 0.35, 0.85), 32)
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * 6.283
      c.add(new THREE.BoxGeometry(0.9, 1.8, 0.07), plain('#a7b1b6', 0.3, 0.9), c.place(ex + Math.cos(a) * 1.25, y + 1.2, ez + Math.sin(a) * 1.25, -a + 0.5, 0.25))
    }
  } else if (town === 'Ağın') {
    // copper pan heaped with leblebi
    tcyl(c, 2, 1.5, 0.9, ex, y, ez, plain('#a8623c', 0.35, 0.8), 28)
    for (let i = 0; i < 90; i++) {
      const a = rnd() * 6.283,
        r = Math.sqrt(rnd()) * 1.75
      c.sphere(0.17 + rnd() * 0.05, ex + Math.cos(a) * r, y + 0.95 + (1 - r / 1.8) * 0.75, ez + Math.sin(a) * r, plain('#d9ae62', 0.75))
    }
  } else if (town === 'Sivrice') {
    // rowing boat from Hazar
    c.add(new THREE.SphereGeometry(1, 20, 12, 0, 6.283, Math.PI / 2, Math.PI / 2).scale(1.1, 1, 2.9), plain('#2f6d9a', 0.5), c.place(ex, y + 1.05, ez, 0.4))
    for (const q of [-1, 0.6]) c.add(new THREE.BoxGeometry(1.9, 0.08, 0.35), wood(), c.place(ex + Math.sin(0.4) * q, y + 0.95, ez + Math.cos(0.4) * q, 0.4))
  } else if (town === 'Maden') {
    // ore wagon on a piece of track
    for (const s of [-0.7, 0.7]) c.box(0.1, 0.12, 4.6, ex + s, y, ez, plain('#5a4a3e', 0.6, 0.6), plain('#5a4a3e', 0.6, 0.6))
    c.box(1.9, 1.3, 2.8, ex, y + 0.75, ez, plain('#5f5148', 0.6, 0.5), plain('#5f5148', 0.6, 0.5))
    for (const a of [-0.7, 0.7]) for (const b of [-0.9, 0.9]) c.cyl(0.36, 0.36, 0.14, ex + a, y + 0.36, ez + b, dark(), 16, false, 0, Math.PI / 2)
    for (let i = 0; i < 14; i++) rock(c, i % 3 ? stoneM('#8c5a3c') : stoneM('#4d8a6a'), 0.6, 0.5, 0.6, ex + (rnd() - 0.5) * 1.3, y + 1.95, ez + (rnd() - 0.5) * 2.1, 700 + i)
  } else if (town === 'Kovancılar') {
    // straw skep, the hive the town is named after
    for (let i = 0; i < 11; i++) {
      const r = 1.55 * Math.sqrt(Math.max(0.03, 1 - (i / 11.5) ** 2.4))
      c.add(new THREE.TorusGeometry(r, 0.17, 8, 30), plain('#c79a4b', 0.85), c.place(ex, y + 0.17 + i * 0.27, ez, 0, Math.PI / 2))
    }
    c.box(0.6, 0.5, 0.25, ex, y + 0.05, ez + 1.62, dark(), dark())
  } else if (town === 'Palu') {
    // the old bridge over the Murat, in small
    const st = facadeMat('stone', '#b09f80')
    for (let i = -2; i <= 2; i++) {
      const top = 1.9 - Math.abs(i) * 0.28
      c.box(0.34, top, 1.1, ex + i * 1.05, y, ez, st, st)
      if (i < 2) c.add(new THREE.TorusGeometry(0.4, 0.13, 8, 14, Math.PI).scale(1, 1, 4), st, c.place(ex + i * 1.05 + 0.52, y + 0.95, ez))
      if (i < 2) c.add(new THREE.BoxGeometry(1.12, 0.3, 1.15), st, c.place(ex + i * 1.05 + 0.52, y + 1.95 - Math.abs(i + 0.5) * 0.28, ez, 0, 0, i < 0 ? 0.26 : -0.26))
    }
  } else if (town === 'Alacakaya') {
    // block of the red "Elazığ vişne" marble, veins and all
    const red = plain('#6b2026', 0.28)
    c.add(new THREE.BoxGeometry(2.3, 2.6, 2.1), red, c.place(ex, y + 1.3, ez, 0.35))
    for (let i = 0; i < 9; i++) c.add(new THREE.BoxGeometry(2.32, 0.025 + rnd() * 0.04, 2.12), plain('#d9c9c0', 0.3), c.place(ex, y + 0.25 + i * 0.27, ez, 0.35, 0, 0))
  } else if (town === 'Arıcak') {
    for (let i = 0; i < 7; i++) rock(c, M[i % 4], 2.2 - i * 0.2, 1.5, 2 - i * 0.2, ex + (rnd() - 0.5) * 0.8, y + i * 0.55, ez + (rnd() - 0.5) * 0.8, 760 + i)
    for (const [dx, dz] of [[-1.7, 0.9], [1.6, 1.1]]) pine(c, ex + dx, ez + dz, 0.35, y)
  } else {
    // village fountain
    const st = facadeMat('stone', '#bda888')
    c.box(3, 2.8, 0.9, ex, y, ez - 0.7, st, st)
    c.box(3.4, 0.35, 1.2, ex, y + 2.8, ez - 0.7, trim, trim)
    archOpen(c, 1.5, 1.9, ex, y + 0.4, ez - 0.22)
    c.box(3, 0.6, 1.2, ex, y, ez + 0.4, st, waterMat())
    c.cyl(0.05, 0.05, 0.4, ex, y + 1.4, ez, plain('#8a8d90', 0.3, 0.8), 8, false, Math.PI / 2)
  }
  for (const [x, q] of [[-21, -14], [21, -14], [-21, 14], [21, 14], [-8, 14], [8, 14]] as [number, number][]) {
    tcyl(c, 1.1, 1.2, 0.45, x, 0.18, q, trim, 14)
    leafTree(c, x, q, 1 + rnd() * 0.35)
  }
  for (const x of [-10, 10]) for (const q of [-1, 11]) lampPost(c, x, q)
  for (const x of [-5, 5]) for (const q of [7, 12]) c.box(2, 0.45, 0.55, x, 0.18, q, wood(), wood())
  c.sign(k.name, 9, 1.1, 0, 1.6, 17.6, 0)
}

interface SigDef {
  re: RegExp
  fn: (k: Ctx) => void
  w?: number
  l?: number
  /** landmark that is not in the OSM landmark list: placed here */
  extra?: { n: string; a: string; x: number; z: number }
  /** nature sites: flat ground pad radius r, blend width b, optional lake basin (radius, depth) */
  pad?: { r: number; b?: number; basin?: { r: number; d: number } }
  /** archetype for dimensions of extras */
}
const MM = modernMosque
const SIGS: SigDef[] = [
  { re: /^Elazığ Atatürk Stadyumu$/, fn: ataturkStadyumu, w: 134, l: 152 },
  // --- ilçeler ---
  { re: /^Çırçır Şelalesi$/, fn: cirCirSelalesi, w: 30, l: 28, pad: { r: 40 }, extra: { n: 'Çırçır Şelalesi', a: 'nature', x: -9914, z: -3528 } },
  { re: /^Palu Kalesi$/, fn: paluKalesi, w: 40, l: 34, pad: { r: 40 }, extra: { n: 'Palu Kalesi', a: 'nature', x: 15924, z: -1105 } },
  { re: /^Saklıkapı Kanyonu$/, fn: saklikapiKanyonu, w: 34, l: 54, pad: { r: 40 }, extra: { n: 'Saklıkapı Kanyonu', a: 'nature', x: -10317, z: 2555 } },
  { re: /^Golan Kaplıcaları$/, fn: golanKaplicalari, w: 36, l: 24, pad: { r: 40 }, extra: { n: 'Golan Kaplıcaları', a: 'nature', x: 12456, z: -6422 } },
  { re: /^Erimli Şelalesi$/, fn: erimliSelalesi, w: 22, l: 22, pad: { r: 40 }, extra: { n: 'Erimli Şelalesi', a: 'nature', x: 15800, z: 4302 } },
  { re: /^Gölalan Gölcüğü$/, fn: golalanGolcugu, w: 52, l: 66, pad: { r: 32, b: 40, basin: { r: 21, d: 1.8 } }, extra: { n: 'Gölalan Gölcüğü', a: 'nature', x: -10254, z: -8473 } },
  { re: /^Alacakaya Mermer Ocağı$/, fn: mermerOcagi, w: 56, l: 50, pad: { r: 42 }, extra: { n: 'Alacakaya Mermer Ocağı', a: 'nature', x: 10566, z: 3261 } },
  { re: /^Hazar Gölü$/, fn: hazarGolu, w: 180, l: 100, pad: { r: 36, b: 40 }, extra: { n: 'Hazar Gölü', a: 'nature', x: 4950, z: 3420 } },
  { re: /^Maden Bakır Ocağı$/, fn: bakirMadeni, w: 80, l: 90, pad: { r: 50, b: 50 }, extra: { n: 'Maden Bakır Ocağı', a: 'nature', x: 7443, z: 7043 } },
  { re: /^Kovancılar Saat Kulesi$/, fn: saatKulesi, w: 24, l: 24, extra: { n: 'Kovancılar Saat Kulesi', a: 'monument', x: 10206, z: -1530 } },
  { re: /^Baskil Cumhuriyet Meydanı$/, fn: ilceMeydani, w: 46, l: 36, extra: { n: 'Baskil Cumhuriyet Meydanı', a: 'monument', x: -9886, z: 2289 } },
  { re: /^Keban Cumhuriyet Meydanı$/, fn: ilceMeydani, w: 46, l: 36, extra: { n: 'Keban Cumhuriyet Meydanı', a: 'monument', x: -9310, z: -2184 } },
  { re: /^Ağın Cumhuriyet Meydanı$/, fn: ilceMeydani, w: 46, l: 36, extra: { n: 'Ağın Cumhuriyet Meydanı', a: 'monument', x: -9867, z: -8293 } },
  { re: /^Sivrice Cumhuriyet Meydanı$/, fn: ilceMeydani, w: 46, l: 36, extra: { n: 'Sivrice Cumhuriyet Meydanı', a: 'monument', x: 1528, z: 7722 } },
  { re: /^Maden Cumhuriyet Meydanı$/, fn: ilceMeydani, w: 46, l: 36, extra: { n: 'Maden Cumhuriyet Meydanı', a: 'monument', x: 8266, z: 7348 } },
  { re: /^Kovancılar Cumhuriyet Meydanı$/, fn: ilceMeydani, w: 46, l: 36, extra: { n: 'Kovancılar Cumhuriyet Meydanı', a: 'monument', x: 10326, z: -1500 } },
  { re: /^Palu Cumhuriyet Meydanı$/, fn: ilceMeydani, w: 46, l: 36, extra: { n: 'Palu Cumhuriyet Meydanı', a: 'monument', x: 15154, z: -1238 } },
  { re: /^Alacakaya Cumhuriyet Meydanı$/, fn: ilceMeydani, w: 46, l: 36, extra: { n: 'Alacakaya Cumhuriyet Meydanı', a: 'monument', x: 10438, z: 4248 } },
  { re: /^Arıcak Cumhuriyet Meydanı$/, fn: ilceMeydani, w: 46, l: 36, extra: { n: 'Arıcak Cumhuriyet Meydanı', a: 'monument', x: 15727, z: 3737 } },
  { re: /^Karakoçan Cumhuriyet Meydanı$/, fn: ilceMeydani, w: 46, l: 36, extra: { n: 'Karakoçan Cumhuriyet Meydanı', a: 'monument', x: 13083, z: -6514 } },
  // --- Harput ---
  { re: /^Harput Kalesi$/, fn: harputKalesi },
  { re: /^Harput Ulu Camii$/, fn: harputUlu },
  { re: /Sara Hatun/, fn: (k) => harputMosque(k, { wall: '#cdc5af', min: 17, hipH: 2.2, arcade: 4 }) },
  { re: /^Meydan Camii$/, fn: (k) => harputMosque(k, { wall: '#bba98a', min: 17, dome: true, side: -1, arcade: 3 }) },
  { re: /^Ağa Camii$/, fn: (k) => harputMosque(k, { wall: '#c4b393', min: 13, wide: 1.1, arcade: 3 }) },
  { re: /^Arap Baba/, fn: (k) => turbe(k, { kind: 'oct', wall: '#b9a883' }) },
  { re: /^Meryem Ana/, fn: (k) => kilise(k, { wall: '#b87b5c' }) },
  { re: /Şefik Gül/, fn: (k) => harputEv(k, { plaster: '#e4d3ae' }) },
  { re: /Kahve fincan/i, fn: (k) => harputEv(k, { plaster: '#d7c196', cup: true }) },
  { re: /^Muzıkî Müzesi$/, fn: (k) => harputEv(k, { plaster: '#d9cba6', lyre: true }), extra: { n: 'Muzıkî Müzesi', a: 'house_old', x: 2525, z: -3219 } },
  { re: /^Üryan Baba Türbesi$/, fn: (k) => turbe(k, { kind: 'cyl', wall: '#bfae8b' }), extra: { n: 'Üryan Baba Türbesi', a: 'tomb', x: 2298, z: -2862 } },
  { re: /^Babamansur Türbesi$/, fn: (k) => turbe(k, { kind: 'cube', wall: '#b6a584' }), extra: { n: 'Babamansur Türbesi', a: 'tomb', x: 2451, z: -3523 } },
  { re: /^Ahi Musa Mescidi/, fn: (k) => turbe(k, { kind: 'oct', wall: '#c1b08c', mescit: true }), extra: { n: 'Ahi Musa Mescidi ve Türbesi', a: 'tomb', x: 2162, z: -3472 } },
  // --- city centre, civic ---
  { re: /Arkeoloji ve Etnografya/, fn: (k) => civic(k, { floors: 2, wall: '#ece3cf', roof: 'hip', band: '#b9a98a', w: [26, 36], l: [14, 20] }) },
  { re: /^Elazığ Valiliği$/, fn: valilik },
  { re: /^Elazığ Belediyesi$/, fn: (k) => civic(k, { floors: 6, wall: '#bcc8cf', glass: true, podium: true, roof: 'flat', band: '#2a5b92', w: [34, 50], l: [18, 26] }) },
  { re: /^Elazığ Garı$/, fn: station },
  { re: /^Elazığ Orduevi$/, fn: (k) => civic(k, { floors: 3, wall: '#c98a70', portico: 4, roof: 'flat', band: '#e6d3b4', w: [28, 40], l: [16, 22] }) },
  { re: /Atatürk Kültür Merkezi/, fn: (k) => civic(k, { floors: 4, wall: '#8f6e45', roof: 'flat', band: '#3b2d1f', w: [36, 52], l: [26, 38] }) },
  { re: /^Elazığ Kültür Parkı$/, fn: gateParkI },
  { re: /^Elazığ Lisesi$/, fn: schoolHistoric },
  { re: /^Elazığ Anadolu Lisesi$/, fn: (k) => schoolBlock(k, { wall: '#ecd9a3', band: '#b4382c', floors: 3 }) },
  { re: /^Rektörlük$/, fn: (k) => university(k, { floors: 3, glass: '#d9dde0' }), extra: { n: 'Rektörlük', a: 'university', x: -2068, z: -405 } },
  { re: /^Fırat Üniversitesi Hastanesi$/, fn: (k) => hospital(k, { wall: '#e4e2dc', towers: 2, cross: true }) },
  { re: /^Fethi Sekin Şehir Hastanesi$/, fn: (k) => hospital(k, { wall: '#f1f2f0', towers: 3, cross: false }) },
  { re: /^Fırat Teknokent$/, fn: (k) => glassCubes(k, true), extra: { n: 'Fırat Teknokent', a: 'office', x: -4315, z: -837 } },
  { re: /^Fırat Üniversitesi Spor Salonu$/, fn: sportHall, extra: { n: 'Fırat Üniversitesi Spor Salonu', a: 'sporthall', x: -2710, z: -892 } },
  { re: /^Teknoloji Fakültesi$/, fn: teknolojiFakultesi, extra: { n: 'Teknoloji Fakültesi', a: 'university', x: -2552, z: -741 } },
  { re: /^Eğitim Fakültesi A Blok$/, fn: (k) => university(k, { floors: 4, glass: '#d9d6cc' }) },
  { re: /Polis Merkezi/, fn: (k) => civic(k, { floors: 3, wall: '#e9ecee', band: '#1f4aa8', tower: 'steeple', w: [20, 34], l: [12, 20] }) },
  { re: /^Süryani Kadim Kilisesi$/, fn: (k) => kilise(k, { wall: '#cdbf9f', dome: true }) },
  { re: /^Ermeni Protestan Kilisesi$/, fn: (k) => kilise(k, { wall: '#a99a7c', ruin: true }), extra: { n: 'Ermeni Protestan Kilisesi', a: 'church', x: -97, z: -311 } },
  { re: /^Cumhuriyet Meydanı Atatürk Anıtı$/, fn: ataturkAniti, w: 24, l: 20, extra: { n: 'Cumhuriyet Meydanı Atatürk Anıtı', a: 'monument', x: -1004.7, z: -83 } },
  { re: /^Beyaz Çeşme$/, fn: beyazCesme, w: 12, l: 12, extra: { n: 'Beyaz Çeşme', a: 'monument', x: 297, z: -431 } },
  { re: /^50'ler Çarşısı$/, fn: carsi50, extra: { n: "50'ler Çarşısı", a: 'bazaar', x: -489, z: -35 } },
  { re: /DoubleTree/, fn: (k) => hotelTower(k, { floors: 12, wall: '#765a49', steps: true, accent: '#c9a45a', solid: true }) },
  { re: /^Akgün Elazığ$/, fn: (k) => hotelTower(k, { floors: 9, wall: '#cdb590', accent: '#2a2a2a' }) },
  // --- mosques ---
  { re: /^Elazığ Çarşı Camii$/, fn: (k) => MM(k, { wall: '#d7c8a4', dome: 'lead', minarets: 2, minH: 34, semis: true, stone: true }) },
  { re: /^Saray Camii$/, fn: (k) => MM(k, { wall: '#ead9b8', dome: 'copper', minarets: 1, minH: 28, sideDomes: true }) },
  { re: /Hasan Tahsinpaşa/, fn: (k) => MM(k, { wall: '#efe7d4', dome: 'green', minarets: 2, minH: 32, semis: true, stripe: '#2f7a5a' }) },
  { re: /^Kırklar Cami$/, fn: (k) => MM(k, { wall: '#c9b68e', dome: 'grey', minarets: 1, minH: 30, stone: true, portico: false }) },
  { re: /^Fetih Cami$/, fn: (k) => MM(k, { wall: '#f1ece0', dome: 'lead', minarets: 2, minH: 36, semis: true, sideDomes: true }) },
  { re: /^Doğukent Cami$/, fn: (k) => MM(k, { wall: '#e4d2ad', dome: 'copper', minarets: 2, minH: 38, semis: true, stripe: '#b18a4a' }) },
  { re: /^İmam Efendi Camii$/, fn: (k) => MM(k, { wall: '#d9c9a5', dome: 'lead', minarets: 1, minH: 26 }) },
  { re: /^Malabadi Cami$/, fn: (k) => MM(k, { wall: '#f0e6cd', dome: 'green', minarets: 1, minH: 29, sideDomes: true, stripe: '#d2b569' }) },
  { re: /^Kışla Camii$/, fn: (k) => MM(k, { wall: '#c2a97b', dome: 'grey', minarets: 1, minH: 27, stone: true }) },
  { re: /^İhsaniye Camii$/, fn: (k) => MM(k, { wall: '#e8dcc1', dome: 'copper', minarets: 2, minH: 30, semis: true }) },
  { re: /^Bölge Camisi$/, fn: (k) => MM(k, { wall: '#d3d0c4', dome: 'lead', minarets: 2, minH: 33, sideDomes: true, portico: false }) },
  { re: /^Tevfikiye Camisi$/, fn: (k) => MM(k, { wall: '#d8c395', dome: 'green', minarets: 1, minH: 25, stone: true }) },
  { re: /^Onurlar Camii$/, fn: (k) => MM(k, { wall: '#eee3c8', dome: 'grey', minarets: 2, minH: 31, semis: true, stripe: '#8a949b' }) },

  // --- batch 2: schools ---
  { re: /^mehmet zeki işköğretim okulu$/i, fn: (k) => schoolBlock(k, { wall: '#e9d29a', band: '#2f6b9a', floors: 3 }) },
  { re: /^Şehit Eyyüp Oğuz Fen Lisesi$/i, fn: (k) => schoolBlock(k, { wall: '#e4dccb', band: '#a8352d', floors: 4 }) },
  { re: /^Namık Kemal İlkokulu$/i, fn: (k) => schoolBlock(k, { wall: '#efd9a5', band: '#3a7d5a', floors: 2 }) },
  { re: /^Salim Hazardağlı İlkokulu$/i, fn: (k) => schoolBlock(k, { wall: '#f0e0b6', band: '#c9822b', floors: 3 }) },
  { re: /^100\. Yıl Mesleki/i, fn: (k) => schoolBlock(k, { wall: '#d9d6cc', band: '#1f4aa8', floors: 3 }) },
  { re: /^Gazi Anadolu Lisesi$/i, fn: (k) => schoolBlock(k, { wall: '#e7c9a0', band: '#7a2f2b', floors: 4 }) },
  { re: /^Mehmet Akif Ersoy İlkokulu$/i, fn: (k) => schoolBlock(k, { wall: '#ead7a8', band: '#2d5aa0', floors: 2 }) },
  { re: /^Harput İ\.Ö\.O\.$/i, fn: (k) => harputEv(k, { plaster: '#d8c9a2' }), extra: { n: 'Harput İ.Ö.O.', a: 'house_old', x: 2308, z: -3249 } },
  { re: /^75\. Yıl Anadolu Lisesi$/i, fn: (k) => schoolBlock(k, { wall: '#ebe0c2', band: '#b3392e', floors: 3 }), extra: { n: '75. Yıl Anadolu Lisesi', a: 'school', x: 3981, z: -1054 } },
  { re: /^İstiklal İlkokulu$/i, fn: (k) => schoolBlock(k, { wall: '#f1e2b4', band: '#4b7a9c', floors: 2 }), extra: { n: 'İstiklal İlkokulu', a: 'school', x: 1027, z: 807 } },
  { re: /^Gazi Teknik Lisesi/i, fn: (k) => schoolBlock(k, { wall: '#d7d2c4', band: '#2a5b92', floors: 3 }), extra: { n: 'Gazi Teknik Lisesi ve Endüstri Meslek Lisesi', a: 'school', x: -2376, z: 804 } },
  // --- hospitals, campus, health ---
  { re: /^Dr\. İkbal/i, fn: (k) => hospital(k, { wall: '#f0eee7', towers: 1 }) },
  { re: /^Medikalpak/i, fn: (k) => hospital(k, { wall: '#e3ecef', towers: 1, cross: true }) },
  { re: /^Anadolu Hastanesi$/i, fn: (k) => hospital(k, { wall: '#ecebe4', towers: 2 }) },
  { re: /^Ruh Hastalıkları Hastanesi$/i, fn: (k) => hospitalLow(k) },
  { re: /^Elazığ Fethi Sekin Şehir Hastanesi$/i, fn: (k) => hospital(k, { wall: '#e8ecee', towers: 3, cross: true }) },
  { re: /^Fırat Üniversitesi$/i, fn: firatGate },
  { re: /Kabaklı KYK/i, fn: (k) => university(k, { floors: 7, glass: '#d8d2c2' }), extra: { n: 'Ahmet Kabaklı KYK Öğrenci Yurdu', a: 'university', x: -4722, z: -1982 } },
  // --- civic ---
  { re: /^Çevre ve Şehircilik/i, fn: (k) => civic(k, { floors: 4, wall: '#e6e3da', band: '#2a5b92', roof: 'flat', w: [24, 36], l: [14, 20] }) },
  { re: /^Fırat Liman Başkanlığı$/i, fn: (k) => civic(k, { floors: 2, wall: '#dfe6e8', band: '#1f4aa8', roof: 'hip', w: [18, 28], l: [10, 16] }) },
  { re: /Devlet Tiyatrosu/i, fn: (k) => civic(k, { floors: 3, wall: '#e8d8c0', portico: 6, pediment: true, roof: 'hip', band: '#7a1f2b', w: [28, 40], l: [18, 26] }), extra: { n: 'Elazığ Devlet Tiyatrosu', a: 'culture', x: -2727, z: 465 } },
  { re: /Nurettin Ardıçoğlu/i, fn: (k) => civic(k, { floors: 3, wall: '#d6dadd', glass: true, roof: 'barrel', band: '#8a949b', w: [30, 44], l: [20, 30] }), extra: { n: 'Nurettin Ardıçoğlu Kültür Merkezi', a: 'culture', x: -2748, z: 493 } },
  { re: /^Cineworld$/i, fn: (k) => civic(k, { floors: 3, wall: '#cdd3d8', glass: true, band: '#b3392e', podium: true, w: [26, 38], l: [16, 24] }), extra: { n: 'Cineworld', a: 'culture', x: -4387, z: 945 } },
  { re: /İtfaiye Müdürlüğü/i, fn: (k) => civic(k, { floors: 2, wall: '#e6e1d6', band: '#c0262d', tower: 'steeple', roof: 'flat', w: [24, 36], l: [14, 20] }), extra: { n: 'Elazığ İtfaiye Müdürlüğü', a: 'police', x: 1045, z: -315 } },
  { re: /^Ticaret Borsası$/i, fn: (k) => civic(k, { floors: 4, wall: '#e4dccb', portico: 4, band: '#2a5b92', w: [22, 32], l: [14, 20] }), extra: { n: 'Ticaret Borsası', a: 'gov', x: -73, z: 284 } },
  { re: /Askerlik Şubesi/i, fn: (k) => kisla(k, { wall: '#e7dcbf', floors: 2, flagH: 12 }), extra: { n: 'Elazığ Askerlik Şubesi', a: 'gov', x: 647, z: 142 } },
  { re: /Salih Omurtak/i, fn: (k) => kisla(k, { wall: '#d9cfae', floors: 3, flagH: 18 }), extra: { n: '8. Kolordu Komutanlığı - Salih Omurtak Kışlası', a: 'gov', x: 1261, z: -1170 }, w: 50, l: 30 },
  { re: /54\. Bakım Merkezi/i, fn: (k) => kisla(k, { wall: '#cfc7b0', floors: 2, flagH: 14 }), extra: { n: '54. Bakım Merkezi Komutanlığı', a: 'gov', x: 825, z: -512 }, w: 46, l: 28 },
  { re: /Subay Lojmanları/i, fn: (k) => helperBlocks(k, 5, '#e4d5ae', '#a03a2c'), extra: { n: 'Elazığ Subay Lojmanları', a: 'office', x: 406, z: -57 }, w: 36, l: 16 },
  { re: /Bayındırlık Lojmanı/i, fn: (k) => helperBlocks(k, 4, '#dcd3bd', '#2a5b92'), extra: { n: 'Bayındırlık Lojmanı', a: 'office', x: -2883, z: 495 }, w: 34, l: 16 },
  // --- city: private ---
  { re: /^City Blue Pansiyon$/i, fn: (k) => hotelTower(k, { floors: 5, wall: '#c9d3d6', accent: '#1f6a9a' }) },
  { re: /^Uygur İş Merkezi$/i, fn: (k) => hotelTower(k, { floors: 8, wall: '#cfc6b2', steps: true, accent: '#6a3b2a' }), extra: { n: 'Uygur İş Merkezi', a: 'office', x: -4281, z: 1057 }, w: 26, l: 20 },
  { re: /^Karabulut Plaza$/i, fn: glassCubes, extra: { n: 'Karabulut Plaza', a: 'office', x: -4182, z: 720 }, w: 28, l: 22 },
  { re: /^Hazar Düğün Sarayı$/i, fn: (k) => civic(k, { floors: 3, wall: '#f0e6cf', portico: 6, roof: 'hip', tower: 'dome', band: '#c9b38a', w: [34, 50], l: [22, 30] }), extra: { n: 'Hazar Düğün Sarayı', a: 'office', x: 900, z: 788 }, w: 40, l: 26 },
  { re: /TRT Harput Verici/i, fn: radioMast, extra: { n: 'TRT Harput Verici İstasyonu', a: 'monument', x: 1972, z: -2789 }, w: 18, l: 18 },
  { re: /Asri Mezarlığı/i, fn: cemeteryGate, extra: { n: 'Elazığ Asri Mezarlığı', a: 'monument', x: 3528, z: 2420 }, w: 24, l: 20 },
  { re: /Zafran Mesire/i, fn: mesire, extra: { n: 'Zafran Mesire Yeri', a: 'monument', x: -2765, z: -234 }, w: 30, l: 26 },
  // --- mosques, batch 2 ---
  { re: /^Ahmet bey camii$/i, fn: (k) => harputMosque(k, { wall: '#bfae8d', min: 14, wide: 1.05 }) },
  { re: /^Alacalı Camii$/i, fn: (k) => harputMosque(k, { wall: '#c6b695', min: 13, hipH: 2.8, arcade: 3 }), extra: { n: 'Alacalı Camii', a: 'mosque_old', x: 2173, z: -3079 } },
  { re: /Esediye Camii/i, fn: (k) => harputMosque(k, { wall: '#b8a888', min: 15, dome: true, side: 1, arcade: 4 }), extra: { n: 'Harput Esediye Camii', a: 'mosque_old', x: 2458, z: -3373 } },
  { re: /^İzzet Paşa Camii$/i, fn: (k) => MM(k, { wall: '#e0cfa8', dome: 'lead', minarets: 1, minH: 27, stone: true }), extra: { n: 'İzzet Paşa Camii', a: 'mosque_big', x: -134, z: -54 } },
  { re: /^Sürsürü Mahallesi Yeşil Camii$/i, fn: (k) => MM(k, { wall: '#ece4cf', dome: 'green', minarets: 2, minH: 31, semis: true, stripe: '#2f7a5a' }) },
  { re: /^H\. Müyesser Emin Canpolat/i, fn: (k) => MM(k, { wall: '#e6d8b6', dome: 'copper', minarets: 1, minH: 26, sideDomes: true }) },
  { re: /^Hacı Feti Camii$/i, fn: (k) => MM(k, { wall: '#d9c9a2', dome: 'grey', minarets: 2, minH: 30, semis: true }) },
  { re: /^Hacı Mustafa Şahin Camii$/i, fn: (k) => MM(k, { wall: '#efe3c6', dome: 'lead', minarets: 1, minH: 28 }) },
  { re: /^Çimento Fab\. Camii$/i, fn: (k) => MM(k, { wall: '#cfcabc', dome: 'grey', minarets: 1, minH: 24, portico: false }) },
  { re: /^Hacı Sabri Camii$/i, fn: (k) => MM(k, { wall: '#e9dcbd', dome: 'green', minarets: 1, minH: 27, stripe: '#d2b569' }) },
  { re: /^İmam-ı Azam Camii$/i, fn: (k) => MM(k, { wall: '#f0e8d5', dome: 'copper', minarets: 2, minH: 33, semis: true, sideDomes: true }) },
  { re: /^Hacı Osman Camii$/i, fn: (k) => MM(k, { wall: '#d6c49b', dome: 'lead', minarets: 1, minH: 26, stone: true }) },
  { re: /^Karşıyaka Camii$/i, fn: (k) => MM(k, { wall: '#e3d3ae', dome: 'grey', minarets: 2, minH: 32, semis: true, stripe: '#8a949b' }) },
  // --- apartment blocks modelled by hand from street photos ---
  // footprint and street name come from corrections.ts
  { re: /^Kaya Apartmanı$/, fn: huzurlu7, extra: { n: 'Kaya Apartmanı', a: 'apartment', x: -4034.9, z: 741.8 } },
  // --- fun ---
  { re: /^Lunapark Dönme Dolap$/, fn: ferris, w: 22, l: 16, extra: { n: 'Lunapark Dönme Dolap', a: 'monument', x: 487, z: -590 } },
]

export const SIGNATURES = SIGS
export function sigFor(name: string): SigDef | undefined {
  return SIGS.find((s) => s.re.test(name))
}
export const EXTRA_LANDMARKS = SIGS.filter((s) => s.extra).map((s) => ({ ...s.extra!, w: s.w, l: s.l }))
