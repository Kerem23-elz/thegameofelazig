// The voice of the stands. Every chant is written down as syllables on a beat and sung by a few dozen synthetic
// throats, each a little early or late, sharp or flat. No recordings. Runs in a worker, or in node for a listen.

export const RATE = 22050

/** beat, length in beats, syllable, semitones above the crowd's note, who sings: everybody, Gakgoşlar or Maraton */
type Note = [number, number, string, number, ('g' | 'm')?]
export interface Chant {
  text: string
  bpm: number
  /** beats until it starts again */
  loop: number
  reps: number
  /** arms round the neighbours' shoulders, or jumping */
  hug?: boolean
  jump?: boolean
  notes: Note[]
  drum: number[]
  clap: number[]
  /** recorded in the real stand; nothing to sing for the machine */
  file?: string
  /** how much louder it has to be than it was recorded */
  gain?: number
}

const every = (n: number, step = 1) => Array.from({ length: Math.round(n / step) }, (_, i) => i * step)

export const CHANTS = {
  elazig: {
    text: 'E – la – zığ!', bpm: 116, loop: 8, reps: 4,
    notes: [[0, 0.9, 'e', 0], [1, 0.9, 'la', 0], [2, 1.7, 'zığ', 4]],
    drum: [0, 1, 2, 4, 5, 6, 6.5, 7], clap: [4, 5, 6, 6.5, 7],
  },
  bordo: {
    text: 'Bor – do!   Be – yaz!', bpm: 108, loop: 8, reps: 4,
    notes: [[0, 0.8, 'bor', 0, 'g'], [1, 1.6, 'do', 3, 'g'], [4, 0.8, 'be', 0, 'm'], [5, 1.6, 'yaz', 3, 'm']],
    drum: [0, 1, 3, 3.5, 4, 5, 7, 7.5], clap: [3, 3.5, 7, 7.5],
  },
  enbuyuk: {
    text: 'En büyük Elazığ, başka büyük yok!', bpm: 132, loop: 16, reps: 3,
    notes: [[0, 0.9, 'en', 0], [1, 0.9, 'bü', 2], [2, 1.6, 'yük', 4], [4, 0.9, 'e', 4], [5, 0.9, 'la', 2], [6, 1.7, 'zığ', 0], [8, 0.9, 'baş', 0], [9, 0.9, 'ka', 2], [10, 0.9, 'bü', 4], [11, 0.9, 'yük', 2], [12, 2, 'yok', 0]],
    drum: every(16), clap: [2, 3, 6, 7, 14, 14.5, 15],
  },
  gakgos: {
    text: 'Gakgoşlar burada, haydi Elazığ!', bpm: 124, loop: 16, reps: 3,
    notes: [[0, 0.9, 'gak', 0], [1, 0.9, 'goş', 0], [2, 1.4, 'lar', 3], [4, 0.9, 'bur', 3], [5, 0.5, 'a', 2], [5.5, 1.6, 'da', 0], [8, 0.9, 'hay', 5], [9, 0.9, 'di', 3], [10, 0.9, 'e', 2], [11, 0.9, 'la', 2], [12, 2.2, 'zığ', 0]],
    drum: [0, 1, 2, 4, 5, 6, 6.5, 7, 8, 9, 10, 11, 12, 14, 14.5, 15], clap: [6, 6.5, 7, 14, 14.5, 15],
  },
  omuz: {
    text: 'Omuz omuza, haydi Elazığ!', bpm: 126, loop: 16, reps: 5, hug: true,
    notes: [
      [0, 0.9, 'o', 0], [1, 0.9, 'muz', 2], [2, 0.48, 'o', 4], [2.5, 0.48, 'mu', 4], [3, 0.95, 'za', 2],
      [4, 0.9, 'hay', 4], [5, 0.9, 'di', 2], [6, 0.48, 'e', 0], [6.5, 0.48, 'la', 0], [7, 0.95, 'zığ', -1],
      [8, 0.9, 'o', 0], [9, 0.9, 'muz', 2], [10, 0.48, 'o', 4], [10.5, 0.48, 'mu', 4], [11, 0.95, 'za', 7],
      [12, 0.9, 'gak', 5], [13, 0.9, 'goş', 4], [14, 0.9, 'lar', 2], [15, 0.95, 'hey', 0],
    ],
    drum: [...every(16), 3.5, 7.5, 11.5, 15.5], clap: [],
  },
  zipla: {
    text: 'Zıpla zıpla Gakgoş, zıpla Elazığ!', bpm: 138, loop: 16, reps: 3, jump: true,
    notes: [
      [0, 0.9, 'zıp', 0], [1, 0.9, 'la', 0], [2, 0.9, 'zıp', 3], [3, 0.9, 'la', 3], [4, 1.4, 'gak', 5], [6, 1.6, 'goş', 3],
      [8, 0.9, 'zıp', 3], [9, 0.9, 'la', 3], [10, 0.9, 'e', 2], [11, 0.9, 'la', 2], [12, 2.4, 'zığ', 0],
    ],
    drum: every(16), clap: every(16, 2).map((b) => b + 1),
  },
  oley: {
    text: 'Oley oley, Elazığ oley!', bpm: 130, loop: 16, reps: 3, jump: true,
    notes: [[0, 0.9, 'o', 4], [1, 1.7, 'ley', 7], [3, 0.9, 'o', 4], [4, 2.4, 'ley', 5], [7, 0.9, 'e', 5], [8, 0.9, 'la', 4], [9, 1.7, 'zığ', 2], [11, 0.9, 'o', 0], [12, 2.6, 'ley', 0]],
    drum: every(16), clap: [2, 6, 10, 14, 14.5, 15],
  },
  haydi: {
    text: 'Haydi Elazığ, haydi!', bpm: 96, loop: 8, reps: 4,
    notes: [[0, 0.9, 'hay', 0], [1, 0.9, 'di', 0], [2, 0.7, 'e', 2], [2.75, 0.7, 'la', 2], [3.5, 1.4, 'zığ', 3], [5.5, 0.7, 'hay', 0], [6.25, 1.2, 'di', 0]],
    drum: [0, 2, 4, 6, 7, 7.5], clap: [1, 3, 5, 7, 7.5],
  },
} satisfies Record<string, Chant>
const real = (file: string, secs: number, bpm: number, reps: number, gain: number, text = 'Elazığspor tribünü · gerçek ses'): Chant => ({ text, file, bpm, loop: (secs * bpm) / 60, reps, gain, jump: true, notes: [], drum: [], clap: [] })
/** the real supporters, recorded in Elazığ Atatürk Stadyumu; the seconds are where a round closes on itself */
export const REAL = {
  gercek1: real('tribun-1', 8.85, 135.6, 2, 1.8),
  gercek3: real('tribun-3', 30, 120, 1, 2),
  /** the goal song of the stadium with the stand singing along; only after a goal and a win */
  golmuzigi: real('gol-muzigi', 16.4, 129.03, 1, 2.5, 'GOOOL! · Elazığspor gol müziği'),
} satisfies Record<string, Chant>
export type ChantId = keyof typeof CHANTS | keyof typeof REAL
export const chantOf = (id: ChantId): Chant => (id in REAL ? REAL[id as keyof typeof REAL] : CHANTS[id as keyof typeof CHANTS])

/** things a crowd does without rehearsing */
export const REACTIONS = ['gol', 'uuu', 'ahh', 'yuh', 'islik', 'alkis'] as const
export type ReactionId = (typeof REACTIONS)[number]
export type SoundId = ChantId | ReactionId
export const SOUNDS = ['gol', 'elazig', 'uuu', 'ahh', 'omuz', 'haydi', 'oley', 'islik', 'alkis', 'yuh', 'bordo', 'gakgos', 'enbuyuk', 'zipla'] as const satisfies readonly SoundId[]

/** first three formants of a shouting man */
const VOWEL: Record<string, [number, number, number]> = {
  a: [780, 1260, 2550], e: [560, 1820, 2560], ı: [420, 1430, 2400], i: [330, 2180, 2900],
  o: [540, 920, 2500], ö: [500, 1480, 2350], u: [380, 820, 2350], ü: [340, 1700, 2300],
}
/** consonants: loudness of the voice, its formants, loudness and pitch of the breath, seconds */
const CONS: Record<string, [number, [number, number, number] | null, number, number, number]> = {
  m: [0.4, [260, 1050, 2200], 0, 0, 0.065], n: [0.4, [270, 1500, 2500], 0, 0, 0.06],
  l: [0.5, [360, 1150, 2650], 0, 0, 0.055], r: [0.45, [430, 1350, 1750], 0.05, 1900, 0.05],
  y: [0.55, [290, 2150, 2900], 0, 0, 0.06], ğ: [0.7, null, 0, 0, 0.05], z: [0.35, [300, 1600, 2500], 0.4, 5200, 0.07],
  b: [0.12, [250, 900, 2200], 0.2, 500, 0.05], d: [0.12, [270, 1700, 2600], 0.3, 3200, 0.05], g: [0.1, [270, 1500, 2300], 0.3, 1500, 0.05],
  p: [0, null, 0.35, 900, 0.06], k: [0, null, 0.5, 1700, 0.06], h: [0, null, 0.3, 1300, 0.06],
  s: [0, null, 0.55, 5800, 0.09], ş: [0, null, 0.65, 2900, 0.09],
}

/** 200 control frames a second: pitch, voice, three formants, breath and its pitch */
const FPS = 200
interface Track {
  n: number
  pitch: Float32Array
  amp: Float32Array
  f: [Float32Array, Float32Array, Float32Array]
  air: Float32Array
  airF: Float32Array
}
function track(notes: Note[], spb: number, secs: number): Track {
  const n = Math.ceil(secs * FPS)
  const F = () => new Float32Array(n)
  const t: Track = { n, pitch: F(), amp: F(), f: [F(), F(), F()], air: F(), airF: F() }
  t.airF.fill(1500)
  let last: [number, number, number] = [500, 1400, 2500]
  t.f.forEach((a, k) => a.fill(last[k]))
  const lay = (a: number, b: number, fn: (i: number, u: number) => void) => {
    const i0 = Math.max(0, Math.round(a * FPS)),
      i1 = Math.min(n, Math.round(b * FPS))
    for (let i = i0; i < i1; i++) fn(i, (i - i0) / Math.max(1, i1 - i0))
  }
  for (const [beat, len, syl, semi] of notes) {
    const at = beat * spb,
      end = at + len * spb
    const v = [...syl].findIndex((c) => c in VOWEL)
    const vow = VOWEL[syl[v]]
    const say = (c: string, a: number, b: number) => {
      const [amp, form, air, airF] = CONS[c]
      lay(a, b, (i) => {
        t.pitch[i] = semi
        t.amp[i] = amp
        t.air[i] = air
        if (airF) t.airF[i] = airF
        ;(form ?? vow).forEach((x, k) => (t.f[k][i] = x))
      })
    }
    // the vowel lands on the beat, what comes before it leads in
    let a = at
    for (const c of [...syl.slice(0, v)].reverse()) {
      say(c, a - CONS[c][4], a)
      a -= CONS[c][4]
    }
    const coda = [...syl.slice(v + 1)]
    const tail = coda.reduce((s, c) => s + CONS[c][4] * 1.3, 0)
    lay(at, Math.max(at + 0.08, end - tail), (i, u) => {
      t.pitch[i] = semi + (u < 0.12 ? (u - 0.12) * 9 : u > 0.75 ? (0.75 - u) * 5 : 0)
      t.amp[i] = 1 - 0.3 * u
      t.air[i] = 0.05
      t.airF[i] = 1500
      vow.forEach((x, k) => (t.f[k][i] = x))
    })
    let b = Math.max(at + 0.08, end - tail)
    for (const c of coda) {
      say(c, b, b + CONS[c][4] * 1.3)
      b += CONS[c][4] * 1.3
    }
    last = vow
    lay(b, secs, (i) => {
      t.pitch[i] = semi
      t.amp[i] = t.air[i] = 0
      last.forEach((x, k) => (t.f[k][i] = x))
    })
  }
  // a tongue takes a moment to get from one place to the next
  const soft = (x: Float32Array, k: number) => {
    let y = x[0]
    for (let i = 0; i < n; i++) x[i] = y += (x[i] - y) * k
  }
  t.f.forEach((x) => soft(x, 0.3))
  soft(t.amp, 0.45)
  soft(t.pitch, 0.35)
  soft(t.air, 0.6)
  return t
}

type Out = [Float32Array, Float32Array]
interface Throat {
  /** the note it sings, in Hz, and the size of its head */
  f0: number
  head: number
  late: number
  pan: number
  gain: number
  rough: number
}
function sing(out: Out, t: Track, v: Throat, rnd: () => number) {
  const N = out[0].length,
    step = RATE / FPS
  const gl = v.gain * Math.cos(((v.pan + 1) * Math.PI) / 4),
    gr = v.gain * Math.sin(((v.pan + 1) * Math.PI) / 4)
  const y1 = [0, 0, 0, 0],
    y2 = [0, 0, 0, 0],
    A = [0, 0, 0, 0],
    B = [0, 0, 0, 0],
    C = [0, 0, 0, 0]
  const BW = [110, 140, 220, 1500]
  let ph = rnd(),
    lp = 0,
    amp = 0,
    air = 0,
    inc = 0,
    wob = 0,
    was = 0
  const vib = 4.5 + rnd() * 1.5,
    vp = rnd() * 6.28
  for (let i = 0, next = 0, fr = 0; i < N; i++) {
    if (i >= next) {
      next += step
      const j = Math.round(fr - v.late * FPS)
      fr++
      const live = j >= 0 && j < t.n
      amp = live ? t.amp[j] : 0
      air = live ? t.air[j] : 0
      if (live) {
        wob += (rnd() - 0.5) * 0.24 * v.rough - wob * 0.06
        inc = (v.f0 * 2 ** ((t.pitch[j] + wob + 0.16 * Math.sin(vp + (vib * 6.283 * fr) / FPS)) / 12)) / RATE
        for (let k = 0; k < 4; k++) {
          const f = Math.min(9000, k < 3 ? t.f[k][j] * v.head : t.airF[j])
          const r = Math.exp((-Math.PI * BW[k]) / RATE)
          C[k] = -r * r
          B[k] = 2 * r * Math.cos((2 * Math.PI * f) / RATE)
          A[k] = k < 3 ? 1 - B[k] - C[k] : 1 - r
        }
      }
    }
    if (amp < 0.004 && air < 0.004 && Math.abs(y1[2]) < 1e-5) {
      ph += inc
      continue
    }
    ph += inc
    if (ph >= 1) ph -= Math.floor(ph)
    const w = rnd() * 2 - 1
    // a throat that shouts: bright saw, a little torn, with breath in it
    const saw = 1 - 2 * ph
    lp += (saw - lp) * 0.5
    let x = (lp + w * (0.12 + 0.2 * v.rough)) * amp
    for (let k = 0; k < 3; k++) {
      const y = A[k] * x + B[k] * y1[k] + C[k] * y2[k]
      y2[k] = y1[k]
      y1[k] = y
      // parallel lift of the upper formants keeps the words clear
      x = y + (k === 0 ? x * 0.12 : x * 0.18)
    }
    const h = A[3] * w * air + B[3] * y1[3] + C[3] * y2[3]
    y2[3] = y1[3]
    y1[3] = h
    // sound leaves the mouth brighter than it was inside
    const s = (x - was * 0.94) * 3 + h * 1.6
    was = x
    out[0][i] += s * gl
    out[1][i] += s * gr
  }
}

function clap(out: Out, at: number, many: number, loud: number, spread: number, rnd: () => number) {
  for (let k = 0; k < many; k++) {
    let i = Math.floor((at + (rnd() + rnd() - 1) * spread) * RATE)
    if (i < 0) continue
    const g = (loud * (0.4 + rnd() * 0.6)) / Math.sqrt(many),
      p = rnd(),
      f = 0.35 + rnd() * 0.5,
      fall = Math.exp(-1 / (RATE * (0.006 + rnd() * 0.012)))
    let a = 0,
      b = 0
    for (let e = 1; e > 0.01 && i < out[0].length; e *= fall, i++) {
      a += (rnd() * 2 - 1 - a) * f
      b += (a - b) * 0.12
      out[0][i] += (a - b) * e * g * (1 - p * 0.7)
      out[1][i] += (a - b) * e * g * (0.3 + p * 0.7)
    }
  }
}
function drum(out: Out, at: number, loud: number, pan: number, rnd: () => number) {
  let ph = 0,
    n = 0
  for (let i = Math.floor(at * RATE), k = 0; k < RATE * 0.42 && i < out[0].length; i++, k++) {
    const t = k / RATE
    ph += (58 + 70 * Math.exp(-t * 28)) / RATE
    n += (rnd() * 2 - 1 - n) * 0.35
    const s = (Math.sin(ph * 6.283) * Math.exp(-t * 11) + n * 0.9 * Math.exp(-t * 60)) * loud
    out[0][i] += s * (1 - pan)
    out[1][i] += s * pan
  }
}
/** concrete all round: the stand opposite answers a quarter of a second later */
function bowl(out: Out, wet: number) {
  out.forEach((x, side) => {
    const N = x.length,
      acc = new Float32Array(N)
    for (const [d, g] of [[0.0713, 0.72], [0.0897, 0.69], [0.1131, 0.66], [0.1379, 0.62]]) {
      const D = Math.floor((d + side * 0.0037) * RATE),
        y = new Float32Array(N)
      let lp = 0
      for (let i = 0; i < N; i++) {
        lp += ((i >= D ? y[i - D] : 0) - lp) * 0.45
        y[i] = x[i] + lp * g
        acc[i] += (y[i] - x[i]) * 0.25
      }
    }
    const far = Math.floor((0.24 + side * 0.02) * RATE)
    for (let i = N - 1; i >= 0; i--) x[i] = x[i] * 0.85 + wet * (acc[i] + (i >= far ? acc[i - far] * 0.5 + x[i - far] * 0.16 : 0))
  })
}
function level(out: Out, rms: number, fade: number) {
  let s = 0,
    n = 0
  for (const x of out) for (const v of x) if (Math.abs(v) > 1e-4) (s += v * v), n++
  const g = rms / Math.sqrt(s / Math.max(1, n) + 1e-12)
  const N = out[0].length,
    F = Math.floor(fade * RATE)
  for (const x of out) for (let i = 0; i < N; i++) x[i] = Math.tanh(x[i] * g) * Math.min(1, (N - i) / F)
  return out
}

/** seconds after which a chant starts again; the echo of one round lies under the next */
export const roundOf = (id: ChantId) => (chantOf(id).loop * 60) / chantOf(id).bpm

export function render(id: SoundId, seed = 7): Out {
  let q = seed * 7919 + id.length * 104729
  const rnd = () => {
    q = (q + 0x6d2b79f5) | 0
    let r = Math.imul(q ^ (q >>> 15), 1 | q)
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296
  }
  const bell = () => (rnd() + rnd() + rnd()) / 1.5 - 1
  const make = (secs: number): Out => [new Float32Array(Math.ceil(secs * RATE)), new Float32Array(Math.ceil(secs * RATE))]
  const crowd = (out: Out, t: Track, many: number, o: { note: number; detune: number; late: number; pan?: number; wait?: number }) => {
    for (let k = 0; k < many; k++) {
      // most sing the tune, the deep ones an octave below, a few children above
      const oct = k % 6 === 5 ? 2 : k % 3 === 1 ? 0.5 : 1
      sing(out, t, {
        f0: o.note * oct * 2 ** ((bell() * o.detune) / 12),
        head: (oct === 2 ? 1.14 : oct === 0.5 ? 0.95 : 1.02) + bell() * 0.05,
        late: (o.wait ?? 0.05) + bell() * o.late,
        pan: Math.max(-1, Math.min(1, (o.pan ?? 0) + bell() * 0.9)),
        gain: (oct === 2 ? 0.35 : 1) * (0.6 + rnd() * 0.4),
        rough: 0.5 + rnd() * 0.8,
      }, rnd)
    }
  }
  if (id in CHANTS) {
    const c = chantOf(id as ChantId),
      spb = 60 / c.bpm,
      secs = roundOf(id as ChantId) + 1.5
    const out = make(secs)
    for (const who of ['', 'g', 'm']) {
      const part = c.notes.filter((n) => (n[4] ?? '') === who)
      if (part.length) crowd(out, track(part, spb, secs), who ? 22 : 30, { note: 196, detune: 0.55, late: 0.045, pan: who === 'g' ? -0.45 : who === 'm' ? 0.45 : 0 })
    }
    level(out, 0.2, 0.2)
    for (const b of c.drum) drum(out, 0.05 + b * spb, b % 1 ? 0.24 : 0.36, 0.4, rnd)
    for (const b of c.clap) clap(out, 0.05 + b * spb, 46, 1.5, 0.045, rnd)
    bowl(out, 0.5)
    return level(out, 0.2, 0.6)
  }
  const yell = (syl: string, secs: number, len: number, shape: (u: number) => number, note: number, many: number, late: number) => {
    const out = make(secs),
      t = track([[0.1, len, syl, 0]], 1, secs)
    for (let i = 0; i < t.n; i++) t.pitch[i] = shape(Math.max(0, Math.min(1, (i / FPS - 0.1) / len)))
    crowd(out, t, many, { note, detune: 4.2, late, wait: late })
    return out
  }
  if (id === 'gol') {
    const out = yell('gol', 6, 4.4, (u) => 5 * Math.min(1, u * 6) - 4 * u * u, 235, 34, 0.28)
    crowd(out, track([[0.9, 3.4, 'e', 0], [2.2, 2.6, 'ey', 2]], 1, 6), 14, { note: 262, detune: 5, late: 0.4, wait: 0.4 })
    level(out, 0.2, 0.2)
    clap(out, 3.4, 700, 7, 2.2, rnd)
    bowl(out, 0.6)
    return level(out, 0.24, 1.6)
  }
  if (id === 'uuu') {
    const out = yell('u', 3, 1.5, (u) => 5 * Math.min(1, u * 5) - 8 * u * u, 190, 34, 0.12)
    bowl(out, 0.55)
    return level(out, 0.2, 0.8)
  }
  if (id === 'ahh') {
    const out = yell('ah', 4, 2.3, (u) => 1 - 9 * u, 185, 34, 0.2)
    bowl(out, 0.6)
    return level(out, 0.18, 1)
  }
  if (id === 'yuh') {
    const out = yell('yuh', 4.4, 2.9, (u) => -3 * u, 150, 34, 0.45)
    bowl(out, 0.55)
    return level(out, 0.18, 1)
  }
  if (id === 'islik') {
    // fingers in the mouth: a shrill tone that slides up and down
    const out = make(4)
    for (let k = 0; k < 26; k++) {
      const f = 1900 + rnd() * 1500,
        a = rnd() * 2.3,
        len = 0.35 + rnd() * 0.6,
        p = rnd(),
        g = 0.3 + rnd() * 0.7,
        up = rnd() < 0.5 ? 1 : -1
      let ph = 0
      for (let i = Math.floor(a * RATE), j = 0; j < len * RATE && i < out[0].length; i++, j++) {
        const u = j / (len * RATE)
        ph += (f * (1 + up * 0.16 * Math.sin(u * 6.28) + 0.05 * u + 0.012 * (rnd() - 0.5))) / RATE
        const s = Math.sin(ph * 6.283) * g * Math.min(1, u * 14, (1 - u) * 6)
        out[0][i] += s * (1 - p)
        out[1][i] += s * p
      }
    }
    bowl(out, 0.55)
    return level(out, 0.11, 1)
  }
  const out = make(5)
  clap(out, 2.1, 1500, 9, 2, rnd)
  bowl(out, 0.4)
  return level(out, 0.14, 1.4)
}
