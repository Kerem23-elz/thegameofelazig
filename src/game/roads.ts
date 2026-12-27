import * as THREE from 'three'
import { WET, wetRoad } from '../graphics/weatherMaterials'
import { asphaltGrit, roadWear } from '../graphics/tiles'
import type { Heightfield, RoadData } from './data'
import type { NavGraph } from './roadnet'
import { mulberry } from './data'
import { makeCanvas } from './util'

const TILE = 500
interface Part {
  pos: number[]
  nor: number[]
  uv: number[]
  idx: number[]
}
const newPart = (): Part => ({ pos: [], nor: [], uv: [], idx: [] })

/** painted lines only: the asphalt itself is laid in world space by the shader, so stones keep their size on every road */
function markings(kind: 'dual' | 'dash' | 'plain' | 'dirt'): THREE.CanvasTexture {
  const W = 512,
    H = 512
  const [c, ctx] = makeCanvas(W, H)
  ctx.fillStyle = '#000'
  ctx.fillRect(0, 0, W, H)
  const line = (u: number, w: number, v0 = 0, v1 = 1) => {
    ctx.fillStyle = '#fff'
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
  }
  const t = new THREE.CanvasTexture(c)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.anisotropy = 16
  return t
}

const ASPHALT_COLOR = /* glsl */ `
  vec2 aP = vRoadXZ - floor(cameraPosition.xz / 64.0) * 64.0; // every tile below divides 64 m
  vec4 aG = texture2D(uGrit, aP / 1.6);
  vec4 aH = texture2D(uGrit, vec2(aP.y, -aP.x) / 6.4);
  vec4 aW = texture2D(uWear, aP / 16.0);
  float aAge = texture2D(uWear, aP.yx / 64.0).a;
  float aTired = smoothstep(0.42, 0.62, aAge + (aW.a - 0.5) * 0.3);
  // bitumen is nearly black when new and greys as the stones lose their film
  vec3 aCol = mix(vec3(0.052, 0.052, 0.055), vec3(0.128, 0.124, 0.117), smoothstep(0.15, 0.85, aAge * 0.7 + aW.a * 0.4));
  aCol *= (0.45 + 1.25 * aG.b) * (0.8 + 0.45 * aH.b);
  aCol *= mix(0.72, 1.0, smoothstep(0.05, 0.4, aG.a)); // dirt sits between the stones
  float aCr = aW.r * aTired;
  float aTar = smoothstep(0.35, 0.65, aW.g) * smoothstep(0.35, 0.5, aAge) * (1.0 - aTired * 0.5);
  aCol *= 1.0 - 0.7 * aCr;
  aCol *= 1.0 - 0.3 * aW.b;
  aCol = mix(aCol, vec3(0.018, 0.018, 0.020), aTar * 0.85);
  float aU = min(vMapUv.x, 1.0 - vMapUv.x);
  aCol = mix(aCol, vec3(0.17, 0.155, 0.13) * (0.6 + 0.7 * aG.b), smoothstep(0.05, 0.0, aU) * 0.55 * (0.4 + aW.a)); // grit washed to the kerb
  float aPaint = texture2D(map, vMapUv).r;
  // paint wears off the tops of the stones first
  aPaint *= mix(0.35, 0.95, smoothstep(0.10, 0.45, 0.62 - aAge * 0.45 + (0.5 - aG.a) * 0.5 + (aH.b - 0.4) * 0.5)) * (1.0 - 0.7 * aCr);
  aCol = mix(aCol, vec3(0.56, 0.55, 0.51) * (0.86 + 0.2 * aG.b), aPaint);
  diffuseColor.rgb = aCol;
`

function roadMaterial(kind: 'dual' | 'dash' | 'plain' | 'dirt'): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, map: markings(kind), roughness: WET.dryRoughness, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })
  m.userData.ov = kind === 'dirt' ? 'dirt' : 'road'
  m.onBeforeCompile = (sh) => {
    wetRoad(sh)
    sh.uniforms.uGrit = { value: asphaltGrit() }
    sh.uniforms.uWear = { value: roadWear() }
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D uGrit, uWear;')
      .replace('#include <map_fragment>', ASPHALT_COLOR)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor -= aTar * 0.3 + aPaint * 0.2;')
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        { float nd = length(vViewPosition);
          vec2 g1 = (aG.rg - 0.502) * 1.5 * (1.0 - smoothstep(8.0, 45.0, nd));
          vec2 g2 = vec2(-(aH.g - 0.502), aH.r - 0.502) * 0.3 * (1.0 - smoothstep(40.0, 160.0, nd));
          vec2 g = (g1 + g2) * (1.0 - 0.7 * aTar) * (1.0 - 0.45 * aPaint);
          normal = normalize(normal - (viewMatrix * vec4(g.x, 0.0, g.y, 0.0)).xyz); }`,
      )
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
        // face up whichever side comes first, or the sun and the sky would light the underside
        if (off1 > off0) part.idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
        else part.idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3)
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
    // grey and red interlocking pavers with a pale kerb stone on the road side (u runs across 1.7 m, v along 4 m)
    const [c, ctx] = makeCanvas(256, 512)
    let sd = 11
    const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647
    ctx.fillStyle = '#5f5b54'
    ctx.fillRect(0, 0, 256, 512)
    for (let y = 0; y < 512; y += 16)
      for (let x = -16; x < 256; x += 32) {
        const o = (y / 16) % 2 ? 16 : 0
        const v = 128 + rnd() * 34
        const red = x + o > 88 && x + o < 150
        ctx.fillStyle = red ? `rgb(${v + 14},${v * 0.72},${v * 0.6})` : `rgb(${v + 6},${v + 3},${v - 5})`
        ctx.fillRect(x + o + 1, y + 1, 30, 14)
        ctx.fillStyle = 'rgba(255,255,255,0.10)'
        ctx.fillRect(x + o + 1, y + 1, 30, 2)
      }
    for (let i = 0; i < 5200; i++) {
      ctx.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.09)'
      ctx.fillRect(rnd() * 256, rnd() * 512, 1.6, 1.6)
    }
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
