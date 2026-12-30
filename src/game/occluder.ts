import type * as THREE from 'three'
import type { BuildingData } from './data'

/**
 * Occlusion culling for a city seen from the street. Every house within REACH hides what stands behind it: round the camera lie
 * BINS directions, and for each of them is noted how high the houses reach that end before 25, 50, 100, 170 and 260 metres. A piece of
 * the city whose whole outline lies below that line in every direction it covers cannot be seen and need not be drawn. All of it is
 * worked out for the very picture being drawn, so nothing pops in late, and always to the safe side.
 */
const BINS = 1024
const RINGS = [25, 50, 100, 170, 260]
const REACH = 260
const CELL = 90
const TAU = Math.PI * 2

export class Occluder {
  private cells = new Map<number, number[]>()
  private far = new Float32Array(BINS * RINGS.length)
  private x = 0
  private y = 0
  private z = 0
  private on = false
  /** pieces hidden in the last picture */
  hidden = 0

  constructor(
    private b: BuildingData[],
    skip: Set<number>,
    heights: number[],
    base: number[],
  ) {
    this.top = b.map((_, i) => (base[i] ?? 0) + (heights[i] ?? 0) - 0.6)
    b.forEach((q, i) => {
      if (skip.has(i) || !(heights[i] > 3)) return
      const k = this.key(Math.floor(q.p[0] / CELL), Math.floor(q.p[1] / CELL))
      const l = this.cells.get(k)
      if (l) l.push(i)
      else this.cells.set(k, [i])
    })
  }
  private top: number[]
  private key(i: number, j: number) {
    return (i + 5000) * 10000 + j + 5000
  }

  /** looks around from the eye; from high above nothing is hidden and nothing is worked out */
  look(eye: THREE.Vector3, on: boolean) {
    this.hidden = 0
    this.on = on
    if (!on) return
    this.x = eye.x
    this.y = eye.y
    this.z = eye.z
    const far = this.far.fill(-1e9)
    const ci = Math.floor(eye.x / CELL),
      cj = Math.floor(eye.z / CELL),
      n = Math.ceil(REACH / CELL)
    for (let i = ci - n; i <= ci + n; i++)
      for (let j = cj - n; j <= cj + n; j++) {
        const l = this.cells.get(this.key(i, j))
        if (l) for (const q of l) this.wall(q, far)
      }
    // what ends early also hides things farther out
    for (let r = 1; r < RINGS.length; r++)
      for (let a = 0; a < BINS; a++) {
        const o = r * BINS + a
        if (far[o - BINS] > far[o]) far[o] = far[o - BINS]
      }
  }
  private wall(q: number, far: Float32Array) {
    const up = this.top[q] - this.y
    if (up <= 0) return
    const p = this.b[q].p
    const ox = p[0] - this.x,
      oz = p[1] - this.z
    let lo = 0,
      hi = 0,
      d2 = 0
    for (let i = 0; i < p.length; i += 2) {
      const dx = p[i] - this.x,
        dz = p[i + 1] - this.z
      d2 = Math.max(d2, dx * dx + dz * dz)
      const a = Math.atan2(ox * dz - oz * dx, ox * dx + oz * dz)
      if (a < lo) lo = a
      if (a > hi) hi = a
    }
    const d = Math.sqrt(d2)
    // too far, or the eye is in it or right up against it
    if (d > REACH || hi - lo > 2.8) return
    const r = d <= RINGS[0] ? 0 : d <= RINGS[1] ? 1 : d <= RINGS[2] ? 2 : d <= RINGS[3] ? 3 : 4
    const a0 = Math.atan2(oz, ox),
      t = up / d
    // only directions that are covered from edge to edge
    const i0 = Math.ceil(((a0 + lo) / TAU) * BINS),
      i1 = Math.floor(((a0 + hi) / TAU) * BINS)
    for (let i = i0; i < i1; i++) {
      const o = r * BINS + (((i % BINS) + BINS) % BINS)
      if (t > far[o]) far[o] = t
    }
  }

  /** true when the box is certainly hidden behind houses */
  hides(b: THREE.Box3): boolean {
    if (!this.on) return false
    const nx = Math.max(b.min.x - this.x, 0, this.x - b.max.x),
      nz = Math.max(b.min.z - this.z, 0, this.z - b.max.z)
    const d = Math.sqrt(nx * nx + nz * nz)
    let r = -1
    while (r + 1 < RINGS.length && d >= RINGS[r + 1]) r++
    if (r < 0) return false
    const ox = b.min.x - this.x,
      oz = b.min.z - this.z
    let lo = 0,
      hi = 0,
      far = 0
    for (let i = 0; i < 4; i++) {
      const dx = (i & 1 ? b.max.x : b.min.x) - this.x,
        dz = (i & 2 ? b.max.z : b.min.z) - this.z
      far = Math.max(far, dx * dx + dz * dz)
      const a = Math.atan2(ox * dz - oz * dx, ox * dx + oz * dz)
      if (a < lo) lo = a
      if (a > hi) hi = a
    }
    const up = b.max.y - this.y
    const t = up > 0 ? up / d : up / Math.sqrt(far)
    const a0 = Math.atan2(oz, ox)
    const i0 = Math.floor(((a0 + lo) / TAU) * BINS),
      i1 = Math.floor(((a0 + hi) / TAU) * BINS)
    for (let i = i0; i <= i1; i++) if (this.far[r * BINS + (((i % BINS) + BINS) % BINS)] <= t) return false
    this.hidden++
    return true
  }
}
