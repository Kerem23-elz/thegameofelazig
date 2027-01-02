// Apartment blocks of Elazığ modelled by hand, part by part, from street photos.
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { surface } from '../graphics/surfaces'
import { cardFoliage } from './props'
import { signMaterial } from './signage'
import { Collector, nightMats, plain, type Ctx } from './landmarkmodels'

import { ENTRY } from './block'

const TILE = 1.6 // metres covered by one surface texture

/** box with uvs in metres, base at y, open towards nothing: all six faces */
export function block(c: Collector, m: THREE.Material, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, at?: THREE.Matrix4) {
  const w = x1 - x0,
    h = y1 - y0,
    d = z1 - z0
  const g = new THREE.BoxGeometry(w, h, d)
  const uv = g.attributes.uv,
    n = g.attributes.normal
  for (let i = 0; i < uv.count; i++) {
    const nx = Math.abs(n.getX(i)),
      ny = Math.abs(n.getY(i))
    uv.setXY(i, (uv.getX(i) * (nx > 0.5 ? d : w)) / TILE, (uv.getY(i) * (ny > 0.5 ? d : h)) / TILE)
  }
  g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2)
  c.add(g, m, at ?? new THREE.Matrix4())
}

type Look = { day: THREE.MeshStandardMaterial; lit: THREE.MeshStandardMaterial }
let looks: Look[] | null = null
/** window panes: a curtained room behind reflecting glass, four different households */
function panes(): Look[] {
  if (looks) return looks
  const S = 256
  return (looks = [0, 1, 2, 3].map((k) => {
    const c = document.createElement('canvas')
    c.width = c.height = S
    const x = c.getContext('2d')!
    x.fillStyle = '#1b2026'
    x.fillRect(0, 0, S, S)
    const net = ['#c9ccca', '#d8d2c2', '#b9c2c8', '#cfc6b8'][k]
    const from = [0.08, 0, 0.3, 0][k],
      to = [0.92, 0.55, 1, 1][k]
    // net curtain in pleats
    for (let i = Math.floor(from * S); i < to * S; i++) {
      const s = 0.72 + 0.2 * Math.sin(i * 0.42 + Math.sin(i * 0.07) * 3) + 0.08 * Math.sin(i * 1.3)
      x.globalAlpha = k === 3 ? 0.55 : 0.85
      x.fillStyle = net
      x.fillRect(i, 12, 1, S - 12)
      x.globalAlpha = 1 - s
      x.fillStyle = '#20262c'
      x.fillRect(i, 12, 1, S - 12)
    }
    x.globalAlpha = 1
    x.fillStyle = '#5b3a28'
    x.fillRect(0, 0, S, 12)
    if (k === 1 || k === 2) {
      // drawn-back drape
      const a = k === 1 ? 0 : S * 0.86
      for (let i = 0; i < S * 0.14; i++) {
        x.fillStyle = `hsl(${k === 1 ? 18 : 210} 24% ${32 + 14 * Math.sin(i * 0.8)}%)`
        x.fillRect(a + i, 12, 1, S - 12)
      }
    }
    const map = new THREE.CanvasTexture(c)
    map.colorSpace = THREE.SRGBColorSpace
    map.anisotropy = 4
    const day = new THREE.MeshStandardMaterial({ map, roughness: 0.07, metalness: 0.25 })
    const lit = day.clone()
    lit.emissive.set('#ffc27a')
    lit.emissiveMap = map
    lit.emissiveIntensity = 0
    for (const m of [day, lit]) m.userData.noOv = true
    nightMats.push(lit)
    return { day, lit }
  }))
}

/** a wall slab with window holes, facing +z at z = 0; x from 0 to w */
function wall(c: Collector, m: THREE.Material, w: number, y0: number, y1: number, holes: [number, number, number, number][], at: THREE.Matrix4) {
  const s = new THREE.Shape()
  s.moveTo(0, y0)
  s.lineTo(w, y0)
  s.lineTo(w, y1)
  s.lineTo(0, y1)
  s.closePath()
  for (const [a, b, d, e] of holes) {
    const p = new THREE.Path()
    p.moveTo(a, d)
    p.lineTo(a, e)
    p.lineTo(b, e)
    p.lineTo(b, d)
    p.closePath()
    s.holes.push(p)
  }
  const g = new THREE.ShapeGeometry(s)
  const uv = g.attributes.uv
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / TILE, uv.getY(i) / TILE)
  c.add(g, m, at)
}

/** hip roof with a ridge along x and tiles laid down the slope */
function hipRoof(c: Collector, m: THREE.Material, W: number, L: number, y: number, h: number) {
  const a = W / 2,
    b = L / 2,
    r = Math.max(0.1, a - b)
  const s = Math.hypot(b, h)
  const P: number[] = [],
    U: number[] = []
  const tri = (...v: [number, number, number, number, number][]) => v.forEach((q) => (P.push(q[0], q[1], q[2]), U.push(q[3] / 2.4, q[4] / 2.4)))
  for (const k of [1, -1]) {
    tri([-a * k, y, b * k, -a, 0], [a * k, y, b * k, a, 0], [r * k, y + h, 0, r, s])
    tri([-a * k, y, b * k, -a, 0], [r * k, y + h, 0, r, s], [-r * k, y + h, 0, -r, s])
    tri([a * k, y, b * k, -b, 0], [a * k, y, -b * k, b, 0], [r * k, y + h, 0, 0, s])
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2))
  g.computeVertexNormals()
  c.add(g, m, new THREE.Matrix4())
}

/** the open window on the second floor (the ground floor not counted), left of the entrance as one faces it, where Suna babaanne and Mehmet dede wait for their grandchild */
export const KIN = { f: 1, x: -3.6, w: 2.55, floor: 1.55 + 1 * 3.0 }

/**
 * Kaya Apartmanı (Huzurlu Sokak No: 7), the player's home. Eight storeys over a terracotta basement; off-white plaster, brown timber windows in terracotta
 * reveals, stepped corner blocks, and a half-round glass stair tower with an arched head under a wide terracotta eave.
 * The street front follows the photo window by window. Sides, back and roof are not in the photo: they continue its rhythm.
 */
export function huzurlu7(k: Ctx) {
  const { c, rnd } = k
  const W = 27,
    L = Math.max(12, Math.min(16, k.L))
  const F = L / 2
  const BASE = 1.55,
    FL = 3.0,
    N = 8,
    TOP = BASE + N * FL + 0.35
  const plaster = surface('plaster', '#d3cfc6'),
    terra = surface('plaster', '#c07448'),
    terraDeep = surface('plaster', '#a9532f'),
    quoin = surface('plaster', '#cf9464'),
    timber = surface('wood', '#6e4128'),
    sillM = surface('plaster', '#d9d4c8', 0.4),
    iron = plain('#1c1d1f', 0.5, 0.7),
    steel = plain('#a7abad', 0.45, 0.6),
    white = plain('#e6e7e4', 0.6)
  const looksP = panes()

  // ---- one window of each kind, built once and placed 190 times
  const SILL = 0.95,
    WH = 1.5,
    DEEP = 0.24
  const make = (w: number, wide: boolean) => {
    const q = new Collector()
    const h = WH,
      a = -w / 2,
      b = w / 2
    // terracotta reveal
    block(q, terraDeep, a - 0.005, a + 0.02, 0, h, -DEEP, 0.012)
    block(q, terraDeep, b - 0.02, b + 0.005, 0, h, -DEEP, 0.012)
    block(q, terraDeep, a, b, h - 0.02, h + 0.005, -DEEP, 0.012)
    block(q, terraDeep, a, b, -0.005, 0.02, -DEEP, 0)
    // projecting sill with a drip edge
    block(q, sillM, a - 0.12, b + 0.12, -0.075, 0, -0.02, 0.13)
    block(q, sillM, a - 0.12, b + 0.12, -0.1, -0.075, 0.09, 0.13)
    // timber: outer frame, posts, transoms
    const f = 0.075,
      z0 = -DEEP,
      z1 = -DEEP + 0.085
    block(q, timber, a + 0.02, a + 0.02 + f, 0.02, h - 0.02, z0, z1)
    block(q, timber, b - 0.02 - f, b - 0.02, 0.02, h - 0.02, z0, z1)
    block(q, timber, a, b, h - 0.02 - f, h - 0.02, z0, z1)
    block(q, timber, a, b, 0.02, 0.02 + f, z0, z1)
    const side = w * 0.235
    const posts = wide ? [a + side, b - side] : []
    for (const x of posts) block(q, timber, x - 0.045, x + 0.045, 0.02, h - 0.02, z0, z1 + 0.01)
    const transom = (x0: number, x1: number, y: number) => block(q, timber, x0, x1, y - 0.035, y + 0.035, z0, z1)
    if (wide) {
      transom(a + 0.05, a + side, h * 0.62)
      transom(b - side, b - 0.05, h * 0.62)
      // opening sash on the left with its handle
      block(q, timber, a + side - 0.1, a + side - 0.045, 0.09, h * 0.62, z1 - 0.01, z1 + 0.025)
      block(q, steel, a + side - 0.09, a + side - 0.06, h * 0.3, h * 0.3 + 0.13, z1 + 0.02, z1 + 0.05)
    } else {
      transom(a + 0.05, b - 0.05, h * 0.64)
      block(q, steel, b - 0.13, b - 0.1, h * 0.32, h * 0.32 + 0.13, z1, z1 + 0.04)
    }
    const parts = [...q.buckets].map(([m, l]) => [m, mergeGeometries(l)!] as const)
    const pane = new THREE.PlaneGeometry(w - 0.1, h - 0.1).translate(0, h / 2, -DEEP + 0.03)
    return { parts, pane, w }
  }
  const S = make(0.92, false),
    B = make(2.55, true)
  // the same opening with both sashes swung into the room
  const open = (() => {
    const q = new Collector()
    const a = -KIN.w / 2,
      b = KIN.w / 2
    const reveal: [number, number, number, number][] = [[a - 0.005, a + 0.02, 0, WH], [b - 0.02, b + 0.005, 0, WH], [a, b, WH - 0.02, WH + 0.005], [a, b, -0.005, 0.02]]
    for (const [x0, x1, y0, y1] of reveal) block(q, terraDeep, x0, x1, y0, y1, -DEEP, 0.012)
    block(q, sillM, a - 0.12, b + 0.12, -0.075, 0, -0.02, 0.13)
    block(q, sillM, a - 0.12, b + 0.12, -0.1, -0.075, 0.09, 0.13)
    const frame: [number, number, number, number][] = [[a + 0.02, a + 0.09, 0.02, WH - 0.02], [b - 0.09, b - 0.02, 0.02, WH - 0.02], [a, b, WH - 0.09, WH - 0.02], [a, b, 0.0, 0.05]]
    for (const [x0, x1, y0, y1] of frame) block(q, timber, x0, x1, y0, y1, -DEEP, -DEEP + 0.085)
    const glassy = new THREE.MeshStandardMaterial({ color: '#b9cbd6', roughness: 0.05, metalness: 0.3, transparent: true, opacity: 0.28, side: THREE.DoubleSide, forceSinglePass: true, depthWrite: false })
    for (const s of [-1, 1]) {
      const m = new THREE.Matrix4().makeRotationY(-s * 1.35).setPosition(s * (KIN.w / 2 - 0.09), 0, -DEEP)
      const L0 = s > 0 ? -0.62 : 0
      for (const [x0, x1, y0, y1] of [[0, 0.06, 0.07, WH - 0.1], [0.56, 0.62, 0.07, WH - 0.1], [0, 0.62, 0.07, 0.13], [0, 0.62, WH - 0.16, WH - 0.1]] as const) block(q, timber, L0 + x0, L0 + x1, y0, y1, -0.045, 0, m)
      q.add(new THREE.PlaneGeometry(0.5, WH - 0.28).translate(L0 + 0.31, WH / 2, -0.02), glassy, m)
    }
    return q
  })()
  type Win = ReturnType<typeof make>
  const put = (win: Win, x: number, y: number, at: THREE.Matrix4) => {
    const m = at.clone().multiply(new THREE.Matrix4().makeTranslation(x, y, 0))
    for (const [mat, g] of win.parts) c.add(g, mat, m)
    const l = looksP[Math.floor(rnd() * looksP.length)]
    c.add(win.pane, rnd() < 0.42 ? l.lit : l.day, m)
  }

  // ---- the four walls. Front columns measured from the photo, mirrored about the stair tower
  const half: [Win, number][] = [
    [S, 1.55],
    [B, 4.05],
    [S, 6.55],
    [B, 9.9],
  ]
  const front: [Win, number][] = [...half, ...half.map(([w, x]) => [w, W - x] as [Win, number])]
  const sideCols: [Win, number][] = [
    [S, L * 0.13],
    [B, L * 0.36],
    [B, L * 0.66],
    [S, L * 0.88],
  ]
  const at = (x: number, z: number, ry: number) => new THREE.Matrix4().makeRotationY(ry).setPosition(x, 0, z)
  const FRONT = at(-W / 2, F, 0)
  const faces: [THREE.Matrix4, number, [Win, number][]][] = [
    [FRONT, W, front],
    [at(W / 2, -F, Math.PI), W, front],
    [at(W / 2, F, Math.PI / 2), L, sideCols],
    [at(-W / 2, -F, -Math.PI / 2), L, sideCols],
  ]
  for (const [m, w, cols] of faces) {
    const holes: [number, number, number, number][] = []
    for (let f = 0; f < N; f++)
      for (const [win, x] of cols) {
        const y = BASE + f * FL + SILL
        holes.push([x - win.w / 2, x + win.w / 2, y, y + WH])
        if (m === FRONT && f === KIN.f && Math.abs(x - W / 2 - KIN.x) < 0.1) {
          for (const [mat, l] of open.buckets) for (const g of l) c.add(g, mat, m.clone().multiply(new THREE.Matrix4().makeTranslation(x, y, 0)))
        } else put(win, x, y, m)
      }
    if (m === FRONT) {
      // open behind the glass tower: the stairwell of block.ts starts there
      const a = W / 2 - 1.45,
        b2 = W / 2 + 1.45
      wall(c, plaster, a, BASE, TOP, holes.filter((h) => h[1] < a), m)
      wall(c, plaster, W - b2, BASE, TOP, holes.filter((h) => h[0] > b2).map(([p, q, r, s]): [number, number, number, number] => [p - b2, q - b2, r, s]), m.clone().multiply(new THREE.Matrix4().makeTranslation(b2, 0, 0)))
      wall(c, plaster, b2 - a, BASE + N * FL - 1.35, TOP, [], m.clone().multiply(new THREE.Matrix4().makeTranslation(a, 0, 0)))
    } else wall(c, plaster, w, BASE, TOP, holes, m)
  }
  // rooms behind the panes stay dark
  {
    const dark = plain('#101214', 1)
    const x0 = KIN.x - 2,
      x1 = KIN.x + 2,
      y0 = KIN.floor,
      y1 = y0 + 2.75,
      zf = F - 0.26,
      zb = F - 3.4
    block(c, dark, -W / 2 + 0.4, -4.35, BASE, TOP, -F + 0.4, zb - 0.1)
    block(c, dark, 4.35, W / 2 - 0.4, BASE, TOP, -F + 0.4, zb - 0.1)
    block(c, dark, -4.35, 4.35, BASE, TOP, -F + 0.4, F - 8.75)
    block(c, dark, -4.35, 4.35, BASE + N * FL, TOP, F - 8.75, F)
    block(c, dark, -W / 2 + 0.4, x0 - 0.1, BASE, TOP, zb - 0.1, F - 0.4)
    block(c, dark, 1.56, W / 2 - 0.4, BASE, TOP, zb - 0.1, F - 0.4)
    block(c, dark, x0 - 0.1, x1 + 0.1, BASE, y0 - 0.1, zb - 0.1, F - 0.4)
    block(c, dark, x0 - 0.1, x1 + 0.1, y1 + 0.1, TOP, zb - 0.1, F - 0.4)
    // the living room of the grandparents: warm walls, a lamp, lace curtains, pictures and flowers on the sill
    // one material for all of it: every colour is a texel of a small palette
    const HEX = ['#d8c39a', '#7c2f2a', '#5d7f8f', '#6f8a58', '#8a5a4a', '#f3efe6', '#b98d3c', '#fff1cf', '#c8283a', '#4d7a3a', '#a9532f']
    const cv = document.createElement('canvas')
    cv.width = HEX.length
    cv.height = 1
    const px2 = cv.getContext('2d')!
    HEX.forEach((h, i) => {
      px2.fillStyle = h
      px2.fillRect(i, 0, 1, 1)
    })
    const pal = new THREE.CanvasTexture(cv)
    pal.colorSpace = THREE.SRGBColorSpace
    pal.magFilter = pal.minFilter = THREE.NearestFilter
    pal.generateMipmaps = false
    const roomM = new THREE.MeshStandardMaterial({ map: pal, emissiveMap: pal, emissive: '#8a8a8a', emissiveIntensity: 0, roughness: 0.9 })
    roomM.userData.noOv = true
    nightMats.push(roomM)
    const bits: THREE.BufferGeometry[] = []
    const add = (g: THREE.BufferGeometry, hex: string, x = 0, y = 0, z = 0) => {
      const uv = g.attributes.uv
      for (let i = 0; i < uv.count; i++) uv.setXY(i, (HEX.indexOf(hex) + 0.5) / HEX.length, 0.5)
      bits.push(g.translate(x, y, z))
    }
    const slab = (hex: string, a0: number, a1: number, b0: number, b1: number, c0: number, c1: number) => add(new THREE.BoxGeometry(a1 - a0, b1 - b0, c1 - c0), hex, (a0 + a1) / 2, (b0 + b1) / 2, (c0 + c1) / 2)
    const paper = '#d8c39a'
    slab(paper, x0, x1, y0, y1, zb - 0.1, zb)
    slab(paper, x0 - 0.1, x0, y0, y1, zb, zf)
    slab(paper, x1, x1 + 0.1, y0, y1, zb, zf)
    // seen from the street the ceiling is all there is of the room: it keeps some light by day as well
    const ceiling = new THREE.MeshStandardMaterial({ color: '#efe8da', roughness: 0.95, emissive: '#cbb893', emissiveIntensity: 0.42 })
    ceiling.userData.noOv = true
    block(c, ceiling, x0, x1, y1, y1 + 0.1, zb, zf)
    slab('#7c2f2a', x0, x1, y0 - 0.1, y0, zb, zf)
    const gold = '#b98d3c'
    for (const [px, pw, hex] of [[-1.05, 0.62, '#5d7f8f'], [0.15, 0.9, '#6f8a58'], [1.2, 0.5, '#8a5a4a']] as const) {
      slab(gold, KIN.x + px - pw / 2 - 0.04, KIN.x + px + pw / 2 + 0.04, y0 + 1.75, y0 + 2.35, zb, zb + 0.03)
      slab(hex, KIN.x + px - pw / 2, KIN.x + px + pw / 2, y0 + 1.79, y0 + 2.31, zb + 0.03, zb + 0.035)
    }
    add(new THREE.CylinderGeometry(0.12, 0.26, 0.2, 18, 1, true), '#fff1cf', KIN.x, y1 - 0.42, F - 1.8)
    slab(gold, KIN.x - 0.01, KIN.x + 0.01, y1 - 0.34, y1, F - 1.81, F - 1.79)
    // curtains drawn to both sides
    for (const s of [-1, 1])
      for (let i = 0; i < 6; i++) add(new THREE.CylinderGeometry(0.035, 0.045, 1.75, 8), '#f3efe6', KIN.x + s * (1.36 - i * 0.055), y0 + 1.6, F - 0.95 - (i % 2) * 0.035)
    // geraniums, one pot in each corner of the sill
    for (const s of [-1, 1]) {
      const px = KIN.x + s * 1.12,
        py = y0 + SILL
      add(new THREE.CylinderGeometry(0.075, 0.055, 0.12, 12), '#a9532f', px, py + 0.06, F + 0.03)
      for (let i = 0; i < 9; i++) {
        const a = i * 2.4,
          r = 0.03 + (i % 3) * 0.028
        add(new THREE.SphereGeometry(i % 2 ? 0.035 : 0.045, 7, 5), i % 2 ? '#c8283a' : '#4d7a3a', px + Math.cos(a) * r, py + 0.16 + (i % 2) * 0.05 + (i % 3) * 0.015, F + 0.03 + Math.sin(a) * r)
      }
    }
    c.add(mergeGeometries(bits)!, roomM, new THREE.Matrix4())
  }

  // ---- basement: terracotta plaster, string course, left door, right grille of the depot
  // (a way in is left open for the front door)
  for (const [x0, x1, z0, z1] of [[-W / 2, W / 2, -F, F - 2.55], [-W / 2, -1.5, F - 2.55, F], [1.5, W / 2, F - 2.55, F]]) {
    const o = (v: number, e: number, q: number) => (Math.abs(Math.abs(v) - q) < 0.01 ? v + Math.sign(v) * e : v)
    block(c, terra, o(x0, 0.02, W / 2), o(x1, 0.02, W / 2), -0.6, BASE - 0.1, o(z0, 0.02, F), o(z1, 0.02, F))
    block(c, quoin, o(x0, 0.1, W / 2), o(x1, 0.1, W / 2), BASE - 0.12, BASE - (z1 < F ? 0.05 : -0.02), o(z0, 0.1, F), o(z1, 0.1, F))
  }
  block(c, terra, -1.5, 1.5, -0.6, ENTRY - 0.1, F - 2.55, F + 0.02)
  block(c, plain('#15171a', 0.3, 0.2), -10.6, -9.0, 0.12, 1.32, F + 0.02, F + 0.05)
  for (const x of [-10.64, -9.84, -9.04]) block(c, timber, x, x + 0.08, 0.1, 1.36, F + 0.02, F + 0.09)
  block(c, timber, -10.64, -8.96, 1.32, 1.4, F + 0.02, F + 0.09)
  block(c, plain('#0c0d0f', 0.9), 5.9, 12.3, 0.15, 1.3, F + 0.02, F + 0.04)
  for (let x = 5.9; x <= 12.31; x += 0.16) block(c, iron, x, x + 0.025, 0.1, 1.36, F + 0.05, F + 0.08)
  for (const y of [0.1, 0.72, 1.33]) block(c, iron, 5.85, 12.35, y, y + 0.04, F + 0.045, F + 0.09)

  // ---- stepped corner blocks, wrapped around every corner and beside the tower
  const H = 0.42
  for (let y = BASE + 0.02, i = 0; y + H <= TOP; y += H, i++) {
    const q = i % 2 ? 0.34 : 0.62
    const e = y + H - 0.03
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) {
        const x0 = (W / 2) * sx,
          z0 = F * sz
        block(c, quoin, Math.min(x0 - q * sx, x0 + 0.05 * sx), Math.max(x0 - q * sx, x0 + 0.05 * sx), y, e, Math.min(z0, z0 + 0.05 * sz), Math.max(z0, z0 + 0.05 * sz))
        block(c, quoin, Math.min(x0, x0 + 0.05 * sx), Math.max(x0, x0 + 0.05 * sx), y, e, Math.min(z0 - q * sz, z0), Math.max(z0 - q * sz, z0))
      }
    if (e < TOP - 0.7) for (const sx of [-1, 1]) block(c, quoin, Math.min(1.5 * sx, (1.72 + q * 0.7) * sx), Math.max(1.5 * sx, (1.72 + q * 0.7) * sx), y, e, F, F + 0.07)
  }

  // ---- half-round glass stair tower
  const R = 1.5,
    SEG = 6,
    T0 = 3.35,
    T1 = BASE + N * FL - 1.35
  const glass = new THREE.MeshStandardMaterial({ color: '#7f9cb4', roughness: 0.06, metalness: 0.85 })
  glass.userData.noOv = true
  const glow = new THREE.MeshStandardMaterial({ color: '#7f9cb4', roughness: 0.08, metalness: 0.7, emissive: '#ffd9a0', emissiveIntensity: 0 })
  glow.userData.noOv = true
  nightMats.push(glow)
  const alu = plain('#3a3f43', 0.4, 0.6)
  const ang = (i: number) => -Math.PI / 2 + (i / SEG) * Math.PI
  const ROW = 1.0
  const rows = Math.round((T1 - T0) / ROW)
  const chord = 2 * R * Math.sin(Math.PI / SEG / 2),
    apo = R * Math.cos(Math.PI / SEG / 2)
  for (let i = 0; i < SEG; i++) {
    const a = (ang(i) + ang(i + 1)) / 2
    const m = at(Math.sin(a) * apo, F + Math.cos(a) * apo, a)
    for (let r = 0; r < rows; r++) {
      const y = T0 + r * ROW
      // every pane sits a hair out of plane, so the sky breaks up in them as in the photo
      const tilt = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler((rnd() - 0.5) * 0.025, (rnd() - 0.5) * 0.03, 0)).setPosition(0, y + ROW / 2, 0)
      c.add(new THREE.PlaneGeometry(chord, ROW), r % 3 === 1 ? glow : glass, m.clone().multiply(tilt))
      block(c, alu, -chord / 2, chord / 2, y - 0.03, y + 0.03, -0.02, 0.05, m)
    }
    block(c, alu, -chord / 2, chord / 2, T1 - 0.04, T1 + 0.04, -0.02, 0.06, m)
  }
  for (let i = 0; i <= SEG; i++) block(c, alu, -0.035, 0.035, T0, T1, -0.03, 0.05, at(Math.sin(ang(i)) * R, F + Math.cos(ang(i)) * R, ang(i)))
  // arched head: a quarter dome of glass with its ribs
  c.add(new THREE.SphereGeometry(R, SEG, 4, 0, Math.PI, 0, Math.PI / 2), glass, at(0, F, 0).multiply(new THREE.Matrix4().makeTranslation(0, T1, 0)))
  for (let i = 0; i <= SEG; i++) c.add(new THREE.TorusGeometry(R + 0.01, 0.03, 5, 10, Math.PI / 2), alu, new THREE.Matrix4().makeRotationY((i / SEG) * -Math.PI).setPosition(0, T1, F))
  for (const q of [0.5, 0.85]) c.add(new THREE.TorusGeometry(R * Math.cos(q) + 0.01, 0.025, 5, 16, Math.PI).rotateX(Math.PI / 2), alu, new THREE.Matrix4().makeTranslation(0, T1 + R * Math.sin(q), F))
  // terracotta arch around the head, dark stairwell behind the glass, slab and underside
  {
    const s = new THREE.Shape()
    s.absarc(0, 0, R + 0.42, 0, Math.PI, false)
    s.lineTo(-R, 0)
    s.absarc(0, 0, R, Math.PI, 0, true)
    s.closePath()
    c.add(new THREE.ExtrudeGeometry(s, { depth: 0.08, bevelEnabled: false, curveSegments: 20 }).scale(1, 0.9, 1), quoin, new THREE.Matrix4().makeTranslation(0, T1, F))
  }
  c.add(new THREE.CylinderGeometry(R + 0.12, R + 0.12, 0.28, 24, 1, false, -Math.PI / 2, Math.PI), quoin, new THREE.Matrix4().makeTranslation(0, T0 - 0.14, F))
  // small lit sign on the tower
  block(c, plain('#f4f4f0', 0.4), -0.1, 0.62, 5.1, 5.42, F + R + 0.02, F + R + 0.1)

  // ---- entrance: landing, marble steps down to the right, iron door, railings, gate
  const marble = surface('paving', '#c9c6be', 0.4)
  const Z = F + 2.1
  block(c, marble, -1.9, 1.7, -0.6, ENTRY, F, Z)
  for (let i = 0; i < 5; i++) block(c, marble, 1.7 + i * 0.31, 1.7 + (i + 1) * 0.31 + 0.03, -0.6, ENTRY - (i + 1) * (ENTRY / 6), F + 0.25, Z)
  // jambs and lintel; the leaves hang in block.ts
  for (const q of [-1, 1]) block(c, terra, Math.min(q * 0.97, q * 1.62), Math.max(q * 0.97, q * 1.62), ENTRY, T0 - 0.28, F - 0.1, F + 0.03)
  block(c, terra, -1.62, 1.62, ENTRY + 2.08, T0 - 0.28, F - 0.1, F + 0.035)
  // name plate over the door
  c.add(new THREE.PlaneGeometry(2.1, 0.42), signMaterial('Kaya Apartmanı', 'home'), new THREE.Matrix4().makeTranslation(0, BASE + 1.83, F + 0.05))
  const rail = (x0: number, y0: number, x1: number, y1: number, z: number) => {
    const n = Math.max(1, Math.round((x1 - x0) / 0.14))
    for (let i = 0; i <= n; i++) {
      const x = x0 + ((x1 - x0) * i) / n,
        y = y0 + ((y1 - y0) * i) / n
      block(c, iron, x - 0.011, x + 0.011, y, y + 0.92, z - 0.011, z + 0.011)
    }
    const l = Math.hypot(x1 - x0, y1 - y0)
    for (const h of [0.12, 0.92]) c.add(new THREE.BoxGeometry(l, 0.045, 0.045), iron, new THREE.Matrix4().makeRotationZ(Math.atan2(y1 - y0, x1 - x0)).setPosition((x0 + x1) / 2, (y0 + y1) / 2 + h, z))
  }
  rail(-1.86, ENTRY, 1.7, ENTRY, Z - 0.05)
  rail(1.7, ENTRY, 3.25, 0.12, Z - 0.05)
  rail(1.7, ENTRY, 3.25, 0.12, F + 0.3)

  // ---- wrought-iron grilles on the lowest row: bars belly out at the bottom, spear heads on top
  for (const [win, X] of front) {
    const x = X - W / 2,
      y = BASE + SILL,
      n = Math.round(win.w / 0.13)
    const prof: [number, number][] = [
      [0.06, 0.1],
      [0.2, 0.3],
      [0.42, 0.34],
      [0.72, 0.16],
      [1.62, 0.1],
    ]
    for (let i = 0; i <= n; i++) {
      const bx = x - win.w / 2 - 0.02 + ((win.w + 0.04) * i) / n
      for (let p = 0; p + 1 < prof.length; p++) {
        const [ya, za] = prof[p],
          [yb, zb] = prof[p + 1]
        c.add(new THREE.BoxGeometry(0.02, Math.hypot(yb - ya, zb - za) + 0.01, 0.02), iron, new THREE.Matrix4().makeRotationX(Math.atan2(zb - za, yb - ya)).setPosition(bx, y + (ya + yb) / 2, F + (za + zb) / 2))
      }
      c.add(new THREE.ConeGeometry(0.028, 0.11, 4), iron, new THREE.Matrix4().makeTranslation(bx, y + 1.67, F + 0.1))
    }
    for (const [yb, zb] of [prof[0], prof[2], prof[3], [1.5, 0.1]]) block(c, iron, x - win.w / 2 - 0.05, x + win.w / 2 + 0.05, y + yb - 0.015, y + yb + 0.015, F + zb - 0.02, F + zb + 0.015)
    for (const sx of [-1, 1]) for (const yb of [0.06, 1.5]) block(c, iron, x + sx * (win.w / 2 + 0.03) - 0.012, x + sx * (win.w / 2 + 0.03) + 0.012, y + yb - 0.012, y + yb + 0.012, F, F + 0.1)
  }

  // ---- air conditioners where the photo shows them, with bracket and hose
  const ac = (x: number, y: number) => {
    block(c, white, x - 0.42, x + 0.42, y, y + 0.58, F + 0.12, F + 0.44)
    c.add(new THREE.CylinderGeometry(0.235, 0.235, 0.02, 20).rotateX(Math.PI / 2), plain('#24282b', 0.7), new THREE.Matrix4().makeTranslation(x - 0.1, y + 0.29, F + 0.45))
    for (let i = 1; i <= 3; i++) c.add(new THREE.TorusGeometry(0.075 * i, 0.007, 4, 18), steel, new THREE.Matrix4().makeTranslation(x - 0.1, y + 0.29, F + 0.465))
    for (let b = 0; b < 4; b++) c.add(new THREE.BoxGeometry(0.24, 0.02, 0.09), plain('#3a3f43', 0.6), new THREE.Matrix4().makeRotationZ((b * Math.PI) / 2 + 0.4).setPosition(x - 0.1 + Math.cos((b * Math.PI) / 2 + 0.4) * 0.12, y + 0.29 + Math.sin((b * Math.PI) / 2 + 0.4) * 0.12, F + 0.455))
    for (const s of [-0.3, 0.3]) {
      block(c, steel, x + s - 0.02, x + s + 0.02, y - 0.05, y, F, F + 0.46)
      block(c, steel, x + s - 0.02, x + s + 0.02, y - 0.35, y, F, F + 0.03)
    }
    const hose = new THREE.CatmullRomCurve3([new THREE.Vector3(x + 0.42, y + 0.12, F + 0.25), new THREE.Vector3(x + 0.62, y + 0.02, F + 0.2), new THREE.Vector3(x + 0.72, y + 0.45, F + 0.06), new THREE.Vector3(x + 0.7, y + 0.95, F + 0.03)])
    c.add(new THREE.TubeGeometry(hose, 12, 0.025, 5), white, new THREE.Matrix4())
  }
  const inL = 9.9 - W / 2,
    row = (f: number) => BASE + f * FL + SILL
  ac(inL + 0.35, row(4) - 0.28)
  ac(-inL - 0.85, row(4) - 0.3)
  ac(-inL - 0.75, row(6) - 0.28)

  // ---- rain pipes beside the tower and the cable across the front
  for (const x of [-2.45, 2.45]) {
    c.cyl(0.05, 0.05, TOP - 0.1, x, 0.05, F + 0.1, white, 8)
    for (let y = 2; y < TOP; y += 2.2) block(c, steel, x - 0.07, x + 0.07, y, y + 0.04, F, F + 0.16)
  }
  const cable = new THREE.CatmullRomCurve3([new THREE.Vector3(-W / 2 - 1.2, 15.2, F + 2.4), new THREE.Vector3(-6, 12.4, F + 0.9), new THREE.Vector3(-1.2, 10.9, F + 1.4), new THREE.Vector3(5, 10.1, F + 0.25), new THREE.Vector3(W / 2, 9.7, F + 0.08)])
  c.add(new THREE.TubeGeometry(cable, 40, 0.016, 4), iron, new THREE.Matrix4())

  // ---- eave: terracotta boards under a wide overhang, fascia, gutter; hip roof, chimneys, dishes
  const OV = 1.35
  block(c, terraDeep, -W / 2 - OV, W / 2 + OV, TOP, TOP + 0.1, -F - OV, F + OV)
  for (let x = -W / 2 - OV + 0.45; x < W / 2 + OV; x += 0.9) for (const s of [-1, 1]) block(c, timber, x - 0.03, x + 0.03, TOP - 0.05, TOP, Math.min(s * F, s * (F + OV)), Math.max(s * F, s * (F + OV)))
  block(c, terra, -W / 2 - OV - 0.04, W / 2 + OV + 0.04, TOP + 0.08, TOP + 0.34, -F - OV - 0.04, F + OV + 0.04)
  for (const s of [-1, 1]) c.add(new THREE.CylinderGeometry(0.075, 0.075, W + 2 * OV, 8, 1, true).rotateZ(Math.PI / 2), white, new THREE.Matrix4().makeTranslation(0, TOP + 0.3, s * (F + OV + 0.1)))
  hipRoof(c, surface('tile', '#b5583c', 1.4), W + 2 * OV + 0.2, L + 2 * OV + 0.2, TOP + 0.34, 3.1)
  for (const [x, z] of [[-7, 1.6], [6.4, -1.8], [1.2, 1.2]] as const) {
    block(c, plaster, x - 0.4, x + 0.4, TOP + 1.2, TOP + 4.4, z - 0.32, z + 0.32)
    block(c, sillM, x - 0.52, x + 0.52, TOP + 4.4, TOP + 4.5, z - 0.44, z + 0.44)
    for (const q of [-0.18, 0.18]) c.cyl(0.09, 0.09, 0.4, x + q, TOP + 4.5, z, terraDeep, 8)
  }
  for (const [x, r] of [[-3.4, 0.4], [3.9, -0.5], [8.6, 0.2]] as const) {
    c.cyl(0.03, 0.03, 1.5, x, TOP + 2.2, 2.6, steel, 6)
    c.add(new THREE.SphereGeometry(0.45, 14, 6, 0, Math.PI * 2, 0, 0.9), white, new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(-1.1, 2.7 + r, 0, 'YXZ')).setPosition(x, TOP + 3.7, 2.6))
  }

  // ---- front garden: paved path, low wall with iron fence, gate, shrubs and the vine over the entrance
  const G = F + 4.3
  block(c, marble, 2.2, 4.6, -0.5, 0.06, F + 0.2, G + 0.3)
  block(c, surface('paving', '#b9b4a8', 0.6), -W / 2, W / 2, -0.5, 0.02, F, F + 0.9)
  for (const [a, b] of [[-W / 2, 2.3], [4.5, W / 2]] as const) {
    block(c, plaster, a, b, -0.6, 0.45, G - 0.12, G + 0.12)
    block(c, sillM, a, b, 0.45, 0.52, G - 0.16, G + 0.16)
    for (let x = a + 0.08; x < b; x += 0.15) {
      block(c, iron, x - 0.011, x + 0.011, 0.52, 1.5, G - 0.011, G + 0.011)
      c.add(new THREE.ConeGeometry(0.026, 0.1, 4), iron, new THREE.Matrix4().makeTranslation(x, 1.55, G))
    }
    for (const y of [0.66, 1.36]) block(c, iron, a, b, y, y + 0.035, G - 0.02, G + 0.02)
  }
  for (const x of [2.3, 4.5]) {
    block(c, plaster, x - 0.2, x + 0.2, -0.6, 2.1, G - 0.2, G + 0.2)
    block(c, sillM, x - 0.27, x + 0.27, 2.1, 2.2, G - 0.27, G + 0.27)
  }
  // arched trellis the vine climbs over
  for (const z of [F + 2.3, G - 0.3]) c.add(new THREE.TorusGeometry(1.25, 0.03, 5, 16, Math.PI), iron, new THREE.Matrix4().makeTranslation(3.4, 2.2, z))
  const leaf = (kind: 'round' | 'pine', hex: string, x: number, y: number, z: number, sx: number, sy: number, sz: number) => {
    const { geo, mat } = cardFoliage(kind, hex)
    c.add(geo, mat, c.place(x, y, z, x * 1.7 + z, 0, 0, sx, sy, sz))
  }
  const greens = ['#6f9440', '#5d8a3c', '#7da24a', '#4f7a35']
  for (let i = 0; i < 9; i++) leaf('round', greens[i % 4], -1.9 + i * 0.72, 2.7 + Math.sin(i * 0.8) * 0.6 + rnd() * 0.4, F + 2.6 + rnd() * 0.9, 0.85, 0.6, 0.7)
  c.cyl(0.05, 0.09, 2.6, -1.95, 0, F + 2.9, plain('#5b4331'), 6)
  for (const [x, s] of [[-12.2, 1], [-10.4, 0.7], [-8.1, 0.85], [-6.2, 1.15], [-4.3, 0.95], [6.4, 0.7], [8.8, 0.9], [11.6, 1.1]] as const) leaf('round', greens[Math.floor(rnd() * 4)], x, 0.75 * s, F + 2.4 + rnd() * 0.9, 1.05 * s, 0.85 * s, 0.9 * s)
  c.cyl(0.14, 0.2, 2.6, 12.7, 0, F + 3.1, plain('#4d3b2a'), 6)
  leaf('pine', '#2f5a35', 12.7, 1.0, F + 3.1, 2.6, 7.5, 2.6)
}
