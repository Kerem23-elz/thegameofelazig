import * as THREE from 'three'
import { buildCarProxy, SPECS } from './carmodel'
import { carGloss } from '../graphics/carMaterials'
import { mulberry, type Heightfield, type RoadData } from './data'
import type { BuildingIndex, NavGraph, RoadIndex } from './roadnet'
import type { Vehicle } from './vehicle'
import { simplify } from '../graphics/simplify'

export interface KerbCar {
  x: number
  z: number
  y: number
  psi: number
  pitch: number
  roll: number
  spec: string
  color: string
  gone: boolean
}
const KINDS = ['egea', 'clio', 'corolla', 'sahin', 'doblo', 'passat']
const COLORS = ['#e8e8e6', '#e8e8e6', '#dfe0de', '#a9adb1', '#8b9095', '#54585d', '#2a2c30', '#17181b', '#17181b', '#7a1a1c', '#1f3354', '#5b6b52', '#6d5a48', '#24405e']
const CELL = 160
const MAX = 70
/** metres within which a parked car is drawn in full; beyond it a copy with a tenth of the triangles is enough */
const FULL = 26

/** Rows of cars parked along the kerbs of residential streets: instanced, solid, and each one can be stolen. */
export class KerbCars {
  group = new THREE.Group()
  radius = 130
  private cells = new Map<string, KerbCar[]>()
  private meshes: THREE.InstancedMesh[][] = []
  private near: KerbCar[] = []
  private lx = 1e9
  private lz = 1e9
  total = 0

  /** no parking around entrances and stalls */
  clear(x: number, z: number, r: number) {
    for (const [k, l] of this.cells) {
      const n = l.filter((c) => Math.hypot(c.x - x, c.z - z) > r)
      this.total -= l.length - n.length
      if (n.length !== l.length) this.cells.set(k, n)
    }
  }
  constructor(roads: RoadData[], hf: Heightfield, graph: NavGraph, roadIndex: RoadIndex, bIndex: BuildingIndex) {
    const rnd = mulberry(4242)
    // keep junctions clear
    const nodes = new Map<string, [number, number]>()
    for (let i = 0; i < graph.xs.length; i++) if (new Set(graph.adj[i].map((e) => e.to)).size > 2) nodes.set(Math.round(graph.xs[i] / 12) + ',' + Math.round(graph.zs[i] / 12), [graph.xs[i], graph.zs[i]])
    const junction = (x: number, z: number) => {
      const a = Math.round(x / 12),
        b = Math.round(z / 12)
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
        const n = nodes.get(a + i + ',' + (b + j))
        if (n && Math.hypot(n[0] - x, n[1] - z) < 8.5) return true
      }
      return false
    }
    roads.forEach((r, ri) => {
      if (r.b || r.u || r.c < 3 || r.c > 4) return
      const off = r.w / 2 + 0.3
      const lift = 0.125 + (5 - r.c) * 0.02 // two wheels on the kerb
      const main = rnd() < 0.5 ? 1 : -1
      for (let i = 0; i + 3 < r.p.length; i += 2) {
        const ax = r.p[i],
          az = r.p[i + 1],
          len = Math.hypot(r.p[i + 2] - ax, r.p[i + 3] - az)
        if (len < 12) continue
        const dx = (r.p[i + 2] - ax) / len,
          dz = (r.p[i + 3] - az) / len
        for (const side of [1, -1]) {
          const fill = side === main ? 0.8 : 0.5
          for (let s = 4; s < len - 4; s += 5.7) {
            if (rnd() > fill) continue
            const x = ax + dx * s - dz * side * off,
              z = az + dz * s + dx * side * off
            if (junction(x, z) || bIndex.insideAny(x, z) || !bIndex.resolve(x, z, 14)) continue
            if (hf.inLake(x, z, 20)) continue
            // no other street, tree or pole in the way
            if (roadIndex.roadIdx(x + -dz * side * 1.2, z + dx * side * 1.2, 0) !== ri && roadIndex.roadIdx(x + -dz * side * 1.2, z + dx * side * 1.2, 0) >= 0) continue
            if ([-1.4, 0, 1.4].some((o) => bIndex.resolve(x + dx * o, z + dz * o, 1))) continue
            const h = (u: number, v: number) => hf.at(x + dx * u - dz * v, z + dz * u + dx * v)
            const hF = h(1.3, 0),
              hB = h(-1.3, 0)
            const c: KerbCar = {
              x: x + (rnd() - 0.5) * 0.15,
              z: z + (rnd() - 0.5) * 0.15,
              y: (hF + hB) / 2 + lift,
              psi: Math.atan2(dx * side, dz * side) + (rnd() - 0.5) * 0.06 + (rnd() < 0.12 ? Math.PI : 0),
              pitch: 0,
              roll: 0,
              spec: KINDS[Math.floor(rnd() * KINDS.length)],
              color: COLORS[Math.floor(rnd() * COLORS.length)],
              gone: false,
            }
            const fx = Math.sin(c.psi),
              fz = Math.cos(c.psi)
            c.pitch = -Math.atan2(hf.at(x + fx * 1.3, z + fz * 1.3) - hf.at(x - fx * 1.3, z - fz * 1.3), 2.6)
            c.roll = Math.atan2(hf.at(x + fz * 0.8, z - fx * 0.8) - hf.at(x - fz * 0.8, z + fx * 0.8), 1.6)
            const k = Math.floor(x / CELL) + ',' + Math.floor(z / CELL)
            const l = this.cells.get(k)
            if (l) l.push(c)
            else this.cells.set(k, [c])
            this.total++
          }
        }
      }
    })
    const paint = carGloss(new THREE.MeshPhysicalMaterial({ metalness: 0.42, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.03 }), 'paint')
    paint.userData.noOv = true
    const glass = carGloss(new THREE.MeshStandardMaterial({ color: '#0b0f13', metalness: 0.55, roughness: 0.05 }), 'glass')
    glass.userData.noOv = true
    const rest = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.3 })
    rest.userData.noOv = true
    const full = KINDS.map((id) => buildCarProxy(SPECS[id]))
    const far = full.map((g) => ({ paint: simplify(g.paint, 0.15), glass: simplify(g.glass, 0.15), rest: simplify(g.rest, 0.16) }))
    for (const g of [...full, ...far]) {
      this.meshes.push(
        [g.paint, g.glass, g.rest].map((geo, i) => {
          const im = new THREE.InstancedMesh(geo, [paint, glass, rest][i], MAX)
          im.count = 0
          im.frustumCulled = false
          im.castShadow = i < 2
          im.receiveShadow = true
          this.group.add(im)
          return im
        }),
      )
    }
  }

  update(cam: THREE.Vector3, force = false) {
    this.group.visible = this.radius > 0
    if (!this.radius || (!force && Math.hypot(cam.x - this.lx, cam.z - this.lz) < 8)) return
    this.lx = cam.x
    this.lz = cam.z
    const list: [number, KerbCar][] = []
    const n = Math.ceil(this.radius / CELL)
    const ci = Math.floor(cam.x / CELL),
      cj = Math.floor(cam.z / CELL)
    for (let i = -n; i <= n; i++)
      for (let j = -n; j <= n; j++)
        for (const c of this.cells.get(ci + i + ',' + (cj + j)) ?? []) {
          const d = Math.hypot(c.x - cam.x, c.z - cam.z)
          if (!c.gone && d < this.radius) list.push([d, c])
        }
    list.sort((a, b) => a[0] - b[0])
    this.near = list.filter((q) => q[0] < 45).map((q) => q[1])
    const count = this.meshes.map(() => 0)
    const m = new THREE.Matrix4(),
      e = new THREE.Euler(),
      col = new THREE.Color()
    for (const [d, c] of list) {
      const k = KINDS.indexOf(c.spec) + (d > FULL ? KINDS.length : 0)
      if (count[k] >= MAX) continue
      m.makeRotationFromEuler(e.set(c.pitch, c.psi, c.roll, 'YXZ')).setPosition(c.x, c.y, c.z)
      for (const im of this.meshes[k]) im.setMatrixAt(count[k], m)
      this.meshes[k][0].setColorAt(count[k]++, col.set(c.color))
    }
    this.meshes.forEach((set, k) => {
      for (const im of set) {
        im.count = count[k]
        im.instanceMatrix.needsUpdate = true
        if (im.instanceColor) im.instanceColor.needsUpdate = true
      }
    })
  }

  private hull(c: KerbCar, x: number, z: number) {
    const dx = x - c.x,
      dz = z - c.z
    const s = SPECS[c.spec]
    const lz = dx * Math.sin(c.psi) + dz * Math.cos(c.psi),
      lx = dx * Math.cos(c.psi) - dz * Math.sin(c.psi)
    return Math.hypot(Math.max(0, Math.abs(lx) - s.width / 2), Math.max(0, Math.abs(lz) - s.length / 2))
  }
  /** closest parked car whose bodywork is within reach */
  closest(x: number, z: number, reach: number): { car: KerbCar; d: number } | null {
    let best: { car: KerbCar; d: number } | null = null
    for (const c of this.near) {
      if (c.gone || Math.abs(c.x - x) > 6 || Math.abs(c.z - z) > 6) continue
      const d = this.hull(c, x, z)
      if (d < (best?.d ?? reach)) best = { car: c, d }
    }
    return best
  }
  take(c: KerbCar) {
    c.gone = true
    this.update(new THREE.Vector3(this.lx, 0, this.lz), true)
  }
  /** a moving car runs into the parked ones */
  collide(v: Vehicle) {
    const vx = Math.sin(v.psi),
      vz = Math.cos(v.psi)
    for (const c of this.near) {
      if (c.gone || Math.abs(c.x - v.x) > 8 || Math.abs(c.z - v.z) > 8) continue
      const cx = Math.sin(c.psi),
        cz = Math.cos(c.psi)
      const R = SPECS[c.spec].width / 2
      const reach = SPECS[c.spec].length / 2 - R
      for (const o of v.offsets) {
        const px = v.x + vx * o,
          pz = v.z + vz * o
        const t = Math.max(-reach, Math.min(reach, (px - c.x) * cx + (pz - c.z) * cz))
        const qx = c.x + cx * t,
          qz = c.z + cz * t
        const d = Math.hypot(px - qx, pz - qz)
        const r = R + v.radius
        if (d >= r || d < 1e-3) continue
        const nx = (px - qx) / d,
          nz = (pz - qz) / d
        v.applyContact(null, nx, nz, qx + nx * R, qz + nz * R, r - d, 0.2)
      }
    }
  }
  /** pushes a walking person out of the bodywork */
  push(x: number, z: number, r: number): [number, number] {
    for (const c of this.near) {
      if (c.gone || Math.abs(c.x - x) > 5 || Math.abs(c.z - z) > 5) continue
      const cx = Math.sin(c.psi),
        cz = Math.cos(c.psi)
      const R = SPECS[c.spec].width / 2
      const reach = SPECS[c.spec].length / 2 - R
      const t = Math.max(-reach, Math.min(reach, (x - c.x) * cx + (z - c.z) * cz))
      const dx = x - c.x - cx * t,
        dz = z - c.z - cz * t
      const d = Math.hypot(dx, dz)
      if (d < R + r && d > 1e-3) {
        x += (dx / d) * (R + r - d)
        z += (dz / d) * (R + r - d)
      }
    }
    return [x, z]
  }
}
