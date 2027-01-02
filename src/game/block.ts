import * as THREE from 'three'
import { Lamp } from '../graphics/lightPool'
import { surface } from '../graphics/surfaces'
import { block } from './apartments'
import { Collector, plain, type LMTarget } from './landmarkmodels'
import { Lift } from './lift'
import type { Ped, Pedestrians } from './pedestrians'

/**
 * The inside of Kaya Apartmanı, at its real place behind the front door: entrance, hall, stairs, lift and the corridor of every
 * floor. Coordinates are those of the building: x along the front, u metres in front of (+) or behind (−) the front wall.
 */
export const ENTRY = 0.93 // landing in front of the door
const BASE = 1.55,
  FL = 3,
  N = 8
export const KIN_FLOOR = 1,
  HOME_FLOOR = 3

interface Zone {
  x0: number
  x1: number
  u0: number
  u1: number
  h: (x: number, u: number) => number
  on?: () => boolean
  round?: number
}
type Who = { x: number; u: number; y: number }
export interface BlockSounds {
  relay(): void
  ding(up: boolean): void
  slide(open: boolean): void
  tick(): void
  stop(): void
  hum(v: number, near: number): void
  hinge(k: number): void
  latch(): void
  rattle(): void
  thud(k: number): void
  space(inside: number, open: number): void
}
interface Prop {
  id: string
  m: THREE.Object3D
  x: number
  u: number
  y: number
  vx: number
  vu: number
  vy: number
  r: number
  tall: number
  /** 0 upright .. 1 on its side */
  tip: number
  dir: number
  roll: number
  ball: boolean
}
const cl = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))
const SAVE = 'elazig-kaya'

function canvas(w: number, h: number): [CanvasRenderingContext2D, THREE.CanvasTexture] {
  const cv = document.createElement('canvas')
  cv.width = w
  cv.height = h
  const t = new THREE.CanvasTexture(cv)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 4
  return [cv.getContext('2d')!, t]
}

export class Block {
  group = new THREE.Group()
  lift: Lift
  /** the player is on the landing, in the building or on its steps */
  on = false
  /** behind the front door */
  inside = false
  /** 0 outdoors .. 1 indoors, eased: light, sound and rain follow it */
  indoors = 0
  private y = 0
  private F: number
  private ca: number
  private sa: number
  private by: number
  private zones: Zone[] = []
  private floors: { g: THREE.Group; lamp: Lamp; landing: THREE.Object3D[]; flats: THREE.Object3D[]; lit: number; swing: number[]; want: number[]; jig: number[] }[] = []
  private cab = new THREE.Group()
  private cabDoors: THREE.Object3D[] = []
  private leaves: THREE.Object3D[] = []
  private handle = new THREE.Object3D()
  private gate = new THREE.Object3D()
  private gateA = 0
  private ang = 0
  private spin = 0
  private latch = 0
  private panel = canvas(128, 384)
  private show = canvas(128, 64)
  private shown = ''
  private props: Prop[] = []
  private near = false
  private mate: { p: Ped; x: number; u: number; y: number; plan: { x: number; u: number; wait?: () => boolean; go?: () => void }[]; rest: number; f: number } | null = null

  constructor(
    lm: LMTarget,
    private peds: Pedestrians,
    private snd: BlockSounds,
  ) {
    this.F = Math.max(12, Math.min(16, lm.l)) / 2
    this.ca = Math.cos(lm.ang)
    this.sa = Math.sin(lm.ang)
    this.cx = lm.cx
    this.cz = lm.cz
    this.by = lm.y ?? 0
    this.lift = new Lift(FL, snd)
    this.zone()
    this.build()
    this.group.position.set(lm.cx, this.by, lm.cz)
    this.group.rotation.y = -lm.ang
    this.load()
  }
  private cx: number
  private cz: number
  toWorld(x: number, u: number): [number, number] {
    const z = u + this.F
    return [this.cx + x * this.ca - z * this.sa, this.cz + x * this.sa + z * this.ca]
  }
  toLocal(wx: number, wz: number): [number, number] {
    const dx = wx - this.cx,
      dz = wz - this.cz
    return [dx * this.ca + dz * this.sa, -dx * this.sa + dz * this.ca - this.F]
  }
  /** a direction in the building as a heading in the world */
  yaw(dx: number, du: number) {
    return Math.atan2(dx * this.ca - du * this.sa, dx * this.sa + du * this.ca)
  }

  // ---------- where one can stand ----------
  private zone() {
    const add = (x0: number, x1: number, u0: number, u1: number, h: number | ((x: number, u: number) => number), more: Partial<Zone> = {}) => this.zones.push({ x0, x1, u0, u1, h: typeof h === 'number' ? () => h : h, ...more })
    add(1.6, 3.4, 0.5, 1.82, (x) => ENTRY * cl(1 - (x - 1.75) / 1.5, 0, 1))
    add(-1.6, 1.75, 0.3, 1.82, ENTRY)
    add(-0.62, 0.62, -0.7, 0.6, ENTRY, { on: () => this.ang > 0.9 })
    for (let f = 0; f < N; f++) {
      const y = BASE + f * FL
      add(-3.9, 1.25, -6.72, -3.98, y)
      add(1.1, 3.92, -4.95, -3.98, y)
      if (f) {
        add(-1.17, 1.17, -4.2, 0, y)
        add(-1.15, 1.15, -0.1, 1.1, y, { round: 1.15 })
      } else add(-1.17, 1.17, -4.2, -0.3, (_x, u) => (u > -1.3 ? ENTRY : u < -2.5 ? BASE : ENTRY + ((-1.3 - u) / 1.2) * (BASE - ENTRY)))
      if (f < N - 1) {
        add(1.95, 2.62, -7.5, -4.85, (_x, u) => y + cl((-4.9 - u) / 2.5, 0, 1) * 1.5)
        add(1.95, 3.92, -8.32, -7.35, y + 1.5)
        add(3.27, 3.92, -7.5, -4.85, (_x, u) => y + 1.5 + cl((u + 7.4) / 2.5, 0, 1) * 1.5)
      }
    }
    const at = () => BASE + this.lift.y
    add(-0.27, 0.67, -8.2, -7.3, at)
    add(0.0, 0.4, -7.5, -6.6, at, { on: () => this.lift.door > 0.75 })
  }
  private find(x: number, u: number, y: number, pad = 0, reach = 0.55): { z: Zone; h: number } | null {
    let best: { z: Zone; h: number } | null = null
    for (const z of this.zones) {
      if (x < z.x0 - pad || x > z.x1 + pad || u < z.u0 - pad || u > z.u1 + pad || (z.round && u > 0 && Math.hypot(x, u) > z.round + pad) || (z.on && !z.on())) continue
      const h = z.h(x, u)
      if (Math.abs(h - y) < reach && (!best || Math.abs(h - y) < Math.abs(best.h - y))) best = { z, h }
    }
    return best
  }
  /** whoever stands in the cabin */
  private inCab(w: Who) {
    return w.x > -0.5 && w.x < 0.9 && w.u < -7.15 && w.u > -8.5 && Math.abs(w.y - BASE - this.lift.y) < 0.6
  }
  private hero: Who = { x: 0, u: 99, y: 0 }
  get riding() {
    return this.on && this.inCab(this.hero)
  }
  /** a step of the player; null when it is none of the building's business */
  step(px: number, pz: number, x: number, z: number): { x: number; z: number; y: number } | null {
    const [ax, au] = this.toLocal(px, pz)
    if (Math.abs(ax) > 16 || au > 9 || au < -12) {
      this.on = false
      return null
    }
    const [bx, bu] = this.toLocal(x, z)
    if (!this.on) {
      // from the garden up the steps
      const s = this.find(bx, bu, 0, 0, 0.3)
      if (s && s.z === this.zones[0]) {
        this.on = true
        this.y = s.h
      } else {
        // the wall of the landing, the fence and its gate
        let nx = bx,
          nu = bu
        if (bx > -2.2 && bx < 3.3 && bu < 2.4 && bu > -0.5) {
          // out by the nearest side
          const r = 3.3 - bx,
            l = bx + 2.2,
            o = 2.4 - bu
          if (o <= r && o <= l) nu = 2.4
          else if (r <= l) nx = 3.3
          else nx = -2.2
        }
        if (Math.abs(nx) < 13.9 && nu < 0.4 && au > -0.2) nu = 0.4
        if (Math.abs(bx) < 13.7 && (au - 4.3) * (bu - 4.3) <= 0 && au !== bu && !(bx > 2.75 && bx < 4.05 && this.gateA > 0.8)) nu = au
        if (nx === bx && nu === bu) return null
        const [wx, wz] = this.toWorld(nx, nu)
        return { x: wx, z: wz, y: NaN }
      }
    }
    let t = this.find(bx, bu, this.y),
      nx = bx,
      nu = bu
    if (!t) {
      if (bx > 3.35 && this.y < 0.3) {
        this.on = false
        return null
      }
      if ((t = this.find(bx, au, this.y))) nu = au
      else if ((t = this.find(ax, bu, this.y))) nx = ax
      else {
        nx = ax
        nu = au
        t = this.find(ax, au, this.y, 0.12)
      }
    }
    if (t) this.y = t.h
    const [wx, wz] = this.toWorld(nx, nu)
    return { x: wx, z: wz, y: this.by + this.y }
  }
  /** puts the player in front of a flat */
  back(floor: number, door: number): { x: number; z: number; yaw: number; y: number } {
    const [x, u] = door ? [-2.6, -6.2] : [-3.5, -5.35]
    const [wx, wz] = this.toWorld(x, u)
    this.on = this.inside = true
    this.y = BASE + floor * FL
    return { x: wx, z: wz, yaw: this.yaw(door ? 0 : 1, door ? 1 : 0), y: this.by + this.y }
  }
  /** the eye behind the player: as far back as the walls allow */
  eye(hx: number, hz: number, yaw: number, far: number): { far: number; top: number } {
    const [x, u] = this.toLocal(hx, hz)
    const [tx, tu] = this.toLocal(hx - Math.sin(yaw) * far, hz - Math.cos(yaw) * far)
    let k = 0,
      top = 1e9
    for (let i = 1; i <= 20; i++) {
      const q = i / 20
      const ax = x + (tx - x) * q,
        au = u + (tu - u) * q
      const z = this.find(ax, au, this.y, 0.16, 1.3)
      if (!z && !(au > 0.45 && this.y < 1.2)) break
      // under the slab of the floor above, or the flight of stairs there
      if (z) top = Math.min(top, z.h + 2.6)
      // through the front door: below its lintel and the board with the name
      if (au > -0.35) top = Math.min(top, ENTRY + 1.9)
      k = q
    }
    return { far: k * far, top: this.by + top }
  }

  // ---------- doing ----------
  private get floor() {
    return cl(Math.round((this.y - BASE) / FL), 0, N - 1)
  }
  private spot(): { text: string; what: string; x: number; u: number } | null {
    if (!this.on || !this.inside) return null
    const { x, u } = this.hero
    if (this.riding) return null
    const f = this.floor
    if (Math.abs(this.y - BASE - f * FL) > 0.2) return null
    const d = (a: number, b: number) => Math.hypot(a - x, b - u)
    if (d(0.95, -6.7) < 0.85 && !(this.lift.floor === f && this.lift.door > 0.5)) return { text: this.lift.calls.has(f) ? 'Asansör geliyor' : '[E] Asansörü çağır', what: 'call', x: 0.92, u: -7 }
    if (d(-3.9, -5.35) < 1.15) return { text: f === KIN_FLOOR ? '[E] Babaannenle deden · kapıyı çal' : f === HOME_FLOOR ? '[E] Evine gir' : `[E] Daire ${f * 2 + 1} · kapıyı çal`, what: 'a', x: -4.2, u: -5.35 }
    if (d(-2.6, -6.72) < 1.05) return { text: `[E] Daire ${f * 2 + 2} · kapıyı çal`, what: 'b', x: -2.6, u: -7 }
    if (!f && d(-1.1, -3.2) < 0.8) return { text: '[E] Posta kutusuna bak', what: 'post', x: -1.45, u: -3.2 }
    return null
  }
  prompt() {
    return this.spot()?.text ?? ''
  }
  /** what the key does here: a movement of the hand towards `yaw`, then `then` */
  press(tell: (s: string) => void, enter: (who: 'home' | 'kin') => void): { yaw: number; then: () => void; hand: 'pat' | 'door' } | null {
    const s = this.spot()
    if (!s) return null
    const yaw = this.yaw(s.x - this.hero.x, s.u - this.hero.u),
      f = this.floor
    if (s.what === 'call') return { yaw, hand: 'pat', then: () => (this.snd.tick(), this.lift.call(f)) }
    if (s.what === 'post') return { yaw, hand: 'pat', then: () => tell(['Kutuda elektrik faturası var: ₺412 · ödenmiş', 'Apartman toplantısı cumartesi 20:00, sığınakta', 'Kutu boş · yalnızca bir pizza broşürü', 'Aidat makbuzu · teşekkürler, yönetim'][Math.floor(Math.random() * 4)]) }
    const who = s.what === 'a' ? (f === HOME_FLOOR ? 'home' : f === KIN_FLOOR ? 'kin' : null) : null
    const i = s.what === 'a' ? 0 : 1
    if (who) {
      this.floors[f].want[i] = 1
      setTimeout(() => (this.floors[f].want[i] = 0), 1600)
      return { yaw, hand: 'door', then: () => enter(who) }
    }
    return {
      yaw,
      hand: 'door',
      then: () => {
        this.floors[f].jig[i] = 0.5
        this.snd.rattle()
        tell(['Kapı kilitli · kimse açmadı', 'İçeriden ses geldi: “Kim o?”', 'Evde yoklar galiba'][Math.floor(Math.random() * 3)])
      },
    }
  }
  /** the buttons in the cabin */
  get hud(): { at: number; lit: number[]; dir: number } | null {
    return this.riding ? { at: this.lift.shows, lit: [...this.lift.calls], dir: this.lift.state === 'moving' ? this.lift.dir : 0 } : null
  }
  go(f: number) {
    this.snd.tick()
    this.lift.call(f)
  }

  // ---------- every picture ----------
  update(dt: number, hx: number, hz: number, move: number, foot: boolean, hour: number) {
    const [x, u] = this.toLocal(hx, hz)
    const d = Math.hypot(x, u)
    this.near = d < 70
    this.group.visible = d < 220
    if (!foot || d > 30) this.on = false
    this.hero = { x, u, y: this.y }
    this.inside = this.on && u < -0.15
    const open = Math.min(1, this.ang / 1.2)
    this.indoors += ((this.inside ? cl((-u + 0.3) / 2, 0, 1) : 0) - this.indoors) * Math.min(1, 3 * dt)
    for (const f of this.floors) f.g.visible = false
    this.cab.visible = false
    if (!this.near) return
    this.snd.space(this.indoors, open)
    this.neighbour(dt, hour)
    const m = this.mate
    const all: Who[] = []
    if (this.on) all.push(this.hero)
    if (m?.p.active) all.push(m)

    // the gate swings by itself when somebody comes, the door is pushed
    const gateWant = [foot ? { x, u } : null, m?.p.active ? m : null].some((w) => w && w.x > 1.6 && w.x < 5 && Math.abs(w.u - 4.3) < 1.9) ? 1.5 : 0
    this.gateA += (gateWant - this.gateA) * Math.min(1, 3.2 * dt)
    this.gate.rotation.y = this.gateA
    const at = all.find((w) => Math.abs(w.x) < 1.1 && Math.abs(w.u - 0.05) < (this.ang > 0.5 ? 1.25 : 0.85) && Math.abs(w.y - ENTRY) < 0.3)
    const pushes = !!at && (at !== this.hero || move > 0.3 || this.ang > 0.3)
    const was = this.latch
    this.latch = cl(this.latch + (pushes ? dt / 0.22 : -dt / 0.15), 0, 1)
    if (pushes && was < 0.5 && this.latch >= 0.5 && this.ang < 0.05) this.snd.latch()
    this.handle.rotation.z = -0.7 * this.latch * (this.ang < 0.6 ? 1 : 0)
    if (pushes && this.latch === 1) this.spin += (9 * (1.5 - this.ang) - 4 * this.spin) * dt
    else {
      // the closer: brisk at first, slow over the last hand's breadth
      const v = this.ang > 0.25 ? -0.55 : -0.2
      this.spin += (v - this.spin) * Math.min(1, 5 * dt)
    }
    const a0 = this.ang
    this.ang = cl(this.ang + this.spin * dt, 0, 1.5)
    if (a0 > 0 && this.ang === 0) {
      this.snd.latch()
      this.spin = 0
    } else if (a0 < 0.05 && this.ang >= 0.05 && this.spin > 0) this.snd.hinge(0.6)
    this.leaves[0].rotation.y = -this.ang
    this.leaves[1].rotation.y = this.ang * 0.96

    const L = this.lift
    const block = all.some((w) => Math.abs(w.x - 0.2) < 0.5 && w.u > -7.45 && w.u < -6.7 && Math.abs(w.y - BASE - L.y) < 0.5)
    L.update(dt, block)
    if (this.on && this.inCab(this.hero)) this.y = BASE + L.y
    if (m && this.inCab(m)) m.y = BASE + L.y
    const close = cl(1 - Math.abs(this.y - BASE - L.y) / 9, 0, 1) * (this.inside ? 1 : 0)
    this.snd.hum(L.v / 1.5, this.riding ? 1 : close * 0.35)
    this.cab.position.y = BASE + L.y
    const e = L.door * L.door * (3 - 2 * L.door)
    this.cabDoors.forEach((q, i) => (q.position.x = 0.2 + (i ? 1 : -1) * (0.225 + 0.43 * e)))

    // only the floors that can be seen are drawn
    const show = d < 26
    const f = this.floor
    this.cab.visible = show && (this.inside || open > 0.05) && (this.riding || (L.door > 0 && Math.abs(L.floor - f) < 2))
    this.floors.forEach((q, i) => {
      q.g.visible = show && Math.abs(i - f) < (this.riding && L.state === 'moving' ? 1 : 2) && (i === 0 || this.inside)
      // a lamp with a feeler: it goes out some time after the last one has passed
      if (all.some((w) => w.u < 0.3 && Math.abs(w.y - BASE - i * FL) < 1.9)) q.lit = 9
      q.lit -= dt
      q.lamp.intensity = q.g.visible && q.lit > 0 ? 7 * Math.min(1, q.lit) : 0
      q.landing.forEach((o, k) => (o.position.x = 0.2 + (k ? 1 : -1) * (0.225 + 0.43 * (L.floor === i ? e : 0))))
      q.flats.forEach((o, k) => {
        q.swing[k] += (q.want[k] - q.swing[k]) * Math.min(1, 6 * dt)
        q.jig[k] = Math.max(0, q.jig[k] - dt)
        o.rotation.y = (k ? 0 : Math.PI / 2) + q.swing[k] * 1.1 + (q.jig[k] > 0 ? 0.045 * Math.abs(Math.sin(q.jig[k] * 38)) : 0)
      })
    })
    this.write()
    if (show) this.tumble(dt, all, move)
  }

  /** what the displays and the buttons show */
  private write() {
    const L = this.lift
    const k = `${L.shows}|${L.state === 'moving' ? L.dir : 0}|${[...L.calls].join()}`
    if (k === this.shown) return
    this.shown = k
    const [c, t] = this.show
    c.fillStyle = '#120806'
    c.fillRect(0, 0, 128, 64)
    c.fillStyle = '#ff4a26'
    c.font = '700 52px Consolas, monospace'
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillText((L.state === 'moving' ? (L.dir > 0 ? '▲' : '▼') : '') + (L.shows || 'Z'), 64, 35)
    t.needsUpdate = true
    const [p, q] = this.panel
    p.fillStyle = '#9aa0a5'
    p.fillRect(0, 0, 128, 384)
    p.textAlign = 'center'
    p.textBaseline = 'middle'
    for (let i = 0; i < N; i++) {
      const x = i % 2 ? 92 : 36,
        y = 340 - Math.floor(i / 2) * 80,
        on = L.calls.has(i)
      p.fillStyle = on ? '#ffb02e' : '#e9ecee'
      p.beginPath()
      p.arc(x, y, 23, 0, 7)
      p.fill()
      p.lineWidth = 4
      p.strokeStyle = on ? '#fff3c4' : '#5f666c'
      p.stroke()
      p.fillStyle = '#22262a'
      p.font = '700 26px Arial'
      p.fillText(i ? String(i) : 'Z', x, y + 2)
    }
    q.needsUpdate = true
  }

  // ---------- the neighbour ----------
  private neighbour(dt: number, hour: number) {
    if (!this.mate) {
      const p = this.peds.person({ x: 0, z: 0, yaw: 0, name: 'Nurhan teyze', role: 'Komşu', shopId: -1, shirt: '#7b4a5e', coat: true, female: true, scarf: true, skin: 2, hair: 1, old: true, y: 0 })
      p.active = false
      this.peds.npcList.push(p)
      this.mate = { p, x: 0, u: 0, y: 0, plan: [], rest: 6, f: 2 }
    }
    const m = this.mate
    const L = this.lift
    if (!m.plan.length) {
      m.p.active = false
      m.rest -= dt
      if (m.rest > 0 || hour < 7 || hour > 22) return
      const out = m.y === 0 && m.u < 1
      const at = () => L.floor === m.f && L.door > 0.9
      if (out) {
        // down with the lift and out into the street
        m.f = 2 + Math.floor(Math.random() * 2) * 2
        Object.assign(m, { x: -2.6, u: -6.7, y: BASE + m.f * FL })
        this.floors[m.f].want[1] = 1
        m.plan = [
          { x: -2.6, u: -6.1, go: () => (this.floors[m.f].want[1] = 0) },
          { x: 0.5, u: -6.3, go: () => L.call(m.f) },
          { x: 0.2, u: -6.2, wait: at },
          { x: 0.45, u: -7.95, go: () => L.call(0), wait: () => L.floor === 0 && L.door > 0.9 },
          { x: 0.2, u: -7.4 },
          { x: 0.2, u: -6.2 },
          { x: 0, u: -3.6 },
          { x: 0, u: -0.55, wait: () => this.ang > 1 },
          { x: 0, u: 1.1 },
          { x: 3.2, u: 1.2 },
          { x: 3.4, u: 3.0, wait: () => this.gateA > 1 },
          { x: 3.4, u: 5.6, go: () => (m.rest = 35 + Math.random() * 40) },
        ]
        m.y = BASE + m.f * FL
      } else {
        // home again on foot
        m.f = 2
        m.plan = [{ x: 3.4, u: 5.5, wait: () => this.gateA > 1 }, { x: 3.4, u: 1.2 }, { x: 1.2, u: 1.1 }, { x: 0, u: 0.9, wait: () => this.ang > 1 }, { x: 0, u: -3.9 }]
        Object.assign(m, { x: 3.4, u: 5.6, y: 0 })
        for (let i = 0; i < m.f; i++) m.plan.push({ x: 2.3, u: -4.5 }, { x: 2.3, u: -7.8 }, { x: 3.6, u: -7.8 }, { x: 3.6, u: -4.5 })
        m.plan.push({ x: -2.6, u: -5.9, go: () => (this.floors[m.f].want[1] = 1) }, { x: -2.6, u: -6.7, go: () => ((this.floors[m.f].want[1] = 0), (m.y = 0), (m.u = 0), (m.rest = 25 + Math.random() * 40)) })
      }
      m.p.active = true
    }
    const n = m.plan[0]
    const dx = n.x - m.x,
      du = n.u - m.u,
      d = Math.hypot(dx, du)
    let v = 0
    // nobody walks through the player
    const way = this.on && Math.abs(this.y - m.y) < 1 && Math.hypot(this.hero.x - m.x, this.hero.u - m.u) < 0.75 && (this.hero.x - m.x) * dx + (this.hero.u - m.u) * du > 0
    if (d > 0.06 && !way && !(m.p.talk && m.p.talk > 0)) {
      v = 1.05
      const s = Math.min(d, v * dt)
      m.x += (dx / d) * s
      m.u += (du / d) * s
      const want = this.yaw(dx, du)
      m.p.yaw += Math.atan2(Math.sin(want - m.p.yaw), Math.cos(want - m.p.yaw)) * Math.min(1, 7 * dt)
    } else if (d <= 0.06) {
      if (n.go) {
        n.go()
        n.go = undefined
      }
      if (!n.wait || n.wait()) m.plan.shift()
    }
    if (!m.plan.length) return
    const h = this.find(m.x, m.u, m.y, 0.3, 0.7)
    if (h) m.y = h.h
    else if (m.x > 3.2) m.y = 0
    const [wx, wz] = this.toWorld(m.x, m.u)
    m.p.x = wx
    m.p.z = wz
    m.p.y = this.by + m.y
    m.p.move = v
  }

  // ---------- things that fall over ----------
  private tumble(dt: number, all: Who[], move: number) {
    let moved = false
    for (const p of this.props) {
      for (const w of all) {
        const dx = p.x - w.x,
          du = p.u - w.u,
          d = Math.hypot(dx, du),
          reach = p.r + 0.24
        if (d > reach || Math.abs(p.y - w.y) > 0.5 || d < 1e-3) continue
        const v = w === this.hero ? move : 1
        if (v < 0.2) continue
        const k = p.ball ? 1.5 : 0.75
        p.vx += ((dx / d) * v * k - p.vx) * 0.6
        p.vu += ((du / d) * v * k - p.vu) * 0.6
        if (v > 1.6 && !p.ball && p.tip === 0) {
          p.tip = 0.01
          p.dir = Math.atan2(dx, du)
          this.snd.thud(0.5)
        } else if (p.ball) this.snd.thud(0.25)
      }
      const v = Math.hypot(p.vx, p.vu)
      if (v < 0.02 && p.vy === 0 && (p.tip === 0 || p.tip === 1)) continue
      moved = true
      const at = (x: number, u: number) => this.find(x, u, p.y, 0.14, 0.7)
      const nx = p.x + p.vx * dt,
        nu = p.u + p.vu * dt
      if (at(nx, p.u)) p.x = nx
      else p.vx *= -0.45
      if (at(p.x, nu)) p.u = nu
      else p.vu *= -0.45
      const g = at(p.x, p.u)
      if (g) {
        // a ball runs down the stairs
        if (p.ball) {
          const e = 0.05,
            hx = at(p.x + e, p.u),
            hu = at(p.x, p.u + e)
          if (hx && Math.abs(hx.h - g.h) < 0.06) p.vx -= ((hx.h - g.h) / e) * 4 * dt
          if (hu && Math.abs(hu.h - g.h) < 0.06) p.vu -= ((hu.h - g.h) / e) * 4 * dt
        }
        p.y = g.h
      }
      const slow = Math.exp(-(p.ball ? 0.55 : p.tip ? 2.2 : 6) * dt)
      p.vx *= slow
      p.vu *= slow
      if (p.tip > 0 && p.tip < 1) {
        p.tip = Math.min(1, p.tip + dt * (1 + p.tip * 5))
        if (p.tip === 1) this.snd.thud(1)
      }
      p.roll += (v * dt) / p.r
      this.put(p)
      if (v < 0.05 && (p.tip === 0 || p.tip === 1)) p.vx = p.vu = 0
    }
    if (moved) this.dirty = 1.5
    else if (this.dirty > 0 && (this.dirty -= dt) <= 0) this.store()
  }
  private dirty = 0
  private put(p: Prop) {
    const e = p.tip * p.tip
    p.m.position.set(p.x, p.y + (p.ball ? p.r : e * p.r), p.u + this.F)
    if (p.ball) {
      if (Math.hypot(p.vx, p.vu) > 0.03) {
        const ax = new THREE.Vector3(p.vu, 0, -p.vx).normalize()
        p.m.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(ax, p.roll))
      }
      p.roll = 0
    } else p.m.quaternion.setFromEuler(new THREE.Euler((e * Math.PI) / 2, p.dir, 0, 'YXZ')).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), p.tip ? p.roll : 0))
  }
  private store() {
    try {
      localStorage.setItem(SAVE, JSON.stringify(this.props.map((p) => [p.id, +p.x.toFixed(2), +p.u.toFixed(2), +p.y.toFixed(2), p.tip, +p.dir.toFixed(2)])))
    } catch {
      /* nothing is kept then */
    }
  }
  /** what was knocked over yesterday still lies there */
  private load() {
    try {
      for (const [id, x, u, y, tip, dir] of JSON.parse(localStorage.getItem(SAVE) || '[]')) {
        const p = this.props.find((q) => q.id === id)
        if (p && [x, u, y, tip, dir].every(Number.isFinite)) Object.assign(p, { x, u, y, tip: tip ? 1 : 0, dir })
      }
    } catch {
      /* as new */
    }
    for (const p of this.props) this.put(p)
  }

  // ---------- building it ----------
  private build() {
    const F = this.F
    const paintLow = plain('#8fa08c', 0.35),
      paintUp = plain('#ece7da', 0.9),
      line = plain('#5d6a5b', 0.5),
      marble = surface('paving', '#d5d0c4', 0.35),
      stone = plain('#b9b3a6', 0.35),
      iron = plain('#23282c', 0.45, 0.5),
      steel = plain('#a9b0b5', 0.28, 0.8),
      wood = plain('#6b4023', 0.45),
      oak = plain('#8a5a34', 0.5),
      brass = plain('#c9a24a', 0.3, 0.8),
      red = plain('#b3261e', 0.4),
      white = plain('#f0eee8', 0.6),
      dark = plain('#15171a', 0.9)
    const lampOn = new THREE.MeshBasicMaterial({ color: '#fff1d2' })
    const b = (c: Collector, m: THREE.Material, x0: number, x1: number, y0: number, y1: number, u0: number, u1: number) => block(c, m, x0, x1, y0, y1, u0 + F, u1 + F)
    const wall = (c: Collector, x0: number, x1: number, u0: number, u1: number, y0 = 0, y1 = 2.8, low = 1.3) => {
      const e = 0.004
      b(c, paintLow, x0, x1, y0, Math.min(low, y1), u0, u1)
      b(c, line, x0 - e, x1 + e, low, low + 0.04, u0 - e, u1 + e)
      b(c, paintUp, x0, x1, low + 0.04, y1, u0, u1)
      b(c, stone, x0 - 0.012, x1 + 0.012, y0, y0 + 0.1, u0 - 0.012, u1 + 0.012)
    }
    const label = (w: number, h: number, draw: (c: CanvasRenderingContext2D) => void, W = 256, H = 128) => {
      const [c, t] = canvas(W, H)
      draw(c)
      return [new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: t, roughness: 0.6 })] as const
    }
    const DW = 0.96,
      DH = 2.08
    const show = new THREE.MeshBasicMaterial({ map: this.show[1], toneMapped: false })

    for (let f = 0; f < N; f++) {
      const g = new THREE.Group()
      g.position.y = BASE + f * FL
      const c = new Collector()
      // slab: hall and the place in front of the stairs
      b(c, marble, -4.25, 1.55, -0.2, 0, -7.05, -3.65)
      b(c, marble, 1.55, 4.25, -0.2, 0, -4.9, -3.65)
      wall(c, -4.3, -4.2, -7.05, -5.35 - DW / 2)
      wall(c, -4.3, -4.2, -5.35 + DW / 2, -3.65)
      b(c, paintUp, -4.3, -4.2, DH, 2.8, -5.35 - DW / 2, -5.35 + DW / 2)
      wall(c, -4.3, -2.6 - DW / 2, -7.1, -7)
      wall(c, -2.6 + DW / 2, -0.25, -7.1, -7)
      b(c, paintUp, -2.6 - DW / 2, -2.6 + DW / 2, DH, 2.8, -7.1, -7)
      wall(c, 0.65, 1.65, -7.1, -7)
      b(c, paintUp, -0.25, 0.65, 2.1, 2.8, -7.1, -7)
      wall(c, -4.3, -1.45, -3.7, -3.6)
      wall(c, 1.45, 4.3, -3.7, -3.6)
      // the steps of the stairwell are walls of their own
      wall(c, 1.55, 1.65, -8.6, -4.9, 0, 3)
      wall(c, 4.2, 4.3, -8.7, -3.65, 0, 3)
      wall(c, 1.55, 4.3, -8.7, -8.6, 0, 3)
      if (f) {
        b(c, marble, -1.5, 1.5, -0.2, 0, -3.65, 0)
        c.add(new THREE.CylinderGeometry(1.46, 1.46, 0.2, 18, 1, false, -Math.PI / 2, Math.PI), marble, new THREE.Matrix4().makeTranslation(0, -0.1, F))
        for (const s of [-1, 1]) wall(c, s < 0 ? -1.52 : 1.45, s < 0 ? -1.45 : 1.52, -3.65, 0.02)
        // rail before the glass
        for (let i = 0; i <= 12; i++) {
          const a = -Math.PI / 2 + (i / 12) * Math.PI
          c.cyl(0.012, 0.012, 0.95, Math.sin(a) * 1.34, 0, F + Math.cos(a) * 1.34, iron, 6)
        }
        c.add(new THREE.TorusGeometry(1.34, 0.025, 6, 20, Math.PI).rotateX(Math.PI / 2), wood, new THREE.Matrix4().makeTranslation(0, 0.96, F))
        // somebody's plants in the light
        for (const s of [-1, 1]) {
          c.cyl(0.16, 0.12, 0.28, s * 1.08, 0, F - 0.25, plain('#a9532f', 0.8), 14)
          for (let i = 0; i < 9; i++) c.add(new THREE.SphereGeometry(0.1, 6, 5).scale(0.5, 2.4, 0.14), plain(i % 2 ? '#3f7a3a' : '#57924a', 0.7), c.place(s * 1.08 + Math.cos(i * 2.4) * 0.11, 0.5 + (i % 3) * 0.08, F - 0.25 + Math.sin(i * 2.4) * 0.11, i * 2.4, 0.5))
        }
      }
      // stairs: two flights of nine, landing between them
      const step = (x0: number, x1: number, i: number, up: boolean) => {
        const d = 2.5 / 9
        const u1 = up ? -4.9 - i * d : -7.4 + (i + 1) * d
        const y = (up ? 0 : 1.5) + ((i + 1) * 1.5) / 9
        b(c, marble, x0, x1, y - 0.2, y - 0.03, u1 - d, u1)
        b(c, stone, x0 - 0.01, x1 + 0.01, y - 0.03, y, u1 - d - (up ? 0 : 0.03), u1 + (up ? 0.03 : 0))
      }
      if (f < N - 1) {
        for (let i = 0; i < 9; i++) {
          step(1.65, 2.88, i, true)
          step(3.02, 4.2, i, false)
        }
        b(c, marble, 1.65, 4.2, 1.3, 1.5, -8.6, -7.4)
        // rail in the eye of the stairs
        const slope = Math.atan2(1.5, 2.5)
        for (const [x, y0, s] of [[2.88, 0, -1], [3.02, 1.5, 1]] as const) {
          for (let i = 0; i <= 9; i++) c.cyl(0.011, 0.011, 0.9, x, y0 + (i * 1.5) / 9 + 0.02, F + (s < 0 ? -4.9 - (i * 2.5) / 9 : -7.4 + (i * 2.5) / 9), iron, 6)
          c.add(new THREE.BoxGeometry(0.06, 0.045, Math.hypot(1.5, 2.5) + 0.1), wood, c.place(x, y0 + 0.75 + 0.92, F - 6.15, 0, s < 0 ? slope : -slope))
        }
      } else b(c, iron, 1.65, 3.0, 0, 0.95, -4.95, -4.9)
      if (!f) b(c, paintLow, 3.0, 4.2, 0, 2.4, -4.96, -4.9)
      // frames, mats, shoes, bells, numbers, meters
      for (const [x, u, ry, n] of [[-4.2, -5.35, Math.PI / 2, 1], [-2.6, -7, 0, 2]] as const) {
        const at = new THREE.Matrix4().makeRotationY(ry).setPosition(x, 0, u + F)
        const q = (m: THREE.Material, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) => block(c, m, x0, x1, y0, y1, z0, z1, at)
        q(oak, -DW / 2 - 0.08, -DW / 2, 0, DH + 0.08, -0.05, 0.04)
        q(oak, DW / 2, DW / 2 + 0.08, 0, DH + 0.08, -0.05, 0.04)
        q(oak, -DW / 2, DW / 2, DH, DH + 0.08, -0.05, 0.04)
        q(plain(['#7a5a3a', '#4c5a52', '#8a3f35', '#54483c'][(f + n) % 4], 1), -0.36, 0.36, 0, 0.018, 0.1, 0.55)
        // behind the open door there is a lit hallway
        q(plain('#e3c99a', 0.95), -DW / 2, DW / 2, 0, DH, -0.9, -0.85)
        for (const s of [-1, 1]) q(plain('#cdb184', 0.95), s * (DW / 2) - 0.01, s * (DW / 2) + 0.01, 0, DH, -0.85, -0.05)
        for (let i = 0; i < 2 + ((f + n) % 2); i++) for (const s of [0, 0.11]) q(plain(['#1d1c1c', '#6a3c20', '#39424d', '#7a2d3a'][(f + i + n) % 4], 0.6), 0.44 + i * 0.28 + s, 0.44 + i * 0.28 + s + 0.085, 0, 0.075, 0.08, 0.34)
        q(white, DW / 2 + 0.15, DW / 2 + 0.22, 1.22, 1.32, 0, 0.025)
        const [pg, pm] = label(0.13, 0.09, (k) => {
          k.fillStyle = '#1c3557'
          k.fillRect(0, 0, 256, 128)
          k.fillStyle = '#fff'
          k.font = '700 100px Arial'
          k.textAlign = 'center'
          k.fillText(String(f * 2 + n), 128, 100)
        })
        c.add(pg, pm, at.clone().multiply(new THREE.Matrix4().makeTranslation(0, DH + 0.18, 0.012)))
      }
      // lift: frame, button, display, number of the floor
      for (const s of [-1, 1]) b(c, steel, 0.2 + s * 0.49 - 0.04, 0.2 + s * 0.49 + 0.04, 0, 2.18, -7.02, -6.97)
      b(c, steel, -0.33, 0.73, 2.1, 2.18, -7.02, -6.97)
      b(c, steel, 0.86, 0.98, 1.0, 1.3, -7, -6.985)
      c.add(new THREE.CylinderGeometry(0.022, 0.022, 0.014, 16).rotateX(Math.PI / 2), lampOn, new THREE.Matrix4().makeTranslation(0.92, 1.12, F - 6.98))
      c.add(new THREE.PlaneGeometry(0.24, 0.12), show, new THREE.Matrix4().makeTranslation(0.2, 2.34, F - 6.99))
      const [ng, nm] = label(0.5, 0.5, (k) => {
        k.fillStyle = '#ece7da'
        k.fillRect(0, 0, 128, 128)
        k.fillStyle = '#8b2f2a'
        k.font = '700 92px Georgia'
        k.textAlign = 'center'
        k.fillText(f ? String(f) : 'Z', 64, 96)
      }, 128, 128)
      c.add(ng, nm, new THREE.Matrix4().makeTranslation(1.28, 1.95, F - 6.99))
      // fire cabinet and the board of the meters
      b(c, red, -4.2, -4.03, 0.85, 1.55, -4.6, -4.0)
      b(c, white, -4.035, -4.025, 1.05, 1.35, -4.45, -4.15)
      b(c, plain('#9da3a6', 0.5, 0.3), 2.6, 3.9, 0.9, 1.9, -3.74, -3.7)
      const [mg, mm] = label(1.2, 0.9, (k) => {
        k.fillStyle = '#8d9498'
        k.fillRect(0, 0, 256, 192)
        for (let i = 0; i < 4; i++) {
          const x = 14 + (i % 2) * 122,
            y = 10 + Math.floor(i / 2) * 92
          k.fillStyle = '#e8e9e4'
          k.fillRect(x, y, 106, 80)
          k.fillStyle = '#22282b'
          k.fillRect(x + 12, y + 12, 82, 24)
          k.fillStyle = '#9ef0a0'
          k.font = '20px monospace'
          k.fillText(String(10423 + f * 731 + i * 977).padStart(6, '0'), x + 18, y + 31)
          k.fillStyle = '#c33'
          k.fillRect(x + 16, y + 52, 70, 5)
        }
      }, 256, 192)
      c.add(mg, mm, new THREE.Matrix4().makeRotationY(Math.PI).setPosition(3.25, 1.4, F - 3.745))
      // ceiling: smooth white, under the slab of the next floor
      for (const [x0, x1, u0, u1] of [[-4.2, 1.55, -7, -3.7], [1.55, 4.2, -4.9, -3.7], [-1.45, 1.45, -3.7, 0]]) b(c, white, x0, x1, 2.78, 2.795, u0, u1)
      // ceiling lamps
      for (const [x, u] of [[-1.3, -5.3], [0, -1.6]]) c.add(new THREE.SphereGeometry(0.16, 14, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), lampOn, new THREE.Matrix4().makeTranslation(x, 2.78, F + u))
      if (!f) this.ground(c, b, { marble, stone, paintUp, steel, wood, dark, brass, white, iron }, wall, label)
      if (f === N - 1) b(c, paintUp, -4.3, 4.3, 2.8, 2.95, -8.7, 0)
      // ceiling of the front part below the next floor is the slab above
      c.build(g, false)
      const landing: THREE.Object3D[] = [],
        flats: THREE.Object3D[] = []
      for (let i = 0; i < 2; i++) {
        const d = new THREE.Mesh(new THREE.BoxGeometry(0.46, 2.1, 0.03), steel)
        d.position.set(0, 1.05, F - 7.03)
        landing.push(d)
        g.add(d)
        const k = new Collector()
        const at = new THREE.Matrix4()
        const q = (m: THREE.Material, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) => block(k, m, x0, x1, y0, y1, z0, z1, at)
        q([wood, oak][(f + i) % 2], 0, DW, 0.01, DH, -0.045, 0)
        for (const [y0, y1] of [[0.2, 0.85], [1.05, 1.85]]) q([oak, wood][(f + i) % 2], 0.14, DW - 0.14, y0, y1, 0, 0.012)
        q(brass, DW - 0.12, DW - 0.07, 0.95, 1.12, 0, 0.02)
        q(brass, DW - 0.2, DW - 0.08, 1.02, 1.045, 0.03, 0.05)
        k.sphere(0.014, DW / 2, 1.5, 0.014, brass)
        const o = new THREE.Group()
        k.build(o, false)
        // hinges on the left as seen from the corridor; opens into the flat
        if (i) o.position.set(-2.6 - DW / 2, 0, F - 7)
        else o.position.set(-4.2, 0, F - 5.35 + DW / 2)
        flats.push(o)
        g.add(o)
      }
      const lamp = new Lamp('#ffe3b3', 0, 11, 1.5)
      lamp.position.set(-1.0, 2.5, F - 5)
      g.add(lamp)
      this.floors.push({ g, lamp, landing, flats, lit: 0, swing: [0, 0], want: [0, 0], jig: [0, 0] })
      this.group.add(g)
    }

    // cabin
    {
      const c = new Collector()
      const side = plain('#b8bdc0', 0.25, 0.7),
        floorM = plain('#3b3f43', 0.7)
      b(c, floorM, -0.57, 0.97, -0.08, 0, -8.52, -7.06)
      b(c, side, -0.6, -0.55, 0, 2.3, -8.5, -7.06)
      b(c, side, 0.95, 1.0, 0, 2.3, -8.5, -7.06)
      b(c, side, -0.6, 1.0, 0, 2.3, -8.55, -8.5)
      for (const [x0, x1] of [[-0.6, -0.25], [0.65, 1.0]]) b(c, side, x0, x1, 0, 2.3, -7.13, -7.09)
      b(c, side, -0.25, 0.65, 2.1, 2.3, -7.13, -7.09)
      b(c, white, -0.6, 1.0, 2.3, 2.34, -8.5, -7.06)
      for (const x of [-0.2, 0.6]) for (const u of [-8.15, -7.5]) c.add(new THREE.CylinderGeometry(0.06, 0.06, 0.01, 16), lampOn, new THREE.Matrix4().makeTranslation(x, 2.295, F + u))
      // mirror-like back, hand rail
      b(c, plain('#dfe6ea', 0.05, 0.95), -0.45, 0.85, 1.0, 2.05, -8.5, -8.492)
      c.cyl(0.018, 0.018, 1.3, -0.45, 0.9, F - 8.44, steel, 10, false, 0, -Math.PI / 2)
      c.add(new THREE.PlaneGeometry(0.24, 0.72), new THREE.MeshStandardMaterial({ map: this.panel[1], roughness: 0.4, emissiveMap: this.panel[1], emissive: '#ffffff', emissiveIntensity: 0.25 }), new THREE.Matrix4().makeRotationY(-Math.PI / 2).setPosition(0.944, 1.25, F - 7.55))
      c.add(new THREE.PlaneGeometry(0.26, 0.13), show, new THREE.Matrix4().makeRotationY(Math.PI).setPosition(0.2, 2.2, F - 7.14))
      const [wg, wm] = label(0.26, 0.13, (k) => {
        k.fillStyle = '#f4f1e6'
        k.fillRect(0, 0, 256, 128)
        k.fillStyle = '#23282c'
        k.font = '700 34px Arial'
        k.fillText('4 KİŞİ · 320 KG', 8, 52)
        k.font = '24px Arial'
        k.fillText('Kapıya yaslanmayın', 14, 96)
      })
      c.add(wg, wm, new THREE.Matrix4().makeRotationY(-Math.PI / 2).setPosition(0.944, 1.8, F - 7.55))
      c.build(this.cab, false)
      for (let i = 0; i < 2; i++) {
        const d = new THREE.Mesh(new THREE.BoxGeometry(0.46, 2.1, 0.03), side)
        d.position.set(0, 1.05, F - 7.075)
        this.cabDoors.push(d)
        this.cab.add(d)
      }
      const l = new Lamp('#fff3dd', 3.2, 4, 1.4)
      l.position.set(0.2, 2.1, F - 7.8)
      this.cab.add(l)
      this.group.add(this.cab)
    }

    // front door of two leaves, and the gate in the fence
    const glass = new THREE.MeshStandardMaterial({ color: '#b9cbd6', roughness: 0.06, metalness: 0.3, transparent: true, opacity: 0.3, side: THREE.DoubleSide, depthWrite: false })
    for (const s of [1, -1]) {
      const c = new Collector()
      const q = (m: THREE.Material, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) => block(c, m, Math.min(-s * x0, -s * x1), Math.max(-s * x0, -s * x1), y0, y1, z0, z1)
      for (const [x0, x1, y0, y1] of [[0, 0.08, 0, 2.06], [0.87, 0.95, 0, 2.06], [0, 0.95, 1.96, 2.06], [0, 0.95, 0, 0.5], [0, 0.95, 1.18, 1.24]]) q(iron, x0, x1, y0, y1, -0.06, 0)
      q(plain('#37434c', 0.2, 0.5), 0.12, 0.83, 0.07, 0.43, 0, 0.012)
      for (let i = 1; i < 6; i++) q(iron, 0.08 + i * 0.132 - 0.008, 0.08 + i * 0.132 + 0.008, 0.5, 1.96, -0.01, 0.012)
      c.add(new THREE.PlaneGeometry(0.79, 1.46), glass, new THREE.Matrix4().makeTranslation(-s * 0.475, 1.23, -0.03))
      const o = new THREE.Group()
      c.build(o, false)
      o.position.set(s * 0.95, ENTRY, F + 0.0)
      if (s > 0) {
        const h = new Collector()
        for (const z of [0.045, -0.105]) block(h, steel, -0.02, 0.13, -0.012, 0.012, z, z + 0.02)
        h.cyl(0.014, 0.014, 0.17, 0, 0, -0.1, steel, 8, false, Math.PI / 2)
        h.build(this.handle as THREE.Group, false)
        this.handle.position.set(-0.91, 1.03, 0)
        o.add(this.handle)
      }
      this.leaves.push(o)
      this.group.add(o)
    }
    {
      const c = new Collector()
      for (let x = 0.08; x < 1.75; x += 0.14) block(c, iron, x - 0.012, x + 0.012, 0.12, 1.95 + 0.3 * Math.sin((x / 1.8) * Math.PI), -0.012, 0.012)
      for (const y of [0.16, 1.1, 1.9]) block(c, iron, 0, 1.8, y, y + 0.04, -0.02, 0.02)
      c.build(this.gate as THREE.Group, true)
      this.gate.position.set(2.5, 0, F + 4.3)
      this.group.add(this.gate)
    }

    // loose things
    const thing = (id: string, x: number, u: number, y: number, r: number, tall: number, ball: boolean, make: (c: Collector) => void) => {
      const c = new Collector()
      make(c)
      const m = new THREE.Group()
      c.build(m, false)
      this.group.add(m)
      this.props.push({ id, m, x, u, y, vx: 0, vu: 0, vy: 0, r, tall, tip: 0, dir: 0, roll: 0, ball })
    }
    const pot = (c: Collector) => {
      c.cyl(0.15, 0.11, 0.26, 0, 0, 0, plain('#a9532f', 0.8), 16)
      c.cyl(0.135, 0.135, 0.01, 0, 0.245, 0, plain('#3a2a1d', 1), 14)
      for (let i = 0; i < 11; i++) c.add(new THREE.SphereGeometry(0.1, 6, 5).scale(0.5, 1.9, 0.14), plain(i % 2 ? '#3f7a3a' : '#5f9a4c', 0.7), c.place(Math.cos(i * 2.4) * 0.1, 0.42 + (i % 3) * 0.06, Math.sin(i * 2.4) * 0.1, i * 2.4, 0.6))
    }
    thing('saksi1', -1.2, 1.55, ENTRY, 0.16, 0.6, false, pot)
    thing('saksi2', 1.02, -3.75, BASE, 0.16, 0.6, false, pot)
    thing('kova', -3.7, -6.5, BASE, 0.15, 0.32, false, (c) => {
      c.cyl(0.16, 0.12, 0.3, 0, 0, 0, plain('#2f6fb5', 0.5), 18, true)
      c.cyl(0.12, 0.12, 0.012, 0, 0, 0, plain('#285f9c', 0.5), 18)
      c.cyl(0.012, 0.012, 1.15, 0.03, 0.02, 0, wood, 8, false, 0, -0.12)
    })
    thing('cop', 1.05, -6.35, BASE, 0.15, 0.4, false, (c) => {
      c.cyl(0.16, 0.14, 0.42, 0, 0, 0, steel, 20)
      c.cyl(0.11, 0.11, 0.012, 0, 0.42, 0, dark, 18)
    })
    thing('top', -2.2, -4.5, BASE, 0.11, 0.22, true, (c) => {
      c.add(new THREE.SphereGeometry(0.11, 20, 14), white, new THREE.Matrix4())
      const d = new THREE.IcosahedronGeometry(0.1105, 0).attributes.position
      for (let i = 0; i < d.count; i += 3) {
        const p = new THREE.Vector3().fromBufferAttribute(d, i)
        c.add(new THREE.CircleGeometry(0.034, 5), plain('#16181a', 0.5), new THREE.Matrix4().lookAt(p, new THREE.Vector3(), new THREE.Vector3(0.1, 1, 0)).setPosition(p.multiplyScalar(0.999)))
      }
    })
  }

  /** what only the ground floor has: the way in, letter boxes, notices */
  private ground(
    c: Collector,
    b: (c: Collector, m: THREE.Material, x0: number, x1: number, y0: number, y1: number, u0: number, u1: number) => void,
    m: Record<'marble' | 'stone' | 'paintUp' | 'steel' | 'wood' | 'dark' | 'brass' | 'white' | 'iron', THREE.Material>,
    wall: (c: Collector, x0: number, x1: number, u0: number, u1: number, y0?: number, y1?: number, low?: number) => void,
    label: (w: number, h: number, draw: (c: CanvasRenderingContext2D) => void, W?: number, H?: number) => readonly [THREE.PlaneGeometry, THREE.Material],
  ) {
    const F = this.F,
      L = ENTRY - BASE
    b(c, m.marble, -1.5, 1.5, L - 0.1, L, -1.3, 0.02)
    b(c, m.marble, -1.5, 1.5, -0.2, 0, -3.65, -2.5)
    for (let i = 0; i < 4; i++) {
      b(c, m.marble, -1.5, 1.5, L - 0.1, L + (i + 1) * 0.155 - 0.03, -1.6 - i * 0.3, -1.3 - i * 0.3)
      b(c, m.stone, -1.5, 1.5, L + (i + 1) * 0.155 - 0.03, L + (i + 1) * 0.155, -1.6 - i * 0.3, -1.27 - i * 0.3)
    }
    for (const s of [-1, 1]) wall(c, s < 0 ? -1.52 : 1.45, s < 0 ? -1.45 : 1.52, -3.65, 0.0, L, 2.8, 1.0)
    // letter boxes, one for each flat
    b(c, m.steel, -1.45, -1.3, 0.75, 1.75, -3.55, -2.85)
    const [bg, bm] = label(0.7, 1.0, (k) => {
      k.fillStyle = '#8d959b'
      k.fillRect(0, 0, 256, 384)
      for (let i = 0; i < 16; i++) {
        const x = 6 + (i % 2) * 125,
          y = 6 + Math.floor(i / 2) * 47
        k.fillStyle = '#c9ced2'
        k.fillRect(x, y, 119, 41)
        k.fillStyle = '#2a2f33'
        k.fillRect(x + 26, y + 7, 66, 6)
        k.font = '700 17px Arial'
        k.fillText('D.' + (i + 1), x + 8, y + 33)
        k.beginPath()
        k.arc(x + 106, y + 27, 5, 0, 7)
        k.fill()
        if (i % 5 === 2) {
          k.fillStyle = '#fff'
          k.fillRect(x + 34, y + 2, 46, 10)
        }
      }
    }, 256, 384)
    c.add(bg, bm, new THREE.Matrix4().makeRotationY(Math.PI / 2).setPosition(-1.297, 1.25, F - 3.2))
    const [ng, nm] = label(0.8, 0.6, (k) => {
      k.fillStyle = '#8a5f38'
      k.fillRect(0, 0, 256, 192)
      const note = (x: number, y: number, w: number, h: number, col: string, lines: string[]) => {
        k.fillStyle = col
        k.fillRect(x, y, w, h)
        k.fillStyle = '#26221d'
        lines.forEach((s, i) => {
          k.font = (i ? '' : '700 ') + '12px Arial'
          k.fillText(s, x + 6, y + 18 + i * 16)
        })
      }
      note(12, 14, 112, 92, '#fbf7ea', ['DUYURU', 'Aidat her ayın', "5'ine kadar", 'ödenir.', 'Yönetim'])
      note(134, 20, 108, 66, '#fff2a8', ['Toplantı', 'Cumartesi 20:00', 'Sığınak'])
      note(40, 118, 180, 58, '#dff0f8', ['Ayakkabıları koridorda', 'bırakmayalım lütfen :)'])
    }, 256, 192)
    c.add(ng, nm, new THREE.Matrix4().makeRotationY(-Math.PI / 2).setPosition(1.445, 1.45, F - 3.1))
    b(c, m.dark, -0.6, 0.6, L, L + 0.015, -1.1, -0.35)
  }
}
