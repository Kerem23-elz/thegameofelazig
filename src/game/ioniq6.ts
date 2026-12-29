import * as THREE from 'three'
import type { Shell } from './carshell'

/**
 * The Ioniq 6 in detail. Its lamps, black panels and trims are drawn as outlines in the front, side and rear view, taken from the real car,
 * and projected onto the body, so they follow every curve of it.
 */
type Axis = 'front' | 'rear' | 'side'
interface Hit {
  p: THREE.Vector3
  n: THREE.Vector3
}
type V8 = number[] // x y z, normal, and its place u v in the view
/** looks straight at the body from one side: tells where a point of that view lies on it, and cuts shapes out of its skin */
function projector(geo: THREE.BufferGeometry, axis: Axis, keep: (z: number) => boolean) {
  const P = geo.attributes.position.array,
    N = geo.attributes.normal.array,
    I = geo.index!.array
  const S = 0.06
  const bins = new Map<number, number[]>()
  const key = (a: number, b: number) => (a + 512) * 2048 + b + 512
  const U = (v: number) => (axis === 'side' ? P[v * 3 + 2] : P[v * 3])
  const D = (v: number) => (axis === 'side' ? P[v * 3] : axis === 'front' ? P[v * 3 + 2] : -P[v * 3 + 2])
  for (let i = 0; i < I.length; i += 3) {
    const a = I[i],
      b = I[i + 1],
      c = I[i + 2]
    if (!keep(P[a * 3 + 2])) continue
    const us = [U(a), U(b), U(c)],
      vs = [P[a * 3 + 1], P[b * 3 + 1], P[c * 3 + 1]]
    for (let x = Math.floor(Math.min(...us) / S); x <= Math.floor(Math.max(...us) / S); x++)
      for (let y = Math.floor(Math.min(...vs) / S); y <= Math.floor(Math.max(...vs) / S); y++) {
        const k = key(x, y)
        const l = bins.get(k)
        if (l) l.push(i)
        else bins.set(k, [i])
      }
  }
  const face = (v: number) => (axis === 'side' ? N[v * 3] : axis === 'front' ? N[v * 3 + 2] : -N[v * 3 + 2])
  /** the part of the skin that lies inside a convex shape of the view, as triangles */
  const cut = (shape: [number, number][]): V8[] => {
    let area = 0
    shape.forEach(([x, y], i) => {
      const q = shape[(i + 1) % shape.length]
      area += x * q[1] - q[0] * y
    })
    if (Math.abs(area) < 1e-9) return []
    const c = area > 0 ? shape : [...shape].reverse()
    const xs = c.map((q) => q[0]),
      ys = c.map((q) => q[1])
    const seen = new Set<number>()
    const out: V8[] = []
    for (let x = Math.floor(Math.min(...xs) / S); x <= Math.floor(Math.max(...xs) / S); x++)
      for (let y = Math.floor(Math.min(...ys) / S); y <= Math.floor(Math.max(...ys) / S); y++)
        for (const i of bins.get(key(x, y)) ?? []) {
          if (seen.has(i)) continue
          seen.add(i)
          const t = [I[i], I[i + 1], I[i + 2]]
          if (face(t[0]) + face(t[1]) + face(t[2]) < (axis !== 'side' ? 0.3 : Math.abs(P[t[0] * 3 + 2]) > 2.13 ? 1.35 : 0.1)) continue // round the corners the end views take over
          let poly: V8[] = t.map((v) => [P[v * 3], P[v * 3 + 1], P[v * 3 + 2], N[v * 3], N[v * 3 + 1], N[v * 3 + 2], U(v), P[v * 3 + 1]])
          for (let e = 0; e < c.length && poly.length; e++) {
            const [ax, ay] = c[e],
              [bx, by] = c[(e + 1) % c.length]
            if (Math.hypot(bx - ax, by - ay) < 1e-7) continue
            const side = (q: V8) => (bx - ax) * (q[7] - ay) - (by - ay) * (q[6] - ax)
            const next: V8[] = []
            poly.forEach((q, k) => {
              const w = poly[(k + 1) % poly.length]
              const d0 = side(q),
                d1 = side(w)
              if (d0 >= 0) next.push(q)
              if (d0 >= 0 !== d1 >= 0) {
                const f = d0 / (d0 - d1)
                next.push(q.map((n, z) => n + (w[z] - n) * f))
              }
            })
            poly = next
          }
          for (let k = 1; k < poly.length - 1; k++) out.push(poly[0], poly[k], poly[k + 1])
        }
    return out
  }
  const hit = (u: number, v: number): Hit | null => {
    let best = -1e9,
      found: Hit | null = null
    for (const i of bins.get(key(Math.floor(u / S), Math.floor(v / S))) ?? []) {
      const a = I[i],
        b = I[i + 1],
        c = I[i + 2]
      const ua = U(a),
        ub = U(b),
        uc = U(c),
        va = P[a * 3 + 1],
        vb = P[b * 3 + 1],
        vc = P[c * 3 + 1]
      const d = (vb - vc) * (ua - uc) + (uc - ub) * (va - vc)
      if (Math.abs(d) < 1e-10) continue
      const l0 = ((vb - vc) * (u - uc) + (uc - ub) * (v - vc)) / d,
        l1 = ((vc - va) * (u - uc) + (ua - uc) * (v - vc)) / d,
        l2 = 1 - l0 - l1
      if (l0 < -1e-4 || l1 < -1e-4 || l2 < -1e-4) continue
      const depth = D(a) * l0 + D(b) * l1 + D(c) * l2
      if (depth <= best) continue
      best = depth
      const mix = (A: ArrayLike<number>, q: number) => A[a * 3 + q] * l0 + A[b * 3 + q] * l1 + A[c * 3 + q] * l2
      found = { p: new THREE.Vector3(mix(P, 0), mix(P, 1), mix(P, 2)), n: new THREE.Vector3(mix(N, 0), mix(N, 1), mix(N, 2)).normalize() }
    }
    return found
  }
  return { cut, hit }
}

type Line = [number, number][]
const at = (l: Line, u: number) => {
  const up = l[l.length - 1][0] > l[0][0]
  for (let i = 1; i < l.length; i++) if (up ? u <= l[i][0] : u >= l[i][0]) return l[i - 1][1] + ((l[i][1] - l[i - 1][1]) * (u - l[i - 1][0])) / (l[i][0] - l[i - 1][0] || 1)
  return l[l.length - 1][1]
}

let pixels: THREE.CanvasTexture | null = null
/** one parametric pixel: a rounded square with a dark joint round it */
export function pixelTexture() {
  if (pixels) return pixels
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const g = c.getContext('2d')!
  g.fillStyle = '#1c0506'
  g.fillRect(0, 0, 64, 64)
  const s = g.createLinearGradient(0, 6, 0, 58)
  s.addColorStop(0, '#ff6a60')
  s.addColorStop(0.5, '#e2141c')
  s.addColorStop(1, '#9c0a10')
  g.fillStyle = s
  g.beginPath()
  g.roundRect(7, 7, 50, 50, 5)
  g.fill()
  pixels = new THREE.CanvasTexture(c)
  pixels.wrapS = pixels.wrapT = THREE.RepeatWrapping
  pixels.colorSpace = THREE.SRGBColorSpace
  pixels.anisotropy = 8
  return pixels
}

export interface Mats {
  paint: THREE.Material
  gloss: THREE.Material
  trim: THREE.Material
  chrome: THREE.Material
  head: THREE.Material
  drl: THREE.Material
  brake: THREE.Material
  letters: THREE.Material
}

export function dressIoniq6(body: THREE.Object3D, shell: Shell, L: number, m: Mats, fine: boolean) {
  const F = L / 2,
    R = -L / 2
  const view = {
    front: projector(shell.outer, 'front', (z) => z > F - 0.72),
    rear: projector(shell.outer, 'rear', (z) => z < R + 0.42),
    side: projector(shell.outer, 'side', () => true),
  }
  const mesh = (pos: number[], idx: number[], uv: number[], mat: THREE.Material) => {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
    g.setIndex(idx)
    g.computeVertexNormals()
    const me = new THREE.Mesh(g, mat)
    body.add(me)
    return me
  }
  /** lays a convex shape of a view on the body; sx mirrors it to the other side */
  const lay = (axis: Axis, sx: number, shapes: [number, number][][], off: number, mat: THREE.Material, uvOf: (u: number, v: number) => [number, number] = () => [0, 0]) => {
    const pos: number[] = [],
      nor: number[] = [],
      uv: number[] = []
    for (const sh of shapes) {
      const t = view[axis].cut(axis === 'side' || sx > 0 ? sh : sh.map(([x, y]) => [-x, y]))
      const mir = axis === 'side' ? sx : 1
      for (let i = 0; i < t.length; i += 3)
        for (const k of mir < 0 ? [0, 2, 1] : [0, 1, 2]) {
          const q = t[i + k]
          pos.push((q[0] + q[3] * off) * mir, q[1] + q[4] * off, q[2] + q[5] * off)
          nor.push(q[3] * mir, q[4], q[5])
          uv.push(...uvOf(axis === 'side' ? q[6] : q[6] * sx, q[7]))
        }
    }
    if (!pos.length) return
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
    g.setIndex([...Array(pos.length / 3).keys()])
    body.add(new THREE.Mesh(g, mat))
  }
  /** the area between two lines of a view. uv counts pixels of 28 mm */
  const patch = (axis: Axis, sx: number, lo: Line, hi: Line, off: number, mat: THREE.Material) => {
    const cols = [...new Set([...lo, ...hi].map(([u]) => u))].sort((a, b) => a - b)
    const shapes = cols.slice(1).map((u, i): [number, number][] => [[cols[i], at(lo, cols[i])], [u, at(lo, u)], [u, at(hi, u)], [cols[i], at(hi, cols[i])]])
    lay(axis, sx, shapes, off, mat, (u, v) => [u / 0.028, (v - at(lo, u)) / 0.028])
  }
  /** a line of even width along the given points */
  const stroke = (axis: Axis, sx: number, p: Line, w: number, off: number, mat: THREE.Material) =>
    lay(axis, sx, p.slice(1).map(([x1, y1], i): [number, number][] => {
      const [x0, y0] = p[i]
      const d = Math.hypot(x1 - x0, y1 - y0)
      const nx = (-(y1 - y0) / d) * w * 0.5,
        ny = ((x1 - x0) / d) * w * 0.5
      const ex = ((x1 - x0) / d) * w * 0.3,
        ey = ((y1 - y0) / d) * w * 0.3
      return [[x0 - nx - ex, y0 - ny - ey], [x1 - nx + ex, y1 - ny + ey], [x1 + nx + ex, y1 + ny + ey], [x0 + nx - ex, y0 + ny - ey]]
    }), off, mat)
  const band = (axis: Axis, sx: number, u0: number, u1: number, v0: number, v1: number, off: number, mat: THREE.Material) => patch(axis, sx, [[u0, v0], [u1, v0]], [[u0, v1], [u1, v1]], off, mat)

  for (const sx of [-1, 1]) {
    // ---- front ----
    // almond lamps: low and pointed at the badge, drawn out high along the wing
    const lampLo: Line = [[0.4, 0.622], [0.5, 0.6], [0.66, 0.606], [0.78, 0.645], [0.835, 0.7], [0.875, 0.765], [0.89, 0.795]]
    const lampHi: Line = [[0.4, 0.628], [0.47, 0.672], [0.58, 0.724], [0.7, 0.762], [0.8, 0.79], [0.89, 0.803]]
    patch('front', sx, lampLo, lampHi, 0.004, m.gloss)
    // two pairs of lenses, and the running light below them in two rows of pixels
    for (const x of [0.555, 0.665]) for (const q of [0, 0.043]) band('front', sx, x + q, x + q + 0.034, 0.666 + (x - 0.555) * 0.2, 0.698 + (x - 0.555) * 0.2, 0.009, m.head)
    for (let r = 0; r < 2; r++)
      for (let i = 0; i < (fine ? 11 : 5); i++) {
        const w = fine ? 0.0205 : 0.046
        const x = 0.49 + r * 0.01 + i * (w + 0.005)
        const y = at(lampLo, x + w / 2) + 0.009 + r * 0.017
        band('front', sx, x, x + w, y, y + 0.012, 0.009, m.drl)
      }
    // slim black band from lamp to lamp, running out on the wings
    patch('front', sx, [[0, 0.512], [0.6, 0.514], [0.8, 0.522], [0.93, 0.53]], [[0, 0.556], [0.6, 0.558], [0.8, 0.566], [0.93, 0.574]], 0.004, m.gloss)
    patch('side', sx, [[F - 0.52, 0.572], [F - 0.4, 0.548], [F - 0.1, 0.52]], [[F - 0.52, 0.574], [F - 0.4, 0.584], [F - 0.1, 0.565]], 0.004, m.gloss)
    // low intake with its shutters, and the air curtains behind their upright light
    patch('front', sx, [[0, 0.335], [0.56, 0.335], [0.62, 0.345]], [[0, 0.402], [0.6, 0.402], [0.62, 0.4]], 0.004, m.gloss)
    if (fine) for (const y of [0.352, 0.374]) band('front', sx, 0.1, 0.56, y, y + 0.009, 0.009, m.trim)
    patch('front', sx, [[0.735, 0.262], [0.8, 0.268], [0.9, 0.29]], [[0.735, 0.462], [0.8, 0.46], [0.9, 0.44]], 0.004, m.gloss)
    patch('side', sx, [[F - 0.42, 0.285], [F - 0.2, 0.27], [F - 0.1, 0.27]], [[F - 0.42, 0.29], [F - 0.2, 0.445], [F - 0.1, 0.46]], 0.004, m.gloss)
    band('front', sx, 0.722, 0.737, 0.262, 0.465, 0.012, m.chrome)
    if (fine) band('front', sx, 0.7255, 0.7335, 0.275, 0.452, 0.016, m.drl)
    // dark lower lip
    patch('front', sx, [[0, 0.1], [0.93, 0.1]], [[0, 0.2], [0.93, 0.205]], 0.005, m.trim)

    // ---- flank: black sill that climbs in front of the rear wheel ----
    const zf = F - 0.845 - 0.42,
      zr = R + 1.06 + 0.4
    patch('side', sx, [[zr, 0.1], [zf, 0.1]], [[zr, 0.5], [zr + 0.05, 0.44], [zr + 0.16, 0.34], [zr + 0.34, 0.285], [zr + 0.8, 0.262], [zf, 0.238]], 0.005, m.trim)
    // black lower rear, open at the corner behind the wheel
    patch('side', sx, [[R + 0.02, 0.1], [R + 0.66, 0.1]], [[R + 0.02, 0.585], [R + 0.2, 0.585], [R + 0.5, 0.5], [R + 0.66, 0.46]], 0.005, m.trim)
    patch('side', sx, [[R + 0.13, 0.36], [R + 0.3, 0.32], [R + 0.46, 0.35]], [[R + 0.13, 0.54], [R + 0.22, 0.54], [R + 0.46, 0.39]], 0.009, m.gloss)

    // ---- rear ----
    patch('rear', sx, [[0, 0.1], [0.93, 0.1]], [[0, 0.585], [0.93, 0.585]], 0.005, m.trim)
    patch('rear', sx, [[0, 0.36], [0.5, 0.36], [0.6, 0.4]], [[0, 0.555], [0.56, 0.555], [0.6, 0.54]], 0.009, m.gloss)
    // upright reflector of pixels in its bright frame
    band('rear', sx, 0.655, 0.755, 0.268, 0.572, 0.012, m.chrome)
    band('rear', sx, 0.664, 0.746, 0.278, 0.562, 0.0155, m.gloss)
    patch('rear', sx, [[0.677, 0.292], [0.733, 0.292]], [[0.677, 0.544], [0.733, 0.544]], 0.019, m.brake)
    if (fine) for (let i = 0; i < 4; i++) band('rear', sx, 0.12 + i * 0.12, 0.128 + i * 0.12, 0.205, 0.33, 0.03, m.gloss)
    // the light bar runs the whole width and comes to a point on the flank
    patch('rear', sx, [[0, 0.742], [0.93, 0.742]], [[0, 0.822], [0.93, 0.822]], 0.004, m.gloss)
    patch('rear', sx, [[0, 0.754], [0.9, 0.754]], [[0, 0.81], [0.9, 0.81]], 0.0085, m.brake)
    patch('side', sx, [[R + 0.03, 0.742], [R + 0.3, 0.75], [R + 0.52, 0.772]], [[R + 0.03, 0.822], [R + 0.3, 0.812], [R + 0.52, 0.775]], 0.004, m.gloss)
    patch('side', sx, [[R + 0.03, 0.754], [R + 0.3, 0.762]], [[R + 0.03, 0.81], [R + 0.3, 0.79]], 0.0085, m.brake)

    // ---- flush handles, and the slanting posts of the side windows ----
    for (const z of [0.02, -1.12]) {
      band('side', sx, z, z + 0.19, 0.862, 0.892, 0.001, m.gloss)
      band('side', sx, z + 0.005, z + 0.185, 0.8655, 0.8885, 0.0035, m.paint)
    }
    stroke('side', sx, [[-1.17, 0.975], [-1.1, 1.08], [-1.0, 1.23], [-0.94, 1.345], [-0.92, 1.4]], 0.07, 0.004, m.gloss)
    // the rear door is cut round the wheel arch
    stroke('side', sx, [[-1.17, 0.96], [-1.172, 0.88], [-1.14, 0.78], [-1.06, 0.66], [-0.96, 0.55], [-0.88, 0.45], [-0.83, 0.36], [-0.8, 0.285]], 0.008, 0.0025, m.gloss)
  }
  // square radar window in the middle of the intake
  band('front', 1, -0.08, 0.08, 0.318, 0.418, 0.012, m.gloss)
  // ---- two spoilers: one at the foot of the window, one closing the boot ----
  const wing = (hw: number, z0: number, z1: number, yTip: number, drop: number, thick: number, under: THREE.Material) => {
    const n = fine ? 28 : 10,
      k = 5
    const top: number[] = [],
      uv: number[] = [],
      idx: number[] = []
    const put = (i: number, j: number, low: boolean): [number, number, number] => {
      const q = Math.sin(((i / n) * 2 - 1) * Math.PI * 0.5),
        t = j / k
      const x = hw * q
      const e = Math.sqrt(Math.max(0, 1 - Math.abs(q) ** 5)) // ends come down onto the body
      const zz = z0 + (z1 + 0.1 * q * q - z0) * t
      const s = shell.onTop(x, zz)
      const y = s[1] + 0.003 + Math.max(0, yTip - drop * q * q - shell.onTop(x, z1 + 0.1 * q * q)[1]) * e * t ** 1.5
      return [x, low ? Math.max(s[1] - 0.01, y - thick * e) : y, s[2] - (low ? 0 : 0.012 * t)]
    }
    for (const low of [false, true])
      for (let i = 0; i <= n; i++) for (let j = 0; j <= k; j++) {
        top.push(...put(i, j, low))
        uv.push(0, 0)
      }
    const o = (n + 1) * (k + 1)
    const lowIdx: number[] = []
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < k; j++) {
        const a = i * (k + 1) + j,
          b = a + k + 1
        idx.push(a, b, a + 1, b, b + 1, a + 1)
        lowIdx.push(o + a, o + a + 1, o + b, o + b, o + a + 1, o + b + 1)
      }
      const a = i * (k + 1) + k,
        b = a + k + 1
      lowIdx.push(a, b, o + a, b, o + b, o + a)
    }
    mesh(top, idx, uv, m.paint).castShadow = true
    mesh(top, lowIdx, uv, under)
    return put
  }
  const up = wing(0.62, R + 0.64, R + 0.27, 1.128, 0.02, 0.028, m.gloss)
  wing(0.8, R + 0.17, R + 0.035, 0.948, 0.035, 0.022, m.gloss)
  // third brake light: a row of pixels in the edge of the upper one
  {
    const pos: number[] = [],
      uv: number[] = [],
      idx: number[] = []
    const n = fine ? 28 : 10
    for (let i = Math.round(n * 0.27); i <= Math.round(n * 0.73); i++) {
      const a = up(i, 5, false),
        b = up(i, 5, true)
      const y0 = b[1] + (a[1] - b[1]) * 0.2,
        y1 = a[1] - (a[1] - b[1]) * 0.15
      pos.push(a[0], y1, a[2] - 0.004, b[0], y0, b[2] - 0.012)
      uv.push(a[0] / 0.02, 1, a[0] / 0.02, 0)
    }
    for (let a = 0; a + 3 < pos.length / 3; a += 2) idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3)
    mesh(pos, idx, uv, m.brake)
  }
  // ---- the flat badge: an oval with its leaning H ----
  const badge = (axis: Axis, y: number, s: number) => {
    const h = view[axis].hit(0, y)
    if (!h) return
    const g = new THREE.Group()
    const bar = (x0: number, y0: number, x1: number, y1: number, w: number) => {
      const b = new THREE.Mesh(new THREE.BoxGeometry(w, Math.hypot(x1 - x0, y1 - y0), 0.006), m.chrome)
      b.position.set((x0 + x1) / 2, (y0 + y1) / 2, 0)
      b.rotation.z = -Math.atan2(x1 - x0, y1 - y0)
      g.add(b)
    }
    g.add(new THREE.Mesh(new THREE.TorusGeometry(1, 0.085, 6, fine ? 36 : 14).scale(0.066, 0.036, 0.04), m.chrome))
    if (fine) {
      bar(-0.034, -0.022, -0.014, 0.027, 0.01)
      bar(0.014, -0.027, 0.034, 0.022, 0.01)
      bar(-0.023, -0.004, 0.023, 0.004, 0.009)
    }
    g.scale.setScalar(s)
    g.position.copy(h.p).addScaledVector(h.n, 0.007)
    g.lookAt(h.p.clone().addScaledVector(h.n, 1))
    g.updateMatrix()
    // straight into the car: groups would keep the pieces from being merged
    for (const c of [...g.children]) {
      c.updateMatrix()
      c.applyMatrix4(g.matrix)
      body.add(c)
    }
  }
  badge('front', 0.652, 1)
  badge('rear', 0.985, 0.85)
  const w = 0.3
  patch('rear', 1, [[w / 2 - w, 0.846], [w / 2, 0.846]], [[w / 2 - w, 0.892], [w / 2, 0.892]], 0.006, m.letters)
  // the word is read from behind: its own uv, left to right
  const word = body.children[body.children.length - 1] as THREE.Mesh
  const p = word.geometry.attributes.position,
    t = word.geometry.attributes.uv
  for (let i = 0; i < p.count; i++) t.setXY(i, 0.5 - p.getX(i) / w, t.getY(i) / (0.046 / 0.028))
}

/** 20 inch turbine wheel, one half circle of the five sectors: dark blades with bright turned edges. Lies in the y-z plane, faces +x. */
export function ioniqRim(R: number, rr: number, tw: number, sx: number, dark: THREE.Material, bright: THREE.Material, fine: boolean): THREE.Mesh[] {
  const out: Record<'dark' | 'bright', number[]> = { dark: [], bright: [] }
  const P = (r: number, a: number, x: number): [number, number, number] => [sx * (tw * (0.72 - 0.34 * (1 - Math.min(1, r / rr)) ** 1.6) + x), Math.cos(a) * r * R, Math.sin(a) * r * R * sx]
  const quad = (to: number[], c: [number, number][], x: number, depth: number) => {
    const f = c.map(([r, a]) => P(r, a, x)),
      b = c.map(([r, a]) => P(r, a, x - depth))
    const tri = (p: number[], q: number[], s: number[]) => (sx > 0 ? to.push(...p, ...q, ...s) : to.push(...p, ...q, ...s))
    for (let i = 1; i < c.length - 1; i++) tri(f[0], f[i], f[i + 1])
    if (depth > 0.01) for (let i = 0; i < c.length; i++) {
      const j = (i + 1) % c.length
      tri(f[i], b[i], b[j])
      tri(f[i], b[j], f[j])
    }
  }
  /** a bar from one polar point to another */
  const bar = (to: number[], r0: number, a0: number, r1: number, a1: number, w0: number, w1: number, x: number, depth: number) => {
    const p = [Math.cos(a0) * r0, Math.sin(a0) * r0],
      q = [Math.cos(a1) * r1, Math.sin(a1) * r1]
    const d = Math.hypot(q[0] - p[0], q[1] - p[1])
    const nx = -(q[1] - p[1]) / d,
      ny = (q[0] - p[0]) / d
    const pol = (x0: number, y0: number): [number, number] => [Math.hypot(x0, y0), Math.atan2(y0, x0)]
    quad(to, [pol(p[0] - nx * w0, p[1] - ny * w0), pol(q[0] - nx * w1, q[1] - ny * w1), pol(q[0] + nx * w1, q[1] + ny * w1), pol(p[0] + nx * w0, p[1] + ny * w0)], x, depth)
  }
  const D = Math.PI / 180
  const rim = rr - 0.02
  for (let s = 0; s < 5; s++) {
    const o = s * 72 * D
    const a = (d: number) => o + d * D
    // dark structure
    bar(out.dark, 0.1, a(-4), 0.46, a(5), 0.045, 0.06, 0, 0.03)
    bar(out.dark, 0.1, a(30), 0.5, a(33), 0.045, 0.06, 0, 0.03)
    quad(out.dark, [[0.42, a(-3)], [rim, a(-13)], [rim, a(2)], [rim, a(21)], [0.47, a(13)]], -0.001, 0.028)
    bar(out.dark, 0.46, a(33), rim, a(41), 0.06, 0.055, 0, 0.03)
    // turned faces: straight spoke that forks, a broad facet at the rim, and the thin neighbour
    bar(out.bright, 0.13, a(-3), 0.45, a(5), 0.012, 0.017, 0.003, 0)
    bar(out.bright, 0.44, a(5), rim, a(-10), 0.02, 0.024, 0.003, 0)
    bar(out.bright, 0.44, a(5), rim, a(19), 0.016, 0.02, 0.003, 0)
    quad(out.bright, [[0.5, a(12)], [rim, a(15)], [rim, a(33)], [0.6, a(20)]], 0.004, 0)
    bar(out.bright, 0.13, a(29), 0.52, a(35), 0.012, 0.014, 0.003, 0)
    bar(out.bright, 0.51, a(35), rim, a(46), 0.016, 0.045, 0.003, 0)
    if (fine) bar(out.bright, 0.51, a(35), rim - 0.03, a(33), 0.01, 0.008, 0.003, 0)
  }
  return (['dark', 'bright'] as const).map((k) => {
    const g = new THREE.BufferGeometry()
    const v = out[k]
    // every face looks outward, whichever way round its corners were listed
    for (let i = 0; i < v.length; i += 9) {
      const nx = (v[i + 4] - v[i + 1]) * (v[i + 8] - v[i + 2]) - (v[i + 5] - v[i + 2]) * (v[i + 7] - v[i + 1])
      if (nx * sx < -1e-9) for (let q = 0; q < 3; q++) [v[i + 3 + q], v[i + 6 + q]] = [v[i + 6 + q], v[i + 3 + q]]
    }
    g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3))
    g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((v.length / 3) * 2), 2))
    g.computeVertexNormals()
    g.setIndex([...Array(v.length / 3).keys()])
    return new THREE.Mesh(g, k === 'dark' ? dark : bright)
  })
}
