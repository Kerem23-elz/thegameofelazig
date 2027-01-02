import * as THREE from 'three'
import { SPECS } from './carmodel'
import type { Game } from './engine'
import { DEFAULT_LOOK, populateCar, type Look } from './humans'
import type { Ped } from './pedestrians'
import { textSprite } from './signage'
import { clamp, damp } from './util'
import { Vehicle, collideVehicles } from './vehicle'
import { cleanCode, newCode, Room, type Data, type RoomEnd } from '../net/room'

const VERSION = 1
const COLORS = ['#ffd166', '#2de2ff', '#ff7aa8', '#8dff8a', '#ffa24a', '#b79bff', '#ff6a5c', '#5cf0c8']
/** ready-made phrases only: nobody can type to a stranger */
export const PHRASES = ['Selam gakgoş!', 'Beni takip et', 'Yarışalım mı?', 'Harput’a çıkalım', 'Hazar’a gidelim', 'Bekle geliyorum', 'Helal olsun!', 'Eyvallah, görüşürüz'] as const
const F = { foot: 1, brake: 2, lights: 4, hidden: 8 }

export interface Friend {
  id: number
  name: string
  color: string
  dist: number
}
export interface MultiHud {
  state: 'off' | 'joining' | 'on'
  code: string
  open: boolean
  host: boolean
  me: string
  friends: Friend[]
}

interface Remote {
  id: number
  name: string
  car: string
  mods: { paint: string | null; rim: string | null; tint: number; spoiler: number; neon: string | null }
  look: Look
  v: Vehicle | null
  ped: Ped
  tag: THREE.Sprite
  bubble: THREE.Sprite | null
  bubbleT: number
  /** last report and when it came */
  s: { x: number; z: number; psi: number; vx: number; vz: number; steer: number; f: number } | null
  at: number
  lights: boolean
  /** cars that start on the same spot pass through each other until they are clear */
  solid: boolean
}

const num = (v: unknown, lo: number, hi: number, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? clamp(v, lo, hi) : d)
const hex = (v: unknown) => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v : null)
export function cleanName(v: unknown): string {
  const s = String(typeof v === 'string' ? v : '')
    .normalize('NFC')
    .replace(/[^\p{L}\p{N} _-]/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 14)
    .trim()
  return s || 'Gakgoş'
}
function cleanLook(v: unknown): Look {
  const o = (v ?? {}) as Record<string, unknown>
  const c = (k: 'skin' | 'hair' | 'shirt' | 'pants' | 'shoe') => hex(o[k]) ?? DEFAULT_LOOK[k]
  return {
    skin: c('skin'),
    hair: c('hair'),
    shirt: c('shirt'),
    pants: c('pants'),
    shoe: c('shoe'),
    style: Math.round(num(o.style, 0, 7)),
    beard: o.beard === true,
    female: o.female === true,
    height: num(o.height, 0.9, 1.12, 1),
    ...(typeof o.scarf === 'number' && o.scarf >= 0 ? { scarf: Math.round(num(o.scarf, 0, 7)) } : {}),
    build: num(o.build, 0.86, 1.2, 1),
    ...(o.trim !== undefined ? { trim: Math.round(num(o.trim, 0, 4)) } : {}),
    ...(hex(o.eye) ? { eye: hex(o.eye)! } : {}),
    ...(hex(o.jacket) ? { jacket: hex(o.jacket)! } : {}),
    ...(o.sleeves === false ? { sleeves: false } : {}),
    ...(o.gakgos === true ? { gakgos: true } : {}),
    ...(typeof o.kit === 'number' ? { kit: Math.round(num(o.kit, 0, 1)) } : {}),
  }
}
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
const r2 = (v: number) => Math.round(v * 100) / 100

const WHY: Record<RoomEnd, string> = {
  taken: 'Bu kod kullanılıyor, yeniden dene',
  absent: 'Oda bulunamadı. Kodu ve oda sahibinin içeride olduğunu kontrol et',
  full: 'Oda dolu',
  lost: 'Oda kapandı: bağlantı koptu ya da oda sahibi ayrıldı',
  blocked: 'Bağlantı kurulamadı. İnternetini ya da ağ engelini kontrol et',
  version: 'Oyun sürümleri farklı. İkiniz de sayfayı yenileyin',
}

export class Multi {
  hud: MultiHud = { state: 'off', code: '', open: false, host: false, me: '', friends: [] }
  private room: Room | null = null
  private others = new Map<number, Remote>()
  private group = new THREE.Group()
  private tick = 0
  private slow = 0
  private lastCar = ''
  private lastLook = ''
  private lastSay = 0
  private said = new Map<number, number>()
  private hudT = 0

  constructor(private g: Game) {
    g.scene.add(this.group)
    this.hud.me = cleanName(localStorage.getItem('elazig:ad') || 'Gakgoş' + (10 + Math.floor(Math.random() * 90)))
    window.addEventListener('pagehide', () => this.room?.close())
  }

  setName(n: string) {
    this.hud.me = cleanName(n)
    try {
      localStorage.setItem('elazig:ad', this.hud.me)
    } catch {
      /* private window */
    }
  }

  // ---------- entering and leaving ----------
  create() {
    this.start(newCode(), true, false)
  }
  join(code: string) {
    const c = cleanCode(code)
    if (c.length < 4) return this.g.notify('Oda kodunu yaz', 'bad')
    this.start(c, false, false)
  }
  /** open rooms have fixed names: whoever finds the first one empty becomes its host */
  quick(n = 1) {
    this.start('GENEL' + n, true, true, n)
  }

  private start(code: string, host: boolean, open: boolean, n = 0) {
    this.leave(false)
    Object.assign(this.hud, { state: 'joining', code, open, host, friends: [] })
    this.g.emit()
    const room: Room = new Room(code, host, {
      open: () => {
        if (this.room !== room) return
        if (!host) room.say({ t: 'hi', n: this.hud.me, v: VERSION })
        else this.begin()
      },
      end: (why) => {
        if (this.room !== room) return
        if (open && host && why === 'taken') return this.start(code, false, true, n)
        if (open && (why === 'full' || why === 'absent') && this.hud.state === 'joining' && n < 6) return this.quick(n + 1)
        this.leave(false)
        this.g.notify(WHY[why], 'bad')
      },
      join: () => undefined,
      leave: (pid) => {
        const r = this.others.get(pid)
        this.remove(pid)
        room.say({ t: 'out', id: pid })
        if (r) this.g.notify(`${r.name} ayrıldı`)
      },
      message: (pid, d, fast) => {
        if (this.room !== room) return
        if (host) this.fromGuest(pid, d, fast)
        else this.fromHost(d, fast)
      },
    })
    this.room = room
  }

  private begin() {
    this.hud.state = 'on'
    this.lastCar = this.lastLook = ''
    clearInterval(this.tick)
    this.tick = window.setInterval(() => this.report(), 80)
    this.g.notify(this.hud.host && !this.hud.friends.length ? `Oda açık · ${this.hud.code}` : 'Odaya girdin', 'good')
    this.g.emit()
  }

  leave(tell = true) {
    clearInterval(this.tick)
    const r = this.room
    this.room = null
    r?.close()
    for (const id of [...this.others.keys()]) this.remove(id)
    const was = this.hud.state
    Object.assign(this.hud, { state: 'off', code: '', friends: [], host: false, open: false })
    if (tell && was !== 'off') this.g.notify('Odadan çıktın')
    this.g.emit()
  }

  link(): string {
    return `${location.origin}${location.pathname}?oda=${this.hud.code}`
  }

  // ---------- messages ----------
  private carMsg(): Data {
    const m = this.g.curMods()
    return { c: this.g.carId, m: { paint: m.paint, rim: m.rim, tint: m.tint, spoiler: m.spoiler, neon: m.neon } }
  }
  private report() {
    const g = this.g,
      room = this.room
    if (!room || this.hud.state !== 'on') return
    const v = g.player,
      h = g.peds.hero,
      foot = g.onFoot
    const car = JSON.stringify(this.carMsg()),
      look = JSON.stringify(g.look)
    if (car !== this.lastCar) {
      this.lastCar = car
      room.say({ t: 'car', id: 0, ...this.carMsg() })
    }
    if (look !== this.lastLook) {
      this.lastLook = look
      room.say({ t: 'look', id: 0, l: g.look })
    }
    const still = g.hud.mode !== 'play' // map, phone or pause open: this car stands where it is
    const playing = g.hud.mode === 'play' || g.hud.mode === 'pause'
    const f = (foot ? F.foot : 0) | (v.brakeLit ? F.brake : 0) | (g.lampsOn() ? F.lights : 0) | (!playing || g.inShop || g.inHome ? F.hidden : 0)
    const mine = foot ? [r2(h.x), r2(h.z), r2(wrap(h.yaw)), still ? 0 : r2(h.move), 0, 0, f] : [r2(v.x), r2(v.z), r2(wrap(v.psi)), still ? 0 : r2(v.vx), still ? 0 : r2(v.vz), r2(v.steerVis), f]
    if (!this.hud.host) {
      room.say({ t: 's', s: mine }, true)
      return
    }
    const all: number[][] = [[0, ...mine]]
    const now = performance.now()
    for (const r of this.others.values()) if (r.s && now - r.at < 1500) all.push([r.id, r2(r.s.x), r2(r.s.z), r2(r.s.psi), r2(r.s.vx), r2(r.s.vz), r2(r.s.steer), r.s.f])
    room.say({ t: 'b', b: all }, true)
    if (++this.slow % 20 === 0) room.say({ t: 'env', h: r2(g.sky.hour), r: r2(g.sky.rainTarget), s: r2(g.sky.snowTarget) })
  }

  private fromGuest(pid: number, d: Data, fast: boolean) {
    const room = this.room!
    if (fast) {
      if (d.t === 's') this.state(pid, d.s)
      return
    }
    if (d.t === 'hi') {
      if (this.others.has(pid)) return
      if (d.v !== VERSION) {
        room.say({ t: 'no', w: 'version' }, false, pid)
        return room.kick(pid)
      }
      const r = this.add(pid, cleanName(d.n))
      room.say({ t: 'ok', id: pid, h: r2(this.g.sky.hour), r: r2(this.g.sky.rainTarget), s: r2(this.g.sky.snowTarget) }, false, pid)
      // introduce the newcomer to the room and the room to the newcomer
      room.say({ t: 'in', id: pid, n: r.name }, false, undefined, pid)
      room.say({ t: 'in', id: 0, n: this.hud.me }, false, pid)
      room.say({ t: 'car', id: 0, ...this.carMsg() }, false, pid)
      room.say({ t: 'look', id: 0, l: this.g.look }, false, pid)
      for (const o of this.others.values()) {
        if (o.id === pid) continue
        room.say({ t: 'in', id: o.id, n: o.name }, false, pid)
        room.say({ t: 'car', id: o.id, c: o.car, m: o.mods }, false, pid)
        room.say({ t: 'look', id: o.id, l: o.look }, false, pid)
      }
      return
    }
    const r = this.others.get(pid)
    if (!r) return
    // the host stamps every message with the sender's number, so nobody can speak for somebody else
    if (d.t === 'car') {
      this.setCar(r, d.c, d.m)
      room.say({ t: 'car', id: pid, c: r.car, m: r.mods }, false, undefined, pid)
    } else if (d.t === 'look') {
      this.setLook(r, d.l)
      room.say({ t: 'look', id: pid, l: r.look }, false, undefined, pid)
    } else if (d.t === 'say') {
      const now = performance.now()
      if (now - (this.said.get(pid) ?? -1e9) < 1400) return
      this.said.set(pid, now)
      const k = Math.round(num(d.k, 0, PHRASES.length - 1))
      this.speak(r, k)
      room.say({ t: 'say', id: pid, k }, false, undefined, pid)
    }
  }

  private me = -1
  private fromHost(d: Data, fast: boolean) {
    if (fast) {
      if (d.t !== 'b' || !Array.isArray(d.b)) return
      for (const e of d.b.slice(0, 8)) if (Array.isArray(e) && e[0] !== this.me) this.state(Math.round(num(e[0], 0, 1e6)), e.slice(1))
      return
    }
    const id = Math.round(num(d.id, 0, 1e6))
    if (d.t === 'ok') {
      this.me = id
      this.env(d)
      this.begin()
    } else if (d.t === 'in') {
      if (id !== this.me && !this.others.has(id) && this.others.size < 8) this.add(id, cleanName(d.n))
    } else if (d.t === 'out') {
      const r = this.others.get(id)
      this.remove(id)
      if (r) this.g.notify(`${r.name} ayrıldı`)
    } else if (d.t === 'env') this.env(d)
    const r = this.others.get(id)
    if (!r) return
    if (d.t === 'car') this.setCar(r, d.c, d.m)
    else if (d.t === 'look') this.setLook(r, d.l)
    else if (d.t === 'say') this.speak(r, Math.round(num(d.k, 0, PHRASES.length - 1)))
  }
  /** one sky over everybody */
  private env(d: Data) {
    const sky = this.g.sky
    const h = num(d.h, 0, 24, sky.hour)
    let diff = Math.abs(h - sky.hour)
    diff = Math.min(diff, 24 - diff)
    if (diff > 0.12) sky.setHour(h)
    sky.rainTarget = num(d.r, 0, 1)
    sky.snowTarget = num(d.s, 0, 1)
  }

  private state(pid: number, s: unknown) {
    const r = this.others.get(pid)
    if (!r || !Array.isArray(s)) return
    const f = Math.round(num(s[6], 0, 15))
    const b = this.g.world.data.bounds
    r.s = { x: num(s[0], b.x0 - 4000, b.x1 + 4000), z: num(s[1], b.z0 - 4000, b.z1 + 4000), psi: num(s[2], -7, 7), vx: num(s[3], -110, 110), vz: num(s[4], -110, 110), steer: num(s[5], -1, 1), f }
    r.at = performance.now()
  }

  say(k: number) {
    const now = performance.now()
    if (!this.room || this.hud.state !== 'on' || now - this.lastSay < 1500) return
    this.lastSay = now
    this.room.say({ t: 'say', id: 0, k })
    this.g.notify(`Sen: ${PHRASES[k]}`)
  }

  // ---------- the others in the world ----------
  private add(id: number, name: string): Remote {
    const ped = this.g.peds.guest()
    const tag = textSprite(name, COLORS[id % COLORS.length], 'rgba(8,12,18,0.6)', 800)
    tag.visible = false
    tag.renderOrder = 9
    this.group.add(tag)
    const r: Remote = { id, name, car: 'sahin', mods: { paint: null, rim: null, tint: 0, spoiler: 0, neon: null }, look: { ...DEFAULT_LOOK }, v: null, ped, tag, bubble: null, bubbleT: 0, s: null, at: 0, lights: false, solid: false }
    this.others.set(id, r)
    this.g.notify(`${name} odaya geldi`, 'good')
    return r
  }
  private free(s: THREE.Sprite | null) {
    if (!s) return
    this.group.remove(s)
    s.material.map?.dispose()
    s.material.dispose()
  }
  private dropCar(r: Remote) {
    if (!r.v) return
    this.g.scene.remove(r.v.group)
    r.v = null
  }
  private remove(id: number) {
    const r = this.others.get(id)
    if (!r) return
    this.others.delete(id)
    this.dropCar(r)
    this.g.peds.guests = this.g.peds.guests.filter((p) => p !== r.ped)
    this.free(r.tag)
    this.free(r.bubble)
  }
  private setCar(r: Remote, car: unknown, m: unknown) {
    const o = (m ?? {}) as Record<string, unknown>
    r.car = typeof car === 'string' && Object.hasOwn(SPECS, car) ? car : 'sahin'
    r.mods = { paint: hex(o.paint), rim: hex(o.rim), tint: Math.round(num(o.tint, 0, 2)), spoiler: Math.round(num(o.spoiler, 0, 2)), neon: hex(o.neon) }
    this.dropCar(r)
  }
  private setLook(r: Remote, l: unknown) {
    r.look = cleanLook(l)
    const k = r.look
    Object.assign(r.ped, { skinHex: k.skin, hairHex: k.hair, hairStyle: k.style, beard: k.beard, kit: k.kit, sleeves: k.kit === undefined && k.sleeves !== false, shirtHex: k.shirt, pantsHex: k.pants, shoeHex: k.shoe, female: k.female, scale: k.height, scarf: k.scarf ?? -1, girth: k.build, trim: k.trim ?? (k.beard ? 4 : undefined), eyeHex: k.eye, jacket: k.jacket, gakgos: k.gakgos })
    if (r.v) this.seat(r)
  }
  private seat(r: Remote) {
    const v = r.v!
    v.group.remove(...v.group.children.filter((c) => c.name === 'occupants'))
    v.occupants = populateCar(v.group, v.spec, Math.random, 0, true, r.look)
  }
  private spawn(r: Remote) {
    const s = r.s!
    const v = new Vehicle(SPECS[r.car], 'traffic', r.mods.paint ?? undefined, false, { rim: r.mods.rim, tint: r.mods.tint, spoiler: r.mods.spoiler, neon: r.mods.neon })
    v.place(s.x, s.z, s.psi, this.g.ctx)
    r.v = v
    r.lights = r.solid = false
    this.seat(r)
    this.g.scene.add(v.group)
  }
  private speak(r: Remote, k: number) {
    this.free(r.bubble)
    r.bubble = textSprite(PHRASES[k], '#10161c', 'rgba(255,255,255,0.94)', 700)
    r.bubble.renderOrder = 10
    r.bubbleT = 5
    this.group.add(r.bubble)
    this.g.notify(`${r.name}: ${PHRASES[k]}`)
  }

  /** other players are solid; their own computer decides where they really are */
  collide(v: Vehicle) {
    for (const r of this.others.values()) {
      const o = r.v
      if (!o || !o.group.visible) continue
      if (!r.solid) r.solid = Math.hypot(o.x - v.x, o.z - v.z) > (o.spec.length + v.spec.length) / 2 + 1
      if (!r.solid) continue
      const { x, z, vx, vz, omega } = o
      if (collideVehicles(v, o)) Object.assign(o, { x, z, vx, vz, omega })
      o.impact = 0
    }
  }

  update(dt: number) {
    if (this.hud.state !== 'on') return
    const g = this.g,
      cam = g.camera.position,
      now = performance.now()
    const inside = !!g.inShop || g.inHome
    const px = g.onFoot ? g.peds.hero.x : g.player.x,
      pz = g.onFoot ? g.peds.hero.z : g.player.z
    for (const r of this.others.values()) {
      const s = r.s
      const gone = !s || now - r.at > 6000 || (s.f & F.hidden) !== 0
      const foot = !!s && (s.f & F.foot) !== 0
      let ax = 0,
        ay = 0,
        az = 0
      if (s && !foot && !gone) {
        const far = Math.hypot(s.x - cam.x, s.z - cam.z) > 420
        if (!far && !r.v) this.spawn(r)
        const v = r.v
        if (v) {
          // where the car must be by now, then ease towards it
          const age = Math.min(0.4, (now - r.at) / 1000 + 0.05)
          const tx = s.x + s.vx * age,
            tz = s.z + s.vz * age
          const jump = Math.hypot(tx - v.x, tz - v.z) > 22
          const k = jump ? 1 : 1 - Math.exp(-11 * dt)
          v.follow(s, dt)
          if (!jump) {
            v.x += s.vx * dt
            v.z += s.vz * dt
          }
          v.x += (tx - v.x) * k
          v.z += (tz - v.z) * k
          v.psi += wrap(s.psi - v.psi) * k
          v.brakeLit = (s.f & F.brake) !== 0
          v.settle(g.ctx, dt)
          v.sync(dt, g.ctx)
          const on = (s.f & F.lights) !== 0
          if (on !== r.lights) v.setLights((r.lights = on), 0)
        }
      }
      if (r.v) {
        r.v.group.visible = !gone && !inside && Math.hypot(r.v.x - cam.x, r.v.z - cam.z) < 440
        const d = r.v.occupants
        if (d) d.visible = !foot
        if (foot) r.v.vx = r.v.vz = 0
        ax = r.v.x
        ay = r.v.y + r.v.spec.height + 0.75
        az = r.v.z
      } else if (s) {
        ax = s.x
        az = s.z
        ay = g.world.hf.at(s.x, s.z) + 2.4
      }
      const p = r.ped
      p.active = !!s && foot && !gone && !inside
      if (p.active && s) {
        const age = Math.min(0.4, (now - r.at) / 1000)
        const tx = s.x + Math.sin(s.psi) * s.vx * age,
          tz = s.z + Math.cos(s.psi) * s.vx * age
        const k = Math.hypot(tx - p.x, tz - p.z) > 12 ? 1 : 1 - Math.exp(-12 * dt)
        p.x += (tx - p.x) * k
        p.z += (tz - p.z) * k
        p.yaw += wrap(s.psi - p.yaw) * k
        p.move = damp(p.move, Math.abs(s.vx), 10, dt)
        if (p.move > 0.15) p.phase += dt * (1.2 + p.move * 1.35)
        p.y = g.world.hf.at(p.x, p.z) + g.peds.lift(p.x, p.z)
        ax = p.x
        ay = p.y + 2.25
        az = p.z
      }
      const d = Math.hypot(ax - cam.x, ay - cam.y, az - cam.z)
      const w = clamp(d * 0.12, 1.5, 34)
      r.tag.visible = !gone && !inside && d < 420
      r.tag.scale.set(w, (w * 3) / 16, 1)
      r.tag.position.set(ax, ay + w * 0.09, az)
      if (r.bubble) {
        r.bubbleT -= dt
        r.bubble.visible = r.tag.visible
        r.bubble.scale.set(w * 1.35, (w * 1.35 * 3) / 16, 1)
        r.bubble.position.set(ax, ay + w * 0.34, az)
        if (r.bubbleT <= 0) {
          this.free(r.bubble)
          r.bubble = null
        }
      }
    }
    this.hudT -= dt
    if (this.hudT <= 0) {
      this.hudT = 0.5
      this.hud.friends = [...this.others.values()].map((r) => ({ id: r.id, name: r.name, color: COLORS[r.id % COLORS.length], dist: r.s ? Math.hypot(r.s.x - px, r.s.z - pz) : -1 }))
    }
  }

  pins() {
    return [...this.others.values()].filter((r) => r.s && !(r.s.f & F.hidden)).map((r) => ({ x: r.s!.x, z: r.s!.z, ch: r.name[0].toLocaleUpperCase('tr'), col: COLORS[r.id % COLORS.length], label: r.name }))
  }

  /** jump to a friend on the other side of town: the car lands on the road just behind */
  goTo(id: number) {
    const s = this.others.get(id)?.s,
      g = this.g
    if (!s) return
    if (g.onFoot || g.mission) return g.notify(g.onFoot ? 'Önce arabana bin' : 'Önce görevi bitir', 'bad')
    const n = g.world.roadIndex.nearest(s.x - Math.sin(s.psi) * 11, s.z - Math.cos(s.psi) * 11, 60)
    const x = n ? n.x : s.x - Math.sin(s.psi) * 11,
      z = n ? n.z : s.z - Math.cos(s.psi) * 11
    const { hp, fuel } = g.player
    g.player.place(x, z, Math.atan2(s.x - x, s.z - z), g.ctx)
    g.player.hp = hp
    g.player.fuel = fuel
    this.others.get(id)!.solid = false
    g.notify('Arkadaşının yanındasın', 'good')
  }
}
