import * as THREE from 'three'

export const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v)
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t
export const smoothstep = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a), 0, 1)
  return t * t * (3 - 2 * t)
}
export const damp = (a: number, b: number, lambda: number, dt: number) => lerp(a, b, 1 - Math.exp(-lambda * dt))
export const wrapAngle = (a: number) => {
  while (a > Math.PI) a -= Math.PI * 2
  while (a < -Math.PI) a += Math.PI * 2
  return a
}

function h2(x: number, y: number) {
  let n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453
  n -= Math.floor(n)
  return n
}
export function noise2(x: number, y: number) {
  const ix = Math.floor(x),
    iy = Math.floor(y)
  const fx = x - ix,
    fy = y - iy
  const ux = fx * fx * (3 - 2 * fx),
    uy = fy * fy * (3 - 2 * fy)
  return lerp(lerp(h2(ix, iy), h2(ix + 1, iy), ux), lerp(h2(ix, iy + 1), h2(ix + 1, iy + 1), ux), uy)
}
export function fbm2(x: number, y: number, oct = 4) {
  let a = 0.5,
    s = 0,
    f = 1
  for (let i = 0; i < oct; i++) {
    s += a * noise2(x * f, y * f)
    f *= 2
    a *= 0.5
  }
  return s
}

/** `read`: kept in main memory, for pictures whose pixels are read again */
export function makeCanvas(w: number, h: number, read = false): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return [c, c.getContext('2d', read ? { willReadFrequently: true } : undefined)!]
}

export function noiseTexture(size = 256, seed = 1): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(size, size)
  const img = ctx.createImageData(size, size)
  const per = 8
  const grid: number[] = []
  for (let i = 0; i < per * per; i++) grid.push(h2(i + seed, seed * 3.1))
  const val = (x: number, y: number, p: number) => grid[((y % p) + p) % p * p + (((x % p) + p) % p)] ?? 0.5
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      let v = 0,
        amp = 0.5,
        tot = 0
      for (let o = 0; o < 4; o++) {
        const p = per << o
        const fx = (x / size) * p,
          fy = (y / size) * p
        const ix = Math.floor(fx),
          iy = Math.floor(fy)
        const tx = fx - ix,
          ty = fy - iy
        const hv = (a: number, b: number) => h2(((a % p) + p) % p + o * 17.3 + seed, ((b % p) + p) % p + o * 9.1)
        const sx = tx * tx * (3 - 2 * tx),
          sy = ty * ty * (3 - 2 * ty)
        v += amp * lerp(lerp(hv(ix, iy), hv(ix + 1, iy), sx), lerp(hv(ix, iy + 1), hv(ix + 1, iy + 1), sx), sy)
        tot += amp
        amp *= 0.55
      }
      void val
      const g = Math.floor((v / tot) * 255)
      const i = (y * size + x) * 4
      img.data[i] = img.data[i + 1] = img.data[i + 2] = g
      img.data[i + 3] = 255
    }
  ctx.putImageData(img, 0, 0)
  const t = new THREE.CanvasTexture(c)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.anisotropy = 8
  return t
}

export const tick = () => new Promise<void>((r) => setTimeout(r, 0))

const door = typeof MessageChannel === 'undefined' ? null : new MessageChannel()
const waiting: (() => void)[] = []
if (door) door.port1.onmessage = () => waiting.shift()?.()
let rested = 0
/** true when the work on this thread has gone on long enough for the page to feel stuck */
export const due = () => performance.now() - rested > 24
/** a pause in the long loading in which the page draws and answers; costs nothing while no pause is due */
export async function rest() {
  if (!due()) return
  // unlike a timer this is not slowed down to once a second in a tab that lies in the background
  await new Promise<void>((r) => {
    if (!door) return void setTimeout(r)
    waiting.push(r)
    door.port2.postMessage(0)
  })
  rested = performance.now()
}

/** half the size on a phone, where video memory is short: when it runs out the browser takes the whole picture away */
export function forPhone(cv: HTMLCanvasElement): HTMLCanvasElement {
  if (!window.matchMedia?.('(pointer: coarse)').matches) return cv
  const out = document.createElement('canvas')
  out.width = cv.width >> 1
  out.height = cv.height >> 1
  out.getContext('2d')!.drawImage(cv, 0, 0, out.width, out.height)
  cv.width = cv.height = 1
  return out
}
