import * as THREE from 'three'
import type { CarModel } from './carmodel'

/** outline of the driver's door in the space of the body */
export interface DoorSpec {
  f: number // front edge, where the hinges are
  b: number // rear edge with the lock
  yb: number
  belt: number
  top: number
  w: number // half the width of the car
  tumble: number
  a: [number, number, number, number] | null // z, y at the foot and at the head of the windscreen pillar
}

const N = 6
/** the six planes round the door, in the space of the body; normals point into it */
const planes = Array.from({ length: N }, () => new THREE.Plane())
const own = Array.from({ length: N }, () => new THREE.Plane())

/** grows with the corners that the cut adds */
class Pool {
  arr: number[] = []
  count = 0
}
/**
 * Splits a skin along the planes: what lies between all of them, and the rest. Triangles on a border are divided exactly, so both halves
 * fit together again. The materials stay as they are; nothing new has to be translated for the graphics card.
 */
function split(g: THREE.BufferGeometry): { rest: THREE.BufferGeometry; leaf: THREE.BufferGeometry } | null {
  const names = Object.keys(g.attributes)
  const at = names.map((n) => g.attributes[n] as THREE.BufferAttribute)
  if (at.some((a) => !a.isBufferAttribute)) return null
  const pos = at[names.indexOf('position')].array
  const V = at[names.indexOf('position')].count
  // how far every corner is inside each plane
  const dist = new Float32Array(V * N)
  const all = new Uint8Array(V) // 1 inside all, 2.. outside of plane (n - 2)
  for (let i = 0; i < V; i++) {
    const x = pos[i * 3],
      y = pos[i * 3 + 1],
      z = pos[i * 3 + 2]
    let o = 1
    for (let k = 0; k < N; k++) {
      const p = own[k]
      const d = (dist[i * N + k] = p.normal.x * x + p.normal.y * y + p.normal.z * z + p.constant)
      if (d < 0) o |= 2 << k
    }
    all[i] = o
  }
  const ix = g.index?.array
  const total = ix ? ix.length : V
  const pools = at.map(() => new Pool())
  let extra = 0
  // a corner: its number, or a mixture of two older ones, kept as a new number
  const D: number[] = []
  const from = (i: number, k: number) => (i < V ? dist[i * N + k] : D[(i - V) * N + k])
  const val = (a: number, i: number, c: number) => {
    const n = at[a].itemSize
    return i < V ? at[a].array[i * n + c] : pools[a].arr[(i - V) * n + c]
  }
  const between = (i: number, j: number, t: number) => {
    for (let a = 0; a < at.length; a++) for (let c = 0; c < at[a].itemSize; c++) pools[a].arr.push(val(a, i, c) + (val(a, j, c) - val(a, i, c)) * t)
    for (let k = 0; k < N; k++) D.push(from(i, k) + (from(j, k) - from(i, k)) * t)
    return V + extra++
  }
  const groups = g.groups.length ? g.groups : [{ start: 0, count: total, materialIndex: 0 }]
  const rest: number[] = [],
    leaf: number[] = []
  const gr: [number, number, number][] = [],
    gl: [number, number, number][] = []
  const fan = (to: number[], p: number[]) => {
    for (let i = 2; i < p.length; i++) to.push(p[0], p[i - 1], p[i])
  }
  for (const q of groups) {
    const r0 = rest.length,
      l0 = leaf.length
    for (let t = q.start; t < Math.min(total, q.start + q.count); t += 3) {
      const a = ix ? ix[t] : t,
        b = ix ? ix[t + 1] : t + 1,
        c = ix ? ix[t + 2] : t + 2
      const A = all[a],
        B = all[b],
        C = all[c]
      if (A & B & C & ~1) {
        rest.push(a, b, c)
        continue
      }
      if (A === 1 && B === 1 && C === 1) {
        leaf.push(a, b, c)
        continue
      }
      let poly = [a, b, c]
      for (let k = 0; k < N && poly.length; k++) {
        const ins: number[] = [],
          out: number[] = []
        for (let i = 0; i < poly.length; i++) {
          const u = poly[i],
            w = poly[(i + 1) % poly.length],
            du = from(u, k),
            dw = from(w, k)
          ;(du >= 0 ? ins : out).push(u)
          if (du >= 0 !== dw >= 0) {
            const m = between(u, w, du / (du - dw))
            ins.push(m)
            out.push(m)
          }
        }
        fan(rest, out)
        poly = ins
      }
      fan(leaf, poly)
    }
    gr.push([r0, rest.length - r0, q.materialIndex ?? 0])
    gl.push([l0, leaf.length - l0, q.materialIndex ?? 0])
  }
  if (!leaf.length) return null
  const R = new THREE.BufferGeometry(),
    L = new THREE.BufferGeometry()
  names.forEach((n, a) => {
    const src = at[a],
      arr = new (src.array.constructor as Float32ArrayConstructor)((V + extra) * src.itemSize)
    arr.set(src.array)
    arr.set(pools[a].arr, V * src.itemSize)
    const b = new THREE.BufferAttribute(arr, src.itemSize, src.normalized)
    R.setAttribute(n, b)
    L.setAttribute(n, b)
  })
  R.setIndex(rest)
  L.setIndex(leaf)
  if (g.groups.length) {
    for (const [o, n, m] of gr) if (n) R.addGroup(o, n, m)
    for (const [o, n, m] of gl) if (n) L.addGroup(o, n, m)
  }
  return { rest: R, leaf: L }
}
const edgeMat = new THREE.MeshStandardMaterial({ color: '#15171a', roughness: 0.8 })

/**
 * A door that really opens. The bodies are one skin from bumper to bumper, so the door is cut out of it with six planes when
 * somebody takes the handle, and hung on its hinges. The cut costs a few milliseconds, once.
 * Nothing of this is there while the door is shut.
 */
export class CarDoor {
  /** opening, radians */
  angle = 0
  private model: CarModel | null = null
  private spec: DoorSpec | null = null
  private leaf = new THREE.Group()
  private frame = new THREE.Group()
  private swapped: [THREE.Mesh, THREE.BufferGeometry][] = []
  private m = new THREE.Matrix4()

  /** the door of this car, or null when it has none that could open */
  static of(model: CarModel): DoorSpec | null {
    return (model.body.userData.door as DoorSpec) ?? null
  }

  private meshes(model: CarModel, d: DoorSpec): THREE.Mesh[] {
    const out: THREE.Mesh[] = []
    const box = new THREE.Box3()
    const visit = (o: THREE.Object3D, cabin: boolean) => {
      if (!o.visible) return
      const m = o as THREE.Mesh
      // of the cabin only its lining belongs to the door, not seats and dashboard
      if (m.isMesh && !(m as unknown as THREE.InstancedMesh).isInstancedMesh && (!cabin || Array.isArray(m.material))) {
        m.geometry.boundingBox ?? m.geometry.computeBoundingBox()
        m.updateMatrix()
        box.copy(m.geometry.boundingBox!)
        if (m.parent === model.body) box.applyMatrix4(m.matrix)
        if (box.max.x > d.w * 0.6 && box.max.z > d.b && box.min.z < d.f && box.max.y > d.yb) out.push(m)
      }
      for (const c of o.children) visit(c, cabin || c.name === 'interior')
    }
    for (const c of model.body.children) visit(c, c.name === 'interior')
    return out
  }

  /** takes the door of this car in hand; it stays shut until the angle changes */
  grab(model: CarModel): boolean {
    const d = CarDoor.of(model)
    if (this.model === model) return !!d
    this.drop()
    if (!d) return false
    this.model = model
    this.spec = d
    const body = model.body
    this.leaf = new THREE.Group()
    this.leaf.matrixAutoUpdate = false
    body.updateWorldMatrix(true, true)
    this.outline(d)
    const inv = new THREE.Matrix4().copy(body.matrixWorld).invert()
    const back = new THREE.Matrix4()
    for (const m of this.meshes(model, d)) {
      const c = new THREE.Mesh(m.geometry, m.material)
      c.matrixAutoUpdate = false
      c.matrix.multiplyMatrices(inv, m.matrixWorld)
      back.copy(c.matrix).invert()
      for (let k = 0; k < N; k++) own[k].copy(planes[k]).applyMatrix4(back)
      const two = split(m.geometry)
      if (!two) continue
      this.swapped.push([m, m.geometry])
      m.geometry = two.rest
      c.geometry = two.leaf
      c.castShadow = m.castShadow
      c.receiveShadow = m.receiveShadow
      c.renderOrder = m.renderOrder
      this.leaf.add(c)
    }
    // the thickness of the door and of the frame it closes into
    const h = d.belt - d.yb - 0.03,
      y = (d.belt + d.yb) / 2 - 0.01
    const slab = (to: THREE.Group, x: number, yy: number, z: number, sx: number, sy: number, sz: number) => {
      const g = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), edgeMat)
      g.position.set(x, yy, z)
      to.add(g)
    }
    const t = 0.11
    slab(this.leaf, d.w - 0.075, y, d.b + 0.012, t, h, 0.012)
    slab(this.leaf, d.w - 0.075, y, d.f - 0.012, t, h, 0.012)
    slab(this.leaf, d.w - 0.075, d.yb + 0.012, (d.b + d.f) / 2, t, 0.012, d.f - d.b - 0.03)
    this.frame = new THREE.Group()
    slab(this.frame, d.w - 0.1, y, d.b - 0.012, t, h, 0.012)
    slab(this.frame, d.w - 0.1, y, d.f + 0.012, t, h, 0.012)
    slab(this.frame, d.w - 0.1, d.yb - 0.012, (d.b + d.f) / 2, t + 0.04, 0.012, d.f - d.b)
    body.add(this.leaf, this.frame)
    this.angle = 0
    this.update()
    return true
  }
  holds(model: CarModel) {
    return this.model === model
  }

  /** a place on the door while it is open, in the space of the body */
  at(x: number, y: number, z: number, out: THREE.Vector3): THREE.Vector3 {
    const d = this.spec
    if (!d) return out.set(x, y, z)
    const hx = d.w - 0.02
    const s = Math.sin(-this.angle),
      c = Math.cos(this.angle)
    const dx = x - hx,
      dz = z - d.f
    return out.set(hx + dx * c + dz * s, y, d.f - dx * s + dz * c)
  }

  /** swings the door to its angle */
  update() {
    const d = this.spec
    if (!d) return
    const hx = d.w - 0.02
    this.leaf.matrix.makeTranslation(hx, 0, d.f).multiply(this.m.makeRotationY(-this.angle)).multiply(this.m.makeTranslation(-hx, 0, -d.f))
    this.leaf.matrixWorldNeedsUpdate = true
  }
  private outline(d: DoorSpec) {
    // normals point into the door
    const set = (i: number, nx: number, ny: number, nz: number, px: number, py: number, pz: number) => {
      const l = Math.hypot(nx, ny, nz)
      planes[i].normal.set(nx / l, ny / l, nz / l)
      planes[i].constant = -(nx * px + ny * py + nz * pz) / l
    }
    set(0, 0, 0, -1, 0, 0, d.f)
    set(1, 0, 0, 1, 0, 0, d.b)
    set(2, 0, 1, 0, 0, d.yb, 0)
    set(3, 0, -1, 0, 0, d.top, 0)
    // the side leans in above the belt; roof and floor pan stay with the car
    const yt = d.top,
      xt = d.w - d.tumble * (yt - d.belt) - 0.13,
      xl = d.w - 0.16
    set(4, yt - d.yb, xl - xt, 0, xl, d.yb, 0)
    if (d.a) {
      const [z0, y0, z1, y1] = d.a
      // below the line from the foot of the pillar to its head
      set(5, 0, -(z0 - z1), -(y1 - y0), 0, y0, z0)
    } else set(5, 0, -1, 0, 0, d.top, 0)
  }

  /** shut, and the car in one piece again */
  drop() {
    for (const [m, g] of this.swapped) {
      m.geometry.dispose()
      m.geometry = g
    }
    this.swapped = []
    this.leaf.removeFromParent()
    for (const g of [this.leaf, this.frame])
      for (const c of g.children) {
        const m = c as THREE.Mesh
        m.geometry.dispose()
      }
    this.frame.removeFromParent()
    this.model = null
    this.spec = null
    this.angle = 0
  }
}
