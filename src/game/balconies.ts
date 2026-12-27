import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { AptBlock } from './buildings'
import { shared } from './shared'
import type { BuildingIndex } from './roadnet'

const CELL = 3.4
const FLOOR = 3.0
const MAX = 3600

interface Slot {
  x: number
  z: number
  ry: number
  ys: number[]
}
const box = (w: number, h: number, d: number, x: number, y: number, z: number) => new THREE.BoxGeometry(w, h, d).translate(x, y, z)

/**
 * Real balconies for apartment blocks close to the camera. The facade shader paints the same balcony columns
 * for far buildings, so the 3D ones only need to exist within a couple of streets (one set of instanced meshes).
 */
export class Balconies {
  group = new THREE.Group()
  radius = 130
  private slots = new Map<AptBlock, Slot[]>()
  private slab: THREE.InstancedMesh
  private rail: THREE.InstancedMesh
  private stuff: THREE.InstancedMesh
  private lx = 1e9
  private lz = 1e9

  constructor(
    private blocks: AptBlock[],
    private bIndex: BuildingIndex,
  ) {
    const slabG = mergeGeometries([box(3.1, 0.16, 1.2, 0, 0, 0.6), box(3.1, 0.34, 0.08, 0, 0.24, 1.16), box(0.08, 0.34, 1.2, -1.51, 0.24, 0.6), box(0.08, 0.34, 1.2, 1.51, 0.24, 0.6)])!
    const bars: THREE.BufferGeometry[] = [box(3.1, 0.05, 0.06, 0, 1.06, 1.16), box(0.06, 0.05, 1.2, -1.51, 1.06, 0.6), box(0.06, 0.05, 1.2, 1.51, 1.06, 0.6)]
    for (let i = 0; i < 9; i++) bars.push(box(0.03, 0.64, 0.03, -1.48 + i * 0.37, 0.73, 1.16))
    const railG = mergeGeometries(bars)!
    // washing line, chair and flower pots: shown on some balconies only
    const stuffG = mergeGeometries([box(0.5, 0.55, 0.02, -0.75, 1.55, 1.0), box(0.42, 0.7, 0.02, -0.15, 1.48, 1.0), box(0.5, 0.45, 0.02, 0.5, 1.6, 1.0), box(2.6, 0.015, 0.015, 0, 1.84, 1.0)])!
    const mk = (g: THREE.BufferGeometry, m: THREE.Material, shadow: boolean) => {
      const im = new THREE.InstancedMesh(g, m, MAX)
      im.count = 0
      im.frustumCulled = false
      im.castShadow = shadow
      im.receiveShadow = true
      this.group.add(im)
      return im
    }
    this.slab = mk(slabG, new THREE.MeshStandardMaterial({ roughness: 0.88 }), true)
    this.rail = mk(railG, new THREE.MeshStandardMaterial({ color: '#3a3f45', roughness: 0.5, metalness: 0.6 }), false)
    this.stuff = mk(stuffG, new THREE.MeshStandardMaterial({ roughness: 0.95, side: THREE.DoubleSide }), false)
  }

  private hidden = new Set<string>()
  /** leave a wall without 3D balconies (it shows a real photo) */
  hideWall(ax: number, az: number, bx: number, bz: number, hide: boolean) {
    const k = ax + ',' + az + ',' + bx + ',' + bz
    if (hide) this.hidden.add(k)
    else if (!this.hidden.delete(k)) return
    this.slots.clear()
    this.lx = 1e9
  }

  /** same column rule as the shader: fract(cell * phi + seed * 7.31) > 0.45 */
  private build(b: AptBlock): Slot[] {
    const out: Slot[] = []
        for (let w = 0; w < b.walls.length; w += 5) {
      const [ax, az, bx, bz, u0] = b.walls.slice(w, w + 5)
      const len = Math.hypot(bx - ax, bz - az)
      if (len < 3.6 || this.hidden.has(ax + ',' + az + ',' + bx + ',' + bz)) continue
      const dx = (bx - ax) / len,
        dz = (bz - az) / len
      const nx = dz,
        nz = -dx
      for (let c = Math.ceil(u0 / CELL); (c + 1) * CELL <= u0 + len; c++) {
        const k = c * 0.61803399 + b.seed * 7.31
        if (k - Math.floor(k) < 0.45) continue
        const t = (c + 0.5) * CELL - u0
        const x = ax + dx * t,
          z = az + dz * t
        // blind walls against a neighbour get none
        if (this.bIndex.insideAny(x + nx * 1.4, z + nz * 1.4)) continue
        const ys: number[] = []
        for (let f = 1; f + 0.5 <= b.floors; f++) ys.push(b.g + f * FLOOR)
        out.push({ x, z, ry: Math.atan2(nx, nz), ys })
      }
    }
    return out
  }

  update(cam: THREE.Vector3) {
    this.group.visible = this.radius > 0
    shared.uBal.value = this.radius
    if (!this.radius || Math.hypot(cam.x - this.lx, cam.z - this.lz) < 12) return
    this.lx = cam.x
    this.lz = cam.z
    const near: [number, AptBlock][] = []
    for (const b of this.blocks) {
      const d = Math.hypot(b.x - cam.x, b.z - cam.z)
      if (d < this.radius) near.push([d, b])
    }
    near.sort((p, q) => p[0] - q[0])
    const m = new THREE.Matrix4(),
      p = new THREE.Vector3(),
      q = new THREE.Quaternion(),
      s = new THREE.Vector3(1, 1, 1),
      up = new THREE.Vector3(0, 1, 0),
      col = new THREE.Color()
    const cloth = ['#d8dfe6', '#c25b4e', '#4f7fae', '#e3c86a', '#7a9c6b', '#e9e4da']
    let n = 0,
      st = 0
    for (const [, b] of near) {
      let sl = this.slots.get(b)
      if (!sl) this.slots.set(b, (sl = this.build(b)))
      for (const o of sl)
        for (let f = 0; f < o.ys.length; f++) {
          if (n >= MAX) break
          m.compose(p.set(o.x, o.ys[f], o.z), q.setFromAxisAngle(up, o.ry), s)
          this.slab.setMatrixAt(n, m)
          this.slab.setColorAt(n, col.set(b.color).lerp(new THREE.Color('#ffffff'), 0.22))
          this.rail.setMatrixAt(n, m)
          const r = Math.abs(Math.sin(o.x * 12.9 + o.z * 7.3 + f * 4.1))
          if (r > 0.72) {
            this.stuff.setMatrixAt(st, m)
            this.stuff.setColorAt(st++, col.set(cloth[Math.floor(r * 977) % cloth.length]))
          }
          n++
        }
    }
    this.slab.count = this.rail.count = n
    this.stuff.count = st
    for (const im of [this.slab, this.rail, this.stuff]) {
      im.instanceMatrix.needsUpdate = true
      if (im.instanceColor) im.instanceColor.needsUpdate = true
    }
  }
}
