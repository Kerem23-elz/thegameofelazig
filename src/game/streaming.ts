import * as THREE from 'three'

/**
 * Distance streaming for the static world. Every terrain tile, road chunk, building chunk, park and prop chunk is a
 * "unit" with a bounding circle. A unit is hidden once its nearest edge is farther than the cap for its kind, in every
 * direction (so the world behind the camera is released too). The caps are set where the unit is only a few pixels on
 * screen, or already buried in fog, so nothing visible pops. Hidden units also skip their matrix update, which is what
 * keeps 25k meshes cheap on the CPU. Units that other systems show or hide on purpose are never touched.
 */
const CAPS: Record<string, number> = {
  'st:terrain': 9500,
  'st:roads': 3300,
  'st:buildings': 4300,
  'st:parks': 2300,
  'st:props': 2000,
  'st:plazas': 1800,
  'st:landmarks': 4200,
  'st:keban': 7000,
}

interface Unit {
  o: THREE.Object3D
  x: number
  z: number
  r: number
  cap: number
  hidden: boolean
}

export class WorldStreamer {
  private units: Unit[] = []
  private k = 1
  private lastX = 1e9
  private lastZ = 1e9
  private t = 0
  private box = new THREE.Box3()
  private sph = new THREE.Sphere()
  /** units currently hidden / total, for the debug panel */
  stats = { hidden: 0, total: 0 }

  constructor(root: THREE.Object3D) {
    root.updateMatrixWorld(true)
    for (const g of root.children) {
      const cap = CAPS[g.name]
      if (!cap) continue
      for (const c of g.children) this.add(c, cap, 0)
    }
    this.stats.total = this.units.length
  }

  private add(o: THREE.Object3D, cap: number, depth: number) {
    if (o.userData.cap) cap = Math.min(cap, o.userData.cap)
    if (!o.visible) return // intentionally hidden (collision footprints, shop interiors…)
    this.box.makeEmpty()
    this.box.expandByObject(o)
    if (this.box.isEmpty()) return
    this.box.getBoundingSphere(this.sph)
    // a chunk group that spans a lot of ground is split so it can be released piece by piece
    if (!(o as THREE.Mesh).isMesh && this.sph.radius > 700 && o.children.length > 1 && depth < 3) {
      for (const c of o.children) this.add(c, cap, depth + 1)
      return
    }
    const u: Unit = { o, x: this.sph.center.x, z: this.sph.center.z, r: this.sph.radius, cap, hidden: false }
    this.units.push(u)
    // a hidden unit does not need its (static) matrices refreshed every frame
    const proto = THREE.Object3D.prototype.updateMatrixWorld
    o.updateMatrixWorld = function (this: THREE.Object3D, force?: boolean) {
      if (!this.visible) return
      proto.call(this, force)
    }
  }

  private haze = 1e9
  /** metres after which the fog hides everything; terrain stays, its outline is still seen against the sky */
  setHaze(d: number) {
    this.haze = d
  }

  /** quality scales every cap: phones stream a smaller world, ultra a bigger one */
  setQuality(q: string, load = 1) {
    this.k = (q === 'low' ? 0.5 : q === 'medium' ? 0.75 : q === 'ultra' ? 1.15 : 1) * load
    this.lastX = 1e9
  }

  /** parts that came into range but are not shown yet: revealed a few per frame, nearest first, so no frame pays for a whole district's GPU upload */
  private pending: Unit[] = []
  private perFrame = 36

  update(dt: number, cam: THREE.Vector3) {
    this.t += dt
    const dx = cam.x - this.lastX,
      dz = cam.z - this.lastZ
    if (this.t >= 0.2 || dx * dx + dz * dz >= 25 * 25) {
      this.t = 0
      this.lastX = cam.x
      this.lastZ = cam.z
      this.pending.length = 0
      let hid = 0
      for (const u of this.units) {
        const d = Math.hypot(u.x - cam.x, u.z - cam.z) - u.r
        const cap = u.cap === CAPS['st:terrain'] ? u.cap * this.k : Math.min(u.cap * this.k, this.haze)
        if (u.hidden) {
          if (d < cap * 0.94) this.pending.push(u)
        } else if (d > cap) {
          u.hidden = true
          u.o.visible = false
        }
        if (u.hidden) hid++
      }
      this.stats.hidden = hid
      const near = (u: Unit) => (u.x - cam.x) ** 2 + (u.z - cam.z) ** 2
      if (this.pending.length > this.perFrame) this.pending.sort((p, q) => near(p) - near(q))
      this.fresh = this.pending.length > 600
    }
    // the very first reveal (right after loading) is not spread out: the loading screen hides it
    const n = this.fresh ? this.pending.length : Math.min(this.pending.length, this.perFrame)
    for (let i = 0; i < n; i++) {
      const u = this.pending[i]
      u.hidden = false
      u.o.visible = true
      this.stats.hidden--
    }
    if (n) this.pending.splice(0, n)
  }
  private fresh = false

  dispose() {
    for (const u of this.units) {
      if (u.hidden) u.o.visible = true
      delete (u.o as { updateMatrixWorld?: unknown }).updateMatrixWorld
    }
    this.units = []
  }
}
