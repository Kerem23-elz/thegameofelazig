import { Glow, Lamp } from '../graphics/lightPool'
import * as THREE from 'three'
import { gondola, till } from './goods'
import { Collector, plain } from './landmarkmodels'
import { cardFoliage } from './props'
import { BRANDS, type Brand } from './malldata'
import type { ShopInterior } from './interiors'
import { makeClerk } from './humans'
import { kitPoster } from './kit'

/** The shopping-mall hall lives far outside the city next to the shop rooms. One hall serves every mall. */
export const MALL_IN = { x: 8400, z: 7000, hw: 13, hd: 28, h: 7.2, cw: 6, bay: 8 }

export interface MallCounter {
  x: number
  z: number
  brand: Brand
}

function sign(text: string, bg: string, fg: string): THREE.MeshBasicMaterial {
  const cv = document.createElement('canvas')
  cv.width = 512
  cv.height = 96
  const c = cv.getContext('2d')!
  c.fillStyle = bg
  c.fillRect(0, 0, 512, 96)
  c.fillStyle = fg
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  let size = 62
  do {
    c.font = `800 ${size}px Arial`
    size -= 3
  } while (c.measureText(text).width > 470 && size > 18)
  c.fillText(text, 256, 52)
  const t = new THREE.CanvasTexture(cv)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 4
  return new THREE.MeshBasicMaterial({ map: t, toneMapped: false })
}

export function buildMallInterior(): ShopInterior & { counters: MallCounter[] } {
  const g = new THREE.Group()
  const c = new Collector()
  const { hw, hd, h, cw, bay } = MALL_IN
  const floorA = plain('#d9d2c4', 0.28)
  const floorB = plain('#b9b0a0', 0.3)
  const wall = plain('#efebe3', 0.9)
  const ceil = plain('#f6f4ef', 0.95)
  const steel = plain('#b8bec4', 0.35, 0.6)
  const dark = plain('#2a2d31', 0.6)
  const wood = plain('#8a6040', 0.7)
  const white = plain('#f3f3f1', 0.6)
  const lamp = new THREE.MeshBasicMaterial({ color: '#fffbe8', toneMapped: false })
  const glass = new THREE.MeshStandardMaterial({ color: '#bfe2ff', transparent: true, opacity: 0.28, roughness: 0.05, metalness: 0.6, depthWrite: false })

  // ---- hall shell ----
  c.box(hw * 2, 0.1, hd * 2, 0, -0.1, 0, floorA, floorA)
  for (let i = 0; i < 14; i++) c.box(cw * 2 - 1, 0.01, 0.35, 0, 0.005, -hd + 2 + i * 4, floorB, floorB) // tile bands
  c.box(0.3, 0.012, hd * 2, 0, 0.006, 0, floorB, floorB)
  c.box(hw * 2, 0.1, hd * 2, 0, h, 0, ceil, ceil)
  c.box(hw * 2, h, 0.2, 0, 0, -hd - 0.1, wall, wall)
  c.box(hw * 2, h, 0.2, 0, 0, hd + 0.1, wall, wall)
  c.box(0.2, h, hd * 2, -hw - 0.1, 0, 0, wall, wall)
  c.box(0.2, h, hd * 2, hw + 0.1, 0, 0, wall, wall)
  // skylight strips along the corridor
  for (let i = 0; i < 7; i++) c.box(2.4, 0.06, 6, 0, h - 0.06, -hd + 5 + i * 8, lamp, lamp)
  for (const sx of [-1, 1]) for (let i = 0; i < 14; i++) c.box(0.8, 0.05, 2.6, sx * (cw + 3.5), h - 0.05, -hd + 2 + i * 4, lamp, lamp)

  // ---- entrance (z = +hd): glass doors + canopy sign ----
  c.box(5, 3.2, 0.06, 0, 0, hd - 0.04, glass, glass)
  c.box(0.12, 3.2, 0.12, -2.5, 0, hd - 0.04, steel, steel)
  c.box(0.12, 3.2, 0.12, 2.5, 0, hd - 0.04, steel, steel)
  c.box(0.12, 3.2, 0.12, 0, 0, hd - 0.04, steel, steel)

  // ---- 12 store bays, 6 per side ----
  const counters: MallCounter[] = []
  const nb = Math.floor((hd * 2) / bay)
  BRANDS.forEach((b, k) => {
    const side = k % 2 ? 1 : -1
    const i = Math.floor(k / 2)
    const zc = -hd + bay / 2 + i * bay
    const xo = side * (cw + 0.05)
    const xb = side * (hw - 0.1)
    const acc = plain(b.bg, 0.6)
    const acc2 = plain(b.fg, 0.6)
    // bay floor tint, back wall band, partitions
    c.box(hw - cw, 0.02, bay - 0.2, side * (cw + (hw - cw) / 2), 0.01, zc, acc, acc)
    c.box(0.12, 2.6, bay - 0.2, xb, 1.2, zc, acc, acc)
    for (const dz of [-bay / 2, bay / 2]) c.box(hw - cw, h, 0.16, side * (cw + (hw - cw) / 2), 0, zc + dz, wall, wall)
    // storefront header with the brand sign over the opening
    c.box(0.3, h - 3.6, bay - 0.2, xo, 3.6, zc, wall, wall)
    const sm = sign(b.n, b.bg, b.fg)
    c.add(new THREE.PlaneGeometry(bay - 1.2, 1.4), sm, c.place(xo - side * 0.18, 4.5, zc, side > 0 ? -Math.PI / 2 : Math.PI / 2))
    // bay lights
    c.box(2.4, 0.05, 1.2, side * (cw + 3.2), h - 0.05, zc, lamp, lamp)
    // counter at the back wall + cashier
    const cx = side * (hw - 1.8)
    c.box(0.8, 1.05, 3.4, cx, 0, zc, wood, steel)
    c.box(0.9, 0.05, 3.5, cx, 1.05, zc, white, white)
    till(c, cx, 1.1, zc - 0.9, (-side * Math.PI) / 2)
    const sx = cx + side * 0.9
    const clerk = makeClerk(k * 577 + 31, b.bg)
    clerk.position.set(sx - side * 0.2, 0, zc + 0.5)
    clerk.rotation.y = (-side * Math.PI) / 2
    g.add(clerk)
    counters.push({ x: MALL_IN.x + cx - side * 1.1, z: MALL_IN.z + zc, brand: b })
    // back wall: product shelves in the brand colour, a promo poster, and a price-board
    const cols0 = ['#d34a3a', '#e8b83a', '#3f8f5a', '#3a6bc4', '#f2f2f0', '#9a5aa8', '#1b1c20']
    for (let lvl = 0; lvl < 3; lvl++) {
      c.box(0.35, 0.05, bay - 1.2, xb - side * 0.3, 1.0 + lvl * 0.5, zc, steel, steel)
      for (let j = 0; j < 9; j++) c.box(0.25, 0.32, 0.55, xb - side * 0.3, 1.05 + lvl * 0.5, zc - 3.2 + j * 0.8, plain(cols0[(j + lvl * 2 + k) % cols0.length], 0.6), plain('#999'))
    }
    c.add(new THREE.PlaneGeometry(2.6, 1.0), sign(b.n.toUpperCase() + ' · FIRSAT', b.bg, b.fg), c.place(xb - side * 0.15, 3.0, zc, side > 0 ? -Math.PI / 2 : Math.PI / 2))
    c.add(new THREE.PlaneGeometry(1.2, 0.6), sign('₺ İNDİRİM %30', '#c0392b', '#ffffff'), c.place(cx - side * 0.5, 2.55, zc + 1.4, side > 0 ? -Math.PI / 2 : Math.PI / 2))
    // themed props
    const cols = ['#d34a3a', '#e8b83a', '#3f8f5a', '#3a6bc4', '#f2f2f0', '#9a5aa8', '#1b1c20']
    if (b.look === 'rack') {
      const fan = b.id === 'elazigspor'
      if (fan) {
        cols.splice(0, cols.length, '#6d1429', '#f4f1ea', '#6d1429', '#1b1c20')
        for (const [j, k2] of [0, 1, 0, 1].entries()) c.add(new THREE.PlaneGeometry(1.1, 1.3), kitPoster(k2, j > 1), c.place(xb - side * 0.5, 2.0, zc - 2.7 + j * 1.8, side > 0 ? -Math.PI / 2 : Math.PI / 2))
      }
      for (const dz of [-2.8, 2.8]) {
        const mx = side * (cw + 1.2)
        c.cyl(0.22, 0.26, 0.7, mx, 0.55, zc + dz, acc, 10)
        c.cyl(0.2, 0.3, 0.65, mx, 0.0, zc + dz, plain('#2a2d33'), 10)
        c.sphere(0.12, mx, 1.4, zc + dz, plain('#e8e2d6', 0.6))
        c.cyl(0.03, 0.03, 1.2, mx, 0, zc + dz, steel, 6)
      }
      for (let r = 0; r < 2; r++) {
        const rx = side * (cw + 2.2 + r * 2.4)
        c.cyl(0.02, 0.02, 1.5, rx, 0, zc - 1.8, steel, 6)
        c.cyl(0.02, 0.02, 1.5, rx, 0, zc + 1.8, steel, 6)
        c.box(0.03, 0.03, 3.6, rx, 1.5, zc, steel, steel)
        for (let j = 0; j < 14; j++) c.box(0.4, 0.8, 0.05, rx, 0.65, zc - 1.6 + j * 0.25, plain(cols[(j + k) % cols.length], 0.9), plain('#999'))
      }
      c.box(0.06, 2.0, 1.2, side * (hw - 0.3), 0.1, zc - 2.6, steel, new THREE.MeshBasicMaterial({ color: '#cfe3ef', toneMapped: false }))
    } else if (b.look === 'shelf') {
      for (let r = 0; r < 2; r++) {
        const rx = side * (cw + 2.6 + r * 2.6)
        if (b.id === 'dr') {
          // books: thin spines, standing close together
          c.box(0.08, 1.6, 5, rx, 0, zc, wood, wood)
          for (let lvl = 0; lvl < 4; lvl++) {
            c.box(0.5, 0.025, 5, rx, 0.08 + lvl * 0.38, zc, wood, wood)
            for (const q of [-1, 1]) for (let j = 0; j < 80; j++) if ((j * 7 + lvl) % 13) c.box(0.16, 0.22 + ((j * 5) % 4) * 0.02, 0.045, rx + q * 0.14, 0.105 + lvl * 0.38, zc - 2.42 + j * 0.061, plain(cols[(j * 5 + lvl * 3 + (j >> 3)) % cols.length], 0.75))
          }
          continue
        }
        gondola(c, rx, zc, Math.PI / 2, 5, b.kind === 'pharmacy' ? 'pharmacy' : 'market', { h: 1.6, accent: b.bg, seed: k })
      }
    } else if (b.look === 'tech') {
      for (let r = 0; r < 3; r++) {
        const rx = side * (cw + 2.2 + r * 1.8)
        c.box(1.0, 0.9, 5, rx, 0, zc, white, white)
        for (let j = 0; j < 5; j++) c.box(0.5, 0.3, 0.03, rx, 1.0, zc - 2 + j, dark, new THREE.MeshBasicMaterial({ color: '#8fd0ff', toneMapped: false }))
      }
      c.box(0.2, 2.4, 6, side * (hw - 0.3), 0.4, zc, dark, new THREE.MeshBasicMaterial({ color: '#7fc7ff', toneMapped: false }))
    } else if (b.look === 'cafe') {
      for (let r = 0; r < 2; r++) for (let j = 0; j < 2; j++) {
        const tx = side * (cw + 2.2 + r * 2.4),
          tz = zc - 1.6 + j * 3.2
        c.cyl(0.4, 0.4, 0.05, tx, 0.74, tz, wood, 14)
        c.cyl(0.04, 0.04, 0.74, tx, 0, tz, steel, 6)
        for (const [dx, dz] of [[0.6, 0], [-0.6, 0]]) c.box(0.36, 0.45, 0.36, tx + dx, 0, tz + dz, acc, acc)
      }
      c.box(0.6, 0.5, 1.4, cx, 1.1, zc + 1.0, steel, steel)
    } else if (b.look === 'cinema') {
      for (let j = 0; j < 4; j++) c.box(0.06, 2.4, 1.4, side * (hw - 0.25), 0.5, zc - 2.4 + j * 1.6, dark, new THREE.MeshBasicMaterial({ color: ['#ff6a3d', '#3da5ff', '#ffd23f', '#9a5aff'][j], toneMapped: false }))
      for (let j = 0; j < 4; j++) c.box(0.8, 0.5, 0.7, side * (cw + 2.4), 0, zc - 2.4 + j * 1.6, acc, acc)
    } else if (b.look === 'bank') {
      for (let j = 0; j < 2; j++) {
        c.box(0.7, 1.7, 0.6, side * (cw + 1.4), 0, zc - 1.5 + j * 3, dark, steel)
        c.box(0.04, 0.3, 0.45, side * (cw + 1.4) - side * 0.35, 1.25, zc - 1.5 + j * 3, new THREE.MeshBasicMaterial({ color: '#7fe3a6', toneMapped: false }), dark)
      }
    } else {
      for (let r = 0; r < 2; r++) {
        const rx = side * (cw + 2.4 + r * 2.4)
        c.box(1.4, 0.9, 1.4, rx, 0, zc - 1.2, acc, acc2)
        c.box(1.4, 0.9, 1.4, rx, 0, zc + 1.2, acc2, acc)
      }
      for (let j = 0; j < 4; j++) c.cyl(0.4, 0.4, 0.1, side * (cw + 3.4), 0.0 + j * 0.0, zc - 2.7 + j * 1.8, dark, 12)
    }
  })

  // ---- atrium furniture: planters with trees, benches, fountain, info desk ----
  const planter = (x: number, z: number) => {
    c.box(1.6, 0.7, 1.6, x, 0, z, plain('#9a8f7c', 0.9), plain('#4a3a28', 0.95))
    const { geo, mat } = cardFoliage('round', ['#4f8a3a', '#5d8a3c', '#6b9444'][Math.floor(Math.abs(x * 3 + z) % 3)])
    c.cyl(0.1, 0.14, 2.2, x, 0.6, z, plain('#5b4331'), 6)
    c.add(geo, mat, c.place(x, 2.6, z, x * 0.7, 0, 0, 1.6, 1.4, 1.6))
  }
  for (let i = 0; i < 4; i++) {
    planter(-3.2, -17 + i * 11)
    planter(3.2, -12 + i * 11)
  }
  for (let i = 0; i < 4; i++) for (const sx of [-1, 1]) {
    const z = -14 + i * 9.6
    c.box(0.5, 0.45, 1.8, sx * 1.4, 0, z, wood, steel)
    c.box(0.12, 0.45, 1.8, sx * 1.4 + sx * 0.22, 0.45, z, wood, steel)
  }
  // fountain at the centre
  c.cyl(2.0, 2.2, 0.5, 0, 0, 2, plain('#a8a193', 0.8), 24)
  c.cyl(1.7, 1.7, 0.08, 0, 0.5, 2, plain('#59a6d6', 0.1, 0.2), 24)
  c.cyl(0.18, 0.25, 1.6, 0, 0.5, 2, steel, 10)
  // information desk
  c.box(2.6, 1.0, 1.0, 0, 0, -hd + 3.2, plain('#2f3a46', 0.6), steel)
  c.box(2.7, 0.05, 1.1, 0, 1.0, -hd + 3.2, white, white)
  c.sign = () => undefined
  c.add(new THREE.PlaneGeometry(3, 0.5), sign('BİLGİ · KAT PLANI', '#1d4f91', '#ffffff'), c.place(0, 2.0, -hd + 3.75, Math.PI))
  // end wall mural + exit sign
  c.add(new THREE.PlaneGeometry(12, 3.2), sign('ELAZIĞ · HARPUT · HAZAR · FIRAT', '#2b3a4e', '#ffd23f'), c.place(0, 3.2, -hd + 0.05))
  c.add(new THREE.PlaneGeometry(2.4, 0.4), sign('ÇIKIŞ ↓', '#0c6b3a', '#ffffff'), c.place(0, 3.5, hd - 0.1, Math.PI))
  void nb

  c.build(g, false)
  // lighting: the engine switches the sun off indoors, so the hall brings its own
  for (const lz of [-22, -11, 0, 11, 22]) {
    const l = new Lamp('#fff2d6', 22, 26, 1.5)
    l.position.set(0, h - 0.8, lz)
    g.add(l)
  }
  g.add(new Glow('#fff6ea', '#a09580', 1.0))
  g.position.set(MALL_IN.x, 0, MALL_IN.z)
  g.visible = false
  return {
    group: g,
    inX: MALL_IN.x,
    inZ: MALL_IN.z + hd - 6.4,
    counterX: 1e9,
    counterZ: 1e9,
    doorX: MALL_IN.x,
    doorZ: MALL_IN.z + hd - 0.8,
    counters,
  }
}
