import * as THREE from 'three'

/** Small signed-distance sculpting kit: shapes are blended smoothly and turned into a mesh (surface nets). */
export type Sdf = (x: number, y: number, z: number) => number
export type Tint = (x: number, y: number, z: number) => [number, number, number]

export const smin = (a: number, b: number, k: number) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k
  return Math.min(a, b) - h * h * k * 0.25
}
export const smax = (a: number, b: number, k: number) => -smin(-a, -b, k)
export const ell = (x: number, y: number, z: number, cx: number, cy: number, cz: number, rx: number, ry: number, rz: number) => {
  const px = x - cx,
    py = y - cy,
    pz = z - cz
  const k0 = Math.hypot(px / rx, py / ry, pz / rz)
  const k1 = Math.hypot(px / (rx * rx), py / (ry * ry), pz / (rz * rz))
  return k1 < 1e-9 ? -Math.min(rx, ry, rz) : (k0 * (k0 - 1)) / k1
}
/** capsule whose radius goes from ra at a to rb at b */
export const cone = (x: number, y: number, z: number, a: number[], b: number[], ra: number, rb: number) => {
  const dx = b[0] - a[0],
    dy = b[1] - a[1],
    dz = b[2] - a[2]
  const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy + (z - a[2]) * dz) / (dx * dx + dy * dy + dz * dz)))
  return Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t, z - a[2] - dz * t) - (ra + (rb - ra) * t)
}

export function sculpt(f: Sdf, lo: number[], hi: number[], cell: number, tint?: Tint): THREE.BufferGeometry {
  const work = carve(f, lo, hi, cell, tint)
  for (;;) {
    const r = work.next()
    if (r.done) return r.value
  }
}
/** the same in small steps, for a loading in which the page has to keep moving */
export function* carve(f: Sdf, lo: number[], hi: number[], cell: number, tint?: Tint): Generator<undefined, THREE.BufferGeometry> {
  const nx = Math.ceil((hi[0] - lo[0]) / cell) + 1,
    ny = Math.ceil((hi[1] - lo[1]) / cell) + 1,
    nz = Math.ceil((hi[2] - lo[2]) / cell) + 1
  const val = new Float32Array(nx * ny * nz).fill(1)
  const at = (i: number, j: number, k: number) => i + nx * (j + ny * k)
  // coarse blocks far from the surface are filled with one sample
  const B = 4
  for (let k0 = 0; k0 < nz; k0 += B)
    for (let j0 = 0; j0 < ny; j0 += B) {
      yield
      for (let i0 = 0; i0 < nx; i0 += B) {
        const d = f(lo[0] + (i0 + B / 2) * cell, lo[1] + (j0 + B / 2) * cell, lo[2] + (k0 + B / 2) * cell)
        const far = Math.abs(d) > cell * B * 1.5
        for (let k = k0; k < Math.min(nz, k0 + B); k++)
          for (let j = j0; j < Math.min(ny, j0 + B); j++)
            for (let i = i0; i < Math.min(nx, i0 + B); i++) val[at(i, j, k)] = far ? d : f(lo[0] + i * cell, lo[1] + j * cell, lo[2] + k * cell)
      }
    }
  const vid = new Int32Array(nx * ny * nz).fill(-1)
  const pos: number[] = []
  const idx: number[] = []
  for (let k = 0; k < nz - 1; k++)
    for (let j = 0; j < ny - 1; j++)
      for (let i = 0; i < nx - 1; i++) {
        let mask = 0
        let sx = 0,
          sy = 0,
          sz = 0,
          n = 0
        const c = [at(i, j, k), at(i + 1, j, k), at(i, j + 1, k), at(i + 1, j + 1, k), at(i, j, k + 1), at(i + 1, j, k + 1), at(i, j + 1, k + 1), at(i + 1, j + 1, k + 1)]
        for (let q = 0; q < 8; q++) if (val[c[q]] < 0) mask |= 1 << q
        if (mask === 0 || mask === 255) continue
        for (let a = 0; a < 8; a++)
          for (const bit of [1, 2, 4]) {
            const b = a | bit
            if (b === a || !((mask >> a) & 1) === !((mask >> b) & 1)) continue
            const t = val[c[a]] / (val[c[a]] - val[c[b]])
            sx += (a & 1) + (bit === 1 ? t : 0)
            sy += ((a >> 1) & 1) + (bit === 2 ? t : 0)
            sz += ((a >> 2) & 1) + (bit === 4 ? t : 0)
            n++
          }
        vid[at(i, j, k)] = pos.length / 3
        pos.push(lo[0] + (i + sx / n) * cell, lo[1] + (j + sy / n) * cell, lo[2] + (k + sz / n) * cell)
      }
  const quad = (a: number, b: number, c: number, d: number, flip: boolean) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return
    if (flip) idx.push(a, c, b, a, d, c)
    else idx.push(a, b, c, a, c, d)
  }
  for (let k = 1; k < nz - 1; k++)
    for (let j = 1; j < ny - 1; j++)
      for (let i = 1; i < nx - 1; i++) {
        const s = val[at(i, j, k)] < 0
        if (s !== val[at(i + 1, j, k)] < 0) quad(vid[at(i, j - 1, k - 1)], vid[at(i, j, k - 1)], vid[at(i, j, k)], vid[at(i, j - 1, k)], !s)
        if (s !== val[at(i, j + 1, k)] < 0) quad(vid[at(i - 1, j, k - 1)], vid[at(i - 1, j, k)], vid[at(i, j, k)], vid[at(i, j, k - 1)], !s)
        if (s !== val[at(i, j, k + 1)] < 0) quad(vid[at(i - 1, j - 1, k)], vid[at(i, j - 1, k)], vid[at(i, j, k)], vid[at(i - 1, j, k)], !s)
      }
  const g = new THREE.BufferGeometry()
  const nor: number[] = [],
    col: number[] = []
  const h = cell * 0.5
  for (let v = 0; v < pos.length; v += 3) {
    if (v % 600 === 0) yield
    const x = pos[v],
      y = pos[v + 1],
      z = pos[v + 2]
    const gx = f(x + h, y, z) - f(x - h, y, z),
      gy = f(x, y + h, z) - f(x, y - h, z),
      gz = f(x, y, z + h) - f(x, y, z - h)
    const l = Math.hypot(gx, gy, gz) || 1
    nor.push(gx / l, gy / l, gz / l)
    // cavity shading: how quickly the surface opens up in front of the point
    const r = 0.022
    const open = f(x + (gx / l) * r, y + (gy / l) * r, z + (gz / l) * r) / r
    const ao = 0.5 + 0.5 * Math.max(0, Math.min(1, open))
    const t = tint ? tint(x, y, z) : [1, 1, 1]
    col.push(t[0] * ao, t[1] * ao, t[2] * ao)
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  g.setIndex(idx)
  return g
}
