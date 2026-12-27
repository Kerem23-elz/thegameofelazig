import * as THREE from 'three'
import type { Heightfield } from './data'
import { shared } from './shared'
import { SKY_REFLECTION } from '../graphics/weatherMaterials'

let lakeWaterM: THREE.MeshStandardMaterial | null = null
/** rippling, depth-coloured water: vertex colour carries depth, the shader adds moving waves and a sky sheen */
export function lakeWater() {
  if (lakeWaterM) return lakeWaterM
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, roughness: 0.05, metalness: 0, depthWrite: false, side: THREE.DoubleSide })
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = shared.uTime
    sh.uniforms.uRefl = shared.uRefl
    sh.uniforms.uCloud = shared.uCloud
    sh.uniforms.uSkyCap = shared.uSkyCap
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWp = (modelMatrix * vec4(transformed, 1.0)).xyz;')
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWp; uniform float uTime, uRefl, uCloud, uSkyCap;')
      .replace('#include <lights_fragment_maps>', SKY_REFLECTION('0.9') + '\nradiance *= vec3(0.55, 0.7, 0.86); // deep water swallows the warm end')
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        { vec2 wp = vWp.xz; float t = uTime;
          float dist = length(vWp - cameraPosition);
          // two wave scales: swell for the open lake, ripples that fade with distance
          vec2 sw = vec2(sin(wp.x * 0.045 + t * 0.7) + sin((wp.x + wp.y) * 0.08 - t * 0.9) * 0.7, cos(wp.y * 0.05 - t * 0.6) + cos((wp.x - wp.y) * 0.07 + t * 0.8) * 0.7);
          vec2 rp = vec2(sin(wp.x * 0.9 + t * 1.3) + sin((wp.x + wp.y) * 1.7 - t * 1.9) * 0.6 + sin(wp.y * 2.9 + t * 2.4) * 0.3,
                         cos(wp.y * 1.1 - t * 1.1) + cos((wp.x - wp.y) * 2.1 + t * 1.7) * 0.6 + cos(wp.x * 3.3 - t * 2.9) * 0.3);
          float fade = 1.0 / (1.0 + dist * 0.02);
          vec2 r = sw * 0.035 + rp * 0.04 * fade;
          normal = normalize(normal + (viewMatrix * vec4(r.x, 0.0, r.y, 0.0)).xyz); }`,
      )
  }
  return (lakeWaterM = m)
}

/** the lake surface: polar grid squeezed hard toward the shore so the shallows are smooth, alpha fades to nothing at the beach */
export function buildLake(hf: Heightfield): THREE.Group {
  const g = new THREE.Group()
  const L = hf.lake
  if (!L) return g
  const NA = 220
  const fr = [0, 0.25, 0.45, 0.6, 0.7, 0.78, 0.84, 0.89, 0.925, 0.95, 0.968, 0.98, 0.99, 0.996, 1.0, 1.008]
  const deep = new THREE.Color('#0a3a55'),
    mid = new THREE.Color('#1c7897'),
    shal = new THREE.Color('#79c8c0'),
    tmp = new THREE.Color()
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
      const depth = Math.min(1, Math.max(0, s / (L.sIn * 1.1)))
      if (depth < 0.45) tmp.copy(shal).lerp(mid, depth / 0.45)
      else tmp.copy(mid).lerp(deep, Math.min(1, (depth - 0.45) / 0.45))
      const edge = Math.min(1, Math.max(0, s / 14))
      col.push(tmp.r, tmp.g, tmp.b, 0.95 * edge)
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
