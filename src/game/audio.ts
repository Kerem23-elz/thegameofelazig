import { REAL, type SoundId } from './chant'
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

export const STATIONS = ['Radyo Kapalı', 'Elazığ FM · Hicaz Saz', 'Fırat Wave · 98.7']

export class GameAudio {
  ctx!: AudioContext
  private master!: GainNode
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
  private melodyPos = 0
  private chordIdx = 0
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
    this.master.connect(comp).connect(c.destination)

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
    en.connect(enF).connect(this.intake).connect(this.master)
    this.intakeF = enF
    this.engFilter.connect(this.engGain).connect(this.master)

    // wind
    const wn = noise()
    this.windF = c.createBiquadFilter()
    this.windF.type = 'bandpass'
    this.windF.frequency.value = 500
    this.windF.Q.value = 0.5
    this.wind = c.createGain()
    this.wind.gain.value = 0
    wn.connect(this.windF).connect(this.wind).connect(this.master)

    // tyre squeal
    const sn = noise()
    this.skidF = c.createBiquadFilter()
    this.skidF.type = 'bandpass'
    this.skidF.frequency.value = 1500
    this.skidF.Q.value = 6
    this.skid = c.createGain()
    this.skid.gain.value = 0
    sn.connect(this.skidF).connect(this.skid).connect(this.master)

    this.buildRain(noise)

    // police siren
    this.sirenOsc = c.createOscillator()
    this.sirenOsc.type = 'triangle'
    this.sirenOsc.frequency.value = 800
    this.siren = c.createGain()
    this.siren.gain.value = 0
    this.sirenOsc.connect(this.siren).connect(this.master)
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
    this.hornGain.connect(this.master)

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
    this.station = n
    this.step = 0
    this.nextT = this.ctx ? this.ctx.currentTime + 0.1 : 0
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
    bus.connect(out).connect(this.master)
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
    const [tyre, tyreF] = band('bandpass', 2600, 0.5, this.master)
    // drops on stone and puddles; drumming on sheet metal and window panes
    const drops = loop(() => this.dropLoop(5.3, 900, 1400, 6200, 0.006, 0.5), bus)
    const roof = loop(() => this.dropLoop(4.1, 1300, 170, 900, 0.011, 0.35), this.master)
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
    bus.connect(air).connect(this.master)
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
      s.connect(f).connect(chop).connect(this.rotorG).connect(this.master)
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

  private feast: GainNode | null = null
  /** davul and zurna, one eighth note: `s` counts them from the start of the dance */
  davulZurna(s: number, vol: number) {
    if (!this.ready || vol < 0.01) return
    const c = this.ctx
    if (!this.feast) {
      this.feast = c.createGain()
      this.feast.connect(this.master)
    }
    this.feast.gain.setTargetAtTime(vol, c.currentTime, 0.1)
    const own = this.radioBus
    this.radioBus = this.feast
    const t = c.currentTime + 0.02,
      st = s % 8
    if (st === 0 || st === 3) this.dum(t)
    if (st === 2 || st === 5 || st === 6) this.noiseHit(t, 0.05, 2600, 0.2)
    if (st === 7) this.noiseHit(t, 0.03, 4200, 0.1)
    // a slow tune of its own in uşşak, played on the zurna over its drone
    const tune = [0, -1, 3, -1, 5, -1, 3, 1.5, 0, -1, 1.5, 3, 5, -1, -1, -1, 7, -1, 8, 7, 5, -1, 3, 5, 3, -1, 1.5, -1, 0, -1, -1, -1]
    const n = tune[s % 32]
    const hz = (k: number) => 440 * 2 ** (k / 12)
    if (n >= 0) {
      const len = tune[(s + 1) % 32] < 0 ? 0.62 : 0.32
      this.tone(t, hz(n), len, 'sawtooth', 0.1, 4200, 0.35)
      this.tone(t + 0.008, hz(n) * 1.004, len, 'square', 0.035, 3000, 0.3)
      if (s % 4 === 0) this.tone(t, hz(n + 1.5), 0.05, 'sawtooth', 0.05, 4200, 0.2)
    }
    if (st === 0) this.tone(t, hz(-12), 2.4, 'sawtooth', 0.03, 1500, 0.3)
    this.radioBus = own
  }
  /** everybody claps and calls */
  applause(vol: number) {
    for (let i = 0; i < 26; i++) setTimeout(() => this.burst('bandpass', 1500 + Math.random() * 900, 1200, 0.1 * vol, 0.07, 0.9), i * 90 + Math.random() * 80)
    this.cheer(vol * 0.35, true)
  }

  private schedule() {
    if (!this.ready || !this.station) return
    const c = this.ctx
    while (this.nextT < c.currentTime + 0.14) {
      if (this.station === 1) this.stepHicaz(this.nextT, this.step)
      else this.stepWave(this.nextT, this.step)
      const bpm = this.station === 1 ? 100 : 102
      this.nextT += 60 / bpm / 4
      this.step++
    }
  }

  private stepHicaz(t: number, s: number) {
    const D = 146.83
    const scale = [0, 1, 4, 5, 7, 8, 10, 12, 13, 16, 17, 19]
    const hz = (n: number) => D * Math.pow(2, n / 12)
    const st = s % 16
    // darbuka (9/8-ish feel in 4/4): dum tek ka pattern
    if ([0, 6, 10].includes(st)) this.dum(t)
    if ([4, 12, 14].includes(st)) this.noiseHit(t, 0.06, 3200, 0.22)
    if ([2, 8, 15].includes(st)) this.noiseHit(t, 0.035, 5200, 0.12)
    // drone + saz melody
    if (st === 0) {
      this.tone(t, D / 2, 60 / 100 * 4, 'sine', 0.25, 600, 0.1)
      this.tone(t, D, 60 / 100 * 4, 'sawtooth', 0.05, 500, 0.2)
    }
    const phrase = Math.floor(s / 16) % 4
    if (st % 2 === 0 || (st % 4 === 3 && phrase % 2)) {
      if (Math.random() < 0.82) {
        const dir = Math.random() < 0.5 ? -1 : 1
        let jump = Math.random() < 0.7 ? 1 : 2
        if (phrase === 3 && st > 10) jump = -Math.abs(jump)
        this.melodyPos = Math.max(2, Math.min(scale.length - 2, this.melodyPos + dir * jump))
        if (phrase === 0 && st === 0) this.melodyPos = 4
        const n = scale[this.melodyPos]
        const f = hz(n + 12)
        this.tone(t, f, 0.34, 'sawtooth', 0.17, 3600, 0.6)
        if (Math.random() < 0.28) this.tone(t + 0.07, hz(scale[Math.min(scale.length - 1, this.melodyPos + 1)] + 12), 0.2, 'sawtooth', 0.1, 3400, 0.6)
      }
    }
  }

  private stepWave(t: number, s: number) {
    const st = s % 16
    const bar = Math.floor(s / 16) % 4
    if (st % 4 === 0) this.kick(t)
    if (st === 4 || st === 12) this.noiseHit(t, 0.16, 1800, 0.3)
    if (st % 2 === 0) this.noiseHit(t, 0.04, 9000, 0.1, 'highpass')
    const roots = [55, 43.65, 49, 41.2]
    const r = roots[bar]
    const arp = [1, 1.5, 2, 1.5, 1.2, 1.5, 2.4, 1.5]
    if (st % 2 === 0) this.tone(t, r * 2 * arp[(st / 2) % 8], 0.22, 'sawtooth', 0.16, 1600, 0.35)
    if (st === 0) {
      for (const m of [1, 1.2, 1.5, 1.8]) this.tone(t, r * 4 * m, 60 / 102 * 4, 'sawtooth', 0.04, 1200, 0.5)
    }
    if (st % 8 === 3 && Math.random() < 0.6) this.tone(t, r * 8 * [1, 1.2, 1.5, 1.8, 2][Math.floor(Math.random() * 5)], 0.4, 'square', 0.07, 2600, 0.8)
  }
}
