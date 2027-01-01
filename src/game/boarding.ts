import * as THREE from 'three'
import { CarDoor, type DoorSpec } from './cardoor'
import { seatDefs } from './humans'
import type { Ped } from './pedestrians'
import { hump, mix, newRig, smooth, type Goal, type Rig } from './rig'
import type { Vehicle } from './vehicle'

/** seconds from the hand on the handle to both hands on the wheel */
const T = 2.85
const WIDE = 1.02

interface Deps {
  hero: Ped
  move(x: number, z: number, yaw: number | null, speed: number): void
  blocked(x: number, z: number): boolean
  sound(shut: boolean): void
  step(): void
}

/**
 * Getting into a car and out of it: round the car to the driver's door, hand on the handle, the door swings open, one leg in, down on the
 * seat, the other leg, the door pulled shut, hands on the wheel. Getting out is the same run backwards.
 */
export class Boarding {
  way: 'in' | 'out'
  t: number
  over = false
  /** the driver who still sits there is pulled out at the right moment */
  victim: (() => void) | null = null
  rate = 1
  private route: [number, number][] = []
  private walked = 0
  private d: DoorSpec
  private seat: { x: number; y: number; z: number }
  private from: { x: number; z: number; yaw: number } | null = null
  private heard = 0
  private v3 = new THREE.Vector3()
  private inv = new THREE.Matrix4()
  private root = new THREE.Matrix4()

  /** null when this car has no door to use, or something stands in front of it */
  static make(way: 'in' | 'out', v: Vehicle, door: CarDoor, dep: Deps): Boarding | null {
    const d = CarDoor.of(v.model)
    if (!d) return null
    const b = new Boarding(way, v, door, dep, d)
    for (const [x, z] of [b.stand(), b.beside()]) {
      const p = b.world(x, z)
      if (dep.blocked(p.x, p.z)) return null
    }
    if (!door.grab(v.model)) return null
    return b
  }
  private constructor(
    way: 'in' | 'out',
    private v: Vehicle,
    private door: CarDoor,
    private dep: Deps,
    d: DoorSpec,
  ) {
    this.way = way
    this.d = d
    this.seat = seatDefs(v.spec.kind, v.spec.length, v.spec.width)[0]
    this.t = way === 'in' ? 0 : T
    if (way === 'in') {
      const [lx, lz] = this.local(dep.hero.x, dep.hero.z)
      const side = d.w + 0.75,
        end = v.spec.length / 2 + 0.65
      const [px, pz] = this.stand()
      if (lx < d.w) {
        // round the nose or round the tail, whichever is nearer
        const nose = Math.abs(lz - end) + end - pz,
          tail = Math.abs(lz + end) + end + pz
        const s = nose < tail ? 1 : -1
        if (lx < -d.w * 0.6 && Math.abs(lz) < end - 0.1) this.route.push([-side, s * end])
        this.route.push([side, s * end])
      }
      this.route.push([px, pz])
    }
  }

  private stand(): [number, number] {
    return [this.d.w + 0.6, this.d.b - 0.12]
  }
  private beside(): [number, number] {
    return [this.d.w + 0.27, Math.min(this.seat.z + 0.08, this.d.f - 0.55)]
  }
  private world(x: number, z: number) {
    const s = Math.sin(this.v.psi),
      c = Math.cos(this.v.psi)
    return { x: this.v.x + x * c + z * s, z: this.v.z - x * s + z * c }
  }
  private local(x: number, z: number): [number, number] {
    const s = Math.sin(this.v.psi),
      c = Math.cos(this.v.psi),
      dx = x - this.v.x,
      dz = z - this.v.z
    return [dx * c - dz * s, dx * s + dz * c]
  }
  /** the run so far: is the person already on the move in or out of the seat */
  get seated() {
    return this.t > 2.05
  }
  /** on the feet beside the car, the way free: from here the player may walk off and the door falls shut alone */
  get free() {
    return this.way === 'out' && this.t < 1.3
  }

  update(dt: number) {
    if (this.over) return
    const h = this.dep.hero,
      v = this.v
    if (this.way === 'in' && this.route.length) return this.walk(dt)
    const was = this.t
    this.t += (this.way === 'in' ? 1 : -1.12) * dt * this.rate
    const t = Math.max(0, Math.min(T, this.t))
    // ---- the door ----
    const A = WIDE * smooth(0.36, 0.98, t) * (1 - smooth(2.12, 2.62, t))
    this.door.angle = A
    if (this.way === 'in') {
      if (was < 0.34 && t >= 0.34) this.dep.sound(false)
      if (was < 2.58 && t >= 2.58) this.dep.sound(true)
      if (this.victim && t > 1.0) {
        this.victim()
        this.victim = null
      }
    } else {
      if (was > 2.58 && t <= 2.58) this.dep.sound(false)
      if (was > 0.4 && t <= 0.4) this.dep.sound(true)
    }
    // ---- where the body stands ----
    const [ax, az] = this.stand(),
      [bx, bz] = this.beside()
    const back = hump(0.4, 0.85, 1.0, 1.35, t) * 0.2
    const go = smooth(0.95, 1.5, t)
    const p = this.world(mix(ax + back, bx, go), mix(az - back * 0.6, bz, go))
    let yaw = v.psi - Math.PI / 2 + (Math.PI / 2) * smooth(1.0, 1.55, t)
    if (this.from && t < 0.3) {
      // from wherever the walk ended
      const k = smooth(0, 0.3, t)
      p.x = mix(this.from.x, p.x, k)
      p.z = mix(this.from.z, p.z, k)
      yaw = this.from.yaw + Math.atan2(Math.sin(yaw - this.from.yaw), Math.cos(yaw - this.from.yaw)) * k
    }
    const speed = go > 0.02 && go < 0.98 ? 0.9 : 0
    this.dep.move(p.x, p.z, yaw, speed)
    h.rig = this.rig(t, h)
    if (this.way === 'in' ? this.t >= T : this.t <= 0.05) this.over = true
  }

  private walk(dt: number) {
    const h = this.dep.hero
    const [tx, tz] = this.route[0]
    const q = this.world(tx, tz)
    const dx = q.x - h.x,
      dz = q.z - h.z,
      d = Math.hypot(dx, dz)
    this.walked += dt
    const last = this.route.length === 1
    const sp = (this.rate > 1.2 ? 4.4 : d > 3 || !last ? 2.9 : 2.1) * (last ? Math.min(1, 0.45 + d) : 1)
    if (d < (last ? 0.14 : 0.4) || this.walked > 5.5) {
      this.route.shift()
      if (!this.route.length) this.from = { x: h.x, z: h.z, yaw: h.yaw }
      return
    }
    const want = Math.atan2(dx, dz)
    const turn = Math.atan2(Math.sin(want - h.yaw), Math.cos(want - h.yaw))
    const step = Math.min(d, sp * dt)
    this.dep.move(h.x + (dx / d) * step, h.z + (dz / d) * step, h.yaw + turn * Math.min(1, 11 * dt), sp)
    if (this.dep.blocked(h.x, h.z)) this.walked += dt * 4
    this.heard += step
    if (this.heard > 0.75) {
      this.heard = 0
      this.dep.step()
    }
  }

  private rig(t: number, h: Ped): Rig {
    const r = newRig()
    const d = this.d,
      s = this.seat
    const body = this.v.model.body
    body.updateWorldMatrix(true, false)
    this.inv
      .copy(this.root.makeRotationY(h.yaw).setPosition(h.x, h.y - 0.012, h.z))
      .invert()
      .multiply(body.matrixWorld)
    const k = 1 / h.scale
    const goal = (x: number, y: number, z: number, w: number): Goal => {
      const q = this.v3.set(x, y, z).applyMatrix4(this.inv)
      return { x: q.x * k, y: q.y * k, z: q.z * k, w }
    }
    const onDoor = (x: number, y: number, z: number, w: number): Goal => {
      this.door.at(x, y, z, this.v3)
      return goal(this.v3.x, this.v3.y, this.v3.z, w)
    }
    const ground = (x: number, y: number, z: number, w: number): Goal => {
      // beside the car the feet stand on the road itself
      const q = goal(x, 0, z, w)
      q.y = y
      return q
    }
    const [bx, bz] = this.beside()
    const u = smooth(1.55, 2.15, t) // down on the seat
    const x0 = bx - 0.02
    // ---- hips ----
    if (t > 1.3) {
      const sink = smooth(1.62, 2.15, t),
        over = smooth(1.5, 2.08, t)
      const seatG = goal(s.x, s.y + 0.08, s.z, 1),
        up = ground(x0, 0.93, bz, 1)
      r.hip = { x: mix(up.x, seatG.x, over), y: mix(up.y, seatG.y, sink), z: mix(up.z, seatG.z, over), w: smooth(1.3, 1.5, t) }
    }
    const duck = Math.sin(Math.PI * u)
    r.lean = 0.5 * duck + 0.05
    r.roll = 0.42 * duck - 0.3 * hump(2.1, 2.3, 2.45, 2.7, t)
    r.headX = 0.25 * duck + 0.12 * (1 - smooth(1.4, 1.8, t))
    r.headY = 0.5 * hump(2.05, 2.25, 2.45, 2.7, t)
    r.wheel = smooth(1.9, 2.4, t)
    // ---- feet: the right one goes in first, the left one follows when the body sits ----
    const inY = Math.max(s.y - 0.4, d.yb + 0.03),
      inZ = s.z + 0.42
    const foot = (i: 0 | 1, a: number, b: number) => {
      if (t < 1.35) return
      const sx = i ? 0.1 : -0.1
      const f = smooth(a, b, t),
        lift = Math.sin(Math.PI * f) * (i ? 0.3 : 0.34)
      const out = ground(x0 + sx, 0.0785, bz + 0.05, 1),
        ins = goal(s.x + sx * 1.3, inY, inZ, 1)
      const w = smooth(1.35, 1.5, t)
      r.foot[i] = { x: mix(out.x, ins.x, f), y: mix(out.y, ins.y, f) + lift, z: mix(out.z, ins.z, f) + Math.sin(Math.PI * f) * 0.1, w }
      r.knee[i] = (i ? 0.35 : -0.15) * Math.sin(Math.PI * f) + (i ? 0.25 * u * (1 - f) : 0)
    }
    foot(0, 1.5, 1.86)
    foot(1, 1.98, 2.36)
    // ---- hands ----
    const hy = d.belt - 0.11,
      hz = d.b + 0.2
    const onHandle = smooth(0.02, 0.3, t) * (1 - smooth(0.86, 1.05, t)),
      onEdge = smooth(1.08, 1.3, t) * (1 - smooth(1.95, 2.1, t)),
      onPull = smooth(2.02, 2.2, t) * (1 - smooth(2.6, 2.8, t))
    if (onHandle > 0) r.hand[1] = onDoor(d.w + 0.03, hy, hz, onHandle)
    else if (onEdge > onPull) r.hand[1] = onDoor(d.w - 0.06, d.belt + 0.04, hz + 0.15, onEdge)
    else if (onPull > 0) r.hand[1] = onDoor(d.w - 0.16, d.belt - 0.16, hz + 0.2, onPull)
    r.grip[1] = Math.max(0.2, onHandle, onPull) * 0.9
    const roof = hump(1.35, 1.6, 1.75, 1.95, t)
    if (this.victim || (this.way === 'in' && this.pulls && t < 1.45)) {
      // a fistful of collar, and out with the one who sits there
      const w = hump(0.72, 0.95, 1.1, 1.4, t)
      if (w > 0) r.hand[0] = goal(mix(s.x + 0.1, d.w + 0.35, smooth(0.98, 1.15, t)), s.y + 0.6, s.z, w)
      r.lean += 0.35 * w
    } else if (roof > 0) r.hand[0] = goal(s.x + 0.05, d.belt + 0.02, s.z + 0.48, roof)
    r.grip[0] = Math.max(0.2, r.wheel * 0.9, roof)
    if (r.wheel > 0.5 && onPull < 0.3) r.grip[1] = 0.9
    return r
  }
  pulls = false
}
