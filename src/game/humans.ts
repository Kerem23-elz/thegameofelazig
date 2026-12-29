import * as THREE from 'three'
import { bodyPart, type SculptName } from './body'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

export const SHIRTS = ['#8e3b34', '#2b3947', '#b9a469', '#4c6a5a', '#bfc0be', '#56678f', '#75503c', '#232427', '#93707f', '#a8683f', '#686b6d', '#dedcd6', '#36597c', '#6d7650', '#c9bfae', '#3f4a3c']
export const JACKETS = ['#23262b', '#3a3329', '#2c3a4d', '#4a4e4a', '#5b4636', '#3d4636', '#6a6d70', '#1d1f22']
export const PANTS = ['#1d2430', '#2b2b30', '#3a3f52', '#554433', '#66686a', '#2b4560', '#463a2b', '#3d5876', '#75664f']
export const SKIN = ['#e6b996', '#d9a47b', '#c68e68', '#f2c9a7', '#b07a55', '#9a6644']
export const HAIR = ['#1a1412', '#2b1d14', '#43301f', '#6b4a2c', '#8c8c8c', '#0f0f10']
export const SCARF = ['#1f2d3d', '#6b3340', '#41605b', '#bfb7a9', '#584a63', '#8d7a54', '#232324', '#96616f']

function withColor(g: THREE.BufferGeometry, hex: string): THREE.BufferGeometry {
  const c = new THREE.Color(hex)
  const n = g.attributes.position.count
  const a = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) {
    a[i * 3] = c.r
    a[i * 3 + 1] = c.g
    a[i * 3 + 2] = c.b
  }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3))
  return g
}

/** boxes [w, length, h, x, y, z] merged into a weapon */
function gun(b: number[][]): THREE.BufferGeometry {
  return mergeGeometries(b.map(([w, l, h, x, y, z]) => new THREE.BoxGeometry(w, l, h).translate(x, y, z)))!
}

/** hand-held props; body parts are sculpted in body.ts */
export const PART = {
  pistol: gun([[0.032, 0.2, 0.045, 0, -0.42, 0.05], [0.03, 0.045, 0.12, 0, -0.33, -0.02]]),
  smg: gun([[0.045, 0.34, 0.07, 0, -0.44, 0.05], [0.022, 0.16, 0.022, 0, -0.68, 0.06], [0.034, 0.05, 0.14, 0, -0.32, -0.04], [0.03, 0.05, 0.2, 0, -0.46, -0.07], [0.03, 0.22, 0.05, 0, -0.17, 0.05]]),
  shotgun: gun([[0.036, 0.72, 0.036, 0, -0.66, 0.07], [0.034, 0.5, 0.034, 0, -0.58, 0.03], [0.055, 0.17, 0.055, 0, -0.62, 0.025], [0.045, 0.3, 0.085, 0, -0.18, 0.02]]),
  rpg: mergeGeometries([
    new THREE.CylinderGeometry(0.036, 0.036, 1.0, 10).translate(0, -0.36, 0.12).toNonIndexed(), // tube
    new THREE.CylinderGeometry(0.036, 0.07, 0.16, 10).rotateX(Math.PI).translate(0, 0.2, 0.12).toNonIndexed(), // blast bell
    new THREE.CylinderGeometry(0.06, 0.036, 0.14, 10).rotateX(Math.PI).translate(0, -0.9, 0.12).toNonIndexed(),
    new THREE.ConeGeometry(0.06, 0.24, 10).rotateX(Math.PI).translate(0, -1.09, 0.12).toNonIndexed(), // warhead
    new THREE.BoxGeometry(0.03, 0.04, 0.13).translate(0, -0.33, 0.02).toNonIndexed(), // grip
  ])!,
  bat: new THREE.CylinderGeometry(0.018, 0.038, 0.82, 10).translate(0, -0.68, 0.01).toNonIndexed(),
}

/** A seated driver/passenger bust with vertex colours baked (one mesh, one draw call). */
export interface Look {
  kit?: number // Elazığspor shirt
  gakgos?: boolean // eight-cornered cap, waistcoat and sash
  skin: string
  hair: string
  style: number
  beard: boolean
  shirt: string
  pants: string
  shoe: string
  female: boolean
  height: number
}
export const DEFAULT_LOOK: Look = { skin: '#d9a47b', hair: '#2b1d14', style: 0, beard: false, shirt: '#33373d', pants: '#34435a', shoe: '#1c1b1b', female: false, height: 1.02 }

/** strangers in cars: sixteen different ones are enough, their shapes are shared by the whole traffic */
const strangers: THREE.BufferGeometry[] = []
let bustMat: THREE.MeshStandardMaterial | null = null
export function makeBust(rnd: () => number, female?: boolean, look?: Look): THREE.Mesh {
  if (!look) {
    const i = Math.floor(rnd() * 8) * 2 + (female ? 1 : 0)
    let g = strangers[i]
    if (!g) {
      g = strangers[i] = bustGeometry(rnd, female)
      g.userData.shared = true
    }
    bustMat ??= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 })
    return new THREE.Mesh(g, bustMat)
  }
  const m = new THREE.Mesh(bustGeometry(rnd, female, look), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }))
  m.castShadow = false
  return m
}
function bustGeometry(rnd: () => number, female?: boolean, look?: Look): THREE.BufferGeometry {
  const pick = <T,>(a: T[]) => a[Math.floor(rnd() * a.length)]
  const shirt = look?.shirt ?? pick(SHIRTS),
    skin = look?.skin ?? pick(SKIN)
  const dy = -0.88
  const part = (n: SculptName, hex: string) => {
    const g = bodyPart(n, false).clone().translate(0, dy, 0).toNonIndexed()
    const c = new THREE.Color(hex)
    const a = g.attributes.color as THREE.BufferAttribute
    for (let k = 0; k < a.count; k++) a.setXYZ(k, a.getX(k) * c.r, a.getY(k) * c.g, a.getZ(k) * c.b)
    return g
  }
  const limb = (g: THREE.BufferGeometry, hex: string) => {
    g.deleteAttribute('uv')
    return withColor(g.index ? g.toNonIndexed() : g, hex)
  }
  const parts: THREE.BufferGeometry[] = [part('torso', shirt), part('head', skin), bodyPart('face', false).clone().translate(0, dy, 0)]
  // arms reaching forward to the wheel
  for (const sx of [-1, 1]) {
    parts.push(limb(new THREE.CapsuleGeometry(0.05, 0.3, 4, 8).rotateX(Math.PI / 2.6).translate(sx * 0.2, 0.36, 0.16), shirt))
    parts.push(limb(new THREE.SphereGeometry(0.042, 8, 6).translate(sx * 0.2, 0.44, 0.34), skin))
  }
  if (!look && female && rnd() < 0.55) parts.push(part('scarf', pick(SCARF)))
  else if (look?.style === 2) {
    /* bald */
  } else parts.push(part('hair', look?.hair ?? pick(HAIR)))
  if (look?.beard) parts.push(part('beard', look.hair))
  return mergeGeometries(parts)!
}

export const seatDefs = (kind: string, L: number, W: number): { x: number; y: number; z: number; driver?: boolean }[] => {
  const dx = W * 0.23
  if (kind === 'bus') {
    const s: { x: number; y: number; z: number; driver?: boolean }[] = [{ x: dx + 0.1, y: 1.0, z: L / 2 - 1.5, driver: true }]
    for (let r = 0; r < 8; r++) for (const x of [-0.85, -0.45, 0.45, 0.85]) s.push({ x, y: 0.95, z: L / 2 - 3.2 - r * 1.05 })
    return s
  }
  if (kind === 'van') {
    const s = [
      { x: dx, y: 0.76, z: L * 0.17, driver: true },
      { x: -dx, y: 0.76, z: L * 0.17 },
    ]
    for (const z of [-L * 0.02, -L * 0.18, -L * 0.34]) for (const x of [dx, -dx]) s.push({ x, y: 0.72, z })
    return s
  }
  if (kind === 'pickup') return [{ x: dx, y: 0.74, z: L * 0.07, driver: true }, { x: -dx, y: 0.74, z: L * 0.07 }, { x: dx, y: 0.74, z: -L * 0.085 }, { x: -dx, y: 0.74, z: -L * 0.085 }]
  if (kind === 'coupe') return [{ x: dx, y: 0.41, z: -L * 0.04, driver: true }, { x: -dx, y: 0.41, z: -L * 0.04 }]
  return [
    { x: dx, y: 0.46, z: L * 0.035, driver: true },
    { x: -dx, y: 0.46, z: L * 0.035 },
    { x: dx, y: 0.38, z: -L * 0.155 },
    { x: -dx, y: 0.38, z: -L * 0.155 },
    { x: 0, y: 0.38, z: -L * 0.155 },
  ]
}

export function populateCar(group: THREE.Group, spec: { kind: string; length: number; width: number }, rnd: () => number, fill: number, onlyDriver = false, look?: Look): THREE.Group {
  const occ = new THREE.Group()
  occ.name = 'occupants'
  const seats = seatDefs(spec.kind, spec.length, spec.width)
  seats.forEach((s, i) => {
    let take = i === 0
    if (!take && !onlyDriver) take = rnd() < (spec.kind === 'bus' ? 0.55 : spec.kind === 'van' ? 0.45 : i === 1 ? 0.45 : 0.18) * fill
    if (!take) return
    const b = makeBust(rnd, rnd() < 0.42, i === 0 ? look : undefined)
    b.position.set(s.x, s.y, s.z)
    // passengers sometimes look sideways
    b.rotation.y = i === 0 ? 0 : (rnd() - 0.5) * 0.7
    if (i === 0) b.name = 'driver'
    occ.add(b)
  })
  group.add(occ)
  return occ
}

/** Puts one extra passenger on a rear seat (taxi fares). Returns the bust so it can be removed. */
export function addPassenger(group: THREE.Group, spec: { kind: string; length: number; width: number }, rnd: () => number): THREE.Object3D | null {
  const seats = seatDefs(spec.kind, spec.length, spec.width)
  const s = seats[3] ?? seats[2] ?? seats[1]
  if (!s) return null
  const b = makeBust(rnd, rnd() < 0.5)
  b.position.set(s.x, s.y, s.z)
  b.name = 'fare'
  group.add(b)
  return b
}
