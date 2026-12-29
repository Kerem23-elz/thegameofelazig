import * as THREE from 'three'

/** Everything that gives a car its silhouette. z runs forward, heights are metres above the road. */
export interface ShellShape {
  /** rear window base, roof rear, roof front, windscreen base */
  zRB: number
  zRT: number
  zFT: number
  zFB: number
  belt: number
  /** shoulder line, tail to nose: bonnet and boot edges, belt line in between */
  shoulder: [number, number][]
  /** centre line of the roof, only between zRB and zFB */
  roof: [number, number][]
  /** how far the glass leans in per metre of height */
  tumble: number
  ground: number
  /** centre pillars, and where the side glass ends at the back */
  pillars: number[]
  sideRear: number
  rearGlass: boolean
  bed?: [number, number]
  /** how far the bonnet edge lies behind the bumper */
  lean?: number
  /** upper edge of the side windows where it leaves the roof line, tail to nose */
  sideTop?: [number, number][]
  /** foot of the rear window where the body goes on sloping behind it */
  zGlass?: number
  /** how square the body is: 0 soft, 1 like a folded box */
  square: number
}

export interface Shell {
  /** groups: 0 paint, 1 glass, 2 black trim */
  outer: THREE.BufferGeometry
  /** groups: 0 roof lining and pillars, 1 door cards */
  inner: THREE.BufferGeometry | null
  sideX(y: number, z: number): number
  /** point of bonnet, roof or boot at x for the section at z */
  onTop(x: number, z: number): [number, number, number]
  shoulderAt(z: number): number
  bend(x: number, y: number, z: number): number
}

const line = (p: [number, number][], z: number) => {
  if (z <= p[0][0]) return p[0][1]
  for (let i = 1; i < p.length; i++) if (z <= p[i][0]) return p[i - 1][1] + ((p[i][1] - p[i - 1][1]) * (z - p[i - 1][0])) / (p[i][0] - p[i - 1][0])
  return p[p.length - 1][1]
}
/** the same line with its corners rounded over about r metres */
const soft = (p: [number, number][], z: number, r: number) => {
  let s = 0,
    w = 0
  for (let q = -4; q <= 4; q++) {
    const k = Math.exp((-q * q) / 6)
    s += line(p, z + (q / 4) * r) * k
    w += k
  }
  return s / w
}

/**
 * The whole body as one skin: every section climbs the flank, turns in at the shoulder, follows the side glass up to the roof edge
 * and crosses to the middle. Bonnet, pillars, roof and boot therefore share one surface and reflections run across the car unbroken.
 */
export function buildShell(L: number, W: number, H: number, wheelR: number, archZ: number[], s: ShellShape, detail: boolean, boxy: boolean): Shell {
  const F = L / 2,
    R = -L / 2
  const AR = wheelR + 0.055
  const bend = (x: number, y: number, z: number) => {
    const e = Math.abs(z) - (L / 2 - 0.6)
    if (e <= 0) return z
    const t = Math.min(1.25, e / 0.6)
    const q = Math.min(1.1, Math.abs(x) / (W * 0.48))
    // seen from the side the face leans back above the bumper, and tucks in a little below it
    const box = s.square > 0.9
    const v = y > 0.5 ? Math.min(1.35, (y - 0.5) / 0.27) : Math.max(-1, (y - 0.5) / 0.34) * 0.6
    const lean = boxy ? (z > 0 && !box ? 0.09 : 0) : box ? 0.02 : z > 0 ? (s.lean ?? 0.1) : 0.045
    return z - Math.sign(z) * t * t * ((boxy ? (box ? 0.09 : 0.2) : box ? 0.12 : z > 0 ? 0.36 : 0.3) * Math.pow(q, 2.7) + lean * v * v)
  }
  const plan = (z: number) => {
    // modern bodies draw in towards nose and tail over a longer way than the folded-box ones
    const r = s.square > 0.6 ? 0.55 : 0.85,
      k = s.square > 0.6 ? 0.09 : 0.12
    const d = Math.max(0, Math.abs(z) - (F - r)) / r
    return W * 0.495 * (1 - k + k * Math.sqrt(Math.max(0, 1 - d * d)))
  }
  const endRound = (z: number) => {
    const q = Math.max(0, 1 - (F - Math.abs(z)) / 0.13)
    return 1 - Math.sqrt(Math.max(0, 1 - q * q))
  }
  /** the leading edge of a modern bonnet rolls over into the face */
  const roll = (z: number) => {
    const q = Math.max(0, 1 - (F - z) / 0.24)
    return s.square > 0.9 ? 0 : 1 - Math.sqrt(Math.max(0, 1 - q * q))
  }
  const shoulderAt = (z: number) => soft(s.shoulder, z, 0.13) - endRound(z) * (boxy ? 0.05 : 0.06) - roll(z) * 0.045
  /** two creases run down the bonnet from the pillars to the badge */
  const crease = (x: number, z: number) => {
    if (boxy || s.square > 0.9 || z < s.zFB + 0.04 || z > F - 0.12) return 0
    const t = (z - s.zFB) / (F - s.zFB)
    const k = Math.min(1, (z - s.zFB - 0.04) / 0.2) * Math.min(1, (F - 0.12 - z) / 0.25)
    const d = (Math.abs(x) - W * (0.3 - 0.1 * t)) / 0.05
    return k * 0.011 * (d < 0 ? Math.exp(-d * d * 0.12) : Math.exp(-d * d * 2.2))
  }
  /** the windscreen and rear window are curved in plan */
  const sweepAt = (z: number) => {
    const front = z > s.zFT ? Math.min(1, (z - s.zFT) / (s.zFB - s.zFT)) * Math.max(0, 1 - Math.max(0, z - s.zFB) / 0.7) : 0
    const back = s.rearGlass && z < s.zRT ? Math.min(1, (s.zRT - z) / (s.zRT - s.zRB)) * Math.max(0, 1 - Math.max(0, s.zRB - z) / 0.5) : 0
    return (boxy ? 0.07 : 0.13) * front ** 0.7 - 0.09 * back ** 0.7
  }
  const inCab = (z: number) => z > s.zRB && z < s.zFB
  const section = (z: number) => {
    const w = plan(z)
    const yS = shoulderAt(z)
    let yb = s.ground + 0.05 * Math.max(0, Math.abs(z) - F + 0.5) + endRound(z) * 0.06
    let arch = 0,
      haunch = 0
    for (const zw of archZ) {
      const d = Math.abs(z - zw)
      if (d < AR) yb = Math.min(yS - 0.06, wheelR + Math.sqrt(AR * AR - d * d) * 0.98)
      haunch = Math.max(haunch, Math.exp(-((d / 0.46) ** 2)))
      arch = Math.max(arch, Math.exp(-(((d - AR) / 0.07) ** 2)), d < AR ? 1 : 0)
    }
    const crown = boxy ? 0.012 : 0.035 + 0.02 * Math.min(1, Math.max(0, (F - Math.abs(z)) / 0.6))
    const deck = yS + 0.012 + crown
    const cab = inCab(z) ? Math.max(deck, soft(s.roof, z, 0.1)) : deck
    const yB = yS + 0.012
    const rc = 0.045
    const yE = yB + Math.max(0, cab - rc - yB)
    const xB = w * 0.915
    const xE = xB - (yE - yB) * s.tumble
    return { w, yS, yb, yB, yE, yC: Math.max(cab, yE + 0.008), xB, xE, arch, haunch }
  }
  type Sec = ReturnType<typeof section>
  const flank = (c: Sec, y: number) => {
    const low = s.ground
    const t = Math.max(0, Math.min(1, (y - low) / (c.yS - low)))
    const m = 1 - s.square // how much the sides are modelled
    let x = 1 - (0.05 + 0.03 * m) * (1 - t) ** 3 - (0.022 + 0.016 * m) * t ** 3 // tucked sill, leaning shoulder
    x += (0.006 + 0.013 * m) * Math.exp(-(((t - 0.82) / 0.05) ** 2)) - (0.006 + 0.016 * m) * Math.exp(-(((t - 0.6) / 0.14) ** 2)) // crisp waistline over a hollow
    x += 0.007 * m * Math.exp(-(((t - 0.24) / 0.09) ** 2)) // second line low on the doors
    x += 0.026 * m * c.haunch * Math.exp(-(((t - 0.68) / 0.24) ** 2)) // muscles over the wheels
    const top = Math.max(0, (t - 0.94) / 0.06)
    x -= 0.03 * top * top
    return c.w * x + 0.014 * c.arch * Math.max(0, 1 - Math.abs(y - c.yb) / 0.22)
  }
  // ---- rows of a half section ----
  const LOW = detail ? [0, 0.04, 0.12, 0.24, 0.36, 0.48, 0.58, 0.67, 0.74, 0.8, 0.86, 0.92, 0.96, 1] : [0, 0.15, 0.4, 0.62, 0.8, 0.94, 1]
  const MID = detail ? 5 : 2
  const TOP = detail ? 13 : 4
  type Kind = 'low' | 'ledge' | 'sill' | 'win' | 'rail' | 'corner' | 'edge' | 'top'
  const kinds: Kind[] = []
  const half = (z: number) => {
    const c = section(z)
    const p: [number, number, number][] = []
    kinds.length = 0
    for (const t of LOW) {
      const y = c.yb + (c.yS - c.yb) * t
      p.push([flank(c, y), y, 0])
      if (p.length > 1) kinds.push('low')
    }
    const h = c.yE - c.yB
    const a = Math.min(0.02, h * 0.1),
      b = Math.min(0.05, h * 0.3),
      r = Math.min(0.028, h * 0.2)
    const at = (y: number): [number, number, number] => {
      const f = h > 1e-4 ? (y - c.yB) / h : 0
      return [c.xB + (c.xE - c.xB) * f + 0.016 * Math.sin(Math.PI * f) * Math.min(1, h * 2), y, 1]
    }
    p.push(at(c.yB))
    kinds.push('ledge')
    p.push(at(c.yB + a))
    kinds.push('sill')
    const glassH = s.sideTop ? Math.max(0.002, Math.min(h - a - b, line(s.sideTop, z) - c.yB - a)) : h - a - b
    for (let i = 1; i <= MID; i++) {
      p.push(at(c.yB + a + (glassH * i) / MID))
      kinds.push('win')
    }
    p.push(at(c.yE - r))
    kinds.push('rail')
    const over = (q: number): [number, number, number] => [c.xE * (1 - q), c.yE + (c.yC - c.yE) * (1 - Math.max(0, 1 - q) ** 2.4) + crease(c.xE * (1 - q), z), 1]
    const q0 = 0.03 / c.xE,
      q1 = 0.07 / c.xE
    const cc = over(q0)
    p.push([cc[0] + 0.016, cc[1] - 0.006, 1])
    kinds.push('corner')
    p.push(over(q0 * 1.4))
    kinds.push('corner')
    p.push(over(q1))
    kinds.push('edge')
    for (let i = 1; i <= TOP; i++) {
      p.push(over(q1 + ((1 - q1) * i) / TOP))
      kinds.push('top')
    }
    const sweep = sweepAt(z)
    return p.map(([x, y, up]) => [x, y, z - (up ? sweep * (x / c.xB) ** 2 : 0)] as [number, number, number])
  }
  // ---- stations ----
  const zs = new Set<number>()
  const NZ = detail ? 46 : 16
  for (let i = 0; i <= NZ; i++) zs.add(R + (L * i) / NZ)
  const na = detail ? 11 : 6
  for (const zw of archZ) {
    for (let i = -na; i <= na; i++) zs.add(zw + Math.sin((i / na) * Math.PI * 0.5) * AR * 0.999)
    zs.add(zw + AR * 1.03).add(zw - AR * 1.03)
  }
  for (const d of [0.012, 0.035, 0.07, 0.12, 0.2, 0.3]) zs.add(R + d).add(F - d)
  const ng = detail ? 12 : 5
  for (let i = 0; i <= ng; i++) zs.add(s.zFT + ((s.zFB - s.zFT) * i) / ng).add(s.zRB + ((s.zRT - s.zRB) * i) / ng)
  const fFrame = Math.min(0.035, (s.zFB - s.zFT) * 0.08),
    rFrame = Math.min(0.035, (s.zRT - s.zRB) * 0.12)
  const cuts = [s.zFT + fFrame, s.zFB - fFrame, s.zRT - rFrame, s.zRB + rFrame, s.sideRear, s.sideRear - 0.02, ...(s.zGlass ? [s.zGlass, s.zGlass + 0.035] : []), ...s.pillars.flatMap((p) => [p - 0.04, p + 0.04]), ...(s.bed ?? [])]
  for (const z of cuts) zs.add(z)
  const must = new Set(cuts)
  const zl = [...zs].filter((z) => z >= R - 1e-6 && z <= F + 1e-6).sort((a, b) => a - b)
  for (let i = zl.length - 2; i > 0; i--) if (!must.has(zl[i]) && (zl[i + 1] - zl[i] < 0.008 || zl[i] - zl[i - 1] < 0.008)) zl.splice(i, 1)

  const M = half(0).length
  const ring = 2 * M - 1 // right flank up, across, left flank down
  const pos: number[] = []
  for (const z of zl) {
    const h = half(z)
    for (let j = 0; j < ring; j++) {
      const m = j < M ? j : ring - 1 - j
      const x = h[m][0] * (j < M ? 1 : -1)
      pos.push(m === M - 1 ? 0 : x, h[m][1], bend(x, h[m][1], h[m][2]))
    }
  }
  const idx: number[][] = [[], [], []],
    inn: number[][] = [[], []]
  for (let i = 0; i < zl.length - 1; i++) {
    const m = (zl[i] + zl[i + 1]) / 2
    const c = section(m)
    const h = c.yE - c.yB
    const cab = h > 0.02
    const glassSide = h > 0.12 && m > s.sideRear && m < s.zFB
    const post = s.pillars.some((p) => Math.abs(m - p) < 0.04) || (m < s.sideRear && m > s.sideRear - 0.02)
    const ws = m > s.zFT + fFrame && m < s.zFB - fFrame,
      rw = s.rearGlass && m < s.zRT - rFrame && m > (s.zGlass ?? s.zRB) + rFrame
    const frame = cab && ((m > s.zFT && m < s.zFB) || (s.rearGlass && m < s.zRT && m > (s.zGlass ?? s.zRB)))
    for (let j = 0; j < ring - 1; j++) {
      const k = kinds[j < M - 1 ? j : ring - 2 - j]
      let g = 0
      if (k === 'win') g = post && glassSide ? 2 : glassSide ? 1 : 0
      else if (k === 'sill') g = glassSide ? 2 : 0
      else if (k === 'rail') g = 0
      else if (k === 'edge') g = frame ? 2 : 0
      else if (k === 'top') g = ws || rw ? 1 : frame ? 2 : 0
      const a = i * ring + j,
        b = a + 1,
        d = a + ring,
        e = d + 1
      const open = s.bed && m > s.bed[0] && m < s.bed[1] && (k === 'top' || k === 'edge')
      if (!open) idx[g].push(a, b, e, a, e, d)
      if (detail && m > s.zRB && m < s.zFB + 0.03) {
        if (k === 'low') inn[1].push(a, e, b, a, d, e)
        else if (g !== 1) inn[0].push(a, e, b, a, d, e)
      }
    }
  }
  // nose and tail
  const cap = (si: number, dir: number) => {
    const y0 = pos[si * ring * 3 + 1],
      ym = (y0 + shoulderAt(zl[si])) / 2
    const base = pos.length / 3,
      RN = 5
    for (let r = 0; r < RN; r++) {
      const f = 1 - r / RN
      for (let j = 0; j < ring; j++) {
        const o = (si * ring + j) * 3
        const x = pos[o] * f,
          y = ym + (pos[o + 1] - ym) * f
        pos.push(x, y, bend(x, y, zl[si]))
      }
    }
    pos.push(0, ym, bend(0, ym, zl[si]))
    const mid = base + ring * RN
    const tri = (a: number, b: number, c: number) => (dir > 0 ? idx[0].push(a, b, c) : idx[0].push(a, c, b))
    for (let j = 0; j < ring; j++) {
      const n = (j + 1) % ring
      for (let r = 0; r < RN - 1; r++) {
        const a = base + r * ring
        tri(a + j, a + n, a + ring + n)
        tri(a + j, a + ring + n, a + ring + j)
      }
      tri(mid, base + (RN - 1) * ring + j, base + (RN - 1) * ring + n)
    }
  }
  cap(0, -1)
  cap(zl.length - 1, 1)
  const outer = new THREE.BufferGeometry()
  outer.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  outer.setIndex(idx.flat())
  outer.computeVertexNormals()
  let at = 0
  idx.forEach((l, g) => {
    outer.addGroup(at, l.length, g)
    at += l.length
  })
  let inner: THREE.BufferGeometry | null = null
  if (detail) {
    const n = outer.attributes.normal.array
    const ip = pos.slice(0, zl.length * ring * 3)
    for (let v = 0; v < ip.length / 3; v++) {
      const m = v % ring < M ? v % ring : ring - 1 - (v % ring)
      const t = kinds[Math.min(m, kinds.length - 1)] === 'low' ? 0.075 : 0.022
      for (let a = 0; a < 3; a++) ip[v * 3 + a] -= n[v * 3 + a] * t
    }
    inner = new THREE.BufferGeometry()
    inner.setAttribute('position', new THREE.Float32BufferAttribute(ip, 3))
    inner.setIndex(inn.flat())
    inner.addGroup(0, inn[0].length, 0)
    inner.addGroup(inn[0].length, inn[1].length, 1)
    inner.computeVertexNormals()
  }
  return {
    outer,
    inner,
    bend,
    shoulderAt,
    sideX: (y, z) => {
      const c = section(z)
      return y <= c.yS ? flank(c, Math.max(y, c.yb)) : c.xB + (c.xE - c.xB) * Math.min(1, (y - c.yB) / Math.max(1e-3, c.yE - c.yB))
    },
    onTop: (x, z) => {
      const c = section(z)
      const q = Math.max(0, 1 - Math.abs(x) / c.xE)
      const y = c.yE + (c.yC - c.yE) * (1 - Math.max(0, 1 - q) ** 2.4) + crease(x, z)
      return [x, y, bend(x, y, z - sweepAt(z) * (x / c.xB) ** 2)]
    },
  }
}

/** proportions by body type, with the cars whose outline differs from the usual spelled out */
export function shapeOf(id: string, kind: string, L: number, H: number): ShellShape {
  const F = L / 2,
    R = -L / 2
  const roof = (zRB: number, yRB: number, zRT: number, zFT: number, zFB: number, yFB: number, dome = 0.03): [number, number][] => [
    [zRB, yRB],
    [zRT, H - dome],
    [zRT + (zFT - zRT) * 0.35, H - dome * 0.2],
    [zRT + (zFT - zRT) * 0.65, H],
    [zFT, H - dome],
    [zFB, yFB],
  ]
  if (kind === 'bus') {
    const b = 1.3
    return { zRB: R + 0.02, zRT: R + 0.1, zFT: F - 0.32, zFB: F - 0.05, belt: b, shoulder: [[R, b], [F, b]], roof: roof(R + 0.02, H - 0.1, R + 0.1, F - 0.32, F - 0.05, b + 0.05, 0.02), tumble: 0.03, ground: 0.34, pillars: [-4.4, -3, -1.6, -0.2, 1.2, 2.6, 4].map((z) => z), sideRear: R + 0.5, rearGlass: false, square: 1 }
  }
  if (kind === 'van') {
    const b = Math.min(1.27, H * 0.585)
    const zFB = F - Math.min(0.95, L * 0.17),
      zFT = zFB - 0.62
    return { zRB: R + 0.02, zRT: R + 0.14, zFT, zFB, belt: b, shoulder: [[R, b], [zFB - 0.1, b], [zFB + 0.1, b - 0.02], [F - 0.3, b - 0.13], [F, b - 0.27]], roof: roof(R + 0.02, H - 0.05, R + 0.14, zFT, zFB, b + 0.06, 0.05), tumble: 0.13, ground: 0.27, pillars: [zFT - 0.55, zFT - 1.7, zFT - 2.75].filter((z) => z > R + 0.5), sideRear: R + 0.3, rearGlass: false, square: 0.6 }
  }
  if (kind === 'pickup') {
    const b = 1.2
    const zFB = F - L * 0.262,
      zFT = zFB - 0.62,
      zRB = R + L * 0.325,
      zRT = zRB + 0.16
    return { zRB, zRT, zFT, zFB, belt: b, shoulder: [[R, b - 0.02], [zFB - 0.2, b], [zFB + 0.15, b - 0.005], [F - 0.4, b - 0.055], [F - 0.1, b - 0.11], [F, b - 0.16]], roof: roof(zRB, b + 0.06, zRT, zFT, zFB, b + 0.07, 0.035), tumble: 0.27, ground: 0.36, pillars: [zFT - 0.72], sideRear: zRT + 0.12, rearGlass: true, bed: [R + 0.09, zRB - 0.06], square: 0.7 }
  }
  if (id === 'ioniq6') {
    // measured from a side view: one arch from the cowl to the tail, highest over the centre pillar
    return {
      zRB: R + 0.4, zRT: -1.08, zFT: 0.46, zFB: 1.24, zGlass: R + 0.58, belt: 0.955,
      shoulder: [[R, 0.865], [R + 0.1, 0.885], [R + 0.3, 0.94], [R + 0.75, 0.99], [-0.9, 0.985], [0, 0.965], [1.24, 0.925], [F - 0.8, 0.87], [F - 0.5, 0.79], [F - 0.28, 0.7], [F - 0.12, 0.615], [F, 0.545]],
      roof: [[R + 0.4, 1.02], [R + 0.58, 1.115], [-1.6, 1.225], [-1.3, 1.345], [-1.0, 1.425], [-0.6, 1.479], [-0.15, H], [0.2, 1.482], [0.46, 1.432], [0.75, 1.3], [1.0, 1.15], [1.24, 0.995]],
      sideTop: [[-1.72, 0.99], [-1.45, 1.155], [-1.2, 1.29], [-0.95, 1.36], [-0.5, 1.42], [1.24, 1.6]],
      tumble: 0.46, ground: 0.165, pillars: [-0.12], sideRear: R + 0.73, rearGlass: true, square: 0, lean: 0.13,
    }
  }
  if (id === 'sahin' || id === 'murat') {
    const b = 0.86,
      zFB = F - L * 0.315,
      zFT = zFB - 0.5,
      zRB = R + L * 0.185,
      zRT = zRB + 0.4
    return { zRB, zRT, zFT, zFB, belt: b, shoulder: [[R, b - 0.01], [R + 0.3, b + 0.005], [zFB, b], [F - 0.3, b - 0.035], [F, b - 0.055]], roof: roof(zRB, b + 0.05, zRT, zFT, zFB, b + 0.05, 0.022), tumble: 0.29, ground: 0.2, pillars: [zFT - 0.62], sideRear: zRT - 0.06, rearGlass: true, square: 1 }
  }
  const lift = H / 1.45
  if (kind === 'coupe') {
    const m3 = id === 'm3'
    const b = m3 ? 0.965 : 0.94,
      zFB = F - L * (m3 ? 0.31 : 0.35),
      zFT = zFB - 0.78,
      zRB = R + L * (m3 ? 0.16 : 0.12),
      zRT = zRB + (m3 ? 0.72 : 1.05)
    return { zRB, zRT, zFT, zFB, belt: b, shoulder: [[R, b + 0.06], [R + 0.35, b + 0.075], [archRear(L), b + 0.05], [-0.2, b - 0.01], [zFB, b - 0.02], [F - 0.55, 0.86], [F - 0.12, 0.775], [F, 0.71]], roof: roof(zRB, b + 0.13, zRT, zFT, zFB, b + 0.03, 0.035), tumble: 0.52, ground: 0.15, pillars: m3 ? [zFT - 0.6] : [zFT - 0.86], sideRear: zRT - 0.1, rearGlass: true, square: 0.15 }
  }
  const b = 0.985 * lift
  if (kind === 'hatch') {
    const zFB = F - L * 0.262,
      zFT = zFB - 0.74,
      zRB = R + 0.1,
      zRT = R + 0.56
    return { zRB, zRT, zFT, zFB, belt: b, shoulder: [[R, b + 0.075], [R + 0.5, b + 0.055], [-0.3, b], [zFB, b - 0.03], [F - 0.42, 0.875 * lift], [F - 0.1, 0.785], [F, 0.715]], roof: roof(zRB, b + 0.13, zRT, zFT, zFB, b + 0.03), tumble: 0.46, ground: 0.17, pillars: [zFT - 0.56], sideRear: zRT + 0.24, rearGlass: true, square: 0.3 }
  }
  const zFB = F - L * 0.268,
    zFT = zFB - 0.76,
    zRB = R + L * 0.125,
    zRT = zRB + 0.68
  return { zRB, zRT, zFT, zFB, belt: b, shoulder: [[R, b + 0.05], [R + 0.4, b + 0.06], [zRB + 0.3, b + 0.045], [-0.2, b], [zFB, b - 0.03], [F - 0.45, 0.87 * lift], [F - 0.1, 0.785], [F, 0.715]], roof: roof(zRB, b + 0.11, zRT, zFT, zFB, b + 0.03), tumble: 0.47, ground: 0.17, pillars: [zFT - 0.58, zFT - 1.42], sideRear: zRT - 0.22, rearGlass: true, square: 0.3 }
}
const archRear = (L: number) => -L * 0.29
