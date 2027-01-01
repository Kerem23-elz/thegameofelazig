import { later } from './streaming'
import * as THREE from 'three'
import { mulberry, type Heightfield, type WorldData } from './data'
import { due, fbm2, makeCanvas, noiseTexture, rest, smoothstep } from './util'
import { shared } from './shared'

const TILE = 500
const CELL = 20

const AREA_COLORS: Record<string, string> = {
  water: '#3a5c62',
  plaza: '#cfc8b8',
  river: '#41605f',
  park: '#4f7a35',
  pitch: '#4e9a45',
  forest: '#3f6a31',
  cemetery: '#58783d',
  farm: '#8a8650',
  grass: '#5f7d38',
  scrub: '#6a7340',
}

export interface GroundTex {
  texture: THREE.CanvasTexture
  toPx: (x: number, z: number) => [number, number]
  pixels: { w: number; h: number; d: Uint8ClampedArray }
}

/** what the visible ground looks like at a point (used to plant grass on it) */
export interface GroundInfo {
  /** height of the drawn triangle, not of the smooth height field */
  y(x: number, z: number): number
  /** how grassy the painted soil is (0..1); writes its linear colour */
  grass(x: number, z: number, out: THREE.Color): number
}

interface Rect {
  x0: number
  x1: number
  z0: number
  z1: number
}

const bboxOf = (p: number[]): Rect => {
  let x0 = 1e9,
    z0 = 1e9,
    x1 = -1e9,
    z1 = -1e9
  for (let i = 0; i < p.length; i += 2) {
    if (p[i] < x0) x0 = p[i]
    if (p[i] > x1) x1 = p[i]
    if (p[i + 1] < z0) z0 = p[i + 1]
    if (p[i + 1] > z1) z1 = p[i + 1]
  }
  return { x0, x1, z0, z1 }
}
const hits = (a: Rect, b: Rect) => a.x0 <= b.x1 && a.x1 >= b.x0 && a.z0 <= b.z1 && a.z1 >= b.z0

/** paints the flat colour map of one region (rect) into a canvas CW px wide; `fine` adds roads and building footprints */
async function paintGround(world: WorldData, rect: Rect, CW: number, fine: boolean): Promise<GroundTex> {
  const { x0, x1, z0, z1 } = rect
  const W = x1 - x0,
    H = z1 - z0
  const CH = Math.round((CW * H) / W)
  const [canvas, ctx] = makeCanvas(CW, CH, true)
  const sx = CW / W,
    sz = CH / H
  // the strokes are only noted down until somebody looks: have them drawn now, a few at a time
  const settle = async () => {
    ctx.getImageData(0, 0, 1, 1)
    await rest()
  }
  const toPx = (x: number, z: number): [number, number] => [(x - x0) * sx, (z - z0) * sz]
  ctx.fillStyle = '#66733c'
  ctx.fillRect(0, 0, CW, CH)
  const rnd = mulberry(7)
  const cols = ['#5d7036', '#74793f', '#546a33', '#858048', '#697b3c']
  const blobs = fine ? 1400 : 500
  for (let i = 0; i < blobs; i++) {
    if (i % 60 === 59) await settle()
    ctx.globalAlpha = 0.18
    ctx.fillStyle = cols[Math.floor(rnd() * cols.length)]
    ctx.beginPath()
    const k = fine ? 1 : 3.2
    ctx.ellipse(rnd() * CW, rnd() * CH, (40 + rnd() * 220) * k * (fine ? 1 : 0.5), (30 + rnd() * 160) * k * (fine ? 1 : 0.5), rnd() * 3, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.globalAlpha = 1
  const poly = (p: number[], close = true) => {
    ctx.beginPath()
    for (let i = 0; i < p.length; i += 2) {
      const [px, py] = toPx(p[i], p[i + 1])
      if (i === 0) ctx.moveTo(px, py)
      else ctx.lineTo(px, py)
    }
    if (close) ctx.closePath()
  }
  // stubble and trodden earth round the villages, as on the photos of Meşeli and Salkaya
  for (const v of world.villages ?? []) {
    const R = v.r * 1.75
    if (v.x < x0 - R || v.x > x1 + R || v.z < z0 - R || v.z > z1 + R) continue
    const [px, py] = toPx(v.x, v.z)
    const g = ctx.createRadialGradient(px, py, 0, px, py, R * sx)
    g.addColorStop(0, 'rgba(158,141,104,0.95)')
    g.addColorStop(0.5, 'rgba(156,140,98,0.85)')
    g.addColorStop(1, 'rgba(140,136,86,0)')
    ctx.fillStyle = g
    ctx.fillRect(px - R * sx, py - R * sx, 2 * R * sx, 2 * R * sx)
    if (due()) await settle()
  }
  const areas = world.areas.filter((a) => hits(bboxOf(a.p), rect))
  const order = ['farm', 'grass', 'scrub', 'forest', 'park', 'cemetery', 'pitch', 'water', 'plaza']
  for (const t of order) {
    ctx.fillStyle = AREA_COLORS[t]
    for (const a of areas) if (a.t === t) {
      if (due()) await settle()
      ctx.fillStyle = AREA_COLORS[t]
      poly(a.p)
      ctx.fill()
    }
  }
  ctx.strokeStyle = AREA_COLORS.river
  ctx.lineCap = 'round'
  // the big rivers lie between banks of shingle
  ctx.strokeStyle = '#8d8875'
  for (const a of areas) if (a.t === 'river' && a.w) {
    ctx.lineWidth = (a.w * 1.2 + 16) * sx
    poly(a.p, false)
    ctx.stroke()
  }
  ctx.strokeStyle = AREA_COLORS.river
  ctx.lineWidth = Math.max(2, 7 * sx)
  for (const a of areas) if (a.t === 'river' && !a.w) {
    poly(a.p, false)
    ctx.stroke()
  }
  if (fine) {
    // urban fabric: concrete/gravel around buildings
    ctx.fillStyle = '#9a978d'
    ctx.strokeStyle = '#9a978d'
    ctx.lineJoin = 'round'
    ctx.lineWidth = Math.max(3, 16 * sx)
    for (const b of world.buildings) {
      const px0 = b.p[0],
        pz0 = b.p[1]
      if (px0 < x0 - 60 || px0 > x1 + 60 || pz0 < z0 - 60 || pz0 > z1 + 60) continue
      poly(b.p)
      ctx.fill()
      ctx.stroke()
      if (due()) await settle()
    }
  }
  // dirt tracks / shoulders under roads
  for (const r of world.roads) {
    if (!fine && r.c > 2) continue
    if (!hits(bboxOf(r.p), rect)) continue
    ctx.strokeStyle = r.c <= 4 ? '#8d8b85' : '#5d5c5a'
    ctx.lineWidth = Math.max(1.5, (r.w + (r.c <= 4 ? 2 : 1)) * sx)
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    poly(r.p, false)
    ctx.stroke()
    if (due()) await settle()
  }
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = fine ? 8 : 2
  texture.flipY = false
  texture.generateMipmaps = true
  texture.minFilter = THREE.LinearMipmapLinearFilter
  const pw = Math.min(2048, CW >> 1),
    ph = Math.round((pw * CH) / CW)
  await settle()
  const [, small] = makeCanvas(pw, ph, true)
  small.drawImage(canvas, 0, 0, pw, ph)
  return { texture, toPx, pixels: { w: pw, h: ph, d: small.getImageData(0, 0, pw, ph).data } }
}

/** turf seen from above: soil, short blades and dry stalks (tileable, mean brightness about one half) */
async function turfTexture(): Promise<THREE.CanvasTexture> {
  const S = 1024
  const [cv, g] = makeCanvas(S, S)
  const rnd = mulberry(91)
  g.fillStyle = '#5f594a'
  g.fillRect(0, 0, S, S)
  g.lineCap = 'round'
  for (let i = 0; i < 26000; i++) {
    if (i % 200 === 0) await rest()
    const x = rnd() * S,
      y = rnd() * S,
      a = rnd() * Math.PI * 2,
      l = 7 + rnd() * 17,
      t = i / 26000
    const dry = rnd() < 0.3
    const v = 26 + t * 34 + rnd() * 12
    g.strokeStyle = dry ? `hsl(${44 + rnd() * 10},${22 + rnd() * 16}%,${v + 8}%)` : `hsl(${72 + rnd() * 26},${20 + rnd() * 18}%,${v}%)`
    g.lineWidth = 1 + rnd() * 1.6
    const bx = Math.cos(a) * l,
      by = Math.sin(a) * l
    for (const ox of x < 30 ? [0, S] : x > S - 30 ? [0, -S] : [0])
      for (const oy of y < 30 ? [0, S] : y > S - 30 ? [0, -S] : [0]) {
        g.beginPath()
        g.moveTo(x + ox, y + oy)
        g.quadraticCurveTo(x + ox + bx * 0.5 + by * 0.2, y + oy + by * 0.5 - bx * 0.2, x + ox + bx, y + oy + by)
        g.stroke()
      }
  }
  const t = new THREE.CanvasTexture(cv)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.anisotropy = 8
  return t
}

export async function buildTerrain(world: WorldData, hf: Heightfield): Promise<THREE.Group> {
  const group = new THREE.Group()
  const { x0, x1, z0, z1 } = world.bounds
  const detail = noiseTexture(256, 3)
  const detail2 = noiseTexture(256, 11)
  const turf = await turfTexture()

  const makeMat = (map: THREE.Texture) => {
    const mat = new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness: 0.96, metalness: 0 })
    mat.userData.ov = 'terrain'
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uDetail = { value: detail }
      sh.uniforms.uDetail2 = { value: detail2 }
      sh.uniforms.uTurf = { value: turf }
      sh.uniforms.uWet = shared.uWet
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP; varying vec3 vWN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWP = (modelMatrix * vec4(transformed, 1.0)).xyz; vWN = normalize(mat3(modelMatrix) * normal);')
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vWP; varying vec3 vWN; uniform sampler2D uDetail; uniform sampler2D uDetail2; uniform sampler2D uTurf; uniform float uWet; float tH = 0.0;\nvec3 bumpT(vec3 pos, vec3 n, float h, float k){ vec3 dpx = dFdx(pos), dpy = dFdy(pos); float dhx = dFdx(h), dhy = dFdy(h); vec3 r1 = cross(dpy, n), r2 = cross(n, dpx); float det = dot(dpx, r1); vec3 g = sign(det) * (dhx * r1 + dhy * r2); return normalize(abs(det) * n - k * g); }')
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
        float d1 = texture2D(uDetail, vWP.xz * 0.085).r;
        float d2 = texture2D(uDetail2, vWP.xz * 0.9).r;
        float tD = length(vViewPosition);
        // gravel and paving stay plain, only soil that is painted green grows turf
        float gW = smoothstep(0.3, 0.55, (diffuseColor.g - diffuseColor.b) / max(diffuseColor.g, 0.001)) * step(diffuseColor.b, diffuseColor.g);
        float p1 = texture2D(uDetail, vWP.xz * 0.0063).r, p2 = texture2D(uDetail2, vWP.zx * 0.021).r;
        float gDry = smoothstep(0.5, 0.75, p1 * 0.6 + p2 * 0.4);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * mix(vec3(0.98, 1.0, 0.9), vec3(1.42, 1.18, 1.0), gDry), gW);
        diffuseColor.rgb *= (0.72 + 0.58 * d1) * (0.9 + 0.2 * d2);
        // blades of grass near the camera, blended away before they turn into noise
        vec3 tf = mix(texture2D(uTurf, vWP.xz * 0.42).rgb, texture2D(uTurf, vWP.zx * 0.13 + 0.37).rgb, 0.35);
        diffuseColor.rgb *= mix(vec3(1.0), tf * 2.1, gW * (1.0 - smoothstep(15.0, 70.0, tD)) * 0.75);
        // rock strata on steep ground, fine grain everywhere, relief for the normal below
        float steep = smoothstep(0.55, 0.9, 1.0 - vWN.y);
        float strata = sin(vWP.y * 1.7 + d1 * 5.0) * 0.5 + 0.5;
        diffuseColor.rgb *= 1.0 - 0.16 * steep * strata;
        diffuseColor.rgb *= 1.0 - 0.3 * uWet;
        tH = d1 * 0.55 + (d2 * 0.04 + tf.g * 0.025 * gW) * (1.0 - smoothstep(12.0, 45.0, tD)) + steep * strata * 0.5;`,
        )
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = bumpT(-vViewPosition, normal, tH, 0.35);')
    }
    mat.side = THREE.DoubleSide
    return mat
  }

  // ground-colour regions: the real Merkez map and every district block get their own sharp texture, the rest of the world a coarse one
  interface Region {
    rect: Rect
    fine: Rect // tiles whose centre falls here use the fine mesh
    mat: THREE.MeshStandardMaterial
    px: GroundTex['pixels']
    cell: number
  }
  // a phone has no room for the big pictures; its screen does not show the difference either
  const small = window.matchMedia?.('(pointer: coarse)').matches ? 2 : 1
  const region = async (rect: Rect, fine: Rect, CW: number, cell: number): Promise<Region> => {
    const p = await paintGround(world, rect, CW / small, true)
    return { rect, fine, mat: makeMat(p.texture), px: p.pixels, cell }
  }
  const regions: Region[] = []
  const mk = world.merkez
  if (mk) {
    const tr = { x0: mk.x0 - 500, x1: mk.x1 + 500, z0: mk.z0 - 500, z1: mk.z1 + 500 }
    regions.push(await region(tr, { x0: mk.x0 - 200, x1: mk.x1 + 200, z0: mk.z0 - 200, z1: mk.z1 + 200 }, 4096, CELL))
    for (const d of world.districts ?? []) {
      const r = { x0: d.x - d.h - 700, x1: d.x + d.h + 700, z0: d.z - d.h - 700, z1: d.z + d.h + 700 }
      regions.push(await region(r, { x0: d.x - d.h - 350, x1: d.x + d.h + 350, z0: d.z - d.h - 350, z1: d.z + d.h + 350 }, 1024, 25))
    }
  } else {
    const tr = world.bounds
    regions.push(await region(tr, tr, 4096, CELL))
  }
  const bgRect: Rect = { x0, x1, z0, z1 }
  const bg = mk ? await paintGround(world, bgRect, 2048 / small, false) : null
  const bgMat = bg ? makeMat(bg.texture) : null

  const W = x1 - x0,
    H = z1 - z0
  void W
  void H
  const tilesX = Math.ceil((x1 - x0) / TILE),
    tilesZ = Math.ceil((z1 - z0) / TILE)
  const rock = new THREE.Color('#6d6558')
  const c = new THREE.Color()
  const SKIRT = 14
  // where village roads lie on the ground it has to follow the hills closely
  const lanes = new Set<string>()
  for (const r of world.roads) if (r.k) for (let i = 0; i < r.p.length; i += 2) for (const [a, b] of [[-20, -20], [20, -20], [20, 20], [-20, 20]]) lanes.add(Math.floor((r.p[i] + a - x0) / TILE) + ',' + Math.floor((r.p[i + 1] + b - z0) / TILE))
  // outlying tiles are coarse, but along the lake shore a coarse one would cut through the water
  const cellAt = (reg: Region | null, mx: number, mz: number, nx: number, nz: number) => {
    if (reg) return reg.cell
    const s = hf.lakeDist(mx, mz),
      r = Math.hypot(nx, nz) / 2
    const country = lanes.has(Math.floor((mx - x0) / TILE) + ',' + Math.floor((mz - z0) / TILE))
    if (hf.rivers && hf.rivers.near(mx, mz).d > -r - 60) return 10
    return s > -r * 1.4 - 130 && s < r * 1.4 + 60 ? 10 : country ? 20 : 50
  }
  for (let tz = 0; tz < tilesZ; tz++)
    for (let tx = 0; tx < tilesX; tx++) {
      const ox = x0 + tx * TILE,
        oz = z0 + tz * TILE
      const nx = Math.min(TILE, x1 - ox),
        nz = Math.min(TILE, z1 - oz)
      const mx = ox + nx / 2,
        mz = oz + nz / 2
      let reg: Region | null = null
      for (const r of regions) if (mx >= r.fine.x0 && mx <= r.fine.x1 && mz >= r.fine.z0 && mz <= r.fine.z1) { reg = r; break }
      if (!reg && !bgMat) reg = regions[0]
      const make = function* (into: THREE.Group) {
      const cellSize = cellAt(reg, mx, mz, nx, nz)
      const mat = reg ? reg.mat : bgMat!
      const rect = reg ? reg.rect : bgRect
      // a tile that straddles the edge of a fine region still reads the nearest region's texture only if its centre is inside
      const cx = Math.max(1, Math.round(nx / cellSize)),
        cz = Math.max(1, Math.round(nz / cellSize))
      const vx = cx + 1,
        vz = cz + 1
      const baseV = vx * vz
      const skirtV = 2 * (cx + cz)
      const pos = new Float32Array((baseV + skirtV) * 3),
        nor = new Float32Array((baseV + skirtV) * 3),
        uv = new Float32Array((baseV + skirtV) * 2),
        col = new Float32Array((baseV + skirtV) * 3)
      const RW = rect.x1 - rect.x0,
        RH = rect.z1 - rect.z0
      for (let j = 0; j < vz; j++)
        for (let i = 0; i < vx; i++) {
          const x = ox + (i / cx) * nx,
            z = oz + (j / cz) * nz
          const k = j * vx + i
          const y = hf.at(x, z)
          pos.set([x, y, z], k * 3)
          const [sx, sz] = hf.slope(x, z)
          const l = Math.hypot(sx, 1, sz)
          nor.set([-sx / l, 1 / l, -sz / l], k * 3)
          uv.set([(x - rect.x0) / RW, (z - rect.z0) / RH], k * 2)
          const slope = Math.hypot(sx, sz)
          const rf = smoothstep(0.22, 0.6, slope) * 0.85
          const n = 0.88 + 0.24 * fbm2(x * 0.01, z * 0.01, 3)
          c.setRGB(1, 1, 1).lerp(rock, rf).multiplyScalar(n)
          col.set([c.r, c.g, c.b], k * 3)
          if (i === cx && j % 6 === 5) yield
        }
      const idx: number[] = []
      for (let j = 0; j < cz; j++)
        for (let i = 0; i < cx; i++) {
          const a = j * vx + i,
            b = a + 1,
            d = a + vx,
            e = d + 1
          idx.push(a, d, b, b, d, e)
        }
      // skirts hide the hairline cracks where tiles of different detail meet
      const edge: number[] = []
      for (let i = 0; i < vx; i++) edge.push(i)
      for (let j = 1; j < vz; j++) edge.push(j * vx + cx)
      for (let i = cx - 1; i >= 0; i--) edge.push(cz * vx + i)
      for (let j = cz - 1; j >= 1; j--) edge.push(j * vx)
      for (let e = 0; e < edge.length; e++) {
        const src = edge[e],
          dst = baseV + e
        pos[dst * 3] = pos[src * 3]
        pos[dst * 3 + 1] = pos[src * 3 + 1] - SKIRT
        pos[dst * 3 + 2] = pos[src * 3 + 2]
        nor.copyWithin(dst * 3, src * 3, src * 3 + 3)
        uv.copyWithin(dst * 2, src * 2, src * 2 + 2)
        col.copyWithin(dst * 3, src * 3, src * 3 + 3)
      }
      for (let e = 0; e < edge.length; e++) {
        const n2 = (e + 1) % edge.length
        idx.push(edge[e], edge[n2], baseV + e, edge[n2], baseV + n2, baseV + e)
      }
      const g = new THREE.BufferGeometry()
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
      g.setAttribute('normal', new THREE.BufferAttribute(nor, 3))
      g.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
      g.setAttribute('color', new THREE.BufferAttribute(col, 3))
      g.setIndex(idx)
      g.computeBoundingSphere()
      g.computeBoundingBox()
      const m = new THREE.Mesh(g, mat)
      m.receiveShadow = true
      into.add(m)
      }
      later(group, { kind: 'terrain', x: mx, z: mz, r: Math.hypot(nx, nz) / 2, make })
    }

  await rest()
  group.add(buildFarTerrain(world, hf))
  const regionAt = (x: number, z: number) => {
    const ox = x0 + Math.floor((x - x0) / TILE) * TILE,
      oz = z0 + Math.floor((z - z0) / TILE) * TILE
    const nx = Math.min(TILE, x1 - ox),
      nz = Math.min(TILE, z1 - oz)
    const mx = ox + nx / 2,
      mz = oz + nz / 2
    let reg = regions.find((r) => mx >= r.fine.x0 && mx <= r.fine.x1 && mz >= r.fine.z0 && mz <= r.fine.z1) ?? null
    if (!reg && !bg) reg = regions[0]
    return { reg, ox, oz, nx, nz }
  }
  const info: GroundInfo = {
    y(x, z) {
      const { reg, ox, oz, nx, nz } = regionAt(x, z)
      const cs = cellAt(reg, ox + nx / 2, oz + nz / 2, nx, nz)
      const sx = nx / Math.max(1, Math.round(nx / cs)),
        sz = nz / Math.max(1, Math.round(nz / cs))
      const i = Math.floor((x - ox) / sx),
        j = Math.floor((z - oz) / sz)
      const u = (x - ox) / sx - i,
        v = (z - oz) / sz - j
      const h = (a: number, b: number) => hf.at(ox + (i + a) * sx, oz + (j + b) * sz)
      const b = h(1, 0),
        d = h(0, 1)
      return u + v < 1 ? h(0, 0) * (1 - u - v) + b * u + d * v : h(1, 1) * (u + v - 1) + b * (1 - v) + d * (1 - u)
    },
    grass(x, z, out) {
      if (x < x0 || x > x1 || z < z0 || z > z1) return 0
      const { reg } = regionAt(x, z)
      const r = reg ? reg.rect : bgRect,
        p = reg ? reg.px : bg!.pixels
      const k = (Math.min(p.h - 1, Math.max(0, Math.floor(((z - r.z0) / (r.z1 - r.z0)) * p.h))) * p.w + Math.min(p.w - 1, Math.max(0, Math.floor(((x - r.x0) / (r.x1 - r.x0)) * p.w)))) * 4
      out.setRGB(p.d[k] / 255, p.d[k + 1] / 255, p.d[k + 2] / 255, THREE.SRGBColorSpace)
      if (out.b > out.g) return 0 // water
      return smoothstep(0.3, 0.55, (out.g - out.b) / Math.max(0.001, out.g))
    },
  }
  group.userData.ground = info
  return group
}

function buildFarTerrain(world: WorldData, hf: Heightfield): THREE.Mesh {
  const { x0, x1, z0, z1 } = world.bounds
  const cx = (x0 + x1) / 2,
    cz = (z0 + z1) / 2
  const N = 150
  const R = 42000
  const pos = new Float32Array((N + 1) * (N + 1) * 3),
    col = new Float32Array((N + 1) * (N + 1) * 3)
  const c = new THREE.Color()
  const lo = new THREE.Color('#8d8858'),
    mid = new THREE.Color('#7c7048'),
    hi = new THREE.Color('#8f8a84')
  for (let j = 0; j <= N; j++)
    for (let i = 0; i <= N; i++) {
      const u = (i / N) * 2 - 1,
        v = (j / N) * 2 - 1
      const x = cx + Math.sign(u) * Math.pow(Math.abs(u), 2.4) * R
      const z = cz + Math.sign(v) * Math.pow(Math.abs(v), 2.4) * R
      const qx = Math.min(x1, Math.max(x0, x)),
        qz = Math.min(z1, Math.max(z0, z))
      const outside = Math.hypot(x - qx, z - qz)
      const edgeH = hf.at(qx, qz)
      const ridge = fbm2(x * 0.00012 + 3, z * 0.00012 + 9, 5)
      const rise = smoothstep(500, 9000, outside) * (250 + 1500 * ridge * ridge * 2) + smoothstep(0, 1200, outside) * 40 * fbm2(x * 0.001, z * 0.001, 3)
      const inset = outside === 0 ? Math.min(x - x0, x1 - x, z - z0, z1 - z) : 0
      // the coarse far mesh must stay well under the detailed tiles, whose hills and valleys it cannot follow
      const y = outside === 0 ? hf.at(x, z) - 3 - 70 * smoothstep(0, 700, inset) : hf.at(x, z)
      const k = j * (N + 1) + i
      pos.set([x, y, z], k * 3)
      c.copy(lo).lerp(mid, smoothstep(0, 3000, outside)).lerp(hi, smoothstep(300, 1500, rise))
      col.set([c.r, c.g, c.b], k * 3)
    }
  const idx: number[] = []
  for (let j = 0; j < N; j++)
    for (let i = 0; i < N; i++) {
      const a = j * (N + 1) + i,
        b = a + 1,
        d = a + N + 1,
        e = d + 1
      idx.push(a, d, b, b, d, e)
    }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  g.setAttribute('color', new THREE.BufferAttribute(col, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  const farMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.96, flatShading: false })
  farMat.userData.ov = 'terrain'
  const m = new THREE.Mesh(g, farMat)
  m.frustumCulled = false
  return m
}
