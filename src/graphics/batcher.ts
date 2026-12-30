import * as THREE from 'three'

/**
 * Ground, streets and houses come in hundreds of pieces that share a handful of materials. Drawn one by one they cost the
 * processor more than everything else in the picture together. Here all pieces of one material live in one big buffer and go to
 * the graphics card with a single call; what lies outside the view is still left out piece by piece.
 */
export interface Slot {
  batch: Batch
  geometry: number
  instance: number
}

/** sizes are rounded up a little, so that the place of a piece left behind fits one that comes in */
const round = (n: number) => Math.ceil(1.25 ** Math.ceil(Math.log(Math.max(n, 48)) / Math.log(1.25)))

class Batch {
  readonly mesh: THREE.BatchedMesh
  private free: { g: number; i: number; v: number; x: number }[] = []
  private size = new Map<number, [number, number]>()
  private usedV = 0
  private usedI = 0
  private count = 0
  private max: number
  private idx: number
  constructor(like: THREE.Mesh, parent: THREE.Object3D, private verts: number) {
    this.idx = verts * 3
    this.max = verts > 9999 ? 512 : 48
    this.mesh = new THREE.BatchedMesh(this.max, this.verts, this.idx, like.material as THREE.Material)
    this.mesh.castShadow = like.castShadow
    this.mesh.receiveShadow = like.receiveShadow
    this.mesh.frustumCulled = false // every piece is tested by itself
    this.mesh.sortObjects = false
    this.mesh.matrixAutoUpdate = false
    this.mesh.name = 'batch'
    parent.add(this.mesh)
  }
  add(geo: THREE.BufferGeometry): Slot {
    const v = geo.attributes.position.count,
      x = geo.index!.count
    let best = -1
    for (let k = 0; k < this.free.length; k++) {
      const f = this.free[k]
      if (f.v >= v && f.x >= x && f.v < v * 3 + 200 && (best < 0 || f.v + f.x < this.free[best].v + this.free[best].x)) best = k
    }
    if (best >= 0) {
      const [f] = this.free.splice(best, 1)
      this.mesh.setGeometryAt(f.g, geo)
      this.mesh.setVisibleAt(f.i, true)
      return { batch: this, geometry: f.g, instance: f.i }
    }
    const rv = round(v),
      rx = Math.ceil(round(x) / 3) * 3
    if (this.usedV + rv > this.verts || this.usedI + rx > this.idx) {
      while (this.usedV + rv > this.verts) this.verts *= 2
      while (this.usedI + rx > this.idx) this.idx *= 2
      this.mesh.setGeometrySize(this.verts, this.idx)
    }
    if (this.count >= this.max) this.mesh.setInstanceCount((this.max *= 2))
    const g = this.mesh.addGeometry(geo, rv, rx),
      i = this.mesh.addInstance(g)
    this.count++
    this.usedV += rv
    this.usedI += rx
    this.size.set(g, [rv, rx])
    return { batch: this, geometry: g, instance: i }
  }
  remove(s: Slot) {
    const [v, x] = this.size.get(s.geometry)!
    this.mesh.setVisibleAt(s.instance, false)
    this.free.push({ g: s.geometry, i: s.instance, v, x })
  }
  dispose() {
    this.mesh.removeFromParent()
    this.mesh.dispose()
  }
}

export class Batcher {
  private batches = new Map<string, Batch>()
  /** in how many pieces a material was met: one that occurs only once gains nothing */
  private met = new WeakMap<THREE.Material, Set<string>>()
  /** gets every new batch before it is drawn for the first time */
  onNew: (m: THREE.Mesh) => void = () => undefined
  /** takes the plain static meshes out of a finished piece; the rest stays as it is */
  absorb(g: THREE.Object3D, parent: THREE.Object3D, big: boolean, id: string): Slot[] {
    const out: Slot[] = [],
      gone: THREE.Mesh[] = []
    g.traverse((o) => {
      const m = o as THREE.Mesh
      if (!m.isMesh || (m as THREE.InstancedMesh).isInstancedMesh || m.name || m.children.length || !m.visible || m.renderOrder || Array.isArray(m.material) || m.material.transparent || m.customDepthMaterial) return
      const a = m.geometry.attributes
      if (!a.normal || m.matrixWorld.determinant() <= 0) return
      if (!big) {
        let s = this.met.get(m.material)
        if (!s) this.met.set(m.material, (s = new Set()))
        s.add(id)
        if (s.size < 2) return
      }
      let geo = m.geometry
      if (!isIdentity(m.matrixWorld)) geo = geo.clone().applyMatrix4(m.matrixWorld)
      if (!geo.index) {
        if (geo === m.geometry) geo = geo.clone()
        const n = a.position.count,
          seq = n > 65535 ? new Uint32Array(n) : new Uint16Array(n)
        for (let i = 0; i < n; i++) seq[i] = i
        geo.setIndex(new THREE.BufferAttribute(seq, 1))
      }
      let k = m.material.uuid + m.castShadow + m.receiveShadow
      for (const n of Object.keys(a).sort()) k += n + a[n].itemSize + a[n].array.constructor.name + a[n].normalized
      let b = this.batches.get(k)
      const fresh = !b
      if (!b) this.batches.set(k, (b = new Batch(m, parent, big ? 65536 : 2048)))
      if (!geo.boundingSphere) geo.computeBoundingSphere()
      out.push(b.add(geo))
      if (fresh) this.onNew(b.mesh)
      gone.push(m)
    })
    for (const m of gone) {
      m.removeFromParent()
      if (!m.geometry.userData.shared) m.geometry.dispose()
    }
    return out
  }
  show(slots: Slot[], on: boolean) {
    for (const s of slots) s.batch.mesh.setVisibleAt(s.instance, on)
  }
  release(slots: Slot[]) {
    for (const s of slots) s.batch.remove(s)
  }
  dispose() {
    for (const b of this.batches.values()) b.dispose()
    this.batches.clear()
  }
}

function isIdentity(m: THREE.Matrix4) {
  const e = m.elements
  for (let i = 0; i < 16; i++) if (Math.abs(e[i] - (i % 5 === 0 ? 1 : 0)) > 1e-6) return false
  return true
}
