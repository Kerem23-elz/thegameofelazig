import * as THREE from 'three'
import { Glow, Lamp } from '../graphics/lightPool'
import { Collector, plain } from './landmarkmodels'
import type { Ped, Pedestrians } from './pedestrians'
import { mix, newRig, smooth, type Goal, type Rig } from './rig'

/** the prayer hall of every mosque in town; like the other rooms it lies far outside the city. Qibla is −z. */
export const HALL = { x: 7400, z: 7000, hw: 8.4, hd: 8.6, h: 6.4 }
/** x, z, width, depth of what stands in the way */
export const HALL_SOLID: [number, number, number, number][] = [
  [4.3, -7.1, 1.5, 3.1],
  [-4.4, -6.6, 1.2, 1.2],
  ...([-1, 1].flatMap((x) => [-1, 1].map((z) => [x * 5.9, z * 4.3, 1.1, 1.1])) as [number, number, number, number][]),
  [-7.6, 7.7, 1.5, 1.2],
]

export const NAMAZ = ['Sabah', 'Öğle', 'İkindi', 'Akşam', 'Yatsı'] as const
const LAT = (38.67 * Math.PI) / 180,
  DECL = (14 * Math.PI) / 180
/** the hours of the five prayers under the sun of the game: dawn −18°, noon, the shadow one length longer, sunset, dusk −17° */
export const TIMES: number[] = (() => {
  const at = (elev: number) => (Math.acos((Math.sin(elev) - Math.sin(LAT) * Math.sin(DECL)) / (Math.cos(LAT) * Math.cos(DECL))) * 12) / Math.PI
  const deg = Math.PI / 180
  const asr = Math.atan(1 / (1 + Math.tan(LAT - DECL)))
  return [12 - at(-18 * deg), 12.08, 12 + at(asr), 12 + at(-0.83 * deg) + 0.05, 12 + at(-17 * deg)]
})()
export const clock = (h: number) => `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.floor((h % 1) * 60)).padStart(2, '0')}`
/** the prayer whose time it is, and the one that comes next */
export function prayer(hour: number): { now: number; next: number } {
  let now = 4
  TIMES.forEach((t, i) => hour >= t && (now = i))
  return { now, next: (now + 1) % 5 }
}

const g3 = (x: number, y: number, z: number, w = 1): Goal => ({ x, y, z, w })
const both = (x: number, y: number, z: number): [Goal, Goal] => [g3(-x, y, z), g3(x, y, z)]
const KEYS = {
  // hips (y, z), feet (y, z), hands (x, y, z), trunk forward, head
  kiyam: { hip: [0.953, 0], foot: [0.0785, 0], hand: [0.05, 1.13, 0.235], lean: 0, head: 0.3 },
  tekbir: { hip: [0.953, 0], foot: [0.0785, 0], hand: [0.2, 1.52, 0.1], lean: 0, head: 0.1 },
  ruku: { hip: [0.94, -0.2], foot: [0.0785, 0], hand: [0.13, 0.56, 0.22], lean: 1.5, head: 0 },
  secde: { hip: [0.46, 0.0], foot: [0.09, -0.52], hand: [0.21, 0.05, 0.62], lean: 2.4, head: 0.1 },
  oturus: { hip: [0.25, -0.34], foot: [0.07, -0.4], hand: [0.12, 0.38, -0.06], lean: 0.06, head: 0.35 },
} as const
type Key = keyof typeof KEYS
/** one rekât: when each position is reached, in seconds */
const REKAT: [number, Key][] = [[0, 'kiyam'], [4.6, 'kiyam'], [5.6, 'ruku'], [8, 'ruku'], [9, 'kiyam'], [10, 'kiyam'], [11.6, 'secde'], [13.6, 'secde'], [14.5, 'oturus'], [15.3, 'oturus'], [16.1, 'secde'], [18, 'secde']]
const IDLE = -99
export const PRAYER = 2 + 18 + 1.7 + 18 + 9

/** the body at second `t` of two rekâts */
export function pray(r: Rig, t: number) {
  const L: [number, Key][] = [[0, 'tekbir'], [1.2, 'tekbir'], [2, 'kiyam'], ...REKAT.map(([s, k]): [number, Key] => [s + 2, k]), ...REKAT.map(([s, k]): [number, Key] => [s + 21.7, k]), [40.9, 'oturus'], [PRAYER, 'oturus']]
  let i = 0
  while (i < L.length - 2 && L[i + 1][0] <= t) i++
  const a = KEYS[L[i][1]],
    b = KEYS[L[i + 1][1]]
  const k = smooth(L[i][0], L[i + 1][0], t)
  const m = (x: number, y: number) => mix(x, y, k)
  r.hip = g3(0, m(a.hip[0], b.hip[0]), m(a.hip[1], b.hip[1]))
  const fy = m(a.foot[0], b.foot[0]),
    fz = m(a.foot[1], b.foot[1])
  r.foot = [g3(-0.1, fy, fz), g3(0.1, fy, fz)]
  r.hand = both(m(a.hand[0], b.hand[0]), m(a.hand[1], b.hand[1]), m(a.hand[2], b.hand[2]))
  r.lean = m(a.lean, b.lean)
  r.headX = m(a.head, b.head)
  r.knee = [0.04, 0.04]
  r.grip = [0.05, 0.05]
  // salutation to the right, then to the left
  const e = t - (PRAYER - 5)
  r.headY = e > 0 ? -0.95 * smooth(0, 0.7, e) * (1 - smooth(1.6, 2.4, e)) + 0.95 * smooth(2.4, 3.1, e) * (1 - smooth(4, 4.7, e)) : 0
}

function paint(w: number, h: number, f: (c: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const cv = document.createElement('canvas')
  cv.width = w
  cv.height = h
  f(cv.getContext('2d')!)
  const t = new THREE.CanvasTexture(cv)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return t
}
const rumi = (c: CanvasRenderingContext2D, x: number, y: number, r: number, petal: string, heart: string, n = 8) => {
  for (let i = 0; i < n; i++) {
    c.save()
    c.translate(x, y)
    c.rotate((i / n) * Math.PI * 2)
    c.fillStyle = petal
    c.beginPath()
    c.moveTo(0, -r * 0.18)
    c.quadraticCurveTo(r * 0.34, -r * 0.55, 0, -r)
    c.quadraticCurveTo(-r * 0.34, -r * 0.55, 0, -r * 0.18)
    c.fill()
    c.restore()
  }
  c.fillStyle = heart
  c.beginPath()
  c.arc(x, y, r * 0.2, 0, 7)
  c.fill()
}

export class Mosque {
  group = new THREE.Group()
  inX = HALL.x
  inZ = HALL.z + HALL.hd - 1.6
  leaveX = HALL.x
  leaveZ = HALL.z + HALL.hd - 0.5
  /** where the player prays: a free place in the second row */
  spot = { x: HALL.x + 0.78, z: HALL.z - 3.3 }
  private folk: { p: Ped; r: Rig; lag: number }[] = []
  /** second of the prayer of the congregation; they line up before 0 */
  t = IDLE
  private done = -1
  private panes: THREE.MeshBasicMaterial[] = []
  private lamp: Lamp

  constructor(peds: Pedestrians) {
    this.lamp = new Lamp('#ffe2b0', 22, 26, 1.4)
    this.build()
    this.group.position.set(HALL.x, 0, HALL.z)
    this.group.visible = false
    const shirts = ['#39506b', '#5b4636', '#2c2f36', '#8d8478', '#4c6a5a', '#7a3b34', '#dedcd6']
    const add = (x: number, z: number, lag: number, d: Partial<Parameters<Pedestrians['person']>[0]> = {}) => {
      const i = this.folk.length
      const p = peds.person({ x: HALL.x + x, z: HALL.z + z, yaw: Math.PI, name: 'Cemaatten biri', role: 'Cemaat', shopId: -1, shirt: shirts[i % 7], coat: false, female: false, scarf: false, skin: i % 5, hair: (i * 3) % 6, old: i % 3 === 0, y: 0, ...d })
      p.active = false
      this.folk.push({ p, r: newRig(), lag })
    }
    add(0, -6.1, 0, { name: 'İmam', role: 'İmam', shirt: '#22262b', coat: true, old: true })
    for (let i = 0; i < 9; i++) add(-3.1 + i * 0.78, -4.5, 0.25 + (i % 4) * 0.09)
    for (const i of [1, 2, 3, 4, 6]) add(-3.1 + i * 0.78, -3.3, 0.3 + (i % 3) * 0.12)
    for (let i = 0; i < 3; i++) add(-6.9 + i * 0.8, 5.1, 0.35, { female: true, scarf: true, shirt: ['#584a63', '#41605b', '#8d7a54'][i] })
  }
  get people() {
    return this.folk.map((f) => f.p)
  }
  enter(hour: number) {
    this.group.visible = true
    this.t = IDLE
    const { now } = prayer(hour)
    const late = (hour - TIMES[now] + 24) % 24
    // most come for the ezan; in between two or three sit there
    const full = late < 2.2
    this.folk.forEach((f, i) => {
      f.p.active = full || i === 0 || i === 3 || i === 12
      f.p.y = 0
      f.p.move = 0
    })
    if (full && this.done !== now) this.t = -6
  }
  leave() {
    this.group.visible = false
    for (const f of this.folk) f.p.active = false
  }
  /** the imam is asked to begin */
  begin() {
    this.t = -1.5
  }
  get praying() {
    return this.t !== IDLE && this.t < PRAYER
  }
  update(dt: number, hour: number, night: number) {
    const day = new THREE.Color('#dfeeff').multiplyScalar(0.12 + 1.0 * (1 - night))
    for (const m of this.panes) m.color.copy(day)
    this.lamp.intensity = 15 + 9 * night
    if (this.t !== IDLE) {
      this.t += dt
      if (this.t > PRAYER + 1) {
        this.t = IDLE
        this.done = prayer(hour).now
      }
    }
    const on = this.t > 0
    for (const f of this.folk) {
      if (!f.p.active) continue
      f.p.rig = f.r
      // before it they stand waiting, otherwise they sit
      pray(f.r, on ? Math.min(PRAYER, Math.max(0, this.t - f.lag)) : this.t === IDLE ? PRAYER - 6 : 2)
    }
  }

  private build() {
    const g = this.group
    const c = new Collector()
    const { hw, hd, h } = HALL
    const box = (w: number, hh: number, d: number, x: number, y: number, z: number, m: THREE.Material, ry = 0) => c.box(w, hh, d, x, y, z, m, m, ry)
    const wall = plain('#efe8d8', 0.95),
      marble = plain('#e7e3da', 0.3),
      wood = plain('#6a4426', 0.5),
      dark = plain('#3b2415', 0.55),
      gold = plain('#c9a24a', 0.3, 0.85),
      turq = plain('#1f6f78', 0.5)
    // carpet with its rows, one arch for each
    const saf = paint(512, 512, (k) => {
      k.fillStyle = '#7c1f24'
      k.fillRect(0, 0, 512, 512)
      for (let i = 0; i < 4; i++) {
        const x = i * 128
        k.fillStyle = '#6a171d'
        k.fillRect(x + 8, 40, 112, 430)
        k.strokeStyle = '#d6b066'
        k.lineWidth = 4
        k.beginPath()
        k.moveTo(x + 18, 462)
        k.lineTo(x + 18, 190)
        k.quadraticCurveTo(x + 22, 110, x + 64, 66)
        k.quadraticCurveTo(x + 106, 110, x + 110, 190)
        k.lineTo(x + 110, 462)
        k.stroke()
        rumi(k, x + 64, 170, 26, '#c98a4a', '#e8d6a8')
        rumi(k, x + 64, 380, 18, '#1f4f5a', '#d6b066', 6)
      }
      k.fillStyle = '#d6b066'
      k.fillRect(0, 480, 512, 6)
      k.fillStyle = '#1f3f5a'
      k.fillRect(0, 490, 512, 16)
    })
    saf.wrapS = saf.wrapT = THREE.RepeatWrapping
    const floor = new THREE.PlaneGeometry(hw * 2, hd * 2)
    const uv = floor.attributes.uv
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * hw * 2) / 3.12, (uv.getY(i) * (hd * 2)) / 1.2 + 0.1)
    c.add(floor, new THREE.MeshStandardMaterial({ map: saf, roughness: 1 }), c.place(0, 0.0, 0, 0, -Math.PI / 2))
    // tiles up to shoulder height, then plaster
    const cini = paint(256, 256, (k) => {
      k.fillStyle = '#f2efe6'
      k.fillRect(0, 0, 256, 256)
      for (const [x, y] of [[64, 64], [192, 192]]) rumi(k, x, y, 54, '#1c4f8c', '#b8322a')
      for (const [x, y] of [[192, 64], [64, 192]]) rumi(k, x, y, 50, '#1f8a8c', '#1c4f8c', 6)
      k.strokeStyle = '#c9d6df'
      k.lineWidth = 2
      k.strokeRect(0, 0, 128, 128)
      k.strokeRect(128, 128, 128, 128)
      k.strokeRect(0, 0, 256, 256)
    })
    cini.wrapS = cini.wrapT = THREE.RepeatWrapping
    const ciniM = new THREE.MeshStandardMaterial({ map: cini, roughness: 0.22 })
    const side = (w: number, y0: number, y1: number, m: THREE.Material, at: THREE.Matrix4, per = 1) => {
      const p = new THREE.PlaneGeometry(w, y1 - y0).translate(0, (y0 + y1) / 2, 0)
      const q = p.attributes.uv
      for (let i = 0; i < q.count; i++) q.setXY(i, (q.getX(i) * w) / per, (q.getY(i) * (y1 - y0)) / per)
      c.add(p, m, at)
    }
    const walls: [number, number, number, number][] = [[0, -hd, 0, hw * 2], [0, hd, Math.PI, hw * 2], [-hw, 0, Math.PI / 2, hd * 2], [hw, 0, -Math.PI / 2, hd * 2]]
    for (const [x, z, ry, w] of walls) {
      const m = c.place(x, 0, z, ry)
      side(w, 0, 1.7, ciniM, m, 0.8)
      side(w, 1.7, h, wall, m)
      box(ry % Math.PI ? 0.08 : w, 0.07, ry % Math.PI ? w : 0.08, x, 1.7, z, gold)
      box(ry % Math.PI ? 0.1 : w, 0.5, ry % Math.PI ? w : 0.1, x, h - 0.55, z, turq)
    }
    // windows with coloured panes, two rows
    const pane = paint(128, 256, (k) => {
      k.fillStyle = '#e9f2fb'
      k.fillRect(0, 0, 128, 256)
      const col = ['#d8453a', '#e8b23a', '#2f8a5a', '#2f62b0']
      for (let y = 0; y < 8; y++)
        for (let x = 0; x < 4; x++) {
          k.fillStyle = (x + y) % 3 ? '#f4f8fc' : col[(x * 3 + y) % 4]
          k.beginPath()
          k.arc(16 + x * 32, 16 + y * 32, 12, 0, 7)
          k.fill()
        }
      k.strokeStyle = '#4a4f57'
      k.lineWidth = 3
      for (let x = 0; x <= 128; x += 32) k.strokeRect(x, 0, 0.1, 256)
      for (let y = 0; y <= 256; y += 32) k.strokeRect(0, y, 128, 0.1)
    })
    const glass = new THREE.MeshBasicMaterial({ map: pane })
    this.panes.push(glass)
    const arch = (w: number, hh: number) => {
      const s = new THREE.Shape()
      s.moveTo(-w / 2, 0)
      s.lineTo(w / 2, 0)
      s.lineTo(w / 2, hh - w / 2)
      s.absarc(0, hh - w / 2, w / 2, 0, Math.PI, false)
      const q = new THREE.ShapeGeometry(s, 14)
      const p = q.attributes.position,
        u = q.attributes.uv
      for (let i = 0; i < p.count; i++) u.setXY(i, p.getX(i) / w + 0.5, p.getY(i) / hh)
      return q
    }
    for (const [x, z, ry] of walls) {
      const along = ry % Math.PI ? [-5.6, -1.9, 1.9, 5.6] : z < 0 ? [-6.6, -2.6, 2.6, 6.6] : [-5.6, 5.6]
      for (const a of along)
        for (const [y, w, hh] of [[2.0, 1.15, 2.0], [4.35, 0.95, 1.35]]) {
          const px = ry % Math.PI ? x + (x < 0 ? 0.04 : -0.04) : a,
            pz = ry % Math.PI ? a : z + (z < 0 ? 0.04 : -0.04)
          c.add(arch(w + 0.22, hh + 0.14), marble, c.place(px, y - 0.05, pz, ry))
          const n = 0.02
          c.add(arch(w, hh), glass, c.place(px + Math.sin(ry) * n, y, pz + Math.cos(ry) * n, ry))
        }
    }
    // ceiling with its dome on four columns
    const R = 5.4
    const ring = new THREE.Shape()
    ring.moveTo(-hw, -hd)
    ring.lineTo(hw, -hd)
    ring.lineTo(hw, hd)
    ring.lineTo(-hw, hd)
    const hole = new THREE.Path()
    hole.absarc(0, 0, R, 0, Math.PI * 2, true)
    ring.holes.push(hole)
    c.add(new THREE.ShapeGeometry(ring, 48), wall, c.place(0, h, 0, 0, Math.PI / 2))
    const drum = new THREE.CylinderGeometry(R, R, 0.9, 48, 1, true)
    drum.scale(-1, 1, 1)
    c.add(drum, turq, c.place(0, h + 0.45, 0))
    const kubbe = paint(1024, 512, (k) => {
      const gr = k.createLinearGradient(0, 0, 0, 512)
      gr.addColorStop(0, '#123f52')
      gr.addColorStop(0.34, '#1d5f6a')
      gr.addColorStop(0.36, '#f1e9d6')
      gr.addColorStop(1, '#efe6d2')
      k.fillStyle = gr
      k.fillRect(0, 0, 1024, 512)
      for (let i = 0; i < 16; i++) {
        const x = i * 64 + 32
        rumi(k, x, 96, 24, '#d9b45c', '#f4ead0')
        k.fillStyle = i % 2 ? '#8e2a2c' : '#1f5f6a'
        k.beginPath()
        k.moveTo(x, 188)
        k.quadraticCurveTo(x + 30, 300, x, 372)
        k.quadraticCurveTo(x - 30, 300, x, 188)
        k.fill()
        rumi(k, x, 292, 15, '#e7c878', '#f6eed8', 6)
      }
      k.fillStyle = '#123f52'
      k.fillRect(0, 410, 1024, 78)
      k.fillStyle = '#d9b45c'
      k.fillRect(0, 404, 1024, 6)
      k.fillRect(0, 488, 1024, 6)
      for (let i = 0; i < 32; i++) rumi(k, i * 32 + 16, 449, 15, i % 2 ? '#e7c878' : '#7fb8b4', '#f6eed8', 6)
    })
    kubbe.wrapS = THREE.RepeatWrapping
    c.add(new THREE.SphereGeometry(R, 48, 20, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ map: kubbe, side: THREE.BackSide, roughness: 0.9, emissive: '#ffffff', emissiveMap: kubbe, emissiveIntensity: 0.22 }), c.place(0, h + 0.9, 0))
    for (const x of [-5.9, 5.9])
      for (const z of [-4.3, 4.3]) {
        c.cyl(0.42, 0.44, h - 0.7, x, 0.3, z, marble, 24)
        c.cyl(0.56, 0.6, 0.3, x, 0, z, marble, 24)
        c.cyl(0.66, 0.44, 0.5, x, h - 0.7, z, gold, 24)
        box(1.3, 0.2, 1.3, x, h - 0.2, z, marble)
      }
    // mihrap: a niche with a stalactite head, in a frame of marble
    const nz = -hd + 0.06
    box(3.0, 4.6, 0.22, 0, 0, nz, marble)
    box(2.6, 0.5, 0.06, 0, 3.98, nz + 0.13, turq)
    for (let i = 0; i < 9; i++) c.sphere(0.05, -1.1 + i * 0.275, 4.23, nz + 0.17, gold)
    c.add(arch(1.55, 3.3), ciniM, c.place(0, 0, nz + 0.118))
    c.add(arch(1.2, 2.9), plain('#123f52', 0.6), c.place(0, 0, nz + 0.124))
    for (let j = 0; j < 4; j++) for (let i = 0; i <= 5 - j; i++) c.cone(0.085, 0.17, -0.09 * (5 - j) + i * 0.18, 2.2 + j * 0.16, nz + 0.16, gold, 6)
    for (const s of [-1, 1]) {
      c.cyl(0.07, 0.07, 2.6, s * 0.86, 0.1, nz + 0.18, turq, 12)
      c.sphere(0.1, s * 0.86, 2.75, nz + 0.18, gold)
    }
    // round boards on the wall with a gilded star
    for (const s of [-1, 1]) {
      c.cyl(0.62, 0.62, 0.06, s * 4.55, 3.0, -hd + 0.08, gold, 32, false, Math.PI / 2)
      c.cyl(0.55, 0.55, 0.07, s * 4.55, 3.0, -hd + 0.085, plain('#0f3a2c', 0.5), 32, false, Math.PI / 2)
      c.add(new THREE.PlaneGeometry(0.9, 0.9), new THREE.MeshStandardMaterial({ map: paint(128, 128, (k) => rumi(k, 64, 64, 60, '#dcb75e', '#f4e6b8')), transparent: true, roughness: 0.4 }), c.place(s * 4.55, 3.0, -hd + 0.17))
    }
    // minber: stairs up to a little tower with a cone
    const mx = 4.3,
      z0 = -5.7
    for (let i = 0; i < 9; i++) box(0.95, 0.26 * (i + 1), 0.3, mx, 0, z0 - i * 0.27, wood)
    for (const s of [-1, 1]) {
      const rail = new THREE.Shape()
      rail.moveTo(0, 0)
      rail.lineTo(2.75, 0)
      rail.lineTo(2.75, 3.1)
      rail.lineTo(2.15, 3.1)
      rail.lineTo(0, 0.95)
      c.add(new THREE.ShapeGeometry(rail), new THREE.MeshStandardMaterial({ color: '#7a5230', roughness: 0.5, side: THREE.DoubleSide }), c.place(mx + s * 0.53, 0, z0 + 0.15, Math.PI / 2))
      for (let i = 0; i < 6; i++) for (let j = 0; j <= i; j++) c.add(new THREE.BoxGeometry(0.03, 0.22, 0.22), gold, c.place(mx + s * 0.545, 0.3 + j * 0.42, z0 - 0.45 - i * 0.38, 0, Math.PI / 4))
      box(0.09, 2.5, 0.09, mx + s * 0.5, 0, z0 + 0.15, dark)
      for (const z of [-7.95, -8.45]) box(0.07, 2.1, 0.07, mx + s * 0.45, 2.3, z, dark)
    }
    box(1.15, 0.28, 0.14, mx, 2.5, z0 + 0.15, dark)
    box(1.1, 0.12, 0.75, mx, 4.4, -8.2, gold)
    c.cone(0.58, 1.5, mx, 4.52, -8.2, turq, 8, Math.PI / 8)
    c.sphere(0.08, mx, 6.05, -8.2, gold)
    // kürsü, rahle with a book, shelves, shoe rack, clock with the prayer times
    c.cyl(0.55, 0.5, 1.15, -4.4, 0, -6.6, wood, 8)
    c.cyl(0.62, 0.62, 0.08, -4.4, 1.15, -6.6, dark, 8)
    for (let i = 0; i < 8; i++) box(0.05, 0.4, 0.05, -4.4 + Math.cos(i * 0.785 + 0.39) * 0.55, 1.23, -6.6 + Math.sin(i * 0.785 + 0.39) * 0.55, gold)
    for (const [x, z] of [[-7.2, -2.2], [7.2, -2.2], [7.2, 1.4]] as const) {
      for (const s of [-1, 1]) c.add(new THREE.BoxGeometry(0.5, 0.5, 0.025), wood, c.place(x, 0.2, z, 0, s * 0.6))
      for (const s of [-1, 1]) c.add(new THREE.BoxGeometry(0.19, 0.02, 0.26), plain('#f6f1e2', 0.9), c.place(x + s * 0.095, 0.42, z, 0, -0.35, s * 0.12))
    }
    box(0.35, 1.5, 2.4, -hw + 0.2, 0, 2.6, wood)
    for (let r = 0; r < 3; r++) for (let i = 0; i < 16; i++) box(0.2, 0.3, 0.1, -hw + 0.34, 0.12 + r * 0.46, 1.55 + i * 0.14, plain(['#6d1429', '#123f2c', '#1d3557', '#7a5a22'][(i + r) % 4], 0.6))
    box(1.5, 0.9, 1.0, -7.6, 0, 7.8, wood)
    for (let i = 0; i < 8; i++) for (const s of [0, 0.1]) box(0.08, 0.07, 0.26, -8.2 + (i % 4) * 0.36 + s, 0.9, 7.55 + Math.floor(i / 4) * 0.42, plain(['#1c1b1b', '#6b3d1e', '#3a3f45', '#233a63'][i % 4], 0.6))
    const vakit = paint(512, 300, (k) => {
      k.fillStyle = '#0b0d0c'
      k.fillRect(0, 0, 512, 300)
      k.font = '700 38px "Segoe UI", Arial'
      NAMAZ.forEach((n, i) => {
        k.fillStyle = '#7ee08a'
        k.textAlign = 'left'
        k.fillText(n, 30, 56 + i * 52)
        k.fillStyle = '#ff5a3c'
        k.textAlign = 'right'
        k.fillText(clock(TIMES[i]), 482, 56 + i * 52)
      })
    })
    c.add(new THREE.PlaneGeometry(1.5, 0.88), new THREE.MeshBasicMaterial({ map: vakit, toneMapped: false }), c.place(-2.2, 2.6, hd - 0.05, Math.PI))
    box(1.62, 1.0, 0.03, -2.2, 2.1, hd - 0.03, dark)
    // double door
    c.add(arch(2.5, 3.5), marble, c.place(0, 0, hd - 0.03, Math.PI))
    for (const s of [-1, 1]) {
      box(0.98, 2.55, 0.07, s * 0.5, 0, hd - 0.06, wood)
      for (let j = 0; j < 3; j++) c.add(new THREE.BoxGeometry(0.42, 0.42, 0.02), dark, c.place(s * 0.5, 0.5 + j * 0.78, hd - 0.105, 0, 0, Math.PI / 4))
      c.add(new THREE.TorusGeometry(0.06, 0.012, 8, 18), gold, c.place(s * 0.12, 1.12, hd - 0.11))
    }
    // chandelier: three rings of glass lamps on chains
    const lit = new THREE.MeshBasicMaterial({ color: '#ffe9bd', toneMapped: false })
    for (const [r, y, n] of [[2.5, 3.6, 30], [1.6, 4.1, 20], [0.8, 4.5, 10]]) {
      c.add(new THREE.TorusGeometry(r, 0.03, 8, 64), gold, c.place(0, y, 0, 0, Math.PI / 2))
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2
        c.add(new THREE.SphereGeometry(0.055, 8, 6).scale(1, 1.5, 1), lit, c.place(Math.cos(a) * r, y + 0.1, Math.sin(a) * r))
      }
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2
        const L = Math.hypot(r, 7.2 - y)
        c.add(new THREE.CylinderGeometry(0.008, 0.008, L, 5), gold, c.place((Math.cos(a) * r) / 2, (y + 7.2) / 2, (Math.sin(a) * r) / 2, -a + Math.PI / 2, -Math.atan2(r, 7.2 - y)))
      }
    }
    c.cyl(0.015, 0.015, h + 0.9 + R - 7.2, 0, 7.2, 0, gold, 6)
    c.build(g, false)
    this.lamp.position.set(0, 4.3, 0)
    g.add(this.lamp)
    for (const x of [-5, 5]) {
      const l = new Lamp('#ffe2b0', 8, 14, 1.5)
      l.position.set(x, 4, 4.5)
      g.add(l)
    }
    g.add(new Glow('#fff3de', '#8a5a4a', 0.75))
  }
}
