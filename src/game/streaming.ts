import { rest } from './util'
import * as THREE from 'three'
import { Batcher, type Slot } from '../graphics/batcher'
import type { Occluder } from './occluder'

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
  // small things: the mannequins of the club shop, food stalls, the gun shops
  'st:clubstores': 130,
  'st:vendors': 260,
  // names of the stops; what all stops share reaches over the whole city and stays
  'st:busstops': 170,
  'st:shops': 1100,
  'st:welcome': 2600,
  gunshops: 220,
  'st:kofteciler': 340,
  'st:rivers': 5200,
}

interface Unit {
  o: THREE.Object3D
  x: number
  z: number
  r: number
  cap: number
  hidden: boolean
  /** its share of the big common buffers */
  slots: Slot[]
}

/**
 * A piece of the city that does not exist until somebody comes near. `make` is a generator: it may stop after every few
 * milliseconds of work, so building a district is spread over many frames. When the player has moved on the piece is thrown
 * away again, on the graphics card as well as in memory, and made anew on the way back.
 */
export interface Piece {
  /** kind, for the viewing distance */
  kind: keyof typeof RANGE
  x: number
  z: number
  r: number
  make(into: THREE.Group): Generator<void, void> | void
  /** called when the piece is thrown away */
  drop?(): void
}
/** metres from the edge of a piece at which it is built, at quality "high" */
const RANGE = { terrain: 7000, roads: 2200, buildings: 3400, landmarks: 3400, shops: 230, garage: 300, roof: 900, village: 1700 }

interface Live extends Piece {
  parent: THREE.Object3D
  g: THREE.Group | null
  gen: Generator<void, void> | null
  /** its share of the big common buffers */
  slots?: Slot[]
  score: number
}
let queue: Live[] = []
const still = () => undefined
/** registers a piece; the streamer of the world that is being built picks it up */
export function later(parent: THREE.Object3D, p: Piece) {
  queue.push(Object.assign(p, { parent, g: null, gen: null, score: 0 }))
}

/** metres at which a group of small copies (bins, bollards, chimneys) shrinks to a pixel or two; lamps are seen from anywhere */
function worth(o: THREE.Object3D): number {
  let big = 0
  const m4 = new THREE.Matrix4()
  o.traverse((q) => {
    const m = q as THREE.InstancedMesh
    if (!m.geometry) return
    const mat = (Array.isArray(m.material) ? m.material[0] : m.material) as THREE.MeshStandardMaterial
    if (!m.isInstancedMesh || !mat.isMeshStandardMaterial || mat.emissiveMap || mat.emissive.r + mat.emissive.g + mat.emissive.b > 0) {
      big = Infinity
      return
    }
    if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere()
    let s = 0
    for (let i = 0, step = Math.max(1, m.count >> 5); i < m.count; i += step) {
      m.getMatrixAt(i, m4)
      s = Math.max(s, m4.getMaxScaleOnAxis())
    }
    big = Math.max(big, m.geometry.boundingSphere!.radius * 2 * s)
  })
  return big ? Math.max(150, big * 700) : Infinity
}

export class WorldStreamer {
  private pieces: Live[] = []
  private want: Live[] = []
  private vx = 0
  private vz = 0
  private px = 0
  private pz = 0
  /** gets every new piece before it is drawn for the first time */
  onBuilt: (g: THREE.Object3D) => void = () => undefined
  /** has the graphics card translate new materials in the background; the piece is shown when they are ready */
  compile: ((g: THREE.Object3D) => Promise<unknown>) | null = null
  private known = new WeakSet<THREE.Material>()
  private hasNew(g: THREE.Object3D) {
    let any = false
    g.traverse((o) => {
      const m = (o as THREE.Mesh).material
      for (const q of Array.isArray(m) ? m : m ? [m] : [])
        if (!this.known.has(q)) {
          this.known.add(q)
          any = true
        }
    })
    return any
  }
  private units: Unit[] = []
  private k = 1
  private lastX = 1e9
  private lastZ = 1e9
  private t = 0
  private box = new THREE.Box3()
  private sph = new THREE.Sphere()
  /** units currently hidden / total, for the debug panel */
  stats = { hidden: 0, total: 0, live: 0, pieces: 0 }

  constructor(root: THREE.Object3D) {
    // pieces of another world (one that is being left) stay in the list for its own streamer
    const mine = (p: Live) => {
      for (let o: THREE.Object3D | null = p.parent; o; o = o.parent) if (o === root) return true
      return false
    }
    this.pieces = queue.filter(mine)
    queue = queue.filter((p) => !mine(p))
    // a new kind of batch is shown once the graphics card knows its program
    this.batcher.onNew = (m) => {
      if (!this.compile) return
      m.visible = false
      const show = () => void (m.visible = true)
      void this.compile(m).then(show, show)
    }
    this.root = root
  }
  private root: THREE.Object3D
  /** sorts everything that is always there into pieces that can be switched off */
  async sort() {
    this.root.updateMatrixWorld(true)
    for (const g of [...this.root.children]) {
      const cap = CAPS[g.name]
      if (!cap) continue
      for (const c of [...g.children]) {
        this.pool = g.name === 'st:parks' || g.name === 'st:plazas' ? g : null
        this.add(c, cap, 0)
        await rest()
      }
    }
    this.stats.total = this.units.length
  }

  private rangeOf(kind: Piece['kind']) {
    const r = RANGE[kind]
    // the ground keeps its outline against the sky; the rest is not needed behind the haze
    return kind === 'terrain' ? r * Math.max(0.7, this.k) : kind === 'shops' || kind === 'garage' ? r : Math.min(r * this.k, this.haze)
  }

  /** lists what is missing around the camera and throws away what lies behind */
  private survey(x: number, z: number) {
    const v = Math.hypot(this.vx, this.vz)
    this.want.length = 0
    let live = 0
    const caps = {} as Record<Piece['kind'], number>
    for (const k in RANGE) caps[k as Piece['kind']] = this.rangeOf(k as Piece['kind'])
    for (const p of this.pieces) {
      const dx = p.x - x,
        dz = p.z - z,
        c2 = dx * dx + dz * dz,
        cap = caps[p.kind]
      // thousands of pieces, nearly all of them far away and not built: those are done with here
      if (!p.g && !p.gen && c2 >= (cap + p.r) * (cap + p.r)) continue
      const c = Math.sqrt(c2),
        d = c - p.r
      if (p.g) {
        live++
        if (d > cap * 1.12 + 60) {
          this.release(p)
          live--
        }
      } else if (d < cap) {
        // what lies ahead comes first, what lies behind last
        const ahead = v > 2 && c > 1 ? (dx * this.vx + dz * this.vz) / (c * v) : 0
        p.score = Math.max(0, d) * (1 - 0.45 * ahead) + (p.kind === 'terrain' ? -150 : p.kind === 'roads' ? -80 : 0)
        this.want.push(p)
      } else if (p.gen) this.release(p)
    }
    this.want.sort((a, b) => b.score - a.score) // the next one is at the end
    this.stats.live = live
    this.stats.pieces = this.pieces.length
  }

  private release(p: Live) {
    const g = p.g ?? this.half.get(p)
    if (g) {
      g.traverse((o) => {
        const m = o as THREE.InstancedMesh
        if (m.isMesh && !m.geometry.userData.shared) m.geometry.dispose()
        if (m.isInstancedMesh) m.dispose()
      })
      g.removeFromParent()
      this.balls.delete(g)
    }
    if (p.slots) this.batcher.release(p.slots)
    p.slots = undefined
    this.half.delete(p)
    p.g = p.gen = null
    p.drop?.()
  }
  private batcher = new Batcher()
  private half = new Map<Live, THREE.Group>()

  /** works on the list for at most `ms`; returns false when nothing is left to do */
  private work(ms: number): boolean {
    const end = performance.now() + ms
    while (this.want.length) {
      const p = this.want[this.want.length - 1]
      let g = this.half.get(p)
      if (!g) {
        this.half.set(p, (g = new THREE.Group()))
        p.gen = p.make(g) ?? null
      }
      let done = !p.gen
      while (p.gen && !done) {
        done = !!p.gen.next().done
        if (performance.now() > end) break
      }
      if (done) {
        this.want.pop()
        this.half.delete(p)
        p.gen = null
        p.g = g
        this.freeze(g)
        this.onBuilt(g)
        if (p.kind === 'terrain' || p.kind === 'roads' || p.kind === 'landmarks') p.slots = this.batcher.absorb(g, p.parent, p.kind !== 'landmarks', p.x + ',' + p.z)
        this.stats.live++
        const show = () => {
          if (p.g !== g) return
          if (!g.children.length) return
          p.parent.add(g)
          const b = this.ball(g)
          if (b) this.balls.set(g, b)
        }
        if (this.hasNew(g) && this.compile) void this.compile(g).then(show, show)
        else show()
      }
      if (performance.now() > end) return true
    }
    return false
  }
  /** nothing in here ever moves: work out the places once */
  private freeze(g: THREE.Group) {
    g.updateMatrixWorld(true)
    g.updateMatrixWorld = still
  }

  /** the ball everything in here fits in; null when a part of it moves about by itself */
  private ball(o: THREE.Object3D): THREE.Sphere | null {
    const all = new THREE.Sphere().makeEmpty()
    let ok = true
    o.traverse((q) => {
      const m = q as THREE.InstancedMesh
      if (!m.geometry) return
      if (!m.isMesh || !m.frustumCulled) ok = false
      if (!ok) return
      // three would do this sum in the middle of drawing the first picture with it
      if (m.isInstancedMesh && !m.boundingSphere) m.computeBoundingSphere()
      if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere()
      this.sph.copy(m.isInstancedMesh ? m.boundingSphere! : m.geometry.boundingSphere!).applyMatrix4(m.matrixWorld)
      if (this.sph.radius >= 0) all.union(this.sph)
    })
    if (!ok || all.radius < 0) return null
    all.radius += 3 // leaves and flags sway a little
    return all
  }
  private balls = new Map<THREE.Object3D, THREE.Sphere>()
  private boxes = new WeakMap<THREE.Object3D, THREE.Box3>()
  private boxOf(o: THREE.Object3D) {
    let b = this.boxes.get(o)
    if (!b) this.boxes.set(o, (b = new THREE.Box3().setFromObject(o).expandByScalar(1.5)))
    return b
  }
  private car = new THREE.Box3()
  /** knows what stands behind houses */
  occluder: Occluder | null = null
  private away: THREE.Object3D[] = []
  private view = new THREE.Frustum()
  private m4 = new THREE.Matrix4()
  /**
   * Switches off, for one picture, every piece that neither the camera nor a shadow map drawn in it can see. three tests each
   * mesh by itself, four times over with the shadow maps; whole districts behind the player fall out here with one test.
   */
  cull(cam: THREE.PerspectiveCamera, shadows: THREE.Frustum[], hide = false, cars: THREE.Object3D[] = [], own?: THREE.Object3D) {
    cam.updateMatrixWorld()
    this.view.setFromProjectionMatrix(this.m4.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse), cam.coordinateSystem, cam.reversedDepth)
    const occ = hide ? this.occluder : null
    occ?.look(cam.position, true)
    // a car behind a row of houses is a dozen draws nobody sees
    if (occ)
      for (const o of cars) {
        if (!o.visible) continue
        const p = o.position
        this.car.min.set(p.x - 4, p.y - 1, p.z - 4)
        this.car.max.set(p.x + 4, p.y + 4, p.z + 4)
        if (!occ.hides(this.car)) continue
        o.visible = false
        this.away.push(o)
      }
    // on a phone the seats behind tinted glass cost as many draws as the whole body and are not made out from outside
    if (occ && this.tiny)
      for (const o of own ? [...cars, own] : cars) {
        if (!o.visible || o.position.distanceToSquared(cam.position) < 20) continue
        let c = this.cabins.get(o)
        if (c === undefined) this.cabins.set(o, (c = o.getObjectByName('interior') ?? null))
        if (!c?.visible) continue
        c.visible = false
        this.away.push(c)
      }
    for (const [o, s] of this.balls) {
      if (!o.visible) continue
      // a few pixels on a phone: gone before anyone misses it
      if (occ && this.tiny && s.radius < this.tiny * cam.position.distanceTo(s.center)) {
        o.visible = false
        this.away.push(o)
        continue
      }
      if ((this.view.intersectsSphere(s) && !occ?.hides(this.boxOf(o)))) continue
      let lit = false
      for (const f of shadows) if (f.intersectsSphere(s)) lit = true
      if (lit) continue
      o.visible = false
      this.away.push(o)
    }
  }
  private tiny = 0
  private cabins = new WeakMap<THREE.Object3D, THREE.Object3D | null>()
  /** after the picture: everything as it was */
  uncull() {
    for (const o of this.away) o.visible = true
    this.away.length = 0
  }

  /** builds everything within `r` metres before the game starts */
  async prime(x: number, z: number, r: number, report: (p: number) => void) {
    this.survey(x, z)
    this.want = this.want.filter((p) => Math.hypot(p.x - x, p.z - z) - p.r < r)
    const n = this.want.length || 1
    while (this.work(24)) {
      report(1 - this.want.length / n)
      await rest()
    }
  }

  private pool: THREE.Object3D | null = null
  private add(o: THREE.Object3D, cap: number, depth: number) {
    if (o.userData.cap) cap = Math.min(cap, o.userData.cap)
    if (!o.visible) return // intentionally hidden (collision footprints, shop interiors…)
    this.box.makeEmpty()
    this.box.expandByObject(o)
    if (this.box.isEmpty()) return
    this.box.getBoundingSphere(this.sph)
    // a chunk group that spans a lot of ground is split so it can be released piece by piece
    if (!(o as THREE.Mesh).isMesh && this.sph.radius > 700 && o.children.length > 1 && depth < 3) {
      for (const c of [...o.children]) this.add(c, cap, depth + 1)
      return
    }
    cap = Math.min(cap, worth(o))
    const u: Unit = { o, x: this.sph.center.x, z: this.sph.center.z, r: this.sph.radius, cap, hidden: false, slots: this.pool ? this.batcher.absorb(o, this.pool, false, String(this.units.length)) : [] }
    this.units.push(u)
    const b = this.ball(o)
    if (b) this.balls.set(o, b)
    // nor does a shown one: nothing in it moves, and every place was worked out above
    o.updateMatrixWorld = still
  }

  private haze = 1e9
  /** metres after which the fog hides everything; terrain stays, its outline is still seen against the sky */
  setHaze(d: number) {
    this.haze = d
  }

  /** quality scales every cap: phones stream a smaller world, ultra a bigger one */
  setQuality(q: string, load = 1) {
    this.tiny = (q === 'low' ? 0.009 : q === 'medium' ? 0.005 : 0) / (load * load)
    this.k = (q === 'low' ? 0.5 : q === 'medium' ? 0.75 : q === 'ultra' ? 1.15 : 1) * load
    this.lastX = 1e9
  }

  /** parts that came into range but are not shown yet: revealed a few per frame, nearest first, so no frame pays for a whole district's GPU upload */
  private pending: Unit[] = []
  private perFrame = 36

  update(dt: number, cam: THREE.Vector3) {
    this.t += dt
    // a slowly following speed of the camera: which way is the player heading?
    if (dt > 0) {
      const a = 1 - Math.exp(-2 * dt),
        sx = (cam.x - this.px) / dt,
        sz = (cam.z - this.pz) / dt
      if (Math.hypot(sx, sz) < 150) {
        this.vx += (sx - this.vx) * a
        this.vz += (sz - this.vz) * a
      } else this.vx = this.vz = 0
      this.px = cam.x
      this.pz = cam.z
    }
    const dx = cam.x - this.lastX,
      dz = cam.z - this.lastZ
    const moved = dx * dx + dz * dz
    if ((this.t >= 0.25 && moved > 9) || this.t >= 1 || moved >= 25 * 25) {
      this.t = 0
      this.lastX = cam.x
      this.lastZ = cam.z
      this.survey(cam.x, cam.z)
      this.pending.length = 0
      let hid = 0
      for (const u of this.units) {
        const ux = u.x - cam.x,
          uz = u.z - cam.z,
          d = Math.sqrt(ux * ux + uz * uz) - u.r
        const cap = u.cap === CAPS['st:terrain'] ? u.cap * this.k : Math.min(u.cap * Math.min(1, this.k), this.haze)
        if (u.hidden) {
          if (d < cap * 0.94) this.pending.push(u)
        } else if (d > cap) {
          u.hidden = true
          u.o.visible = false
          this.batcher.show(u.slots, false)
        }
        if (u.hidden) hid++
      }
      this.stats.hidden = hid
      const near = (u: Unit) => (u.x - cam.x) ** 2 + (u.z - cam.z) ** 2
      if (this.pending.length > this.perFrame) this.pending.sort((p, q) => near(p) - near(q))
      this.fresh = this.pending.length > 600
    }
    // missing ground right under the player may cost more of the frame than something on the horizon
    const next = this.want[this.want.length - 1]
    if (next) this.work(next.score < 40 ? 9 : next.score < 250 ? 4 : 2.5)
    // the very first reveal (right after loading) is not spread out: the loading screen hides it
    const n = this.fresh ? this.pending.length : Math.min(this.pending.length, this.perFrame)
    for (let i = 0; i < n; i++) {
      const u = this.pending[i]
      u.hidden = false
      u.o.visible = true
      this.batcher.show(u.slots, true)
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
    for (const p of this.pieces) if (p.g || p.gen) this.release(p)
    this.batcher.dispose()
  }
}
