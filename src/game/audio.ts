import { REAL, type SoundId } from './chant'
import { AIRS, hzOf, recording, score, type Air } from './turku'
import ChantWorker from './chant.worker?worker'

// Fully procedural audio: engine, tyres, wind, rain, sirens and an in-car radio playing a Hicaz-makam station.
export interface AudioState {
  rpm: number
  throttle: number
  speed: number
  slip: number
  rain: number
  /** 0 under the open sky .. 1 inside a car, 2 inside a building */
  cover: number
  /** how soaked the road is, 0..1: tyres hiss on it */
  wet: number
  note: number
  offroad: boolean
  sirenGain: number
  radio: number // 0 off, 1,2 stations
  engineOn: boolean
  crash?: number
  scrape: number
}

export const STATIONS = ['Radyo Kapalı', 'FM 23']

export class GameAudio {
  ctx!: AudioContext
  private master!: GainNode
  private dry!: GainNode
  private out!: AudioNode
  private street!: GainNode
  private streetF!: BiquadFilterNode
  private engOsc: OscillatorNode[] = []
  private engGain!: GainNode
  private intake!: GainNode
  private intakeF!: BiquadFilterNode
  private engFilter!: BiquadFilterNode
  private noiseBuf!: AudioBuffer
  private wind!: GainNode
  private windF!: BiquadFilterNode
  private skid!: GainNode
  private skidF!: BiquadFilterNode
  private rain!: { hiss: GainNode; body: GainNode; low: GainNode; drops: GainNode; roof: GainNode; tyre: GainNode; out: BiquadFilterNode; bus: GainNode; tyreF: BiquadFilterNode }
  private siren!: GainNode
  private sirenOsc!: OscillatorNode
  private radioGain!: GainNode
  private radioBus!: GainNode
  private delay!: DelayNode
  ready = false
  private station = 0
  private step = 0
  private nextT = 0
  private timer = 0
  private hornOsc: OscillatorNode[] = []
  private hornGain!: GainNode
  /** the air on FM 23, and how often it has been round */
  private song = Math.floor(Math.random() * AIRS.length)
  private scores = new Map<Air, ReturnType<typeof score>>()
  private tape: HTMLAudioElement | null = null
  private muted = false

  /** opening the sound device takes up to half a second: done behind the loading screen, silent until the first click */
  open() {
    if (this.ctx) return
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    this.ctx = new AC()
  }

  init() {
    if (this.ready) return
    this.open()
    const c = this.ctx
    this.master = c.createGain()
    this.master.gain.value = 0.7
    const comp = c.createDynamicsCompressor()
    // all that is heard goes through `dry`; the street passes its own filter first, so that walls can dull it
    this.out = comp
    this.dry = c.createGain()
    this.master.connect(this.dry).connect(comp).connect(c.destination)
    this.street = c.createGain()
    this.streetF = c.createBiquadFilter()
    this.streetF.type = 'lowpass'
    this.streetF.frequency.value = 20000
    this.street.connect(this.streetF).connect(this.master)

    // noise
    this.noiseBuf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate)
    const d = this.noiseBuf.getChannelData(0)
    let b0 = 0
    for (let i = 0; i < d.length; i++) {
      const w = Math.random() * 2 - 1
      b0 = 0.97 * b0 + 0.03 * w
      d[i] = w * 0.6 + b0 * 3
    }
    const noise = (): AudioBufferSourceNode => {
      const s = c.createBufferSource()
      s.buffer = this.noiseBuf
      s.loop = true
      s.start()
      return s
    }

    // engine
    this.engFilter = c.createBiquadFilter()
    this.engFilter.type = 'lowpass'
    this.engFilter.frequency.value = 600
    this.engFilter.Q.value = 0.8
    this.engGain = c.createGain()
    this.engGain.gain.value = 0
    // rich harmonic spectrum (firing pulses), detuned pair + sub, soft-clipped for growl
    const re = new Float32Array(16),
      im = new Float32Array(16)
    for (let h = 1; h < 16; h++) im[h] = (1 / Math.pow(h, 1.15)) * (h % 2 === 0 ? 1.15 : 0.9)
    const wave = c.createPeriodicWave(re, im)
    const shaper = c.createWaveShaper()
    const curve = new Float32Array(1024)
    for (let i = 0; i < 1024; i++) {
      const x = (i / 1023) * 2 - 1
      curve[i] = Math.tanh(x * 2.2) * 0.8
    }
    shaper.curve = curve
    shaper.oversample = '2x'
    for (const [mult, g, det] of [
      [1, 0.55, 0],
      [1, 0.4, 7],
      [0.5, 0.5, 0],
      [2, 0.12, 3],
    ] as const) {
      const o = c.createOscillator()
      o.setPeriodicWave(wave)
      o.detune.value = det
      const og = c.createGain()
      og.gain.value = g
      o.connect(og).connect(shaper)
      o.start()
      this.engOsc.push(o)
      ;(o as unknown as { _m: number })._m = mult
    }
    shaper.connect(this.engFilter)
    // exhaust / intake breath
    const en = noise()
    const enF = c.createBiquadFilter()
    enF.type = 'bandpass'
    enF.frequency.value = 400
    enF.Q.value = 0.7
    this.intake = c.createGain()
    this.intake.gain.value = 0
    en.connect(enF).connect(this.intake).connect(this.street)
    this.intakeF = enF
    this.engFilter.connect(this.engGain).connect(this.street)

    // wind
    const wn = noise()
    this.windF = c.createBiquadFilter()
    this.windF.type = 'bandpass'
    this.windF.frequency.value = 500
    this.windF.Q.value = 0.5
    this.wind = c.createGain()
    this.wind.gain.value = 0
    wn.connect(this.windF).connect(this.wind).connect(this.street)

    // tyre squeal
    const sn = noise()
    this.skidF = c.createBiquadFilter()
    this.skidF.type = 'bandpass'
    this.skidF.frequency.value = 1500
    this.skidF.Q.value = 6
    this.skid = c.createGain()
    this.skid.gain.value = 0
    sn.connect(this.skidF).connect(this.skid).connect(this.street)

    this.buildRain(noise)

    // police siren
    this.sirenOsc = c.createOscillator()
    this.sirenOsc.type = 'triangle'
    this.sirenOsc.frequency.value = 800
    this.siren = c.createGain()
    this.siren.gain.value = 0
    this.sirenOsc.connect(this.siren).connect(this.street)
    this.sirenOsc.start()

    // horn
    this.hornGain = c.createGain()
    this.hornGain.gain.value = 0
    for (const f of [415, 523]) {
      const o = c.createOscillator()
      o.type = 'sawtooth'
      o.frequency.value = f
      const lp = c.createBiquadFilter()
      lp.type = 'lowpass'
      lp.frequency.value = 1500
      o.connect(lp).connect(this.hornGain)
      o.start()
      this.hornOsc.push(o)
    }
    this.hornGain.connect(this.street)

    // radio bus
    this.radioBus = c.createGain()
    this.radioBus.gain.value = 0.0
    this.delay = c.createDelay(1)
    this.delay.delayTime.value = 0.31
    const fb = c.createGain()
    fb.gain.value = 0.34
    const dlp = c.createBiquadFilter()
    dlp.type = 'lowpass'
    dlp.frequency.value = 2600
    this.delay.connect(dlp).connect(fb).connect(this.delay)
    this.radioGain = c.createGain()
    this.radioGain.gain.value = 0.55
    this.radioBus.connect(this.radioGain).connect(this.master)
    dlp.connect(this.radioGain)
    this.ready = true
    this.timer = window.setInterval(() => this.schedule(), 30)
  }

  resume() {
    this.ctx?.resume()
  }
  private vol = 0.7
  setVolume(v: number) {
    this.vol = v
    if (this.ready) this.master.gain.value = this.muted ? 0 : v
  }
  setMuted(m: boolean) {
    this.muted = m
    if (this.ready) this.master.gain.value = m ? 0 : this.vol
  }

  setStation(n: number) {
    n = n ? 1 : 0
    const on = n && !this.station
    this.station = n
    if (this.ready && (on || !n)) this.tune(!!on)
    if (this.ready) this.radioBus.gain.setTargetAtTime(n ? 1 : 0, this.ctx.currentTime, 0.2)
  }

  private sent = new Map<AudioParam, number>()
  /** moves a control to a value; one that is as good as there already is left alone (some twenty of them, sixty times a second) */
  private glide(p: AudioParam, v: number, t: number, secs: number) {
    const w = this.sent.get(p)
    if (w !== undefined && Math.abs(v - w) <= Math.abs(w) * 0.004) return
    this.sent.set(p, v)
    p.setTargetAtTime(v, t, secs)
  }

  update(s: AudioState, dt: number) {
    if (!this.ready) return
    const t = this.ctx.currentTime
    const on = s.engineOn ? 1 : 0
    // an electric car only hums and whistles a little, rising with speed
    const ev = s.note <= 0
    const base = ev ? 95 + s.speed * 11 : (s.rpm / 60) * 2
    this.engOsc.forEach((o) => this.glide(o.frequency, base * (o as unknown as { _m: number })._m * (s.note > 1.5 ? 0.62 : 1), t, 0.04))
    this.glide(this.engFilter.frequency, ev ? 260 + s.speed * 26 : 380 + s.rpm * 0.45 + s.throttle * 700, t, 0.06)
    this.glide(this.intake.gain, on * (0.01 + s.throttle * 0.05) * (ev ? 0.25 : 1), t, 0.06)
    this.glide(this.intakeF.frequency, ev ? 900 + s.speed * 40 : 300 + s.rpm * 0.25, t, 0.08)
    this.glide(this.engGain.gain, on * (ev ? Math.min(1, s.speed / 4) * 0.02 + s.throttle * 0.035 : 0.09 + s.throttle * 0.12 + (s.rpm / 8000) * 0.04), t, 0.05)
    const v = Math.min(1, s.speed / 55)
    this.glide(this.wind.gain, v * v * 0.35, t, 0.1)
    this.glide(this.windF.frequency, 350 + v * 1600, t, 0.1)
    const sk = Math.max(0, Math.min(1, (s.slip - 0.16) * 2.4)) * Math.min(1, s.speed / 8)
    this.glide(this.skid.gain, sk * (s.offroad ? 0.06 : 0.12), t, 0.04)
    this.glide(this.skidF.frequency, s.offroad ? 700 : 1300 + s.speed * 18, t, 0.1)
    this.mixRain(s, t)
    const sweep = 780 + 360 * Math.sin(t * 5.2)
    this.glide(this.sirenOsc.frequency, sweep, t, 0.02)
    this.glide(this.siren.gain, s.sirenGain * 0.09, t, 0.1)
    if (s.crash && s.crash > 0.5) this.thud(Math.min(1, s.crash / 14))
    this.glide(this.radioGain.gain, 0.5, t, 0.3)
    void dt
  }

  horn(on: boolean) {
    if (!this.ready) return
    this.hornGain.gain.setTargetAtTime(on ? 0.14 : 0, this.ctx.currentTime, 0.015)
  }

  thud(k: number) {
    if (!this.ready) return
    const c = this.ctx
    const t = c.currentTime
    const s = c.createBufferSource()
    s.buffer = this.noiseBuf
    const f = c.createBiquadFilter()
    f.type = 'lowpass'
    f.frequency.value = 400 + k * 1800
    const g = c.createGain()
    g.gain.setValueAtTime(0.5 * k + 0.05, t)
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.35 + k * 0.4)
    s.connect(f).connect(g).connect(this.master)
    s.start(t, Math.random())
    s.stop(t + 1)
    const o = c.createOscillator()
    o.frequency.setValueAtTime(110, t)
    o.frequency.exponentialRampToValueAtTime(35, t + 0.3)
    const og = c.createGain()
    og.gain.setValueAtTime(0.7 * k, t)
    og.gain.exponentialRampToValueAtTime(0.001, t + 0.35)
    o.connect(og).connect(this.master)
    o.start(t)
    o.stop(t + 0.4)
  }

  thunder() {
    if (!this.ready) return
    const c = this.ctx,
      t = c.currentTime
    const s = c.createBufferSource()
    s.buffer = this.noiseBuf
    const f = c.createBiquadFilter()
    f.type = 'lowpass'
    f.frequency.setValueAtTime(900, t)
    f.frequency.exponentialRampToValueAtTime(90, t + 3)
    const g = c.createGain()
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(0.9, t + 0.15)
    g.gain.exponentialRampToValueAtTime(0.001, t + 3.5)
    s.connect(f).connect(g).connect(this.master)
    s.start(t, Math.random())
    s.stop(t + 4)
  }

  /** a seamless loop of thousands of separate drops, each a tiny damped note: this is what makes rain sound like rain and not like a radio between stations */
  private async dropLoop(sec: number, n: number, f0: number, f1: number, decay: number, click: number): Promise<AudioBuffer> {
    const c = this.ctx,
      sr = c.sampleRate,
      N = Math.floor(sec * sr)
    const b = c.createBuffer(2, N, sr)
    const L = b.getChannelData(0),
      R = b.getChannelData(1)
    const snap = Math.exp(-1 / (sr * 0.0012))
    let slice = performance.now()
    for (let i = 0; i < n; i++) {
      // a few drops at a time, between two pictures
      if (performance.now() - slice > 3) {
        await new Promise((f) => setTimeout(f, 20))
        slice = performance.now()
      }
      const at = Math.floor(Math.random() * N)
      const f = f0 * Math.pow(f1 / f0, Math.random())
      const loud = Math.pow(Math.random(), 3) * 0.55 + 0.06 // few near drops, many far ones
      const d = decay * (0.5 + Math.random())
      const len = Math.min(N, Math.floor(d * 6 * sr))
      const pan = Math.random()
      const rise = 1 + Math.random() * 0.5 // the bubble under a drop shrinks, its note climbs
      const fade = Math.exp(-1 / (sr * d)),
        w = (f / sr) * Math.PI * 2,
        climb = (rise - 1) / (d * 3 * sr)
      let ph = 0,
        ring = 1,
        hit = click
      for (let k = 0; k < len; k++) {
        ph += w * Math.min(rise, 1 + climb * k)
        const v = (Math.sin(ph) * ring + (Math.random() * 2 - 1) * hit) * loud * Math.min(1, k / 12)
        ring *= fade
        hit *= snap
        const o = (at + k) % N
        L[o] += v * (1 - pan * 0.8)
        R[o] += v * (0.2 + pan * 0.8)
      }
    }
    return b
  }

  private pour: (() => Promise<void>) | null = null
  private buildRain(noise: () => AudioBufferSourceNode) {
    const c = this.ctx
    const bus = c.createGain()
    const out = c.createBiquadFilter()
    out.type = 'lowpass'
    out.frequency.value = 16000
    out.Q.value = 0.3
    bus.connect(out).connect(this.street)
    const band = (type: BiquadFilterType, f: number, q: number, to: AudioNode) => {
      const fl = c.createBiquadFilter()
      fl.type = type
      fl.frequency.value = f
      fl.Q.value = q
      const g = c.createGain()
      g.gain.value = 0
      noise().connect(fl).connect(g).connect(to)
      return [g, fl] as const
    }
    // thousands of drops take a while to work out: that starts with the first rain, not with the first click
    const later: (() => Promise<void>)[] = []
    const loop = (make: () => Promise<AudioBuffer>, to: AudioNode) => {
      const g = c.createGain()
      g.gain.value = 0
      g.connect(to)
      later.push(async () => {
        const s = c.createBufferSource()
        s.buffer = await make()
        s.loop = true
        s.connect(g)
        s.start()
      })
      return g
    }
    this.pour = async () => {
      this.pour = null
      for (const f of later) await f()
    }
    const [hiss] = band('highpass', 4200, 0.4, bus)
    const [body] = band('bandpass', 1100, 0.35, bus)
    const [low] = band('lowpass', 260, 0.4, bus)
    const [tyre, tyreF] = band('bandpass', 2600, 0.5, this.street)
    // drops on stone and puddles; drumming on sheet metal and window panes
    const drops = loop(() => this.dropLoop(5.3, 900, 1400, 6200, 0.006, 0.5), bus)
    const roof = loop(() => this.dropLoop(4.1, 1300, 170, 900, 0.011, 0.35), this.street)
    this.rain = { hiss, body, low, drops, roof, tyre, tyreF, out, bus }
  }

  private mixRain(s: AudioState, t: number) {
    const r = this.rain
    const k = s.rain
    if (k > 0 && this.pour) void this.pour()
    // gusts: the shower swells and eases, never a constant hiss
    const gust = 0.84 + 0.1 * Math.sin(t * 0.43) + 0.06 * Math.sin(t * 1.13 + 2)
    const open = s.cover >= 2 ? 0.4 : 1 - 0.45 * s.cover
    this.glide(r.hiss.gain, k * k * 0.035 * gust * open, t, 0.4)
    this.glide(r.body.gain, k * 0.045 * gust * open, t, 0.4)
    this.glide(r.low.gain, k * k * 0.09 * gust * open, t, 0.4)
    this.glide(r.drops.gain, Math.sqrt(k) * 0.42 * open, t, 0.4)
    this.glide(r.out.frequency, s.cover >= 2 ? 480 : 16000 * Math.pow(0.09, s.cover), t, 0.25)
    this.glide(r.roof.gain, Math.sqrt(k) * (s.cover >= 2 ? 0.05 : s.cover * 0.5), t, 0.25)
    this.glide(r.tyre.gain, s.wet * Math.min(1, s.speed / 28) * (s.offroad ? 0.03 : 0.11), t, 0.12)
    this.glide(r.tyreF.frequency, 1500 + s.speed * 55, t, 0.15)
  }

  /** a wheel hits standing water: a slap, then the sheet falling back */
  splash(k: number) {
    if (k < 0.03) return
    this.burst('lowpass', 900 + 1500 * k, 220, 0.5 * k, 0.16)
    this.burst('bandpass', 3200, 900, 0.34 * k, 0.32 + 0.35 * k, 0.5)
    this.burst('highpass', 5200, 3000, 0.09 * k, 0.55)
  }
  /** a shoe in a puddle, or just on wet ground */
  footstep(k: number, run: boolean) {
    const v = (run ? 1.3 : 0.8) * k
    this.burst('bandpass', 1500 + Math.random() * 700, 500, 0.26 * v, 0.09 + 0.08 * k, 0.9)
    if (k > 0.2) this.burst('highpass', 4200, 2600, 0.07 * v, 0.16)
  }

  /** short filtered noise burst: the building block of every combat sound */
  private burst(type: BiquadFilterType, f0: number, f1: number, vol: number, len: number, q = 0.8) {
    if (!this.ready) return
    const c = this.ctx,
      t = c.currentTime
    const s = c.createBufferSource()
    s.buffer = this.noiseBuf
    const f = c.createBiquadFilter()
    f.type = type
    f.Q.value = q
    f.frequency.setValueAtTime(f0, t)
    f.frequency.exponentialRampToValueAtTime(f1, t + len)
    const g = c.createGain()
    g.gain.setValueAtTime(vol, t)
    g.gain.exponentialRampToValueAtTime(0.001, t + len)
    s.connect(f).connect(g).connect(this.master)
    s.start(t, Math.random())
    s.stop(t + len + 0.05)
  }
  private thump(f0: number, f1: number, vol: number, len: number) {
    if (!this.ready) return
    const c = this.ctx,
      t = c.currentTime
    const o = c.createOscillator()
    o.frequency.setValueAtTime(f0, t)
    o.frequency.exponentialRampToValueAtTime(f1, t + len)
    const g = c.createGain()
    g.gain.setValueAtTime(vol, t)
    g.gain.exponentialRampToValueAtTime(0.001, t + len)
    o.connect(g).connect(this.master)
    o.start(t)
    o.stop(t + len + 0.05)
  }
  private stand: { hum: GainNode; high: GainNode } | null = null
  /** the murmur of a full stadium, 0..1 */
  crowd(vol: number) {
    if (!this.ready || (!this.stand && vol < 0.01)) return
    const c = this.ctx
    if (!this.stand) {
      const line = (f: number, q: number) => {
        const s = c.createBufferSource()
        s.buffer = this.noiseBuf
        s.loop = true
        s.playbackRate.value = 0.8 + Math.random() * 0.3
        const b = c.createBiquadFilter()
        b.type = 'bandpass'
        b.frequency.value = f
        b.Q.value = q
        const g = c.createGain()
        g.gain.value = 0
        s.connect(b).connect(g).connect(this.master)
        s.start()
        return g
      }
      this.stand = { hum: line(430, 0.9), high: line(1050, 1.3) }
    }
    const t = c.currentTime,
      w = 0.85 + 0.15 * Math.sin(t * 0.7) * Math.sin(t * 1.9)
    this.stand.hum.gain.setTargetAtTime(vol * 0.2 * w, t, 0.3)
    this.stand.high.gain.setTargetAtTime(vol * vol * 0.13 * w, t, 0.3)
  }
  /** chants and shouts of the stands, sung by the worker the first time somebody comes near the stadium */
  private songs = new Map<SoundId, AudioBuffer>()
  private choir: { bus: GainNode; air: BiquadFilterNode } | null = null
  private singing: { src: AudioBufferSourceNode[]; g: GainNode } | null = null
  tuneUp() {
    if (!this.ready || this.choir) return
    const c = this.ctx
    const bus = c.createGain(),
      air = c.createBiquadFilter()
    bus.gain.value = 0
    air.type = 'lowpass'
    air.frequency.value = 9000
    bus.connect(air).connect(this.street)
    this.choir = { bus, air }
    for (const [id, x] of Object.entries(REAL))
      fetch(`${import.meta.env.BASE_URL}sound/${x.file}.mp3`)
        .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
        .then((b) => c.decodeAudioData(b))
        .then((b) => this.songs.set(id as SoundId, b))
        .catch(() => undefined) // without them the machine sings alone
    const w = new ChantWorker()
    w.onmessage = (e: MessageEvent<{ id: SoundId; l: Float32Array<ArrayBuffer>; r: Float32Array<ArrayBuffer>; rate: number }>) => {
      const { id, l, r, rate } = e.data
      const b = c.createBuffer(2, l.length, rate)
      b.copyToChannel(l, 0)
      b.copyToChannel(r, 1)
      this.songs.set(id, b)
    }
  }
  now() {
    return this.ready ? this.ctx.currentTime : performance.now() / 1000
  }
  knows(id: SoundId) {
    return this.songs.has(id)
  }
  /** loudness of all voices; from outside only the low part comes over the roof */
  choirLevel(vol: number, inside: boolean) {
    if (!this.choir) return
    const t = this.ctx.currentTime
    this.choir.bus.gain.setTargetAtTime(vol, t, 0.25)
    this.choir.air.frequency.setTargetAtTime(inside ? 9000 : 900 + 1600 * vol, t, 0.4)
  }
  /** a chant, over and over; `every` is one round in seconds */
  sing(id: SoundId, every: number, rounds: number, vol: number) {
    this.hush(0.25)
    const b = this.songs.get(id)
    if (!b || !this.choir) return
    const c = this.ctx,
      t = c.currentTime + 0.02,
      g = c.createGain()
    g.gain.value = vol
    g.connect(this.choir.bus)
    const src: AudioBufferSourceNode[] = []
    for (let i = 0; i < rounds; i++) {
      const s = c.createBufferSource()
      s.buffer = b
      if (id in REAL) {
        // the end of a recording fades into its own beginning
        const f = c.createGain(),
          a = t + i * every,
          end = a + Math.min(b.duration, every + 0.8)
        f.gain.setValueAtTime(0, a)
        f.gain.linearRampToValueAtTime(1, a + 0.6)
        f.gain.setValueAtTime(1, end - 0.7)
        f.gain.linearRampToValueAtTime(0, end)
        s.connect(f).connect(g)
      } else s.connect(g)
      s.start(t + i * every)
      src.push(s)
    }
    src[src.length - 1].onended = () => g.disconnect()
    this.singing = { src, g }
  }
  /** the song dies away */
  hush(secs = 0.6) {
    const s = this.singing
    if (!s) return
    this.singing = null
    const t = this.ctx.currentTime
    s.g.gain.setTargetAtTime(0, t, secs / 3)
    for (const x of s.src) x.stop(t + secs * 1.6)
  }
  shout(id: SoundId, vol: number, wait = 0) {
    const b = this.songs.get(id)
    if (!b || !this.choir) return
    const c = this.ctx,
      s = c.createBufferSource(),
      g = c.createGain()
    s.buffer = b
    s.playbackRate.value = 0.97 + Math.random() * 0.06
    g.gain.value = vol
    s.connect(g).connect(this.choir.bus)
    s.start(c.currentTime + wait)
    s.onended = () => g.disconnect()
  }
  /** a goal, or an "oooh" */
  cheer(vol: number, joy: boolean) {
    if (vol < 0.02) return
    this.burst('bandpass', joy ? 620 : 520, joy ? 1150 : 260, 0.75 * vol, joy && vol > 0.5 ? 4.2 : 1.3, 0.7)
    if (joy) this.burst('bandpass', 1500, 1900, 0.3 * vol, vol > 0.5 ? 3.4 : 0.9, 1.1)
  }
  standDrum(vol: number, clap: boolean) {
    this.thump(118, 52, 0.5 * vol, 0.22)
    if (clap) this.burst('bandpass', 1900, 1300, 0.22 * vol, 0.09, 0.8)
  }
  whistle(vol: number, n: number) {
    if (!this.ready || vol < 0.02) return
    const c = this.ctx
    for (let i = 0; i < n; i++) {
      const t = c.currentTime + i * 0.55,
        len = i === n - 1 ? 0.75 : 0.35
      const o = c.createOscillator(),
        m = c.createOscillator(),
        mg = c.createGain(),
        g = c.createGain()
      o.frequency.value = 2850
      m.frequency.value = 38
      mg.gain.value = 170
      m.connect(mg).connect(o.frequency)
      g.gain.setValueAtTime(0.0001, t)
      g.gain.exponentialRampToValueAtTime(0.16 * vol, t + 0.02)
      g.gain.setValueAtTime(0.16 * vol, t + len - 0.05)
      g.gain.exponentialRampToValueAtTime(0.0001, t + len)
      o.connect(g).connect(this.master)
      o.start(t)
      m.start(t)
      o.stop(t + len + 0.02)
      m.stop(t + len + 0.02)
    }
  }
  shot(pitch: number, vol: number) {
    this.burst('lowpass', 7000 * pitch, 500, 0.9 * vol, 0.16)
    this.burst('bandpass', 1500 * pitch, 260, 0.45 * vol, 0.45) // echo off the buildings
    this.thump(210 * pitch, 45, 0.8 * vol, 0.13)
  }
  punch(k: number) {
    this.burst('lowpass', 1500, 200, 0.5 * k, 0.09)
    this.thump(150, 50, 0.7 * k, 0.12)
  }
  whoosh() {
    this.burst('bandpass', 500, 1500, 0.16, 0.16, 1.5)
  }
  click(pitch = 1) {
    this.burst('highpass', 2600 * pitch, 1800 * pitch, 0.22, 0.045)
  }
  /** a car door: the latch lets go, or the door falls shut */
  door(shut: boolean) {
    if (shut) {
      this.thump(95, 42, 0.5, 0.14)
      this.burst('lowpass', 900, 160, 0.34, 0.1)
      this.burst('highpass', 2100, 1500, 0.1, 0.03)
    } else {
      this.burst('bandpass', 1900, 900, 0.26, 0.05, 2)
      this.thump(170, 90, 0.12, 0.06)
    }
  }
  boom() {
    this.burst('lowpass', 2600, 60, 1.1, 1.5)
    this.thump(90, 24, 1.1, 0.9)
  }
  private rotorG: GainNode | null = null
  /** helicopter: noise chopped at blade-pass frequency; 0 turns it off */
  rotor(vol: number) {
    if (!this.ready || (!vol && !this.rotorG)) return
    const c = this.ctx
    if (!this.rotorG) {
      const s = c.createBufferSource()
      s.buffer = this.noiseBuf
      s.loop = true
      const f = c.createBiquadFilter()
      f.type = 'lowpass'
      f.frequency.value = 480
      const chop = c.createGain()
      chop.gain.value = 0.5
      const lfo = c.createOscillator()
      lfo.type = 'sawtooth'
      lfo.frequency.value = 13
      const d = c.createGain()
      d.gain.value = 0.5
      lfo.connect(d).connect(chop.gain)
      this.rotorG = c.createGain()
      this.rotorG.gain.value = 0
      s.connect(f).connect(chop).connect(this.rotorG).connect(this.street)
      s.start()
      lfo.start()
    }
    this.rotorG.gain.setTargetAtTime(vol, c.currentTime, 0.1)
  }

  /** compressed air: the doors of a bus */
  air() {
    if (!this.ready) return
    const c = this.ctx,
      n = c.createBufferSource(),
      f = c.createBiquadFilter(),
      g = c.createGain(),
      t = c.currentTime
    const b = c.createBuffer(1, c.sampleRate * 0.9, c.sampleRate),
      d = b.getChannelData(0)
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
    n.buffer = b
    f.type = 'bandpass'
    f.Q.value = 0.7
    f.frequency.setValueAtTime(4200, t)
    f.frequency.exponentialRampToValueAtTime(1100, t + 0.8)
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(0.09, t + 0.04)
    g.gain.exponentialRampToValueAtTime(0.0005, t + 0.85)
    n.connect(f).connect(g).connect(this.master)
    n.start()
  }
  /** the scanner at the till has read the code */
  beep() {
    if (!this.ready) return
    const c = this.ctx
    const o = c.createOscillator(),
      g = c.createGain()
    o.type = 'square'
    o.frequency.value = 2350
    g.gain.setValueAtTime(0, c.currentTime)
    g.gain.linearRampToValueAtTime(0.045, c.currentTime + 0.004)
    g.gain.setValueAtTime(0.045, c.currentTime + 0.085)
    g.gain.linearRampToValueAtTime(0, c.currentTime + 0.1)
    o.connect(g).connect(this.master)
    o.start()
    o.stop(c.currentTime + 0.12)
  }
  chime(up = true) {
    if (!this.ready) return
    const c = this.ctx,
      t = c.currentTime
    const notes = up ? [659, 784, 988, 1319] : [392, 330, 262]
    notes.forEach((f, i) => {
      const o = c.createOscillator()
      o.type = 'triangle'
      o.frequency.value = f
      const g = c.createGain()
      g.gain.setValueAtTime(0.0001, t + i * 0.09)
      g.gain.exponentialRampToValueAtTime(0.18, t + i * 0.09 + 0.02)
      g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.09 + 0.4)
      o.connect(g).connect(this.master)
      o.start(t + i * 0.09)
      o.stop(t + i * 0.09 + 0.5)
    })
  }

  // ---------- radio ----------
  private env(g: GainNode, t: number, a: number, d: number, peak: number) {
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(peak, t + a)
    g.gain.exponentialRampToValueAtTime(0.0008, t + a + d)
  }
  private tone(t: number, f: number, dur: number, type: OscillatorType, vol: number, cut = 3000, send = 0.5) {
    const c = this.ctx
    const o = c.createOscillator()
    o.type = type
    o.frequency.setValueAtTime(f, t)
    const lp = c.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.setValueAtTime(cut, t)
    lp.frequency.exponentialRampToValueAtTime(Math.max(300, cut * 0.25), t + dur)
    const g = c.createGain()
    this.env(g, t, 0.006, dur, vol)
    o.connect(lp).connect(g)
    g.connect(this.radioBus)
    const sg = c.createGain()
    sg.gain.value = send
    g.connect(sg).connect(this.delay)
    o.start(t)
    o.stop(t + dur + 0.05)
  }
  private noiseHit(t: number, dur: number, freq: number, vol: number, type: BiquadFilterType = 'bandpass') {
    const c = this.ctx
    const s = c.createBufferSource()
    s.buffer = this.noiseBuf
    const f = c.createBiquadFilter()
    f.type = type
    f.frequency.value = freq
    f.Q.value = 1.2
    const g = c.createGain()
    this.env(g, t, 0.002, dur, vol)
    s.connect(f).connect(g).connect(this.radioBus)
    s.start(t, Math.random())
    s.stop(t + dur + 0.05)
  }
  private kick(t: number) {
    const o = this.ctx.createOscillator()
    o.frequency.setValueAtTime(150, t)
    o.frequency.exponentialRampToValueAtTime(42, t + 0.14)
    const g = this.ctx.createGain()
    this.env(g, t, 0.003, 0.26, 0.9)
    o.connect(g).connect(this.radioBus)
    o.start(t)
    o.stop(t + 0.35)
  }
  private dum(t: number) {
    const o = this.ctx.createOscillator()
    o.frequency.setValueAtTime(180, t)
    o.frequency.exponentialRampToValueAtTime(95, t + 0.1)
    const g = this.ctx.createGain()
    this.env(g, t, 0.002, 0.22, 0.75)
    o.connect(g).connect(this.radioBus)
    o.start(t)
    o.stop(t + 0.3)
    this.noiseHit(t, 0.05, 700, 0.15)
  }

  private sheet(a: Air) {
    let q = this.scores.get(a)
    if (!q) this.scores.set(a, (q = score(a)))
    return q
  }
  /** one eighth of an air: the tune over its drone, and the drum */
  private beat(a: Air, s: number, t: number, loud = false) {
    const S = this.sheet(a)
    const D = a.bar[s % a.bar.length]
    if (D === 'D') this.dum(t)
    else if (D === 't') this.noiseHit(t, 0.055, 2700, loud ? 0.22 : 0.16)
    else if (D === 'k') this.noiseHit(t, 0.03, 4300, loud ? 0.12 : 0.08)
    if (s % a.bar.length === 0) this.tone(t, hzOf(a.root - 53), a.bar.length * a.e, 'sawtooth', 0.03, 1300, 0.25)
    for (const n of S[s % S.length]) {
      const hz = hzOf(n.k),
        len = n.d * a.e
      const v = a.voice === 'baglama' ? 'baglama' : loud ? 'zurna' : a.voice
      if (v === 'zurna') {
        this.tone(t, hz, len + 0.06, 'sawtooth', 0.1, 4600, 0.3)
        this.tone(t + 0.008, hz * 1.004, len, 'square', 0.035, 3200, 0.25)
      } else if (v === 'klarnet') {
        // the hollow sound of a reed: odd partials, a breath, a little vibrato on what is held
        this.reed(t, hz, len)
      } else {
        // three courses of strings, struck one after the other
        for (const [m, d, g] of [[1, 0, 0.13], [0.5, 0.012, 0.06], [1.002, 0.02, 0.07]]) this.tone(t + d, hz * m, Math.max(0.5, len * 1.3), 'sawtooth', g, 3800, 0.45)
      }
      // a quick touch of the note above, as the players do on long ones
      if (n.d >= 2 && v !== 'baglama') this.tone(t, hzOf(n.k + 5), 0.05, 'sawtooth', 0.035, 4000, 0.15)
    }
  }
  private reed(t: number, hz: number, len: number) {
    const c = this.ctx
    const g = c.createGain()
    g.gain.setValueAtTime(0.0001, t)
    g.gain.linearRampToValueAtTime(0.13, t + 0.03)
    g.gain.setValueAtTime(0.11, t + Math.max(0.04, len * 0.8))
    g.gain.exponentialRampToValueAtTime(0.0008, t + len + 0.07)
    const f = c.createBiquadFilter()
    f.type = 'lowpass'
    f.frequency.value = Math.min(5200, hz * 5)
    f.Q.value = 1.4
    const o = c.createOscillator(),
      o2 = c.createOscillator(),
      lfo = c.createOscillator(),
      dep = c.createGain()
    o.type = 'square'
    o2.type = 'triangle'
    o.frequency.value = o2.frequency.value = hz
    lfo.frequency.value = 5.6
    dep.gain.setValueAtTime(0, t)
    dep.gain.linearRampToValueAtTime(len > 0.4 ? hz * 0.007 : 0, t + Math.min(len, 0.5))
    lfo.connect(dep)
    dep.connect(o.frequency)
    dep.connect(o2.frequency)
    const half = c.createGain()
    half.gain.value = 0.55
    o.connect(half).connect(f)
    o2.connect(f)
    f.connect(g).connect(this.radioBus)
    const send = c.createGain()
    send.gain.value = 0.3
    g.connect(send).connect(this.delay)
    for (const q of [o, o2, lfo]) {
      q.start(t)
      q.stop(t + len + 0.1)
    }
  }

  private feast: GainNode | null = null
  /** davul and zurna in the open, one eighth of an air: `s` counts them from its start */
  davulZurna(s: number, vol: number, id: Air['id'] = 'cayda-cira') {
    if (!this.ready || vol < 0.01) return
    const c = this.ctx
    if (!this.feast) {
      this.feast = c.createGain()
      this.feast.connect(this.street)
    }
    this.feast.gain.setTargetAtTime(vol, c.currentTime, 0.1)
    const own = this.radioBus
    this.radioBus = this.feast
    this.beat(AIRS.find((a) => a.id === id)!, s, c.currentTime + 0.02, true)
    this.radioBus = own
  }
  // ---------- inside a building ----------
  private echo: GainNode | null = null
  private motor: { o: OscillatorNode; g: GainNode } | null = null
  /** a tiled stairwell: every sound comes back from its walls */
  private hall() {
    const c = this.ctx
    const len = Math.floor(c.sampleRate * 1.3),
      ir = c.createBuffer(2, len, c.sampleRate)
    for (let k = 0; k < 2; k++) {
      const d = ir.getChannelData(k)
      let low = 0
      for (let i = 0; i < len; i++) {
        const t = i / c.sampleRate
        low += (Math.random() * 2 - 1 - low) * (0.75 - 0.5 * Math.min(1, t))
        d[i] = low * Math.exp(-t * 4.6) * (t < 0.012 ? 0.2 : 1)
      }
    }
    const v = c.createConvolver()
    v.buffer = ir
    this.echo = c.createGain()
    this.echo.gain.value = 0
    this.dry.connect(v).connect(this.echo).connect(this.out)
  }
  private bell(hz: number, vol: number, len: number, wait = 0) {
    const c = this.ctx,
      t = c.currentTime + wait
    for (const [k, v] of [[1, 1], [2.76, 0.35], [5.4, 0.12]]) {
      const o = c.createOscillator(),
        g = c.createGain()
      o.frequency.value = hz * k
      g.gain.setValueAtTime(0.0001, t)
      g.gain.linearRampToValueAtTime(vol * v, t + 0.006)
      g.gain.exponentialRampToValueAtTime(0.0005, t + len / Math.sqrt(k))
      o.connect(g).connect(this.master)
      o.start(t)
      o.stop(t + len + 0.1)
    }
  }
  house = {
    relay: () => this.burst('bandpass', 2400, 1500, 0.35, 0.04, 2),
    tick: () => this.burst('highpass', 3600, 3000, 0.16, 0.025, 1),
    stop: () => this.thump(95, 48, 0.3, 0.12),
    ding: (up: boolean) => {
      if (!this.ready) return
      this.thump(70, 42, 0.25, 0.16)
      this.bell(up ? 1046 : 880, 0.16, 1.3, 0.12)
      if (!up) this.bell(698, 0.14, 1.3, 0.42)
    },
    slide: (open: boolean) => {
      this.burst('bandpass', open ? 500 : 800, open ? 900 : 420, 0.2, 1.1, 1.2)
      this.burst('bandpass', 3100, 2500, 0.05, 1.0, 5)
    },
    hinge: (k: number) => this.burst('bandpass', 620, 980, 0.12 * k, 0.5, 14),
    latch: () => {
      this.burst('bandpass', 2000, 1200, 0.3, 0.05, 2)
      this.thump(150, 80, 0.22, 0.09)
    },
    rattle: () => {
      for (const w of [0, 90, 210, 280]) setTimeout(() => this.burst('bandpass', 1700, 1300, 0.28, 0.045, 3), w)
    },
    thud: (k: number) => {
      this.thump(190, 80, 0.3 * k, 0.1)
      this.burst('bandpass', 1400, 500, 0.2 * k, 0.1, 1)
    },
    hum: (v: number, near: number) => {
      if (!this.ready) return
      const c = this.ctx
      if (!this.motor) {
        if (!v) return
        const o = c.createOscillator(),
          g = c.createGain(),
          f = c.createBiquadFilter()
        o.type = 'sawtooth'
        f.type = 'lowpass'
        f.frequency.value = 260
        g.gain.value = 0
        o.connect(f).connect(g).connect(this.master)
        o.start()
        this.motor = { o, g }
      }
      this.motor.o.frequency.setTargetAtTime(52 + 46 * v, c.currentTime, 0.05)
      this.motor.g.gain.setTargetAtTime(v > 0.01 ? (0.05 + 0.11 * v) * near : 0, c.currentTime, 0.06)
    },
    /** 1 indoors: the street goes dull behind the walls and comes back through an open door */
    space: (inside: number, open: number) => {
      if (!this.ready) return
      const shut = inside * (1 - 0.65 * open)
      if (!this.echo) {
        if (inside < 0.02) return
        this.hall()
      }
      const t = this.ctx.currentTime
      this.echo!.gain.setTargetAtTime(0.5 * inside, t, 0.1)
      this.streetF.frequency.setTargetAtTime(20000 * Math.pow(0.022, shut), t, 0.1)
      this.street.gain.setTargetAtTime(1 - 0.6 * shut, t, 0.1)
    },
  }
  private minaret: { g: GainNode; f: BiquadFilterNode; el?: HTMLAudioElement } | null = null
  /**
   * The call to prayer from afar: a single voice without words, in the mode of its hour (sabâ at dawn, uşşak at noon and night,
   * hicaz in the afternoon, segâh at sunset). A recording in src/sounds/ezan.mp3 takes its place. Returns its length in seconds.
   */
  ezan(i: number): number {
    if (!this.ready) return 0
    const c = this.ctx
    if (!this.minaret) {
      const g = c.createGain(),
        f = c.createBiquadFilter()
      g.gain.value = 0
      f.type = 'lowpass'
      f.frequency.value = 3000
      f.connect(g).connect(this.street)
      // it comes back from the houses and the hills
      for (const [d, v] of [[0.37, 0.35], [0.83, 0.22]]) {
        const e = c.createDelay(1),
          q = c.createGain()
        e.delayTime.value = d
        q.gain.value = v
        f.connect(e).connect(q).connect(g)
      }
      this.minaret = { g, f }
    }
    const m = this.minaret
    const url = recording('ezan')
    if (url) {
      if (!m.el) {
        m.el = new Audio(url)
        c.createMediaElementSource(m.el).connect(m.f)
      }
      const el = m.el,
        len = el.duration || 84
      el.onended = null
      // at dusk the next call comes before this one is over: it waits for its end
      if (!el.paused && !el.ended) {
        el.onended = () => void el.play().catch(() => undefined)
        return len * 2 - el.currentTime + 1
      }
      el.currentTime = 0
      void el.play().catch(() => undefined)
      return len + 1
    }
    // steps of the mode above its root, in commas
    const S = [[0, 8, 13, 18, 31, 35, 44], [0, 8, 13, 22, 31, 35, 44], [0, 5, 17, 22, 31, 35, 44], [0, 5, 14, 22, 31, 36, 45], [0, 8, 13, 22, 31, 35, 44]][i]
    const line: [number, number][][] = [
      [[0, 0.5], [3, 2.6]],
      [[3, 0.5], [4, 0.8], [3, 0.5], [2, 0.4], [3, 2.8]],
      [[3, 0.4], [4, 2.2], [5, 0.5], [4, 0.5], [3, 0.5], [2, 0.5], [1, 0.5], [0, 2.6]],
      [[4, 0.6], [5, 0.5], [6, 1.8], [5, 0.4], [4, 0.4], [5, 0.4], [4, 0.4], [3, 3]],
      [[3, 0.5], [4, 0.6], [3, 0.4], [2, 0.4], [1, 0.4], [2, 0.4], [1, 0.4], [0, 3.2]],
      [[4, 0.5], [6, 2.4], [5, 0.4], [4, 0.4], [3, 0.4], [4, 2.2], [3, 0.4], [2, 0.4], [1, 0.4], [0, 3]],
      [[0, 0.5], [3, 2.6]],
      [[2, 0.5], [1, 0.5], [0, 4]],
    ]
    let t = c.currentTime + 0.3
    const from = t
    for (const ph of line) {
      const len = ph.reduce((a, n) => a + n[1], 0)
      const o = c.createOscillator(),
        g = c.createGain(),
        lfo = c.createOscillator(),
        dep = c.createGain()
      o.type = 'sawtooth'
      lfo.frequency.value = 5.2
      dep.gain.value = 2.6
      lfo.connect(dep).connect(o.frequency)
      let a = t
      const root = 138
      o.frequency.setValueAtTime(root * 2 ** (S[ph[0][0]] / 53), a)
      for (const [k, d] of ph) {
        o.frequency.setTargetAtTime(root * 2 ** (S[k] / 53), a, 0.05)
        a += d
      }
      g.gain.setValueAtTime(0.0001, t)
      g.gain.linearRampToValueAtTime(0.5, t + 0.25)
      g.gain.setValueAtTime(0.5, t + len - 0.6)
      g.gain.linearRampToValueAtTime(0.0001, t + len)
      // the mouth: three formants of an open "aa"
      for (const [hz, q, v] of [[650, 7, 1], [1080, 8, 0.7], [2450, 9, 0.28]]) {
        const b = c.createBiquadFilter(),
          w = c.createGain()
        b.type = 'bandpass'
        b.frequency.value = hz
        b.Q.value = q
        w.gain.value = v
        o.connect(b).connect(w).connect(g)
      }
      g.connect(m.f)
      for (const q of [o, lfo]) {
        q.start(t)
        q.stop(t + len + 0.05)
      }
      t += len + 1.5
    }
    return t - from
  }
  ezanLevel(v: number, inside: boolean) {
    if (!this.minaret) return
    const t = this.ctx.currentTime
    this.minaret.g.gain.setTargetAtTime(v, t, 0.3)
    this.minaret.f.frequency.setTargetAtTime(inside ? 900 : this.minaret.el ? 5200 : 3000, t, 0.3)
  }
  /** the recording stands still while the game does */
  ezanPause(p: boolean) {
    const el = this.minaret?.el
    if (!el || el.ended) return
    if (p) el.pause()
    else if (el.currentTime > 0) void el.play().catch(() => undefined)
  }
  /** everybody claps and calls */
  applause(vol: number) {
    for (let i = 0; i < 26; i++) setTimeout(() => this.burst('bandpass', 1500 + Math.random() * 900, 1200, 0.1 * vol, 0.07, 0.9), i * 90 + Math.random() * 80)
    this.cheer(vol * 0.35, true)
  }

  /** what the display of the radio reads */
  get onAir() {
    return this.station ? `FM 23 · ${AIRS[this.song].n}` : STATIONS[0]
  }
  /** the next air, or the recording of it if there is one */
  private tune(next: boolean) {
    if (next) this.song = (this.song + 1) % AIRS.length
    this.step = 0
    this.nextT = this.ctx.currentTime + (next ? 1.6 : 0.3)
    this.tape?.pause()
    this.tape = null
    const url = recording(AIRS[this.song].id)
    if (!url || !this.station) return
    const el = (this.tape = new Audio(url))
    this.ctx.createMediaElementSource(el).connect(this.radioBus)
    el.onended = () => el === this.tape && this.tune(true)
    el.onerror = () => el === this.tape && (this.tape = null)
    void el.play().catch(() => undefined)
  }
  private schedule() {
    if (!this.ready || !this.station || this.tape) return
    const a = AIRS[this.song]
    while (this.nextT < this.ctx.currentTime + 0.14) {
      this.beat(a, this.step, this.nextT)
      this.nextT += a.e
      // three times round, then the next one
      if (++this.step >= this.sheet(a).length * 3) return this.tune(true)
    }
  }
}
