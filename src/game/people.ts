import type { Rig } from './rig'
import { FACE_GLSL, faceRow, faceVec } from './face'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { bodyMaterial, type BodyKind } from '../graphics/bodyMaterials'
import { bodyPart } from './body'
import { kitMaterial } from './kit'
import { shared } from './shared'
import { ARM_A, BONE, BONES, HIP, SHOULDER, SHOULDER_F } from './skeleton'

/**
 * People with a skeleton. The bodies are sculpted ahead of time (scripts/people) and hang on 27 bones; everybody on the street is
 * drawn in one go per garment, and the graphics card bends each body with the bones of its owner, read from a texture.
 */
export type BodyMesh =
  | 'topM' | 'topF' | 'teeM' | 'teeF' | 'kitM' | 'jacket' | 'coat' | 'yelek' | 'kusak' | 'pantsM' | 'pantsF' | 'shoes' | 'handsM' | 'handsF' | 'armsM' | 'armsF'
  | 'headA' | 'headB' | 'headC' | 'headF' | 'headG' | 'hairA' | 'hairB' | 'hairC' | 'hairL' | 'hairT' | 'beard' | 'scarf' | 'cap' | 'kasket'
type Raw = { nv: number; ni: number; big: boolean; lo: number[]; sc: number[]; o: number[]; i: number }

let file: { head: Record<string, Raw[]>; buf: ArrayBuffer; at: number } | null = null
let loading: Promise<void> | null = null
/** fetched together with the city */
export const loadPeople = () =>
  (loading ??= fetch(import.meta.env.BASE_URL + 'data/people.bin?v=2')
    .then((r) => r.arrayBuffer())
    .then((buf) => {
      const n = new DataView(buf).getUint32(0, true)
      file = { head: JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), buf, at: 4 + n }
    }))
export const peopleReady = () => !!file

const geos = new Map<string, THREE.BufferGeometry>()
/** level 0 within arm's reach, 1 on this side of the street, 2 far away */
export function bodyMesh(n: BodyMesh, level: number): THREE.BufferGeometry {
  const key = n + level
  let g = geos.get(key)
  if (g) return g
  const f = file!
  const r = f.head[n][level]
  const pos = new Uint16Array(f.buf, f.at + r.o[0], r.nv * 4),
    col = new Uint8Array(f.buf, f.at + r.o[2], r.nv * 4)
  const P = new Float32Array(r.nv * 3),
    C = new Float32Array(r.nv * 3),
    A = new Uint8Array(r.nv)
  for (let v = 0; v < r.nv; v++) {
    for (let a = 0; a < 3; a++) {
      P[v * 3 + a] = r.lo[a] + pos[v * 4 + a] * r.sc[a]
      C[v * 3 + a] = (col[v * 4 + a] / 255) ** 2 * 6
    }
    A[v] = col[v * 4 + 3]
  }
  g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(P, 3))
  g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(f.buf, f.at + r.o[1], r.nv * 4), 4, true))
  g.setAttribute('color', new THREE.BufferAttribute(C, 3))
  g.setAttribute('aAux', new THREE.BufferAttribute(A, 1, true))
  g.setAttribute('aBone', new THREE.BufferAttribute(new Uint8Array(f.buf, f.at + r.o[3], r.nv * 4), 4))
  g.setAttribute('aWgt', new THREE.BufferAttribute(new Uint8Array(f.buf, f.at + r.o[4], r.nv * 4), 4, true))
  g.setIndex(new THREE.BufferAttribute(r.big ? new Uint32Array(f.buf, f.at + r.i, r.ni) : new Uint16Array(f.buf, f.at + r.i, r.ni), 1))
  g.userData.shared = true
  geos.set(key, g)
  return g
}

const EYE = [0.0315, 1.6105, 0.0718]
/** the triangles of a mesh whose middle passes the test */
function trim(b: THREE.BufferGeometry, keep: (x: number, y: number) => boolean): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry()
  for (const [k, a] of Object.entries(b.attributes)) g.setAttribute(k, a)
  const p = b.attributes.position,
    i = b.index!,
    out: number[] = []
  for (let t = 0; t < i.count; t += 3) {
    const v = [i.getX(t), i.getX(t + 1), i.getX(t + 2)]
    if (keep((p.getX(v[0]) + p.getX(v[1]) + p.getX(v[2])) / 3, (p.getY(v[0]) + p.getY(v[1]) + p.getY(v[2])) / 3)) out.push(...v)
  }
  g.setIndex(out)
  return g
}
/** eyeballs and lashes; aAux tells them apart */
function eyes(level: number): THREE.BufferGeometry {
  const pos: number[] = [],
    nor: number[] = [],
    aux: number[] = [],
    bone: number[] = [],
    wgt: number[] = []
  const add = (x: number, y: number, z: number, nx: number, ny: number, nz: number, a: number, b: number) => {
    pos.push(x, y, z)
    nor.push(nx, ny, nz)
    aux.push(a)
    bone.push(b, 0, 0, 0)
    wgt.push(1, 0, 0, 0)
  }
  const ball = new THREE.SphereGeometry(0.01345, level ? 10 : 28, level ? 5 : 18, 0, Math.PI * 2, 0, 1.45).rotateX(Math.PI / 2).toNonIndexed()
  const bp = ball.attributes.position
  for (const s of [-1, 1]) {
    for (let i = 0; i < bp.count; i++) {
      const x = bp.getX(i),
        y = bp.getY(i),
        z = bp.getZ(i),
        l = Math.hypot(x, y, z)
      // above the lid the ball draws back, or it would show through the crease
      const hid = Math.max(0, y - 0.0052 - s * x * 0.055)
      add(s * EYE[0] + x, EYE[1] + y, EYE[2] + z - Math.min(0.006, hid * 2.6), x / l, y / l, z / l, 1, BONE.head)
    }
    if (level > 0) continue
    // lashes: fine wedges along both lids, longer towards the temple
    for (const up of [1, -1]) {
      const n = up > 0 ? 46 : 20
      for (let i = 0; i < n; i++) {
        const u = -0.0125 + (0.0262 * (i + 0.5)) / n
        const v = up > 0 ? 0.0039 * Math.max(0, 1 - (u / 0.0152) ** 2) ** 0.72 : -0.0037 * Math.max(0, 1 - ((u - 0.0016) / 0.0152) ** 2) ** 1.1
        const yy = v + u * 0.055
        const z = Math.sqrt(Math.max(0, 0.0144 ** 2 - u * u - yy * yy))
        const len = (up > 0 ? 0.0052 : 0.0022) * (0.75 + 0.4 * (u / 0.0152 + 0.5)) * (0.85 + 0.3 * Math.abs(Math.sin(i * 7.3)))
        const w = up > 0 ? 0.00034 : 0.00018
        const bx = s * (EYE[0] + u),
          by = EYE[1] + yy,
          bz = EYE[2] + z
        const tx = bx + s * u * 0.32 * (len / 0.005) + s * 0.0007 * Math.sin(i * 3.1),
          ty = by + up * len * 0.62,
          tz = bz + len * 0.72
        const b = up > 0 ? BONE.lids : BONE.head
        add(bx - w, by, bz, 0, 0.4, 0.9, 0, b)
        add(bx + w, by, bz, 0, 0.4, 0.9, 0, b)
        add(tx, ty, tz, 0, 0.4, 0.9, 0, b)
        add(bx + w, by, bz, 0, 0.4, 0.9, 0, b)
        add(bx - w, by, bz, 0, 0.4, 0.9, 0, b)
        add(tx, ty, tz, 0, 0.4, 0.9, 0, b)
      }
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(new Array(pos.length).fill(1), 3))
  g.setAttribute('aAux', new THREE.Float32BufferAttribute(aux, 1))
  g.setAttribute('aBone', new THREE.Uint8BufferAttribute(bone, 4))
  g.setAttribute('aWgt', new THREE.Float32BufferAttribute(wgt, 4))
  return g
}

// ---- bones in a texture ------------------------------------------------------------------------------------------------
const HEAD = `
attribute vec4 aBone; attribute vec4 aWgt; attribute float aPed;
uniform highp sampler2D uBones; uniform float uTime;
vec4 pLoose() { return texelFetch(uBones, ivec2(${BONES * 3}, int(aPed + 0.5)), 0); }
mat4 pBone(float b) {
  int x = int(b + 0.5) * 3, y = int(aPed + 0.5);
  vec4 r0 = texelFetch(uBones, ivec2(x, y), 0), r1 = texelFetch(uBones, ivec2(x + 1, y), 0), r2 = texelFetch(uBones, ivec2(x + 2, y), 0);
  return mat4(r0.x, r1.x, r2.x, 0.0, r0.y, r1.y, r2.y, 0.0, r0.z, r1.z, r2.z, 0.0, r0.w, r1.w, r2.w, 1.0);
}
mat4 pSkin() {
  mat4 m = pBone(aBone.x) * aWgt.x;
  if (aWgt.y > 0.0) m += pBone(aBone.y) * aWgt.y;
  if (aWgt.z > 0.0) m += pBone(aBone.z) * aWgt.z;
  if (aWgt.w > 0.0) m += pBone(aBone.w) * aWgt.w;
  return m;
}`
/** how loosely a piece hangs, by its place on the standing body: 1 = free */
const SWAY: Record<string, string> = {
  hair: 'smoothstep(1.56, 1.36, position.y)',
  coat: 'max(smoothstep(0.98, 0.45, position.y), 0.5 * smoothstep(0.03, 0.0, abs(position.y - 0.85)) * smoothstep(0.2, 0.1, abs(position.x)))',
  knit: '0.42 * smoothstep(1.02, 0.84, position.y) * smoothstep(0.3, 0.2, abs(position.x))',
}
export function skinned<T extends THREE.Material>(m: T, bones: THREE.Texture, id: string): T {
  const before = m.onBeforeCompile
  const key = m.customProgramCacheKey()
  m.onBeforeCompile = (sh, r) => {
    before.call(m, sh, r)
    sh.uniforms.uBones = { value: bones }
    sh.uniforms.uTime = shared.uTime
    const own = id === 'face' || id === 'hair' || id === 'eye' || id === 'coat'
    if (own) {
      sh.uniforms.uFace = faceVec
      sh.uniforms.uFaceRow = faceRow
    }
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>' + HEAD + (own ? FACE_GLSL : ''))
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
vec3 objectNormalRest = objectNormal;${id === 'face' ? ' if (abs(aPed - uFaceRow) < 0.5) objectNormal = faceNormal(position, objectNormal);' : ''} mat4 pS = pSkin(); objectNormal = mat3(pS) * objectNormal;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
${id === 'face' ? `if (aMix.w < -1.5) { // the headscarf lies on a head without hair: what it covers draws in
  float cv = position.z > 0.0 ? smoothstep(0.86, 1.02, length(vec2(position.x / 0.056, (position.y - 1.592) / 0.0845))) : 1.0;
  transformed = mix(transformed, vec3(0.0, 1.6, -0.01) + (transformed - vec3(0.0, 1.6, -0.01)) * vec3(0.86, position.y > 1.6 ? 0.86 : 1.0, 0.86), cv); }` : ''}
${own ? `if (abs(aPed - uFaceRow) < 0.5) transformed = ${id === 'eye' ? 'eyeWarp' : 'faceWarp'}(transformed);` : ''}
${id === 'denim' ? 'transformed -= objectNormalRest * (0.006 * smoothstep(0.8, 0.84, position.y) + 0.05 * smoothstep(0.85, 0.875, position.y)); // the waistband stays under the shirt' : ''}
transformed = (${id === 'depth' ? 'pSkin()' : 'pS'} * vec4(transformed, 1.0)).xyz;${SWAY[id] ? `
{ // what hangs loose stays behind the body, swings after it and stirs in the wind
  vec4 lo = pLoose(); float k = ${SWAY[id]};
  if (k > 0.0) { float w = sin(uTime * 2.3 + lo.w + position.y * 21.0 + position.x * 9.0) + 0.5 * sin(uTime * 5.1 + lo.w * 3.0 + position.y * 47.0 + position.z * 20.0);
    transformed.xz += k * (lo.xy + vec2(w, sin(uTime * 1.7 + lo.w * 2.0 + position.y * 17.0)) * (0.006 + lo.z)); } }` : ''}`)
  }
  m.customProgramCacheKey = () => 'ped-' + id + '|' + key
  return m
}

/** trousers can end above the knee, with a second colour for the socks */
function shorts(m: THREE.MeshStandardMaterial) {
  const before = m.onBeforeCompile
  m.onBeforeCompile = (sh, r) => {
    before.call(m, sh, r)
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aMix;')
      .replace('#include <color_vertex>', '#include <color_vertex>\nif (aMix.w > 0.5) vColor.rgb = position.y > 0.57 ? vColor.rgb : position.y > 0.455 ? vec3(0.62, 0.35, 0.21) : color.rgb * aMix.rgb;')
  }
  m.customProgramCacheKey = () => 'shorts'
  return m
}

export interface Shot {
  mesh: THREE.InstancedMesh
  ped: THREE.InstancedBufferAttribute
  mix?: THREE.InstancedBufferAttribute
  n: number
}
const KIND: Record<BodyMesh, BodyKind> = {
  topM: 'knit', topF: 'knit', teeM: 'knit', teeF: 'knit', kitM: 'knit', jacket: 'coat', coat: 'coat', yelek: 'coat', kusak: 'coat', pantsM: 'denim', pantsF: 'denim', shoes: 'leather',
  handsM: 'skin', handsF: 'skin', armsM: 'skin', armsF: 'skin', headA: 'face', headB: 'face', headC: 'face', headF: 'face', headG: 'face', hairA: 'hair', hairB: 'hair', hairC: 'hair', hairL: 'hair', hairT: 'hair', beard: 'hair', scarf: 'coat', cap: 'coat', kasket: 'coat',
}
export const MESHES = Object.keys(KIND) as BodyMesh[]
/** kitT: the cut of the club shirt in plain cloth, worn under a jacket */
export type PartName = BodyMesh | 'eyes' | 'kitT' | 'biyik' | 'keci'

/** all the instanced garments, heads and hands of the people on the street */
export class Crowd {
  readonly rows: number
  private data: Float32Array
  private tex: THREE.DataTexture
  private shots = new Map<string, Shot>()
  row = 0
  constructor(
    group: THREE.Group,
    max: number,
    near: number,
  ) {
    this.rows = max
    const w = BONES * 3 + 1
    this.data = new Float32Array(w * max * 4)
    this.tex = new THREE.DataTexture(this.data, w, max, THREE.RGBAFormat, THREE.FloatType)
    this.tex.needsUpdate = true
    const mats = new Map<string, THREE.MeshStandardMaterial>()
    const depth = skinned(new THREE.MeshDepthMaterial({ depthPacking: THREE.BasicDepthPacking }), this.tex, 'depth')
    const matOf = (n: PartName) => {
      const k = n === 'eyes' ? 'eye' : n === 'biyik' || n === 'keci' ? 'hair' : n === 'kitM' ? 'kit' : n === 'kitT' ? 'knit' : n === 'pantsM' || n === 'pantsF' ? 'pants' : KIND[n]
      let m = mats.get(k)
      if (!m) {
        m = k === 'kit' ? bodyMaterial('knit', kitMaterial(bodyPart('torso', true), 'body')) : k === 'pants' ? bodyMaterial('denim') : bodyMaterial(k as BodyKind)
        if (k === 'pants') shorts(m)
        skinned(m, this.tex, k)
        mats.set(k, m)
      }
      return m
    }
    const add = (n: PartName, level: number, src: THREE.BufferGeometry) => {
      const cap = level === 0 ? near : max
      const g = new THREE.BufferGeometry()
      for (const [k, a] of Object.entries(src.attributes)) g.setAttribute(k, a)
      g.setIndex(src.index)
      const ped = new THREE.InstancedBufferAttribute(new Float32Array(cap), 1).setUsage(THREE.DynamicDrawUsage)
      g.setAttribute('aPed', ped)
      let mix: THREE.InstancedBufferAttribute | undefined
      if (n.startsWith('head') || n.startsWith('pants')) {
        mix = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(THREE.DynamicDrawUsage)
        g.setAttribute('aMix', mix)
      }
      const im = new THREE.InstancedMesh(g, matOf(n), cap)
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
      im.setColorAt(0, new THREE.Color(1, 1, 1))
      im.frustumCulled = false
      im.castShadow = n !== 'eyes'
      im.receiveShadow = true
      im.customDepthMaterial = depth
      im.count = 0
      im.visible = false
      im.name = n + level
      group.add(im)
      this.shots.set(n + level, { mesh: im, ped, mix, n: 0 })
    }
    for (const n of MESHES) for (const l of [0, 1, 2]) add(n, l, bodyMesh(n, l))
    for (const l of [0, 1]) add('eyes', l, eyes(l))
    for (const l of [0, 1, 2]) add('kitT', l, bodyMesh('kitM', l))
    // two cuts out of the full beard
    for (const l of [0, 1, 2]) {
      const b = bodyMesh('beard', l)
      add('biyik', l, trim(b, (x, y) => y > 1.5525 && Math.abs(x) < 0.033))
      add('keci', l, trim(b, (x, y) => Math.abs(x) < 0.03 && y > 0))
    }
  }
  begin() {
    this.row = 0
    for (const s of this.shots.values()) s.n = 0
  }
  /** takes the bones of the next person; returns their row, or -1 when the street is full */
  pose(bones: Float32Array, loose?: ArrayLike<number>): number {
    if (this.row >= this.rows) return -1
    const at = this.row * (BONES * 12 + 4)
    this.data.set(bones, at)
    if (loose) this.data.set(loose, at + BONES * 12)
    return this.row++
  }
  put(n: PartName, level: number, root: THREE.Matrix4, row: number, c: THREE.Color, mix?: THREE.Color, w = 0) {
    const s = this.shots.get(n + level)
    if (!s || s.n >= s.ped.count) return
    const i = s.n++
    s.mesh.setMatrixAt(i, root)
    s.mesh.setColorAt(i, c)
    s.ped.array[i] = row
    if (s.mix) s.mix.setXYZW(i, mix?.r ?? 0, mix?.g ?? 0, mix?.b ?? 0, w)
  }
  end() {
    for (const s of this.shots.values()) {
      const m = s.mesh
      m.count = s.n
      m.visible = s.n > 0
      if (!s.n) continue
      for (const [a, size] of [[m.instanceMatrix, 16], [m.instanceColor!, 3], [s.ped, 1], [s.mix, 4]] as [THREE.InstancedBufferAttribute | undefined, number][]) {
        if (!a) continue
        a.clearUpdateRanges()
        a.addUpdateRange(0, s.n * size)
        a.needsUpdate = true
      }
    }
    if (this.row) this.tex.needsUpdate = true
  }
}

// ---- movement ----------------------------------------------------------------------------------------------------------
/** joint angles over one stride, degrees, from heel strike to heel strike: as measured on walking and running people */
const curve = (pts: number[][]) => {
  const n = 64
  const out = new Float32Array(n)
  const at = (i: number) => {
    const k = ((i % pts.length) + pts.length) % pts.length
    return [pts[k][0] + Math.floor(i / pts.length) * 100, pts[k][1]]
  }
  for (let s = 0; s < n; s++) {
    const t = (s / n) * 100
    let i = -1
    while (at(i + 1)[0] <= t) i++
    const [t0, a0] = at(i - 1),
      [t1, a1] = at(i),
      [t2, a2] = at(i + 1),
      [t3, a3] = at(i + 2)
    const u = (t - t1) / (t2 - t1)
    const m1 = ((a2 - a0) / (t2 - t0)) * (t2 - t1),
      m2 = ((a3 - a1) / (t3 - t1)) * (t2 - t1)
    out[s] = (((2 * u ** 3 - 3 * u * u + 1) * a1 + (u ** 3 - 2 * u * u + u) * m1 + (-2 * u ** 3 + 3 * u * u) * a2 + (u ** 3 - u * u) * m2) * Math.PI) / 180
  }
  return (t: number) => {
    const f = (t - Math.floor(t)) * n
    const i = Math.floor(f)
    return out[i % n] + (out[(i + 1) % n] - out[i % n]) * (f - i)
  }
}
const WALK = {
  hip: curve([[0, 30], [10, 25], [20, 17], [30, 7], [40, -3], [50, -10], [60, -5], [70, 13], [80, 27], [90, 32]]),
  knee: curve([[0, 4], [8, 15], [15, 18], [25, 13], [38, 5], [48, 9], [58, 32], [66, 56], [73, 62], [80, 52], [90, 21], [96, 5]]),
  foot: curve([[0, 1], [6, -6], [12, -2], [25, 5], [40, 10], [47, 8], [55, -8], [62, -18], [70, -9], [80, 0], [92, 2]]),
}
const RUN = {
  hip: curve([[0, 34], [10, 30], [20, 16], [30, 0], [38, -9], [50, 2], [60, 22], [72, 44], [82, 50], [92, 42]]),
  knee: curve([[0, 20], [8, 34], [15, 42], [23, 36], [33, 20], [42, 28], [52, 58], [62, 92], [70, 102], [80, 76], [90, 34]]),
  foot: curve([[0, 4], [8, 14], [16, 22], [24, 14], [32, -8], [38, -22], [48, -14], [62, 0], [80, 5], [92, 6]]),
}
export interface ArmPose {
  x: number
  y: number
  z: number
  bend: number
}
export interface Pose {
  cyc: number // 0..1 through the stride
  walk: number // 0 standing .. 1 full steps
  run: number // 0 walking .. 1 running
  fem: boolean
  girth: number
  shoulder: number
  twist: number
  breath: number
  sway: number // weight on one leg while standing
  headX: number
  headY: number
  blink: number
  jaw: number
  curl: number // fingers, 0 relaxed .. 1 fist, right hand
  curlL: number
  arms: [ArmPose, ArmPose] // right, left
  short?: boolean // small steps (long coat)
  kick?: number
  sit?: boolean
  limp?: number // 0..1 lying down
  far?: boolean
  squat?: number // knees under the body, on the way up from the ground
  rig?: Rig // places to reach for
  /** width and height of the head: no two alike */
  hw?: number
  hh?: number
  /** wrists: bent, and turned palm up (right, left) */
  wrist?: [number, number]
  turn?: [number, number]
}
const M = () => new THREE.Matrix4()
const e = new THREE.Euler(),
  q = new THREE.Quaternion(),
  v = new THREE.Vector3(),
  one = new THREE.Vector3(1, 1, 1),
  L = M()
const loc = (x: number, y: number, z: number, rx: number, ry: number, rz: number) => L.compose(v.set(x, y, z), q.setFromEuler(e.set(rx, ry, rz, 'YXZ')), one)
const J = Array.from({ length: BONES }, M)
/** joints of the sculpted, standing body, inverted */
const binds = [SHOULDER, SHOULDER_F].map((sx) => {
  const b: THREE.Matrix4[] = []
  const at = (i: number, x: number, y: number, z: number) => (b[i] = M().makeTranslation(x, y, z))
  at(BONE.hips, 0, 0.95, 0)
  at(BONE.spine, 0, 1.05, 0)
  at(BONE.chest, 0, 1.18, 0)
  at(BONE.neck, 0, 1.45, -0.025)
  at(BONE.head, 0, 1.54, -0.012)
  at(BONE.lids, 0, EYE[1], EYE[2])
  at(BONE.jaw, 0, 1.585, 0.002)
  for (const i of [0, 1]) {
    const s = i ? 1 : -1
    at(BONE.clav + i, s * 0.03, 1.4, 0)
    const arm = (b[BONE.arm + i] = M().makeTranslation(s * sx, 1.375, 0).multiply(M().makeRotationZ(s * ARM_A)))
    const along = (y: number) => arm.clone().multiply(M().makeTranslation(0, y, 0))
    b[BONE.fore + i] = along(-0.31)
    b[BONE.hand + i] = along(-0.545)
    b[BONE.fing + i] = along(-0.65)
    b[BONE.tips + i] = along(-0.682)
    at(BONE.thigh + i, s * HIP, 0.93, 0)
    at(BONE.shin + i, s * HIP, 0.53, 0)
    at(BONE.foot + i, s * HIP, 0.085, 0)
    at(BONE.toe + i, s * HIP, 0.03, 0.115)
  }
  return b.map((m) => m.invert())
})
const foot = (th: number, kn: number, an: number) => {
  // lowest point of the foot below the hip joint, metres
  const a = th - kn // shin against the vertical
  const y = -0.4 * Math.cos(th) - 0.445 * Math.cos(a)
  const p = a + an
  const heel = y - 0.0785 * Math.cos(p) - 0.055 * Math.sin(p),
    ball = y - 0.0785 * Math.cos(p) + 0.115 * Math.sin(p)
  return Math.min(heel, ball)
}
/** works out the bones of one person; the 3x4 matrices land in `out`, the elbow and shoulder joints stay readable */
export const joints = J
const inv = M(),
  spot = new THREE.Vector3()
/**
 * Angles of a two-bone limb so that its end comes to the goal. `m` is the space the limb hangs in, `o` its root there; `bend` is the sign of
 * the joint in the middle and `ay` the way it points. Returns false when nothing is asked for.
 */
const limb = { x: 0, y: 0, z: 0, b: 0 }
function reach(m: THREE.Matrix4, ox: number, oy: number, oz: number, g: { x: number; y: number; z: number }, l1: number, l2: number, sign: number, ay: number | null) {
  spot.set(g.x, g.y, g.z).applyMatrix4(inv.copy(m).invert())
  const dx = spot.x - ox,
    dy = spot.y - oy,
    dz = spot.z - oz
  const d = Math.max(Math.abs(l1 - l2) + 0.06, Math.min(l1 + l2 - 0.008, Math.hypot(dx, dy, dz)))
  const b = sign * (Math.PI - Math.acos(Math.max(-1, Math.min(1, (l1 * l1 + l2 * l2 - d * d) / (2 * l1 * l2)))))
  const hy = -l1 - l2 * Math.cos(b),
    hz = -l2 * Math.sin(b)
  const Y = ay ?? Math.max(-1.1, Math.min(1.1, Math.atan2(dx, Math.max(0.12, dz)) * 0.6))
  const k = d / (Math.hypot(dx, dy, dz) || 1)
  const c = Math.cos(Y),
    s = Math.sin(Y)
  const ex = (dx * c - dz * s) * k,
    ez = (dx * s + dz * c) * k,
    ey = dy * k
  const az = Math.asin(Math.max(-0.98, Math.min(0.98, -ex / (hy || -1e-3))))
  const qy = hy * Math.cos(az)
  limb.x = Math.atan2(ez, ey) - Math.atan2(hz, qy)
  limb.x = Math.atan2(Math.sin(limb.x), Math.cos(limb.x))
  limb.y = Y
  limb.z = az
  limb.b = b
}
const mixA = (a: number, b: number, w: number) => a + (b - a) * w
export function solve(p: Pose, out: Float32Array): void {
  const rig = p.rig
  const w = p.walk,
    r = p.run
  const k = (p.short ? 0.62 : 1) * w
  const limp = p.limp ?? 0
  const T: number[] = [],
    K: number[] = [],
    A: number[] = []
  for (const i of [0, 1]) {
    const t = p.cyc + (i ? 0.5 : 0)
    const mix = (c: 'hip' | 'knee' | 'foot') => (r <= 0 ? WALK[c](t) : r >= 1 ? RUN[c](t) : WALK[c](t) * (1 - r) + RUN[c](t) * r)
    let hip = mix('hip') * k - 0.02 * (1 - w)
    let knee = mix('knee') * k * (p.short ? 1.1 : 1) + 0.05 * (1 - w)
    let ank = mix('foot') * k + 0.05 * (1 - w)
    // standing: one leg carries, the other is loose
    const loose = Math.max(0, (i ? 1 : -1) * p.sway) * (1 - w)
    hip += loose * 0.2
    knee += loose * 0.36
    ank += loose * 0.16
    if (p.sit) {
      hip = 1.5
      knee = 1.45
      ank = 0
    }
    if (p.kick && i === 0) {
      const f = Math.sin((1 - p.kick) * Math.PI)
      hip = -0.6 + 2 * f
      knee = 1.2 * (1 - f)
    }
    if (limp) {
      hip += (i ? 0.35 : 0.1) * limp
      knee += (i ? 0.75 : 0.25) * limp
      ank -= 0.4 * limp
    }
    if (p.squat) {
      hip += 1.5 * p.squat
      knee += (i ? 1.9 : 2.1) * p.squat
      ank += 0.45 * p.squat
    }
    T[i] = hip
    K[i] = knee
    A[i] = ank
  }
  // the hips ride on whichever foot is on the ground; running leaves it for a moment
  let y = 0.0785 + 0.855
  if (!p.sit && (!limp || p.squat)) {
    y = -Math.min(foot(T[0], K[0], A[0]), foot(T[1], K[1], A[1])) + 0.012
    if (r > 0) y += r * w * 0.035 * Math.max(0, Math.cos((p.cyc * 2 - 0.86) * Math.PI * 2))
  }
  if (p.sit) y = 0.55
  const c2 = p.cyc * Math.PI * 2
  const side = -Math.sin(c2) * w // the body moves over the foot that stands
  const g = p.girth
  const drop = Math.cos(c2 + 0.5) * w * (p.fem ? 0.075 : 0.045) - p.sway * (1 - w) * 0.07
  const turn = Math.cos(c2) * 0.09 * k
  // hips, spine, chest: they turn against each other
  let hx = side * 0.018 + p.sway * (1 - w) * -0.035,
    hy = y + 0.02,
    hz = 0
  const lean = rig?.lean ?? 0,
    roll = rig?.roll ?? 0
  if (rig?.hip) {
    hx = mixA(hx, rig.hip.x, rig.hip.w)
    hy = mixA(hy, rig.hip.y, rig.hip.w)
    hz = mixA(hz, rig.hip.z, rig.hip.w)
  }
  J[BONE.hips].copy(loc(hx, hy, hz, r * w * 0.1 + lean * 0.35, turn, drop + roll * 0.3))
  J[BONE.spine].multiplyMatrices(J[BONE.hips], loc(0, 0.1, 0, 0.02 + r * w * 0.04 + lean * 0.35, -turn * 0.9 + p.twist * 0.4, -drop * 0.75 + roll * 0.35))
  J[BONE.chest].multiplyMatrices(J[BONE.spine], loc(0, 0.13, 0, -0.02 + r * w * 0.05 + p.breath * 0.4 + lean * 0.3, -turn * 1.15 + p.twist * 0.6, -drop * 0.55 + roll * 0.35))
  J[BONE.neck].multiplyMatrices(J[BONE.chest], loc(0, 0.27, -0.025, -r * w * 0.1 + p.headX * 0.4 + limp * 0.2 - lean * 0.25, turn * 0.6 + p.headY * 0.4, drop * 0.15 - roll * 0.35))
  J[BONE.head].multiplyMatrices(J[BONE.neck], loc(0, 0.09, 0.013, -r * w * 0.08 + p.headX * 0.6, turn * 0.55 + p.headY * 0.6, drop * 0.1))
  if (p.hw) J[BONE.head].scale(v.set(p.hw, p.hh ?? 1, 0.5 + 0.5 * p.hw))
  J[BONE.lids].multiplyMatrices(J[BONE.head], loc(0, EYE[1] - 1.54, EYE[2] + 0.012, p.blink * 0.62, 0, 0))
  J[BONE.jaw].multiplyMatrices(J[BONE.head], loc(0, 0.045, 0.014, p.jaw * 0.16, 0, 0))
  for (const i of [0, 1]) {
    const s = i ? 1 : -1
    const a = p.arms[i]
    // the collarbone follows a raised arm
    const lift = Math.max(0, -a.x - 0.9) * 0.16 + Math.max(0, Math.abs(a.z) - 0.8) * 0.2
    J[BONE.clav + i].multiplyMatrices(J[BONE.chest], loc(s * 0.03, 0.22, 0, 0, 0, s * (lift + p.breath * 1.2)))
    const sx = s * (p.shoulder * (0.5 + 0.5 * g) - 0.03)
    let { x: ax, y: ay, z: az, bend } = a
    const to = rig?.hand[i]
    if (to && to.w > 0) {
      reach(J[BONE.clav + i], sx, -0.025, 0, to, 0.31, 0.315, -1, null)
      // an arm that is asked to go far back turns the short way round
      if (limb.x > 1.6) limb.x -= Math.PI * 2
      ax = mixA(ax, limb.x, to.w)
      ay = mixA(ay, limb.y, to.w)
      az = mixA(az, limb.z, to.w)
      bend = mixA(bend, limb.b, to.w)
    }
    J[BONE.arm + i].multiplyMatrices(J[BONE.clav + i], loc(sx, -0.025, 0, ax, ay, az))
    J[BONE.fore + i].multiplyMatrices(J[BONE.arm + i], loc(0, -0.31, 0, bend, 0, 0))
    const cu = i ? p.curlL : p.curl
    J[BONE.hand + i].multiplyMatrices(J[BONE.fore + i], loc(0, -0.235, 0, -0.06 + (p.wrist?.[i] ?? 0), s * (p.turn?.[i] ?? 0), 0))
    if (p.far) {
      J[BONE.fing + i].multiplyMatrices(J[BONE.hand + i], loc(0, -0.105, 0, 0, 0, 0))
      J[BONE.tips + i].multiplyMatrices(J[BONE.fing + i], loc(0, -0.032, 0, 0, 0, 0))
    } else {
      J[BONE.fing + i].multiplyMatrices(J[BONE.hand + i], loc(0, -0.105, 0, 0, 0, -s * (0.1 + cu * 1.35)))
      J[BONE.tips + i].multiplyMatrices(J[BONE.fing + i], loc(0, -0.032, 0, 0, 0, -s * (0.12 + cu * 1.5)))
    }
    // legs hang from the hips but stay under the body
    let tx = -T[i] - r * w * 0.1 - lean * 0.35,
      ty = -turn + s * 0.06,
      tz = -drop - roll * 0.3 - s * (0.01 + (p.sit ? 0.12 : 0) + limp * 0.12)
    const down = rig?.foot[i]
    if (down && down.w > 0) {
      reach(J[BONE.hips], s * HIP, -0.02, 0, down, 0.4, 0.445, 1, s * (0.06 + rig.knee[i]))
      tx = mixA(tx, limb.x, down.w)
      ty = mixA(ty, limb.y, down.w)
      tz = mixA(tz, limb.z, down.w)
      K[i] = mixA(K[i], limb.b, down.w)
      // the sole stays level
      T[i] = mixA(T[i], -limb.x - lean * 0.35, down.w)
      A[i] = mixA(A[i], Math.max(-0.7, Math.min(0.9, K[i] - T[i])), down.w)
    }
    J[BONE.thigh + i].multiplyMatrices(J[BONE.hips], loc(s * HIP, -0.02, 0, tx, ty, tz))
    J[BONE.shin + i].multiplyMatrices(J[BONE.thigh + i], loc(0, -0.4, 0, K[i], 0, 0))
    J[BONE.foot + i].multiplyMatrices(J[BONE.shin + i], loc(0, -0.445, 0, -A[i], 0, s * 0.01))
    // toes stay flat while the heel comes up
    const pitch = T[i] - K[i] + A[i]
    J[BONE.toe + i].multiplyMatrices(J[BONE.foot + i], loc(0, -0.055, 0.115, Math.max(-0.75, Math.min(0, pitch + 0.03)) * (limp ? 0 : 1), 0, 0))
  }
  const B = binds[p.shoulder === SHOULDER_F ? 1 : 0]
  for (let i = 0; i < BONES; i++) {
    const m = L.multiplyMatrices(J[i], B[i]).elements
    let gx = 1,
      gz = 1
    if (i <= BONE.chest || i === BONE.clav || i === BONE.clav + 1) {
      gx = g
      gz = g * (i === BONE.chest ? 1 + p.breath * 0.9 : 1)
    } else if (i >= BONE.thigh && i < BONE.foot) gx = gz = 0.6 + 0.4 * g
    // widening happens in the standing body, before the bones move it
    const x0 = i >= BONE.thigh && i < BONE.foot ? ((i - BONE.thigh) % 2 ? HIP : -HIP) * (1 - gx) : 0
    const o = i * 12
    for (let a = 0; a < 3; a++) {
      out[o + a * 4] = m[a] * gx
      out[o + a * 4 + 1] = m[4 + a]
      out[o + a * 4 + 2] = m[8 + a] * gz
      out[o + a * 4 + 3] = m[12 + a] + m[a] * x0
    }
  }
}

export const restPose = (fem: boolean): Pose => ({
  cyc: 0, walk: 0, run: 0, fem, girth: 1, shoulder: fem ? SHOULDER_F : SHOULDER, twist: 0, breath: 0, sway: 0, headX: 0, headY: 0, blink: 0, jaw: 0, curl: 0.15, curlL: 0.15,
  arms: [{ x: 0, y: 0, z: -0.09, bend: -0.2 }, { x: 0, y: 0, z: 0.09, bend: -0.2 }],
})

/** a person frozen in a pose, with the colours painted on: drivers and passengers */
export function frozen(pose: Pose, parts: [BodyMesh, number, string][], dy: number, dz: number): THREE.BufferGeometry {
  const bones = new Float32Array(BONES * 12)
  solve(pose, bones)
  const c = new THREE.Color()
  return mergeGeometries(
    parts.map(([n, level, hex]) => {
      const s = bodyMesh(n, level)
      const N = s.attributes.position.count
      const P = new Float32Array(N * 3),
        Q = new Float32Array(N * 3),
        C = new Float32Array(N * 3)
      const pa = s.attributes.position.array,
        na = s.attributes.normal.array,
        ca = s.attributes.color.array,
        ba = s.attributes.aBone.array,
        wa = s.attributes.aWgt.array
      c.set(hex)
      const f = [c.r, c.g, c.b]
      for (let i = 0; i < N; i++) {
        const x = pa[i * 3],
          y = pa[i * 3 + 1],
          z = pa[i * 3 + 2]
        for (let k = 0; k < 4; k++) {
          const w = wa[i * 4 + k] / 255
          if (!w) continue
          const o = ba[i * 4 + k] * 12
          for (let a = 0; a < 3; a++) {
            const r = o + a * 4
            P[i * 3 + a] += w * (bones[r] * x + bones[r + 1] * y + bones[r + 2] * z + bones[r + 3])
            Q[i * 3 + a] += (w * (bones[r] * na[i * 4] + bones[r + 1] * na[i * 4 + 1] + bones[r + 2] * na[i * 4 + 2])) / 127
          }
        }
        P[i * 3 + 1] += dy
        P[i * 3 + 2] += dz
        let m = 1
        if (n.startsWith('head') && z > 0.05) {
          // brows, eyes and lips, painted on: they are seen through a car window
          const ax = Math.abs(x)
          const brow = Math.abs(y - 1.631 - 0.003 * Math.sin(ax * 60)) < 0.0035 && ax > 0.009 && ax < 0.05
          if (brow) m = 0.16
        }
        for (let a = 0; a < 3; a++) C[i * 3 + a] = Math.min(1, ca[i * 3 + a]) * f[a] * m
      }
      const g = new THREE.BufferGeometry()
      g.setAttribute('position', new THREE.BufferAttribute(P, 3))
      g.setAttribute('normal', new THREE.BufferAttribute(Q, 3))
      g.setAttribute('color', new THREE.BufferAttribute(C, 3))
      g.setIndex(Array.from(s.index!.array))
      return g
    }),
  )!
}
