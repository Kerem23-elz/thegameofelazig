import * as THREE from 'three'
import { showCopies, tinted } from '../graphics/instances'
import type { Heightfield, RoadData } from './data'
import type { BuildingIndex, NavGraph, RoadIndex } from './roadnet'
import type { Vehicle } from './vehicle'
import type { Plaza } from './plazas'
import { bodyMaterial } from '../graphics/bodyMaterials'
import { faceRow } from './face'
import { Crowd, joints, restPose, solve, type PartName } from './people'
import { BONE, BONES, SHOULDER, SHOULDER_F } from './skeleton'
import { gossip, shout, type Mind } from './brain'
import type { Who } from './pals'
import type { Rig } from './rig'
import { HAIR, JACKETS, PANTS, PART, SCARF, SHIRTS, SKIN } from './humans'
import { bodyPart } from './body'
import { DRINKS, HANGS, LEVEL, PROPS, propGeometry, type PropName } from './handprops'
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
  /** the player's choice: 0 none, 1 stubble, 2 moustache, 3 goatee, 4 full */
  trim?: number
  eyeHex?: string
  glasses?: number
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
  hug?: boolean // arms round the shoulders of the two beside
  grief?: boolean // hands on the head
  /** a thing in the right hand that is simply carried */
  carry?: PropName
  carryHex?: string
  /** hair, hems and bags swing after the body: place and speed */
  loose?: Float32Array
  rig?: Rig // where hands, feet and hips have to be (rig.ts)
  fell?: number // how far the person still lies after a fall
  fellAt?: number
  aboard?: boolean // at the door of a car: its body does not push this person away
  hop?: { x: number; y: number } // off the spot: to the own left and up
  wave?: 0 | 1 // at a window, waving with this arm
  waving?: number
  /** one of the player's own people (company.ts) */
  who?: Who
  path0?: boolean
  seed?: number
  reach?: number
  spoke?: number
  lines?: string[]
  old?: boolean
  face0?: number
  sit?: boolean
  mind?: Mind // who this is and what was said
  hold?: boolean // in a conversation with the player
  doze?: boolean
  mate?: Ped // stopped to talk with this one
  mateT?: number
  words?: string[] // what the two will say
  cool?: number // no small talk before this moment
  // the skeleton: place in the stride, how much of a run it is, arms on their way to the next pose
  cyc?: number
  runs?: number
  armS?: Float32Array
  armSet?: boolean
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
const hm = new THREE.Matrix4(),
  sm = new THREE.Matrix4(),
  one = new THREE.Vector3(1, 1, 1),
  WR: [number, number] = [0, 0],
  TN: [number, number] = [0, 0],
  LO = new Float32Array(4)
const CAPS = ['#23262b', '#6d1429', '#2c3a4d', '#5d5a50']
const q = new THREE.Quaternion()
const e = new THREE.Euler()
const sc = new THREE.Vector3()
const pp = new THREE.Vector3()
const col = new THREE.Color()
const mixC = new THREE.Color()
const IRIS = ['#5a3218', '#4a2a14', '#6b4423', '#3a2212', '#6d5a2c', '#4c5f4a', '#5a3a1e']

type Gun = 'bat' | 'pistol' | 'smg' | 'shotgun' | 'rpg'
type Names = Gun | Exclude<PropName, 'food' | 'cup'> | 'kitArm' | 'kitArm#'
/** sculpted full-detail bodies are drawn for at most this many people */
const HI_MAX = 7
/** metres within which the finest bodies are used */
const NEAR = 9
/** metres from the camera beyond which a person is drawn from a few hundred triangles */
const FAR = 32

const GUNS: string[] = ['bat', 'pistol', 'smg', 'shotgun', 'rpg']
const GUN_COL: Record<string, string> = { bat: '#b98a56', pistol: '#1d2024', smg: '#23272c', shotgun: '#33281f', rpg: '#4a5a3a' }

/** two pairs of glasses for the player: clear and dark; they sit on the bone of the head */
function spectacles(): THREE.Group {
  const all = new THREE.Group()
  all.matrixAutoUpdate = false
  for (const dark of [false, true]) {
    const g = new THREE.Group()
    const rim = new THREE.MeshStandardMaterial({ color: dark ? '#17181a' : '#2b2622', roughness: 0.35, metalness: 0.2 })
    const lens = new THREE.MeshStandardMaterial(dark ? { color: '#0b0d10', roughness: 0.08, metalness: 0.6 } : { color: '#dfeaf0', roughness: 0.05, transparent: true, opacity: 0.14, depthWrite: false })
    rim.userData.noOv = lens.userData.noOv = true
    const Y = 1.6085 - 1.54,
      Z = 0.1 + 0.012
    const bar = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, r: number) => {
      const a = new THREE.Vector3(x0, y0, z0),
        b = new THREE.Vector3(x1, y1, z1)
      const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, a.distanceTo(b), 6), rim)
      m.position.copy(a).add(b).multiplyScalar(0.5)
      m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.sub(a).normalize())
      g.add(m)
    }
    for (const s of [-1, 1]) {
      const o = new THREE.Shape()
      const w = dark ? 0.0275 : 0.0255,
        h = dark ? 0.0215 : 0.0195
      o.absellipse(0, 0, w, h, 0, Math.PI * 2, false, 0)
      const l = new THREE.Mesh(new THREE.ShapeGeometry(o, 20), lens)
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.055, 6, 28).scale(w, h, 0.03), rim)
      for (const m of [l, ring]) {
        m.position.set(s * 0.0325, Y, Z)
        m.rotation.y = s * 0.13
        g.add(m)
      }
      bar(s * 0.0585, Y + 0.005, Z - 0.006, s * 0.081, Y + 0.004, 0.02, 0.0016)
    }
    bar(-0.007, Y + 0.005, Z + 0.003, 0.007, Y + 0.005, Z + 0.003, 0.0016)
    all.add(g)
  }
  return all
}

export class Pedestrians {
  group = new THREE.Group()
  count = 70
  private peds: Ped[] = []
  hero: Ped
  private meshes = {} as Record<Names, THREE.InstancedMesh>
  private n = {} as Record<Names, number>
  private people: Crowd
  private max = 200
  /** height of the paving above the terrain */
  lift: (x: number, z: number) => number = () => 0.18
  /** moves a walker out of parked cars */
  avoid: ((x: number, z: number) => [number, number]) | null = null
  groundY: number | null = null
  npcList: Ped[] = []
  private visNpcs: Ped[] = []
  private fx = 0
  private fz = 0
  hits = 0
  onHit: ((x: number, z: number) => void) | null = null

  constructor(
    readonly hf: Heightfield,
    private graph: NavGraph,
    private roads: RoadData[],
    private plazas: Plaza[],
  ) {
    const cap = (name: Names, geo: THREE.BufferGeometry, n: number, m: THREE.Material) => {
      const im = new THREE.InstancedMesh(geo, m, n)
      im.frustumCulled = false
      im.castShadow = true
      im.receiveShadow = true
      im.count = 0
      tinted(im)
      this.group.add(im)
      this.meshes[name] = im
    }
    const std = (roughness: number, metalness = 0, vertexColors = true) => {
      const m = new THREE.MeshStandardMaterial({ roughness, metalness, vertexColors })
      m.userData.noOv = true // world-space micro noise would swim over a moving body
      return m
    }
    this.people = new Crowd(this.group, this.max + 160, HI_MAX)
    for (const hi of [false, true]) {
      const a = bodyPart('sleeve', hi)
      cap(hi ? 'kitArm#' : 'kitArm', a, (hi ? HI_MAX : this.max + 150) * 2, bodyMaterial('knit', kitMaterial(bodyPart('torso', true), 'sleeve', a)))
    }
    for (const g of GUNS) cap(g as Names, PART[g as Gun], this.max, std(g === 'bat' ? 0.7 : 0.38, g === 'bat' ? 0 : 0.6, false))
    const held = std(0.62)
    held.side = THREE.DoubleSide
    for (const n of PROPS) cap(n, propGeometry(n), n === 'poset' || n === 'telefon' ? 60 : 24, held)
    this.group.add(this.specs)
    const blank = () => this.blank()
    for (let i = 0; i < this.max; i++) this.peds.push(blank())
    this.hero = blank()
    this.hero.hero = true
    Object.assign(this.hero, { shirt: SHIRTS.indexOf('#2f5d8a'), pants: 5, skin: 1, hair: 1, scarf: -1, female: false, scale: 1.02, sleeves: true })
  }

  setNpcs(defs: NpcDef[]) {
    this.npcList = defs.map((d) => this.person(d))
  }
  /** somebody at the player's own stall or shop */
  post(d: NpcDef): Ped {
    const p = this.person(d)
    this.npcList.push(p)
    return p
  }
  unpost(p: Ped) {
    p.active = false
    const i = this.npcList.indexOf(p)
    if (i >= 0) this.npcList.splice(i, 1)
  }
  private folk = new Map<NpcDef, Ped>()
  /** people of the villages nearby: they come and go with their village */
  setFolk(defs: NpcDef[]) {
    const keep = new Set(defs)
    for (const [d, p] of this.folk)
      if (!keep.has(d)) {
        p.active = false
        this.folk.delete(d)
        this.npcList.splice(this.npcList.indexOf(p), 1)
      }
    for (const d of defs)
      if (!this.folk.has(d)) {
        const p = this.person(d)
        this.folk.set(d, p)
        this.npcList.push(p)
      }
  }
  atWindow(on: (p: Ped) => boolean) {
    for (const p of this.npcList) if (p.wave !== undefined) p.active = on(p)
  }
  /** somebody with a fixed look */
  person(d: NpcDef): Ped {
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
    if (d.sit) {
      p.sit = true
      p.girth = 0.95 + (d.skin % 3) * 0.08
      p.pants = (d.skin * 3 + d.hair) % PANTS.length
      p.pantsHex = undefined
    }
    if (d.y !== undefined) p.y = d.y
    p.wave = d.wave
    p.reach = d.reach
    p.lines = d.lines
    p.old = d.old
    p.hairHex = d.hairHex
    p.jacket = d.jacket
    p.face0 = d.yaw
    if (d.old) {
      p.scale = d.female ? 0.92 : 0.97
      p.girth = d.female ? 1.14 : 1.06
    }
    return p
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
  nearestTalker(x: number, z: number, r: number, own = false): Ped | null {
    let best: Ped | null = null,
      bd = r
    const pool = [...this.peds.slice(0, this.count), ...this.visNpcs, ...this.indoor, ...(own ? this.buddies : [])]
    for (const p of pool) {
      if (!p.active || p.down >= 0 || p.mode) continue
      // not through the ceiling to the floor above
      if (this.groundY !== null && Math.abs(p.y - this.hero.y) > 1.6) continue
      const d = Math.hypot(p.x - x, p.z - z)
      if (d < bd) {
        bd = d
        best = p
      }
    }
    // people at a window can be called from the street when nobody stands closer
    // the one who spoke longest ago has the next word
    if (!best && this.groundY === null) for (const p of this.visNpcs) if (p.active && p.reach && Math.hypot(p.x - x, p.z - z) < p.reach && (!best || (p.spoke ?? 0) < (best.spoke ?? 0))) best = p
    return best
  }
  private faceTo(p: Ped, x: number, z: number, dt: number) {
    let d = Math.atan2(x - p.x, z - p.z) - p.yaw
    d = Math.atan2(Math.sin(d), Math.cos(d))
    p.yaw += d * Math.min(1, 8 * dt)
  }
  /** footballers and the queue at the ticket office, moved by match.ts */
  extras: Ped[] = []
  /** passengers at the bus stop, guests and dancers of a wedding */
  riders: Ped[] = []
  troupe: Ped[] = []
  /** people in the room the player is in */
  indoor: Ped[] = []
  /** those who go along with the player */
  buddies: Ped[] = []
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
    const sp = p.speed * (p.on ? 1.25 : 1) * (this.mood.rain ? 1.3 : 1)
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
    Object.assign(p, { hp: 100, dead: false, mode: undefined, mt: 0, stop: 1, cd: undefined, stagger: 0, aim: undefined, gun: undefined, punch: undefined, talk: 0, name: undefined, mind: undefined, hold: false, mate: undefined, cool: 0 })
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
    p.carry = Math.random() < 0.13 ? 'poset' : undefined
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

  /** words over a head */
  onSay: ((p: Ped, text: string, secs: number) => void) | null = null
  /** what goes on around the player, set by the engine */
  mood = { rain: false, snow: false, hour: 12, aim: false, horn: false }
  private social = 0
  private quiet = 0
  /** a few times a second: greetings, small talk, and what people make of the player */
  private mingle(dt: number, player: Vehicle | null) {
    this.quiet -= dt
    if ((this.social -= dt) > 0) return
    this.social = 0.4
    const t = this.clock,
      h = this.hero,
      m = this.mood
    const near: Ped[] = []
    for (let i = 0; i < this.count && i < this.peds.length; i++) {
      const p = this.peds[i]
      if (p.active && p.down < 0 && !p.mode && !p.hold && Math.abs(p.x - this.fx) < 45 && Math.abs(p.z - this.fz) < 45) near.push(p)
    }
    const speak = (p: Ped, text: string, gap: number, secs = 2.4) => {
      if (this.quiet > 0) return
      this.quiet = gap
      this.onSay?.(p, text, secs)
    }
    const drive = player && !h.active ? player : null
    for (const p of near) {
      const d = Math.hypot(p.x - this.fx, p.z - this.fz)
      if (h.active && m.aim && d < 13 && Math.random() < 0.45) {
        // away from the weapon
        this.part(p)
        Object.assign(p, { mode: 'flee', mt: 0, tx: h.x, tz: h.z, talk: 0 })
        speak(p, shout('silah'), 1.4)
        continue
      }
      if (p.mate || (p.cool ?? 0) > t) continue
      if (drive && m.horn && d < 13 && Math.random() < 0.3) {
        p.cool = t + 9
        if (!p.on) p.talk = 1.1
        speak(p, shout('korna'), 2.2)
      } else if (drive && d < 4.5 && drive.speed > 14) {
        p.cool = t + 9
        speak(p, shout('hiz'), 2.2)
      } else if (h.active && d < 2.4 && !p.on && Math.random() < 0.3) {
        p.cool = t + 45
        p.talk = 1.5
        speak(p, shout(m.rain ? 'yagmur' : m.hour > 20 || m.hour < 5 ? 'gece' : 'selam'), 4)
      }
    }
    // two who meet stop for a word
    if (!m.rain && !m.aim)
      for (let i = 0; i < near.length; i++) {
        const a = near[i]
        if (a.mate || a.on || a.move < 0.1 || (a.cool ?? 0) > t) continue
        for (let j = i + 1; j < near.length; j++) {
          const b = near[j]
          if (b.mate || b.on || (b.cool ?? 0) > t || Math.abs(a.x - b.x) > 1.9 || Math.abs(a.z - b.z) > 1.9) continue
          if (Math.hypot(a.x - b.x, a.z - b.z) < 0.6) continue
          a.cool = b.cool = t + 20
          if (Math.random() < 0.4) {
            a.mate = b
            b.mate = a
            a.words = gossip(m)
            a.mateT = 0
            b.mateT = undefined
            a.talk = b.talk = 0
          }
          break
        }
      }
  }
  /** ends a talk between two walkers */
  private part(p: Ped) {
    const o = p.mate
    for (const q of [p, o]) {
      if (!q) continue
      q.mate = undefined
      q.words = undefined
      q.talk = 0
      q.cool = this.clock + 50 + Math.random() * 60
    }
  }
  /** the two take turns; the one that carries the words keeps the time */
  private converse(p: Ped, dt: number) {
    const o = p.mate!
    if (!o.active || o.down >= 0 || o.mode || o.mate !== p || o.hold) return this.part(p)
    this.faceTo(p, o.x, o.z, dt * 0.6)
    p.move = 0
    if ((p.talk ?? 0) > 0) p.talk = p.talk! - dt
    if (p.mateT === undefined || !p.words) return
    const turn = 3
    const was = Math.floor(p.mateT / turn)
    p.mateT += dt
    const now = Math.floor(p.mateT / turn)
    if (now === was && p.mateT > dt) return
    const text = p.words[now]
    if (!text) return this.part(p)
    const who = now % 2 ? o : p
    who.talk = 2.3
    if (Math.hypot(p.x - this.fx, p.z - this.fz) < 16) this.onSay?.(who, text, 2.7)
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
      if (n.wave !== undefined) {
        // follows whoever passes below with the eyes, but stays in the window
        const d = Math.atan2(fx - n.x, fz - n.z) - n.face0!
        const to = n.face0! + Math.max(-0.45, Math.min(0.45, Math.atan2(Math.sin(d), Math.cos(d)))) * 0.8
        n.yaw += (to - n.yaw) * Math.min(1, 2 * dt)
        if ((n.talk ?? 0) > 0) n.talk = (n.talk ?? 0) - dt
        continue
      }
      const near = hp.active && Math.hypot(hp.x - n.x, hp.z - n.z) < 5
      if (near || (n.talk ?? 0) > 0) this.faceTo(n, hp.x, hp.z, dt)
      if ((n.talk ?? 0) > 0) n.talk = (n.talk ?? 0) - dt
    }
    this.mingle(dt, player)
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
      if (p.mate && !p.hold) {
        this.converse(p, dt)
        p.y = this.hf.at(p.x, p.z) + (p.plaza ? 0.18 : (p.h ?? 0.18))
        this.collide(p, player, others)
        continue
      }
      if ((p.talk ?? 0) > 0 || p.hold) {
        p.talk = Math.max(0, (p.talk ?? 0) - dt)
        p.move = 0
        if (p.on) this.crossers.push(p)
        this.faceTo(p, fx, fz, dt)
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
      } else if (!h.aboard) this.collide(h, player, others)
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
  private bones = new Float32Array(BONES * 12)
  private pose = restPose(false)
  private specs = spectacles()
  /** only the player, for the wardrobe in the menu */
  portrait(dt: number) {
    this.clock += dt
    this.step = dt
    this.draw()
  }
  private draw() {
    for (const k of Object.keys(this.meshes) as Names[]) this.n[k] = 0
    const crowd = this.people
    crowd.begin()
    faceRow.value = -1
    this.specs.visible = false
    const list = [...this.peds.slice(0, Math.min(this.count, this.peds.length)), ...this.visNpcs, ...this.cops, ...this.guests, ...this.extras, ...this.riders, ...this.troupe, ...this.indoor, ...this.buddies, this.hero]
    // the nearest few get the finest bodies
    const near = list
      .filter((p) => p.active && !p.hero && (p.x - this.eye.x) ** 2 + (p.z - this.eye.z) ** 2 < NEAR * NEAR)
      .sort((a, b) => (a.x - this.eye.x) ** 2 + (a.z - this.eye.z) ** 2 - (b.x - this.eye.x) ** 2 - (b.z - this.eye.z) ** 2)
      .slice(0, HI_MAX - 1)
    const dt = this.step
    for (const p of list) {
      if (!p.active) continue
      const ex = p.x - this.eye.x,
        ez = p.z - this.eye.z,
        ed = Math.hypot(ex, ez)
      // too small to see, or behind the camera and too far away for the shadow to reach into the picture
      if (!p.hero && (ed > 170 || (ed > 22 && ex * this.gaze.x + ez * this.gaze.z < -0.1 * ed))) continue
      const lv = p.hero ? (ed < 14 ? 0 : 1) : ed > FAR ? 2 : near.includes(p) ? 0 : 1
      this.drawOne(p, lv, dt)
    }
    crowd.end()
    for (const k of Object.keys(this.meshes) as Names[]) {
      const im = this.meshes[k]
      im.count = this.n[k]
      im.visible = im.count > 0
      if (!im.count) continue
      im.instanceMatrix.needsUpdate = true
      if (im.instanceColor) im.instanceColor.needsUpdate = true
    }
  }

  /** something in the hand: gripped, level like a tray, or hanging from the fingers */
  private hold(n: PropName, i: 0 | 1, hex: string, left: number, lo: Float32Array) {
    const k = n === 'food' ? 'kofte' : n === 'cup' ? 'cay' : n
    const hang = HANGS.has(k)
    if (hang || LEVEL.has(k)) {
      pp.set(0, -0.085, hang ? 0 : 0.03).applyMatrix4(joints[BONE.hand + i])
      // the way of the forearm, seen from above
      const f = joints[BONE.fore + i].elements
      q.setFromEuler(e.set(hang ? lo[1] * 2.4 : 0, hang ? 1.57 : Math.atan2(-f[4], -f[6]), hang ? lo[0] * 2.4 : 0, 'YXZ'))
      hm.compose(pp, q, one.setScalar(1))
    } else {
      hm.copy(joints[BONE.fore + i])
      if (left < 1 && !DRINKS.has(k)) hm.multiply(sm.makeTranslation(0, 0, -0.02).scale(one.set(1, 1, 1))).multiply(sm.makeScale(1, 1, left))
    }
    this.put(k, m4.multiplyMatrices(root, hm), hex)
  }

  private drawOne(p: Ped, lv: number, dt: number) {
    const s = p.scale
    const down = p.down >= 0
    // the body needs a few steps to get going and to stop, and leans into a turn
    p.gait = (p.gait ?? p.move) + (p.move - (p.gait ?? p.move)) * Math.min(1, dt * (p.move > (p.gait ?? 0) ? 7 : 9))
    const turn = Math.atan2(Math.sin(p.yaw - (p.lastYaw ?? p.yaw)), Math.cos(p.yaw - (p.lastYaw ?? p.yaw)))
    p.lastYaw = p.yaw
    const spin = dt > 0 ? turn / dt : 0
    p.bank = (p.bank ?? 0) + (Math.max(-0.16, Math.min(0.16, -spin * p.gait * 0.012)) - (p.bank ?? 0)) * Math.min(1, dt * 7)
    const spd = down ? 0 : p.gait
    const o = this.pose
    o.fem = p.female
    const kit = p.coat ? undefined : kitId(p.kit)
    const jacket = p.jacket && !p.coat && !p.gakgos ? p.jacket : undefined
    // some clothes are cut for the broader shoulders
    const F = p.female && kit === undefined && !jacket && !p.gakgos
    o.shoulder = F || p.coat ? SHOULDER_F : SHOULDER
    o.girth = p.girth ?? 1
    // shuffling on the spot while turning
    o.walk = Math.min(1, spd / 0.9 + Math.min(0.35, Math.abs(spin) * 0.1) * (down ? 0 : 1))
    const wantRun = Math.max(0, Math.min(1, (spd - 2.1) / 1.1))
    p.runs = (p.runs ?? wantRun) + (wantRun - (p.runs ?? wantRun)) * Math.min(1, dt * 6)
    o.run = p.runs
    // the stride grows with the speed; the feet stay where they land
    const stride = Math.min(0.62 + 0.62 * spd, 1.2 + 0.42 * spd) * s * (p.coat ? 0.9 : 1)
    p.cyc = ((p.cyc ?? p.phase / 6.283) + dt * (spd > 0.05 ? spd / stride : Math.min(1, Math.abs(spin) * 0.3))) % 1
    o.cyc = p.cyc
    o.short = p.coat
    const seed = (p.skin * 1.7 + p.shirt * 0.9 + p.pants * 2.3 + (p.npc ? (p.seed ??= p.x) : 0)) % 6.28
    const t = this.clock
    const still = down ? 0 : 1 - o.walk
    const talk = !down && (p.talk ?? 0) > 0
    o.breath = down && p.dead ? 0 : Math.sin(t * (1.5 + o.run * 2.5) + seed) * 0.012 * (1 + o.run)
    // the weight goes from one leg to the other every few seconds
    o.sway = Math.max(-1, Math.min(1, Math.sin(t * 0.23 + seed) * 3.2)) * still
    o.twist = Math.sin(t * 0.19 + seed * 3) * 0.05 * still
    const look = Math.sin(t * 0.37 + seed * 2) + Math.sin(t * 0.83 + seed * 5) * 0.5
    o.headY = (Math.abs(look) < 0.55 ? 0 : look * 0.28) * (p.hero ? 0.25 : 1) * (0.35 + 0.65 * still) + Math.max(-0.35, Math.min(0.35, spin * 0.06))
    o.headX = 0.02 + Math.sin(t * 0.29 + seed) * 0.05 * still
    if (talk) {
      o.headY *= 0.2
      o.headX = 0.03 + Math.sin(t * 3.1) * 0.035
    }
    const bl = (t * 0.31 + seed) % 1
    o.blink = down && p.dead ? 0.85 : bl < 0.045 ? Math.sin((bl / 0.045) * Math.PI) : 0
    if (p.wave !== undefined) {
      // looks down at the street
      o.sway *= 0.3
      o.headY *= 0.4
      o.headX = 0.12 + Math.min(0.5, Math.max(0, Math.atan2(p.y - this.eye.y, Math.hypot(p.x - this.eye.x, p.z - this.eye.z)) * 0.7))
    }
    if (p.doze) {
      // the chin sinks, comes up again, sinks
      o.headX = 0.42 + Math.sin(t * 0.8 + seed) * 0.05
      o.headY = 0.12
      o.blink = 0.85
    }
    if (p.grief) {
      o.headX = 0.34
      o.headY *= 0.3
    }
    if (p.hug) o.headY *= 0.4
    o.jaw = talk ? Math.max(0, Math.sin(t * 15 + seed) * 0.6 + Math.sin(t * 9.3) * 0.5)  : p.hug ? 0.25 + 0.5 * Math.abs(Math.sin(t * 6.5 + seed)) : p.cheer ? 0.8 : p.mode === 'flee' ? 0.5 : 0
    o.kick = p.shoot ? p.shoot / 0.35 : undefined
    o.sit = p.sit
    const rig = (o.rig = down ? undefined : p.rig)
    o.far = lv === 2
    // after a fall people get up again: over the knees, in about a second
    if (this.clock - (p.fellAt ?? -9) > 0.5) p.fell = 0
    p.fellAt = this.clock
    const fall = down ? Math.min(1, p.down / 0.55) : Math.max(0, (p.fell ?? 0) - dt * 1.15)
    p.fell = fall
    const up = !down && fall > 0
    o.limp = up ? Math.max(0, fall * 2 - 1) : fall * fall
    o.squat = up ? Math.sin(Math.PI * Math.min(1, fall * 1.15)) * 0.85 : 0
    // ---- arms ----
    const c2 = o.cyc * Math.PI * 2
    const grip = p.punch !== undefined || p.mode === 'fight'
    o.curl = grip || p.gun ? 1 : 0.14 + 0.3 * o.run
    o.curlL = grip || (p.aim !== undefined && (p.aim2 || p.gun === 'pistol')) ? 1 : 0.14 + 0.3 * o.run
    const idle = Math.floor(seed * 7) % 5
    const phone = idle === 4 && !p.hero && !p.npc && !p.carry && still > 0.6 && !talk && !p.sit && !p.mode
    if (!p.hero) {
      o.hw = 1 + 0.045 * Math.sin(seed * 12.9)
      o.hh = 1 + 0.032 * Math.sin(seed * 7.3 + 1)
    } else o.hw = o.hh = undefined
    // fingers never quite rest
    o.wrist = WR
    o.turn = TN
    for (const i of [0, 1]) {
      const g = Math.sin(t * 0.7 + seed * 3 + i * 2) * 0.5 + Math.sin(t * 1.9 + seed + i) * 0.25
      if (!grip && !p.gun) {
        const f = 0.07 * g * still + (talk ? 0.22 * Math.sin(t * 2.3 + i * 1.9 + seed + 0.6) : 0)
        if (i) o.curlL += f
        else o.curl += f
      }
      WR[i] = talk ? -0.25 * Math.sin(t * 2.3 + i * 1.9 + seed - 0.5) : 0.1 * g * still - 0.12 * Math.sin(o.cyc * 6.283 + (i ? 3.14 : 0)) * o.walk
      TN[i] = talk ? 0.75 * Math.max(0, Math.sin(t * 1.15 + i * 1.4 + seed)) : 0
    }
    if (p.carry && !HANGS.has(p.carry)) o.curl = 0.72
    else if (p.carry) o.curl = 0.9
    if (phone) o.curl = 0.6
    let fast = 9
    if (!p.armS) p.armS = new Float32Array(8)
    for (const i of [0, 1]) {
      const side = i ? 1 : -1
      const swing = (i ? -1 : 1) * Math.cos(c2 + 0.25) * o.walk
      let ax = swing * (0.36 + 0.3 * o.run) + 0.06 * o.walk + 0.02,
        ay = 0,
        az = side * (0.085 + (o.girth - 1) * 0.3 + o.run * 0.06 + (jacket || p.coat ? 0.03 : 0)),
        bend = -(0.16 + 0.16 * o.walk + Math.max(0, -swing) * 0.32) * (1 - o.run) - o.run * (1.45 - swing * 0.28)
      if (still > 0.6 && !talk && !p.hero && !p.gun && !p.sit) {
        if (idle === 1) {
          // hands joined behind the back
          ax = 0.42
          ay = side * 0.2
          az = side * 0.1
          bend = -0.62
          ay = side * 1.25
          ax = 0.5
        } else if (idle === 2 && i === 0) {
          // one hand on the hip
          ax = 0.42
          az = -0.72
          ay = -0.55
          bend = -1.75
        } else if (idle === 3) {
          // hands folded in front
          ax = -0.32
          ay = side * -0.62
          bend = -0.82
        }
      }
      if (phone && i === 0) {
        // reading something on the telephone
        ax = -0.62
        ay = 0.5
        az = 0
        bend = -1.5
        o.headX = 0.36 + 0.03 * Math.sin(t * 0.5 + seed)
        o.headY = -0.05
      }
      if (p.carry && i === 0 && !HANGS.has(p.carry)) {
        ax = -0.3 + swing * 0.08
        ay = 0.25
        bend = -1.25
      } else if (p.carry && i === 0) ax *= 0.35
      if (talk && !(p.carry && i === 0)) {
        // hands speak too
        const g = Math.sin(t * 2.3 + i * 1.9 + seed) * 0.5 + 0.5
        ax = -0.25 - 0.4 * g
        ay = side * (0.05 - 0.35 * g)
        bend = -0.9 - 0.7 * g * (i ? 0.6 : 1)
      }
      if (p.wave !== undefined) {
        if (i === p.wave) {
          // a slow, wide wave with a pause now and then
          const w = Math.max(0, Math.min(1, Math.sin(t * 0.55 + seed) * 3 + 2.2))
          ax = -0.5 - 1.75 * w
          az = side * (0.12 + w * (0.42 + 0.26 * Math.sin(t * 5.2 + seed)))
          ay = 0
          bend = -1.1 + 0.55 * w
        } else {
          // the other hand on the sill
          ax = -0.62
          ay = side * -0.35
          az = side * 0.05
          bend = -0.95
        }
      }
      if (p.sit) {
        ax = -0.55
        ay = side * -0.2
        bend = -0.95
      }
      if (rig && rig.wheel > 0) {
        ax += (-0.72 - ax) * rig.wheel
        ay += (side * -0.1 - ay) * rig.wheel
        az += (0 - az) * rig.wheel
        bend += (-0.75 - bend) * rig.wheel
      }
      if (up) {
        // a hand on the ground pushes the body up
        ax = -0.9 * fall
        az = side * (0.12 + 0.5 * fall)
        bend = -0.9 * fall
      } else if (down) {
        ax = -0.5 * fall
        az = side * (0.2 + 1.0 * fall)
        bend = -0.5 * fall
        fast = 12
      } else if (p.aim !== undefined && (i === 0 || p.aim2 || p.gun === 'pistol')) {
        // weapon levelled at the crosshair; the left hand supports it
        ax = -Math.PI / 2 + p.aim
        ay = i === 0 ? 0.12 : -0.5
        az = 0
        bend = i === 0 ? 0 : -0.12
        fast = 18
      } else if (p.punch !== undefined) {
        const k = Math.sin(Math.min(1, p.punch / 0.36) * Math.PI)
        fast = 40
        if (side === (p.punchArm ?? -1)) {
          const b = Math.min(1, p.punch / 0.2)
          ax = p.gun === 'bat' ? -2.7 + 2.0 * b : -0.6 - 1.0 * k
          ay = p.gun === 'bat' ? -0.7 + 1.5 * b : side * -0.25 * k
          az = 0
          bend = p.gun === 'bat' ? -0.3 : -1.9 * (1 - k)
          o.twist += -side * 0.5 * k
        } else {
          ax = -0.7
          bend = -1.9
        }
      } else if (p.hug) {
        ax = 0.12
        az = side * 1.42
        ay = 0
        bend = -0.25
      } else if (p.grief) {
        // elbows out, hands behind the head
        ax = -2
        ay = side * 0.5
        az = side * 0.6
        bend = -2.5
      } else if (p.cheer) {
        ax = -2.75 + 0.2 * Math.sin(p.phase * 2)
        bend = -0.2
      } else if (p.mode === 'fight') {
        ax = -0.75
        ay = side * -0.25
        bend = -1.9 + Math.sin(t * 5 + i) * 0.08
      } else if (p.mode === 'flee' && (p.stagger ?? 0) <= 0 && p.female) {
        ax = -2.4 + 0.25 * Math.sin(c2 * 2)
        bend = -0.7
      } else if (p.gun && i === 0 && p.gun !== 'pistol') {
        ax = -0.35 + ax * 0.3
        bend = -0.9
      }
      // every movement flows out of the one before
      const m = p.armS,
        k = p.armSet ? Math.min(1, dt * (o.walk > 0.5 && !p.mode ? 22 : fast)) : 1
      m[i * 4] += (ax - m[i * 4]) * k
      m[i * 4 + 1] += (ay - m[i * 4 + 1]) * k
      m[i * 4 + 2] += (az - m[i * 4 + 2]) * k
      m[i * 4 + 3] += (bend - m[i * 4 + 3]) * k
      const a = o.arms[i]
      a.x = m[i * 4]
      a.y = m[i * 4 + 1]
      a.z = m[i * 4 + 2]
      a.bend = m[i * 4 + 3]
    }
    p.armSet = true
    if (rig) {
      o.headX = rig.headX
      o.headY = rig.headY + o.headY * 0.3
      o.sway *= 0.2
      o.curl = rig.grip[0]
      o.curlL = rig.grip[1]
      if (rig.jaw !== undefined) o.jaw = rig.jaw
      for (const i of [0, 1]) {
        if (rig.hand[i]) WR[i] = TN[i] = 0
        if (rig.wrist) WR[i] = rig.wrist[i]
        if (rig.turn) TN[i] = rig.turn[i]
      }
    }
    solve(o, this.bones)
    // a spring holds what hangs loose: it lags, swings past and settles
    const lo = (p.loose ??= new Float32Array(4)),
      hd = Math.min(0.05, dt)
    const bob = Math.sin(c2 * 2) * o.walk
    lo[2] += ((-spin * 0.012 + Math.sin(c2) * o.walk * 0.012 - lo[0]) * 70 - lo[2] * 5) * hd
    lo[3] += ((-Math.min(0.11, spd * 0.02) + bob * 0.006 - lo[1]) * 70 - lo[3] * 5) * hd
    lo[0] = Math.max(-0.12, Math.min(0.12, lo[0] + lo[2] * hd))
    lo[1] = Math.max(-0.16, Math.min(0.1, lo[1] + lo[3] * hd))
    LO[0] = lo[0]
    LO[1] = lo[1]
    LO[2] = 0.006 * o.walk
    LO[3] = seed
    const row = this.people.pose(this.bones, LO)
    if (row < 0) return
    if (p.hero) faceRow.value = row
    // falling: over the heels, then flat on the ground
    const tilt = down || up ? -(1 - (1 - fall) ** 2) * 1.5 * (up ? fall * fall : 1) : (p.stagger ?? 0) > 0 ? -0.22 : 0
    e.set(p.wave !== undefined ? 0.07 : tilt, p.yaw, down ? 0 : p.hop ? -p.hop.x : rig ? 0 : p.bank, 'YXZ')
    q.setFromEuler(e)
    pp.set(p.x, p.y - 0.012 + fall * 0.1 * s + (p.hop?.y ?? 0), p.z)
    root.compose(pp, q, sc.setScalar(s * p.fade))

    // ---- clothes ----
    const put = (n: PartName, hex: string, mix?: THREE.Color, w = 0) => this.people.put(n, lv, root, row, col.set(hex), mix, w)
    const shirt = p.shirtHex ?? SHIRTS[p.shirt]
    const pants = p.pantsHex ?? PANTS[p.pants]
    const skinC = p.skinHex ?? SKIN[p.skin]
    const pick = (p.shirt * 5 + p.pants * 3 + p.skin) % 6
    const long = p.sleeves || !!p.gakgos
    if (p.coat) put('coat', p.shirtHex ?? SHIRTS[(p.shirt + 3) % SHIRTS.length])
    else if (kit !== undefined) put('kitM', KIT_CODE[kit])
    else if (jacket) put('kitT', shirt)
    else put(long ? (F ? 'topF' : 'topM') : F ? 'teeF' : 'teeM', shirt)
    if (jacket) put('jacket', jacket)
    if (p.gakgos) {
      put('yelek', '#26272c')
      put('kusak', '#7a1622')
    }
    put(p.female ? 'pantsF' : 'pantsM', pants, p.sockHex ? mixC.set(p.sockHex) : undefined, p.sockHex ? 1 : 0)
    put('shoes', p.shoeHex ?? '#1c1b1b')
    const bare = !p.coat && !jacket && !long
    put(bare || kit !== undefined ? (F ? 'armsF' : 'armsM') : F || p.coat ? 'handsF' : 'handsM', skinC)
    if (!(p.hero && this.hideHead)) {
      const old = !p.female && (p.gakgos || p.old || pick === 4)
      const grey = old && !p.hairHex
      const hairC = grey ? '#8f857a' : (p.hairHex ?? HAIR[p.hair])
      const hs = p.hairStyle ?? 0
      const face: PartName = p.female ? (p.old || pick % 2 ? 'headG' : 'headF') : p.hero ? 'headA' : old ? 'headC' : pick % 2 ? 'headB' : 'headA'
      put(face, skinC, mixC.set(hairC), p.female ? (p.scarf >= 0 ? -2 : -1) : p.trim !== undefined ? [0.12, 0.8, 0.45, 0.45, 0.9][p.trim] : p.beard ? 0.9 : 0.25 + 0.12 * pick)
      if (lv < 2) put('eyes', p.eyeHex ?? IRIS[(p.skin * 3 + p.hair + p.shirt) % IRIS.length])
      if (p.gakgos) {
        put('hairC', hairC)
        put('kasket', '#3a3d42')
      } else if (p.scarf >= 0) put('scarf', SCARF[p.scarf])
      else if (hs === 0) put(p.female ? 'hairT' : p.hero ? 'hairA' : old ? 'hairC' : (['hairA', 'hairB', 'hairC'] as const)[pick % 3], hairC)
      else if (hs === 1) put(p.female ? (pick === 3 ? 'hairT' : 'hairL') : 'hairB', hairC)
      else if (hs === 4) put('hairC', hairC)
      else if (hs === 5) put('hairL', hairC)
      else if (hs === 6) put('hairT', hairC)
      else if (hs === 7) {
        put('hairC', hairC)
        put('kasket', '#3a3d42')
      } else if (hs === 3) {
        put('hairC', hairC)
        put('cap', p.jacket ?? CAPS[p.pants % CAPS.length])
      }
      if (p.trim !== undefined) {
        if (p.trim >= 2 && !p.female) put((['biyik', 'keci', 'beard'] as const)[p.trim - 2], hairC)
      } else if (p.beard && p.scarf < 0) put('beard', hairC)
      if (p.hero && p.glasses) {
        this.specs.visible = true
        this.specs.children.forEach((c, i) => (c.visible = i === p.glasses! - 1))
        this.specs.matrix.multiplyMatrices(root, joints[BONE.head])
        this.specs.matrixWorldNeedsUpdate = true
      }
    }
    // ---- what hangs on a single bone: shirt sleeves of the club, weapons ----
    if (lv < 2 && kit !== undefined)
      for (const i of [0, 1]) this.put(lv ? 'kitArm' : 'kitArm#', m4.multiplyMatrices(root, joints[BONE.arm + i]), i ? KIT_CODE[kit] : kit ? '#ff00ff' : '#0000ff')
    const prop = down ? undefined : rig ? rig.prop : (p.carry ?? (phone ? 'telefon' : undefined))
    if (rig?.prop2 && lv < 2) this.hold(rig.prop2, 1, '#ffffff', 1, lo)
    if (prop && lv < 2) this.hold(prop, 0, rig?.propHex ?? p.carryHex ?? '#ffffff', rig?.left ?? 1, lo)
    else if (p.gun && !down) this.put(p.gun, m4.multiplyMatrices(root, joints[BONE.fore]), GUN_COL[p.gun])
  }
}
