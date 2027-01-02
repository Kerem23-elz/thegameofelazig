import { BIZ, DAYK, HOUSE_M2, HOUSE_MONTHS, HOUSE_RATE, DOWN, JOBS, JOB_GOODS, MIN_COST, MONTH, PROGRAMS, RENT_M2, SHOP_RENT_M2, STALL_DEFS, TRADE_MONTHS, TRADE_RATE, WORKDAYS, WORKERS, makeTask, orderTask, quizTask, tl, type BizDef, type JobDef, type ProgramDef, type StallDef, type Task } from './careerdata'

/** Work, school, stalls, shops, flats and loans: the bookkeeping only. What stands in the street is made in workworld.ts. */

export interface Spot {
  x: number
  z: number
  y: number
  nx: number
  nz: number
  /** street or neighbourhood */
  where: string
  /** how busy the place is, 0..1 */
  f: number
  /** price level against the middle of the city */
  k: number
  village?: boolean
  /** radius within which one is at the door */
  r?: number
}
/** jobs with a night shift */
const NIGHT = ['pompaci', 'hemsire', 'doktor', 'polis', 'firinci']

export interface Site {
  x: number
  z: number
  r: number
  n: string
}
export interface HomeAd extends Spot {
  n: string
  m2: number
  rooms: string
  price: number
  rent: number
}
export interface Home extends HomeAd {
  let: boolean
  /** share of the price still owed is in loans with this key */
  key: string
}
export interface ShopAd extends Spot {
  m2: number
  rent: number
  /** a going concern that is handed over: which trade, and whose */
  def?: string
  was?: string
}
export interface Worker {
  n: string
  skill: number
  pay: number
}
export interface BizEvent {
  t: string
  a: string
  b: string
  id: 'bulk' | 'broken' | 'check' | 'raise' | 'star'
  v: number
}
export interface Biz {
  key: string
  def: string
  name: string
  spot: Spot
  rent: number
  rep: number
  price: number
  staff: Worker[]
  stock: number
  cash: number
  decor: number
  ad: number
  auto: boolean
  hist: number[]
  rev: number
  cust: number
  lost: number
  ev: BizEvent | null
  broke: number
  born: number
}
export interface Stall {
  def: string
  stock: Record<string, number>
  price: number
  spot: { x: number; z: number; yaw: number; f: number } | null
  rep: number
  permit: number
  helper: boolean
  took: number
  sold: number
}
export interface Loan {
  kind: 'ev' | 'esnaf'
  key?: string
  pay: number // a month
  days: number
  late: number
}
export interface CareerState {
  clock: number
  energy: number
  dips: string[]
  prog: { id: string; done: number } | null
  job: { id: string; site: Site; xp: number; rank: number; shifts: number; warn: number; rested: number } | null
  shifts: number
  errands: number
  stall: Stall | null
  biz: Biz[]
  homes: Home[]
  loans: Loan[]
  log: { t: string; v: number }[]
}
export const newCareer = (): CareerState => ({ clock: 0, energy: 100, dips: [], prog: null, job: null, shifts: 0, errands: 0, stall: null, biz: [], homes: [], loans: [], log: [] })

export interface Session {
  kind: 'interview' | 'shift' | 'lesson' | 'serve' | 'till'
  title: string
  tasks: Task[]
  i: number
  ok: number
  done?: { good: boolean; head: string; lines: string[] }
  job?: JobDef
  site?: Site
  key?: string
}

interface Deps {
  money: () => number
  bank: () => number
  add: (v: number) => void
  addBank: (v: number) => void
  notify: (t: string, kind?: string) => void
  hour: () => number
  setHour: (h: number) => void
  cold: () => boolean
  rain: () => boolean
  changed: () => void
}

const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v))
/** hours booked at a time: small enough for customers to come singly */
const STEP = 0.0625
const OPEN = 8,
  CLOSE = 22
/** how customers spread over the day, one on average between 8 and 22 */
const curve = (h: number) => (h < OPEN || h >= CLOSE ? 0 : 0.55 + 0.75 * Math.exp(-(((h - 12.5) / 2.2) ** 2)) + 0.75 * Math.exp(-(((h - 18) / 2.4) ** 2)))
const CURVE_SUM = Array.from({ length: 14 }, (_, i) => curve(OPEN + i + 0.5)).reduce((a, b) => a + b, 0)
export const monthly = (p: number, r: number, n: number) => (p * r) / (1 - (1 + r) ** -n)

export class Career {
  session: Session | null = null
  /** the player stands at the stall */
  attend = false
  /** customers in front of it */
  waiting = 0
  private waitT = 8
  private acc = 0
  private sell = 0
  constructor(
    public s: CareerState,
    private d: Deps,
  ) {}

  // ---------- money ----------
  note(t: string, v: number) {
    this.s.log.unshift({ t, v: Math.round(v) })
    this.s.log.length = Math.min(this.s.log.length, 24)
  }
  earn(t: string, v: number) {
    this.d.add(v)
    this.note(t, v)
  }
  /** from the pocket first, then from the account */
  take(t: string, v: number, quiet = false): boolean {
    const m = this.d.money()
    if (m + this.d.bank() < v) {
      if (!quiet) this.d.notify(`Param yetmiyor · ${tl(v)} gerekli`, 'bad')
      return false
    }
    const c = Math.min(m, v)
    this.d.add(-c)
    if (v > c) this.d.addBank(-(v - c))
    this.note(t, -v)
    return true
  }
  has(dip?: string) {
    return !dip || this.s.dips.includes(dip)
  }
  jobDef() {
    return this.s.job && JOBS.find((j) => j.id === this.s.job!.id)!
  }
  salary() {
    const j = this.jobDef()
    return j ? j.pay[this.s.job!.rank] : 0
  }
  /** what comes in during a month, for the bank */
  income() {
    const biz = this.s.biz.reduce((a, b) => a + (b.hist.length ? Math.max(0, (b.hist.reduce((x, y) => x + y, 0) / b.hist.length) * MONTH) : 0), 0)
    return Math.round(this.salary() + biz + this.s.homes.reduce((a, h) => a + (h.let ? h.rent : 0), 0))
  }
  owedMonthly() {
    return this.s.loans.reduce((a, l) => a + l.pay, 0)
  }

  // ---------- work ----------
  /** every job is open to everybody; whoever has learnt it at school starts one rank higher */
  startRank(job: JobDef) {
    return job.need && this.has(job.need) ? 1 : 0
  }
  apply(job: JobDef, site: Site) {
    const used = new Set<string>()
    const kinds = job.tasks.slice(0, 2)
    this.open({ kind: 'interview', title: `${job.n} · iş görüşmesi`, job, site, tasks: kinds.map((k) => makeTask(job, k, used, JOB_GOODS[job.id] ?? JOB_GOODS.kasiyer)), i: 0, ok: 0 })
  }
  quit() {
    if (!this.s.job) return
    this.d.notify(`${this.s.job.site.n} işinden ayrıldın`)
    this.s.job = null
    this.d.changed()
  }
  /** why a shift cannot start now, or nothing */
  noShift(): string {
    const j = this.s.job,
      h = this.d.hour()
    if (!j) return 'Önce bir işe gir'
    // petrol stations, hospitals, the police and bakeries work round the clock
    if (!NIGHT.includes(j.id) && (h < 6 || h >= 20)) return 'Mesai 06:00 ile 20:00 arasında başlar'
    return ''
  }
  shift() {
    const why = this.noShift()
    if (why) return this.d.notify(why, 'bad')
    const job = this.jobDef()!
    const used = new Set<string>()
    const goods = JOB_GOODS[job.id] ?? JOB_GOODS.kasiyer
    this.open({ kind: 'shift', title: `${job.ranks[this.s.job!.rank]} · ${this.s.job!.site.n}`, job, tasks: Array.from({ length: 6 }, (_, i) => makeTask(job, job.tasks[i % job.tasks.length], used, goods)), i: 0, ok: 0 })
  }

  // ---------- school ----------
  enrol(p: ProgramDef) {
    if (this.s.prog) return this.d.notify('Önce başladığın okulu bitir ya da bırak', 'bad')
    if (p.fee && !this.take(p.n + ' kayıt', p.fee)) return
    this.s.prog = { id: p.id, done: 0 }
    this.d.notify(`${p.n} kaydın yapıldı · derse git`, 'good')
    this.d.changed()
  }
  drop() {
    this.s.prog = null
    this.d.changed()
  }
  program() {
    return this.s.prog && PROGRAMS.find((p) => p.id === this.s.prog!.id)!
  }
  noLesson(): string {
    const h = this.d.hour()
    if (!this.s.prog) return 'Önce bir okula kaydol'
    if (h < 8 || h >= 20) return 'Dersler 08:00 ile 20:00 arasında'
    return ''
  }
  lesson() {
    const why = this.noLesson()
    if (why) return this.d.notify(why, 'bad')
    const p = this.program()!
    const used = new Set<string>()
    this.open({ kind: 'lesson', title: `${p.n} · ${this.s.prog!.done + 1}. ${this.s.prog!.done + 1 === p.lessons ? 'dönem, bitirme sınavı' : 'dönem'}`, tasks: Array.from({ length: 5 }, (_, i) => quizTask(p.topics[i % p.topics.length], used, 'Sınav')), i: 0, ok: 0 })
  }

  // ---------- a run of questions ----------
  private open(s: Session) {
    this.session = s
    this.d.changed()
  }
  answer(ok: boolean) {
    const s = this.session
    if (!s || s.done) return
    if (ok) s.ok++
    s.i++
    if (s.i >= s.tasks.length) this.finish(s)
    this.d.changed()
  }
  /** leaving early counts the rest as wrong */
  close() {
    const s = this.session
    if (s && !s.done && s.i > 0) this.finish(s)
    this.session = null
    this.d.changed()
  }
  private finish(s: Session) {
    const n = s.tasks.length,
      st = this.s
    if (s.kind === 'interview') {
      const good = s.ok >= 1
      if (good) st.job = { id: s.job!.id, site: s.site!, xp: s.job!.need && this.has(s.job!.need) ? 150 : 0, rank: this.startRank(s.job!), shifts: 0, warn: 0, rested: 0 }
      s.done = good ? { good, head: 'İşe alındın!', lines: [`${s.site!.n} · ${s.job!.ranks[this.startRank(s.job!)]}`, `Aylık net ${tl(s.job!.pay[this.startRank(s.job!)])} · vardiya başı ${tl(s.job!.pay[this.startRank(s.job!)] / WORKDAYS)}`, 'İş yerinin kapısında ya da içeride, tezgâhta mesaiye başla.'] } : { good, head: 'Olmadı', lines: ['Görüşmede en az bir soruyu bilmen gerekiyordu. Tekrar deneyebilirsin.'] }
    } else if (s.kind === 'shift') {
      const j = st.job!,
        def = s.job!
      const base = def.pay[j.rank] / WORKDAYS
      const bonus = s.ok === n ? base * 0.1 : 0
      const tips = def.tips ? Math.round(def.tips * s.ok * (0.7 + Math.random() * 0.6)) : 0
      this.earn(`${def.n} maaşı`, Math.round(base + bonus))
      if (tips) this.earn('Bahşiş', tips)
      j.xp += 10 + s.ok * 5
      j.shifts++
      st.shifts++
      // work and school tire, but never stop anybody from going on
      st.energy = Math.min(st.energy, Math.max(25, st.energy - 55))
      const lines = [`${n} işten ${s.ok} doğru`, `Yevmiye ${tl(base)}${bonus ? ` · kusursuz iş primi ${tl(bonus)}` : ''}${tips ? ` · bahşiş ${tl(tips)}` : ''}`]
      const need = [150, 420][j.rank]
      let head = s.ok >= n - 1 ? 'Harika bir gün!' : s.ok * 2 >= n ? 'Mesai bitti' : 'Zor bir gündü'
      if (s.ok * 2 < n) {
        j.warn++
        lines.push(j.warn >= 3 ? 'Üçüncü uyarı: işten çıkarıldın.' : `Patron uyardı (${j.warn}/3)`)
      } else if (s.ok >= n - 1) j.warn = Math.max(0, j.warn - 1)
      if (need && j.xp >= need && j.warn < 3) {
        j.rank++
        head = 'Terfi ettin!'
        lines.push(`Yeni unvan: ${def.ranks[j.rank]} · aylık net ${tl(def.pay[j.rank])}`)
      } else if (need) lines.push(`Terfiye ${Math.max(0, need - j.xp)} puan kaldı`)
      if (j.warn >= 3) st.job = null
      this.skip(8)
      s.done = { good: s.ok * 2 >= n, head, lines }
    } else if (s.kind === 'lesson') {
      const p = this.program()!
      const good = s.ok >= 3
      st.energy = Math.min(st.energy, Math.max(25, st.energy - 25))
      const lines = [`5 sorudan ${s.ok} doğru · geçmek için 3 gerekli`]
      let head = good ? 'Dönemi geçtin' : 'Bu dönem kaldın'
      if (good && ++st.prog!.done >= p.lessons) {
        st.dips.push(p.id)
        st.prog = null
        head = 'Mezun oldun!'
        lines.push(`Diploman hazır: ${p.n}`, `Açılan işler: ${p.opens}`)
      } else if (good) lines.push(`${p.lessons - st.prog!.done} dönem kaldı`)
      this.skip(3)
      s.done = { good, head, lines }
    } else if (s.kind === 'serve') {
      const q = st.stall!,
        t = s.tasks[0]
      const good = s.ok > 0
      let sum = 0
      if (good && t.k === 'order')
        for (const g of t.goods) {
          const c = Math.min(t.want[g.id] ?? 0, q.stock[g.id] ?? 0)
          q.stock[g.id] -= c
          sum += c * g.p * (1 + q.price)
          q.sold += c
        }
      const tip = good ? Math.round(sum * (0.1 + Math.random() * 0.15)) : 0
      if (sum) {
        this.d.add(sum + tip)
        q.took += sum + tip
      }
      q.rep = clamp(q.rep + (good ? 2.5 : -3), 0, 100)
      this.waiting = Math.max(0, this.waiting - 1)
      s.done = { good, head: good ? 'Afiyet olsun!' : 'Müşteri gitti', lines: [good ? `${tl(sum)} satış · ${tl(tip)} bahşiş` : 'Sipariş yanlış ya da geç kaldı.'] }
    } else {
      const b = st.biz.find((x) => x.key === s.key)
      if (b) {
        const def = this.def(b)
        const v = def.basket * def.base * DAYK * 0.035 * s.ok * (1 + b.price)
        b.cash += v
        b.rev += v
        b.cust += s.ok
        b.stock = Math.max(0, b.stock - v * def.cogs)
        b.rep = clamp(b.rep + s.ok * 0.9 - (n - s.ok), 0, 100)
        st.energy = Math.min(st.energy, Math.max(25, st.energy - 30))
        this.skip(3)
        s.done = { good: s.ok * 2 >= n, head: 'Tezgâhtan çekildin', lines: [`${n} müşteriden ${s.ok} tanesi memnun`, `Kasaya ${tl(v)} girdi`] }
      }
    }
  }

  // ---------- time ----------
  /** hours go by while playing */
  tick(dh: number, real: number) {
    this.s.energy = Math.min(100, this.s.energy + dh * 1.5)
    this.run(dh, this.d.hour())
    const q = this.s.stall
    if (q?.spot && this.attend && this.stallRate(q, this.d.hour()) > 0 && this.stocked(q)) {
      this.waitT -= real
      if (this.waitT <= 0 && this.waiting < 3) {
        this.waiting++
        this.waitT = (9 + Math.random() * 12) / Math.max(0.35, q.spot.f)
      }
    } else if (!this.attend) this.waiting = 0
  }
  /** a shift, a lesson or a night passes at once */
  skip(h: number) {
    const at = this.d.hour()
    const was = this.attend
    this.attend = false
    for (let i = 0; i < h; i += 0.5) this.run(Math.min(0.5, h - i), (at + i) % 24)
    this.attend = was
    this.d.setHour((at + h) % 24)
  }
  sleep(h: number) {
    // lying down again straight after getting up does not make days pass
    const real = this.s.energy < 90 || this.d.hour() >= 20 || this.d.hour() < 5
    if (real) for (let i = 0, a = this.d.hour(); i < h; i += 0.5) this.run(Math.min(0.5, h - i), (a + i) % 24)
    this.s.energy = 100
  }
  private run(dh: number, h: number) {
    this.acc += dh
    while (this.acc >= STEP) {
      this.acc -= STEP
      const day = Math.floor(this.s.clock / 24)
      this.s.clock += STEP
      this.stallStep(STEP, h)
      for (const b of this.s.biz) this.bizStep(b, STEP, h)
      if (Math.floor(this.s.clock / 24) !== day) this.daily()
    }
  }
  private daily() {
    const s = this.s
    for (const b of [...s.biz]) this.bizDay(b)
    const q = s.stall
    if (q) {
      if (q.permit > 0) q.permit--
      if (q.helper) {
        const w = Math.round(MIN_COST / MONTH / 2)
        if (!this.take('Çırak yevmiyesi', w, true)) {
          q.helper = false
          this.d.notify('Çırağın parasını veremedin, işi bıraktı', 'bad')
        }
      }
    }
    let rent = 0
    for (const h of s.homes) if (h.let) rent += h.rent / MONTH
    if (rent) this.earn('Kira geliri', Math.round(rent))
    for (const l of [...s.loans]) {
      const due = Math.round(l.pay / MONTH)
      if (this.take(l.kind === 'ev' ? 'Konut kredisi' : 'Esnaf kredisi', due, true)) {
        l.late = Math.max(0, l.late - 1)
        if (--l.days <= 0) {
          s.loans.splice(s.loans.indexOf(l), 1)
          this.d.notify('Kredin bitti, hayırlı olsun!', 'good')
        }
      } else {
        l.late++
        l.pay *= 1.01
        if (l.kind === 'ev' && l.late >= 7) this.seize(l)
        else this.d.notify(`Kredi taksitini ödeyemedin (${l.late}. gün) · gecikme faizi işledi`, 'bad')
      }
    }
    this.d.changed()
  }
  private seize(l: Loan) {
    const h = this.s.homes.find((x) => x.key === l.key)
    this.s.loans.splice(this.s.loans.indexOf(l), 1)
    if (!h) return
    this.s.homes.splice(this.s.homes.indexOf(h), 1)
    const back = Math.max(0, h.price * 0.8 - this.left(l))
    if (back) this.earn('Banka satışından kalan', back)
    this.d.notify(`Banka ${h.n} evine el koydu`, 'bad')
  }

  // ---------- stall ----------
  stallDef(q = this.s.stall): StallDef | undefined {
    return q ? STALL_DEFS.find((d) => d.id === q.def) : undefined
  }
  stocked(q: Stall) {
    return Object.values(q.stock).some((v) => v > 0)
  }
  /** customers per hour */
  stallRate(q: Stall, h: number) {
    const d = this.stallDef(q)!
    if (!q.spot || h < 6 || h >= 23.5) return 0
    const [a, b] = d.peak
    const t = h >= a && h <= b ? 1 : 0.4
    const w = this.d.rain() ? 0.55 : this.d.cold() ? (d.id === 'kestane' ? 2 : d.id === 'simit' ? 1 : 0.75) : 1
    return d.rate * (0.25 + q.spot.f) * t * w * (0.6 + q.rep / 125) * Math.exp(-2.4 * q.price) * (this.has('girisim') ? 1.1 : 1)
  }
  private stallStep(dh: number, h: number) {
    const q = this.s.stall
    if (!q?.spot || (!this.attend && !q.helper)) return
    const rate = this.stallRate(q, h)
    if (!rate) return
    if (q.permit <= 0 && Math.random() < 0.05 * dh) {
      q.spot = null
      const fine = Math.min(2500, this.d.money())
      this.d.add(-fine)
      this.note('Zabıta cezası', -fine)
      this.d.notify(`Zabıta geldi · izin belgen yok, tezgâh kapatıldı · −${tl(fine)}`, 'bad')
      return this.d.changed()
    }
    this.sell += rate * dh * (q.helper && !this.attend ? 0.75 : 1)
    const d = this.stallDef(q)!
    let got = 0
    while (this.sell >= 1) {
      this.sell--
      const l = d.goods.filter((g) => q.stock[g.id] > 0)
      if (!l.length) {
        if (this.attend) this.d.notify('Tezgâhta mal bitti · toptancıdan al', 'bad')
        q.rep = Math.max(0, q.rep - 1)
        this.sell = 0
        break
      }
      const g = l[Math.floor(Math.random() * l.length)]
      q.stock[g.id]--
      q.sold++
      got += g.p * (1 + q.price)
      q.rep = Math.min(100, q.rep + 0.08)
    }
    if (got) {
      this.d.add(got)
      q.took += got
    }
  }
  buyStall(d: StallDef) {
    if (!this.take(d.n, d.price)) return
    const old = this.s.stall
    if (old) this.earn('Eski tezgâh satıldı', Math.round(this.stallDef(old)!.price * 0.5))
    this.s.stall = { def: d.id, stock: Object.fromEntries(d.goods.map((g) => [g.id, 0])), price: 0, spot: null, rep: 40, permit: 0, helper: false, took: 0, sold: 0 }
    this.d.notify(`${d.n} senin · mal al ve sokakta kur`, 'good')
    this.d.changed()
  }
  /** shopkeepers one has helped speak for one at the wholesaler's */
  discount() {
    return Math.min(0.1, Math.floor(this.s.errands / 3) * 0.01)
  }
  buyGoods(id: string, n: number) {
    const q = this.s.stall,
      g = this.stallDef()?.goods.find((x) => x.id === id)
    if (!q || !g) return
    if ((q.stock[id] ?? 0) + n > 200) return this.d.notify('Tezgâhta yer kalmadı (en çok 200)', 'bad')
    if (!this.take(`${g.n} × ${n}`, Math.round(g.c * n * (1 - this.discount())))) return
    q.stock[id] = (q.stock[id] ?? 0) + n
    this.d.changed()
  }
  permit() {
    const q = this.s.stall
    if (!q || !this.take('Tezgâh izni · 7 gün', 4200)) return
    q.permit += MONTH
    this.d.notify('Belediyeden izin aldın · 7 gün geçerli', 'good')
    this.d.changed()
  }
  serve() {
    const q = this.s.stall
    if (!q || !this.waiting) return
    const goods = this.stallDef()!.goods.filter((g) => q.stock[g.id] > 0)
    if (!goods.length) return this.d.notify('Satacak malın kalmadı', 'bad')
    const t = orderTask(goods, Math.min(3, ...goods.map((g) => q.stock[g.id])))
    this.open({ kind: 'serve', title: this.stallDef()!.n, tasks: [t], i: 0, ok: 0 })
  }

  // ---------- shops ----------
  def(b: Biz): BizDef {
    return BIZ.find((d) => d.id === b.def)!
  }
  fullStock(d: BizDef) {
    return Math.round(d.basket * d.base * d.cogs * DAYK * 2)
  }
  openCost(d: BizDef, ad: ShopAd) {
    return d.setup + ad.rent * 2 + Math.round(this.fullStock(d) / 2)
  }
  openBiz(d: BizDef, ad: ShopAd, name: string) {
    if (!this.has(d.need)) return this.d.notify(`${PROGRAMS.find((p) => p.id === d.need)!.n} diploması gerekli`, 'bad')
    if (this.s.biz.length >= 5) return this.d.notify('En çok 5 işletmen olabilir', 'bad')
    if (!this.take(`${name} açılışı`, this.openCost(d, ad))) return
    const { m2: _m, def: _d, was: _w, rent, ...spot } = ad
    this.s.biz.push({ key: 'b' + Date.now().toString(36), def: d.id, name: name.slice(0, 26), spot, rent, rep: 45, price: 0, staff: Array.from({ length: d.big ? 4 : 1 }, () => this.newWorker()), stock: this.fullStock(d) / 2, cash: 0, decor: 1, ad: 3, auto: true, hist: [], rev: 0, cust: 0, lost: 0, ev: null, broke: 0, born: this.s.clock })
    this.d.notify(`${name} ${d.big ? 'artık senin' : 'açıldı'} · hayırlı olsun!`, 'good')
    this.d.changed()
    return true
  }
  newWorker(): Worker {
    const skill = 0.7 + Math.random() * 0.6
    return { n: WORKERS[Math.floor(Math.random() * WORKERS.length)], skill, pay: Math.round(MIN_COST * (0.55 + 0.45 * Math.max(1, skill))) }
  }
  hire(b: Biz) {
    if (b.staff.length >= (this.def(b).big ? 24 : 8)) return
    const w = this.newWorker()
    b.staff.push(w)
    this.d.notify(`${w.n} işe başladı · işverene maliyeti ayda ${tl(w.pay)}`, 'good')
    this.d.changed()
  }
  fire(b: Biz, i: number) {
    const [w] = b.staff.splice(i, 1)
    if (w) b.cash -= w.pay / MONTH
    this.d.changed()
  }
  /** customers a day in the game that want to come in */
  demand(b: Biz) {
    const d = this.def(b)
    return d.base * DAYK * (0.35 + b.spot.f * 0.85) * (0.55 + b.rep / 110) * Math.exp(-2.2 * b.price) * (1 + b.decor * 0.07) * (b.ad > 0 ? 1.3 : 1) * (this.has('girisim') ? 1.1 : 1)
  }
  capacity(b: Biz) {
    return b.staff.reduce((a, w) => a + w.skill, 0) * this.def(b).cap * DAYK
  }
  private bizStep(b: Biz, dh: number, h: number) {
    const k = (curve(h) * dh) / CURVE_SUM
    if (!k || b.broke) return
    const d = this.def(b)
    const want = this.demand(b) * k * (this.d.rain() ? 0.85 : 1)
    const can = Math.min(want, (this.capacity(b) * dh * 1.25) / 14)
    const need = can * d.basket * d.cogs
    const got = need > 0 ? can * Math.min(1, b.stock / need) : 0
    b.stock = Math.max(0, b.stock - got * d.basket * d.cogs)
    const v = got * d.basket * (1 + b.price)
    b.cash += v
    b.rev += v
    b.cust += got
    b.lost += want - got
    // word gets round: service, empty shelves, prices
    const aim = clamp(38 + 50 * (want ? got / want : 0) + b.decor * 5 - b.price * 90, 5, 100)
    b.rep += (aim - b.rep) * 0.006 * (dh / 0.25)
  }
  private bizDay(b: Biz) {
    const d = this.def(b)
    if (this.s.clock - b.born < 12) return // opened this afternoon: counts as part of tomorrow
    const wages = b.staff.reduce((a, w) => a + w.pay, 0) / MONTH
    const fixed = b.rent / MONTH + wages + d.m2 * 9
    const goods = b.rev * (d.cogs / (1 + b.price))
    const gross = b.rev - goods - fixed
    const tax = Math.max(0, gross * 0.2)
    b.cash -= fixed + tax
    b.hist.push(Math.round(gross - tax))
    if (b.hist.length > 14) b.hist.shift()
    b.rev = b.cust = b.lost = 0
    if (b.ad > 0) b.ad--
    if (b.broke) b.broke--
    if (b.auto && b.stock < this.fullStock(d) * 0.5) this.order(b, true)
    if (b.ev) this.settle(b, false)
    else if (Math.random() < 0.3) this.happen(b)
    if (b.cash < -fixed * 3 - this.fullStock(d) * 0.6) {
      // the owner's own money first
      if (this.take(`${b.name} açığı`, Math.round(-b.cash), true)) b.cash = 0
      else {
        this.s.biz.splice(this.s.biz.indexOf(b), 1)
        this.d.notify(`${b.name} battı · dükkân kapandı`, 'bad')
        return
      }
    }
    if (b.hist.length === 1) this.d.notify(`${b.name} ilk günü bitirdi · ${b.hist[0] >= 0 ? 'kâr' : 'zarar'} ${tl(Math.abs(b.hist[0]))}`, b.hist[0] >= 0 ? 'good' : 'bad')
  }
  private happen(b: Biz) {
    const d = this.def(b)
    const day = d.basket * d.base * DAYK
    const l: BizEvent[] = [
      { id: 'bulk', t: 'Düğün sahibi toplu sipariş istiyor, %15 indirim bekliyor.', a: 'Kabul et', b: 'Reddet', v: Math.round(day * 0.5) },
      { id: 'broken', t: 'Dolap bozuldu. Tamir mi, idare mi?', a: 'Tamir ettir', b: 'İdare et', v: Math.round(d.setup * 0.02) },
      { id: 'check', t: 'Belediye denetimi var. Temizlik firması çağıralım mı?', a: 'Çağır', b: 'Kendimiz hallederiz', v: 4500 },
      { id: 'star', t: 'Yerel bir kanal dükkânını tanıtmak istiyor.', a: 'Ağırla', b: 'Gerek yok', v: 6000 },
    ]
    if (b.staff.length) l.push({ id: 'raise', t: `${b.staff[0].n} %10 zam istiyor.`, a: 'Zam yap', b: 'Olmaz de', v: 0 })
    b.ev = l[Math.floor(Math.random() * l.length)]
    this.d.notify(`${b.name}: ${b.ev.t} (U)`, 'mission')
  }
  settle(b: Biz, yes: boolean) {
    const e = b.ev
    if (!e) return
    b.ev = null
    const say = (t: string, good = true) => this.d.notify(`${b.name}: ${t}`, good ? 'good' : 'bad')
    const d = this.def(b)
    if (e.id === 'bulk') {
      if (!yes) b.rep -= 1
      else if (b.stock >= e.v * d.cogs) {
        b.stock -= e.v * d.cogs
        b.cash += e.v * 0.85
        b.rev += e.v * 0.85
        b.rep += 3
        say(`toplu sipariş tamam · +${tl(e.v * 0.85)}`)
      } else {
        b.rep -= 5
        say('mal yetmedi, sipariş kaçtı', false)
      }
    } else if (e.id === 'broken') {
      if (yes) b.cash -= e.v
      else if (Math.random() < 0.6) {
        b.stock *= 0.6
        b.rep -= 5
        say('mallar bozuldu', false)
      }
    } else if (e.id === 'check') {
      if (yes) b.cash -= e.v
      if (yes || Math.random() < 0.5) {
        b.rep += 3
        say('denetimden geçti')
      } else {
        b.cash -= e.v * 4
        b.rep -= 7
        say(`denetimden ceza · −${tl(e.v * 4)}`, false)
      }
    } else if (e.id === 'star') {
      if (yes) {
        b.cash -= e.v
        b.rep += 8
        b.ad = Math.max(b.ad, 2)
        say('televizyona çıktı, müşteri artıyor')
      }
    } else if (b.staff[0]) {
      if (yes) {
        b.staff[0].pay = Math.round(b.staff[0].pay * 1.1)
        b.staff[0].skill = Math.min(1.5, b.staff[0].skill + 0.1)
      } else if (Math.random() < 0.5) say(`${b.staff.shift()!.n} işi bıraktı`, false)
    }
    b.rep = clamp(b.rep, 0, 100)
    this.d.changed()
  }
  /** fills the shelves; fetched with one's own car it costs a tenth less */
  order(b: Biz, quiet = false, own = false): number {
    const d = this.def(b)
    const miss = Math.round(this.fullStock(d) - b.stock)
    if (miss < 100) return 0
    const cost = Math.round(miss * (own ? 0.9 : 1) * (1 - this.discount()))
    if (b.cash >= cost) b.cash -= cost
    else if (quiet) {
      // the wholesaler lets some of it stand over
      const part = Math.min(1, Math.max(0, b.cash + this.fullStock(d) * 0.6) / cost)
      b.cash -= cost * part
      b.stock += miss * part
      return 0
    } else if (!this.take(`${b.name} mal alımı`, cost)) return 0
    b.stock += miss
    this.d.changed()
    return cost
  }
  advert(b: Biz) {
    if (!this.take(`${b.name} reklamı`, 15000)) return
    b.ad += 3
    b.rep = Math.min(100, b.rep + 2)
    this.d.changed()
  }
  decorCost(b: Biz) {
    return Math.round(this.def(b).setup * 0.15 * b.decor)
  }
  redecorate(b: Biz) {
    if (b.decor >= 5 || !this.take(`${b.name} dekorasyon`, this.decorCost(b))) return
    b.decor++
    b.rep = Math.min(100, b.rep + 4)
    this.d.changed()
  }
  till(b: Biz, v: number) {
    // positive: into the till, negative: out of it
    if (v > 0) {
      if (!this.take(`${b.name} kasasına`, v)) return
      b.cash += v
    } else {
      const c = Math.min(-v, Math.max(0, b.cash))
      if (c < 1) return
      b.cash -= c
      this.earn(`${b.name} kasasından`, Math.round(c))
    }
    this.d.changed()
  }
  worth(b: Biz) {
    const avg = b.hist.length ? b.hist.reduce((a, c) => a + c, 0) / b.hist.length : 0
    return Math.round(this.def(b).setup * (0.45 + 0.05 * b.decor) + b.stock * 0.8 + Math.max(0, avg) * MONTH * 2 + b.cash)
  }
  sellBiz(b: Biz) {
    const v = Math.max(0, this.worth(b))
    this.s.biz.splice(this.s.biz.indexOf(b), 1)
    this.earn(`${b.name} devri`, v)
    this.d.notify(`${b.name} devredildi · +${tl(v)}`, 'good')
    this.d.changed()
  }
  /** the owner looks after the customers in person */
  counter(b: Biz) {
    if (b.stock < 100) return this.d.notify('Rafta mal yok · önce sipariş ver', 'bad')
    const d = this.def(b)
    this.open({ kind: 'till', key: b.key, title: b.name, tasks: Array.from({ length: 5 }, () => orderTask(d.goods)), i: 0, ok: 0 })
  }

  // ---------- flats and loans ----------
  /** what the bank would lend for this home, and whether the income carries it */
  mortgage(h: HomeAd) {
    const sum = Math.round(h.price * (1 - DOWN))
    const pay = Math.round(monthly(sum, HOUSE_RATE, HOUSE_MONTHS))
    return { down: h.price - sum, sum, pay, ok: this.income() * 0.6 >= pay + this.owedMonthly() && !this.s.loans.some((l) => l.late) }
  }
  buyHome(h: HomeAd, loan: boolean) {
    const m = this.mortgage(h)
    if (loan && !m.ok) return this.d.notify(`Banka onaylamadı · taksit ${tl(m.pay)}, gelirin yetmiyor`, 'bad')
    if (!this.take(`${h.n} ${loan ? 'peşinatı' : 'alımı'}`, loan ? m.down : h.price)) return
    const key = 'h' + Date.now().toString(36)
    if (loan) this.s.loans.push({ kind: 'ev', key, pay: m.pay, days: HOUSE_MONTHS * MONTH, late: 0 })
    this.s.homes.push({ ...h, let: false, key })
    this.d.notify(`Tapu senin: ${h.n} · hayırlı olsun!`, 'good')
    this.d.changed()
    return true
  }
  letHome(h: Home) {
    h.let = !h.let
    this.d.notify(h.let ? `Kiracı bulundu · ayda ${tl(h.rent)}` : 'Kiracı çıktı, ev boş')
    this.d.changed()
  }
  homeNet(h: Home) {
    const l = this.s.loans.find((x) => x.key === h.key)
    return Math.round(h.price * 0.96 - (l ? this.left(l) : 0))
  }
  sellHome(h: Home) {
    const l = this.s.loans.find((x) => x.key === h.key)
    const v = this.homeNet(h)
    if (v < 0 && !this.take('Kredi kapama', -v)) return
    if (v > 0) this.earn(`${h.n} satışı`, v)
    if (l) this.s.loans.splice(this.s.loans.indexOf(l), 1)
    this.s.homes.splice(this.s.homes.indexOf(h), 1)
    this.d.notify(`${h.n} satıldı`, 'good')
    this.d.changed()
  }
  /** principal still owed */
  left(l: Loan) {
    const r = l.kind === 'ev' ? HOUSE_RATE : TRADE_RATE
    return Math.round((l.pay * (1 - (1 + r) ** -(l.days / MONTH))) / r)
  }
  creditMax() {
    if (this.s.loans.some((l) => l.late)) return 0
    const free = this.income() * 0.5 - this.owedMonthly()
    return Math.max(0, Math.min(2000000, Math.floor((free * (1 - (1 + TRADE_RATE) ** -TRADE_MONTHS)) / TRADE_RATE / 5000) * 5000))
  }
  borrow(v: number) {
    v = Math.min(v, this.creditMax())
    if (v < 5000) return this.d.notify('Banka onaylamadı · düzenli gelir göster', 'bad')
    this.s.loans.push({ kind: 'esnaf', pay: monthly(v, TRADE_RATE, TRADE_MONTHS), days: TRADE_MONTHS * MONTH, late: 0 })
    this.earn('Esnaf kredisi', v)
    this.d.notify(`Kredi hesabında · ${tl(v)}`, 'good')
    this.d.changed()
  }
  repay(l: Loan) {
    if (!this.take('Kredi kapama', this.left(l))) return
    this.s.loans.splice(this.s.loans.indexOf(l), 1)
    this.d.changed()
  }
}

export const homePrice = (m2: number, k: number) => Math.round((m2 * HOUSE_M2 * k) / 5000) * 5000
export const homeRent = (m2: number, k: number) => Math.round((m2 * RENT_M2 * k) / 100) * 100
export const shopRent = (m2: number, k: number) => Math.round((m2 * SHOP_RENT_M2 * k) / 100) * 100
