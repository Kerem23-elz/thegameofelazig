import * as THREE from 'three'

/**
 * Low-detail copy for objects seen from afar: vertices closer than `cell` metres melt into one and the triangles that
 * collapse are dropped. Corners keep their own normal and colour, so paint, lamps and shading stay where they were.
 */
export function simplify(src: THREE.BufferGeometry, cell: number): THREE.BufferGeometry {
  const g = src.index ? src.toNonIndexed() : src
  const pos = g.attributes.position
  const cells = new Map<string, number>()
  const sum: number[] = []
  const of = new Int32Array(pos.count)
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      y = pos.getY(i),
      z = pos.getZ(i)
    const k = Math.round(x / cell) + ',' + Math.round(y / cell) + ',' + Math.round(z / cell)
    let c = cells.get(k)
    if (c === undefined) {
      c = sum.length / 4
      cells.set(k, c)
      sum.push(0, 0, 0, 0)
    }
    of[i] = c
    sum[c * 4] += x
    sum[c * 4 + 1] += y
    sum[c * 4 + 2] += z
    sum[c * 4 + 3]++
  }
  const keep: number[] = []
  const seen = new Set<string>()
  for (let t = 0; t < pos.count; t += 3) {
    const a = of[t],
      b = of[t + 1],
      c = of[t + 2]
    if (a === b || b === c || a === c) continue
    const k = [a, b, c].sort((p, q) => p - q).join()
    if (seen.has(k)) continue
    seen.add(k)
    keep.push(t, t + 1, t + 2)
  }
  const out = new THREE.BufferGeometry()
  for (const [name, at] of Object.entries(g.attributes)) {
    const n = at.itemSize
    const arr = new Float32Array(keep.length * n)
    keep.forEach((v, i) => {
      const c = of[v] * 4
      for (let j = 0; j < n; j++) arr[i * n + j] = name === 'position' ? sum[c + j] / sum[c + 3] : at.getComponent(v, j)
    })
    out.setAttribute(name, new THREE.BufferAttribute(arr, n))
  }
  return out
}
