import * as THREE from 'three'

/** Uniforms shared by all procedural materials. Updated by the sky/weather system each frame. */
export const shared = {
  uBal: { value: 0 }, // radius of the 3D balconies; the painted ones start beyond it
  uNight: { value: 0 },
  uWet: { value: 0 },
  uRain: { value: 0 }, // rain falling right now, 0..1
  uCloud: { value: 0 }, // rain clouds, 0..1
  uSkyCap: { value: 1 }, // luminance of the sky as drawn
  uRefl: { value: 1 }, // how much brighter the mirrored sky is than the ambient light
  uIn: { value: 0 }, // 1 while the eye is under a roof: no snow on the floors round it
  uSnow: { value: 0 }, // snow lying on the ground, 0..1
  uTime: { value: 0 },
  uSunDir: { value: new THREE.Vector3(0, 1, 0) }, // towards the sun
  uSunCol: { value: new THREE.Color(0, 0, 0) }, // its light as it falls on a wall that faces it; black at night
}

export const tmpV = new THREE.Vector3()

export function mergeGeometries(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  let vc = 0,
    ic = 0
  for (const p of parts) {
    vc += p.attributes.position.count
    ic += p.index ? p.index.count : p.attributes.position.count
  }
  const names = Object.keys(parts[0].attributes)
  const attrs: Record<string, Float32Array> = {}
  for (const n of names) attrs[n] = new Float32Array(vc * parts[0].attributes[n].itemSize)
  const index = new Uint32Array(ic)
  let vo = 0,
    io = 0
  for (const p of parts) {
    for (const n of names) attrs[n].set(p.attributes[n].array as Float32Array, vo * p.attributes[n].itemSize)
    const cnt = p.attributes.position.count
    if (p.index) for (let i = 0; i < p.index.count; i++) index[io++] = p.index.getX(i) + vo
    else for (let i = 0; i < cnt; i++) index[io++] = vo + i
    vo += cnt
  }
  const g = new THREE.BufferGeometry()
  for (const n of names) g.setAttribute(n, new THREE.BufferAttribute(attrs[n], parts[0].attributes[n].itemSize))
  g.setIndex(new THREE.BufferAttribute(index, 1))
  return g
}
