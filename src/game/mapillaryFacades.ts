import * as THREE from 'three'
import type { BuildingData, Heightfield, WorldData } from './data'
import type { Balconies } from './balconies'
import type { BuildingIndex, RoadIndex } from './roadnet'
import { analyseFacade, buildFacade, lightFacades, type FacadeModel } from './facadeModel'
import type { HouseDoors } from './burglary'

/**
 * House fronts modelled after real street photos. Mapillary (Graph API v4) is asked for the photos around the player; a
 * photo that looks at a building's street wall is straightened, measured (facadeModel.ts) and the wall is rebuilt in 3D from
 * those measurements. No photo is ever shown in the game. A wall without a usable photo keeps its procedural facade.
 */

const TOKEN: string = (import.meta.env.VITE_MAPILLARY_CLIENT_TOKEN ?? '').trim()
const API = 'https://graph.mapillary.com'
const FIELDS = 'id,thumb_1024_url,thumb_2048_url,compass_angle,computed_compass_angle,is_pano,geometry,computed_geometry'
const RAD = Math.PI / 180
const DAY = 86400e3
const CELL_TTL = 14 * DAY // new photos show up within two weeks
const FACE_TTL = 90 * DAY
const MODEL_V = 2 // raise when the measuring changes
const URL_TTL = 6 * 3600e3 // the image links are signed and expire
const FACE_MAX = 3000 // measured walls kept on disk
const CAM_H = 2.3
const FLAT_FOV = 62 * RAD // typical phone; Mapillary does not always know the lens
const TEX_W = 512

export interface StreetPhoto {
  id: string
  lat: number
  lon: number
  /** true bearing of the image centre, degrees clockwise from north */
  compass: number
  pano: boolean
  url: string
}
interface CellRecord {
  k: string
  t: number
  photos: StreetPhoto[]
}
interface FaceRecord {
  k: string
  t: number
  /** null: the photo shows no readable front */
  model: FacadeModel | null
}
/** the wall as seen from the camera, metres: along = signed distance of its left end, dist = distance to its plane */
export interface WallView {
  wallBearing: number
  dist: number
  left: number
  width: number
  bottom: number
  top: number
}

// ---- disk cache ------------------------------------------------------------------------------------------------
class Cache {
  private db: Promise<IDBDatabase | null> | null = null
  private mem = new Map<string, CellRecord>()
  private open() {
    return (this.db ??= new Promise((res) => {
      try {
        const r = indexedDB.open('elazig-mapillary', 2)
        r.onupgradeneeded = () => {
          const names = r.result.objectStoreNames
          if (!names.contains('cells')) r.result.createObjectStore('cells', { keyPath: 'k' })
          if (names.contains('faces')) r.result.deleteObjectStore('faces') // version 1 kept pictures
          r.result.createObjectStore('models', { keyPath: 'k' }).createIndex('t', 't')
        }
        r.onsuccess = () => res(r.result)
        r.onerror = r.onblocked = () => res(null)
      } catch {
        res(null) // private mode: this session's memory still avoids repeats
      }
    }))
  }
  private async get<T>(store: string, k: string): Promise<T | null> {
    const db = await this.open()
    if (!db) return null
    return new Promise((res) => {
      const r = db.transaction(store).objectStore(store).get(k)
      r.onsuccess = () => res((r.result as T) ?? null)
      r.onerror = () => res(null)
    })
  }
  private async put(store: string, v: unknown) {
    const db = await this.open()
    if (!db) return
    try {
      db.transaction(store, 'readwrite').objectStore(store).put(v)
    } catch {
      /* storage full: play on without the disk copy */
    }
  }
  async cell(k: string): Promise<CellRecord | null> {
    const m = this.mem.get(k) ?? (await this.get<CellRecord>('cells', k))
    return m && Date.now() - m.t < CELL_TTL ? m : null
  }
  putCell(c: CellRecord) {
    this.mem.set(c.k, c)
    void this.put('cells', c)
  }
  async model(k: string): Promise<FaceRecord | null> {
    const f = await this.get<FaceRecord>('models', k)
    return f && Date.now() - f.t < FACE_TTL ? f : null
  }
  async putModel(k: string, model: FacadeModel | null) {
    await this.put('models', { k, t: Date.now(), model })
    const db = await this.open()
    if (!db) return
    const st = db.transaction('models', 'readwrite').objectStore('models')
    const n = st.count()
    n.onsuccess = () => {
      let extra = n.result - FACE_MAX
      if (extra <= 0) return
      st.index('t').openCursor().onsuccess = (e) => {
        const cur = (e.target as IDBRequest<IDBCursorWithValue | null>).result
        if (!cur || extra-- <= 0) return
        cur.delete()
        cur.continue()
      }
    }
  }
}

// ---- API -------------------------------------------------------------------------------------------------------
interface ApiImage {
  id: string
  thumb_1024_url?: string
  thumb_2048_url?: string
  compass_angle?: number
  computed_compass_angle?: number
  is_pano?: boolean
  geometry?: { coordinates: [number, number] }
  computed_geometry?: { coordinates: [number, number] }
}

export class MapillaryService {
  private cache = new Cache()
  private chain: Promise<unknown> = Promise.resolve()
  private pendingCells = new Map<string, Promise<CellRecord | null>>()
  private waitUntil = 0
  private strikes = 0
  /** set once the key is missing or refused; nothing is requested any more */
  off = !TOKEN
  stats = { requests: 0, cacheHits: 0, photos: 0 }

  /** one request at a time, at least 300 ms apart, longer after an error */
  private api<T>(path: string): Promise<T | null> {
    const run = async (): Promise<T | null> => {
      if (this.off) return null
      const wait = this.waitUntil - Date.now()
      if (wait > 0) await new Promise((r) => setTimeout(r, wait))
      this.waitUntil = Date.now() + 300
      this.stats.requests++
      try {
        const r = await fetch(API + path, { headers: { Authorization: 'OAuth ' + TOKEN }, signal: AbortSignal.timeout(15000) })
        if (r.status === 401 || r.status === 403) {
          this.off = true
          console.warn('Mapillary: anahtar kabul edilmedi, gerçek cepheler kapalı')
          return null
        }
        if (!r.ok) throw new Error(String(r.status))
        this.strikes = 0
        return (await r.json()) as T
      } catch {
        this.strikes++
        this.waitUntil = Date.now() + Math.min(120e3, 2000 * 2 ** this.strikes)
        return null
      }
    }
    const p = this.chain.then(run, run)
    this.chain = p
    return p
  }

  private toPhoto(i: ApiImage): StreetPhoto | null {
    const g = i.computed_geometry ?? i.geometry
    const url = (i.is_pano ? i.thumb_2048_url : i.thumb_1024_url) ?? i.thumb_1024_url
    const compass = i.computed_compass_angle ?? i.compass_angle
    if (!g || !url || compass === undefined) return null
    return { id: i.id, lon: g.coordinates[0], lat: g.coordinates[1], compass, pano: !!i.is_pano, url }
  }

  /** every photo of the ~220 m map square around the point; a street is asked for once, then read from the cache */
  private cellAt(lat: number, lon: number): Promise<CellRecord | null> {
    const S = 0.002
    const i = Math.floor(lat / S),
      j = Math.floor(lon / S)
    const k = i + ',' + j
    const running = this.pendingCells.get(k)
    if (running) return running
    const p = (async () => {
      const hit = await this.cache.cell(k)
      if (hit) {
        this.stats.cacheHits++
        return hit
      }
      const box = [j * S, i * S, (j + 1) * S, (i + 1) * S].map((v) => v.toFixed(6)).join(',')
      const r = await this.api<{ data?: ApiImage[] }>(`/images?fields=${FIELDS}&limit=300&bbox=${box}`)
      if (!r?.data) return null
      const rec: CellRecord = { k, t: Date.now(), photos: r.data.map((q) => this.toPhoto(q)).filter((q) => q !== null) }
      this.stats.photos += rec.photos.length
      this.cache.putCell(rec)
      return rec
    })()
    this.pendingCells.set(k, p)
    void p.finally(() => this.pendingCells.delete(k))
    return p
  }

  /** photos within `r` metres, or null when the service could not answer (try again later) */
  async photosNear(lat: number, lon: number, r = 45): Promise<{ photo: StreetPhoto; t: number }[] | null> {
    const dy = r / 110574,
      dx = r / (111320 * Math.cos(lat * RAD))
    const keys = new Map<string, [number, number]>()
    for (const a of [lat - dy, lat + dy]) for (const o of [lon - dx, lon + dx]) keys.set(Math.floor(a / 0.002) + ',' + Math.floor(o / 0.002), [a, o])
    const out: { photo: StreetPhoto; t: number }[] = []
    for (const [a, o] of keys.values()) {
      const c = await this.cellAt(a, o)
      if (!c) return null
      for (const photo of c.photos) if (Math.hypot((photo.lat - lat) / dy, (photo.lon - lon) / dx) <= 1) out.push({ photo, t: c.t })
    }
    return out
  }

  private last: { id: string; img: Promise<ImageData | null> } | null = null
  private pixels(p: StreetPhoto, t: number): Promise<ImageData | null> {
    if (this.last?.id === p.id) return this.last.img // neighbours usually share one panorama
    const img = (async () => {
      let url = p.url
      if (Date.now() - t > URL_TTL) {
        const f = await this.api<ApiImage>(`/${p.id}?fields=${FIELDS}`)
        url = (f && this.toPhoto(f)?.url) || url
      }
      try {
        const r = await fetch(url, { signal: AbortSignal.timeout(20000) })
        if (!r.ok) return null
        const b = await createImageBitmap(await r.blob())
        const c = document.createElement('canvas')
        c.width = b.width
        c.height = b.height
        const x = c.getContext('2d', { willReadFrequently: true })!
        x.drawImage(b, 0, 0)
        b.close()
        return x.getImageData(0, 0, c.width, c.height)
      } catch {
        return null
      }
    })()
    this.last = { id: p.id, img }
    return img
  }

  /** the wall in the photo, straightened and measured; null when it cannot be read, undefined when the photo did not load */
  async facade(p: StreetPhoto, t: number, view: WallView): Promise<FacadeModel | null | undefined> {
    const key = MODEL_V + '|' + p.id + '|' + [view.wallBearing, view.dist, view.left, view.width, view.bottom, view.top].map((v) => v.toFixed(1)).join('|')
    const hit = await this.cache.model(key)
    if (hit) return hit.model
    const src = await this.pixels(p, t)
    if (!src) return undefined
    const img = projectFacade(src, p, view, TEX_W, Math.round(Math.min(768, Math.max(128, (TEX_W * (view.top - view.bottom)) / view.width))))
    const model = img && analyseFacade(img, view.width, view.top - view.bottom)
    void this.cache.putModel(key, model)
    return model
  }
}

/**
 * Equirectangular (or plain photo) to rectilinear: for every texel of the wall the ray from the camera is turned into a
 * bearing and an elevation, and the photo is read there. `wallBearing` is the direction the wall faces.
 */
export function projectFacade(src: ImageData, photo: { compass: number; pano: boolean }, view: WallView, W: number, H: number): ImageData | null {
  const { width: sw, height: sh, data: s } = src
  const out = new ImageData(W, H)
  const o = out.data
  const focal = sw / 2 / Math.tan(FLAT_FOV / 2)
  const look = (view.wallBearing + 180) * RAD // from the street towards the wall
  const cam = photo.compass * RAD
  let miss = 0
  for (let x = 0; x < W; x++) {
    const along = view.left + ((x + 0.5) / W) * view.width
    let yaw = look + Math.atan2(along, view.dist) - cam
    yaw -= Math.round(yaw / (2 * Math.PI)) * 2 * Math.PI
    const flat = Math.hypot(along, view.dist)
    for (let y = 0; y < H; y++) {
      const up = view.top - ((y + 0.5) / H) * (view.top - view.bottom) - CAM_H
      let u: number, v: number
      if (photo.pano) {
        u = (0.5 + yaw / (2 * Math.PI)) * sw - 0.5
        v = (0.5 - Math.atan2(up, flat) / Math.PI) * sh - 0.5
      } else {
        const fwd = Math.cos(yaw) * flat
        u = fwd > 0.1 ? sw / 2 + (Math.sin(yaw) * flat * focal) / fwd : -1
        v = sh / 2 - (up * focal) / Math.max(0.1, fwd)
        if (u < 0 || u > sw - 1 || v < 0 || v > sh - 1) {
          miss++
          u = Math.max(0, Math.min(sw - 1, u))
          v = Math.max(0, Math.min(sh - 1, v))
        }
      }
      const v0 = Math.max(0, Math.min(sh - 2, Math.floor(v))),
        fv = Math.max(0, Math.min(1, v - v0))
      const uf = Math.floor(u),
        fu = u - uf
      const u0 = photo.pano ? (uf + sw) % sw : Math.min(sw - 1, uf),
        u1 = photo.pano ? (u0 + 1) % sw : Math.min(sw - 1, u0 + 1)
      const a = (v0 * sw + u0) * 4,
        b = (v0 * sw + u1) * 4,
        d = sw * 4,
        q = (y * W + x) * 4
      for (let c = 0; c < 3; c++) o[q + c] = (s[a + c] * (1 - fu) + s[b + c] * fu) * (1 - fv) + (s[a + d + c] * (1 - fu) + s[b + d + c] * fu) * fv
      o[q + 3] = 255
    }
  }
  if (miss > W * H * 0.12) return null // too much of the wall is outside the frame
  return out
}

// ---- game map <-> real world -------------------------------------------------------------------------------------
/** real centres of the district blocks (scripts/districts.mjs); on the game map they sit closer together than in reality */
const DISTRICT_GEO: Record<string, [number, number]> = {
  baskil: [38.5678, 38.8238],
  keban: [38.7943, 38.7444],
  agin: [38.9422, 38.7186],
  sivrice: [38.4474, 39.3083],
  maden: [38.3932, 39.6702],
  kovancilar: [38.7189, 39.8659],
  palu: [38.6935, 39.9289],
  alacakaya: [38.4622, 39.8625],
  aricak: [38.5634, 40.1345],
  karakocan: [38.9564, 40.038],
}
const KZ = 110574
export interface GeoFrame {
  lat: number
  lon: number
  x: number
  z: number
}
const kx = (f: GeoFrame) => 111320 * Math.cos(f.lat * RAD)

interface Wall {
  ax: number
  az: number
  bx: number
  bz: number
  len: number
  nx: number
  nz: number
}
interface Site {
  i: number
  x: number
  z: number
  frame: GeoFrame
  wall: Wall | null | undefined // undefined: not looked at yet
  state: 0 | 1 | 2 | 3 // idle, loading, shown, no photo
  retry: number
  model?: THREE.Group
}
const GRID = 100

export class MapillaryFacades {
  group = new THREE.Group()
  /** metres around the player; 0 switches the photos off */
  radius = 150
  /** fronts modelled after a photo right now (drives the credit line) */
  shown = 0
  service = new MapillaryService()
  /** set by the world once the street doors exist: the new front leaves them open */
  doors: HouseDoors | null = null
  /** shop and home entrances: those walls keep their sign, awning and door */
  taken: { x: number; z: number }[] = []
  private grid = new Map<string, Site[]>()
  private live = new Set<Site>()
  private busy = 0
  private t = 0

  constructor(
    data: WorldData,
    skip: Set<number>,
    private buildings: BuildingData[],
    private heights: number[],
    private hf: Heightfield,
    private roads: RoadIndex,
    private bIndex: BuildingIndex,
    private balconies: Balconies,
  ) {
    const frames = data.districts?.map((d) => ({ d, geo: DISTRICT_GEO[d.id] })).filter((q) => q.geo) ?? []
    const m = data.merkez
    buildings.forEach((b, i) => {
      if (skip.has(i) || b.t === 1 || b.p.length < 6) return
      let x = 0,
        z = 0
      const n = b.p.length / 2
      for (let k = 0; k < n; k++) {
        x += b.p[k * 2] / n
        z += b.p[k * 2 + 1] / n
      }
      const q = frames.find(({ d }) => Math.abs(d.x - x) <= d.h + 60 && Math.abs(d.z - z) <= d.h + 60)
      let frame: GeoFrame
      if (q) frame = { lat: q.geo[0], lon: q.geo[1], x: q.d.x, z: q.d.z }
      else if (!m || (x > m.x0 && x < m.x1 && z > m.z0 && z < m.z1)) frame = { ...data.origin, x: 0, z: 0 }
      else return // invented filler between the towns: no real address
      const k = Math.floor(x / GRID) + ',' + Math.floor(z / GRID)
      const s: Site = { i, x, z, frame, wall: undefined, state: 0, retry: 0 }
      const l = this.grid.get(k)
      if (l) l.push(s)
      else this.grid.set(k, [s])
    })
  }

  /** the longest wall that has a street in front of it */
  private frontWall(s: Site): Wall | null {
    const p = this.buildings[s.i].p
    const n = p.length / 2
    let best: Wall | null = null,
      score = 0
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n
      const ax = p[i * 2],
        az = p[i * 2 + 1],
        bx = p[j * 2],
        bz = p[j * 2 + 1]
      const len = Math.hypot(bx - ax, bz - az)
      if (len < 4 || len > 60) continue
      const nx = (bz - az) / len,
        nz = -(bx - ax) / len
      const mx = (ax + bx) / 2,
        mz = (az + bz) / 2
      const own = this.taken.some((q) => {
        const t = ((q.x - ax) * (bx - ax) + (q.z - az) * (bz - az)) / len
        return t > -3 && t < len + 3 && Math.abs((q.x - ax) * nx + (q.z - az) * nz) < 4
      })
      if (own) continue
      let d = 0
      for (const q of [3, 6, 10, 15, 21])
        if (this.roads.surface(mx + nx * q, mz + nz * q) >= 0) {
          d = q
          break
        }
      if (!d || this.bIndex.insideAny(mx + nx * 1.5, mz + nz * 1.5)) continue
      const v = len / (d + 8)
      if (v > score) {
        score = v
        best = { ax, az, bx, bz, len, nx, nz }
      }
    }
    return best
  }

  /** the photos that see the wall, best first, with the wall measured from each camera */
  private pick(s: Site, w: Wall, photos: { photo: StreetPhoto; t: number }[], y: [number, number]) {
    const K = kx(s.frame)
    const mx = (w.ax + w.bx) / 2,
      mz = (w.az + w.bz) / 2
    // bearing the wall faces: x is east, z is south
    const wallBearing = (Math.atan2(w.nx, -w.nz) / RAD + 360) % 360
    const out: { cost: number; photo: StreetPhoto; t: number; view: WallView }[] = []
    for (const { photo, t } of photos) {
      const cx = (photo.lon - s.frame.lon) * K + s.frame.x,
        cz = -(photo.lat - s.frame.lat) * KZ + s.frame.z
      const dist = (cx - mx) * w.nx + (cz - mz) * w.nz
      if (dist < 3.5 || dist > 32) continue
      const side = Math.hypot(cx - mx, cz - mz)
      if (side > dist * 1.7) continue // too slanted to straighten
      if (!photo.pano) {
        const off = Math.abs(((photo.compass - wallBearing - 180 + 540) % 360) - 180)
        if (off > 22) continue
      }
      let hidden = this.bIndex.insideAny(cx, cz)
      for (let k = 1; k < 6 && !hidden; k++) hidden = this.bIndex.insideAny(mx + w.nx * 0.8 + ((cx - mx) * k) / 6, mz + w.nz * 0.8 + ((cz - mz) * k) / 6)
      if (hidden) continue
      const cost = side + (photo.pano ? 0 : 6)
      // seen from the street the wall's right end is a (outward normal = (dz, -dx)), so distances run from b to a
      const rx = (w.ax - w.bx) / w.len,
        rz = (w.az - w.bz) / w.len
      out.push({ cost, photo, t, view: { wallBearing, dist, left: (w.bx - cx) * rx + (w.bz - cz) * rz, width: w.len, bottom: y[0], top: y[1] } })
    }
    return out.sort((p, q) => p.cost - q.cost)
  }

  private async load(s: Site) {
    s.state = 1
    this.busy++
    try {
      const w = s.wall!
      const mx = (w.ax + w.bx) / 2,
        mz = (w.az + w.bz) / 2
      const lat = s.frame.lat - (mz - s.frame.z) / KZ,
        lon = s.frame.lon + (mx - s.frame.x) / kx(s.frame)
      const photos = await this.service.photosNear(lat, lon)
      if (!photos) {
        s.state = 0
        s.retry = performance.now() + 30e3
        return
      }
      // same storey base as the painted facade
      const p = this.buildings[s.i].p
      let lo = this.hf.at(s.x, s.z),
        hi = lo
      for (let i = 0; i < p.length; i += 2) {
        const g = this.hf.at(p[i], p[i + 1])
        lo = Math.min(lo, g)
        hi = Math.max(hi, g)
      }
      const street = this.hf.at(mx + w.nx * 2, mz + w.nz * 2)
      const top = hi + this.heights[s.i]
      // a lorry or a tree may stand before one camera: try the next viewpoints, a few metres apart
      let model: FacadeModel | null = null,
        failed = false,
        tries = 0
      const seen: number[] = []
      for (const c of this.pick(s, w, photos, [0, top - street])) {
        const at = c.view.left
        if (seen.some((q) => Math.abs(q - at) < 2.5)) continue
        seen.push(at)
        const m = await this.service.facade(c.photo, c.t, c.view)
        if (m === undefined) failed = true
        else if (m) {
          model = m
          break
        }
        if (++tries >= 4) break
      }
      if (!model) {
        s.state = failed ? 0 : 3
        s.retry = performance.now() + 60e3
        return
      }
      if (s.state !== 1) return
      // wall space: x from b to a (left to right from the street), z outwards
      const door = this.doors?.onWall(w.ax, w.az, w.bx, w.bz) ?? null
      const g = buildFacade(model, w.len, top - street, s.i, door === null ? null : w.len - door)
      g.matrixAutoUpdate = false
      g.matrix.makeBasis(new THREE.Vector3((w.ax - w.bx) / w.len, 0, (w.az - w.bz) / w.len), new THREE.Vector3(0, 1, 0), new THREE.Vector3(w.nx, 0, w.nz)).setPosition(w.bx, street, w.bz)
      s.model = g
      this.group.add(g)
      this.balconies.hideWall(w.ax, w.az, w.bx, w.bz, true) // the model has its own balconies
      s.state = 2
      this.live.add(s)
    } finally {
      this.busy--
    }
  }

  private drop(s: Site) {
    if (s.model) {
      for (const m of s.model.children) (m as THREE.Mesh).geometry.dispose()
      this.group.remove(s.model)
      s.model = undefined
      const w = s.wall!
      this.balconies.hideWall(w.ax, w.az, w.bx, w.bz, false)
    }
    s.state = 0
    this.live.delete(s)
  }

  update(dt: number, x: number, z: number) {
    const on = this.radius > 0 && !this.service.off
    this.group.visible = on
    this.shown = on ? this.live.size : 0
    if (!on) return
    lightFacades()
    this.t += dt
    if (this.t < 0.4) return
    this.t = 0
    for (const s of this.live) if (Math.hypot(s.x - x, s.z - z) > this.radius * 1.5) this.drop(s)
    if (this.busy >= 2) return
    const now = performance.now()
    let next: Site | null = null,
      nd = this.radius
    const n = Math.ceil(this.radius / GRID)
    const ci = Math.floor(x / GRID),
      cj = Math.floor(z / GRID)
    for (let i = -n; i <= n; i++)
      for (let j = -n; j <= n; j++)
        for (const s of this.grid.get(ci + i + ',' + (cj + j)) ?? []) {
          if (s.state !== 0 || s.wall === null || s.retry > now) continue
          const d = Math.hypot(s.x - x, s.z - z)
          if (d < nd) {
            nd = d
            next = s
          }
        }
    if (!next) return
    if (next.wall === undefined) next.wall = this.frontWall(next)
    if (next.wall) void this.load(next)
    else this.t = 0.35
  }

  /** development only: pretend the map lies somewhere else on earth, to try walls where photos exist */
  debugFrame(lat: number, lon: number, x: number, z: number) {
    for (const l of this.grid.values())
      for (const s of l) {
        this.drop(s)
        s.frame = { lat, lon, x, z }
      }
  }
}
