import { Glow, Lamp } from '../graphics/lightPool'
import { BAY } from './streetshops'
import * as THREE from 'three'
import { showCopies } from '../graphics/instances'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { AptBlock } from './buildings'
import type { Heightfield } from './data'
import type { BuildingIndex, RoadIndex } from './roadnet'
import { shared } from './shared'
import { Collector, plain } from './landmarkmodels'

export interface HouseDoor {
  x: number // the door itself
  z: number
  y: number
  nx: number // out of the building
  nz: number
  robbed?: boolean
}
const MAX = 90

/** real entrance doors on apartment blocks; the player can pick their locks */
export class HouseDoors {
  group = new THREE.Group()
  private cache = new Map<AptBlock, HouseDoor | null>()
  private near: HouseDoor[] = []
  private door: THREE.InstancedMesh
  private lamp: THREE.InstancedMesh
  /** the porch lamp of the closest door really lights the step */
  private glow = new Lamp('#ffd08a', 0, 9, 1.6)
  private lx = 1e9
  private lz = 1e9

  constructor(
    private blocks: AptBlock[],
    private hf: Heightfield,
    private roads: RoadIndex,
    private bIndex: BuildingIndex,
    private taken: { x: number; z: number }[],
  ) {
    const p: THREE.BufferGeometry[] = []
    const box = (w: number, h: number, d: number, x: number, y: number, z: number, hex: string) => {
      const g = new THREE.BoxGeometry(w, h, d).translate(x, y + h / 2, z)
      const c = new THREE.Color(hex)
      const a = new Float32Array(g.attributes.position.count * 3)
      for (let i = 0; i < a.length; i += 3) a.set([c.r, c.g, c.b], i)
      g.setAttribute('color', new THREE.BufferAttribute(a, 3))
      p.push(g)
    }
    box(2.5, 0.16, 1.5, 0, 0, 0.75, '#b5afa3')
    box(2.0, 0.14, 1.1, 0, 0.16, 0.55, '#c4beb2')
    for (const s of [-1, 1]) box(0.28, 2.75, 0.34, s * 1.0, 0.16, 0.15, '#d6cfc0')
    box(2.4, 0.34, 0.4, 0, 2.86, 0.17, '#d6cfc0')
    box(2.7, 0.1, 1.35, 0, 3.24, 0.66, '#5a4a3c')
    box(1.72, 2.6, 0.08, 0, 0.28, 0.06, '#1d2023')
    for (const s of [-1, 1]) {
      box(0.78, 2.42, 0.07, s * 0.41, 0.34, 0.12, '#4a2f22')
      box(0.46, 1.25, 0.03, s * 0.41, 1.3, 0.165, '#6f8791')
      for (let i = 0; i < 4; i++) box(0.02, 1.25, 0.03, s * 0.41 - 0.17 + i * 0.113, 1.3, 0.185, '#24282b')
      box(0.5, 0.55, 0.03, s * 0.41, 0.5, 0.165, '#5a3a2a')
      box(0.035, 0.42, 0.06, s * 0.09, 1.15, 0.2, '#c2a35a')
    }
    box(0.22, 0.42, 0.05, 1.0, 1.35, 0.33, '#9aa0a5')
    for (let i = 0; i < 5; i++) box(0.12, 0.035, 0.02, 1.0, 1.42 + i * 0.062, 0.36, '#e9e6dd')
    this.door = new THREE.InstancedMesh(mergeGeometries(p)!, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62 }), MAX)
    this.lamp = new THREE.InstancedMesh(new THREE.SphereGeometry(0.11, 10, 8).translate(0, 3.1, 0.7), new THREE.MeshBasicMaterial({ color: '#ffe0a0' }), MAX)
    for (const m of [this.door, this.lamp]) {
      m.frustumCulled = false
      m.count = 0
      m.receiveShadow = true
      this.group.add(m)
    }
    this.door.castShadow = true
    this.group.add(this.glow)
  }

  /** told about every entrance once its place is known */
  onDoor: ((x: number, z: number) => void) | null = null

  /** where a street door sits on this wall, in metres from its first corner */
  onWall(ax: number, az: number, bx: number, bz: number): number | null {
    const len = Math.hypot(bx - ax, bz - az)
    for (const b of this.blocks) {
      if (Math.abs(b.x - ax) > 60 || Math.abs(b.z - az) > 60) continue
      let d = this.cache.get(b)
      if (d === undefined) this.cache.set(b, (d = this.find(b)))
      if (!d) continue
      const t = ((d.x - ax) * (bx - ax) + (d.z - az) * (bz - az)) / len
      if (t > 0 && t < len && Math.abs((d.x - ax) * (bz - az) - (d.z - az) * (bx - ax)) / len < 0.3) return t
    }
    return null
  }

  private find(b: AptBlock): HouseDoor | null {
    let best: HouseDoor | null = null,
      bs = 1e9
    for (let w = 0; w < b.walls.length; w += 5) {
      const [ax, az, bx, bz, u0] = b.walls.slice(w, w + 5)
      const len = Math.hypot(bx - ax, bz - az)
      if (len < 4.5) continue
      const nx = (bz - az) / len,
        nz = -(bx - ax) / len
      // the entrance takes the place of one whole shop
      const bays: number[] = []
      for (let k = Math.ceil(u0 / BAY - 1e-3); (k + 1) * BAY <= u0 + len + 1e-3; k++) bays.push(((k + 0.5) * BAY - u0) / len)
      for (const t of bays.length ? bays : [0.5, 0.28, 0.72]) {
        const x = ax + (bx - ax) * t,
          z = az + (bz - az) * t
        if (this.bIndex.insideAny(x + nx * 1.6, z + nz * 1.6) || this.taken.some((s) => Math.abs(s.x - x) < 6 && Math.abs(s.z - z) < 6)) continue
        const cl = this.roads.clearance(x + nx * 2, z + nz * 2, 40)
        if (cl < 0.5) continue
        const sc = Math.min(cl, 60) + Math.abs(t - 0.5) * 4 - Math.min(len, 14) * 0.3
        if (sc < bs) {
          bs = sc
          best = { x, z, y: this.hf.at(x + nx * 0.8, z + nz * 0.8), nx, nz }
        }
      }
    }
    if (best) this.onDoor?.(best.x, best.z)
    return best
  }

  update(cam: THREE.Vector3) {
    const n = this.near[0] && this.near.reduce((a, b) => (Math.hypot(b.x - cam.x, b.z - cam.z) < Math.hypot(a.x - cam.x, a.z - cam.z) ? b : a))
    this.glow.intensity = n ? shared.uNight.value * 9 : 0
    if (n) this.glow.position.set(n.x + n.nx * 1.1, n.y + 2.95, n.z + n.nz * 1.1)
    if (Math.hypot(cam.x - this.lx, cam.z - this.lz) < 10) return
    this.lx = cam.x
    this.lz = cam.z
    const l: [number, AptBlock][] = []
    for (const b of this.blocks) {
      const d = Math.hypot(b.x - cam.x, b.z - cam.z)
      if (d < 150) l.push([d, b])
    }
    l.sort((a, b) => a[0] - b[0])
    this.near.length = 0
    const m = new THREE.Matrix4()
    for (const [, b] of l) {
      if (this.near.length >= MAX) break
      let d = this.cache.get(b)
      if (d === undefined) this.cache.set(b, (d = this.find(b)))
      if (!d) continue
      m.makeRotationY(Math.atan2(d.nx, d.nz)).setPosition(d.x, d.y, d.z)
      this.door.setMatrixAt(this.near.length, m)
      this.lamp.setMatrixAt(this.near.length, m)
      this.near.push(d)
    }
    showCopies(this.door, this.near.length)
    showCopies(this.lamp, this.near.length)
  }
  at(x: number, z: number, r: number): HouseDoor | null {
    return this.near.find((d) => Math.hypot(d.x + d.nx * 0.9 - x, d.z + d.nz * 0.9 - z) < r) ?? null
  }
  /** entrances drawn by lot among the blocks that pass the test: flats and shops on offer */
  lot(n: number, rnd: () => number, ok: (b: { x: number; z: number }) => boolean): (HouseDoor & { floors: number })[] {
    const out: (HouseDoor & { floors: number })[] = []
    for (let i = 0; i < n * 60 && out.length < n; i++) {
      const b = this.blocks[Math.floor(rnd() * this.blocks.length)]
      if (!b || !ok(b)) continue
      let d = this.cache.get(b)
      if (d === undefined) this.cache.set(b, (d = this.find(b)))
      if (d && !out.some((o) => o.x === d.x && o.z === d.z)) out.push(Object.assign({ floors: b.floors }, d))
    }
    return out
  }
  /** a door some way off, for the burglar who comes running out */
  random(x: number, z: number, lo: number, hi: number): HouseDoor | null {
    const c = this.near.filter((d) => Math.hypot(d.x - x, d.z - z) > lo && Math.hypot(d.x - x, d.z - z) < hi)
    return c[Math.floor(Math.random() * c.length)] ?? null
  }
}

/** the flat that gets burgled: living room on the left, bedroom behind the wall on the right */
export const FLAT = { x: 7400, z: 7000, hw: 5.6, hd: 4, h: 2.8, wall: 1.2, gap0: 0.6, gap1: 2.4 }

export interface Loot {
  id: string
  n: string
  v: number
  x: number
  z: number
  mesh: THREE.Group
}
export interface FlatInfo {
  group: THREE.Group
  loot: Loot[]
  inX: number
  inZ: number
  outX: number
  outZ: number
}

export function buildFlat(): FlatInfo {
  const { hw, hd, h, wall, gap0, gap1 } = FLAT
  const g = new THREE.Group()
  const c = new Collector()
  const paint = plain('#b9c2b4', 0.95),
    floor = plain('#8a6240', 0.55),
    ceil = plain('#ece9e1', 0.95),
    wood = plain('#5d3d25', 0.6),
    pale = plain('#d9cbb2', 0.8),
    sofa = plain('#6a6f63', 0.95),
    dark = plain('#1b1d20', 0.5),
    white = plain('#f0ede6', 0.9)
  c.box(hw * 2, 0.1, hd * 2, 0, -0.1, 0, floor, floor)
  for (let i = 0; i < 26; i++) c.box(hw * 2, 0.004, 0.012, 0, 0, -hd + i * 0.31, wood, wood)
  c.box(hw * 2, 0.1, hd * 2, 0, h, 0, ceil, ceil)
  c.box(hw * 2, h, 0.15, 0, 0, -hd - 0.08, paint, paint)
  c.box(hw * 2, h, 0.15, 0, 0, hd + 0.08, paint, paint)
  c.box(0.15, h, hd * 2, -hw - 0.08, 0, 0, paint, paint)
  c.box(0.15, h, hd * 2, hw + 0.08, 0, 0, paint, paint)
  // partition with a doorway
  c.box(0.12, h, gap0 + hd, wall, 0, (gap0 - hd) / 2, white, white)
  c.box(0.12, h, hd - gap1, wall, 0, (gap1 + hd) / 2, white, white)
  c.box(0.12, h - 2.1, gap1 - gap0, wall, 2.1, (gap0 + gap1) / 2, white, white)
  // living room
  const rug = plain('#7d2a26', 1)
  c.box(2.8, 0.015, 2.0, -2.4, 0.005, 0, rug, rug)
  c.box(2.4, 0.02, 1.6, -2.4, 0.005, 0, plain('#c9a86a', 1), plain('#c9a86a', 1))
  c.box(2.4, 0.42, 0.85, -2.4, 0, 1.9, sofa, sofa)
  c.box(2.4, 0.5, 0.22, -2.4, 0.42, 2.25, sofa, sofa)
  for (const s of [-1.1, 1.1]) c.box(0.2, 0.62, 0.85, -2.4 + s, 0, 1.9, sofa, sofa)
  c.box(1.1, 0.06, 0.6, -2.4, 0.4, 0.1, wood, wood)
  for (const sx of [-0.45, 0.45]) for (const sz of [-0.2, 0.2]) c.box(0.05, 0.4, 0.05, -2.4 + sx, 0, 0.1 + sz, wood, wood)
  c.box(2.4, 0.5, 0.45, -2.4, 0, -hd + 0.3, wood, wood)
  c.box(0.9, 2.0, 0.4, -4.9, 0, -hd + 0.28, wood, wood)
  for (let r = 0; r < 4; r++) for (let i = 0; i < 9; i++) c.box(0.06, 0.26 + (i % 3) * 0.03, 0.2, -5.25 + i * 0.085, 0.2 + r * 0.46, -hd + 0.5, plain(['#7a2a2a', '#2d4a6b', '#c9b27a', '#3f5d43'][(i + r) % 4], 0.8), pale)
  c.box(1.3, 0.05, 0.8, -4.6, 0.72, 0.9, wood, wood)
  for (const s of [-0.5, 0.5]) c.box(0.06, 0.72, 0.06, -4.6 + s, 0, 0.9, wood, wood)
  for (const s of [-1, 1]) c.box(0.4, 0.45, 0.4, -4.6, 0, 0.9 + s * 0.7, pale, pale)
  // bedroom with the owner asleep under the quilt
  c.box(1.8, 0.35, 2.1, 4.4, 0, -hd + 1.2, wood, wood)
  c.box(1.7, 0.2, 2.0, 4.4, 0.35, -hd + 1.2, white, white)
  c.box(1.9, 1.0, 0.1, 4.4, 0, -hd + 0.1, wood, wood)
  c.add(new THREE.SphereGeometry(0.5, 20, 12).scale(0.85, 0.42, 1.7), plain('#47618a', 0.95), c.place(4.1, 0.6, -hd + 1.5))
  c.add(new THREE.SphereGeometry(0.13, 14, 10), plain('#c99b77', 0.6), c.place(4.1, 0.68, -hd + 0.5))
  c.add(new THREE.SphereGeometry(0.14, 14, 10).scale(1, 0.8, 1), plain('#2a1c14', 0.8), c.place(4.1, 0.72, -hd + 0.44))
  c.box(0.6, 0.12, 0.38, 4.1, 0.55, -hd + 0.42, white, white)
  c.box(0.5, 0.5, 0.4, 3.1, 0, -hd + 0.3, wood, wood)
  c.box(0.55, 2.1, 1.7, hw - 0.3, 0, 1.6, wood, wood)
  c.box(1.2, 0.8, 0.45, 2.4, 0, hd - 0.3, wood, wood)
  c.box(0.9, 0.9, 0.03, 2.4, 1.1, hd - 0.05, plain('#a9bcc6', 0.05, 0.9), wood)
  // window with moonlight, exit door
  const moon = new THREE.MeshBasicMaterial({ color: '#7f9cc9' })
  c.box(0.04, 1.3, 1.8, -hw + 0.02, 1.0, -1.2, moon, moon)
  c.box(0.06, 1.3, 0.06, -hw + 0.03, 1.0, -1.2, white, white)
  c.box(1.0, 2.1, 0.08, -0.2, 0, hd - 0.02, plain('#4a2f1e', 0.5), wood)
  c.box(0.08, 0.08, 0.1, 0.15, 1.0, hd - 0.1, plain('#c9a24a', 0.3, 0.8), wood)
  c.build(g, false)

  const loot: Loot[] = []
  const put = (id: string, n: string, v: number, x: number, z: number, make: (q: Collector) => void, sx = x, sz = z) => {
    const q = new Collector()
    make(q)
    const m = new THREE.Group()
    q.build(m, false)
    g.add(m)
    loot.push({ id, n, v, x: FLAT.x + sx, z: FLAT.z + sz, mesh: m })
  }
  const screen = new THREE.MeshStandardMaterial({ color: '#0c0e12', roughness: 0.08, metalness: 0.4 })
  const gold = plain('#d9a92c', 0.22, 0.95)
  put('tv', 'Televizyon', 1400, -2.4, -hd + 0.3, (q) => {
    q.box(1.5, 0.86, 0.06, -2.4, 0.62, -hd + 0.28, screen, dark)
    q.box(0.5, 0.12, 0.2, -2.4, 0.5, -hd + 0.28, dark, dark)
  }, -2.4, -hd + 1.0)
  put('konsol', 'Oyun konsolu', 1300, -3.4, -hd + 0.3, (q) => q.box(0.3, 0.1, 0.28, -3.35, 0.5, -hd + 0.32, white, dark), -3.6, -hd + 1.0)
  put('laptop', 'Dizüstü bilgisayar', 1900, -4.6, 0.9, (q) => {
    q.box(0.36, 0.02, 0.25, -4.6, 0.77, 0.9, plain('#9aa0a6', 0.35, 0.7), dark)
    q.add(new THREE.BoxGeometry(0.36, 0.24, 0.015), screen, q.place(-4.6, 0.9, 0.76, 0, -0.2))
  }, -3.8, 0.9)
  put('tablet', 'Tablet', 1100, -2.4, 0.1, (q) => q.box(0.26, 0.012, 0.19, -2.5, 0.46, 0.1, dark, screen, 0.3), -2.4, 0.75)
  put('altin', 'Altın bilezikler', 3200, 3.1, -hd + 0.3, (q) => {
    for (let i = 0; i < 4; i++) q.add(new THREE.TorusGeometry(0.045, 0.008, 8, 20), gold, q.place(3.05 + (i % 2) * 0.09, 0.51 + i * 0.012, -hd + 0.3, 0, Math.PI / 2))
  }, 2.9, -hd + 1.0)
  put('saat', 'Antika saat', 900, 2.4, hd - 0.3, (q) => {
    q.box(0.22, 0.3, 0.14, 2.1, 0.8, hd - 0.3, wood, wood)
    q.add(new THREE.CylinderGeometry(0.08, 0.08, 0.02, 20), gold, q.place(2.1, 0.97, hd - 0.38, 0, Math.PI / 2))
  }, 2.2, hd - 1.0)
  put('nakit', 'Zarftaki nakit', 700, 2.8, hd - 0.3, (q) => q.box(0.2, 0.03, 0.11, 2.75, 0.8, hd - 0.32, plain('#5f8f62', 0.8), plain('#cfe0c4', 0.8), 0.2), 2.9, hd - 1.0)

  const l1 = new Lamp('#a9c4f0', 9, 14, 1.5)
  l1.position.set(-hw + 1, 2.0, -1.2)
  const l2 = new Lamp('#ffb765', 3.2, 8, 1.7)
  l2.position.set(3.1, 1.3, -hd + 0.6)
  g.add(l1, l2, new Glow('#a9bbdd', '#6a584a', 1.0))
  g.position.set(FLAT.x, 0, FLAT.z)
  g.visible = false
  return { group: g, loot, inX: FLAT.x - 0.2, inZ: FLAT.z + hd - 2.9, outX: FLAT.x - 0.2, outZ: FLAT.z + hd - 0.6 }
}
