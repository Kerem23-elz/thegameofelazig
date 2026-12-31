import type { NavGraph, RoadIndex } from './roadnet'

/** one street leaving a junction, with its crosswalk and stop line */
export interface Arm {
  node: number
  /** first graph node away from the junction */
  to: number
  road: number
  c: number
  hw: number
  /** outward direction at the crosswalk */
  dx: number
  dz: number
  /** 0 = main axis, 1 = side streets */
  group: 0 | 1
  /** cars drive in / out along this arm */
  in: boolean
  out: boolean
  /** node to stop line, measured along the street */
  stop: number
  /** node to the middle of the crosswalk */
  walk: number
  x: number
  z: number
  /** pavement on the left (-dz, dx) and right of the outward direction: there is room to stand */
  left: boolean
  right: boolean
  /** painted crosswalk with a pavement on both ends */
  cross: boolean
  j: Junction
}
export interface Junction {
  x: number
  z: number
  lights: boolean
  offset: number
  arms: Arm[]
}

export const CYCLE = 44
export type Lamp = 'G' | 'Y' | 'R'
/** what the drivers of one axis see */
export function lampOf(j: Junction, group: 0 | 1, t: number): Lamp {
  const p = (((t + j.offset) % CYCLE) + CYCLE - group * 22) % CYCLE
  return p < 18 ? 'G' : p < 21 ? 'Y' : 'R'
}
/** pedestrians may step onto the crosswalk of this arm (enough red left to reach the other side) */
export function mayWalk(a: Arm, t: number): boolean {
  if (!a.j.lights) return true
  const p = (((t + a.j.offset) % CYCLE) + CYCLE - a.group * 22) % CYCLE
  return p > 22 && p < 35
}

/** points on a street, seen from one of its nodes */
export function along(g: NavGraph, node: number, to: number, road: number, max: number) {
  const pts = [[g.xs[node], g.zs[node], 0]]
  let prev = node,
    cur = to,
    len = 0
  const ids = [node]
  for (;;) {
    const [x, z] = pts[pts.length - 1]
    len += Math.hypot(g.xs[cur] - x, g.zs[cur] - z)
    pts.push([g.xs[cur], g.zs[cur], len])
    ids.push(cur)
    if (len >= max) break
    const nx = g.arms[cur].find((a) => a.road === road && a.to !== prev) ?? (g.arms[cur].length === 2 ? g.arms[cur].find((a) => a.to !== prev) : undefined)
    if (!nx || ids.includes(nx.to)) break
    prev = cur
    cur = nx.to
    road = nx.road
  }
  return {
    len,
    ids,
    at(d: number) {
      let i = 1
      while (i < pts.length - 1 && pts[i][2] < d) i++
      const [x0, z0, l0] = pts[i - 1],
        [x1, z1, l1] = pts[i]
      const l = l1 - l0 || 1
      const t = (d - l0) / l
      return { x: x0 + (x1 - x0) * t, z: z0 + (z1 - z0) * t, dx: (x1 - x0) / l, dz: (z1 - z0) / l }
    },
  }
}

/** Finds the real crossroads: the nodes of a dual carriageway become one junction with one set of lights. */
export function findJunctions(g: NavGraph, index: RoadIndex): Junction[] {
  const R = g.roads
  const cand: number[] = []
  for (let i = 0; i < g.xs.length; i++) {
    const arms = g.arms[i]
    if (arms.length < 3) continue
    if (arms.filter((a) => a.c <= 3).length < 2) continue
    // a country lane that joins the highway has neither lights nor a crossing
    if (arms.some((a) => R[a.road].b || R[a.road].u || R[a.road].k)) continue
    cand.push(i)
  }
  // group the nodes that belong to the same crossroads
  const cell = new Map<string, number[]>()
  const key = (x: number, z: number) => Math.floor(x / 26) + ',' + Math.floor(z / 26)
  for (const i of cand) {
    const k = key(g.xs[i], g.zs[i])
    const c = cell.get(k)
    if (c) c.push(i)
    else cell.set(k, [i])
  }
  const seen = new Set<number>()
  const groups: number[][] = []
  for (const i of cand) {
    if (seen.has(i)) continue
    seen.add(i)
    const grp = [i]
    for (let q = 0; q < grp.length && grp.length < 8; q++) {
      const x = g.xs[grp[q]],
        z = g.zs[grp[q]]
      for (let a = -1; a <= 1; a++)
        for (let b = -1; b <= 1; b++)
          for (const o of cell.get(key(x + a * 26, z + b * 26)) ?? []) {
            if (seen.has(o) || Math.hypot(g.xs[o] - x, g.zs[o] - z) > 24 || Math.hypot(g.xs[o] - g.xs[i], g.zs[o] - g.zs[i]) > 34) continue
            seen.add(o)
            grp.push(o)
          }
    }
    groups.push(grp)
  }
  const out: Junction[] = []
  for (const grp of groups) {
    const inside = new Set(grp)
    const j: Junction = { x: 0, z: 0, lights: false, offset: 0, arms: [] }
    for (const n of grp) {
      j.x += g.xs[n] / grp.length
      j.z += g.zs[n] / grp.length
    }
    for (const n of grp)
      for (const e of g.arms[n]) {
        if (e.c > 4) continue
        const line = along(g, n, e.to, e.road, 42)
        // a link between two nodes of this same junction is not a street of its own
        if (line.ids.slice(1).some((id) => inside.has(id))) continue
        if (line.len < 9) continue
        const hw = R[e.road].w / 2
        const room = Math.min(26, line.len - 5)
        let d = -1
        for (let k = 2.5; k <= room; k += 0.5) {
          const p = line.at(k)
          let ok = true
          for (const s of [-1, -0.5, 0.5, 1]) if (index.asphalt(p.x - p.dz * s * hw * 0.98, p.z + p.dx * s * hw * 0.98, e.road)) ok = false
          if (ok) {
            d = k
            break
          }
        }
        if (d < 0) continue
        const walk = Math.min(d + 2.6, line.len - 2)
        const p = line.at(walk)
        const free = (s: number) => {
          for (const o of [0.5, 1.5]) if (index.asphalt(p.x - p.dz * s * (hw + o), p.z + p.dx * s * (hw + o), e.road)) return false
          return true
        }
        const rd = R[e.road]
        const fwd = g.adj[n].some((q) => q.to === e.to && q.road === e.road)
        const back = g.adj[e.to].some((q) => q.to === n && q.road === e.road)
        const left = free(1),
          right = free(-1)
        void rd
        j.arms.push({ node: n, to: e.to, road: e.road, c: e.c, hw, dx: p.dx, dz: p.dz, group: 0, in: back, out: fwd, stop: Math.min(walk + 2.6, line.len - 0.5), walk, x: p.x, z: p.z, left, right, cross: left && right && e.c >= 1, j })
      }
    if (j.arms.length < 3) continue
    const main = j.arms.reduce((a, b) => (b.c < a.c || (b.c === a.c && b.hw > a.hw) ? b : a))
    for (const a of j.arms) a.group = Math.abs(a.dx * main.dx + a.dz * main.dz) > 0.72 ? 0 : 1
    j.lights = main.c >= 1 && main.c <= 2 && j.arms.some((a) => a.group === 1 && a.in && a.c <= 3) && j.arms.some((a) => a.group === 0 && a.in)
    j.offset = Math.round((((j.x + j.z) * 0.09) % CYCLE) + CYCLE) % CYCLE
    out.push(j)
  }
  // lights never crowd each other: the bigger junction keeps them, its neighbour gets plain zebras
  const lit: Junction[] = []
  for (const j of out.filter((q) => q.lights).sort((a, b) => a.arms.reduce((s, q) => s + q.c, 0) / a.arms.length - b.arms.reduce((s, q) => s + q.c, 0) / b.arms.length)) {
    if (lit.some((o) => Math.hypot(o.x - j.x, o.z - j.z) < 75)) j.lights = false
    else lit.push(j)
  }
  for (const j of out) for (const a of j.arms) if (!j.lights && (a.c > 3 || a.c < 2)) a.cross = false
  return out
}
