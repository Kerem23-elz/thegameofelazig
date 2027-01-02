import type { Marks, PointName } from './face'
import type { Look } from './humans'

/** Where the marks lie on the modelled head, in metres from the middle of the eyes (y downwards). */
export const HEAD_MARKS: Marks = {
  sac: [0, -0.08], kasL: [-0.034, -0.0215], kasR: [0.034, -0.0215], gozL: [-0.0315, 0], gozR: [0.0315, 0], yanakL: [-0.071, 0.016], yanakR: [0.071, 0.016],
  burunL: [-0.018, 0.038], burunR: [0.018, 0.038], burun: [0, 0.0435], agizL: [-0.025, 0.0655], agizR: [0.025, 0.0655], ceneL: [-0.064, 0.0755], ceneR: [0.064, 0.0755], cene: [0, 0.1055],
}
export interface Scan {
  marks: Marks
  /** 0..1: how clearly the eyes, brows and mouth stood out */
  sure: number
}
interface Picture {
  w: number
  h: number
  d: Uint8ClampedArray
  lum: Float32Array
}
const picture = (img: ImageData): Picture => {
  const n = img.width * img.height,
    lum = new Float32Array(n),
    d = img.data
  for (let i = 0; i < n; i++) lum[i] = (d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11) / 255
  return { w: img.width, h: img.height, d, lum }
}
function sums(a: Float32Array, w: number, h: number) {
  const s = new Float64Array((w + 1) * (h + 1))
  for (let y = 0; y < h; y++) {
    let r = 0
    for (let x = 0; x < w; x++) {
      r += a[y * w + x]
      s[(y + 1) * (w + 1) + x + 1] = s[y * (w + 1) + x + 1] + r
    }
  }
  /** mean of a box round a middle */
  return (cx: number, cy: number, hw: number, hh: number) => {
    const c = (v: number, m: number) => Math.max(0, Math.min(m, Math.round(v)))
    const x0 = c(cx - hw, w - 1),
      x1 = Math.max(x0 + 1, c(cx + hw, w)),
      y0 = c(cy - hh, h - 1),
      y1 = Math.max(y0 + 1, c(cy + hh, h)),
      W = w + 1
    return (s[y1 * W + x1] - s[y0 * W + x1] - s[y1 * W + x0] + s[y0 * W + x0]) / ((x1 - x0) * (y1 - y0))
  }
}
const median = (a: number[]) => a.sort((x, y) => x - y)[a.length >> 1] ?? 0

/** Finds the marks of a face that roughly fills the oval of the camera window. Everything happens in this function, on this device. */
export function findMarks(img: ImageData): Scan {
  const p = picture(img),
    { w, h, d, lum } = p
  const L = sums(lum, w, h)
  const red = new Float32Array(w * h)
  for (let i = 0; i < red.length; i++) red[i] = (d[i * 4] - d[i * 4 + 1]) / (d[i * 4] + d[i * 4 + 1] + 20)
  const R = sums(red, w, h)
  // ---- the whole arrangement first: two dark eyes under two dark brows, bright cheeks, a red dark mouth ----
  const at = (k: number, cx: number, cy: number, ca: number, sa: number, x: number, y: number): [number, number] => [cx + k * (x * ca - y * sa), cy + k * (x * sa + y * ca)]
  const score = (k: number, cx: number, cy: number, a: number) => {
    const ca = Math.cos(a),
      sa = Math.sin(a)
    const m = (x: number, y: number, hw: number, hh: number) => {
      const q = at(k, cx, cy, ca, sa, x, y)
      return L(q[0], q[1], hw * k, hh * k)
    }
    let s = 0
    for (const g of [-1, 1]) {
      const under = m(g * 0.034, 0.022, 0.011, 0.005),
        lid = m(g * 0.033, -0.0125, 0.011, 0.002)
      s += Math.min(0.35, under - m(g * 0.0315, 0, 0.0115, 0.005)) * 1.2 + Math.min(0.3, lid - m(g * 0.034, -0.0215, 0.014, 0.003)) * 1.1
      // white, iris, white: only an eye looks like that
      s += Math.max(-0.1, Math.min(0.35, Math.min(m(g * 0.0225, 0.0005, 0.0018, 0.0022), m(g * 0.0405, 0.0005, 0.0018, 0.0022)) - m(g * 0.0315, 0.0005, 0.003, 0.0032))) * 2.2
    }
    const q = at(k, cx, cy, ca, sa, 0, 0.0655),
      up = at(k, cx, cy, ca, sa, 0, 0.0525)
    s += Math.max(0, Math.min(0.25, m(0, 0.053, 0.014, 0.002) - m(0, 0.0655, 0.019, 0.003))) * 0.8 + Math.max(0, Math.min(0.12, R(q[0], q[1], 0.018 * k, 0.005 * k) - R(up[0], up[1], 0.014 * k, 0.002 * k))) * 1.6
    // both halves alike
    s -= Math.abs(m(-0.0315, 0, 0.0115, 0.005) - m(0.0315, 0, 0.0115, 0.005)) * 0.4
    return s
  }
  const k0 = (h * 0.7) / 0.1855
  let best = { s: -9, k: k0, x: w / 2, y: h * 0.52 - k0 * 0.0127, a: 0 }
  const look = (ks: number[], dx: number, dy: number, n: number, as: number[]) => {
    const b = best
    for (const f of ks)
      for (const da of as)
        for (let i = -n; i <= n; i++)
          for (let j = -n; j <= n; j++) {
            const k = b.k * f,
              x = b.x + (i / n) * dx,
              y = b.y + (j / n) * dy,
              far = Math.hypot(x - w / 2, y - (h * 0.52 - k0 * 0.0127)) / h
            const s = score(k, x, y, b.a + da) - far * 1.1 - Math.abs(Math.log(k / k0)) * 0.3 - Math.abs(b.a + da) * 0.25
            if (s > best.s) best = { s, k, x, y, a: b.a + da }
          }
  }
  look([0.78, 0.86, 0.93, 1, 1.07, 1.15], w * 0.09, h * 0.11, 9, [-0.14, -0.07, 0, 0.07, 0.14])
  look([0.95, 0.975, 1, 1.025, 1.05], w * 0.012, h * 0.015, 4, [-0.04, -0.02, 0, 0.02, 0.04])
  const { k, x: cx, y: cy, a } = best,
    ca = Math.cos(a),
    sa = Math.sin(a)
  const px = (x: number, y: number) => at(k, cx, cy, ca, sa, x, y)
  const lm = (x: number, y: number, hw: number, hh: number) => {
    const q = px(x, y)
    return L(q[0], q[1], hw * k, hh * k)
  }
  const M = Object.fromEntries(Object.entries(HEAD_MARKS).map(([n, q]) => [n, [...q]])) as Marks
  const low = (from: number, to: number, f: (v: number) => number) => {
    let b = from,
      v = Infinity
    for (let t = from; t <= to; t += 0.0005) {
      const q = f(t)
      if (q < v) {
        v = q
        b = t
      }
    }
    return b
  }
  // ---- then each feature by itself ----
  for (const g of [-1, 1]) {
    const e = (g < 0 ? 'gozL' : 'gozR') as PointName,
      br = (g < 0 ? 'kasL' : 'kasR') as PointName
    // the dark of the iris, weighed
    let sx = 0,
      sy = 0,
      sw = 0
    const ref = lm(g * 0.034, 0.02, 0.01, 0.004)
    for (let x = 0.021; x <= 0.043; x += 0.001)
      for (let y = -0.007; y <= 0.007; y += 0.001) {
        const q = Math.max(0, ref - 0.16 - lm(g * x, y, 0.001, 0.001)) ** 2
        sx += x * q
        sy += y * q
        sw += q
      }
    if (sw > 0) M[e] = [(g * (0.0315 + sx / sw)) / 2 + (g * (sx / sw - 0.0315)) * 0.25, sy / sw]
    const ex = Math.abs(M[e][0])
    M[br] = [g * (ex + 0.0025), low(-0.031, -0.0145, (y) => lm(g * (ex + 0.0025), y, 0.011, 0.0012))]
  }
  // the line between the lips: a thin dark stroke with red on both sides
  const my = low(0.053, 0.074, (y) => lm(0, y, 0.013, 0.0007) * 1.6 - 0.8 * (lm(0, y - 0.0032, 0.013, 0.0009) + lm(0, y + 0.0032, 0.013, 0.0009)) - 0.1 * R(...px(0, y), 0.014 * k, 0.005 * k) + 5 * Math.abs(y - 0.0625))
  const ny = low(0.034, Math.min(0.053, my - 0.011), (y) => lm(-0.0085, y, 0.003, 0.001) + lm(0.0085, y, 0.003, 0.001))
  M.burun = [0, ny + 0.0008]
  const edge = (from: number, to: number, f: (v: number) => number) => {
    // the steepest step outwards
    let b = (from + to) / 2,
      v = 0
    for (let t = from; t <= to; t += 0.0005) {
      const q = f(t)
      if (q > v) {
        v = q
        b = t
      }
    }
    return b
  }
  const skin = [0, 1, 2].map((c) => {
    const s: number[] = []
    for (const g of [-1, 1])
      for (let x = 0.03; x < 0.048; x += 0.002)
        for (let y = 0.022; y < 0.04; y += 0.002) {
          const q = px(g * x, y)
          s.push(d[(Math.round(q[1]) * w + Math.round(q[0])) * 4 + c] ?? 0)
        }
    return median(s)
  })
  // how unlike skin a spot is: mostly its colour, less its shade
  const sum = skin[0] + skin[1] + skin[2] + 30
  const odd = (x: number, y: number) => {
    const q = px(x, y)
    let r = 0,
      g = 0,
      b = 0,
      n = 0
    for (let i = -1; i <= 1; i++)
      for (let j = -1; j <= 1; j++) {
        const X = Math.round(q[0]) + i,
          Y = Math.round(q[1]) + j
        if (X < 0 || Y < 0 || X >= w || Y >= h) continue
        const o = (Y * w + X) * 4
        r += d[o]
        g += d[o + 1]
        b += d[o + 2]
        n++
      }
    if (!n) return 1
    const t = (r + g + b) / n + 30
    return (Math.abs((r / n + 10) / t - (skin[0] + 10) / sum) + Math.abs((b / n + 10) / t - (skin[2] + 10) / sum)) * 2.2 + Math.abs(Math.log(t / sum)) * 0.35
  }
  const wall = (y: number, from: number, to: number, g: number) => {
    // where skin ends: the best cut between alike and unlike
    let b = (from + to) / 2,
      v = -9,
      inn = 0
    const all: number[] = []
    for (let t = from; t <= to; t += 0.001) all.push(Math.min(0.5, odd(g * t, y)))
    const tot = all.reduce((s, q) => s + q, 0)
    for (let i = 1; i < all.length - 1; i++) {
      inn += all[i - 1]
      const q = (tot - inn) / (all.length - i) - inn / i
      const sharp = all[Math.min(all.length - 1, i + 1)] - all[Math.max(0, i - 2)]
      if (q + sharp * 0.8 > v) {
        v = q + sharp * 0.8
        b = from + i * 0.001
      }
    }
    return b
  }
  const rows = (ys: number[], from: number, to: number, g: number) => median(ys.map((y) => wall(y, from, to, g)))
  for (const g of [-1, 1]) {
    M[g < 0 ? 'yanakL' : 'yanakR'] = [g * rows([0.022, 0.026, 0.03, 0.034, 0.038], 0.052, 0.09, g), 0.026]
    M[g < 0 ? 'ceneL' : 'ceneR'] = [g * rows([my + 0.004, my + 0.007, my + 0.01], 0.042, 0.08, g), my + 0.0085]
    M[g < 0 ? 'burunL' : 'burunR'] = [g * edge(0.012, 0.026, (t) => Math.abs(lm(g * (t + 0.0018), ny - 0.006, 0.0008, 0.003) - lm(g * (t - 0.0018), ny - 0.006, 0.0008, 0.003))), ny - 0.006]
    M[g < 0 ? 'agizL' : 'agizR'] = [
      g * edge(0.017, 0.035, (t) => lm(g * (t + 0.003), my, 0.0015, 0.0012) - lm(g * (t - 0.0015), my, 0.0015, 0.0012) + (R(...px(g * (t - 0.002), my), 0.0015 * k, 0.003 * k) - R(...px(g * (t + 0.003), my), 0.0015 * k, 0.003 * k)) * 0.8),
      my,
    ]
  }
  // the shadow under the chin begins where the light falls fastest
  const ch = edge(my + 0.026, my + 0.056, (t) => lm(0, t - 0.0025, 0.012, 0.0018) - lm(0, t + 0.0025, 0.012, 0.0018) + 0.0012 - Math.abs(t - my - 0.04) * 0.5)
  M.cene = [0, ch]
  // up the forehead until the hair begins
  const up: number[] = []
  for (let t = 0.045; t < 0.112; t += 0.001) up.push(Math.min(0.6, (odd(-0.012, -t) + odd(0, -t) + odd(0.012, -t)) / 3))
  let cut = 0,
    gain = 0.1,
    sum0 = 0
  const all0 = up.reduce((s, q) => s + q, 0)
  for (let i = 1; i < up.length - 2; i++) {
    sum0 += up[i - 1]
    const q = (all0 - sum0) / (up.length - i) - sum0 / i + (up[Math.min(up.length - 1, i + 2)] - up[i - 1]) * 0.5
    if (q > gain) {
      gain = q
      cut = i
    }
  }
  M.sac = [0, cut ? -(0.045 + cut * 0.001) : -0.08]
  const marks = Object.fromEntries(Object.entries(M).map(([n, q]) => [n, px(q[0], q[1])])) as Marks
  return { marks, sure: Math.max(0, Math.min(1, (best.s - 0.1) / 0.5)) }
}

const hex = (c: number[]) => '#' + c.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('')
/** colours and beard, read at the marks */
export function readColours(img: ImageData, m: Marks): Partial<Look> {
  const { w, h, d, lum } = picture(img)
  const spot = (cx: number, cy: number, r: number, lo = 0.25, hi = 0.8) => {
    const px: number[][] = []
    for (let y = Math.floor(cy - r); y <= cy + r; y++)
      for (let x = Math.floor(cx - r); x <= cx + r; x++) {
        if (x < 0 || y < 0 || x >= w || y >= h || (x - cx) ** 2 + (y - cy) ** 2 > r * r) continue
        const o = (y * w + x) * 4
        px.push([d[o], d[o + 1], d[o + 2], lum[y * w + x]])
      }
    px.sort((a, b) => a[3] - b[3])
    const mid = px.slice(Math.floor(px.length * lo), Math.max(1, Math.ceil(px.length * hi)))
    return [0, 1, 2].map((c) => mid.reduce((s, q) => s + q[c], 0) / Math.max(1, mid.length))
  }
  const e = Math.hypot(m.gozR[0] - m.gozL[0], m.gozR[1] - m.gozL[1])
  const mix = (a: number[], b: number[], t = 0.5) => a.map((v, i) => v + (b[i] - v) * t)
  const light = (c: number[]) => (c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11) / 255
  const cheek = mix(spot(m.gozL[0] - e * 0.02, m.gozL[1] + e * 0.47, e * 0.13), spot(m.gozR[0] + e * 0.02, m.gozR[1] + e * 0.47, e * 0.13))
  const brow = spot((m.gozL[0] + m.gozR[0]) / 2, (m.gozL[1] + m.gozR[1]) / 2 - e * 0.72, e * 0.15)
  const skin = mix(cheek, brow, 0.35)
  const up = [m.sac[0] - m.cene[0], m.sac[1] - m.cene[1]],
    ul = Math.hypot(up[0], up[1]) || 1
  const hair = spot(m.sac[0] + (up[0] / ul) * e * 0.3, m.sac[1] + (up[1] / ul) * e * 0.3, e * 0.13, 0.1, 0.7)
  // the ring of the iris between pupil and white
  const iris = mix(spot(m.gozL[0], m.gozL[1], e * 0.075, 0.25, 0.6), spot(m.gozR[0], m.gozR[1], e * 0.075, 0.25, 0.6))
  // beard: how much darker lip, chin and jaw are than the cheek
  const sat = (c: number[]) => 1 - Math.min(...c) / Math.max(1, ...c)
  // darker than the cheek, or as grey as an old moustache
  const dark = (c: number[]) => Math.max(1 - light(c) / Math.max(0.05, light(cheek)), (sat(cheek) - sat(c)) * 1.3)
  const lip = dark(spot((m.burun[0] + (m.agizL[0] + m.agizR[0]) / 2) / 2, (m.burun[1] * 0.45 + ((m.agizL[1] + m.agizR[1]) / 2) * 0.55), e * 0.06))
  const mid = [(m.agizL[0] + m.agizR[0]) / 2, (m.agizL[1] + m.agizR[1]) / 2]
  const chin = dark(spot(mid[0] + (m.cene[0] - mid[0]) * 0.72, mid[1] + (m.cene[1] - mid[1]) * 0.72, e * 0.1))
  const jaw = (dark(spot(m.ceneL[0] * 0.72 + mid[0] * 0.28, m.ceneL[1] + e * 0.05, e * 0.08)) + dark(spot(m.ceneR[0] * 0.72 + mid[0] * 0.28, m.ceneR[1] + e * 0.05, e * 0.08))) / 2
  const trim = chin > 0.3 && jaw > 0.27 ? 4 : chin > 0.3 && lip > 0.22 ? 3 : lip > 0.3 ? 2 : (lip + chin + jaw) / 3 > 0.19 ? 1 : 0
  // a dark picture would give muddy skin; the webcam's own cast is taken back a little
  const lift = Math.min(1.35, Math.max(1, 0.56 / Math.max(0.2, light(skin))))
  const bald = Math.abs(light(hair) - light(brow)) < 0.06 && Math.hypot(...hair.map((v, i) => v - brow[i])) < 26
  return {
    skin: hex(skin.map((v) => v * lift)),
    ...(bald ? { style: 2 } : { hair: hex(hair.map((v) => v * Math.min(1.15, lift))) }),
    eye: hex(iris.map((v) => Math.min(150, v * 1.45 * lift))),
    trim,
    beard: trim === 4,
  }
}
