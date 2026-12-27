import * as THREE from 'three'
import { Collector, plain } from './landmarkmodels'
import type { ShopKind } from './shopdata'
import { buildMallInterior } from './mallinterior'
import { kitPoster } from './kit'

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

function label(text: string, bg: string, fg = '#fff'): THREE.MeshBasicMaterial {
  const cv = document.createElement('canvas')
  cv.width = 256
  cv.height = 64
  const c = cv.getContext('2d')!
  c.fillStyle = bg
  c.fillRect(0, 0, 256, 64)
  c.fillStyle = fg
  c.font = 'bold 34px sans-serif'
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.fillText(text, 128, 34)
  const t = new THREE.CanvasTexture(cv)
  t.colorSpace = THREE.SRGBColorSpace
  return new THREE.MeshBasicMaterial({ map: t, toneMapped: false })
}

function room(kind: ShopKind): ShopInterior {
  const g = new THREE.Group()
  const c = new Collector()
  const { hw, hd, h } = SHOP_IN
  const p = PAL[kind] ?? PAL.market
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
  c.box(0.4, 0.28, 0.35, 0.9, 1.06, cz, dark, dark)
  c.box(0.3, 0.2, 0.04, 0.9, 1.3, cz - 0.1, new THREE.MeshBasicMaterial({ color: '#7fe3a6', toneMapped: false }), dark)
  // cashier behind the counter
  const shirt = plain(p.accent, 0.8)
  const skin = plain('#d9a77f', 0.8)
  c.cyl(0.2, 0.24, 0.62, -0.2, 0.55, cz - 0.7, shirt, 10)
  c.cyl(0.07, 0.07, 0.12, -0.2, 1.15, cz - 0.7, skin, 8)
  c.sphere(0.13, -0.2, 1.38, cz - 0.7, skin)
  c.cyl(0.08, 0.1, 0.55, -0.28, 0.0, cz - 0.7, dark, 8)
  c.cyl(0.08, 0.1, 0.55, -0.12, 0.0, cz - 0.7, dark, 8)
  // brand panel above counter
  const nm: Record<string, string> = { market: 'MARKET', pharmacy: 'ECZANE', bakery: 'FIRIN', cafe: 'KAFE', restaurant: 'LOKANTA', bank: 'BANKA', clothes: 'GİYİM', fan: 'ELAZIĞSPOR' }
  const sign = label(nm[kind] ?? 'DÜKKÂN', p.accent)
  c.box(2.4, 0.5, 0.05, 0, 2.15, -hd + 0.03, sign, sign)

  const shelf = (x: number, z: number, ry = 0, len = 2.4, items = '#cc4b3a') => {
    const w = len
    c.box(w, 1.35, 0.4, x, 0, z, steel, steel, ry)
    const cols = ['#d34a3a', '#e8b83a', '#3f8f5a', '#3a6bc4', '#f2f2f0', '#9a5aa8']
    const sx = Math.cos(ry),
      sz = -Math.sin(ry)
    const nx = Math.sin(ry),
      nz = Math.cos(ry)
    for (let lvl = 0; lvl < 3; lvl++) {
      for (let i = 0; i < Math.floor(w / 0.22); i++) {
        const o = -w / 2 + 0.14 + i * 0.22
        const m = plain(cols[(i * 3 + lvl * 5 + Math.floor(Math.abs(x * 7 + z * 3))) % cols.length], 0.6)
        const ih = 0.18 + ((i + lvl) % 3) * 0.05
        for (const side of [-1, 1]) c.box(0.16, ih, 0.12, x + sx * o + nx * side * 0.1, 0.22 + lvl * 0.43, z + sz * o + nz * side * 0.1, m, m, ry)
      }
    }
    void items
  }

  if (kind === 'market') {
    for (const sx of [-2.6, 0, 2.6]) shelf(sx, 0.4, 0, 2.2)
    shelf(-hw + 0.4, -0.6, Math.PI / 2, 2.4)
    // fridge row on the right wall
    for (let i = 0; i < 3; i++) {
      c.box(0.7, 2.0, 0.7, hw - 0.5, 0, -1.4 + i * 0.85 + 1.6, white, white)
      c.box(0.04, 1.7, 0.6, hw - 0.84, 0.15, -1.4 + i * 0.85 + 1.6, glass, glass)
    }
    // produce crates
    for (let i = 0; i < 4; i++) {
      c.box(0.6, 0.3, 0.45, -3.4 + i * 0.7, 0, 2.6, wood, wood)
      c.sphere(0.16, -3.4 + i * 0.7 - 0.1, 0.42, 2.6, plain(['#d13b2c', '#e8a21c', '#6aa84f', '#c25a9c'][i], 0.7))
      c.sphere(0.16, -3.4 + i * 0.7 + 0.12, 0.42, 2.6, plain(['#d13b2c', '#e8a21c', '#6aa84f', '#c25a9c'][i], 0.7))
    }
  } else if (kind === 'pharmacy') {
    for (const sx of [-2.6, 0, 2.6]) shelf(sx, 0.2, 0, 2.2)
    // green cross sign + display cabinet
    c.box(0.18, 0.7, 0.05, -hw + 0.6, 2.0, -hd + 0.04, acc, acc)
    c.box(0.7, 0.18, 0.05, -hw + 0.6, 2.26, -hd + 0.04, acc, acc)
    c.box(1.6, 1.1, 0.5, hw - 0.9, 0, -hd + 0.6, white, glass)
    // waiting chairs
    for (let i = 0; i < 3; i++) c.box(0.45, 0.45, 0.45, hw - 0.5, 0, 0.8 + i * 0.5, acc, acc)
  } else if (kind === 'bakery') {
    // glass display cases
    for (const sx of [-1.8, 1.8]) {
      c.box(1.8, 0.9, 0.7, sx, 0, 0.6, white, glass)
      for (let i = 0; i < 5; i++) c.sphere(0.12, sx - 0.7 + i * 0.35, 1.0, 0.6, plain(['#c98a3e', '#e0b060', '#a8662a'][i % 3], 0.8))
    }
    for (let i = 0; i < 6; i++) c.box(0.1, 1.5, 0.3, -hw + 0.3, 0.2 + (i % 2) * 0.0, -1 + i * 0.4, wood, wood)
    c.box(0.5, 1.7, 3.0, -hw + 0.4, 0, 0.2, wood, wood)
    for (let r = 0; r < 4; r++) for (let i = 0; i < 6; i++) c.sphere(0.12, -hw + 0.7, 0.35 + r * 0.4, -1.1 + i * 0.5, plain('#d29b52', 0.8))
    // oven
    c.box(1.4, 1.5, 0.7, hw - 1.0, 0, -hd + 0.6, dark, steel)
  } else if (kind === 'cafe' || kind === 'restaurant') {
    const n = kind === 'cafe' ? 4 : 6
    for (let i = 0; i < n; i++) {
      const tx = -3 + (i % 3) * 3,
        tz = 0.3 + Math.floor(i / 3) * 1.7
      c.cyl(0.4, 0.4, 0.05, tx, 0.74, tz, wood, 14)
      c.cyl(0.04, 0.04, 0.74, tx, 0, tz, steel, 6)
      for (const [dx, dz] of [[0.6, 0], [-0.6, 0], [0, 0.6], [0, -0.6]]) c.box(0.36, 0.45, 0.36, tx + dx, 0, tz + dz, acc, acc)
      c.cyl(0.05, 0.05, 0.1, tx, 0.79, tz, white, 8)
    }
    // espresso machine / kitchen pass on the counter
    c.box(0.7, 0.45, 0.4, -0.7, 1.06, cz, steel, steel)
    c.box(0.4, 0.4, 0.3, 0.2, 1.06, cz, dark, steel)
    // wall shelf of cups / bottles
    for (let i = 0; i < 9; i++) c.cyl(0.05, 0.05, 0.2, -2 + i * 0.5, 1.7, -hd + 0.25, plain(['#e8e0d0', '#7a5232', '#2f6b4f'][i % 3], 0.7), 8)
    c.box(4.6, 0.04, 0.3, 0, 1.65, -hd + 0.25, wood, wood)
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
    for (let r = 0; r < 3; r++) {
      const rx = -3 + r * 2.4
      c.cyl(0.02, 0.02, 1.4, rx, 0, 0.4, steel, 6)
      c.box(1.8, 0.03, 0.03, rx, 1.4, 0.4, steel, steel)
      for (let i = 0; i < 9; i++) c.box(0.05, 0.7, 0.4, rx - 0.8 + i * 0.2, 0.65, 0.4, plain((kind === 'fan' ? ['#6d1429', '#f4f1ea', '#6d1429', '#f4f1ea', '#1b1c20'] : ['#c0392b', '#2c5f8a', '#e6d9b8', '#222', '#6b8e5a'])[(i + r) % 5], 0.9), plain('#999'))
    }
    if (kind === 'fan') {
      for (const [j, k] of [0, 1, 2].entries()) {
        c.add(new THREE.PlaneGeometry(1.15, 1.35), kitPoster(k, false), c.place(-hw + 0.06, 2.05, -1.7 + j * 1.5, Math.PI / 2))
        c.add(new THREE.PlaneGeometry(1.15, 1.35), kitPoster(k, true), c.place(hw - 0.06, 2.05, 0.2 + j * 1.2, -Math.PI / 2))
      }
      for (let i = 0; i < 5; i++) c.sphere(0.13, -3.9 + (i % 3) * 0.3, 0.14 + Math.floor(i / 3) * 0.22, 1.9, plain(i % 2 ? '#6d1429' : '#f4f4f0', 0.5))
    }
    c.box(0.06, 1.8, 0.9, hw - 0.1, 0.1, 1.0, steel, new THREE.MeshBasicMaterial({ color: '#cfe3ef', toneMapped: false }))
    c.box(1.1, 2.1, 1.1, hw - 0.9, 0, -hd + 0.8, acc, acc)
    shelf(-hw + 0.4, -0.4, Math.PI / 2, 2.4)
  }
  c.build(g, false)
  const light = new THREE.PointLight('#fff2d6', 5, 14, 1.6)
  light.position.set(0, h - 0.5, 0)
  g.add(light)
  g.add(new THREE.HemisphereLight('#fff6ea', '#8a7a68', 0.5))
  g.position.set(SHOP_IN.x, 0, SHOP_IN.z)
  g.visible = false
  return { group: g, inX: SHOP_IN.x, inZ: SHOP_IN.z + hd - 1.1, counterX: SHOP_IN.x, counterZ: SHOP_IN.z + cz + 0.9, doorX: SHOP_IN.x, doorZ: SHOP_IN.z + hd - 0.6 }
}

export function buildShopInteriors(): Map<ShopKind, ShopInterior> {
  const m = new Map<ShopKind, ShopInterior>()
  for (const k of INTERIOR_KINDS) m.set(k, k === 'mall' ? buildMallInterior() : room(k))
  return m
}
