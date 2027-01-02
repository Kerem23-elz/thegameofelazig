// Procedural soundtrack + sound effects for the trailer, timed to the director's shot list.
// Usage: node tools/audio.cjs out.wav
const fs = require('fs')
const SR = 48000, INS = 18, TOTAL = 65.9 + INS, N = Math.floor(SR * TOTAL), TAU = Math.PI * 2
const dryL = new Float32Array(N), dryR = new Float32Array(N), send = new Float32Array(N)
let seed = 20240607
const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296)
const noise = () => rnd() * 2 - 1
const lpf = (fc) => { const a = 1 - Math.exp((-TAU * fc) / SR); let y = 0; return (x) => (y += a * (x - y)) }
const hpf = (fc) => { const l = lpf(fc); return (x) => x - l(x) }
const bpf = (lo, hi) => { const h = hpf(lo), l = lpf(hi); return (x) => l(h(x)) }
const clamp = (v, a, b) => Math.max(a, Math.min(b, v))
const lerp = (a, b, t) => a + (b - a) * t
const sm = (t) => t * t * (3 - 2 * t)

/** render a mono voice into the mix. fn(t, i) -> sample, t is seconds since t0 */
let raw = false // the 18 s of new shots are scored in absolute time, everything after them moves back
function put(t0, dur, fn, gain = 1, pan = 0, wet = 0) {
  if (!raw && t0 >= 42.85) t0 += INS
  const s0 = Math.floor(t0 * SR), n = Math.floor(dur * SR)
  const gl = gain * Math.cos(((pan + 1) * Math.PI) / 4), gr = gain * Math.sin(((pan + 1) * Math.PI) / 4)
  for (let i = 0; i < n; i++) {
    const k = s0 + i
    if (k < 0 || k >= N) continue
    const v = fn(i / SR, i)
    dryL[k] += v * gl
    dryR[k] += v * gr
    if (wet) send[k] += v * wet * gain
  }
}
const fade = (t, dur, a = 0.01, r = 0.05) => Math.min(1, t / a, (dur - t) / r)

// ---------- instruments ----------
function kick(t, g = 0.9) {
  let ph = 0
  put(t, 0.45, (tt) => { ph += (TAU * (44 + 120 * Math.exp(-tt * 30))) / SR; return Math.sin(ph) * Math.exp(-tt * 9) }, g)
}
function snare(t, g = 0.5) {
  const f = bpf(1400, 7500); let ph = 0
  put(t, 0.3, (tt) => { ph += (TAU * 190) / SR; return f(noise()) * Math.exp(-tt * 19) * 1.1 + Math.sin(ph) * Math.exp(-tt * 28) * 0.6 }, g, 0.05, 0.12)
}
function hat(t, g = 0.14, open = false) {
  const f = hpf(7000)
  put(t, 0.2, (tt) => f(noise()) * Math.exp(-tt * (open ? 22 : 75)), g, 0.25)
}
function boom(t, g = 1, len = 1.6) {
  let ph = 0
  const f = lpf(900)
  put(t, len, (tt) => { ph += (TAU * (30 + 55 * Math.exp(-tt * 6))) / SR; return Math.sin(ph) * Math.exp(-tt * 2.6) * 1.2 + f(noise()) * Math.exp(-tt * 9) * 0.7 }, g, 0, 0.3)
}
function taiko(t, g = 0.8) {
  let ph = 0
  const f = lpf(2500)
  put(t, 1.2, (tt) => { ph += (TAU * (70 + 70 * Math.exp(-tt * 18))) / SR; return Math.sin(ph) * Math.exp(-tt * 4.2) + f(noise()) * Math.exp(-tt * 40) * 0.5 }, g, 0, 0.25)
}
function daf(t, g = 0.5, low = true) {
  let ph = 0
  const f = bpf(1800, 6000)
  put(t, 0.5, (tt) => { ph += (TAU * ((low ? 95 : 160) + 60 * Math.exp(-tt * 25))) / SR; return Math.sin(ph) * Math.exp(-tt * (low ? 9 : 16)) + (low ? 0 : f(noise()) * Math.exp(-tt * 40) * 0.5) }, g, -0.1, 0.2)
}
function ney(t, freq, dur, g = 0.22, pan = 0.1) {
  let ph = 0
  const br = bpf(2000, 6000)
  put(t, dur + 0.4, (tt) => {
    const vib = 1 + 0.004 * Math.sin(TAU * 5.4 * tt) * Math.min(1, tt / 0.4)
    ph += (TAU * freq * vib) / SR
    const env = Math.min(1, tt / 0.09) * (tt < dur ? 1 : Math.exp(-(tt - dur) * 9))
    return (Math.sin(ph) + 0.35 * Math.sin(2 * ph) + 0.12 * Math.sin(3 * ph) + br(noise()) * 0.22 * Math.exp(-tt * 3)) * env
  }, g, pan, 0.6)
}
function pad(t0, dur, freqs, g = 0.1, atk = 2, rel = 2.2, bright = 1) {
  const phs = freqs.map(() => [0, 0])
  const f = lpf(1400 * bright)
  put(t0, dur + rel, (tt) => {
    const env = Math.min(1, tt / atk) * (tt < dur ? 1 : Math.max(0, 1 - (tt - dur) / rel))
    let s = 0
    freqs.forEach((fr, k) => {
      for (let d = 0; d < 2; d++) {
        phs[k][d] += (TAU * fr * (d ? 1.003 : 0.997)) / SR
        for (let h = 1; h <= 5; h++) s += Math.sin(h * phs[k][d]) / (h * h * 0.7)
      }
    })
    return f(s / freqs.length) * env
  }, g, 0, 0.55)
}
function pluck(t, freq, g = 0.12, pan = 0, wet = 0.35, decay = 6) {
  let ph = 0
  put(t, 0.9, (tt) => { ph += (TAU * freq) / SR; return (Math.sin(ph) + 0.4 * Math.sin(2 * ph) * Math.exp(-tt * 12) + 0.2 * Math.sin(3 * ph) * Math.exp(-tt * 18)) * Math.exp(-tt * decay) * Math.min(1, tt / 0.004) }, g, pan, wet)
}
function bass(t, freq, len = 0.24, g = 0.3) {
  let ph = 0
  const f = lpf(520)
  put(t, len + 0.1, (tt) => { ph += (TAU * freq) / SR; let s = 0; for (let h = 1; h <= 6; h++) s += Math.sin(h * ph) / h; return f(s) * Math.min(1, tt / 0.004) * Math.exp(-tt * 7) }, g)
}
function whoosh(t, dur = 0.9, g = 0.16) {
  const f = lpf(900); const h = hpf(300)
  put(t - dur / 2, dur, (tt) => { const u = tt / dur; return h(f(noise() * (1 + 8 * Math.sin(Math.PI * u)))) * Math.sin(Math.PI * u) ** 2 }, g, 0, 0.3)
}
function riser(t0, t1, g = 0.2) {
  const dur = t1 - t0
  const f = hpf(500)
  put(t0, dur, (tt) => { const u = tt / dur; return f(noise()) * u * u * u }, g, 0, 0.3)
}
function engine(t0, t1, rpm, g = 0.16, harm = 9, grit = 0.4, pan = 0) {
  const dur = t1 - t0
  let ph = 0
  const nz = lpf(600)
  put(t0, dur, (tt) => {
    ph += (TAU * (rpm(tt + t0) / 60) * 2) / SR
    let s = 0
    for (let h = 1; h <= harm; h++) s += Math.sin(h * ph + h * h * 0.3) / Math.pow(h, 0.95)
    return (s * 0.5 + nz(noise()) * grit * 2.2) * fade(tt, dur, 0.15, 0.2)
  }, g, pan)
}
function rain(t0, t1, g = 0.07) {
  const dur = t1 - t0
  const f = lpf(7000), h = hpf(1200)
  put(t0, dur, (tt) => h(f(noise())) * fade(tt, dur, 1.2, 1.2), g, 0, 0.1)
}
function glass(t, g = 0.25) {
  for (let i = 0; i < 34; i++) {
    const at = t + Math.pow(rnd(), 1.7) * 1.1, fr = 2600 + rnd() * 7000, dc = 14 + rnd() * 40
    let ph = 0
    put(at, 0.4, (tt) => { ph += (TAU * fr) / SR; return Math.sin(ph) * Math.exp(-tt * dc) }, g * (0.4 + rnd() * 0.6), rnd() * 2 - 1, 0.35)
  }
}
function clang(t, g = 0.18) {
  for (const [fr, dc] of [[523, 7], [1137, 9], [1789, 12], [2411, 16]]) {
    let ph = 0
    put(t, 0.9, (tt) => { ph += (TAU * fr) / SR; return Math.sin(ph) * Math.exp(-tt * dc) }, g, 0, 0.3)
  }
}
function skid(t0, t1, g = 0.12) {
  const dur = t1 - t0
  const f = bpf(900, 3500)
  let ph = 0
  put(t0, dur, (tt) => { ph += (TAU * (1100 + 500 * Math.sin(TAU * 7 * tt))) / SR; return (f(noise()) * 0.8 + Math.sin(ph) * 0.35) * fade(tt, dur, 0.1, 0.15) }, g, 0.1)
}
function bell(t, g = 0.14) {
  for (const [fr, dc] of [[2093, 3.2], [1568, 3.8], [3136, 6]]) {
    let ph = 0
    put(t + (fr === 1568 ? 0.18 : 0), 1.6, (tt) => { ph += (TAU * fr) / SR; return Math.sin(ph) * Math.exp(-tt * dc) }, g, -0.2, 0.3)
  }
}
function step(t, g = 0.16) {
  const f = lpf(420); let ph = 0
  put(t, 0.16, (tt) => { ph += (TAU * 62) / SR; return (Math.sin(ph) * 0.8 + f(noise()) * 0.8) * Math.exp(-tt * 28) }, g)
}
function murmur(t0, t1, g = 0.035) {
  const dur = t1 - t0
  const f = bpf(250, 1100)
  put(t0, dur, (tt) => f(noise()) * (0.6 + 0.4 * Math.sin(TAU * 0.7 * tt) * Math.sin(TAU * 1.9 * tt)) * fade(tt, dur, 0.6, 0.8), g, 0, 0.15)
}
function crowd(t0, dur, g = 0.2) {
  for (const [lo, hi, k, pan] of [[280, 900, 1, -0.35], [600, 1700, 0.8, 0.35], [180, 520, 0.9, 0]]) {
    const q = bpf(lo, hi)
    put(t0, dur, (t) => q(noise()) * (0.75 + 0.2 * Math.sin(t * 3.1 + lo) + 0.12 * Math.sin(t * 7.3 + hi)) * fade(t, dur, 0.5, 0.9), g * k, pan, 0.25)
  }
}
function wind(t0, t1, g = 0.09) {
  const dur = t1 - t0
  const l = lpf(500), l2 = lpf(2)
  put(t0, dur, (tt) => l(noise()) * (0.5 + 1.2 * Math.abs(l2(noise() * 30))) * fade(tt, dur, 1.5, 1.5), g, 0, 0.3)
}

// ---------- score ----------
const note = (n) => 440 * Math.pow(2, (n - 69) / 12) // midi -> Hz
const D = { D2: note(38), A2: note(45), D3: note(50), F3: note(53), A3: note(57), D4: note(62), E4: note(64), F4: note(65), Fs4: note(66), G4: note(67), A4: note(69), Bb4: note(70), C5: note(72), D5: note(74), Eb4: note(63), Fs5: note(78) }

// 0 - 22 : historic drone section
wind(0, 12, 0.1)
pad(0.4, 20, [note(38), note(45), note(50), note(57)], 0.09, 4, 3, 0.8)
pad(12, 11, [note(46), note(53), note(58), note(62)], 0.07, 3, 3, 1)
const phrase = [
  [1.2, D.A4, 1.7], [3.1, D.G4, 0.6], [3.8, D.Fs4, 0.5], [4.4, D.Eb4, 0.6], [5.1, D.D4, 1.8],
  [7.2, D.D5, 1.5], [8.9, D.Bb4, 0.6], [9.6, D.A4, 0.5], [10.2, D.G4, 0.7], [11.0, D.Fs4, 0.6], [11.7, D.A4, 1.6],
  [13.5, D.Fs4, 0.7], [14.3, D.G4, 0.7], [15.1, D.A4, 1.4], [16.8, D.Bb4, 0.6], [17.5, D.D5, 1.6], [19.4, D.C5, 0.5], [20.0, D.Bb4, 0.5], [20.6, D.A4, 1.2],
]
for (const [t, f, d] of phrase) ney(t, f, d)
for (let t = 12; t < 19.5; t += 1.5) { daf(t, 0.4, true); daf(t + 0.75, 0.25, false) }
for (const t of [6.5, 12, 17]) whoosh(t)
riser(18.8, 22, 0.28)
for (let k = 0; k < 14; k++) snare(19.6 + k * 0.17 - k * k * 0.004, 0.08 + k * 0.025)
boom(22, 1.0)
// 22 - 35.45 : driving section (120 bpm)
const BEAT = 0.5, T0 = 22, T1 = 35.45
const roots = [note(38), note(34), note(36), note(33)]
const arpN = [[62, 65, 69, 74], [58, 62, 65, 70], [60, 64, 67, 72], [57, 61, 64, 69]]
for (let b = 0; T0 + b * BEAT < T1; b++) {
  const t = T0 + b * BEAT, bar = Math.floor(b / 4) % 4
  kick(t, b < 1 ? 1 : 0.85)
  if (b % 4 === 1 || b % 4 === 3) snare(t, 0.42)
  hat(t + BEAT / 2, 0.12)
  hat(t, 0.06)
  if (b % 2 === 1) hat(t + BEAT * 0.75, 0.05, true)
  bass(t, roots[bar], 0.2, 0.28)
  bass(t + BEAT / 2, roots[bar] * (b % 4 === 3 ? 1.5 : 1), 0.18, 0.22)
  for (let s = 0; s < 4; s++) pluck(t + s * (BEAT / 4), note(arpN[bar][(b + s) % 4]), 0.065, (s - 1.5) * 0.25, 0.4, 7)
}
pad(T0, T1 - T0 + 0.1, [note(50), note(57), note(62), note(65)], 0.06, 0.5, 0.4, 1.2)
for (const t of [22, 24.4, 26.6, 29.2]) whoosh(t, 0.5, 0.1)
// engines
engine(22, 24.4, (t) => lerp(2600, 6100, sm((t - 22) / 2.4)), 0.15, 9, 0.35, 0.1)
engine(24.4, 26.6, (t) => lerp(3200, 5200, (t - 24.4) / 2.2), 0.11, 4, 0.3, 0)
engine(26.6, 29.2, (t) => lerp(5200, 7000, (t - 26.6) / 2.6), 0.035, 1, 0.05, -0.1) // electric: a thin hum
engine(29.2, 33.7, (t) => lerp(3000, 4300, (t - 29.2) / 4.5), 0.12, 7, 0.4, 0)
engine(33.7, 35.5, (t) => lerp(4300, 6600, (t - 33.7) / 1.8), 0.15, 9, 0.35, 0)
rain(29.2, 38, 0.07)
// tyres through a puddle
{ const f = lpf(5200), h = hpf(500); put(32.35, 1.1, (tt) => h(f(noise())) * Math.min(1, tt / 0.03) * Math.exp(-tt * 3.4), 0.34, -0.15, 0.25) }
// 34.9 - 35.5 : skid then impact
skid(34.8, 35.5, 0.13)
boom(35.5, 1.4, 2.2)
clang(35.5, 0.22)
clang(35.58, 0.12)
glass(35.5, 0.3)
daf(36.1, 0.35); daf(36.45, 0.25)
for (const t of [35.9, 36.3, 36.9]) { let ph = 0; put(t, 0.3, (tt) => { ph += (TAU * 120) / SR; return Math.sin(ph) * Math.exp(-tt * 20) }, 0.18) }
// aftermath + shop
pad(35.6, 7.5, [note(38), note(45), note(53), note(57)], 0.1, 0.8, 2.4, 0.9)
const shopArp = [62, 69, 65, 69, 64, 69, 65, 69]
for (let i = 0; i < 14; i++) pluck(38.7 + i * 0.3, note(shopArp[i % 8]), 0.08, ((i % 3) - 1) * 0.3, 0.5, 4.5)
bell(38.85)
murmur(38.7, 43.2)
for (let i = 0; i < 6; i++) step(39.6 + i * 0.56)
bell(41.4, 0.07)
// 42.9 - 46.9 : animated map interlude (pins pop, counters tick)
const X = 4
pad(42.9, 4.4, [note(38), note(45), note(50), note(57)], 0.09, 0.6, 1.2, 1)
riser(42.9, 46.9, 0.2)
for (let k = 0; k < 11; k++) pluck(43.4 + k * 0.2, note([62, 65, 69, 72, 74, 69, 65, 72, 74, 77, 81][k]), 0.07, ((k % 3) - 1) * 0.35, 0.5, 5)
for (let k = 0; k < 16; k++) hat(44.1 + k * 0.17, 0.09)
// 46.9 - 57.1 : district montage (waterfall, castle, lake, mine)
pad(42.9 + X, 10.4, [note(43), note(50), note(55), note(59)], 0.1, 1.2, 2.2, 1.1)
for (const t of [42.9, 45.9, 48.5, 51.1]) whoosh(t + X, 0.7, 0.14)
rain(43.0 + X, 46.0 + X, 0.09)
for (const [t, f, d] of [[43.3, D.D5, 1.2], [44.7, D.Bb4, 0.6], [45.4, D.A4, 1.0], [46.6, D.F4, 0.7], [47.4, D.A4, 0.7], [48.3, D.D5, 1.0], [49.5, D.C5, 0.6], [50.2, D.Bb4, 0.6], [51.0, D.A4, 1.4]]) ney(t + X, f, d, 0.2, 0.05)
for (let t = 43; t < 52.5; t += 0.75) { daf(t + X, 0.35, true); daf(t + X + 0.375, 0.2, false) }
riser(50.6 + X, 53.1 + X, 0.26)
// 57.1 - 65.1 : title
whoosh(53.1 + X, 0.9, 0.2)
boom(54.3 + X, 1.2, 3.4)
taiko(54.3 + X, 1)
for (const t of [54.8, 55.3, 55.6]) taiko(t + X, 0.55)
{
  const dm = [note(38), note(45), note(50), note(53), note(57)]
  const bb = [note(34), note(46), note(50), note(53), note(58)]
  const dM = [note(38), note(45), note(50), note(54), note(57), note(62)]
  pad(53.1 + X, 3.2, dm, 0.13, 1.6, 2.5)
  pad(56.0 + X, 3.0, bb, 0.14, 0.5, 2.5)
  pad(58.6 + X, 5.5, dM, 0.15, 0.8, 3.2, 1.3)
  ney(54.3 + X, D.A4, 2.0, 0.18, 0); ney(56.3 + X, D.D5, 1.8, 0.2, 0); ney(58.4 + X, D.Fs5, 3.0, 0.2, 0)
  for (let k = 0; k < 8; k++) pluck(54.3 + X + k * 0.5, note([62, 69, 65, 74, 62, 69, 65, 77][k]), 0.06, (k % 2 ? 0.3 : -0.3), 0.6, 3)
}
// transition whooshes at every cut
{
  let t = 0
  for (const d of [6.5, 2.6, 2.9, 2.5, 2.5, 2.5, 2.5, 2.4, 2.2, 2.6, 2.2, 2.3, 5, 2.1, 2.1, 22, 3, 2.6, 2.6, 2]) { t += d; whoosh(t, 0.45, 0.09) }
}
// finale chips pop
for (const k of [0, 1, 2]) pluck(53.1 + X + 5.6 + k * 0.3, note([74, 77, 81][k]), 0.09, (k - 1) * 0.4, 0.5, 4)

// 42.9 - 60.9 : new features (market square, club store, mall, match day, drive together)
raw = true
{
  const S0 = 42.9, bar = 2.0
  // halay-like groove for square, store and mall
  for (let t = S0; t < S0 + 10.9; t += 0.5) {
    const b = Math.round((t - S0) / 0.5)
    daf(t, b % 4 === 0 ? 0.6 : 0.38, b % 4 !== 2)
    daf(t + 0.25, 0.2, false)
    if (b % 2 === 0) kick(t, 0.6)
    hat(t + 0.25, 0.07)
    bass(t, note([38, 38, 41, 36][Math.floor((t - S0) / bar) % 4]), 0.22, 0.2)
  }
  pad(S0, 10.6, [note(50), note(57), note(62), note(65)], 0.07, 0.6, 0.8, 1.2)
  for (const [t, f, d] of [[0.3, D.D5, 0.5], [0.8, D.C5, 0.3], [1.1, D.Bb4, 0.3], [1.5, D.A4, 0.9], [2.6, D.Bb4, 0.35], [3, D.C5, 0.8], [4.3, D.D5, 0.5], [4.8, D.Fs5, 0.9], [6, D.D5, 0.7], [7.6, D.C5, 0.4], [8.1, D.Bb4, 0.4], [8.6, D.A4, 1.6]]) ney(S0 + t, f, d, 0.2, 0.05)
  murmur(S0, S0 + 10.9, 0.05)
  bell(S0 + 7.6, 0.1)
  // match day: referee's whistle, drums of the home stand and a full stadium that roars at the goal
  const B = S0 + 11
  crowd(B - 0.15, 4.3)
  { let ph = 0; put(B + 0.05, 0.6, (tt) => { ph += (TAU * (2850 + 160 * Math.sin(tt * 190))) / SR; return Math.sin(ph) * fade(tt, 0.6, 0.02, 0.12) }, 0.07, 0.1, 0.3) }
  for (let t = 0; t < 4; t += 1) { taiko(B + t, 0.6); taiko(B + t + 0.5, 0.45); taiko(B + t + 0.75, 0.45) }
  pad(B, 3.8, [note(50), note(57), note(62), note(66)], 0.09, 0.3, 0.6, 1.3)
  for (const [t, f, d] of [[0.2, D.D5, 0.4], [0.7, D.D5, 0.25], [1.0, D.Fs5, 0.8], [2.0, D.D5, 0.4], [2.5, D.C5, 0.3], [2.9, D.D5, 0.9]]) ney(B + t, f, d, 0.18, 0)
  // chase
  const C = S0 + 15
  riser(C - 1.2, C, 0.22)
  boom(C, 1)
  for (let t = 0; t < 3; t += 0.25) { kick(C + t, t % 0.5 ? 0.35 : 0.8); if (t % 1 === 0.5) snare(C + t, 0.4); bass(C + t, note(t < 1.5 ? 38 : 36), 0.16, 0.26); step(C + t + 0.12, 0.2) }
  for (const c of [2.3, 4.9, 7.8, 11, 12.6, 15, 18]) whoosh(S0 + c, 0.5, 0.11)
}
raw = false

// ---------- reverb (stereo, comb+allpass) ----------
function reverb(src, delays, fb) {
  const outBuf = new Float32Array(N)
  const combs = delays.map((d) => ({ buf: new Float32Array(d), i: 0, lp: 0 }))
  for (let n = 0; n < N; n++) {
    let acc = 0
    for (const c of combs) {
      const y = c.buf[c.i]
      c.lp += 0.35 * (y - c.lp)
      c.buf[c.i] = src[n] + c.lp * fb
      c.i = (c.i + 1) % c.buf.length
      acc += y
    }
    outBuf[n] = acc * 0.25
  }
  return outBuf
}
const k = SR / 44100
const revL = reverb(send, [1687, 1601, 2053, 2251].map((d) => Math.round(d * k)), 0.86)
const revR = reverb(send, [1759, 1637, 2111, 2311].map((d) => Math.round(d * k)), 0.86)

// ---------- master ----------
const L = new Float32Array(N), R = new Float32Array(N)
let peak = 0
for (let n = 0; n < N; n++) {
  const t = n / SR
  const env = Math.min(1, t / 0.4) * (t > TOTAL - 1.8 ? Math.max(0, (TOTAL - t) / 1.8) : 1)
  L[n] = Math.tanh((dryL[n] + revL[n] * 0.9) * 1.1) * env
  R[n] = Math.tanh((dryR[n] + revR[n] * 0.9) * 1.1) * env
  peak = Math.max(peak, Math.abs(L[n]), Math.abs(R[n]))
}
const gain = 0.89 / peak
const pcm = Buffer.alloc(N * 4)
for (let n = 0; n < N; n++) {
  pcm.writeInt16LE(clamp(Math.round(L[n] * gain * 32767), -32768, 32767), n * 4)
  pcm.writeInt16LE(clamp(Math.round(R[n] * gain * 32767), -32768, 32767), n * 4 + 2)
}
const hdr = Buffer.alloc(44)
hdr.write('RIFF', 0); hdr.writeUInt32LE(36 + pcm.length, 4); hdr.write('WAVEfmt ', 8)
hdr.writeUInt32LE(16, 16); hdr.writeUInt16LE(1, 20); hdr.writeUInt16LE(2, 22); hdr.writeUInt32LE(SR, 24)
hdr.writeUInt32LE(SR * 4, 28); hdr.writeUInt16LE(4, 32); hdr.writeUInt16LE(16, 34); hdr.write('data', 36); hdr.writeUInt32LE(pcm.length, 40)
fs.writeFileSync(process.argv[2] || 'trailer.wav', Buffer.concat([hdr, pcm]))
console.log('wrote', process.argv[2], (N / SR).toFixed(1) + 's', 'peak', peak.toFixed(2))
