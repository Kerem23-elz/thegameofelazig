import { rest as pause } from './util'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { carve, cone, ell, sculpt, smax, smin, type Sdf, type Tint } from './sculpt'

/** Sculpted human body parts. Same joints as before: every part has its origin at the joint it hangs from. */

// ---- head -------------------------------------------------------------------------------------
const makeHead =
  (fem: boolean): Sdf =>
  (x0, y, z) => {
  const x = Math.abs(x0)
  let d = ell(x, y, z, 0, 1.637, -0.014, 0.0755, 0.086, 0.094)
  d = smin(d, ell(x, y, z, 0, 1.578, 0.02, fem ? 0.0555 : 0.059, fem ? 0.079 : 0.082, 0.07), 0.035)
  d = smin(d, ell(x, y, z, 0, 1.51, 0.066, fem ? 0.0145 : 0.02, fem ? 0.0135 : 0.017, 0.016), 0.035) // chin
  d = smin(d, cone(x, y, z, [fem ? 0.043 : 0.05, fem ? 1.556 : 1.55, -0.002], [fem ? 0.013 : 0.018, 1.509, 0.055], fem ? 0.014 : 0.017, fem ? 0.011 : 0.013), 0.028) // jaw line
  d = smin(d, ell(x, y, z, 0.042, 1.586, 0.056, 0.02, fem ? 0.018 : 0.016, fem ? 0.022 : 0.02), 0.028) // cheekbone
  d = smin(d, cone(x, y, z, [0.008, 1.632, 0.082], [0.042, 1.634, 0.066], fem ? 0.007 : 0.011, fem ? 0.006 : 0.009), 0.018) // brow
  d = smax(d, -ell(x, y, z, 0.0315, 1.612, 0.099, 0.019, 0.0125, 0.017), 0.012) // eye socket
  // lids around the eyeball
  let lid = ell(x, y, z, 0.0315, 1.6115, 0.0755, 0.0165, 0.0155, 0.0165)
  lid = Math.max(lid, -ell(x, y, z, 0.032, 1.6105, 0.1, 0.0142, 0.0044, 0.03))
  d = smin(d, lid, 0.005)
  d = smin(d, cone(x, y, z, [0, 1.622, 0.084], [0, fem ? 1.585 : 1.583, fem ? 0.105 : 0.108], fem ? 0.006 : 0.0075, fem ? 0.0082 : 0.0105), 0.013) // nose
  d = smin(d, ell(x, y, z, 0.0105, 1.578, 0.1, 0.0085, 0.0068, 0.011), 0.007)
  d = smax(d, -ell(x, y, z, 0.0065, 1.5715, 0.102, 0.0036, 0.004, 0.0055), 0.003)
  d = smin(d, ell(x, y, z, 0, 1.5515, 0.083, fem ? 0.0225 : 0.0235, fem ? 0.0066 : 0.0055, 0.0135), 0.006) // lips
  d = smin(d, ell(x, y, z, 0, 1.5415, 0.082, 0.019, fem ? 0.0078 : 0.0066, 0.013), 0.006)
  d = smax(d, -ell(x, y, z, 0, 1.5467, 0.1, 0.0225, 0.0012, 0.012), 0.003)
  let ear = ell(x, y, z, 0.0785, 1.6, -0.008, 0.0085, 0.031, 0.0185)
  ear = smax(ear, -ell(x, y, z, 0.0865, 1.603, -0.004, 0.0065, 0.019, 0.01), 0.004)
  d = smin(d, ear, 0.006)
  d = smin(d, cone(x, y, z, [0, 1.55, -0.02], [0, 1.4, -0.028], fem ? 0.044 : 0.051, fem ? 0.05 : 0.057), 0.03)
  return d
}
const head = makeHead(false)
const headF = makeHead(true)
const makeHeadTint =
  (fem: boolean): Tint =>
  (x0, y, z) => {
  const x = Math.abs(x0)
  const lip = Math.max(0, 1 - Math.hypot(x / 0.026, (y - 1.5468) / 0.0115)) * (z > 0.075 ? 1 : 0)
  const l = Math.min(1, lip * 2.6) * (fem ? 1.45 : 1)
  const blush = Math.max(0, 1 - Math.hypot((x - 0.043) / 0.03, (y - 1.572) / 0.03)) * (z > 0.02 ? 0.55 : 0)
  const ear = x > 0.074 ? 0.5 : 0
  const tip = Math.max(0, 1 - Math.hypot(x / 0.02, (y - 1.58) / 0.02)) * (z > 0.095 ? 0.5 : 0)
  const eye = Math.max(0, 1 - Math.hypot((x - 0.0315) / 0.026, (y - 1.612) / 0.019)) * (z > 0.05 ? 0.4 : 0)
  const w = Math.min(1, blush + ear + tip)
  const brow = Math.max(0, 1 - Math.hypot((x - 0.031) / 0.024, (y - 1.6295 + (x - 0.03) * (x - 0.03) * 6) / (fem ? 0.0044 : 0.0062))) * (z > 0.05 ? 1 : 0)
  const bk = 1 - 0.6 * Math.min(1, brow * 1.6)
  return [bk * (1 - 0.12 * l) * (1 - 0.18 * eye), bk * (1 - 0.42 * l) * (1 - 0.13 * w) * (1 - 0.3 * eye), bk * (1 - 0.4 * l) * (1 - 0.14 * w) * (1 - 0.26 * eye)]
}
const headTint = makeHeadTint(false)

const strands = (x: number, y: number, z: number, f = 1) => {
  const a = Math.atan2(x, z + 0.02)
  return Math.sin(a * 46 * f + Math.sin(y * 70) * 1.6) * 0.0011 + Math.sin(a * 17 + y * 90) * 0.0016 + Math.sin(x * 210 + z * 160) * 0.0008
}
const hairTint: Tint = (x, y, z) => {
  const k = 0.86 + 230 * strands(x, y, z)
  const s = Math.max(0.5, Math.min(1.35, k))
  return [s, s, s]
}
const hair: Sdf = (x0, y, z) => {
  const x = Math.abs(x0)
  let d = ell(x, y, z, 0, 1.647, -0.018, 0.0855, 0.0915, 0.104)
  d = smin(d, ell(x0, y, z, 0.012, 1.722, 0.035, 0.058, 0.02, 0.05), 0.03) // swept fringe
  // hairline: rises over the forehead, drops in front of and behind the ears
  const line = z > 0.045 ? 1.664 + Math.max(0, 0.03 - x) * 0.25 : z > 0.012 ? 1.6 : z > -0.035 ? 1.632 : 1.545
  d = smax(d, line - y, 0.006)
  d = smax(d, (z - 0.05) * 0.75 + (1.668 - y) * 0.65 - 0.001, 0.006)
  return d + strands(x0, y, z)
}
const hairLong: Sdf = (x0, y, z) => {
  const x = Math.abs(x0)
  let d = cone(x, y, z, [0.03, 1.64, -0.055], [0.045, 1.4, -0.075], 0.062, 0.034)
  d = smin(d, cone(x, y, z, [0.074, 1.65, -0.012], [0.088, 1.44, -0.012], 0.018, 0.013), 0.03)
  return d + strands(x0, y, z) * 1.3
}
/** woman's hair: parted in the middle, falls in waves over the shoulders and frames the face */
const hairF: Sdf = (x0, y, z) => {
  const x = Math.abs(x0)
  let d = ell(x, y, z, 0, 1.65, -0.018, 0.088, 0.09, 0.104)
  const line = z > 0.04 ? 1.672 - x * 0.62 : z > 0.012 ? 1.56 : 1.5
  d = smax(d, line - y, 0.008)
  d = smax(d, (z - 0.05) * 0.75 + (1.676 - x * 0.5 - y) * 0.65, 0.008)
  const w = Math.sin(y * 42) * 0.007
  let l = cone(x, y, z, [0.03, 1.62, -0.066], [0.052 + w, 1.33, -0.112], 0.056, 0.034)
  l = smin(l, cone(x, y, z, [0.08, 1.645, 0.004], [0.094 + w * 0.7, 1.5, -0.004], 0.02, 0.02), 0.03)
  l = smin(l, cone(x, y, z, [0.094 + w * 0.7, 1.5, -0.004], [0.1 + w, 1.36, -0.05], 0.022, 0.017), 0.03)
  d = smin(d, l, 0.024)
  d = smax(d, -ell(x, y, z, 0, 1.6, 0.105, 0.06, 0.086, 0.075), 0.01)
  d += 0.004 * Math.exp(-((x0 / 0.004) ** 2)) * (y > 1.66 ? 1 : 0)
  return d + strands(x0, y, z) * 1.4
}
const beard: Sdf = (x0, y, z) => {
  const x = Math.abs(x0)
  let d = head(x, y, z) - 0.0035
  d = Math.max(d, y - (x > 0.052 ? 1.6 : x > 0.03 ? 1.562 : 1.566), 1.488 - y, -0.004 - z)
  d = Math.max(d, -ell(x, y, z, 0, 1.546, 0.1, 0.0265, 0.0105, 0.04)) // mouth stays free
  d = Math.max(d, -ell(x, y, z, 0, 1.585, 0.1, 0.024, 0.018, 0.04))
  return d + Math.sin(x0 * 900) * Math.sin(y * 850) * 0.0006
}
const scarf: Sdf = (x0, y, z) => {
  const x = Math.abs(x0)
  let d = ell(x, y, z, 0, 1.632, -0.018, 0.0965, 0.1, 0.112)
  d = smin(d, ell(x, y, z, 0, 1.548, 0.012, 0.08, 0.075, 0.094), 0.04)
  d = smin(d, ell(x, y, z, 0, 1.41, -0.005, 0.15, 0.062, 0.105), 0.05)
  d = smin(d, ell(x, y, z, 0, 1.45, -0.07, 0.092, 0.13, 0.058), 0.05)
  d = smax(d, -ell(x, y, z, 0, 1.592, 0.125, 0.056, 0.0845, 0.085), 0.012)
  return d + Math.sin(y * 95 + x0 * 34 + z * 25) * 0.0022 + Math.sin(y * 48 - x0 * 60) * 0.0018
}
const cap: Sdf = (x0, y, z) => {
  const x = Math.abs(x0)
  let d = ell(x, y, z, 0, 1.655, -0.014, 0.089, 0.089, 0.108)
  d = smax(d, 1.648 - y, 0.004)
  const brim = Math.max(ell(x, y, z, 0, 1.655 - x * x * 2.2, 0.09, 0.078, 0.0055, 0.078), 0.055 - z)
  return smin(d, brim, 0.006)
}

// ---- clothes ----------------------------------------------------------------------------------
const folds = (x: number, y: number, z: number, amp: number) =>
  (Math.sin(y * 58 + x * 21 + Math.sin(z * 30) * 1.4) * 0.6 + Math.sin(y * 31 - x * 44 + z * 17) * 0.8 + Math.sin(x * 73 + y * 23) * 0.35) * amp

/** a loose top: hangs from the shoulders and chest, open at the hem */
const top =
  (fem: boolean): Sdf =>
  (x0, y, z) => {
    const x = Math.abs(x0)
    const W = fem ? 0.87 : 1
    let d = ell(x, y, z, 0, 1.285, -0.006, 0.158 * W, 0.165, 0.108 * (fem ? 0.92 : 1))
    if (fem) d = smin(d, ell(x, y, z, 0.064, 1.262, 0.058, 0.063, 0.062, 0.056), 0.045)
    else d = smin(d, ell(x, y, z, 0.07, 1.31, 0.04, 0.076, 0.07, 0.062), 0.05)
    // waist to hem: an oval tube that widens over the hips
    const t = Math.max(0, Math.min(1, (1.24 - y) / 0.38))
    const waist = Math.exp(-(((y - 1.075) / 0.09) ** 2))
    const rx = (fem ? 0.139 : 0.153) + (fem ? 0.083 : 0.049) * t - (fem ? 0.021 : 0.006) * waist
    const rz = (fem ? 0.101 : 0.109) + (fem ? 0.046 : 0.036) * t - (fem ? 0.012 : 0.002) * waist
    const k = Math.hypot(x / rx, (z + 0.002 + (fem ? 0.012 : 0.004) * t) / rz)
    d = smin(d, smax((k - 1) * rz * 0.95, y - 1.28, 0.05), 0.07)
    // shoulders slope into the neck
    d = smin(d, cone(x, y, z, [0, 1.402, -0.02], [0.17 * W, 1.378, -0.012], 0.058, 0.056), 0.05)
    d = smin(d, cone(x, y, z, [0.02, 1.445, -0.026], [0.125 * W, 1.405, -0.02], 0.036, 0.036), 0.04)
    d = smin(d, ell(x, y, z, 0, 1.405, -0.036, 0.1 * W, 0.066, 0.07), 0.03)
    d = smax(d, 0.862 - y + 0.0025 * Math.sin(x0 * 30 + 1), 0.006)
    // collar
    const r = Math.hypot(x, (z + 0.02) * 0.95)
    d = smin(d, Math.hypot(r - 0.066, y - 1.452 + z * 0.22) - 0.0095, 0.012)
    d = smax(d, -cone(x, y, z, [0, 1.44, -0.02], [0, 1.56, -0.02], 0.055, 0.062), 0.006)
    d -= Math.exp(-(((y - 0.878) / 0.01) ** 2)) * 0.002
    // drape: pulls from the armpit, soft vertical falls below the chest
    const a = Math.atan2(x0, z)
    d += Math.sin(a * 7 + y * 6 + 1.2) * 0.0042 * t + Math.sin(a * 12 - y * 9) * 0.0022 * t
    d += Math.sin((x * 0.75 + y) * 74) * 0.0026 * Math.exp(-(((x - 0.13 * W) / 0.045) ** 2) - (((y - 1.29) / 0.09) ** 2))
    return d + folds(x0, y, z, 0.0022) * (0.3 + 0.9 * waist)
  }
const torso = top(false)
const torsoF = top(true)
/** open jacket worn over the top: lapels, thick hem, pockets */
const jacket: Sdf = (x0, y, z) => {
  const x = Math.abs(x0)
  let d = torso(x0, y, z) - 0.0125
  d = smax(d, 0.848 - y, 0.006)
  const gap = 0.022 + Math.max(0, y - 1.18) * 0.2 + Math.max(0, 1.05 - y) * 0.09
  if (z > 0) d = smax(d, gap - x, 0.008)
  d = smax(d, -cone(x, y, z, [0, 1.43, -0.01], [0, 1.6, -0.01], 0.071, 0.08), 0.008)
  const r = Math.hypot(x, (z + 0.02) * 0.95)
  if (z < 0.05) d = smin(d, Math.hypot(r - 0.079, (y - 1.462 + z * 0.3) * 0.6) - 0.0115, 0.012)
  if (z > 0) d -= 0.004 * Math.exp(-(((x - gap - 0.012) / 0.012) ** 2))
  return d
}
const jacketTint: Tint = (x0, y, z) => {
  const x = Math.abs(x0)
  let k = 1 - 24 * Math.max(0, folds(x0, y, z, 0.0022))
  const gap = 0.022 + Math.max(0, y - 1.18) * 0.2 + Math.max(0, 1.05 - y) * 0.09
  if (z > 0 && Math.abs(x - gap - 0.03) < 0.0028) k *= 0.62
  if (z > 0.04 && x > 0.085 && x < 0.15 && Math.abs(y - 1.0 - (x - 0.1) * 0.5) < 0.0045) k *= 0.5
  if (Math.abs(y - 0.885) < 0.0035) k *= 0.7
  return [k, k, k]
}
const topTint: Tint = (x, y, z) => {
  let k = 1 - 26 * Math.max(0, folds(x, y, z, 0.0022))
  if (Math.abs(y - 0.888) < 0.0025) k *= 0.78
  if (Math.abs(Math.abs(x) - 0.166) < 0.003 && y > 1.24) k *= 0.8 // armhole seam
  return [k, k, k]
}
const clothTint: Tint = (x, y, z) => {
  const k = 1 - 30 * Math.max(0, folds(x, y, z, 0.0028))
  return [k, k, k]
}
/** the flat cap of Elazığ: a wide eight-cornered crown sewn from eight pieces, a button on top, a short peak */
const kasket: Sdf = (x0, y, z) => {
  const x = Math.abs(x0)
  const ty = y - 1.748 + (z + 0.01) * 0.16 // tipped towards the brow
  const zz = z + 0.004
  const oct = Math.max(x, Math.abs(zz), (x + Math.abs(zz)) * 0.7654)
  const crown = smax(oct - 0.132, Math.abs(ty) - 0.013 - (ty > 0 ? 0.03 : 0.004) * Math.sqrt(Math.max(0, 1 - oct / 0.134)), 0.016)
  let band = ell(x, y, z, 0, 1.655, -0.014, 0.0905, 0.13, 0.109)
  band = smax(smax(band, 1.652 - y - z * 0.05, 0.004), y - 1.75, 0.01)
  const peak = Math.max(ell(x, y, z, 0, 1.664 - x * x * 2.4 - Math.max(0, z - 0.08) * 0.2, 0.082, 0.074, 0.0052, 0.07), 0.05 - z)
  let d = smin(smin(crown, band, 0.012), peak, 0.006)
  d = smin(d, ell(x, y, z, 0, 1.793, -0.004, 0.0095, 0.006, 0.0095), 0.003)
  return d
}
const kasketTint: Tint = (x, y, z) => {
  const a = Math.atan2(x, z + 0.004)
  const r = Math.hypot(x, z + 0.004)
  const seam = Math.abs(Math.sin(a * 4)) < Math.min(1, 0.006 / Math.max(r, 0.01)) && y > 1.735 ? 0.55 : 1
  const weave = 0.9 + 0.14 * Math.sin(x * 900 + y * 300) * Math.sin(z * 900 - y * 300)
  const k = seam * weave * (y < 1.672 && z < 0.06 ? 0.72 : 1)
  return [k, k * 0.98, k * 0.95]
}
/** waistcoat: buttoned, deep V, welt pockets, points at the hem */
const vestV = (y: number) => 0.004 + Math.max(0, y - 1.215) * 0.44
const yelek: Sdf = (x0, y, z) => {
  const x = Math.abs(x0)
  let d = torso(x0, y, z) - 0.011
  const hem = 0.93 - (z > 0 ? Math.max(0, 0.05 - Math.abs(x - 0.05)) * 0.6 : 0)
  d = smax(d, hem - y, 0.005)
  d = smax(d, x - 0.15 - Math.max(0, 1.2 - y) * 0.5, 0.007) // arm holes
  if (z > 0 && y > 1.2) d = smax(d, vestV(y) - 0.006 - x, 0.004)
  d = smax(d, -cone(x, y, z, [0, 1.4, -0.01], [0, 1.6, -0.01], 0.074, 0.09), 0.008)
  if (z > 0) d -= 0.0032 * Math.exp(-(((x - vestV(y) - 0.012) / 0.011) ** 2)) * (y > 1.21 ? 1 : 0) // lapels
  return d
}
const yelekTint: Tint = (x0, y, z) => {
  const x = Math.abs(x0)
  let k = 1 - 22 * Math.max(0, folds(x0, y, z, 0.0022))
  const front = z > 0.03
  if (front && y < 1.21 && Math.abs(x0) < 0.0022) k *= 0.4 // the overlap of the two fronts
  if (front && y < 1.2) for (let i = 0; i < 5; i++) if (Math.hypot(x0 - 0.012, y - 0.985 - i * 0.05) < 0.0072) return [5.2, 4.1, 2.3] // brass buttons
  if (front && Math.abs(x - vestV(y) - 0.026) < 0.0026) k *= 0.6 // stitching
  if (front && x > 0.07 && x < 0.125 && Math.abs(y - 1.04 - (x - 0.07) * 0.18) < 0.004) k *= 0.45
  if (front && x > 0.075 && x < 0.115 && Math.abs(y - 1.255) < 0.0035) k *= 0.5
  if (Math.abs(x0 * 60 - Math.round(x0 * 60)) < 0.07) k *= 1.35 // chalk stripe
  return [k, k, k]
}
/** woollen sash wound several times round the waist, its fringed end hanging at the side */
const kusak: Sdf = (x0, y, z) => {
  const a = Math.atan2(x0, z)
  const mid = 0.925 + Math.sin(a) * 0.008
  let d = torso(x0, Math.max(0.88, y), z) - 0.02 - 0.0028 * Math.sin(y * 230 + a * 3 + Math.sin(a * 5) * 0.9)
  d = smax(d, Math.abs(y - mid) - 0.07, 0.012)
  d = smin(d, ell(x0, y, z, 0.115, 0.95, 0.094, 0.026, 0.03, 0.02), 0.014) // knot
  const tail = Math.max(Math.abs(x0 - 0.128 - (0.95 - y) * 0.12) - 0.026 - (0.95 - y) * 0.03, Math.abs(z - 0.112 - Math.sin(x0 * 160) * 0.004) - 0.0055, y - 0.95, 0.77 - y)
  return smin(d, tail, 0.008)
}
const kusakTint: Tint = (x, y, z) => {
  const a = Math.atan2(x, z)
  const s = Math.sin(y * 230 + a * 3 + Math.sin(a * 5) * 0.9)
  const k = 0.8 + 0.28 * s
  if (y < 0.795 && z > 0.09 && x > 0.08) return Math.sin(x * 900) > 0 ? [2.6, 5.5, 3.6] : [0.7, 0.6, 0.6] // fringe
  if (Math.abs(y - 0.945 - Math.sin(a * 24) * 0.006) < 0.004) return [1.9, 5.8, 3.4] // woven zigzag
  return [k, k, k]
}
const pelvis: Sdf = (x0, y, z) => {
  const x = Math.abs(x0)
  let d = ell(x, y, z, 0, 0.945, -0.006, 0.137, 0.09, 0.097)
  d = smin(d, ell(x, y, z, 0.066, 0.9, -0.048, 0.07, 0.078, 0.066), 0.04)
  d = smin(d, cone(x, y, z, [0.083, 0.93, 0], [0.096, 0.82, 0.002], 0.08, 0.078), 0.03)
  return d + folds(x0, y, z, 0.0014)
}
/** knee-length overcoat below the waist: one piece with the bodice, opens at the front */
const coat: Sdf = (x0, y, z) => {
  const a = Math.atan2(x0, z)
  const t = Math.max(0, Math.min(1, (1.16 - y) / 0.72))
  const rx = 0.147 + 0.1 * t ** 0.7,
    rz = 0.112 + 0.085 * t ** 0.7
  const w = Math.sin(a * 7 + 0.6) * 0.008 * t + Math.sin(a * 11 + y * 4) * 0.004 * t
  let d = (Math.hypot(x0 / (rx + w), (z + 0.006) / (rz + w)) - 1) * rz * 0.9
  if (z > 0) d -= 0.004 * Math.exp(-(((x0 - 0.012) / 0.014) ** 2))
  d -= 0.005 * Math.exp(-(((y - 1.075) / 0.018) ** 2)) // belt
  return smax(smax(d, y - 1.19, 0.03), 0.43 - y, 0.008)
}
const coatTint: Tint = (x, y, z) => {
  const a = Math.atan2(x, z)
  let k = 1 - 0.22 * Math.max(0, Math.sin(a * 7 + 3.7)) * Math.min(1, (1.1 - y) * 2.5)
  if (z > 0 && Math.abs(x - 0.03) < 0.003) k *= 0.6
  if (Math.abs(Math.abs(y - 1.075) - 0.02) < 0.003) k *= 0.62
  return [k, k, k]
}
/** long sleeve above the elbow */
const upArm: Sdf = (x, y, z) => {
  let d = cone(x, y, z, [0, -0.012, 0], [0, -0.3, 0], 0.0565, 0.0485)
  d = smin(d, ell(x, y, z, 0, -0.045, 0, 0.0575, 0.07, 0.062), 0.03)
  return d + folds(x, y, z, 0.0026) * (0.5 + 0.9 * Math.exp(-(((y + 0.29) / 0.06) ** 2)))
}
/** T-shirt sleeve: loose, ends above the elbow with a stitched hem */
const sleeve: Sdf = (x, y, z) => {
  let d = cone(x, y, z, [0, -0.012, 0], [0, -0.24, 0.002], 0.0565, 0.0635)
  d = smin(d, ell(x, y, z, 0, -0.045, 0, 0.0575, 0.07, 0.062), 0.03)
  d = smax(d, -0.222 - y, 0.005)
  return d + folds(x, y, z, 0.002) * 0.8 + Math.sin(Math.atan2(x, z) * 5 + 1) * 0.0022 * Math.min(1, Math.max(0, -y * 5))
}
/** bare arm with deltoid, biceps and triceps */
const bareArm: Sdf = (x, y, z) => {
  let d = cone(x, y, z, [0, -0.02, 0], [0, -0.31, 0], 0.046, 0.037)
  d = smin(d, ell(x, y, z, 0, -0.17, 0.014, 0.039, 0.085, 0.041), 0.03)
  return smin(d, ell(x, y, z, 0, -0.15, -0.016, 0.037, 0.09, 0.036), 0.03)
}
const foreArm: Sdf = (x, y, z) => {
  let d = cone(x, y, z, [0, 0, 0], [0, -0.245, 0], 0.0385, 0.0265)
  d = smin(d, ell(x, y, z, 0.002, -0.08, 0.004, 0.043, 0.085, 0.041), 0.03)
  return smin(d, ell(x, y, z, 0, -0.225, 0, 0.0255, 0.03, 0.0305), 0.015)
}
const cuff: Sdf = (x, y, z) => {
  // jacket sleeve over the forearm
  const d = cone(x, y, z, [0, 0, 0], [0, -0.25, 0], 0.0505, 0.0395)
  return smax(d - Math.exp(-(((y + 0.238) / 0.012) ** 2)) * 0.002, -0.252 - y, 0.006) + folds(x, y, z, 0.0024) * (0.4 + 0.8 * Math.exp(-(((y + 0.03) / 0.07) ** 2)))
}
const FINGERS = [
  [-0.0005, -0.0225, 0.006, 0.072],
  [0.0, -0.0078, 0.0064, 0.082],
  [0.0, 0.0068, 0.0061, 0.077],
  [-0.0005, 0.0202, 0.0053, 0.06],
]
/** right hand hanging at the side: thumb forward (+z), fingers curl towards the body (+x) */
const handOf =
  (curl: number): Sdf =>
  (x, y, z) => {
    let d = cone(x, y, z, [0, -0.225, 0], [0, -0.262, 0.0], 0.0275, 0.024)
    d = smin(d, ell(x, y, z, 0, -0.305, 0, 0.0155, 0.047, 0.036), 0.02)
    for (const [ox, oz, r, len] of FINGERS) {
      let px = ox,
        py = -0.342,
        pz = oz * 1.05
      let a = 0.18 * curl
      for (let s = 0; s < 3; s++) {
        const l = len * [0.42, 0.32, 0.26][s]
        const qx = px + Math.sin(a) * l,
          qy = py - Math.cos(a) * l,
          qz = pz
        d = smin(d, cone(x, y, z, [px, py, pz], [qx, qy, qz], r * 1.12 - s * 0.0004, r - s * 0.0005), 0.004)
        px = qx
        py = qy
        pz = qz
        a += 0.42 * curl
      }
    }
    const t0 = [0.002, -0.278, 0.03],
      t1 = [0.004, -0.312, 0.05],
      t2 = [0.003, -0.34, 0.052]
    d = smin(d, cone(x, y, z, t0, t1, 0.0125, 0.0095), 0.012)
    return smin(d, cone(x, y, z, t1, t2, 0.0092, 0.0074), 0.004)
  }
const fist: Sdf = (x, y, z) => {
  let d = cone(x, y, z, [0, -0.225, 0], [0, -0.262, 0], 0.0275, 0.025)
  d = smin(d, ell(x, y, z, 0, -0.312, 0, 0.026, 0.044, 0.039), 0.02)
  for (let i = 0; i < 4; i++) {
    const oz = -0.026 + i * 0.0168
    d = smin(d, cone(x, y, z, [-0.012, -0.35, oz], [0.02, -0.352, oz], 0.0098, 0.0092), 0.004)
    d = smin(d, cone(x, y, z, [0.024, -0.345, oz], [0.027, -0.318, oz], 0.0088, 0.0078), 0.004)
  }
  return smin(d, cone(x, y, z, [0.012, -0.29, 0.034], [0.034, -0.326, 0.018], 0.0115, 0.0088), 0.006)
}
const flip = (f: Sdf): Sdf => (x, y, z) => f(-x, y, z)
const skinHand: Tint = (_x, y) => (y < -0.335 ? [1, 0.93, 0.92] : [1, 1, 1])
const thigh: Sdf = (x, y, z) => {
  let d = cone(x, y, z, [0, 0.01, 0], [0, -0.4, 0.004], 0.081, 0.064)
  d = smin(d, ell(x, y, z, 0, -0.13, 0.014, 0.079, 0.15, 0.081), 0.04)
  return d + folds(x, y, z, 0.0026) * (0.35 + Math.exp(-(((y + 0.39) / 0.07) ** 2)) + 0.6 * Math.exp(-(((y + 0.02) / 0.07) ** 2)))
}
const shin: Sdf = (x, y, z) => {
  let d = cone(x, y, z, [0, 0, 0.004], [0, -0.42, -0.002], 0.0645, 0.058)
  d = smin(d, ell(x, y, z, 0, -0.13, -0.018, 0.056, 0.12, 0.06), 0.04)
  d = smax(d, -0.432 - y, 0.006)
  return d + folds(x, y, z, 0.0028) * (0.3 + 0.9 * Math.exp(-(((y + 0.03) / 0.07) ** 2)) + 1.1 * Math.exp(-(((y + 0.4) / 0.05) ** 2)))
}
const shoe: Sdf = (x, y, z) => {
  const s = z > 0.06 ? 1 : 0.86
  let up = ell(x, y, z, 0, -0.03, 0.105, 0.0455, 0.038, 0.098)
  up = smin(up, ell(x, y, z, 0, -0.022, -0.008, 0.038, 0.052, 0.058), 0.05)
  up = smax(up, -0.056 - y, 0.004)
  const dx = Math.max(0, Math.abs(z - 0.066) - 0.082)
  const sole = Math.max(Math.hypot(x / s, dx) - 0.0485, Math.abs(y + 0.06) - 0.0115)
  return smin(up, sole, 0.003)
}
const shoeTint: Tint = (_x, y, z) => (y < -0.05 ? [5, 5, 4.8] : z > 0.03 && z < 0.12 && y > -0.012 && Math.sin(z * 380) > 0.2 ? [4, 4, 4] : [1, 1, 1])

function colored(g: THREE.BufferGeometry, hex: string): THREE.BufferGeometry {
  const c = new THREE.Color(hex)
  const n = g.attributes.position.count
  const a = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3)
  g.setAttribute('color', new THREE.BufferAttribute(a, 3))
  g.deleteAttribute('uv')
  return g.index ? g.toNonIndexed() : g
}
/** eyeballs with iris and pupil, brows, lashes */
function face(detail: number): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = []
  for (const s of [-1, 1]) {
    const cx = s * 0.0315,
      cy = 1.6112,
      cz = 0.0758
    parts.push(colored(new THREE.SphereGeometry(0.0142, 10 * detail, 8 * detail).translate(cx, cy, cz), '#d9d4cd'))
    parts.push(colored(new THREE.SphereGeometry(0.0149, 10 * detail, 6, 0, Math.PI * 2, 0, 0.42).rotateX(Math.PI / 2).translate(cx, cy, cz), '#5a3a22'))
    parts.push(colored(new THREE.SphereGeometry(0.0151, 8 * detail, 4, 0, Math.PI * 2, 0, 0.19).rotateX(Math.PI / 2).translate(cx, cy, cz), '#050404'))
    const arc = (y: number, h: number, z: number, r: number, hex: string) => {
      const c = new THREE.CatmullRomCurve3([new THREE.Vector3(s * 0.013, y, z), new THREE.Vector3(s * 0.029, y + h, z - 0.002), new THREE.Vector3(s * 0.049, y - h * 0.25, z - 0.017)])
      parts.push(colored(new THREE.TubeGeometry(c, 8, r, 5).toNonIndexed(), hex))
    }
    arc(1.6295, 0.0045, 0.0905, 0.0024, '#1f1510')
    if (detail > 1) arc(1.6145, 0.0035, 0.0895, 0.0011, '#120c09')
  }
  return mergeGeometries(parts)!
}

export type SculptName = 'kasket' | 'yelek' | 'kusak' | 'headF' | 'hairF' | 'torsoF' | 'jacket' | 'sleeve' | 'bareArm' | 'torso' | 'pelvis' | 'head' | 'hair' | 'hairLong' | 'scarf' | 'beard' | 'cap' | 'coat' | 'upArm' | 'foreArm' | 'cuff' | 'hand' | 'fist' | 'handL' | 'fistL' | 'thigh' | 'shin' | 'shoe' | 'face'
const DEF: Record<Exclude<SculptName, 'face'>, [Sdf, number[], number[], number, number, Tint?]> = {
  torso: [torso, [-0.25, 0.83, -0.18], [0.25, 1.5, 0.18], 0.0078, 0.024, topTint],
  torsoF: [torsoF, [-0.24, 0.83, -0.18], [0.24, 1.5, 0.18], 0.0078, 0.024, topTint],
  jacket: [jacket, [-0.27, 0.82, -0.2], [0.27, 1.52, 0.2], 0.0085, 0.022, jacketTint],
  sleeve: [sleeve, [-0.09, -0.25, -0.09], [0.09, 0.08, 0.09], 0.0068, 0.021, clothTint],
  bareArm: [bareArm, [-0.065, -0.37, -0.065], [0.065, 0.05, 0.065], 0.008, 0.021],
  pelvis: [pelvis, [-0.22, 0.7, -0.17], [0.22, 1.06, 0.16], 0.013, 0.028, clothTint],
  head: [head, [-0.105, 1.38, -0.13], [0.105, 1.74, 0.135], 0.0036, 0.0125, headTint],
  headF: [headF, [-0.105, 1.38, -0.13], [0.105, 1.74, 0.135], 0.0036, 0.0125, makeHeadTint(true)],
  hair: [hair, [-0.105, 1.52, -0.14], [0.105, 1.765, 0.11], 0.0045, 0.014, hairTint],
  hairF: [hairF, [-0.15, 1.26, -0.18], [0.15, 1.77, 0.13], 0.0062, 0.018, hairTint],
  hairLong: [hairLong, [-0.12, 1.34, -0.15], [0.12, 1.72, 0.04], 0.006, 0.017, hairTint],
  scarf: [scarf, [-0.18, 1.32, -0.15], [0.18, 1.76, 0.13], 0.0075, 0.018],
  beard: [beard, [-0.09, 1.47, -0.02], [0.09, 1.62, 0.12], 0.0042, 0.011, hairTint],
  kasket: [kasket, [-0.15, 1.63, -0.155], [0.15, 1.815, 0.17], 0.0052, 0.015, kasketTint],
  yelek: [yelek, [-0.21, 0.87, -0.19], [0.21, 1.52, 0.19], 0.0062, 0.02, yelekTint],
  kusak: [kusak, [-0.23, 0.75, -0.2], [0.23, 1.03, 0.2], 0.0062, 0.021, kusakTint],
  cap: [cap, [-0.11, 1.62, -0.14], [0.11, 1.76, 0.185], 0.006, 0.014],
  coat: [coat, [-0.29, 0.4, -0.25], [0.29, 1.22, 0.25], 0.0115, 0.03, coatTint],
  upArm: [upArm, [-0.085, -0.37, -0.085], [0.085, 0.08, 0.085], 0.0085, 0.021, clothTint],
  foreArm: [foreArm, [-0.065, -0.29, -0.065], [0.065, 0.06, 0.065], 0.008, 0.019],
  cuff: [cuff, [-0.075, -0.28, -0.075], [0.075, 0.07, 0.075], 0.008, 0.019, clothTint],
  hand: [handOf(1), [-0.05, -0.45, -0.055], [0.08, -0.19, 0.08], 0.0033, 0.0125, skinHand],
  handL: [flip(handOf(1)), [-0.08, -0.45, -0.055], [0.05, -0.19, 0.08], 0.0033, 0.0125, skinHand],
  fistL: [flip(fist), [-0.06, -0.38, -0.06], [0.05, -0.19, 0.06], 0.0036, 0.0125, skinHand],
  fist: [fist, [-0.05, -0.38, -0.06], [0.06, -0.19, 0.06], 0.0036, 0.0125, skinHand],
  thigh: [thigh, [-0.12, -0.5, -0.12], [0.12, 0.12, 0.12], 0.0115, 0.027, clothTint],
  shin: [shin, [-0.09, -0.46, -0.1], [0.09, 0.09, 0.09], 0.0095, 0.024, clothTint],
  shoe: [shoe, [-0.07, -0.085, -0.09], [0.07, 0.05, 0.22], 0.0065, 0.017, shoeTint],
}
const cache = new Map<string, THREE.BufferGeometry>()
/** hi = within a few metres of the camera, lo = the rest of the street */
export function bodyPart(n: SculptName, hi: boolean): THREE.BufferGeometry {
  const k = n + (hi ? '#' : '')
  let g = cache.get(k)
  if (!g) {
    if (n === 'face') g = face(hi ? 2 : 1)
    else {
      const [f, lo, up, ch, cl, t] = DEF[n]
      g = sculpt(f, lo, up, hi ? ch : cl, t)
    }
    cache.set(k, g)
  }
  return g
}
/** carves parts ahead of time without holding up the page */
export async function prepareBody(names: SculptName[], hi: boolean) {
  for (const n of names) {
    const k = n + (hi ? '#' : '')
    if (cache.has(k) || n === 'face') continue
    const [f, lo, up, ch, cl, t] = DEF[n]
    const work = carve(f, lo, up, hi ? ch : cl, t)
    let r = work.next()
    while (!r.done) {
      await pause()
      r = work.next()
    }
    cache.set(k, r.value)
  }
}
/** the raw shapes, for scripts/people: the skinned bodies are sculpted from them ahead of time */
export const RAW = { torso, torsoF, jacket, yelek, kusak, coat, pelvis, upArm, sleeve, bareArm, foreArm, cuff, handOf, thigh, shin, shoe, scarf, kasket, cap, topTint, jacketTint, yelekTint, kusakTint, coatTint, clothTint, kasketTint, shoeTint }
