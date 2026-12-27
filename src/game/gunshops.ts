import * as THREE from 'three'
import type { Heightfield } from './data'
import type { BuildingIndex, RoadIndex } from './roadnet'
import { Collector, plain } from './landmarkmodels'
import { makeCanvas } from './util'
import { kitPoster } from './kit'
import { FAN_ITEMS, type Item, type ShopKind } from './shopdata'
import type { Shop } from './shops'

export const GUN_ITEMS: Item[] = [
  { id: 'w:smg', n: 'Hafif makineli', d: 'Seri atış · 90 mermiyle', p: 2400, fx: { t: 'weapon', id: 'smg' } },
  { id: 'w:shotgun', n: 'Pompalı tüfek', d: 'Yakın mesafede çok güçlü · 18 fişekle', p: 1800, fx: { t: 'weapon', id: 'shotgun' } },
  { id: 'w:rpg', n: 'Roketatar', d: 'Araç ve helikoptere karşı · 3 roketle', p: 7500, fx: { t: 'weapon', id: 'rpg' } },
  { id: 'a:pistol', n: 'Tabanca mermisi', d: '36 adet', p: 90, fx: { t: 'ammo', id: 'pistol' } },
  { id: 'a:smg', n: 'Makineli mermisi', d: '90 adet', p: 220, fx: { t: 'ammo', id: 'smg' } },
  { id: 'a:shotgun', n: 'Av fişeği', d: '18 adet', p: 160, fx: { t: 'ammo', id: 'shotgun' } },
  { id: 'a:rpg', n: 'Roket', d: '3 adet', p: 1500, fx: { t: 'ammo', id: 'rpg' } },
  { id: 'v:armor', n: 'Çelik yelek', d: 'Hasarın dörtte üçünü emer', p: 600, fx: { t: 'armor' } },
  { id: 'v:med', n: 'İlk yardım çantası', d: 'Canı tamamen doldurur', p: 150, fx: { t: 'heal' } },
]

interface Roadside {
  id: number
  sign: string
  kind: ShopKind
  items?: Item[]
  greet?: string[]
  who: string
  role: string
  shirt: string
  wall: string
  band: string
  ink: string
  look: 'gun' | 'fan' | 'junk'
  targets: [string, number, number][]
}
const SETS: Roadside[] = [
  { id: 210000, sign: 'AV BAYİİ · SİLAH', kind: 'market', items: GUN_ITEMS, greet: ['Hoş geldin. Ne lazım?', 'Ruhsat işini sonra konuşuruz…', 'Yelek almadan çıkma derim.'], who: 'Hamit Usta', role: 'Av bayii', shirt: '#3d4a2c', wall: '#5b6a4c', band: '#20301f', ink: '#e8b93a', look: 'gun', targets: [['Merkez Av Bayii', 0, 0], ['Stadyum Av Bayii', -2300, 560], ['Harput Av Bayii', 2100, -2900], ['Sanayi Av Bayii', 2200, 700]] },
  { id: 220000, sign: 'ELAZIĞSPOR STORE', kind: 'fan', items: FAN_ITEMS, who: 'Gakgoş Murat', role: 'Mağaza görevlisi', shirt: '#6d1429', wall: '#efe9dd', band: '#6d1429', ink: '#ffffff', look: 'fan', targets: [['Elazığspor Store · Stadyum', -2396, 498], ['Elazığspor Store · Merkez', -1005, -83]] },
  { id: 225000, sign: 'EMANETÇİ · 2. EL ALIM SATIM', kind: 'fence', who: 'Cemal Abi', role: 'Emanetçi', shirt: '#3a3a3a', wall: '#8d7f6c', band: '#2a2723', ink: '#e2c27a', look: 'junk', targets: [['Emanetçi Cemal', 700, 300]] },
]

/** small roadside shops on free plots: "Av Bayii" on free roadside plots in four parts of the map */
export function buildGunShops(hf: Heightfield, roads: RoadIndex, bIndex: BuildingIndex): { group: THREE.Group; shops: Shop[] } {
  const group = new THREE.Group()
  group.name = 'gunshops'
  const shops: Shop[] = []
  for (const set of SETS) {
  const [cv, g] = makeCanvas(1024, 160)
  g.fillStyle = set.band
  g.fillRect(0, 0, 1024, 160)
  g.fillStyle = set.ink
  g.fillRect(0, 144, 1024, 16)
  g.font = '800 100px Arial'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  while (g.measureText(set.sign).width > 960) g.font = `800 ${parseInt(g.font.split(' ')[1]) - 4}px Arial`
  g.fillText(set.sign, 512, 76)
  const tex = new THREE.CanvasTexture(cv)
  tex.colorSpace = THREE.SRGBColorSpace
  const signM = new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: '#ffffff', emissiveIntensity: 0.35, roughness: 0.6 })
  const W = 9,
    D = 6,
    H = 4
  const free = (x: number, z: number, fx: number, fz: number) => {
    for (const a of [-W / 2, 0, W / 2]) for (const b of [-D / 2, 0, D / 2, D / 2 + 1.4]) {
      const px = x + fz * a + fx * b,
        pz = z - fx * a + fz * b
      if (bIndex.insideAny(px, pz, 0.8) || roads.surface(px, pz) >= 0 || hf.inLake(px, pz, 5)) return false
    }
    return true
  }
  set.targets.forEach(([n, tx, tz], i) => {
    let done = false
    for (let r = 25; r < 900 && !done; r += 18)
      for (let k = 0; k < 14 && !done; k++) {
        const a = (k / 14) * 6.283 + r
        const q = roads.nearest(tx + Math.cos(a) * r, tz + Math.sin(a) * r, 40)
        if (!q) continue
        for (const s of [-1, 1]) {
          const nx = -q.tz * s,
            nz = q.tx * s
          const off = q.hw + 3.4 + D / 2
          const x = q.x + nx * off,
            z = q.z + nz * off
          const fx = -nx,
            fz = -nz
          if (!free(x, z, fx, fz)) continue
          const y = Math.max(...[-1, 1].flatMap((p) => [-1, 1].map((o) => hf.at(x + (fz * p * W) / 2 + (fx * o * D) / 2, z - (fx * p * W) / 2 + (fz * o * D) / 2))))
          if (y - hf.at(x, z) > 1.2) continue
          const c = new Collector()
          const wall = plain(set.wall, 0.9),
            dark = plain('#1c2126', 0.4, 0.4),
            stone = plain('#8d877a', 0.95)
          c.box(W + 0.6, 2.4, D + 0.6, 0, -2.3, 0, stone, stone)
          c.box(W, H, D, 0, 0.1, 0, wall, plain('#4a4d4f'))
          c.box(W + 0.3, 0.35, D + 0.3, 0, H + 0.1, 0, dark, dark)
          c.box(3.2, 2.1, 0.12, -2.4, 0.8, D / 2, plain('#8fb4cc', 0.1, 0.7), dark)
          c.box(3.2, 2.1, 0.12, 2.6, 0.8, D / 2, plain('#8fb4cc', 0.1, 0.7), dark)
          c.box(1.2, 2.4, 0.16, 0, 0.1, D / 2, plain('#5a3d24', 0.6), dark)
          c.box(W, 0.12, 1.3, 0, 3.05, D / 2 + 0.6, plain(set.band), plain(set.band))
          c.add(new THREE.PlaneGeometry(W - 0.6, 1.0), signM, c.place(0, 3.68, D / 2 + 0.08))
          // crossed rifles in the window
          if (set.look === 'fan') for (const [q2, v] of [-3.3, -1.9, 1.9, 3.3].entries()) c.add(new THREE.PlaneGeometry(1.25, 1.5), kitPoster(q2 % 3, false), c.place(v, 1.85, D / 2 + 0.1))
          else if (set.look === 'junk') for (let q2 = 0; q2 < 8; q2++) c.box(0.5 + (q2 % 3) * 0.2, 0.35 + (q2 % 4) * 0.18, 0.4, -3.9 + (q2 > 3 ? 4.9 : 0) + (q2 % 4) * 0.8, 0.1, D / 2 + 0.5, plain(['#6b4a2f', '#8a8f94', '#3b4a5a', '#a0522d'][q2 % 4], 0.7), dark)
          else for (const v of [-2.4, 2.6]) for (const t of [-0.6, 0.6]) c.add(new THREE.BoxGeometry(2.4, 0.1, 0.06), dark, c.place(v, 1.85, D / 2 + 0.1, 0, 0, t))
          const gg = new THREE.Group()
          c.build(gg)
          gg.position.set(x, y, z)
          gg.rotation.y = Math.atan2(fx, fz)
          group.add(gg)
          const hx = (fz * W) / 2,
            hz = (-fx * W) / 2,
            bx = (fx * D) / 2,
            bz = (fz * D) / 2
          bIndex.addSolid([x + hx + bx, z + hz + bz, x - hx + bx, z - hz + bz, x - hx - bx, z - hz - bz, x + hx - bx, z + hz - bz])
          const dx = x + fx * (D / 2 + 1.3),
            dz = z + fz * (D / 2 + 1.3)
          shops.push({ id: set.id + i, n, kind: set.kind, x: dx, z: dz, fuel: false, items: set.items, greet: set.greet, npc: { x: dx, z: dz, yaw: 0, name: set.who, role: set.role, shopId: set.id + i, shirt: set.shirt, coat: false, female: false, scarf: false, skin: 1, hair: 1 } })
          done = true
          break
        }
      }
  })
  }
  return { group, shops }
}
