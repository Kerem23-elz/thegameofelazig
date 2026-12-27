// Places every district block on the compressed game map, links it to Merkez with a highway and rebuilds one bigger elevation grid.
import { readFileSync, existsSync } from 'node:fs'
import { DISTRICTS, HALF } from './districts.mjs'

const r1 = (v) => Math.round(v * 10) / 10
const CLASS = { motorway: 0, trunk: 0, motorway_link: 0, trunk_link: 0, primary: 1, primary_link: 1, secondary: 2, secondary_link: 2, tertiary: 3, tertiary_link: 3, residential: 4, unclassified: 4, living_street: 4, pedestrian: 5, service: 5, track: 5 }
const WIDTH = [14, 12, 10, 8.5, 6.6, 4.2]
const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
function rng(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
function hash2(x, y) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453
  return s - Math.floor(s)
}
function vnoise(x, y) {
  const ix = Math.floor(x),
    iy = Math.floor(y),
    fx = x - ix,
    fy = y - iy
  const sx = fx * fx * (3 - 2 * fx),
    sy = fy * fy * (3 - 2 * fy)
  const a = hash2(ix, iy),
    b = hash2(ix + 1, iy),
    c = hash2(ix, iy + 1),
    d = hash2(ix + 1, iy + 1)
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy
}
const fbm = (x, y, o = 4) => {
  let v = 0,
    a = 0.5,
    t = 0
  for (let i = 0; i < o; i++) {
    v += a * vnoise(x, y)
    t += a
    x *= 2.03
    y *= 2.03
    a *= 0.5
  }
  return v / t
}
function area2(p) {
  let a = 0
  for (let i = 0, n = p.length / 2; i < n; i++) {
    const j = (i + 1) % n
    a += p[i * 2] * p[j * 2 + 1] - p[j * 2] * p[i * 2 + 1]
  }
  return a / 2
}

/** convert one raw district file into world-space roads/buildings/pois/areas (clipped to its block) */
function processBlock(d) {
  const KX = 111320 * Math.cos((d.lat * Math.PI) / 180),
    KZ = 110574
  const X = (lon) => (lon - d.lon) * KX + d.cx,
    Z = (lat) => -(lat - d.lat) * KZ + d.cz
  const inside = (x, z, m = 40) => Math.abs(x - d.cx) <= HALF + m && Math.abs(z - d.cz) <= HALF + m
  const line = (geom) => {
    const out = []
    let lx = 1e9,
      lz = 1e9
    for (const g of geom) {
      const x = r1(X(g.lon)),
        z = r1(Z(g.lat))
      if (Math.abs(x - lx) < 0.2 && Math.abs(z - lz) < 0.2) continue
      out.push(x, z)
      lx = x
      lz = z
    }
    return out
  }
  const roads = []
  for (const w of d.roads) {
    if (!w.geometry || w.geometry.length < 2) continue
    const c = CLASS[w.tags.highway]
    if (c === undefined) continue
    const full = line(w.geometry)
    // keep the runs of vertices that lie inside the block
    let run = []
    const flush = () => {
      if (run.length >= 4) {
        let width = WIDTH[c]
        const lanes = parseInt(w.tags.lanes)
        if (lanes) width = Math.max(width, lanes * 3.2 + 0.4)
        const ow = w.tags.oneway === 'yes' ? 1 : w.tags.oneway === '-1' ? -1 : w.tags.junction === 'roundabout' ? 1 : 0
        const r = { c, w: Math.round(width * 10) / 10, o: ow, p: run }
        if (w.tags.name) r.n = w.tags.name
        if (w.tags.bridge && w.tags.bridge !== 'no') r.b = 1
        if (w.tags.tunnel && w.tags.tunnel !== 'no') r.u = 1
        roads.push(r)
      }
      run = []
    }
    for (let i = 0; i < full.length; i += 2) {
      if (inside(full[i], full[i + 1])) run.push(full[i], full[i + 1])
      else flush()
    }
    flush()
  }
  const buildings = []
  for (const w of d.buildings) {
    if (!w.geometry || w.geometry.length < 4) continue
    let p = line(w.geometry)
    const n = p.length / 2
    if (Math.abs(p[0] - p[n * 2 - 2]) < 0.3 && Math.abs(p[1] - p[n * 2 - 1]) < 0.3) p = p.slice(0, -2)
    if (p.length < 6) continue
    let cx = 0,
      cz = 0
    for (let i = 0; i < p.length; i += 2) {
      cx += p[i]
      cz += p[i + 1]
    }
    if (!inside(cx / (p.length / 2), cz / (p.length / 2), 0)) continue
    const a = area2(p)
    if (Math.abs(a) < 10) continue
    if (a < 0) {
      const q = []
      for (let i = p.length / 2 - 1; i >= 0; i--) q.push(p[i * 2], p[i * 2 + 1])
      p = q
    }
    const t = w.tags
    const levels = parseFloat(t['building:levels']) || 0
    const height = parseFloat(t.height) || 0
    const b = { p, l: levels || (height ? Math.round(height / 3.2) : 0) }
    const name = t.name || ''
    if (t.building === 'mosque' || t.amenity === 'place_of_worship' || /cami|mescit/i.test(name)) b.t = 1
    else if (t.building === 'school' || t.amenity === 'school') b.t = 2
    else if (t.building === 'hospital' || t.amenity === 'hospital') b.t = 3
    else if (['industrial', 'warehouse', 'garage', 'garages', 'shed', 'roof'].includes(t.building)) b.t = 4
    else if (t.building === 'commercial' || t.building === 'retail' || t.shop) b.t = 5
    else if (['house', 'detached', 'hut', 'cabin'].includes(t.building)) b.t = 6
    if (name) b.n = name
    buildings.push(b)
  }
  const pois = []
  for (const e of d.pois) {
    const tg = e.tags
    const lat = e.lat ?? e.center?.lat,
      lon = e.lon ?? e.center?.lon
    if (lat === undefined || !tg.name) continue
    const k = tg.shop || tg.amenity || tg.tourism || tg.historic || tg.leisure || tg.office
    if (!k || ['bench', 'waste_basket', 'parking_space', 'bicycle_parking', 'drinking_water', 'fountain', 'toilets', 'shelter', 'vending_machine', 'post_box', 'telephone', 'recycling'].includes(k)) continue
    const x = r1(X(lon)),
      z = r1(Z(lat))
    if (!inside(x, z, 0)) continue
    pois.push({ n: tg.name, k, x, z, ...(tg.religion === 'muslim' || /cami/i.test(tg.name) ? { m: 1 } : {}) })
  }
  const clampP = (p) => {
    const q = []
    const lim = HALF + 350
    for (let i = 0; i < p.length; i += 2) q.push(Math.max(d.cx - lim, Math.min(d.cx + lim, p[i])), Math.max(d.cz - lim, Math.min(d.cz + lim, p[i + 1])))
    return q
  }
  const areas = []
  for (const w of d.areas) {
    if (!w.geometry) continue
    const t = w.tags
    let type = null
    if (t.natural === 'water') type = 'water'
    else if (t.waterway) type = 'river'
    else if (t.leisure === 'park' || t.leisure === 'garden') type = 'park'
    else if (t.leisure === 'pitch' || t.leisure === 'stadium') type = 'pitch'
    else if (t.landuse === 'forest' || t.natural === 'wood') type = 'forest'
    else if (t.landuse === 'cemetery') type = 'cemetery'
    else if (['farmland', 'meadow', 'orchard', 'vineyard'].includes(t.landuse)) type = 'farm'
    else if (t.landuse === 'grass' || t.landuse === 'recreation_ground' || t.natural === 'grassland') type = 'grass'
    else if (t.natural === 'scrub') type = 'scrub'
    if (!type) continue
    const p = clampP(line(w.geometry))
    if (p.length < 6 && type !== 'river') continue
    areas.push({ t: type, p, ...(t.name ? { n: t.name } : {}) })
  }
  return { roads, buildings, pois, areas }
}

/** OSM in these towns often has roads but no buildings: grow believable town blocks along the streets */
function fillTown(d, blk, seed) {
  const rnd = rng(seed)
  const cx = d.cx,
    cz = d.cz
  // spatial grid of road segments and of existing buildings
  const CS = 40
  const key = (x, z) => Math.floor(x / CS) + ',' + Math.floor(z / CS)
  const segs = new Map()
  const addSeg = (x0, z0, x1, z1, hw) => {
    const s = { x0, z0, x1, z1, hw }
    const ka = new Set()
    const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, z1 - z0) / (CS / 2)))
    for (let i = 0; i <= n; i++) ka.add(key(x0 + ((x1 - x0) * i) / n, z0 + ((z1 - z0) * i) / n))
    for (const k of ka) {
      if (!segs.has(k)) segs.set(k, [])
      segs.get(k).push(s)
    }
  }
  for (const r of blk.roads) {
    if (r.u) continue
    for (let i = 0; i + 3 < r.p.length; i += 2) addSeg(r.p[i], r.p[i + 1], r.p[i + 2], r.p[i + 3], r.w / 2)
  }
  const distSeg = (x, z) => {
    let best = 1e9
    for (let dx = -1; dx <= 1; dx++)
      for (let dz = -1; dz <= 1; dz++) {
        const l = segs.get(Math.floor(x / CS) + dx + ',' + (Math.floor(z / CS) + dz))
        if (!l) continue
        for (const s of l) {
          const vx = s.x1 - s.x0,
            vz = s.z1 - s.z0
          const t = Math.max(0, Math.min(1, ((x - s.x0) * vx + (z - s.z0) * vz) / (vx * vx + vz * vz || 1)))
          best = Math.min(best, Math.hypot(x - (s.x0 + vx * t), z - (s.z0 + vz * t)) - s.hw)
        }
      }
    return best
  }
  const bgrid = new Map()
  const addB = (x, z, r) => {
    const k = Math.floor(x / 30) + ',' + Math.floor(z / 30)
    if (!bgrid.has(k)) bgrid.set(k, [])
    bgrid.get(k).push({ x, z, r })
  }
  for (const b of blk.buildings) {
    let x = 0,
      z = 0,
      m = 0
    for (let i = 0; i < b.p.length; i += 2) {
      x += b.p[i]
      z += b.p[i + 1]
    }
    x /= b.p.length / 2
    z /= b.p.length / 2
    for (let i = 0; i < b.p.length; i += 2) m = Math.max(m, Math.hypot(b.p[i] - x, b.p[i + 1] - z))
    addB(x, z, m)
  }
  const crowded = (x, z, r) => {
    for (let dx = -1; dx <= 1; dx++)
      for (let dz = -1; dz <= 1; dz++) {
        const l = bgrid.get(Math.floor(x / 30) + dx + ',' + (Math.floor(z / 30) + dz))
        if (l) for (const o of l) if (Math.hypot(o.x - x, o.z - z) < o.r + r + 1.2) return true
      }
    return false
  }
  const out = []
  const place = (x, z, ang, w, l, levels, t) => {
    const ca = Math.cos(ang),
      sa = Math.sin(ang)
    const pts = [
      [-w / 2, -l / 2],
      [w / 2, -l / 2],
      [w / 2, l / 2],
      [-w / 2, l / 2],
    ].map(([u, v]) => [r1(x + u * ca - v * sa), r1(z + u * sa + v * ca)])
    for (const [px, pz] of pts) if (distSeg(px, pz) < 2.5) return false
    if (distSeg(x, z) < 2.5) return false
    if (crowded(x, z, Math.hypot(w, l) / 2)) return false
    addB(x, z, Math.hypot(w, l) / 2)
    const b = { p: pts.flat(), l: levels }
    if (t) b.t = t
    out.push(b)
    return true
  }
  const core = 220,
    reach = 650
  for (const r of blk.roads) {
    if (r.c > 5 || r.u || r.b) continue
    if (r.c === 5 && r.w < 4.5 && rnd() < 0.6) continue
    for (let i = 0; i + 3 < r.p.length; i += 2) {
      const x0 = r.p[i],
        z0 = r.p[i + 1],
        x1 = r.p[i + 2],
        z1 = r.p[i + 3]
      const len = Math.hypot(x1 - x0, z1 - z0)
      if (len < 6) continue
      const ux = (x1 - x0) / len,
        uz = (z1 - z0) / len
      const ang = Math.atan2(uz, ux)
      for (let s = rnd() * 8; s < len; s += 13 + rnd() * 6) {
        for (const side of [-1, 1]) {
          const px = x0 + ux * s,
            pz = z0 + uz * s
          const dc = Math.hypot(px - cx, pz - cz)
          if (dc > reach) continue
          const p = 0.5 - smooth(core * 0.6, reach, dc) * 0.46
          if (rnd() > p) continue
          const w = 8 + rnd() * 6,
            l = 8 + rnd() * 5
          const off = r.w / 2 + 3.5 + l / 2
          const x = px - uz * off * side,
            z = pz + ux * off * side
          const lv = dc < core ? 2 + Math.floor(rnd() * 3) : dc < 420 ? 1 + Math.floor(rnd() * 3) : 1 + Math.floor(rnd() * 2)
          const t = dc < core * 0.55 && rnd() < 0.3 ? 5 : lv <= 2 && rnd() < 0.7 ? 6 : undefined
          place(x, z, ang, l, w, lv, t)
        }
      }
    }
  }
  // a mosque near the middle of each town
  let mosque = null
  for (let tries = 0; tries < 400 && !mosque; tries++) {
    const a = rnd() * 6.283,
      rr = 40 + rnd() * 220
    const x = cx + Math.cos(a) * rr,
      z = cz + Math.sin(a) * rr
    if (place(x, z, 0, 17, 22, 1, 1)) {
      mosque = { x, z }
      out[out.length - 1].n = d.name + ' Merkez Camii'
    }
  }
  return { buildings: out, mosque }
}

export function mergeDistricts(world, opts = {}) {
  const ids = DISTRICTS.filter((d) => existsSync(`data-src/districts/${d.id}.json`))
  if (!ids.length) return { world, merged: [] }
  // OSM returns whole ways, so Merkez data also holds road/area geometry that runs far outside its box. Clip it, otherwise it lands in the districts' space.
  {
    const B = world.bounds
    const ins = (x, z, m = 30) => x >= B.x0 - m && x <= B.x1 + m && z >= B.z0 - m && z <= B.z1 + m
    const roads = []
    for (const r of world.roads) {
      let run = []
      const flush = () => {
        if (run.length >= 4) roads.push({ ...r, p: run })
        run = []
      }
      for (let i = 0; i < r.p.length; i += 2) {
        if (ins(r.p[i], r.p[i + 1])) run.push(r.p[i], r.p[i + 1])
        else flush()
      }
      flush()
    }
    world = { ...world, roads, buildings: world.buildings.filter((b) => ins(b.p[0], b.p[1], 0)), pois: world.pois.filter((p) => ins(p.x, p.z, 0)) }
    world.areas = world.areas.map((ar) => {
      const q = ar.p.slice()
      for (let i = 0; i < q.length; i += 2) {
        q[i] = Math.min(B.x1 + 80, Math.max(B.x0 - 80, q[i]))
        q[i + 1] = Math.min(B.z1 + 80, Math.max(B.z0 - 80, q[i + 1]))
      }
      return { ...ar, p: q }
    })
    world.places = world.places.filter((p) => ins(p.x, p.z, 0))
  }
  const blocks = []
  for (const dd of ids) {
    const raw = JSON.parse(readFileSync(`data-src/districts/${dd.id}.json`, 'utf8'))
    const d = { ...dd, ...raw, cx: dd.cx, cz: dd.cz, name: dd.name, from: dd.from }
    const blk = processBlock(d)
    const fill = fillTown(d, blk, dd.id.length * 97 + Math.round(dd.cx))
    blk.buildings.push(...fill.buildings)
    if (fill.mosque) blk.pois.push({ n: d.name + ' Merkez Camii', k: 'place_of_worship', x: r1(fill.mosque.x), z: r1(fill.mosque.z), m: 1 })
    blocks.push({ d, blk })
    console.log(d.id, 'roads', blk.roads.length, 'buildings', blk.buildings.length, '(generated', fill.buildings.length + ')', 'pois', blk.pois.length, 'areas', blk.areas.length)
  }

  // ---- connector highways Merkez ↔ each district ----
  const merkezRoads = world.roads.slice()
  const connectors = []
  const MB = world.bounds
  const edgeDist = (x, z) => Math.min(x - MB.x0, MB.x1 - x, z - MB.z0, MB.z1 - z)
  const nearestVertex = (roads, x, z, maxC, edge = false) => {
    let best = null
    for (const r of roads) {
      if (r.c > maxC || r.u) continue
      for (let i = 0; i < r.p.length; i += 2) {
        if (edge && edgeDist(r.p[i], r.p[i + 1]) > 260) continue
        const dd = Math.hypot(r.p[i] - x, r.p[i + 1] - z)
        if (!best || dd < best.d) best = { d: dd, x: r.p[i], z: r.p[i + 1] }
      }
    }
    return best
  }
  for (const { d, blk } of blocks) {
    const par = d.from ? blocks.find((q) => q.d.id === d.from) : null
    const a = par ? (nearestVertex(par.blk.roads, d.cx, d.cz, 3) ?? nearestVertex(par.blk.roads, d.cx, d.cz, 5)) : (nearestVertex(merkezRoads, d.cx, d.cz, 3, true) ?? nearestVertex(merkezRoads, d.cx, d.cz, 5, true) ?? nearestVertex(merkezRoads, d.cx, d.cz, 5))
    // district end: the main road vertex nearest to Merkez
    const toward = nearestVertex(blk.roads, a.x, a.z, 3) ?? nearestVertex(blk.roads, a.x, a.z, 5)
    if (!a || !toward) continue
    const dx = toward.x - a.x,
      dz = toward.z - a.z
    const len = Math.hypot(dx, dz)
    const nx = -dz / len,
      nz = dx / len
    const bulge = len * 0.07 * (hash2(d.cx, d.cz) > 0.5 ? 1 : -1)
    const steps = Math.max(8, Math.round(len / 30))
    const p = []
    for (let i = 0; i <= steps; i++) {
      const t = i / steps
      const wob = Math.sin(t * Math.PI) * bulge + (fbm(t * 6 + d.cx * 0.01, d.cz * 0.01, 3) - 0.5) * 160 * Math.sin(t * Math.PI)
      p.push(i === 0 ? r1(a.x) : i === steps ? r1(toward.x) : r1(a.x + dx * t + nx * wob), i === 0 ? r1(a.z) : i === steps ? r1(toward.z) : r1(a.z + dz * t + nz * wob))
    }
    connectors.push({ c: 1, w: 12, o: 0, p, n: d.name + ' Yolu' })
    blk.link = { ax: a.x, az: a.z, bx: toward.x, bz: toward.z, p }
  }

  // buildings that sit on a connector highway (generated or real) are removed
  {
    const clear = (list) => {
      const keep = []
      let removed = 0
      for (const b of list) {
        let hit = false
        for (const c of connectors) {
          const P = c.p
          for (let i = 0; i < b.p.length && !hit; i += 2) {
            const x = b.p[i],
              z = b.p[i + 1]
            // coarse reject using the connector's bounding box, filled lazily
            if (!c.bb) {
              let x0 = 1e9,
                x1 = -1e9,
                z0 = 1e9,
                z1 = -1e9
              for (let k = 0; k < P.length; k += 2) {
                x0 = Math.min(x0, P[k])
                x1 = Math.max(x1, P[k])
                z0 = Math.min(z0, P[k + 1])
                z1 = Math.max(z1, P[k + 1])
              }
              c.bb = [x0 - 25, x1 + 25, z0 - 25, z1 + 25]
            }
            if (x < c.bb[0] || x > c.bb[1] || z < c.bb[2] || z > c.bb[3]) break
            for (let k = 0; k + 3 < P.length; k += 2) {
              const vx = P[k + 2] - P[k],
                vz = P[k + 3] - P[k + 1]
              const t = Math.max(0, Math.min(1, ((x - P[k]) * vx + (z - P[k + 1]) * vz) / (vx * vx + vz * vz || 1)))
              if (Math.hypot(x - (P[k] + vx * t), z - (P[k + 1] + vz * t)) < c.w / 2 + 5) {
                hit = true
                break
              }
            }
          }
          if (hit) break
        }
        if (hit) removed++
        else keep.push(b)
      }
      return [keep, removed]
    }
    let tot = 0
    for (const bl of blocks) {
      const [k, n] = clear(bl.blk.buildings)
      bl.blk.buildings = k
      tot += n
    }
    const [km, nm] = clear(world.buildings)
    world.buildings = km
    console.log('buildings removed from connector corridors:', tot + nm)
  }

  // ---- bounds ----
  const m = world.bounds
  let x0 = m.x0,
    x1 = m.x1,
    z0 = m.z0,
    z1 = m.z1
  for (const { d } of blocks) {
    x0 = Math.min(x0, d.cx - HALF - 1600)
    x1 = Math.max(x1, d.cx + HALF + 1600)
    z0 = Math.min(z0, d.cz - HALF - 1600)
    z1 = Math.max(z1, d.cz + HALF + 1600)
  }
  const N = opts.n ?? 280
  const bounds = { x0: r1(x0), x1: r1(x1), z0: r1(z0), z1: r1(z1) }
  const dx = (bounds.x1 - bounds.x0) / (N - 1),
    dz = (bounds.z1 - bounds.z0) / (N - 1)

  // ---- elevation ----
  const mer = world.elev
  const merDx = (m.x1 - m.x0) / (mer.n - 1),
    merDz = (m.z1 - m.z0) / (mer.n - 1)
  const bil = (data, n, ox, oz, sx, sz, x, z) => {
    const fx = Math.min(n - 1.001, Math.max(0, (x - ox) / sx)),
      fz = Math.min(n - 1.001, Math.max(0, (z - oz) / sz))
    const i = Math.floor(fx),
      j = Math.floor(fz),
      tx = fx - i,
      tz = fz - j
    const g = (a, b) => data[b * n + a]
    return (g(i, j) * (1 - tx) + g(i + 1, j) * tx) * (1 - tz) + (g(i, j + 1) * (1 - tx) + g(i + 1, j + 1) * tx) * tz
  }
  const regions = []
  regions.push({ cx: (m.x0 + m.x1) / 2, cz: (m.z0 + m.z1) / 2, hx: (m.x1 - m.x0) / 2, hz: (m.z1 - m.z0) / 2, mean: 1090, sample: (x, z) => bil(mer.data, mer.n, m.x0, m.z0, merDx, merDz, x, z) })
  for (const { d } of blocks) {
    const n = d.n
    const s = (2 * HALF) / (n - 1)
    // block elevation grid runs south→north in rows (j=0 south), game z grows south, so flip
    const flipped = new Array(n * n)
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) flipped[(n - 1 - j) * n + i] = d.elev[j * n + i]
    const mean = d.elev.reduce((a, b) => a + b, 0) / d.elev.length
    regions.push({ id: d.id, cx: d.cx, cz: d.cz, hx: HALF, hz: HALF, mean, sample: (x, z) => bil(flipped, n, d.cx - HALF, d.cz - HALF, s, s, x, z) })
  }
  const bg = (x, z) => {
    // inverse-distance mix of what each region's nearest edge point says, so the open country continues every town's own terrain;
    // ridges grow only away from the towns
    let sw = 0,
      sh = 0,
      dmin = 1e9
    for (const r of regions) {
      const qx = Math.min(r.cx + r.hx, Math.max(r.cx - r.hx, x)),
        qz = Math.min(r.cz + r.hz, Math.max(r.cz - r.hz, z))
      const dd = Math.hypot(x - qx, z - qz)
      dmin = Math.min(dmin, dd)
      const w = 1 / Math.pow(Math.max(dd, 120), 2)
      sw += w
      sh += w * r.sample(qx, qz)
    }
    const base = sh / sw
    const ridge = fbm(x * 0.00042 + 5, z * 0.00042 + 2, 4)
    return base + (ridge - 0.5) * 2 * (30 + 150 * smooth(500, 3500, dmin)) * smooth(150, 900, dmin) + Math.max(0, ridge - 0.58) * 260 * smooth(1200, 4000, dmin)
  }
  const grid = new Array(N * N)
  for (let j = 0; j < N; j++)
    for (let i = 0; i < N; i++) {
      const x = bounds.x0 + i * dx,
        z = bounds.z0 + j * dz
      let h = bg(x, z)
      for (const r of regions) {
        const ex = Math.max(0, Math.abs(x - r.cx) - r.hx),
          ez = Math.max(0, Math.abs(z - r.cz) - r.hz)
        const out = Math.hypot(ex, ez)
        const w = 1 - smooth(0, 650, out)
        if (w <= 0) continue
        const qx = Math.min(r.cx + r.hx, Math.max(r.cx - r.hx, x)),
          qz = Math.min(r.cz + r.hz, Math.max(r.cz - r.hz, z))
        h = h * (1 - w) + r.sample(qx, qz) * w
      }
      grid[j * N + i] = h
    }

  // ---- carve smooth corridors for the connector highways ----
  const hAt = (x, z) => {
    const fx = Math.min(N - 1.001, Math.max(0, (x - bounds.x0) / dx)),
      fz = Math.min(N - 1.001, Math.max(0, (z - bounds.z0) / dz))
    const i = Math.floor(fx),
      j = Math.floor(fz),
      tx = fx - i,
      tz = fz - j
    const g = (a, b) => grid[b * N + a]
    return (g(i, j) * (1 - tx) + g(i + 1, j) * tx) * (1 - tz) + (g(i, j + 1) * (1 - tx) + g(i + 1, j + 1) * tx) * tz
  }
  for (const c of connectors) {
    const P = c.p
    const segs = []
    let tot = 0
    for (let i = 0; i + 3 < P.length; i += 2) {
      const l = Math.hypot(P[i + 2] - P[i], P[i + 3] - P[i + 1])
      segs.push({ x0: P[i], z0: P[i + 1], x1: P[i + 2], z1: P[i + 3], l, t0: tot })
      tot += l
    }
    // target profile: the heights along the path, low-passed and grade-limited so the highway is drivable
    const np = P.length / 2
    const cum = [0]
    for (let i = 1; i < np; i++) cum.push(cum[i - 1] + Math.hypot(P[i * 2] - P[i * 2 - 2], P[i * 2 + 1] - P[i * 2 - 1]))
    let hs = []
    for (let i = 0; i < np; i++) hs.push(hAt(P[i * 2], P[i * 2 + 1]))
    for (let pass = 0; pass < 4; pass++) {
      const nx = hs.slice()
      for (let i = 0; i < np; i++) {
        let sum = 0,
          cnt = 0
        for (let k = -12; k <= 12; k++) {
          const q = Math.min(np - 1, Math.max(0, i + k))
          sum += hs[q]
          cnt++
        }
        nx[i] = sum / cnt
      }
      hs = nx
    }
    for (let it = 0; it < 400; it++)
      for (let i = 0; i + 1 < np; i++) {
        const ds = cum[i + 1] - cum[i]
        const dh = hs[i + 1] - hs[i]
        const lim = 0.075 * ds
        if (Math.abs(dh) > lim) {
          const ex = (Math.abs(dh) - lim) / 2
          hs[i] += Math.sign(dh) * ex
          hs[i + 1] -= Math.sign(dh) * ex
        }
      }
    const prof = (t) => {
      const L = t * tot
      let i = 0
      while (i + 2 < np && cum[i + 1] < L) i++
      const f = Math.min(1, Math.max(0, (L - cum[i]) / Math.max(1, cum[i + 1] - cum[i])))
      return hs[i] * (1 - f) + hs[i + 1] * f
    }
    const MARGIN = 320
    for (let j = 0; j < N; j++)
      for (let i = 0; i < N; i++) {
        const x = bounds.x0 + i * dx,
          z = bounds.z0 + j * dz
        let best = null
        for (const s of segs) {
          if (x < Math.min(s.x0, s.x1) - MARGIN || x > Math.max(s.x0, s.x1) + MARGIN || z < Math.min(s.z0, s.z1) - MARGIN || z > Math.max(s.z0, s.z1) + MARGIN) continue
          const vx = s.x1 - s.x0,
            vz = s.z1 - s.z0
          const t = Math.max(0, Math.min(1, ((x - s.x0) * vx + (z - s.z0) * vz) / (vx * vx + vz * vz || 1)))
          const dd = Math.hypot(x - (s.x0 + vx * t), z - (s.z0 + vz * t))
          if (!best || dd < best.dd) best = { dd, t: (s.t0 + s.l * t) / tot }
        }
        if (!best || best.dd > MARGIN) continue
        const w = 1 - smooth(90, MARGIN, best.dd)
        // fade the corridor in with distance from the real regions so there is no step at their edge
        let dout = 1e9
        for (const r of regions) dout = Math.min(dout, Math.hypot(Math.max(0, Math.abs(x - r.cx) - r.hx), Math.max(0, Math.abs(z - r.cz) - r.hz)))
        void dout
        const wr = w
        grid[j * N + i] = grid[j * N + i] * (1 - wr) + prof(best.t) * wr
      }
  }
  const outGrid = grid.map((v) => Math.round(v * 10) / 10)

  // ---- assemble ----
  const w = { ...world, bounds, elev: { n: N, data: outGrid } }
  const places = world.places.slice()
  for (const { d, blk } of blocks) {
    w.roads = w.roads.concat(blk.roads)
    w.buildings = w.buildings.concat(blk.buildings)
    w.pois = w.pois.concat(blk.pois)
    w.areas = w.areas.concat(blk.areas)
    places.push({ n: d.name, k: 'town', x: d.cx, z: d.cz })
  }
  w.roads = w.roads.concat(connectors)
  w.places = places
  w.districts = blocks.map(({ d }) => ({ id: d.id, n: d.name, x: d.cx, z: d.cz, h: HALF }))
  w.merkez = { ...world.bounds }
  return { world: w, merged: blocks.map((b) => b.d.id) }
}
