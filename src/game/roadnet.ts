import type { Arm, Junction } from './junctions'
import { SpatialGrid, pointInPoly, type BuildingData, type RoadData } from './data'

export interface Edge {
  to: number
  len: number
  road: number
  c: number
}

/** Directed navigation graph built from the real OSM road network. */
export class NavGraph {
  xs: number[] = []
  zs: number[] = []
  adj: Edge[][] = []
  /** every street leaving a node, whichever way its cars drive */
  arms: { to: number; road: number; c: number }[][] = []
  junctions: Junction[] = []
  /** 'from>node' of a car reaching a junction */
  approach = new Map<string, Arm>()
  /** 'node>to' of a street leaving a junction */
  armOf = new Map<string, Arm>()
  /** the one clock of all traffic lights: lamps, cars and pedestrians read it */
  time = 0
  private grid = new SpatialGrid(80)

  constructor(public roads: RoadData[]) {
    const keyOf = new Map<string, number>()
    const roadsAt: Set<number>[] = []
    const getNode = (x: number, z: number, road: number) => {
      const k = Math.round(x * 5) + ',' + Math.round(z * 5)
      let id = keyOf.get(k)
      if (id === undefined) {
        id = this.xs.length
        keyOf.set(k, id)
        this.xs.push(x)
        this.zs.push(z)
        this.adj.push([])
        roadsAt.push(new Set())
      }
      roadsAt[id].add(road)
      return id
    }
    roads.forEach((r, ri) => {
      let prev = -1
      for (let i = 0; i < r.p.length; i += 2) {
        const id = getNode(r.p[i], r.p[i + 1], ri)
        if (prev >= 0 && prev !== id) {
          const len = Math.hypot(this.xs[id] - this.xs[prev], this.zs[id] - this.zs[prev])
          if (r.o >= 0) this.adj[prev].push({ to: id, len, road: ri, c: r.c })
          if (r.o <= 0) this.adj[id].push({ to: prev, len, road: ri, c: r.c })
        }
        prev = id
      }
    })
    for (let i = 0; i < this.xs.length; i++) this.grid.insertPoint(i, this.xs[i], this.zs[i])
    this.arms = this.xs.map(() => [])
    for (let i = 0; i < this.xs.length; i++)
      for (const e of this.adj[i]) {
        for (const [n, to] of [
          [i, e.to],
          [e.to, i],
        ])
          if (!this.arms[n].some((q) => q.to === to)) this.arms[n].push({ to, road: e.road, c: e.c })
      }
  }

  /** crossroads with their crosswalks and lights */
  setJunctions(list: Junction[]) {
    this.junctions = list
    for (const j of list)
      for (const a of j.arms) {
        this.approach.set(a.to + '>' + a.node, a)
        this.armOf.set(a.node + '>' + a.to, a)
      }
  }

  nearest(x: number, z: number, maxClass = 5, radius = 120): number {
    let best = -1,
      bd = Infinity
    const ids = this.grid.query(x - radius, z - radius, x + radius, z + radius)
    for (const id of ids) {
      if (this.adj[id].length === 0 || this.adj[id].every((e) => e.c > maxClass)) continue
      const d = (this.xs[id] - x) ** 2 + (this.zs[id] - z) ** 2
      if (d < bd) {
        bd = d
        best = id
      }
    }
    return best
  }

  path(from: number, to: number, maxClass = 5): number[] {
    if (from < 0 || to < 0) return []
    const n = this.xs.length
    const g = new Float32Array(n).fill(Infinity)
    const came = new Int32Array(n).fill(-1)
    const closed = new Uint8Array(n)
    const heap: [number, number][] = [[0, from]]
    g[from] = 0
    const tx = this.xs[to],
      tz = this.zs[to]
    const push = (it: [number, number]) => {
      heap.push(it)
      let i = heap.length - 1
      while (i > 0) {
        const p = (i - 1) >> 1
        if (heap[p][0] <= heap[i][0]) break
        ;[heap[p], heap[i]] = [heap[i], heap[p]]
        i = p
      }
    }
    const pop = () => {
      const top = heap[0]
      const last = heap.pop()!
      if (heap.length) {
        heap[0] = last
        let i = 0
        for (;;) {
          const l = i * 2 + 1,
            r = l + 1
          let m = i
          if (l < heap.length && heap[l][0] < heap[m][0]) m = l
          if (r < heap.length && heap[r][0] < heap[m][0]) m = r
          if (m === i) break
          ;[heap[m], heap[i]] = [heap[i], heap[m]]
          i = m
        }
      }
      return top
    }
    let iter = 0
    while (heap.length && iter++ < 250000) {
      const [, u] = pop()
      if (u === to) break
      if (closed[u]) continue
      closed[u] = 1
      for (const e of this.adj[u]) {
        if (e.c > maxClass) continue
        const cost = g[u] + e.len * (e.c === 5 ? 2.5 : e.c === 4 ? 1.1 : 1)
        if (cost < g[e.to]) {
          g[e.to] = cost
          came[e.to] = u
          push([cost + Math.hypot(this.xs[e.to] - tx, this.zs[e.to] - tz), e.to])
        }
      }
    }
    if (came[to] < 0 && from !== to) return []
    const out = [to]
    while (out[out.length - 1] !== from) out.push(came[out[out.length - 1]])
    return out.reverse()
  }

  pathLength(p: number[]) {
    let l = 0
    for (let i = 1; i < p.length; i++) l += Math.hypot(this.xs[p[i]] - this.xs[p[i - 1]], this.zs[p[i]] - this.zs[p[i - 1]])
    return l
  }
}

/** Fast "what am I driving on" query. */
export class RoadIndex {
  private grid = new SpatialGrid(32)
  private seg: number[] = []
  private info: [number, number][] = [] // halfWidth, class
  private owner: number[] = []
  constructor(private roads: RoadData[]) {
    let id = 0
    let ri = -1
    for (const r of roads) {
      ri++
      for (let i = 0; i + 3 < r.p.length; i += 2) {
        const [x1, z1, x2, z2] = [r.p[i], r.p[i + 1], r.p[i + 2], r.p[i + 3]]
        const hw = r.w / 2 + 1.2
        this.seg.push(x1, z1, x2, z2)
        this.info.push([hw, r.c])
        this.owner.push(ri)
        this.grid.insertBox(id++, Math.min(x1, x2) - hw, Math.min(z1, z2) - hw, Math.max(x1, x2) + hw, Math.max(z1, z2) + hw)
      }
    }
  }
  /** returns road class (0-5) if point is on asphalt/sidewalk, otherwise -1; also clearance distance beyond edge. */
  surface(x: number, z: number): number {
    const ids = this.grid.query(x, z, x, z)
    let best = -1
    for (const id of ids) {
      const s = id * 4
      const x1 = this.seg[s],
        z1 = this.seg[s + 1],
        dx = this.seg[s + 2] - x1,
        dz = this.seg[s + 3] - z1
      const l2 = dx * dx + dz * dz || 1
      const t = Math.max(0, Math.min(1, ((x - x1) * dx + (z - z1) * dz) / l2))
      const d = Math.hypot(x - (x1 + dx * t), z - (z1 + dz * t))
      const [hw, c] = this.info[id]
      if (d <= hw && (best < 0 || c < best)) best = c
    }
    return best
  }
  /** true on the carriageway of any road other than `skip`; bridges and tunnels do not count */
  asphalt(x: number, z: number, skip = -1, pad = 0): boolean {
    for (const id of this.grid.query(x, z, x, z)) if (this.owner[id] !== skip && this.covers(id, x, z, pad)) return true
    return false
  }
  covers(id: number, x: number, z: number, pad = 0): boolean {
    const r = this.roads[this.owner[id]]
    if (r.b || r.u) return false
    const s = id * 4
    const x1 = this.seg[s],
      z1 = this.seg[s + 1],
      dx = this.seg[s + 2] - x1,
      dz = this.seg[s + 3] - z1
    const t = Math.max(0, Math.min(1, ((x - x1) * dx + (z - z1) * dz) / (dx * dx + dz * dz || 1)))
    return Math.hypot(x - (x1 + dx * t), z - (z1 + dz * t)) < this.info[id][0] - 1.2 + pad
  }
  /** segments of other roads touching a box */
  segsNear(x0: number, z0: number, x1: number, z1: number, skip: number): number[] {
    return [...this.grid.query(Math.min(x0, x1), Math.min(z0, z1), Math.max(x0, x1), Math.max(z0, z1))].filter((id) => this.owner[id] !== skip)
  }
  /** Index of the road whose surface contains the point (or is closest within a margin), else -1. */
  roadIdx(x: number, z: number, margin = 3): number {
    const ids = this.grid.query(x - margin, z - margin, x + margin, z + margin)
    let best = -1,
      bd = 1e9
    for (const id of ids) {
      const s = id * 4
      const x1 = this.seg[s],
        z1 = this.seg[s + 1],
        dx = this.seg[s + 2] - x1,
        dz = this.seg[s + 3] - z1
      const l2 = dx * dx + dz * dz || 1
      const t = Math.max(0, Math.min(1, ((x - x1) * dx + (z - z1) * dz) / l2))
      const d = Math.hypot(x - (x1 + dx * t), z - (z1 + dz * t)) - this.info[id][0]
      if (d < margin && d < bd && (this.roads[this.owner[id]].n || bd > 50)) {
        bd = d
        best = this.owner[id]
      }
    }
    return best
  }
  /** Closest road point with its tangent angle (for orienting props to the street). */
  nearest(x: number, z: number, radius = 40): { d: number; x: number; z: number; tx: number; tz: number; hw: number } | null {
    const ids = this.grid.query(x - radius, z - radius, x + radius, z + radius)
    let best: { d: number; x: number; z: number; tx: number; tz: number; hw: number } | null = null
    for (const id of ids) {
      const s = id * 4
      const x1 = this.seg[s],
        z1 = this.seg[s + 1],
        dx = this.seg[s + 2] - x1,
        dz = this.seg[s + 3] - z1
      const l2 = dx * dx + dz * dz || 1
      const t = Math.max(0, Math.min(1, ((x - x1) * dx + (z - z1) * dz) / l2))
      const cx = x1 + dx * t,
        cz = z1 + dz * t
      const d = Math.hypot(x - cx, z - cz)
      if (!best || d < best.d) {
        const l = Math.sqrt(l2)
        best = { d, x: cx, z: cz, tx: dx / l, tz: dz / l, hw: this.info[id][0] }
      }
    }
    return best
  }
  /** Distance to the nearest road edge (negative when inside a road). */
  clearance(x: number, z: number, radius = 14): number {
    const ids = this.grid.query(x - radius, z - radius, x + radius, z + radius)
    let best = 1e9
    for (const id of ids) {
      const s = id * 4
      const x1 = this.seg[s],
        z1 = this.seg[s + 1],
        dx = this.seg[s + 2] - x1,
        dz = this.seg[s + 3] - z1
      const l2 = dx * dx + dz * dz || 1
      const t = Math.max(0, Math.min(1, ((x - x1) * dx + (z - z1) * dz) / l2))
      const d = Math.hypot(x - (x1 + dx * t), z - (z1 + dz * t)) - this.info[id][0]
      if (d < best) best = d
    }
    return best
  }
}

/** Building footprints as edge soup for circle collisions. */
export class BuildingIndex {
  private grid = new SpatialGrid(32)
  private pgrid = new SpatialGrid(64)
  edges: number[] = []
  edgeBuilding: number[] = []
  edgeStart: number[] = []
  private nEdges = 0
  constructor(public buildings: BuildingData[]) {
    let e = 0
    buildings.forEach((b, bi) => {
      const n = b.p.length / 2
      // one winding for all: shopfronts, doors and balconies find the outside of a wall by it
      let area = 0
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n
        area += b.p[i * 2] * b.p[j * 2 + 1] - b.p[j * 2] * b.p[i * 2 + 1]
      }
      if (area < 0) {
        const r: number[] = []
        for (let i = n - 1; i >= 0; i--) r.push(b.p[i * 2], b.p[i * 2 + 1])
        b.p = r
      }
      this.edgeStart.push(e)
      let x0 = 1e9,
        z0 = 1e9,
        x1 = -1e9,
        z1 = -1e9
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n
        const ax = b.p[i * 2],
          az = b.p[i * 2 + 1],
          bx = b.p[j * 2],
          bz = b.p[j * 2 + 1]
        this.edges.push(ax, az, bx, bz)
        this.edgeBuilding.push(bi)
        this.grid.insertBox(e++, Math.min(ax, bx), Math.min(az, bz), Math.max(ax, bx), Math.max(az, bz))
        x0 = Math.min(x0, ax)
        x1 = Math.max(x1, ax)
        z0 = Math.min(z0, az)
        z1 = Math.max(z1, az)
      }
      this.pgrid.insertBox(bi, x0, z0, x1, z1)
    })
    this.nEdges = e
  }
  /** Extra solid polygon (castle walls etc.) that is not a rendered building. */
  addSolid(p: number[], tag = -1) {
    const n = p.length / 2
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n
      const ax = p[i * 2],
        az = p[i * 2 + 1],
        bx = p[j * 2],
        bz = p[j * 2 + 1]
      this.edges.push(ax, az, bx, bz)
      this.edgeBuilding.push(tag)
      this.grid.insertBox(this.nEdges++, Math.min(ax, bx), Math.min(az, bz), Math.max(ax, bx), Math.max(az, bz))
    }
  }
  findAt(x: number, z: number): number {
    for (const bi of this.pgrid.query(x, z, x, z)) if (pointInPoly(this.buildings[bi].p, x, z)) return bi
    return -1
  }
  nearestBuilding(x: number, z: number, r: number): number {
    let best = -1,
      bd = r
    for (const id of this.grid.query(x - r, z - r, x + r, z + r)) {
      const bi = this.edgeBuilding[id]
      if (bi < 0) continue
      const s = id * 4
      const ax = this.edges[s],
        az = this.edges[s + 1],
        dx = this.edges[s + 2] - ax,
        dz = this.edges[s + 3] - az
      const l2 = dx * dx + dz * dz || 1
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2))
      const d = Math.hypot(x - (ax + dx * t), z - (az + dz * t))
      if (d < bd) {
        bd = d
        best = bi
      }
    }
    return best
  }
  /** a trunk (solid with tag -2) within r metres: its crown would be in the way */
  treeNear(x: number, z: number, r: number): boolean {
    for (const id of this.grid.query(x - r, z - r, x + r, z + r)) if (this.edgeBuilding[id] === -2 && Math.hypot(this.edges[id * 4] - x, this.edges[id * 4 + 1] - z) < r) return true
    return false
  }
  insideAny(x: number, z: number, margin = 0): boolean {
    for (const bi of this.pgrid.query(x - margin, z - margin, x + margin, z + margin)) {
      if (pointInPoly(this.buildings[bi].p, x, z)) return true
    }
    return false
  }
  private tmp: number[] = []
  /** Pushes a circle out of footprints. Returns contact info (normal pointing out of the wall) or null. */
  resolve(x: number, z: number, r: number): { nx: number; nz: number; depth: number; px: number; pz: number; soft?: boolean } | null {
    this.tmp.length = 0
    const ids = this.grid.query(x - r, z - r, x + r, z + r, this.tmp)
    let best: { nx: number; nz: number; depth: number; px: number; pz: number; soft?: boolean } | null = null
    for (const id of ids) {
      const s = id * 4
      const ax = this.edges[s],
        az = this.edges[s + 1],
        dx = this.edges[s + 2] - ax,
        dz = this.edges[s + 3] - az
      const l2 = dx * dx + dz * dz || 1
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2))
      const cx = ax + dx * t,
        cz = az + dz * t
      let ox = x - cx,
        oz = z - cz
      const d = Math.hypot(ox, oz)
      if (d >= r) continue
      let depth = r - d
      if (d < 1e-4) {
        const l = Math.sqrt(l2)
        ox = dz / l
        oz = -dx / l
      } else {
        ox /= d
        oz /= d
      }
      const eb = this.edgeBuilding[id]
      if (eb >= 0 && pointInPoly(this.buildings[eb].p, x, z)) {
        ox = -ox
        oz = -oz
        depth = r + d
      }
      if (!best || depth > best.depth) best = { nx: ox, nz: oz, depth, px: cx, pz: cz, soft: eb === -2 }
    }
    return best
  }
}
