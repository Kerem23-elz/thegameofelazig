import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { mulberry } from './data'
import { makeCanvas } from './util'
import { seatDefs } from './humans'

export type CarKind = 'sedan' | 'hatch' | 'coupe' | 'pickup' | 'van' | 'bus' | 'taxi' | 'police'

export interface CarSpec {
  id: string
  name: string
  kind: CarKind
  length: number
  width: number
  height: number
  wheelbase: number
  wheelR: number
  mass: number
  torque: number // Nm peak
  redline: number
  peakRpm: number
  gears: number[]
  final: number
  drive: 'rwd' | 'fwd' | 'awd'
  steerMax: number
  grip: number
  brake: number // g
  cd: number // drag area
  tank: number
  color: string
  engineNote: number // 1 = 4 cyl, 1.6 = v8 rumble
}

/** Cars the player can choose in the menu and buy in the garages (same list in both). */
export const PLAYER_CARS = ['sahin', 'egea', 'marti', 'mustang', 'hilux', 'murat', 'passat', 'corolla', 'golf', 'megane', 'm3', 'camaro', 'gtr', 'ranger', 'transit', 'ioniq6']

export const SPECS: Record<string, CarSpec> = {
  sahin: { id: 'sahin', name: 'Tofaş Şahin', kind: 'sedan', length: 4.26, width: 1.65, height: 1.38, wheelbase: 2.55, wheelR: 0.3, mass: 1060, torque: 135, redline: 6200, peakRpm: 3600, gears: [3.75, 2.3, 1.49, 1.0], final: 4.1, drive: 'rwd', steerMax: 0.56, grip: 1.0, brake: 0.95, cd: 0.78, tank: 48, color: '#f2f0ea', engineNote: 1 },
  egea: { id: 'egea', name: 'Fiat Egea', kind: 'sedan', length: 4.53, width: 1.78, height: 1.48, wheelbase: 2.64, wheelR: 0.32, mass: 1250, torque: 210, redline: 6400, peakRpm: 3800, gears: [3.6, 2.0, 1.36, 1.03, 0.83, 0.7], final: 3.65, drive: 'fwd', steerMax: 0.58, grip: 1.08, brake: 1.05, cd: 0.7, tank: 50, color: '#a3141c', engineNote: 1 },
  mustang: { id: 'mustang', name: 'Ford Mustang GT', kind: 'coupe', length: 4.78, width: 1.92, height: 1.38, wheelbase: 2.72, wheelR: 0.34, mass: 1680, torque: 530, redline: 7200, peakRpm: 4600, gears: [3.6, 2.35, 1.7, 1.3, 1.0, 0.8], final: 3.55, drive: 'rwd', steerMax: 0.5, grip: 1.22, brake: 1.15, cd: 0.78, tank: 60, color: '#1b4fd1', engineNote: 1.7 },
  hilux: { id: 'hilux', name: 'Toyota Hilux', kind: 'pickup', length: 5.33, width: 1.85, height: 1.82, wheelbase: 3.1, wheelR: 0.38, mass: 2050, torque: 420, redline: 5200, peakRpm: 2400, gears: [4.2, 2.5, 1.55, 1.0, 0.8, 0.65], final: 3.9, drive: 'awd', steerMax: 0.52, grip: 1.0, brake: 0.95, cd: 1.15, tank: 80, color: '#3c4a3b', engineNote: 1.25 },
  murat: { id: 'murat', name: 'Tofaş Murat 131', kind: 'sedan', length: 4.2, width: 1.6, height: 1.4, wheelbase: 2.45, wheelR: 0.29, mass: 1000, torque: 125, redline: 6000, peakRpm: 3400, gears: [3.75, 2.2, 1.45, 1.0], final: 4.2, drive: 'rwd', steerMax: 0.56, grip: 0.98, brake: 0.9, cd: 0.8, tank: 48, color: '#c9a227', engineNote: 1 },
  passat: { id: 'passat', name: 'VW Passat', kind: 'sedan', length: 4.77, width: 1.83, height: 1.46, wheelbase: 2.79, wheelR: 0.33, mass: 1500, torque: 320, redline: 6400, peakRpm: 3200, gears: [3.6, 2.1, 1.45, 1.1, 0.9, 0.75], final: 3.4, drive: 'fwd', steerMax: 0.55, grip: 1.1, brake: 1.08, cd: 0.68, tank: 66, color: '#2b2f36', engineNote: 1 },
  corolla: { id: 'corolla', name: 'Toyota Corolla', kind: 'sedan', length: 4.63, width: 1.78, height: 1.43, wheelbase: 2.7, wheelR: 0.32, mass: 1280, torque: 170, redline: 6600, peakRpm: 4000, gears: [3.6, 2.1, 1.45, 1.1, 0.9, 0.75], final: 3.6, drive: 'fwd', steerMax: 0.58, grip: 1.08, brake: 1.05, cd: 0.66, tank: 50, color: '#d8dde2', engineNote: 1 },
  golf: { id: 'golf', name: 'VW Golf GTI', kind: 'hatch', length: 4.29, width: 1.8, height: 1.46, wheelbase: 2.63, wheelR: 0.32, mass: 1370, torque: 370, redline: 6500, peakRpm: 3000, gears: [3.6, 2.1, 1.45, 1.1, 0.9, 0.75], final: 3.5, drive: 'fwd', steerMax: 0.58, grip: 1.2, brake: 1.12, cd: 0.66, tank: 50, color: '#a01c26', engineNote: 1.15 },
  megane: { id: 'megane', name: 'Renault Megane RS', kind: 'hatch', length: 4.36, width: 1.85, height: 1.43, wheelbase: 2.67, wheelR: 0.33, mass: 1450, torque: 390, redline: 6600, peakRpm: 3200, gears: [3.6, 2.1, 1.45, 1.1, 0.9, 0.75], final: 3.45, drive: 'fwd', steerMax: 0.58, grip: 1.25, brake: 1.15, cd: 0.66, tank: 55, color: '#e0a100', engineNote: 1.2 },
  m3: { id: 'm3', name: 'BMW M3', kind: 'coupe', length: 4.8, width: 1.9, height: 1.43, wheelbase: 2.86, wheelR: 0.34, mass: 1650, torque: 550, redline: 7800, peakRpm: 5000, gears: [3.6, 2.1, 1.45, 1.1, 0.9, 0.75], final: 3.46, drive: 'rwd', steerMax: 0.5, grip: 1.25, brake: 1.15, cd: 0.7, tank: 59, color: '#1f3b6b', engineNote: 1.5 },
  camaro: { id: 'camaro', name: 'Chevrolet Camaro', kind: 'coupe', length: 4.78, width: 1.9, height: 1.35, wheelbase: 2.81, wheelR: 0.34, mass: 1680, torque: 617, redline: 6600, peakRpm: 4200, gears: [3.6, 2.1, 1.45, 1.1, 0.9, 0.75], final: 3.5, drive: 'rwd', steerMax: 0.5, grip: 1.2, brake: 1.12, cd: 0.76, tank: 72, color: '#f0c000', engineNote: 1.75 },
  gtr: { id: 'gtr', name: 'Nissan GT-R', kind: 'coupe', length: 4.71, width: 1.89, height: 1.37, wheelbase: 2.78, wheelR: 0.34, mass: 1750, torque: 630, redline: 7000, peakRpm: 4000, gears: [3.8, 2.4, 1.7, 1.3, 1.0, 0.8], final: 3.7, drive: 'awd', steerMax: 0.5, grip: 1.45, brake: 1.25, cd: 0.7, tank: 74, color: '#c9ccd1', engineNote: 1.45 },
  ranger: { id: 'ranger', name: 'Ford Ranger', kind: 'pickup', length: 5.37, width: 1.87, height: 1.85, wheelbase: 3.22, wheelR: 0.38, mass: 2200, torque: 500, redline: 5000, peakRpm: 2000, gears: [3.6, 2.1, 1.45, 1.1, 0.9, 0.75], final: 3.9, drive: 'awd', steerMax: 0.52, grip: 1.02, brake: 0.98, cd: 1.1, tank: 80, color: '#d8d8d4', engineNote: 1.25 },
  transit: { id: 'transit', name: 'Ford Transit', kind: 'van', length: 5.53, width: 2.06, height: 2.1, wheelbase: 3.3, wheelR: 0.34, mass: 2300, torque: 385, redline: 5200, peakRpm: 2200, gears: [4.2, 2.4, 1.55, 1.0, 0.8], final: 4, drive: 'rwd', steerMax: 0.5, grip: 0.98, brake: 0.9, cd: 1.4, tank: 80, color: '#f2f2f2', engineNote: 1.1 },
  marti: { id: 'marti', name: 'Martı TAG Taksi', kind: 'taxi', length: 4.6, width: 1.8, height: 1.46, wheelbase: 2.68, wheelR: 0.32, mass: 1300, torque: 230, redline: 6400, peakRpm: 3800, gears: [3.6, 2.0, 1.36, 1.03, 0.83, 0.7], final: 3.65, drive: 'fwd', steerMax: 0.58, grip: 1.08, brake: 1.05, cd: 0.7, tank: 55, color: '#13b5a5', engineNote: 1 },
  ioniq6: { id: 'ioniq6', name: 'Hyundai Ioniq 6', kind: 'sedan', length: 4.86, width: 1.88, height: 1.495, wheelbase: 2.95, wheelR: 0.35, mass: 2050, torque: 605, redline: 15000, peakRpm: 5200, gears: [1], final: 10.65, drive: 'awd', steerMax: 0.55, grip: 1.24, brake: 1.15, cd: 0.42, tank: 77, color: '#2b5876', engineNote: 0 },
  // traffic / services
  clio: { id: 'clio', name: 'Renault Clio', kind: 'hatch', length: 4.05, width: 1.73, height: 1.44, wheelbase: 2.58, wheelR: 0.3, mass: 1080, torque: 160, redline: 6200, peakRpm: 3600, gears: [3.7, 2.1, 1.4, 1.05, 0.85], final: 3.9, drive: 'fwd', steerMax: 0.58, grip: 1.05, brake: 1.0, cd: 0.68, tank: 45, color: '#d9d9d9', engineNote: 1 },
  doblo: { id: 'doblo', name: 'Fiat Doblo', kind: 'van', length: 4.4, width: 1.83, height: 1.85, wheelbase: 2.75, wheelR: 0.31, mass: 1450, torque: 200, redline: 5600, peakRpm: 2800, gears: [3.8, 2.1, 1.4, 1.0, 0.8], final: 4.1, drive: 'fwd', steerMax: 0.55, grip: 1.0, brake: 0.95, cd: 1.05, tank: 50, color: '#e8e8e6', engineNote: 1 },
  taxi: { id: 'taxi', name: 'Taksi', kind: 'taxi', length: 4.53, width: 1.78, height: 1.48, wheelbase: 2.64, wheelR: 0.32, mass: 1250, torque: 210, redline: 6400, peakRpm: 3800, gears: [3.6, 2.0, 1.36, 1.03, 0.83, 0.7], final: 3.65, drive: 'fwd', steerMax: 0.58, grip: 1.05, brake: 1.0, cd: 0.7, tank: 50, color: '#f7c400', engineNote: 1 },
  minibus: { id: 'minibus', name: 'Dolmuş', kind: 'van', length: 5.9, width: 2.0, height: 2.4, wheelbase: 3.7, wheelR: 0.34, mass: 2600, torque: 350, redline: 4800, peakRpm: 2200, gears: [4.4, 2.5, 1.5, 1.0, 0.8], final: 4.1, drive: 'rwd', steerMax: 0.5, grip: 0.95, brake: 0.85, cd: 1.5, tank: 80, color: '#dfe6ee', engineNote: 1.2 },
  bus: { id: 'bus', name: 'Belediye Otobüsü', kind: 'bus', length: 11.8, width: 2.5, height: 3.1, wheelbase: 5.8, wheelR: 0.5, mass: 11000, torque: 900, redline: 2800, peakRpm: 1400, gears: [6.0, 3.4, 2.0, 1.3, 1.0], final: 4.2, drive: 'rwd', steerMax: 0.45, grip: 0.9, brake: 0.65, cd: 4.2, tank: 200, color: '#f4f6f8', engineNote: 1.4 },
  police: { id: 'police', name: 'Polis', kind: 'police', length: 4.6, width: 1.8, height: 1.46, wheelbase: 2.7, wheelR: 0.33, mass: 1450, torque: 330, redline: 6800, peakRpm: 4200, gears: [3.4, 2.1, 1.5, 1.15, 0.92, 0.75], final: 3.7, drive: 'rwd', steerMax: 0.56, grip: 1.18, brake: 1.15, cd: 0.72, tank: 60, color: '#f2f4f7', engineNote: 1.1 },
}

const hasCabZ = (c: [number, number][]) => c.length > 0
const plateTex: THREE.CanvasTexture[] = []
function plate(i: number): THREE.CanvasTexture {
  if (!plateTex.length) {
    const rnd = mulberry(77)
    const L = 'ABCDEFGHJKLMNPRSTUVYZ'
    for (let k = 0; k < 10; k++) {
      const [c, ctx] = makeCanvas(256, 64)
      ctx.fillStyle = '#f4f4f0'
      ctx.fillRect(0, 0, 256, 64)
      ctx.fillStyle = '#103e9c'
      ctx.fillRect(0, 0, 34, 64)
      ctx.fillStyle = '#fff'
      ctx.font = '700 15px Arial'
      ctx.textAlign = 'center'
      ctx.fillText('TR', 17, 56)
      ctx.fillStyle = '#111'
      ctx.font = '700 46px "Arial Narrow", Arial'
      ctx.textAlign = 'left'
      const txt = `23 ${L[Math.floor(rnd() * L.length)]}${L[Math.floor(rnd() * L.length)]}${rnd() > 0.5 ? L[Math.floor(rnd() * L.length)] : ''} ${100 + Math.floor(rnd() * 899)}`
      ctx.fillText(txt, 42, 48)
      ctx.strokeStyle = '#111'
      ctx.lineWidth = 3
      ctx.strokeRect(1, 1, 254, 62)
      const t = new THREE.CanvasTexture(c)
      t.colorSpace = THREE.SRGBColorSpace
      plateTex.push(t)
    }
  }
  return plateTex[i % plateTex.length]
}

function decal(text: string, w: number, h: number, bg: string | null, fg: string, font = 700): THREE.MeshBasicMaterial {
  const [c, ctx] = makeCanvas(512, Math.round((512 * h) / w))
  if (bg) {
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, c.width, c.height)
  }
  ctx.fillStyle = fg
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  let size = c.height * 0.7
  do {
    ctx.font = `${font} ${size}px "Segoe UI", Arial`
    size -= 4
  } while (ctx.measureText(text).width > c.width * 0.92 && size > 10)
  ctx.fillText(text, c.width / 2, c.height / 2 + 2)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return new THREE.MeshBasicMaterial({ map: t, transparent: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 })
}

const paintCache = new Map<string, THREE.MeshPhysicalMaterial>()
export function paint(color: string): THREE.MeshPhysicalMaterial {
  let m = paintCache.get(color)
  if (!m) {
    m = new THREE.MeshPhysicalMaterial({ color, metalness: 0.35, roughness: 0.36, clearcoat: 1, clearcoatRoughness: 0.05, envMapIntensity: 1 })
    m.userData.ov = 'car'
    paintCache.set(color, m)
  }
  return m
}
const glassBase = new THREE.MeshPhysicalMaterial({ color: '#0a0f14', metalness: 0.3, roughness: 0.04, clearcoat: 1, envMapIntensity: 1.6, transparent: true, opacity: 0.8, depthWrite: false })
const tireMat = new THREE.MeshStandardMaterial({ color: '#17171a', roughness: 0.9 })
const rimBase = new THREE.MeshStandardMaterial({ color: '#c9ccd1', metalness: 0.9, roughness: 0.25 })
const trimMat = new THREE.MeshStandardMaterial({ color: '#1a1c20', roughness: 0.6, metalness: 0.2 })
const chromeMat = new THREE.MeshStandardMaterial({ color: '#d8dbe0', metalness: 1, roughness: 0.12 })
const headMatTpl = new THREE.MeshStandardMaterial({ color: '#fff7df', emissive: new THREE.Color('#fff2c4'), emissiveIntensity: 0.25, roughness: 0.2 })

export interface CarModel {
  group: THREE.Group
  body: THREE.Group
  pivots: THREE.Group[] // front wheel steering pivots
  spinners: THREE.Object3D[]
  brakeMat: THREE.MeshStandardMaterial
  headMat: THREE.MeshStandardMaterial
  paintMat: THREE.MeshPhysicalMaterial
  bar?: { red: THREE.MeshBasicMaterial; blue: THREE.MeshBasicMaterial }
  headLights: THREE.SpotLight[]
  dmg: DamageFx
  cockpit: { wheel: THREE.Object3D; needleSpeed: THREE.Object3D; needleRpm: THREE.Object3D; eye: THREE.Vector3; arms: THREE.Group; updateArms: () => void }
}

export interface DamageFx {
  dent(lx: number, lz: number, imp: number): void
  crack(lx: number, lz: number, imp: number): void
  /** detaches a part and returns a free-standing copy (world transform) or null */
  detach(lx: number, lz: number): THREE.Mesh | null
  repair(): void
  dirty: boolean
}

/** vertical slice of a closed [z,y] polygon: [lowest y, highest y] at z */
function polyY(poly: [number, number][], z: number): [number, number] | null {
  let lo = 1e9,
    hi = -1e9
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i],
      q = poly[(i + 1) % poly.length]
    if (p[0] === q[0] || z < Math.min(p[0], q[0]) - 1e-6 || z > Math.max(p[0], q[0]) + 1e-6) continue
    const t = (z - p[0]) / (q[0] - p[0])
    const y = p[1] + (q[1] - p[1]) * t
    lo = Math.min(lo, y)
    hi = Math.max(hi, y)
  }
  return hi < lo ? null : [lo, hi]
}

interface Station {
  z: number
  yb: number
  yt: number
  hwb: number
  hwt: number
  /** wheel arch: nothing of this section hangs below the line */
  cut?: number
}
const sgnPow = (v: number, e: number) => Math.sign(v) * Math.pow(Math.abs(v), e)

/** Smooth lofted body: rounded (super-elliptic) cross-sections along z, end caps, 2 material slots. */
function loft(st: Station[], n: number, pickMat: (v: number, slope: number) => number, N = 28): THREE.BufferGeometry {
  const pos: number[] = []
  const idx: number[][] = [[], []]
  const e = 2 / n
  const ringV: number[] = []
  for (let j = 0; j < N; j++) ringV.push(sgnPow(Math.sin((j / N) * Math.PI * 2), e))
  for (const s of st) {
    const ym = (s.yb + s.yt) / 2,
      hh = (s.yt - s.yb) / 2
    for (let j = 0; j < N; j++) {
      const t = (j / N) * Math.PI * 2
      const u = sgnPow(Math.cos(t), e),
        v = ringV[j]
      const hw = s.hwb + (s.hwt - s.hwb) * ((v + 1) / 2)
      pos.push(u * hw, Math.max(s.cut ?? -1, ym + hh * v), s.z)
    }
  }
  for (let i = 0; i < st.length - 1; i++) {
    const slope = Math.abs(st[i + 1].yt - st[i].yt) / Math.max(1e-4, Math.abs(st[i + 1].z - st[i].z))
    for (let j = 0; j < N; j++) {
      const j2 = (j + 1) % N
      const a = i * N + j,
        b = i * N + j2,
        c = (i + 1) * N + j2,
        d = (i + 1) * N + j
      const m = pickMat((ringV[j] + ringV[j2]) / 2, slope)
      idx[m].push(a, b, c, a, c, d)
    }
  }
  // caps (own vertices so they shade flat)
  const cap = (si: number, dir: number) => {
    const s = st[si]
    const ym = (s.yb + s.yt) / 2
    const RINGS = 5
    const base = pos.length / 3
    for (let r = 0; r < RINGS; r++) {
      const f = 1 - r / RINGS
      for (let j = 0; j < N; j++) {
        const o = (si * N + j) * 3
        pos.push(pos[o] * f, ym + (pos[o + 1] - ym) * f, pos[o + 2])
      }
    }
    pos.push(0, ym, s.z)
    const c = base + N * RINGS
    const tri = (a: number, b: number, d: number) => (dir > 0 ? idx[0].push(a, b, d) : idx[0].push(a, d, b))
    for (let j = 0; j < N; j++) {
      const j2 = (j + 1) % N
      for (let r = 0; r < RINGS - 1; r++) {
        const a = base + r * N
        tri(a + j, a + j2, a + N + j2)
        tri(a + j, a + N + j2, a + N + j)
      }
      const a = base + (RINGS - 1) * N
      tri(c, a + j, a + j2)
    }
  }
  cap(0, -1)
  cap(st.length - 1, 1)
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  const all = [...idx[0], ...idx[1]]
  g.setIndex(all)
  g.addGroup(0, idx[0].length, 0)
  g.addGroup(idx[0].length, idx[1].length, 1)
  g.computeVertexNormals()
  return g
}

/** low-detail switch used while building instanced parked cars */
let LOD = 1

/** Passenger cell: windows, painted pillars and roof all lie on one smooth surface. Groups: paint, glass, black trim. */
function greenhouse(cab: [number, number][], belt: number, W: number, coupe: boolean, profile = cab): THREE.BufferGeometry {
  const [zA0, zA1, zB0, zB1] = cab.map((p) => p[0])
  const N = LOD ? 56 : 36
  const bz = zA0 + (zB1 - zA0) * (coupe ? 0.44 : 0.5)
  const cP = zA0 + 0.55 * (zA1 - zA0)
  const zs = new Set<number>()
  const NC = LOD ? 34 : 14
  for (let i = 0; i <= NC; i++) zs.add(zA0 + 0.002 + (zB1 - zA0 - 0.004) * (0.5 - 0.5 * Math.cos((i / NC) * Math.PI)))
  for (const z of [bz - 0.04, bz + 0.04, zA1 + 0.03, zB0 - 0.03, cP, zB1 - 0.16]) zs.add(z)
  const zl = [...zs].sort((a, b) => a - b)
  const top = (z: number) => {
    let sum = 0
    for (let k = -3; k <= 3; k++) sum += polyY(profile, Math.max(zA0 + 0.001, Math.min(zB1 - 0.001, z + k * 0.045)))?.[1] ?? belt
    return sum / 7
  }
  const e = 0.4
  const U: number[] = [],
    V: number[] = []
  for (let j = 0; j < N; j++) {
    U.push(sgnPow(Math.cos((j / N) * Math.PI * 2), e))
    V.push(sgnPow(Math.sin((j / N) * Math.PI * 2), e))
  }
  const pos: number[] = []
  const yb = belt - 0.04
  for (const z of zl) {
    const f = (z - zA0) / (zB1 - zA0)
    const yt = Math.max(top(z), yb + 0.03)
    const sc = 0.9 + 0.1 * Math.sqrt(Math.sin(Math.PI * Math.max(0.0001, Math.min(0.9999, f))))
    const front = Math.max(0, (z - zB0) / (zB1 - zB0)),
      back = Math.max(0, (zA1 - z) / (zA1 - zA0))
    for (let j = 0; j < N; j++) {
      const hw = W * (0.437 + (0.345 - 0.437) * ((V[j] + 1) / 2) ** 1.15) * sc
      const crown = V[j] > 0.9 ? 0.02 * (1 - U[j] * U[j]) : 0
      pos.push(U[j] * hw, (yb + yt) / 2 + ((yt - yb) / 2) * V[j] + crown, z - (front ** 0.7 * 0.13 - back ** 0.7 * 0.1) * U[j] * U[j])
    }
  }
  const idx: number[][] = [[], [], []]
  for (let i = 0; i < zl.length - 1; i++) {
    const m = (zl[i] + zl[i + 1]) / 2
    for (let j = 0; j < N; j++) {
      const j2 = (j + 1) % N
      const u = Math.abs(U[j] + U[j2]) / 2,
        v = (V[j] + V[j2]) / 2
      let k = 1
      if (v < -0.9) k = 0
      else if (m > zA1 + 0.03 && m < zB0 - 0.03) k = v > 0.8 ? 0 : Math.abs(m - bz) < 0.04 || v < -0.84 || v > 0.74 ? 2 : 1
      else if (v > 0.7 && u > 0.8) k = 0
      else if (v > 0.7) k = 1
      else if (m >= zB0 - 0.03) k = m > zB1 - 0.16 || v < -0.84 ? 2 : 1
      else k = m < cP ? 0 : v < -0.84 ? 2 : 1
      const a = i * N + j,
        b = i * N + j2,
        c = a + N,
        d = b + N
      idx[k].push(a, b, d, a, d, c)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setIndex([...idx[0], ...idx[1], ...idx[2]])
  g.addGroup(0, idx[0].length, 0)
  g.addGroup(idx[0].length, idx[1].length, 1)
  g.addGroup(idx[0].length + idx[1].length, idx[2].length, 2)
  g.computeVertexNormals()
  return g
}

/** joins small static parts that share a material into one mesh (a car used to need ~120 draw calls) */
function mergeStatic(root: THREE.Object3D, keep: Set<THREE.Object3D>) {
  const by = new Map<THREE.Material, THREE.Mesh[]>()
  for (const o of root.children) {
    const m = o as THREE.Mesh
    if (!m.isMesh || m.children.length || keep.has(m) || Array.isArray(m.material) || m.material.transparent || !m.visible || m.name) continue
    const l = by.get(m.material)
    if (l) l.push(m)
    else by.set(m.material, [m])
  }
  for (const [mat, list] of by) {
    if (list.length < 2) continue
    const g = mergeGeometries(
      list.map((m) => {
        m.updateMatrix()
        const src = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone()
        const c = new THREE.BufferGeometry()
        c.setAttribute('position', src.attributes.position)
        c.setAttribute('normal', src.attributes.normal)
        c.setAttribute('uv', src.attributes.uv ?? new THREE.BufferAttribute(new Float32Array(src.attributes.position.count * 2), 2))
        return c.applyMatrix4(m.matrix)
      }),
    )
    if (!g) continue
    const out = new THREE.Mesh(g, mat)
    out.castShadow = list.some((m) => m.castShadow)
    root.remove(...list)
    root.add(out)
  }
}

let dialTex: THREE.CanvasTexture | null = null
function dialTexture(): THREE.CanvasTexture {
  if (dialTex) return dialTex
  const [cv, c] = makeCanvas(512, 256)
  c.fillStyle = '#0b0d10'
  c.fillRect(0, 0, 512, 256)
  const dial = (cx: number, max: number, step: number, label: string, red: number) => {
    c.strokeStyle = '#3a4048'
    c.lineWidth = 6
    c.beginPath()
    c.arc(cx, 128, 112, 0, 6.283)
    c.stroke()
    c.fillStyle = '#e9edf2'
    c.font = '700 18px Arial'
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    for (let v = 0; v <= max; v += step) {
      const a = (-225 + (v / max) * 270) * (Math.PI / 180)
      const hot = v >= red
      c.strokeStyle = hot ? '#ff4a3a' : '#e9edf2'
      c.lineWidth = 3
      c.beginPath()
      c.moveTo(cx + Math.cos(a) * 96, 128 + Math.sin(a) * 96)
      c.lineTo(cx + Math.cos(a) * 108, 128 + Math.sin(a) * 108)
      c.stroke()
      c.fillStyle = hot ? '#ff7a6a' : '#e9edf2'
      c.fillText(String(label === 'x1000' ? v / 1000 : v), cx + Math.cos(a) * 76, 128 + Math.sin(a) * 76)
    }
    c.fillStyle = '#8c96a3'
    c.font = '600 16px Arial'
    c.fillText(label === 'x1000' ? 'x1000 rpm' : 'km/h', cx, 176)
  }
  dial(128, 8000, 1000, 'x1000', 6000)
  dial(384, 240, 20, 'km/h', 999)
  dialTex = new THREE.CanvasTexture(cv)
  dialTex.colorSpace = THREE.SRGBColorSpace
  dialTex.anisotropy = 4
  return dialTex
}

const cabinMats = {
  dash: new THREE.MeshStandardMaterial({ color: '#25282d', roughness: 0.78 }),
  dashTop: new THREE.MeshStandardMaterial({ color: '#17191c', roughness: 0.9 }),
  seat: new THREE.MeshStandardMaterial({ color: '#3b3d45', roughness: 0.95 }),
  seatB: new THREE.MeshStandardMaterial({ color: '#8a7a62', roughness: 0.95 }),
  liner: new THREE.MeshStandardMaterial({ color: '#b9b5aa', roughness: 0.95 }),
  carpet: new THREE.MeshStandardMaterial({ color: '#1a1b1e', roughness: 1 }),
  door: new THREE.MeshStandardMaterial({ color: '#2d3035', roughness: 0.8 }),
  wheel: new THREE.MeshStandardMaterial({ color: '#141518', roughness: 0.6 }),
  needle: new THREE.MeshBasicMaterial({ color: '#ff5a2a', toneMapped: false }),
}

for (const k of ['dash', 'dashTop', 'door', 'carpet'] as const) {
  cabinMats[k].polygonOffset = true
  cabinMats[k].polygonOffsetFactor = 0
  cabinMats[k].polygonOffsetUnits = 0
}

interface Theme {
  dash: string
  dashTop: string
  seat: string
  seatB?: string
  liner: string
  carpet: string
  accent: string
  needle: string
  wheel?: string
}
const THEMES: Record<string, Theme> = {
  sahin: { dash: '#5a4a36', dashTop: '#3d3226', seat: '#7b6a4e', liner: '#d6cdb8', carpet: '#3b3228', accent: '#c9a227', needle: '#ff7a1a' },
  murat: { dash: '#4a4a4a', dashTop: '#2e2e2e', seat: '#8a2f2f', liner: '#cfc7b0', carpet: '#2b2b2b', accent: '#b8b8b8', needle: '#ffb020' },
  egea: { dash: '#2b2f36', dashTop: '#1b1e23', seat: '#3a3f48', liner: '#c9c9c9', carpet: '#1c1d20', accent: '#c0392b', needle: '#ff4a2a' },
  marti: { dash: '#1f3a38', dashTop: '#122523', seat: '#2f4a47', liner: '#d7e6e4', carpet: '#16201f', accent: '#13b5a5', needle: '#3fe0d0' },
  taxi: { dash: '#2d2f33', dashTop: '#1a1b1e', seat: '#5a5a52', liner: '#cfcfc8', carpet: '#1f1f20', accent: '#f7c400', needle: '#ff7a1a' },
  police: { dash: '#22252b', dashTop: '#14161a', seat: '#2f3138', liner: '#c4c8cf', carpet: '#17181b', accent: '#0e2f8f', needle: '#ff4a2a' },
  passat: { dash: '#2c2c2e', dashTop: '#161617', seat: '#6b5a45', liner: '#d9d4c7', carpet: '#232120', accent: '#bfc3c8', needle: '#ff3b30' },
  corolla: { dash: '#33363b', dashTop: '#1d1f22', seat: '#4a4d55', liner: '#cfcfcf', carpet: '#222326', accent: '#9aa3ab', needle: '#ff6a1a' },
  golf: { dash: '#1d1f23', dashTop: '#111214', seat: '#2b2b30', seatB: '#8a1c22', liner: '#2c2d31', carpet: '#16171a', accent: '#d01818', needle: '#ff2a2a' },
  megane: { dash: '#1b1c1f', dashTop: '#0f1011', seat: '#232428', liner: '#2a2b2e', carpet: '#141416', accent: '#f0c000', needle: '#ffc400' },
  m3: { dash: '#17181b', dashTop: '#0e0f11', seat: '#7a3b22', liner: '#2b2b2d', carpet: '#141415', accent: '#2a6fdb', needle: '#ff3b1f' },
  camaro: { dash: '#1c1d20', dashTop: '#101113', seat: '#2c2c2f', liner: '#1f2023', carpet: '#111214', accent: '#f0c000', needle: '#ff4a1f' },
  mustang: { dash: '#1e2024', dashTop: '#111215', seat: '#232428', liner: '#202124', carpet: '#111214', accent: '#1b4fd1', needle: '#ff3a1a' },
  gtr: { dash: '#15161a', dashTop: '#0b0c0e', seat: '#a01c1c', liner: '#1a1a1c', carpet: '#0f0f10', accent: '#c9ccd1', needle: '#ff2a2a' },
  hilux: { dash: '#3a3d36', dashTop: '#25271f', seat: '#5a5d52', liner: '#bdbcab', carpet: '#2c2c26', accent: '#8a8d80', needle: '#ff7a1a' },
  ranger: { dash: '#2e3135', dashTop: '#1a1c1f', seat: '#43474d', liner: '#c4c4c0', carpet: '#232426', accent: '#3a6ea8', needle: '#ff6a1a' },
  ioniq6: { dash: '#3c4247', dashTop: '#1f2326', seat: '#a9aba6', liner: '#d9dad6', carpet: '#2a2c2e', accent: '#4fd3e6', needle: '#4fd3e6' },
  transit: { dash: '#3a3d42', dashTop: '#24262a', seat: '#4a4d52', liner: '#d0d0cc', carpet: '#2a2a2a', accent: '#2b5fa8', needle: '#ff7a1a' },
}
const SPORTY = new Set(['m3', 'gtr', 'golf', 'megane', 'camaro', 'mustang'])
const mkMats = new Map<string, typeof cabinMats>()
function cabinFor(id: string): typeof cabinMats {
  const th = THEMES[id]
  if (!th) return cabinMats
  let m = mkMats.get(id)
  if (m) return m
  const std = (c: string, r: number) => new THREE.MeshStandardMaterial({ color: c, roughness: r })
  m = {
    dash: std(th.dash, 0.78),
    dashTop: std(th.dashTop, 0.9),
    seat: std(th.seat, 0.9),
    seatB: std(th.seatB ?? th.seat, 0.9),
    liner: std(th.liner, 0.95),
    carpet: std(th.carpet, 1),
    door: std(th.dash, 0.8),
    wheel: std(th.wheel ?? (SPORTY.has(id) ? '#0e0f11' : '#141518'), SPORTY.has(id) ? 0.45 : 0.6),
    needle: new THREE.MeshBasicMaterial({ color: th.needle, toneMapped: false }),
  }
  for (const k of ['dash', 'dashTop', 'door', 'carpet'] as const) {
    m[k].polygonOffset = true
    m[k].polygonOffsetFactor = 0
    m[k].polygonOffsetUnits = 0
  }
  mkMats.set(id, m)
  return m
}

export interface CarLook {
  rim?: string | null
  tint?: number
  spoiler?: number
  neon?: string | null
  dash?: string | null
  seat?: string | null
  wheel?: string | null
  accent?: string | null
}

let neonTex: THREE.CanvasTexture | null = null
function neonTexture() {
  if (!neonTex) {
    const [c, x] = makeCanvas(128, 128)
    const g = x.createRadialGradient(64, 64, 6, 64, 64, 62)
    g.addColorStop(0, 'rgba(255,255,255,0.0)')
    g.addColorStop(0.55, 'rgba(255,255,255,0.55)')
    g.addColorStop(1, 'rgba(255,255,255,0)')
    x.fillStyle = g
    x.fillRect(0, 0, 128, 128)
    neonTex = new THREE.CanvasTexture(c)
  }
  return neonTex
}

function hash3(a: number, b: number, c: number) {
  const s = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453
  return s - Math.floor(s)
}

function makeDamageFx(
  body: THREE.Group,
  paintMat: THREE.Material,
  cab: [number, number][],
  front: number,
  rear: number,
  W: number,
  H: number,
  belt: number,
  L: number,
  k: string,
  bumperF: THREE.Mesh,
  bumperR: THREE.Mesh,
): DamageFx {
  const panels: THREE.Mesh[] = []
  body.traverse((o) => {
    const m = o as THREE.Mesh
    if (!m.isMesh || !m.geometry.attributes?.position || m.geometry.attributes.position.count < 200) return
    const mats = Array.isArray(m.material) ? m.material : [m.material]
    if (mats.includes(paintMat)) panels.push(m)
  })
  const origs = panels.map((m) => (m.geometry.attributes.position.array as Float32Array).slice())
  let level = 0
  const fx: DamageFx = {
    dirty: false,
    dent(lx, lz, imp) {
      const R = Math.min(1.5, 0.45 + imp * 0.05)
      const amp = Math.min(0.28, imp * 0.016)
      let hl = Math.hypot(lx, lz) || 1
      const dx = -lx / hl,
        dz = -lz / hl
      panels.forEach((m, pi) => {
        const pos = m.geometry.attributes.position as THREE.BufferAttribute
        const o = origs[pi]
        const a = pos.array as Float32Array
        let touched = false
        for (let i = 0; i < pos.count; i++) {
          const x = a[i * 3],
            y = a[i * 3 + 1],
            z = a[i * 3 + 2]
          const d = Math.hypot(x - lx, z - lz)
          if (d > R) continue
          const w = (1 - d / R) ** 2
          const n = 0.6 + 0.8 * hash3(Math.round(x * 20), Math.round(y * 20), Math.round(z * 20))
          const push = amp * w * n
          let nx = a[i * 3] + dx * push,
            ny = y - push * 0.35,
            nz = a[i * 3 + 2] + dz * push
          const ox = o[i * 3],
            oy = o[i * 3 + 1],
            oz = o[i * 3 + 2]
          const lim = 0.4
          nx = Math.max(ox - lim, Math.min(ox + lim, nx))
          ny = Math.max(oy - lim, Math.min(oy + lim, ny))
          nz = Math.max(oz - lim, Math.min(oz + lim, nz))
          a[i * 3] = nx
          a[i * 3 + 1] = ny
          a[i * 3 + 2] = nz
          touched = true
        }
        if (touched) {
          pos.needsUpdate = true
          m.geometry.computeVertexNormals()
          m.geometry.computeBoundingSphere()
        }
      })
      fx.dirty = true
      level += imp
    },
    crack() {},
    detach: () => null,
    repair() {},
  }

  // ---- cracked glass overlays on the windscreen and rear window ----
  const glass: { mesh: THREE.Mesh; cv: HTMLCanvasElement; tex: THREE.CanvasTexture; front: boolean }[] = []
  if (cab.length >= 4 && k !== 'van' && k !== 'bus') {
    const mk = (A: [number, number], B: [number, number], isFront: boolean) => {
      const dz = B[0] - A[0],
        dy = B[1] - A[1]
      const len = Math.hypot(dy, dz)
      const [cv, cx] = makeCanvas(256, 160)
      void cx
      const tex = new THREE.CanvasTexture(cv)
      const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })
      const m = new THREE.Mesh(new THREE.PlaneGeometry(W * (isFront ? 0.7 : 0.62), len * 0.96), mat)
      const th = Math.atan2(dz, dy)
      m.rotation.x = th
      const ny = -Math.sin(th),
        nz = Math.cos(th)
      const o = isFront ? 0.012 : -0.012
      m.position.set(0, (A[1] + B[1]) / 2 + ny * o, (A[0] + B[0]) / 2 + nz * o)
      m.visible = false
      body.add(m)
      glass.push({ mesh: m, cv, tex, front: isFront })
    }
    mk(cab[3], cab[2], true)
    mk(cab[0], cab[1], false)
  }
  fx.crack = (lx, lz, imp) => {
    if (!glass.length || imp < 3) return
    const isFront = lz >= 0
    const g = glass.find((q) => q.front === isFront)
    if (!g) return
    if (Math.abs(lz) < Math.abs(front - rear) * 0.2) return
    const c = g.cv.getContext('2d')!
    c.strokeStyle = 'rgba(235,245,255,0.85)'
    c.lineWidth = 1.4
    const cx = 128 + (lx / W) * 220 + (Math.random() - 0.5) * 60,
      cy = 80 + (Math.random() - 0.5) * 60
    const arms = 6 + Math.floor(Math.min(8, imp))
    for (let i = 0; i < arms; i++) {
      let x = cx,
        y = cy,
        a = (i / arms) * Math.PI * 2 + Math.random() * 0.4
      c.beginPath()
      c.moveTo(x, y)
      const segs = 3 + Math.floor(Math.random() * 4)
      for (let s = 0; s < segs; s++) {
        const l = 14 + Math.random() * 26 * Math.min(2, imp / 6)
        a += (Math.random() - 0.5) * 0.7
        x += Math.cos(a) * l
        y += Math.sin(a) * l
        c.lineTo(x, y)
      }
      c.stroke()
    }
    c.beginPath()
    c.arc(cx, cy, 4 + imp * 0.4, 0, Math.PI * 2)
    c.fillStyle = 'rgba(255,255,255,0.35)'
    c.fill()
    g.tex.needsUpdate = true
    g.mesh.visible = true
  }

  // ---- parts that can be torn off ----
  const parts: { mesh: THREE.Mesh; parent: THREE.Object3D; lx: number; lz: number; gone: boolean }[] = []
  const reg = (m: THREE.Mesh) => parts.push({ mesh: m, parent: m.parent ?? body, lx: m.position.x, lz: m.position.z, gone: false })
  reg(bumperF)
  reg(bumperR)
  body.children.filter((c) => c.name === 'mirror').forEach((c) => reg(c as THREE.Mesh))
  fx.detach = (lx, lz) => {
    let best: (typeof parts)[number] | null = null
    let bd = 1e9
    for (const p of parts) {
      if (p.gone) continue
      const d = Math.hypot(p.mesh.position.x - lx, p.mesh.position.z - lz)
      if (d < bd) {
        bd = d
        best = p
      }
    }
    if (!best || bd > 1.6) return null
    best.gone = true
    body.updateMatrixWorld(true)
    const copy = new THREE.Mesh(best.mesh.geometry, best.mesh.material)
    copy.castShadow = true
    best.mesh.matrixWorld.decompose(copy.position, copy.quaternion, copy.scale)
    best.parent.remove(best.mesh)
    fx.dirty = true
    return copy
  }
  fx.repair = () => {
    panels.forEach((m, pi) => {
      const pos = m.geometry.attributes.position as THREE.BufferAttribute
      ;(pos.array as Float32Array).set(origs[pi])
      pos.needsUpdate = true
      m.geometry.computeVertexNormals()
    })
    for (const g of glass) {
      g.cv.getContext('2d')!.clearRect(0, 0, g.cv.width, g.cv.height)
      g.tex.needsUpdate = true
      g.mesh.visible = false
    }
    for (const p of parts)
      if (p.gone) {
        p.parent.add(p.mesh)
        p.gone = false
      }
    level = 0
    fx.dirty = false
  }
  void level
  void H
  void belt
  void L
  return fx
}

export function buildCarModel(spec: CarSpec, color?: string, withLights = false, cust?: CarLook): CarModel {
  const glassMat = cust?.tint ? (() => { const m = glassBase.clone(); m.opacity = cust.tint === 1 ? 0.88 : 0.97; m.color.set('#04070a'); return m })() : glassBase
  const rimMat = cust?.rim ? new THREE.MeshStandardMaterial({ color: cust.rim, metalness: 0.9, roughness: 0.25 }) : rimBase
  let cabinMats = cabinFor(spec.id)
  if (cust && (cust.dash || cust.seat || cust.wheel)) {
    const cl = {} as typeof cabinMats
    for (const k of Object.keys(cabinMats) as (keyof typeof cabinMats)[]) cl[k] = cabinMats[k].clone() as never
    if (cust.dash) {
      cl.dash.color.set(cust.dash)
      cl.door.color.set(cust.dash)
      cl.dashTop.color.set(cust.dash).multiplyScalar(0.55)
    }
    if (cust.seat) {
      cl.seat.color.set(cust.seat)
      cl.seatB.color.set(cust.seat)
    }
    if (cust.wheel) cl.wheel.color.set(cust.wheel)
    cabinMats = cl
  }
  const theme = cust?.accent ? { ...(THEMES[spec.id] ?? { dash: '', dashTop: '', seat: '', liner: '', carpet: '', needle: '#ff5a2a' }), accent: cust.accent } : THEMES[spec.id]
  const L = spec.length,
    W = spec.width,
    H = spec.height
  const group = new THREE.Group()
  const body = new THREE.Group()
  group.add(body)
  const paintMat = paint(color ?? spec.color)
  const k = spec.kind
  const boxy = k === 'van' || k === 'bus'
  const ev = spec.id === 'ioniq6'
  const belt = ev ? 0.85 : boxy ? 0.78 : k === 'coupe' ? 0.78 : k === 'pickup' ? 1.02 : 0.74 * (H / 1.45)
  const noseH = ev ? 0.66 : boxy ? H * 0.5 : k === 'coupe' ? 0.76 : k === 'pickup' ? 1.08 : belt - 0.04
  const tailH = ev ? 0.96 : k === 'pickup' ? 1.05 : k === 'coupe' ? 0.9 : k === 'hatch' ? belt + 0.1 : belt + 0.02
  const front = L / 2,
    rear = -L / 2
  const gc = 0.26

  // lower body
  let lower: [number, number][]
  let cab: [number, number][]
  let roofline: [number, number][] | undefined
  if (k === 'bus') {
    lower = [
      [rear, 0.5],
      [rear, H - 0.1],
      [front - 0.1, H - 0.05],
      [front, H - 0.5],
      [front, 0.5],
    ]
    cab = []
  } else if (k === 'van') {
    lower = [
      [rear, gc + 0.04],
      [rear, H * 0.92],
      [front - 1.2, H * 0.94],
      [front - 0.55, H * 0.62],
      [front, belt - 0.02],
      [front, 0.4],
      [front - 0.1, gc],
    ]
    cab = []
  } else if (k === 'pickup') {
    lower = [
      [rear + 0.05, gc],
      [rear, tailH],
      [rear + L * 0.38, tailH],
      [rear + L * 0.38, belt],
      [front - 0.5, belt + 0.06],
      [front, noseH],
      [front, 0.45],
      [front - 0.1, gc],
    ]
    cab = [
      [front - L * 0.62, belt],
      [front - L * 0.62 + 0.25, H],
      [front - L * 0.3, H],
      [front - L * 0.25, belt],
    ]
  } else if (k === 'coupe') {
    lower = [
      [rear + 0.05, gc],
      [rear, tailH - 0.05],
      [rear + 0.9, tailH],
      [-0.2, belt],
      [front - 0.9, belt - 0.02],
      [front, noseH - 0.12],
      [front, 0.42],
      [front - 0.1, gc],
    ]
    cab = [
      [-0.75, belt],
      [-0.2, H],
      [0.5, H - 0.02],
      [1.15, belt],
    ]
  } else if (k === 'hatch') {
    lower = [
      [rear + 0.05, gc],
      [rear, tailH],
      [front - 0.5, belt],
      [front, noseH - 0.05],
      [front, 0.42],
      [front - 0.1, gc],
    ]
    cab = [
      [rear + 0.12, tailH],
      [rear + 0.7, H],
      [front - L * 0.37, H],
      [front - L * 0.225, belt],
    ]
  } else if (ev) {
    // streamliner: low rounded nose, one arch from the bonnet to a ducktail
    lower = [
      [rear + 0.12, gc],
      [rear, 0.5],
      [rear, tailH],
      [rear + 0.7, tailH],
      [0.4, belt],
      [front - 0.95, belt - 0.015],
      [front - 0.4, 0.765],
      [front, noseH],
      [front, 0.42],
      [front - 0.12, gc],
    ]
    cab = [
      [rear + 0.3, belt],
      [-0.5, H],
      [0.66, H],
      [1.62, belt],
    ]
    roofline = []
    const zp = 0.3,
      za = cab[0][0],
      zb = cab[3][0],
      hh = H - belt
    for (let i = 0; i <= 24; i++) {
      const z = za + ((zb - za) * i) / 24
      const d = z < zp ? ((zp - z) / (zp - za)) ** 2 : ((z - zp) / (zb - zp)) ** 1.85
      roofline.push([z, belt + hh * (1 - d)])
    }
  } else {
    // sedan / taxi / police
    lower = [
      [rear + 0.05, gc],
      [rear, tailH],
      [rear + 0.9, tailH + 0.02],
      [front - 0.5, belt],
      [front, noseH],
      [front, 0.42],
      [front - 0.1, gc],
    ]
    cab = [
      [rear + L * 0.2, belt],
      [rear + L * 0.3, H],
      [front - L * 0.37, H],
      [front - L * 0.215, belt],
    ]
  }
  // ---- smooth lofted lower body (with real wheel-arch cut-outs) ----
  const Rw = spec.wheelR
  const archZ = k === 'bus' ? [spec.wheelbase / 2 + 0.5, -spec.wheelbase / 2 + 0.3] : [spec.wheelbase / 2 + (k === 'pickup' ? 0.15 : 0), -spec.wheelbase / 2 + (k === 'pickup' ? 0.15 : 0)]
  const zset = new Set<number>()
  const NZ = LOD ? 44 : 16
  for (let i = 0; i <= NZ; i++) zset.add(rear + ((front - rear) * i) / NZ)
  const AR = Rw + 0.065
  for (const zw of archZ) for (let i = LOD ? -10 : -6; i <= (LOD ? 10 : 6); i++) zset.add(zw + (i / (LOD ? 10 : 6)) * AR * 0.999)
  for (const d of [0.02, 0.05, 0.09]) zset.add(rear + d).add(front - d)
  zset.add(rear + 0.12)
  zset.add(rear + 0.3)
  zset.add(front - 0.12)
  zset.add(front - 0.3)
  const zl = [...zset].filter((z) => z >= rear - 1e-6 && z <= front + 1e-6).sort((p, q) => p - q)
  const hwBase = W * 0.48
  const nLower = boxy ? 9 : 4.2
  const lowerSt: Station[] = []
  // softened side profile: no hard kinks where bonnet, wings and boot meet
  const topAt = (z: number) => {
    let sum = 0,
      w = 0
    for (let q = -4; q <= 4; q++) {
      const zz = Math.max(rear + 1e-4, Math.min(front - 1e-4, z + q * 0.05))
      const k = Math.exp(-(q * q) / 7)
      sum += (polyY(lower, zz)?.[1] ?? belt) * k
      w += k
    }
    return sum / w
  }
  /** nose and tail are curved in plan and in side view; every part mounted there follows the same surface */
  const bend = (x: number, y: number, z: number) => {
    const e = Math.abs(z) - (L / 2 - 0.6)
    if (e <= 0) return z
    const t = Math.min(1.25, e / 0.6)
    const s = Math.min(1.1, Math.abs(x) / (W * 0.48))
    const v = Math.max(-1.2, Math.min(1.2, (y - 0.5) / 0.4))
    return z - Math.sign(z) * t * t * ((boxy ? 0.09 : 0.21) * Math.pow(s, 2.5) + (boxy ? 0 : 0.055) * v * v)
  }
  const bendGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    const p = g.attributes.position as THREE.BufferAttribute
    for (let i = 0; i < p.count; i++) p.setZ(i, bend(p.getX(i), p.getY(i), p.getZ(i)))
    g.computeVertexNormals()
    return g
  }
  for (const z of zl) {
    const r = polyY(lower, z)
    if (!r) continue
    let yb = r[0],
      cut: number | undefined
    for (const zw of archZ) {
      const d = Math.abs(z - zw)
      if (d < AR) cut = Rw + Math.sqrt(AR * AR - d * d) * 0.97
    }
    const dEnd = Math.max(0, Math.abs(z - (front + rear) / 2) - ((front - rear) / 2 - 0.5)) / 0.5
    const sc = 0.9 + 0.1 * Math.sqrt(Math.max(0, 1 - dEnd * dEnd))
    const q = Math.max(0, 1 - (L / 2 - Math.abs(z)) / 0.14)
    const round = (boxy ? 0.05 : 0.075) * (1 - Math.sqrt(Math.max(0, 1 - q * q)))
    const yt = Math.max(topAt(z) - round, yb + 0.05)
    if (yb < 0.5) yb += round * 0.8
    lowerSt.push({ z, yb, yt, cut: cut === undefined ? undefined : Math.min(cut, yt - 0.03), hwb: hwBase * sc, hwt: hwBase * sc * (boxy ? 0.97 : 0.91) })
  }
  const bodyMesh = new THREE.Mesh(bendGeo(loft(lowerSt, nLower, () => 0, LOD ? 40 : 24)), paintMat)
  bodyMesh.castShadow = true
  if (cab.length) {
    // open the body under the windows, otherwise its top deck covers seats and dashboard
    const g = bodyMesh.geometry
    const p = g.attributes.position as THREE.BufferAttribute
    const src = Array.from(g.index!.array as ArrayLike<number>)
    const out: number[] = []
    const z0 = Math.max(cab[0][0] + 0.2, archZ[1] + AR + 0.03),
      z1 = Math.min(cab[3][0] - 0.12, archZ[0] - AR - 0.03)
    const inHole = (i: number) => p.getY(i) > belt - 0.09 && Math.abs(p.getX(i)) < W * 0.41 && p.getZ(i) > z0 && p.getZ(i) < z1
    for (let i = 0; i < src.length; i += 3) if (!(inHole(src[i]) && inHole(src[i + 1]) && inHole(src[i + 2]))) out.push(src[i], src[i + 1], src[i + 2])
    g.setIndex(out)
    g.clearGroups()
    g.addGroup(0, out.length, 0)
  }
  body.add(bodyMesh)
  /** half width of the body side at height y */
  const sideX = (y: number, z: number) => {
    let i = 0
    while (i < lowerSt.length - 2 && lowerSt[i + 1].z < z) i++
    const a = lowerSt[i],
      b = lowerSt[i + 1]
    const f = Math.max(0, Math.min(1, (z - a.z) / (b.z - a.z)))
    const yb = a.yb + (b.yb - a.yb) * f,
      yt = a.yt + (b.yt - a.yt) * f
    const v = Math.max(-0.995, Math.min(0.995, ((y - yb) / (yt - yb)) * 2 - 1))
    const h0 = a.hwb + (b.hwb - a.hwb) * f,
      h1 = a.hwt + (b.hwt - a.hwt) * f
    return (h0 + (h1 - h0) * ((v + 1) / 2)) * Math.pow(1 - Math.pow(Math.abs(v), nLower), 1 / nLower)
  }
  const surface = (nu: number, nv: number, at: (u: number, v: number) => [number, number, number], mat: THREE.Material, flip: boolean) => {
    const pos: number[] = [],
      uv: number[] = [],
      idx: number[] = []
    for (let i = 0; i <= nu; i++)
      for (let j = 0; j <= nv; j++) {
        pos.push(...at(i / nu, j / nv))
        uv.push(i / nu, j / nv)
      }
    for (let i = 0; i < nu; i++)
      for (let j = 0; j < nv; j++) {
        const a = i * (nv + 1) + j,
          b = a + nv + 1
        if (flip) idx.push(a, a + 1, b, b, a + 1, b + 1)
        else idx.push(a, b, a + 1, b, b + 1, a + 1)
      }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
    g.setIndex(idx)
    g.computeVertexNormals()
    const m = new THREE.Mesh(g, mat)
    body.add(m)
    return m
  }
  /** strip lying on the body side */
  const sideStrip = (sx: number, z0: number, z1: number, y0: number, y1: number, off: number, mat: THREE.Material) =>
    surface(Math.max(1, Math.ceil(Math.abs(z1 - z0) / 0.12)), Math.max(1, Math.ceil((y1 - y0) / 0.06)), (u, v) => {
      const z = z0 + (z1 - z0) * u,
        y = y0 + (y1 - y0) * v
      const x = sideX(y, z) + off
      return [sx * x, y, bend(x, y, z)]
    }, mat, sx > 0)
  /** rounded panel lying on the nose (dir 1) or tail (dir -1); heights may differ between both ends */
  const facePatch = (dir: number, xa: number, xb: number, ya: [number, number], yb: [number, number], off: number, mat: THREE.Material, round = 5) =>
    surface(12, 5, (u, v) => {
      const x = xa + (xb - xa) * u
      const lo = ya[0] + (yb[0] - ya[0]) * u,
        hi = ya[1] + (yb[1] - ya[1]) * u
      const h = Math.pow(Math.max(0, 1 - Math.pow(Math.abs(2 * u - 1), round)), 1 / round)
      const y = (lo + hi) / 2 + (v - 0.5) * (hi - lo) * h
      return [x, y, bend(x, y, dir * (L / 2)) + dir * off]
    }, mat, xb > xa === dir < 0)
  const noseTop = lowerSt[lowerSt.length - 1].yt,
    tailTop = lowerSt[0].yt
  if (cab.length) {
    const cabMesh = new THREE.Mesh(greenhouse(cab, belt, W, k === 'coupe', roofline), [paintMat, glassMat, trimMat])
    cabMesh.castShadow = true
    body.add(cabMesh)
  } else {
    // van / bus glazing bands
    const bandH = k === 'bus' ? 0.95 : 0.55
    const by = k === 'bus' ? H * 0.62 : H * 0.66
    const band = new THREE.Mesh(new THREE.BoxGeometry(W * 0.995, bandH, L * (k === 'bus' ? 0.84 : 0.55)), glassMat)
    band.position.set(0, by, k === 'bus' ? -0.2 : -0.45)
    body.add(band)
    if (k === 'bus') {
      const ws = new THREE.Mesh(new THREE.BoxGeometry(W * 0.9, bandH * 1.15, 0.05), glassMat)
      ws.position.set(0, by, front - 0.03)
      body.add(ws)
    } else {
      const wsv = new THREE.Mesh(new THREE.PlaneGeometry(W * 0.86, 0.9), glassMat)
      wsv.position.set(0, H * 0.74, front - 0.95)
      wsv.rotation.x = Math.atan2(-0.55, 0.62)
      body.add(wsv)
    }
  }
  // pickup bed liner
  if (k === 'pickup') {
    const bed = new THREE.Mesh(new THREE.BoxGeometry(W * 0.86, 0.06, L * 0.36), trimMat)
    bed.position.set(0, tailH - 0.02, rear + L * 0.19)
    body.add(bed)
  }

  // bumpers, grille, lights
  const classic = spec.id === 'sahin' || spec.id === 'murat'
  const isCar = !boxy && k !== 'pickup'
  const glossBlack = new THREE.MeshStandardMaterial({ color: '#07080a', roughness: 0.12, metalness: 0.4 })
  const headMat = headMatTpl.clone()
  const brakeMat = new THREE.MeshStandardMaterial({ color: '#7a0808', emissive: new THREE.Color('#ff1010'), emissiveIntensity: 0.25, roughness: 0.15 })
  const bumper = (dir: number) => {
    const g = new THREE.BoxGeometry(W * (classic ? 0.97 : ev ? 0.86 : 0.945), classic ? 0.13 : 0.24, 0.13, 18, 4, 1)
    const p = g.attributes.position as THREE.BufferAttribute
    const y0 = classic ? 0.42 : 0.4
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i) + y0,
        v = p.getY(i) / (classic ? 0.065 : 0.12)
      const z = dir * (L / 2) + p.getZ(i) - dir * 0.025 - (p.getZ(i) * dir > 0 ? dir * 0.022 * v * v : 0)
      p.setY(i, y)
      p.setZ(i, bend(p.getX(i), y, z))
    }
    g.computeVertexNormals()
    g.translate(0, -y0, -dir * (L / 2 - 0.04))
    const m = new THREE.Mesh(g, classic ? chromeMat : k === 'pickup' ? trimMat : paintMat)
    m.position.set(0, y0, dir * (L / 2 - 0.04))
    body.add(m)
    return m
  }
  const bumperF = bumper(1)
  const bumperR = bumper(-1)
  {
    const yL = noseTop - 0.035,
      wl = W * 0.425
    if (!ev) {
    // grille between the lamps, lower air intake
    facePatch(1, -W * 0.25, W * 0.25, [yL - 0.13, yL - 0.02], [yL - 0.13, yL - 0.02], 0.006, trimMat, 8)
    for (let i = 0; i < 4; i++) facePatch(1, -W * 0.24, W * 0.24, [yL - 0.118 + i * 0.026, yL - 0.112 + i * 0.026], [yL - 0.118 + i * 0.026, yL - 0.112 + i * 0.026], 0.014, chromeMat, 30)
    if (!classic) {
      facePatch(1, -W * 0.3, W * 0.3, [0.31, 0.4], [0.31, 0.4], 0.052, trimMat, 6)
      for (const sx of [-1, 1]) facePatch(1, sx * W * 0.33, sx * W * 0.42, [0.32, 0.42], [0.34, 0.42], 0.05, trimMat, 5)
      facePatch(-1, -W * 0.36, W * 0.36, [0.27, 0.34], [0.27, 0.34], 0.05, trimMat, 8)
    }
    } else {
      // no grille on an electric car: a closed nose, a low cooling slot and upright air curtains in the corners
      facePatch(1, -W * 0.36, W * 0.36, [0.3, 0.385], [0.3, 0.385], 0.052, glossBlack, 7)
      facePatch(-1, -W * 0.38, W * 0.38, [0.27, 0.4], [0.27, 0.4], 0.05, glossBlack, 8)
      for (const sx of [-1, 1]) facePatch(1, sx * W * 0.375, sx * W * 0.425, [0.34, 0.54], [0.36, 0.56], 0.03, glossBlack, 5)
    }
    const badge = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.02, 20).rotateX(Math.PI / 2), chromeMat)
    badge.position.set(0, yL - 0.07, front + 0.012)
    body.add(badge)
    for (const sx of [-1, 1]) {
      if (ev) {
        // parametric pixels: slim lamps of small squares, and a line of them across the tail
        facePatch(1, sx * W * 0.255, sx * W * 0.43, [yL - 0.12, yL - 0.02], [yL - 0.105, yL + 0.0], 0.008, glossBlack, 9)
        for (let r = 0; r < 2; r++)
          for (let q = 0; q < 6; q++) {
            const x0 = sx * W * (0.265 + q * 0.026),
              y0 = yL - 0.108 + r * 0.044 + q * 0.003
            facePatch(1, x0, x0 + sx * W * 0.019, [y0, y0 + 0.032], [y0, y0 + 0.032], 0.016, headMat, 30)
          }
        for (let q = 0; q < 4; q++) facePatch(1, sx * W * 0.388, sx * W * 0.41, [0.37 + q * 0.042, 0.4 + q * 0.042], [0.37 + q * 0.042, 0.4 + q * 0.042], 0.04, headMat, 30)
        const yT = tailTop - 0.05
        if (sx > 0) facePatch(-1, -W * 0.435, W * 0.435, [yT - 0.12, yT - 0.008], [yT - 0.12, yT - 0.008], 0.008, glossBlack, 40)
        for (let r = 0; r < 2; r++)
          for (let q = 0; q < 14; q++) {
            const x0 = sx * W * (0.008 + q * 0.0298),
              y0 = yT - 0.106 + r * 0.043
            facePatch(-1, x0, x0 + sx * W * 0.022, [y0, y0 + 0.032], [y0, y0 + 0.032], 0.016, brakeMat, 30)
          }
        sideStrip(sx, rear + 0.02, rear + 0.12, yT - 0.11, yT - 0.03, 0.006, brakeMat)
      } else {
      const a = sx * W * 0.265,
        b = sx * wl
      facePatch(1, a, b, [yL - 0.12, yL - 0.02], classic ? [yL - 0.12, yL - 0.02] : [yL - 0.115, yL + 0.012], 0.008, glossBlack, classic ? 12 : 5)
      if (classic) facePatch(1, sx * W * 0.28, sx * W * 0.415, [yL - 0.112, yL - 0.028], [yL - 0.112, yL - 0.028], 0.014, headMat, 12)
      else {
        // projector lenses and a daytime light strip under clear glass
        for (const f of [0.31, 0.365]) facePatch(1, sx * W * (f - 0.022), sx * W * (f + 0.022), [yL - 0.1, yL - 0.03], [yL - 0.1, yL - 0.03], 0.014, headMat, 2)
        facePatch(1, sx * W * 0.275, sx * W * 0.418, [yL - 0.03, yL - 0.022], [yL - 0.012, yL - 0.002], 0.016, headMat, 14)
      }
      sideStrip(sx, front - 0.02, front - (classic ? 0.1 : 0.24), yL - 0.1, yL - 0.02, 0.006, classic ? headMat : glossBlack)
      // tail lamps wrap round the corner
      const yT = tailTop - 0.05
      const inner = classic || k === 'pickup' ? 0.31 : 0.2
      facePatch(-1, sx * W * inner, sx * wl, k === 'pickup' ? [yT - 0.3, yT] : [yT - 0.12, yT - 0.01], k === 'pickup' ? [yT - 0.3, yT] : [yT - 0.15, yT], 0.008, brakeMat, 8)
      sideStrip(sx, rear + 0.02, rear + (classic ? 0.06 : 0.2), yT - (k === 'pickup' ? 0.28 : 0.13), yT - 0.02, 0.006, brakeMat)
      if (!classic) facePatch(-1, sx * W * (inner + 0.02), sx * W * 0.4, [yT - 0.072, yT - 0.06], [yT - 0.08, yT - 0.066], 0.014, glossBlack, 20)
      }
      // door mirrors
      const mg = new THREE.SphereGeometry(1, 12, 8).scale(0.085, 0.055, 0.045)
      const mirror = new THREE.Mesh(mg, paintMat)
      mirror.position.set(sx * (W / 2 + 0.02), belt + 0.07, cab.length ? cab[3][0] - 0.2 : front - 1.0)
      mirror.name = 'mirror'
      body.add(mirror)
    }
    if (!classic && !ev && k !== 'pickup') facePatch(-1, -W * 0.2, W * 0.2, [tailTop - 0.12, tailTop - 0.105], [tailTop - 0.12, tailTop - 0.105], 0.01, chromeMat, 20)
  }
  const pl = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.125), new THREE.MeshStandardMaterial({ map: plate(Math.floor(Math.random() * 10)), roughness: 0.5 }))
  pl.position.set(0, 0.45, rear - 0.052)
  pl.rotation.y = Math.PI
  body.add(pl)
  const plF = pl.clone()
  plF.position.set(0, 0.45, front + 0.052)
  plF.rotation.y = 0
  body.add(plF)

  const R = spec.wheelR
  const discMat = new THREE.MeshStandardMaterial({ color: '#7a7d82', metalness: 0.9, roughness: 0.4 })
  const zs = k === 'bus' ? [spec.wheelbase / 2 + 0.5, -spec.wheelbase / 2 + 0.3] : [spec.wheelbase / 2 + (k === 'pickup' ? 0.15 : 0), -spec.wheelbase / 2 + (k === 'pickup' ? 0.15 : 0)]
  // ---------- procedural detailing ----------
  {
    const add = (w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number, rx = 0) => {
      const m = new THREE.Mesh(bendGeo(new THREE.BoxGeometry(w, h, d, Math.ceil(w / 0.12), 1, 1).rotateX(rx).translate(x, y, z)), mat)
      body.add(m)
      return m
    }
    const darkGlass = new THREE.MeshStandardMaterial({ color: '#06080b', roughness: 0.25, metalness: 0.6 })
    const accent = new THREE.MeshStandardMaterial({ color: '#f4f4f2', roughness: 0.35 })
    const hw = W * 0.48
    const hasCab = cab.length > 0
    const cabA = hasCab ? cab[0][0] : rear + L * 0.2
    const cabB = hasCab ? cab[3][0] : front - L * 0.24
    for (const sx of [-1, 1]) {
      // rockers, door gaps, handles, fuel flap
      const zf = zs[0] - R - 0.12,
        zr = zs[1] + R + 0.12
      sideStrip(sx, zr, zf, 0.285, 0.36, 0.006, trimMat)
      if (hasCab) {
        const span = cabB - cabA
        const mid = cabA + span * (k === 'coupe' ? 0.44 : 0.5)
        const cuts = k === 'coupe' ? [mid - 0.35, cabB - 0.05] : k === 'pickup' ? [cabA + 0.1, mid, cabB] : [Math.max(zr - 0.1, cabA + 0.35), mid, cabB - 0.02]
        for (const z of cuts) sideStrip(sx, z - 0.005, z + 0.005, 0.37, belt - 0.045, 0.004, glossBlack)
        for (let i = 0; i < cuts.length - 1; i++) sideStrip(sx, cuts[i] + 0.08, cuts[i] + 0.24, belt - 0.16, belt - 0.133, 0.016, classic ? chromeMat : paintMat)
        if (classic) sideStrip(sx, rear + 0.35, front - 0.35, belt - 0.22, belt - 0.2, 0.008, chromeMat)
      }
      const tips = ev ? [] : k === 'coupe' ? [0.3, 0.36] : sx > 0 ? [0.3] : []
      for (const f of tips) {
        const ex = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.16, 14, 1, true).rotateX(Math.PI / 2), chromeMat)
        ex.position.set(sx * W * f, 0.27, rear + 0.03)
        body.add(ex)
      }
    }
    const fuel = sideStrip(1, rear + 0.62, rear + 0.78, belt - 0.2, belt - 0.06, 0.003, paintMat)
    fuel.castShadow = false
    // model specifics
    if (k === 'coupe') {
      // racing stripes on hood and deck, hood vent, ducktail spoiler, side scoops
      for (const sx of [-0.12, 0.12]) {
        const hs = Math.hypot(0.9, noseH - 0.12 - belt + 0.02)
        add(0.16, 0.008, hs, accent, sx, (belt - 0.02 + noseH - 0.12) / 2 + 0.006, front - 0.45, Math.atan2(belt - 0.02 - (noseH - 0.12), 0.9))
        add(0.16, 0.008, 0.55, accent, sx, belt + 0.006, 1.37)
        add(0.16, 0.008, 0.85, accent, sx, tailH + 0.006, rear + 0.5)
      }
      add(W * 0.78, 0.045, 0.2, paintMat, 0, tailH + 0.07, rear + 0.12, 0.12)
      add(W * 0.3, 0.02, 0.35, darkGlass, 0, belt + 0.01, 1.7)
      for (const sx of [-1, 1]) add(0.03, 0.12, 0.3, darkGlass, sx * (hw + 0.005), 0.62, 0.9)
    } else if (k === 'pickup') {
      // roll bar, bull bar, side steps, bed rails, hood scoop
      for (const sx of [-1, 1]) {
        add(0.05, 0.05, L * 0.34, chromeMat, sx * (W * 0.42), tailH + 0.06, rear + L * 0.19)
        add(0.14, 0.04, L * 0.3, trimMat, sx * (hw + 0.07), 0.32, 0.1)
        add(0.04, 0.5, 0.04, chromeMat, sx * 0.4, 0.62, front + 0.12)
      }
      add(W * 0.8, 0.05, 0.05, chromeMat, 0, 0.88, front + 0.12)
      add(W * 0.8, 0.05, 0.05, chromeMat, 0, 0.42, front + 0.12)
      add(W * 0.34, 0.05, 0.4, darkGlass, 0, belt + 0.07, front - 1.0)
      add(W * 0.9, 0.04, 0.05, chromeMat, 0, tailH + 0.02, rear + L * 0.38)
      const bar = new THREE.Mesh(new THREE.TorusGeometry(W * 0.42, 0.03, 6, 16, Math.PI), chromeMat)
      bar.position.set(0, tailH + 0.06, rear + L * 0.38)
      body.add(bar)
    } else if ((k === 'sedan' || k === 'taxi') && !ev) {
      add(W * 0.5, 0.012, 0.012, chromeMat, 0, tailH + 0.005, rear + 0.5)
      for (const sx of [-1, 1]) add(0.02, 0.03, 0.12, chromeMat, sx * (W * 0.46), belt + 0.01, front - 0.62)
    }
    if (isCar) {
      // shark-fin antenna
      add(0.04, 0.05, 0.14, trimMat, 0, H + 0.025, hasCab ? cab[2][0] - 0.2 : 0)
    }
    // plastic arch lips on the pickups
    if (k === 'pickup')
      for (const zz of zs)
        for (const sx of [-1, 1])
          surface(18, 1, (u, v) => {
            const a = Math.PI * u,
              r = R + 0.075 + v * 0.06
            const y = R + Math.sin(a) * r,
              z = zz + Math.cos(a) * r
            return [sx * (sideX(Math.max(y, 0.4), z) + 0.02 - v * 0.012), y, z]
          }, trimMat, sx < 0)
  }

  // ---- model-specific details so each car reads as its real counterpart ----
  {
    const std = (c: string, r = 0.5, m = 0.3) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m })
    const add3 = (w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number, rx = 0) => {
      const me = new THREE.Mesh(bendGeo(new THREE.BoxGeometry(w, h, d, Math.ceil(w / 0.12), 1, 1).rotateX(rx).translate(x, y, z)), m)
      body.add(me)
      return me
    }
    const blk = std('#0c0d0f', 0.5, 0.2)
    const chr = std('#d8dadd', 0.2, 0.9)
    const id = spec.id
    const fz = front + 0.005
    const stripeCol = std(id === 'camaro' ? '#101010' : '#f4f4f4', 0.4, 0.2)
    if (ev) {
      // ducktail lip, sills and rear diffuser fins in black, flush door handles
      add3(W * 0.76, 0.028, 0.26, paintMat, 0, tailH + 0.035, rear + 0.2, 0.2)
      add3(W * 0.7, 0.012, 0.06, blk, 0, tailH + 0.066, rear + 0.09, 0.2)
      for (const x of [-0.36, -0.12, 0.12, 0.36]) add3(0.02, 0.1, 0.2, blk, x, 0.29, rear + 0.1)
      for (const sx of [-1, 1]) {
        sideStrip(sx, -0.95, 0.95, 0.3, 0.42, 0.008, blk)
        sideStrip(sx, -0.95, 0.95, 0.42, 0.428, 0.012, chr)
      }
    } else if (id === 'm3') {
      for (const sx of [-1, 1]) facePatch(1, sx * 0.02, sx * 0.24, [noseTop - 0.2, noseTop - 0.04], [noseTop - 0.18, noseTop - 0.04], 0.02, blk, 5)
    } else if (id === 'gtr') {
      for (const sx of [-1, 1]) add3(0.2, 0.012, 0.5, blk, sx * 0.35, noseH + 0.01, front - 0.9)
      // rear wing
      add3(W * 0.9, 0.035, 0.34, blk, 0, tailH + 0.38, -front + 0.38)
      for (const sx of [-1, 1]) add3(0.04, 0.34, 0.1, blk, sx * W * 0.32, tailH + 0.2, -front + 0.38)
      const tl = new THREE.MeshBasicMaterial({ color: '#ff1a1a', toneMapped: false })
      for (const sx of [-1, 1]) for (const dx of [0.12, 0.3]) {
        const c = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.03, 14).rotateX(Math.PI / 2), tl)
        c.position.set(sx * (dx + 0.18), tailH - 0.1, -front - 0.005)
        body.add(c)
      }
    } else if (id === 'camaro' || id === 'mustang') {
      for (const sx of [-1, 1]) add3(0.16, 0.006, L * 0.62, stripeCol, sx * 0.13, Math.max(noseH, tailH) + 0.012, 0.0)
      add3(0.5, 0.012, 0.26, blk, 0, noseH + 0.012, front - 0.8)
    } else if (id === 'golf' || id === 'megane') {
      facePatch(1, -W * 0.26, W * 0.26, [noseTop - 0.17, noseTop - 0.162], [noseTop - 0.17, noseTop - 0.162], 0.016, std(id === 'golf' ? '#d01818' : '#f0c000', 0.4, 0.2), 20)
      add3(W * 0.62, 0.03, 0.2, paintMat, 0, H - 0.03, cab[1][0] - 0.06)
    } else if (id === 'hilux' || id === 'ranger') {
      add3(W * 0.88, 0.07, 0.1, blk, 0, 0.36, fz + 0.03)
      for (const sx of [-1, 1]) add3(0.06, 0.55, 0.06, blk, sx * W * 0.32, 0.65, fz + 0.03)
    }
  }

  // ---- customisation: spoiler and neon ----
  if (cust?.spoiler) {
    const sm = new THREE.MeshStandardMaterial({ color: '#0e0f11', roughness: 0.4, metalness: 0.3 })
    const wing = cust.spoiler === 2
    const h = tailH + (wing ? 0.34 : 0.05)
    const sp = new THREE.Mesh(new THREE.BoxGeometry(W * 0.86, 0.035, wing ? 0.3 : 0.18), sm)
    sp.position.set(0, h, -L / 2 + 0.2)
    body.add(sp)
    if (wing) for (const sx of [-1, 1]) {
      const st = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.3, 0.08), sm)
      st.position.set(sx * W * 0.3, tailH + 0.18, -L / 2 + 0.2)
      body.add(st)
    }
  }
  if (cust?.neon) {
    const nm = new THREE.Mesh(new THREE.PlaneGeometry(W * 1.5, L * 1.25).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: neonTexture(), color: cust.neon, transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, fog: false }))
    nm.position.y = 0.06
    nm.renderOrder = 2
    group.add(nm)
  }

  // decals & roof gear
  let bar: CarModel['bar']
  if (k === 'taxi') {
    const roof = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.17, 0.24), spec.id === 'marti' ? decal('MARTI TAG', 1, 0.3, '#ffffff', '#0a8f82', 900) : decal('TAKSİ', 1, 0.3, '#ffe27a', '#111', 800))
    roof.position.set(0, H + 0.1, cab.length ? (cab[1][0] + cab[2][0]) / 2 : 0)
    body.add(roof)
    const lamp = new THREE.PointLight('#ffd36b', 0, 4)
    roof.add(lamp)
  }
  if (k === 'police') {
    const blue = new THREE.MeshBasicMaterial({ color: '#0a1a66', toneMapped: false })
    const red = new THREE.MeshBasicMaterial({ color: '#5a0a0a', toneMapped: false })
    const cz = cab.length ? (cab[1][0] + cab[2][0]) / 2 : 0
    const b1 = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.11, 0.26), blue)
    b1.position.set(-0.34, H + 0.07, cz)
    const b2 = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.11, 0.26), red)
    b2.position.set(0.34, H + 0.07, cz)
    body.add(b1, b2)
    bar = { red, blue }
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(W * 0.965, 0.2, L * 0.7), new THREE.MeshStandardMaterial({ color: '#0e2f8f', roughness: 0.4, metalness: 0.4 }))
    stripe.position.set(0, 0.58, -0.05)
    body.add(stripe)
    for (const sx of [-1, 1]) {
      const t = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.23), decal('POLİS', 1.5, 0.23, null, '#ffffff', 900))
      t.position.set(sx * (W * 0.48 + 0.01), 0.58, -0.05)
      t.rotation.y = sx * Math.PI * 0.5
      body.add(t)
    }
  }
  if (k === 'bus') {
    for (const sx of [-1, 1]) {
      const t = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 0.55), decal('ELAZIĞ BELEDİYESİ', 4.2, 0.55, null, '#0b4aa2', 800))
      t.position.set(sx * (W / 2 + 0.01), 0.82, 0.3)
      t.rotation.y = sx * Math.PI * 0.5
      body.add(t)
    }
    const dest = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.28), decal('MERKEZ - HARPUT', 1.6, 0.28, '#111', '#ffb000', 800))
    dest.position.set(0, H - 0.4, front + 0.02)
    body.add(dest)
  }
  if (k === 'van' && spec.id === 'minibus') {
    for (const sx of [-1, 1]) {
      const t = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 0.32), decal('ELAZIĞ - ÜNİVERSİTE', 2.2, 0.32, null, '#1b3a8a', 800))
      t.position.set(sx * (W / 2 + 0.01), 0.7, -0.2)
      t.rotation.y = sx * Math.PI * 0.5
      body.add(t)
    }
  }

  // wheels
  const pivots: THREE.Group[] = [],
    spinners: THREE.Object3D[] = []
  const wb = spec.wheelbase
  const fz = rear + L * 0.5 + wb / 2 + (k === 'bus' ? 0.4 : 0) - L * 0.0
  const frontZ = wb / 2 + (L / 2 - wb / 2) * 0.0 - 0.0
  void fz
  void frontZ
  const segs0 = LOD ? 32 : 14
  const lathe = (p: number[][]) => new THREE.LatheGeometry(p.map(([r, y]) => new THREE.Vector2(r * R, y)), segs0).rotateZ(Math.PI / 2)
  const tw = k === 'bus' ? 0.14 : k === 'coupe' ? 0.12 : k === 'pickup' ? 0.125 : 0.105
  const tireGeo = lathe([[0.68, -tw * 0.86], [0.8, -tw], [0.93, -tw * 0.95], [0.985, -tw * 0.76], [1, -tw * 0.45], [1, tw * 0.45], [0.985, tw * 0.76], [0.93, tw * 0.95], [0.8, tw], [0.68, tw * 0.86]])
  const rimGeo = lathe([[0.6, -tw * 0.7], [0.68, -tw * 0.86], [0.7, -tw * 0.9], [0.7, tw * 0.9], [0.68, tw * 0.86], [0.61, tw * 0.6], [0.6, -tw * 0.7]])
  const linerGeo = new THREE.CylinderGeometry(R + 0.058, R + 0.058, 0.26, 16, 1, true, 0, Math.PI).rotateZ(Math.PI / 2).rotateX(-Math.PI / 2)
  const linerMat = new THREE.MeshStandardMaterial({ color: '#0b0b0d', roughness: 1, side: THREE.DoubleSide })
  const archGeo = new THREE.CircleGeometry(R + 0.058, 20)
  const x = W * 0.48 - tw - 0.012
  for (const z of zs)
    for (const sx of [-1, 1]) {
      const pivot = new THREE.Group()
      pivot.position.set(sx * x, R, z)
      const spin = new THREE.Group()
      const tire = new THREE.Mesh(tireGeo, tireMat)
      tire.castShadow = true
      const rim = new THREE.Mesh(rimGeo, rimMat)
      spin.add(tire, rim)
      const dish = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.61, R * 0.61, 0.02, segs0).rotateZ(Math.PI / 2), linerMat)
      dish.position.x = -sx * tw * 0.25
      spin.add(dish)
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.44, R * 0.44, 0.03, segs0).rotateZ(Math.PI / 2), discMat)
      disc.position.x = -sx * 0.01
      spin.add(disc)
      const nSp = k === 'coupe' ? 10 : k === 'bus' ? 8 : classic ? 12 : 5
      const wS = ev ? 0.42 : nSp > 6 ? 0.1 : 0.2 // the electric car has broad aero blades
      for (let s = 0; s < nSp; s++) {
        const g = new THREE.BoxGeometry(0.03, R * wS, R * 0.58, 1, 1, 2)
        const p = g.attributes.position as THREE.BufferAttribute
        for (let i = 0; i < p.count; i++) {
          const o = p.getZ(i) / (R * 0.58) + 0.5
          p.setY(i, p.getY(i) * (1.25 - 0.5 * o))
          p.setX(i, p.getX(i) + sx * (tw * 0.62 - 0.03 * Math.sin(o * Math.PI)))
        }
        g.computeVertexNormals()
        g.translate(0, 0, R * 0.34).rotateX((s / nSp) * Math.PI * 2)
        spin.add(new THREE.Mesh(g, rimMat))
      }
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.13, R * 0.15, 0.04, 16).rotateZ(-sx * Math.PI / 2), rimMat)
      hub.position.x = sx * tw * 0.62
      spin.add(hub)
      mergeStatic(spin, new Set())
      pivot.add(spin)
      const cal = new THREE.Mesh(new THREE.BoxGeometry(0.05, R * 0.3, R * 0.24), new THREE.MeshStandardMaterial({ color: k === 'coupe' ? '#d11a1a' : '#555a60', roughness: 0.4 }))
      cal.position.set(sx * 0.005, R * 0.3, R * 0.2)
      pivot.add(cal)
      body.add(pivot)
      group.add(new THREE.Group()) // keep group structure simple
      if (z > 0) pivots.push(pivot)
      spinners.push(spin)
      const liner = new THREE.Mesh(linerGeo, linerMat)
      liner.position.set(sx * (W * 0.48 - 0.27), R, z)
      body.add(liner)
      const arch = new THREE.Mesh(archGeo, linerMat)
      arch.position.set(sx * (W * 0.48 - 0.36), R, z)
      arch.rotation.y = sx * Math.PI * 0.5
      body.add(arch)
    }
  // ---------- interior ----------
  const seats = seatDefs(k, L, W)
  const drv = seats[0]
  const floorY = drv.y - 0.16
  const cabin = new THREE.Group()
  cabin.name = 'interior'
  const box = (w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number, rx = 0) => {
    const me = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m)
    me.position.set(x, y, z)
    me.rotation.x = rx
    cabin.add(me)
    return me
  }
  const zBack = k === 'bus' ? -L / 2 + 0.5 : hasCabZ(cab) ? cab[0][0] + 0.25 : -L / 2 + 0.4
  const dashBackZ = drv.z + 0.63
  const dashFrontZ = cab.length ? Math.max(dashBackZ + 0.1, cab[3][0] - 0.3) : Math.max(dashBackZ + 0.34, front - 0.55)
  const dashTop = Math.max(drv.y + 0.31, belt + 0.03)
  const cabinW = W * 0.72
  // floor / carpet
  box(cabinW, 0.04, dashFrontZ - zBack, cabinMats.carpet, 0, floorY, (dashFrontZ + zBack) / 2)
  // dashboard with a hooded cluster and a dark top pad
  box(cabinW, 0.5, dashFrontZ - dashBackZ, cabinMats.dash, 0, dashTop - 0.25, (dashFrontZ + dashBackZ) / 2)
  box(cabinW, 0.04, dashFrontZ - dashBackZ - 0.04, cabinMats.dashTop, 0, dashTop + 0.01, (dashFrontZ + dashBackZ) / 2)
  box(0.34, 0.07, 0.16, cabinMats.dashTop, drv.x, dashTop + 0.06, dashBackZ + 0.1)
  if (theme) {
    const acc = new THREE.MeshStandardMaterial({ color: theme.accent, roughness: 0.35, metalness: 0.6 })
    box(cabinW * 0.86, 0.014, 0.012, acc, 0, dashTop - 0.2, dashBackZ - 0.008)
    box(0.012, 0.1, 0.012, acc, 0.0, dashTop - 0.09, dashBackZ - 0.008)
  }
  if (ev) {
    // two joined 12 inch displays
    box(0.66, 0.17, 0.014, cabinMats.dashTop, 0.08, dashTop + 0.1, dashBackZ + 0.03, -0.1)
    box(0.3, 0.14, 0.004, new THREE.MeshBasicMaterial({ color: '#16384f', toneMapped: false }), -0.08, dashTop + 0.1, dashBackZ + 0.02, -0.1)
  }
  // centre stack: screen-less radio + vents, console between the seats
  box(0.2, 0.12, 0.04, cabinMats.dashTop, 0, dashTop - 0.12, dashBackZ - 0.005)
  for (const vx of [-0.3, 0.3, 0.0]) box(0.12, 0.04, 0.03, cabinMats.dashTop, vx, dashTop - 0.03, dashBackZ - 0.005)
  if (seats.length > 1 && k !== 'bus') {
    box(0.2, 0.2, 0.55, cabinMats.dash, 0, floorY + 0.12, drv.z + 0.1)
    const lever = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.14, 6), cabinMats.dashTop)
    lever.position.set(0, floorY + 0.31, drv.z + 0.2)
    cabin.add(lever)
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), cabinMats.wheel)
    knob.position.set(0, floorY + 0.39, drv.z + 0.2)
    cabin.add(knob)
  }
  // door cards and window sills
  const zA = hasCabZ(cab) ? cab[0][0] + 0.42 : zBack
  const zB = hasCabZ(cab) ? cab[3][0] - 0.34 : front - 0.7
  for (const sx of [-1, 1]) {
    box(0.04, dashTop - floorY + 0.02, zB - zA, cabinMats.door, sx * (W * 0.375), (dashTop + floorY) / 2, (zA + zB) / 2)
    box(0.07, 0.04, zB - zA, cabinMats.dashTop, sx * (W * 0.365), dashTop + 0.02, (zA + zB) / 2)
  }
  // headliner under the roof
  const zr0 = hasCabZ(cab) ? cab[1][0] : zBack,
    zr1 = hasCabZ(cab) ? cab[2][0] : front - 0.9
  box(W * (cab.length ? 0.5 : 0.62), 0.02, zr1 - zr0 - 0.1, cabinMats.liner, 0, (k === 'bus' ? H - 0.12 : H - 0.055), (zr0 + zr1) / 2)
  if (hasCabZ(cab)) box(0.2, 0.06, 0.04, cabinMats.dashTop, 0.05, H - 0.14, cab[2][0] - 0.1)
  // seats
  seats.forEach((sd, i) => {
    const m = i % 2 && k !== 'bus' ? cabinMats.seatB : cabinMats.seat
    const sw = k === 'bus' ? 0.4 : 0.46
    box(sw, 0.13, 0.5, m, sd.x, sd.y - 0.09, sd.z)
    const back = i > 1 && k !== 'bus' && k !== 'van' // rear bench stays below the sloping window
    box(sw, back ? 0.46 : 0.6, 0.1, m, sd.x, sd.y + (back ? 0.2 : 0.28), sd.z - (back ? 0.2 : 0.26), -0.1)
    if (k !== 'bus' && !back) box(0.22, 0.15, 0.08, m, sd.x, sd.y + 0.66, sd.z - 0.3, -0.1)
  })
  // steering wheel (rotates with steering), gauge cluster with live needles
  const wheelZ = drv.z + 0.52
  const wheelY = drv.y + 0.3
  const wheelRoot = new THREE.Group()
  wheelRoot.position.set(drv.x, wheelY, wheelZ)
  wheelRoot.rotation.x = k === 'bus' || k === 'van' ? 0.55 : 0.95
  const wheelSpin = new THREE.Group()
  const sporty = SPORTY.has(spec.id)
  const wr = (k === 'bus' ? 0.25 : k === 'van' || k === 'pickup' ? 0.205 : 0.185) * (sporty ? 0.93 : classic ? 1.08 : 1)
  wheelSpin.add(new THREE.Mesh(new THREE.TorusGeometry(wr, sporty ? 0.03 : classic ? 0.016 : 0.022, 8, 28), cabinMats.wheel))
  if (theme) {
    const mark = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.05, 0.03), new THREE.MeshBasicMaterial({ color: theme.accent, toneMapped: false }))
    mark.position.set(0, wr, 0)
    wheelSpin.add(mark)
  }
  for (const rz of [0, Math.PI / 2 + 0.0]) {
    const sp = new THREE.Mesh(new THREE.BoxGeometry(wr * 1.9, 0.028, 0.02), cabinMats.wheel)
    sp.rotation.z = rz
    if (rz === 0) sp.position.y = -wr * 0.1
    wheelSpin.add(sp)
  }
  wheelSpin.add(new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.06, 0.05, 12).rotateX(Math.PI / 2), cabinMats.wheel))
  wheelRoot.add(wheelSpin)
  cabin.add(wheelRoot)
  // ---- driver's arms and hands on the wheel (visible in cockpit view only) ----
  const arms = new THREE.Group()
  arms.name = 'arms'
  arms.visible = false
  const sleeveM = new THREE.MeshStandardMaterial({ color: '#2f3f5c', roughness: 0.85 })
  const skinM = new THREE.MeshStandardMaterial({ color: '#d9a47b', roughness: 0.7 })
  const hands: THREE.Object3D[] = []
  const segs: { m: THREE.Mesh; a: THREE.Vector3; b: THREE.Vector3 }[] = []
  const shoulderY = drv.y + 0.33
  const mkSeg = (r0: number, r1: number, mat: THREE.Material) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, 1, 10).translate(0, 0.5, 0), mat)
    arms.add(m)
    return m
  }
  const armSide: { sh: THREE.Vector3; hand: THREE.Object3D; up: THREE.Mesh; fore: THREE.Mesh; wrist: THREE.Mesh; sx: number }[] = []
  for (const sx of [-1, 1]) {
    const hand = new THREE.Group()
    hand.position.set(sx * wr * 0.98, wr * 0.08, 0)
    const palm = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.045, 0.1), skinM)
    palm.position.set(0, 0, 0)
    const fingers = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.09, 8).rotateZ(Math.PI / 2), skinM)
    fingers.position.set(0, 0.012, 0.045)
    const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.012, 0.045, 3, 6), skinM)
    thumb.position.set(-sx * 0.04, 0.03, -0.01)
    thumb.rotation.z = sx * 0.6
    hand.add(palm, fingers, thumb)
    wheelSpin.add(hand)
    hands.push(hand)
    armSide.push({ sh: new THREE.Vector3(drv.x + sx * 0.21, shoulderY, drv.z - 0.2), hand, up: mkSeg(0.05, 0.043, sleeveM), fore: mkSeg(0.043, 0.034, sleeveM), wrist: mkSeg(0.034, 0.03, skinM), sx })
  }
  cabin.add(arms)
  const tA = new THREE.Vector3(),
    tB = new THREE.Vector3(),
    tC = new THREE.Vector3(),
    tD = new THREE.Vector3(),
    yAxis = new THREE.Vector3(0, 1, 0)
  const aim = (m: THREE.Mesh, a: THREE.Vector3, b: THREE.Vector3) => {
    tD.subVectors(b, a)
    const len = tD.length()
    m.position.copy(a)
    m.quaternion.setFromUnitVectors(yAxis, tD.normalize())
    m.scale.set(1, len, 1)
  }
  const updateArms = () => {
    if (!arms.visible) return
    cabin.updateMatrixWorld(true)
    for (const s of armSide) {
      s.hand.getWorldPosition(tA)
      cabin.worldToLocal(tA)
      // elbow hangs outward/down between shoulder and hand
      tB.copy(s.sh).add(tA).multiplyScalar(0.5)
      tB.x += s.sx * 0.08
      tB.y -= 0.09
      tC.copy(tA)
      tC.y -= 0.0
      aim(s.up, s.sh, tB)
      const wristP = tD.copy(tA).sub(tB).multiplyScalar(0.85).add(tB).clone()
      aim(s.fore, tB, wristP)
      aim(s.wrist, wristP, tA)
    }
  }
  const gauge = new THREE.Group()
  gauge.position.set(drv.x, dashTop - 0.07, dashBackZ + 0.004)
  gauge.rotation.y = Math.PI
  gauge.rotation.x = -0.25
  const face = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.15), new THREE.MeshBasicMaterial({ map: dialTexture(), toneMapped: false }))
  gauge.add(face)
  const mkNeedle = (cx: number) => {
    const g = new THREE.Group()
    g.position.set(cx, 0, 0.002)
    const nd = new THREE.Mesh(new THREE.BoxGeometry(0.005, 0.05, 0.002), cabinMats.needle)
    nd.position.y = 0.022
    g.add(nd)
    gauge.add(g)
    return g
  }
  const needleRpm = mkNeedle(-0.075),
    needleSpeed = mkNeedle(0.075)
  cabin.add(gauge)
  body.add(cabin)
  const eye = new THREE.Vector3(drv.x, Math.min(H - 0.18, drv.y + 0.69), drv.z - 0.1)

  // keep body above ground by ground clearance (wheels define the contact)
  body.position.y = 0

  const headLights: THREE.SpotLight[] = []
  if (withLights) {
    for (const sx of [-1, 1]) {
      const sl = new THREE.SpotLight('#fff0cf', 90, 85, 0.5, 0.55, 1.6)
      sl.position.set(sx * (W / 2 - 0.3), noseH + 0.55, front - 0.1) // raised: a grazing beam would leave the road black
      sl.target.position.set(sx * 0.5, 0.2, front + 20)
      body.add(sl, sl.target)
      headLights.push(sl)
    }
  }
  mergeStatic(body, new Set<THREE.Object3D>([bodyMesh, bumperF, bumperR]))
  mergeStatic(cabin, new Set())
  const dmg = makeDamageFx(body, paintMat, cab, front, rear, W, H, belt, L, k, bumperF, bumperR)
  return { group, body, pivots, spinners, brakeMat, headMat, paintMat, bar, headLights, dmg, cockpit: { wheel: wheelSpin, needleSpeed, needleRpm, eye, arms, updateArms } }
}

/** One cheap opaque version of a car for instancing: painted panels, glass and everything else as three geometries. */
export function buildCarProxy(spec: CarSpec): { paint: THREE.BufferGeometry; glass: THREE.BufferGeometry; rest: THREE.BufferGeometry } {
  LOD = 0
  const m = buildCarModel(spec, '#ffffff')
  LOD = 1
  const inner = m.group.getObjectByName('interior')
  inner?.parent?.remove(inner)
  m.group.updateMatrixWorld(true)
  const lists: Record<'paint' | 'glass' | 'rest', THREE.BufferGeometry[]> = { paint: [], glass: [], rest: [] }
  m.group.traverse((o) => {
    const me = o as THREE.Mesh
    if (!me.isMesh || !me.visible) return
    const src = me.geometry
    const mats = Array.isArray(me.material) ? me.material : [me.material]
    const groups = Array.isArray(me.material) ? src.groups : [{ start: 0, count: src.index ? src.index.count : src.attributes.position.count, materialIndex: 0 }]
    for (const gr of groups) {
      const mat = mats[gr.materialIndex ?? 0] as THREE.MeshStandardMaterial
      const kind = mat === m.paintMat ? 'paint' : mat === glassBase ? 'glass' : 'rest'
      if (kind === 'rest' && mat.transparent) continue
      const pos = new Float32Array(gr.count * 3),
        nor = new Float32Array(gr.count * 3),
        col = new Float32Array(gr.count * 3)
      const c = mat.map ? new THREE.Color('#c9c9c4') : (mat.color ?? new THREE.Color('#222')).clone()
      if ((mat.metalness ?? 0) > 0.8) c.multiplyScalar(0.42) // bare metal reflects its dark surroundings
      for (let i = 0; i < gr.count; i++) {
        const v = src.index ? src.index.getX(gr.start + i) : gr.start + i
        for (let a = 0; a < 3; a++) {
          pos[i * 3 + a] = src.attributes.position.array[v * 3 + a]
          nor[i * 3 + a] = src.attributes.normal.array[v * 3 + a]
        }
        col.set([c.r, c.g, c.b], i * 3)
      }
      const g = new THREE.BufferGeometry()
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
      g.setAttribute('normal', new THREE.BufferAttribute(nor, 3))
      if (kind === 'rest') g.setAttribute('color', new THREE.BufferAttribute(col, 3))
      lists[kind].push(g.applyMatrix4(me.matrixWorld))
    }
  })
  return { paint: mergeGeometries(lists.paint)!, glass: mergeGeometries(lists.glass)!, rest: mergeGeometries(lists.rest)! }
}
