import { later } from './streaming'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { mulberry, polyArea, type Heightfield, type WorldData } from './data'
import type { BuildingIndex, RoadIndex } from './roadnet'
import { makeCanvas, rest } from './util'
import { displace, heightOf } from '../graphics/surfaces'
import { signMaterial } from './signage'
import { EXTRA_LANDMARKS, sigFor } from './signature'

export interface LMTarget {
  n: string
  a: string
  x: number
  z: number
  bi: number
  cx: number
  cz: number
  ang: number
  w: number
  l: number
  hasFoot: boolean
  hide?: number[]
  /** nature landmarks: height of the hand-shaped ground pad they stand on */
  base?: number
  /** height the finished model stands at */
  y?: number
}

/** archetypes that keep the older, dedicated builders (mall signage, stadium) */
const KEEP_GENERIC = new Set(['mall', 'stadium'])
const keepGeneric = (t: { a: string; n: string }) => KEEP_GENERIC.has(t.a) && !sigFor(t.n)
const DEF: Record<string, [number, number]> = {
  castle: [120, 72], mosque_old: [22, 18], mosque_big: [24, 26], tomb: [9, 9], church: [14, 24], mansion: [18, 14], museum: [26, 18], bazaar: [60, 14], gov: [40, 20], court: [36, 18],
  university: [50, 22], hospital: [56, 28], station: [50, 14], culture: [40, 30], gate: [18, 5], hotel: [24, 20], school: [40, 16], police: [28, 16], house_old: [12, 10], office: [22, 16], warehouse_old: [24, 12], monument: [8, 8], sporthall: [40, 30], busterm: [50, 20], library: [24, 18], post: [24, 16],
}

function obb(p: number[]) {
  const n = p.length / 2
  let best = 0,
    ang = 0
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n
    const l = Math.hypot(p[j * 2] - p[i * 2], p[j * 2 + 1] - p[i * 2 + 1])
    if (l > best) {
      best = l
      ang = Math.atan2(p[j * 2 + 1] - p[i * 2 + 1], p[j * 2] - p[i * 2])
    }
  }
  const ca = Math.cos(ang),
    sa = Math.sin(ang)
  let u0 = 1e9,
    u1 = -1e9,
    v0 = 1e9,
    v1 = -1e9
  let sx = 0,
    sz = 0
  for (let i = 0; i < n; i++) {
    sx += p[i * 2]
    sz += p[i * 2 + 1]
  }
  const cx = sx / n,
    cz = sz / n
  for (let i = 0; i < n; i++) {
    const u = (p[i * 2] - cx) * ca + (p[i * 2 + 1] - cz) * sa
    const v = -(p[i * 2] - cx) * sa + (p[i * 2 + 1] - cz) * ca
    u0 = Math.min(u0, u)
    u1 = Math.max(u1, u)
    v0 = Math.min(v0, v)
    v1 = Math.max(v1, v)
  }
  return { cx: cx + ca * (u0 + u1) * 0.5 - sa * (v0 + v1) * 0.5, cz: cz + sa * (u0 + u1) * 0.5 + ca * (v0 + v1) * 0.5, ang, w: u1 - u0, l: v1 - v0 }
}

export function resolveLandmarks(data: WorldData, bIndex: BuildingIndex, roads: RoadIndex): LMTarget[] {
  const out: LMTarget[] = []
  const seen = new Set<string>()
  const all: { n: string; a: string; x: number; z: number; w?: number; l?: number; extra?: boolean }[] = [...(data.landmarks ?? [])]
  for (const e of EXTRA_LANDMARKS) if (!all.some((q) => q.n === e.n)) all.push({ ...e, extra: true })
  for (const L of all) {
    if (sigFor(L.n)) {
      if (seen.has(L.n)) continue
      seen.add(L.n)
    }
    let a = L.a
    if (a === 'mosque_big' && /ulu cami/i.test(L.n)) a = 'mosque_old'
    const def = DEF[a] ?? DEF.office
    let bi = -1
    if (!['castle', 'gate', 'monument'].includes(a) && !(L.extra && L.w)) {
      bi = bIndex.findAt(L.x, L.z)
      if (bi < 0) bi = bIndex.nearestBuilding(L.x, L.z, a === 'hospital' || a === 'university' ? 50 : 28)
      if (bi >= 0) {
        const ar = polyArea(data.buildings[bi].p)
        if (ar > 30000 || ar < 25) bi = -1
      }
    }
    let t: LMTarget
    if (bi >= 0) {
      const o = obb(data.buildings[bi].p)
      t = { n: L.n, a, x: L.x, z: L.z, bi, cx: o.cx, cz: o.cz, ang: o.ang, w: Math.max(o.w, def[0] * 0.45), l: Math.max(o.l, def[1] * 0.45), hasFoot: true }
    } else t = { n: L.n, a, x: L.x, z: L.z, bi: -1, cx: L.x, cz: L.z, ang: 0, w: L.w ?? def[0], l: L.l ?? def[1], hasFoot: false }
    if (a === 'castle') {
      const cp = data.pois.find((p) => /^harput kalesi$/i.test(p.n))
      if (cp) {
        t.cx = t.x = cp.x
        t.cz = t.z = cp.z
      }
      t.ang = 0
      t.hide = []
      data.buildings.forEach((b, i) => {
        const n = b.p.length / 2
        let sx = 0,
          sz = 0
        for (let j = 0; j < n; j++) {
          sx += b.p[j * 2]
          sz += b.p[j * 2 + 1]
        }
        if (Math.hypot(sx / n - t.cx, sz / n - t.cz) < 120 && polyArea(b.p) > 300) t.hide!.push(i)
      })
      out.push(t)
      continue
    }
    // face the nearest road
    const r = roads.nearest(t.cx, t.cz, 90)
    if (r) {
      const vx = -Math.sin(t.ang),
        vz = Math.cos(t.ang)
      if ((r.x - t.cx) * vx + (r.z - t.cz) * vz < 0) t.ang += Math.PI
    } else if (!t.hasFoot) t.ang = Math.atan2(-t.cz, -t.cx) - Math.PI / 2
    if (L.n === 'Hazar Gölü') t.ang = 0
    if (L.n === 'Elazığ Atatürk Stadyumu') {
      // the real ground lies on the empty block north of the OSM point, between the housing and Atatürk Bulvarı
      t.cx = t.x = -2414
      t.cz = t.z = 382
      t.ang = 0
      t.bi = -1
      t.hasFoot = false
      t.w = 134
      t.l = 152
    }
    out.push(t)
  }
  return out
}

/** do two convex outlines (x,z pairs) overlap? */
function overlap(a: number[], b: number[]): boolean {
  for (const p of [a, b])
    for (let i = 0; i < p.length; i += 2) {
      const j = (i + 2) % p.length
      const nx = p[j + 1] - p[i + 1],
        nz = p[i] - p[j]
      const span = (q: number[]) => {
        let lo = 1e9,
          hi = -1e9
        for (let k = 0; k < q.length; k += 2) {
          const d = q[k] * nx + q[k + 1] * nz
          lo = Math.min(lo, d)
          hi = Math.max(hi, d)
        }
        return [lo, hi]
      }
      const [a0, a1] = span(a),
        [b0, b1] = span(b)
      if (a1 <= b0 || b1 <= a0) return false
    }
  return true
}

/** invented blocks of flats (index >= from) that stand in the footprint of a landmark model */
export function blocksOnLandmarks(t: LMTarget[], buildings: { p: number[] }[], from: number): Set<number> {
  const s = new Set<number>()
  for (const x of t) {
    if (x.a === 'nature' || keepGeneric(x)) continue
    // the stadium's fence, flags and forecourt lie outside its walls
    const m = x.a === 'stadium' ? 9 : 1.5
    const hw = x.w / 2 + m,
      hl = x.l / 2 + m
    const ca = Math.cos(x.ang),
      sa = Math.sin(x.ang)
    const rect = [[-hw, -hl], [hw, -hl], [hw, hl], [-hw, hl]].flatMap(([u, v]) => [x.cx + u * ca - v * sa, x.cz + u * sa + v * ca])
    const R = Math.hypot(hw, hl) + 20
    for (let i = from; i < buildings.length; i++) {
      const p = buildings[i].p
      if (i === x.bi || Math.abs(p[0] - x.cx) > R || Math.abs(p[1] - x.cz) > R) continue
      if (overlap(rect, p)) s.add(i)
    }
  }
  return s
}

/** level the ground under every landmark so models never sink into, or float above, the hillside */
export function levelGround(t: LMTarget[], hf: Heightfield) {
  for (const x of t) {
    if (keepGeneric(x)) continue
    if (x.a === 'nature') {
      const sp = sigFor(x.n)?.pad
      const rb = sp?.basin?.r ?? 0
      const R = sp?.r ?? 40
      let sum = 0,
        n = 0
      for (let i = 0; i < 24; i++)
        for (const q of [0, 0.35, 0.7, 1]) {
          sum += hf.at(x.cx + Math.cos((i / 24) * 6.283) * R * q, x.cz + Math.sin((i / 24) * 6.283) * R * q)
          n++
        }
      let P = sum / n
      if (x.n === 'Hazar Gölü' && hf.lake) P = hf.lake.W + 0.25
      hf.patches.push({ cx: x.cx, cz: x.cz, R, B: sp?.b ?? 45, P, rb, d: sp?.basin?.d ?? 0 })
      x.base = P
      continue
    }
    const castle = x.a === 'castle'
    const hw = castle ? 40 : x.w / 2 + 5,
      hl = castle ? 32 : x.l / 2 + 11
    const ca = Math.cos(x.ang),
      sa = Math.sin(x.ang)
    let sum = 0,
      n = 0
    for (let i = -2; i <= 2; i++)
      for (let j = -2; j <= 2; j++) {
        const lx = (i / 2) * hw,
          lz = (j / 2) * hl
        sum += hf.at(x.cx + lx * ca - lz * sa, x.cz + lx * sa + lz * ca)
        n++
      }
    hf.flatten(x.cx, x.cz, x.ang, hw, hl, sum / n, castle ? 48 : 20)
  }
}

export function replacedBuildings(t: LMTarget[]): Set<number> {
  const s = new Set<number>()
  for (const x of t) {
    if (x.bi >= 0 && !keepGeneric(x)) s.add(x.bi)
    for (const h of x.hide ?? []) s.add(h)
  }
  return s
}

// ---------- textures / materials ----------
const matCache = new Map<string, THREE.MeshStandardMaterial>()
export const nightMats: THREE.MeshStandardMaterial[] = []
export const CELL = 3.2

export function facadeMat(kind: 'plaster' | 'stone' | 'glass' | 'rubble' | 'brick' | 'rock', hex: string): THREE.MeshStandardMaterial {
  const key = kind + hex
  let m = matCache.get(key)
  if (m) return m
  const S = kind === 'rubble' || kind === 'brick' || kind === 'rock' ? 256 : 128
  const [cv, c] = makeCanvas(S, S)
  const [ev, e] = makeCanvas(S, S)
  const [bv, b] = makeCanvas(S, S)
  b.fillStyle = '#808080'
  b.fillRect(0, 0, S, S)
  const rgb = (v: number, j = 0) => `rgb(${Math.max(0, Math.min(255, parseInt(hex.slice(1, 3), 16) * v + j))},${Math.max(0, Math.min(255, parseInt(hex.slice(3, 5), 16) * v + j))},${Math.max(0, Math.min(255, parseInt(hex.slice(5, 7), 16) * v + j))})`
  const rnd = mulberry(hex.length * 7 + kind.length + parseInt(hex.slice(1, 4), 16))
  c.fillStyle = hex
  c.fillRect(0, 0, S, S)
  e.fillStyle = '#000'
  e.fillRect(0, 0, S, S)
  const lit = (x: number, y: number, w: number, h: number) => {
    e.fillStyle = '#ffcf80'
    e.fillRect(x, y, w, h)
  }
  if (kind === 'plaster') {
    for (let i = 0; i < 260; i++) {
      c.fillStyle = `rgba(0,0,0,${rnd() * 0.05})`
      c.fillRect(rnd() * S, rnd() * S, 3, 3)
    }
    c.fillStyle = 'rgba(0,0,0,0.18)'
    c.fillRect(0, S - 5, S, 5)
    c.fillStyle = '#f1efe9'
    c.fillRect(30, 32, 68, 74)
    const g = c.createLinearGradient(0, 36, 0, 100)
    g.addColorStop(0, '#41566b')
    g.addColorStop(1, '#1d2b38')
    c.fillStyle = g
    c.fillRect(35, 37, 58, 64)
    c.fillStyle = '#f1efe9'
    c.fillRect(62, 37, 4, 64)
    c.fillStyle = '#c9c4b8'
    c.fillRect(26, 106, 76, 5)
    lit(35, 37, 58, 64)
  } else if (kind === 'stone') {
    for (let r = 0; r < 6; r++) {
      let x = (r % 2) * 10
      while (x < S) {
        const w = 18 + rnd() * 16
        const v = 0.86 + rnd() * 0.2
        c.fillStyle = `rgb(${Math.min(255, parseInt(hex.slice(1, 3), 16) * v)},${Math.min(255, parseInt(hex.slice(3, 5), 16) * v)},${Math.min(255, parseInt(hex.slice(5, 7), 16) * v)})`
        c.fillRect(x + 1, r * 21 + 1, w - 2, 19)
        x += w
      }
    }
    c.fillStyle = '#2a2622'
    c.beginPath()
    c.moveTo(48, 96)
    c.lineTo(48, 52)
    c.arc(64, 52, 16, Math.PI, 0)
    c.lineTo(80, 96)
    c.fill()
    e.fillStyle = '#ffcf80'
    e.beginPath()
    e.moveTo(50, 94)
    e.lineTo(50, 52)
    e.arc(64, 52, 14, Math.PI, 0)
    e.lineTo(78, 94)
    e.fill()
  } else if (kind === 'rubble' || kind === 'rock') {
    // irregular hand-laid masonry: varied block sizes, mortar joints, weathering, lichen and soot
    c.fillStyle = kind === 'rock' ? rgb(0.78) : rgb(0.6)
    c.fillRect(0, 0, S, S)
    b.fillStyle = '#303030'
    b.fillRect(0, 0, S, S)
    let y = 0
    const rowH = kind === 'rock' ? [34, 46, 28, 52, 40, 56] : [22, 30, 18, 28, 24, 20, 26, 28, 19, 20]
    for (let r = 0; y < S; r++) {
      const h = Math.min(rowH[r % rowH.length] + rnd() * 8, S - y + 0.1)
      let x = -rnd() * 30
      while (x < S) {
        const w = (kind === 'rock' ? 40 : 22) + rnd() * (kind === 'rock' ? 60 : 38)
        const v = 0.78 + rnd() * 0.42
        const jx = x + 1.5 + rnd() * 1.5, jy = y + 1.5 + rnd() * 1.5, bw = w - 3.5, bh = h - 3.5
        const gr = c.createLinearGradient(jx, jy, jx, jy + bh)
        gr.addColorStop(0, rgb(v * 1.1, 6))
        gr.addColorStop(1, rgb(v * 0.88))
        c.fillStyle = gr
        c.beginPath()
        c.roundRect(jx, jy, bw, bh, 3 + rnd() * 4)
        c.fill()
        // chisel speckle
        for (let i = 0; i < 14; i++) {
          c.fillStyle = rnd() < 0.5 ? 'rgba(0,0,0,0.07)' : 'rgba(255,255,255,0.06)'
          c.fillRect(jx + rnd() * bw, jy + rnd() * bh, 1 + rnd() * 3, 1 + rnd() * 2)
        }
        const bg = b.createLinearGradient(jx, jy, jx, jy + bh)
        bg.addColorStop(0, '#d8d8d8')
        bg.addColorStop(1, '#9a9a9a')
        b.fillStyle = bg
        b.beginPath()
        b.roundRect(jx, jy, bw, bh, 3 + rnd() * 4)
        b.fill()
        x += w
      }
      y += h
    }
    // weathering streaks and lichen
    for (let i = 0; i < 26; i++) {
      c.fillStyle = `rgba(40,30,20,${0.03 + rnd() * 0.06})`
      c.fillRect(rnd() * S, rnd() * S * 0.6, 2 + rnd() * 5, 30 + rnd() * 90)
    }
    for (let i = 0; i < 30; i++) {
      c.fillStyle = rnd() < 0.5 ? 'rgba(96,110,70,0.10)' : 'rgba(210,150,60,0.08)'
      c.beginPath()
      c.arc(rnd() * S, rnd() * S, 2 + rnd() * 6, 0, 6.283)
      c.fill()
    }
  } else if (kind === 'brick') {
    // brick courses with light stone bands and a zig-zag pattern band (Artuklu minaret style)
    c.fillStyle = rgb(0.5)
    c.fillRect(0, 0, S, S)
    b.fillStyle = '#303030'
    b.fillRect(0, 0, S, S)
    const bh = 14
    for (let r = 0; r * bh < S; r++) {
      const band = r % 8 === 7
      let x = (r % 2) * 14
      while (x < S) {
        const w = band ? 30 : 28
        const v = 0.85 + rnd() * 0.3
        c.fillStyle = band ? 'rgb(214,200,166)' : rgb(v)
        if (band) c.fillStyle = `rgb(${200 + rnd() * 18},${186 + rnd() * 16},${150 + rnd() * 14})`
        c.fillRect(x + 1.2, r * bh + 1.2, w - 2.4, bh - 2.4)
        b.fillStyle = '#c8c8c8'
        b.fillRect(x + 1.2, r * bh + 1.2, w - 2.4, bh - 2.4)
        x += w
      }
    }
    c.fillStyle = 'rgba(0,0,0,0.12)'
    for (let i = 0; i < 18; i++) c.fillRect(rnd() * S, rnd() * S, 2 + rnd() * 4, 20 + rnd() * 60)
  } else {
    c.fillStyle = '#26323f'
    c.fillRect(0, 0, S, S)
    const g = c.createLinearGradient(0, 0, S, S)
    g.addColorStop(0, '#6f93b0')
    g.addColorStop(1, '#2f4a63')
    c.fillStyle = g
    c.fillRect(2, 2, S - 4, S * 0.72)
    c.fillStyle = hex
    c.fillRect(0, S * 0.76, S, S * 0.24)
    c.fillStyle = '#d5dade'
    c.fillRect(S / 2 - 2, 0, 4, S * 0.76)
    lit(2, 2, S - 4, S * 0.72)
  }
  const tex = new THREE.CanvasTexture(cv)
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  const et = new THREE.CanvasTexture(ev)
  et.wrapS = et.wrapT = THREE.RepeatWrapping
  et.colorSpace = THREE.SRGBColorSpace
  const bt = new THREE.CanvasTexture(bv)
  bt.wrapS = bt.wrapT = THREE.RepeatWrapping
  const rough = kind === 'rubble' || kind === 'rock' || kind === 'brick'
  m = new THREE.MeshStandardMaterial({ map: tex, emissiveMap: et, emissive: new THREE.Color('#ffffff'), emissiveIntensity: 0, roughness: kind === 'glass' ? 0.25 : 0.88, metalness: kind === 'glass' ? 0.4 : 0, bumpMap: rough ? bt : null, bumpScale: rough ? 2.2 : 0 })
  // courses of stone and brick have real depth when you stand in front of them
  if (kind === 'rubble' || kind === 'brick') displace(m, heightOf(cv), kind === 'brick' ? 0.02 : 0.05)
  nightMats.push(m)
  matCache.set(key, m)
  return m
}

export const plain = (hex: string, rough = 0.85, metal = 0) => {
  const key = 'p' + hex + rough + metal
  let m = matCache.get(key)
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color: hex, roughness: rough, metalness: metal, side: THREE.DoubleSide })
    matCache.set(key, m)
  }
  return m
}

let flagTex: THREE.CanvasTexture | null = null
function flagMat(): THREE.MeshStandardMaterial {
  if (!flagTex) {
    const [cv, c] = makeCanvas(192, 128)
    c.fillStyle = '#e30a17'
    c.fillRect(0, 0, 192, 128)
    c.fillStyle = '#fff'
    c.beginPath()
    c.arc(72, 64, 34, 0, 6.283)
    c.fill()
    c.fillStyle = '#e30a17'
    c.beginPath()
    c.arc(82, 64, 27, 0, 6.283)
    c.fill()
    c.fillStyle = '#fff'
    c.beginPath()
    for (let i = 0; i < 10; i++) {
      const r = i % 2 ? 7 : 16,
        a = -Math.PI / 2 + (i * Math.PI) / 5
      c.lineTo(112 + Math.cos(a) * r, 64 + Math.sin(a) * r)
    }
    c.fill()
    flagTex = new THREE.CanvasTexture(cv)
    flagTex.colorSpace = THREE.SRGBColorSpace
  }
  const k = 'flag'
  let m = matCache.get(k)
  if (!m) {
    m = new THREE.MeshStandardMaterial({ map: flagTex, side: THREE.DoubleSide, roughness: 0.9 })
    matCache.set(k, m)
  }
  return m
}

// ---------- geometry collector (merges everything per material) ----------
/** takes the same orders as a Collector but only writes them down: the shapes are made when `play` hands them to a real one */
export function recorder(): Collector & { play(c: Collector): void } {
  const calls: [string, unknown[]][] = []
  const place = Collector.prototype.place.bind(new Collector())
  return new Proxy({} as Collector & { play(c: Collector): void }, {
    get: (_, k) =>
      k === 'place'
        ? place
        : k === 'play'
          ? (c: Collector) => {
              for (const [f, a] of calls) (c as unknown as Record<string, (...a: unknown[]) => void>)[f](...a)
            }
          : (...a: unknown[]) => {
              calls.push([k as string, a])
            },
  })
}

export class Collector {
  buckets = new Map<THREE.Material, THREE.BufferGeometry[]>()
  sign: (text: string, w: number, h: number, x: number, y: number, z: number, ry: number) => void = () => undefined
  private tmp = new THREE.Matrix4()
  private q = new THREE.Quaternion()
  private e = new THREE.Euler()
  add(g: THREE.BufferGeometry, m: THREE.Material, mat: THREE.Matrix4) {
    const c = g.clone()
    c.applyMatrix4(mat)
    let b = this.buckets.get(m)
    if (!b) this.buckets.set(m, (b = []))
    b.push(c)
  }
  /** detail that is only worked out when the model is really built (a recorder just remembers it) */
  run(f: (c: Collector) => void) {
    f(this)
  }
  place(x: number, y: number, z: number, ry = 0, rx = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
    this.e.set(rx, ry, rz, 'YXZ')
    this.q.setFromEuler(this.e)
    return this.tmp.compose(new THREE.Vector3(x, y, z), this.q, new THREE.Vector3(sx, sy, sz)).clone()
  }
  /** wall box, base at y. Faces use the facade texture scaled in metres. */
  box(w: number, h: number, d: number, x: number, y: number, z: number, wall: THREE.Material, roof?: THREE.Material, ry = 0) {
    const faces: [number, number, THREE.Vector3, number][] = [
      [w, h, new THREE.Vector3(0, h / 2, d / 2), 0],
      [w, h, new THREE.Vector3(0, h / 2, -d / 2), Math.PI],
      [d, h, new THREE.Vector3(w / 2, h / 2, 0), Math.PI / 2],
      [d, h, new THREE.Vector3(-w / 2, h / 2, 0), -Math.PI / 2],
    ]
    const root = this.place(x, y, z, ry)
    for (const [fw, fh, p, r] of faces) {
      const g = new THREE.PlaneGeometry(fw, fh)
      const uv = g.attributes.uv
      for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * fw) / CELL, (uv.getY(i) * fh) / CELL)
      const m = this.place(p.x, p.y, p.z, r).premultiply(root)
      this.add(g, wall, m)
    }
    const t = new THREE.PlaneGeometry(w, d)
    t.rotateX(-Math.PI / 2)
    this.add(t, roof ?? plain('#8a8782'), this.place(0, h, 0).premultiply(root))
  }
  cyl(rt: number, rb: number, h: number, x: number, y: number, z: number, m: THREE.Material, seg = 14, open = false, rx = 0, rz = 0, ry = 0) {
    this.add(new THREE.CylinderGeometry(rt, rb, h, seg, 1, open).translate(0, h / 2, 0), m, this.place(x, y, z, ry, rx, rz))
  }
  cone(r: number, h: number, x: number, y: number, z: number, m: THREE.Material, seg = 14, ry = 0) {
    this.add(new THREE.ConeGeometry(r, h, seg).translate(0, h / 2, 0), m, this.place(x, y, z, ry))
  }
  dome(r: number, x: number, y: number, z: number, m: THREE.Material, sy = 1) {
    this.add(new THREE.SphereGeometry(r, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), m, this.place(x, y, z, 0, 0, 0, 1, sy, 1))
  }
  sphere(r: number, x: number, y: number, z: number, m: THREE.Material) {
    this.add(new THREE.SphereGeometry(r, 10, 8), m, this.place(x, y, z))
  }
  /** gabled roof running along z */
  gable(w: number, len: number, h: number, x: number, y: number, z: number, m: THREE.Material, ry = 0, over = 0.5) {
    const s = new THREE.Shape()
    s.moveTo(-w / 2 - over, 0)
    s.lineTo(w / 2 + over, 0)
    s.lineTo(0, h)
    s.lineTo(-w / 2 - over, 0)
    const g = new THREE.ExtrudeGeometry(s, { depth: len + over * 2, bevelEnabled: false })
    g.translate(0, 0, -len / 2 - over)
    this.add(g, m, this.place(x, y, z, ry))
  }
  hip(w: number, l: number, h: number, x: number, y: number, z: number, m: THREE.Material, ry = 0) {
    const g = new THREE.ConeGeometry(1, 1, 4, 1).rotateY(Math.PI / 4).translate(0, 0.5, 0)
    this.add(g, m, this.place(x, y, z, ry, 0, 0, w * 0.7071, h, l * 0.7071))
  }
  plane(w: number, h: number, x: number, y: number, z: number, m: THREE.Material, ry = 0) {
    this.add(new THREE.PlaneGeometry(w, h), m, this.place(x, y, z, ry))
  }
  columns(n: number, span: number, x: number, y: number, z: number, h: number, r: number, m: THREE.Material) {
    for (let i = 0; i < n; i++) this.cyl(r, r * 1.08, h, x - span / 2 + (span * i) / Math.max(1, n - 1), y, z, m, 10)
  }
  flag(x: number, y: number, z: number, h: number, ry = 0) {
    this.cyl(0.07, 0.1, h, x, y, z, plain('#d9dcde', 0.4, 0.6), 8)
    this.add(new THREE.PlaneGeometry(h * 0.28 * 1.5, h * 0.28).translate(h * 0.21, 0, 0), flagMat(), this.place(x, y + h * 0.85, z, ry))
  }
  build(group: THREE.Group, shadow = true) {
    for (const [m, list] of this.buckets) {
      const geo = mergeGeometries(
        list.map((g) => {
          const n = g.index ? g.toNonIndexed() : g
          for (const k of Object.keys(n.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') n.deleteAttribute(k)
          if (!n.attributes.uv) n.setAttribute('uv', new THREE.BufferAttribute(new Float32Array((n.attributes.position.count) * 2), 2))
          return n
        }),
        false,
      )
      if (!geo) continue
      const mesh = new THREE.Mesh(geo, m)
      mesh.castShadow = shadow
      mesh.receiveShadow = true
      group.add(mesh)
    }
  }
}

export interface Ctx {
  c: Collector
  W: number
  L: number
  rnd: () => number
  name: string
  hasFoot: boolean
  hf: Heightfield
  wx: (lx: number, lz: number) => [number, number]
}

const STONE = ['#b7a27f', '#c4b08c', '#aa9674', '#cdbb98']
const PLAS = ['#e6dcc4', '#e0cfa8', '#dcc6a0', '#e9e1d2', '#d8c3a5']
const roofRed = () => plain('#9a4a35', 0.8)
const lead = () => plain('#7e8887', 0.4, 0.5)
const copper = () => plain('#5f9c8a', 0.45, 0.5)
const concrete = () => plain('#9a968e', 0.9)

function minaret(c: Collector, x: number, z: number, H: number, stone: THREE.Material, cap: THREE.Material, tilt = 0) {
  const sq = 1.3
  c.box(sq * 2, 5, sq * 2, x, 0, z, stone, stone)
  // shaft with tilt is approximated by a slightly leaning cylinder
  c.cyl(0.8, 1.0, H - 5, x, 5, z, stone, 14, false, tilt, 0)
  for (const f of [0.55, 0.82]) {
    const y = 5 + (H - 5) * f
    c.cyl(1.5, 1.5, 0.25, x + tilt * (y - 5) * -1, y, z, stone, 16)
    c.cyl(1.35, 1.35, 0.9, x + tilt * (y - 5) * -1, y + 0.25, z, plain('#bdb7aa', 0.8), 14, true)
  }
  c.cone(1.0, 5.5, x + tilt * (H - 5) * -1, H - 0.6, z, cap, 14)
  c.sphere(0.2, x + tilt * (H - 5) * -1, H + 5.2, z, plain('#c9b25a', 0.3, 0.8))
}

type Builder = (k: Ctx) => void
const B: Record<string, Builder> = {
  castle(k) {
    const { c, rnd, hf } = k
    const st = facadeMat('stone', '#a69372')
    const top = plain('#8d7f66')
    const N = 22
    const rx = k.W * 0.5,
      rz = k.L * 0.5
    const pts: [number, number][] = []
    for (let i = 0; i < N; i++) {
      const a = (i / N) * 6.283
      pts.push([Math.cos(a) * rx * (0.9 + 0.12 * Math.sin(a * 3)), Math.sin(a) * rz * (0.9 + 0.1 * Math.cos(a * 2))])
    }
    for (let i = 0; i < N; i++) {
      const [x0, z0] = pts[i],
        [x1, z1] = pts[(i + 1) % N]
      if (rnd() < 0.12) continue // ruined gap
      const len = Math.hypot(x1 - x0, z1 - z0)
      const [wx0, wz0] = k.wx(x0, z0)
      const [wx1, wz1] = k.wx(x1, z1)
      const y = Math.min(hf.at(wx0, wz0), hf.at(wx1, wz1))
      const base = hf.at(k.wx(0, 0)[0], k.wx(0, 0)[1])
      const h = 7 + rnd() * 3 - (rnd() < 0.3 ? 3 : 0)
      c.box(len + 0.4, h + 3, 2.6, (x0 + x1) / 2, y - base - 3, (z0 + z1) / 2, st, top, -Math.atan2(z1 - z0, x1 - x0))
      for (let t = 0; t < len; t += 3) {
        const f = t / len
        c.box(1.4, 1.1, 2.6, x0 + (x1 - x0) * f, y - base + h, z0 + (z1 - z0) * f, st, top, -Math.atan2(z1 - z0, x1 - x0))
      }
    }
    for (let i = 0; i < N; i += 2) {
      const [x, z] = pts[i]
      const [wx, wz] = k.wx(x, z)
      const y = hf.at(wx, wz) - hf.at(k.wx(0, 0)[0], k.wx(0, 0)[1])
      c.cyl(3.2, 3.6, 12 + rnd() * 3 + 3, x, y - 3, z, st, 10)
    }
    c.box(18, 11, 12, -6, 0, 3, st, top)
    c.box(8, 16, 8, 10, 0, -8, st, top)
    c.flag(0, 11, 3, 14)
  },
  mosque_old(k) {
    const { c, W, L, rnd, name } = k
    const st = facadeMat('stone', STONE[Math.floor(rnd() * 4)])
    const w = Math.min(W, 26),
      l = Math.min(L, 22)
    c.box(w, 7.5, l, 0, 0, 0, st, concrete())
    c.box(w * 1.06, 0.4, l * 1.06, 0, 7.5, 0, plain('#a89677'))
    c.cyl(w * 0.22, w * 0.24, 2.2, 0, 7.9, 0, st, 16)
    c.dome(w * 0.22, 0, 10.1, 0, lead(), 0.9)
    c.cone(0.15, 2.4, 0, 11.9, 0, plain('#c9b25a', 0.3, 0.8), 6)
    c.box(3.2, 5.4, 0.4, 0, 0, l / 2 + 0.2, plain('#c3b290'))
    const tilt = /ulu/i.test(name) ? 0.06 : 0
    minaret(c, w / 2 - 1.8, l / 2 + 2.2, 24, plain('#b08a62', 0.9), lead(), tilt)
    c.box(w + 2, 1.4, l + 2, 0, 0, 0, plain('#9d9482'), plain('#9d9482'))
  },
  mosque_big(k) {
    const { c, rnd, name, W, L } = k
    const w = clamp(W, 17, 30),
      l = clamp(L, 17, 30)
    const wallHex = PLAS[Math.floor(rnd() * PLAS.length)]
    const wall = facadeMat('plaster', wallHex)
    const dome = rnd() < 0.5 ? lead() : copper()
    const h = 10
    c.box(w, h, l, 0, 0, 0, wall, concrete())
    const R = Math.min(w, l) * 0.36
    c.cyl(R * 1.02, R * 1.05, 3.4, 0, h, 0, plain('#e9e3d3'), 20)
    c.dome(R, 0, h + 3.4, 0, dome, 1.0)
    c.sphere(0.35, 0, h + 3.4 + R + 0.2, 0, plain('#c9b25a', 0.3, 0.8))
    c.cyl(0.07, 0.07, 2.2, 0, h + 3.4 + R + 0.4, 0, plain('#c9b25a', 0.3, 0.8), 6)
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) {
        c.cyl(R * 0.32, R * 0.34, 1.6, sx * (w / 2 - R * 0.4), h, sz * (l / 2 - R * 0.4), plain('#e9e3d3'), 12)
        c.dome(R * 0.32, sx * (w / 2 - R * 0.4), h + 1.6, sz * (l / 2 - R * 0.4), dome, 1)
      }
    // portico (revak) with small domes
    const n = Math.max(4, Math.round(w / 3.4))
    c.columns(n, w - 1, 0, 0, l / 2 + 2.4, 4.2, 0.28, plain('#efe9db'))
    c.box(w + 0.6, 0.6, 4.6, 0, 4.2, l / 2 + 2.2, plain('#e4dccb'))
    for (let i = 0; i < n - 1; i++) c.dome(1.4, -(w - 1) / 2 + (w - 1) * ((i + 0.5) / (n - 1)), 4.8, l / 2 + 2.2, dome, 0.8)
    const mh = 30 + rnd() * 6
    for (const s of [-1, 1]) minaret(c, s * (w / 2 + 1.4), l / 2 - 1, mh, plain('#efe9db', 0.7), dome === lead() ? lead() : copper())
    void name
  },
  tomb(k) {
    const { c, rnd } = k
    const st = facadeMat('stone', STONE[Math.floor(rnd() * 4)])
    c.cyl(3.5, 3.9, 6.4, 0, 0, 0, st, 8)
    c.cyl(3.7, 3.7, 0.5, 0, 6.4, 0, plain('#9d8c6c'), 8)
    c.cone(3.8, 5.2, 0, 6.9, 0, plain('#8f8f8a', 0.6), 8)
    c.box(1.6, 2.6, 0.4, 0, 0, 3.7, plain('#2a2622'))
    c.cyl(4.6, 4.6, 0.4, 0, 0, 0, plain('#a99d86'), 16)
  },
  church(k) {
    const { c, W, L } = k
    const st = facadeMat('stone', '#b8a688')
    const w = clamp(W, 10, 16),
      l = clamp(L, 16, 26)
    c.box(w, 7.5, l, 0, 0, 0, st, concrete())
    c.gable(w, l, 3.8, 0, 7.5, 0, plain('#8b4a38', 0.8))
    c.cyl(w * 0.3, w * 0.3, 2.6, 0, 7.5, -l * 0.15, st, 12)
    c.dome(w * 0.3, 0, 10.1, -l * 0.15, plain('#8d9392', 0.5, 0.3), 0.9)
    c.cyl(w * 0.3, w * 0.3, 6, 0, 0, -l / 2, st, 10)
    c.cone(w * 0.32, 3, 0, 6, -l / 2, plain('#8b4a38', 0.8), 10)
    c.box(0.25, 2, 0.25, 0, 11.7, -l * 0.15, plain('#c9b25a', 0.3, 0.8))
    c.box(1.3, 0.25, 0.25, 0, 12.4, -l * 0.15, plain('#c9b25a', 0.3, 0.8))
    c.box(2.2, 3.4, 0.4, 0, 0, l / 2 + 0.1, plain('#3a2e22'))
  },
  mansion(k) {
    const { c, W, L, rnd } = k
    const w = clamp(W, 14, 24),
      l = clamp(L, 12, 18)
    const wall = facadeMat('plaster', PLAS[Math.floor(rnd() * PLAS.length)])
    c.box(w, 6.4, l, 0, 0, 0, wall, concrete())
    c.hip(w + 1.4, l + 1.4, 3.2, 0, 6.4, 0, roofRed())
    c.box(w * 0.4, 3.2, 1.6, 0, 3.2, l / 2 + 0.8, plain('#7a5a3c', 0.8), plain('#6a4a30'))
    c.box(1.2, 3.2, 1.2, w * 0.25, 9.4, 0, plain('#a59b88'), plain('#8a8070'))
    c.box(2.4, 0.3, 2.2, 0, 0, l / 2 + 1.1, plain('#a9a496'))
    c.flag(w / 2 - 1, 6.4, l / 2, 6)
  },
  museum(k) {
    const { c, W, L, rnd, name } = k
    const w = clamp(W, 20, 34),
      l = clamp(L, 14, 24)
    const wall = facadeMat('plaster', '#e7dfcb')
    c.box(w, 10.2, l, 0, 0, 0, wall, concrete())
    c.box(w + 0.8, 0.7, l + 0.8, 0, 10.2, 0, plain('#d7ceb7'))
    const pw = w * 0.5
    c.columns(6, pw, 0, 0.4, l / 2 + 3, 9.2, 0.45, plain('#f1ece0'))
    c.box(pw + 1.4, 1.2, 6.4, 0, 9.6, l / 2 + 2.8, plain('#e8e1cf'))
    c.gable(pw + 1.4, 6.4, 2.8, 0, 10.8, l / 2 + 2.8, plain('#dcd3bd'))
    c.box(pw + 3, 0.5, 8, 0, 0, l / 2 + 4, plain('#b9b3a4'))
    c.sign(name, pw * 0.8, 1.1, 0, 8.4, l / 2 + 6.1, 0)
    c.flag(-w / 2 + 2, 10.2, l / 2 - 1, 8)
    void rnd
  },
  bazaar(k) {
    const { c, W, L, rnd } = k
    const w = clamp(W, 30, 70),
      l = clamp(L, 10, 18)
    const st = facadeMat('stone', '#bfa987')
    c.box(w, 5.2, l, 0, 0, 0, st, concrete())
    const n = Math.floor(w / 3.4)
    for (let i = 0; i < n; i++) {
      const x = -w / 2 + 1.7 + i * 3.4
      c.cyl(1.2, 1.2, 0.6, x, 0, l / 2 + 0.1, plain('#2a2622'), 10, false, Math.PI / 2, 0)
      c.box(2.0, 3.2, 0.3, x, 0, l / 2 + 0.15, plain(rnd() < 0.5 ? '#3a2b20' : '#2c3a44'))
      c.box(2.6, 0.9, 0.2, x, 3.5, l / 2 + 0.2, plain(['#c0392b', '#2c6e49', '#c98a1b', '#2d5aa0'][Math.floor(rnd() * 4)]))
    }
    for (let i = 0; i < 3; i++) c.cyl(l / 2, l / 2, w, 0, 5.2, (i - 1) * 0 + 0, lead(), 16, false, 0, 0, 0)
    c.cyl(l * 0.5, l * 0.5, w * 0.98, 0, 5.2, 0, lead(), 18, false, 0, Math.PI / 2, 0)
    c.cyl(0.5, 0.5, 6, w / 2 - 3, 5.2, 0, st, 10)
  },
  gov(k) {
    const { c, W, L, rnd, name } = k
    const w = clamp(W, 24, 46),
      l = clamp(L, 14, 24)
    const floors = 4
    const wall = facadeMat('plaster', ['#e8dfca', '#ddd2b8', '#e2d8c0'][Math.floor(rnd() * 3)])
    c.box(w, floors * CELL, l, 0, 0, 0, wall, concrete())
    c.box(w + 0.8, 0.7, l + 0.8, 0, floors * CELL, 0, plain('#cfc6ae'))
    const pw = w * 0.34
    c.columns(6, pw, 0, 0.6, l / 2 + 2.6, floors * CELL - 1.4, 0.4, plain('#f2eee3'))
    c.box(pw + 1.6, 1.1, 5.6, 0, floors * CELL - 0.8, l / 2 + 2.6, plain('#ebe5d3'))
    c.gable(pw + 1.6, 5.6, 2.6, 0, floors * CELL + 0.3, l / 2 + 2.6, plain('#d9d0b9'))
    c.box(pw + 3, 0.6, 7, 0, 0, l / 2 + 3.2, plain('#b9b3a4'))
    c.cyl(1.2, 1.2, 0.5, 0, floors * CELL + 0.6, 0, plain('#e6dfcc'), 16)
    c.sign(name, pw * 0.9, 1.0, 0, floors * CELL - 2.0, l / 2 + 5.5, 0)
    c.flag(-w / 2 + 3, floors * CELL, l / 2 + 1, 9)
    c.flag(w / 2 - 3, floors * CELL, l / 2 + 1, 9)
  },
  court(k) {
    B.gov(k)
  },
  university(k) {
    const { c, W, L, rnd, name } = k
    const w = clamp(W, 30, 60),
      l = clamp(L, 14, 26)
    const wall = facadeMat('plaster', '#e8e6df')
    const glass = facadeMat('glass', '#d9d6cc')
    c.box(w, 5 * CELL, l, 0, 0, 0, wall, concrete())
    c.box(w * 0.26, 9 * CELL, l * 0.7, 0, 0, l * 0.12, glass, concrete())
    c.box(w * 0.28, 1.4, l * 0.74, 0, 9 * CELL, l * 0.12, plain('#9aa3a9', 0.4, 0.6))
    c.box(w * 0.5, 0.5, 5, 0, 3.8, l / 2 + 2.4, plain('#dcd9d0'))
    c.columns(4, w * 0.4, 0, 0, l / 2 + 4.2, 3.8, 0.25, plain('#2f3a44', 0.4, 0.6))
    c.sign(name, w * 0.4, 1.4, 0, 5 * CELL - 1.4, l / 2 + 0.2, 0)
    c.flag(-w / 2 + 2, 5 * CELL, l / 2, 10)
    void rnd
  },
  hospital(k) {
    const { c, W, L, name } = k
    const w = clamp(W, 28, 70),
      l = clamp(L, 16, 34)
    const wall = facadeMat('plaster', '#eceae4')
    const glass = facadeMat('glass', '#e6e7e8')
    c.box(w, 6 * CELL, l, 0, 0, 0, wall, concrete())
    c.box(w * 0.3, 9 * CELL, l * 0.8, -w * 0.28, 0, 0, glass, concrete())
    c.box(w * 0.18, 8 * CELL, l * 0.9, w * 0.3, 0, 0, wall, concrete())
    c.box(w * 0.34, 0.5, 6.4, 0, 3.4, l / 2 + 3.2, plain('#c8cdd1', 0.4, 0.4))
    c.columns(3, w * 0.28, 0, 0, l / 2 + 5.8, 3.4, 0.2, plain('#8c969c', 0.4, 0.6))
    c.sign(name, w * 0.34, 1.5, 0, 6 * CELL - 1.6, l / 2 + 0.2, 0)
    // helipad
    c.cyl(5, 5, 0.3, w * 0.3, 8 * CELL, 0, plain('#3d4750', 0.6), 20)
    c.box(2, 0.05, 0.6, w * 0.3, 8 * CELL + 0.32, 0, plain('#f2f2f2'), plain('#f2f2f2'))
    c.box(0.6, 0.05, 2.6, w * 0.3 - 0.7, 8 * CELL + 0.32, 0, plain('#f2f2f2'), plain('#f2f2f2'))
    c.box(0.6, 0.05, 2.6, w * 0.3 + 0.7, 8 * CELL + 0.32, 0, plain('#f2f2f2'), plain('#f2f2f2'))
    // red crescent / cross sign on the roof
    c.box(5, 5, 0.5, -w * 0.28, 9 * CELL, 0, plain('#d62323'), plain('#d62323'))
    c.box(1.2, 3.2, 0.6, -w * 0.28, 9 * CELL + 0.9, 0.02, plain('#fff'), plain('#fff'))
    c.box(3.2, 1.2, 0.6, -w * 0.28, 9 * CELL + 1.9, 0.02, plain('#fff'), plain('#fff'))
  },
  station(k) {
    const { c, W, L, name } = k
    const w = clamp(W, 30, 60),
      l = clamp(L, 12, 18)
    const wall = facadeMat('plaster', '#dcc9a3')
    c.box(w, 2 * CELL + 1, l, 0, 0, 0, wall, concrete())
    c.gable(w * 0.5, l + 1, 3, 0, 2 * CELL + 1, 0, roofRed(), Math.PI / 2, 0.8)
    c.box(5, 18, 5, 0, 0, l * 0.1, facadeMat('stone', '#c8b48f'), concrete())
    c.cone(3.6, 4, 0, 18, l * 0.1, plain('#7e8887', 0.5, 0.4), 4, Math.PI / 4)
    c.cyl(1.6, 1.6, 0.4, 0, 13.6, l * 0.1 + 2.55, plain('#f4f1e8'), 20, false, Math.PI / 2, 0)
    c.box(w * 0.9, 0.5, 9, 0, 4.6, -l / 2 - 5, plain('#4e6a80', 0.5, 0.3))
    c.columns(7, w * 0.85, 0, 0, -l / 2 - 8.5, 4.6, 0.18, plain('#35424d', 0.5, 0.6))
    c.sign(name, w * 0.32, 1.1, 0, 2 * CELL - 0.5, l / 2 + 0.2, 0)
  },
  culture(k) {
    const { c, W, L, name } = k
    const w = clamp(W, 30, 50),
      l = clamp(L, 24, 40)
    const glass = facadeMat('glass', '#b8b9bb')
    const wall = facadeMat('plaster', '#e5e1d8')
    c.box(w, 3 * CELL, l, 0, 0, 0, wall, concrete())
    c.box(w * 0.7, 3 * CELL, 2, 0, 0, l / 2 + 1, glass, concrete())
    c.box(w * 0.9, 0.7, l * 0.9, 0, 3 * CELL, 0, plain('#8a949b', 0.4, 0.5))
    c.box(w * 0.8, 1, 12, 0, 3 * CELL - 1.2, l / 2 + 6, plain('#c9cdd0', 0.4, 0.5))
    c.columns(5, w * 0.7, 0, 0, l / 2 + 11, 3 * CELL - 1.2, 0.3, plain('#8c969c', 0.4, 0.6))
    c.sign(name, w * 0.5, 1.4, 0, 3 * CELL - 2.6, l / 2 + 2.1, 0)
  },
  gate(k) {
    const { c, W, name } = k
    const st = facadeMat('stone', '#b9a888')
    const w = clamp(W, 14, 24)
    for (const s of [-1, 1]) {
      c.box(2.6, 7, 2.6, s * (w / 2 - 1.3), 0, 0, st, plain('#9a8c70'))
      c.cone(1.8, 2, s * (w / 2 - 1.3), 7, 0, lead(), 4, Math.PI / 4)
    }
    c.box(w, 1.6, 1.8, 0, 6, 0, st, plain('#9a8c70'))
    c.sign(name, w * 0.5, 1.0, 0, 6.8, 0.95, 0)
    c.sign(name, w * 0.5, 1.0, 0, 6.8, -0.95, Math.PI)
  },
  hotel(k) {
    const { c, W, L, name, rnd } = k
    const w = clamp(W, 16, 30),
      l = clamp(L, 14, 24)
    const glass = facadeMat('glass', ['#c9b08a', '#b9c1c7', '#d6c9ad'][Math.floor(rnd() * 3)])
    const wall = facadeMat('plaster', '#e6dcc6')
    c.box(w, 9 * CELL, l, 0, 0, 0, glass, concrete())
    c.box(w + 4, 3.4, l + 4, 0, 0, 0, wall, concrete())
    c.box(w * 0.6, 0.4, 5, 0, 4.4, l / 2 + 4.4, plain('#2f3a44', 0.4, 0.5))
    c.columns(3, w * 0.5, 0, 0, l / 2 + 6.5, 4.4, 0.2, plain('#c9b25a', 0.3, 0.8))
    c.sign(name, w * 0.8, 1.5, 0, 9 * CELL + 1.3, l / 2 - 0.5, 0)
  },
  school(k) {
    const { c, W, L, name, rnd } = k
    const w = clamp(W, 28, 56),
      l = clamp(L, 12, 18)
    const wall = facadeMat('plaster', ['#e8d9a8', '#ead9b9', '#dcc9a0'][Math.floor(rnd() * 3)])
    c.box(w, 3 * CELL, l, 0, 0, 0, wall, concrete())
    c.box(w + 0.6, 0.9, l + 0.6, 0, 3 * CELL, 0, plain('#b4382c'))
    c.box(6, 3 * CELL + 1.4, 3, 0, 0, l / 2 + 1.4, wall, plain('#b4382c'))
    c.sign(name, w * 0.4, 1.0, 0, 3 * CELL - 1.2, l / 2 + 3.0, 0)
    c.flag(w * 0.3, 0, l / 2 + 8, 10)
    c.box(w * 0.6, 0.1, 14, 0, 0, l / 2 + 12, plain('#3f6b4a'), plain('#3f6b4a'))
  },
  police(k) {
    const { c, W, L, name } = k
    const w = clamp(W, 18, 34),
      l = clamp(L, 12, 20)
    const wall = facadeMat('plaster', '#e9ecee')
    c.box(w, 3 * CELL, l, 0, 0, 0, wall, concrete())
    c.box(w + 0.4, 1.0, l + 0.4, 0, 2 * CELL, 0, plain('#1f4aa8'))
    c.cyl(0.15, 0.2, 14, w * 0.3, 3 * CELL, 0, plain('#aab0b6', 0.4, 0.6), 8)
    c.sign(name, w * 0.5, 1.0, 0, 3 * CELL - 1.6, l / 2 + 0.2, 0)
    c.flag(-w * 0.3, 3 * CELL, l / 2 - 1, 8)
  },
  house_old(k) {
    const { c, W, L, rnd } = k
    const w = clamp(W, 9, 16),
      l = clamp(L, 8, 14)
    const st = facadeMat('stone', STONE[Math.floor(rnd() * 4)])
    const wood = plain('#6e4b2f', 0.85)
    c.box(w, 3.6, l, 0, 0, 0, st, concrete())
    c.box(w, 3.2, l, 0, 3.6, 0, facadeMat('plaster', '#e4d8bd'), plain('#6e5b47'))
    c.box(w * 0.4, 2.6, 1.4, 0, 3.8, l / 2 + 0.7, wood, wood)
    c.box(1.2, 2.4, 0.2, 2, 0, l / 2 + 0.1, plain('#4b3524'))
    c.box(1, 2.2, 1, w * 0.3, 7.0, -l * 0.2, plain('#a79d8b'), plain('#8a8070'))
  },
  warehouse_old(k) {
    const { c, W, L } = k
    const w = clamp(W, 18, 30),
      l = clamp(L, 10, 16)
    const st = facadeMat('stone', '#b5a07c')
    c.box(w, 6, l, 0, 0, 0, st, concrete())
    c.gable(l, w, 3, 0, 6, 0, roofRed(), Math.PI / 2, 0.6)
  },
  office(k) {
    const { c, W, L, name, rnd } = k
    const w = clamp(W, 14, 26),
      l = clamp(L, 12, 20)
    const wall = facadeMat('plaster', PLAS[Math.floor(rnd() * PLAS.length)])
    c.box(w, 4 * CELL, l, 0, 0, 0, wall, concrete())
    c.sign(name, w * 0.6, 1.0, 0, 4 * CELL - 1, l / 2 + 0.2, 0)
  },
}
B.library = B.office
B.post = B.office
B.sporthall = B.culture
B.busterm = B.station
B.monument = (k) => {
  const { c } = k
  c.box(4, 1.4, 4, 0, 0, 0, plain('#bdb6a6'), plain('#bdb6a6'))
  c.box(1.4, 9, 1.4, 0, 1.4, 0, plain('#e8e4d8'), plain('#e8e4d8'))
  c.flag(0, 10, 0, 6)
}

export function clamp(v: number, a: number, b: number) {
  return Math.min(b, Math.max(a, v))
}


// ---------- extra detail pass (per archetype + common site dressing) ----------
function tree(c: Collector, x: number, z: number, r: number) {
  c.cyl(0.14, 0.2, 2.2 * r, x, 0, z, plain('#5b4331'), 6)
  c.sphere(1.3 * r, x, 2.9 * r, z, plain('#3f6b3a', 0.95))
  c.sphere(0.95 * r, x + 0.5 * r, 3.5 * r, z + 0.2 * r, plain('#4c7a40', 0.95))
}
function lamp(c: Collector, x: number, z: number) {
  c.cyl(0.07, 0.09, 4.2, x, 0, z, plain('#2d3237', 0.5, 0.6), 6)
  c.sphere(0.22, x, 4.35, z, plain('#fff2c6', 0.4))
}
function fence(c: Collector, w: number, l: number, h: number, gap: number, m: THREE.Material) {
  const sides: [number, number, number, number][] = [
    [w, 0, 0, l / 2],
    [w, 0, 0, -l / 2],
    [l, Math.PI / 2, w / 2, 0],
    [l, Math.PI / 2, -w / 2, 0],
  ]
  for (const [len, ry, ox, oz] of sides) {
    c.box(len, 0.12, 0.12, ox, h, oz, m, m, ry)
    for (let t = -len / 2; t <= len / 2; t += gap) {
      const px = ry ? ox : t,
        pz = ry ? t : oz
      if (ry === 0 && oz > 0 && Math.abs(t) < 3) continue // gate opening at the front
      c.box(0.08, h, 0.08, px, 0, pz, m, m)
    }
  }
}
function steps(c: Collector, w: number, z: number, n: number) {
  for (let i = 0; i < n; i++) c.box(w + i * 0.4, 0.17, 0.5, 0, i * 0.17, z + (n - i) * 0.5, plain('#bdb6a6'), plain('#bdb6a6'))
}
function addDetail(k: Ctx, a: string) {
  const { c, W, L, rnd } = k
  const stone = plain('#d9d2c0')
  const dark = plain('#2d3237', 0.5, 0.6)
  const fw = W + 8,
    fl = L + 8
  switch (a) {
    case 'mosque_big':
    case 'mosque_old': {
      // courtyard wall, sadirvan (ablution fountain), trees, lamps
      fence(c, fw + 4, fl + 6, 1.2, 1.6, plain('#cfc8b6'))
      const zf = L / 2 + 6.5
      c.cyl(1.6, 1.6, 0.9, 0, 0, zf, stone, 8)
      c.cone(1.9, 1.3, 0, 0.9, zf, copper(), 8)
      for (let i = 0; i < 8; i++) {
        const an = (i / 8) * 6.283
        c.cyl(0.07, 0.07, 1.5, Math.cos(an) * 1.5, 0.9, zf + Math.sin(an) * 1.5, stone, 5)
      }
      for (const s of [-1, 1]) {
        tree(c, s * (W / 2 + 4), L / 2 + 3, 1 + rnd() * 0.4)
        lamp(c, s * 4.5, L / 2 + 6)
      }
      // minaret balcony railings
      steps(c, 4, L / 2 + 0.4, 3)
      // window row on the side walls
      for (let i = -2; i <= 2; i++) {
        c.box(0.1, 2.4, 1.1, W / 2 + 0.03, 3, i * (L / 6), plain('#25384a'), plain('#25384a'))
        c.box(0.1, 2.4, 1.1, -W / 2 - 0.03, 3, i * (L / 6), plain('#25384a'), plain('#25384a'))
      }
      break
    }
    case 'castle': {
      // gate tower with arch and flags, inner ruined walls
      c.box(10, 14, 8, 0, 0, -L * 0.42, facadeMat('stone', '#a69372'), plain('#8d7f66'))
      c.box(3.4, 5, 8.2, 0, 0, -L * 0.42, plain('#1d1a17'), plain('#1d1a17'))
      c.flag(3, 14, -L * 0.42, 10)
      for (let i = 0; i < 6; i++) {
        const an = rnd() * 6.283,
          r = 8 + rnd() * 14
        c.box(2 + rnd() * 5, 1.2 + rnd() * 2.2, 1.6, Math.cos(an) * r, 0, Math.sin(an) * r * 0.6, facadeMat('stone', '#9b8a6a'), plain('#8d7f66'), rnd() * 3)
      }
      break
    }
    case 'hospital': {
      // ambulance bay, car park lamps, trees
      c.box(W * 0.3, 0.2, 9, -W * 0.28, 0, L / 2 + 7, plain('#4a4f55'), plain('#4a4f55'))
      c.box(W * 0.3, 0.4, 5, -W * 0.28, 3.6, L / 2 + 4.5, plain('#f0f0f0'), plain('#d62323'))
      for (let i = -2; i <= 2; i++) lamp(c, i * 9, L / 2 + 12)
      for (const s of [-1, 1]) tree(c, s * (W / 2 + 3), L / 2 + 3, 1.1)
      steps(c, 6, L / 2, 3)
      break
    }
    case 'gov':
    case 'court':
    case 'police':
    case 'school':
    case 'university':
    case 'culture':
    case 'museum': {
      const front = L / 2 + (a === 'museum' ? 8 : a === 'gov' || a === 'court' ? 9 : 5)
      steps(c, Math.min(10, W * 0.3), front - 4.2, 4)
      for (const s of [-1, 1]) {
        lamp(c, s * (W * 0.22), front + 1)
        tree(c, s * (W * 0.4), front, 1 + rnd() * 0.3)
      }
      // low garden wall + bollards
      c.box(W * 0.9, 0.5, 0.4, 0, 0, front + 5, plain('#c8c1ae'), plain('#c8c1ae'))
      for (let i = -3; i <= 3; i++) c.cyl(0.16, 0.16, 0.8, i * 2.4, 0, front + 3, dark, 6)
      // rooftop kit
      c.box(2.2, 1.6, 2.2, W * 0.3, 4 * CELL, -L * 0.2, plain('#a59f92'), plain('#8a8478'))
      c.cyl(0.9, 0.9, 1.4, -W * 0.3, 4 * CELL, -L * 0.1, plain('#b8bcc0', 0.4, 0.6), 10)
      break
    }
    case 'hotel':
    case 'office': {
      c.box(W * 0.5, 0.25, 4, 0, 3.4, L / 2 + 2, plain('#2f3a44', 0.4, 0.5), plain('#2f3a44', 0.4, 0.5))
      for (const s of [-1, 1]) lamp(c, s * W * 0.35, L / 2 + 5)
      for (let i = 0; i < 3; i++) c.box(1.6, 1.2, 1.6, -W * 0.3 + i * 2.4, 9 * CELL, 0, plain('#b8bcc0', 0.4, 0.6), plain('#9aa0a5', 0.4, 0.6))
      break
    }
    case 'station':
    case 'busterm': {
      c.box(W * 0.9, 0.15, 3, 0, 0, L / 2 + 5, plain('#b4b0a6'), plain('#b4b0a6'))
      for (let i = -3; i <= 3; i++) {
        lamp(c, i * (W / 7), L / 2 + 8)
        c.box(1.8, 0.4, 0.5, i * (W / 7) + 2, 0.5, L / 2 + 6.5, plain('#6b5a46'), plain('#6b5a46'))
      }
      break
    }
    case 'church': {
      fence(c, W + 10, L + 10, 1.4, 1.2, dark)
      for (const s of [-1, 1]) tree(c, s * (W / 2 + 4), 0, 1.3)
      steps(c, 3, L / 2, 4)
      break
    }
    case 'bazaar': {
      for (let i = 0; i < 6; i++) c.box(2.4, 0.15, 2.2, -W / 2 + 6 + i * (W - 12) / 5, 3.0, L / 2 + 1.2, plain(['#c0392b', '#2c6e49', '#c98a1b', '#2d5aa0', '#7a3b8c', '#d98324'][i % 6], 0.9), plain('#555'))
      for (let i = 0; i < 6; i++) c.box(1.2, 0.8, 0.8, -W / 2 + 6 + i * (W - 12) / 5, 0, L / 2 + 1.5, plain('#7a5a3a'), plain('#6a4a2a'))
      break
    }
    case 'tomb':
    case 'mansion':
    case 'house_old':
    case 'gate': {
      fence(c, W + 6, L + 6, 1.1, 1.3, dark)
      tree(c, W / 2 + 3, L / 2 + 2, 1.2)
      tree(c, -W / 2 - 3, -L / 2 - 2, 1.0)
      steps(c, 2.4, L / 2, 3)
      break
    }
    default: {
      for (const s of [-1, 1]) tree(c, s * (W / 2 + 3), L / 2 + 2, 1)
    }
  }
  // common: plinth and cornice on boxy buildings
  if (!['castle', 'tomb', 'gate', 'monument'].includes(a)) {
    c.box(W + 0.5, 0.5, L + 0.5, 0, 0, 0, plain('#9d9482'), plain('#9d9482'))
  }
}

export interface LMResult {
  group: THREE.Group
  update(night: number): void
  count: number
}

export async function buildLandmarkModels(targets: LMTarget[], hf: Heightfield): Promise<LMResult> {
  const group = new THREE.Group()
  let count = 0
  for (const t of targets) {
    if (keepGeneric(t)) {
      count++
      continue
    }
    const eager = t.a === 'stadium' || t.n === 'Kaya Apartmanı' // the match and the player's home hold on to these
    const raise = (into: THREE.Object3D) => {
    const sig = sigFor(t.n)
    const build = sig ? sig.fn : (B[t.a] ?? B.office)
    const rnd = mulberry(Math.floor(t.x * 3.1 + t.z * 1.7) + t.n.length)
    const c = new Collector()
    // signage helper bound to the collector
    c.sign = (text: string, w: number, h: number, x: number, y: number, z: number, ry: number) => {
      c.add(new THREE.PlaneGeometry(w, h), signMaterial(text, t.a === 'hospital' ? 'hospital' : t.a === 'school' ? 'school' : 'gov'), new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)), new THREE.Vector3(1, 1, 1)))
    }
    const ca = Math.cos(t.ang),
      sa = Math.sin(t.ang)
    // local x = (cos a, sin a), local z = (-sin a, cos a); group.rotation.y = -ang
    const wx = (lx: number, lz: number): [number, number] => [t.cx + lx * ca - lz * sa, t.cz + lx * sa + lz * ca]
    let lo = 1e9,
      hi = -1e9
    for (let i = -3; i <= 3; i++)
      for (let j = -3; j <= 3; j++) {
        const [x, z] = wx((i / 3) * (t.w / 2 + 1.5), (j / 3) * (t.l / 2 + 1.5))
        const y = hf.at(x, z)
        lo = Math.min(lo, y)
        hi = Math.max(hi, y)
      }
    // on a slope the building stands on its high side with a retaining foundation below, so no wall is ever buried
    const ground = t.a === 'stadium' ? hf.at(t.cx, t.cz) + 0.1 : null
    const y0 = ground !== null ? ground : t.base !== undefined ? t.base : t.a === 'castle' ? hf.at(t.cx, t.cz) : hi - lo > 0.4 ? hi : lo
    const ctx: Ctx = { c, W: t.w, L: t.l, rnd, name: t.n, hasFoot: t.hasFoot, hf, wx }
    build(ctx)
    if (!sig) addDetail(ctx, t.a)
    // foundation so the model never floats on a slope
    if (t.base === undefined && t.a !== 'castle' && hi - lo > 0.4) c.box(t.w + 1.4, y0 - lo + 1.6, t.l + 1.4, 0, -(y0 - lo) - 1.4, 0, facadeMat('rubble', '#a39a86'), plain('#8f8a7e'))
    const g = new THREE.Group()
    c.build(g)
    g.position.set(t.cx, t.base !== undefined ? y0 : y0 - 0.15, t.cz)
    g.rotation.y = -t.ang
    t.y = g.position.y
    into.add(g)
    }
    if (eager) {
      await rest()
      raise(group)
      await rest()
    }
    else later(group, { kind: 'landmarks', x: t.cx, z: t.cz, r: Math.hypot(t.w, t.l) / 2 + 5, make: raise })
    count++
  }
  return {
    group,
    count,
    update(night: number) {
      for (const m of nightMats) m.emissiveIntensity = night * 0.85
    },
  }
}
