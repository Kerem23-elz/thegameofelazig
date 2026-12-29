import * as THREE from 'three'
import type { GameAudio } from './audio'
import type { Heightfield } from './data'
import { Particles } from './effects'
import type { Ped } from './pedestrians'
import type { Vehicle } from './vehicle'
import { shared } from './shared'
import { puddleAt } from '../graphics/weatherMaterials'

const R = () => Math.random() - 0.5

/** water thrown up from puddles and the lake: sheets from wheels, small drops from shoes, spray behind cars on a wet road */
export class Splashes {
  readonly drops = new Particles(1800, false, true)
  private wheels = new WeakMap<Vehicle, number[]>()
  private feet = new WeakMap<Ped, { x: number; z: number; d: number; side: number }>()

  constructor(
    private hf: Heightfield,
    private audio: GameAudio,
  ) {}

  /** 0 dry .. 1 deep */
  private depth(x: number, z: number): number {
    if (this.hf.inLake(x, z, -0.4) && this.hf.rivers?.deckAt(x, z) == null) return 1
    return puddleAt(x, z)
  }

  update(dt: number, cam: THREE.Vector3, cars: Vehicle[], peds: Ped[], hero: Ped | null, scale: number) {
    const wet = shared.uWet.value
    const lit = 0.86 - 0.62 * shared.uNight.value - 0.1 * shared.uCloud.value
    if (dt > 0) {
      for (const v of cars) {
        if (!v.group.visible || v.airborne || v.speed < 1.2) continue
        const d2 = (v.x - cam.x) ** 2 + (v.z - cam.z) ** 2
        if (d2 > 75 * 75) continue
        if (wet > 0.1 || this.hf.inLake(v.x, v.z, 4)) this.car(v, dt, Math.sqrt(d2), wet, lit)
      }
      if (hero) this.walker(hero, cam, lit, true)
      if (wet > 0.3) for (const p of peds) if (p !== hero && Math.abs(p.x - cam.x) < 28 && Math.abs(p.z - cam.z) < 28) this.walker(p, cam, lit, false)
    }
    this.drops.update(dt, scale)
  }

  private car(v: Vehicle, dt: number, dist: number, wet: number, lit: number) {
    const s = Math.sin(v.psi),
      c = Math.cos(v.psi)
    let was = this.wheels.get(v)
    if (!was) this.wheels.set(v, (was = [0, 0, 0, 0]))
    const sp = v.speed
    const k = Math.min(1, sp / 17)
    const near = dist < 30 ? 1 : 0.45
    for (let i = 0; i < 4; i++) {
      const side = i % 2 ? 1 : -1,
        lz = (i < 2 ? 0.5 : -0.5) * v.spec.wheelbase,
        lx = side * v.spec.width * 0.44
      const x = v.x + s * lz + c * lx,
        z = v.z + c * lz - s * lx
      const q = this.depth(x, z)
      const y = this.hf.at(x, z) + 0.22
      const ox = c * side,
        oz = -s * side // straight out from the car
      if (q > 0.25) {
        const hit = was[i] < 0.25
        if (hit && i < 2) this.audio.splash(k * (0.35 + 0.65 * q) * Math.max(0.05, 1 - dist / 55))
        const n = (hit ? 34 : 420 * dt) * near * (0.35 + k) * q
        for (let j = Math.floor(n + Math.random()); j > 0; j--) {
          // a low fan: most of the water leaves sideways, a little is thrown up and forward
          const far = Math.random()
          const o = (0.9 + far * 4.6) * (0.35 + k),
            up = (1 + (1 - Math.abs(far - 0.45)) * 3.5 * (0.6 + 0.4 * Math.random())) * (0.35 + k),
            f = v.vx * s + v.vz * c
          this.drops.emit(x + ox * 0.12 + R() * 0.2, y, z + oz * 0.12 + R() * 0.2, ox * o + s * f * 0.32 + R(), up, oz * o + c * f * 0.32 + R(), 0.03 + Math.random() * Math.random() * 0.12, 0.05, 0.5 + Math.random() * 0.5, lit, lit * 1.02, lit * 1.04, 0.7, 0.5, 9.8)
        }
        for (let j = Math.floor((hit ? 6 : dt * 70) * near + Math.random()); j > 0; j--) {
          const o = (0.6 + Math.random() * 3.2) * (0.3 + k)
          this.drops.emit(x + ox * 0.2 + R() * 0.3, y + 0.05, z + oz * 0.2 + R() * 0.3, ox * o + v.vx * 0.28, (0.6 + Math.random() * 1.6) * (0.4 + k), oz * o + v.vz * 0.28, 0.14 + Math.random() * 0.18, 1.1 + k, 0.35 + Math.random() * 0.3, lit * 0.95, lit * 0.96, lit, 0.13 + 0.07 * k, 1.4, 4)
        }
      }
      was[i] = q
      // the fine rooster tail every car pulls on a soaked road
      if (i > 1 && wet > 0.35 && sp > 6) {
        // laid along the stretch covered since the last frame, so it stays one veil at any frame rate
        for (let j = Math.min(9, Math.floor((sp * dt * near) / 0.5 + Math.random())); j > 0; j--) {
          const b = Math.random() * dt
          this.drops.emit(x - s * 0.35 - v.vx * b + R() * 0.3, y + Math.random() * 0.25, z - c * 0.35 - v.vz * b + R() * 0.3, v.vx * 0.42 + R() * 1.4, 0.5 + Math.random() * 1.3 * k, v.vz * 0.42 + R() * 1.4, 0.16 + Math.random() * 0.3, 1.1 + Math.random() * 1.2, 0.45 + Math.random() * 0.45, lit, lit, lit * 1.02, 0.075 * wet * (0.4 + k), 1.6, 0.9)
        }
      }
    }
  }

  private walker(p: Ped, cam: THREE.Vector3, lit: number, hero: boolean) {
    let f = this.feet.get(p)
    if (!f) this.feet.set(p, (f = { x: p.x, z: p.z, d: 0, side: 1 }))
    const m = Math.hypot(p.x - f.x, p.z - f.z)
    f.x = p.x
    f.z = p.z
    if (m > 2 || p.down >= 0) return
    f.d += m
    const run = p.move > 3
    if (f.d < (run ? 1.05 : 0.68)) return
    f.d = 0
    f.side = -f.side
    const x = p.x + Math.cos(p.yaw) * 0.11 * f.side,
      z = p.z - Math.sin(p.yaw) * 0.11 * f.side
    const level = this.hf.waterAt(x, z, -0.2)
    const lake = level !== null && p.y < level + 0.5
    const q = lake ? 1 : this.depth(x, z)
    const film = shared.uWet.value > 0.45 ? 0.16 : 0
    if (hero && (q > 0.2 || film)) this.audio.footstep(Math.max(q, film), run)
    const n = q > 0.2 ? (run ? 15 : 8) * q : film ? 2 : 0
    const y = (lake ? level! : p.y) + 0.04
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.283,
        o = (0.4 + Math.random()) * (run ? 1.25 : 0.7)
      this.drops.emit(x, y, z, Math.sin(a) * o + Math.sin(p.yaw) * p.move * 0.25, (0.7 + Math.random() * 1.1) * (run ? 1.3 : 0.85), Math.cos(a) * o + Math.cos(p.yaw) * p.move * 0.25, 0.028 + Math.random() * 0.035, 0.02, 0.35 + Math.random() * 0.2, lit, lit, lit * 1.03, q > 0.2 ? 0.7 : 0.35, 0.6, 9.8)
    }
    void cam
  }
}
