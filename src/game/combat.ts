import * as THREE from 'three'
import type { Particles } from './effects'
import type { GameAudio } from './audio'
import type { Ped, Pedestrians } from './pedestrians'
import type { AICar, TrafficManager } from './traffic'
import type { PhysicsCtx, Vehicle } from './vehicle'
import { clamp } from './util'

export type WeaponId = 'fist' | 'bat' | 'pistol' | 'smg' | 'shotgun' | 'rpg'
export interface WeaponDef {
  id: WeaponId
  n: string
  clip: number // 0 = melee
  rate: number // seconds between shots
  dmg: number
  range: number
  spread: number // radians
  pellets: number
  auto: boolean
  reload: number
  kick: number
  pitch: number
  pack: number // rounds in one ammo pack
}
export const WEAPONS: Record<WeaponId, WeaponDef> = {
  fist: { id: 'fist', n: 'Yumruk', clip: 0, rate: 0.42, dmg: 24, range: 1.7, spread: 0, pellets: 0, auto: false, reload: 0, kick: 0, pitch: 1, pack: 0 },
  bat: { id: 'bat', n: 'Beyzbol sopası', clip: 0, rate: 0.62, dmg: 55, range: 2.1, spread: 0, pellets: 0, auto: false, reload: 0, kick: 0, pitch: 0.8, pack: 0 },
  pistol: { id: 'pistol', n: 'Tabanca', clip: 12, rate: 0.2, dmg: 34, range: 90, spread: 0.012, pellets: 1, auto: false, reload: 1.2, kick: 0.012, pitch: 1.15, pack: 36 },
  smg: { id: 'smg', n: 'Hafif makineli', clip: 30, rate: 0.085, dmg: 20, range: 80, spread: 0.03, pellets: 1, auto: true, reload: 1.7, kick: 0.007, pitch: 1.4, pack: 90 },
  shotgun: { id: 'shotgun', n: 'Pompalı tüfek', clip: 6, rate: 0.85, dmg: 17, range: 34, spread: 0.075, pellets: 9, auto: false, reload: 2.2, kick: 0.045, pitch: 0.65, pack: 18 },
  rpg: { id: 'rpg', n: 'Roketatar', clip: 1, rate: 1.0, dmg: 220, range: 260, spread: 0.004, pellets: 1, auto: false, reload: 2.4, kick: 0.06, pitch: 0.4, pack: 3 },
}
export const WEAPON_ORDER: WeaponId[] = ['fist', 'bat', 'pistol', 'smg', 'shotgun', 'rpg']

export interface CombatHost {
  scene: THREE.Scene
  camera: THREE.PerspectiveCamera
  ctx: PhysicsCtx
  audio: GameAudio
  smoke: Particles
  fire: Particles
  peds: Pedestrians
  traffic: TrafficManager
  player(): Vehicle
  parked(): Vehicle[]
  onFoot(): boolean
  /** hero can use weapons right now (outdoors, no menu open) */
  armed(): boolean
  camYaw(): number
  camPitch(): number
  kick(up: number): void
  shake(k: number): void
  heat(): number
  addHeat(n: number, why: string): void
  explode(v: Vehicle): void
  pay(n: number): void
  notify(t: string, kind?: string): void
  die(): void
  bust(): void
}

interface Rocket {
  m: THREE.Mesh
  p: THREE.Vector3
  d: THREE.Vector3
  t: number
}
interface Cash {
  m: THREE.Mesh
  x: number
  z: number
  n: number
  t: number
}
const MAX_TRACERS = 40
const up = new THREE.Vector3(0, 1, 0)

export class Combat {
  owned = new Set<WeaponId>(['fist', 'bat', 'pistol'])
  clip: Record<string, number> = { pistol: 12, smg: 0, shotgun: 0, rpg: 0 }
  ammo: Record<string, number> = { pistol: 48, smg: 0, shotgun: 0, rpg: 0 }
  cur: WeaponId = 'fist'
  hp = 100
  armor = 0
  firing = false
  aimHeld = false
  hitMark = 0
  /** seconds left in which the hero keeps facing the crosshair after a hip shot */
  private aimT = 0
  private cool = 0
  reloadT = 0
  private pressed = false
  private regenT = 0
  private shotHeat = 0
  private crew = new Map<AICar, Ped[]>()
  private rockets: Rocket[] = []
  private cash: Cash[] = []
  private tracers: { a: THREE.Vector3; b: THREE.Vector3; t: number }[] = []
  private lines: THREE.LineSegments
  private flash: THREE.Mesh
  private flashT = 0
  private arrestT = 0
  private heli: { g: THREE.Group; rotor: THREE.Object3D; tail: THREE.Object3D; beam: THREE.Mesh; x: number; y: number; z: number; vx: number; vz: number; hp: number; cd: number; yaw: number; fall: number } | null = null
  private heliCool = 0

  constructor(private h: CombatHost) {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MAX_TRACERS * 6), 3))
    this.lines = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: '#ffe2a0', transparent: true, opacity: 0.8, toneMapped: false }))
    this.lines.frustumCulled = false
    this.flash = new THREE.Mesh(new THREE.IcosahedronGeometry(0.13, 0), new THREE.MeshBasicMaterial({ color: new THREE.Color(9, 6, 2.4), toneMapped: false }))
    this.flash.visible = false
    h.scene.add(this.lines, this.flash)
  }

  get weapon() {
    return WEAPONS[this.cur]
  }
  get aiming() {
    return this.weapon.clip > 0 && this.h.armed() && (this.aimHeld || this.aimT > 0)
  }

  // ---- inventory ----
  select(id: WeaponId) {
    if (!this.owned.has(id) || id === this.cur) return
    this.cur = id
    this.reloadT = 0
    this.cool = Math.max(this.cool, 0.25)
    this.h.audio.click()
  }
  cycle(dir = 1) {
    const l = WEAPON_ORDER.filter((w) => this.owned.has(w))
    this.select(l[(l.indexOf(this.cur) + dir + l.length) % l.length])
  }
  give(id: WeaponId, rounds: number) {
    this.owned.add(id)
    this.ammo[id] = (this.ammo[id] ?? 0) + rounds
    if (!this.clip[id]) this.reloadNow(id)
  }
  private reloadNow(id: WeaponId) {
    const w = WEAPONS[id]
    const take = Math.min(w.clip - (this.clip[id] ?? 0), this.ammo[id] ?? 0)
    this.clip[id] = (this.clip[id] ?? 0) + take
    this.ammo[id] -= take
  }
  reload() {
    const w = this.weapon
    if (!w.clip || this.reloadT > 0 || this.clip[w.id] >= w.clip || !this.ammo[w.id]) return
    this.reloadT = w.reload
    this.h.audio.click(0.6)
  }
  press() {
    this.firing = true
    this.pressed = true
  }
  release() {
    this.firing = false
  }

  // ---- damage in / out ----
  hurtHero(d: number, x?: number, z?: number) {
    if (this.hp <= 0) return
    const soak = Math.min(this.armor, d * 0.75)
    this.armor -= soak
    this.hp = Math.max(0, this.hp - (d - soak))
    this.regenT = 6
    this.h.shake(Math.min(0.5, d / 40))
    void x
    void z
    if (this.hp <= 0) {
      const hero = this.h.peds.hero
      hero.down = 0
      hero.dead = true
      this.h.die()
    }
  }
  revive() {
    this.hp = 100
    this.h.peds.hero.dead = false
    this.h.peds.hero.down = -1
    this.clearCrews()
    this.firing = this.aimHeld = false
    if (this.heli) this.removeHeli()
  }
  private hurtPed(p: Ped, d: number, dx: number, dz: number, push: number) {
    if (p.down >= 0 || !p.active) return
    p.hp = (p.hp ?? 100) - d
    this.hitMark = p.hp <= 0 ? 0.35 : 0.18
    for (let i = 0; i < 6; i++) this.h.smoke.emit(p.x, p.y + 1.25, p.z, dx * 1.5 + (Math.random() - 0.5) * 1.5, Math.random() * 1.2, dz * 1.5 + (Math.random() - 0.5) * 1.5, 0.12, 0.25, 0.4, 0.35, 0.02, 0.02, 0.75, 2, 5)
    const cop = p.mode === 'cop'
    if (p.thief) {
      // stopping a burglar is not a crime
      if (p.hp <= 0) {
        p.down = 0
        p.vx = dx * push * 0.5
        p.vz = dz * push * 0.5
      } else p.stagger = 0.5
      return
    }
    if (p.hp <= 0) {
      p.down = 0
      p.dead = true
      p.vx = dx * push
      p.vz = dz * push
      this.dropCash(p.x + dx, p.z + dz, cop ? 80 : 15 + Math.floor(Math.random() * 110))
      if (cop) {
        this.ammo.pistol += 12
        this.h.notify('Polisin şarjörünü aldın · +12 tabanca mermisi')
      }
      this.h.addHeat(cop ? 1.3 : 0.8, cop ? 'Polis memuru vuruldu' : 'Bir vatandaş saldırıya uğradı')
    } else {
      p.stagger = 0.35
      if (!cop) {
        // some people hit back, most run for it
        p.mode = p.mode === 'fight' || (push < 4 && !p.female && Math.random() < 0.45) ? 'fight' : 'flee'
        p.mt = 0
      }
      this.h.addHeat(cop ? 0.9 : 0.3, cop ? 'Polise saldırdın' : 'Darp ihbarı')
    }
  }
  panic(x: number, z: number, r: number) {
    for (const p of this.h.peds.crowd()) {
      if (p.mode === 'cop' || p.mode === 'fight' || p.down >= 0) continue
      if (Math.hypot(p.x - x, p.z - z) < r) {
        if (p.mode !== 'flee') p.mt = 0
        p.mode = 'flee'
        p.tx = x
        p.tz = z
      }
    }
    for (const a of this.h.traffic.cars) if (a.v.group.visible && Math.hypot(a.v.x - x, a.v.z - z) < r) a.cruise = 1.9
  }
  private hurtCar(v: Vehicle, d: number) {
    if (v.dead) return
    v.damage(d)
    if (v.hp <= 0) this.blowUp(v)
  }
  private blowUp(v: Vehicle) {
    if (v.dead) return
    v.hp = 0
    this.h.explode(v)
    this.blast(v.x, v.y + 0.8, v.z, 8, 130, v)
  }
  /** explosion at a point: fireball, shockwave damage, chain reactions */
  blast(x: number, y: number, z: number, r: number, dmg: number, skip?: Vehicle) {
    const { fire, smoke, audio } = this.h
    for (let i = 0; i < 50; i++) {
      const a = Math.random() * 6.283,
        s = 3 + Math.random() * 11
      fire.emit(x, y, z, Math.cos(a) * s, Math.random() * 11, Math.sin(a) * s, 1.2 + Math.random() * 1.8, 3.5, 0.35 + Math.random() * 0.6, 1, 0.5 + Math.random() * 0.35, 0.14, 0.95, 2, 3)
    }
    for (let i = 0; i < 26; i++) smoke.emit(x, y + 0.6, z, (Math.random() - 0.5) * 8, 1 + Math.random() * 7, (Math.random() - 0.5) * 8, 2.2, 3.5, 2 + Math.random() * 2.5, 0.09, 0.085, 0.08, 0.75, 0.8, -1)
    audio.boom()
    const hero = this.h.peds.hero
    const f = this.h.onFoot() ? hero : this.h.player()
    this.h.shake(clamp(1.3 - Math.hypot(f.x - x, f.z - z) / 60, 0, 1))
    for (const p of this.h.peds.crowd()) {
      const d = Math.hypot(p.x - x, p.z - z)
      if (d < r) this.hurtPed(p, dmg * (1.25 - d / r), (p.x - x) / (d || 1), (p.z - z) / (d || 1), 9)
    }
    if (this.h.onFoot()) {
      const d = Math.hypot(hero.x - x, hero.z - z)
      if (d < r) this.hurtHero(dmg * 0.75 * (1 - d / r))
    }
    for (const v of this.cars()) {
      if (v === skip || v.dead) continue
      const d = Math.hypot(v.x - x, v.z - z)
      if (d > r + 1) continue
      const k = 1 - d / (r + 1)
      v.vx += ((v.x - x) / (d || 1)) * 9 * k
      v.vz += ((v.z - z) / (d || 1)) * 9 * k
      v.omega += (Math.random() - 0.5) * 4 * k
      v.damage(dmg * k * 0.9)
      // neighbours go up a moment later, so chains read as a sequence
      if (v.hp <= 0) setTimeout(() => this.blowUp(v), 180 + Math.random() * 380)
    }
    this.panic(x, z, 90)
  }
  private cars(): Vehicle[] {
    const out = this.h.traffic.all().filter((a) => a.v.group.visible).map((a) => a.v)
    out.push(this.h.player(), ...this.h.parked())
    return out
  }

  // ---- shooting ----
  /** nearest thing along a ray: person, car, helicopter, wall or ground */
  private cast(o: THREE.Vector3, d: THREE.Vector3, range: number, from: number, byCop: boolean) {
    let t = range
    let ped: Ped | null = null,
      car: Vehicle | null = null,
      heli = false,
      wall = false
    const flat = Math.hypot(d.x, d.z) || 1e-4
    const test = (px: number, pz: number, r: number, y0: number, y1: number): number => {
      const rx = px - o.x,
        rz = pz - o.z
      const along = (rx * d.x + rz * d.z) / flat
      const off = Math.abs(rx * d.z - rz * d.x) / flat
      if (along <= 0 || off > r) return -1
      const tt = (along - Math.sqrt(r * r - off * off)) / flat
      const y = o.y + d.y * tt
      return y > y0 && y < y1 && tt > from ? tt : -1
    }
    if (!byCop)
      for (const p of this.h.peds.crowd()) {
        if (p.down >= 0) continue
        const q = test(p.x, p.z, 0.42, p.y - 0.1, p.y + 1.85)
        if (q > 0 && q < t) ((t = q), (ped = p))
      }
    const own = this.h.onFoot() ? null : this.h.player()
    for (const v of this.cars()) {
      if (byCop ? v !== own : v === own) continue
      if (Math.hypot(v.x - o.x, v.z - o.z) > t + 6) continue
      for (const off of v.offsets) {
        const q = test(v.x + Math.sin(v.psi) * off, v.z + Math.cos(v.psi) * off, v.radius, v.y - 0.2, v.y + v.spec.height)
        if (q > 0 && q < t) ((t = q), (car = v), (ped = null))
      }
    }
    if (this.heli && !byCop && !this.heli.fall) {
      const e = this.heli
      const rel = new THREE.Vector3(e.x, e.y, e.z).sub(o)
      const al = rel.dot(d)
      if (al > from && al < t && rel.addScaledVector(d, -al).length() < 2.4) ((t = al), (heli = true), (ped = null), (car = null))
    }
    // world: buildings are marched, terrain is sampled
    const b = this.h.ctx.buildings,
      hf = this.h.ctx.hf
    for (let s = Math.max(0.4, from); s < t; s += 0.7) {
      const x = o.x + d.x * s,
        y = o.y + d.y * s,
        z = o.z + d.z * s
      const g = hf.at(x, z)
      if (y < g || (y < g + 16 && b.insideAny(x, z))) {
        t = s
        wall = true
        ped = null
        car = null
        heli = false
        break
      }
    }
    return { t, ped: ped as Ped | null, car: car as Vehicle | null, heli, wall }
  }

  private muzzle(p: Ped, yaw: number) {
    return new THREE.Vector3(p.x + Math.sin(yaw) * 0.85 - Math.cos(yaw) * 0.2, p.y + 1.42, p.z + Math.cos(yaw) * 0.85 + Math.sin(yaw) * 0.2)
  }
  private tracer(a: THREE.Vector3, b: THREE.Vector3) {
    if (this.tracers.length >= MAX_TRACERS) this.tracers.shift()
    this.tracers.push({ a: a.clone(), b, t: 0.06 })
  }
  private impact(p: THREE.Vector3, metal: boolean) {
    for (let i = 0; i < (metal ? 7 : 5); i++) {
      if (metal) this.h.fire.emit(p.x, p.y, p.z, (Math.random() - 0.5) * 6, Math.random() * 4, (Math.random() - 0.5) * 6, 0.08, 0, 0.25 + Math.random() * 0.2, 1, 0.8, 0.4, 1, 1, 9)
      else this.h.smoke.emit(p.x, p.y, p.z, (Math.random() - 0.5) * 1.6, Math.random() * 1.6, (Math.random() - 0.5) * 1.6, 0.15, 0.9, 0.6, 0.6, 0.56, 0.5, 0.5, 2, 1)
    }
  }

  /** direction of the shot: through the crosshair, with a light pull towards a nearby target */
  private aimDir(from: THREE.Vector3, cone: number): { o: THREE.Vector3; d: THREE.Vector3; min: number } {
    const cam = this.h.camera
    const d = cam.getWorldDirection(new THREE.Vector3())
    const o = cam.position.clone()
    let best: THREE.Vector3 | null = null,
      ba = cone
    const tryT = (x: number, y: number, z: number, max: number) => {
      const v = new THREE.Vector3(x, y, z).sub(o)
      const l = v.length()
      if (l > max) return
      const a = v.angleTo(d)
      if (a < ba) ((ba = a), (best = new THREE.Vector3(x, y, z)))
    }
    for (const p of this.h.peds.crowd()) if (p.down < 0) tryT(p.x, p.y + 1.15, p.z, 60)
    if (this.heli) tryT(this.heli.x, this.heli.y, this.heli.z, 160)
    if (best) return { o: from, d: (best as THREE.Vector3).clone().sub(from).normalize(), min: 0 }
    return { o, d, min: Math.hypot(from.x - o.x, from.z - o.z) }
  }

  private shoot(w: WeaponDef) {
    const hero = this.h.peds.hero
    const yaw = this.h.camYaw()
    hero.yaw = yaw
    const mz = this.muzzle(hero, yaw)
    this.clip[w.id]--
    this.aimT = 0.9
    this.h.audio.shot(w.pitch, w.id === 'shotgun' || w.id === 'rpg' ? 1 : 0.65)
    this.flash.position.copy(mz)
    this.flash.scale.setScalar(0.7 + Math.random() * 0.8)
    this.flashT = 0.045
    this.h.kick(w.kick * (0.7 + Math.random() * 0.6))
    const { o, d, min } = this.aimDir(mz, this.aimHeld ? 0.035 : 0.14)
    if (w.id === 'rpg') {
      const c = this.cast(o, d, w.range, min, false)
      const hit = o.clone().addScaledVector(d, c.t)
      const m = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.6, 8).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#4a5a3a' }))
      const dir = hit.sub(mz).normalize()
      this.h.scene.add(m)
      this.rockets.push({ m, p: mz.clone(), d: dir, t: 0 })
    } else
      for (let i = 0; i < w.pellets; i++) {
        const sp = w.spread * (this.aimHeld ? 0.6 : 1.2)
        const dd = d.clone().add(new THREE.Vector3((Math.random() - 0.5) * 2 * sp, (Math.random() - 0.5) * 2 * sp, (Math.random() - 0.5) * 2 * sp)).normalize()
        const c = this.cast(o, dd, w.range, min, false)
        const end = o.clone().addScaledVector(dd, c.t)
        if (i % 2 === 0) this.tracer(mz, end)
        if (c.ped) {
          const head = end.y > c.ped.y + 1.48 * c.ped.scale
          this.hurtPed(c.ped, w.dmg * (head ? 3 : 1), dd.x, dd.z, 5)
        } else if (c.car) {
          this.hurtCar(c.car, w.dmg * 0.32)
          this.impact(end, true)
          this.hitMark = Math.max(this.hitMark, 0.1)
        } else if (c.heli && this.heli) {
          this.heli.hp -= w.dmg
          this.hitMark = 0.15
          this.impact(end, true)
          this.heliDown()
        } else if (c.wall) this.impact(end, false)
      }
    this.panic(hero.x, hero.z, 55)
    if (this.shotHeat <= 0) {
      this.shotHeat = 5
      this.h.addHeat(0.35, 'Silah sesi ihbar edildi')
    }
  }

  private swing(w: WeaponDef) {
    const hero = this.h.peds.hero
    hero.punch = 0
    hero.punchArm = w.id === 'bat' ? -1 : -(hero.punchArm ?? 1)
    this.h.audio.whoosh()
    // step in towards the nearest target in front
    let best: Ped | null = null,
      bd = w.range + 0.7
    for (const p of this.h.peds.crowd()) {
      if (p.down >= 0) continue
      const dx = p.x - hero.x,
        dz = p.z - hero.z
      const d = Math.hypot(dx, dz)
      if (d > bd) continue
      const a = Math.abs(Math.atan2(Math.sin(Math.atan2(dx, dz) - hero.yaw), Math.cos(Math.atan2(dx, dz) - hero.yaw)))
      if (a > 1.5) continue
      bd = d
      best = p
    }
    const t = best
    if (t) hero.yaw = Math.atan2(t.x - hero.x, t.z - hero.z)
    setTimeout(() => {
      if (this.hp <= 0 || !this.h.onFoot()) return
      if (t && Math.hypot(t.x - hero.x, t.z - hero.z) < w.range + 0.6) {
        const l = Math.hypot(t.x - hero.x, t.z - hero.z) || 1
        this.h.audio.punch(w.id === 'bat' ? 1 : 0.6)
        this.h.shake(0.18)
        this.hurtPed(t, w.dmg * (0.85 + Math.random() * 0.4), (t.x - hero.x) / l, (t.z - hero.z) / l, w.id === 'bat' ? 3.8 : 2.4)
        this.panic(hero.x, hero.z, 14)
        return
      }
      const fx = hero.x + Math.sin(hero.yaw) * 1,
        fz = hero.z + Math.cos(hero.yaw) * 1
      for (const v of this.cars()) {
        if (Math.hypot(v.x - fx, v.z - fz) > v.spec.length / 2 + 0.8 || v.dead) continue
        const lx = (fx - v.x) * Math.cos(v.psi) - (fz - v.z) * Math.sin(v.psi)
        if (Math.abs(lx) > v.spec.width / 2 + 0.7) continue
        this.h.audio.punch(1)
        this.hurtCar(v, w.dmg * 0.12)
        this.impact(new THREE.Vector3(fx, hero.y + 1, fz), true)
        break
      }
    }, 150)
  }

  private dropCash(x: number, z: number, n: number) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.1, 0.18), new THREE.MeshStandardMaterial({ color: '#5fae6a', emissive: '#2fae55', emissiveIntensity: 0.9 }))
    this.h.scene.add(m)
    this.cash.push({ m, x, z, n, t: 0 })
  }

  // ---- police on foot ----
  private clearCrews() {
    for (const [a, l] of this.crew) {
      a.hold = false
      for (const p of l) p.active = false
    }
    this.crew.clear()
    this.h.peds.cops = []
  }
  private police(dt: number) {
    const heat = this.h.heat()
    const foot = this.h.onFoot()
    const hero = this.h.peds.hero
    const v = this.h.player()
    const tx = foot ? hero.x : v.x,
      tz = foot ? hero.z : v.z
    const tsp = foot ? hero.move : v.speed
    if (heat < 1) {
      if (this.crew.size) this.clearCrews()
      this.arrestT = 0
      return
    }
    // officers step out once their car is close and the suspect is on foot or stopped
    for (const a of this.h.traffic.police) {
      const d = Math.hypot(a.v.x - tx, a.v.z - tz)
      const out = this.crew.get(a)
      const jammed = d < 90 && (a.reverseT > 0 || a.stuck > 0.8) // no way through by car: go on foot
      if (!out && !a.v.dead && ((d < 34 && a.v.speed < 16) || jammed) && (foot || tsp < 3)) a.hold = true
      if (a.hold && !out && a.v.speed < 1.5) {
        const crew: Ped[] = []
        for (const s of [-1, 1]) {
          const x = a.v.x + Math.cos(a.v.psi) * s * 1.7,
            z = a.v.z - Math.sin(a.v.psi) * s * 1.7
          if (!this.h.ctx.buildings.insideAny(x, z, 0.4)) crew.push(this.h.peds.addCop(x, z))
        }
        this.crew.set(a, crew)
      }
      if (a.hold && !out && d > 100) a.hold = false
      if (out) {
        const alive = out.filter((p) => p.active && p.down < 0)
        const far = alive.length ? Math.min(...alive.map((p) => Math.hypot(p.x - tx, p.z - tz))) : 1e9
        if ((alive.length && far > 100) || a.v.dead) {
          // back into the car and after the suspect
          for (const p of alive) p.active = false
          a.hold = !!a.v.dead
          this.crew.delete(a)
        }
      }
    }
    let arrest = false
    for (const l of this.crew.values())
      for (const p of l) {
        if (!p.active || p.down >= 0) {
          p.aim = undefined
          continue
        }
        const dx = tx - p.x,
          dz = tz - p.z,
          d = Math.hypot(dx, dz) || 1
        p.tx = tx
        p.tz = tz
        const lethal = heat >= 2
        const keep = lethal ? 9 + (p.phase % 5) : 1.2
        p.stop = keep
        p.speed = d > keep + 4 ? 5.4 : 3.6
        if (!lethal && foot && d < 1.9) arrest = true
        p.aim = lethal && d < 38 ? 0 : undefined
        if (!lethal || this.hp <= 0) continue
        p.cd = (p.cd ?? 0.8 + Math.random()) - dt
        if (d < 38 && p.cd <= 0) {
          p.cd = 0.75 + Math.random() * 1.1 - heat * 0.08
          const m = this.muzzle(p, Math.atan2(dx, dz))
          const dir = new THREE.Vector3(tx, (foot ? hero.y + 1.1 : v.y + 0.8), tz).sub(m)
          const dist = dir.length()
          dir.normalize()
          const c = this.cast(m, dir, dist, 0, true)
          if (c.wall && c.t < dist - 1) continue // no line of sight
          this.h.audio.shot(1.1, 0.4 * clamp(1 - d / 70, 0.2, 1))
          this.h.fire.emit(m.x, m.y, m.z, 0, 0, 0, 0.5, 0, 0.06, 1, 0.8, 0.4, 1, 1, 0)
          const chance = clamp(0.62 - d * 0.011 - (tsp > 4 ? 0.2 : 0), 0.1, 0.6)
          const hit = Math.random() < chance
          const end = m.clone().addScaledVector(dir, dist)
          if (!hit) end.add(new THREE.Vector3((Math.random() - 0.5) * 2, Math.random(), (Math.random() - 0.5) * 2))
          this.tracer(m, end)
          if (hit) {
            if (foot) this.hurtHero(6 + Math.random() * 5)
            else this.hurtCar(v, 2.2)
          }
        }
      }
    this.arrestT = arrest ? this.arrestT + dt : Math.max(0, this.arrestT - dt)
    if (this.arrestT > 1.5) {
      this.arrestT = 0
      this.h.bust()
    }
  }

  // ---- police helicopter (4+ stars) ----
  private makeHeli(x: number, z: number) {
    const g = new THREE.Group()
    const navy = new THREE.MeshStandardMaterial({ color: '#16305e', roughness: 0.35, metalness: 0.4 })
    const wh = new THREE.MeshStandardMaterial({ color: '#e9edf2', roughness: 0.4 })
    const dk = new THREE.MeshStandardMaterial({ color: '#15181c', roughness: 0.5 })
    const gl = new THREE.MeshStandardMaterial({ color: '#0d1a26', roughness: 0.05, metalness: 0.9 })
    const add = (geo: THREE.BufferGeometry, m: THREE.Material, px: number, py: number, pz: number, par: THREE.Object3D = g) => {
      const q = new THREE.Mesh(geo, m)
      q.position.set(px, py, pz)
      q.castShadow = true
      par.add(q)
      return q
    }
    add(new THREE.SphereGeometry(1, 20, 14).scale(1.05, 1.05, 2.1), navy, 0, 0, 0)
    add(new THREE.SphereGeometry(0.96, 18, 12).scale(1, 0.9, 1.2), gl, 0, 0.12, 1.05)
    add(new THREE.BoxGeometry(2.12, 0.28, 2.6), wh, 0, -0.25, -0.2)
    add(new THREE.CylinderGeometry(0.16, 0.42, 4.4, 10).rotateX(-Math.PI / 2), navy, 0, 0.25, -3.6)
    add(new THREE.BoxGeometry(0.1, 1.3, 0.8), wh, 0, 0.8, -5.7)
    add(new THREE.BoxGeometry(1.8, 0.06, 0.5), navy, 0, 0.35, -5.2)
    for (const s of [-1, 1]) {
      add(new THREE.CylinderGeometry(0.05, 0.05, 3.2, 6).rotateX(Math.PI / 2), dk, s * 0.95, -1.4, 0.1)
      for (const q of [-0.7, 0.8]) add(new THREE.CylinderGeometry(0.04, 0.04, 0.8, 5), dk, s * 0.9, -1.05, q)
    }
    add(new THREE.CylinderGeometry(0.1, 0.14, 0.6, 8), dk, 0, 1.2, 0)
    const rotor = new THREE.Group()
    rotor.position.y = 1.5
    g.add(rotor)
    for (let i = 0; i < 2; i++) add(new THREE.BoxGeometry(9.6, 0.04, 0.26).rotateY((i * Math.PI) / 2), dk, 0, 0, 0, rotor)
    const tail = new THREE.Group()
    tail.position.set(0.16, 0.8, -5.8)
    g.add(tail)
    add(new THREE.BoxGeometry(0.03, 1.7, 0.14), dk, 0, 0, 0, tail)
    // searchlight: an additive cone, so no extra scene light is needed
    const beam = new THREE.Mesh(new THREE.ConeGeometry(1, 1, 24, 1, true).translate(0, -0.5, 0), new THREE.MeshBasicMaterial({ color: '#dfeaff', transparent: true, opacity: 0.09, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true }))
    this.h.scene.add(g, beam)
    const a = Math.random() * 6.28
    this.heli = { g, rotor, tail, beam, x: x + Math.cos(a) * 160, y: this.h.ctx.hf.at(x, z) + 60, z: z + Math.sin(a) * 160, vx: 0, vz: 0, hp: 420, cd: 2, yaw: 0, fall: 0 }
    this.h.notify('Polis helikopteri havalandı!', 'bad')
  }
  private removeHeli() {
    if (!this.heli) return
    this.h.scene.remove(this.heli.g, this.heli.beam)
    this.h.audio.rotor(0)
    this.heli = null
  }
  private heliDown() {
    const e = this.heli
    if (!e || e.hp > 0 || e.fall) return
    e.fall = 0.01
    e.beam.visible = false
    this.h.addHeat(0.6, 'Helikopter düşürüldü')
    this.h.notify('Helikopteri düşürdün!', 'good')
    this.h.pay(1500)
    for (let i = 0; i < 40; i++) this.h.fire.emit(e.x, e.y, e.z, (Math.random() - 0.5) * 12, Math.random() * 8, (Math.random() - 0.5) * 12, 1.5, 2, 0.7, 1, 0.6, 0.15, 0.9, 1, 4)
    this.h.audio.boom()
  }
  private updateHeli(dt: number) {
    const foot = this.h.onFoot()
    const f = foot ? this.h.peds.hero : this.h.player()
    this.heliCool -= dt
    if (!this.heli) {
      if (this.h.heat() >= 4 && this.heliCool <= 0) this.makeHeli(f.x, f.z)
      return
    }
    const e = this.heli
    const gy = this.h.ctx.hf.at(e.x, e.z)
    const dx = f.x - e.x,
      dz = f.z - e.z,
      d = Math.hypot(dx, dz) || 1
    if (e.fall) {
      e.fall += dt
      e.y -= (3 + e.fall * 9) * dt
      e.yaw += 5 * dt
      e.x += e.vx * dt
      e.z += e.vz * dt
      this.h.smoke.emit(e.x, e.y, e.z, 0, 2, 0, 1.4, 2.5, 2, 0.07, 0.07, 0.07, 0.8, 0.8, -1)
      if (e.y < gy + 1.2) {
        const { x, z } = e
        this.heliCool = 45
        this.removeHeli()
        this.blast(x, gy + 1, z, 11, 150)
        return
      }
    } else {
      if (this.h.heat() < 4) {
        // stand down: climb away, then despawn
        e.y += 9 * dt
        e.vx = damp2(e.vx, -(dx / d) * 30, dt)
        e.vz = damp2(e.vz, -(dz / d) * 30, dt)
        if (d > 320) return this.removeHeli()
      } else {
        // orbit the suspect
        const want = 38
        const rx = dx / d,
          rz = dz / d
        const pull = clamp((d - want) * 0.6, -14, 42)
        e.vx = damp2(e.vx, rx * pull - rz * 9, dt)
        e.vz = damp2(e.vz, rz * pull + rx * 9, dt)
        const ty = this.h.ctx.hf.at(f.x, f.z) + 46
        e.y += clamp(ty - e.y, -9, 9) * dt
        e.cd -= dt
        if (e.cd <= 0 && d < 90) {
          e.cd = 0.35 + Math.random() * (Math.random() < 0.3 ? 2.4 : 0.3)
          const o = new THREE.Vector3(e.x, e.y - 1, e.z)
          const to = new THREE.Vector3(f.x + (Math.random() - 0.5) * 3, this.h.ctx.hf.at(f.x, f.z) + 0.7, f.z + (Math.random() - 0.5) * 3)
          this.tracer(o, to)
          this.impact(to, false)
          this.h.audio.shot(0.9, 0.35)
          const moving = foot ? this.h.peds.hero.move > 4 : this.h.player().speed > 12
          if (Math.random() < (moving ? 0.16 : 0.34)) {
            if (foot) this.hurtHero(8)
            else this.hurtCar(this.h.player(), 2.5)
          }
        }
      }
      e.x += e.vx * dt
      e.z += e.vz * dt
      const ty = Math.atan2(dx, dz)
      e.yaw += Math.atan2(Math.sin(ty - e.yaw), Math.cos(ty - e.yaw)) * Math.min(1, 2.5 * dt)
      const by = e.y - 1.2,
        L = Math.hypot(d, by - gy)
      e.beam.position.set(e.x, by, e.z)
      e.beam.scale.set(L * 0.13, L, L * 0.13)
      e.beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), new THREE.Vector3(dx, gy - by, dz).normalize())
    }
    const fw = e.vx * Math.sin(e.yaw) + e.vz * Math.cos(e.yaw)
    e.g.position.set(e.x, e.y, e.z)
    e.g.rotation.set(clamp(fw * 0.012, -0.3, 0.3), e.yaw, 0, 'YXZ')
    e.rotor.rotation.y += 34 * dt
    e.tail.rotation.x += 40 * dt
    this.h.audio.rotor(clamp(1 - Math.hypot(d, e.y - gy) / 260, 0, 1) * 0.5)
  }

  /** street brawlers: walk up and trade punches */
  private brawl(dt: number) {
    const hero = this.h.peds.hero
    for (const p of this.h.peds.crowd()) {
      if (p.mode !== 'fight' || p.down >= 0) continue
      if (!this.h.onFoot() || this.hp <= 0 || Math.hypot(p.x - hero.x, p.z - hero.z) > 30) {
        p.mode = 'flee'
        p.mt = 0
        p.tx = hero.x
        p.tz = hero.z
        continue
      }
      p.tx = hero.x
      p.tz = hero.z
      p.stop = 1.15
      p.speed = 3.9
      p.cd = (p.cd ?? 0.6) - dt
      if (p.cd <= 0 && Math.hypot(p.x - hero.x, p.z - hero.z) < 1.7 && !(p.stagger && p.stagger > 0)) {
        p.cd = 0.9 + Math.random() * 0.8
        p.punch = 0
        p.punchArm = -(p.punchArm ?? 1)
        this.h.audio.punch(0.45)
        this.hurtHero(5 + Math.random() * 5)
      }
    }
  }

  update(dt: number) {
    const hero = this.h.peds.hero
    const armed = this.h.armed() && this.hp > 0
    this.cool -= dt
    this.aimT -= dt
    this.shotHeat -= dt
    this.hitMark -= dt
    if (this.regenT > 0) this.regenT -= dt
    else if (this.hp > 0 && this.hp < 100) this.hp = Math.min(100, this.hp + dt * 7)
    const w = this.weapon
    if (this.reloadT > 0) {
      this.reloadT -= dt
      if (this.reloadT <= 0) {
        this.reloadNow(w.id)
        this.h.audio.click(1.3)
      }
    }
    if (armed && (this.pressed || (this.firing && (w.auto || !w.clip))) && this.cool <= 0 && this.reloadT <= 0) {
      if (!w.clip) {
        this.cool = w.rate
        this.swing(w)
      } else if (this.clip[w.id] > 0) {
        this.cool = w.rate
        this.shoot(w)
      } else if (this.ammo[w.id] > 0) this.reload()
      else {
        this.cool = 0.3
        this.h.audio.click()
        if (this.pressed) this.h.notify(`${w.n} mermisi bitti · Av Bayii'nden alabilirsin`, 'bad')
      }
    }
    this.pressed = false
    hero.gun = this.h.onFoot() && !(this.h.armed() === false) ? (w.id === 'fist' ? undefined : w.id) : undefined
    hero.aim = this.aiming && armed && this.reloadT <= 0 ? this.h.camPitch() : undefined
    hero.aim2 = w.id !== 'pistol'

    this.police(dt)
    this.brawl(dt)
    this.updateHeli(dt)

    // rockets
    for (let i = this.rockets.length - 1; i >= 0; i--) {
      const r = this.rockets[i]
      r.t += dt
      const step = 62 * dt
      let near = false
      if (this.heli && !this.heli.fall) {
        // mild guidance: a rocket fired roughly at the helicopter bends towards it
        const to = new THREE.Vector3(this.heli.x, this.heli.y, this.heli.z).sub(r.p)
        const l = to.length()
        near = l < step + 3
        to.divideScalar(l || 1)
        if (to.angleTo(r.d) < 0.5) r.d.lerp(to, Math.min(1, 5 * dt)).normalize()
      }
      const c = this.cast(r.p, r.d, step + 0.3, 0, false)
      r.p.addScaledVector(r.d, Math.min(step, c.t))
      r.m.position.copy(r.p)
      r.m.lookAt(r.p.clone().add(r.d))
      for (let k = 0; k < 2; k++) this.h.smoke.emit(r.p.x, r.p.y, r.p.z, (Math.random() - 0.5) * 0.6, 0.3, (Math.random() - 0.5) * 0.6, 0.25, 1.1, 1.1, 0.75, 0.75, 0.75, 0.5, 1, -0.2)
      this.h.fire.emit(r.p.x, r.p.y, r.p.z, 0, 0, 0, 0.5, 0, 0.08, 1, 0.7, 0.3, 1, 1, 0)
      if (near || c.t < step + 0.3 || r.t > 4.5) {
        this.h.scene.remove(r.m)
        this.rockets.splice(i, 1)
        if ((near || c.heli) && this.heli) {
          this.heli.hp = 0
          this.heliDown()
        }
        if (c.car) c.car.damage(200)
        const direct = c.car
        this.blast(r.p.x, r.p.y, r.p.z, 9, WEAPONS.rpg.dmg)
        if (direct && !direct.dead) this.blowUp(direct)
        this.h.addHeat(0.7, 'Patlama ihbarı')
      }
    }
    // tracers + flash
    const pos = this.lines.geometry.attributes.position as THREE.BufferAttribute
    this.tracers = this.tracers.filter((t) => (t.t -= dt) > 0)
    this.tracers.forEach((t, i) => {
      pos.setXYZ(i * 2, t.a.x, t.a.y, t.a.z)
      pos.setXYZ(i * 2 + 1, t.b.x, t.b.y, t.b.z)
    })
    pos.needsUpdate = true
    this.lines.geometry.setDrawRange(0, this.tracers.length * 2)
    this.lines.visible = this.tracers.length > 0
    this.flashT -= dt
    this.flash.visible = this.flashT > 0
    // cash on the ground
    for (let i = this.cash.length - 1; i >= 0; i--) {
      const c = this.cash[i]
      c.t += dt
      c.m.position.set(c.x, this.h.ctx.hf.at(c.x, c.z) + 0.45 + Math.sin(c.t * 3) * 0.06, c.z)
      c.m.quaternion.setFromAxisAngle(up, c.t * 2)
      const got = this.h.onFoot() && c.t > 0.5 && Math.hypot(hero.x - c.x, hero.z - c.z) < 1.4
      if (got) {
        this.h.pay(c.n)
        this.h.notify(`₺${c.n} buldun`, 'good')
      }
      if (got || c.t > 40) {
        this.h.scene.remove(c.m)
        c.m.geometry.dispose()
        this.cash.splice(i, 1)
      }
    }
  }
}
const damp2 = (a: number, b: number, dt: number) => a + (b - a) * (1 - Math.exp(-1.6 * dt))
