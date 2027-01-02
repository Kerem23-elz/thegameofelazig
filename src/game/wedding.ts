/**
 * A wedding in the open air: a round floor under strings of bulbs, tables, davul and zurna, and eight dancers of the Çayda Çıra going
 * round with a plate of candles in each hand. The player can take the ninth place.
 */
import * as THREE from 'three'
import { Glow, Lamp } from '../graphics/lightPool'
import { polar } from './plazas'
import { plain, Collector } from './landmarkmodels'
import { signMaterial } from './signage'
import { mulberry, type Heightfield } from './data'
import type { Ped, Pedestrians } from './pedestrians'
import type { NpcDef } from './shops'
import type { Goal, Rig } from './rig'

/** seconds of one bar; the plates go up and down once in it */
export const BAR = 2.4
const RING = 3.1
const goal = (x: number, y: number, z: number): Goal => ({ x, y, z, w: 1 })
const rig = (): Rig => ({ hand: [goal(0, 0, 0), goal(0, 0, 0)], foot: [null, null], knee: [0.05, 0.05], lean: 0, roll: 0, headX: 0, headY: 0, wheel: 0, grip: [0.5, 0.5] })

/** arms of a dancer at a moment of the bar; `big` lifts the plates over the head */
function dance(r: Rig, ph: number, big: number) {
  const a = ph * Math.PI * 2
  for (const i of [0, 1]) {
    const s = i ? 1 : -1
    const w = Math.sin(a + (i ? Math.PI : 0))
    const g = r.hand[i]!
    g.x = s * (0.34 + 0.06 * Math.cos(a)) * (1 - big * 0.35)
    g.y = 1.22 + 0.17 * w * (1 - big) + big * 0.52
    g.z = 0.36 - big * 0.14
  }
  r.turn = [1.2, 1.2]
  r.roll = Math.sin(a) * 0.07
  r.lean = 0.03 + 0.03 * Math.cos(a * 2)
}

export class Wedding {
  group = new THREE.Group()
  private dancers: { p: Ped; r: Rig; a: number }[] = []
  private others: Ped[] = []
  private drummer!: Ped
  private piper!: Ped
  private davul = new THREE.Group()
  private zurna: THREE.Mesh
  private flames: THREE.Points
  private heroRig = rig()
  private bulbs: THREE.MeshBasicMaterial
  private ground: number
  t = 0
  /** lifts everybody's plates for a moment */
  swell = 0
  private note = -1
  /** once the candles are out the ring goes on with the dik halay, arm in arm */
  halay = false

  constructor(
    private scene: THREE.Scene,
    private peds: Pedestrians,
    private hf: Heightfield,
    readonly x: number,
    readonly z: number,
    private sound: (step: number, vol: number, air: 'cayda-cira' | 'dik-halay') => void,
  ) {
    const g = this.group
    const R = 5.4
    const y = (this.ground = hf.at(x, z))
    g.add(polar(hf, x, z, 0, R, 0.2, new THREE.MeshStandardMaterial({ color: '#7d5636', roughness: 0.42, side: THREE.DoubleSide })))
    g.add(polar(hf, x, z, R - 0.3, R, 0.215, new THREE.MeshStandardMaterial({ color: '#7a1622', roughness: 0.7, side: THREE.DoubleSide }), 48, 1))
    g.add(polar(hf, x, z, RING - 0.06, RING + 0.06, 0.215, new THREE.MeshStandardMaterial({ color: '#d9b25a', roughness: 0.5, side: THREE.DoubleSide }), 48, 1))
    // masts with strings of bulbs to the middle
    const c = new Collector()
    const iron = plain('#22252a', 0.5, 0.6),
      cloth = plain('#f4f1ea', 0.8),
      wood = plain('#8a5c34', 0.7)
    const pts: number[] = []
    const r = mulberry(5)
    const top = y + 5.6
    c.cyl(0.05, 0.07, 5.6, x, y, z, iron, 10)
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * 6.283 + 0.39,
        px = x + Math.cos(a) * (R + 2.9),
        pz = z + Math.sin(a) * (R + 2.9),
        py = hf.at(px, pz)
      c.cyl(0.035, 0.05, 3.6, px, py, pz, iron, 8)
      for (let k = 1; k < 15; k++) {
        const t = k / 15
        pts.push(x + (px - x) * t, top + (py + 3.6 - top) * t - Math.sin(t * Math.PI) * 0.75, z + (pz - z) * t)
      }
    }
    for (let i = 0; i < 7; i++) {
      const a = (i / 8) * 6.283 + 0.78,
        px = x + Math.cos(a) * (R + 1.9),
        pz = z + Math.sin(a) * (R + 1.9),
        py = hf.at(px, pz) + 0.02
      c.cyl(0.62, 0.62, 0.03, px, py + 0.74, pz, cloth, 24)
      c.cyl(0.63, 0.7, 0.42, px, py + 0.33, pz, cloth, 24)
      c.cyl(0.04, 0.04, 0.74, px, py, pz, iron, 8)
      for (let k = 0; k < 4; k++) {
        const b = r() * 6.283
        c.cyl(0.022, 0.016, 0.09, px + Math.cos(b) * 0.36, py + 0.77, pz + Math.sin(b) * 0.36, plain('#a8481c', 0.15), 10)
        c.cyl(0.08, 0.06, 0.02, px + Math.cos(b + 0.5) * 0.3, py + 0.77, pz + Math.sin(b + 0.5) * 0.3, plain('#e9d9b0', 0.4), 12)
      }
      c.cone(0.05, 0.14, px, py + 0.77, pz, plain('#c81e2c', 0.8), 8)
      for (let k = 0; k < 3; k++) {
        const b = a + 0.9 + k * 1.15,
          qx = px + Math.cos(b) * 1.05,
          qz = pz + Math.sin(b) * 1.05
        c.box(0.42, 0.05, 0.42, qx, py + 0.44, qz, wood, wood)
        for (const [u, w] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) c.box(0.035, 0.44, 0.035, qx + u * 0.18, py, qz + w * 0.18, wood, wood)
      }
    }
    c.build(g)
    this.bulbs = new THREE.MeshBasicMaterial({ color: '#ffd28a' })
    const im = new THREE.InstancedMesh(new THREE.SphereGeometry(0.055, 8, 6), this.bulbs, pts.length / 3)
    const m = new THREE.Matrix4()
    for (let i = 0; i < pts.length / 3; i++) im.setMatrixAt(i, m.makeTranslation(pts[i * 3], pts[i * 3 + 1], pts[i * 3 + 2]))
    g.add(im)
    const line = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: '#15171a' }))
    const seg: number[] = []
    for (let i = 0; i + 5 < pts.length; i += 3) if (i % 42 !== 39) seg.push(pts[i], pts[i + 1] + 0.06, pts[i + 2], pts[i + 3], pts[i + 4] + 0.06, pts[i + 5])
    line.geometry.setAttribute('position', new THREE.Float32BufferAttribute(seg, 3))
    g.add(line)
    // the board over the musicians
    const bx = x + Math.cos(0) * (R + 1.5)
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 0.7), new THREE.MeshStandardMaterial({ map: signMaterial('Düğünümüze Hoş Geldiniz', 'gov').map, roughness: 0.9 })) // cloth: lit by the bulbs, no light of its own
    sign.position.set(bx + 1.2, hf.at(bx, z) + 3, z)
    sign.rotation.y = -Math.PI / 2
    g.add(sign)
    for (const [dx, dz] of [[0, 0], [3.5, 2.5]] as const) {
      const l = new Lamp('#ffb765', 16, 15, 1.5)
      l.position.set(x + dx, y + 3.6, z + dz)
      g.add(l)
    }
    const glow = new Glow('#ffcf9a', '#6b4a33', 0.35)
    glow.position.set(x, y + 2, z)
    g.add(glow)

    // ---- people ----
    const P = peds
    const who = (px: number, pz: number, yaw: number, female: boolean, d: Partial<NpcDef> = {}) => {
      const p = P.person({ x: px, z: pz, yaw, name: '', role: '', shopId: -1, shirt: ['#39506b', '#7a3b34', '#2c2f36', '#8d8478'][Math.floor(r() * 4)], coat: false, female, scarf: false, skin: Math.floor(r() * 4), hair: Math.floor(r() * 5), ...d } as NpcDef)
      p.npc = false
      p.seed = 1 + r() * 90
      p.y = hf.at(px, pz) + 0.215
      P.troupe.push(p)
      return p
    }
    for (let i = 0; i < 8; i++) {
      const f = i % 2 === 1
      const p = who(x, z, 0, f, f ? { shirt: '#8e1b2c', scarf: i % 4 === 1 } : { shirt: '#efe9dc' })
      if (f) Object.assign(p, { jacket: '#b98a2e', pantsHex: '#6d1429', sleeves: true })
      else Object.assign(p, { gakgos: true, sleeves: true, pantsHex: '#1e2026' })
      const q = rig()
      q.prop = q.prop2 = 'mum'
      p.rig = q
      this.dancers.push({ p, r: q, a: (i / 9) * 6.283 })
    }
    this.drummer = who(x + R + 0.9, z - 1, -Math.PI / 2, false, { shirt: '#efe9dc' })
    this.piper = who(x + R + 0.9, z + 1, -Math.PI / 2, false, { shirt: '#efe9dc' })
    for (const p of [this.drummer, this.piper]) Object.assign(p, { gakgos: true, sleeves: true, rig: rig() })
    this.drummer.rig!.prop = 'davul'
    for (let i = 0; i < 13; i++) {
      const a = 0.45 + (i / 13) * 5.4
      const px = x + Math.cos(a) * (R + 0.45 + r() * 0.3),
        pz = z + Math.sin(a) * (R + 0.45 + r() * 0.3)
      const p = who(px, pz, Math.atan2(x - px, z - pz), r() < 0.5)
      if (r() < 0.7) p.rig = rig()
      this.others.push(p)
    }
    // the big drum hangs from the shoulder
    const skin = new THREE.MeshStandardMaterial({ color: '#e6d8b8', roughness: 0.7 }),
      shell = new THREE.MeshStandardMaterial({ color: '#7a1622', roughness: 0.5 })
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.33, 0.34, 32), [shell, skin, skin])
    drum.rotation.z = Math.PI / 2
    this.davul.add(drum)
    for (const s of [-1, 1]) {
      const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.335, 0.016, 8, 32), new THREE.MeshStandardMaterial({ color: '#8a5c34', roughness: 0.6 }))
      hoop.rotation.y = Math.PI / 2
      hoop.position.x = s * 0.16
      this.davul.add(hoop)
    }
    const d = this.drummer
    this.davul.position.set(d.x - 0.3, d.y + 0.98, d.z)
    this.davul.rotation.y = -Math.PI / 2
    this.zurna = new THREE.Mesh(new THREE.LatheGeometry([[0.004, 0], [0.006, 0.05], [0.012, 0.06], [0.013, 0.28], [0.02, 0.33], [0.052, 0.4], [0.05, 0.4], [0.01, 0.33]].map(([a, b]) => new THREE.Vector2(a, b)), 18), new THREE.MeshStandardMaterial({ color: '#8a4f24', roughness: 0.4, side: THREE.DoubleSide }))
    const q = this.piper
    this.zurna.position.set(q.x - 0.11, q.y + 1.58, q.z)
    this.zurna.rotation.z = Math.PI / 2 + 0.35
    g.add(this.davul, this.zurna)

    // flames: a soft round light each
    const cv = document.createElement('canvas')
    cv.width = cv.height = 64
    const k = cv.getContext('2d')!
    const gr = k.createRadialGradient(32, 32, 0, 32, 32, 32)
    gr.addColorStop(0, 'rgba(255,244,210,1)')
    gr.addColorStop(0.16, 'rgba(255,190,90,.85)')
    gr.addColorStop(0.45, 'rgba(255,120,30,.16)')
    gr.addColorStop(1, 'rgba(255,90,10,0)')
    k.fillStyle = gr
    k.fillRect(0, 0, 64, 64)
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(18 * 3), 3))
    this.flames = new THREE.Points(geo, new THREE.PointsMaterial({ map: new THREE.CanvasTexture(cv), size: 0.5, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }))
    this.flames.frustumCulled = false
    g.add(this.flames)
    scene.add(g)
  }

  /** the free place in the ring */
  place() {
    const a = (8 / 9) * 6.283 + this.turn()
    return { x: this.x + Math.cos(a) * RING, z: this.z + Math.sin(a) * RING }
  }
  private turn() {
    return -this.t * 0.17
  }
  /** `hero` dances along when given */
  update(dt: number, ear: number, hero: Ped | null) {
    this.t += dt
    this.swell = Math.max(0, this.swell - dt * 1.4)
    // curcuna has ten eighths to the bar; the halay is in twice four, a quarter faster
    const n = Math.floor((this.t / BAR) * (this.halay ? 12 : 10))
    if (n !== this.note) {
      this.note = n
      this.sound(n, Math.max(0, 1 - ear / 75) ** 1.5 * 0.8, this.halay ? 'dik-halay' : 'cayda-cira')
    }
    const ph = (this.t / BAR) % 1
    const pos = this.flames.geometry.attributes.position as THREE.BufferAttribute
    const step = (p: Ped, r: Rig, i: number) => {
      const a = (i / 9) * 6.283 + this.turn()
      // two steps to the side, one towards the middle
      const rad = RING - 0.28 * Math.max(0, Math.sin(ph * Math.PI * 2))
      p.x = this.x + Math.cos(a) * rad
      p.z = this.z + Math.sin(a) * rad
      p.y = this.hf.at(p.x, p.z) + 0.215
      const inward = Math.atan2(this.x - p.x, this.z - p.z)
      const want = inward + (this.halay ? 0 : 0.75)
      p.yaw = p.hero ? p.yaw + Math.atan2(Math.sin(want - p.yaw), Math.cos(want - p.yaw)) * Math.min(1, dt * 6) : want
      p.move = 0.55
      if (this.halay) {
        // hands on the neighbours' shoulders, upright, the knees springing on every beat
        const q = (this.t / BAR) * 12 * 0.25 * Math.PI * 2
        r.hand[0] = goal(-0.56, 1.36, 0.02)
        r.hand[1] = goal(0.56, 1.36, 0.02)
        r.roll = Math.sin(q / 2) * 0.05
        r.lean = 0.02
        r.turn = [0, 0]
        r.knee = [0.1 + 0.16 * Math.max(0, Math.sin(q)), 0.1 + 0.16 * Math.max(0, -Math.sin(q))]
        p.y += 0.035 * Math.abs(Math.sin(q))
        r.prop = r.prop2 = undefined
        pos.setXYZ(i * 2, 0, -900, 0)
        pos.setXYZ(i * 2 + 1, 0, -900, 0)
        return
      }
      r.prop = r.prop2 = 'mum'
      dance(r, ph + (i % 2) * 0.5, Math.min(1, this.swell * 1.6) * (0.6 + 0.4 * Math.sin(i)))
      for (const h of [0, 1]) {
        const q = r.hand[h]!
        const cx = Math.cos(p.yaw),
          sx = Math.sin(p.yaw)
        pos.setXYZ(i * 2 + h, p.x + q.x * cx + (q.z + 0.1) * sx, p.y + q.y * p.scale + 0.13 + Math.random() * 0.006, p.z - q.x * sx + (q.z + 0.1) * cx)
      }
    }
    for (let i = 0; i < 8; i++) step(this.dancers[i].p, this.dancers[i].r, i)
    if (hero) {
      this.heroRig.prop = this.heroRig.prop2 = 'mum'
      hero.rig = this.heroRig
      step(hero, this.heroRig, 8)
    } else for (const h of [0, 1]) pos.setXYZ(16 + h, this.x, this.ground - 50, this.z)
    pos.needsUpdate = true
    // drum: the right hand beats, the left holds the thin stick
    const beat = this.halay ? ((this.t / BAR) * 12) % 4 : ph * 10
    const hit = Math.max(0, 1 - Math.min(Math.abs(beat), Math.abs(beat - (this.halay ? 4 : 5)), Math.abs(beat - 10)) * 1.8)
    const D = this.drummer.rig!
    D.hand[0] = goal(-0.42, 1.2 - 0.16 * hit, 0.24 + 0.08 * hit)
    D.hand[1] = goal(0.4, 1.06, 0.26)
    D.headX = 0.1 + 0.08 * hit
    const Z = this.piper.rig!
    Z.hand[0] = goal(-0.05, 1.47, 0.26)
    Z.hand[1] = goal(0.05, 1.42, 0.36)
    Z.headX = -0.05
    Z.roll = Math.sin(this.t * 1.3) * 0.06
    // guests clap on the beat
    const clap = Math.abs(Math.sin(ph * Math.PI * 4))
    for (const p of this.others) {
      p.move = 0
      if (!p.rig) continue
      p.rig.hand[0] = goal(-0.035 - 0.11 * clap, 1.24, 0.34)
      p.rig.hand[1] = goal(0.035 + 0.11 * clap, 1.24, 0.34)
      p.rig.turn = [0.2, 0.2]
    }
  }
  light(night: number) {
    this.bulbs.color.set('#ffd28a').multiplyScalar(0.7 + 2.2 * night)
  }
  dispose() {
    this.scene.remove(this.group)
    const mine = new Set([...this.dancers.map((d) => d.p), this.drummer, this.piper, ...this.others])
    this.peds.troupe = this.peds.troupe.filter((p) => !mine.has(p))
    this.group.traverse((o) => {
      const m = o as THREE.Mesh
      m.geometry?.dispose()
    })
  }
}
