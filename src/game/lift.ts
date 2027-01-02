/** What moves between the floors: a cabin with its doors, its memory of pressed buttons and the curtain of light in the doorway. */
export type LiftState = 'idle' | 'closing' | 'moving' | 'arrived' | 'opening' | 'open'
const V = 1.5, // metres per second at full speed
  RAMP = 1.3, // seconds until then
  LAG = 0.3 // from the click of the relay until it starts

/** way covered after t seconds of a journey over d metres: speed rises and falls without a jerk */
function way(d: number, t: number): { s: number; v: number; over: boolean } {
  const top = Math.min(V, d / RAMP)
  const cruise = (d - top * RAMP) / top
  const ramp = (k: number) => RAMP * (k * k * k - (k * k * k * k) / 2)
  const ease = (k: number) => k * k * (3 - 2 * k)
  const all = RAMP * 2 + cruise
  if (t >= all) return { s: d, v: 0, over: true }
  if (t < RAMP) return { s: top * ramp(t / RAMP), v: top * ease(t / RAMP), over: false }
  if (t < RAMP + cruise) return { s: top * (RAMP / 2 + t - RAMP), v: top, over: false }
  const k = (all - t) / RAMP
  return { s: d - top * ramp(k), v: top * ease(k), over: false }
}

export class Lift {
  state: LiftState = 'idle'
  /** height of the cabin floor above the ground floor, metres */
  y = 0
  v = 0
  /** 0 shut .. 1 wide open */
  door = 0
  floor = 0
  dir = 0
  /** floors whose button is lit */
  calls = new Set<number>()
  private t = 0
  private from = 0
  private to = 0
  private passed = 0
  constructor(
    private H: number,
    private sound: { relay(): void; ding(up: boolean): void; slide(open: boolean): void; tick(): void; stop(): void },
  ) {}
  /** the floor that is being passed, for the display */
  get shows() {
    return Math.round(this.y / this.H)
  }
  call(f: number) {
    if (f === this.floor && this.v === 0 && this.state !== 'moving') {
      if (this.state !== 'open' && this.state !== 'opening') this.open()
      else this.t = 0
      return
    }
    this.calls.add(f)
    // on the way: stop there as well if there is room left to brake
    if (this.state === 'moving' && this.t > LAG) {
      const sg = Math.sign(this.to - this.from),
        here = this.y / this.H
      const s = Math.abs(this.y - this.from * this.H),
        d = Math.abs(f - this.from) * this.H
      if ((f - here) * sg > 0 && (this.to - f) * sg > 0 && d - s > (V * RAMP) / 2 + 0.3) this.to = f
    }
  }
  private open() {
    this.state = 'opening'
    this.t = 0
    this.sound.slide(true)
  }
  /** nearest call ahead in the same direction first; only then it turns round */
  private next(): number | null {
    const l = [...this.calls]
    if (!l.length) return null
    const near = (q: number[]) => q.reduce((a, b) => (Math.abs(b - this.floor) < Math.abs(a - this.floor) ? b : a))
    const ahead = this.dir ? l.filter((f) => (f - this.floor) * this.dir > 0) : l
    return near(ahead.length ? ahead : l)
  }
  update(dt: number, blocked: boolean) {
    this.t += dt
    switch (this.state) {
      case 'idle':
        this.v = 0
        if (this.calls.has(this.floor)) {
          this.calls.delete(this.floor)
          this.open()
        } else if (this.calls.size) this.leave()
        else this.dir = 0
        break
      case 'opening':
        this.door = Math.min(1, this.door + dt / 1.25)
        if (this.door === 1) {
          this.state = 'open'
          this.t = 0
        }
        break
      case 'open':
        if (blocked) this.t = Math.min(this.t, 2)
        if (this.t > (this.calls.size ? 2.6 : 5)) {
          this.state = 'closing'
          this.sound.slide(false)
        }
        break
      case 'closing':
        if (blocked) return this.open()
        this.door = Math.max(0, this.door - dt / 1.5)
        if (this.door === 0) {
          this.state = 'idle'
          this.sound.stop()
        }
        break
      case 'moving': {
        // both doors are shut, otherwise the relay never closes
        if (this.t < LAG) return
        const d = Math.abs(this.to - this.from) * this.H
        const w = way(d, this.t - LAG)
        this.y = this.from * this.H + Math.sign(this.to - this.from) * w.s
        this.v = w.v
        if (this.shows !== this.passed) {
          this.passed = this.shows
          this.sound.tick()
        }
        if (w.over) {
          this.floor = this.to
          this.calls.delete(this.to)
          this.state = 'arrived'
          this.t = 0
          this.v = 0
          this.sound.ding(this.dir > 0)
        }
        break
      }
      case 'arrived':
        // the ropes give a little before it stands still
        this.y = this.floor * this.H + 0.007 * Math.exp(-7 * this.t) * Math.sin(this.t * 24) * this.dir
        if (this.t > 0.75) {
          this.y = this.floor * this.H
          this.open()
        }
    }
  }
  private leave() {
    const n = this.next()
    if (n === null) return
    this.from = this.floor
    this.to = n
    this.passed = this.floor
    this.dir = Math.sign(n - this.floor)
    this.state = 'moving'
    this.t = 0
    this.sound.relay()
  }
}
