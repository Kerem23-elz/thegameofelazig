import * as THREE from 'three'
import type { Heightfield } from './data'
import { LAKE_MID, lakeWater } from '../graphics/water'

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
  return g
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
