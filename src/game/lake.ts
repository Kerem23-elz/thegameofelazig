import * as THREE from 'three'
import { updateSea } from '../graphics/ocean'
import { LAKE_LEVEL } from '../graphics/ssr'
import type { Heightfield } from './data'
import { mergeGeometries } from './shared'
import { shared } from './shared'
import { LAKE_MID, lakeWater, SWELL, swellAt, swellWater } from '../graphics/water'

export { lakeWater }

/** the lake surface: polar grid squeezed hard toward the shore so foam and shallows follow the beach */
export function buildLake(hf: Heightfield): THREE.Group {
  const g = new THREE.Group()
  const L = hf.lake
  if (!L) return g
  LAKE_MID.set(L.cx, L.cz)
  const NA = 220
  const fr = [0, 0.25, 0.45, 0.6, 0.7, 0.78, 0.84, 0.89, 0.925, 0.95, 0.968, 0.98, 0.988, 0.993, 0.996, 0.998, 0.999, 1.0, 1.004]
  const pos: number[] = [],
    col: number[] = [],
    idx: number[] = []
  const K = Math.sqrt(L.a * L.b)
  for (let r = 0; r < fr.length; r++)
    for (let i = 0; i < NA; i++) {
      const th = (i / NA) * Math.PI * 2
      // radius where the shore lies in this direction: walk outward until lakeDist crosses 0
      const dx = Math.cos(th) * L.a,
        dz = Math.sin(th) * L.b
      let lo = 0.4,
        hi = 1.6
      for (let it = 0; it < 22; it++) {
        const m = (lo + hi) / 2
        if (hf.lakeDist(L.cx + dx * m, L.cz + dz * m) > 0) lo = m
        else hi = m
      }
      const R = lo
      const rho = fr[r] * R
      const x = L.cx + dx * rho,
        z = L.cz + dz * rho
      pos.push(x, L.W + 0.05, z)
      const s = hf.lakeDist(x, z)
      // the shader reads the distance from the shore out of the vertex alpha (0..60 m)
      col.push(1, 1, 1, Math.min(1, Math.max(0, s / 60)))
    }
  void K
  for (let r = 0; r < fr.length - 1; r++)
    for (let i = 0; i < NA; i++) {
      const a = r * NA + i,
        b = r * NA + ((i + 1) % NA),
        d = (r + 1) * NA + i,
        e = (r + 1) * NA + ((i + 1) % NA)
      idx.push(a, d, b, b, d, e)
    }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 4))
  geo.setIndex(idx)
  geo.computeVertexNormals()
  const mesh = new THREE.Mesh(geo, lakeWater())
  mesh.renderOrder = 2
  mesh.frustumCulled = false
  g.add(mesh)
  g.add(swellPatch(hf), boats(hf))
  return g
}

/** rings round the camera, fine near it and coarse far off, that really move up and down */
function swellPatch(hf: Heightfield): THREE.Mesh {
  const L = hf.lake!
  const R = 260,
    NR = 84,
    NA = 132
  const pos = new Float32Array((NR + 1) * NA * 3),
    col = new Float32Array((NR + 1) * NA * 4).fill(1)
  const idx: number[] = []
  for (let r = 0; r <= NR; r++) {
    const rho = R * (0.004 + 0.996 * Math.pow(r / NR, 2.1))
    for (let i = 0; i < NA; i++) {
      const a = ((i + (r % 2) * 0.5) / NA) * Math.PI * 2
      pos[(r * NA + i) * 3] = Math.cos(a) * rho
      pos[(r * NA + i) * 3 + 2] = Math.sin(a) * rho
      if (r === NR) continue
      const j = (i + 1) % NA
      const A = r * NA + i,
        B = r * NA + j,
        C = (r + 1) * NA + i,
        D = (r + 1) * NA + j
      if (r % 2) idx.push(A, B, D, A, D, C)
      else idx.push(A, B, C, B, D, C)
    }
  }
  const hub = Array.from({ length: NA - 2 }, (_, i) => [0, i + 2, i + 1]).flat()
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(pos.length).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3))
  geo.setAttribute('color', new THREE.BufferAttribute(col, 4))
  geo.setIndex([...hub, ...idx])
  const m = new THREE.Mesh(geo, swellWater())
  m.renderOrder = 2
  m.frustumCulled = false
  m.visible = false
  m.name = 'swell'
  m.position.set(0, L.W + 0.05, 0)
  return m
}

const box = (w: number, h: number, d: number, x: number, y: number, z: number, c: string, rx = 0) => paint(new THREE.BoxGeometry(w, h, d).rotateX(rx).translate(x, y, z), c)
function paint(g: THREE.BufferGeometry, hex: string) {
  const c = new THREE.Color(hex)
  const n = g.attributes.position.count
  const a = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3)
  g.setAttribute('color', new THREE.BufferAttribute(a, 3))
  g.deleteAttribute('uv')
  return g
}
/** a clinker-built hull: cross-sections from the transom to the raised stem */
function hull(len: number, beam: number, deep: number, out: string, inn: string): THREE.BufferGeometry[] {
  const make = (s: number, c: string, lift: number) => {
    const N = 16,
      M = 10
    const p: number[] = [],
      ix: number[] = []
    for (let i = 0; i <= N; i++) {
      const t = i / N
      const w = (beam / 2) * s * Math.pow(Math.max(0.001, 1 - Math.pow(Math.max(0, t - 0.28) / 0.72, 2.3)), 0.7) * (0.82 + 0.18 * Math.min(1, t / 0.28))
      const sheer = 0.16 * Math.pow(Math.abs(t - 0.35) / 0.65, 2) * (t > 0.35 ? 1.7 : 0.5)
      for (let j = 0; j <= M; j++) {
        const a = (j / M - 0.5) * Math.PI
        const y = -deep * s * Math.pow(Math.cos(a), 0.62) * (1 - 0.35 * t * t)
        p.push(Math.sin(a) * w * (1 + 0.02 * (j % 2)), y + lift + sheer + deep * 0.72, (t - 0.45) * len * (0.985 + 0.015 * s))
        if (i < N && j < M) {
          const q = i * (M + 1) + j
          ix.push(q, q + M + 1, q + 1, q + 1, q + M + 1, q + M + 2)
        }
      }
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3))
    g.setIndex(ix)
    g.computeVertexNormals()
    return paint(g, c)
  }
  return [make(1, out, 0), make(0.93, inn, 0.03), box(beam * 0.78, deep * 0.86, 0.05, 0, deep * 0.31, -0.45 * len, out)]
}
/** fishing boats of Hazar: three builds, many colours, riding on the same waves as the water */
function boats(hf: Heightfield): THREE.Group {
  const L = hf.lake!
  const g = new THREE.Group()
  g.name = 'boats'
  const wood = '#7a5a3a',
    pale = '#cbb892'
  const kinds = [
    // rowing boat with oars
    [...hull(4.2, 1.5, 0.55, '#ffffff', pale), box(1.25, 0.04, 0.26, 0, 0.32, -0.7, wood), box(1.3, 0.04, 0.26, 0, 0.32, 0.4, wood), box(0.05, 0.05, 2.5, 0.5, 0.42, -0.1, pale, 0.03), box(0.05, 0.05, 2.5, -0.45, 0.42, 0, pale, -0.03)],
    // boat with an outboard motor and crates of fish
    [...hull(5.4, 1.9, 0.7, '#ffffff', '#8fa3ad'), box(0.3, 0.6, 0.35, 0, 0.62, -2.6, '#20242a'), box(1.5, 0.05, 0.32, 0, 0.42, -1.2, wood), box(0.6, 0.28, 0.42, 0.25, 0.3, 0.3, '#2f6fa8'), box(0.6, 0.28, 0.42, -0.35, 0.3, 0.5, '#d8d2c0')],
    // cabin boat
    [...hull(7, 2.4, 0.95, '#ffffff', '#b9a27c'), box(1.6, 1.15, 1.9, 0, 1.0, -0.6, '#eceae2'), box(1.66, 0.42, 1.5, 0, 1.22, -0.6, '#1c2a33'), box(1.9, 0.08, 2.3, 0, 1.62, -0.6, '#ffffff'), box(0.06, 1.6, 0.06, 0, 2.4, -0.9, wood)],
  ]
  let s = 7
  const rnd = () => ((s = (s * 16807) % 2147483647) & 0xfffff) / 0xfffff
  const TINT = ['#2b6ca3', '#c23b2e', '#3c8a5a', '#e2b23c', '#e9e6de', '#7a2436', '#4a5e78']
  const PER = 14
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, side: THREE.DoubleSide })
  mat.userData.noOv = true
  kinds.forEach((parts, k) => {
    const im = new THREE.InstancedMesh(mergeGeometries(parts), mat, PER)
    im.castShadow = im.receiveShadow = true
    const at: number[][] = []
    let guard = 0
    while (at.length < PER && guard++ < 4000) {
      // most lie off the shore, a few are out fishing
      const a = rnd() * 6.283,
        rho = 0.55 + rnd() * 0.5
      const x = L.cx + Math.cos(a) * L.a * rho,
        z = L.cz + Math.sin(a) * L.b * rho
      const d = hf.lakeDist(x, z)
      if (d < 9 || d > (rnd() < 0.7 ? 45 : 420)) continue
      if (at.some((q) => Math.hypot(q[0] - x, q[1] - z) < 14)) continue
      at.push([x, z, rnd() * 6.283, 0.88 + rnd() * 0.26, d, rnd() * 6.283])
      im.setColorAt(at.length - 1, new THREE.Color(TINT[Math.floor(rnd() * TINT.length)]).lerp(new THREE.Color('#ffffff'), 0.3))
    }
    im.count = at.length
    im.userData.at = at
    im.frustumCulled = false
    g.add(im)
  })
  return g
}

const seen = { x: 1e9, z: 1e9 }
const bm = new THREE.Matrix4(),
  bq = new THREE.Quaternion(),
  be = new THREE.Euler()
/** once per picture: carries the patch of waves along with the camera and rocks the boats */
export function updateLake(lake: THREE.Object3D, hf: Heightfield, cam: THREE.Vector3) {
  const L = hf.lake
  if (!L) return
  const patch = lake.getObjectByName('swell') as THREE.Mesh | undefined
  const fleet = lake.getObjectByName('boats')
  if (!patch || !fleet) return
  const d = hf.lakeDist(cam.x, cam.z)
  const on = d > -240 && cam.y - L.W < 140
  patch.visible = on
  fleet.visible = d > -900
  SWELL.value.z = on ? 260 : 0
  LAKE_LEVEL.value.set(L.W + 0.05, on ? 1 : 0)
  if (on) {
    updateSea(shared.uTime.value)
    if (Math.hypot(cam.x - seen.x, cam.z - seen.z) > 6) {
      // moved in whole steps: vertices keep their place in the waves for as long as possible
      seen.x = Math.round(cam.x / 4) * 4
      seen.z = Math.round(cam.z / 4) * 4
      patch.position.set(seen.x, L.W + 0.05, seen.z)
      patch.updateMatrixWorld(true)
      const p = patch.geometry.attributes.position as THREE.BufferAttribute,
        c = patch.geometry.attributes.color as THREE.BufferAttribute
      const a = p.array as Float32Array,
        ca = c.array as Float32Array
      for (let i = 0; i < p.count; i++) ca[i * 4 + 3] = Math.max(0, Math.min(1, hf.lakeDist(a[i * 3] + seen.x, a[i * 3 + 2] + seen.z) / 60))
      c.needsUpdate = true
      SWELL.value.x = seen.x
      SWELL.value.y = seen.z
    }
  }
  if (!fleet.visible) return
  const t = shared.uTime.value
  for (const o of fleet.children as THREE.InstancedMesh[]) {
    const at = o.userData.at as number[][]
    at.forEach(([x, z, yaw, k, shore, ph], i) => {
      const fx = Math.sin(yaw) * 2,
        fz = Math.cos(yaw) * 2
      const near = Math.hypot(x - cam.x, z - cam.z) < 160 && on ? 1 : 0
      const h = swellAt(x, z, shore, t) * near
      const hf1 = swellAt(x + fx, z + fz, shore, t) * near,
        hs = swellAt(x + fz, z - fx, shore, t) * near
      be.set(-Math.atan2(hf1 - h, 2) * 0.8 + Math.sin(t * 0.9 + ph) * 0.012, yaw + Math.sin(t * 0.13 + ph) * 0.12, Math.atan2(hs - h, 2) * 0.8 + Math.sin(t * 1.25 + ph) * 0.03, 'YXZ')
      bm.makeRotationFromQuaternion(bq.setFromEuler(be)).setPosition(x, L.W + 0.02 + h + Math.sin(t * 0.8 + ph) * 0.015, z)
      bm.scale(new THREE.Vector3(k, k, k))
      o.setMatrixAt(i, bm)
    })
    o.instanceMatrix.needsUpdate = true
  }
}

/** shoreline as a flat [x,z,...] polygon (for the map) */
export function lakeOutline(hf: Heightfield, n = 180): number[] {
  const L = hf.lake
  const out: number[] = []
  if (!L) return out
  for (let i = 0; i < n; i++) {
    const th = (i / n) * Math.PI * 2
    const dx = Math.cos(th) * L.a,
      dz = Math.sin(th) * L.b
    let lo = 0.4,
      hi = 1.6
    for (let it = 0; it < 22; it++) {
      const m = (lo + hi) / 2
      if (hf.lakeDist(L.cx + dx * m, L.cz + dz * m) > 0) lo = m
      else hi = m
    }
    out.push(L.cx + dx * lo, L.cz + dz * lo)
  }
  return out
}
