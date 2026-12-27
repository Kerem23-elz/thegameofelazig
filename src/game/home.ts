import * as THREE from 'three'
import type { Heightfield, WorldData } from './data'
import type { BuildingIndex, RoadIndex } from './roadnet'
import { Collector, plain } from './landmarkmodels'
import { signMaterial } from './signage'

/** The interior lives far outside the city so it never overlaps real geometry. */
export const HOME = { x: 7000, z: 7000, hw: 3.4, hd: 2.8, h: 2.8 }

export interface HomeInfo {
  group: THREE.Group
  interior: THREE.Group
  light: THREE.PointLight
  doorX: number // outside door (world)
  doorZ: number
  exitX: number // where the hero stands after leaving
  exitZ: number
  exitYaw: number
  inX: number // where the hero appears indoors
  inZ: number
  bedX: number
  bedZ: number
  leaveX: number // indoor door spot
  leaveZ: number
  buildingIndex: number
}

const mkMat = (hex: string, rough = 0.85) => plain(hex, rough)

function buildInterior(): { g: THREE.Group; light: THREE.PointLight } {
  const g = new THREE.Group()
  const c = new Collector()
  const { hw, hd, h } = HOME
  const wall = mkMat('#e7dfd0', 0.95)
  const floor = mkMat('#9a7a55', 0.7)
  const ceil = mkMat('#f2efe8', 0.95)
  const wood = mkMat('#6e4a2c', 0.7)
  const fabric = mkMat('#3d5f86', 0.95)
  const pillow = mkMat('#f4f1ea', 0.95)
  const dark = mkMat('#25282c', 0.6)
  // shell (centred on 0,0; group is moved to HOME later)
  c.box(hw * 2, 0.1, hd * 2, 0, -0.1, 0, floor, floor)
  c.box(hw * 2, 0.1, hd * 2, 0, h, 0, ceil, ceil)
  c.box(hw * 2, h, 0.15, 0, 0, -hd - 0.08, wall, wall)
  c.box(hw * 2, h, 0.15, 0, 0, hd + 0.08, wall, wall)
  c.box(0.15, h, hd * 2, -hw - 0.08, 0, 0, wall, wall)
  c.box(0.15, h, hd * 2, hw + 0.08, 0, 0, wall, wall)
  c.box(hw * 2, 0.12, 0.05, 0, 0.0, -hd + 0.03, mkMat('#cfc6b4'), mkMat('#cfc6b4'))
  // rug
  c.box(2.6, 0.02, 1.8, 0.2, 0.0, 0.3, mkMat('#a3392f', 1), mkMat('#a3392f', 1))
  c.box(2.2, 0.025, 1.4, 0.2, 0.0, 0.3, mkMat('#d9b36a', 1), mkMat('#d9b36a', 1))
  // bed against the back-left corner
  c.box(1.6, 0.35, 2.1, -hw + 1.0, 0.0, -hd + 1.2, wood, wood)
  c.box(1.5, 0.22, 2.0, -hw + 1.0, 0.35, -hd + 1.2, pillow, pillow)
  c.box(1.5, 0.12, 1.3, -hw + 1.0, 0.5, -hd + 1.55, fabric, fabric)
  c.box(1.7, 0.9, 0.1, -hw + 1.0, 0.0, -hd + 0.12, wood, wood)
  c.box(0.55, 0.14, 0.35, -hw + 0.55, 0.56, -hd + 0.4, pillow, pillow)
  c.box(0.55, 0.14, 0.35, -hw + 1.4, 0.56, -hd + 0.4, pillow, pillow)
  // nightstand + lamp
  c.box(0.45, 0.5, 0.4, -hw + 2.2, 0.0, -hd + 0.3, wood, wood)
  const lampM = new THREE.MeshStandardMaterial({ color: '#ffe3a8', emissive: new THREE.Color('#ffcf7a'), emissiveIntensity: 1.2 })
  c.cyl(0.12, 0.16, 0.22, -hw + 2.2, 0.5, -hd + 0.3, lampM, 10)
  // wardrobe on the left wall
  c.box(0.6, 2.0, 1.3, -hw + 0.3, 0.0, 0.7, wood, wood)
  c.box(0.02, 1.7, 0.02, -hw + 0.62, 0.15, 0.6, dark, dark)
  // desk + chair on the right wall
  c.box(0.7, 0.05, 1.4, hw - 0.4, 0.74, -0.6, wood, wood)
  for (const dz of [-1.2, -0.0]) c.box(0.06, 0.74, 0.06, hw - 0.1, 0.0, dz - 0.0, wood, wood)
  c.box(0.45, 0.04, 0.45, hw - 1.2, 0.45, -0.6, dark, dark)
  c.box(0.45, 0.5, 0.05, hw - 1.4, 0.45, -0.6, dark, dark)
  c.box(0.35, 0.25, 0.03, hw - 0.5, 0.8, -0.6, new THREE.MeshBasicMaterial({ color: '#7fc7ff' }), dark)
  // sofa under the front window
  c.box(1.9, 0.4, 0.8, 0.8, 0.0, hd - 0.6, mkMat('#7a4b3a', 0.95), mkMat('#7a4b3a', 0.95))
  c.box(1.9, 0.5, 0.2, 0.8, 0.4, hd - 0.15, mkMat('#7a4b3a', 0.95), mkMat('#7a4b3a', 0.95))
  // window (sky-bright pane) on the front wall
  const winM = new THREE.MeshBasicMaterial({ color: '#bfe2ff', toneMapped: false })
  c.box(1.8, 1.2, 0.05, 0.8, 1.1, hd - 0.02, winM, winM)
  c.box(1.9, 0.06, 0.08, 0.8, 1.05, hd - 0.04, wood, wood)
  c.box(0.05, 1.2, 0.08, 0.8, 1.1, hd - 0.04, wood, wood)
  // door on the right wall near the front (exit)
  c.box(0.08, 2.05, 0.95, hw - 0.01, 0.0, hd - 0.8, mkMat('#5a3a22', 0.7), mkMat('#5a3a22', 0.7))
  c.box(0.1, 0.06, 0.06, hw - 0.05, 1.0, hd - 1.15, mkMat('#c9a24a', 0.3), mkMat('#c9a24a', 0.3))
  // framed picture
  c.box(0.05, 0.6, 0.9, -hw + 0.02, 1.5, -0.4, dark, dark)
  c.box(0.04, 0.5, 0.8, -hw + 0.05, 1.5, -0.4, mkMat('#4b8a6a'), mkMat('#4b8a6a'))
  c.build(g, false)
  const light = new THREE.PointLight('#ffd9a0', 9, 14, 1.6)
  light.position.set(0, h - 0.4, 0)
  g.add(light)
  g.add(new THREE.HemisphereLight('#fff1dc', '#8a6a4a', 0.45))
  g.position.set(HOME.x, 0, HOME.z)
  g.visible = false
  return { g, light }
}

/** Picks a tall apartment next to Cumhuriyet Meydanı and gives it a real front door. */
export function buildHome(data: WorldData, hf: Heightfield, roadIndex: RoadIndex, bIndex: BuildingIndex, avoid: { x: number; z: number }[] = []): HomeInfo | null {
  const sq = data.pois.find((p) => p.n === 'Cumhuriyet Meydanı' && p.k === 'square') ?? data.pois.find((p) => p.n === 'Cumhuriyet Meydanı')
  if (!sq) return null
  let best = -1,
    bs = 1e9
  const B = bIndex.buildings
  for (let i = 0; i < B.length; i++) {
    const b = B[i]
    const n = b.p.length / 2
    let cx = 0,
      cz = 0,
      ar = 0
    for (let k = 0; k < n; k++) {
      cx += b.p[k * 2]
      cz += b.p[k * 2 + 1]
      const q = (k + 1) % n
      ar += b.p[k * 2] * b.p[q * 2 + 1] - b.p[q * 2] * b.p[k * 2 + 1]
    }
    ar = Math.abs(ar) / 2
    if (ar < 250 || ar > 1300 || n < 4 || n > 8) continue
    cx /= n
    cz /= n
    if (avoid.some((a) => Math.hypot(a.x - cx, a.z - cz) < 45)) continue
    const d = Math.hypot(cx - sq.x, cz - sq.z)
    if (d < bs) {
      bs = d
      best = i
    }
  }
  if (best < 0) return null
  const b = B[best]
  const n = b.p.length / 2
  // street-facing edge: the longest edge with most open space in front
  let be = -1,
    bsc = -1e9
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n
    const ex = b.p[j * 2] - b.p[i * 2],
      ez = b.p[j * 2 + 1] - b.p[i * 2 + 1]
    const len = Math.hypot(ex, ez)
    if (len < 5) continue
    const mx = b.p[i * 2] + ex / 2,
      mz = b.p[i * 2 + 1] + ez / 2
    const ox = mx + (ez / len) * 2.5,
      oz = mz - (ex / len) * 2.5
    if (bIndex.insideAny(ox, oz, 0.6)) continue
    const cl = roadIndex.clearance(ox, oz, 40)
    const sc = -cl - Math.hypot(ox - sq.x, oz - sq.z) * 0.1 + len * 0.1
    if (sc > bsc) {
      bsc = sc
      be = i
    }
  }
  if (be < 0) return null
  const j = (be + 1) % n
  const ax = b.p[be * 2],
    az = b.p[be * 2 + 1]
  const ex = b.p[j * 2] - ax,
    ez = b.p[j * 2 + 1] - az
  const len = Math.hypot(ex, ez)
  const tx = ex / len,
    tz = ez / len
  const nx = tz,
    nz = -tx
  const px = ax + tx * len * 0.5,
    pz = az + tz * len * 0.5
  const rot = Math.atan2(nx, nz)
  const c = new Collector()
  c.sign = (text, w, hh, x, y, z, ry) => {
    c.add(new THREE.PlaneGeometry(w, hh), signMaterial(text, 'home'), new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z))
  }
  const dark = plain('#2a2d31', 0.5)
  const glass = new THREE.MeshStandardMaterial({ color: '#a9cbe0', metalness: 0.7, roughness: 0.08, transparent: true, opacity: 0.45 })
  // entrance: portico with a glazed door, canopy, brass plate and a name sign
  c.box(2.6, 0.12, 1.6, 0, 0.0, 0.8, plain('#c9c4b8'), plain('#c9c4b8'))
  c.box(1.4, 2.3, 0.14, 0, 0.1, 0.07, dark, dark)
  const doorGlass = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 2.05), glass)
  c.add(doorGlass.geometry, glass, new THREE.Matrix4().makeTranslation(0, 1.2, 0.16))
  c.box(3.0, 0.14, 1.5, 0, 2.55, 0.75, plain('#6b3b2a'), plain('#6b3b2a'))
  for (const sx of [-1.4, 1.4]) c.cyl(0.07, 0.07, 2.45, sx, 0.1, 1.4, plain('#d9d4c8'), 8)
  c.sign('Kaya Apartmanı', 2.8, 0.7, 0, 3.15, 0.1, 0)
  const lamp = new THREE.MeshBasicMaterial({ color: '#fff0c8', toneMapped: false })
  c.box(0.3, 0.1, 0.3, 0, 2.45, 0.8, lamp, lamp)
  const g = new THREE.Group()
  c.build(g, false)
  g.position.set(px, hf.at(px, pz), pz)
  g.rotation.y = rot
  const s = Math.sin(rot),
    co = Math.cos(rot)
  const toW = (lx: number, lz: number): [number, number] => [px + lx * co + lz * s, pz - lx * s + lz * co]
  const [doorX, doorZ] = toW(0, 1.2)
  const [exitX, exitZ] = toW(0, 2.4)
  const { g: interior, light } = buildInterior()
  return {
    group: g,
    interior,
    light,
    doorX,
    doorZ,
    exitX,
    exitZ,
    exitYaw: rot,
    inX: HOME.x + HOME.hw - 1.6,
    inZ: HOME.z + HOME.hd - 1.0,
    bedX: HOME.x - HOME.hw + 1.4,
    bedZ: HOME.z - HOME.hd + 1.6,
    leaveX: HOME.x + HOME.hw - 0.7,
    leaveZ: HOME.z + HOME.hd - 0.9,
    buildingIndex: best,
  }
}
