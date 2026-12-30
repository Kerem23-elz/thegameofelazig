import * as THREE from 'three'
import type { BuildingData, Heightfield } from './data'
import type { BuildingIndex, RoadIndex } from './roadnet'
import { makeCanvas } from './util'

/** spray paint on blind side walls: one picture sheet and one draw call for the whole town */
const WORDS: [string, string, string][] = [
  ['ELAZIĞ', '#8f1d2c', '#f2e7d5'],
  ['23', '#f2c230', '#1b1b1f'],
  ['GAKGOŞ', '#e9eef2', '#8f1d2c'],
  ['HARPUT', '#2f7fb5', '#e9eef2'],
  ['ÇAYDA ÇIRA', '#e07a2e', '#2a1a12'],
  ['BORDO BEYAZ', '#8f1d2c', '#ffffff'],
  ['MEMLEKET', '#3c9a5f', '#10241a'],
  ['HAZAR', '#38a3b8', '#0e2730'],
]
function sheet() {
  const [c, x] = makeCanvas(1024, 1024)
  let s = 5
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647
  WORDS.forEach(([t, fill, line], i) => {
    const ox = (i % 2) * 512,
      oy = (i >> 1) * 256
    x.save()
    x.beginPath()
    x.rect(ox + 4, oy + 4, 504, 248)
    x.clip()
    x.translate(ox + 256, oy + 132)
    // overspray
    for (let k = 0; k < 14; k++) {
      const a = (rnd() - 0.5) * 380,
        b = (rnd() - 0.5) * 90,
        r = 40 + rnd() * 50
      const g = x.createRadialGradient(a, b, 0, a, b, r)
      g.addColorStop(0, fill + '30')
      g.addColorStop(1, fill + '00')
      x.fillStyle = g
      x.fillRect(a - r, b - r, r * 2, r * 2)
    }
    const size = Math.min(150, 760 / t.length + 24)
    x.font = `900 italic ${size}px "Arial Black", Impact, sans-serif`
    x.textAlign = 'center'
    x.textBaseline = 'middle'
    x.lineJoin = 'round'
    const w = x.measureText(t).width
    if (w > 440) x.scale(440 / w, 1)
    x.rotate(-0.05)
    x.lineWidth = 22
    x.strokeStyle = line
    x.strokeText(t, 0, 0)
    x.lineWidth = 8
    x.strokeStyle = fill
    x.strokeText(t, 3, 4)
    x.fillStyle = fill
    x.fillText(t, 0, 0)
    // runs of paint
    for (let k = 0; k < 7; k++) {
      x.fillStyle = k % 2 ? fill : line
      x.fillRect((rnd() - 0.5) * Math.min(w, 430), size * 0.3, 2 + rnd() * 2, 14 + rnd() * 46)
    }
    x.restore()
  })
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return t
}

export function buildGraffiti(ix: BuildingIndex, roads: RoadIndex, hf: Heightfield, buildings: BuildingData[], skip: Set<number>, max = 160): THREE.InstancedMesh {
  const spots: [number, number, number, number, number][] = []
  const E = ix.edges
  for (let e = 0; e < ix.edgeBuilding.length && spots.length < max; e++) {
    // a fixed draw, the same for everybody who plays together
    if ((Math.imul(e, 2654435761) >>> 0) % 3 || skip.has(ix.edgeBuilding[e])) continue
    // only works and stores have walls without windows
    if (buildings[ix.edgeBuilding[e]].t !== 4) continue
    const ax = E[e * 4],
      az = E[e * 4 + 1],
      dx = E[e * 4 + 2] - ax,
      dz = E[e * 4 + 3] - az,
      l = Math.hypot(dx, dz)
    if (l < 6 || l > 70) continue
    const mx = ax + dx / 2,
      mz = az + dz / 2
    const nx = dz / l,
      nz = -dx / l
    const s = ix.insideAny(mx + nx * 0.6, mz + nz * 0.6, 0) ? -1 : 1
    if (ix.insideAny(mx + nx * s * 4, mz + nz * s * 4, 0)) continue
    const c = roads.nearest(mx, mz, 40)
    if (!c || c.d - c.hw < 2) continue
    // where the ground runs along the wall
    if (Math.abs(hf.at(ax, az) - hf.at(ax + dx, az + dz)) > 1.2) continue
    spots.push([mx + nx * s * 0.05, Math.max(hf.at(ax, az), hf.at(ax + dx, az + dz)) + 1.35, mz + nz * s * 0.05, Math.atan2(nx * s, nz * s), Math.min(1.15, l / 7)])
  }
  const g = new THREE.PlaneGeometry(4.2, 2.1)
  const tile = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, spots.length)), 1)
  g.setAttribute('aTile', tile)
  const m = new THREE.MeshStandardMaterial({ map: sheet(), transparent: true, depthWrite: false, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aTile;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv = vec2(uv.x * 0.5 + mod(aTile, 2.0) * 0.5, 1.0 - (floor(aTile * 0.5) + 1.0 - uv.y) * 0.25);')
    // worn by sun and rain
    sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.a *= 0.82;')
  }
  const im = new THREE.InstancedMesh(g, m, Math.max(1, spots.length))
  const o = new THREE.Object3D()
  spots.forEach(([x, y, z, r, k], i) => {
    o.position.set(x, y, z)
    o.rotation.y = r
    o.scale.setScalar(k)
    o.updateMatrix()
    im.setMatrixAt(i, o.matrix)
    tile.setX(i, i % WORDS.length)
  })
  im.count = spots.length
  im.receiveShadow = true
  im.frustumCulled = false
  im.name = 'graffiti'
  return im
}
