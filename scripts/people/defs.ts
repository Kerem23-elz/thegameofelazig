import { RAW as B } from '../../src/game/body'
import { cone, ell, smax, smin, type Sdf, type Tint } from '../../src/game/sculpt'
import { ARM_A, BONE, HIP, SHOULDER, SHOULDER_F } from '../../src/game/skeleton'

/**
 * Whole people in one piece, standing with their arms a little away from the body, for scripts/people/build.mjs.
 * Every mesh comes with the bones that move it.
 */
const S = (a: number, b: number, v: number) => {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
const G = (v: number, w: number) => Math.exp(-((v / w) ** 2))
type W = [number, number][]

// ---- head -------------------------------------------------------------------------------------------------------------
export interface Face {
  fem?: boolean
  jaw: number
  chin: number
  noseL: number
  noseW: number
  hump: number
  brow: number
  cheek: number
  lip: number
  age: number
  neck: number
}
const EYE = [0.0315, 1.6105, 0.0718]
const upLid = (u: number) => 0.0039 * Math.max(0, 1 - (u / 0.0152) ** 2) ** 0.72
const loLid = (u: number) => 0.0037 * Math.max(0, 1 - ((u - 0.0016) / 0.0152) ** 2) ** 1.1
const cranium = (x: number, y: number, z: number) => {
  let d = ell(x, y, z, 0, 1.646, -0.022, 0.0765, 0.082, 0.0965)
  d = smin(d, ell(x, y, z, 0, 1.652, 0.03, 0.0625, 0.056, 0.0505), 0.03)
  return smin(d, ell(x, y, z, 0, 1.6, -0.045, 0.06, 0.055, 0.065), 0.03) // back of the skull
}
export const headOf =
  (P: Face): Sdf =>
  (x0, y, z) => {
    const x = Math.abs(x0)
    const f = !!P.fem
    let d = cranium(x, y, z)
    d = smax(d, -ell(x, y, z, 0.106, 1.634, 0.05, 0.022, 0.034, 0.04), 0.03) // temples
    d = smin(d, ell(x, y, z, 0, 1.583, 0.02, f ? 0.054 : 0.057, 0.07, 0.0665), 0.03)
    // lower jaw: ramus, body, chin
    d = smin(d, cone(x, y, z, [0.0545 * P.jaw, 1.588, -0.006], [0.049 * P.jaw, 1.538, 0.006], 0.0165, f ? 0.0125 : 0.0155), 0.034)
    d = smin(d, cone(x, y, z, [0.049 * P.jaw, 1.538, 0.006], [0.0165, 1.5085, 0.064], f ? 0.0125 : 0.0152, f ? 0.012 : 0.0142), 0.032)
    d = smin(d, ell(x, y, z, 0, 1.509 - 0.003 * (P.chin - 1), 0.0705, (f ? 0.0155 : 0.0205) * P.chin, 0.0135, 0.0135), 0.018)
    d = smin(d, ell(x, y, z, 0, 1.53, 0.03, 0.038, 0.02, 0.043), 0.022)
    // cheekbone, running back to the ear, and the flesh below it
    d = smin(d, ell(x, y, z, 0.0435, 1.588, 0.0535, 0.0175, 0.0135, 0.0185 * P.cheek), 0.026)
    d = smin(d, cone(x, y, z, [0.05, 1.593, 0.044], [0.0665, 1.603, 0.004], 0.0085, 0.007), 0.024)
    d = smin(d, ell(x, y, z, f ? 0.032 : 0.034, f ? 1.567 : 1.563, f ? 0.048 : 0.05, f ? 0.0205 : 0.022, f ? 0.026 : 0.03, 0.0265 * (0.94 + 0.06 * P.cheek)), 0.024)
    d = smin(d, ell(x, y, z, f ? 0.0435 : 0.047, 1.559, 0.02, f ? 0.0085 : 0.0115, f ? 0.028 : 0.034, 0.034), 0.024)
    // brow
    d = smin(d, cone(x, y, z, [0.009, 1.6275, 0.0845], [0.041, 1.6335, 0.069], (f ? 0.0058 : 0.0082) * P.brow, (f ? 0.0062 : 0.0075) * P.brow), 0.017)
    // eye socket
    d = smax(d, -ell(x, y, z, 0.032, 1.6125, 0.0985, 0.0205, 0.0128, 0.0195), 0.014)
    d = smin(d, ell(x, y, z, 0.034, 1.5945, 0.0675, 0.0185, 0.0105, 0.0125), 0.012) // under the eye
    // nose
    const tip = 0.1055 + 0.0035 * (P.noseL - 1) * 10
    d = smin(d, cone(x, y, z, [0, 1.6215, 0.0865], [0, 1.594, tip - 0.0085 + 0.0022 * P.hump], f ? 0.0052 : 0.0064, f ? 0.0062 : 0.0076), 0.0125)
    d = smin(d, cone(x, y, z, [0, 1.598, 0.09], [0, 1.578, 0.093], 0.0105 * P.noseW, 0.0135 * P.noseW), 0.01)
    d = smin(d, ell(x, y, z, 0, 1.5812, tip, 0.0092 * P.noseW, 0.0086, 0.0092), 0.0075)
    d = smin(d, ell(x, y, z, 0.0118 * P.noseW, 1.5768, 0.0962, 0.0058, 0.0064, 0.0092), 0.0042)
    d = smin(d, cone(x, y, z, [0, 1.5735, tip + 0.0015], [0, 1.5705, 0.0935], 0.0034, 0.004), 0.004)
    d = smax(d, -ell(x, y, z, 0.0066 * P.noseW, 1.5688, 0.0985, 0.0031, 0.0037, 0.0056), 0.0018)
    // mouth: the muzzle over the teeth, then the lips
    d = smin(d, ell(x, y, z, 0, 1.5545, 0.0715, 0.0305, 0.0215, 0.0205), 0.018)
    const L = P.lip
    const ym = 1.5468 - 0.0009 * G(x, 0.006) + 0.0009 * G(x - 0.011, 0.006)
    let up = cone(x, y, z, [0.0045, 1.5512, 0.0922], [0.0225, 1.548, 0.0835], 0.0043 * L, 0.0017)
    up = smin(up, ell(x, y, z, 0, 1.5497, 0.0935, 0.0048, 0.0036 * L, 0.0035), 0.003)
    let lo = cone(x, y, z, [0.003, 1.5418, 0.0908], [0.0195, 1.5458, 0.0828], 0.0052 * L, 0.0017)
    d = smin(d, up, 0.0036)
    d = smin(d, lo, 0.0036)
    d = smax(d, -Math.max(Math.abs(y - ym) - 0.0007, x - 0.0242, 0.079 - z), 0.0014)
    d = smax(d, -ell(x, y, z, 0.0262, 1.5466, 0.0845, 0.0024, 0.0026, 0.0045), 0.004)
    if (z > 0.05) {
      d += 0.0012 * G(x, 0.0027) * S(1.5545, 1.558, y) * S(1.5705, 1.566, y) // philtrum
      d += 0.0024 * G(y - 1.5285, 0.0055) * G(x, 0.019) // under the lower lip
      // fold from the wing of the nose past the corner of the mouth
      const t = Math.max(0, Math.min(1, ((x - 0.0165) * 0.0155 + (y - 1.579) * -0.034) / (0.0155 ** 2 + 0.034 ** 2)))
      d += (0.0007 + 0.0014 * P.age) * G(Math.hypot(x - 0.0165 - 0.0155 * t, y - 1.579 + 0.034 * t), 0.0026) * (1 - 0.6 * t)
      d += P.age * 0.0007 * (Math.sin(y * 780 + Math.cos(x * 60) * 1.4) * S(1.648, 1.656, y) * S(1.69, 1.675, y) * S(0.05, 0.03, x))
      d += P.age * 0.0008 * G(x - 0.0065, 0.0016) * S(1.618, 1.623, y) * S(1.638, 1.63, y)
      d += P.age * 0.0006 * Math.max(0, Math.sin(Math.atan2(y - 1.61, x - 0.034) * 11)) * S(0.047, 0.05, x) * S(0.06, 0.054, x)
    }
    // lids over the eyeball, slit open
    const u = x - EYE[0],
      v = y - EYE[1] - u * 0.055
    let lid = Math.hypot(x - EYE[0], y - EYE[1], z - EYE[2]) - 0.0141
    lid = Math.max(lid, EYE[2] - 0.002 - z)
    d = smin(d, lid, 0.0052)
    if (z > 0.06 && Math.abs(u) < 0.03) {
      const hu = upLid(u),
        hl = loLid(u)
      d = smax(d, -Math.max(v - hu, -v - hl, Math.abs(u) - 0.0151, EYE[2] + 0.002 - z), 0.0011)
      d += 0.0013 * G(v - hu - 0.0036, 0.0011) * S(0.021, 0.014, Math.abs(u)) // crease of the upper lid
      d += (0.0005 + 0.0009 * P.age) * G(v + hl + 0.0062 - u * 0.05, 0.0016) * S(0.02, 0.011, Math.abs(u))
      d -= (0.0003 + 0.001 * P.age) * G(v + hl + 0.0036, 0.0022) * S(0.018, 0.01, Math.abs(u))
    }
    // ear: rim, inner fold, bowl, lobe
    if (x > 0.055 && Math.abs(y - 1.6) < 0.05 && Math.abs(z + 0.012) < 0.04) {
      const ex = x - 0.0812 + (z + 0.012) * 0.34 // stands off towards the back
      const zz = z + 0.0125 + (y - 1.6) * 0.18
      const e = Math.hypot((y - 1.6005) / (y > 1.6 ? 0.0272 : 0.0315), zz / 0.0162)
      let ear = Math.max(Math.abs(ex) - 0.0017, (e - 0.97) * 0.018)
      ear = smin(ear, Math.hypot((e - 0.9) * 0.0195, ex - 0.0032) - 0.0029, 0.0018)
      if (zz < 0.008) ear = smin(ear, Math.hypot((Math.hypot((y - 1.598) / 0.0225, (zz - 0.001) / 0.0118) - 0.95) * 0.012, ex - 0.0024) - 0.0023, 0.0018)
      ear = smin(ear, ell(x, y, z, 0.0772, 1.5975, 0.0035, 0.0042, 0.0062, 0.0036), 0.004)
      ear = smin(ear, ell(ex, y, z, 0.0005, 1.5705, -0.0045, 0.0034, 0.0082, 0.0072), 0.004)
      ear = smin(ear, ell(x, y, z, 0.0725, 1.597, -0.012, 0.0085, 0.021, 0.0105), 0.004)
      ear = smax(ear, -ell(ex, y, z, 0.0042, 1.5955, -0.0075, 0.0078, 0.0095, 0.0072), 0.002)
      d = smin(d, ear, 0.0045)
    }
    // neck: windpipe, the muscle from behind the ear to the breastbone, trapezius
    const n = P.neck
    let neck = cone(x, y, z, [0, 1.555, -0.024], [0, 1.4, -0.03], (f ? 0.0435 : 0.0505) * n, (f ? 0.047 : 0.0565) * n)
    neck = smin(neck, cone(x, y, z, [0.0515 * n, 1.566, -0.022], [0.013, 1.43, 0.0205], f ? 0.0082 : 0.0102, f ? 0.0068 : 0.0082), 0.013)
    if (!f) neck = smin(neck, ell(x, y, z, 0, 1.4775, 0.0245 * n, 0.0082, 0.0105, 0.0078), 0.011)
    neck = smin(neck, cone(x, y, z, [0.018, 1.53, -0.055], [0.085, 1.415, -0.046], f ? 0.017 : 0.023, 0.02), 0.03)
    neck = smin(neck, ell(x, y, z, 0, 1.408, -0.018, 0.105, 0.03, 0.058), 0.025)
    d = smin(d, neck, 0.024)
    return smax(d, 1.39 - y, 0.004)
  }
export const FACES: Record<string, Face> = {
  headA: { jaw: 0.96, chin: 0.97, noseL: 0.95, noseW: 0.94, hump: 0.4, brow: 0.96, cheek: 1, lip: 1.08, age: 0.08, neck: 1 },
  headB: { jaw: 1.07, chin: 1.14, noseL: 1.13, noseW: 1.12, hump: 1.3, brow: 1.16, cheek: 0.94, lip: 0.9, age: 0.55, neck: 1.06 },
  headC: { jaw: 0.95, chin: 0.9, noseL: 1.07, noseW: 1.02, hump: 0.9, brow: 0.95, cheek: 1.08, lip: 1.02, age: 1, neck: 0.94 },
  headF: { fem: true, jaw: 0.76, chin: 0.78, noseL: 0.78, noseW: 0.76, hump: 0, brow: 0.62, cheek: 1.14, lip: 1.34, age: 0, neck: 0.92 },
  headG: { fem: true, jaw: 0.83, chin: 0.86, noseL: 0.9, noseW: 0.87, hump: 0.35, brow: 0.74, cheek: 1.06, lip: 1.16, age: 0.5, neck: 0.99 },
}
const headW: (x: number, y: number, z: number) => W = (x0, y, z) => {
  const x = Math.abs(x0)
  const nk = S(1.545, 1.475, y + Math.max(0, z) * 0.35),
    ch = S(1.46, 1.415, y)
  const w: W = [[BONE.head, 1 - nk], [BONE.neck, nk * (1 - ch)], [BONE.chest, nk * ch]]
  // upper lid turns shut; chin and lower lip drop with the jaw
  const u = x - EYE[0],
    v = y - EYE[1] - u * 0.055
  if (z > 0.078 && Math.abs(u) < 0.0175) {
    const k = S(-0.0005, 0.0004, v) * S(0.0036, 0.0008, v - upLid(u)) * S(0.0175, 0.0135, Math.abs(u))
    if (k > 0) return [[BONE.head, 1 - k], [BONE.lids, k]]
  }
  const below = z > 0.0785 && x < 0.0235 ? (y < 1.5468 ? 1 : 0) : S(1.553, 1.538, y)
  const j = below * S(0.012, 0.05, z) * S(1.488, 1.502, y)
  if (j > 0) return [[BONE.head, (1 - j) * (1 - nk)], [BONE.jaw, j], [BONE.neck, nk * (1 - j)]]
  return w
}

// ---- hair -------------------------------------------------------------------------------------------------------------
/** where hair grows: 1 on the scalp, 0 on the face, falling off in a ragged line */
const scalp = (x: number, y: number, z: number, fem: boolean) => {
  const ang = Math.abs(Math.atan2(x, z))
  const front = (fem ? 1.671 : 1.6735) + 0.004 * Math.cos(x * 90) - (fem ? 6 : 3) * x * x
  // forehead, a corner at the temple, the sideburn in front of the ear, round the ear, down to the nape
  const burn = fem ? 1.622 : 1.588
  const line = ang < 0.5 ? front : ang < 0.95 ? front + 0.006 * Math.sin(((ang - 0.5) / 0.45) * 1.57) : ang < 1.24 ? front + 0.006 + (burn - front - 0.006) * S(0.95, 1.22, ang) : ang < 1.42 ? burn : ang < 1.75 ? burn + (1.633 - burn) * S(1.42, 1.55, ang) : 1.633 + (1.535 - 1.633) * S(1.75, 2.25, ang)
  return S(line - 0.004, line + 0.005, y)
}
/** 0 at the hairline .. 1 a finger's breadth behind it */
const rise = (x: number, y: number, z: number, fem: boolean) => {
  let k = 0
  for (const s of [0.007, 0.018, 0.032]) k += scalp(x, y - s, z + (z > 0 ? s * 0.6 : 0), fem) * scalp(x, y - s * 0.4, z + s, fem)
  return 0.12 + 0.88 * (k / 3)
}
const swirl = (x: number, y: number, z: number) => Math.sin(x * 160 + z * 60 + Math.sin(z * 70) * 1.3) * 0.5 + Math.sin(x * 74 - z * 95 + y * 60) * 0.5
/** thickness of the hair over the skull, metres */
const clump = (x: number, y: number, z: number, f: number) => {
  // locks: ridges that run from the crown outwards
  const a = Math.atan2(x - 0.004, z + 0.035),
    r = Math.hypot(x - 0.004, z + 0.035)
  const q = a * f + Math.sin(r * 90 + a * 3) * 0.8 + Math.sin(y * 70 + a * 5) * 0.6
  return (1 - Math.abs(Math.sin(q))) * Math.min(1, r / 0.03)
}
const STYLE: Record<string, [boolean, (x: number, y: number, z: number) => number]> = {
  // short sides, longer on top, brushed up at the front
  hairA: [false, (x, y, z) => 0.0026 + 0.0135 * S(1.655, 1.7, y) * (0.8 + 0.35 * S(-0.03, 0.05, z)) + (0.0035 * swirl(x, y, z) + 0.0052 * clump(x, y, z, 9)) * S(1.66, 1.695, y)],
  // side parting, fuller, over the ears a little
  hairB: [false, (x, y, z) => 0.0055 + 0.0125 * S(1.645, 1.69, y) * (0.85 + 0.35 * Math.tanh((x + 0.028) * 60)) - 0.011 * G(x + 0.03, 0.0035) * S(1.68, 1.7, y) * S(-0.05, 0, z) + 0.0045 * clump(x, y, z, 7) * S(1.62, 1.68, y) + 0.0025 * swirl(x * 0.7, y, z)],
  // cropped
  hairC: [false, (x, y, z) => 0.0022 + 0.0034 * S(1.65, 1.7, y) + 0.0008 * swirl(x, y, z)],
}
export const hairOf =
  (n: string): Sdf =>
  (x0, y, z) => {
    const [fem, h] = STYLE[n]
    const x = Math.abs(x0)
    // the hair grows out of the skin: it starts flat at the hairline
    const k = scalp(x, y, z, fem)
    let d = cranium(x, y, z) - h(x0, y, z) * rise(x, y, z, fem) - 0.0012
    d = Math.max(d, (0.35 - k) * 0.02)
    return Math.max(d, -(cranium(x, y, z) + 0.012))
  }
const strand = (x: number, y: number, z: number) => Math.sin(Math.atan2(x, z + 0.02) * 52 + Math.sin(y * 34) * 2.2) * 0.0013 + Math.sin(Math.atan2(x, z) * 21 + y * 31 + Math.sin(y * 13) * 2) * 0.0026
const hairL: Sdf = (x0, y, z) => {
  const x = Math.abs(x0)
  const c = cranium(x, y, z)
  let d = c - 0.0135 * rise(x, y, z, true) - 0.001 + 0.0095 * G(x0, 0.0032) * S(1.69, 1.71, y) * S(-0.06, -0.02, z)
  d = smax(d, (0.5 - scalp(x, y, z, true)) * 0.03, 0.002)
  const w = Math.sin(y * 40 + z * 20) * 0.006
  let l = cone(x, y, z, [0.03, 1.62, -0.07], [0.05 + w, 1.335, -0.108], 0.054, 0.032)
  l = smin(l, cone(x, y, z, [0.0745, 1.66, -0.012], [0.086 + w * 0.7, 1.5, -0.016], 0.011, 0.0175), 0.03)
  l = smin(l, cone(x, y, z, [0.086 + w * 0.7, 1.5, -0.016], [0.093 + w, 1.35, -0.05], 0.0185, 0.014), 0.03)
  d = smin(d, l, 0.022)
  d = smax(d, -ell(x, y, z, 0, 1.59, 0.1, 0.0625, 0.092, 0.075), 0.012)
  return d + strand(x0, y, z)
}
const hairT: Sdf = (x0, y, z) => {
  // drawn back into a knot
  const x = Math.abs(x0)
  let d = cranium(x, y, z) - 0.0125 * rise(x, y, z, true) - 0.001 + 0.007 * G(x0 - 0.012, 0.003) * S(1.685, 1.705, y) * S(-0.05, 0, z) + 0.0022 * Math.sin(y * 260 + Math.abs(x0) * 90 + z * 40) * S(0.01, 0.035, x)
  d = smax(d, (0.5 - scalp(x, y, z, true)) * 0.03, 0.002)
  d = smin(d, ell(x0, y, z, 0, 1.655, -0.137, 0.034, 0.033, 0.029) + 0.0025 * Math.sin(Math.atan2(x0, y - 1.655) * 9 + z * 160), 0.012)
  return d + strand(x0, y, z) * 0.5
}
const maleHead = headOf(FACES.headA)
const cheekLine = (x: number) => 1.5675 + 0.0385 * S(0.03, 0.073, x) ** 1.25
/** 0 at the edge of the beard .. 1 inside */
const beardIn = (x: number, y: number, z: number) => {
  const lips = Math.hypot(x / 0.0262, (y - 1.5465) / 0.0092)
  const nose = Math.hypot(x / 0.0205, (y - 1.5835) / 0.0165)
  return S(0.0005, 0.0125, cheekLine(x) - y) * S(1.02, 1.3, z > 0.05 ? lips : 9) * S(1, 1.25, z > 0.05 ? nose : 9) * S(1.488, 1.5, y) * S(-0.006, 0.012, z)
}
const beard: Sdf = (x0, y, z) => {
  const x = Math.abs(x0)
  const k = beardIn(x, y, z)
  const full = (0.0075 * S(1.545, 1.51, y) + 0.0042 + 0.0012 * Math.sin(Math.atan2(x0, z) * 46 + y * 90)) * (0.1 + 0.9 * k)
  let d = maleHead(x0, y, z) - full
  d = smax(d, y - cheekLine(x) - 0.002, 0.003)
  d = smax(d, 1.488 - y, 0.004)
  d = Math.max(d, -0.006 - z)
  d = smax(d, -ell(x, y, z, 0, 1.5465, 0.1, 0.0262, 0.0092, 0.04), 0.002)
  d = smax(d, -ell(x, y, z, 0, 1.5835, 0.1, 0.0205, 0.0165, 0.04), 0.002)
  return Math.max(d, -(maleHead(x0, y, z) + 0.006))
}
const onHead = (): W => [[BONE.head, 1]]
const longW = (x: number, y: number, z: number): W => {
  const k = S(1.5, 1.38, y) * 0.75
  void x
  void z
  return [[BONE.head, 1 - k], [BONE.chest, k]]
}

// ---- body -------------------------------------------------------------------------------------------------------------
const ca = Math.cos(ARM_A),
  sa = Math.sin(ARM_A)
/** a point seen from the right shoulder, arm hanging straight down */
const armOf = (x0: number, y: number, sx: number): [number, number] => {
  const vx = -Math.abs(x0) + sx,
    vy = y - 1.375
  return [vx * ca - vy * sa, vx * sa + vy * ca]
}
const withArms =
  (body: Sdf, upper: Sdf | null, lower: Sdf | null, sx: number, grow = 0, k = 0.05): Sdf =>
  (x, y, z) => {
    const [ax, ay] = armOf(x, y, sx)
    let a = 1e3
    if (upper) a = upper(ax, ay, z)
    if (lower) a = smin(a, lower(ax, ay + 0.31, z), 0.022)
    if (upper) {
      // rings at the elbow, above the cuff and under the shoulder
      const q = Math.sin(ay * 190 + ax * 30 + Math.sin(z * 55 + ay * 22) * 1.5)
      a += (1 - Math.abs(q)) ** 2 * (0.0042 * (lower ? G(ay + 0.31, 0.075) : 0) + 0.0034 * (lower ? G(ay + 0.49, 0.045) : G(ay + 0.17, 0.05)) + 0.0022 * G(ay + 0.07, 0.05)) - 0.0008
    }
    return smin(body(x, y, z), a - grow, k)
  }
const legAt = (x0: number) => Math.abs(x0) - HIP
const cloth = (x: number, y: number, z: number, k: number) => {
  // broken folds: long soft waves with sharper ridges between them
  const a = Math.sin(x * 38 + y * 23 + Math.sin(z * 31 + y * 12) * 1.7),
    b = Math.sin(y * 57 - x * 21 + z * 29 + Math.sin(x * 26) * 1.9)
  // falling cloth hangs in long, slightly slanting pleats
  const c = Math.sin(x * 74 + z * 46 + y * 9 + Math.sin(y * 17 + x * 9) * 1.3)
  return (Math.abs(a) * a * 0.55 + (1 - Math.abs(b)) ** 2 * 0.7 + (1 - Math.abs(c)) ** 3 * 0.55 - 0.3) * k
}
const pantsOf =
  (fem: boolean): Sdf =>
  (x0, y, z) => {
    const x = legAt(x0)
    let d = B.pelvis(x0, y, z)
    if (fem) d = smin(d, ell(Math.abs(x0), y, z, 0.07, 0.905, -0.05, 0.078, 0.085, 0.072), 0.04)
    let l = B.thigh(x, y - 0.93, z)
    l = smin(l, B.shin(x, y - 0.53, z), 0.03)
    // cloth breaks over the shoe and gathers behind the knee
    l += 0.0042 * Math.sin((y - 0.13) * 150 + z * 14 + x * 9) * G(y - 0.15, 0.045) + 0.0036 * Math.sin((y - 0.5) * 120 - z * 22) * G(y - 0.51, 0.055) * S(0.02, -0.04, z)
    d = smin(d, l, 0.035)
    d = smax(d, 0.098 - y, 0.004)
    d += cloth(x0, y, z, 0.003)
    // fly, belt and side seams
    if (y > 0.9 && z > 0.05) d += 0.0008 * G(x0 - 0.012, 0.0016)
    d -= 0.0016 * S(0.985, 0.99, y)
    return d + 0.0009 * G(z - 0.002, 0.0018) * S(0.02, 0.05, Math.abs(x)) * (y < 0.9 ? 1 : 0)
  }
const shoes: Sdf = (x0, y, z) => {
  const x = legAt(x0)
  let d = B.shoe(x * 1.02, y - 0.0785, z)
  d += 0.0009 * Math.sin(z * 520) * S(0.03, 0.05, z) * S(0.125, 0.11, z) * S(0.028, 0.02, Math.abs(x)) * S(0.055, 0.07, y) // laces
  return d
}
const bareArms = (sx: number): Sdf => (x, y, z) => {
  const [ax, ay] = armOf(x, y, sx)
  let d = smin(B.bareArm(ax, ay, z), B.foreArm(ax, ay + 0.31, z), 0.03)
  d = smin(d, hand(ax, ay + 0.31, z), 0.014)
  return smax(d, ay + 0.035, 0.01)
}
const HAND = B.handOf(0.75)
const hand: Sdf = (x, y, z) => {
  let d = HAND(x, y, z)
  // knuckles, the ball of the thumb, tendons on the back
  for (const oz of [-0.0225, -0.0078, 0.0068, 0.0202]) d = smin(d, ell(x, y, z, -0.0085, -0.339, oz * 1.05, 0.0068, 0.0082, 0.0066), 0.006)
  d = smin(d, ell(x, y, z, 0.009, -0.291, 0.021, 0.0115, 0.026, 0.0125), 0.01)
  return d
}
const hands = (sx: number): Sdf => (x, y, z) => {
  const [ax, ay] = armOf(x, y, sx)
  let d = smin(cone(ax, ay + 0.31, z, [0, -0.16, 0], [0, -0.245, 0], 0.03, 0.0258), hand(ax, ay + 0.31, z), 0.014)
  return smax(d, ay + 0.31 + 0.19, 0.004)
}
const wet: Sdf = () => 1e3
const shirtLong = (t: Sdf, sx: number) => withArms((x, y, z) => t(x, y, z) + cloth(x, y, z, 0.0034) * S(1.42, 1.3, y), B.upArm, B.cuff, sx)
const shirtShort = (t: Sdf, sx: number) => withArms((x, y, z) => t(x, y, z) + cloth(x, y, z, 0.0034) * S(1.42, 1.3, y), B.sleeve, null, sx)

/** which bones move a point of the clothes or the body */
const bodyW =
  (sx: number, skirt = 0) =>
  (x0: number, y: number, z: number): W => {
    const s = x0 < 0 ? 0 : 1 // 0 right (x < 0), 1 left
    const x = Math.abs(x0)
    const [ax, ay] = armOf(x0, y, sx)
    const w: W = []
    const arm = S(0.052, -0.062, ay + Math.max(0, ax) * 0.55) * S(0.075, 0.125, x) * (1 - S(0.074, 0.094, Math.hypot(Math.max(0, ax), z * 0.8)) * S(-0.09, -0.15, ay))
    if (arm > 0) {
      const el = S(-0.272, -0.348, ay),
        wr = S(-0.525, -0.555, ay),
        f1 = S(-0.642, -0.662, ay) * (z > 0.043 ? 0 : 1),
        f2 = S(-0.676, -0.692, ay) * (z > 0.043 ? 0 : 1)
      w.push([BONE.arm + s, arm * (1 - el)], [BONE.fore + s, arm * el * (1 - wr)], [BONE.hand + s, arm * el * wr * (1 - f1)], [BONE.fing + s, arm * el * wr * f1 * (1 - f2)], [BONE.tips + s, arm * el * wr * f1 * f2])
    }
    const b = 1 - arm
    if (b > 0) {
      const cl = S(0.05, 0.15, x) * S(1.22, 1.33, y) * 0.75
      const nk = S(1.435, 1.475, y),
        ch = S(1.08, 1.22, y),
        sp = S(0.95, 1.06, y)
      const leg = skirt ? S(0.98, 0.72, y) * skirt : S(0.965, 0.86, y) * 0.42 * S(0.02, 0.08, x)
      const l = S(-0.07, 0.07, x0)
      w.push([BONE.neck, b * nk], [BONE.clav + s, b * (1 - nk) * ch * cl], [BONE.chest, b * (1 - nk) * ch * (1 - cl)], [BONE.spine, b * (1 - ch) * sp], [BONE.hips, b * (1 - ch) * (1 - sp) * (1 - leg)])
      w.push([BONE.thigh, b * (1 - ch) * (1 - sp) * leg * (1 - l)], [BONE.thigh + 1, b * (1 - ch) * (1 - sp) * leg * l])
    }
    return w
  }
const legW = (x0: number, y: number, z: number): W => {
  const s = x0 < 0 ? 0 : 1
  const hip = S(1.0, 0.845, y + (z < 0 ? -0.03 : 0.015) + (0.1 - Math.abs(x0)) * 0.25) * S(-0.004, 0.02, Math.abs(x0) + (0.86 - y))
  const kn = S(0.575, 0.485, y)
  return [[BONE.hips, 1 - hip], [BONE.thigh + s, hip * (1 - kn)], [BONE.shin + s, hip * kn]]
}
const shoeW = (x0: number, _y: number, z: number): W => {
  const s = x0 < 0 ? 0 : 1,
    t = S(0.095, 0.135, z)
  return [[BONE.foot + s, 1 - t], [BONE.toe + s, t]]
}

export interface Def {
  f: Sdf
  lo: number[]
  hi: number[]
  cell: number
  tris: [number, number, number] // near, middle, far
  w: (x: number, y: number, z: number) => W
  tint?: Tint
  aux?: (x: number, y: number, z: number) => number // 0..1 in the alpha of the colour
}
const M = SHOULDER,
  F = SHOULDER_F
const box = (x: number, y0: number, y1: number, z0: number, z1: number) => ({ lo: [-x, y0, z0], hi: [x, y1, z1] })
export const DEFS: Record<string, Def> = {
  topM: { f: shirtLong(B.torso, M), ...box(0.62, 0.815, 1.5, -0.18, 0.18), cell: 0.0052, tris: [7000, 1500, 260], w: bodyW(M), tint: B.topTint },
  topF: { f: shirtLong(B.torsoF, F), ...box(0.6, 0.815, 1.5, -0.18, 0.18), cell: 0.0052, tris: [7000, 1500, 260], w: bodyW(F), tint: B.topTint },
  teeM: { f: shirtShort(B.torso, M), ...box(0.42, 0.815, 1.5, -0.18, 0.18), cell: 0.0052, tris: [6000, 1200, 220], w: bodyW(M), tint: B.topTint },
  teeF: { f: shirtShort(B.torsoF, F), ...box(0.4, 0.815, 1.5, -0.18, 0.18), cell: 0.0052, tris: [6000, 1200, 220], w: bodyW(F), tint: B.topTint },
  kitM: { f: B.torso, ...box(0.26, 0.815, 1.5, -0.18, 0.18), cell: 0.0052, tris: [5000, 1100, 220], w: bodyW(M), tint: B.topTint },
  jacket: { f: withArms(B.jacket, B.upArm, B.cuff, M, 0.0085), ...box(0.63, 0.83, 1.52, -0.2, 0.2), cell: 0.0052, tris: [9000, 1900, 320], w: bodyW(M), tint: B.jacketTint },
  coat: { f: withArms((x, y, z) => smin(B.torsoF(x, y, z) - 0.006, B.coat(x, y, z), 0.03), B.upArm, B.cuff, F, 0.004), ...box(0.6, 0.41, 1.5, -0.25, 0.25), cell: 0.0062, tris: [9000, 1900, 320], w: bodyW(F, 0.8), tint: (x, y, z) => (y < 1.16 ? B.coatTint(x, y, z) : B.topTint(x, y, z)) },
  yelek: { f: B.yelek, ...box(0.21, 0.87, 1.52, -0.19, 0.19), cell: 0.0048, tris: [5200, 1200, 200], w: bodyW(M), tint: B.yelekTint },
  kusak: { f: B.kusak, ...box(0.23, 0.75, 1.03, -0.2, 0.2), cell: 0.0048, tris: [4200, 900, 150], w: bodyW(M), tint: B.kusakTint },
  pantsM: { f: pantsOf(false), ...box(0.23, 0.08, 1.06, -0.18, 0.16), cell: 0.0054, tris: [6500, 1400, 260], w: legW, tint: B.clothTint },
  pantsF: { f: pantsOf(true), ...box(0.24, 0.08, 1.06, -0.18, 0.16), cell: 0.0054, tris: [6500, 1400, 260], w: legW, tint: B.clothTint },
  shoes: { f: shoes, ...box(0.17, -0.005, 0.135, -0.09, 0.22), cell: 0.0032, tris: [3000, 700, 120], w: shoeW, tint: (x, y, z) => (y < 0.0295 ? [5, 5, 4.8] : z > 0.03 && z < 0.12 && y > 0.066 && Math.abs(legAt(x)) < 0.019 && Math.sin(z * 520) > 0.1 ? [3.4, 3.4, 3.4] : [1, 1, 1]) },
  handsM: { f: hands(M), ...box(0.66, 0.74, 1.06, -0.06, 0.09), cell: 0.0024, tris: [5200, 700, 90], w: bodyW(M) },
  handsF: { f: hands(F), ...box(0.64, 0.74, 1.06, -0.06, 0.09), cell: 0.0024, tris: [5200, 700, 90], w: bodyW(F) },
  armsM: { f: bareArms(M), ...box(0.66, 0.74, 1.38, -0.075, 0.09), cell: 0.0026, tris: [7000, 1100, 160], w: bodyW(M) },
  armsF: { f: bareArms(F), ...box(0.64, 0.74, 1.38, -0.075, 0.09), cell: 0.0026, tris: [7000, 1100, 160], w: bodyW(F) },
  ...Object.fromEntries(
    Object.entries(FACES).map(([n, p]): [string, Def] => [n, { f: headOf(p), ...box(0.115, 1.38, 1.745, -0.135, 0.128), cell: 0.00135, tris: [15000, 2600, 260], w: headW }]),
  ),
  ...Object.fromEntries(
    Object.entries(STYLE).map(([n, [fem, h]]): [string, Def] => [n, { f: hairOf(n), ...box(0.115, 1.5, 1.775, -0.145, 0.115), cell: 0.0032, tris: [3000, 900, 160], w: onHead, aux: (x, y, z) => 0.03 + (0.05 + (h(x, y, z) / 0.03) * 0.8) * rise(Math.abs(x), y, z, fem) ** 1.5 * scalp(Math.abs(x), y, z, fem) }]),
  ),
  hairL: { f: hairL, ...box(0.15, 1.28, 1.77, -0.18, 0.12), cell: 0.0042, tris: [7000, 1500, 200], w: longW, aux: (x, y, z) => (cranium(Math.abs(x), y, z) < 0.012 && z > -0.02 ? 0.03 + 0.3 * rise(Math.abs(x), y, z, true) : 0.28) },
  hairT: { f: hairT, ...box(0.12, 1.5, 1.76, -0.185, 0.115), cell: 0.0038, tris: [4000, 1000, 160], w: onHead, aux: (x, y, z) => (z < -0.09 ? 0.3 : 0.03 + 0.27 * rise(Math.abs(x), y, z, true)) },
  beard: { f: beard, ...box(0.095, 1.475, 1.62, -0.01, 0.12), cell: 0.0026, tris: [3600, 700, 90], w: (x, y, z) => (y < 1.546 ? [[BONE.jaw, S(0.012, 0.05, z)], [BONE.head, 1 - S(0.012, 0.05, z)]] : onHead()), aux: (x, y, z) => 0.012 + 0.33 * beardIn(Math.abs(x), y, z) ** 1.4 },
  scarf: { f: B.scarf, ...box(0.18, 1.32, 1.76, -0.15, 0.13), cell: 0.0045, tris: [6000, 1300, 200], w: (x, y, z) => { void x; const k = S(1.53, 1.44, y - Math.max(0, z) * 0.2); return [[BONE.head, 1 - k], [BONE.chest, k]] } },
  cap: { f: B.cap, ...box(0.11, 1.62, 1.76, -0.14, 0.185), cell: 0.0036, tris: [2600, 700, 120], w: onHead },
  kasket: { f: B.kasket, ...box(0.15, 1.63, 1.815, -0.155, 0.17), cell: 0.0036, tris: [3600, 900, 140], w: onHead, tint: B.kasketTint },
}
void wet
