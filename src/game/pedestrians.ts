import * as THREE from 'three'
import type { Heightfield, RoadData } from './data'
import type { BuildingIndex, NavGraph, RoadIndex } from './roadnet'
import type { Vehicle } from './vehicle'
import type { Plaza } from './plazas'
import { bodyMaterial } from '../graphics/bodyMaterials'
import { HAIR, JACKETS, PANTS, PART, SCARF, SHIRTS, SKIN } from './humans'
import { simplify } from '../graphics/simplify'
import { bodyPart, type SculptName } from './body'
import type { NpcDef } from './shops'
import { mayWalk, type Arm } from './junctions'
import { WALK_UP, asphaltLift } from './roads'
import { KIT_CODE, KIT_SLEEVE, kitId, kitMaterial } from './kit'

export interface Ped {
  active: boolean
  x: number
  z: number
  y: number
  yaw: number
  speed: number
  phase: number
  scale: number
  shirt: number
  pants: number
  skin: number
  hair: number
  scarf: number // -1 none
  coat: boolean
  female: boolean
  sleeves: boolean
  jacket?: string // open jacket over the top
  gakgos?: boolean // eight-cornered cap, waistcoat and sash
  gait?: number // walking speed as the body shows it: eases in and out
  lastYaw?: number
  bank?: number
  girth?: number // 0.9 slim .. 1.15 stout
  a: number
  b: number
  t: number
  side: number
  road: number
  plaza: Plaza | null
  tx: number
  tz: number
  wait: number
  down: number
  vx: number
  vz: number
  fade: number
  hero?: boolean
  move: number // current ground speed (animation)
  talk?: number
  npc?: boolean
  name?: string
  role?: string
  shopId?: number
  shirtHex?: string
  pantsHex?: string
  skinHex?: string
  hairHex?: string
  shoeHex?: string
  hairStyle?: number // 0 short, 1 long, 2 bald, 3 cap
  beard?: boolean
  kit?: number // Elazığspor shirt
  thief?: boolean
  // combat state
  hp?: number
  dead?: boolean
  mode?: 'flee' | 'fight' | 'cop'
  mt?: number // seconds in the current mode
  stop?: number // keep this far from the goal (tx, tz)
  cd?: number
  stagger?: number
  aim?: number // arm raised, value = downward pitch
  aim2?: boolean // second hand on the weapon
  gun?: 'bat' | 'pistol' | 'smg' | 'shotgun' | 'rpg'
  punch?: number // seconds since the swing started
  punchArm?: number
  // walking: the way to the next corner
  legs?: Leg[]
  next?: { a: number; b: number; road: number; side: number }
  on?: boolean // on the carriageway
  h?: number // height of the paving under the feet
  held?: number
  turns?: number
  sockHex?: string // shorts and socks
  shoot?: number // seconds left of a kick
  cheer?: boolean
}
interface Leg {
  x: number
  z: number
  h: number
  arm?: Arm
  over?: boolean
}
interface Way {
  to: number
  road: number
  c: number
  dx: number
  dz: number
  phi: number
}

const m4 = new THREE.Matrix4()
const root = new THREE.Matrix4()
const hip = new THREE.Matrix4()
const knee = new THREE.Matrix4()
const CAPS = ['#23262b', '#6d1429', '#2c3a4d', '#5d5a50']
const chest = new THREE.Matrix4()
const shoulder = new THREE.Matrix4()
const elbow = new THREE.Matrix4()
const part = new THREE.Matrix4()
const q = new THREE.Quaternion()
const e = new THREE.Euler()
const sc = new THREE.Vector3()
const pp = new THREE.Vector3()
const one = new THREE.Vector3(1, 1, 1)
const col = new THREE.Color()

type Gun = 'bat' | 'pistol' | 'smg' | 'shotgun' | 'rpg'
type Names = SculptName | `${SculptName}#` | `${SculptName}~` | Gun | 'kit' | 'kit#' | 'kitArm' | 'kitArm#'
const BODY: [SculptName, number][] = [['kasket', 1], ['yelek', 1], ['kusak', 1], ['torso', 1], ['torsoF', 1], ['jacket', 1], ['pelvis', 1], ['head', 1], ['headF', 1], ['hair', 1], ['hairF', 1], ['hairLong', 1], ['scarf', 1], ['beard', 1], ['cap', 1], ['coat', 1], ['face', 1], ['upArm', 2], ['sleeve', 2], ['bareArm', 2], ['foreArm', 2], ['cuff', 2], ['hand', 1], ['handL', 1], ['fist', 1], ['fistL', 1], ['thigh', 2], ['shin', 2], ['shoe', 2]]
/** sculpted full-detail bodies are drawn for at most this many people */
const HI_MAX = 14
/** metres from the camera beyond which a person is drawn from a few hundred triangles */
const FAR = 32

const GUNS: string[] = ['bat', 'pistol', 'smg', 'shotgun', 'rpg']
const GUN_COL: Record<string, string> = { bat: '#b98a56', pistol: '#1d2024', smg: '#23272c', shotgun: '#33281f', rpg: '#4a5a3a' }

export class Pedestrians {
  group = new THREE.Group()
  count = 70
  private peds: Ped[] = []
  hero: Ped
  private meshes = {} as Record<Names, THREE.InstancedMesh>
  private n = {} as Record<Names, number>
  private max = 200
  /** height of the paving above the terrain */
  lift: (x: number, z: number) => number = () => 0.18
  /** moves a walker out of parked cars */
  avoid: ((x: number, z: number) => [number, number]) | null = null
  groundY: number | null = null
  private npcList: Ped[] = []
  private visNpcs: Ped[] = []
  private fx = 0
  private fz = 0
  hits = 0
  onHit: ((x: number, z: number) => void) | null = null

  constructor(
    private hf: Heightfield,
    private graph: NavGraph,
    private roads: RoadData[],
    private plazas: Plaza[],
  ) {
    const cap = (name: Names, geo: THREE.BufferGeometry, n: number, m: THREE.Material) => {
      const im = new THREE.InstancedMesh(geo, m, n)
      im.frustumCulled = false
      im.castShadow = !name.startsWith('face')
      im.receiveShadow = !name.startsWith('face')
      im.count = 0
      this.group.add(im)
      this.meshes[name] = im
    }
    const std = (roughness: number, metalness = 0, vertexColors = true) => {
      const m = new THREE.MeshStandardMaterial({ roughness, metalness, vertexColors })
      m.userData.noOv = true // world-space micro noise would swim over a moving body
      return m
    }
    const skinM = bodyMaterial('skin'),
      cloth = bodyMaterial('knit'),
      denim = bodyMaterial('denim'),
      wool = bodyMaterial('coat'),
      hairM = bodyMaterial('hair'),
      eyes = std(0.12),
      leather = bodyMaterial('leather')
    const matOf = (n: SculptName) => (n === 'head' || n === 'headF' || n.startsWith('hand') || n.startsWith('fist') || n === 'foreArm' || n === 'bareArm' ? skinM : n === 'hair' || n === 'hairF' || n === 'hairLong' || n === 'beard' ? hairM : n === 'face' ? eyes : n === 'shoe' ? leather : n === 'thigh' || n === 'shin' || n === 'pelvis' ? denim : n === 'coat' || n === 'jacket' || n === 'kasket' || n === 'yelek' ? wool : cloth)
    for (const [n, per] of BODY) {
      cap(n, bodyPart(n, false), (this.max + 150) * per, matOf(n))
      cap(`${n}#`, bodyPart(n, true), HI_MAX * per, matOf(n))
      if (n !== 'face') cap(`${n}~`, simplify(bodyPart(n, false), n.startsWith('head') || n.startsWith('hand') || n.startsWith('fist') ? 0.035 : 0.05), (this.max + 150) * per, matOf(n))
    }
    for (const hi of [false, true]) {
      const t = bodyPart('torso', hi),
        a = bodyPart('sleeve', hi)
      cap(hi ? 'kit#' : 'kit', t, hi ? HI_MAX : this.max + 150, bodyMaterial('knit', kitMaterial(t, 'body')))
      cap(hi ? 'kitArm#' : 'kitArm', a, (hi ? HI_MAX : this.max + 150) * 2, bodyMaterial('knit', kitMaterial(t, 'sleeve', a)))
    }
    for (const g of GUNS) cap(g as Names, PART[g as Gun], this.max, std(g === 'bat' ? 0.7 : 0.38, g === 'bat' ? 0 : 0.6, false))
    const blank = () => this.blank()
    for (let i = 0; i < this.max; i++) this.peds.push(blank())
    this.hero = blank()
    this.hero.hero = true
    Object.assign(this.hero, { shirt: SHIRTS.indexOf('#2f5d8a'), pants: 5, skin: 1, hair: 1, scarf: -1, female: false, scale: 1.02, sleeves: true })
  }

  setNpcs(defs: NpcDef[]) {
    this.npcList = defs.map((d) => {
      const p = this.blank()
      p.active = true
      p.npc = true
      p.x = d.x
      p.z = d.z
      p.yaw = d.yaw
      p.y = this.hf.at(d.x, d.z) + 0.18
      p.female = d.female
      p.scale = d.female ? 0.95 : 1.02
      p.skin = d.skin
      p.hair = d.hair
      p.scarf = d.scarf ? d.skin % SCARF.length : -1
      p.coat = d.coat
      p.sleeves = true
      p.shirtHex = d.shirt
      p.pantsHex = d.coat ? '#2b2b30' : '#1d2430'
      p.name = d.name
      p.role = d.role
      p.shopId = d.shopId
      return p
    })
  }
  /** officers currently on foot */
  cops: Ped[] = []
  addCop(x: number, z: number): Ped {
    const p = this.blank()
    Object.assign(p, { active: true, x, z, y: this.hf.at(x, z) + 0.18, mode: 'cop', hp: 130, gun: 'pistol', shirtHex: '#1b2f57', pantsHex: '#141a26', hairStyle: 3, sleeves: true, scale: 1.03, skin: Math.floor(Math.random() * SKIN.length), phase: Math.random() * 6 })
    this.cops = this.cops.filter((c) => c.active)
    this.cops.push(p)
    return p
  }
  /** everyone who can be hit: street pedestrians and officers */
  crowd(): Ped[] {
    const out: Ped[] = []
    for (let i = 0; i < Math.min(this.count, this.peds.length); i++) if (this.peds[i].active) out.push(this.peds[i])
    for (const c of this.cops) if (c.active) out.push(c)
    return out
  }
  /** a driver thrown out of a stolen car */
  eject(x: number, z: number, fx: number, fz: number, fight: boolean) {
    const p = this.peds.slice(0, this.count).sort((a, b) => Math.hypot(b.x - x, b.z - z) - Math.hypot(a.x - x, a.z - z))[0]
    if (!p) return
    this.look(p)
    Object.assign(p, { active: true, x, z, y: this.hf.at(x, z) + 0.18, mode: fight ? 'fight' : 'flee', mt: 0, tx: fx, tz: fz, stagger: 1.1 })
  }
  /** goal-driven movement for people who run, fight or chase */
  private act(p: Ped, dt: number) {
    p.mt = (p.mt ?? 0) + dt
    if ((p.stagger ?? 0) > 0) {
      p.stagger = p.stagger! - dt
      p.move = 0
      return
    }
    const flee = p.mode === 'flee'
    let dx = p.tx - p.x,
      dz = p.tz - p.z
    const d = Math.hypot(dx, dz) || 1
    dx /= d
    dz /= d
    let sp = flee ? 4.7 : p.speed
    if (flee) {
      dx = -dx
      dz = -dz
      if (p.mt! > 9 && Math.hypot(p.x - this.fx, p.z - this.fz) > 70) {
        p.active = false
        return
      }
    } else if (d < (p.stop ?? 1)) sp = 0
    let x = p.x + dx * sp * dt,
      z = p.z + dz * sp * dt
    const hit = this.solid?.resolve(x, z, 0.35)
    if (hit) {
      x += hit.nx * hit.depth
      z += hit.nz * hit.depth
      // slide along the wall instead of pushing into it
      const side = Math.sign(-hit.nz * dx + hit.nx * dz) || 1
      x += -hit.nz * side * sp * 0.7 * dt
      z += hit.nx * side * sp * 0.7 * dt
    }
    p.x = x
    p.z = z
    p.move = sp
    p.phase += dt * (1.2 + sp * 1.75)
    const want = Math.atan2(dx, dz)
    p.yaw += Math.atan2(Math.sin(want - p.yaw), Math.cos(want - p.yaw)) * Math.min(1, 10 * dt)
  }
  solid: BuildingIndex | null = null
  /** the hero was run over: speed of the car */
  onHeroHit: ((sp: number) => void) | null = null
  /** nearest pedestrian or shop worker within r metres that can be talked to */
  nearestTalker(x: number, z: number, r: number): Ped | null {
    let best: Ped | null = null,
      bd = r
    const pool = [...this.peds.slice(0, this.count), ...this.visNpcs]
    for (const p of pool) {
      if (!p.active || p.down >= 0 || p.mode) continue
      const d = Math.hypot(p.x - x, p.z - z)
      if (d < bd) {
        bd = d
        best = p
      }
    }
    return best
  }
  private faceTo(p: Ped, x: number, z: number, dt: number) {
    let d = Math.atan2(x - p.x, z - p.z) - p.yaw
    d = Math.atan2(Math.sin(d), Math.cos(d))
    p.yaw += d * Math.min(1, 8 * dt)
  }
  /** footballers and the queue at the ticket office, moved by match.ts */
  extras: Ped[] = []
  /** on match days the streets round the stadium fill with supporters */
  fanZone: { x: number; z: number; r: number } | null = null
  stranger(): Ped {
    const p = this.blank()
    this.look(p)
    p.active = true
    return p
  }
  /** players from other computers, moved by multi.ts */
  guests: Ped[] = []
  guest(): Ped {
    const p = this.blank()
    this.guests.push(p)
    return p
  }
  private blank(): Ped {
    return { active: false, x: 0, z: 0, y: 0, yaw: 0, speed: 1.3, phase: 0, scale: 1, shirt: 0, pants: 0, skin: 0, hair: 0, scarf: -1, coat: false, female: false, sleeves: false, a: -1, b: -1, t: 0, side: 1, road: -1, plaza: null, tx: 0, tz: 0, wait: 0, down: -1, vx: 0, vz: 0, fade: 1, move: 0 }
  }

  setCount(n: number) {
    this.count = Math.min(this.max, Math.max(0, Math.round(n)))
  }

  // ---- hero (the player on foot) ----
  spawnHero(x: number, z: number, yaw: number) {
    const h = this.hero
    h.active = true
    h.x = x
    h.z = z
    h.yaw = yaw
    h.down = -1
    h.fade = 1
    h.y = this.hf.at(x, z) + 0.18
    h.move = 0
  }
  removeHero() {
    this.hero.active = false
  }
  /** called by the engine each physics step with the already-collided position */
  moveHero(x: number, z: number, yaw: number | null, speed: number) {
    const h = this.hero
    h.x = x
    h.z = z
    if (yaw !== null) h.yaw = yaw
    h.move = speed
    h.y = this.groundY !== null ? this.groundY + 0.18 : this.hf.at(x, z) + this.lift(x, z)
  }

  private place(p: Ped, px: number, pz: number, minD: number, maxD: number): boolean {
    const near = this.plazas.filter((z) => Math.hypot(z.x - px, z.z - pz) < 260)
    if (near.length && Math.random() < 0.3) {
      const pl = near[Math.floor(Math.random() * near.length)]
      const a = Math.random() * 6.283,
        r = Math.sqrt(Math.random()) * pl.r * 0.85
      p.plaza = pl
      p.x = pl.x + Math.cos(a) * r
      p.z = pl.z + Math.sin(a) * r
      if (!this.clear(p.x, p.z)) return false
      p.tx = p.x
      p.tz = p.z
      p.wait = Math.random() * 3
      p.speed = 0.7 + Math.random() * 0.4
      return Math.hypot(p.x - px, p.z - pz) >= minD
    }
    p.plaza = null
    for (let k = 0; k < 20; k++) {
      const ang = Math.random() * 6.283
      const d = minD + Math.random() * (maxD - minD)
      const n = this.graph.nearest(px + Math.cos(ang) * d, pz + Math.sin(ang) * d, 4, 60)
      if (n < 0) continue
      const opts = this.graph.arms[n].filter((q) => this.paved(q))
      if (!opts.length) continue
      const ed = opts[Math.floor(Math.random() * opts.length)]
      p.a = n
      p.b = ed.to
      p.road = ed.road
      p.side = Math.random() < 0.5 ? -1 : 1
      p.speed = 1.1 + Math.random() * 0.7
      p.legs = []
      p.wait = 0
      const [x, z] = this.beside(n, ed.to, ed.road, p.side, 0.15 + Math.random() * 0.7)
      if (Math.hypot(x - px, z - pz) < minD * 0.8 || !this.clear(x, z)) continue
      p.x = x
      p.z = z
      p.h = asphaltLift(ed.c) + WALK_UP
      return true
    }
    return false
  }

  /** streets with a pavement */
  private paved(q: { road: number; c: number }) {
    const r = this.roads[q.road]
    return q.c >= 2 && q.c <= 4 && !r.b && !r.u
  }
  /** a spot on the pavement of the street a-b; side +1 = left of the walking direction (-dz, dx) */
  private beside(a: number, b: number, road: number, side: number, t: number): [number, number] {
    const g = this.graph
    const dx = g.xs[b] - g.xs[a],
      dz = g.zs[b] - g.zs[a]
    const o = ((this.roads[road].w / 2 + 0.95) * side) / (Math.hypot(dx, dz) || 1)
    return [g.xs[a] + dx * t - dz * o, g.zs[a] + dz * t + dx * o]
  }
  /** no carriageway under this point */
  roadIndex: RoadIndex | null = null
  private clear(x: number, z: number) {
    return !this.roadIndex?.asphalt(x, z, -1, -0.15)
  }
  private clearPath(x0: number, z0: number, x1: number, z1: number) {
    const n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 1.5)
    for (let i = 1; i <= n; i++) if (!this.clear(x0 + ((x1 - x0) * i) / n, z0 + ((z1 - z0) * i) / n)) return false
    return true
  }
  /** where the pavements of two neighbouring streets meet; sa, sb = side of each street seen from the node */
  private corner(n: number, A: Way, sa: number, B: Way, sb: number): [number, number] | null {
    const g = this.graph
    const ha = (this.roads[A.road].w / 2 + 0.95) * sa,
      hb = (this.roads[B.road].w / 2 + 0.95) * sb
    const x = g.xs[n],
      z = g.zs[n]
    const ax = -A.dz * ha,
      az = A.dx * ha,
      bx = -B.dz * hb,
      bz = B.dx * hb
    const cr = A.dx * B.dz - A.dz * B.dx
    if (Math.abs(cr) < 0.2) return A.dx * B.dx + A.dz * B.dz < 0 ? [x + (ax + bx) / 2, z + (az + bz) / 2] : null
    const u = ((bx - ax) * B.dz - (bz - az) * B.dx) / cr
    return u < -9 || u > 18 ? null : [x + ax + A.dx * u, z + az + A.dz * u]
  }
  private ways(n: number): Way[] {
    const g = this.graph
    return g.arms[n]
      .map((q) => {
        const dx = g.xs[q.to] - g.xs[n],
          dz = g.zs[q.to] - g.zs[n]
        const l = Math.hypot(dx, dz) || 1
        return { ...q, dx: dx / l, dz: dz / l, phi: Math.atan2(dz, dx) }
      })
      .sort((p, q) => p.phi - q.phi)
  }
  /** Decides how to go on at the end of the street: round the corner, or over a crosswalk or a side street's mouth. */
  private plan(p: Ped) {
    const g = this.graph
    const ways = this.ways(p.b)
    const at = ways.findIndex((w) => w.to === p.a)
    if (at < 0) {
      p.active = false
      return
    }
    const A = ways[at],
      N = ways.length,
      s = p.side
    const way = (k: number) => ways[(((at - s * k) % N) + N) % N]
    const walkH = (c: number) => asphaltLift(c) + WALK_UP
    type Opt = { legs: Leg[]; to: Way; side: number; score: number }
    const opts: Opt[] = []
    /** over the painted crosswalk of a street, from its side `from` (seen from the node) to the other */
    const zebra = (w: Way, from: number): Leg[] | null => {
      const arm = g.armOf.get(p.b + '>' + w.to)
      if (!arm?.cross) return null
      const o = arm.hw + 0.95
      const v = Math.random() * 1.8 - 0.9
      const P = (sd: number) => [arm.x - arm.dz * o * sd + arm.dx * v, arm.z + arm.dx * o * sd + arm.dz * v]
      const [x0, z0] = P(from),
        [x1, z1] = P(-from)
      return [
        { x: x0, z: z0, h: walkH(w.c) },
        { x: x1, z: z1, h: walkH(w.c), arm, over: true },
      ]
    }
    let legs: Leg[] = []
    let prev = A,
      ps = -s
    for (let k = 1; k <= Math.min(N - 1, 3); k++) {
      const B = way(k)
      const c = this.corner(p.b, prev, ps, B, s)
      if (!c) break
      legs = [...legs, { x: c[0], z: c[1], h: walkH(B.c) }]
      if (this.paved(B)) opts.push({ legs, to: B, side: s, score: -(B.dx * A.dx + B.dz * A.dz) + Math.random() * 1.3 })
      // go on past B: only where people may cross
      const zb = zebra(B, s)
      if (zb) legs = [...legs, ...zb]
      else if (B.c >= 4) {
        const n = way(k + 1)
        const c2 = k + 1 < N ? this.corner(p.b, B, -s, n, s) : null
        if (!c2 || Math.hypot(c2[0] - c[0], c2[1] - c[1]) > 13) break
        legs = [...legs, { x: c2[0], z: c2[1], h: walkH(B.c), over: true }]
      } else break
      prev = B
      ps = -s
    }
    // over to the other side of this same street, and on from there
    const own = Math.random() < 0.3 ? zebra(A, -s) : null
    if (own && this.clearPath(p.x, p.z, own[0].x, own[0].z)) {
      p.legs = own
      p.next = { a: p.a, b: p.b, road: p.road, side: -s }
      return
    }
    opts.sort((q, r) => r.score - q.score)
    for (const o of opts) {
      let x = p.x,
        z = p.z,
        ok = true
      for (const l of o.legs) {
        if (!l.over && !this.clearPath(x, z, l.x, l.z)) {
          ok = false
          break
        }
        x = l.x
        z = l.z
      }
      if (!ok) continue
      p.legs = o.legs
      p.next = { a: p.b, b: o.to.to, road: o.to.road, side: o.side }
      return
    }
    // nowhere to go without stepping on the road: turn round on the same pavement
    p.turns = (p.turns ?? 0) + 1
    if (p.turns > 3) {
      p.wait = 3 + Math.random() * 5
      p.turns = 0
      if (Math.hypot(p.x - this.fx, p.z - this.fz) > 35) p.active = false
    }
    p.legs = []
    p.next = undefined
    ;[p.a, p.b] = [p.b, p.a]
    p.side = -p.side
  }
  /** may this person step onto the road now? */
  private mayGo(p: Ped, l: Leg, player: Vehicle | null, others: Vehicle[]) {
    const lights = !!l.arm?.j.lights
    if (lights && !mayWalk(l.arm!, this.graph.time)) return false
    const mx = (p.x + l.x) / 2,
      mz = (p.z + l.z) / 2
    const patient = (p.held ?? 0) < 5
    for (const v of player ? [player, ...others] : others) {
      const dx = mx - v.x,
        dz = mz - v.z
      const d = Math.hypot(dx, dz)
      if (d < 4.5 && v.speed > 0.3) return false
      // on green only a car that is turning in matters: the others are held by their red light
      if (lights && d > 13) continue
      if (d < 26 && v.speed > 1.5 && patient && (dx * Math.sin(v.psi) + dz * Math.cos(v.psi)) / d > 0.5) return false
    }
    return true
  }
  /** people on the road right now: cars wait for them */
  crossers: Ped[] = []
  private walk(p: Ped, dt: number, player: Vehicle | null, others: Vehicle[]) {
    if (p.wait > 0) {
      p.wait -= dt
      p.move = 0
      return
    }
    if (!p.legs?.length) {
      this.plan(p)
      p.move = 0
      if (!p.legs?.length) return
    }
    const l = p.legs[0]
    if (l.over && !p.on) {
      if (!this.mayGo(p, l, player, others)) {
        p.held = (p.held ?? 0) + dt
        p.move = 0
        this.faceTo(p, l.x, l.z, dt)
        return
      }
      p.on = true
      p.held = 0
    }
    const dx = l.x - p.x,
      dz = l.z - p.z
    const d = Math.hypot(dx, dz)
    const sp = p.speed * (p.on ? 1.25 : 1)
    if (d < sp * dt + 0.12) {
      p.x = l.x
      p.z = l.z
      p.h = l.h
      p.on = false
      p.legs.shift()
      if (!p.legs.length && p.next) {
        if (p.next.a !== p.a) p.turns = 0
        Object.assign(p, p.next)
        p.next = undefined
      }
      return
    }
    p.x += (dx / d) * sp * dt
    p.z += (dz / d) * sp * dt
    p.move = sp
    p.phase += dt * sp * 4.2
    this.faceTo(p, l.x, l.z, dt)
    if (p.on) {
      this.crossers.push(p)
      p.h = l.h - WALK_UP
    }
  }

  private spawn(p: Ped, px: number, pz: number, minD: number, maxD: number) {
    if (!this.place(p, px, pz, minD, maxD)) {
      p.active = false
      return
    }
    p.active = true
    this.look(p)
  }
  private look(p: Ped) {
    p.down = -1
    p.fade = 1
    Object.assign(p, { hp: 100, dead: false, mode: undefined, mt: 0, stop: 1, cd: undefined, stagger: 0, aim: undefined, gun: undefined, punch: undefined, talk: 0, name: undefined })
    p.female = Math.random() < 0.45
    p.scale = (p.female ? 0.93 : 1) * (0.94 + Math.random() * 0.14)
    p.shirt = Math.floor(Math.random() * SHIRTS.length)
    p.pants = Math.floor(Math.random() * PANTS.length)
    p.skin = Math.floor(Math.random() * SKIN.length)
    p.hair = Math.floor(Math.random() * HAIR.length)
    p.scarf = p.female && Math.random() < 0.5 ? Math.floor(Math.random() * SCARF.length) : -1
    p.coat = p.female ? Math.random() < 0.55 : false
    p.sleeves = Math.random() < 0.4
    p.phase = Math.random() * 6.28
    p.thief = false
    p.shirtHex = p.pantsHex = p.kit = undefined
    p.girth = 0.93 + Math.random() * 0.2
    p.gakgos = !p.female && !p.coat && Math.random() < 0.07 // the older men of Harput still dress like this
    if (p.gakgos) p.sleeves = true
    p.jacket = !p.coat && Math.random() < 0.42 ? JACKETS[Math.floor(Math.random() * JACKETS.length)] : undefined
    p.hairStyle = p.female ? (Math.random() < 0.8 ? 1 : 0) : Math.random() < 0.1 ? 2 : Math.random() < 0.12 ? 3 : 0
    p.beard = !p.female && Math.random() < 0.38
    p.shoeHex = Math.random() < 0.45 ? '#1c1b1b' : Math.random() < 0.5 ? '#8d8a84' : '#4a3426'
    const fz = this.fanZone
    const mad = !!fz && Math.hypot(p.x - fz.x, p.z - fz.z) < fz.r
    if (mad && Math.random() < 0.7) p.coat = false
    if (!p.coat && Math.random() < (mad ? 0.85 : 0.14)) this.wear(p, Math.random() < 0.65 ? 0 : 1)
  }
  /** Elazığspor supporters */
  wear(p: Ped, k: number) {
    p.kit = k
    p.jacket = undefined
    p.gakgos = false
    p.sleeves = false
    p.shirtHex = KIT_SLEEVE[k]
  }
  /** a burglar bolts out of a house door */
  burglar(x: number, z: number, fx: number, fz: number): Ped | null {
    const p = this.peds.slice(0, this.count).filter((q) => q.down < 0 && !q.mode).sort((a, b) => Math.hypot(b.x - x, b.z - z) - Math.hypot(a.x - x, a.z - z))[0]
    if (!p) return null
    this.look(p)
    p.kit = undefined
    Object.assign(p, { active: true, x, z, y: this.hf.at(x, z) + 0.18, mode: 'flee', mt: 0, tx: fx, tz: fz, hp: 60, thief: true, jacket: undefined, beard: false, female: false, scarf: -1, coat: false, sleeves: true, shirtHex: '#17181b', pantsHex: '#1d1f24', hairStyle: 3 })
    return p
  }

  private step = 0
  update(dt: number, fx: number, fz: number, player: Vehicle | null, others: Vehicle[]) {
    this.clock += dt
    this.step = dt
    this.fx = fx
    this.fz = fz
    const hp = this.hero
    this.visNpcs = []
    this.crossers = []
    for (const n of this.npcList) {
      if (this.visNpcs.length >= 70) break
      if (Math.abs(n.x - fx) > 150 || Math.abs(n.z - fz) > 150) continue
      this.visNpcs.push(n)
      const near = hp.active && Math.hypot(hp.x - n.x, hp.z - n.z) < 5
      if (near || (n.talk ?? 0) > 0) this.faceTo(n, hp.x, hp.z, dt)
      if ((n.talk ?? 0) > 0) n.talk = (n.talk ?? 0) - dt
    }
    for (let i = 0; i < this.peds.length; i++) {
      const p = this.peds[i]
      if (i >= this.count) {
        p.active = false
        continue
      }
      const d0 = Math.hypot(p.x - fx, p.z - fz)
      if (!p.active || d0 > 230 || (p.down > 3 && p.fade <= 0)) {
        this.spawn(p, fx, fz, 40, 200)
        continue
      }
      if (p.down >= 0) {
        p.down += dt
        p.x += p.vx * dt
        p.z += p.vz * dt
        p.vx *= 1 - Math.min(1, 2.5 * dt)
        p.vz *= 1 - Math.min(1, 2.5 * dt)
        if (p.down > (p.dead ? 16 : 3)) p.fade -= dt
        p.y = this.hf.at(p.x, p.z) + 0.18
        p.move = 0
        continue
      }
      if (p.punch !== undefined && (p.punch += dt) > 0.36) p.punch = undefined
      if (p.mode) {
        this.act(p, dt)
        p.y = this.hf.at(p.x, p.z) + 0.18
        this.collide(p, player, others)
        continue
      }
      if ((p.talk ?? 0) > 0) {
        p.talk = (p.talk ?? 0) - dt
        p.move = 0
        if (hp.active) this.faceTo(p, hp.x, hp.z, dt)
        p.y = this.hf.at(p.x, p.z) + 0.18
        continue
      }
      if (p.plaza) {
        p.phase += dt * p.speed * 4.2
        p.move = p.speed
        if (p.wait > 0) {
          p.wait -= dt
          p.move = 0
        } else {
          const dx = p.tx - p.x,
            dz = p.tz - p.z
          const l = Math.hypot(dx, dz)
          if (l < 0.6) {
            const a = Math.random() * 6.283,
              r = Math.sqrt(Math.random()) * p.plaza.r * 0.85
            const gx = p.plaza.x + Math.cos(a) * r,
              gz = p.plaza.z + Math.sin(a) * r
            if (this.clearPath(p.x, p.z, gx, gz)) {
              p.tx = gx
              p.tz = gz
            }
            p.wait = Math.random() < 0.5 ? 2 + Math.random() * 6 : 0
          } else {
            p.x += (dx / l) * p.speed * dt
            p.z += (dz / l) * p.speed * dt
            p.yaw = Math.atan2(dx, dz)
          }
        }
      } else {
        this.walk(p, dt, player, others)
        if (!p.active) continue
      }
      if (this.avoid && !p.on) {
        // round a parked car, but never by stepping into the road
        const [ax, az] = this.avoid(p.x, p.z)
        if (this.clear(ax, az)) {
          p.x = ax
          p.z = az
        }
      }
      p.y = this.hf.at(p.x, p.z) + (p.plaza ? 0.18 : (p.h ?? 0.18))
      this.collide(p, player, others)
    }
    for (const p of this.cops) {
      if (!p.active) continue
      if (p.down >= 0) {
        p.down += dt
        p.x += p.vx * dt
        p.z += p.vz * dt
        p.vx *= 1 - Math.min(1, 2.5 * dt)
        p.vz *= 1 - Math.min(1, 2.5 * dt)
        p.move = 0
        if (p.down > 16) p.fade -= dt
        if (p.fade <= 0) p.active = false
      } else {
        this.act(p, dt)
        this.collide(p, player, others)
      }
      if (this.avoid) [p.x, p.z] = this.avoid(p.x, p.z)
      p.y = this.hf.at(p.x, p.z) + 0.18
    }
    // the hero
    const h = this.hero
    if (h.punch !== undefined && (h.punch += dt) > 0.36) h.punch = undefined
    if (h.active) {
      h.phase += dt * (1.2 + h.move * 1.35)
      if (h.down >= 0) {
        h.down += dt
        h.x += h.vx * dt
        h.z += h.vz * dt
        h.vx *= 1 - Math.min(1, 3 * dt)
        h.vz *= 1 - Math.min(1, 3 * dt)
        h.y = this.hf.at(h.x, h.z) + 0.18
        h.move = 0
        if (h.down > 2.6 && !h.dead) h.down = -1
      } else this.collide(h, player, others)
    }
    this.draw()
  }

  private collide(p: Ped, player: Vehicle | null, others: Vehicle[]) {
    const check = (cx: number, cz: number, sp: number, fx: number, fz: number, isPlayer: boolean) => {
      for (const off of [-1.5, 0, 1.5]) {
        const hx = cx + fx * off,
          hz = cz + fz * off
        if (Math.hypot(p.x - hx, p.z - hz) < 1.2 && sp > 2.5) {
          p.down = 0
          if (p.hero) this.onHeroHit?.(sp)
          else if (sp > 9) p.dead = true
          p.vx = fx * sp * 0.7 + (p.x - hx) * 1.5
          p.vz = fz * sp * 0.7 + (p.z - hz) * 1.5
          if (isPlayer && !p.hero) {
            this.hits++
            this.onHit?.(p.x, p.z)
          }
          return true
        }
      }
      return false
    }
    if (player && Math.abs(p.x - player.x) < 4 && Math.abs(p.z - player.z) < 4 && check(player.x, player.z, player.speed, Math.sin(player.psi), Math.cos(player.psi), true)) return
    for (const o of others) {
      // traffic stays on the road, so nobody is run over while standing on the pavement
      if (!p.on && !p.hero && !p.mode) break
      if (Math.abs(p.x - o.x) < 4 && Math.abs(p.z - o.z) < 4 && check(o.x, o.z, o.speed, Math.sin(o.psi), Math.cos(o.psi), false)) return
    }
  }

  private rot(x: number, y: number, z: number, rx: number, ry = 0, rz = 0, out = part) {
    e.set(rx, ry, rz, 'YXZ')
    q.setFromEuler(e)
    return out.compose(pp.set(x, y, z), q, one)
  }

  private put(name: Names, m: THREE.Matrix4, color: string) {
    const im = this.meshes[name]
    const i = this.n[name]++
    im.setMatrixAt(i, m)
    im.setColorAt(i, col.set(color))
  }

  /** camera position, set by the engine: decides who gets the detailed body */
  eye = new THREE.Vector3()
  /** where the camera looks */
  gaze = new THREE.Vector3(0, 0, 1)
  /** first-person view: the hero's own head is not drawn */
  hideHead = false
  private clock = 0
  private draw() {
    for (const k of Object.keys(this.meshes) as Names[]) this.n[k] = 0
    let hiLeft = HI_MAX - 1
    const list = [...this.peds.slice(0, Math.min(this.count, this.peds.length)), ...this.visNpcs, ...this.cops, ...this.guests, ...this.extras, this.hero]
    for (const p of list) {
      if (!p.active) continue
      const s = p.scale
      const hi = p.hero || (hiLeft > 0 && (p.x - this.eye.x) ** 2 + (p.z - this.eye.z) ** 2 < 13 * 13)
      if (hi && !p.hero) hiLeft--
      const ex = p.x - this.eye.x,
        ez = p.z - this.eye.z,
        ed = Math.hypot(ex, ez)
      // too small to see, or behind the camera and too far away for the shadow to reach into the picture
      if (!p.hero && (ed > 170 || (ed > 22 && ex * this.gaze.x + ez * this.gaze.z < -0.1 * ed))) continue
      const far = !p.hero && ed > FAR
      const put = (n: SculptName, m: THREE.Matrix4, c: string) => {
        if (!far) this.put(hi ? `${n}#` : n, m, c)
        else if (n !== 'face') this.put(`${n}~`, m, c)
      }
      const noHead = !!p.hero && this.hideHead
      const dead = p.down >= 0
      const fall = dead ? Math.min(1, p.down / 0.45) * 1.45 : 0
      const sink = dead ? Math.min(1, p.down / 0.45) * 0.2 : 0
      // the body needs a few steps to get going and to stop, and leans into a turn
      const dt = this.step
      p.gait = (p.gait ?? p.move) + (p.move - (p.gait ?? p.move)) * Math.min(1, dt * (p.move > (p.gait ?? 0) ? 7 : 9))
      const turn = Math.atan2(Math.sin(p.yaw - (p.lastYaw ?? p.yaw)), Math.cos(p.yaw - (p.lastYaw ?? p.yaw)))
      p.lastYaw = p.yaw
      p.bank = (p.bank ?? 0) + (Math.max(-0.16, Math.min(0.16, dt > 0 ? (-turn / dt) * p.gait * 0.012 : 0)) - (p.bank ?? 0)) * Math.min(1, dt * 7)
      const spd = p.gait
      const run = !dead && spd > 3.2
      const amp = dead ? 0 : Math.min(1, spd / 1.5) * (run ? 1.5 : 1)
      const lean = dead ? 0 : (p.stagger ?? 0) > 0 ? -0.25 : run ? 0.22 : spd > 0.3 ? 0.04 : 0
      e.set(-fall + lean, p.yaw, dead ? 0 : p.bank, 'YXZ')
      q.setFromEuler(e)
      pp.set(p.x, p.y - sink, p.z)
      root.compose(pp, q, sc.set(s * p.fade, s * p.fade, s * p.fade))
      const bob = amp > 0 ? Math.abs(Math.sin(p.phase)) * 0.025 * amp : 0
      const sw = Math.sin(p.phase) * (p.coat ? 0.4 : 0.62) * amp
      const shirt = p.shirtHex ?? SHIRTS[p.shirt]
      const pants = p.pantsHex ?? PANTS[p.pants]
      const coatCol = p.coat ? (p.shirtHex ?? SHIRTS[(p.shirt + 3) % SHIRTS.length]) : shirt

      // torso, head, hair/scarf, coat: the chest turns against the hips, breathes, and the weight rests on one leg
      const g = p.girth ?? 1
      const seed = (p.skin * 1.7 + p.shirt * 0.9 + (p.npc ? p.x : 0)) % 6.28
      const still = dead ? 0 : 1 - Math.min(1, spd / 0.4)
      const breath = Math.sin(this.clock * 1.5 + seed) * 0.008 * (dead ? 0 : 1)
      const sway = Math.sin(this.clock * 0.42 + seed) * 0.016 * still
      const twist = -Math.sin(p.phase) * 0.13 * amp
      chest.multiplyMatrices(root, this.rot(sway * 0.4, bob, 0, 0, twist, -sway * 0.5))
      m4.multiplyMatrices(chest, part.makeScale((p.female ? 0.99 : 1.03) * g, 1, (p.female ? 0.97 : 1.03) * g * (1 + breath)))
      const kit = p.coat ? undefined : kitId(p.kit)
      if (kit !== undefined) this.put(hi ? 'kit#' : 'kit', m4, KIT_CODE[kit])
      else put(p.female ? 'torsoF' : 'torso', m4, p.coat ? coatCol : shirt)
      if (p.gakgos) {
        put('yelek', m4, '#26272c')
        put('kusak', m4, '#7a1622')
      } else if (p.jacket && !p.coat) put('jacket', m4, p.jacket)
      if (p.coat) put('coat', m4, coatCol)
      // the hips sink on the side of the lifted leg and shift over the standing one
      const hipK = Math.sin(p.phase) * amp
      m4.multiplyMatrices(root, this.rot(-hipK * 0.014, bob, 0, 0, -twist * 0.6, hipK * (p.female ? 0.05 : 0.03)).scale(sc.set(g * (p.female ? 1.02 : 1.01), 1, g)))
      put('pelvis', m4, pants)
      // the head stays level and looks where the person is going
      m4.multiplyMatrices(chest, this.rot(0, 0, 0, breath * 0.4, -twist * 0.8 + Math.sin(this.clock * 0.31 + seed * 2) * 0.16 * still * (p.hero ? 0.3 : 1), 0))
      const skinC = p.skinHex ?? SKIN[p.skin]
      if (!noHead) {
      put(p.female ? 'headF' : 'head', m4, skinC)
      put('face', m4, '#ffffff')
      const hairC = p.hairHex ?? HAIR[p.hair]
      const hs = p.hairStyle ?? 0
      if (p.gakgos) {
        put('hair', m4, hairC)
        put('kasket', m4, '#3a3d42')
      } else if (p.scarf >= 0) put('scarf', m4, SCARF[p.scarf])
      else if (hs === 0) put('hair', m4, hairC)
      else if (hs === 1 && p.female) put('hairF', m4, hairC)
      else if (hs === 1) {
        put('hair', m4, hairC)
        put('hairLong', m4, hairC)
      } else if (hs === 3) put('cap', m4, p.jacket ?? CAPS[p.pants % CAPS.length])
      if (p.beard && p.scarf < 0) put('beard', m4, hairC)
      }
      for (const side of [-1, 1]) {
        const ph = side * sw
        // legs: thigh swings, knee bends when the leg lifts
        hip.multiplyMatrices(root, this.rot(side * 0.1, 0.93 + bob, 0, side < 0 && p.shoot ? -1.25 * Math.sin((p.shoot / 0.35) * Math.PI) : ph * (dead ? 0 : 1)))
        put('thigh', hip, pants)
        const bend = dead ? 0.2 : Math.max(0, -Math.sin(p.phase * 1 + (side > 0 ? 0 : Math.PI) + 0.6)) * 0.95 * amp
        knee.multiplyMatrices(hip, this.rot(0, -0.4, 0, bend))
        put('shin', knee, p.sockHex ?? pants)
        // the foot lands on the heel, rolls flat and pushes off with the toes
        const roll = dead ? 0.5 : (Math.max(0, -Math.sin(p.phase + (side > 0 ? 0 : Math.PI) + 1.9)) * 0.55 - Math.max(0, Math.cos(p.phase + (side > 0 ? 0 : Math.PI) + 2.6)) * 0.28) * amp
        m4.multiplyMatrices(knee, this.rot(0, -0.44, 0, roll))
        put('shoe', m4, p.shoeHex ?? '#1c1b1b')
        // arms swing against the legs; elbow bends a little more when running
        const aw = -ph * 0.85
        let ax = aw,
          ay = 0,
          az = side * 0.06,
          bendA = (run ? -1.2 : -0.25 - 0.3 * amp) * (aw > 0 ? 1 : 0.7)
        if (!dead && p.aim !== undefined && (side < 0 || p.aim2 || p.gun === 'pistol')) {
          // weapon levelled at the crosshair; the left hand supports it
          ax = -Math.PI / 2 + p.aim - lean
          ay = side < 0 ? 0.12 : -0.5
          az = 0
          bendA = side < 0 ? 0 : -0.12
        } else if (!dead && p.punch !== undefined) {
          const k = Math.sin(Math.min(1, p.punch / 0.36) * Math.PI)
          if (side === (p.punchArm ?? -1)) {
            ax = p.gun === 'bat' ? -2.7 + 2.0 * Math.min(1, p.punch / 0.2) : -0.6 - 1.0 * k
            ay = p.gun === 'bat' ? -0.7 + 1.5 * Math.min(1, p.punch / 0.2) : side * -0.25 * k
            bendA = p.gun === 'bat' ? -0.3 : -1.9 * (1 - k)
          } else {
            ax = -0.7
            bendA = -1.9
          }
        } else if (p.cheer) {
          ax = -2.75 + 0.2 * Math.sin(p.phase * 2)
          bendA = -0.2
        } else if (!dead && p.mode === 'fight') {
          ax = -0.75
          bendA = -1.9
        } else if (!dead && p.mode === 'flee' && (p.stagger ?? 0) <= 0 && p.female) {
          ax = -2.5 + 0.25 * Math.sin(p.phase * 2)
          bendA = -0.5
        } else if (p.gun && side < 0 && p.gun !== 'pistol' && !dead) {
          ax = -0.35 + aw * 0.3
          bendA = -0.9
        }
        az = az === 0 ? 0 : side * (0.075 + (g - 1) * 0.25)
        shoulder.multiplyMatrices(chest, this.rot(side * (p.female ? 0.166 : 0.192) * (0.5 + 0.5 * g), 1.375, 0, ax, ay, az))
        const outer = p.coat ? coatCol : p.gakgos ? undefined : p.jacket
        const sh = shoulder
        if (outer || p.sleeves) put('upArm', sh, outer ?? shirt)
        else {
          put('bareArm', sh, skinC)
          if (kit !== undefined) this.put(hi ? 'kitArm#' : 'kitArm', sh, side > 0 ? KIT_CODE[kit] : kit ? '#ff00ff' : '#0000ff')
          else put('sleeve', sh, shirt)
        }
        const el = elbow.multiplyMatrices(sh, this.rot(0, -0.31, 0, bendA))
        put(outer || p.sleeves ? 'cuff' : 'foreArm', el, outer ?? (p.sleeves ? shirt : skinC))
        // hands: palms turn in towards the body; closed when striking or holding something
        const grip = p.punch !== undefined || p.mode === 'fight' || (p.gun && side < 0) || (p.aim !== undefined && (p.aim2 || p.gun === 'pistol'))
        put(side < 0 ? (grip ? 'fist' : 'hand') : grip ? 'fistL' : 'handL', el, skinC)
        if (p.gun && side < 0 && !dead) this.put(p.gun, el, GUN_COL[p.gun])
      }
    }
    for (const k of Object.keys(this.meshes) as Names[]) {
      const im = this.meshes[k]
      im.count = this.n[k]
      im.instanceMatrix.needsUpdate = true
      if (im.instanceColor) im.instanceColor.needsUpdate = true
    }
  }
}
// reload
