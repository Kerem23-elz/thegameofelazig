import type * as THREE from 'three'
import type { Shop, NpcDef } from './shops'
import { KINROOM, asleep } from './kinhome'
import { makeBust, seatDefs, HAIR, SKIN, type Look } from './humans'
import { grandparentsAtHome } from './home'
import type { Ped, Pedestrians } from './pedestrians'
import type { MatchDay } from './match'
import type { Vehicle } from './vehicle'
import { FOLK, PALS, isPal, speak, together, type Folk, type Moment, type Pal, type Plan, type Who } from './pals'

/** Father and mother from İstanbul, the cousins and the two friends: they visit the grandparents, and whoever is asked goes along everywhere,
 *  on foot, in the car, into shops and homes and up on the terrace of the stadium. Suna and Mehmet can be taken along as well. */

type D = Partial<NpcDef> & { style?: number; beard?: boolean; pants?: string; size?: number; girth?: number; shoe?: string }
const LOOKS: Record<Pal, D> = {
  volkan: { skin: 1, hair: 1, shirt: '#70705c', pants: '#2b2f38', style: 0, beard: true, size: 1.03, girth: 1.06, shoe: '#3a2a20' },
  tuba: { female: true, skin: 0, hair: 2, shirt: '#d8c8ae', pants: '#2a2c36', style: 1, size: 0.96, shoe: '#4a3426' },
  eymen: { skin: 0, hair: 1, shirt: '#d8a02c', pants: '#34435a', style: 0, size: 0.97, girth: 0.94, shoe: '#e6e3dc' },
  omer: { skin: 1, hair: 0, shirt: '#3f7a5c', pants: '#23262d', style: 0, size: 0.95, girth: 0.97, shoe: '#c9cdd2' },
  egemen: { skin: 1, hair: 0, shirt: '#74162c', pants: '#1d2430', style: 0, size: 1.01, girth: 0.98, shoe: '#efece6' },
  ceyhun: { skin: 2, hair: 5, shirt: '#e2ddd0', jacket: '#2f3b2f', pants: '#34435a', style: 3, beard: true, size: 1.0, girth: 1.02, shoe: '#1c1b1b' },
}
/** places on the divan and round the table: x, height, z, looks to */
const SEATS: Record<Who, [number, number, number, number]> = {
  volkan: [4.08, 0.05, -1.68, -Math.PI / 2],
  tuba: [4.08, 0.05, -1.1, -Math.PI / 2],
  egemen: [4.08, 0.05, -0.5, -Math.PI / 2],
  eymen: [-3.92, 0.03, 0.35, Math.PI / 2],
  omer: [-2.95, 0.03, 1.29, Math.PI],
  ceyhun: [-2.95, 0.03, -0.59, 0],
  suna: [0, 0, 0, 0],
  mehmet: [0, 0, 0, 0],
}
export const PARTY_MAX = 4
/** where the player is: whenever this changes, everybody comes through the door with them */
export interface Here {
  kind: 'car' | 'street' | 'room' | 'flat' | 'stand' | 'out'
  key: string
  hour: number
  rain: boolean
  stars: number
  match: string
  /** up in Harput */
  harput: boolean
  goals: number
  car: Vehicle
  /** a taxi fare has the seat behind */
  fare: boolean
}
interface Deps {
  peds: Pedestrians
  match: MatchDay
  notify(t: string, k?: 'good' | 'bad' | 'mission'): void
  say(p: Ped, t: string, secs: number): void
  /** a step past walls, cars and furniture; old position, wanted position */
  step(px: number, pz: number, x: number, z: number): [number, number]
  /** nothing in the way for somebody who steps out here */
  clear(x: number, z: number): boolean
  /** seen by the camera */
  seen(x: number, z: number): boolean
}
interface Member {
  id: Who
  p: Ped
  state: 'away' | 'visit' | 'with'
  /** seconds until they get here */
  coming: number
  stuck: number
  bust: THREE.Object3D | null
  seat: number
}
export interface Outing {
  what: Plan
  name: string
  x: number
  z: number
  /** further stops of a stroll */
  next: { name: string; x: number; z: number }[]
  t: number
}
const SAVE = 'elazig:aile'
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))

export class Company {
  members: Member[] = []
  plan: Outing | null = null
  /** hours of the game that have gone by; the next visit; the end of the one going on */
  private clock = 0
  private due = 2
  private until = 0
  private last = -1
  private key = ''
  private carKey = ''
  private talk = 14
  private lines: [Who, string][] = []
  private dirX = 0
  private dirZ = 1
  private quiet: Partial<Record<Moment, number>> = {}
  private hp = 100
  private stars = 0
  private goals = 0
  private kick = 0

  constructor(private d: Deps) {
    const base = { x: 0, z: 0, yaw: 0, y: 0, shopId: -1, coat: false, scarf: false, female: false, role: '' }
    const pal = (id: Pal): Ped => {
      const l = LOOKS[id]
      const p = d.peds.person({ ...base, skin: 0, hair: 0, shirt: '#444', ...l, name: FOLK[id].name, role: FOLK[id].rel[0].toLocaleUpperCase('tr') + FOLK[id].rel.slice(1) })
      Object.assign(p, { pantsHex: l.pants, hairStyle: l.style, beard: !!l.beard, scale: l.size, girth: l.girth, shoeHex: l.shoe })
      return p
    }
    const [s, m] = grandparentsAtHome()
    const all: [Who, Ped][] = [...PALS.map((id) => [id, pal(id)] as [Who, Ped]), ['suna', d.peds.person(s)], ['mehmet', d.peds.person(m)]]
    this.members = all.map(([id, p]) => {
      p.active = false
      p.who = id
      return { id, p, state: 'away', coming: 0, stuck: 0, bust: null, seat: 0 }
    })
    try {
      const o = JSON.parse(localStorage.getItem(SAVE) || '{}')
      if (typeof o.clock === 'number') {
        this.clock = o.clock
        this.due = o.due
        this.until = o.until
        for (const q of this.members) if (isPal(q.id) && Array.isArray(o.visit) && o.visit.includes(q.id)) q.state = 'visit'
      }
    } catch {
      /* ignore */
    }
  }
  private save() {
    try {
      localStorage.setItem(SAVE, JSON.stringify({ clock: Math.round(this.clock * 10) / 10, due: this.due, until: this.until, visit: this.members.filter((q) => q.state === 'visit').map((q) => q.id) }))
    } catch {
      /* ignore */
    }
  }
  of(id: Who) {
    return this.members.find((q) => q.id === id)!
  }
  get party() {
    return this.members.filter((q) => q.state === 'with')
  }
  get folk(): Folk {
    return { visit: this.members.filter((q) => q.state === 'visit').map((q) => q.id), party: this.party.map((q) => q.id), full: this.members.filter((q) => q.state === 'with' || q.coming > 0).length >= PARTY_MAX }
  }
  /** what the telephone shows about somebody */
  status(id: Who, hour: number): string {
    const q = this.of(id)
    if (q.state === 'with') return 'Yanında'
    if (q.coming > 0) return 'Yolda, geliyor'
    if (q.state === 'visit') return 'Babaannenlerde misafir'
    const g = FOLK[id].group
    if (g === 'buyuk') return asleep(hour) ? 'Evde, uyuyor' : 'Evde'
    if (g === 'anababa') return 'İstanbul’da'
    return asleep(hour) ? 'Uyuyor' : 'Evinde'
  }
  /** rings somebody up: they come as soon as they can */
  call(id: Who, hour: number): string {
    const q = this.of(id),
      n = FOLK[id].name
    if (q.state === 'with') return `${n} zaten yanında`
    if (q.coming > 0) return `${n} yolda, geliyor`
    if (this.folk.full) return 'Yanında dört kişi var · önce birini eve yolla'
    if (asleep(hour)) return `${n} uyuyor · sabah 06:00’dan sonra ara`
    // from İstanbul it takes a while
    q.coming = q.state === 'visit' || FOLK[id].group === 'buyuk' ? 7 : FOLK[id].group === 'arkadas' ? 9 : FOLK[id].group === 'kuzen' ? 22 : 45
    return FOLK[id].group === 'anababa' && q.state === 'away' ? `${n} İstanbul’dan yola çıktı · bir saate yanında` : `${n} geliyor`
  }
  join(id: Who) {
    const q = this.of(id)
    if (q.state === 'with') return
    q.state = 'with'
    q.coming = 0
    q.stuck = 0
    this.carKey = ''
    this.talk = Math.min(this.talk, 12)
    this.save()
  }
  part(id: Who) {
    const q = this.of(id)
    q.coming = 0
    if (q.state !== 'with') return
    // family that is still here for a visit goes back to the flat
    q.state = isPal(id) && FOLK[id].group !== 'arkadas' && this.until > this.clock ? 'visit' : 'away'
    this.unseat(q)
    this.d.match.freeHero(q.p)
    q.p.hold = false
    q.p.active = false
    this.carKey = ''
    if (!this.party.length) this.plan = null
    this.save()
  }
  private unseat(q: Member) {
    if (!q.bust) return
    q.bust.parent?.remove(q.bust)
    ;(q.bust as THREE.Mesh).geometry?.dispose()
    q.bust = null
  }
  /** something happened that they have a word for; the same thing not twice in a row */
  moment(m: Moment, gap = 40, force = false) {
    const now = this.clock * 45
    if ((this.quiet[m] ?? -1e9) + gap > now) return
    const l = this.party.filter((q) => q.p.active && !q.p.hold)
    if (!l.length) return
    this.quiet[m] = now
    if (this.lines.length && !force) return
    const q = l[Math.floor(Math.random() * l.length)]
    this.lines = [[q.id, speak(q.id, m)]]
    this.talk = 0.2
  }

  // ---------- visits ----------
  private visits(h: Here) {
    const d = this.last < 0 ? 0 : (h.hour - this.last + 24) % 24
    this.last = h.hour
    // turned back by hand on the telephone: that is no day gone by
    if (d > 0 && d < 16) this.clock += d
    const here = this.members.filter((q) => isPal(q.id) && q.state === 'visit')
    if (this.until && this.clock > this.until) {
      this.until = 0
      this.due = this.clock + 9 + Math.random() * 9
      // nobody gets up and leaves while the player sits with them
      if (h.kind === 'flat') this.until = this.clock + 0.5
      else {
        for (const q of here) q.state = 'away'
        if (here.length) this.d.notify(`${here.map((q) => FOLK[q.id].name).join(' ile ')} ${here.some((q) => q.id === 'volkan') ? 'İstanbul’a döndü' : 'evine döndü'} · yine gelecekler`)
      }
      this.save()
    } else if (!this.until && this.clock > this.due && h.hour > 9 && h.hour < 21) {
      const roll = Math.random()
      const who: Who[] = roll < 0.45 ? ['volkan', 'tuba'] : roll < 0.8 ? ['eymen', 'omer'] : ['volkan', 'tuba', 'eymen', 'omer']
      const come = who.filter((w) => this.of(w).state === 'away' && !this.of(w).coming)
      this.until = this.clock + 9 + Math.random() * 6
      for (const w of come) this.of(w).state = 'visit'
      if (come.length) this.d.notify(`${come.map((w) => FOLK[w].name).join(', ')} ${come.includes('volkan') ? 'İstanbul’dan' : ''} babaannenlere geldi · uğra, seni bekliyorlar`.replace('  ', ' '), 'mission')
      if (h.kind === 'flat') this.key = ''
      this.save()
    }
  }

  // ---------- once per picture ----------
  update(dt: number, h: Here) {
    this.visits(h)
    const hero = this.d.peds.hero
    for (const q of this.members) {
      if (q.coming <= 0) continue
      q.coming -= dt
      if (q.coming > 0) continue
      // nobody jumps into a moving car, and nobody walks into a burglary
      if (h.kind === 'out' || (h.kind === 'car' && Math.abs(h.car.speed) > 3)) {
        q.coming = 1.5
        this.once('dur', () => this.d.notify(`${FOLK[q.id].name} geldi · durunca binecek`))
        continue
      }
      this.join(q.id)
      if (h.kind === 'street') this.beside(q, 15, 24)
      else this.key = ''
      this.d.notify(`${FOLK[q.id].name} ${h.kind === 'car' ? 'bindi' : 'yanına geldi'}`, 'good')
      this.moment('geldi', 6)
    }
    const party = this.party
    if (h.key !== this.key) {
      this.key = h.key
      this.move(h)
    }
    const seated = h.kind === 'flat' ? this.members.filter((q) => isPal(q.id) && q.state !== 'away') : []
    if (h.kind === 'car') this.ride(party, h)
    else if (h.kind === 'flat') this.sit(seated, dt, hero.x, hero.z, asleep(h.hour))
    else if (h.kind === 'stand') this.cheer(party, dt)
    else if (h.kind !== 'out') this.follow(party, dt, h)
    // in the car the busts are drawn, not the walkers
    this.d.peds.buddies = h.kind === 'flat' ? seated.map((q) => q.p) : h.kind === 'car' || h.kind === 'out' ? [] : party.map((q) => q.p)
    this.chat(dt, h, party)
  }
  private said = new Set<string>()
  private once(k: string, f: () => void) {
    if (this.said.has(k)) return
    this.said.add(k)
    f()
    setTimeout(() => this.said.delete(k), 15000)
  }

  /** the player went through a door, got into the car or out of it */
  private move(h: Here) {
    this.carKey = ''
    if (this.worn && h.kind !== 'stand' && this.plan?.what !== 'mac') this.undress()
    for (const q of this.members) {
      this.unseat(q)
      const p = q.p
      this.d.match.freeHero(p)
      p.sit = p.doze = false
      p.move = 0
      p.active = false
      p.lastYaw = undefined
    }
    if (h.kind === 'car') return
    if (h.kind === 'flat') {
      for (const q of this.members) {
        if (!isPal(q.id) || q.state === 'away') continue
        const [x, y, z, yaw] = SEATS[q.id]
        Object.assign(q.p, { active: true, sit: true, x: KINROOM.x + x, z: KINROOM.z + z, y, yaw })
      }
      return
    }
    if (h.kind === 'out') return
    for (const q of this.party) this.beside(q, 1.2, 2.6)
    if (h.kind === 'room') this.moment(h.key === 'home' ? 'ev' : 'dukkan', 60)
  }
  private worn = false
  /** the shirts of the club go back into the cupboard */
  private undress() {
    this.worn = false
    for (const q of this.members) if (isPal(q.id)) Object.assign(q.p, { kit: undefined, sleeves: true, shirtHex: LOOKS[q.id].shirt, jacket: LOOKS[q.id].jacket })
  }
  /** a free spot at this distance, behind the player if there is one */
  private beside(q: Member, a: number, b: number) {
    const h = this.d.peds.hero
    const back = Math.atan2(-this.dirX, -this.dirZ)
    let best: [number, number] = [h.x, h.z]
    for (let k = 0; k < 24; k++) {
      const an = back + (k % 2 ? 1 : -1) * k * 0.13 + (Math.random() - 0.5) * 0.4,
        r = a + Math.random() * (b - a)
      const x = h.x + Math.sin(an) * r,
        z = h.z + Math.cos(an) * r
      if (a > 6 && this.d.seen(x, z) && k < 18) continue
      const [sx, sz] = this.d.step(h.x, h.z, x, z)
      if (!this.d.clear(sx, sz) || this.party.some((o) => o !== q && o.p.active && Math.hypot(o.p.x - sx, o.p.z - sz) < 0.6)) continue
      best = [sx, sz]
      break
    }
    Object.assign(q.p, { active: true, x: best[0], z: best[1], y: this.ground(best[0], best[1]), yaw: Math.atan2(h.x - best[0], h.z - best[1]), move: 0, down: -1, fade: 1 })
    q.stuck = 0
  }
  private ground(x: number, z: number) {
    const P = this.d.peds
    return P.groundY !== null ? P.groundY + 0.18 : P.hf.at(x, z) + P.lift(x, z)
  }
  private follow(party: Member[], dt: number, h: Here) {
    const hero = this.d.peds.hero,
      room = h.kind === 'room'
    if (hero.move > 0.3) {
      const k = Math.min(1, 3 * dt)
      this.dirX += (Math.sin(hero.yaw) - this.dirX) * k
      this.dirZ += (Math.cos(hero.yaw) - this.dirZ) * k
    }
    const l = Math.hypot(this.dirX, this.dirZ) || 1
    const fx = this.dirX / l,
      fz = this.dirZ / l
    party.forEach((q, i) => {
      const p = q.p
      if (!p.active) this.beside(q, 1.4, 2.6)
      if ((p.talk ?? 0) > 0) p.talk = p.talk! - dt
      const side = i % 2 ? 1 : -1,
        row = i >> 1
      // side by side with the player, not in front of the camera
      const back = (room ? 0.35 : 0.1) + row * (room ? 0.5 : 0.35),
        wide = 1.15 + row * 0.95
      let tx = hero.x - fx * back - fz * side * wide,
        tz = hero.z - fz * back + fx * side * wide
      const d0 = Math.hypot(hero.x - p.x, hero.z - p.z)
      // when the player stands still they stop where they are
      const rest = hero.move < 0.2 && d0 < 3.4 + row && d0 > 0.85 && !party.some((o) => o !== q && Math.hypot(o.p.x - p.x, o.p.z - p.z) < 0.6)
      if (p.hold || (rest && !p.path0)) {
        tx = p.x
        tz = p.z
      }
      let dx = tx - p.x,
        dz = tz - p.z
      const d = Math.hypot(dx, dz)
      const top = p.old ? 3.1 : FOLK[q.id].group === 'anababa' ? 5.8 : 8
      let want = d < 0.25 ? 0 : Math.min(top, Math.max(hero.move * 0.9, 0.9) * Math.min(1, d / 0.7) + Math.max(0, d - 1.4) * 1.1)
      // in step with the player: the same speed, a little more or less until the place is right
      if (hero.move > 0.3 && !p.hold && d < 6) {
        const on = dx * fx + dz * fz,
          v = Math.max(0, hero.move + on * 1.3)
        const vx = fx * v + (dx - fx * on) * 1.2,
          vz = fz * v + (dz - fz * on) * 1.2
        want = Math.min(top, Math.hypot(vx, vz))
        dx = (vx / (Math.hypot(vx, vz) || 1)) * d
        dz = (vz / (Math.hypot(vx, vz) || 1)) * d
      }
      p.path0 = want > 0.2 && !rest
      if (want > 0.05 && d > 0.001) {
        dx /= d
        dz /= d
        let x = p.x + dx * want * dt,
          z = p.z + dz * want * dt
        // they do not walk through each other
        for (const o of [...party.map((e) => e.p), hero]) {
          if (o === p) continue
          const ox = x - o.x,
            oz = z - o.z,
            od = Math.hypot(ox, oz)
          if (od < 0.55 && od > 0.001) {
            x += (ox / od) * (0.55 - od) * 0.5
            z += (oz / od) * (0.55 - od) * 0.5
          }
        }
        ;[x, z] = this.d.step(p.x, p.z, x, z)
        const went = Math.hypot(x - p.x, z - p.z) / Math.max(1e-4, dt)
        q.stuck = went < want * 0.35 && d > 1.6 ? q.stuck + dt : Math.max(0, q.stuck - dt * 2)
        // round the corner of the house
        if (q.stuck > 0.4) {
          const s = Math.floor(q.stuck / 2.4) % 2 ? -1 : 1
          ;[x, z] = this.d.step(x, z, x - dz * s * 2.4 * dt, z + dx * s * 2.4 * dt)
        }
        p.x = x
        p.z = z
        p.move = Math.min(want, went + 0.4)
        p.yaw += wrap(Math.atan2(dx, dz) - p.yaw) * Math.min(1, 9 * dt)
      } else {
        p.move = 0
        q.stuck = 0
        if (p.hold || (p.talk ?? 0) > 0 || d0 < 3) p.yaw += wrap(Math.atan2(hero.x - p.x, hero.z - p.z) - p.yaw) * Math.min(1, 4 * dt)
      }
      p.phase += dt * (1.2 + p.move * 1.75)
      p.y = this.ground(p.x, p.z)
      const far = Math.hypot(hero.x - p.x, hero.z - p.z)
      // left behind: they catch up where nobody looks
      if (far > 34 || ((q.stuck > 4 || far > 20) && !this.d.seen(p.x, p.z)) || q.stuck > 9) this.beside(q, far > 60 ? 1.5 : 7, far > 60 ? 3 : 12)
    })
  }
  private sit(l: Member[], dt: number, hx: number, hz: number, night: boolean) {
    for (const q of l) {
      const p = q.p,
        y0 = SEATS[q.id][3]
      p.doze = night && !p.hold && (p.talk ?? 0) <= 0
      const on = p.hold || (p.talk ?? 0) > 0
      if ((p.talk ?? 0) > 0) p.talk = p.talk! - dt
      const to = y0 + (on ? Math.max(-0.5, Math.min(0.5, wrap(Math.atan2(hx - p.x, hz - p.z) - y0))) : 0)
      p.yaw += wrap(to - p.yaw) * Math.min(1, 3 * dt)
    }
  }
  private cheer(party: Member[], dt: number) {
    for (const q of party) {
      q.p.active = true
      if ((q.p.talk ?? 0) > 0) q.p.talk = q.p.talk! - dt
    }
    this.d.match.friends(party.map((q) => q.p), dt)
  }
  private look(p: Ped): Look {
    return { kit: p.kit, skin: SKIN[p.skin], hair: p.hairHex ?? HAIR[p.hair], style: p.hairStyle ?? 0, beard: !!p.beard, shirt: p.jacket ?? p.shirtHex ?? '#444', pants: p.pantsHex ?? '#2b2f38', shoe: '#222', female: p.female, height: p.scale, scarf: p.scarf >= 0 ? p.scarf : undefined }
  }
  /** everybody has a seat of their own; who finds none comes after */
  private ride(party: Member[], h: Here) {
    const v = h.car
    const key = v.group.uuid + party.map((q) => q.id) + h.fare
    if (key !== this.carKey) {
      this.carKey = key
      const s = seatDefs(v.spec.kind, v.spec.length, v.spec.width)
      const taken = h.fare ? (s[3] ? 3 : s[2] ? 2 : 1) : -1
      const free = s.map((_, i) => i).filter((i) => i > 0 && i !== taken)
      // the front seat is for the elders
      const order = [...party].sort((a, b) => ['mehmet', 'volkan', 'suna', 'tuba'].indexOf(b.id) + 1 - (['mehmet', 'volkan', 'suna', 'tuba'].indexOf(a.id) + 1))
      order.sort((a, b) => +(FOLK[b.id].group === 'buyuk') - +(FOLK[a.id].group === 'buyuk') || +(FOLK[b.id].group === 'anababa') - +(FOLK[a.id].group === 'anababa'))
      order.forEach((q, i) => {
        this.unseat(q)
        q.seat = free[i] ?? 0
        if (!q.seat) return
        const c = s[q.seat]
        const b = makeBust(Math.random, q.p.female, this.look(q.p))
        b.position.set(c.x, c.y, c.z)
        b.name = 'buddy'
        v.group.add(b)
        q.bust = b
      })
      const out = order.filter((q) => !q.seat)
      if (out.length) this.once('sigmadi', () => this.d.notify(`${out.map((q) => FOLK[q.id].name).join(', ')} arabaya sığmadı · arkadan geliyor`))
    }
    // the words of a passenger hang over the roof
    for (const q of party) {
      const p = q.p
      p.active = q.seat > 0
      p.x = v.x
      p.z = v.z
      p.y = v.y - 0.25
      if ((p.talk ?? 0) > 0) p.talk = p.talk! - 0.016
    }
  }

  // ---------- words on the way ----------
  private chat(dt: number, h: Here, party: Member[]) {
    if (h.goals > this.goals && h.kind === 'stand') this.moment('gol', 5, true)
    this.goals = h.goals
    if (h.stars > this.stars) this.moment('polis', 60, true)
    this.stars = h.stars
    if (h.kind === 'car') {
      if (h.car.hp < this.hp - 5) this.moment('carpti', 12, true)
      else if (Math.abs(h.car.speed) > 31) this.moment('hizli', 45)
    }
    this.hp = h.car.hp
    if (h.kind === 'flat' || h.kind === 'out' || !party.length || party.some((q) => q.p.hold)) {
      this.lines = []
      return
    }
    this.talk -= dt
    if (this.talk > 0) return
    if (!this.lines.length) {
      const two = party.length > 1 && Math.random() < 0.5 ? together(this.folk, false, { match: h.match }) : null
      const l = party.filter((q) => q.p.active)
      if (two && h.kind !== 'stand') this.lines = two
      else if (l.length) {
        const q = l[Math.floor(Math.random() * l.length)]
        const m: Moment = h.kind === 'stand' ? 'mac' : h.kind === 'car' ? 'surus' : h.kind === 'room' ? (h.key === 'home' ? 'ev' : 'dukkan') : h.rain && Math.random() < 0.4 ? 'yagmur' : (h.hour > 22.5 || h.hour < 5) && Math.random() < 0.4 ? 'gece' : h.harput && Math.random() < 0.6 ? 'harput' : 'yuru'
        this.lines = [[q.id, speak(q.id, m)]]
      } else return void (this.talk = 5)
    }
    const [w, t] = this.lines.shift()!
    const p = this.of(w).p
    const secs = 2.1 + t.length * 0.045
    if (p.active) this.d.say(p, t, secs)
    this.talk = this.lines.length ? secs + 0.2 : 17 + Math.random() * 20
  }

  // ---------- outings ----------
  start(o: Outing) {
    this.plan = o
    this.kick = 0
    // the shirts come out of the cupboard
    if (o.what === 'mac') this.worn = true
    if (o.what === 'mac') for (const q of this.party) if (isPal(q.id) && q.id !== 'tuba') this.d.peds.wear(q.p, 0)
    this.carKey = ''
  }
  /** a few times a second: true when the outing has just been completed */
  check(dt: number, x: number, z: number, h: Here): 'next' | 'done' | null {
    const o = this.plan
    if (!o || !this.party.length) return null
    if (o.what === 'mac') {
      if (h.kind !== 'stand') return null
      this.kick += dt
      return this.kick > 20 ? 'done' : null
    }
    if (o.what === 'yemek') return null
    if (h.kind !== 'street' && h.kind !== 'car') return null
    if (Math.hypot(x - o.x, z - o.z) > (o.what === 'ev' ? 30 : 95)) {
      o.t = 0
      return null
    }
    if (!o.t) this.moment(o.what === 'harput' || /harput/i.test(o.name) ? 'harput' : 'varis', 20, true)
    o.t += dt
    if (o.t < (o.what === 'ev' ? 1 : 12)) return null
    if (o.next.length) {
      Object.assign(o, o.next.shift(), { t: 0 })
      return 'next'
    }
    return 'done'
  }
  /** something to eat was bought with company */
  ate(s: Shop): boolean {
    if (!this.party.length || !['restaurant', 'cafe', 'bakery', 'vendor'].includes(s.kind)) return false
    this.moment('yemek', 8, true)
    return true
  }
}
