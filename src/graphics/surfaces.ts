import * as THREE from 'three'

/** Procedural surface relief: every texture is a height field first, colour / normal / roughness are derived from it. */
const N = 512

function noiseGrid(n: number, seed: number) {
  const g = new Float32Array(n * n)
  let s = seed >>> 0
  for (let i = 0; i < g.length; i++) {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0
    g[i] = s / 4294967296
  }
  return g
}
/** tileable value noise, `cells` per tile */
function layer(cx: number, cy: number, seed: number): (u: number, v: number) => number {
  const n = Math.max(cx, cy)
  const g = noiseGrid(n, seed)
  return (u, v) => {
    const x = u * cx,
      y = v * cy
    const i = Math.floor(x),
      j = Math.floor(y)
    let fx = x - i,
      fy = y - j
    fx = fx * fx * (3 - 2 * fx)
    fy = fy * fy * (3 - 2 * fy)
    const at = (a: number, b: number) => g[(((b % cy) + cy) % cy) * n + (((a % cx) + cx) % cx)]
    return (at(i, j) * (1 - fx) + at(i + 1, j) * fx) * (1 - fy) + (at(i, j + 1) * (1 - fx) + at(i + 1, j + 1) * fx) * fy
  }
}

function field(fn: (u: number, v: number) => number): Float32Array {
  const h = new Float32Array(N * N)
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) h[y * N + x] = fn(x / N, y / N)
  return h
}
const slope = (h: Float32Array, x: number, y: number, k: number): [number, number] => {
  const at = (a: number, b: number) => h[((b + N) % N) * N + ((a + N) % N)]
  return [(at(x + 1, y) - at(x - 1, y)) * k, (at(x, y + 1) - at(x, y - 1)) * k]
}
const finish = (t: THREE.Texture, srgb = false) => {
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.magFilter = THREE.LinearFilter
  t.minFilter = THREE.LinearMipmapLinearFilter
  t.generateMipmaps = true
  t.anisotropy = 8
  if (srgb) t.colorSpace = THREE.SRGBColorSpace
  t.needsUpdate = true
  return t
}

const trowel = () => {
  const a = layer(5, 7, 11),
    b = layer(19, 23, 12),
    c = layer(70, 70, 13),
    d = layer(190, 190, 14)
  // sprayed plaster: soft waves of the trowel, grains on top, a few pits
  return (u: number, v: number) => a(u, v) * 0.22 + b(u, v) * 0.22 + c(u, v) * 0.3 + d(u, v) * 0.26 - Math.max(0, c(v, u) - 0.86) * 2.2
}

let relief: THREE.Texture | null = null
/** plaster relief laid over every wall in the world: RG = slope, B = height, A = rain streaks / grime */
export function reliefTexture(): THREE.Texture {
  if (relief) return relief
  const h = field(trowel())
  const s1 = layer(26, 2, 31),
    s2 = layer(90, 3, 32),
    s3 = layer(6, 5, 33)
  const px = new Uint8Array(N * N * 4)
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const [dx, dy] = slope(h, x, y, 420)
      const o = (y * N + x) * 4
      px[o] = Math.max(0, Math.min(255, 128 + dx))
      px[o + 1] = Math.max(0, Math.min(255, 128 + dy))
      px[o + 2] = Math.max(0, Math.min(255, h[y * N + x] * 255))
      px[o + 3] = 255 * Math.min(1, s1(x / N, y / N) * 0.5 + s2(x / N, y / N) * 0.25 + s3(x / N, y / N) * 0.25)
    }
  return (relief = finish(new THREE.DataTexture(px, N, N)))
}

type Kind = 'plaster' | 'tile' | 'wood' | 'paving'
interface Maps {
  h: Float32Array
  k: number
  tint: (u: number, v: number, h: number) => number
  rough: [number, number]
}
const recipes: Record<Kind, () => Maps> = {
  plaster: () => {
    const f = trowel(),
      s = layer(24, 2, 41),
      p = layer(6, 6, 42)
    return { h: field(f), k: 3.2, tint: (u, v, h) => 0.86 + h * 0.16 - Math.max(0, s(u, v) - 0.66) * 0.14 - Math.max(0, p(u, v) - 0.6) * 0.14, rough: [0.82, 0.98] }
  },
  // Marseille tiles: 8 columns x 6 rows per tile of texture, overlapping courses
  tile: () => {
    const v0 = layer(8, 6, 51),
      g = layer(120, 120, 52)
    return {
      h: field((u, v) => {
        const row = v * 6,
          fr = row - Math.floor(row)
        const c = u * 8 + (Math.floor(row) % 2) * 0.5
        const fc = c - Math.floor(c)
        return Math.pow(Math.sin(fc * Math.PI), 0.7) * 0.6 + (1 - fr) * 0.4 + g(u, v) * 0.05
      }),
      k: 2.2,
      tint: (u, v, h) => 0.62 + h * 0.3 + (v0(Math.floor(u * 8) / 8, Math.floor(v * 6) / 6) - 0.5) * 0.35,
      rough: [0.75, 0.95],
    }
  },
  wood: () => {
    const a = layer(60, 2, 61),
      b = layer(200, 4, 62)
    return { h: field((u, v) => a(u, v) * 0.6 + b(u, v) * 0.4), k: 1.5, tint: (_u, _v, h) => 0.75 + h * 0.4, rough: [0.45, 0.7] }
  },
  paving: () => {
    const v0 = layer(8, 8, 71),
      g = layer(140, 140, 72)
    return {
      h: field((u, v) => {
        const fx = (u * 8) % 1,
          fy = (v * 8) % 1
        const e = Math.min(fx, 1 - fx, fy, 1 - fy)
        return Math.min(1, e * 18) * 0.8 + g(u, v) * 0.2
      }),
      k: 2.4,
      tint: (u, v, h) => 0.5 + h * 0.42 + (v0(Math.floor(u * 8) / 8, Math.floor(v * 8) / 8) - 0.5) * 0.16,
      rough: [0.7, 0.95],
    }
  },
}
const mapCache = new Map<Kind, { map: THREE.Texture; normal: THREE.Texture; rough: THREE.Texture }>()
function maps(kind: Kind) {
  let m = mapCache.get(kind)
  if (m) return m
  const r = recipes[kind]()
  const A = new Uint8Array(N * N * 4),
    B = new Uint8Array(N * N * 4),
    C = new Uint8Array(N * N * 4)
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const i = y * N + x,
        o = i * 4,
        h = r.h[i]
      const t = Math.max(0, Math.min(255, r.tint(x / N, y / N, h) * 255))
      A.set([t, t, t, 255], o)
      const [dx, dy] = slope(r.h, x, y, r.k)
      const l = 1 / Math.hypot(dx, dy, 1)
      B.set([127.5 - dx * l * 127.5, 127.5 - dy * l * 127.5, 127.5 + l * 127.5, 255], o)
      const q = 255 * (r.rough[1] + (r.rough[0] - r.rough[1]) * Math.min(1, Math.max(0, h)))
      C.set([q, q, q, 255], o)
    }
  m = { map: finish(new THREE.DataTexture(A, N, N), true), normal: finish(new THREE.DataTexture(B, N, N)), rough: finish(new THREE.DataTexture(C, N, N)) }
  mapCache.set(kind, m)
  return m
}
/** height field read off a painted canvas: dark joints lie deep, light stones stand proud */
export function heightOf(c: HTMLCanvasElement): THREE.Texture {
  const w = c.width,
    h = c.height
  const d = c.getContext('2d')!.getImageData(0, 0, w, h).data
  const a = new Float32Array(w * h)
  let m = 0
  for (let i = 0; i < a.length; i++) m += a[i] = d[i * 4 + 1] / 255
  m /= a.length
  const out = new Uint8Array(w * h * 4)
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let s = 0
      for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) s += a[((y + q + h) % h) * w + ((x + p + w) % w)]
      const v = Math.max(0, Math.min(1, 0.72 + (s / 9 - m) * 2.4))
      out.set([v * 255, v * 255, v * 255, 255], ((h - 1 - y) * w + x) * 4)
    }
  return finish(new THREE.DataTexture(out, w, h))
}
/** parallax occlusion: the eye sees into the joints and round the edges of the stones (depth in metres) */
export function displace(m: THREE.MeshStandardMaterial, height: THREE.Texture, depth: number) {
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uHgt = { value: height }
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D uHgt;')
      .replace(
        '#include <map_fragment>',
        `vec2 pUv = vMapUv; vec3 pGu, pGv; float pK = 1.0 - smoothstep(7.0, 26.0, length(vViewPosition));
        { vec3 pN = normalize(vNormal), px = dFdx(-vViewPosition), py = dFdy(-vViewPosition);
          vec2 ux = dFdx(vMapUv), uy = dFdy(vMapUv);
          vec3 r1 = cross(py, pN), r2 = cross(pN, px); float dt = dot(px, r1); dt = abs(dt) < 1e-9 ? 1e-9 : dt;
          pGu = (r1 * ux.x + r2 * uy.x) / dt; pGv = (r1 * ux.y + r2 * uy.y) / dt;
          if (pK > 0.0) {
            vec3 V = normalize(vViewPosition); float vn = max(abs(dot(V, pN)), 0.22);
            vec3 t = (V - pN * dot(V, pN)) / vn * ${depth.toFixed(4)} * pK;
            vec2 st = -vec2(dot(pGu, t), dot(pGv, t)) / 10.0; float lay = 1.0, hh = textureGrad(uHgt, pUv, ux, uy).r, ph = hh;
            for (int i = 0; i < 10; i++) { if (hh >= lay) break; ph = hh; lay -= 0.1; pUv += st; hh = textureGrad(uHgt, pUv, ux, uy).r; }
            if (lay < 1.0) { float a1 = hh - lay, b1 = lay + 0.1 - ph; pUv -= st * a1 / max(a1 + b1, 1e-4); }
          }
          diffuseColor *= textureGrad(map, pUv, ux, uy); diffuseColor.rgb *= mix(1.0, 0.72 + 0.36 * textureGrad(uHgt, pUv, ux, uy).r, pK); }`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        if (pK > 0.0) { vec2 e = 1.0 / vec2(textureSize(uHgt, 0)); float h0 = texture2D(uHgt, pUv).r;
          normal = normalize(normal - (pGu * (texture2D(uHgt, pUv + vec2(e.x, 0.0)).r - h0) / e.x + pGv * (texture2D(uHgt, pUv + vec2(0.0, e.y)).r - h0) / e.y) * ${depth.toFixed(4)} * pK); }`,
      )
  }
  m.customProgramCacheKey = () => 'displace' + depth
  return m
}
const matCache = new Map<string, THREE.MeshStandardMaterial>()
/** a material with colour variation, relief and roughness; one uv unit is one texture tile */
export function surface(kind: Kind, hex: string, bump = 1): THREE.MeshStandardMaterial {
  const key = kind + hex + bump
  let m = matCache.get(key)
  if (m) return m
  const t = maps(kind)
  m = new THREE.MeshStandardMaterial({ color: hex, map: t.map, normalMap: t.normal, roughnessMap: t.rough, roughness: 1, normalScale: new THREE.Vector2(bump, bump) })
  matCache.set(key, m)
  return m
}
