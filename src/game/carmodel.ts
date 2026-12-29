import { grilleMat, headlight, HEADS, taillight, type GrilleKind } from './carfaces'
import { carGloss } from '../graphics/carMaterials'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { mulberry } from './data'
import { makeCanvas } from './util'
import { seatDefs } from './humans'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { buildShell, shapeOf } from './carshell'
import { bodyPart } from './body'
import { bodyMaterial } from '../graphics/bodyMaterials'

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
const letters = new Map<string, THREE.MeshStandardMaterial>()
/** chrome letters */
function lettering(text: string) {
  let m = letters.get(text)
  if (!m) {
    const d = decal(text, 1, 0.17, null, '#ffffff', 800)
    m = new THREE.MeshStandardMaterial({ map: d.map, transparent: true, alphaTest: 0.12, color: '#dfe3e8', metalness: 0.9, roughness: 0.18 })
    letters.set(text, m)
  }
  return m
}
export function paint(color: string): THREE.MeshPhysicalMaterial {
  let m = paintCache.get(color)
  if (!m) {
    m = carGloss(new THREE.MeshPhysicalMaterial({ color, metalness: 0.42, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.025 }), 'paint')
    m.userData.ov = 'car'
    paintCache.set(color, m)
  }
  return m
}
const glassBase = carGloss(new THREE.MeshPhysicalMaterial({ color: '#0a0f14', metalness: 0.3, roughness: 0.03, clearcoat: 1, clearcoatRoughness: 0.02, transparent: true, opacity: 0.6, depthWrite: false }), 'glass')
const tireMat = new THREE.MeshStandardMaterial({ color: '#17171a', roughness: 0.9 })
const rimBase = carGloss(new THREE.MeshStandardMaterial({ color: '#d3d6da', metalness: 0.92, roughness: 0.2 }), 'metal')
/** the inside of a two-tone alloy wheel; its face is turned bright */
const rimDark = carGloss(new THREE.MeshStandardMaterial({ color: '#2a2d32', metalness: 0.8, roughness: 0.3 }), 'metal')
const pianoMat = carGloss(new THREE.MeshPhysicalMaterial({ color: '#060709', roughness: 0.2, metalness: 0.2, clearcoat: 1, clearcoatRoughness: 0.03 }), 'glass')
/** daytime running light and the thin line of the tail lamps: lit whenever the car is on the road */
const drlMat = new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: new THREE.Color('#eaf3ff'), emissiveIntensity: 2.4, roughness: 0.2 })
const tailLed = new THREE.MeshStandardMaterial({ color: '#ff2a2a', emissive: new THREE.Color('#ff1212'), emissiveIntensity: 1.7, roughness: 0.2 })
drlMat.userData.noOv = tailLed.userData.noOv = true
const trimMat = new THREE.MeshStandardMaterial({ color: '#1a1c20', roughness: 0.6, metalness: 0.2 })
/** flat mirror glass: takes the sky and street from the environment */
const mirrorMat = new THREE.MeshStandardMaterial({ color: '#dfe7ec', metalness: 1, roughness: 0.06, envMapIntensity: 2.6 })
mirrorMat.userData.noOv = true
let armMats: { sleeve: THREE.MeshStandardMaterial; skin: THREE.MeshStandardMaterial } | null = null
const chromeMat = carGloss(new THREE.MeshStandardMaterial({ color: '#e2e5e9', metalness: 1, roughness: 0.08 }), 'metal')
const headMatTpl = new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: new THREE.Color('#fff3dc'), emissiveIntensity: 0.25, roughness: 0.06, metalness: 0.1 })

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
  /** seats, dials, brakes and trim are drawn only on cars near enough for them to be seen */
  setDetail(on: boolean): void
  /** the parts it hides */
  fine: THREE.Object3D[]
  /** damage effects for this body or for a copy of it; `of` finds the copy of a part */
  damage(body: THREE.Group, paintMat: THREE.Material, of: <T extends THREE.Object3D>(o: T) => T): DamageFx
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

/** low-detail switch used while building instanced parked cars */
let LOD = 1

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

const screens: Record<string, THREE.CanvasTexture> = {}
/** centre display: navigation, clock and media; old cars get a radio with a green segment display */
function screenTexture(radio: boolean): THREE.CanvasTexture {
  const key = radio ? 'r' : 's'
  if (screens[key]) return screens[key]
  const [cv, c] = makeCanvas(512, radio ? 136 : 300)
  const h = cv.height
  c.fillStyle = radio ? '#0c0f0c' : '#0d141b'
  c.fillRect(0, 0, 512, h)
  if (radio) {
    c.fillStyle = '#5dff8a'
    c.font = '700 74px "Courier New", monospace'
    c.textBaseline = 'middle'
    c.fillText('FM 92.3', 70, h / 2)
  } else {
    c.strokeStyle = '#33495c'
    c.lineWidth = 9
    for (const [a, b, d, e] of [[170, 0, 260, 300], [330, 0, 300, 300], [120, 90, 512, 60], [120, 220, 512, 250]]) {
      c.beginPath()
      c.moveTo(a, b)
      c.lineTo(d, e)
      c.stroke()
    }
    c.strokeStyle = '#3ea2ff'
    c.lineWidth = 11
    c.beginPath()
    c.moveTo(302, 300)
    c.lineTo(310, 235)
    c.lineTo(322, 78)
    c.lineTo(500, 61)
    c.stroke()
    c.fillStyle = '#ffffff'
    c.beginPath()
    c.moveTo(308, 205)
    c.lineTo(324, 246)
    c.lineTo(308, 236)
    c.lineTo(292, 246)
    c.fill()
    c.fillStyle = 'rgba(8,12,16,0.92)'
    c.fillRect(0, 0, 124, h)
    c.fillStyle = '#e9f0f6'
    c.font = '700 30px Arial'
    c.fillText('23:23', 22, 48)
    for (const [i, col] of ['#3ea2ff', '#41c97a', '#f0a53a', '#d0454f'].entries()) {
      c.fillStyle = col
      c.beginPath()
      c.roundRect(38, 72 + i * 55, 44, 40, 10)
      c.fill()
    }
  }
  const t = new THREE.CanvasTexture(cv)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 4
  return (screens[key] = t)
}

const cabinMats = {
  dash: new THREE.MeshStandardMaterial({ color: '#25282d', roughness: 0.78 }),
  dashTop: new THREE.MeshStandardMaterial({ color: '#17191c', roughness: 0.9 }),
  seat: new THREE.MeshStandardMaterial({ color: '#3b3d45', roughness: 0.95 }),
  seatB: new THREE.MeshStandardMaterial({ color: '#8a7a62', roughness: 0.95 }),
  liner: new THREE.MeshStandardMaterial({ color: '#b9b5aa', roughness: 0.95 }),
  carpet: new THREE.MeshStandardMaterial({ color: '#1a1b1e', roughness: 0.95 }),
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
    if (!mats.includes(paintMat)) return
    if (m.geometry.userData.shared) m.geometry = m.geometry.clone() // dents belong to this car alone
    m.geometry.userData = {}
    panels.push(m)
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

/** one untouched model per type; cars in traffic are copies that share its shapes and own only what changes on them */
const moulds = new Map<string, CarModel>()
export function buildCarModel(spec: CarSpec, color?: string, withLights = false, cust?: CarLook): CarModel {
  if (withLights || cust || !LOD) return buildFull(spec, color, withLights, cust)
  let mould = moulds.get(spec.id)
  if (!mould) {
    moulds.set(spec.id, (mould = buildFull(spec, '#ffffff')))
    mould.group.traverse((o) => {
      const m = o as THREE.Mesh
      if (!m.isMesh) return
      m.geometry.userData.shared = true
      // panels never move within the car
      m.updateMatrix()
      m.matrixAutoUpdate = false
    })
  }
  return castFrom(mould, paint(color ?? spec.color))
}

function castFrom(m: CarModel, paintMat: THREE.MeshPhysicalMaterial): CarModel {
  const group = m.group.clone(true)
  const from: THREE.Object3D[] = [],
    to: THREE.Object3D[] = []
  m.group.traverse((o) => void from.push(o))
  group.traverse((o) => void to.push(o))
  const twin = new Map(from.map((o, i) => [o, to[i]]))
  const of = <T extends THREE.Object3D>(o: T) => twin.get(o) as T
  const headMat = m.headMat.clone(),
    brakeMat = m.brakeMat.clone(),
    bar = m.bar && { red: m.bar.red.clone(), blue: m.bar.blue.clone() }
  const swap = new Map<THREE.Material, THREE.Material>([[m.headMat, headMat], [m.brakeMat, brakeMat], [m.paintMat, paintMat]])
  if (m.bar && bar) swap.set(m.bar.red, bar.red).set(m.bar.blue, bar.blue)
  for (const o of to) {
    const me = o as THREE.Mesh
    if (!me.isMesh) continue
    me.material = Array.isArray(me.material) ? me.material.map((q) => swap.get(q) ?? q) : (swap.get(me.material) ?? me.material)
  }
  const body = of(m.body),
    c = m.cockpit
  return {
    group,
    body,
    pivots: m.pivots.map(of),
    spinners: m.spinners.map(of),
    brakeMat,
    headMat,
    paintMat,
    bar,
    headLights: [],
    dmg: lazyDamage(() => m.damage(body, paintMat, of)),
    damage: m.damage,
    fine: m.fine.map(of),
    setDetail: detailSwitch(m.fine.map(of)),
    cockpit: { wheel: of(c.wheel), needleSpeed: of(c.needleSpeed), needleRpm: of(c.needleRpm), eye: c.eye.clone(), arms: of(c.arms), updateArms: () => undefined },
  }
}

/** most cars are never hit: the copies needed for dents and cracked glass are made at the first crash */
function lazyDamage(make: () => DamageFx): DamageFx {
  let fx: DamageFx | null = null
  const f = () => (fx ??= make())
  return {
    dent: (x, z, i) => f().dent(x, z, i),
    crack: (x, z, i) => f().crack(x, z, i),
    detach: (x, z) => f().detach(x, z),
    repair: () => fx?.repair(),
    get dirty() {
      return !!fx?.dirty
    },
    set dirty(v) {
      if (fx) fx.dirty = v
    },
  }
}

function detailSwitch(fine: THREE.Object3D[]) {
  let hidden: THREE.Object3D[] | null = null
  return (on: boolean) => {
    if (on === !hidden) return
    if (hidden) {
      for (const o of hidden) o.visible = true
      hidden = null
    } else {
      hidden = fine.filter((o) => o.visible) // a part lost in a crash stays lost
      for (const o of hidden) o.visible = false
    }
  }
}

function buildFull(spec: CarSpec, color?: string, withLights = false, cust?: CarLook): CarModel {
  const glassMat = cust?.tint ? (() => { const m = carGloss(new THREE.MeshPhysicalMaterial({ color: '#04070a', metalness: 0.3, roughness: 0.03, clearcoat: 1, clearcoatRoughness: 0.02, transparent: true, depthWrite: false }), 'glass'); m.opacity = cust.tint === 1 ? 0.88 : 0.97; m.color.set('#04070a'); return m })() : glassBase
  const rimMat = cust?.rim ? carGloss(new THREE.MeshStandardMaterial({ color: cust.rim, metalness: 0.9, roughness: 0.2 }), 'metal') : rimBase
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
  const shape = shapeOf(spec.id, k, L, H)
  const belt = shape.belt
  const front = L / 2,
    rear = -L / 2
  const cab: [number, number][] = [
    [shape.zRB, belt],
    [shape.zRT, H],
    [shape.zFT, H],
    [shape.zFB, belt],
  ]
  const archZ = k === 'bus' ? [spec.wheelbase / 2 + 0.5, -spec.wheelbase / 2 + 0.3] : [spec.wheelbase / 2 + (k === 'pickup' ? 0.15 : 0), -spec.wheelbase / 2 + (k === 'pickup' ? 0.15 : 0)]
  const shell = buildShell(L, W, H, spec.wheelR, archZ, shape, !!LOD, boxy)
  const { sideX, onTop, bend } = shell
  const noseH = shell.shoulderAt(front - 0.25),
    tailH = shell.shoulderAt(rear + 0.35)
  const bendGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    const p = g.attributes.position as THREE.BufferAttribute
    for (let i = 0; i < p.count; i++) p.setZ(i, bend(p.getX(i), p.getY(i), p.getZ(i)))
    g.computeVertexNormals()
    return g
  }
  const bodyMesh = new THREE.Mesh(shell.outer, [paintMat, glassMat, boxy || k === 'pickup' ? trimMat : pianoMat])
  bodyMesh.castShadow = true
  body.add(bodyMesh)
  const surface = (nu: number, nv: number, at: (u: number, v: number) => [number, number, number], mat: THREE.Material, flip: boolean, across: (u: number) => number = (u) => u) => {
    const pos: number[] = [],
      uv: number[] = [],
      idx: number[] = []
    for (let i = 0; i <= nu; i++)
      for (let j = 0; j <= nv; j++) {
        pos.push(...at(i / nu, j / nv))
        uv.push(across(i / nu), j / nv)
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
    surface(18, 6, (t, v) => {
      // samples crowd towards the ends, where the outline turns
      const u = 0.5 - 0.5 * Math.cos(Math.PI * t)
      const flat = round >= 12
      const lo = ya[0] + (yb[0] - ya[0]) * u,
        hi = ya[1] + (yb[1] - ya[1]) * u
      const h = flat ? 1 : Math.pow(Math.max(0, 1 - Math.pow(Math.abs(2 * u - 1), round)), 1 / round)
      const y = (lo + hi) / 2 + (v - 0.5) * (hi - lo) * h
      // never wider than the body is at this height
      const x0 = xa + (xb - xa) * u
      const x = Math.sign(x0) * Math.min(Math.abs(x0), sideX(y, dir * (L / 2 - 0.03)) - 0.006)
      return [x, y, bend(x, y, dir * (L / 2)) + dir * off]
    }, mat, xb > xa === dir < 0, (t) => 0.5 - 0.5 * Math.cos(Math.PI * t))
  /** strip lying on bonnet, roof or boot */
  const topStrip = (xa: number, xb: number, za: number, zb: number, off: number, mat: THREE.Material, zShift = 0) =>
    surface(Math.max(2, Math.ceil(Math.abs(zb - za) / 0.08)), Math.max(1, Math.ceil(Math.abs(xb - xa) / 0.12)), (u, v) => {
      const x = xa + (xb - xa) * v
      const p = onTop(x, za + (zb - za) * u + zShift * v)
      return [p[0], p[1] + off, p[2]]
    }, mat, xb > xa !== zb > za)
  const noseTop = shell.shoulderAt(front - 0.05),
    tailTop = shell.shoulderAt(rear + 0.05)
  // pickup bed: floor, walls and tailgate seen from above
  if (shape.bed) {
    const [b0, b1] = shape.bed
    const fl = 0.74,
      bw = W * 0.41,
      top = tailH + 0.005
    const wall = (w: number, h: number, d: number, x: number, y: number, z: number) => {
      // follows the rounded tail, or it would poke through the tailgate
      const m = new THREE.Mesh(bendGeo(new THREE.BoxGeometry(w, h, d, w > 0.5 ? 14 : 1, 1, d > 0.5 ? 14 : 1).translate(x, y, z)), trimMat)
      m.receiveShadow = true
      body.add(m)
    }
    wall(bw * 2, 0.04, b1 - b0, 0, fl, (b0 + b1) / 2)
    for (let i = 0; i < 9; i++) wall(0.05, 0.02, b1 - b0 - 0.05, -bw + 0.16 + (i * (bw * 2 - 0.32)) / 8, fl + 0.028, (b0 + b1) / 2)
    for (const sx of [-1, 1]) wall(0.07, top - fl, b1 - b0, sx * bw, (top + fl) / 2, (b0 + b1) / 2)
    wall(bw * 2, top - fl, 0.05, 0, (top + fl) / 2, b0)
    wall(bw * 2, top - fl, 0.05, 0, (top + fl) / 2, b1)
    for (const sx of [-1, 1]) wall(0.24, 0.24, 0.62, sx * (bw - 0.12), fl + 0.12, archZ[1])
  }
  // underside
  {
    const m = new THREE.Mesh(new THREE.BoxGeometry(W * 0.62, 0.05, L * 0.9), trimMat)
    m.position.set(0, shape.ground + 0.07, 0)
    body.add(m)
  }

  // bumpers, grille, lights
  const classic = spec.id === 'sahin' || spec.id === 'murat'
  const isCar = !boxy && k !== 'pickup'
  const glossBlack = pianoMat
  const headMat = headMatTpl.clone()
  const brakeMat = new THREE.MeshStandardMaterial({ color: '#7a0808', emissive: new THREE.Color('#ff1010'), emissiveIntensity: 0.25, roughness: 0.08 })
  const lampId = HEADS[spec.id] ? spec.id : boxy ? 'van' : 'egea'
  if (classic) {
    const h = headlight(spec.id)
    headMat.map = h.map
    headMat.emissiveMap = h.glow
    headMat.userData.flat = '#c9d0d6'
  }
  if (!classic && !ev) {
    const h = headlight(lampId),
      t = taillight(boxy || k === 'pickup' ? 'tall' : lampId)
    headMat.map = h.map
    headMat.emissiveMap = h.glow
    headMat.userData.flat = '#aab4be'
    if (spec.id !== 'mustang') {
      brakeMat.color.set('#ffffff')
      brakeMat.map = t.map
      brakeMat.emissiveMap = t.glow
      brakeMat.userData.flat = '#7a0808'
    }
  }
  const lipY = classic ? 0.47 : shape.ground + 0.075,
    lipH = classic ? 0.12 : k === 'pickup' ? 0.16 : 0.09
  const bumper = (dir: number) => {
    const g = new THREE.BoxGeometry(W * (classic ? 0.97 : 0.9), lipH, 0.13, 20, 4, 1)
    const p = g.attributes.position as THREE.BufferAttribute
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i) + lipY,
        v = p.getY(i) / (lipH / 2)
      const out = p.getZ(i) * dir > 0
      const z = dir * (L / 2) + p.getZ(i) - dir * (classic ? 0.01 : 0.052) - (out ? dir * 0.022 * v * v : 0)
      p.setY(i, y)
      p.setZ(i, bend(p.getX(i), y, z))
    }
    g.computeVertexNormals()
    g.translate(0, -lipY, -dir * (L / 2 - 0.04))
    const m = new THREE.Mesh(g, classic ? chromeMat : trimMat)
    m.position.set(0, lipY, dir * (L / 2 - 0.04))
    body.add(m)
    return m
  }
  const bumperF = bumper(1)
  const bumperR = bumper(-1)
  {
    const id = spec.id
    const yL = k === 'bus' ? 0.78 : noseTop - 0.02,
      wl = W * 0.44
    // face of each make: [grille half width, bottom, top], [intake half width, bottom, top], [lamp inner edge, height, slant]
    const g0 = shape.ground
    type Face = { g?: [number, number, number]; i?: [number, number, number]; l: [number, number, number]; bars: number; chrome?: boolean }
    const faces: Record<string, Face> = {
      corolla: { g: [0.26, yL - 0.075, yL - 0.045], i: [0.37, g0 + 0.09, yL - 0.2], l: [0.24, 0.085, 0.035], bars: 7 },
      passat: { g: [0.27, yL - 0.12, yL - 0.015], i: [0.36, g0 + 0.1, g0 + 0.24], l: [0.255, 0.105, 0.015], bars: 4, chrome: true },
      golf: { g: [0.27, yL - 0.085, yL - 0.02], i: [0.38, g0 + 0.09, g0 + 0.27], l: [0.265, 0.1, 0.015], bars: 6 },
      megane: { g: [0.2, yL - 0.1, yL - 0.04], i: [0.37, g0 + 0.08, g0 + 0.28], l: [0.25, 0.1, 0.02], bars: 6 },
      m3: { i: [0.4, g0 + 0.09, g0 + 0.28], l: [0.23, 0.095, 0.015], bars: 6 },
      gtr: { g: [0.2, g0 + 0.16, yL - 0.05], i: [0.38, g0 + 0.07, g0 + 0.15], l: [0.27, 0.12, 0.05], bars: 7 },
      mustang: { g: [0.3, yL - 0.2, yL - 0.03], i: [0.3, g0 + 0.09, g0 + 0.2], l: [0.32, 0.095, 0.02], bars: 6 },
      camaro: { g: [0.42, yL - 0.1, yL - 0.02], i: [0.38, g0 + 0.09, g0 + 0.3], l: [0.31, 0.075, 0.0], bars: 8 },
      sahin: { g: [0.27, yL - 0.13, yL - 0.02], l: [0.28, 0.115, 0], bars: 7, chrome: true },
      murat: { g: [0.25, yL - 0.13, yL - 0.02], l: [0.26, 0.115, 0], bars: 5, chrome: true },
      hilux: { g: [0.27, yL - 0.36, yL - 0.04], i: [0.36, g0 + 0.17, g0 + 0.25], l: [0.285, 0.13, 0.02], bars: 8 },
      ranger: { g: [0.29, yL - 0.32, yL - 0.02], i: [0.34, g0 + 0.17, g0 + 0.25], l: [0.3, 0.17, 0], bars: 3 },
      clio: { g: [0.2, yL - 0.11, yL - 0.03], i: [0.36, g0 + 0.09, g0 + 0.25], l: [0.25, 0.115, 0.03], bars: 5 },
    }
    const f: Face = faces[id] ?? (boxy ? { g: [0.26, yL - 0.2, yL - 0.02], i: [0.36, g0 + 0.12, g0 + 0.26], l: [0.29, 0.2, 0.04], bars: 5 } : { g: [0.26, yL - 0.115, yL - 0.02], i: [0.35, g0 + 0.09, g0 + 0.25], l: [0.255, 0.1, 0.02], bars: 6, chrome: true })
    const grille = (hw: number, y0: number, y1: number, bars: number) => {
      const kind: GrilleKind = SPORTY.has(id) || id === 'corolla' ? 'mesh' : f.chrome ? 'chrome' : k === 'pickup' ? 'bold' : 'slats'
      facePatch(1, -W * hw - 0.012, W * hw + 0.012, [y0 - 0.01, y1 + 0.01], [y0 - 0.01, y1 + 0.01], 0.003, glossBlack, 7)
      facePatch(1, -W * hw, W * hw, [y0, y1], [y0, y1], 0.006, grilleMat(bars === 4 && kind === 'chrome' ? 'mesh' : kind, (2 * W * hw) / (y1 - y0)), 7)
      if (f.chrome) for (const y of [y0, y1 - 0.007]) facePatch(1, -W * hw * 0.98, W * hw * 0.98, [y, y + 0.007], [y, y + 0.007], 0.012, chromeMat, 60)
    }
    if (!ev) {
      if (f.g) grille(...f.g, f.bars)
      if (f.i) {
        grille(...f.i, 4)
        const [, i0, i1] = f.i
        for (const sx of [-1, 1]) facePatch(1, sx * W * (f.i[0] + 0.02), sx * W * 0.455, [i0 + 0.01, i1 - 0.02], [i0 + 0.03, i1], 0.004, glossBlack, 5)
      }
      if (id === 'm3') for (const sx of [-1, 1]) {
        facePatch(1, sx * W * 0.012, sx * W * 0.135, [yL - 0.29, yL - 0.02], [yL - 0.27, yL - 0.03], 0.006, chromeMat, 5)
        facePatch(1, sx * W * 0.02, sx * W * 0.127, [yL - 0.28, yL - 0.03], [yL - 0.26, yL - 0.04], 0.012, glossBlack, 5)
        for (let q = 1; q < 6; q++) facePatch(1, sx * W * 0.022, sx * W * 0.125, [yL - 0.28 + q * 0.041, yL - 0.272 + q * 0.041], [yL - 0.28 + q * 0.041, yL - 0.272 + q * 0.041], 0.018, trimMat, 40)
      }
      if (!classic) facePatch(-1, -W * 0.36, W * 0.36, [g0 + 0.05, g0 + 0.15], [g0 + 0.05, g0 + 0.15], 0.006, glossBlack, 8)
    } else {
      // no grille on an electric car: a closed nose, a low cooling slot and upright air curtains in the corners
      facePatch(1, -W * 0.36, W * 0.36, [0.25, 0.35], [0.25, 0.35], 0.006, glossBlack, 7)
      facePatch(-1, -W * 0.38, W * 0.38, [0.22, 0.36], [0.22, 0.36], 0.006, glossBlack, 8)
      for (const sx of [-1, 1]) facePatch(1, sx * W * 0.385, sx * W * 0.435, [0.3, 0.5], [0.32, 0.52], 0.006, glossBlack, 5)
    }
    const by = id === 'm3' ? yL + 0.012 : f.g && !ev ? (f.g[1] + f.g[2]) / 2 : yL - 0.05
    const badge = new THREE.Mesh(new THREE.SphereGeometry(1, 18, 10).scale(k === 'pickup' ? 0.085 : 0.052, k === 'pickup' ? 0.05 : 0.04, 0.016), chromeMat)
    badge.position.set(0, by, bend(0, by, front) + 0.014)
    body.add(badge)
    const badgeR = badge.clone()
    badgeR.position.set(0, tailTop - 0.09, bend(0, tailTop - 0.09, rear) - 0.01)
    if (k !== 'bus') body.add(badgeR)
    // the name on the boot lid
    const label = spec.name.split(' ').slice(1).join(' ').toUpperCase()
    if (LOD && label && k !== 'bus' && k !== 'taxi' && k !== 'police') {
      const w = Math.min(0.34, 0.036 * label.length + 0.04)
      facePatch(-1, -W * 0.2 + 0.02, -W * 0.2 - w + 0.02, [tailTop - 0.2, tailTop - 0.2 + w * 0.17], [tailTop - 0.2, tailTop - 0.2 + w * 0.17], 0.008, lettering(label), 60)
    }
    for (const sx of [-1, 1]) {
      if (ev) {
        // parametric pixels: slim lamps of small squares, and a line of them across the tail
        facePatch(1, sx * W * 0.255, sx * W * 0.445, [yL - 0.12, yL - 0.02], [yL - 0.105, yL + 0.0], 0.005, glossBlack, 9)
        for (let r = 0; r < 2; r++)
          for (let q = 0; q < 6; q++) {
            const x0 = sx * W * (0.265 + q * 0.028),
              y0 = yL - 0.108 + r * 0.044 + q * 0.003
            facePatch(1, x0, x0 + sx * W * 0.02, [y0, y0 + 0.032], [y0, y0 + 0.032], 0.011, headMat, 30)
          }
        for (let q = 0; q < 4; q++) facePatch(1, sx * W * 0.398, sx * W * 0.42, [0.33 + q * 0.042, 0.36 + q * 0.042], [0.33 + q * 0.042, 0.36 + q * 0.042], 0.011, headMat, 30)
        const yT = tailTop - 0.03
        if (sx > 0) facePatch(-1, -W * 0.45, W * 0.45, [yT - 0.12, yT - 0.008], [yT - 0.12, yT - 0.008], 0.005, glossBlack, 40)
        for (let r = 0; r < 2; r++)
          for (let q = 0; q < 14; q++) {
            const x0 = sx * W * (0.008 + q * 0.0308),
              y0 = yT - 0.106 + r * 0.043
            facePatch(-1, x0, x0 + sx * W * 0.023, [y0, y0 + 0.032], [y0, y0 + 0.032], 0.011, brakeMat, 30)
          }
        sideStrip(sx, rear + 0.02, rear + 0.12, yT - 0.11, yT - 0.03, 0.005, brakeMat)
      } else {
        const [li, lh0, sl] = f.l
        const lh = classic || k === 'pickup' ? lh0 : lh0 * 1.18
        const wl = W * (classic ? 0.44 : boxy ? 0.47 : 0.482)
        const a = W * li,
          lo = yL - 0.012 - lh,
          hi = yL - 0.012
        // housing, two projector lenses with bright rims, and the daytime light along the lower edge
        facePatch(1, sx * a, sx * wl, [lo, hi - sl], [lo + sl * 0.6, hi + sl * 0.3], 0.004, glossBlack, classic ? 14 : 5)
        if (classic) {
          facePatch(1, sx * (a + 0.012), sx * (wl - 0.03), [lo + 0.012, hi - 0.012], [lo + 0.012, hi - 0.012], 0.01, headMat, 12)
          sideStrip(sx, front - 0.03, front - 0.11, lo + 0.01, hi - 0.01, 0.005, new THREE.MeshStandardMaterial({ color: '#d9791b', roughness: 0.25 }))
        } else {
          // the painted lamp under its clear cover, and the daytime light that is always on
          facePatch(1, sx * (a + 0.006), sx * (wl - 0.006), [lo + 0.005, hi - sl - 0.005], [lo + sl * 0.6 + 0.005, hi + sl * 0.3 - 0.005], 0.0075, headMat, 5)
          const dy = id === 'golf' || id === 'megane' || id === 'clio' ? hi - sl * 0.4 - 0.017 : lo + 0.008
          if (id !== 'mustang' && id !== 'm3' && id !== 'camaro') facePatch(1, sx * (a + 0.03), sx * (wl - 0.03), [dy, dy + 0.009], [dy + sl * 0.6, dy + 0.009 + sl * 0.6], 0.011, drlMat, 20)
        }
        // tail lamps wrap round the corner
        const yT = k === 'bus' ? 1.15 : tailTop - 0.03
        const inner = k === 'pickup' || boxy ? 0.395 : classic ? 0.36 : id === 'mustang' ? 0.24 : 0.22
        const tall = k === 'pickup' ? 0.32 : boxy ? 0.36 : classic ? 0.13 : 0.125
        const wt = isCar && !classic ? W * 0.49 : wl // right round to the corner of the body
        facePatch(-1, sx * W * (inner - 0.008), sx * (wt + 0.012), [yT - tall - 0.008, yT + 0.004], [yT - tall - 0.02, yT + 0.008], 0.003, glossBlack, 9)
        if (id === 'mustang') for (let q = 0; q < 3; q++) facePatch(-1, sx * W * (0.25 + q * 0.065), sx * W * (0.295 + q * 0.065), [yT - tall, yT - 0.008], [yT - tall, yT - 0.008], 0.008, brakeMat, 8)
        else {
          facePatch(-1, sx * W * inner, sx * wt, [yT - tall, yT], [yT - tall, yT], 0.007, brakeMat, 8)
          if (classic) facePatch(-1, sx * W * (inner + 0.015), sx * W * (inner + 0.09), [yT - tall * 0.6, yT - tall * 0.38], [yT - tall * 0.6, yT - tall * 0.38], 0.011, new THREE.MeshStandardMaterial({ color: '#e6e2dc', roughness: 0.2 }), 6)
        }
        if (isCar && !classic && id !== 'mustang') {
          facePatch(-1, sx * W * (inner + 0.01), sx * (wt - 0.02), [yT - 0.02, yT - 0.01], [yT - 0.02, yT - 0.01], 0.012, tailLed, 30)
        }
        if (classic || !isCar) sideStrip(sx, rear + 0.03, rear + (classic ? 0.07 : 0.16), yT - tall * 0.95, yT - 0.015, 0.005, brakeMat)
      }
      // door mirrors: painted shell, black foot, a real mirror face
      const mz = cab[3][0] - (boxy ? 0.05 : 0.3),
        my = belt + (k === 'bus' ? 0.75 : boxy ? 0.2 : 0.1),
        mx = sideX(my, mz) + (boxy ? 0.17 : 0.13)
      const big = boxy || k === 'pickup'
      const mirror = new THREE.Mesh(new RoundedBoxGeometry(big ? 0.2 : 0.2, big ? 0.24 : 0.13, 0.1, 3, 0.045), big ? trimMat : paintMat)
      mirror.position.set(sx * mx, my, mz)
      mirror.name = 'mirror'
      const face = new THREE.Mesh(new THREE.PlaneGeometry(0.125, big ? 0.17 : 0.078), mirrorMat)
      // tipped up a little, so the driver sees the horizon behind instead of the ground
      face.position.set(0, 0, big ? -0.062 : -0.056)
      face.rotation.set(0.12, Math.PI, 0)
      const foot = new THREE.Mesh(new THREE.BoxGeometry(boxy ? 0.2 : 0.14, 0.03, 0.05), trimMat)
      foot.position.set(-sx * 0.12, -0.05, 0.01)
      foot.rotation.z = sx * 0.25
      mirror.add(face, foot)
      body.add(mirror)
    }
    if (boxy) {
      // rear window of the box, or the bus's engine grille
      facePatch(-1, -W * 0.37, W * 0.37, [belt + 0.1, H - 0.32], [belt + 0.1, H - 0.32], 0.006, glossBlack, 14)
      if (k === 'van') facePatch(-1, -0.006, 0.006, [0.45, H - 0.15], [0.45, H - 0.15], 0.01, glossBlack, 60)
    }
  }
  const plateMat = new THREE.MeshStandardMaterial({ map: plate(Math.floor(Math.random() * 10)), roughness: 0.5 })
  const yP = k === 'pickup' ? 0.62 : classic ? 0.33 : boxy ? 0.5 : 0.41
  const yB = classic ? 0.545 : yP + 0.03
  facePatch(-1, 0.26, -0.26, [yB, yB + 0.115], [yB, yB + 0.115], 0.016, plateMat, 60)
  facePatch(1, -0.26, 0.26, [yP - 0.02, yP + 0.095], [yP - 0.02, yP + 0.095], classic ? 0.05 : 0.02, plateMat, 60)

  const R = spec.wheelR
  const discMat = new THREE.MeshStandardMaterial({ color: '#7a7d82', metalness: 0.9, roughness: 0.4 })
  const zs = archZ
  // ---------- panel gaps, handles, sills, and what sets each model apart ----------
  {
    const add = (w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number, rx = 0) => {
      const m = new THREE.Mesh(bendGeo(new THREE.BoxGeometry(w, h, d, Math.ceil(w / 0.12), 1, 1).rotateX(rx).translate(x, y, z)), mat)
      body.add(m)
      return m
    }
    const { zRB, zRT, zFT, zFB, ground: g0, pillars } = shape
    const id = spec.id
    const gap = glossBlack
    for (const sx of [-1, 1]) {
      const zf = zs[0] - R - 0.1,
        zr = zs[1] + R + 0.1
      sideStrip(sx, zr, zf, g0 + 0.012, g0 + (classic ? 0.05 : 0.11), 0.006, trimMat)
      // front door starts behind the wheel arch, the rest follows the pillars
      const doorF = Math.min(zFB - 0.12, zf - 0.02)
      const cuts = k === 'bus' ? [front - 1.0, front - 2.1, 0.9, -0.3] : [doorF, ...pillars.slice(0, k === 'van' ? 2 : 1), k === 'pickup' ? zRT + 0.1 : k === 'coupe' ? pillars[0] - 0.02 : Math.max(zr - 0.14, shape.sideRear + 0.1)]
      const yb = k === 'bus' ? g0 + 0.05 : g0 + 0.12
      for (const z of new Set(cuts)) sideStrip(sx, z - 0.004, z + 0.004, z < zr ? R * 2 + 0.05 : yb, belt - 0.005, 0.0025, gap)
      if (k !== 'bus') {
        for (let i = 0; i < cuts.length - 1; i++) {
          if (cuts[i] - cuts[i + 1] < 0.5) continue
          const zh = cuts[i + 1] + 0.1
          sideStrip(sx, zh - 0.015, zh + 0.175, belt - 0.145, belt - 0.085, 0.002, gap)
          sideStrip(sx, zh, zh + 0.16, belt - 0.125, belt - 0.1, 0.022, classic ? chromeMat : paintMat)
        }
        sideStrip(sx, cuts[cuts.length - 1], doorF, yb - 0.004, yb + 0.003, 0.0025, gap)
      }
      if (classic) sideStrip(sx, rear + 0.3, front - 0.3, 0.52, 0.545, 0.01, trimMat)
      // bright line under the side windows; black on the sports cars
      if (isCar) sideStrip(sx, shape.sideRear - 0.02, zFB - 0.03, belt - 0.004, belt + 0.009, 0.006, k === 'coupe' ? gap : chromeMat)
      if (SPORTY.has(id)) {
        sideStrip(sx, zr + 0.02, zf - 0.02, g0 + 0.0, g0 + 0.045, 0.028, gap)
        for (const q of [0.09, 0.2]) add(0.014, 0.075, 0.15, gap, sx * W * q, g0 + 0.075, rear + 0.075)
      }
      // bonnet gap
      if (!boxy) topStrip(sx * W * 0.405, sx * W * 0.41, zFB + 0.06, front - 0.17, 0.002, gap)
      // wipers
      if (LOD) topStrip(sx * 0.02 + 0.06, sx * 0.02 + 0.075, zFB - 0.012, zFB - 0.02, 0.012, trimMat)
      const tips = ev || boxy ? [] : k === 'coupe' ? [0.3, 0.36] : sx > 0 ? [0.31] : []
      for (const f of tips) {
        const ex = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.16, 14, 1, true).rotateX(Math.PI / 2), chromeMat)
        ex.position.set(sx * W * f, g0 + 0.075, bend(sx * W * f, g0 + 0.075, rear) + 0.05)
        body.add(ex)
      }
    }
    if (!boxy) {
      topStrip(-W * 0.4, W * 0.4, front - 0.17, front - 0.176, 0.002, gap)
      if (!shape.bed && k !== 'hatch') topStrip(-W * 0.4, W * 0.4, zRB - 0.05, zRB - 0.056, 0.002, gap)
      // wiper arms lie along the foot of the windscreen
      if (LOD) for (const x0 of [-0.05, 0.52]) surface(8, 1, (u, v) => {
        const p = onTop(x0 - 0.5 * u, zFB - 0.03 - 0.05 * Math.sin(u * 1.4) - v * 0.014)
        return [p[0], p[1] + 0.014, p[2] + 0.006]
      }, trimMat, true)
    }
    sideStrip(1, zs[1] - 0.09, zs[1] + 0.07, belt - 0.2, belt - 0.06, 0.0015, gap).castShadow = false
    sideStrip(1, zs[1] - 0.084, zs[1] + 0.064, belt - 0.194, belt - 0.066, 0.003, paintMat).castShadow = false
    const white = new THREE.MeshStandardMaterial({ color: id === 'camaro' ? '#101010' : '#f0f0ee', roughness: 0.35 })
    if (id === 'mustang' || id === 'camaro')
      for (const sx of [-1, 1]) {
        const [a, b] = sx > 0 ? [0.05, 0.24] : [-0.24, -0.05]
        topStrip(a, b, zFB + 0.09, front - 0.05, 0.003, white)
        topStrip(a, b, zRT + 0.02, zFT - 0.02, 0.003, white)
        topStrip(a, b, rear + 0.05, zRB - 0.06, 0.003, white)
      }
    if (k === 'coupe' && id !== 'gtr') {
      add(W * 0.8, 0.022, 0.16, id === 'm3' ? glossBlack : paintMat, 0, tailH + 0.075, rear + 0.13, 0.16)
      for (const sx of [-1, 1]) topStrip(sx * W * 0.14, sx * W * 0.24, zFB + 0.5, zFB + 0.72, 0.003, glossBlack)
    }
    if (id === 'gtr') {
      add(W * 0.84, 0.026, 0.26, pianoMat, 0, tailH + 0.23, rear + 0.3)
      for (const sx of [-1, 1]) {
        add(0.03, 0.2, 0.12, pianoMat, sx * W * 0.32, tailH + 0.13, rear + 0.32)
        topStrip(sx * W * 0.13, sx * W * 0.25, zFB + 0.35, zFB + 0.55, 0.003, glossBlack)
      }
    }
    if (k === 'hatch') {
      add(W * 0.66, 0.03, 0.2, paintMat, 0, H - 0.055, zRT - 0.06, -0.1)
      if (id !== 'clio') facePatch(1, -W * 0.27, W * 0.27, [noseTop - 0.118, noseTop - 0.112], [noseTop - 0.118, noseTop - 0.112], 0.014, new THREE.MeshStandardMaterial({ color: id === 'golf' ? '#d01818' : '#f0c000', roughness: 0.4 }), 40)
    }
    if (ev) {
      add(W * 0.76, 0.024, 0.24, paintMat, 0, tailH + 0.075, rear + 0.17, 0.2)
      for (const x of [-0.36, -0.12, 0.12, 0.36]) add(0.02, 0.09, 0.16, trimMat, x, 0.25, rear + 0.1)
      for (const sx of [-1, 1]) sideStrip(sx, -0.95, 0.95, 0.31, 0.318, 0.01, chromeMat)
    }
    if (k === 'pickup') {
      // sports bar behind the cab, side steps, arch lips
      const tube = (a: [number, number, number], b: [number, number, number], r = 0.032) => {
        const A = new THREE.Vector3(...a),
          B = new THREE.Vector3(...b)
        const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, A.distanceTo(B), 10), trimMat)
        m.position.copy(A).add(B).multiplyScalar(0.5)
        m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.sub(A).normalize())
        m.castShadow = true
        body.add(m)
      }
      const zb = zRB - 0.2,
        yT = H - 0.2
      for (const sx of [-1, 1]) {
        tube([sx * W * 0.4, tailH, zb - 0.02], [sx * W * 0.33, yT, zb + 0.04])
        tube([sx * W * 0.4, tailH, zb - 0.62], [sx * W * 0.34, yT - 0.08, zb + 0.02])
        tube([sx * W * 0.5, g0 + 0.02, zs[1] + R + 0.2], [sx * W * 0.5, g0 + 0.02, zs[0] - R - 0.2], 0.045)
      }
      tube([-W * 0.335, yT, zb + 0.04], [W * 0.335, yT, zb + 0.04])
      for (const zz of zs)
        for (const sx of [-1, 1])
          surface(20, 1, (u, v) => {
            const a = Math.PI * u,
              r = R + 0.05 + v * 0.075
            const y = R + Math.sin(a) * r,
              z = zz + Math.cos(a) * r
            return [sx * (sideX(Math.max(y, g0), zz) + 0.022 - v * 0.02), y, z]
          }, trimMat, sx < 0)
    }
    if (isCar) {
      const p = onTop(0, zRT + 0.14)
      add(0.022, 0.045, 0.12, classic ? trimMat : paintMat, 0, p[1] + 0.012, p[2], 0.25)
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
    const blueM = new THREE.MeshStandardMaterial({ color: '#0e2f8f', roughness: 0.4, metalness: 0.3 })
    for (const sx of [-1, 1]) sideStrip(sx, rear + 0.3, front - 0.35, 0.5, 0.68, 0.0045, blueM)
    for (const sx of [-1, 1]) {
      const t = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.23), decal('POLİS', 1.5, 0.23, null, '#ffffff', 900))
      t.position.set(sx * (sideX(0.59, 0) + 0.012), 0.59, -0.05)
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
  // low tyres on big wheels for modern cars, tall ones for the old Tofaş and the working vehicles
  const rr = classic || boxy || k === 'pickup' ? 0.68 : k === 'coupe' || SPORTY.has(spec.id) ? 0.79 : 0.755
  const twoTone = !cust?.rim && !classic && !boxy && k !== 'pickup'
  const spokeM = twoTone ? rimDark : rimMat
  const lathe = (p: number[][]) => new THREE.LatheGeometry(p.map(([r, y]) => new THREE.Vector2(r * R, y)), segs0).rotateZ(Math.PI / 2)
  const tw = k === 'bus' ? 0.14 : k === 'coupe' ? 0.12 : k === 'pickup' ? 0.125 : 0.105
  const tireGeo = lathe([[rr, -tw * 0.86], [rr + 0.07, -tw], [0.93, -tw * 0.95], [0.985, -tw * 0.76], [1, -tw * 0.45], [1, tw * 0.45], [0.985, tw * 0.76], [0.93, tw * 0.95], [rr + 0.07, tw], [rr, tw * 0.86]])
  const rimGeo = lathe([[rr - 0.07, -tw * 0.7], [rr, -tw * 0.86], [rr + 0.018, -tw * 0.92], [rr + 0.018, tw * 0.94], [rr - 0.005, tw * 0.93], [rr - 0.045, tw * 0.72], [rr - 0.07, tw * 0.5], [rr - 0.07, -tw * 0.7]])
  const linerGeo = new THREE.CylinderGeometry(R + 0.058, R + 0.058, 0.3, 22, 1, true, -0.12 * Math.PI, 1.24 * Math.PI).rotateZ(Math.PI / 2)
  const linerMat = new THREE.MeshStandardMaterial({ color: '#0b0b0d', roughness: 0.95, side: THREE.DoubleSide })
  const archGeo = new THREE.CircleGeometry(R + 0.058, 20)
  const x = W * 0.495 - tw - 0.022
  for (const z of zs)
    for (const sx of [-1, 1]) {
      const pivot = new THREE.Group()
      pivot.position.set(sx * x, R, z)
      const spin = new THREE.Group()
      const tire = new THREE.Mesh(tireGeo, tireMat)
      tire.castShadow = true
      const rim = new THREE.Mesh(rimGeo, rimMat)
      spin.add(tire, rim)
      const dish = new THREE.Mesh(new THREE.CylinderGeometry(R * (rr - 0.06), R * (rr - 0.06), 0.02, segs0).rotateZ(Math.PI / 2), linerMat)
      dish.position.x = -sx * tw * 0.25
      spin.add(dish)
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(R * (rr - 0.2), R * (rr - 0.2), 0.03, segs0).rotateZ(Math.PI / 2), discMat)
      disc.position.x = -sx * 0.01
      spin.add(disc)
      const pair = twoTone && !ev // five double spokes
      const nSp = pair ? 10 : k === 'coupe' ? 10 : k === 'bus' ? 8 : classic ? 12 : 5
      const wS = ev ? 0.42 : nSp > 6 ? 0.1 : 0.2 // the electric car has broad aero blades
      for (let s = 0; s < nSp; s++) {
        const len = rr - 0.1
        const ang = pair ? ((s >> 1) / 5) * Math.PI * 2 + (s % 2 ? 0.17 : -0.17) : (s / nSp) * Math.PI * 2
        // a dark spoke, and on two-tone wheels its bright turned face
        for (const face of twoTone && LOD ? [false, true] : [false]) {
          const g = new THREE.BoxGeometry(face ? 0.004 : 0.034, R * wS * (face ? 0.66 : 1), R * len, 1, 1, LOD ? 4 : 1)
          const p = g.attributes.position as THREE.BufferAttribute
          for (let i = 0; i < p.count; i++) {
            const o = p.getZ(i) / (R * len) + 0.5
            p.setY(i, p.getY(i) * (pair ? 0.95 + 0.3 * o * o : 1.25 - 0.5 * o))
            p.setX(i, p.getX(i) + sx * (tw * 0.6 - 0.036 * Math.cos(o * Math.PI * 0.5) + (face ? 0.0185 : 0)))
          }
          g.computeVertexNormals()
          g.translate(0, 0, R * (len / 2 + 0.05)).rotateX(ang)
          spin.add(new THREE.Mesh(g, face ? rimBase : LOD ? spokeM : rimMat))
        }
      }
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.13, R * 0.15, 0.04, 16).rotateZ(-sx * Math.PI / 2), rimMat)
      hub.position.x = sx * (tw * 0.6 - 0.012)
      spin.add(hub)
      mergeStatic(spin, new Set())
      pivot.add(spin)
      const cal = new THREE.Mesh(new THREE.BoxGeometry(0.05, R * 0.3, R * 0.24), new THREE.MeshStandardMaterial({ color: SPORTY.has(spec.id) ? '#d11a1a' : '#6a6f76', roughness: 0.35 }))
      cal.position.set(sx * 0.005, R * 0.3, R * 0.2)
      pivot.add(cal)
      body.add(pivot)
      group.add(new THREE.Group()) // keep group structure simple
      if (z > 0) pivots.push(pivot)
      spinners.push(spin)
      const liner = new THREE.Mesh(linerGeo, linerMat)
      liner.position.set(sx * (W * 0.48 - 0.165), R, z)
      body.add(liner)
      const arch = new THREE.Mesh(archGeo, linerMat)
      arch.position.set(sx * (W * 0.48 - 0.36), R, z)
      arch.rotation.y = sx * Math.PI * 0.5
      body.add(arch)
    }
  // ---------- interior ----------
  const seats = seatDefs(k, L, W)
  const drv = seats[0]
  const floorY = Math.max(shape.ground + 0.1, drv.y - 0.2)
  const cabin = new THREE.Group()
  cabin.name = 'interior'
  const put = (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, rx = 0) => {
    const me = new THREE.Mesh(g, m)
    me.position.set(x, y, z)
    me.rotation.x = rx
    cabin.add(me)
    return me
  }
  const box = (w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number, rx = 0) => put(new THREE.BoxGeometry(w, h, d), m, x, y, z, rx)
  const soft = (w: number, h: number, d: number, r: number, m: THREE.Material, x: number, y: number, z: number, rx = 0) =>
    LOD ? put(new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2 - 0.001, h / 2 - 0.001, d / 2 - 0.001)), m, x, y, z, rx) : box(w, h, d, m, x, y, z, rx)
  const zFB = shape.zFB
  const zBack = k === 'bus' || k === 'van' ? rear + 0.3 : shape.zRB + (k === 'pickup' ? 0.1 : 0.32)
  const dashBackZ = Math.min(drv.z + 0.63, zFB - 0.22)
  const dashFrontZ = zFB - 0.03
  const dashTop = belt + 0.035
  const cabinW = W * 0.85
  // roof lining, pillars and door cards follow the inside of the body
  if (shell.inner) {
    const m = new THREE.Mesh(shell.inner, [cabinMats.liner, cabinMats.door])
    cabin.add(m)
  }
  box(cabinW, 0.04, dashFrontZ - zBack, cabinMats.carpet, 0, floorY, (dashFrontZ + zBack) / 2)
  // bulkheads close the cabin towards engine and boot
  box(cabinW, belt - floorY + 0.01, 0.04, cabinMats.dashTop, 0, (belt + floorY) / 2, dashFrontZ + 0.02)
  // shelf under the windscreen: the dash bows away from the corners, no daylight may show there
  box(cabinW, 0.02, 0.3, cabinMats.dashTop, 0, belt - 0.045, dashFrontZ - 0.12)
  if (!boxy) {
    box(cabinW, belt - floorY - 0.03, 0.04, cabinMats.carpet, 0, (belt + floorY) / 2, zBack)
    if (k !== 'pickup') {
      // the shelf stays inside the tail, which draws in towards its corners
      const z0 = Math.max(shape.zRB, rear + 0.3)
      box(cabinW * (k === 'hatch' ? 0.86 : 1), 0.03, zBack - z0 + 0.04, cabinMats.dashTop, 0, belt - 0.02, (zBack + z0) / 2)
    }
  }
  // dashboard: one moulding, soft edges, bowed to follow the windscreen
  {
    const s = new THREE.Shape()
    const D = dashFrontZ - dashBackZ
    s.moveTo(D, -0.05)
    s.lineTo(D, -0.42)
    s.lineTo(0.2, -0.42)
    s.quadraticCurveTo(0.13, -0.36, 0.1, -0.27)
    s.lineTo(0.03, -0.2)
    s.quadraticCurveTo(-0.01, -0.13, 0, -0.06)
    s.quadraticCurveTo(0.005, 0, 0.07, 0.005)
    s.quadraticCurveTo(D * 0.6, 0.012, D, -0.05)
    const g = new THREE.ExtrudeGeometry(s, { depth: cabinW, steps: LOD ? 14 : 2, bevelEnabled: false, curveSegments: 5 })
    g.translate(0, 0, -cabinW / 2)
    g.applyMatrix4(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 1, 0), new THREE.Vector3(-1, 0, 0)))
    const p = g.attributes.position as THREE.BufferAttribute
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i) / (cabinW / 2)
      p.setZ(i, p.getZ(i) - (boxy ? 0.07 : 0.14) * u * u * Math.max(0, p.getZ(i) / D))
    }
    g.computeVertexNormals()
    put(g, cabinMats.dash, 0, dashTop, dashBackZ)
    // dark top pad
    const top = new THREE.PlaneGeometry(cabinW * 0.99, D - 0.07, 14, 4).rotateX(-Math.PI / 2)
    const q = top.attributes.position as THREE.BufferAttribute
    for (let i = 0; i < q.count; i++) {
      const z = q.getZ(i) + (D - 0.07) / 2 + 0.05,
        u = q.getX(i) / (cabinW / 2)
      q.setY(i, 0.014 - 0.055 * Math.max(0, (z - D * 0.55) / (D * 0.45)) ** 2)
      q.setZ(i, z - (boxy ? 0.07 : 0.14) * u * u * (z / D))
    }
    top.computeVertexNormals()
    put(top, cabinMats.dashTop, 0, dashTop, dashBackZ)
  }
  const accM = new THREE.MeshStandardMaterial({ color: theme?.accent ?? '#8b8f94', roughness: 0.35, metalness: 0.6 })
  const satin = new THREE.MeshStandardMaterial({ color: '#9da2a7', roughness: 0.32, metalness: 0.85 })
  soft(cabinW * 0.93, 0.018, 0.012, 0.005, accM, 0, dashTop - 0.105, dashBackZ - 0.002)
  // air vents with slats
  const vent = (x: number, w = 0.13) => {
    soft(w, 0.062, 0.02, 0.012, cabinMats.dashTop, x, dashTop - 0.058, dashBackZ - 0.002)
    for (let i = 0; i < 4; i++) box(w - 0.02, 0.003, 0.012, satin, x, dashTop - 0.079 + i * 0.014, dashBackZ - 0.012, 0.35)
  }
  const mid = (k === 'bus' ? drv.x - 0.42 : 0) + 0
  vent(drv.x + 0.25, 0.1)
  vent(-cabinW / 2 + 0.12, 0.1)
  // glovebox line and handle
  if (k !== 'bus') {
    soft(0.4, 0.13, 0.01, 0.01, cabinMats.dash, -drv.x, dashTop - 0.19, dashBackZ + 0.018, 0.3)
    soft(0.09, 0.012, 0.012, 0.004, satin, -drv.x, dashTop - 0.135, dashBackZ + 0.002)
  }
  // instruments and centre screen
  const screenM = new THREE.MeshBasicMaterial({ map: screenTexture(classic), toneMapped: false })
  if (classic) {
    soft(0.2, 0.06, 0.02, 0.006, cabinMats.dashTop, mid, dashTop - 0.14, dashBackZ - 0.004)
    put(new THREE.PlaneGeometry(0.17, 0.045).rotateY(Math.PI), screenM, mid, dashTop - 0.14, dashBackZ - 0.015)
    vent(mid, 0.18)
  } else if (ev) {
    // two joined 12 inch displays float above the dash
    soft(0.72, 0.17, 0.018, 0.008, cabinMats.dashTop, drv.x - 0.19, dashTop + 0.075, dashBackZ + 0.05, 0.12)
    put(new THREE.PlaneGeometry(0.32, 0.145).rotateY(Math.PI), screenM, drv.x - 0.37, dashTop + 0.075, dashBackZ + 0.04, 0.12)
  } else {
    soft(0.27, 0.165, 0.02, 0.01, cabinMats.dashTop, mid, dashTop + 0.055, dashBackZ + 0.03, 0.12)
    put(new THREE.PlaneGeometry(0.25, 0.145).rotateY(Math.PI), screenM, mid, dashTop + 0.055, dashBackZ + 0.0188, 0.12)
    vent(mid - 0.075, 0.12)
    vent(mid + 0.075, 0.12)
  }
  // climate controls
  for (const dx of [-0.075, 0, 0.075]) {
    const kn = new THREE.CylinderGeometry(0.019, 0.021, 0.022, 16).rotateX(Math.PI / 2)
    put(kn, satin, mid + dx, dashTop - 0.175, dashBackZ - 0.002)
  }
  if (seats.length > 1 && k !== 'bus') {
    // tunnel console, gear lever in its gaiter, cup holders, hand brake or armrest
    const zc = drv.z + 0.2
    soft(0.2, 0.24, 0.95, 0.03, cabinMats.dash, 0, floorY + 0.12, zc)
    soft(0.165, 0.012, 0.42, 0.005, cabinMats.dashTop, 0, floorY + 0.243, zc + 0.2)
    put(new THREE.CylinderGeometry(0.016, 0.04, 0.07, 10), cabinMats.dashTop, 0, floorY + 0.275, zc + 0.22)
    put(new THREE.CylinderGeometry(0.007, 0.008, 0.11, 8), satin, 0, floorY + 0.35, zc + 0.22, -0.12)
    put(new THREE.SphereGeometry(0.026, 14, 10).scale(1, 1.15, 1), cabinMats.wheel, 0, floorY + 0.41, zc + 0.213)
    for (const z of [0.02, -0.07]) put(new THREE.TorusGeometry(0.034, 0.005, 6, 18).rotateX(Math.PI / 2), satin, 0.0, floorY + 0.25, zc + z)
    soft(0.18, 0.09, 0.3, 0.03, cabinMats.seat, 0, floorY + 0.29, zc - 0.3)
  }
  // pedals
  if (LOD) for (const [dx, h] of [[-0.09, 0.09], [0.03, 0.07], [0.13, 0.13]]) soft(0.06, h, 0.014, 0.005, satin, drv.x - dx, floorY + 0.17, dashBackZ + 0.16, 0.5)
  // door armrests, handles and speakers sit on the door cards
  const doors = k === 'bus' ? [] : k === 'coupe' ? [drv.z + 0.2] : [drv.z + 0.18, drv.z - 0.78]
  for (const sx of [-1, 1])
    for (const z of doors) {
      const dx = sx * (sideX(belt - 0.22, z) - 0.115)
      soft(0.075, 0.05, 0.5, 0.02, cabinMats.dashTop, dx, belt - 0.24, z)
      soft(0.03, 0.02, 0.12, 0.008, satin, dx + sx * 0.012, belt - 0.12, z + 0.12)
      soft(0.03, 0.09, 0.46, 0.012, cabinMats.seat, dx + sx * 0.02, belt - 0.15, z - 0.02)
    }
  // interior mirror and sun visors
  {
    const p = onTop(0, shape.zFT + 0.1)
    soft(0.25, 0.066, 0.022, 0.01, cabinMats.dashTop, 0, p[1] - 0.115, p[2] - 0.07, 0.12)
    put(new THREE.PlaneGeometry(0.232, 0.052).rotateY(Math.PI), mirrorMat, 0, p[1] - 0.115, p[2] - 0.0835, 0.12)
    put(new THREE.CylinderGeometry(0.008, 0.008, 0.09, 6), cabinMats.dashTop, 0, p[1] - 0.06, p[2] - 0.05)
    for (const x of [drv.x, -drv.x]) {
      const v = onTop(x, shape.zFT + 0.02)
      soft(0.36, 0.012, 0.15, 0.005, cabinMats.liner, x, v[1] - 0.045, v[2] - 0.08, 0.12)
    }
  }
  // seats: cushion with bolsters, shaped back, headrest on two posts
  seats.forEach((sd, i) => {
    const m = cabinMats.seat,
      side = cabinMats.seatB
    const row2 = i > 1 && k !== 'bus' && k !== 'van' // rear bench stays below the sloping window
    const sw = k === 'bus' ? 0.4 : row2 ? 0.44 : 0.36
    const low = floorY + 0.02
    if (k !== 'bus' && !row2) soft(0.44, Math.max(0.05, sd.y - 0.16 - low), 0.44, 0.03, cabinMats.dashTop, sd.x, (sd.y - 0.16 + low) / 2, sd.z)
    soft(sw, 0.14, 0.5, 0.05, m, sd.x, sd.y - 0.09, sd.z + 0.02, -0.06)
    const bh = row2 ? 0.52 : 0.62
    soft(sw, bh, 0.12, 0.05, m, sd.x, sd.y + bh / 2 - 0.05, sd.z - (row2 ? 0.22 : 0.27), -0.2)
    if (!row2 && k !== 'bus') {
      for (const sx of [-1, 1]) {
        soft(0.075, 0.15, 0.46, 0.035, side, sd.x + sx * 0.205, sd.y - 0.07, sd.z + 0.01, -0.06)
        soft(0.07, bh * 0.86, 0.15, 0.035, side, sd.x + sx * 0.2, sd.y + bh / 2 - 0.09, sd.z - 0.235, -0.2)
        put(new THREE.CylinderGeometry(0.006, 0.006, 0.1, 6), satin, sd.x + sx * 0.06, sd.y + 0.58, sd.z - 0.355, -0.2)
      }
      soft(0.25, 0.17, 0.09, 0.04, m, sd.x, sd.y + 0.68, sd.z - 0.37, -0.15)
    }
  })
  // steering wheel (rotates with steering), gauge cluster with live needles
  const wheelZ = dashBackZ - 0.13
  const wheelY = Math.min(dashTop - 0.075, drv.y + 0.42)
  const wheelRoot = new THREE.Group()
  wheelRoot.position.set(drv.x, wheelY, wheelZ)
  wheelRoot.rotation.x = k === 'bus' || k === 'van' ? 0.75 : 0.42
  const wheelSpin = new THREE.Group()
  const sporty = SPORTY.has(spec.id)
  const wr = (k === 'bus' ? 0.235 : k === 'van' || k === 'pickup' ? 0.195 : 0.182) * (sporty ? 0.96 : classic ? 1.06 : 1)
  const wadd = (g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0) => {
    const me = new THREE.Mesh(g, m)
    me.position.set(x, y, z)
    wheelSpin.add(me)
    return me
  }
  wadd(new THREE.TorusGeometry(wr, classic ? 0.011 : 0.0165, LOD ? 14 : 6, LOD ? 56 : 18), cabinMats.wheel)
  if (!classic) for (const a of [0.12, Math.PI - 0.12 - 0.5]) wadd(new THREE.TorusGeometry(wr, 0.0185, 12, 14, 0.5).rotateZ(a), cabinMats.dashTop)
  for (const a of classic ? [0, Math.PI] : [0.08, Math.PI - 0.08, -Math.PI / 2]) {
    const len = wr - 0.045
    const g = LOD ? new RoundedBoxGeometry(len, classic ? 0.02 : 0.036, 0.016, 2, 0.007) : new THREE.BoxGeometry(len, 0.036, 0.016)
    wadd(g.translate(0.045 + len / 2, 0, 0).rotateZ(a), classic ? satin : cabinMats.wheel, 0, 0, 0.012)
    if (!classic && a > -1) wadd(new THREE.BoxGeometry(0.045, 0.022, 0.006).translate(wr * 0.56, 0, 0).rotateZ(a), satin, 0, 0, 0.001)
  }
  wadd(LOD ? new RoundedBoxGeometry(0.13, 0.1, 0.05, 4, 0.024) : new THREE.BoxGeometry(0.13, 0.1, 0.05), cabinMats.wheel, 0, -0.004, 0.012)
  wadd(new THREE.CylinderGeometry(0.019, 0.019, 0.006, 20).rotateX(Math.PI / 2), satin, 0, 0, -0.0145)
  if (sporty) wadd(new THREE.BoxGeometry(0.014, 0.036, 0.036), accM, 0, wr, 0)
  wheelRoot.add(wheelSpin)
  // column and stalks stay still
  for (const [g, x, y, z, m] of [
    [new THREE.CylinderGeometry(0.036, 0.045, 0.2, 14).rotateX(Math.PI / 2), 0, -0.01, 0.12, cabinMats.dashTop],
    [new THREE.CylinderGeometry(0.0065, 0.008, 0.13, 8).rotateZ(Math.PI / 2 - 0.25), 0.1, 0.02, 0.05, cabinMats.dashTop],
    [new THREE.CylinderGeometry(0.0065, 0.008, 0.13, 8).rotateZ(Math.PI / 2 + 0.25), -0.1, 0.02, 0.05, cabinMats.dashTop],
  ] as [THREE.BufferGeometry, number, number, number, THREE.Material][]) {
    const me = new THREE.Mesh(g, m)
    me.position.set(x, y, z)
    wheelRoot.add(me)
  }
  cabin.add(wheelRoot)
  // ---- driver's arms and hands on the wheel (visible in cockpit view only): the same sculpted limbs the people have ----
  const arms = new THREE.Group()
  arms.name = 'arms'
  arms.visible = false
  const armSide: { sh: THREE.Vector3; grip: THREE.Object3D; up: THREE.Object3D; fore: THREE.Object3D; sx: number }[] = []
  if (withLights) {
    armMats ??= { sleeve: bodyMaterial('knit'), skin: bodyMaterial('skin') }
    armMats.sleeve.color.set('#2f3f5c')
    armMats.skin.color.set('#d3a180')
    for (const sx of [-1, 1]) {
      const grip = new THREE.Object3D()
      grip.position.set(sx * wr * 0.985, wr * 0.16, -0.012)
      wheelSpin.add(grip)
      const up = new THREE.Mesh(bodyPart('upArm', true), armMats.sleeve)
      const fore = new THREE.Group()
      fore.add(new THREE.Mesh(bodyPart('cuff', true), armMats.sleeve), new THREE.Mesh(bodyPart(sx > 0 ? 'fistL' : 'fist', true), armMats.skin))
      arms.add(up, fore)
      armSide.push({ sh: new THREE.Vector3(drv.x + sx * 0.2, drv.y + 0.44, drv.z - 0.16), grip, up, fore, sx })
    }
  }
  cabin.add(arms)
  const hand = new THREE.Vector3(),
    elbow = new THREE.Vector3(),
    dir = new THREE.Vector3(),
    ax = new THREE.Vector3(),
    az = new THREE.Vector3(),
    basis = new THREE.Matrix4()
  const updateArms = () => {
    if (!arms.visible) return
    cabin.updateMatrixWorld(true)
    for (const s of armSide) {
      s.grip.getWorldPosition(hand)
      cabin.worldToLocal(hand)
      // the elbow hangs down and outward; forearm length is fixed, so the upper arm takes up the rest
      elbow.copy(s.sh).lerp(hand, 0.5)
      elbow.x += s.sx * 0.1
      elbow.y -= 0.16
      dir.subVectors(hand, elbow).normalize()
      elbow.copy(hand).addScaledVector(dir, -0.325)
      const pose = (o: THREE.Object3D, from: THREE.Vector3, d: THREE.Vector3, stretch: number) => {
        // limbs are sculpted hanging down (-y) with the palm turned inward
        az.set(0, 1, 0).addScaledVector(d, -d.y).normalize()
        ax.crossVectors(az, d).normalize()
        basis.makeBasis(ax.negate(), d.clone().negate(), az)
        if (basis.determinant() < 0) basis.makeBasis(ax.negate(), d.clone().negate(), az)
        o.position.copy(from)
        o.quaternion.setFromRotationMatrix(basis)
        o.scale.set(1, stretch, 1)
      }
      pose(s.fore, elbow, dir, 1)
      dir.subVectors(elbow, s.sh)
      const len = dir.length()
      pose(s.up, s.sh, dir.normalize(), len / 0.31)
    }
  }
  const gauge = new THREE.Group()
  gauge.position.set(drv.x, dashTop + (ev ? 0.075 : 0.045), dashBackZ + (ev ? 0.036 : -0.008))
  gauge.rotation.y = Math.PI
  gauge.rotation.x = -0.12
  gauge.add(new THREE.Mesh(new THREE.PlaneGeometry(0.29, 0.145), new THREE.MeshBasicMaterial({ map: dialTexture(), toneMapped: false })))
  if (!ev && LOD) {
    // binnacle: a hood over the dials
    const s = new THREE.Shape()
    s.absellipse(0, -0.02, 0.18, 0.125, 0, Math.PI, false, 0)
    s.lineTo(-0.18, -0.08)
    s.lineTo(0.18, -0.08)
    const hole = new THREE.Path()
    hole.absellipse(0, -0.02, 0.163, 0.108, 0, Math.PI, false, 0)
    hole.lineTo(-0.163, -0.072)
    hole.lineTo(0.163, -0.072)
    s.holes.push(hole)
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.13, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.004, bevelSegments: 2, curveSegments: 20 })
    put(g, cabinMats.dashTop, drv.x, dashTop + 0.05, dashBackZ - 0.045)
    box(0.31, 0.12, 0.01, cabinMats.dashTop, drv.x, dashTop + 0.02, dashBackZ + 0.012)
  }
  const mkNeedle = (cx: number) => {
    const g = new THREE.Group()
    g.position.set(cx, 0, 0.002)
    const nd = new THREE.Mesh(new THREE.BoxGeometry(0.0035, 0.05, 0.002), cabinMats.needle)
    nd.position.y = 0.022
    g.add(nd)
    gauge.add(g)
    return g
  }
  const needleRpm = mkNeedle(-0.0725),
    needleSpeed = mkNeedle(0.0725)
  cabin.add(gauge)
  body.add(cabin)
  // plastic and cloth at arm's length: the weathering meant for walls and streets would turn them to stone
  cabin.traverse((o) => {
    const m = (o as THREE.Mesh).material
    for (const q of Array.isArray(m) ? m : m ? [m] : []) {
      q.userData.noOv = true
      delete q.userData.ov
    }
  })
  // eyes: over the wheel and the bonnet, clear of the roof lining
  const eye = new THREE.Vector3(drv.x, Math.min(H - 0.2, Math.max(belt + 0.27, drv.y + 0.7)), Math.max(drv.z - 0.1, dashBackZ - 0.72))

  // keep body above ground by ground clearance (wheels define the contact)
  body.position.y = 0

  const headLights: THREE.SpotLight[] = []
  if (withLights) {
    for (const sx of [-1, 1]) {
      const sl = new THREE.SpotLight('#fff0cf', 90, 95, 0.52, 0.85, 1.6)
      sl.position.set(sx * (W / 2 - 0.3), noseH + 0.55, front - 0.1) // raised: a grazing beam would leave the road black
      sl.target.position.set(sx * 0.5, 0.2, front + 20)
      body.add(sl, sl.target)
      headLights.push(sl)
    }
  }
  mergeStatic(body, new Set<THREE.Object3D>([bodyMesh, bumperF, bumperR]))
  mergeStatic(cabin, new Set())
  const damage: CarModel['damage'] = (b, p, of) => makeDamageFx(b, p, cab, front, rear, W, H, belt, L, k, of(bumperF), of(bumperR))
  const dmg = lazyDamage(() => damage(body, paintMat, (o) => o))
  // everything but the shell, the painted parts, the lamps and the wheels proper
  const keep = new Set<THREE.Material>([paintMat, headMat, brakeMat, tireMat, rimMat, rimBase, ...(bar ? [bar.red, bar.blue] : [])])
  const fine: THREE.Object3D[] = [cabin]
  for (const p of [...body.children, ...body.children.flatMap((c) => (c.type === 'Group' && c !== cabin ? c.children : [])), ...spinners.flatMap((s) => s.children)]) {
    const m = p as THREE.Mesh
    if (m.isMesh && m !== bodyMesh && !Array.isArray(m.material) && !keep.has(m.material) && !(m.material as THREE.MeshBasicMaterial).isMeshBasicMaterial) fine.push(m)
  }
  return { group, body, pivots, spinners, brakeMat, headMat, paintMat, bar, headLights, dmg, damage, fine, setDetail: detailSwitch(fine), cockpit: { wheel: wheelSpin, needleSpeed, needleRpm, eye, arms, updateArms } }
}

/** One cheap opaque version of a car for instancing: painted panels, glass and everything else as three geometries. */
const proxies = new Map<string, ReturnType<typeof buildCarProxy>>()
/** the simple car seen from afar, made once per model */
export function carProxy(id: string) {
  let p = proxies.get(id)
  if (!p) proxies.set(id, (p = buildCarProxy(SPECS[id])))
  return p
}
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
      const c = mat.map ? new THREE.Color((mat.userData.flat as string) ?? '#c9c9c4') : (mat.color ?? new THREE.Color('#222')).clone()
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
