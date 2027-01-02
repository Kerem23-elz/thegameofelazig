import * as THREE from 'three'
import type { BusStop } from './busstops'
import { SPECS } from './carmodel'
import { makeBust, seatDefs } from './humans'
import type { Ped, Pedestrians } from './pedestrians'
import { hump, newRig, smooth } from './rig'
import type { NpcDef } from './shops'
import { AICar, type TrafficManager } from './traffic'
import { makeCanvas } from './util'
import type { PhysicsCtx } from './vehicle'

/**
 * The town bus: people wait at the stop, the bus draws up with its front door at the pole, the doors fold out, some get off in the
 * middle, the others get on at the front one after the other, show their card to the reader, walk down the aisle and take a seat.
 */
const SPEC = SPECS.bus
const HALF = SPEC.length / 2,
  W = SPEC.width / 2
const FRONT = HALF - 1.55, // middle of the front door, along the bus
  MIDDLE = 0.3
const FLOOR = 0.34 // height of the low floor above the street
const SLOT = 0.72

interface Rider {
  p: Ped
  /** places on the bus (x to its left, z ahead, y above the street) still to walk to */
  way: [number, number, number][]
  state: 'wait' | 'queue' | 'in' | 'out' | 'gone'
  t: number
  seat: number
  paid: number
}
type Phase = 'away' | 'come' | 'open' | 'serve' | 'shut' | 'leave'

const turn = (p: Ped, yaw: number, k: number) => {
  p.yaw += Math.atan2(Math.sin(yaw - p.yaw), Math.cos(yaw - p.yaw)) * Math.min(1, k)
}

let inside: THREE.MeshBasicMaterial | null = null
/** what one sees through the open door: step, pole, seats in the half-light */
function doorway() {
  if (inside) return inside
  const [c, g] = makeCanvas(256, 512)
  const l = g.createLinearGradient(0, 0, 0, 512)
  l.addColorStop(0, '#8c9298')
  l.addColorStop(0.12, '#50565c')
  l.addColorStop(0.75, '#33383d')
  l.addColorStop(1, '#1d2023')
  g.fillStyle = l
  g.fillRect(0, 0, 256, 512)
  g.fillStyle = '#cfd6da'
  g.fillRect(20, 14, 216, 12)
  // windows across the aisle
  g.fillStyle = '#a9bccb'
  g.fillRect(0, 84, 118, 130)
  g.fillRect(128, 84, 128, 130)
  // seats
  g.fillStyle = '#21447c'
  for (const x of [16, 146]) {
    g.beginPath()
    g.roundRect(x, 176, 88, 170, 16)
    g.fill()
  }
  g.fillStyle = '#2f5a9e'
  for (const x of [22, 152]) g.fillRect(x, 186, 76, 60)
  // floor, yellow edge of the step
  g.fillStyle = '#4b4f52'
  g.fillRect(0, 400, 256, 72)
  g.fillStyle = '#e7b416'
  g.fillRect(0, 466, 256, 12)
  g.fillStyle = '#26292b'
  g.fillRect(0, 478, 256, 34)
  g.fillStyle = '#f0c022'
  g.fillRect(122, 20, 10, 450)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return (inside = new THREE.MeshBasicMaterial({ map: t }))
}

export class BusLine {
  private car: AICar | null = null
  private phase: Phase = 'away'
  private stop: BusStop | null = null
  private path: [number, number][] = []
  private at: number[] = [] // metres up to each point
  private s = 0
  private halt = 0 // where on the path the middle of the bus comes to rest
  private v = 0
  private t = 0
  private cool = 6
  private riders: Rider[] = []
  private taken = new Set<number>()
  private leaves: { g: THREE.Object3D; x: number; z: number; s: number }[] = []
  private open = 0
  /** the player waits for it, or is on it */
  private fare: { to: BusStop; done: () => void; r: Rider } | null = null
  private called: { to: BusStop; done: () => void } | null = null

  constructor(
    private d: {
      peds: Pedestrians
      traffic: TrafficManager
      ctx: PhysicsCtx
      stops: BusStop[]
      sound: (k: 'air' | 'card') => void
      /** the player is in the hands of the bus: where he is now */
      move: (x: number, y: number, z: number, yaw: number, speed: number) => void
      jump: (s: BusStop) => void
    },
  ) {}

  get riding() {
    return !!this.fare
  }
  get waiting() {
    return !!this.called
  }
  /** the player wants to get on: the next bus takes him along */
  call(from: BusStop, to: BusStop, done: () => void) {
    this.called = { to, done }
    if (this.stop !== from || this.phase === 'leave' || this.phase === 'shut') {
      this.reset()
      this.stop = from
      this.people(from)
    }
    if (this.phase === 'away') {
      this.cool = 0
      if (!this.send(from)) this.called = null
    }
    return !!this.called
  }
  cancel() {
    this.called = null
  }

  // ---- the way along the kerb ----
  private lay(s: BusStop): boolean {
    const nx = Math.sin(s.yaw),
      nz = Math.cos(s.yaw)
    const R = this.d.ctx.roads
    const r0 = R.nearest(s.x, s.z, 30)
    if (!r0) return false
    // it drives with the kerb on its right
    let fx = -nz,
      fz = nx
    if (r0.tx * fx + r0.tz * fz < 0) ((r0.tx = -r0.tx), (r0.tz = -r0.tz))
    fx = r0.tx
    fz = r0.tz
    const line = (dir: 1 | -1, len: number) => {
      const out: [number, number][] = []
      let x = r0.x,
        z = r0.z,
        ux = fx,
        uz = fz,
        hw = r0.hw
      for (let m = 0; m <= len; m += 3) {
        // the right-hand side seen in the direction of travel is (-uz, ux)
        const off = Math.max(1.2, hw - W - 0.4)
        out.push([x - uz * off, z + ux * off])
        x += ux * 3 * dir
        z += uz * 3 * dir
        const q = R.nearest(x, z, 9)
        if (!q) break
        let tx = q.tx,
          tz = q.tz
        if (tx * ux + tz * uz < 0) ((tx = -tx), (tz = -tz))
        if (tx * ux + tz * uz > 0.86 && q.d < 4) {
          x = q.x
          z = q.z
          ux = tx
          uz = tz
          hw += (q.hw - hw) * 0.35
        }
      }
      return out
    }
    const back = line(-1, 110),
      on = line(1, 150)
    this.path = [...back.reverse().slice(0, -1), ...on]
    this.at = [0]
    for (let i = 1; i < this.path.length; i++) this.at.push(this.at[i - 1] + Math.hypot(this.path[i][0] - this.path[i - 1][0], this.path[i][1] - this.path[i - 1][1]))
    this.halt = this.at[back.length - 1] - FRONT - 0.4
    return this.halt > 8 && this.at[this.at.length - 1] - this.halt > 30
  }
  private point(s: number): [number, number] {
    const A = this.at
    let i = 1
    while (i < A.length - 1 && A[i] < s) i++
    const k = (s - A[i - 1]) / (A[i] - A[i - 1] || 1)
    const a = this.path[i - 1],
      b = this.path[i]
    return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]
  }
  private put() {
    const v = this.car!.v
    const a = this.point(this.s - SPEC.wheelbase / 2),
      b = this.point(this.s + SPEC.wheelbase / 2)
    v.x = (a[0] + b[0]) / 2
    v.z = (a[1] + b[1]) / 2
    v.psi = Math.atan2(b[0] - a[0], b[1] - a[1])
  }

  // ---- the bus ----
  private build() {
    const car = new AICar(SPEC, false, '#f2f2f0')
    car.scripted = true
    car.hold = true
    const body = car.v.model.body
    const y0 = 0.3,
      h = SPEC.height - 0.62 - y0
    const frame = new THREE.MeshStandardMaterial({ color: '#17191b', roughness: 0.45, metalness: 0.3 })
    const pane = new THREE.MeshStandardMaterial({ color: '#2a3740', roughness: 0.06, metalness: 0.5, transparent: true, opacity: 0.72 })
    const bar = new THREE.MeshStandardMaterial({ color: '#e7b416', roughness: 0.4 })
    for (const z of [FRONT, MIDDLE]) {
      const hole = new THREE.Mesh(new THREE.PlaneGeometry(1.14, h), doorway())
      hole.position.set(-W - 0.012, y0 + h / 2, z)
      hole.rotation.y = -Math.PI / 2
      body.add(hole)
      for (const s of [-1, 1]) {
        const g = new THREE.Group()
        const box = (w: number, hh: number, d: number, x: number, y: number, zz: number, m: THREE.Material) => {
          const o = new THREE.Mesh(new THREE.BoxGeometry(w, hh, d), m)
          o.position.set(x, y, zz)
          g.add(o)
        }
        for (const e of [-1, 1]) box(0.035, h, 0.05, 0, 0, e * 0.262, frame)
        for (const [yy, hh] of [[h / 2 - 0.05, 0.1], [-h / 2 + 0.09, 0.18]]) box(0.035, hh, 0.5, 0, yy, 0, frame)
        box(0.012, h - 0.2, 0.49, 0, 0.03, 0, pane)
        box(0.02, 0.7, 0.02, 0.05, -0.1, -s * 0.2, bar)
        g.position.set(-W - 0.03, y0 + h / 2, z + s * 0.287)
        body.add(g)
        this.leaves.push({ g, x: -W - 0.03, z: z + s * 0.287, s })
      }
    }
    for (const o of car.v.occupants?.children.slice() ?? []) if (o.name !== 'driver') car.v.occupants!.remove(o)
    car.v.group.visible = false
    this.car = car
    this.d.traffic.line = car
    this.d.traffic.group.add(car.v.group)
  }
  private seats() {
    return seatDefs('bus', SPEC.length, SPEC.width)
  }
  /** somebody sits on seat k */
  private seated(k: number) {
    const o = this.car!.v.occupants!,
      q = this.seats()[k]
    const b = makeBust(Math.random)
    b.position.set(q.x, q.y, q.z)
    b.rotation.y = (Math.random() - 0.5) * 0.6
    b.name = 'seat' + k
    b.visible = o.children[0]?.visible ?? true
    o.add(b)
    this.taken.add(k)
  }
  private free(): number {
    const n = this.seats().length
    const k = Array.from({ length: n - 1 }, (_, i) => i + 1).filter((i) => !this.taken.has(i))
    return k.length ? k[Math.floor(Math.random() * k.length)] : -1
  }
  private send(s: BusStop): boolean {
    if (!this.lay(s)) return false
    if (!this.car) this.build()
    const c = this.car!
    for (const k of this.taken) {
      const o = c.v.occupants!.getObjectByName('seat' + k)
      if (o) c.v.occupants!.remove(o)
    }
    this.taken.clear()
    for (let k = 1; k < this.seats().length; k++) if (Math.random() < 0.38) this.seated(k)
    this.s = Math.max(SPEC.wheelbase / 2 + 0.1, this.halt - 100)
    this.v = 9
    this.put()
    c.v.hp = 100
    c.v.y = this.d.ctx.hf.at(c.v.x, c.v.z) + 0.16
    c.v.group.visible = true
    this.phase = 'come'
    this.t = 0
    this.open = 0
    return true
  }

  // ---- people ----
  private person(x: number, z: number, yaw: number): Ped {
    const P = this.d.peds
    const female = Math.random() < 0.5
    const TOPS = ['#39506b', '#7a3b34', '#4d5a44', '#8d8478', '#2c2f36', '#a0764f', '#5b4a6e', '#b9b4a8']
    const p = P.person({ x, z, yaw, name: '', role: '', shopId: -1, shirt: TOPS[Math.floor(Math.random() * 8)], coat: female && Math.random() < 0.4, female, scarf: female && Math.random() < 0.4, skin: Math.floor(Math.random() * 5), hair: Math.floor(Math.random() * 5) } as NpcDef)
    p.npc = false
    p.seed = 1 + Math.random() * 90
    p.girth = 0.94 + Math.random() * 0.18
    p.pantsHex = undefined
    p.pants = Math.floor(Math.random() * 9)
    if (Math.random() < 0.3) p.carry = 'poset'
    p.y = this.ground(x, z)
    P.riders.push(p)
    return p
  }
  private ground(x: number, z: number) {
    return this.d.ctx.hf.at(x, z) + this.d.peds.lift(x, z)
  }
  private drop(r: Rider) {
    const e = this.d.peds.riders
    const i = e.indexOf(r.p)
    if (i >= 0) e.splice(i, 1)
    r.state = 'gone'
  }
  private people(s: BusStop) {
    const n = 2 + Math.floor(Math.random() * 4)
    const c = Math.cos(s.yaw),
      q = Math.sin(s.yaw)
    for (let i = 0; i < n; i++) {
      const lx = -1.3 + i * 0.75 + Math.random() * 0.2,
        lz = 0.35 + Math.random() * 0.5
      const x = s.x + lx * c + lz * q,
        z = s.z - lx * q + lz * c
      this.riders.push({ p: this.person(x, z, s.yaw + (Math.random() - 0.5) * 1.4), way: [], state: 'wait', t: Math.random() * 4, seat: -1, paid: -1 })
    }
  }
  reset() {
    for (const r of this.riders) this.drop(r)
    this.riders = []
    if (this.car) this.car.v.group.visible = false
    this.phase = 'away'
    this.stop = null
    this.v = 0
    this.fare = null
  }

  /** from the space of the standing bus to the world */
  private world(x: number, z: number): [number, number] {
    const v = this.car!.v,
      s = Math.sin(v.psi),
      c = Math.cos(v.psi)
    return [v.x + x * c + z * s, v.z - x * s + z * c]
  }
  private slot(k: number): [number, number] {
    return [-W - 0.75 - (k > 0 ? 0.25 : 0), FRONT - 0.1 - k * SLOT]
  }

  update(dt: number, x: number, z: number, outside: boolean) {
    if (!outside) {
      if (this.stop && !this.fare) this.reset()
      return
    }
    // ---- which stop matters ----
    if (!this.fare) {
      if (this.stop && Math.hypot(this.stop.x - x, this.stop.z - z) > 190) this.reset()
      if (!this.stop) {
        let b: BusStop | null = null,
          bd = 105
        for (const s of this.d.stops) {
          const d = Math.hypot(s.x - x, s.z - z)
          if (d < bd) ((bd = d), (b = s))
        }
        if (!b) return
        this.stop = b
        this.people(b)
        this.cool = 5 + Math.random() * 12
      }
    }
    const st = this.stop!
    if (this.phase === 'away') {
      this.cool -= dt
      if (this.cool < 0) {
        if (!this.riders.some((r) => r.state === 'wait')) this.people(st)
        if (!this.send(st)) this.cool = 1e9
      }
    } else this.drive(dt, x, z)
    const waiting = this.riders.filter((r) => r.state === 'queue')
    for (const r of this.riders) this.walk(r, waiting.indexOf(r), dt)
    this.riders = this.riders.filter((r) => r.state !== 'gone')
  }

  private drive(dt: number, hx: number, hz: number) {
    const c = this.car!,
      v = c.v
    this.t += dt
    const moving = this.phase === 'come' || this.phase === 'leave'
    if (moving) {
      const left = this.phase === 'come' ? this.halt - this.s : 1e3
      let want = Math.min(10.5, Math.sqrt(Math.max(0, 2 * 1.15 * left)))
      // somebody in the way
      const fx = Math.sin(v.psi),
        fz = Math.cos(v.psi)
      const block = (x: number, z: number, r: number) => {
        const a = (x - v.x) * fx + (z - v.z) * fz - HALF,
          q = Math.abs((x - v.x) * fz - (z - v.z) * fx)
        if (a > -0.5 && a < 4 + this.v * 1.3 + r && q < W + 0.5 + Math.min(r, 0.9)) want = Math.min(want, Math.max(0, (a - 1.5 - r) * 0.7))
      }
      for (const o of this.d.traffic.cars) if (o.v.group.visible) block(o.v.x, o.v.z, o.v.spec.length / 2)
      for (const o of this.d.traffic.obstacles) block(o.x, o.z, 2)
      if (!this.fare) block(hx, hz, 0.4)
      this.v += Math.max(-4 * dt, Math.min(1.1 * dt, want - this.v))
      if (this.phase === 'come' && left < 0.06) this.v = 0
      this.s += this.v * dt
      if (this.phase === 'come' && (left < 0.06 || (left < 0.5 && this.v < 0.05))) {
        this.phase = 'open'
        this.t = 0
        this.v = 0
        this.d.sound('air')
      }
      const end = this.at[this.at.length - 1] - SPEC.wheelbase / 2 - 0.2
      if (this.s > end) {
        if (this.fare) this.arrive()
        else {
          v.group.visible = false
          this.phase = 'away'
          this.cool = 35 + Math.random() * 30
          return
        }
      }
      if (this.fare && this.phase === 'leave' && this.t > 5.5) this.arrive()
    }
    if (this.phase === 'open') {
      this.open = smooth(0.15, 1.15, this.t)
      if (this.t > 1.2) {
        this.phase = 'serve'
        this.t = 0
        this.board()
      }
    } else if (this.phase === 'serve') {
      this.open = 1
      const busy = this.riders.some((r) => r.state === 'queue' || (r.state === 'in' && !this.sits(r)) || (r.state === 'out' && r.way.length > 1))
      if ((!busy && this.t > 5) || this.t > 40) {
        this.phase = 'shut'
        this.t = 0
        this.d.sound('air')
      }
    } else if (this.phase === 'shut') {
      this.open = 1 - smooth(0, 1, this.t)
      if (this.t > 1.4) {
        this.phase = 'leave'
        this.t = 0
      }
    }
    for (const l of this.leaves) {
      const a = Math.min(1, this.open * 3),
        b = Math.max(0, (this.open - 0.25) / 0.75)
      l.g.position.set(l.x - a * 0.07, l.g.position.y, l.z + l.s * b * 0.53)
    }
    const px = v.x,
      pz = v.z
    this.put()
    v.follow({ vx: dt > 0 ? (v.x - px) / dt : 0, vz: dt > 0 ? (v.z - pz) / dt : 0, steer: 0 }, dt)
    v.settle(this.d.ctx, dt)
    v.brakeLit = this.phase !== 'leave' && (this.phase !== 'come' || this.halt - this.s < 24)
  }
  private sits(r: Rider) {
    return r.state === 'in' && !r.way.length
  }

  /** doors are open: who gets off, who gets on */
  private board() {
    const on = this.riders.filter((r) => r.state === 'wait')
    const [dx, dz] = this.world(-W - 0.8, FRONT)
    if (this.called) {
      const h = this.d.peds.hero
      if (h.active && h.down < 0 && Math.hypot(h.x - dx, h.z - dz) < 9) {
        const r: Rider = { p: h, way: [], state: 'wait', t: 0, seat: -1, paid: -1 }
        this.fare = { ...this.called, r }
        this.riders.push(r)
        on.push(r)
      }
      this.called = null
    }
    on.sort((a, b) => Math.hypot(a.p.x - dx, a.p.z - dz) - Math.hypot(b.p.x - dx, b.p.z - dz))
    for (const r of on) {
      r.state = 'queue'
      r.seat = this.free()
      if (r.seat > 0) this.taken.add(r.seat)
    }
    // riders are kept in the order of the queue
    this.riders = [...this.riders.filter((r) => r.state !== 'queue'), ...on]
    const off = [...this.taken].filter((k) => !on.some((r) => r.seat === k) && this.car!.v.occupants!.getObjectByName('seat' + k)).slice(0, this.fare?.r.state === 'out' ? 0 : 1 + Math.floor(Math.random() * 3))
    off.forEach((k, i) => this.alight(k, i))
  }
  private alight(k: number, i: number, hero?: Ped) {
    const o = this.car!.v.occupants!,
      q = this.seats()[k]
    const b = o.getObjectByName('seat' + k)
    if (b) o.remove(b)
    this.taken.delete(k)
    const [x, z] = this.world(0, q.z)
    const p = hero ?? this.person(x, z, this.car!.v.psi)
    const away = (i % 2 ? 1 : -1) * (14 + Math.random() * 12)
    const r: Rider = {
      p,
      way: [
        [0, MIDDLE, FLOOR],
        [-W + 0.25, MIDDLE, FLOOR],
        [-W - 0.75, MIDDLE + (i % 3) * 0.1, 0],
        ...(hero ? [] : ([[-W - 2.1, MIDDLE + away * 0.3, 0], [-W - 2.4, MIDDLE + away, 0]] as [number, number, number][])),
      ],
      state: 'out',
      t: -i * 1.3,
      seat: -1,
      paid: -1,
    }
    if (!hero) p.y = this.car!.v.y + FLOOR
    this.riders.push(r)
    return r
  }

  private set(r: Rider, x: number, z: number, lift: number, yaw: number | null, speed: number, dt: number) {
    const p = r.p
    const y = lift > 0 ? this.car!.v.y + lift : this.ground(x, z)
    const ny = p.y + (y - p.y) * Math.min(1, dt * 9)
    if (yaw !== null) turn(p, yaw, dt * 8)
    if (p.hero) this.d.move(x, ny, z, p.yaw, speed)
    else {
      p.x = x
      p.z = z
      p.y = ny
      p.move = speed
    }
  }
  private walk(r: Rider, k: number, dt: number) {
    const p = r.p
    r.t += dt
    if (r.state === 'wait') {
      p.move = 0
      // the bus is in sight: heads turn, one steps forward
      if (this.phase === 'come' && this.car) turn(p, Math.atan2(this.car.v.x - p.x, this.car.v.z - p.z), dt * 1.5)
      return
    }
    if (r.state === 'queue') {
      if (this.phase !== 'serve') return
      const [sx, sz] = this.slot(k)
      const [x, z] = this.world(sx, sz)
      const d = Math.hypot(x - p.x, z - p.z)
      const before = this.riders.some((o) => o !== r && o.state === 'in' && o.paid < 0.7)
      if (k === 0 && d < 0.12 && !before) {
        r.state = 'in'
        const q = this.seats()[Math.max(1, r.seat)]
        r.way = [
          [-W + 0.35, FRONT, FLOOR],
          [-0.35, FRONT, FLOOR],
          [0, q.z, FLOOR],
        ]
        return
      }
      if (d > 0.08) {
        const sp = Math.min(1.35, 0.4 + d * 1.2)
        this.set(r, p.x + ((x - p.x) / d) * Math.min(d, sp * dt), p.z + ((z - p.z) / d) * Math.min(d, sp * dt), 0, Math.atan2(x - p.x, z - p.z), sp, dt)
      } else this.set(r, p.x, p.z, 0, k ? this.car!.v.psi : this.car!.v.psi + Math.PI / 2, 0, dt)
      return
    }
    if (r.state === 'gone' || r.t < 0) return
    const v = this.car!.v
    if (r.state === 'in' && !r.way.length) {
      // takes a seat
      if (p.hero) {
        const q = this.seats()[Math.max(1, r.seat)]
        const [x, z] = this.world(q.x, q.z)
        p.sit = true
        p.yaw = v.psi
        this.d.move(x, v.y + q.y - 0.5, z, v.psi, 0)
        return
      }
      if (r.seat > 0) this.seated(r.seat)
      return this.drop(r)
    }
    if (!r.way.length) {
      if (r.state === 'out') {
        if (p.hero) {
          const f = this.fare
          this.fare = null
          r.state = 'gone'
          f?.done()
        } else {
          p.move = 0
          p.fade = Math.max(0, (p.fade ?? 1) - dt * 0.8)
          if (p.fade <= 0.02) this.drop(r)
        }
      }
      return
    }
    // ---- the card reader by the driver ----
    if (r.state === 'in' && r.way.length === 2 && r.paid < 0.7) {
      const was = r.paid
      r.paid = Math.max(0, r.paid) + dt
      const g = newRig(),
        w = hump(0, 0.25, 0.45, 0.7, r.paid)
      g.hand[0] = { x: -0.1, y: 1.14, z: 0.42, w }
      g.grip[0] = 0.5
      g.headX = 0.25 * w
      g.prop = 'telefon'
      p.rig = w > 0.02 ? g : undefined
      if (was < 0.3 && r.paid >= 0.3) this.d.sound('card')
      const [x, z] = this.world(-W + 0.35, FRONT)
      this.set(r, x, z, FLOOR, v.psi + Math.PI / 2, 0, dt)
      return
    }
    p.rig = undefined
    const [lx, lz, ly] = r.way[0]
    const out = ly === 0 && Math.abs(lx) > W + 1 // free of the bus, it may drive on
    if (out && !('free' in r)) Object.assign(r, { free: true, goal: r.way.map(([a, b]) => this.world(a, b)) })
    const goal = (r as Rider & { goal?: [number, number][] }).goal
    const [x, z] = goal ? goal[goal.length - r.way.length] : this.world(lx, lz)
    const d = Math.hypot(x - p.x, z - p.z)
    if (d < 0.1) {
      r.way.shift()
      return
    }
    const sp = ly > 0 ? 1.0 : 1.3
    this.set(r, p.x + ((x - p.x) / d) * Math.min(d, sp * dt), p.z + ((z - p.z) / d) * Math.min(d, sp * dt), ly, Math.atan2(x - p.x, z - p.z), sp, dt)
  }

  /** the ride is over: the same bus stands at the other stop with its doors open */
  private arrive() {
    const f = this.fare!
    const h = f.r.p
    for (const r of this.riders) if (r !== f.r) this.drop(r)
    this.riders = []
    h.sit = undefined
    this.stop = f.to
    this.d.jump(f.to)
    if (!this.lay(f.to)) {
      this.fare = null
      this.reset()
      f.done()
      return
    }
    this.s = this.halt
    this.v = 0
    this.put()
    const v = this.car!.v
    v.y = this.d.ctx.hf.at(v.x, v.z) + 0.16
    this.people(f.to)
    this.phase = 'open'
    this.t = 0
    const r = this.alight(Math.max(1, f.r.seat), 0, h)
    r.t = -1.1
    const [x, z] = this.world(0, MIDDLE - 1.2)
    this.d.move(x, v.y + FLOOR, z, v.psi, 0)
    f.r = r
    this.fare = f
  }
}
