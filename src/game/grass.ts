import * as THREE from 'three'
import { shared } from './shared'
import type { GroundInfo } from './terrain'

const CELL = 8
const PER_CELL = 2200 // clumps in a fully grown cell
const STRIDE = 9 // x y z rot | r g b height | rank

/** share of the tufts drawn at a distance; the shader fades each one out at the same limit */
const keepAt = (d: number) => 1 / (1 + Math.pow(Math.max(0, d) / 14, 1.8))

interface Cell {
  x: number
  z: number
  data: Float32Array
}

/** a tuft: a handful of bent blades. aSide widens a blade, aT runs from root (0) to tip (1) */
function tuft(): THREE.InstancedBufferGeometry {
  const pos: number[] = [],
    side: number[] = [],
    t: number[] = [],
    idx: number[] = []
  let seed = 3
  const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646
  const BLADES = 8
  for (let b = 0; b < BLADES; b++) {
    const a = (b / BLADES) * Math.PI * 2 + rnd() * 0.7
    const r = 0.03 + rnd() * 0.13
    const x = Math.cos(a * 1.7) * r,
      z = Math.sin(a * 1.7) * r
    const h = 0.55 + rnd() * 0.55,
      bend = 0.12 + rnd() * 0.34
    const dx = Math.cos(a),
      dz = Math.sin(a)
    const w = 0.006 + rnd() * 0.004
    const base = pos.length / 3
    for (const [k, wk] of [
      [0, 1],
      [0.5, 0.85],
    ]) {
      for (const s of [-1, 1]) {
        pos.push(x + dx * bend * k * k, h * k, z + dz * bend * k * k)
        side.push(-dz * s * w * wk, dx * s * w * wk)
        t.push(k)
      }
    }
    pos.push(x + dx * bend, h * (1 - bend * 0.35), z + dz * bend)
    side.push(0, 0)
    t.push(1)
    idx.push(base, base + 1, base + 2, base + 1, base + 3, base + 2, base + 2, base + 3, base + 4)
  }
  const g = new THREE.InstancedBufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3))
  g.setAttribute('aSide', new THREE.Float32BufferAttribute(side, 2))
  g.setAttribute('aT', new THREE.Float32BufferAttribute(t, 1))
  g.setIndex(idx)
  return g
}

/** Real blades of grass around the camera; they shrink into the painted ground at the edge of the ring. */
export class Grass {
  group = new THREE.Group()
  radius = 30
  private cells = new Map<string, Cell>()
  private geo = tuft()
  private max = 0
  private buf!: THREE.InstancedInterleavedBuffer
  private uR = { value: 30 }
  private lx = 1e9
  private lz = 1e9
  private pending = false

  constructor(
    private ground: GroundInfo,
    /** true where paving, buildings or other things cover the soil */
    private covered: (x: number, z: number) => boolean,
  ) {
    const mat = new THREE.MeshStandardMaterial({ roughness: 0.85, side: THREE.DoubleSide })
    mat.userData.noOv = true
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = shared.uTime
      sh.uniforms.uR = this.uR
      sh.uniforms.uSnow = shared.uSnow
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uSnow; attribute vec2 aSide; attribute float aT; attribute vec4 iPos; attribute vec4 iCol; attribute float iRank; uniform float uTime, uR; varying vec3 vG;')
        .replace(
          '#include <beginnormal_vertex>',
          `vec3 gRoot = (modelMatrix * vec4(iPos.xyz, 1.0)).xyz;
          float gc = cos(iPos.w), gs = sin(iPos.w);
          mat2 gRot = mat2(gc, gs, -gs, gc);
          vec2 gLean = gRot * position.xz;
          vec3 objectNormal = normalize(vec3(gLean.x * 0.9, 1.0, gLean.y * 0.9));
          #ifdef USE_TANGENT
          vec3 objectTangent = vec3(1.0, 0.0, 0.0);
          #endif`,
        )
        .replace(
          '#include <begin_vertex>',
          `float gd = distance(gRoot.xz, cameraPosition.xz);
          // fewer but wider blades with distance, then nothing
          float gKeep = 1.0 / (1.0 + pow(gd / 14.0, 1.8));
          float gGrow = (1.0 - smoothstep(gKeep * 0.8, gKeep, iRank)) * (1.0 - smoothstep(uR * 0.72, uR, gd));
          float gH = iCol.w * gGrow * (1.0 - uSnow * 0.72);
          float gWide = 1.0 + gd * 0.13;
          vec2 gOff = gRot * (position.xz * (0.4 + 0.6 * gGrow) + aSide * gWide * gGrow);
          float gWv = gRoot.x * 0.16 + gRoot.z * 0.11;
          float gust = pow(sin(uTime * 1.15 - gWv + sin(gRoot.z * 0.07 + uTime * 0.3) * 1.4) * 0.5 + 0.5, 2.0);
          float gw = (sin(uTime * 2.6 + gRoot.x * 0.9 + gRoot.z * 0.6 + iPos.w) * (0.04 + gust * 0.05) + gust * 0.2) * aT * aT * gH * 3.0;
          vec3 transformed = iPos.xyz + vec3(gOff.x + gw, position.y * gH - 0.01, gOff.y + gw * 0.5);
          // small and distant tufts take the colour of the turf, otherwise they read as dark spots
          float gFar = max(1.0 - gGrow, smoothstep(6.0, 26.0, gd));
          vG = iCol.rgb * mix(mix(0.7, 1.15, gFar), mix(1.8, 1.45, gFar), aT) * (0.92 + 0.2 * gust * aT);
          vG = mix(vG, vec3(0.80, 0.87, 0.95), uSnow * (1.0 - 0.45 * aT)); // bent blades catch the light`,
        )
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vG;')
        .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = vG;')
        // both faces are lit like the turf below, otherwise half of the blades turn black
        .replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace(/faceDirection \* /g, '').replace('normal *= faceDirection;', ''))
    }
    const mesh = new THREE.Mesh(this.geo, mat)
    mesh.frustumCulled = false
    mesh.receiveShadow = true
    this.group.add(mesh)
    this.alloc(1)
  }

  private alloc(n: number) {
    this.max = n
    this.buf = new THREE.InstancedInterleavedBuffer(new Float32Array(n * STRIDE), STRIDE)
    this.buf.setUsage(THREE.DynamicDrawUsage)
    this.geo.setAttribute('iPos', new THREE.InterleavedBufferAttribute(this.buf, 4, 0))
    this.geo.setAttribute('iCol', new THREE.InterleavedBufferAttribute(this.buf, 4, 4))
    this.geo.setAttribute('iRank', new THREE.InterleavedBufferAttribute(this.buf, 1, 8))
  }

  private grow(ci: number, cj: number): Cell {
    let s = (Math.imul(ci, 73856093) ^ Math.imul(cj, 19349663)) >>> 0 || 1
    const rnd = () => {
      s ^= s << 13
      s ^= s >>> 17
      s ^= s << 5
      return (s >>> 0) / 4294967296
    }
    // cover, colour and height come from a coarse lattice: asking the map for every tuft would stall the frame
    const M = 14,
      st = CELL / M
    const lushA = new Float32Array(M * M),
      cols: THREE.Color[] = []
    for (let j = 0; j < M; j++)
      for (let i = 0; i < M; i++) {
        const x = ci * CELL + (i + 0.5) * st,
          z = cj * CELL + (j + 0.5) * st
        const c = new THREE.Color()
        const l = this.ground.grass(x, z, c)
        cols.push(c)
        lushA[j * M + i] = l > 0.05 && !this.covered(x, z) ? l : 0
      }
    const H = 4,
      hs: number[] = []
    if (lushA.some((l) => l > 0)) for (let j = 0; j <= H; j++) for (let i = 0; i <= H; i++) hs.push(this.ground.y((ci + i / H) * CELL, (cj + j / H) * CELL))
    const yAt = (u: number, v: number) => {
      const i = Math.min(H - 1, Math.floor(u * H)),
        j = Math.min(H - 1, Math.floor(v * H))
      const fu = u * H - i,
        fv = v * H - j
      const a = hs[j * (H + 1) + i],
        b = hs[j * (H + 1) + i + 1],
        d = hs[(j + 1) * (H + 1) + i],
        e = hs[(j + 1) * (H + 1) + i + 1]
      return (a * (1 - fu) + b * fu) * (1 - fv) + (d * (1 - fu) + e * fu) * fv
    }
    const out: number[] = []
    for (let i = 0; i < PER_CELL; i++) {
      const u = rnd(),
        w = rnd()
      const x = (ci + u) * CELL,
        z = (cj + w) * CELL
      const rank = i / PER_CELL, // stored nearest-to-last so a far cell uses only the first part
        rot = rnd() * 6.283,
        v = rnd(),
        kind = rnd()
      const q = Math.min(M - 1, Math.floor(w * M)) * M + Math.min(M - 1, Math.floor(u * M))
      const lush = lushA[q],
        c = cols[q]
      if (lush <= 0 || rnd() > 0.3 + lush) continue
      // patches of taller growth, single dry stalks in between
      const patch = 0.5 + 0.5 * Math.sin(x * 0.23 + Math.sin(z * 0.19) * 2) * Math.sin(z * 0.27 + Math.sin(x * 0.13) * 2)
      const dry = kind > 0.94
      const h = (0.09 + 0.1 * patch + 0.07 * v) * (0.6 + 0.4 * lush) * (dry ? 1.7 : 1)
      const k = 0.85 + 0.4 * v
      if (dry) out.push(x, yAt(u, w), z, rot, c.r * 1.7 * k + 0.05, c.g * 1.25 * k + 0.03, c.b * 1.2 * k + 0.01, h, rank)
      else out.push(x, yAt(u, w), z, rot, c.r * k * (0.9 + 0.25 * v), c.g * k * 1.1, c.b * k, h, rank)
    }
    return { x: (ci + 0.5) * CELL, z: (cj + 0.5) * CELL, data: new Float32Array(out) }
  }

  update(cam: THREE.Vector3) {
    const R = this.radius
    this.group.visible = R > 0
    if (!R) return
    this.uR.value = R
    if (!this.pending && Math.hypot(cam.x - this.lx, cam.z - this.lz) < 4) return
    this.lx = cam.x
    this.lz = cam.z
    this.pending = false
    const n = Math.ceil(R / CELL)
    const ci = Math.floor(cam.x / CELL),
      cj = Math.floor(cam.z / CELL)
    const near: [number, number, number][] = []
    for (let i = -n; i <= n; i++)
      for (let j = -n; j <= n; j++) {
        const d = Math.hypot((ci + i + 0.5) * CELL - cam.x, (cj + j + 0.5) * CELL - cam.z)
        if (d < R + CELL * 0.75 + 1.5) near.push([d, ci + i, cj + j])
      }
    near.sort((a, b) => a[0] - b[0])
    const list: Float32Array[] = []
    let budget = 2
    let total = 0
    for (const [d, i, j] of near) {
      const k = i + ',' + j
      let c = this.cells.get(k)
      if (!c) {
        if (budget-- <= 0) {
          this.pending = true
          continue
        }
        this.cells.set(k, (c = this.grow(i, j)))
      }
      // first tuft beyond the limit for the closest corner of this cell
      const lim = keepAt(d - CELL * 0.72 - 4)
      let lo = 0,
        hi = c.data.length / STRIDE
      while (lo < hi) {
        const m = (lo + hi) >> 1
        if (c.data[m * STRIDE + 8] < lim) lo = m + 1
        else hi = m
      }
      if (!lo) continue
      list.push(c.data.subarray(0, lo * STRIDE))
      total += lo
    }
    if (total > this.max) {
      this.geo.dispose()
      this.alloc(Math.ceil(total * 1.3))
    }
    const arr = this.buf.array as Float32Array
    let o = 0
    for (const c of list) {
      arr.set(c, o)
      o += c.length
    }
    this.geo.instanceCount = total
    this.buf.clearUpdateRanges()
    this.buf.addUpdateRange(0, o)
    this.buf.needsUpdate = true
    if (this.cells.size > 500) for (const [k, c] of this.cells) if (Math.hypot(c.x - cam.x, c.z - cam.z) > R + 60) this.cells.delete(k)
  }
}
