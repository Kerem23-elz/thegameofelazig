import * as THREE from 'three'
import type { World } from './world'
import type { Pedestrians, Ped } from './pedestrians'
import type { NpcDef, Shop } from './shops'
import { BIZ, STALL_DEFS, WORKERS, type StallDef } from './careerdata'
import { homePrice, homeRent, shopRent, type Biz, type CareerState, type HomeAd, type ShopAd, type Site, type Spot } from './career'
import { basket, chestnut, chestnutCone, cornCob, flowers, cup, grill, kofteEkmek, loaf, orcik, pestil, simit } from './goods'
import { Collector, plain } from './landmarkmodels'
import { makeCanvas } from './util'

/** What work and trade put into the streets: the player's stall with its customers, the fronts of their shops, signs on what is to let or for sale. */

export const OWN = 900000
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))

function signMat(text: string, bg: string, fg: string, w = 1024, h = 160, small = '') {
  const [cv, g] = makeCanvas(w, h)
  g.fillStyle = bg
  g.fillRect(0, 0, w, h)
  g.strokeStyle = fg
  g.lineWidth = h * 0.035
  g.strokeRect(h * 0.07, h * 0.07, w - h * 0.14, h * 0.86)
  g.fillStyle = fg
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  let f = h * 0.56
  do g.font = `800 ${f--}px "Segoe UI", Arial, sans-serif`
  while (g.measureText(text).width > w * 0.92 && f > 10)
  g.fillText(text, w / 2, small ? h * 0.4 : h * 0.54)
  if (small) {
    g.font = `600 ${h * 0.2}px "Segoe UI", Arial, sans-serif`
    g.fillText(small, w / 2, h * 0.78)
  }
  const t = new THREE.CanvasTexture(cv)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 4
  return new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: '#ffffff', emissiveIntensity: 0.22, roughness: 0.6 })
}
const COL: Record<string, [string, string, string]> = {
  cayocagi: ['#7a2318', '#ffe9c4', '#a8381a'],
  bakkal: ['#1f6b43', '#ffffff', '#e8b83a'],
  firin: ['#a8641c', '#fff6df', '#7a3d1c'],
  kafe: ['#2b2f33', '#f2dcb0', '#6e4a2c'],
  lokanta: ['#8c1c36', '#fff3da', '#d99a2b'],
  giyim: ['#23304a', '#ffffff', '#c8a04a'],
  eczane: ['#b3141c', '#ffffff', '#2f7a3f'],
  kurs: ['#1f4f8c', '#ffffff', '#ffb52e'],
  petrol: ['#123b6d', '#ffffff', '#f2b21c'],
  dugun: ['#6d1429', '#f6dfa8', '#d9b25a'],
  super: ['#b5261e', '#ffffff', '#f2c53a'],
  otel: ['#2b1b0f', '#e8c27a', '#c9a45a'],
  avm: ['#3b2a6b', '#ffffff', '#ff8a4d'],
}

export class WorkWorld {
  group = new THREE.Group()
  private stall: THREE.Group | null = null
  private stallKey = ''
  private fronts = new Map<string, THREE.Group>()
  private ads = new Map<string, THREE.Group>()
  private helper: Ped | null = null
  private queue: Ped[] = []
  private solid = { x: 1e9, z: 1e9, r: 1.15 }
  homes: HomeAd[] = []
  shops: ShopAd[] = []
  private day = -1

  constructor(
    private w: World,
    private peds: Pedestrians,
  ) {
    this.group.name = 'work'
    w.solids.push(this.solid)
  }

  // ---------- places ----------
  private centre(x: number, z: number) {
    const D = this.w.data.districts ?? []
    let d = Math.hypot(x, z),
      town = ''
    for (const t of D) {
      const q = Math.hypot(t.x - x, t.z - z)
      if (q < d) {
        d = q
        town = t.n
      }
    }
    return { d, town }
  }
  /** passers-by: shops round about and the way to the middle of the town */
  busy(x: number, z: number) {
    const n = this.w.shops.reduce((a, s) => a + (s.id < OWN && Math.abs(s.x - x) < 190 && Math.abs(s.z - z) < 190 ? 1 : 0), 0)
    const c = this.centre(x, z)
    return clamp(0.12 + Math.min(1, n / 12) * 0.48 + (c.town ? 0.26 * Math.exp(-c.d / 420) : 0.42 * Math.exp(-c.d / 1500)), 0.08, 1)
  }
  private level(x: number, z: number) {
    const c = this.centre(x, z)
    return c.town ? 0.62 : 1.22 - 0.5 * Math.min(1, c.d / 4200)
  }
  private where(x: number, z: number) {
    const i = this.w.roadIndex.roadIdx(x, z, 24)
    const st = (i >= 0 && this.w.data.roads[i].n) || ''
    let best = 1e9,
      n = ''
    for (const p of this.w.data.places) {
      const d = Math.hypot(p.x - x, p.z - z)
      if (d < best) {
        best = d
        n = p.n
      }
    }
    return st && (st.includes(n) || !n) ? st : st ? `${n} · ${st}` : n || 'Elazığ'
  }
  private spot(d: { x: number; z: number; y: number; nx: number; nz: number }): Spot {
    return { x: d.x, z: d.z, y: d.y, nx: d.nx, nz: d.nz, where: this.where(d.x + d.nx * 6, d.z + d.nz * 6), f: this.busy(d.x, d.z), k: this.level(d.x, d.z) }
  }
  /** a new page of advertisements every day */
  refresh(day: number, s: CareerState) {
    if (day === this.day) return
    this.day = day
    // an advertisement never hangs on the door of a shop that is open
    const taken = (x: number, z: number) => this.w.shops.some((o) => o.id < OWN && Math.hypot(o.x - x, o.z - z) < 6) || [...s.homes, ...s.biz.map((b) => b.spot)].some((o) => Math.hypot(o.x - x, o.z - z) < 7)
    const middle = (b: { x: number; z: number }) => Math.hypot(b.x, b.z) < 4800
    const doors = this.w.doors
    // the two lists never share a door
    const near = doors.lot(13, Math.random, (b) => middle(b) && !taken(b.x, b.z)).concat(doors.lot(5, Math.random, (b) => !middle(b) && !taken(b.x, b.z)))
    const free = near.filter((d) => !taken(d.x, d.z))
    this.homes = []
    this.shops = []
    free.forEach((d, i) => {
      const p = this.spot(d)
      if (i % 2) {
        const m2 = 60 + Math.floor(Math.random() * 20) * 10
        this.shops.push({ ...p, m2, rent: shopRent(m2, p.k * (0.75 + p.f * 0.6)) })
      } else {
        const r = 1 + Math.floor(Math.random() * 4)
        const m2 = [55, 85, 120, 165][r - 1] + Math.floor(Math.random() * 5) * 5
        this.homes.push({ ...p, n: `${p.where.split(' · ')[0]} ${r}+1 daire`, rooms: `${r}+1`, m2, price: homePrice(m2, p.k), rent: homeRent(m2, p.k) })
      }
    })
    const V = this.w.villages?.list ?? []
    for (let i = 0; i < 60 && this.homes.length < 12 && V.length; i++) {
      const v = V[Math.floor(Math.random() * V.length)]
      const h = v.homes.filter((q) => q.t < 3)[Math.floor(Math.random() * v.homes.length)]
      if (!h || taken(h.x, h.z)) continue
      const m2 = Math.round(Math.min(220, h.w * h.l) / 5) * 5
      const k = 0.34
      this.homes.push({ x: h.x, z: h.z, y: this.w.hf.at(h.x, h.z), nx: 0, nz: 0, r: Math.hypot(h.w, h.l) / 2 + 1.6, village: true, where: `${v.n} Köyü · ${v.d}`, f: 0.1, k, n: `${v.n} köy evi`, rooms: '3+1', m2, price: homePrice(m2, k), rent: homeRent(m2, k) })
    }
    this.big = []
    for (const d of BIZ) {
      if (!d.big) continue
      const P = this.w.data.pois.filter((p) => (d.id === 'dugun' ? /düğün/i.test(p.n) : d.big!.includes(p.k)) && !/Fiyat/.test(p.n) && Math.hypot(p.x, p.z) < 9000)
      // other ones come up for sale every day, the few hotels and malls always do
      for (let i = 0; i < 4 && P.length; i++) {
        const p = P.splice(P.length > 6 ? Math.floor(Math.random() * P.length) : 0, 1)[0]
        const q = this.approach(p.x, p.z)
        const k = this.level(q.x, q.z)
        this.big.push({ x: q.x, z: q.z, y: this.w.hf.at(q.x, q.z), nx: 0, nz: 0, r: 5, where: this.where(q.x, q.z), f: Math.max(0.45, this.busy(q.x, q.z)), k, m2: d.m2, rent: Math.round((d.m2 * 9 * k) / 100) * 100, def: d.id, was: p.n })
      }
    }
    this.signs()
  }
  /** hotels, malls and the like that change hands */
  big: ShopAd[] = []
  /** real places one can work or study at, nearest first; 'n:…' asks for one place by its name */
  sites(kinds: string[], x: number, z: number): Site[] {
    const out: Site[] = []
    const big = ['school', 'hospital', 'university', 'government', 'townhall', 'police', 'mall', 'clinic']
    const KIND: Record<string, string[]> = { market: ['supermarket'], pharmacy: ['pharmacy'], bakery: ['bakery'], cafe: ['cafe'], restaurant: ['restaurant'], bank: ['bank'], clothes: ['clothes'], fuel: ['fuel'], garage: ['garage'], mall: ['mall'] }
    // a shop is its door; its point in the map data lies somewhere inside the building, or belongs to a shop nobody can enter
    const entered = new Set(Object.values(KIND).flat().concat('convenience', 'fast_food'))
    entered.delete('garage')
    for (const s of this.w.shops) if (s.id < OWN && KIND[s.kind]?.some((k) => kinds.includes(k))) out.push(s.poly || s.fuel ? { ...this.approach(s.x, s.z), r: s.fuel ? 9 : 14, n: s.n } : { x: s.x, z: s.z, r: 5, n: s.n })
    for (const p of this.w.data.pois) if (kinds.includes('n:' + p.n) || (kinds.includes(p.k) && !entered.has(p.k) && p.n.length > 2 && !/Lojman|^(Uzm|Op|Prof|Doç|Dr|Dt)\b/.test(p.n))) out.push({ x: p.x, z: p.z, r: big.includes(p.k) || kinds.includes('n:' + p.n) ? 26 : 12, n: p.n })
    out.sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))
    const seen = new Set<string>()
    return out.filter((s) => !seen.has(s.n) && seen.add(s.n)).slice(0, 5).map((s) => (s.r === 5 ? s : { ...s, ...this.approach(s.x, s.z) }))
  }
  // the faculty is entered from the east, not from the courtyard its longest wall faces
  private arrivals = new Map<string, { x: number; z: number }>([['-2552,-741', { x: -2538.5, z: -740.2 }]])
  /** the pavement in front of a building, on the side of the street: where somebody going there arrives */
  approach(x: number, z: number): { x: number; z: number } {
    const key = `${Math.round(x)},${Math.round(z)}`
    const was = this.arrivals.get(key)
    if (was) return was
    const B = this.w.bIndex
    let i = B.findAt(x, z)
    if (i < 0) i = B.nearestBuilding(x, z, 20)
    let out = { x, z }
    if (i >= 0) {
      const p = B.buildings[i].p
      let best = 1e9,
        area = 0
      for (let a = 0, b = p.length - 2; a < p.length; b = a, a += 2) area += p[b] * p[a + 1] - p[a] * p[b + 1]
      const s = area > 0 ? 1 : -1
      for (let a = 0, b = p.length - 2; a < p.length; b = a, a += 2) {
        const ex = p[a] - p[b],
          ez = p[a + 1] - p[b + 1]
        const len = Math.hypot(ex, ez)
        if (len < 3) continue
        const px = p[b] + ex / 2 + ((s * ez) / len) * 1.8,
          pz = p[b + 1] + ez / 2 - ((s * ex) / len) * 1.8
        if (B.insideAny(px, pz, 0.4)) continue
        const d = this.w.roadIndex.clearance(px, pz, 90) - len * 0.05
        if (d < best) {
          best = d
          out = { x: px, z: pz }
        }
      }
    }
    this.arrivals.set(key, out)
    return out
  }
  /** a place of work saved by an older version may still point into the middle of its building */
  mend(site: Site, kinds: string[]): Site {
    const near = this.sites(kinds, site.x, site.z).find((s) => s.n === site.n)
    return near && Math.hypot(near.x - site.x, near.z - site.z) < 90 ? near : site
  }

  // ---------- signs on doors ----------
  private signs() {
    for (const g of this.ads.values()) this.drop(g)
    this.ads.clear()
    for (const h of this.homes) if (!h.village) this.ad(h, 'SATILIK DAİRE', `${h.rooms} · ${h.m2} m²`, '#c8321f')
    for (const s of this.shops) this.ad(s, 'KİRALIK DÜKKÂN', `${s.m2} m²`, '#1f5f9c')
  }
  private ad(p: Spot, a: string, b: string, col: string) {
    const g = new THREE.Group()
    const m = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.62, 0.05), signMat(a, col, '#ffffff', 512, 138, b))
    m.position.set(0, 3.75, 0.1)
    g.add(m)
    this.put(g, p)
    this.ads.set(`${p.x},${p.z}`, g)
  }
  private put(g: THREE.Group, p: Spot) {
    g.position.set(p.x, p.y, p.z)
    g.rotation.y = Math.atan2(p.nx, p.nz)
    this.group.add(g)
  }
  private drop(g: THREE.Group) {
    this.group.remove(g)
    g.traverse((o) => {
      const m = o as THREE.Mesh
      m.geometry?.dispose()
      const t = m.material as THREE.MeshStandardMaterial | undefined
      if (t?.map) {
        t.map.dispose()
        t.dispose()
      }
    })
  }

  // ---------- the player's shops ----------
  private front(b: Biz) {
    const g = new THREE.Group()
    const c = new Collector()
    const [bg, fg, ac] = COL[b.def] ?? COL.bakkal
    const sign = signMat(b.name.toLocaleUpperCase('tr-TR'), bg, fg, 1400, 190)
    if (BIZ.find((q) => q.id === b.def)?.big) {
      // the building stays as it is: a pylon with the new name stands at its entrance
      const steel = plain('#33373c', 0.4, 0.7),
        face = plain(bg, 0.45)
      const r = this.w.roadIndex.nearest(b.spot.x, b.spot.z, 90)
      const a = r ? Math.atan2(r.x - b.spot.x, r.z - b.spot.z) : 0
      for (const s of [-1, 1]) c.cyl(0.07, 0.09, 4.2, s * 1.1, 0, 0, steel, 12)
      c.box(3.3, 0.9, 0.24, 0, 3.0, 0, face, face)
      c.box(3.3, 0.06, 0.3, 0, 2.94, 0, plain(ac, 0.4), plain(ac, 0.4))
      for (const s of [0, 1]) c.add(new THREE.PlaneGeometry(3.2, 0.5), sign, c.place(0, 3.5, s ? -0.13 : 0.13, s * Math.PI))
      c.box(2.8, 0.24, 0.5, 0, 0, 0, plain('#8f8b84', 0.9), plain('#8f8b84', 0.9))
      c.build(g)
      g.position.set(b.spot.x + Math.cos(a) * 3.4, b.spot.y, b.spot.z - Math.sin(a) * 3.4)
      g.rotation.y = a
      this.group.add(g)
      return g
    }
    const body = plain(bg, 0.5)
    c.box(6.6, 0.95, 0.24, 0, 3.42, 0.14, body, body)
    c.add(new THREE.PlaneGeometry(6.4, 0.82), sign, c.place(0, 3.9, 0.27))
    // windows left and right of the door, goods behind them
    const glass = new THREE.MeshStandardMaterial({ color: '#b9d3de', roughness: 0.06, metalness: 0.45, transparent: true, opacity: 0.38 })
    const lit = plain('#f4e6c6', 0.8)
    const frame = plain('#2a2d31', 0.45, 0.4)
    for (const s of [-1, 1]) {
      c.box(1.75, 0.5, 0.16, s * 2.3, 0.05, 0.12, body, body)
      c.box(1.75, 2.35, 0.03, s * 2.3, 0.55, 0.07, lit, lit)
      for (let l = 0; l < 3; l++) {
        c.box(1.6, 0.03, 0.12, s * 2.3, 0.75 + l * 0.66, 0.13, plain('#8a5c36', 0.7), plain('#8a5c36', 0.7))
        for (let i = 0; i < 7; i++) c.box(0.15, 0.2 + ((i + l) % 3) * 0.07, 0.09, s * 2.3 - 0.66 + i * 0.22, 0.78 + l * 0.66, 0.13, plain([ac, '#e9e1cf', bg, '#c9a04a', '#5f8f6a'][(i * 2 + l) % 5], 0.6))
      }
      c.add(new THREE.PlaneGeometry(1.75, 2.35), glass, c.place(s * 2.3, 1.72, 0.22))
      for (const x of [-0.88, 0.88]) c.box(0.07, 2.9, 0.14, s * 2.3 + x, 0.05, 0.17, frame, frame)
      c.box(1.83, 0.07, 0.14, s * 2.3, 2.9, 0.17, frame, frame)
      // striped awning
      for (let i = 0; i < 6; i++) {
        const m = plain(i % 2 ? fg : ac, 0.9)
        c.add(new THREE.PlaneGeometry(0.31, 1.15), m, c.place(s * 2.3 - 0.775 + i * 0.31, 3.1, 0.72, 0, -1.15))
        c.add(new THREE.PlaneGeometry(0.31, 0.18), m, c.place(s * 2.3 - 0.775 + i * 0.31, 2.78, 1.245))
      }
      // planters
      c.box(0.44, 0.42, 0.44, s * 1.42, 0, 0.95, plain('#8a5a3c', 0.9), plain('#3f2e20', 1))
      for (let i = 0; i < 6; i++) c.sphere(0.16, s * 1.42 + Math.cos(i * 1.05) * 0.1, 0.52 + (i % 2) * 0.13, 0.95 + Math.sin(i * 1.05) * 0.1, plain(i % 3 ? '#3f7a3a' : '#6a9a44', 0.9))
    }
    c.build(g)
    this.put(g, b.spot)
    return g
  }
  /** what the rest of the game needs to walk into one's own shop */
  private shop(b: Biz, i: number): Shop {
    const d = BIZ.find((q) => q.id === b.def)!
    const [bg, fg] = COL[b.def] ?? COL.bakkal
    const npc: NpcDef = { x: b.spot.x, z: b.spot.z, yaw: 0, name: b.staff[0]?.n ?? 'Kasa', role: 'Dükkânın', shopId: OWN + i, shirt: bg, coat: false, female: false, scarf: false, skin: 1, hair: 1 }
    return { id: OWN + i, n: b.name, kind: d.kind, x: b.spot.x + b.spot.nx * 1.2, z: b.spot.z + b.spot.nz * 1.2, npc, fuel: false, bg, fg, look: b.def === 'otel' ? 'hotel' : undefined }
  }
  bizOf(s: Shop, st: CareerState): Biz | null {
    return s.id >= OWN ? (st.biz[s.id - OWN] ?? null) : null
  }

  // ---------- stall ----------
  /** can a stall stand here? the reason if not */
  deny(x: number, z: number, yaw = 0): string {
    const r = this.w.roadIndex.nearest(x, z, 30)
    if (r && r.d < r.hw + 1.3) return 'Yolun üstüne kurulmaz · kaldırıma geç'
    if (this.w.bIndex.insideAny(x, z, 0.4) || this.w.bIndex.resolve(x, z, 1.4)) return 'Duvara çok yakın'
    if (this.w.bIndex.treeNear(x, z, 1.2) || this.w.solids.some((o) => o !== this.solid && Math.hypot(o.x - x, o.z - z) < o.r + 1.8)) return 'Burada yer yok · biraz ileri git'
    if (this.w.bIndex.insideAny(x + Math.sin(yaw) * 2, z + Math.cos(yaw) * 2, 0.4)) return 'Müşteriye yer kalmıyor · yüzünü açıklığa dön'
    if (this.w.hf.inLake(x, z, 0)) return 'Suya tezgâh kurulmaz'
    return ''
  }
  private buildStall(d: StallDef, q: { x: number; z: number; yaw: number }) {
    const c = new Collector()
    const paint = plain(d.col[0], 0.5),
      pale = plain(d.col[1], 0.7),
      wood = plain('#8a5c36', 0.75),
      steel = plain('#b9bec2', 0.3, 0.8),
      dark = plain('#24272a', 0.7)
    const sign = signMat(d.sign, d.col[0], d.col[1], 768, 150)
    c.box(1.9, 0.62, 0.86, 0, 0.3, 0, paint, wood)
    c.box(2.04, 0.05, 1.0, 0, 0.92, 0, wood, wood)
    for (const dx of [-0.62, 0, 0.62]) c.box(0.5, 0.42, 0.02, dx, 0.4, 0.44, pale, pale)
    for (const sx of [-1, 1]) {
      c.add(new THREE.TorusGeometry(0.3, 0.028, 8, 24), dark, c.place(sx * 0.99, 0.31, 0, Math.PI / 2))
      for (let i = 0; i < 4; i++) c.add(new THREE.BoxGeometry(0.02, 0.58, 0.02), steel, c.place(sx * 0.99, 0.31, 0, 0, (i * Math.PI) / 4))
      for (const sz of [-1, 1]) c.box(0.035, 1.25, 0.035, sx * 0.96, 0.95, sz * 0.44, steel, steel)
    }
    for (const s of [1, -1]) c.add(new THREE.PlaneGeometry(1.98, 0.4), sign, c.place(0, 2.0, s * 0.48, s > 0 ? 0 : Math.PI))
    // tent roof
    for (let i = 0; i < 8; i++) {
      const m = plain(i % 2 ? d.col[1] : d.col[0], 0.9)
      for (const s of [1, -1]) c.add(new THREE.PlaneGeometry(0.28, 0.86), m, c.place(-0.98 + i * 0.28, 2.42, s * 0.36, 0, -s * 1.05))
    }
    for (const dx of [-0.6, 0, 0.6]) c.sphere(0.05, dx, 1.72, 0.36, new THREE.MeshBasicMaterial({ color: '#ffe2a6', toneMapped: false }))
    this.goods(c, d.id, { steel, dark, wood })
    c.box(0.5, 0.42, 0.36, 1.4, 0, -0.3, wood, plain('#d9c79a', 0.9))
    const g = new THREE.Group()
    c.build(g)
    g.position.set(q.x, this.w.hf.at(q.x, q.z) + 0.1, q.z)
    g.rotation.y = q.yaw
    return g
  }
  private goods(c: Collector, id: string, m: Record<'steel' | 'dark' | 'wood', THREE.Material>) {
    const y = 0.98
    if (id === 'simit') {
      for (let i = 0; i < 24; i++) simit(c, -0.72 + (i % 6) * 0.19, y + 0.022 + Math.floor(i / 12) * 0.036, -0.14 + (Math.floor(i / 6) % 2) * 0.2, 0, i)
      c.cyl(0.13, 0.17, 0.32, 0.68, y, -0.08, m.steel, 16)
      c.cyl(0.09, 0.12, 0.18, 0.68, y + 0.32, -0.08, m.steel, 16)
      for (let i = 0; i < 4; i++) cup(c, 0.48 + i * 0.12, y, 0.28, true)
    } else if (id === 'misir') {
      grill(c, -0.3, y, 0, 1.1, 0.5, true)
      for (let i = 0; i < 9; i++) cornCob(c, -0.76 + i * 0.115, y + 0.2, 0.03, (i % 3) * 0.05)
      for (let i = 0; i < 5; i++) c.cyl(0.055, 0.042, 0.12, 0.45 + (i % 3) * 0.14, y, -0.1 + Math.floor(i / 3) * 0.16, plain('#f3ead8', 0.7), 12)
    } else if (id === 'kestane') {
      c.cyl(0.42, 0.42, 0.14, -0.35, y, 0, m.dark, 24)
      for (let i = 0; i < 46; i++) {
        const a = i * 2.4,
          q = 0.057 * Math.sqrt(i)
        chestnut(c, -0.35 + Math.cos(a) * q, y + 0.155 + (i < 8 ? 0.03 : 0), Math.sin(a) * q, i)
      }
      for (let i = 0; i < 6; i++) chestnutCone(c, 0.38 + (i % 3) * 0.17, y, -0.1 + Math.floor(i / 3) * 0.2, i)
    } else if (id === 'orcik') {
      c.cyl(0.011, 0.011, 1.88, -0.94, 1.66, 0.1, m.steel, 8, false, 0, -Math.PI / 2)
      for (let i = 0; i < 15; i++) orcik(c, -0.75 + i * 0.107, 1.66, 0.1 + (i % 2) * 0.03, i)
      for (let i = 0; i < 4; i++) pestil(c, -0.66 + i * 0.44, y, 0.18, i, i % 2 === 0)
    } else if (id === 'meyve') {
      basket(c, -0.62, y, 0.05, 'apple')
      basket(c, 0, y, 0.05, 'grape')
      basket(c, 0.62, y, 0.05, 'apricot')
    } else if (id === 'cicek') {
      for (let b = 0; b < 5; b++) {
        const x = -0.72 + b * 0.36
        c.cyl(0.13, 0.1, 0.26, x, y, 0, m.steel, 14)
        flowers(c, x, y, 0, ['#c3283c', '#f2c53a', '#f4f0ea', '#e07aa8', '#8a4ab8'][b], b)
      }
    } else {
      grill(c, -0.36, y, 0, 1.0, 0.5)
      for (let i = 0; i < 5; i++) loaf(c, 0.55 + (i % 2) * 0.1, y + Math.floor(i / 2) * 0.05, -0.24 + (i % 2) * 0.12, 0.15 * (i - 2))
      for (let i = 0; i < 2; i++) kofteEkmek(c, 0.5 + i * 0.28, y, 0.24, 0.3)
    }
  }

  /** brings the street in line with the books */
  sync(s: CareerState) {
    const q = s.stall
    const key = q?.spot ? `${q.def}|${q.spot.x}|${q.spot.z}` : ''
    if (key !== this.stallKey) {
      this.stallKey = key
      if (this.stall) this.drop(this.stall)
      this.stall = null
      this.solid.x = this.solid.z = 1e9
      if (q?.spot) {
        this.stall = this.buildStall(STALL_DEFS.find((d) => d.id === q.def)!, q.spot)
        this.group.add(this.stall)
        this.solid.x = q.spot.x
        this.solid.z = q.spot.z
      }
      if (this.helper) this.peds.unpost(this.helper)
      this.helper = null
      this.crowd(0, s)
    }
    const want = !!(q?.spot && q.helper)
    if (want && !this.helper) {
      const p = q!.spot!
      this.helper = this.peds.post({ x: p.x - Math.sin(p.yaw) * 1.0, z: p.z - Math.cos(p.yaw) * 1.0, yaw: p.yaw, name: WORKERS[0], role: 'Çırağın', shopId: 0, shirt: STALL_DEFS.find((d) => d.id === q!.def)!.col[0], coat: false, female: false, scarf: false, skin: 1, hair: 0 })
    } else if (!want && this.helper) {
      this.peds.unpost(this.helper)
      this.helper = null
    }
    const live = new Set(s.biz.map((b) => b.key))
    for (const [k, g] of this.fronts)
      if (!live.has(k)) {
        this.drop(g)
        this.fronts.delete(k)
      }
    for (const b of s.biz) if (!this.fronts.has(b.key)) this.fronts.set(b.key, this.front(b))
    const L = this.w.shops
    for (let i = L.length - 1; i >= 0; i--) if (L[i].id >= OWN) L.splice(i, 1)
    s.biz.forEach((b, i) => {
      // a mall has its own door already
      if (b.def !== 'avm') L.push(this.shop(b, i))
    })
    // what has been taken is no longer on offer
    const gone = (p: Spot) => [...s.homes, ...s.biz.map((b) => b.spot)].some((o) => Math.hypot(o.x - p.x, o.z - p.z) < 1)
    for (const l of [this.homes, this.shops, this.big] as Spot[][])
      for (let i = l.length - 1; i >= 0; i--)
        if (gone(l[i])) {
          const k = `${l[i].x},${l[i].z}`
          const g = this.ads.get(k)
          if (g) this.drop(g)
          this.ads.delete(k)
          l.splice(i, 1)
        }
  }
  get queued() {
    return this.queue.length
  }
  /** people waiting in front of the stall */
  crowd(n: number, s: CareerState) {
    const p = s.stall?.spot
    while (this.queue.length > (p ? n : 0)) this.peds.unpost(this.queue.shift()!)
    if (!p) return
    const fx = Math.sin(p.yaw),
      fz = Math.cos(p.yaw)
    while (this.queue.length < n) {
      const f = Math.random() < 0.45
      this.queue.push(this.peds.post({ x: p.x, z: p.z, yaw: p.yaw + Math.PI, name: 'Müşteri', role: 'Müşteri', shopId: 0, shirt: ['#3a6bc4', '#7a4a32', '#4f7a5a', '#b0a08a', '#6a3a5a'][Math.floor(Math.random() * 5)], coat: false, female: f, scarf: f && Math.random() < 0.5, skin: Math.floor(Math.random() * 3), hair: Math.floor(Math.random() * 4) }))
    }
    this.queue.forEach((q, i) => {
      q.x = p.x + fx * (1.35 + i * 0.95) + fz * (i % 2) * 0.25
      q.z = p.z + fz * (1.35 + i * 0.95) - fx * (i % 2) * 0.25
      q.y = this.w.hf.at(q.x, q.z) + 0.18
    })
  }
  update(x: number, z: number) {
    for (const m of [this.fronts, this.ads]) for (const g of m.values()) g.visible = Math.abs(g.position.x - x) < (m === this.ads ? 120 : 260) && Math.abs(g.position.z - z) < (m === this.ads ? 120 : 260)
    if (this.stall) this.stall.visible = Math.hypot(this.stall.position.x - x, this.stall.position.z - z) < 260
  }
}
