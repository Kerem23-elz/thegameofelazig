import * as THREE from 'three'
import type { Heightfield, RoadData } from './data'
import type { NavGraph } from './roadnet'
import { mulberry } from './data'
import { makeCanvas } from './util'
import { shared } from './shared'

const TILE = 500
interface Part {
  pos: number[]
  nor: number[]
  uv: number[]
  idx: number[]
}
const newPart = (): Part => ({ pos: [], nor: [], uv: [], idx: [] })

const ASPHALT_URL = import.meta.env.BASE_URL + 'textures/asphalt.webp'
const ASPHALT_N_URL = import.meta.env.BASE_URL + 'textures/asphalt_n.webp'
let asphaltImg: HTMLImageElement | null = null
const asphaltWaiters: (() => void)[] = []
function withAsphaltImage(cb: () => void) {
  if (asphaltImg && asphaltImg.complete && asphaltImg.naturalWidth) return cb()
  asphaltWaiters.push(cb)
  if (!asphaltImg) {
    asphaltImg = new Image()
    asphaltImg.onload = () => asphaltWaiters.splice(0).forEach((f) => f())
    asphaltImg.src = ASPHALT_URL
  }
}
let asphaltNormal: THREE.Texture | null = null
function getAsphaltNormal(): THREE.Texture {
  if (!asphaltNormal) {
    asphaltNormal = new THREE.TextureLoader().load(ASPHALT_N_URL)
    asphaltNormal.wrapS = asphaltNormal.wrapT = THREE.RepeatWrapping
    asphaltNormal.repeat.set(3, 2)
    asphaltNormal.anisotropy = 16
  }
  return asphaltNormal
}

function asphaltTexture(kind: 'dual' | 'dash' | 'plain' | 'dirt'): THREE.CanvasTexture {
  const W = 512,
    H = 512
  const [c, ctx] = makeCanvas(W, H)
  const paint = () => {
    if (asphaltImg && asphaltImg.complete && asphaltImg.naturalWidth) {
      ctx.drawImage(asphaltImg, 0, 0, W, H)
      ctx.fillStyle = 'rgba(66,64,62,0.2)'
      ctx.fillRect(0, 0, W, H)
    } else {
      ctx.fillStyle = '#4a4b4e'
      ctx.fillRect(0, 0, W, H)
    }
    // tyre wear in lane centres
    if (kind !== 'dirt') {
      ctx.fillStyle = 'rgba(0,0,0,0.07)'
      for (const u of [0.27, 0.35, 0.65, 0.73]) ctx.fillRect(u * W - 10, 0, 20, H)
      ctx.fillStyle = 'rgba(255,255,255,0.04)'
      ctx.fillRect(0.5 * W - 36, 0, 72, H)
    }
    const line = (u: number, w: number, v0 = 0, v1 = 1, a = 0.95) => {
      ctx.fillStyle = `rgba(238,238,230,${a})`
      ctx.fillRect(u * W - w / 2, v0 * H, w, (v1 - v0) * H)
    }
    if (kind === 'dual') {
      line(0.065, 8)
      line(0.935, 8)
      line(0.482, 6)
      line(0.518, 6)
    } else if (kind === 'dash') {
      line(0.06, 8)
      line(0.94, 8)
      line(0.5, 8, 0, 0.34)
    } else if (kind === 'plain') {
      line(0.04, 4, 0, 1, 0.22)
      line(0.96, 4, 0, 1, 0.22)
    }
  }
  paint()
  const t = new THREE.CanvasTexture(c)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 16
  withAsphaltImage(() => {
    paint()
    t.needsUpdate = true
  })
  return t
}

function roadMaterial(kind: 'dual' | 'dash' | 'plain' | 'dirt'): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, map: asphaltTexture(kind), normalMap: getAsphaltNormal(), normalScale: new THREE.Vector2(0.55, 0.55), roughness: 0.9, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })
  m.userData.ov = kind === 'dirt' ? 'dirt' : 'road'
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uWet = shared.uWet
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uWet;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= 1.0 - 0.45 * uWet;')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.16, uWet);')
      // a headlight grazes dark asphalt at a few degrees and all but vanishes; add the pool the eye expects
      .replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
        #if NUM_SPOT_LIGHTS > 0
        for (int si = 0; si < NUM_SPOT_LIGHTS; si++) {
          IncidentLight hl;
          getSpotLightInfo(spotLights[si], geometryPosition, hl);
          vec3 hc = hl.color / (1.0 + 0.22 * max(hl.color.r, max(hl.color.g, hl.color.b)));
          reflectedLight.directDiffuse += hc * (diffuseColor.rgb * 0.6 + 0.012) * (0.75 + 0.25 * normal.y);
        }
        #endif`,
      )
  }
  return m
}

export function resample(p: number[], step: number): number[] {
  const out: number[] = [p[0], p[1]]
  for (let i = 2; i < p.length; i += 2) {
    const x0 = p[i - 2],
      z0 = p[i - 1],
      x1 = p[i],
      z1 = p[i + 1]
    const l = Math.hypot(x1 - x0, z1 - z0)
    const n = Math.max(1, Math.ceil(l / step))
    for (let k = 1; k <= n; k++) out.push(x0 + ((x1 - x0) * k) / n, z0 + ((z1 - z0) * k) / n)
  }
  return out
}

export interface RoadMeshes {
  group: THREE.Group
  asphaltLift: (c: number) => number
}

export function buildRoads(roads: RoadData[], hf: Heightfield, graph: NavGraph): RoadMeshes {
  const group = new THREE.Group()
  const lift = (c: number) => 0.16 + (5 - c) * 0.02
  type Bucket = { dual: Part; dash: Part; plain: Part; dirt: Part; walk: Part }
  const buckets = new Map<string, Bucket>()
  const bucket = (x: number, z: number): Bucket => {
    const k = Math.floor(x / TILE) + ',' + Math.floor(z / TILE)
    let b = buckets.get(k)
    if (!b) {
      b = { dual: newPart(), dash: newPart(), plain: newPart(), dirt: newPart(), walk: newPart() }
      buckets.set(k, b)
    }
    return b
  }

  const ribbon = (part: Part, pts: number[], off0: number, off1: number, y0: number, bridge: [number, number] | null, vscale: number, flipU = false) => {
    const n = pts.length / 2
    const base = part.pos.length / 3
    let dist = 0
    for (let i = 0; i < n; i++) {
      const x = pts[i * 2],
        z = pts[i * 2 + 1]
      const px = pts[Math.max(0, i - 1) * 2],
        pz = pts[Math.max(0, i - 1) * 2 + 1]
      const nx = pts[Math.min(n - 1, i + 1) * 2],
        nz = pts[Math.min(n - 1, i + 1) * 2 + 1]
      let tx = nx - px,
        tz = nz - pz
      const tl = Math.hypot(tx, tz) || 1
      tx /= tl
      tz /= tl
      const lx = -tz,
        lz = tx
      if (i > 0) dist += Math.hypot(x - pts[(i - 1) * 2], z - pts[(i - 1) * 2 + 1])
      const t = n > 1 ? i / (n - 1) : 0
      const h = bridge ? bridge[0] + (bridge[1] - bridge[0]) * t : hf.at(x, z)
      for (const [o, u] of [
        [off0, 0],
        [off1, 1],
      ] as const) {
        const vx = x + lx * o,
          vz = z + lz * o
        const vy = bridge ? h : hf.at(vx, vz)
        const [sx, sz] = hf.slope(vx, vz)
        const l = Math.hypot(sx, 1, sz)
        part.pos.push(vx, vy + y0, vz)
        part.nor.push(-sx / l, 1 / l, -sz / l)
        part.uv.push(flipU ? 1 - u : u, dist / vscale)
      }
      if (i > 0) {
        const a = base + (i - 1) * 2
        part.idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3)
      }
    }
  }

  const PIECE = 140
  for (const r of roads) {
    if (r.u) continue
    const pts = resample(r.p, 9)
    const n = pts.length / 2
    const half = r.w / 2
    const kind: 'dual' | 'dash' | 'plain' | 'dirt' = r.c <= 1 ? 'dual' : r.c <= 3 ? 'dash' : 'plain'
    let bridge: [number, number] | null = null
    if (r.b) bridge = [hf.at(pts[0], pts[1]) + 0.3, hf.at(pts[(n - 1) * 2], pts[(n - 1) * 2 + 1]) + 0.3]
    let start = 0
    while (start < n - 1) {
      let end = start + 1
      let len = 0
      while (end < n - 1 && len < PIECE) {
        len += Math.hypot(pts[end * 2] - pts[(end - 1) * 2], pts[end * 2 + 1] - pts[(end - 1) * 2 + 1])
        end++
      }
      const piece = pts.slice(start * 2, end * 2 + 2)
      const mid = Math.floor(piece.length / 4) * 2
      const b = bucket(piece[mid], piece[mid + 1])
      const br: [number, number] | null = bridge ? [bridge[0] + ((bridge[1] - bridge[0]) * start) / (n - 1), bridge[0] + ((bridge[1] - bridge[0]) * end) / (n - 1)] : null
      const vs = 12
      ribbon(b[kind], piece, -half, half, lift(r.c), br, vs)
      if (r.c <= 4 && !r.b) {
        ribbon(b.walk, piece, half, half + 1.7, 0.1, null, 4)
        ribbon(b.walk, piece, -half - 1.7, -half, 0.1, null, 4)
      }
      start = end
    }
  }

  // junction discs cover the wedge gaps where ribbons meet
  const discs = new Map<string, Part>()
  for (let i = 0; i < graph.xs.length; i++) {
    const nb = new Set(graph.adj[i].map((e) => e.to))
    if (graph.adj[i].length < 3 && nb.size < 3) continue
    let maxW = 0,
      minC = 5
    for (const e of graph.adj[i]) {
      maxW = Math.max(maxW, roads[e.road].w)
      minC = Math.min(minC, e.c)
    }
    if (minC >= 5) continue
    const x = graph.xs[i],
      z = graph.zs[i]
    const k = Math.floor(x / TILE) + ',' + Math.floor(z / TILE)
    let part = discs.get(k)
    if (!part) {
      part = newPart()
      discs.set(k, part)
    }
    const base = part.pos.length / 3
    const y = hf.at(x, z) + lift(minC) + 0.004
    part.pos.push(x, y, z)
    part.nor.push(0, 1, 0)
    part.uv.push(0.5, 0.5)
    const R = maxW * 0.52
    const seg = 14
    for (let s = 0; s < seg; s++) {
      const a = (s / seg) * Math.PI * 2
      const vx = x + Math.cos(a) * R,
        vz = z + Math.sin(a) * R
      part.pos.push(vx, hf.at(vx, vz) + lift(minC) + 0.004, vz)
      part.nor.push(0, 1, 0)
      part.uv.push(0.5 + Math.cos(a) * 0.3, 0.5 + Math.sin(a) * 0.3)
      part.idx.push(base, base + 1 + ((s + 1) % seg), base + 1 + s)
    }
  }

  const mats = {
    dual: roadMaterial('dual'),
    dash: roadMaterial('dash'),
    plain: roadMaterial('plain'),
    dirt: roadMaterial('dirt'),
  }
  const walkTex = (() => {
    const [c, ctx] = makeCanvas(64, 64)
    ctx.fillStyle = '#9d9a92'
    ctx.fillRect(0, 0, 64, 64)
    ctx.strokeStyle = 'rgba(0,0,0,0.2)'
    ctx.strokeRect(0, 0, 64, 64)
    ctx.strokeRect(0, 32, 64, 32)
    const t = new THREE.CanvasTexture(c)
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.colorSpace = THREE.SRGBColorSpace
    t.anisotropy = 8
    return t
  })()
  const walkMat = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, map: walkTex, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 })

  const toGeo = (p: Part) => {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(p.pos, 3))
    g.setAttribute('normal', new THREE.Float32BufferAttribute(p.nor, 3))
    g.setAttribute('uv', new THREE.Float32BufferAttribute(p.uv, 2))
    g.setIndex(p.idx)
    g.computeBoundingSphere()
    return g
  }
  const add = (p: Part, mat: THREE.Material) => {
    if (!p.idx.length) return
    const m = new THREE.Mesh(toGeo(p), mat)
    m.receiveShadow = true
    group.add(m)
  }
  for (const b of buckets.values()) {
    add(b.dual, mats.dual)
    add(b.dash, mats.dash)
    add(b.plain, mats.plain)
    add(b.dirt, mats.dirt)
    add(b.walk, walkMat)
  }
  for (const p of discs.values()) add(p, mats.plain)
  return { group, asphaltLift: lift }
}
