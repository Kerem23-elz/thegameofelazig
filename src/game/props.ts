import { rest as pause } from './util'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { buildSignals } from './signals'
import { Heightfield, hash, mulberry, pointInPoly, type PoiData, type WorldData } from './data'
import type { BuildingIndex, NavGraph, RoadIndex } from './roadnet'
import { brandFor, signMaterial, dropPlate, streetPlateMaterial, textSprite } from './signage'
import { makeCanvas, noiseTexture } from './util'
import { shared } from './shared'

const TILE = 700

/** Instanced meshes bucketed per tile so frustum culling still works. */
function chunked(items: { x: number; y: number; z: number; sx: number; sy: number; sz: number; ry: number; color?: THREE.Color }[], geo: THREE.BufferGeometry, mat: THREE.Material, shadow = true): THREE.Group {
  const g = new THREE.Group()
  const buckets = new Map<string, typeof items>()
  for (const it of items) {
    const k = Math.floor(it.x / TILE) + ',' + Math.floor(it.z / TILE)
    const b = buckets.get(k)
    if (b) b.push(it)
    else buckets.set(k, [it])
  }
  const m4 = new THREE.Matrix4(),
    q = new THREE.Quaternion(),
    up = new THREE.Vector3(0, 1, 0),
    p = new THREE.Vector3(),
    s = new THREE.Vector3()
  for (const list of buckets.values()) {
    const im = new THREE.InstancedMesh(geo, mat, list.length)
    list.forEach((it, i) => {
      q.setFromAxisAngle(up, it.ry)
      im.setMatrixAt(i, m4.compose(p.set(it.x, it.y, it.z), q, s.set(it.sx, it.sy, it.sz)))
      if (it.color) im.setColorAt(i, it.color)
    })
    im.instanceMatrix.needsUpdate = true
    if (im.instanceColor) im.instanceColor.needsUpdate = true
    im.computeBoundingSphere()
    im.castShadow = shadow
    im.receiveShadow = true
    g.add(im)
  }
  return g
}

export interface FuelStop {
  x: number
  z: number
  name: string
}
export interface Landmark {
  name: string
  x: number
  z: number
  y: number
  kind: string
}

export interface PropsResult {
  group: THREE.Group
  fuelStops: FuelStop[]
  landmarks: Landmark[]
  /** street-lamp head positions, flat [x, y, z, ...] */
  lamps: number[]
  update: (dt: number, time: number, night: number, camX: number, camZ: number, signalPhase: (n: number) => void) => void
}

/** painted leaf-cluster / needle-spray textures (near-white so the per-instance green tint colours them) */
const leafTex = new Map<string, THREE.CanvasTexture>()
export function leafTexture(kind: 'leaf' | 'needle'): THREE.CanvasTexture {
  let t = leafTex.get(kind)
  if (t) return t
  const S = kind === 'leaf' ? 512 : 256
  const [cv, g] = makeCanvas(S, S)
  g.clearRect(0, 0, S, S)
  const r = mulberry(kind === 'leaf' ? 11 : 23)
  const lum = (l: number) => `hsl(${88 + r() * 22},${14 + r() * 12}%,${l}%)`
  if (kind === 'leaf') {
    // a leafy twig cluster: many overlapping leaves fanning out from the middle, dark ones behind, bright ones in front
    // twigs first: leaves sit in small groups along them, which leaves natural gaps
    const tw: [number, number][] = []
    for (let i = 0; i < 46; i++) {
      const a = r() * Math.PI * 2,
        d = Math.pow(r(), 0.55) * S * 0.4
      tw.push([S / 2 + Math.cos(a) * d, S / 2 + Math.sin(a) * d])
    }
    for (let pass = 0; pass < 3; pass++)
      for (const [tx, ty] of tw)
        for (let i = 0; i < 11; i++) {
          const a = r() * Math.PI * 2,
            d = Math.sqrt(r()) * 40
          const L = 20 + r() * 15
          g.save()
          g.translate(tx + Math.cos(a) * d, ty + Math.sin(a) * d)
          g.rotate(r() * Math.PI * 2)
          g.fillStyle = lum(pass === 0 ? 26 + r() * 12 : pass === 1 ? 48 + r() * 18 : 68 + r() * 26)
          g.beginPath()
          g.moveTo(-L * 0.5, 0)
          g.quadraticCurveTo(0, -L * 0.42, L * 0.5, 0)
          g.quadraticCurveTo(0, L * 0.42, -L * 0.5, 0)
          g.fill()
          g.restore()
        }
  } else {
    // a conifer branch: central stem with short needle tufts to both sides
    for (let pass = 0; pass < 2; pass++)
      for (let i = 0; i < 46; i++) {
        const t = i / 45
        const y = S * 0.04 + t * S * 0.92
        const reach = (1 - t * 0.55) * S * 0.46
        for (const sd of [-1, 1]) {
          g.save()
          g.translate(S / 2, y)
          g.rotate(sd * (0.55 + r() * 0.25) + Math.PI / 2 * 0)
          g.strokeStyle = lum(pass ? 70 + r() * 28 : 36 + r() * 14)
          g.lineWidth = pass ? 3 : 4.5
          for (let k = 0; k < 5; k++) {
            g.beginPath()
            g.moveTo(0, 0)
            g.lineTo(sd * reach * (0.45 + r() * 0.55), (k - 2) * 3.2 + (r() - 0.5) * 4)
            g.stroke()
          }
          g.restore()
        }
      }
    g.strokeStyle = 'rgba(60,45,30,0.9)'
    g.lineWidth = 3
    g.beginPath()
    g.moveTo(S / 2, 0)
    g.lineTo(S / 2, S)
    g.stroke()
  }
  const tex = new THREE.CanvasTexture(cv)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  tex.generateMipmaps = true
  leafTex.set(kind, tex)
  return tex
}

/** crown built from crossed foliage cards (2 triangles each): soft leafy silhouette at a tiny triangle cost */
class CardBuilder {
  pos: number[] = []
  nor: number[] = []
  uv: number[] = []
  col: number[] = []
  idx: number[] = []
  private m = new THREE.Matrix4()
  private q = new THREE.Quaternion()
  private e = new THREE.Euler()
  /** card of w x h centred at c, rotated by (pitch,yaw,roll); normals bend outward from `from` */
  add(cx: number, cy: number, cz: number, w: number, h: number, yaw: number, pitch: number, roll: number, shade: number, from: [number, number, number], pivotEdge = false) {
    this.e.set(pitch, yaw, roll, 'YXZ')
    this.q.setFromEuler(this.e)
    this.m.compose(new THREE.Vector3(cx, cy, cz), this.q, new THREE.Vector3(1, 1, 1))
    const x0 = pivotEdge ? 0 : -w / 2,
      x1 = pivotEdge ? w : w / 2
    const corners: [number, number, number, number][] = [
      [x0, -h / 2, 0, 0],
      [x1, -h / 2, 1, 0],
      [x1, h / 2, 1, 1],
      [x0, h / 2, 0, 1],
    ]
    const base = this.pos.length / 3
    for (const [lx, ly, u, v] of corners) {
      const P = new THREE.Vector3(lx, ly, 0).applyMatrix4(this.m)
      this.pos.push(P.x, P.y, P.z)
      const n = new THREE.Vector3(P.x - from[0], P.y - from[1] + 0.35, P.z - from[2]).normalize()
      this.nor.push(n.x, n.y, n.z)
      this.uv.push(u, v)
      const l = Math.min(1.1, Math.max(0.5, shade * (0.7 + 0.32 * Math.min(1, Math.max(0, (P.y + 1) / 2)))))
      this.col.push(l, l, l)
    }
    this.idx.push(base, base + 1, base + 2, base, base + 2, base + 3)
  }
  build() {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3))
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3))
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2))
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3))
    g.setIndex(this.idx)
    return g
  }
}
export function crownGeometry(kind: 'round' | 'pine' | 'popl', lite: boolean): THREE.BufferGeometry {
  const b = new CardBuilder()
  const r = mulberry(kind === 'round' ? 5 : kind === 'pine' ? 6 : 7)
  if (kind === 'round') {
    const N = lite ? 16 : 40
    for (let i = 0; i < N; i++) {
      // golden-angle shell so cards cover the sphere evenly, a few pulled inside for depth
      const t = (i + 0.5) / N
      const y = 1 - 2 * t
      const rad = Math.sqrt(1 - y * y)
      const th = i * 2.399963
      const d = i % 4 === 3 ? 0.4 : 0.78 + r() * 0.12
      const x = Math.cos(th) * rad * d,
        z = Math.sin(th) * rad * d
      const yy = y * d * 0.88
      b.add(x, yy, z, 1.0 + r() * 0.4, 0.95 + r() * 0.35, th + Math.PI / 2 + (r() - 0.5) * 0.9, -Math.asin(y) * 0.75 + (r() - 0.5) * 0.7, (r() - 0.5) * 1.2, 0.8 + r() * 0.3, [0, 0, 0])
    }
  } else if (kind === 'popl') {
    const N = lite ? 10 : 18
    for (let i = 0; i < N; i++) {
      const t = i / (N - 1)
      const y = -0.95 + t * 1.9
      const rad = 0.5 * (1 - 0.55 * Math.pow(Math.abs(t * 2 - 1), 1.6)) * (0.6 + 0.4 * r())
      const th = i * 2.399963
      b.add(Math.cos(th) * rad * 0.5, y, Math.sin(th) * rad * 0.5, 0.9 + r() * 0.3, 1.0 + r() * 0.4, th + Math.PI / 2 + (r() - 0.5) * 0.8, (r() - 0.5) * 0.5, (r() - 0.5) * 0.9, 0.8 + r() * 0.3, [0, y, 0])
    }
  } else {
    // conifer: tiers of drooping branch sprays around the trunk, narrowing to a tip
    const tiers = lite ? 4 : 6
    for (let i = 0; i < tiers; i++) {
      const t = i / (tiers - 1)
      const y = 0.06 + t * 0.78
      const reach = 1.0 - t * 0.78
      const n = lite ? 4 : 6 - Math.floor(t * 2)
      for (let k = 0; k < n; k++) {
        const th = (k / n) * Math.PI * 2 + i * 0.7 + r() * 0.3
        b.add(0, y, 0, reach * 1.25, reach * 0.8, -th + Math.PI / 2, 0.5 + r() * 0.2, 0, 0.75 + r() * 0.3, [0, y - 0.2, 0], true)
      }
    }
    b.add(0, 0.97, 0, 0.3, 0.35, 0, 0, 0, 1, [0, 0.8, 0])
    b.add(0, 0.97, 0, 0.3, 0.35, Math.PI / 2, 0, 0, 1, [0, 0.8, 0])
  }
  return b.build()
}

const leafMats: THREE.MeshStandardMaterial[] = []
/** alpha to coverage: edges of leaves are smoothed by the samples of the picture buffer, which has to have some */
export function smoothLeaves(on: boolean) {
  for (const m of leafMats)
    if (m.alphaToCoverage !== on) {
      m.alphaToCoverage = on
      m.needsUpdate = true
    }
}
export function leafMaterial(map: THREE.Texture): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ map, roughness: 0.85, vertexColors: true, side: THREE.DoubleSide, alphaTest: 0.42 })
  leafMats.push(m)
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = shared.uTime
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vec4 iw = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        float gust = 0.75 + 0.45 * sin(uTime * 0.37 + iw.x * 0.013 + iw.z * 0.009);
        float sway = (sin(uTime * 1.5 + iw.x * 0.31 + iw.z * 0.23) * 0.11 + sin(uTime * 3.1 + iw.x * 0.7) * 0.035) * gust;
        transformed.x += sway * (position.y + 1.0);
        transformed.z += sway * 0.6 * (position.y + 1.0);
        float ph = position.x * 6.1 + position.y * 4.7 + position.z * 5.3 + iw.x * 0.5;
        transformed += vec3(sin(uTime * 5.3 + ph), sin(uTime * 4.1 + ph * 1.3) * 0.6, cos(uTime * 4.7 + ph * 0.8)) * 0.04 * gust;`,
      )
    // cards are double sided but the baked crown normals are right from both sides: do not flip them
    sh.uniforms.uNight = shared.uNight
    sh.uniforms.uLfSunD = shared.uSunDir
    sh.uniforms.uLfSunC = shared.uSunCol
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uNight; uniform vec3 uLfSunD, uLfSunC;')
      // a leaf is thin: with the sun behind it the light comes through, yellower than it went in
      .replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
        { float lfB = max(dot(-normalize(vViewPosition), (viewMatrix * vec4(uLfSunD, 0.0)).xyz), 0.0);
          float lfS = 0.6;
        #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS == 3
          lfS = 0.3 + 0.7 * csmLit;
        #endif
          reflectedLight.directDiffuse += diffuseColor.rgb * vec3(1.25, 1.2, 0.45) * uLfSunC * (0.05 + 0.35 * lfB * lfB * lfB) * lfS; }`,
      )
      .replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0'))
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * uNight * vec3(0.16, 0.22, 0.34);')
  }
  return m
}

export async function buildProps(world: WorldData, hf: Heightfield, graph: NavGraph, roadIndex: RoadIndex, bIndex: BuildingIndex, bHeights: number[], bBase: number[], keepOut?: (x: number, z: number) => boolean, skipPois?: Set<PoiData>): Promise<PropsResult> {
  const group = new THREE.Group()
  const rnd = mulberry(99)
  const lakeOrIn = (x: number, z: number, m: number) => hf.inLake(x, z, 8) || bIndex.insideAny(x, z, m)
  const fuelStops: FuelStop[] = []
  const landmarks: Landmark[] = []

  // ---------- trees ----------
  type Inst = { x: number; y: number; z: number; sx: number; sy: number; sz: number; ry: number; color?: THREE.Color }
  const round: Inst[] = [],
    pine: Inst[] = [],
    popl: Inst[] = [],
    trunks: Inst[] = []
  const greens = ['#4f7a35', '#5d8a3c', '#6b9444', '#44702f', '#7a8f3e', '#5a7d3a', '#86963f']
  const pines = ['#2f5a34', '#35633a', '#2a4f30']
  let count = 0
  const MAX = 15000
  const addTree = (x: number, z: number, kind: 'round' | 'pine' | 'popl', scale: number) => {
    if (count++ > MAX || hf.inLake(x, z, 6)) return
    const y = hf.at(x, z)
    bIndex.addSolid(circlePoly(x, z, 0.3 * scale + 0.05, 6), -2)
    const col = new THREE.Color(kind === 'pine' ? pines[Math.floor(rnd() * pines.length)] : greens[Math.floor(rnd() * greens.length)])
    col.multiplyScalar(0.85 + rnd() * 0.3)
    const h = (kind === 'popl' ? 11 : kind === 'pine' ? 8 : 6.5) * scale
    trunks.push({ x, y, z, sx: scale, sy: h * 0.5, sz: scale, ry: 0 })
    const ry = rnd() * 6.28
    if (kind === 'round') round.push({ x, y: y + h * 0.62, z, sx: 2.6 * scale, sy: 2.3 * scale, sz: 2.6 * scale, ry, color: col })
    else if (kind === 'pine') pine.push({ x, y: y + h * 0.18, z, sx: 2.3 * scale, sy: h * 0.9, sz: 2.3 * scale, ry, color: col })
    else popl.push({ x, y: y + h * 0.58, z, sx: 1.3 * scale, sy: h * 0.5, sz: 1.3 * scale, ry, color: col })
  }
  const dens: Record<string, number> = { forest: 1 / 110, park: 1 / 75, cemetery: 1 / 220, grass: 1 / 2400, farm: 1 / 2600, scrub: 1 / 600 }
  for (const a of world.areas) {
    await pause()
    const d = dens[a.t]
    if (!d) continue
    let x0 = 1e9,
      z0 = 1e9,
      x1 = -1e9,
      z1 = -1e9
    for (let i = 0; i < a.p.length; i += 2) {
      x0 = Math.min(x0, a.p[i])
      x1 = Math.max(x1, a.p[i])
      z0 = Math.min(z0, a.p[i + 1])
      z1 = Math.max(z1, a.p[i + 1])
    }
    const area = (x1 - x0) * (z1 - z0)
    const tries = Math.min(1600, Math.floor(area * d * 1.6))
    for (let i = 0; i < tries; i++) {
      const x = x0 + rnd() * (x1 - x0),
        z = z0 + rnd() * (z1 - z0)
      if (!pointInPoly(a.p, x, z)) continue
      if (roadIndex.clearance(x, z, 6) < 2.5 || lakeOrIn(x, z, 3)) continue
      if (a.t === 'park' && keepOut?.(x, z)) continue
      const r = rnd()
      addTree(x, z, a.t === 'scrub' ? 'round' : a.t === 'forest' && r < 0.45 ? 'pine' : r > 0.85 ? 'popl' : 'round', a.t === 'scrub' ? 0.35 + rnd() * 0.3 : 0.75 + rnd() * 0.6)
    }
  }
  for (const r of world.roads) {
    await pause()
    if (r.c < 2 || r.c > 4 || r.u) continue
    const step = r.c === 4 ? 21 : 15
    let carry = rnd() * step
    for (let i = 0; i + 3 < r.p.length; i += 2) {
      const x0 = r.p[i],
        z0 = r.p[i + 1],
        dx = r.p[i + 2] - x0,
        dz = r.p[i + 3] - z0
      const len = Math.hypot(dx, dz)
      if (len < 0.1) continue
      const tx = dx / len,
        tz = dz / len
      for (let s = carry; s < len; s += step) {
        for (const side of [-1, 1]) {
          if (rnd() < 0.5) continue
          const off = side * (r.w / 2 + 2.9 + rnd() * 0.6)
          const x = x0 + tx * s - tz * off,
            z = z0 + tz * s + tx * off
          if (roadIndex.clearance(x, z, 8) < 1.6 || lakeOrIn(x, z, 2.5)) continue
          addTree(x, z, rnd() < 0.3 ? 'popl' : 'round', 0.65 + rnd() * 0.45)
        }
      }
      carry = (carry + Math.ceil((len - carry) / step) * step) - len
      if (carry < 0) carry = 0
    }
  }
  const lite = typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: coarse)').matches
  const crownRound = crownGeometry('round', lite)
  const crownPine = crownGeometry('pine', lite)
  const crownPopl = crownGeometry('popl', lite)
  const leaf = leafMaterial(leafTexture('leaf'))
  const leafPine = leafMaterial(leafTexture('needle'))
  const trunkMat = new THREE.MeshStandardMaterial({ color: '#5c4630', roughness: 0.95 })
  trunkMat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = shared.uTime
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;').replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      vec4 iw = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
      float gust = 0.75 + 0.45 * sin(uTime * 0.37 + iw.x * 0.013 + iw.z * 0.009);
      float sway = (sin(uTime * 1.5 + iw.x * 0.31 + iw.z * 0.23) * 0.11 + sin(uTime * 3.1 + iw.x * 0.7) * 0.035) * gust;
      transformed.x += sway * position.y * 0.5;
      transformed.z += sway * 0.6 * position.y * 0.5;`,
    )
  }
  await pause()
  group.add(chunked(trunks, new THREE.CylinderGeometry(0.16, 0.26, 2, 6).translate(0, 1, 0), trunkMat, false))
  // trunk geometry is 2 tall -> sy = h*0.5 gives height h
  await pause()
  group.add(chunked(round, crownRound, leaf))
  await pause()
  group.add(chunked(pine, crownPine, leafPine))
  await pause()
  group.add(chunked(popl, crownPopl, leaf))

  // ---------- street lamps + glow ----------
  const poles: Inst[] = [],
    heads: Inst[] = [],
    glows: Inst[] = []
  const lamps: number[] = []
  for (const r of world.roads) {
    await pause()
    if (r.c > 4 || r.u || (r.c === 4 && !r.n)) continue
    const step = r.c <= 1 ? 20 : r.c <= 3 ? 24 : 32
    let side = 1
    let acc = rnd() * step
    for (let i = 0; i + 3 < r.p.length; i += 2) {
      const x0 = r.p[i],
        z0 = r.p[i + 1],
        dx = r.p[i + 2] - x0,
        dz = r.p[i + 3] - z0
      const len = Math.hypot(dx, dz)
      if (len < 0.1) continue
      const tx = dx / len,
        tz = dz / len
      let s = acc
      while (s < len) {
        const off = side * (r.w / 2 + 2.2) // beyond the road index half-width (sidewalk) so lamps are not rejected
        const x = x0 + tx * s - tz * off,
          z = z0 + tz * s + tx * off
        side = -side
        if (!lakeOrIn(x, z, 0.8) && roadIndex.clearance(x, z, 6) > 0.4) {
          const y = hf.at(x, z)
          const H = r.c <= 1 ? 9.5 : 8
          const ry = Math.atan2(-tz * side, tx * side)
          bIndex.addSolid(circlePoly(x, z, 0.3, 6))
          poles.push({ x, y, z, sx: 1, sy: H, sz: 1, ry })
          heads.push({ x, y: y + H, z, sx: 1, sy: 1, sz: 1, ry })
          lamps.push(x, y + H, z)
          glows.push({ x, y: y + 0.38, z, sx: 1, sy: 1, sz: 1, ry: 0 })
        }
        s += step
      }
      acc = s - len
    }
  }
  const poleMat = new THREE.MeshStandardMaterial({ color: '#4a4e55', roughness: 0.6, metalness: 0.5 })
  await pause()
  group.add(chunked(poles, new THREE.CylinderGeometry(0.07, 0.12, 1, 6).translate(0, 0.5, 0), poleMat, false))
  const headGeo = new THREE.BoxGeometry(0.5, 0.18, 1.5).translate(0, 0.05, 0.6)
  const headMat = new THREE.MeshStandardMaterial({ color: '#cccccc', roughness: 0.5 })
  headMat.onBeforeCompile = (sh) => {
    sh.uniforms.uNight = shared.uNight
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uNight;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance = vec3(1.0, 0.8, 0.5) * uNight * 6.0;')
  }
  await pause()
  group.add(chunked(heads, headGeo, headMat, false))
  const [gc, gx] = makeCanvas(128, 128)
  // the pattern a street lamp really throws: two wide wings from the ribbed glass, a darker foot below it, uneven rings
  const cookie = gx.createImageData(128, 128)
  for (let j = 0; j < 128; j++)
    for (let i = 0; i < 128; i++) {
      const u = i / 63.5 - 1,
        v = j / 63.5 - 1,
        r = Math.hypot(u, v),
        a = Math.atan2(v, u)
      const wing = Math.exp(-(((Math.abs(u) - 0.3) / 0.34) ** 2) - (v / 0.42) ** 2)
      const rings = 1 + 0.1 * Math.sin(r * 34) + 0.07 * Math.sin(a * 18 + r * 5)
      const l = (0.62 * Math.exp(-r * r * 5) + 0.55 * wing) * rings * Math.max(0, 1 - r) ** 0.6
      cookie.data.set([255, 196 + 20 * (1 - r), 120 + 34 * (1 - r), 255 * Math.min(0.92, l)], (j * 128 + i) * 4)
    }
  gx.putImageData(cookie, 0, 0)
  const glowTex = new THREE.CanvasTexture(gc)
  const glowMat = new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })
  const glowGroup = chunked(glows, new THREE.PlaneGeometry(15, 15).rotateX(-Math.PI / 2), glowMat, false)
  glowGroup.traverse((o) => ((o as THREE.Mesh).receiveShadow = false))
  group.add(glowGroup)

  // ---------- street name plates ----------
  const plates: { mesh: THREE.Mesh | null; x: number; y: number; z: number; ry: number; n: string }[] = []
  // one face for each direction, so the name never reads backwards
  const plateGeo = mergeGeometries([new THREE.PlaneGeometry(2.4, 0.6).translate(0, 0, 0.012), new THREE.PlaneGeometry(2.4, 0.6).rotateY(Math.PI).translate(0, 0, -0.012)])!
  const platePoles: Inst[] = []
  const seen = new Map<string, { x: number; z: number }[]>()
  for (const r of world.roads) {
    await pause()
    if (!r.n || r.c > 4 || r.u) continue
    for (let i = 0; i + 3 < r.p.length; i += 2) {
      const x0 = r.p[i],
        z0 = r.p[i + 1],
        dx = r.p[i + 2] - x0,
        dz = r.p[i + 3] - z0
      const len = Math.hypot(dx, dz)
      if (len < 18) continue
      const mx = x0 + dx / 2,
        mz = z0 + dz / 2
      const list = seen.get(r.n) ?? []
      if (list.some((q) => Math.hypot(q.x - mx, q.z - mz) < (r.c <= 3 ? 230 : 320))) continue
      list.push({ x: mx, z: mz })
      seen.set(r.n, list)
      const tx = dx / len,
        tz = dz / len
      const off = r.w / 2 + 1.8
      const x = mx - tz * off,
        z = mz + tx * off
      if (lakeOrIn(x, z, 1)) continue
      const y = hf.at(x, z)
      platePoles.push({ x, y, z, sx: 0.55, sy: 3.1, sz: 0.55, ry: 0 })
      // thousands of streets: the lettering itself is only made while somebody is near enough to read it
      plates.push({ mesh: null, x, y: y + 3.1, z, ry: Math.atan2(tx, tz), n: r.n })
    }
  }
  await pause()
  group.add(chunked(platePoles, new THREE.CylinderGeometry(0.05, 0.05, 1, 5).translate(0, 0.5, 0), poleMat, false))

  // ---------- traffic signals ----------
  const lights = buildSignals(graph, hf)
  group.add(lights.group)

  // ---------- POI signage ----------
  const poiSigns: { mesh: THREE.Object3D; x: number; z: number; far: number }[] = []
  const signGeo = new THREE.PlaneGeometry(1, 0.25)
  const nameCount = new Map<string, number>()
  const ground = new THREE.MeshStandardMaterial({ color: '#8c8f93', roughness: 0.8 })
  const addFuel = (poi: PoiData) => {
    const br = brandFor(poi.n, 'fuel')
    const near = roadIndex.nearest(poi.x, poi.z, 45)
    const ang = near ? Math.atan2(near.tx, near.tz) : 0
    // push the forecourt back from the carriageway
    let cx = poi.x,
      cz = poi.z
    if (near && near.d < near.hw + 9) {
      const nx = (poi.x - near.x) / (near.d || 1),
        nz = (poi.z - near.z) / (near.d || 1)
      const push = near.hw + 9 - near.d
      cx += nx * push
      cz += nz * push
    }
    if (bIndex.insideAny(cx, cz, 6)) return false
    const y = hf.at(cx, cz)
    const g = new THREE.Group()
    g.position.set(cx, y, cz)
    g.rotation.y = ang
    const slab = new THREE.Mesh(new THREE.BoxGeometry(24, 0.12, 18), ground)
    slab.position.y = 0.18
    slab.receiveShadow = true
    g.add(slab)
    const roof = new THREE.Mesh(new THREE.BoxGeometry(16, 0.5, 10), new THREE.MeshStandardMaterial({ color: '#e9ecef', roughness: 0.5 }))
    roof.position.y = 5.4
    roof.castShadow = true
    g.add(roof)
    const band = new THREE.Mesh(new THREE.BoxGeometry(16.1, 0.55, 10.1), new THREE.MeshStandardMaterial({ color: br.bg, emissive: br.bg, emissiveIntensity: 0.25, roughness: 0.5 }))
    band.position.y = 5.1
    g.add(band)
    const light = new THREE.Mesh(new THREE.PlaneGeometry(14, 8), new THREE.MeshBasicMaterial({ color: '#fff6dd', toneMapped: false }))
    light.rotation.x = Math.PI / 2
    light.position.y = 5.1
    g.add(light)
    for (const [px, pz] of [
      [-6, -3.5],
      [6, -3.5],
      [-6, 3.5],
      [6, 3.5],
    ]) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.5, 5.2, 0.5), new THREE.MeshStandardMaterial({ color: '#d8dbdf', roughness: 0.5 }))
      p.position.set(px, 2.7, pz)
      p.castShadow = true
      g.add(p)
    }
    for (const px of [-3, 3]) {
      const pump = new THREE.Mesh(new THREE.BoxGeometry(0.7, 1.5, 0.5), new THREE.MeshStandardMaterial({ color: br.bg, roughness: 0.4 }))
      pump.position.set(px, 0.95, 0)
      g.add(pump)
    }
    // pylon with the real brand plate
    const pylon = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.25, 9, 8), poleMat)
    pylon.position.set(-11.5, 4.5, 8)
    g.add(pylon)
    const plate = new THREE.Mesh(signGeo, signMaterial(poi.n, 'fuel'))
    plate.scale.set(5.5, 5.5, 1)
    plate.position.set(-11.5, 9.6, 8)
    g.add(plate)
    group.add(g)
    fuelStops.push({ x: cx, z: cz, name: poi.n })
    return true
  }

  for (const poi of world.pois) {
    await pause()
    if (skipPois?.has(poi)) continue
    const br = brandFor(poi.n, poi.k)
    if ((poi.k === 'fuel' || br.fuel) && addFuel(poi)) continue
    if (['atm', 'parking', 'bench', 'place_of_worship', 'police', 'townhall', 'post_office'].includes(poi.k) && !/ptt|belediye|emniyet/i.test(poi.n)) {
      if (poi.k === 'atm' || poi.k === 'parking') continue
    }
    // squares have their name stone, stops their own sign
    if (poi.m || poi.k === 'square' || poi.k === 'platform') continue
    const dup = (nameCount.get(poi.n) ?? 0) + 1
    nameCount.set(poi.n, dup)
    // find the facade facing the street
    let bi = bIndex.findAt(poi.x, poi.z)
    if (bi < 0) bi = bIndex.nearestBuilding(poi.x, poi.z, 22)
    if (bi < 0) {
      // free-standing pole sign facing the road
      const near = roadIndex.nearest(poi.x, poi.z, 40)
      if (!near || near.d > 35) continue
      const y = hf.at(poi.x, poi.z)
      const g = new THREE.Group()
      g.position.set(poi.x, y, poi.z)
      g.rotation.y = Math.atan2(near.tx, near.tz)
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 5, 6), poleMat)
      pole.position.y = 2.5
      g.add(pole)
      const plate = new THREE.Mesh(signGeo, signMaterial(poi.n, poi.k))
      plate.scale.set(4, 4, 1)
      plate.position.y = 5.2
      g.add(plate)
      group.add(g)
      g.visible = false
      poiSigns.push({ mesh: g, x: poi.x, z: poi.z, far: 220 })
      continue
    }
    const b = bIndex.buildings[bi]
    const n = b.p.length / 2
    let bestScore = 1e9,
      bi2 = -1
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n
      const ex = b.p[j * 2] - b.p[i * 2],
        ez = b.p[j * 2 + 1] - b.p[i * 2 + 1]
      const len = Math.hypot(ex, ez)
      if (len < 3.5) continue
      const mx = b.p[i * 2] + ex / 2,
        mz = b.p[i * 2 + 1] + ez / 2
      const cl = roadIndex.clearance(mx + (ez / len) * 1.2, mz - (ex / len) * 1.2, 40)
      const score = cl + 0.25 * Math.hypot(mx - poi.x, mz - poi.z) - len * 0.05
      if (score < bestScore) {
        bestScore = score
        bi2 = i
      }
    }
    if (bi2 < 0) continue
    const i = bi2,
      j = (i + 1) % n
    const ax = b.p[i * 2],
      az = b.p[i * 2 + 1],
      ex = b.p[j * 2] - ax,
      ez = b.p[j * 2 + 1] - az
    const len = Math.hypot(ex, ez)
    const tx = ex / len,
      tz = ez / len
    const nx = tz,
      nz = -tx
    const w = Math.min(Math.max(3, len * 0.8), 8.5)
    const t = Math.max(w / 2 + 0.3, Math.min(len - w / 2 - 0.3, (poi.x - ax) * tx + (poi.z - az) * tz))
    const stack = dup > 1 ? 0 : 0
    const px = ax + tx * t + nx * 0.14,
      pz = az + tz * t + nz * 0.14
    const gy = hf.at(px, pz)
    const hMax = bHeights[bi] - 1.3
    const hgt = Math.max(2.6, Math.min(4.4, hMax)) + stack
    const mesh = new THREE.Mesh(signGeo, signMaterial(poi.n, poi.k))
    mesh.scale.set(w, w, 1)
    mesh.position.set(px, gy + hgt, pz)
    mesh.rotation.y = Math.atan2(nx, nz)
    mesh.visible = false
    group.add(mesh)
    poiSigns.push({ mesh, x: px, z: pz, far: 260 })
  }

  // ---------- landmarks ----------
  const stone = new THREE.MeshStandardMaterial({ color: '#9b8c6e', roughness: 0.95, map: noiseTexture(256, 21) })
  stone.map!.repeat.set(4, 2)
  const castle = world.pois.find((p) => /harput kale/i.test(p.n)) ?? world.pois.find((p) => /kale\b/i.test(p.n) && /harput/i.test(p.n))
  if (castle) {
    const g = new THREE.Group()
    const cx = castle.x,
      cz = castle.z
    const N = 22
    const ring: [number, number][] = []
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2
      const r = 62 + 22 * Math.sin(a * 2 + 1) + 12 * Math.cos(a * 3)
      ring.push([cx + Math.cos(a) * r * 1.25, cz + Math.sin(a) * r * 0.8])
    }
    for (let i = 0; i < N; i++) {
      const [x0, z0] = ring[i],
        [x1, z1] = ring[(i + 1) % N]
      const len = Math.hypot(x1 - x0, z1 - z0)
      const hy = Math.min(hf.at(x0, z0), hf.at(x1, z1)) - 3
      const wall = new THREE.Mesh(new THREE.BoxGeometry(3, 12, len), stone)
      wall.position.set((x0 + x1) / 2, hy + 6, (z0 + z1) / 2)
      wall.rotation.y = Math.atan2(x1 - x0, z1 - z0)
      wall.castShadow = wall.receiveShadow = true
      g.add(wall)
      if (i % 2 === 0) {
        const tower = new THREE.Mesh(new THREE.CylinderGeometry(4.6, 5.2, 17, 12), stone)
        tower.position.set(x0, hy + 8, z0)
        tower.castShadow = tower.receiveShadow = true
        g.add(tower)
        const top = new THREE.Mesh(new THREE.CylinderGeometry(5.2, 4.6, 1.2, 12), stone)
        top.position.set(x0, hy + 17.4, z0)
        g.add(top)
        bIndex.addSolid(circlePoly(x0, z0, 5, 10))
      }
      bIndex.addSolid(rectPoly(x0, z0, x1, z1, 1.6))
    }
    // keep tower + citadel keep in the middle
    const keep = new THREE.Mesh(new THREE.BoxGeometry(16, 22, 12), stone)
    keep.position.set(cx, hf.at(cx, cz) + 10, cz)
    keep.castShadow = true
    g.add(keep)
    bIndex.addSolid(rectPoly(cx - 8, cz, cx + 8, cz, 6.5))
    g.visible = false // the detailed castle model is built in signature.ts; these meshes are kept only for their collision footprints
    group.add(g)
    landmarks.push({ name: castle.n, x: cx, z: cz, y: hf.at(cx, cz), kind: 'castle' })
  }

  const notable = new Set(['university', 'college', 'hospital', 'stadium', 'mall', 'hotel', 'museum', 'attraction', 'theatre', 'townhall', 'castle', 'arts_centre', 'library', 'bus_station', 'courthouse', 'monument', 'memorial'])
  const labelled = new Set<string>()
  const labels: { s: THREE.Sprite; x: number; z: number }[] = []
  for (const p of world.pois) {
    await pause()
    if (!notable.has(p.k) && !/üniversite|kale|hastane|stadyum|müze|kule|meydan|anıt|avm/i.test(p.n)) continue
    if (labelled.has(p.n)) continue
    labelled.add(p.n)
    const s = textSprite(p.n, '#ffd166')
    const y = hf.at(p.x, p.z)
    s.position.set(p.x, y + 38, p.z)
    s.scale.set(26, 4.9, 1)
    s.visible = false
    group.add(s)
    labels.push({ s, x: p.x, z: p.z })
    if (!landmarks.some((l) => l.name === p.n)) landmarks.push({ name: p.n, x: p.x, z: p.z, y, kind: p.k })
  }

  let frame = 0
  const update: PropsResult['update'] = (dt, time, night, camX, camZ) => {
    glowMat.opacity = Math.min(1, night * 1.15)
    glowGroup.visible = night > 0.02
    frame++
    if (frame % 15 === 0) {
      for (const p of plates) {
        const d = (p.x - camX) ** 2 + (p.z - camZ) ** 2
        if (d < 150 * 150) {
          if (p.mesh) continue
          p.mesh = new THREE.Mesh(plateGeo, streetPlateMaterial(p.n))
          p.mesh.position.set(p.x, p.y, p.z)
          p.mesh.rotation.y = p.ry // face along the road
          group.add(p.mesh)
          p.mesh.updateMatrixWorld(true)
        } else if (p.mesh && d > 190 * 190) {
          group.remove(p.mesh)
          p.mesh = null
          if (!plates.some((q) => q.mesh && q.n === p.n)) dropPlate(p.n)
        }
      }
      for (const p of poiSigns) p.mesh.visible = (p.x - camX) ** 2 + (p.z - camZ) ** 2 < p.far * p.far
      for (const l of labels) l.s.visible = (l.x - camX) ** 2 + (l.z - camZ) ** 2 < 700 * 700
    }
    lights.update()
  }
  return { group, fuelStops, landmarks, lamps, update }
}

function circlePoly(x: number, z: number, r: number, n: number): number[] {
  const p: number[] = []
  for (let i = 0; i < n; i++) p.push(x + Math.cos((i / n) * 6.283) * r, z + Math.sin((i / n) * 6.283) * r)
  return p
}
function rectPoly(x0: number, z0: number, x1: number, z1: number, hw: number): number[] {
  const dx = x1 - x0,
    dz = z1 - z0
  const l = Math.hypot(dx, dz) || 1
  const nx = (-dz / l) * hw,
    nz = (dx / l) * hw
  return [x0 + nx, z0 + nz, x1 + nx, z1 + nz, x1 - nx, z1 - nz, x0 - nx, z0 - nz]
}

const cardMats = new Map<string, THREE.MeshStandardMaterial>()
const cardGeos = new Map<string, THREE.BufferGeometry>()
/** static (non-instanced) foliage for hand-modelled landmarks: same leaf cards, tinted */
export function cardFoliage(kind: 'round' | 'pine' | 'popl', hex: string): { geo: THREE.BufferGeometry; mat: THREE.MeshStandardMaterial } {
  const gk = kind
  let geo = cardGeos.get(gk)
  if (!geo) cardGeos.set(gk, (geo = crownGeometry(kind, false)))
  const mk = kind + hex
  let mat = cardMats.get(mk)
  if (!mat) {
    mat = new THREE.MeshStandardMaterial({ map: leafTexture(kind === 'pine' ? 'needle' : 'leaf'), color: hex, roughness: 0.85, side: THREE.DoubleSide, alphaTest: 0.42 })
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uNight = shared.uNight
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float uNight;')
        .replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0'))
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * uNight * vec3(0.16, 0.22, 0.34);')
    }
    cardMats.set(mk, mat)
  }
  return { geo, mat }
}
