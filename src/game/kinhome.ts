import * as THREE from 'three'
import { Glow, Lamp } from '../graphics/lightPool'
import { HOMETALK, type Kin } from './brain'
import { Collector, plain } from './landmarkmodels'
import type { Ped } from './pedestrians'

/** The flat of Suna babaanne and Mehmet dede on the first floor of Kaya Apartmanı. Like the other rooms it lies far outside the city. */
export const KINROOM = { x: 7200, z: 7000, hw: 4.6, hd: 3.4, h: 2.75 }

/** heavy furniture: x, z, width, depth */
export const KIN_SOLID: [number, number, number, number][] = [
  [-2.6, -3.1, 4, 0.66],
  [-2.95, 0.35, 1.25, 1.25],
  [1.1, 0.5, 0.95, 0.95],
  [2.5, 0.5, 0.95, 0.95],
  [1.8, -3.12, 1.9, 0.5],
  [4.15, -1.1, 0.85, 2.1],
  [4.05, -2.85, 0.75, 0.75],
  [1.7, 3.18, 1.5, 0.44],
  [1.8, 0.45, 0.45, 0.45],
]

type Spot = 'camA' | 'camB' | 'ocak' | 'masa' | 'orta' | 'on' | 'p1' | 'p2' | 'kapi' | 'kol1' | 'kol2'
const AT: Record<Spot, [number, number, number]> = {
  // x, z, looks to
  camA: [-1.95, 2.72, 0],
  camB: [-1.05, 2.72, 0],
  ocak: [-2.5, -2.45, Math.PI],
  masa: [-1.85, 0.2, -Math.PI / 2],
  orta: [-0.7, -0.8, Math.PI],
  on: [-0.7, 1.8, 0],
  p1: [1.1, -0.5, Math.PI],
  p2: [2.5, -0.5, Math.PI],
  kapi: [2.7, 1.75, Math.PI / 2],
  kol1: [1.1, 0.42, Math.PI],
  kol2: [2.5, 0.42, Math.PI],
}
const NEXT: Record<Spot, Spot[]> = {
  camA: ['on'],
  camB: ['on'],
  ocak: ['orta'],
  masa: ['orta', 'on'],
  orta: ['ocak', 'masa', 'on', 'p1'],
  on: ['camA', 'camB', 'masa', 'orta', 'kapi'],
  p1: ['orta', 'p2', 'kol1'],
  p2: ['p1', 'kol2'],
  kapi: ['on'],
  kol1: ['p1'],
  kol2: ['p2'],
}
function route(a: Spot, b: Spot): Spot[] {
  const from = new Map<Spot, Spot | null>([[a, null]])
  const open: Spot[] = [a]
  while (open.length) {
    const s = open.shift()!
    if (s === b) break
    for (const n of NEXT[s]) if (!from.has(n)) from.set(n, s), open.push(n)
  }
  const out: Spot[] = []
  for (let s: Spot | null | undefined = b; s && s !== a; s = from.get(s)) out.unshift(s)
  return out
}

function kilim(): THREE.CanvasTexture {
  const cv = document.createElement('canvas')
  cv.width = 256
  cv.height = 160
  const g = cv.getContext('2d')!
  g.fillStyle = '#7d1f23'
  g.fillRect(0, 0, 256, 160)
  const band = (i: number, col: string) => {
    g.strokeStyle = col
    g.lineWidth = 5
    g.strokeRect(i, i, 256 - 2 * i, 160 - 2 * i)
  }
  band(5, '#1f2a44')
  band(13, '#d9b36a')
  band(21, '#efe3c8')
  for (let k = 0; k < 3; k++) {
    const cx = 64 + k * 64
    ;[['#d9b36a', 30], ['#1f2a44', 24], ['#c4553a', 17], ['#efe3c8', 9]].forEach(([c, r]) => {
      g.fillStyle = c as string
      g.beginPath()
      const R = r as number
      g.moveTo(cx, 80 - R * 1.5)
      g.lineTo(cx + R, 80)
      g.lineTo(cx, 80 + R * 1.5)
      g.lineTo(cx - R, 80)
      g.fill()
    })
  }
  g.fillStyle = '#efe3c8'
  for (let x = 32; x < 232; x += 16) for (const y of [32, 122]) g.fillRect(x, y, 7, 7)
  const t = new THREE.CanvasTexture(cv)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 4
  return t
}

/** the hours at which the two doze in their armchairs */
export const asleep = (hour: number) => hour >= 23.5 || hour < 6

interface Body {
  p: Ped
  kin: Kin
  at: Spot
  path: Spot[]
  stay: number
}

export class KinHome {
  group = new THREE.Group()
  inX = KINROOM.x + 3.5
  inZ = KINROOM.z + 2.1
  leaveX = KINROOM.x + KINROOM.hw - 0.6
  leaveZ = KINROOM.z + 2.35
  private pane = new THREE.MeshBasicMaterial({ color: '#cfe6f7' })
  private tv = new THREE.MeshBasicMaterial({ color: '#4a78a8' })
  private hand: THREE.Mesh[] = []
  private steam: THREE.Mesh[] = []
  private t = 0
  private chat: [Kin, string][] = []
  private chatT = 9
  private bodies: Body[]
  /** a line above somebody's head */
  onSay: ((p: Ped, text: string, secs: number) => void) | null = null

  constructor(suna: Ped, mehmet: Ped) {
    this.build()
    this.group.position.set(KINROOM.x, 0, KINROOM.z)
    this.group.visible = false
    this.bodies = [
      { p: suna, kin: 'suna', at: 'ocak', path: [], stay: 0 },
      { p: mehmet, kin: 'mehmet', at: 'kol2', path: [], stay: 0 },
    ]
  }
  get people() {
    return this.bodies.map((b) => b.p)
  }
  private set(b: Body, s: Spot) {
    const [x, z, yaw] = AT[s]
    b.at = s
    b.path = []
    Object.assign(b.p, { x: KINROOM.x + x, z: KINROOM.z + z, yaw, y: 0, move: 0, sit: s === 'kol1' || s === 'kol2', lastYaw: undefined })
  }
  enter(hour: number) {
    const [s, m] = this.bodies
    const night = asleep(hour)
    this.set(s, night ? 'kol1' : 'ocak')
    this.set(m, 'kol2')
    for (const b of this.bodies) {
      b.p.active = true
      b.p.hold = false
      b.p.talk = 0
      b.stay = 12 + Math.random() * 14
    }
    if (!night) {
      // she comes to the door
      s.path = route('ocak', 'kapi')
      s.stay = 9
    }
    this.chat = []
    this.chatT = 14
    this.group.visible = true
  }
  leave() {
    this.group.visible = false
    for (const b of this.bodies) b.p.active = b.p.hold = false
  }
  /** what they feel like doing next */
  private choose(b: Body, hour: number): Spot {
    if (asleep(hour)) return b.kin === 'suna' ? 'kol1' : 'kol2'
    const other = this.bodies.find((o) => o !== b)!
    const taken = other.path[other.path.length - 1] ?? other.at
    const meal = (hour > 7 && hour < 9.5) || (hour > 12 && hour < 13.5) || (hour > 18 && hour < 20)
    const l: Spot[] = b.kin === 'suna' ? ['ocak', 'ocak', 'camA', 'kol1', 'masa', ...(meal ? (['ocak', 'masa'] as Spot[]) : [])] : ['kol2', 'kol2', 'kol2', 'camB', 'masa']
    const free = l.filter((s) => s !== taken && s !== b.at)
    return free[Math.floor(Math.random() * free.length)] ?? 'orta'
  }
  update(dt: number, hour: number, night: number, hx: number, hz: number) {
    this.t += dt
    this.pane.color.set('#cfe6f7').lerp(DARK, night)
    const f = Math.sin(this.t * 1.7) + Math.sin(this.t * 4.3) * 0.6
    this.tv.color.setHSL(0.56 + Math.sin(this.t * 0.31) * 0.12, 0.45, 0.42 + f * 0.06)
    this.hand[0].rotation.z = -((hour % 12) / 12) * Math.PI * 2
    this.hand[1].rotation.z = -(hour % 1) * Math.PI * 2
    this.steam.forEach((s, i) => {
      const k = (this.t * 0.5 + i / this.steam.length) % 1
      s.position.y = 1.12 + k * 0.42
      s.position.x = -2.35 + Math.sin(this.t * 1.4 + i * 2) * 0.03 * (1 + k)
      s.scale.setScalar(0.5 + k * 1.3)
      ;(s.material as THREE.MeshBasicMaterial).opacity = 0.16 * Math.sin(k * Math.PI)
    })
    const night0 = asleep(hour)
    for (const b of this.bodies) {
      const p = b.p
      p.doze = night0 && !!p.sit && !p.hold && (p.talk ?? 0) <= 0
      if ((p.talk ?? 0) > 0) p.talk = p.talk! - dt
      const face = (yaw: number, k = 7) => {
        p.yaw += Math.atan2(Math.sin(yaw - p.yaw), Math.cos(yaw - p.yaw)) * Math.min(1, k * dt)
      }
      const toHero = Math.atan2(hx - p.x, hz - p.z)
      if (p.hold || (p.talk ?? 0) > 0) {
        p.move = 0
        if (p.sit) {
          // turns in the armchair only as far as the arms of it allow
          const [, , y0] = AT[b.at]
          const d = Math.atan2(Math.sin(toHero - y0), Math.cos(toHero - y0))
          face(y0 + Math.max(-0.45, Math.min(0.45, d)), 3)
        } else face(toHero)
        continue
      }
      if (b.path.length) {
        p.sit = false
        const [x, z] = AT[b.path[0]]
        const dx = KINROOM.x + x - p.x,
          dz = KINROOM.z + z - p.z
        const d = Math.hypot(dx, dz)
        // the hero in the way: wait
        const hd = Math.hypot(hx - p.x, hz - p.z)
        if (hd < 0.75 && (hx - p.x) * dx + (hz - p.z) * dz > 0) {
          p.move = 0
          face(toHero)
          b.stay -= dt
          if (b.stay < -4) this.set(b, b.path[0])
          continue
        }
        const sp = b.kin === 'suna' ? 0.85 : 0.75
        if (d < 0.06) {
          b.at = b.path.shift()!
          if (!b.path.length) {
            p.sit = b.at === 'kol1' || b.at === 'kol2'
            p.move = 0
          }
          continue
        }
        const st = Math.min(d, sp * dt)
        p.x += (dx / d) * st
        p.z += (dz / d) * st
        p.move = sp
        // backs into the armchair
        face(b.path[0] === 'kol1' || b.path[0] === 'kol2' ? Math.PI : Math.atan2(dx, dz))
        continue
      }
      p.move = 0
      const near = Math.hypot(hx - p.x, hz - p.z) < 2.2 && !p.sit && b.at !== 'ocak'
      face(near ? toHero : AT[b.at][2], 4)
      b.stay -= dt
      if (b.stay <= 0) {
        const to = this.choose(b, hour)
        b.path = route(b.at, to)
        b.stay = 14 + Math.random() * 22
      }
    }
    // a few words between the two
    this.chatT -= dt
    if (this.chatT <= 0 && !night0 && !this.bodies.some((b) => b.p.hold)) {
      if (!this.chat.length) this.chat = [...HOMETALK[Math.floor(Math.random() * HOMETALK.length)]]
      const [k, text] = this.chat.shift()!
      const b = this.bodies.find((q) => q.kin === k)!
      this.onSay?.(b.p, text, 3.4)
      this.chatT = this.chat.length ? 3.6 : 20 + Math.random() * 20
    }
  }

  private build() {
    const g = this.group
    const c = new Collector()
    const { hw, hd, h } = KINROOM
    const box = (w: number, hh: number, d: number, x: number, y: number, z: number, m: THREE.Material) => c.box(w, hh, d, x, y, z, m, m)
    const wall = plain('#e6d7b8', 0.95),
      floor = plain('#8a6545', 0.6),
      ceil = plain('#f3eee2', 0.95),
      wood = plain('#5f3d24', 0.55),
      pale = plain('#e9dfca', 0.8),
      white = plain('#f4f1ea', 0.7),
      brass = plain('#b98d3c', 0.35),
      chair = plain('#7a2f33', 0.95),
      green = plain('#4d7a3a', 0.9),
      steel = plain('#b9bdc0', 0.3),
      dark = plain('#1c1e21', 0.5),
      glass = plain('#a9462a', 0.25)
    box(hw * 2, 0.1, hd * 2, 0, -0.1, 0, floor)
    for (let i = 0; i < 22; i++) box(hw * 2, 0.003, 0.012, 0, 0, -hd + i * 0.31, wood)
    box(hw * 2, 0.1, hd * 2, 0, h, 0, ceil)
    box(hw * 2, h, 0.15, 0, 0, -hd - 0.075, wall)
    box(hw * 2, h, 0.15, 0, 0, hd + 0.075, wall)
    box(0.15, h, hd * 2, -hw - 0.075, 0, 0, wall)
    box(0.15, h, hd * 2, hw + 0.075, 0, 0, wall)
    // wainscot and skirting
    for (const s of [-1, 1]) {
      box(hw * 2, 0.9, 0.03, 0, 0, s * (hd - 0.015), pale)
      box(0.03, 0.9, hd * 2, s * (hw - 0.015), 0, 0, pale)
      box(hw * 2, 0.04, 0.05, 0, 0.9, s * (hd - 0.025), wood)
      box(0.05, 0.04, hd * 2, s * (hw - 0.025), 0.9, 0, wood)
    }
    // kilim in front of the armchairs, another by the table
    const kil = new THREE.MeshStandardMaterial({ map: kilim(), roughness: 1 })
    c.add(new THREE.PlaneGeometry(3.2, 2), kil, c.place(1.8, 0.012, -1.1, 0, -Math.PI / 2))
    c.add(new THREE.PlaneGeometry(1.9, 1.2), kil, c.place(-0.9, 0.012, 1.75, 0, -Math.PI / 2))

    // ---- kitchen along the back wall ----
    box(3.4, 0.86, 0.6, -2.3, 0, -hd + 0.31, pale)
    box(3.44, 0.04, 0.64, -2.3, 0.86, -hd + 0.32, plain('#8f8a80', 0.35))
    for (let i = 0; i < 5; i++) {
      box(0.62, 0.7, 0.02, -3.65 + i * 0.68, 0.1, -hd + 0.62, white)
      box(0.12, 0.02, 0.03, -3.65 + i * 0.68, 0.72, -hd + 0.64, brass)
    }
    box(3.4, 0.65, 0.34, -2.3, 1.55, -hd + 0.17, white)
    for (let i = 0; i < 5; i++) box(0.015, 0.6, 0.01, -3.31 + i * 0.68, 1.57, -hd + 0.345, wood)
    box(0.62, 1.75, 0.6, -4.28, 0, -hd + 0.31, plain('#eceff0', 0.3))
    box(0.02, 0.5, 0.03, -4.02, 0.95, -hd + 0.63, steel)
    // cooker with the double teapot and the soup
    box(0.6, 0.015, 0.5, -2.5, 0.9, -hd + 0.32, dark)
    c.cyl(0.11, 0.13, 0.15, -2.35, 0.92, -hd + 0.36, steel, 16)
    c.cyl(0.07, 0.09, 0.12, -2.35, 1.07, -hd + 0.36, steel, 16)
    c.sphere(0.02, -2.35, 1.21, -hd + 0.36, dark)
    c.cyl(0.14, 0.13, 0.17, -2.68, 0.92, -hd + 0.3, plain('#9c2f2a', 0.35), 18)
    c.cyl(0.145, 0.145, 0.02, -2.68, 1.09, -hd + 0.3, plain('#9c2f2a', 0.35), 18)
    // sink, bread, orcik hanging on the hook
    box(0.5, 0.02, 0.38, -1.5, 0.895, -hd + 0.32, steel)
    c.cyl(0.012, 0.012, 0.25, -1.5, 0.9, -hd + 0.1, steel, 8)
    c.sphere(0.1, -3.4, 0.94, -hd + 0.34, plain('#c08a4a', 0.9))
    for (let i = 0; i < 4; i++) c.cyl(0.018, 0.014, 0.42, -0.95 + i * 0.07, 1.25, -hd + 0.08, plain('#5a2417', 0.45), 8)
    box(0.36, 0.02, 0.03, -0.85, 1.68, -hd + 0.07, wood)

    // ---- round table, the meal on it ----
    c.cyl(0.6, 0.6, 0.04, -2.95, 0.7, 0.35, wood, 28)
    c.cyl(0.62, 0.62, 0.012, -2.95, 0.74, 0.35, white, 28)
    c.cyl(0.05, 0.08, 0.7, -2.95, 0, 0.35, wood, 12)
    c.cyl(0.26, 0.3, 0.04, -2.95, 0, 0.35, wood, 16)
    const plate = plain('#f7f5ef', 0.25)
    const kofte = plain('#8a4a22', 0.8)
    c.cyl(0.17, 0.11, 0.03, -2.95, 0.755, 0.35, plate, 22)
    for (let i = 0; i < 7; i++) c.add(new THREE.SphereGeometry(0.036, 10, 8).scale(1.5, 0.85, 0.9), kofte, c.place(-2.95 + Math.cos(i * 1.05) * 0.085 * (i ? 1 : 0), 0.8 + (i ? 0 : 0.03), 0.35 + Math.sin(i * 1.05) * 0.085, i))
    for (let i = 0; i < 3; i++) {
      const a = i * 2.1 + 0.5,
        x = -2.95 + Math.cos(a) * 0.42,
        z = 0.35 + Math.sin(a) * 0.42
      c.cyl(0.05, 0.045, 0.008, x, 0.753, z, plate, 14)
      c.cyl(0.028, 0.02, 0.075, x, 0.761, z, glass, 12)
      c.cyl(0.12, 0.09, 0.02, x + Math.cos(a + 1) * 0.2, 0.753, z + Math.sin(a + 1) * 0.2, plate, 16)
    }
    for (const [x, z, r] of [[-3.95, 0.35, Math.PI / 2], [-2.95, 1.32, Math.PI], [-2.95, -0.62, 0]] as const) {
      c.box(0.42, 0.04, 0.42, x, 0.44, z, wood, chair, r)
      for (const a of [-0.17, 0.17]) for (const b of [-0.17, 0.17]) box(0.04, 0.44, 0.04, x + a, 0, z + b, wood)
      const bx = x - Math.sin(r) * 0.19,
        bz = z - Math.cos(r) * 0.19
      c.box(0.42, 0.45, 0.04, bx, 0.48, bz, wood, wood, r)
    }

    // ---- armchairs with lace on the backs, the little table between them, the television ----
    for (const x of [1.1, 2.5]) {
      box(0.62, 0.42, 0.66, x, 0, 0.45, chair)
      box(0.66, 0.62, 0.18, x, 0.4, 0.86, chair)
      for (const s of [-1, 1]) {
        box(0.15, 0.6, 0.78, x + s * 0.39, 0, 0.5, chair)
        box(0.16, 0.03, 0.4, x + s * 0.39, 0.6, 0.35, wood)
      }
      box(0.4, 0.3, 0.012, x, 0.74, 0.765, white)
      box(0.4, 0.012, 0.2, x, 1.022, 0.86, white)
    }
    c.cyl(0.2, 0.2, 0.03, 1.8, 0.5, 0.45, wood, 18)
    c.cyl(0.025, 0.09, 0.5, 1.8, 0, 0.45, wood, 10)
    c.cyl(0.028, 0.02, 0.075, 1.75, 0.53, 0.42, glass, 12)
    box(0.16, 0.012, 0.11, 1.86, 0.53, 0.5, dark)
    box(1.8, 0.5, 0.42, 1.8, 0, -hd + 0.24, wood)
    box(1.24, 0.74, 0.06, 1.8, 0.56, -hd + 0.2, dark)
    box(1.16, 0.65, 0.01, 1.8, 0.6, -hd + 0.236, this.tv)
    box(0.4, 0.005, 0.2, 1.1, 0.5, -hd + 0.3, white)
    // divan, cushions and the wood stove with its pipe
    box(0.8, 0.36, 2.05, 4.15, 0, -1.1, wood)
    box(0.78, 0.14, 2, 4.15, 0.36, -1.1, plain('#3f5d73', 0.95))
    for (let i = 0; i < 3; i++) c.box(0.16, 0.42, 0.58, 4.46, 0.48, -1.75 + i * 0.65, i % 2 ? chair : plain('#c9a86a', 0.95), pale)
    const iron = plain('#2b2c2f', 0.5)
    c.cyl(0.24, 0.26, 0.6, 4.05, 0.12, -2.85, iron, 18)
    c.cyl(0.28, 0.28, 0.03, 4.05, 0.72, -2.85, iron, 18)
    for (let i = 0; i < 3; i++) c.cyl(0.02, 0.02, 0.12, 4.05 + Math.cos(i * 2.1) * 0.2, 0, -2.85 + Math.sin(i * 2.1) * 0.2, iron, 6)
    c.cyl(0.055, 0.055, h - 0.75, 4.05, 0.75, -3.0, iron, 12)
    const ember = new THREE.MeshBasicMaterial({ color: '#ff8a3a' })
    box(0.16, 0.1, 0.01, 4.05, 0.3, -2.585, ember)
    c.cyl(0.09, 0.11, 0.13, 4.0, 0.75, -2.78, steel, 14)

    // ---- the open window to the street, curtains, geraniums ----
    box(2.3, 1.45, 0.02, -1.5, 0.95, hd - 0.012, this.pane)
    for (const x of [-2.67, -1.5, -0.33]) box(0.07, 1.5, 0.07, x, 0.93, hd - 0.04, white)
    for (const y of [0.9, 2.38]) box(2.42, 0.07, 0.09, -1.5, y, hd - 0.045, white)
    box(2.6, 0.03, 0.24, -1.5, 0.92, hd - 0.12, white)
    for (const s of [-1, 1]) for (let i = 0; i < 7; i++) c.cyl(0.035, 0.05, 2.15, -1.5 + s * (1.42 - i * 0.06), 0.3, hd - 0.1 - (i % 2) * 0.035, white, 8)
    c.cyl(0.018, 0.018, 3.1, -3.05, 2.5, hd - 0.12, brass, 8, false, 0, -Math.PI / 2)
    for (const x of [-2.4, -0.6]) {
      c.cyl(0.07, 0.05, 0.11, x, 0.95, hd - 0.13, plain('#a9532f', 0.9), 12)
      for (let i = 0; i < 8; i++) c.sphere(i % 2 ? 0.03 : 0.04, x + Math.cos(i * 2.4) * 0.05, 1.11 + (i % 3) * 0.025, hd - 0.13 + Math.sin(i * 2.4) * 0.05, i % 2 ? plain('#c8283a', 0.8) : green)
    }
    // ---- walls: pictures, clock, the scarf of the club, door ----
    const frame = (x: number, y: number, w: number, hh: number, col: string) => {
      box(w + 0.07, hh + 0.07, 0.03, x, y, -hd + 0.02, brass)
      box(w, hh, 0.01, x, y + 0.035, -hd + 0.04, plain(col, 0.8))
    }
    const frame2 = (x: number, y: number) => {
      box(1.07, 0.67, 0.03, x, y, hd - 0.02, brass)
      box(1, 0.6, 0.01, x, y + 0.035, hd - 0.04, plain('#7d9a86', 0.8))
      box(1, 0.22, 0.012, x, y + 0.035, hd - 0.041, plain('#b89a6a', 0.9))
      box(0.34, 0.16, 0.014, x + 0.12, y + 0.25, hd - 0.042, plain('#8a7355', 0.9))
    }
    frame(0.35, 1.55, 0.4, 0.5, '#8d8069')
    frame(3.0, 1.6, 0.5, 0.36, '#5d7f8f')
    c.cyl(0.055, 0.055, 0.012, 0.35, 1.8, -hd + 0.05, plain('#d9b08c', 0.8), 16, false, Math.PI / 2)
    c.cyl(0.17, 0.17, 0.03, 1.8, 1.85, -hd + 0.01, wood, 26, false, Math.PI / 2)
    c.cyl(0.15, 0.15, 0.032, 1.8, 1.85, -hd + 0.012, white, 26, false, Math.PI / 2)
    for (let i = 0; i < 6; i++) box(0.022, 0.2, 0.9 / 6, -hw + 0.02, 1.62, -0.9 + i * 0.15 + 0.35, i % 2 ? white : plain('#6d1429', 0.95))
    box(0.06, 2.05, 0.92, hw - 0.02, 0, 2.35, wood)
    box(0.02, 0.8, 0.6, hw - 0.055, 1.05, 2.35, plain('#75502f', 0.5))
    c.sphere(0.035, hw - 0.08, 1.02, 2.0, brass)
    box(0.9, 0.02, 0.55, 3.75, 0, 2.35, plain('#4b5a3a', 1))
    for (const z of [2.95, 3.15]) box(0.26, 0.05, 0.1, 4.3, 0, z, dark)
    // the side walls: a woven hanging, family pictures, a coat rack by the door
    c.add(new THREE.PlaneGeometry(1.5, 0.95), kil, c.place(hw - 0.012, 1.75, -1.1, -Math.PI / 2))
    for (const [z, y, col] of [[0.45, 1.75, '#8d8069'], [0.95, 1.6, '#a08c6a'], [1.4, 1.8, '#6f7f6a']] as const) {
      box(0.03, 0.42, 0.34, hw - 0.015, y - 0.2, z, brass)
      box(0.01, 0.35, 0.27, hw - 0.034, y - 0.165, z, plain(col, 0.8))
    }
    box(0.03, 0.1, 0.9, -hw + 0.02, 1.7, 2.1, wood)
    for (let i = 0; i < 3; i++) box(0.12, 0.75, 0.24, -hw + 0.09, 0.98, 1.8 + i * 0.3, [plain('#5a4636', 0.95), plain('#6d4a63', 0.95), plain('#2c3a4d', 0.95)][i])
    // sideboard under the front wall, plates standing on it
    box(1.5, 0.85, 0.4, 1.7, 0, hd - 0.22, wood)
    for (let i = 0; i < 5; i++) c.cyl(0.11, 0.11, 0.015, 1.15 + i * 0.27, 0.96, hd - 0.1, i % 2 ? plate : plain('#5d7f8f', 0.3), 20, false, Math.PI / 2 - 0.15)
    frame2(1.7, 1.6)
    // lamp shade
    const shade = new THREE.MeshStandardMaterial({ color: '#fff1cf', emissive: '#ffcf8a', emissiveIntensity: 0.9, side: THREE.DoubleSide })
    c.cyl(0.14, 0.3, 0.2, 0.4, h - 0.62, -0.3, shade, 20, true)
    c.cyl(0.008, 0.008, 0.42, 0.4, h - 0.42, -0.3, brass, 6)
    c.build(g, false)

    const hm = new THREE.MeshBasicMaterial({ color: '#1c1e21' })
    for (const [l, w] of [[0.075, 0.014], [0.115, 0.009]]) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, l, 0.004).translate(0, l / 2, 0), hm)
      m.position.set(1.8, 1.85, -hd + 0.055)
      this.hand.push(m)
      g.add(m)
    }
    for (let i = 0; i < 4; i++) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0, depthWrite: false }))
      m.position.set(-2.35, 1.2, -hd + 0.36)
      this.steam.push(m)
      g.add(m)
    }
    const lamp = new Lamp('#ffd7a0', 9, 13, 1.5)
    lamp.position.set(0.4, h - 0.55, -0.3)
    const kitchen = new Lamp('#fff0d8', 4, 7, 1.6)
    kitchen.position.set(-2.4, h - 0.5, -1.6)
    g.add(lamp, kitchen, new Glow('#fff0da', '#8a6a4a', 0.5))
  }
}
const DARK = new THREE.Color('#0d1322')
