import * as THREE from 'three'

/**
 * The surface of the lake from its spectrum: thousands of wave trains, each as strong as the wind makes it at that length and each running
 * at its own speed (long waves overtake short ones), added up by a fast Fourier transform. The result tiles, and holds
 * rg = slope, b = height, a = how much the water is squeezed together at the crest (foam).
 */
const N = 128
/** metres of one tile */
export const SEA_TILE = 46
const G = 9.81

const data = new Uint8Array(N * N * 4).fill(128)
let tex: THREE.DataTexture | null = null
export function seaTexture(): THREE.DataTexture {
  if (tex) return tex
  tex = new THREE.DataTexture(data, N, N, THREE.RGBAFormat)
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.magFilter = THREE.LinearFilter
  tex.minFilter = THREE.LinearMipmapLinearFilter
  tex.generateMipmaps = true
  tex.anisotropy = 8
  seaStep(0)
  return tex
}

const cosT = new Float32Array(N / 2),
  sinT = new Float32Array(N / 2),
  rev = new Uint8Array(N)
for (let i = 0; i < N / 2; i++) {
  cosT[i] = Math.cos((2 * Math.PI * i) / N)
  sinT[i] = Math.sin((2 * Math.PI * i) / N)
}
for (let i = 0; i < N; i++) {
  let r = 0
  for (let b = 1, k = i; b < N; b <<= 1, k >>= 1) r = (r << 1) | (k & 1)
  rev[i] = r
}
/** in place, along a row (step 1) or a column (step N) */
function line(re: Float32Array, im: Float32Array, o: number, s: number) {
  for (let i = 0; i < N; i++) {
    const j = rev[i]
    if (j <= i) continue
    const a = o + i * s,
      b = o + j * s
    let t = re[a]
    re[a] = re[b]
    re[b] = t
    t = im[a]
    im[a] = im[b]
    im[b] = t
  }
  for (let len = 2; len <= N; len <<= 1) {
    const h = len >> 1,
      w = N / len
    for (let i = 0; i < N; i += len)
      for (let k = 0; k < h; k++) {
        const a = o + (i + k) * s,
          b = a + h * s
        const c = cosT[k * w],
          d = sinT[k * w]
        const x = re[b] * c - im[b] * d,
          y = re[b] * d + im[b] * c
        re[b] = re[a] - x
        im[b] = im[a] - y
        re[a] += x
        im[a] += y
      }
  }
}
function fft2(re: Float32Array, im: Float32Array) {
  for (let y = 0; y < N; y++) line(re, im, y * N, 1)
  for (let x = 0; x < N; x++) line(re, im, x, N)
}

const mk = () => new Float32Array(N * N)
let h0: { re: Float32Array; im: Float32Array; w: Float32Array; kx: Float32Array; kz: Float32Array } | null = null
let sdS = 1,
  sdH = 1,
  sdJ = 1
const A = { re: mk(), im: mk() },
  B = { re: mk(), im: mk() }
function spectrum() {
  let s = 4711
  const rnd = () => ((s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff) / 0x7fffffff)
  const gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-9)) * Math.cos(2 * Math.PI * rnd())
  const o = { re: mk(), im: mk(), w: mk(), kx: mk(), kz: mk() }
  const V = 5.2, // a fresh breeze over a mountain lake
    L = (V * V) / G,
    wx = 0.82,
    wz = 0.57
  let vs = 0,
    vh = 0,
    vj = 0
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const i = y * N + x
      const kx = ((x < N / 2 ? x : x - N) * 2 * Math.PI) / SEA_TILE,
        kz = ((y < N / 2 ? y : y - N) * 2 * Math.PI) / SEA_TILE
      const k = Math.hypot(kx, kz)
      o.kx[i] = kx
      o.kz[i] = kz
      o.w[i] = Math.sqrt(G * k * (1 + (k / 363) ** 2))
      if (k < 1e-6 || x === N / 2 || y === N / 2) continue
      const c = (kx * wx + kz * wz) / k
      // Phillips spectrum; a little of it runs against the wind, as on any small water
      const p = (Math.exp(-1 / (k * L) ** 2) / k ** 4) * (c * c * (c < 0 ? 0.12 : 1) + 0.06) * Math.exp(-((k * 0.05) ** 2))
      const a = Math.sqrt(p / 2)
      o.re[i] = gauss() * a
      o.im[i] = gauss() * a
      vh += 2 * p
      vs += p * k * k
      vj += 2 * p * k * k
    }
  sdS = Math.sqrt(vs)
  sdH = Math.sqrt(vh)
  sdJ = Math.sqrt(vj)
  return o
}

/** the waves at a moment; two transforms of 128 × 128, about a millisecond */
function seaStep(t: number) {
  const o = (h0 ??= spectrum())
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const i = y * N + x,
        j = ((N - y) % N) * N + ((N - x) % N)
      const c = Math.cos(o.w[i] * t),
        s = Math.sin(o.w[i] * t)
      // h(k) e^{-iwt} + conj(h(-k)) e^{iwt}: real water
      const re = o.re[i] * c + o.im[i] * s + o.re[j] * c - o.im[j] * s,
        im = o.im[i] * c - o.re[i] * s - o.im[j] * c - o.re[j] * s
      const kx = o.kx[i],
        kz = o.kz[i],
        k = Math.hypot(kx, kz)
      // height + i · squeeze, slope x + i · slope z: two real fields in each transform
      const q = k
      A.re[i] = re - im * q
      A.im[i] = im + re * q
      const sxr = -kx * im,
        sxi = kx * re,
        szr = -kz * im,
        szi = kz * re
      B.re[i] = sxr - szi
      B.im[i] = sxi + szr
    }
  fft2(A.re, A.im)
  fft2(B.re, B.im)
  const ks = 127 / (3 * sdS),
    kh = 127 / (3 * sdH),
    kj = 127 / (3 * sdJ)
  const put = (v: number) => (v < -127 ? 1 : v > 127 ? 255 : 128 + v)
  for (let i = 0; i < N * N; i++) {
    data[i * 4] = put(B.re[i] * ks)
    data[i * 4 + 1] = put(B.im[i] * ks)
    data[i * 4 + 2] = put(A.re[i] * kh)
    data[i * 4 + 3] = put(A.im[i] * kj)
  }
  if (tex) tex.needsUpdate = true
}

let last = -1
/** call while the lake is in sight; the surface is renewed twenty times a second */
export function updateSea(t: number) {
  if (!tex || Math.abs(t - last) < 0.05) return
  last = t
  seaStep(t)
}
