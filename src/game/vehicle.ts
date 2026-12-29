import { shared } from './shared'
import * as THREE from 'three'
import type { Heightfield } from './data'
import type { BuildingIndex, RoadIndex } from './roadnet'
import { buildCarModel, type CarLook, type CarModel, type CarSpec } from './carmodel'
import { clamp, damp, lerp } from './util'

const G = 9.81

export interface Controls {
  throttle: number
  brake: number
  steer: number // +1 = left
  handbrake: number
}

export interface PhysicsCtx {
  hf: Heightfield
  roads: RoadIndex
  buildings: BuildingIndex
  wet: number
}

export type Role = 'player' | 'traffic' | 'police'

let NEXT_ID = 1

/** y above the terrain: top of the asphalt for a road class, or the off-road ride height */
const rideHeight = (surf: number) => (surf >= 0 ? 0.165 + (5 - surf) * 0.02 : 0.18)

export class Vehicle {
  id = NEXT_ID++
  model: CarModel
  group: THREE.Group
  x = 0
  z = 0
  y = 0
  psi = 0
  vx = 0
  vz = 0
  vy = 0
  omega = 0
  hp = 100
  fuel: number
  rpm = 900
  gear = 1 // 0 = reverse, 1.. forward
  speedF = 0
  slip = 0
  airborne = false
  hb = 0
  occupants: THREE.Group | null = null
  /** pitch, roll and height of the body on its springs, and their speeds */
  private lean = [0, 0, 0]
  private leanV = [0, 0, 0]
  /** ride height above the soil, eased so that a kerb or a central reserve is rolled over and not hit as a step */
  private lift = 0.18
  /** first stage of the easing of `lift` and `sink`: two stages start as softly as they end */
  private liftA = 0.18
  private sinkA = 0
  /** pull felt by the body, freed of the jerks of gear changes and of the last centimetre before a stop */
  private pull = [0, 0]
  private wasY = -1e9
  private wasVy = 0
  surfaceGrip = 1
  offroad = false
  controls: Controls = { throttle: 0, brake: 0, steer: 0, handbrake: 0 }
  steerVis = 0
  inertia: number
  radius: number
  offsets: number[]
  pitch = 0
  roll = 0
  aF = 0
  aL = 0
  impact = 0 // strongest impact since last read (m/s of normal velocity change)
  scrape = 0
  landed = 0
  stalled = false
  dead = false
  burning = 0
  shiftCooldown = 0
  brakeLit = false
  distance = 0
  throttleSmooth = 0
  role: Role
  tag = ''
  loadOff = 0
  private wheelSpin = 0
  private suspY = 0

  constructor(
    public spec: CarSpec,
    role: Role,
    color?: string,
    withLights = false,
    cust?: CarLook,
  ) {
    this.role = role
    this.model = buildCarModel(spec, color, withLights, cust)
    this.group = this.model.group
    this.fuel = spec.tank
    this.inertia = (spec.mass * (spec.length ** 2 + spec.width ** 2)) / 12
    this.radius = spec.width * 0.47
    const n = Math.max(3, Math.round(spec.length / (this.radius * 1.5)))
    this.offsets = []
    for (let i = 0; i < n; i++) this.offsets.push(lerp(-spec.length / 2 + this.radius, spec.length / 2 - this.radius, i / (n - 1)))
  }

  get fx() {
    return Math.sin(this.psi)
  }
  get fz() {
    return Math.cos(this.psi)
  }
  get speed() {
    return Math.hypot(this.vx, this.vz)
  }

  place(x: number, z: number, psi: number, ctx: PhysicsCtx) {
    this.x = x
    this.z = z
    this.psi = psi
    this.vx = this.vz = this.omega = this.vy = 0
    this.lift = this.liftA = rideHeight(ctx.roads.surface(x, z))
    this.y = ctx.hf.at(x, z) + this.lift
    this.wasY = -1e9
    this.sink = -1
    this.gear = 1
    this.hp = 100
    this.dead = false
    this.burning = 0
    this.stalled = false
  }

  step(h: number, ctx: PhysicsCtx) {
    const s = this.spec
    const fx = Math.sin(this.psi),
      fz = Math.cos(this.psi)
    const lx = Math.cos(this.psi),
      lz = -Math.sin(this.psi)
    let vF = this.vx * fx + this.vz * fz
    let vL = this.vx * lx + this.vz * lz
    const c = this.controls
    this.hb = damp(this.hb, c.handbrake > 0.1 ? 1 : 0, c.handbrake > 0.1 ? 16 : 7, h)
    const hb = this.hb

    // surface
    const surf = ctx.roads.surface(this.x, this.z)
    this.offroad = surf < 0
    let mu = (surf >= 0 ? 1.3 : ctx.buildings.insideAny(this.x, this.z, 12) ? 1.25 : 1.15) * s.grip
    mu *= 1 - 0.22 * ctx.wet * (surf >= 0 ? 1 : 0.5)
    mu *= 1 - 0.38 * shared.uSnow.value
    this.surfaceGrip = mu

    // gearbox / engine
    const ng = s.gears.length
    const ratio = this.gear === 0 ? (ng === 1 ? s.gears[0] : 3.4) : s.gears[Math.min(ng, this.gear) - 1]
    const wheelRpm = (Math.abs(vF) / s.wheelR) * 9.549
    let engRpm = wheelRpm * ratio * s.final
    const launch = 1200 + c.throttle * 2800
    if (engRpm < launch && c.throttle > 0.05) engRpm = lerp(engRpm, launch, 0.8)
    engRpm = clamp(engRpm, 850, s.redline * 1.02)
    this.rpm = damp(this.rpm, engRpm, 14, h)
    this.shiftCooldown -= h
    if (this.gear > 0 && this.shiftCooldown <= 0) {
      if (this.rpm > s.redline * 0.88 && this.gear < ng) {
        this.gear++
        this.shiftCooldown = 0.35
      } else if (this.rpm < s.redline * 0.3 && this.gear > 1 && vF > 1) {
        this.gear--
        this.shiftCooldown = 0.25
      }
    }

    // pedal logic (arcade: S brakes, then reverses)
    let thr = c.throttle,
      brk = c.brake
    const reversing = c.brake > 0.05 && c.throttle < 0.05 && vF < 0.6
    if (reversing) {
      this.gear = 0
      thr = c.brake
      brk = 0
    } else if (this.gear === 0 && c.throttle > 0.05) this.gear = 1
    else if (this.gear === 0 && vF > 0.6) this.gear = 1
    if (this.gear === 0 && !reversing) thr = 0
    this.brakeLit = brk > 0.05 || (reversing && false)
    this.throttleSmooth = damp(this.throttleSmooth, thr, 10, h)

    const outOfFuel = this.fuel <= 0 || this.stalled || this.dead
    const t = clamp(1 - 0.55 * ((this.rpm - s.peakRpm) / s.peakRpm) ** 2, 0.35, 1)
    let driveF = outOfFuel || this.rpm >= s.redline * 1.01 ? 0 : (s.torque * t * ratio * s.final * 1.0 * this.throttleSmooth) / s.wheelR
    if (this.gear === 0) driveF = -driveF * 0.9
    if (!outOfFuel) this.fuel = Math.max(0, this.fuel - h * (0.0009 + this.throttleSmooth * 0.011 * (this.rpm / s.redline)))
    let aDrive = driveF / s.mass
    // engine braking: lifting off the throttle in gear slows the car in proportion to revs
    if (this.gear > 0 && this.throttleSmooth < 0.08 && !outOfFuel && Math.abs(vF) > 1) aDrive -= Math.sign(vF) * 0.9 * (this.rpm / s.redline) * (1 - this.throttleSmooth * 8)

    // longitudinal forces
    const dragK = (0.5 * 1.2 * s.cd) / s.mass
    let aF = aDrive - dragK * vF * Math.abs(vF) - (0.014 + (this.offroad ? 0.03 : 0)) * G * Math.sign(vF || 0) * Math.min(1, Math.abs(vF))
    const slope = ctx.hf.slope(this.x, this.z)
    aF -= G * 0.6 * (slope[0] * fx + slope[1] * fz)
    // hill assist: engine pulls harder when climbing so nothing stalls on Harput slopes
    const climb = slope[0] * fx + slope[1] * fz
    if (climb > 0.03 && aDrive > 0 && this.gear > 0) aF += aDrive * Math.min(0.9, climb * 3.2)
    let aLs = -G * (slope[0] * lx + slope[1] * lz)
    // brakes
    const brakeA = brk * s.brake * G * mu * (hb > 0.1 ? 0.6 : 1)
    if (brakeA > 0) {
      const dv = brakeA * h
      if (Math.abs(vF) <= dv) {
        aF -= vF / h
      } else aF -= Math.sign(vF) * brakeA
    }
    // handbrake locks the rears: bleed forward speed and kill rear grip
    if (hb > 0.05) aF -= Math.sign(vF || 0) * (0.18 + 0.27 * (1 - Math.abs(c.steer))) * G * mu * hb * Math.min(1, Math.abs(vF) / 3)

    // lateral tyre force with friction-circle coupling
    const used = clamp(Math.abs(aF - (-dragK * vF * Math.abs(vF))) / (mu * G), 0, 1.2)
    // aero downforce adds grip with speed; heavy braking loads the front and unloads the rear (trail-braking rotation), hard throttle does the opposite
    const downforce = 1 + Math.min(0.22, 0.00007 * vF * vF * (s.kind === 'coupe' ? 1.4 : 1))
    const latMax = mu * G * downforce * (0.55 + 0.45 * Math.sqrt(Math.max(0, 1 - 0.6 * used * used)))
    const xfer = clamp(-this.aF / (mu * G), -0.5, 0.6)
    const rearK = lerp(1, 0.4, hb)
    const drift = s.drive === 'rwd' ? 1 : s.drive === 'awd' ? 0.6 : 0.45
    const powerSlide = clamp((aDrive / (mu * G) - 1.1) * drift * (1 - c.brake) * clamp(vF / 6, 0, 1), 0, 0.14)
    const rearGrip = rearK * (1 - powerSlide) * (1 - 0.16 * xfer * (hb > 0.1 ? 0 : 1))
    const kLat = 36
    const aLtire = -clamp(kLat * vL * rearGrip, -latMax * rearGrip, latMax * rearGrip)

    // steering
    const steerLimit = s.steerMax / (1 + (Math.abs(vF) / 16) ** 1.7)
    const steerRate = 11 - Math.min(5, Math.abs(vF) * 0.16)
    // when the tail steps out, help the player by opening the front wheels towards the slide
    const counter = clamp(vL / (Math.abs(vF) + 4), -0.45, 0.45) * steerLimit * 0.9 * (hb > 0.1 ? 0.3 : 1) * (this.airborne ? 0 : 1)
    this.steerVis = damp(this.steerVis, clamp(c.steer * steerLimit + (this.role === 'player' ? counter : 0), -s.steerMax, s.steerMax), c.steer === 0 ? steerRate * 1.4 : steerRate, h)
    let wT = (vF * Math.tan(this.steerVis)) / s.wheelbase
    const wMax = (latMax * 0.78 * (1 + 0.1 * xfer)) / Math.max(3, Math.abs(vF))
    wT = clamp(wT, -wMax, wMax)
    // stability assist: pull the nose back toward the direction of travel, fade out with handbrake
    wT += clamp(vL / (Math.abs(vF) + 3), -0.6, 0.6) * 1.6 * (1 - 0.7 * hb) * (this.airborne ? 0 : 1)
    wT *= 1 + 0.35 * hb + powerSlide * 0.9
    wT = clamp(wT, -2.4, 2.4)
    const resp = this.airborne ? 0.5 : 10 - Math.min(5, Math.abs(vL) * 0.4)
    this.omega += (wT - this.omega) * Math.min(1, resp * h)
    if (this.airborne) this.omega *= 1 - 0.1 * h

    // integrate in body frame
    vF += (aF + vL * this.omega) * h
    vL += ((this.airborne ? 0 : aLtire) + aLs - vF * this.omega) * h
    this.aF = aF
    this.aL = vF * this.omega
    this.slip = Math.abs(vL) / (Math.abs(vF) + 2)
    if (this.airborne) {
      vF *= 1 - 0.02 * h
    }
    this.vx = vF * fx + vL * lx
    this.vz = vF * fz + vL * lz
    this.speedF = vF
    this.x += this.vx * h
    this.z += this.vz * h
    this.psi += this.omega * h
    this.distance += Math.hypot(this.vx, this.vz) * h
    this.wheelSpin += (vF / s.wheelR) * h

    // building collisions (circles along the hull)
    this.collideStatic(ctx)

    // vertical: terrain following with ballistic hops. Only a slope that lasts can throw the car up:
    // the tyres and springs swallow kerbs and other short steps
    this.easeLift(surf, h)
    const g0 = ctx.hf.at(this.x, this.z) + this.lift
    const yBal = this.y + this.vy * h - 0.5 * G * h * h
    if (yBal > g0 + 0.06) {
      this.airborne = true
      this.vy -= G * h
      this.y += this.vy * h
    } else {
      if (this.airborne && this.vy < -2.5) this.landed = Math.max(this.landed, -this.vy)
      this.airborne = false
      const top = 0.45 * Math.hypot(this.vx, this.vz)
      this.vy = damp(this.vy, clamp((g0 - this.y) / h, -top, top), 9, h)
      this.y = g0
    }
    this.suspY = this.suspY
  }

  private easeLift(surf: number, dt: number) {
    this.liftA = damp(this.liftA, rideHeight(surf), 10, dt)
    this.lift = damp(this.lift, this.liftA, 10, dt)
  }

  private collideStatic(ctx: PhysicsCtx) {
    const fx = Math.sin(this.psi),
      fz = Math.cos(this.psi)
    for (let pass = 0; pass < 2; pass++)
      for (const off of this.offsets) {
        const cx = this.x + fx * off,
          cz = this.z + fz * off
        const hit = ctx.buildings.resolve(cx, cz, this.radius)
        if (!hit) continue
        if (hit.soft) {
          // tree trunk: the car is shoved aside and scrubs speed off, it does not stop dead like on a wall
          const vn = this.vx * hit.nx + this.vz * hit.nz
          this.x += hit.nx * hit.depth
          this.z += hit.nz * hit.depth
          if (vn < 0) {
            this.vx -= vn * hit.nx * 0.55
            this.vz -= vn * hit.nz * 0.55
            this.vx *= 0.93
            this.vz *= 0.93
            this.impact = Math.max(this.impact, -vn * 0.35)
          }
          continue
        }
        this.applyContact(null, hit.nx, hit.nz, cx - hit.nx * this.radius, cz - hit.nz * this.radius, hit.depth, 0.18)
      }
  }

  /** Impulse-based contact. n points from the other body (or wall) towards this vehicle. */
  lastHit = { lx: 0, lz: 0 }
  applyContact(other: Vehicle | null, nx: number, nz: number, px: number, pz: number, depth: number, e: number) {
    {
      const dx = px - this.x,
        dz = pz - this.z
      this.lastHit.lx = dx * Math.cos(this.psi) - dz * Math.sin(this.psi)
      this.lastHit.lz = dx * Math.sin(this.psi) + dz * Math.cos(this.psi)
    }
    const mA = this.spec.mass
    const mB = other ? other.spec.mass : Infinity
    const iMB = other ? 1 / mB : 0
    const iIB = other ? 1 / other.inertia : 0
    const rAx = px - this.x,
      rAz = pz - this.z
    const rBx = other ? px - other.x : 0,
      rBz = other ? pz - other.z : 0
    // push apart
    const wA = other ? mB / (mA + mB) : 1
    this.x += nx * depth * wA
    this.z += nz * depth * wA
    if (other) {
      other.x -= nx * depth * (1 - wA)
      other.z -= nz * depth * (1 - wA)
    }
    const vAx = this.vx + this.omega * rAz,
      vAz = this.vz - this.omega * rAx
    const vBx = other ? other.vx + other.omega * rBz : 0,
      vBz = other ? other.vz - other.omega * rBx : 0
    const rvx = vAx - vBx,
      rvz = vAz - vBz
    const vn = rvx * nx + rvz * nz
    if (vn >= 0) return
    const pA = rAz * nx - rAx * nz
    const pB = other ? rBz * nx - rBx * nz : 0
    const denom = 1 / mA + iMB + (pA * pA) / this.inertia + pB * pB * iIB
    const j = (-(1 + e) * vn) / denom
    this.vx += (j * nx) / mA
    this.vz += (j * nz) / mA
    this.omega += (j * pA) / this.inertia
    if (other) {
      other.vx -= (j * nx) / mB
      other.vz -= (j * nz) / mB
      other.omega -= (j * pB) / other.inertia
    }
    // friction along the contact
    const tx = -nz,
      tz = nx
    const vt = rvx * tx + rvz * tz
    const pAt = rAz * tx - rAx * tz
    const pBt = other ? rBz * tx - rBx * tz : 0
    const denomT = 1 / mA + iMB + (pAt * pAt) / this.inertia + pBt * pBt * iIB
    const jt = clamp(-vt / denomT, -0.4 * j, 0.4 * j)
    this.vx += (jt * tx) / mA
    this.vz += (jt * tz) / mA
    this.omega += (jt * pAt) / this.inertia
    if (other) {
      other.vx -= (jt * tx) / mB
      other.vz -= (jt * tz) / mB
      other.omega -= (jt * pBt) / other.inertia
    }
    const dv = -vn * (1 + e)
    this.impact = Math.max(this.impact, dv * (other ? mB / (mA + mB) * 1.6 : 1))
    if (other) other.impact = Math.max(other.impact, dv * (mA / (mA + mB)) * 1.6)
    this.scrape = Math.abs(vt)
  }

  damage(amount: number) {
    this.hp = Math.max(0, this.hp - amount)
  }

  /** how far the tyres sit below y (-1: not placed yet) */
  private sink = -1
  /** push the visual model to the physics state */
  /** a car driven on another computer: take over its reported motion instead of simulating it */
  follow(s: { vx: number; vz: number; steer: number }, dt: number) {
    this.vx = s.vx
    this.vz = s.vz
    this.steerVis = damp(this.steerVis, s.steer, 12, dt)
    const vF = s.vx * this.fx + s.vz * this.fz
    this.aF = damp(this.aF, clamp((vF - this.speedF) / Math.max(dt, 0.004), -9, 9), 4, dt)
    this.speedF = vF
    this.wheelSpin += (vF / this.spec.wheelR) * dt
  }
  settle(ctx: PhysicsCtx, dt: number) {
    this.easeLift(ctx.roads.surface(this.x, this.z), dt)
    const y = ctx.hf.at(this.x, this.z) + this.lift
    this.y = Math.abs(y - this.y) > 3 ? y : damp(this.y, y, 16, dt)
  }

  sync(dt: number, ctx: PhysicsCtx, shake = 0) {
    const s = this.spec
    const fx = Math.sin(this.psi),
      fz = Math.cos(this.psi)
    const lx = Math.cos(this.psi),
      lz = -Math.sin(this.psi)
    const gp = ctx.hf.slope(this.x, this.z)
    const pitchG = Math.atan(gp[0] * fx + gp[1] * fz)
    const rollG = Math.atan(gp[0] * lx + gp[1] * lz)
    this.pitch = damp(this.pitch, -pitchG, 11, dt)
    this.roll = damp(this.roll, rollG, 11, dt)
    // the body rides on springs above the wheels: it dives, squats and leans a little, and firm dampers let it settle without rocking
    this.pull[0] = damp(this.pull[0], clamp(this.aF, -10, 8), 7, dt)
    this.pull[1] = damp(this.pull[1], clamp(this.aL, -11, 11), 9, dt)
    const pitchTarget = clamp(this.pull[0] * 0.0045, -0.04, 0.035) * (s.kind === 'bus' ? 0.6 : 1)
    const rollTarget = clamp(this.pull[1] * 0.0036, -0.05, 0.05) * (s.kind === 'bus' ? 1.2 : 1) * (s.kind === 'coupe' ? 0.7 : 1)
    const w = s.kind === 'bus' ? 6 : s.kind === 'coupe' ? 13 : 9.5,
      step = Math.min(dt, 0.05)
    this.leanV[0] += ((pitchTarget - this.lean[0]) * w * w - 1.9 * w * this.leanV[0]) * step
    this.leanV[1] += ((rollTarget - this.lean[1]) * w * w - 1.9 * w * this.leanV[1]) * step
    const vy = dt > 0 ? (this.y - this.wasY) / dt : 0
    const jolt = this.wasY > -1e8 && Math.abs(vy) < 25 ? clamp((vy - this.wasVy) / Math.max(dt, 0.004), -45, 45) : 0
    this.wasY = this.y
    this.wasVy = Math.abs(vy) < 25 ? vy : 0
    this.leanV[2] += (-jolt * 0.4 - this.lean[2] * w * w * 1.7 - 2.1 * w * this.leanV[2]) * step
    for (let i = 0; i < 3; i++) this.lean[i] = clamp(this.lean[i] + this.leanV[i] * step, i === 2 ? -0.07 : -0.14, i === 2 ? 0.06 : 0.14)
    const g = this.group
    // asphalt is a raised ribbon, so tyres stand on y itself there; off the road they come down to the soil
    const sink = ctx.roads.surface(this.x, this.z) >= 0 ? 0 : 0.16
    if (this.sink < 0) this.sink = this.sinkA = sink
    this.sinkA = damp(this.sinkA, sink, 10, dt)
    this.sink = damp(this.sink, this.sinkA, 10, dt)
    g.position.set(this.x, this.y - this.sink, this.z)
    g.rotation.order = 'YXZ'
    g.rotation.y = this.psi
    g.rotation.x = this.pitch + (this.airborne ? clamp(-this.vy * 0.01, -0.2, 0.2) : 0)
    g.rotation.z = this.roll
    const body = this.model.body
    body.position.y = this.lean[2] + (shake ? (Math.random() - 0.5) * shake : 0)
    body.rotation.x = this.lean[0]
    body.rotation.z = this.lean[1]
    if (this.occupants) {
      this.occupants.position.y = body.position.y
      this.occupants.rotation.copy(body.rotation)
    }
    for (const p of this.model.pivots) p.rotation.y = this.steerVis
    for (const sp of this.model.spinners) sp.rotation.x = this.wheelSpin
    const ck = this.model.cockpit
    ck.wheel.rotation.z = -this.steerVis * 5
    if (this.role === 'player') ck.updateArms()
    ck.needleSpeed.rotation.z = (135 - clamp((this.speed * 3.6) / 240, 0, 1) * 270) * (Math.PI / 180)
    ck.needleRpm.rotation.z = (135 - clamp(this.rpm / 8000, 0, 1) * 270) * (Math.PI / 180)
    this.model.brakeMat.emissiveIntensity = this.brakeLit ? 2.6 : 0.25
  }

  setLights(on: boolean, intensity = 1) {
    this.model.headMat.emissiveIntensity = on ? 3.5 : 0.25
    for (const l of this.model.headLights) l.intensity = on ? 130 * intensity : 0
  }
}

/** Circle-vs-circle collision between two vehicles along their hulls. */
export function collideVehicles(a: Vehicle, b: Vehicle) {
  const dx = b.x - a.x,
    dz = b.z - a.z
  const reach = (a.spec.length + b.spec.length) / 2 + 1
  if (dx * dx + dz * dz > reach * reach) return false
  const afx = Math.sin(a.psi),
    afz = Math.cos(a.psi),
    bfx = Math.sin(b.psi),
    bfz = Math.cos(b.psi)
  let hit = false
  for (const oa of a.offsets)
    for (const ob of b.offsets) {
      const ax = a.x + afx * oa,
        az = a.z + afz * oa,
        bx = b.x + bfx * ob,
        bz = b.z + bfz * ob
      let nx = ax - bx,
        nz = az - bz
      const d = Math.hypot(nx, nz)
      const r = a.radius + b.radius
      if (d >= r) continue
      if (d < 1e-4) {
        nx = 1
        nz = 0
      } else {
        nx /= d
        nz /= d
      }
      const px = bx + nx * b.radius,
        pz = bz + nz * b.radius
      a.applyContact(b, nx, nz, px, pz, (r - d) * 0.6, 0.3)
      hit = true
    }
  return hit
}
