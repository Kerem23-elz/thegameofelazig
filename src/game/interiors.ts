import { Glow, Lamp } from '../graphics/lightPool'
import * as THREE from 'three'
import { Collector, plain } from './landmarkmodels'
import type { ShopKind } from './shopdata'
import { buildMallInterior } from './mallinterior'
import { bag, dummy, folded, rail, shoes } from './garments'
import type { Post, Visitor } from './service'
import { kitPoster } from './kit'
import { clearGlass, crate, cup, fridge, gondola, harputPlate, kofteEkmek, loaf, orcik, pestil, simit, tatliTray, till, type Fruit } from './goods'

/** Shop interiors live far outside the city, one room per shop kind; only one is visible at a time. */
export const SHOP_IN = { x: 8000, z: 7000, hw: 4.6, hd: 3.6, h: 3.1 }

export const INTERIOR_KINDS: ShopKind[] = ['market', 'pharmacy', 'bakery', 'cafe', 'restaurant', 'bank', 'clothes', 'fan', 'mall']

export interface ShopInterior {
  group: THREE.Group
  /** where the hero stands after stepping in (relative to SHOP_IN) */
  inX: number
  inZ: number
  counterX: number
  counterZ: number
  doorX: number
  doorZ: number
  /** who works here, and the other customers, in world metres */
  staff: Post[]
  visitors?: Visitor[]
  /** mall hall: every store counter inside it */
  counters?: { x: number; z: number; brand: import('./malldata').Brand }[]
}

const PAL: Record<string, { wall: string; floor: string; accent: string }> = {
  market: { wall: '#ece7da', floor: '#b9b4a6', accent: '#d8362c' },
  pharmacy: { wall: '#f3f6f4', floor: '#d5dad8', accent: '#1f9d55' },
  bakery: { wall: '#f1e2c8', floor: '#a6784c', accent: '#c47a2c' },
  cafe: { wall: '#d9c3a3', floor: '#6b4a32', accent: '#2f6b4f' },
  restaurant: { wall: '#e6d6c0', floor: '#7a5538', accent: '#8e2f2f' },
  bank: { wall: '#e9edf2', floor: '#8f98a3', accent: '#1d4f91' },
  fan: { wall: '#f4f1ea', floor: '#b7aca0', accent: '#6d1429' },
  clothes: { wall: '#f1ece6', floor: '#c6b8a4', accent: '#222222' },
}

function label(text: string, bg: string, fg = '#fff', W = 256, H = 64): THREE.MeshBasicMaterial {
  const cv = document.createElement('canvas')
  cv.width = W
  cv.height = H
  const c = cv.getContext('2d')!
  c.fillStyle = bg
  c.fillRect(0, 0, W, H)
  c.fillStyle = fg
  let size = H * 0.56
  do c.font = `800 ${size}px "Segoe UI", Arial, sans-serif`
  while (c.measureText(text).width > W * 0.9 && --size > 12)
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.fillText(text, W / 2, H * 0.53)
  const t = new THREE.CanvasTexture(cv)
  t.colorSpace = THREE.SRGBColorSpace
  return new THREE.MeshBasicMaterial({ map: t, toneMapped: false })
}

export interface RoomLook {
  n: string
  bg: string
  fg: string
  look?: import('./chains').Chain['look']
}

const pale = (hex: string) => {
  const c = new THREE.Color(hex)
  return c.r + c.g + c.b > 2.3
}

export function room(kind: ShopKind, o?: RoomLook): ShopInterior {
  const g = new THREE.Group()
  const c = new Collector()
  const { hw, hd, h } = SHOP_IN
  const p = { ...(PAL[kind] ?? PAL.market) }
  if (o) p.accent = pale(o.bg) ? o.fg : o.bg
  const wall = plain(p.wall, 0.95)
  const floor = plain(p.floor, 0.55)
  const ceil = plain('#f4f2ec', 0.95)
  const acc = plain(p.accent, 0.7)
  const wood = plain('#7a5232', 0.7)
  const white = plain('#f2f2f0', 0.6)
  const steel = plain('#aeb4b9', 0.35)
  const dark = plain('#2a2d31', 0.6)
  c.box(hw * 2, 0.1, hd * 2, 0, -0.1, 0, floor, floor)
  c.box(hw * 2, 0.1, hd * 2, 0, h, 0, ceil, ceil)
  c.box(hw * 2, h, 0.15, 0, 0, -hd - 0.08, wall, wall)
  c.box(hw * 2, h, 0.15, 0, 0, hd + 0.08, wall, wall)
  c.box(0.15, h, hd * 2, -hw - 0.08, 0, 0, wall, wall)
  c.box(0.15, h, hd * 2, hw + 0.08, 0, 0, wall, wall)
  // coloured stripe + skirting
  c.box(hw * 2, 0.3, 0.04, 0, 1.6, -hd + 0.02, acc, acc)
  c.box(0.04, 0.3, hd * 2, -hw + 0.02, 1.6, 0, acc, acc)
  c.box(0.04, 0.3, hd * 2, hw - 0.02, 1.6, 0, acc, acc)
  c.box(hw * 2, 0.12, 0.05, 0, 0, -hd + 0.03, dark, dark)
  // ceiling light panels
  const lamp = new THREE.MeshBasicMaterial({ color: '#fffbe8', toneMapped: false })
  for (const lx of [-2.4, 0, 2.4]) for (const lz of [-1.6, 1.4]) c.box(1.2, 0.04, 0.5, lx, h - 0.04, lz, lamp, lamp)
  // storefront glass + door at the +z wall
  const glass = new THREE.MeshBasicMaterial({ color: '#bfe2ff', toneMapped: false })
  c.box(2.2, 1.5, 0.05, -2.6, 0.9, hd - 0.02, glass, glass)
  c.box(2.2, 1.5, 0.05, 2.6, 0.9, hd - 0.02, glass, glass)
  c.box(1.1, 2.2, 0.06, 0, 0, hd - 0.02, plain('#3c2a1c', 0.6), plain('#3c2a1c', 0.6))
  c.box(0.08, 0.35, 0.08, 0.35, 1.0, hd - 0.08, steel, steel)

  // counter (back wall)
  const cz = -hd + 1.35
  c.box(3.2, 1.0, 0.7, 0, 0, cz, wood, steel)
  c.box(3.3, 0.06, 0.8, 0, 1.0, cz, plain('#efe9dd', 0.4), plain('#efe9dd', 0.4))
  // till
  till(c, 0.95, 1.06, cz)
  // cashier behind the counter
  const seed = [...(o?.n ?? kind)].reduce((a, ch) => a * 31 + ch.charCodeAt(0), 7) % 99991
  const staff: Post[] = [{ x: SHOP_IN.x - 0.2, z: SHOP_IN.z + cz - 0.62, yaw: 0, shirt: '#' + new THREE.Color(p.accent).getHexString(), seed }]
  const visitors: Visitor[] = []
  const visitor = (x: number, z: number, yaw: number, v: Partial<Visitor> = {}) => visitors.push({ x: SHOP_IN.x + x, z: SHOP_IN.z + z, yaw, shirt: '#888', seed: seed + 17 * (visitors.length + 1), ...v, way: v.way?.map((q, i) => q + (i % 2 ? SHOP_IN.z : SHOP_IN.x)) })
  // brand panel above counter
  const nm: Record<string, string> = { market: 'MARKET', pharmacy: 'ECZANE', bakery: 'FIRIN', cafe: 'KAFE', restaurant: 'LOKANTA', bank: 'BANKA', clothes: 'GİYİM', fan: 'ELAZIĞSPOR' }
  if (o) c.add(new THREE.PlaneGeometry(4.4, 0.62), label(o.n, o.bg, o.fg, 896, 128), c.place(0, 2.45, -hd + 0.05))
  else {
    const sign = label(nm[kind] ?? 'DÜKKÂN', p.accent)
    c.box(2.4, 0.5, 0.05, 0, 2.15, -hd + 0.03, sign, sign)
  }

  if (o?.look === 'tech') {
    const screen = new THREE.MeshBasicMaterial({ color: '#8fd0ff', toneMapped: false })
    for (const [x, z] of [[-2.6, 0.2], [0, 0.6], [2.6, 0.2]] as const) {
      c.box(1.9, 0.86, 0.8, x, 0, z, white, white)
      for (let i = 0; i < 5; i++) c.box(0.16, 0.012, 0.3, x - 0.72 + i * 0.36, 0.88, z + 0.12, dark, screen)
      c.box(0.62, 0.4, 0.03, x, 0.95, z - 0.22, dark, screen)
      c.box(0.2, 0.1, 0.14, x, 0.86, z - 0.22, steel, steel)
    }
    for (let i = 0; i < 3; i++) c.box(0.05, 0.75, 1.3, -hw + 0.05, 1.0, -1.7 + i * 1.55, dark, screen)
    for (let i = 0; i < 4; i++) for (let r = 0; r < 4; r++) c.box(0.06, 0.2, 0.34, hw - 0.05, 0.55 + r * 0.42, -1.6 + i * 0.6, acc, plain(['#f1f1ee', '#22262b', '#d8dde1'][(i + r) % 3], 0.5))
  } else if (o?.look === 'book') {
    const spines = ['#7a2230', '#1f3f66', '#c59b3a', '#2f5d49', '#e6dfcf', '#4a3b5e', '#b5532f']
    const books = (x: number, z: number, ry: number, len: number) => {
      c.box(len, 2.1, 0.32, x, 0, z, wood, wood, ry)
      const cx = Math.cos(ry), sx = -Math.sin(ry), nx = Math.sin(ry), nz = Math.cos(ry)
      for (let r = 0; r < 5; r++)
        for (let i = 0; i < len / 0.075 - 2; i++) {
          const q = -len / 2 + 0.1 + i * 0.075
          const m = plain(spines[(i * 5 + r * 3 + (i >> 2)) % spines.length], 0.8)
          c.box(0.06, 0.24 + ((i * 7) % 4) * 0.02, 0.18, x + cx * q + nx * 0.12, 0.12 + r * 0.4, z + sx * q + nz * 0.12, m, m, ry)
        }
    }
    books(-hw + 0.25, 0, Math.PI / 2, 4.6)
    books(hw - 0.25, 0, -Math.PI / 2, 4.6)
    for (const x of [-1.7, 1.7]) {
      c.box(1.5, 0.8, 0.9, x, 0, 0.7, wood, wood)
      for (let i = 0; i < 8; i++) {
        const m = plain(spines[(i * 3) % spines.length], 0.7)
        c.box(0.22, 0.05 + (i % 3) * 0.05, 0.3, x - 0.55 + (i % 4) * 0.36, 0.8, 0.5 + Math.floor(i / 4) * 0.42, m, m)
      }
    }
  } else if (o?.look === 'tyre') {
    const rubber = plain('#17181a', 0.9)
    const tyre = (x: number, y: number, z: number, up: boolean, ry = 0) => {
      const e = new THREE.Euler(up ? 0 : Math.PI / 2, ry, 0, 'YXZ')
      c.add(new THREE.TorusGeometry(0.27, 0.105, 8, 18), rubber, new THREE.Matrix4().makeRotationFromEuler(e).setPosition(x, y, z))
      c.add(new THREE.CylinderGeometry(0.18, 0.18, 0.1, 12).rotateX(Math.PI / 2), steel, new THREE.Matrix4().makeRotationFromEuler(e).setPosition(x, y, z))
    }
    for (const x of [-3.2, -2.3, 2.3, 3.2]) for (let i = 0; i < 4; i++) tyre(x, 0.12 + i * 0.2, 0.6, false)
    for (let r = 0; r < 2; r++) {
      c.box(0.5, 0.05, 4.4, -hw + 0.35, 0.95 + r * 0.8, 0, steel, steel)
      for (let i = 0; i < 6; i++) tyre(-hw + 0.35, 1.38 + r * 0.8, -1.9 + i * 0.75, true, Math.PI / 2)
    }
    c.box(0.6, 1.0, 1.4, hw - 0.5, 0, 0, acc, dark)
    c.box(0.5, 0.12, 0.3, hw - 0.5, 1.0, 0.2, steel, steel)
  } else if (o?.look === 'sport') {
    for (const x of [-2.5, 2.5]) {
      c.box(1.7, 0.7, 1.7, x, 0, 0.4, acc, white)
      for (let i = 0; i < 6; i++) shoes(c, x - 0.5 + (i % 3) * 0.5, 0.7, 0.1 + Math.floor(i / 3) * 0.6, 0.3, ['#e8e8e4', '#e0582a', '#1d2430', '#1f6fb2'][(i * 3) % 4])
    }
    for (let i = 0; i < 6; i++) c.sphere(0.14, -hw + 0.4, 0.5 + (i % 2) * 0.55, -1.4 + i * 0.5, plain(['#f2f2ee', '#d9742a', '#e2c23a'][i % 3], 0.6))
    c.box(0.4, 0.04, 3.4, -hw + 0.35, 0.34, -0.1, steel, steel)
    c.box(0.4, 0.04, 3.4, -hw + 0.35, 0.89, -0.1, steel, steel)
    rail(c, hw - 0.4, 1.47, -0.5, 2.6, 'z', 'men', 2)
    dummy(c, 3.3, 2.5, -0.4, 'men', 3)
  } else if (kind === 'market') {
    for (const sx of [-2.6, 0, 2.6]) gondola(c, sx, 0.4, 0, 2.2, 'market', { accent: p.accent })
    gondola(c, -hw + 0.03, -0.6, Math.PI / 2, 2.4, 'market', { both: false, h: 1.9, accent: p.accent })
    // drinks along the right wall
    for (let i = 0; i < 3; i++) fridge(c, hw - 0.34, 0.1 + i * 0.85, -Math.PI / 2, i)
    // greengrocer's corner by the window: two tiers of crates, tipped to the buyer
    const fr: Fruit[] = ['apple', 'orange', 'tomato', 'lemon', 'cucumber', 'apricot', 'aubergine', 'grape']
    c.box(2.5, 0.42, 0.34, -3.0, 0, 3.02, wood, wood)
    c.box(2.5, 0.2, 0.34, -3.0, 0, 2.68, wood, wood)
    for (let i = 0; i < 8; i++) crate(c, -3.95 + (i % 4) * 0.62, i < 4 ? 0.5 : 0.27, i < 4 ? 3.02 : 2.64, Math.PI, fr[i], { w: 0.58, d: 0.34, tilt: 0.3, seed: i })
    // by the till: what Elazığ sends its guests home with
    for (let i = 0; i < 5; i++) orcik(c, -1.5 + i * 0.08, 1.62, cz + 0.1, i)
    c.cyl(0.01, 0.01, 0.56, -1.56, 1.06, cz + 0.1, steel, 8)
    c.cyl(0.01, 0.01, 0.56, -1.12, 1.06, cz + 0.1, steel, 8)
    c.box(0.46, 0.015, 0.015, -1.34, 1.61, cz + 0.1, steel, steel)
    pestil(c, -0.85, 1.06, cz + 0.16, 2)
  } else if (kind === 'pharmacy') {
    for (const sx of [-2.6, 0, 2.6]) gondola(c, sx, 0.2, 0, 2.2, 'pharmacy', { accent: '#1f9d55' })
    gondola(c, -hw + 0.03, 0.3, Math.PI / 2, 3, 'pharmacy', { both: false, h: 2, accent: '#1f9d55' })
    // green cross sign + display cabinet
    c.box(0.18, 0.7, 0.05, -hw + 0.6, 2.0, -hd + 0.04, acc, acc)
    c.box(0.7, 0.18, 0.05, -hw + 0.6, 2.26, -hd + 0.04, acc, acc)
    c.box(1.6, 1.1, 0.5, hw - 0.9, 0, -hd + 0.6, white, glass)
    // waiting chairs
    for (let i = 0; i < 3; i++) c.box(0.45, 0.45, 0.45, hw - 0.5, 0, 0.8 + i * 0.5, acc, acc)
  } else if (kind === 'bakery') {
    // glass display cases
    for (const sx of [-1.8, 1.8]) {
      c.box(1.8, 0.82, 0.7, sx, 0, 0.6, white, wood)
      c.add(new THREE.BoxGeometry(1.8, 0.42, 0.7), clearGlass(), c.place(sx, 1.03, 0.6))
      for (const ex of [-0.89, 0.89]) for (const ez of [-0.34, 0.34]) c.box(0.02, 0.43, 0.02, sx + ex, 0.82, 0.6 + ez, steel, steel)
      if (sx < 0) {
        for (let i = 0; i < 18; i++) simit(c, sx - 0.7 + (i % 6) * 0.17, 0.85 + Math.floor(i / 12) * 0.036, 0.46 + (Math.floor(i / 6) % 2) * 0.2, 0, i)
        for (let i = 0; i < 2; i++) kofteEkmek(c, sx + 0.6, 0.84, 0.45 + i * 0.22, 0.2)
      } else for (let i = 0; i < 2; i++) tatliTray(c, sx - 0.45 + i * 0.85, 0.83, 0.6, 0.32, i)
    }
    // bread rack: sloping boards on a wooden frame
    c.box(0.04, 1.8, 3.0, -hw + 0.03, 0.1, 0.2, wood, wood)
    for (const ez of [-1.3, 0.2, 1.7]) c.box(0.5, 1.9, 0.05, -hw + 0.3, 0, ez, wood, wood)
    for (let r = 0; r < 4; r++) {
      c.add(new THREE.BoxGeometry(0.52, 0.03, 3.0), wood, c.place(-hw + 0.3, 0.35 + r * 0.42, 0.2, 0, 0, -0.12))
      for (let i = 0; i < 18; i++) if ((i * 7 + r * 5) % 11) loaf(c, -hw + 0.32, 0.365 + r * 0.42, -1.19 + i * 0.163 + (i > 8 ? 0.03 : 0), ((i * 3) % 5) * 0.03 - 0.06, 1.1)
    }
    for (let i = 0; i < 3; i++) loaf(c, -0.95, 1.06 + (i === 2 ? 0.055 : 0), cz - 0.08 + (i % 2) * 0.14 + (i === 2 ? 0.07 : 0), 0.08 * i)
    // oven
    c.box(1.4, 1.5, 0.7, hw - 1.0, 0, -hd + 0.6, dark, steel)
  } else if (kind === 'cafe' || kind === 'restaurant') {
    const n = kind === 'cafe' ? 4 : 6
    // bent-tube chairs: four legs, padded seat, curved back; ry points away from the table
    const chair = (x: number, z: number, ry: number) => {
      const s = Math.sin(ry),
        k = Math.cos(ry)
      const at = (lx: number, lz: number): [number, number] => [x + lx * k + lz * s, z - lx * s + lz * k]
      c.box(0.42, 0.06, 0.42, x, 0.44, z, acc, acc, ry)
      for (const lx of [-0.18, 0.18])
        for (const lz of [-0.18, 0.18]) {
          const [px, pz] = at(lx, lz)
          c.cyl(0.016, 0.013, lz > 0 ? 0.92 : 0.44, px, 0, pz, dark, 6)
        }
      const [bx, bz] = at(0, 0.2)
      c.box(0.4, 0.26, 0.035, bx, 0.66, bz, acc, acc, ry)
    }
    for (let i = 0; i < n; i++) {
      const tx = -3 + (i % 3) * 3,
        tz = 0.3 + Math.floor(i / 3) * 1.7
      c.cyl(0.4, 0.4, 0.05, tx, 0.74, tz, wood, 14)
      c.cyl(0.04, 0.04, 0.74, tx, 0, tz, steel, 6)
      for (const [dx, dz] of [[0.6, 0], [-0.6, 0], [0, 0.6], [0, -0.6]]) chair(tx + dx * 1.1, tz + dz * 1.1, Math.atan2(dx, dz))
      if (kind === 'restaurant') {
        if (i % 3 === 1) kofteEkmek(c, tx - 0.14, 0.79, tz + 0.1, 0.5)
        else harputPlate(c, tx - 0.13, 0.79, tz + 0.1)
        harputPlate(c, tx + 0.15, 0.79, tz - 0.12)
      } else simit(c, tx - 0.16, 0.81, tz - 0.1, 0, i)
      cup(c, tx + 0.18, 0.79, tz + 0.16, kind === 'restaurant' || i % 2 === 0)
      cup(c, tx - 0.2, 0.79, tz - 0.22 + (kind === 'cafe' ? 0.34 : 0), kind === 'restaurant')
    }
    // espresso machine / kitchen pass on the counter
    c.box(0.7, 0.45, 0.4, -0.7, 1.06, cz, steel, steel)
    c.box(0.4, 0.4, 0.3, 0.2, 1.06, cz, dark, steel)
    // wall shelf of cups / bottles
    for (let i = 0; i < 9; i++) c.cyl(0.05, 0.05, 0.2, -2 + i * 0.5, 1.7, -hd + 0.25, plain(['#e8e0d0', '#7a5232', '#2f6b4f'][i % 3], 0.7), 8)
    c.box(4.6, 0.04, 0.3, 0, 1.65, -hd + 0.25, wood, wood)
  } else if (o?.look === 'hotel') {
    // lobby: keys behind the desk, two sitting corners, lift doors, a luggage trolley, palms
    const brass = plain('#c9a45a', 0.28, 0.85),
      sofa = plain('#5d2430', 0.9),
      rug = plain('#7c3a34', 1)
    c.box(3.0, 1.3, 0.08, 0, 1.35, -hd + 0.08, wood, wood)
    for (let i = 0; i < 24; i++) {
      c.box(0.27, 0.22, 0.05, -1.32 + (i % 8) * 0.377, 1.45 + Math.floor(i / 8) * 0.38, -hd + 0.14, dark, dark)
      if (i % 3) c.cyl(0.02, 0.02, 0.11, -1.32 + (i % 8) * 0.377, 1.5 + Math.floor(i / 8) * 0.38, -hd + 0.19, brass, 8)
    }
    for (const [i, t] of ['ELAZIĞ', 'LONDRA', 'TOKYO'].entries()) {
      c.cyl(0.16, 0.16, 0.04, -0.9 + i * 0.9, 2.84, -hd + 0.1, brass, 20, false, Math.PI / 2)
      c.add(new THREE.PlaneGeometry(0.42, 0.1), label(t, p.accent), c.place(-0.9 + i * 0.9, 2.6, -hd + 0.14))
    }
    c.cyl(0.07, 0.09, 0.05, -1.2, 1.06, cz + 0.1, brass, 16)
    for (const s of [-1, 1]) {
      c.box(2.3, 0.012, 2.6, s * 3.2, 0, 0.6, rug, rug)
      for (const q of [-1, 1]) {
        c.box(1.7, 0.42, 0.72, s * 3.2, 0, 0.6 + q * 1.15, sofa, sofa)
        c.box(1.7, 0.48, 0.18, s * 3.2, 0.42, 0.6 + q * 1.42, sofa, sofa)
        for (const e of [-1, 1]) c.box(0.16, 0.58, 0.72, s * 3.2 + e * 0.86, 0, 0.6 + q * 1.15, sofa, sofa)
      }
      c.cyl(0.42, 0.42, 0.04, s * 3.2, 0.4, 0.6, plain('#efe9dd', 0.25), 24)
      c.cyl(0.04, 0.16, 0.4, s * 3.2, 0, 0.6, brass, 12)
      cup(c, s * 3.2 + 0.1, 0.44, 0.7, true)
      c.cyl(0.24, 0.18, 0.42, s * (hw - 0.4), 0, hd - 0.5, white, 16)
      for (let i = 0; i < 9; i++) c.add(new THREE.ConeGeometry(0.06, 1.15, 4).translate(0, 0.55, 0), plain(i % 2 ? '#3f7a3a' : '#2f5f30', 0.8), c.place(s * (hw - 0.4), 0.4, hd - 0.5, i * 0.7, 0.42 + (i % 3) * 0.16))
    }
    // lift
    c.box(1.5, 2.35, 0.06, hw - 1.0, 0, -hd + 0.05, brass, brass)
    for (const s of [-1, 1]) c.box(0.6, 2.15, 0.05, hw - 1.0 + s * 0.305, 0, -hd + 0.1, steel, steel)
    c.add(new THREE.PlaneGeometry(0.4, 0.16), label('ZEMİN', '#1a0c08', '#ffb347'), c.place(hw - 1.0, 2.5, -hd + 0.06))
    // trolley
    for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) c.cyl(0.02, 0.02, 1.5, -hw + 0.9 + a * 0.42, 0.16, -hd + 0.9 + b * 0.24, brass, 8)
    c.box(0.95, 0.05, 0.56, -hw + 0.9, 0.14, -hd + 0.9, rug, rug)
    for (const a of [-1, 1]) c.add(new THREE.TorusGeometry(0.24, 0.018, 8, 20, Math.PI), brass, c.place(-hw + 0.9 + a * 0.42, 1.66, -hd + 0.9, Math.PI / 2))
    c.box(0.5, 0.36, 0.26, -hw + 0.8, 0.2, -hd + 0.9, plain('#2c4a6e', 0.6), plain('#2c4a6e', 0.6))
    c.box(0.42, 0.28, 0.24, -hw + 0.86, 0.56, -hd + 0.9, plain('#7a4a26', 0.6), plain('#7a4a26', 0.6))
  } else if (kind === 'bank') {
    // glass partition + queue posts + desks
    c.box(6.0, 1.1, 0.04, 0, 0.9, cz + 0.45, glass, glass)
    for (const dx of [-3.4, -2.6, 2.6, 3.4]) {
      c.box(1.3, 0.75, 0.7, dx, 0, 1.4, wood, wood)
      c.box(0.5, 0.35, 0.04, dx, 0.85, 1.2, dark, new THREE.MeshBasicMaterial({ color: '#7fc7ff', toneMapped: false }))
    }
    for (let i = 0; i < 4; i++) c.cyl(0.04, 0.05, 0.95, -0.9 + i * 0.6, 0, 0.6, steel, 8)
    // ATM
    c.box(0.7, 1.7, 0.5, hw - 0.5, 0, -0.6, dark, steel)
    c.box(0.45, 0.3, 0.04, hw - 0.77, 1.2, -0.6, new THREE.MeshBasicMaterial({ color: '#7fe3a6', toneMapped: false }), dark)
    // vault door
    c.cyl(0.9, 0.9, 0.2, -hw + 0.15, 0.4, -hd + 1.4, steel, 20, false, 0, Math.PI / 2)
  } else {
    // clothes: racks + mirror + fitting room
    for (let r = 0; r < 3; r++) rail(c, -2.7 + r * 2.35, 1.5, 0.4, 1.9, 'x', kind === 'fan' ? 'fan' : r === 1 ? 'women' : 'men', r + 1)
    for (const [dx, v] of [[-3.3, 0], [1.3, 1], [3.5, 2]]) dummy(c, dx, 2.55, dx > 0 ? -0.3 : 0.3, kind === 'fan' ? 'fan' : v === 1 ? 'women' : 'men', v)
    for (let i = 0; i < 4; i++) shoes(c, hw - 0.3, 0.52, -1.5 + i * 0.42, -Math.PI / 2 - 0.25, ['#e9e6de', '#2c5f8a', '#1d1f22', '#a33a2c'][i])
    c.box(0.45, 0.5, 1.9, hw - 0.3, 0, -0.9, wood, wood)
    if (kind !== 'fan') for (let i = 0; i < 4; i++) bag(c, -1.5 + i * 0.55, 1.72, -hd + 0.28, 0.1 * (i - 1), ['#6b3a22', '#1b1c20', '#a8763e', '#7a1f2c'][i])
    if (kind !== 'fan') c.box(2.5, 0.04, 0.34, -0.7, 1.68, -hd + 0.26, wood, wood)
    if (kind === 'fan') {
      for (const [j, k] of [0, 1, 0].entries()) {
        c.add(new THREE.PlaneGeometry(1.15, 1.35), kitPoster(k, false), c.place(-hw + 0.06, 2.05, -1.7 + j * 1.5, Math.PI / 2))
        c.add(new THREE.PlaneGeometry(1.15, 1.35), kitPoster(k, true), c.place(hw - 0.06, 2.05, 0.2 + j * 1.2, -Math.PI / 2))
      }
      for (let i = 0; i < 5; i++) c.sphere(0.13, -3.9 + (i % 3) * 0.3, 0.14 + Math.floor(i / 3) * 0.22, 1.9, plain(i % 2 ? '#6d1429' : '#f4f4f0', 0.5))
    }
    c.box(0.06, 1.8, 0.9, hw - 0.1, 0.1, 1.0, steel, new THREE.MeshBasicMaterial({ color: '#cfe3ef', toneMapped: false }))
    c.box(1.1, 2.1, 1.1, hw - 0.9, 0, -hd + 0.8, acc, acc)
    // folded clothes on open boards
    const wear = kind === 'fan' ? ['#6d1429', '#f4f1ea', '#1b1c20'] : ['#c0392b', '#2c5f8a', '#e6d9b8', '#3a3f45', '#6b8e5a']
    for (let r = 0; r < 4; r++) {
      c.box(0.42, 0.025, 2.4, -hw + 0.24, 0.25 + r * 0.38, -0.4, wood, wood)
      for (let i = 0; i < 7; i++) folded(c, -hw + 0.27, 0.268 + r * 0.38, -1.42 + i * 0.34, Math.PI / 2, 3 + ((i * 3 + r) % 3), wear, i + r * 5)
    }
  }
  if (kind === 'cafe' || kind === 'restaurant') {
    for (const [i, side] of [[0, -1], [2, 1], ...(kind === 'restaurant' ? [[4, 1]] : [])] as [number, number][]) {
      const tx = -3 + (i % 3) * 3, tz = 0.3 + Math.floor(i / 3) * 1.7
      visitor(tx + side * 0.66, tz, side > 0 ? -Math.PI / 2 : Math.PI / 2, { sit: true, eats: kind === 'cafe' ? 'simit' : i === 2 ? 'durum' : 'kofte' })
    }
  } else if (o?.look === 'hotel') {
    visitor(-3.2, 1.72, Math.PI, { sit: true })
    visitor(3.2, -0.52, 0, { sit: true })
  } else if (kind === 'bank') {
    visitor(-3.4, 2.15, Math.PI)
    visitor(2.6, 2.15, Math.PI)
  } else if (kind !== 'bakery' && o?.look !== 'tyre') {
    visitor(-2.6, 1.55, Math.PI, { way: [-2.6, 1.55, 0.2, 1.55, -1.2, 1.55] })
    visitor(2.4, 1.6, Math.PI, { way: [2.4, 1.6, 1.3, 1.6, 3.1, 1.6] })
  } else visitor(1.9, 1.45, Math.PI)
  c.build(g, false)
  const light = new Lamp('#fff2d6', o?.look === 'hotel' ? 10 : 5, 14, 1.6)
  light.position.set(0, h - 0.5, 0)
  g.add(light)
  g.add(new Glow('#fff6ea', '#8a7a68', o?.look === 'hotel' ? 0.95 : 0.5))
  g.position.set(SHOP_IN.x, 0, SHOP_IN.z)
  g.visible = false
  return { group: g, inX: SHOP_IN.x, inZ: SHOP_IN.z + hd - 1.1, counterX: SHOP_IN.x, counterZ: SHOP_IN.z + cz + 0.9, doorX: SHOP_IN.x, doorZ: SHOP_IN.z + hd - 0.6, staff, visitors }
}

/** the room of a shop, in the colours of its sign */
export function buildShopRoom(kind: ShopKind, o: RoomLook): ShopInterior {
  return kind === 'mall' ? buildMallInterior() : room(kind, o)
}
