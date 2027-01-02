import * as THREE from 'three'
import { lampOf } from './junctions'
import type { NavGraph } from './roadnet'
import { carProxy, SPECS, type CarSpec } from './carmodel'
import { Vehicle, type PhysicsCtx } from './vehicle'
import { clamp, makeCanvas, rest, wrapAngle } from './util'
import { shared } from './shared'
import { populateCar } from './humans'
import { carGloss } from '../graphics/carMaterials'
import { showCopies, tinted } from '../graphics/instances'

/** beyond this many metres a car is drawn together with all others of its model */
const FAR = 75

const SPEED_LIMIT = [25, 17.5, 14.5, 11.5, 8.8, 5]
const PAINTS = ['#e8e8e8', '#1d1f23', '#a8a9ad', '#7a1018', '#133c78', '#e9e5da', '#38573f', '#8c6a3c', '#c7c9cc', '#f2f2f2', '#4a1d5e', '#0f0f10']
const TRAFFIC_MIX: [string, number][] = [
  ['clio', 0.19],
  ['egea', 0.18],
  ['sahin', 0.1],
  ['doblo', 0.09],
  ['taxi', 0.15],
  ['minibus', 0.1],
  ['bus', 0.05],
  ['mustang', 0.02],
  ['passat', 0.03],
  ['corolla', 0.04],
  ['golf', 0.02],
  ['ioniq6', 0.02],
  ['murat', 0.03],
  ['ranger', 0.01],
  ['transit', 0.02],
  ['hilux', 0.04],
  ['egea', 0.08],
]

const lampGeo = new THREE.PlaneGeometry(0.3, 0.12)
const FAR_MAX = 90
const flip = new THREE.Matrix4().makeRotationY(Math.PI)

/** all distant cars of one model are three meshes together, however many there are; their lamps one more */
/** car glass as a painted ball (matcap): sky above, houses in the middle, street below. From 75 m nobody can tell, and it needs no light at all */
function glassBall() {
  const [c, x] = makeCanvas(64, 64)
  const g = x.createLinearGradient(0, 0, 0, 64)
  g.addColorStop(0, '#5f7388')
  g.addColorStop(0.32, '#9fb0bf')
  g.addColorStop(0.46, '#3a4148')
  g.addColorStop(0.62, '#15191d')
  g.addColorStop(1, '#0a0c0e')
  x.fillStyle = g
  x.fillRect(0, 0, 64, 64)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}
class FarCars {
  readonly group = new THREE.Group()
  private sets = new Map<string, { m: THREE.InstancedMesh[]; n: number }>()
  private mats = [
    carGloss(new THREE.MeshPhysicalMaterial({ metalness: 0.42, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.03 }), 'paint'),
    new THREE.MeshMatcapMaterial({ matcap: glassBall() }),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.3 }),
  ]
  private lamps = this.mesh(lampGeo, new THREE.MeshBasicMaterial(), FAR_MAX * 4, true)
  private m = new THREE.Matrix4()
  private c = new THREE.Color()
  private mesh(g: THREE.BufferGeometry, mat: THREE.Material, n: number, tint: boolean) {
    const im = new THREE.InstancedMesh(g, mat, n)
    if (tint) tinted(im)
    im.count = 0
    im.visible = im.frustumCulled = false
    this.group.add(im)
    return im
  }
  constructor() {
    for (const m of this.mats) m.userData.noOv = true
  }
  /** every model stands ready, so that none has to be made while driving */
  async prepare() {
    for (const id of new Set(TRAFFIC_MIX.map((t) => t[0]))) {
      this.set(id)
      await rest()
    }
  }
  private set(id: string) {
    let s = this.sets.get(id)
    if (!s) {
      const q = carProxy(id)
      this.sets.set(id, (s = { m: [q.paint, q.glass, q.rest].map((g, i) => this.mesh(g, this.mats[i], FAR_MAX, i === 0)), n: 0 }))
      s.m[0].castShadow = true
    }
    return s
  }
  draw(cars: AICar[]) {
    for (const s of this.sets.values()) s.n = 0
    ;(this.mats[1] as THREE.MeshMatcapMaterial).color.setScalar(0.75 - 0.7 * shared.uNight.value)
    let l = 0
    for (const a of cars) {
      const g = a.v.group
      if (!a.isFar || !g.visible) continue
      const s = this.set(a.v.spec.id)
      if (s.n >= FAR_MAX) continue
      g.updateMatrix()
      for (const im of s.m) im.setMatrixAt(s.n, g.matrix)
      s.m[0].setColorAt(s.n++, a.v.model.paintMat.color)
      const { width, length } = a.v.spec
      for (const dir of [1, -1]) {
        const mat = dir > 0 ? a.v.model.headMat : a.v.model.brakeMat
        this.c.copy(mat.emissive).multiplyScalar(mat.emissiveIntensity)
        if (dir > 0) this.c.addScalar(0.12)
        else this.c.r += 0.12
        for (const sx of [-1, 1]) {
          if (l >= FAR_MAX * 4) break
          this.m.makeTranslation(sx * width * 0.37, 0.7, dir * (length / 2 - 0.05))
          if (dir < 0) this.m.multiply(flip)
          this.lamps.setMatrixAt(l, this.m.premultiply(g.matrix))
          this.lamps.setColorAt(l++, this.c)
        }
      }
    }
    for (const s of this.sets.values()) for (const im of s.m) if (s.n || im.visible) showCopies(im, s.n)
    if (l || this.lamps.visible) showCopies(this.lamps, l)
  }
}

export interface AIKind {
  police: boolean
}

export class AICar {
  v: Vehicle
  path: number[] = []
  pi = 1
  offset = 1.7
  police = false
  stuck = 0
  wreckTime = 0
  repath = 0
  wait = 0
  reverseT = 0
  cruise = 1
  /** where it drives right now: metres right of the middle of the street */
  off = 1.7
  /** class of the street it is on */
  cls = 4
  /** waits for a lamp, for people or for a car with right of way: nobody overtakes a queue */
  queued = false
  passing = false
  yielded = 0
  /** officers are out of the car: stay put */
  hold = false
  /** drives by timetable (busline.ts), not by its own head */
  scripted = false
  private hid: THREE.Object3D[] = []
  /** which beat of the slower clocks for distant cars is his */
  readonly turn = Math.floor(Math.random() * 6)
  isFar = false
  /** swap the full model for the simple one */
  setFar(on: boolean) {
    if (on === this.isFar) return
    this.isFar = on
    if (on) {
      this.hid = this.v.group.children.filter((o) => o.visible)
      for (const o of this.hid) o.visible = false
    } else {
      for (const o of this.hid) o.visible = true
      this.hid = []
    }
  }
  constructor(spec: CarSpec, police: boolean, public color?: string) {
    this.v = new Vehicle(spec, police ? 'police' : 'traffic', color)
    this.police = police
    this.offset = 1.5 + Math.random() * 0.4
    this.cruise = 0.85 + Math.random() * 0.25
    this.v.occupants = populateCar(this.v.group, spec, Math.random, police ? 0.7 : 1.2, false)
  }
}

export class TrafficManager {
  cars: AICar[] = []
  /** the town bus in service near the player */
  line: AICar | null = null
  police: AICar[] = []
  group = new THREE.Group()
  count = 55
  private rnd = Math.random
  private driver = new Map<Vehicle, AICar>()
  /** pedestrians who are crossing right now */
  walkers: { x: number; z: number }[] = []

  constructor(
    private ctx: PhysicsCtx,
    private graph: NavGraph,
  ) {
    this.group.add(this.far.group)
  }
  private far = new FarCars()
  /** once per picture, after every car has been put in its place */
  drawFar() {
    this.far.draw(this.cars)
  }

  private pickSpec(): CarSpec {
    let r = this.rnd(),
      acc = 0
    for (const [id, w] of TRAFFIC_MIX) {
      acc += w
      if (r < acc) return SPECS[id]
    }
    return SPECS.clio
  }

  /** find a drivable node within an annulus around (px,pz), preferring the area behind or beside the player */
  private spawnNode(px: number, pz: number, minD: number, maxD: number, maxClass = 4): number {
    for (let tries = 0; tries < 40; tries++) {
      const a = this.rnd() * Math.PI * 2
      const d = minD + this.rnd() * (maxD - minD)
      const n = this.graph.nearest(px + Math.cos(a) * d, pz + Math.sin(a) * d, maxClass, 70)
      if (n < 0) continue
      const dd = Math.hypot(this.graph.xs[n] - px, this.graph.zs[n] - pz)
      if (dd < minD * 0.8) continue
      if (this.graph.adj[n].some((e) => e.c <= maxClass)) return n
    }
    return -1
  }

  private nextNode(prev: number, cur: number, maxClass: number): number {
    const opts = this.graph.adj[cur].filter((e) => e.c <= maxClass && e.to !== prev)
    if (!opts.length) {
      const any = this.graph.adj[cur].filter((e) => e.c <= maxClass)
      return any.length ? any[Math.floor(this.rnd() * any.length)].to : -1
    }
    // prefer going straight / keeping the main road
    const px = this.graph.xs[cur] - this.graph.xs[prev],
      pz = this.graph.zs[cur] - this.graph.zs[prev]
    let best = opts[0],
      bs = -9
    for (const o of opts) {
      const dx = this.graph.xs[o.to] - this.graph.xs[cur],
        dz = this.graph.zs[o.to] - this.graph.zs[cur]
      const l = Math.hypot(dx, dz) * Math.hypot(px, pz) || 1
      const s = (dx * px + dz * pz) / l + this.rnd() * 1.4 - (o.c > 3 ? 0.1 : 0)
      if (s > bs) {
        bs = s
        best = o
      }
    }
    return best.to
  }

  private respawn(a: AICar, px: number, pz: number, minD: number, maxD: number) {
    for (let k = 0; k < 8; k++) {
      const n = this.spawnNode(px, pz, minD, maxD, a.police ? 5 : 4)
      if (n < 0) continue
      const edges = this.graph.adj[n].filter((e) => e.c <= (a.police ? 5 : 4))
      if (!edges.length) continue
      const e = edges[Math.floor(this.rnd() * edges.length)]
      const g = this.graph
      const dx = g.xs[e.to] - g.xs[n],
        dz = g.zs[e.to] - g.zs[n]
      const l = Math.hypot(dx, dz) || 1
      const off = a.offset
      const x = g.xs[n] + (-dz / l) * off + (dx / l) * 2,
        z = g.zs[n] + (dx / l) * off + (dz / l) * 2
      // keep clear of other cars
      let clear = true
      for (const o of this.cars) if (o !== a && Math.hypot(o.v.x - x, o.v.z - z) < 9) clear = false
      if (!clear) continue
      const v = a.v
      v.place(x, z, Math.atan2(dx, dz), this.ctx)
      v.fuel = v.spec.tank
      a.path = [n, e.to]
      a.pi = 1
      a.stuck = 0
      a.wreckTime = 0
      a.wait = 0
      a.hold = false
      a.off = off
      a.passing = a.queued = false
      a.yielded = 0
      a.cruise = 0.85 + this.rnd() * 0.25
      if (v.model.dmg.dirty) v.model.dmg.repair()
      v.speedF = 0
      const lim = SPEED_LIMIT[e.c] * 0.6
      v.vx = (dx / l) * lim
      v.vz = (dz / l) * lim
      v.group.visible = true
      return true
    }
    a.v.group.visible = false
    return false
  }

  async init(px: number, pz: number) {
    await this.far.prepare()
    for (let i = 0; i < this.count; i++) {
      const a = new AICar(this.pickSpec(), false, PAINTS[Math.floor(this.rnd() * PAINTS.length)])
      this.cars.push(a)
      this.group.add(a.v.group)
      this.respawn(a, px, pz, 40, 420)
      await rest()
    }
  }

  setCount(n: number) {
    this.count = n
    for (let i = 0; i < this.cars.length; i++) this.cars[i].v.group.visible = i < n && this.cars[i].v.group.visible
  }

  spawnPolice(px: number, pz: number, n: number) {
    while (this.police.length < n) {
      const a = new AICar(SPECS.police, true)
      a.v.tag = 'police'
      this.police.push(a)
      this.group.add(a.v.group)
      this.respawn(a, px, pz, 120, 240)
    }
  }
  clearPolice() {
    for (const p of this.police) this.group.remove(p.v.group)
    this.police = []
  }

  all(): AICar[] {
    return this.police.length || this.line ? [...this.cars, ...this.police, ...(this.line ? [this.line] : [])] : this.cars
  }

  /** parked cars left behind by the player: traffic queues behind them instead of driving through */
  obstacles: Vehicle[] = []
  /** take a car out of circulation (stolen by the player); it re-enters traffic elsewhere */
  remove(a: AICar) {
    const i = this.police.indexOf(a)
    if (i >= 0) {
      this.police.splice(i, 1)
      this.group.remove(a.v.group)
    } else a.v.group.visible = false
  }

  private tick = 0
  update(h: number, player: Vehicle, bust: { chase: boolean }) {
    this.graph.time += h
    this.tick++
    const g = this.graph
    const px = player.x,
      pz = player.z
    const others: Vehicle[] = [player, ...this.obstacles]
    for (const c of this.cars) if (c.v.group.visible) others.push(c.v)
    for (const c of this.police) others.push(c.v)
    this.driver.clear()
    for (const c of this.all()) this.driver.set(c.v, c)

    if (this.line?.v.group.visible) others.push(this.line.v)
    for (const a of this.all()) {
      const v = a.v
      if (a.scripted) continue
      if (!v.group.visible) {
        if (this.cars.indexOf(a) < this.count && !a.police) this.respawn(a, px, pz, 160, 420)
        continue
      }
      const dPlayer = Math.hypot(v.x - px, v.z - pz)
      if (!a.police) a.setFar(dPlayer > (a.isFar ? FAR - 8 : FAR) && !v.model.dmg.dirty)
      if (v.hp <= 0 || v.dead) {
        v.controls = { throttle: 0, brake: 0.2, steer: 0, handbrake: 0 }
        a.wreckTime += h
        if (a.wreckTime > 14 && dPlayer > 60 && !a.police) this.respawn(a, px, pz, 180, 420)
        continue
      }
      if (!a.police && dPlayer > 520) {
        this.respawn(a, px, pz, 200, 420)
        continue
      }
      if (a.police) this.policeAI(a, player, h)
      else if (!a.isFar) this.driveAI(a, others, h)
      // a driver in the distance thinks thirty times a second, not ninety
      else if ((this.tick + a.turn) % 3 === 0) this.driveAI(a, others, h * 3)
    }
    void bust
  }

  private driveAI(a: AICar, others: Vehicle[], h: number) {
    const v = a.v
    const g = this.graph
    // extend path
    // at least five nodes and 90 m, so that a red light is seen in time
    let seen = 0
    for (let i = a.pi + 1; i < a.path.length; i++) seen += Math.hypot(g.xs[a.path[i]] - g.xs[a.path[i - 1]], g.zs[a.path[i]] - g.zs[a.path[i - 1]])
    while (a.path.length - a.pi < 5 || (seen < 90 && a.path.length - a.pi < 40)) {
      const n = a.path.length
      const nx = this.nextNode(a.path[n - 2] ?? a.path[n - 1], a.path[n - 1], 4)
      if (nx < 0) break
      a.path.push(nx)
      seen += Math.hypot(g.xs[nx] - g.xs[a.path[n - 1]], g.zs[nx] - g.zs[a.path[n - 1]])
    }
    if (a.pi >= a.path.length) {
      a.stuck = 99
    }
    const fx = Math.sin(v.psi),
      fz = Math.cos(v.psi)
    const lx = Math.cos(v.psi),
      lz = -Math.sin(v.psi)
    const vF = v.speedF
    // progress along current segment
    const node = (i: number) => [g.xs[a.path[i]], g.zs[a.path[i]]] as const
    while (a.pi < a.path.length - 1) {
      const [cx, cz] = node(a.pi)
      const [px, pz] = node(a.pi - 1)
      const sx = cx - px,
        sz = cz - pz
      const l = Math.hypot(sx, sz) || 1
      if (((v.x - cx) * sx + (v.z - cz) * sz) / l > -3.5) {
        a.pi++
        if (a.pi > 3) {
          a.path.splice(0, a.pi - 2)
          a.pi = 2
        }
      } else break
    }
    // pure pursuit target
    const Ld = 5 + Math.max(0, vF) * 0.55
    let remaining = Ld
    let tx = v.x,
      tz = v.z
    let segDirX = 0,
      segDirZ = 1
    {
      let i = a.pi
      let [cx, cz] = node(i)
      let [px, pz] = node(i - 1)
      // project onto current segment
      let sx = cx - px,
        sz = cz - pz
      let l = Math.hypot(sx, sz) || 1
      let t = clamp(((v.x - px) * sx + (v.z - pz) * sz) / (l * l), 0, 1)
      tx = px + sx * t
      tz = pz + sz * t
      let rem = l * (1 - t)
      for (;;) {
        segDirX = sx / l
        segDirZ = sz / l
        if (remaining <= rem || i >= a.path.length - 1) {
          tx += segDirX * Math.min(remaining, rem)
          tz += segDirZ * Math.min(remaining, rem)
          break
        }
        remaining -= rem
        tx = cx
        tz = cz
        i++
        px = cx
        pz = cz
        ;[cx, cz] = node(i)
        sx = cx - px
        sz = cz - pz
        l = Math.hypot(sx, sz) || 1
        rem = l
      }
    }
    // the street under the wheels
    const from = a.path[a.pi - 1],
      edge = g.adj[from]?.find((q) => q.to === a.path[a.pi])
    const edgeC = edge ? edge.c : 4
    const street = edge ? g.roads[edge.road] : null
    const half = (street?.w ?? 7) / 2
    a.cls = edgeC
    a.queued = false
    // keep to the right-hand lane; go round whatever stands in it once the other side is clear
    let want = Math.min(a.offset, Math.max(1.1, half - 1.1))
    {
      const [bx, bz] = node(a.pi - 1),
        [ex, ez] = node(a.pi)
      const el = Math.hypot(ex - bx, ez - bz) || 1
      const ux = (ex - bx) / el,
        uz = (ez - bz) / el
      const here = (v.x - bx) * ux + (v.z - bz) * uz
      let block: Vehicle | null = null,
        clear = true
      const reach = 14 + Math.max(0, vF) * 1.2
      for (const o of others) {
        if (o === v) continue
        const qx = o.x - bx,
          qz = o.z - bz
        const al = qx * ux + qz * uz - here
        if (al < -9 || al > 60) continue
        const side = qx * -uz + qz * ux
        if (Math.abs(side) > half + 1) continue
        const along = o.vx * ux + o.vz * uz
        const d = this.driver.get(o)
        const still = Math.abs(o.speedF) < 0.5 && !d?.queued && !(d && !d.hold && d.v.hp > 0 && d.passing)
        // a slower car ahead can be overtaken where the street has two lanes one way
        const slow = !!street && street.o !== 0 && half > 3 && !!d && !d.queued && along > 0.5 && along < vF - 1.5
        const near = Math.abs(side - want) < (v.spec.width + o.spec.width) / 2 + 0.3
        if (near && (still || slow) && al > -(v.spec.length + o.spec.length) / 2 - 1 && al < reach) block = o
        else if (al > 0 && along < -0.5 && side < want - 0.8) clear = false
        else if (Math.abs(al) < 9 && !near) clear = false
      }
      const room = half + (street && street.o === 0 ? 1 : -1)
      if (block && (clear || a.passing) && room > 1.4) {
        const side = (block.x - bx) * -uz + (block.z - bz) * ux
        want = Math.max(-half + 1.1, side - (v.spec.width + block.spec.width) / 2 - 0.75)
        a.passing = true
      } else a.passing = false
    }
    // a siren behind: pull over to the kerb
    let siren = false
    for (const p of this.police) {
      const rx = p.v.x - v.x,
        rz = p.v.z - v.z
      if (!p.hold && p.v.speedF > 6 && rx * rx + rz * rz < 2000 && rx * fx + rz * fz < 2) siren = true
    }
    if (siren && !a.passing) want = Math.max(want, half - 1.3)
    a.off += clamp(want - a.off, -2.2 * h, 1.5 * h)
    tx += -segDirZ * a.off
    tz += segDirX * a.off
    const dx = tx - v.x,
      dz = tz - v.z
    const dl = Math.hypot(dx, dz) || 1
    const sinA = (dx * lx + dz * lz) / dl,
      cosA = (dx * fx + dz * fz) / dl
    const steer = clamp(Math.atan2(2 * v.spec.wheelbase * sinA, Math.max(3, dl)) / v.spec.steerMax, -1, 1)

    // speed targets
    let target = SPEED_LIMIT[edgeC] * a.cruise
    if (siren) target *= 0.45
    if (a.passing) target = Math.min(target, 9)
    if (v.spec.kind === 'bus') target *= 0.8
    // corners ahead
    {
      let acc = 0
      for (let i = a.pi; i < Math.min(a.path.length - 1, a.pi + 3); i++) {
        const [x0, z0] = node(i - 1),
          [x1, z1] = node(i),
          [x2, z2] = node(i + 1)
        const d1x = x1 - x0,
          d1z = z1 - z0,
          d2x = x2 - x1,
          d2z = z2 - z1
        const ang = Math.abs(wrapAngle(Math.atan2(d2x, d2z) - Math.atan2(d1x, d1z)))
        acc += Math.hypot(d1x, d1z)
        const dist = Math.hypot(x1 - v.x, z1 - v.z)
        if (ang > 0.25) {
          const vc = Math.max(3.2, 10.5 * (1 - ang / 2.1))
          const brakeDist = Math.max(0, (vF * vF - vc * vc) / (2 * 3.5))
          if (dist < brakeDist + 6) target = Math.min(target, vc + Math.max(0, (dist - 6) * 0.6))
        }
        if (acc > 90) break
      }
    }
    // traffic lights: stop at the painted line of the street the car arrives on
    {
      let far = Math.hypot(node(a.pi)[0] - v.x, node(a.pi)[1] - v.z)
      for (let i = a.pi; i < a.path.length && far < 90; i++) {
        if (i > a.pi) far += Math.hypot(node(i)[0] - node(i - 1)[0], node(i)[1] - node(i - 1)[1])
        const arm = g.approach.get(a.path[i - 1] + '>' + a.path[i])
        if (!arm) continue
        if (!arm.j.lights) {
          // no lamps: the bigger street goes first, among equals the car from the right
          const gap = far - arm.hw - v.spec.length / 2 - 2.5
          if (gap < -1 || gap > 6 + (vF * vF) / 5) {
            if (gap > 0) break
            continue
          }
          let give = false
          for (const o of others) {
            if (o === v) continue
            const jx = arm.j.x - o.x,
              jz = arm.j.z - o.z
            const jd = Math.hypot(jx, jz)
            if (jd > 26 || o.speedF < 1.5) continue
            const ox = Math.sin(o.psi),
              oz = Math.cos(o.psi)
            if (jd > 6 && ox * jx + oz * jz < 0) continue
            const cross = fx * oz - fz * ox
            if (Math.abs(cross) < 0.6) continue
            const c = this.driver.get(o)?.cls ?? (o.speedF > 9 ? 2 : 4)
            const right = (o.x - v.x) * lx + (o.z - v.z) * lz < 0
            if (c < edgeC || (c === edgeC && right)) give = true
          }
          if (give && a.yielded < 5) {
            a.yielded += h
            a.queued = true
            target = Math.min(target, Math.max(0, gap * 0.6))
          } else {
            a.yielded = Math.max(0, a.yielded - h * 0.5)
            // slow down enough to look
            if (edgeC >= 3) target = Math.min(target, 6 + Math.max(0, gap) * 0.5)
          }
          break
        }
        const lamp = lampOf(arm.j, arm.group, g.time)
        const gap = far - arm.stop - v.spec.length / 2 - 0.4
        if (lamp === 'G' || gap < -2.5) continue
        // on amber a car that can no longer stop comfortably drives on
        if (lamp === 'Y' && gap < (vF * vF) / 7) continue
        if (gap < 6 + (vF * vF) / 6) {
          target = Math.min(target, Math.max(0, gap * 0.6))
          a.queued = true
        }
        break
      }
    }
    // people on the road
    for (const w of this.walkers) {
      const rx = w.x - v.x,
        rz = w.z - v.z
      const ahead = rx * fx + rz * fz - v.spec.length / 2
      if (ahead < -1 || ahead > 5 + (vF * vF) / 5) continue
      if (Math.abs(rx * lx + rz * lz) > v.spec.width / 2 + (ahead < 9 ? 2.6 : 1.5)) continue
      target = Math.min(target, Math.max(0, (ahead - 2.2) * 0.7))
      a.queued = true
    }
    // following distance
    let blocked = false
    for (const o of others) {
      if (o === v) continue
      const rx = o.x - v.x,
        rz = o.z - v.z
      const ahead = rx * fx + rz * fz
      if (ahead < 0.5 || ahead > 30 + vF * 1.2) continue
      const lat = Math.abs(rx * lx + rz * lz)
      if (lat > (v.spec.width + o.spec.width) / 2 + (a.passing ? 0.12 : 0.55)) continue
      const oSpeed = o.speedF * Math.cos(wrapAngle(o.psi - v.psi))
      const d = this.driver.get(o)
      if (d?.queued && ahead < 14) a.queued = true
      // keep room to steer out behind something that will not move
      const stands = Math.abs(o.speedF) < 0.5 && !d?.queued
      const gap = ahead - (v.spec.length + o.spec.length) / 2 - (stands && !a.passing ? 5.5 : a.passing ? 0.8 : 2.5)
      target = Math.min(target, Math.max(0, oSpeed + gap * 0.65))
      if (gap < 1) blocked = true
    }
    const err = target - vF
    v.controls.throttle = err > 0 ? clamp(err * 0.4, 0, 0.75) : 0
    v.controls.brake = err < -0.3 ? clamp(-err * 0.35, 0, 0.9) : 0
    if (target < 0.2 && vF < 0.6) v.controls.brake = 0.6
    v.controls.steer = cosA < -0.3 ? Math.sign(sinA || 1) : steer
    v.controls.handbrake = 0
    if (Math.abs(vF) < 0.4 && !blocked && target > 1) a.stuck += h
    else a.stuck = Math.max(0, a.stuck - h)
    if (a.stuck > 6) {
      a.stuck = 0
      a.wait = 0
      v.group.visible = false
    }
  }

  private policeAI(a: AICar, player: Vehicle, h: number) {
    const v = a.v
    if (a.hold) {
      v.controls = { throttle: 0, brake: v.speedF > 0.5 ? 1 : 0, steer: 0, handbrake: 1 }
      return
    }
    const g = this.graph
    const dx = player.x - v.x,
      dz = player.z - v.z
    const dist = Math.hypot(dx, dz)
    a.repath -= h
    if (a.repath <= 0) {
      a.repath = 1.2
      const from = g.nearest(v.x, v.z, 5, 60)
      const to = g.nearest(player.x, player.z, 5, 90)
      a.path = g.path(from, to, 5)
      a.pi = 0
      if (a.path.length > 1) {
        // already past the first node on the way to the second: don't turn back for it
        const p = a.path[0],
          q = a.path[1]
        if ((v.x - g.xs[p]) * (g.xs[q] - g.xs[p]) + (v.z - g.zs[p]) * (g.zs[q] - g.zs[p]) > 0) a.pi = 1
      }
    }
    while (a.pi < a.path.length - 1 && Math.hypot(g.xs[a.path[a.pi]] - v.x, g.zs[a.path[a.pi]] - v.z) < 11) a.pi++
    let corner = 99
    // aim: direct intercept when close, otherwise follow route nodes
    let tx = player.x + player.vx * 0.45,
      tz = player.z + player.vz * 0.45
    if (dist > 55 && a.path.length > 1) {
      const n = a.path[Math.min(a.path.length - 1, a.pi)]
      tx = g.xs[n]
      tz = g.zs[n]
      // brake for the bend at the next node
      const m = a.path[Math.min(a.path.length - 1, a.pi + 1)]
      const ax = tx - v.x,
        az = tz - v.z,
        bx = g.xs[m] - tx,
        bz = g.zs[m] - tz
      const al = Math.hypot(ax, az) || 1,
        bl = Math.hypot(bx, bz)
      if (bl > 0.5) {
        const c = clamp((ax * bx + az * bz) / (al * bl), 0, 1)
        const vc = 8 + 26 * c * c * c
        corner = Math.sqrt(vc * vc + 2 * 5.5 * Math.max(0, al - 8))
      }
    }
    const fx = Math.sin(v.psi),
      fz = Math.cos(v.psi),
      lx = Math.cos(v.psi),
      lz = -Math.sin(v.psi)
    const ddx = tx - v.x,
      ddz = tz - v.z
    const dl = Math.hypot(ddx, ddz) || 1
    const sinA = (ddx * lx + ddz * lz) / dl,
      cosA = (ddx * fx + ddz * fz) / dl
    let steer = clamp(Math.atan2(2 * v.spec.wheelbase * sinA, Math.max(4, Math.min(dl, 14))) / v.spec.steerMax, -1, 1)
    if (cosA < -0.2) steer = Math.sign(sinA || 1)
    const vF = v.speedF
    let target = dist > 60 ? 34 : dist > 20 ? 26 : Math.max(10, player.speed + 6)
    if (player.speed < 6 && dist < 60) target = dist > 38 ? 17 : 9 // suspect on foot or stopped: pull up, don't ram
    target = Math.min(target, corner)
    const turn = Math.acos(clamp(cosA, -1, 1))
    target *= 1 - 0.65 * clamp(turn / 1.6, 0, 1)
    const err = target - vF
    v.controls.throttle = clamp(err * 0.5, 0, 1)
    v.controls.brake = err < -1 ? clamp(-err * 0.25, 0, 1) : 0
    v.controls.steer = steer
    v.controls.handbrake = turn > 1.1 && vF > 12 ? 0.5 : 0
    // unstick by reversing
    if (a.reverseT > 0) {
      a.reverseT -= h
      v.controls.throttle = 0
      v.controls.brake = 1
      v.controls.steer = -Math.sign(sinA || 1)
    } else if (Math.abs(vF) < 1.2 && dist > 10) {
      a.stuck += h
      if (a.stuck > 1.4) {
        a.stuck = 0
        a.reverseT = 1.1
      }
    } else a.stuck = Math.max(0, a.stuck - h)
  }
}
