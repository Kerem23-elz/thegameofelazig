/**
 * Stories in several steps, told by people the player knows: the trip up to Harput with Mehmet dede, a wedding with the Çayda Çıra, and a
 * day at the match with the cousins. One at a time; the step reached is kept.
 */
import type * as THREE from 'three'
import type { Company } from './company'
import type { Heightfield } from './data'
import type { MatchDay } from './match'
import { FOLK, type Who } from './pals'
import type { Ped, Pedestrians } from './pedestrians'
import { BAR, Wedding } from './wedding'

export type SagaId = 'harput' | 'cira' | 'mac'
export interface Place {
  name: string
  x: number
  z: number
}
export interface SagaHost {
  scene: THREE.Scene
  hf: Heightfield
  peds: Pedestrians
  match: MatchDay
  company(): Company
  me(): { x: number; z: number }
  /** on foot and out of doors */
  outside(): boolean
  inStand(): boolean
  hour(): number
  setHour(h: number): void
  find(q: string): Place | undefined
  /** free ground with this radius, as near as possible */
  open(x: number, z: number, r: number): { x: number; z: number }
  way(x: number, z: number): void
  say(p: Ped, t: string, secs: number): void
  notify(t: string, k?: 'good' | 'bad' | 'mission'): void
  chime(up?: boolean): void
  drum(step: number, vol: number, air: 'cayda-cira' | 'dik-halay'): void
  applause(): void
  pay(n: number): void
  ear(): { x: number; z: number }
  night(): number
}
interface Step {
  text: string
  /** where it happens; the way there is marked */
  at?: () => Place | undefined
  /** shown near the place for E */
  ask?: () => string | null
  go?: () => void
  /** a few times a second */
  done: (dt: number) => boolean
  enter?: () => void
}
interface Tale {
  title: string
  who: string
  intro: string
  reward: number
  outro: string
  steps: Step[]
}
const SAVE = 'elazig:gorevler'
/** presses that count, out of this many bars */
const NEED = 7,
  BARS = 12

export class Sagas {
  active: SagaId | null = null
  step = 0
  finished: SagaId[] = []
  private tales: Record<SagaId, Tale>
  private lines: [Who, string][] = []
  private gap = 0
  private t = 0
  private marked = false
  private tick = 0
  private began = false
  private wedding: Wedding | null = null
  get feasting() {
    return !!this.wedding
  }
  private told = false
  /** the dance: bars gone by, hits, and whether this bar was played */
  private play: { bar: number; hits: number; hit: boolean; last: string; lastT: number } | null = null
  private ate = false
  private sang = 0
  private hall: Place | undefined

  constructor(private h: SagaHost) {
    this.tales = { harput: this.harput(), cira: this.cira(), mac: this.mac() }
    try {
      const o = JSON.parse(localStorage.getItem(SAVE) || '{}')
      if (o.active in this.tales) {
        this.active = o.active
        this.step = Math.max(0, Math.min(this.tales[o.active as SagaId].steps.length - 1, o.step | 0))
      }
      if (Array.isArray(o.finished)) this.finished = o.finished.filter((k: string) => k in this.tales)
    } catch {
      /* ignore */
    }
  }
  private save() {
    try {
      localStorage.setItem(SAVE, JSON.stringify({ active: this.active, step: this.step, finished: this.finished }))
    } catch {
      /* ignore */
    }
  }

  // ---------- for the telephone and the screen ----------
  list() {
    return (Object.keys(this.tales) as SagaId[]).map((id) => {
      const t = this.tales[id]
      return { id, title: t.title, who: t.who, intro: t.intro, reward: t.reward, steps: t.steps.length, step: this.active === id ? this.step : 0, on: this.active === id, done: this.finished.includes(id), text: this.active === id ? t.steps[this.step].text : '' }
    })
  }
  get line(): { title: string; text: string } | null {
    if (!this.active) return null
    const t = this.tales[this.active]
    return { title: `${t.title} · ${this.step + 1}/${t.steps.length}`, text: t.steps[this.step].text }
  }
  /** the bar of the dance: where in it we are, and how it goes */
  get beat() {
    const p = this.play
    if (!p || !this.wedding) return null
    return { at: (this.wedding.t / BAR) % 1, hits: p.hits, need: NEED, left: Math.max(0, BARS - p.bar), say: performance.now() - p.lastT < 700 ? p.last : '' }
  }
  get dancing() {
    return !!this.play
  }

  start(id: SagaId) {
    this.stop()
    this.active = id
    this.step = 0
    this.began = false
    this.ate = false
    this.sang = 0
    this.save()
    this.h.notify(`${this.tales[id].title}: ${this.tales[id].steps[0].text}`, 'mission')
    this.h.chime()
  }
  stop() {
    this.endDance()
    this.active = null
    this.lines = []
    this.save()
  }
  private next() {
    const T = this.tales[this.active!]
    this.marked = false
    this.began = false
    this.t = 0
    if (++this.step < T.steps.length) {
      this.save()
      this.h.chime()
      this.h.notify(T.steps[this.step].text, 'mission')
      return
    }
    const first = !this.finished.includes(this.active!)
    if (first) this.finished.push(this.active!)
    this.active = null
    this.step = 0
    this.save()
    // the second time it is for the fun of it
    const pay = first ? T.reward : Math.round(T.reward / 4)
    this.h.pay(pay)
    this.h.chime()
    this.h.notify(`${T.title} tamam · +₺${pay.toLocaleString('tr-TR')}`, 'good')
    setTimeout(() => this.h.notify(T.outro, 'mission'), 2400)
  }

  // ---------- running ----------
  /** E: true when the story takes it */
  press(): boolean {
    if (this.play) {
      this.hit()
      return true
    }
    const s = this.here()
    if (!s?.ask?.()) return false
    s.go?.()
    return true
  }
  prompt(): string {
    return this.play ? '[E] Işık ortaya gelince mumları kaldır' : (this.here()?.ask?.() ?? '')
  }
  private near(p: Place | undefined, r: number) {
    const m = this.h.me()
    return !!p && Math.hypot(p.x - m.x, p.z - m.z) < r
  }
  private here(): Step | null {
    if (!this.active || !this.h.outside()) return null
    const s = this.tales[this.active].steps[this.step]
    return s.ask && (!s.at || this.near(s.at(), 11)) ? s : null
  }
  update(dt: number) {
    this.scenery(dt)
    if (!this.active) return
    const s = this.tales[this.active].steps[this.step]
    if (!this.began) {
      this.began = true
      this.told = false
      s.enter?.()
    }
    if (!this.marked && s.at) {
      const p = s.at()
      if (p) {
        this.marked = true
        if (!this.near(p, 40)) this.h.way(p.x, p.z)
      }
    }
    // somebody is telling something
    this.gap -= dt
    if (this.lines.length && this.gap <= 0) {
      const [who, text] = this.lines[0]
      const q = this.h.company().of(who)
      if (q.state === 'with') {
        this.lines.shift()
        const secs = 2.2 + text.length * 0.055
        if (q.p.active) this.h.say(q.p, text, secs)
        else this.h.notify(`${FOLK[who].name}: ${text}`, 'mission')
        this.gap = secs + 0.5
      } else this.lines = []
    }
    this.tick += dt
    if (this.tick < 0.25) return
    if (s.done(this.tick)) this.next()
    this.tick = 0
  }
  /** something to eat was bought together */
  meal() {
    this.ate = true
  }
  private tell(who: Who, ...l: string[]) {
    this.lines = l.map((t) => [who, t])
    this.gap = 0.6
    this.told = true
  }
  private with(...w: Who[]) {
    return w.every((id) => this.h.company().of(id).state === 'with')
  }
  private fetch(...w: Who[]) {
    const c = this.h.company()
    for (const id of w) if (c.of(id).state !== 'with' && c.of(id).coming <= 0) this.h.notify(c.call(id, this.h.hour()))
  }
  /** whoever went home in between is rung up again */
  private along(dt: number, ...w: Who[]) {
    if (this.with(...w)) return true
    this.t += dt
    if (this.t > 12) {
      this.t = 0
      this.fetch(...w)
    }
    return false
  }
  /** a stop on the way where somebody talks; over when all is said */
  private stopAt(text: string, q: string[], r: number, who: Who, ...l: string[]): Step {
    const at = () => q.map((k) => this.h.find(k)).find(Boolean)
    return {
      text,
      at,
      done: (dt) => {
        if (!this.along(dt, who)) return false
        if (!this.told) {
          if (this.h.outside() && this.near(at(), r)) this.tell(who, ...l)
          return false
        }
        return !this.lines.length && this.gap <= 0
      },
    }
  }

  // ---------- the three stories ----------
  private harput(): Tale {
    const tea = { t: 0 }
    return {
      title: 'Dedenin Harput’u',
      who: 'Mehmet dede',
      intro: 'Mehmet dede yıllardır Harput’a çıkmadı. Onu al, gençliğinin geçtiği yerleri beraber gezin.',
      reward: 1500,
      outro: 'Mehmet dede akşam Suna babaanneye bütün günü baştan anlattı.',
      steps: [
        { text: 'Mehmet dedenin gelmesini bekle (gece uyur, sabah 06:00’dan sonra)', enter: () => this.fetch('mehmet'), done: (dt) => this.along(dt, 'mehmet') },
        this.stopAt('Dedeyle Harput Kalesi’ne çık, yanında dur', ['harput kalesi'], 120, 'mehmet', 'Şu kaleye bak hele… Çocukken surlarında saklambaç oynardık.', 'Urartular yapmış derler. Harcına süt kattıkları söylenir, ondan Süt Kalesi de derler.', 'Babam ilk kamyonu aldığı gün bizi buraya çıkarmıştı. Ova ayaklarımızın altındaydı.'),
        this.stopAt('Ulu Cami’ye gidin: dedenin anlatacağı var', ['harput ulu camii', 'ulu cami'], 80, 'mehmet', 'Minareye bak evladım, eğri durur. Sekiz yüz yılı geçti, bir türlü yıkılmadı.', 'İnsan da öyledir. Biraz eğilir ama ayakta kalır.'),
        {
          text: 'Arap Baba’nın orada dedeyle çay iç',
          at: () => this.h.find('arap baba'),
          ask: () => (tea.t ? null : this.with('mehmet') ? '[E] Dedeyle çay iç' : null),
          go: () => {
            tea.t = 0.01
            const d = this.h.company().of('mehmet').p
            d.carry = this.h.peds.hero.carry = 'cay'
            this.tell('mehmet', 'Harput’ta çayın tadı başka olur.', 'Suna’yı ilk bu sokakta gördüm. Kamyonu yokuşta bıraktım, el frenini unutmuşum!', 'Kamyon aşağı, ben peşinde… O da kapıdan gülüyor. Anladım ki evleneceğiz.')
          },
          enter: () => void (tea.t = 0),
          done: () => {
            if (!tea.t || this.lines.length || this.gap > 0) return false
            this.h.company().of('mehmet').p.carry = this.h.peds.hero.carry = undefined
            return true
          },
        },
        {
          text: 'Dedeyi eve, Kaya Apartmanı’na götür',
          at: () => this.h.find('kaya apartmani'),
          done: (dt) => this.along(dt, 'mehmet') && this.near(this.h.find('kaya apartmani'), 32),
        },
      ],
    }
  }

  private place() {
    if (this.hall) return this.hall
    const p = this.h.find('hazar dugun') ?? this.h.find('kultur park')
    if (!p) return undefined
    const o = this.h.open(p.x, p.z, 15)
    return (this.hall = { name: 'Düğün alanı', ...o })
  }
  private cira(): Tale {
    return {
      title: 'Çayda Çıra',
      who: 'Egemen',
      intro: 'Egemen’in ablası evleniyor. Davul zurna hazır, mumlar yanacak ve halkada bir kişi eksik: sen.',
      reward: 1800,
      outro: 'Düğünde herkes seni konuşuyor: “Mumu söndürmeden oynadı!”',
      steps: [
        { text: 'Egemen’in gelmesini bekle (gece uyur, sabah 06:00’dan sonra)', enter: () => this.fetch('egemen'), done: (dt) => this.along(dt, 'egemen') },
        { text: 'Düğün alanına git', at: () => this.place(), done: () => this.h.outside() && this.near(this.place(), 24) },
        {
          text: 'Hava kararınca mumlar yakılacak',
          at: () => this.place(),
          ask: () => (this.dark() ? null : '[E] Akşamı bekle'),
          go: () => this.h.setHour(20.6),
          done: () => this.dark(),
        },
        {
          text: 'Halkaya gir, Çayda Çıra oyna',
          at: () => this.place(),
          enter: () => this.with('egemen') && this.tell('egemen', 'Gel gel, seni bekliyorlar! Tabakları al, davulu dinle.', 'Işık ortaya gelince mumları kaldır, gerisi kendiliğinden gelir.'),
          ask: () => (this.wedding ? '[E] Halkaya gir' : null),
          go: () => this.dance(),
          done: () => this.sang > 0,
        },
      ],
    }
  }
  private dark() {
    const h = this.h.hour()
    return h >= 19.5 || h < 4
  }
  private dance() {
    const w = this.wedding!
    this.play = { bar: 0, hits: 0, hit: false, last: '', lastT: 0 }
    const p = w.place()
    Object.assign(this.h.peds.hero, { x: p.x, z: p.z })
    this.bar = Math.floor(w.t / BAR + 0.5)
  }
  private bar = 0
  private hit() {
    const p = this.play!,
      w = this.wedding!
    if (p.hit || !p.bar) return
    p.hit = true
    // the middle of the bar is the moment
    const off = Math.abs(((w.t / BAR) % 1) - 0.5) * BAR
    p.last = off < 0.16 ? 'Harika!' : off < 0.34 ? 'Güzel' : 'Kaçtı'
    p.lastT = performance.now()
    if (off < 0.34) {
      p.hits++
      w.swell = off < 0.16 ? 1 : 0.75
      this.h.chime()
    }
  }
  private endDance() {
    if (!this.play) return
    this.play = null
    this.h.peds.hero.rig = undefined
    this.h.peds.hero.move = 0
  }
  private scenery(dt: number) {
    const p = this.active === 'cira' || this.wedding ? this.place() : undefined
    if (!p) return
    const want = (this.active === 'cira' && this.near(p, 220)) || (!!this.wedding && this.near(p, 90))
    if (want && !this.wedding) this.wedding = new Wedding(this.h.scene, this.h.peds, this.h.hf, p.x, p.z, (n, v, id) => this.h.drum(n, v, id))
    if (!want && this.wedding) {
      this.endDance()
      this.wedding.dispose()
      this.wedding = null
    }
    const w = this.wedding
    if (!w) return
    const e = this.h.ear()
    const k = this.play
    w.update(Math.min(dt, 0.1), Math.hypot(e.x - p.x, e.z - p.z), k ? this.h.peds.hero : null)
    w.halay = this.active !== 'cira' && !k
    w.light(this.h.night())
    if (!k) return
    // a press belongs to the bar in whose middle it falls
    const b = Math.floor(w.t / BAR)
    if (b !== this.bar) {
      this.bar = b
      k.bar++
      k.hit = false
      if (k.bar > BARS) {
        const ok = k.hits >= NEED
        this.endDance()
        this.h.applause()
        if (ok) {
          this.sang = 1
          if (this.with('egemen')) this.tell('egemen', 'Helal olsun! Bir tek mum bile sönmedi.')
        } else this.h.notify(`${k.hits}/${NEED} · az kaldı. Davulu dinle, bir daha dene`, 'bad')
      }
    }
  }

  private mac(): Tale {
    const office = (): Place => ({ name: 'Atatürk Stadyumu', ...this.h.match.office() })
    return {
      title: 'Maç Günü',
      who: 'Ömer ve Eymen',
      intro: 'Kuzenler maça gitmek istiyor: önce köfte, sonra tribün. Gakgoşlarla omuz omuza.',
      reward: 1600,
      outro: 'Ömer’in sesi kısıldı, Eymen hâlâ tezahürat yapıyor.',
      steps: [
        { text: 'Ömer ile Eymen’in gelmesini bekle (gece uyurlar, sabah 06:00’dan sonra)', enter: () => this.fetch('omer', 'eymen'), done: (dt) => this.along(dt, 'omer', 'eymen') },
        {
          text: 'Maçtan önce köfteciden ya da lokantadan bir şeyler ye',
          at: () => this.h.find('kofte') ?? this.h.find('lokanta'),
          enter: () => {
            this.ate = false
            this.tell('omer', 'Aç karnına tezahürat olmaz. Önce köfte ekmek!')
          },
          done: () => this.ate,
        },
        {
          text: 'Stadyuma git, gişeden bilet al',
          at: office,
          ask: () => (this.h.match.open || this.h.match.ticket ? null : '[E] Maç saatini bekle'),
          go: () => {
            this.h.setHour(18.5)
            this.h.match.begin('doors')
          },
          done: () => !!this.h.match.ticket,
        },
        { text: 'Kapıdan tribüne gir', done: () => this.h.inStand() },
        {
          text: 'Tribünde omuz omuza yap (F) ve 15 saniye bırakma',
          enter: () => this.tell('eymen', 'Gel araya, kolunu at! Bordo beyaz!'),
          done: (dt) => {
            if (this.h.inStand() && this.h.match.arms) this.t += dt
            return this.t > 15
          },
        },
        {
          text: 'Kuzenlerle maçı izle',
          done: (dt) => {
            if (this.h.inStand()) this.t += dt
            return this.t > 45 || (this.h.match.game?.score[0] ?? 0) > 0
          },
        },
      ],
    }
  }
}
