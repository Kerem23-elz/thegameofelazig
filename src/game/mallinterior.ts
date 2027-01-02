import { Glow, Lamp } from '../graphics/lightPool'
import * as THREE from 'three'
import { gondola, loaf, till } from './goods'
import { Collector, plain } from './landmarkmodels'
import { cardFoliage } from './props'
import { BRANDS, type Brand } from './malldata'
import type { ShopInterior } from './interiors'
import { bag, dummy, folded, rail, shoes, type WearSet } from './garments'
import type { Post, Visitor } from './service'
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
  const staff: Post[] = []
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
    staff.push({ x: MALL_IN.x + sx - side * 0.2, z: MALL_IN.z + zc + 0.5, yaw: (-side * Math.PI) / 2, shirt: b.bg, seed: k * 577 + 31 })
    counters.push({ x: MALL_IN.x + cx - side * 1.1, z: MALL_IN.z + zc, brand: b })
    // back wall: product shelves in the brand colour, a promo poster, and a price-board
    // what stands on them is what the shop sells
    const ry0 = (-side * Math.PI) / 2,
      xs = xb - side * 0.34
    const wears: WearSet = b.id === 'elazigspor' ? 'fan' : k % 3 === 1 ? 'women' : 'men'
    const goods = b.look === 'shelf' && b.id !== 'dr'
    if (goods) gondola(c, xb - side * 0.1, zc, ry0, bay - 1.4, b.kind === 'pharmacy' ? 'pharmacy' : 'market', { both: false, h: 2.1, accent: b.bg, seed: k + 9 })
    for (let lvl = 0; lvl < (goods ? 0 : 3); lvl++) {
      const y = 1.05 + lvl * 0.5
      c.box(0.42, 0.04, bay - 1.2, xb - side * 0.28, y - 0.04, zc, wood, steel)
      for (let j = 0; j < 17; j++) {
        const z = zc - 3.2 + j * 0.4,
          q = j * 5 + lvl * 3 + k
        if (b.look === 'rack') {
          if (lvl === 2) j % 2 ? shoes(c, xs, y, z, ry0 + 0.3, ['#ece9e1', '#23262b', '#7a4a2c', '#2f5d8c'][q % 4]) : bag(c, xs, y, z, ry0, ['#1b1c20', '#6b3a22', '#b08a62', '#7a1f2c'][q % 4])
          else folded(c, xs, y, z, ry0, 3 + (q % 4), b.id === 'elazigspor' ? ['#6d1429', '#f4f1ea', '#1b1c20'] : ['#2c3f5f', '#e9e6de', '#6b8e5a', '#8a2f3a', '#3a3f45', '#c9b48a'], q)
        } else if (b.look === 'sport' && b.id !== 'autoplus') shoes(c, xs, y, z, ry0 + 0.35, ['#e4572e', '#1f6fb2', '#22262b', '#3f9d5a', '#f0ede4', '#f2b632'][q % 6])
        else if (b.look === 'sport') c.cyl(0.07, 0.07, 0.22 + (q % 3) * 0.04, xs, y, z, plain(['#1c1f24', '#c4232b', '#d9a520', '#2b5fa3'][(q >> 1) % 4], 0.45, 0.2), 14)
        else if (b.look === 'tech') {
          // boxed telephones, headphones on their stands
          if (lvl === 1 && j % 2) {
            c.add(new THREE.TorusGeometry(0.085, 0.012, 8, 20, Math.PI), plain('#1b1d21', 0.4), c.place(xs, y + 0.13, z, ry0))
            for (const e of [-0.085, 0.085]) c.cyl(0.04, 0.04, 0.03, xs, y + 0.12, z + e, plain(q % 2 ? '#1b1d21' : '#e8e6e1', 0.5), 14, false, Math.PI / 2)
          } else for (let n = 0; n < 2 + (q % 3); n++) c.box(0.17, 0.05, 0.1, xs, y + n * 0.052, z, plain(['#f4f4f2', '#1b1d21', '#dfe5ea'][(q >> 1) % 3], 0.5), plain('#c9ccd0', 0.5), ry0 + (n % 2) * 0.06)
        } else if (b.look === 'cinema') c.cyl(0.085, 0.06, 0.2, xs, y, z, plain(j % 2 ? '#c4232b' : '#f4efe4', 0.7), 14)
        else if (b.look === 'bank') c.box(0.28, 0.3, 0.07, xs, y, z, plain(['#1f5d43', '#2b2f36', '#8a2a2a'][(q >> 2) % 3], 0.7), plain('#ddd8cc', 0.8))
        else if (b.id === 'dr') for (let n = 0; n < 7; n++) c.box(0.17, 0.21 + ((q + n * 3) % 4) * 0.018, 0.045, xs, y, z - 0.16 + n * 0.052, plain(['#7a2a2a', '#23395b', '#d8c9a3', '#2f5d4a', '#1f1f23', '#c9822b', '#e8e4da'][(q + n * 3) % 7], 0.75))
        else if (b.look === 'cafe') {
          if (b.id === 'starbucks') (q % 3 ? c.cyl(0.04, 0.034, 0.1, xs, y, z, white, 14) : c.cyl(0.06, 0.06, 0.2, xs, y, z, plain('#3b2416', 0.5), 14))
          else if (lvl === 0) j % 2 && loaf(c, xs, y, z, ry0, 1)
          else c.cyl(0.11, 0.07, 0.04 + (q % 4) * 0.02, xs, y, z, plain(b.id === 'sofra' ? '#b4672f' : '#f2ede2', 0.4, b.id === 'sofra' ? 0.7 : 0), 18)
        }
      }
    }
    c.add(new THREE.PlaneGeometry(2.6, 1.0), sign(b.n.toUpperCase() + ' · FIRSAT', b.bg, b.fg), c.place(xb - side * 0.15, 3.0, zc, side > 0 ? -Math.PI / 2 : Math.PI / 2))
    c.add(new THREE.PlaneGeometry(1.2, 0.6), sign('₺ İNDİRİM %30', '#c0392b', '#ffffff'), c.place(xb - side * 0.14, 3.0, zc + 2.15, side > 0 ? -Math.PI / 2 : Math.PI / 2))
    // themed props
    const cols = ['#d34a3a', '#e8b83a', '#3f8f5a', '#3a6bc4', '#f2f2f0', '#9a5aa8', '#1b1c20']
    if (b.look === 'rack') {
      const fan = b.id === 'elazigspor'
      if (fan) {
        cols.splice(0, cols.length, '#6d1429', '#f4f1ea', '#6d1429', '#1b1c20')
        for (const [j, k2] of [0, 1, 0, 1].entries()) c.add(new THREE.PlaneGeometry(1.1, 1.3), kitPoster(k2, j > 1), c.place(xb - side * 0.5, 2.0, zc - 2.7 + j * 1.8, side > 0 ? -Math.PI / 2 : Math.PI / 2))
      }
      for (const [v, dz] of [-3.1, -2.2, 3].entries()) dummy(c, side * (cw + 0.9), zc + dz, ry0 + (v - 1) * 0.25, wears === 'fan' ? 'fan' : v % 2 ? 'women' : 'men', v + k)
      for (let r = 0; r < 2; r++) rail(c, side * (cw + 2.2 + r * 1.9), 1.5, zc, 3.7, 'z', wears === 'fan' ? 'fan' : r ? 'women' : 'men', k + r)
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
    } else if (b.id === 'autoplus') {
      // tyres on their stand, cans of oil
      for (let r = 0; r < 2; r++) for (let j = 0; j < 6; j++) c.add(new THREE.TorusGeometry(0.24, 0.1, 12, 26), dark, c.place(side * (cw + 2.2), 0.36 + r * 0.72, zc - 2 + j * 0.3, Math.PI / 2, 0, 0, 1, 1, 1))
      c.box(1.4, 0.8, 1.6, side * (cw + 3.4), 0, zc + 1.4, acc, acc2)
      for (let j = 0; j < 20; j++) c.box(0.12, 0.26, 0.19, side * (cw + 3.4) - 0.55 + (j % 5) * 0.27, 0.8, zc + 0.8 + Math.floor(j / 5) * 0.38, plain(['#1c1f24', '#d9a520', '#c4232b'][Math.floor(j / 5) % 3], 0.45), plain('#e8e6e1', 0.5))
    } else {
      rail(c, side * (cw + 2.2), 1.5, zc - 1, 2.6, 'z', 'men', k)
      // balls in a cage, bicycles of the children's range
      for (let j = 0; j < 14; j++) c.sphere(0.115, side * (cw + 3.9) + ((j % 3) - 1) * 0.24, 0.16 + Math.floor(j / 6) * 0.2, zc + 1.2 + (Math.floor(j / 3) % 2) * 0.24, plain(['#f4f4f0', '#e4572e', '#2b2b2b', '#f2b632'][j % 4], 0.5))
      for (const ex of [-0.42, 0.42]) for (const ez of [-0.2, 0.44]) c.cyl(0.012, 0.012, 0.9, side * (cw + 3.9) + ex, 0, zc + 1.2 + ez, steel, 6)
      for (const y of [0.45, 0.9]) for (const ez of [-0.2, 0.44]) c.box(0.84, 0.014, 0.014, side * (cw + 3.9), y, zc + 1.2 + ez, steel, steel)
      for (const [v, dz] of [-3, 3].entries()) dummy(c, side * (cw + 0.9), zc + dz, ry0, 'men', v + 3)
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
    staff,
    // people strolling along the hall
    visitors: Array.from({ length: 10 }, (_, i): Visitor => {
      const x = MALL_IN.x + (i % 2 ? 1 : -1) * (4.3 + (i % 3) * 0.45),
        z = MALL_IN.z - 20 + i * 4.3
      return { x, z, yaw: i % 2 ? Math.PI / 2 : -Math.PI / 2, shirt: '#888', seed: 900 + i * 31, way: [x, z, x, z + 9 - (i % 4) * 5, x, z + 3] }
    }),
  }
}
