import * as THREE from 'three'
import { frozen, restPose, type BodyMesh } from './people'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

export const SHIRTS = ['#8e3b34', '#2b3947', '#b9a469', '#4c6a5a', '#bfc0be', '#56678f', '#75503c', '#232427', '#93707f', '#a8683f', '#686b6d', '#dedcd6', '#36597c', '#6d7650', '#c9bfae', '#3f4a3c']
export const JACKETS = ['#23262b', '#3a3329', '#2c3a4d', '#4a4e4a', '#5b4636', '#3d4636', '#6a6d70', '#1d1f22']
export const PANTS = ['#1d2430', '#2b2b30', '#3a3f52', '#554433', '#66686a', '#2b4560', '#463a2b', '#3d5876', '#75664f']
export const SKIN = ['#e6b996', '#d9a47b', '#c68e68', '#f2c9a7', '#b07a55', '#9a6644']
export const HAIR = ['#1a1412', '#2b1d14', '#43301f', '#6b4a2c', '#8b8176', '#0f0f10']
export const SCARF = ['#1f2d3d', '#6b3340', '#41605b', '#bfb7a9', '#584a63', '#8d7a54', '#232324', '#96616f']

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
  // a wrap in paper, and a glass of tea
  food: new THREE.CapsuleGeometry(0.03, 0.13, 4, 10).rotateX(1.35).translate(0, -0.33, 0.07).toNonIndexed(),
  cup: new THREE.CylinderGeometry(0.03, 0.026, 0.09, 12).rotateX(1.5).translate(0, -0.34, 0.075).toNonIndexed(),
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
  scarf?: number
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
    skin = look?.skin ?? pick(SKIN),
    hair = look?.hair ?? pick(HAIR)
  const f = look ? (look.female ? 1 : 0) : female ? 1 : 0
  const lv = look ? 1 : 2 // strangers are only ever seen through the glass
  const pose = restPose(!!f)
  pose.sit = true
  pose.curl = pose.curlL = 0.9
  pose.headY = look ? 0 : (rnd() - 0.5) * 0.3
  // both hands on the wheel
  pose.arms = [{ x: -0.72, y: 0.1, z: 0, bend: -0.75 }, { x: -0.72, y: -0.1, z: 0, bend: -0.75 }]
  const parts: [BodyMesh, number, string][] = [
    [f ? 'topF' : 'topM', lv, shirt],
    [f ? 'pantsF' : 'pantsM', 2, look?.pants ?? pick(PANTS)],
    [f ? 'handsF' : 'handsM', lv, skin],
    [f ? 'headF' : pick<BodyMesh>(['headA', 'headB', 'headC']), 1, skin],
  ]
  if (look?.scarf !== undefined) parts.push(['scarf', lv, SCARF[look.scarf]])
  else if (!look && f && rnd() < 0.55) parts.push(['scarf', lv, pick(SCARF)])
  else if (look?.style !== 2) parts.push([f ? pick<BodyMesh>(['hairL', 'hairT']) : pick<BodyMesh>(['hairA', 'hairB', 'hairC']), 1, hair])
  if (look?.beard) parts.push(['beard', 1, look.hair])
  // the seat takes the hips at 0.55 m; the seats of the cars are measured for that
  return frozen(pose, parts, -0.55 + 0.06, 0)
}

/** someone who works behind a counter, feet at y = 0, looking along +z */
export function makeClerk(seed: number, shirt: string): THREE.Mesh {
  const rnd = () => (seed = (seed * 16807 + 11) % 2147483647) / 2147483647
  for (let i = 0; i < 4; i++) rnd()
  const pick = <T,>(a: T[]) => a[Math.floor(rnd() * a.length)]
  const f = rnd() < 0.5
  const pose = restPose(f)
  // both hands rest on the counter
  pose.arms = [{ x: -0.42, y: 0.12, z: -0.07, bend: -1.0 }, { x: -0.42, y: -0.12, z: 0.07, bend: -1.0 }]
  const skin = pick(SKIN)
  const parts: [BodyMesh, number, string][] = [
    [f ? 'topF' : 'topM', 1, shirt],
    [f ? 'pantsF' : 'pantsM', 1, pick(PANTS)],
    [f ? 'handsF' : 'handsM', 1, skin],
    [f ? 'headF' : pick<BodyMesh>(['headA', 'headB', 'headC']), 0, skin],
    [f ? pick<BodyMesh>(['hairL', 'hairT']) : pick<BodyMesh>(['hairA', 'hairB', 'hairC']), 0, pick(HAIR.slice(0, 4))],
  ]
  const eyes = [-1, 1].map((s) => {
    const e = new THREE.SphereGeometry(0.01345, 24, 18).rotateX(Math.PI / 2)
    e.deleteAttribute('uv')
    const n = e.attributes.normal.array
    const C = new Float32Array(n.length)
    const iris = new THREE.Color(pick(['#4a2f1b', '#38240f', '#5d6b45']))
    for (let i = 0; i < n.length; i += 3) {
      const d = n[i + 2]
      const c = d > 0.97 ? [0.01, 0.01, 0.01] : d > 0.86 ? [iris.r, iris.g, iris.b] : [0.72, 0.68, 0.64]
      C.set(c, i)
    }
    e.setAttribute('color', new THREE.BufferAttribute(C, 3))
    return e.translate(s * 0.0315, 1.6105, 0.0718)
  })
  return new THREE.Mesh(mergeGeometries([frozen(pose, parts, 0, 0), ...eyes])!, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }))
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
