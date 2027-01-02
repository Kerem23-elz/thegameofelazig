import { gesture, hump, LASTS, mix, newRig, smooth, type Goal, type Rig } from './rig'
import { DRINKS, type PropName } from './handprops'
import type { Pedestrians, Ped } from './pedestrians'
import type { NpcDef } from './shops'

/**
 * Life in a shop: the one behind the counter watches the customer, takes the goods, draws them over the scanner, takes the money
 * and puts the goods into the customer's hand. Other customers look along the shelves, queue, or sit at their table and eat.
 */
export interface Post {
  x: number
  z: number
  yaw: number
  shirt: string
  seed: number
}
export interface Visitor extends Post {
  /** seated at a table */
  sit?: boolean
  /** walks along the shelves between these places */
  way?: number[]
  eats?: PropName
}
export const SALE = 3.1
interface Sale {
  t: number
  clerk: Ped
  prop: PropName
  hex?: string
  scan: boolean
  beeped: boolean
  over: () => void
}
interface Guest {
  p: Ped
  v: Visitor
  t: number
  i: number
}
const turnTo = (p: Ped, x: number, z: number, k: number) => {
  const d = Math.atan2(x - p.x, z - p.z) - p.yaw
  p.yaw += Math.atan2(Math.sin(d), Math.cos(d)) * Math.min(1, k)
}
/** a place in the world, seen from somebody */
const local = (p: Ped, x: number, y: number, z: number, w: number): Goal => {
  const dx = (x - p.x) / p.scale, dz = (z - p.z) / p.scale, c = Math.cos(p.yaw), s = Math.sin(p.yaw)
  return { x: dx * c - dz * s, y: (y - p.y) / p.scale, z: dx * s + dz * c, w }
}
const between = (a: Goal, b: Goal, k: number, w: number): Goal => ({ x: mix(a.x, b.x, k), y: mix(a.y, b.y, k), z: mix(a.z, b.z, k), w })

export class Service {
  staff: Ped[] = []
  private home: { x: number; z: number; yaw: number }[] = []
  private guests: Guest[] = []
  private sale: Sale | null = null
  /** what the hands of the player do while something is handed over */
  rig: Rig | undefined
  onBeep: () => void = () => undefined
  constructor(private peds: Pedestrians) {}

  private body(v: Post, yaw = v.yaw): Ped {
    let s = v.seed * 7919 + 13
    const r = () => (s = (s * 16807 + 11) % 2147483647) / 2147483647
    for (let i = 0; i < 4; i++) r()
    const female = r() < 0.5
    const d = { x: v.x, z: v.z, yaw, name: '', role: '', shopId: -1, shirt: v.shirt, coat: false, female, scarf: female && r() < 0.35, skin: Math.floor(r() * 5), hair: Math.floor(r() * 4) } as unknown as NpcDef
    const p = this.peds.person(d)
    p.y = 0
    p.hairStyle = female ? (r() < 0.6 ? 1 : 0) : 0
    p.beard = !female && r() < 0.35
    p.girth = 0.95 + r() * 0.14
    p.pants = Math.floor(r() * 9)
    p.pantsHex = undefined
    p.seed = 1 + r() * 80
    return p
  }
  open(staff: Post[], visitors: Visitor[] = []) {
    this.close()
    this.staff = staff.map((q) => this.body(q))
    this.home = staff.map((q) => ({ x: q.x, z: q.z, yaw: q.yaw }))
    this.guests = visitors.map((v, i) => {
      const p = this.body(v)
      if (v.sit) {
        p.sit = true
        p.y = -0.04
      } else if (i % 2 === 0) p.carry = 'poset'
      return { p, v, t: i * 2.7, i: 0 }
    })
    for (const g of this.guests) g.p.shirtHex = undefined
    this.peds.indoor = [...this.staff, ...this.guests.map((g) => g.p)]
  }
  close() {
    this.finish()
    if (this.staff.length) this.peds.indoor = []
    this.staff = []
    this.guests = []
  }
  /** nobody is walked through */
  push(x: number, z: number): [number, number] {
    for (const { p } of this.guests) {
      const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz)
      if (d < 0.5 && d > 1e-3) {
        x = p.x + (dx / d) * 0.5
        z = p.z + (dz / d) * 0.5
      }
    }
    return [x, z]
  }
  nearest(x: number, z: number): Ped | null {
    let b: Ped | null = null, bd = 5
    for (const p of this.staff) {
      const d = Math.hypot(p.x - x, p.z - z)
      if (d < bd) (bd = d), (b = p)
    }
    return b
  }
  get selling() {
    return !!this.sale
  }
  sell(clerk: Ped, prop: PropName, o: { hex?: string; scan: boolean; over: () => void }) {
    this.finish()
    this.sale = { t: 0, clerk, prop, beeped: false, ...o }
  }
  private finish() {
    const s = this.sale
    if (!s) return
    this.sale = null
    this.rig = undefined
    s.clerk.rig = undefined
    s.over()
  }
  update(dt: number, hero: Ped, open: boolean) {
    this.staff.forEach((p, i) => {
      const h = this.home[i]
      const d = Math.hypot(hero.x - h.x, hero.z - h.z)
      p.move = 0
      if (d < 4.5) {
        turnTo(p, hero.x, hero.z, dt * 5)
        // steps over to the customer, as far as the counter goes
        const side = { x: Math.cos(h.yaw), z: -Math.sin(h.yaw) }
        const want = open ? Math.max(-0.95, Math.min(0.75, (hero.x - h.x) * side.x + (hero.z - h.z) * side.z)) : 0
        const now = (p.x - h.x) * side.x + (p.z - h.z) * side.z
        const go = Math.max(-0.8 * dt, Math.min(0.8 * dt, want - now))
        if (Math.abs(want - now) > 0.02) {
          p.x += side.x * go
          p.z += side.z * go
          p.move = 0.5
        }
      } else {
        const a = Math.atan2(Math.sin(h.yaw - p.yaw), Math.cos(h.yaw - p.yaw))
        p.yaw += a * Math.min(1, dt * 3)
      }
    })
    for (const g of this.guests) this.visit(g, dt)
    const s = this.sale
    if (!s) return
    s.t += dt
    const t = s.t, c = s.clerk
    turnTo(c, hero.x, hero.z, dt * 9)
    turnTo(hero, c.x, c.z, dt * 9)
    const y0 = Math.max(c.y, hero.y)
    const mx = (c.x + hero.x) / 2, mz = (c.z + hero.z) / 2, my = y0 + 1.16
    // ---- behind the counter ----
    const r = newRig()
    const take: Goal = { x: -0.34, y: 1.1, z: 0.4, w: 1 }
    const show: Goal = { x: -0.06, y: 1.22, z: 0.4, w: 1 }
    const there = local(c, mx, my, mz, 1)
    const have = t > 0.45 && t < 2.45
    const g1 = smooth(0.45, 0.8, t), g2 = smooth(1.95, 2.35, t), back = smooth(2.5, 2.95, t)
    const w = smooth(0, 0.35, t) * (1 - back)
    r.hand[0] = g2 > 0 ? between(show, there, g2, w) : between(take, show, g1, w)
    r.grip[0] = t < 0.45 ? 0.25 : t < 2.45 ? 0.75 : 0.25
    if (have) {
      r.prop = s.prop
      r.propHex = s.hex
    }
    const pay = hump(1.2, 1.55, 1.75, 2.05, t)
    if (s.scan && t < 1.25) {
      // the red window of the scanner goes over the code
      const k = hump(0.3, 0.65, 1.05, 1.25, t)
      r.hand[1] = { x: 0.2 - 0.05 * Math.sin(t * 9), y: 1.27, z: 0.34, w: k }
      r.grip[1] = 0.85
      r.prop2 = 'tarayici'
      r.wrist = [0, 0.35]
      if (!s.beeped && t > 0.92) {
        s.beeped = true
        this.onBeep()
      }
    } else {
      r.hand[1] = between({ x: 0.2, y: 1.12, z: 0.34, w: 1 }, there, smooth(1.25, 1.6, t) * (1 - smooth(1.7, 2, t)), Math.max(pay, t < 2.2 ? 0.8 * (1 - smooth(1.95, 2.2, t)) : 0))
      r.grip[1] = t > 1.62 ? 0.7 : 0.15
      if (t > 1.64 && t < 2.05) r.prop2 = 'para'
    }
    const lean = Math.max(pay * 0.7, g2 * (1 - back))
    r.hip = { x: 0, y: 0.94, z: 0.13 * lean, w: lean }
    r.lean = 0.05 + 0.3 * lean
    r.headX = 0.3 * hump(0, 0.3, 1.0, 1.3, t) + 0.14 * hump(2.55, 2.7, 2.75, 2.95, t)
    r.headY = -0.2 * hump(0, 0.25, 0.5, 0.8, t)
    r.jaw = 0.25 * hump(2.3, 2.4, 2.9, 3, t) * (0.5 + 0.5 * Math.sin(t * 19))
    c.rig = r
    // ---- the customer ----
    const q = newRig()
    const at = local(hero, mx, my, mz, 1), chest: Goal = { x: -0.13, y: 1.12, z: 0.27, w: 1 }
    const k = Math.max(hump(1.15, 1.5, 1.66, 1.9, t), hump(2, 2.4, 2.5, 2.95, t))
    q.hand[0] = between(chest, at, k, smooth(0.95, 1.2, t) * (1 - 0.0 * t))
    q.grip[0] = t < 1.64 || t > 2.42 ? 0.75 : 0.15
    q.turn = [0.3 * hump(2, 2.3, 2.4, 2.5, t), 0]
    if (t > 1 && t < 1.64) q.prop = 'para'
    else if (t > 2.45) {
      q.prop = s.prop
      q.propHex = s.hex
    }
    q.hip = { x: 0, y: 0.94, z: 0.13 * k, w: k }
    q.lean = 0.26 * k
    q.headX = 0.12 + 0.1 * k
    this.rig = q
    if (t > SALE) this.finish()
  }
  private visit(g: Guest, dt: number) {
    const { p, v } = g
    g.t += dt
    p.move = 0
    if (v.sit) {
      const T = LASTS.eat + 2.5, t = g.t % (T * 2)
      const prop = v.eats ?? 'kofte'
      const drink = t > T
      const r = gesture(drink || DRINKS.has(prop) ? 'drink' : 'eat', Math.min(t % T, drink ? LASTS.drink : LASTS.eat))
      if (r.hand[0]) r.hand[0].y -= 0.4
      r.prop = (drink ? t % T < LASTS.drink : t % T < LASTS.eat) ? (drink ? 'cay' : prop) : undefined
      if (r.left !== undefined && !drink) r.left = Math.max(0.45, 1 - (g.t % 46) / 60)
      // the other hand rests on the table
      r.hand[1] = { x: 0.16, y: 0.8, z: 0.33, w: 1 }
      p.rig = r
      return
    }
    if (!v.way) return
    const tx = v.way[g.i * 2], tz = v.way[g.i * 2 + 1]
    const dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz)
    if (d > 0.08 && g.t > 0) {
      turnTo(p, tx, tz, dt * 6)
      const sp = Math.min(0.95, 0.35 + d)
      p.x += (dx / d) * Math.min(d, sp * dt)
      p.z += (dz / d) * Math.min(d, sp * dt)
      p.move = sp
      p.rig = undefined
      if (Math.hypot(tx - p.x, tz - p.z) <= 0.08) g.t = -6 - ((p.seed ?? 1) % 5)
    } else if (g.t <= 0) {
      const a = Math.atan2(Math.sin(v.yaw - p.yaw), Math.cos(v.yaw - p.yaw))
      p.yaw += a * Math.min(1, dt * 4)
      // takes something from the shelf, reads what it says, puts it back
      const t = (-g.t * 0.9) % 4.5
      if (p.carry || Math.abs(a) > 0.4) return
      const r = newRig()
      const k = hump(0.4, 1, 3.4, 4.1, t), see = hump(1.2, 1.7, 2.9, 3.3, t)
      r.hand[0] = { x: mix(-0.16, -0.05, see), y: mix(1.16, 1.24, see), z: mix(0.52, 0.33, see), w: k }
      r.grip[0] = 0.7
      r.headX = 0.1 + 0.25 * see
      if (t > 1.05 && t < 3.35) r.prop = 'ilac'
      p.rig = k > 0 ? r : undefined
    } else {
      g.i = (g.i + 1) % (v.way.length / 2)
      g.t = 0.01
    }
  }
}
