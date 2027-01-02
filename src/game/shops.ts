import { crate, flatBread, harputPlate, loaf, row as packs, simit } from './goods'
import * as THREE from 'three'
import { mulberry, type Heightfield, type PoiData, type WorldData } from './data'
import type { BuildingIndex, RoadIndex } from './roadnet'
import { Collector, plain, recorder } from './landmarkmodels'
import { later } from './streaming'
import { brandFor, signMaterial } from './signage'
import { makeCanvas } from './util'
import { FIRST, LAST, ROLE, type ShopKind } from './shopdata'

export interface NpcDef {
  x: number
  z: number
  yaw: number
  name: string
  role: string
  shopId: number
  shirt: string
  coat: boolean
  female: boolean
  scarf: boolean
  skin: number
  hair: number
  /** on a stool, height of the ground given by the seat */
  sit?: boolean
  y?: number
  /** stays at a window and waves with this arm: 0 right, 1 left */
  wave?: 0 | 1
  /** can be called to from this much further away */
  reach?: number
  lines?: string[]
  hairHex?: string
  jacket?: string
  old?: boolean
}

export interface Shop {
  id: number
  n: string
  kind: ShopKind
  x: number // interaction point (world)
  z: number
  npc: NpcDef
  fuel: boolean
  /** mall counters: brand catalog and greetings replace the per-kind defaults */
  items?: import('./shopdata').Item[]
  greet?: string[]
  /** chain under an apartment block: fittings and colours of its room */
  look?: import('./chains').Chain['look']
  bg?: string
  fg?: string
  /** footprint: the door counts anywhere along its walls (shopping malls) */
  poly?: number[]
}

export interface ShopsResult {
  group: Group
  shops: Shop[]
  npcs: NpcDef[]
  fuelStops: { x: number; z: number; name: string }[]
  handled: Set<PoiData>
  skipBuildings: Set<number>
  update(night: number, fx: number, fz: number): void
}
type Group = THREE.Group

const KIND: Record<string, ShopKind> = { pharmacy: 'pharmacy', supermarket: 'market', convenience: 'market', bakery: 'bakery', cafe: 'cafe', restaurant: 'restaurant', fast_food: 'restaurant', bank: 'bank', clothes: 'clothes', fuel: 'fuel' }

const awnCache = new Map<string, THREE.MeshStandardMaterial>()
function awning(hex: string): THREE.MeshStandardMaterial {
  let m = awnCache.get(hex)
  if (!m) {
    const [cv, c] = makeCanvas(128, 32)
    for (let i = 0; i < 8; i++) {
      c.fillStyle = i % 2 ? '#f4f1ea' : hex
      c.fillRect(i * 16, 0, 16, 32)
    }
    const t = new THREE.CanvasTexture(cv)
    t.colorSpace = THREE.SRGBColorSpace
    m = new THREE.MeshStandardMaterial({ map: t, roughness: 0.85, side: THREE.DoubleSide })
    awnCache.set(hex, m)
  }
  return m
}

const glowMat = new THREE.MeshStandardMaterial({ color: '#f1e6cf', emissive: new THREE.Color('#ffd89a'), emissiveIntensity: 0.15, roughness: 0.9 })
const glassMat = new THREE.MeshStandardMaterial({ color: '#a9cbe0', metalness: 0.7, roughness: 0.06, transparent: true, opacity: 0.38, depthWrite: false })
const lampMat = new THREE.MeshBasicMaterial({ color: '#fff3d0', toneMapped: false })
const greenGlow = new THREE.MeshStandardMaterial({ color: '#1fbf5a', emissive: new THREE.Color('#19e060'), emissiveIntensity: 0.6, roughness: 0.4 })

function mkCollector(kind: string): Collector {
  const c = new Collector()
  c.sign = (text, w, h, x, y, z, ry) => {
    c.add(new THREE.PlaneGeometry(w, h), signMaterial(text, kind), mat(x, y, z, ry))
  }
  return c
}
const V = new THREE.Vector3()
const Q = new THREE.Quaternion()
const E = new THREE.Euler()
const mat = (x: number, y: number, z: number, ry = 0, rx = 0) => new THREE.Matrix4().compose(V.set(x, y, z), Q.setFromEuler(E.set(rx, ry, 0, 'YXZ')), new THREE.Vector3(1, 1, 1))
const put = (c: Collector, g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, ry = 0, rx = 0) => c.add(g, m, mat(x, y, z, ry, rx))

function product(c: Collector, kind: ShopKind, w: number, rnd: () => number, x: number, y: number, z: number) {
  // goods on shelves inside the display bay
  const cols = kind === 'pharmacy' ? ['#f4f4f0', '#2ea35a', '#dfe9e4', '#f0f0f0'] : kind === 'bakery' ? ['#b8803c', '#d9a65a', '#8a5a2b'] : kind === 'cafe' ? ['#e9a7b6', '#8a5a3a', '#f2e0c0'] : kind === 'bank' ? ['#2b4f8c', '#e8e8e8'] : ['#d9382c', '#f0b429', '#3c9a4d', '#2f6fb5', '#f2f2f2', '#9b59b6']
  const real = kind === 'market' || kind === 'pharmacy' || kind === 'bakery' || kind === 'restaurant'
  for (let row = 0; row < 3; row++) {
    c.box(w, 0.04, 0.4, x, y + 0.55 + row * 0.55, z + 0.3, plain('#8b6b45'), plain('#8b6b45'))
    for (let i = 0; i < Math.floor(w / 0.22); i++) {
      const col = cols[Math.floor(rnd() * cols.length)]
      const bw = 0.14 + rnd() * 0.06,
        bh = 0.2 + rnd() * 0.12
      if (real) continue
      c.box(bw, bh, 0.2, x - w / 2 + 0.15 + i * 0.22, y + 0.57 + row * 0.55, z + 0.3, plain(col), plain(col))
    }
  }
  if (!real) return
  c.run((q) => {
    for (let row = 0; row < 3; row++) {
      const yy = y + 0.572 + row * 0.55
      if (kind === 'market' || kind === 'pharmacy') packs(q, x, yy, z + 0.38, w, kind, row, 0.5)
      else if (kind === 'bakery') {
        for (let i = 0; i < Math.floor(w / 0.4); i++) {
          const px = x - w / 2 + 0.2 + i * 0.4
          if (row === 1) for (const k of [-1, 1]) simit(q, px + k * 0.09, yy + 0.022, z + 0.33 - k * 0.03, 0, i)
          else if (row) flatBread(q, px, yy, z + 0.31, 0.17, i)
          else for (let k = 0; k < 2; k++) loaf(q, px, yy + k * 0.05, z + 0.36 - k * 0.05, 0.06 * (i % 3))
        }
      } else for (let i = 0; i < Math.floor(w / 0.45); i++) harputPlate(q, x - w / 2 + 0.24 + i * 0.45, yy, z + 0.33, 1.25)
    }
  })
}

function mannequin(c: Collector, x: number, z: number, col: string) {
  c.cyl(0.14, 0.16, 0.7, x, 0.6, z, plain(col), 8)
  c.sphere(0.09, x, 1.4, z, plain('#d9cdbd'))
  c.cyl(0.05, 0.07, 0.6, x - 0.07, 0.0, z, plain('#222'), 6)
  c.cyl(0.05, 0.07, 0.6, x + 0.07, 0.0, z, plain('#222'), 6)
  c.cyl(0.1, 0.11, 0.45, x, 0.6, z, plain('#222'), 8)
}

function pickName(rnd: () => number) {
  return FIRST[Math.floor(rnd() * FIRST.length)] + ' ' + LAST[Math.floor(rnd() * LAST.length)]
}

const UNIFORM: Record<ShopKind, string> = { pharmacy: '#f4f4f2', market: '#d6001c', bakery: '#f1e7d2', cafe: '#3b2a20', restaurant: '#222222', bank: '#1b3a6b', clothes: '#161616', fuel: '#cf1d22', garage: '#2b4f8c', mall: '#1b3a6b', vendor: '#7a1730', fan: '#6d1429' }

export function buildShops(data: WorldData, hf: Heightfield, roadIndex: RoadIndex, bIndex: BuildingIndex): ShopsResult {
  const group = new THREE.Group()
  const shops: Shop[] = []
  const npcs: NpcDef[] = []
  const fuelStops: ShopsResult['fuelStops'] = []
  const handled = new Set<PoiData>()
  const skipBuildings = new Set<number>()

  // choose the POIs: all brands/shops, capped pharmacies nearest to the centre
  const cand = data.pois.filter((p) => !p.m && p.n && p.n.length > 1 && (KIND[p.k] || brandFor(p.n, p.k).fuel))
  const pharm = cand.filter((p) => p.k === 'pharmacy').sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z))
  const list = [...cand.filter((p) => p.k !== 'pharmacy'), ...pharm]

  const addNpc = (shopId: number, kind: ShopKind, x: number, z: number, yaw: number, rnd: () => number): NpcDef => {
    const female = kind === 'bakery' || kind === 'cafe' || kind === 'pharmacy' ? rnd() < 0.55 : rnd() < 0.3
    const d: NpcDef = { x, z, yaw, name: pickName(rnd), role: ROLE[kind], shopId, shirt: UNIFORM[kind], coat: kind === 'pharmacy', female, scarf: female && rnd() < 0.3, skin: Math.floor(rnd() * 6), hair: Math.floor(rnd() * 6) }
    npcs.push(d)
    return d
  }

  const finish = (c: ReturnType<typeof recorder>, signs: string, x: number, y: number, z: number, ry: number) =>
    later(group, {
      kind: 'shops',
      x,
      z,
      r: 10,
      *make(into) {
        const real = mkCollector(signs)
        c.play(real)
        yield
        const g = new THREE.Group()
        real.build(g, false)
        g.position.set(x, y, z)
        g.rotation.y = ry
        into.add(g)
      },
    })

  // ---------- fuel station ----------
  const buildFuel = (poi: PoiData): boolean => {
    const br = brandFor(poi.n, 'fuel')
    const near = roadIndex.nearest(poi.x, poi.z, 60)
    if (!near) return false
    let bi = bIndex.findAt(poi.x, poi.z)
    if (bi < 0) bi = bIndex.nearestBuilding(poi.x, poi.z, 14)
    let cx = poi.x,
      cz = poi.z
    // unit vector from the station towards the road
    let nx = near.x - cx,
      nz = near.z - cz
    const nl = Math.hypot(nx, nz) || 1
    nx /= nl
    nz /= nl
    if (bi >= 0) {
      const b = bIndex.buildings[bi]
      let sx = 0,
        sz = 0
      const n = b.p.length / 2
      for (let i = 0; i < n; i++) {
        sx += b.p[i * 2]
        sz += b.p[i * 2 + 1]
      }
      cx = sx / n
      cz = sz / n
      skipBuildings.add(bi)
    } else if (near.d < near.hw + 11) {
      const push = near.hw + 11 - near.d
      cx -= nx * push
      cz -= nz * push
    }
    if (bi < 0 && bIndex.insideAny(cx, cz, 5)) return false
    const rnd = mulberry(Math.floor(cx * 7 + cz * 3))
    const c = recorder()
    const id = shops.length
    const asphalt = plain('#7a7d80', 0.9)
    const white = plain('#eef0f2', 0.5)
    const brand = new THREE.MeshStandardMaterial({ color: br.bg, emissive: new THREE.Color(br.bg), emissiveIntensity: 0.25, roughness: 0.5 })
    c.box(26, 0.12, 22, 0, 0, 2, asphalt, asphalt)
    // shop building at the back (local -z)
    c.box(13, 3.8, 6.5, 0, 0.1, -5.5, plain('#e9e6df'), plain('#cfcac0'))
    c.box(13.2, 0.7, 6.7, 0, 3.4, -5.5, brand, brand)
    c.box(8, 2.3, 0.1, -1.5, 0.6, -2.2, glassMat, glassMat)
    c.box(7.6, 2.1, 0.5, -1.5, 0.6, -2.6, glowMat, glowMat)
    c.box(1.2, 2.3, 0.12, 4.2, 0.1, -2.2, plain('#25282c'), plain('#25282c'))
    c.sign(poi.n, 6, 1.4, 0, 3.4, -2.1, 0)
    // canopy
    c.box(15, 0.5, 10, 0, 5.2, 3, white, white)
    c.box(15.1, 0.5, 10.1, 0, 4.8, 3, brand, brand)
    c.box(14, 0.05, 9, 0, 4.78, 3, lampMat, lampMat)
    for (const px of [-6.5, 6.5])
      for (const pz of [-0.5, 6.5]) c.cyl(0.25, 0.3, 5.2, px, 0.1, pz, plain('#d8dbdf', 0.5), 10)
    // pumps
    for (const px of [-4, 0, 4]) {
      c.box(1.6, 0.18, 4.2, px, 0.1, 3, plain('#b9bcc0'), plain('#b9bcc0'))
      for (const pz of [2.2, 3.8]) {
        c.box(0.7, 1.6, 0.5, px, 0.28, pz, brand, plain('#dfe3e6'))
        c.box(0.5, 0.32, 0.04, px, 1.2, pz + (pz > 3 ? 0.26 : -0.26), plain('#10161c'), plain('#10161c'))
        c.cyl(0.03, 0.03, 0.8, px + 0.42, 0.7, pz, plain('#222'), 5)
      }
    }
    // pylon with price board
    c.cyl(0.25, 0.3, 9, -11.5, 0.1, 9, plain('#d8dbdf', 0.5), 8)
    c.sign(poi.n, 5.2, 5.2, -11.5, 9.4, 9, 0)
    c.sign(poi.n, 5.2, 5.2, -11.5, 9.4, 9.02, Math.PI)
    const rot = Math.atan2(nx, nz)
    // world position: local +z faces the road
    const sx = Math.sin(rot),
      cxr = Math.cos(rot)
    const toW = (lx: number, lz: number): [number, number] => [cx + lx * cxr + lz * sx, cz - lx * sx + lz * cxr]
    const [dx, dz] = toW(4.2, -0.6)
    const [ax, az] = toW(4.6, 1.2)
    const npc = addNpc(id, 'fuel', ax, az, rot + 0.4, rnd)
    // a second worker near the pumps
    const [wx, wz] = toW(-2, 5.4)
    addNpc(id, 'fuel', wx, wz, rot + Math.PI * 0.8, rnd)
    shops.push({ id, n: poi.n, kind: 'fuel', x: dx, z: dz, npc, fuel: true })
    finish(c, 'fuel', cx, hf.at(cx, cz), cz, rot)
    const [fxp, fzp] = toW(0, 3)
    fuelStops.push({ x: fxp, z: fzp, name: poi.n })
    handled.add(poi)
    return true
  }

  // ---------- storefront on a real building facade (or a free-standing kiosk) ----------
  // stretches of wall that already carry a shop: two neighbours in the data often fall on the same few metres
  const taken: { x: number; z: number; w: number }[] = []
  const isFree = (x: number, z: number, w: number) => !taken.some((o) => Math.hypot(o.x - x, o.z - z) < (o.w + w) / 2 + 0.2)
  const buildStore = (poi: PoiData, kind: ShopKind): boolean => {
    const id = shops.length
    const rnd = mulberry(Math.floor(poi.x * 13 + poi.z * 7))
    const br = brandFor(poi.n, poi.k)
    let bi = bIndex.findAt(poi.x, poi.z)
    if (bi < 0) bi = bIndex.nearestBuilding(poi.x, poi.z, 22)
    let ox = 0,
      oz = 0,
      nx = 0,
      nz = 0,
      w = 6
    const c = recorder()
    if (bi >= 0) {
      const b = bIndex.buildings[bi]
      const n = b.p.length / 2
      let best = 1e9
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n
        const ax = b.p[i * 2],
          az = b.p[i * 2 + 1]
        const ex = b.p[j * 2] - b.p[i * 2],
          ez = b.p[j * 2 + 1] - b.p[i * 2 + 1]
        const len = Math.hypot(ex, ez)
        if (len < 4) continue
        const mx = b.p[i * 2] + ex / 2,
          mz = b.p[i * 2 + 1] + ez / 2
        const cl = roadIndex.clearance(mx + (ez / len) * 1.2, mz - (ex / len) * 1.2, 40)
        const score = cl + 0.25 * Math.hypot(mx - poi.x, mz - poi.z) - len * 0.05
        if (score >= best) continue
        const tx = ex / len,
          tz = ez / len
        // the wall may be shared: try the full width at the right spot first, then slide along, then a narrower shop
        const wide = Math.min(Math.max(4.5, len * 0.8), 9)
        search: for (const ww of wide > 4.6 ? [wide, 4.5] : [wide]) {
          const lo = Math.min(ww / 2 + 0.3, len / 2),
            hi = Math.max(len - ww / 2 - 0.3, lo)
          const t0 = Math.max(lo, Math.min(hi, (poi.x - ax) * tx + (poi.z - az) * tz))
          for (let s = 0; s <= hi - lo + 0.5; s += 0.5)
            for (const t of [t0 - s, t0 + s]) {
              if (t < lo - 0.01 || t > hi + 0.01 || !isFree(ax + tx * t, az + tz * t, ww)) continue
              best = score
              w = ww
              nx = tz
              nz = -tx
              ox = ax + tx * t
              oz = az + tz * t
              break search
            }
        }
      }
      if (best === 1e9) return false
    } else {
      const near = roadIndex.nearest(poi.x, poi.z, 45)
      if (!near) return false
      nx = near.x - poi.x
      nz = near.z - poi.z
      const l = Math.hypot(nx, nz) || 1
      nx /= l
      nz /= l
      let px = poi.x,
        pz = poi.z
      if (near.d < near.hw + 7) {
        px -= nx * (near.hw + 7 - near.d)
        pz -= nz * (near.hw + 7 - near.d)
      }
      if (bIndex.insideAny(px, pz, 4) || !isFree(px, pz, 6.5)) return false
      ox = px
      oz = pz
      w = 6.5
      // little kiosk building behind the storefront
      c.box(w + 0.4, 3.6, 4.2, 0, 0, -2.1, plain(['#e8dfca', '#dcd4c2', '#d9e0e3'][Math.floor(rnd() * 3)]), plain('#8a8782'))
    }
    taken.push({ x: ox, z: oz, w })
    const rot = Math.atan2(nx, nz)
    const sn = Math.sin(rot),
      cs = Math.cos(rot)
    const toW = (lx: number, lz: number): [number, number] => [ox + lx * cs + lz * sn, oz - lx * sn + lz * cs]
    const bay = w * 0.56
    const bayX = -w * 0.17
    const doorX = w * 0.3
    // display bay: frame, back wall glow, shelves, glass front
    const rim = plain('#2a2d31')
    for (const y of [0, 2.4]) c.box(bay, 0.12, 0.8, bayX, y, 0.4, rim, rim)
    for (const s of [-1, 1]) c.box(0.07, 2.4, 0.8, bayX + s * (bay / 2 - 0.035), 0.05, 0.4, rim, rim)
    c.box(bay - 0.12, 2.2, 0.06, bayX, 0.15, 0.04, glowMat, glowMat)
    product(c, kind, bay - 0.4, rnd, bayX, 0.1, 0.02)
    if (kind === 'clothes') for (let i = 0; i < 2; i++) mannequin(c, bayX - bay * 0.22 + i * bay * 0.44, 0.35, ['#c0392b', '#2f5d8a', '#3d7a5a'][Math.floor(rnd() * 3)])
    put(c, new THREE.PlaneGeometry(bay - 0.12, 2.2), glassMat, bayX, 1.25, 0.8)
    // entrance
    c.box(1.2, 2.3, 0.14, doorX, 0.1, 0.07, plain('#2a2d31'), plain('#2a2d31'))
    put(c, new THREE.PlaneGeometry(0.98, 2.1), glassMat, doorX, 1.2, 0.16)
    c.box(0.04, 0.5, 0.05, doorX + 0.4, 1.1, 0.2, plain('#c9ccd1', 0.3, 0.8), plain('#c9ccd1', 0.3, 0.8))
    c.box(1.6, 0.14, 0.9, doorX, 0, 0.5, plain('#b9b6ae'), plain('#b9b6ae'))
    // awning
    const hex = '#' + new THREE.Color(br.bg).getHexString()
    const aw = awning(kind === 'pharmacy' ? '#1fa851' : br.bg === '#111111' ? '#8a1c1c' : hex)
    put(c, new THREE.PlaneGeometry(w * 0.96, 1.5), aw, 0, 2.72, 0.7, 0, -Math.PI / 2 + 0.38)
    c.box(w * 0.96, 0.12, 0.1, 0, 2.38, 1.35, plain('#e4e1da'), plain('#e4e1da'))
    // brand sign above
    c.sign(poi.n, w, w * 0.25, 0, 3.5, 0.08, 0)
    // kind specific street furniture
    if (kind === 'pharmacy') {
      c.box(0.14, 0.7, 0.7, w / 2 - 0.15, 2.7, 0.5, plain('#f4f4f2'), plain('#f4f4f2'))
      c.box(0.18, 0.5, 0.15, w / 2 - 0.15, 2.8, 0.5, greenGlow, greenGlow)
      c.box(0.18, 0.15, 0.5, w / 2 - 0.15, 2.97, 0.5, greenGlow, greenGlow)
    } else if (kind === 'market') {
      for (let i = 0; i < 3; i++) {
        const cx = -w * 0.4 + i * 0.85
        c.box(0.8, 0.3, 0.5, cx, 0, 1.4, plain('#8b6b45'), plain('#8b6b45'))
        c.run((q) => crate(q, cx, 0.34, 1.42, 0, (['apple', 'orange', 'cucumber'] as const)[i], { w: 0.78, d: 0.46, tilt: 0.22, lite: true, seed: i }))
      }
      for (let i = 0; i < 2; i++) {
        c.box(0.5, 0.05, 0.8, doorX + 1.0 + i * 0.6, 0.55, 1.6, plain('#aab0b5', 0.4, 0.7), plain('#aab0b5', 0.4, 0.7))
        c.box(0.5, 0.4, 0.05, doorX + 1.0 + i * 0.6, 0.6, 1.2, plain('#aab0b5', 0.4, 0.7), plain('#aab0b5', 0.4, 0.7))
      }
    } else if (kind === 'cafe' || kind === 'restaurant') {
      for (let i = 0; i < 2; i++) {
        const tx = -w * 0.28 + i * (w * 0.5)
        c.cyl(0.4, 0.4, 0.05, tx, 0.72, 2.6, plain('#6b4a2f'), 12)
        c.cyl(0.04, 0.04, 0.72, tx, 0, 2.6, plain('#2a2d31'), 6)
        for (const [dx2, dz2] of [[-0.6, 0], [0.6, 0], [0, 0.6]]) {
          c.box(0.4, 0.04, 0.4, tx + dx2, 0.44, 2.6 + dz2, plain('#2a2d31'), plain('#2a2d31'))
          c.box(0.4, 0.4, 0.04, tx + dx2, 0.46, 2.6 + dz2 + (dz2 ? 0.2 : 0), plain('#2a2d31'), plain('#2a2d31'))
        }
        c.cyl(0.03, 0.03, 2.1, tx, 0, 2.6, plain('#ddd'), 6)
        c.cone(1.3, 0.4, tx, 2.05, 2.6, awning(hex), 10)
      }
    } else if (kind === 'bakery') {
      c.box(0.8, 1.2, 0.5, -w * 0.38, 0, 1.2, plain('#8b6b45'), plain('#8b6b45'))
      for (let i = 0; i < 4; i++) c.cyl(0.12, 0.12, 0.05, -w * 0.38, 0.35 + i * 0.25, 1.2, plain('#d9a65a'), 8)
    } else if (kind === 'bank') {
      c.box(0.7, 1.5, 0.5, -w * 0.45, 0, 0.6, plain('#2a2d31'), plain('#2a2d31'))
      c.box(0.45, 0.3, 0.04, -w * 0.45, 1.05, 0.88, new THREE.MeshBasicMaterial({ color: '#3fc2ff', toneMapped: false }), plain('#222'))
    }
    // clerk next to the door
    const [dxp, dzp] = toW(doorX, 1.7)
    const [ccx, ccz] = toW(doorX + 1.0, 1.1)
    const npc = addNpc(id, kind, ccx, ccz, rot - 0.5, rnd)
    shops.push({ id, n: poi.n, kind, x: dxp, z: dzp, npc, fuel: false })
    finish(c, poi.k, ox, hf.at(ox, oz), oz, rot)
    handled.add(poi)
    return true
  }

  for (const poi of list) {
    const kind: ShopKind = brandFor(poi.n, poi.k).fuel || poi.k === 'fuel' ? 'fuel' : KIND[poi.k]
    if (!kind) continue
    if (kind === 'fuel') buildFuel(poi)
    else buildStore(poi, kind)
  }

  return {
    group,
    shops,
    npcs,
    fuelStops,
    handled,
    skipBuildings,
    update(night) {
      glowMat.emissiveIntensity = 0.15 + 0.95 * night
      greenGlow.emissiveIntensity = 0.5 + 1.2 * night
    },
  }
}
