// Every village and hamlet of the province: node scripts/villages.mjs <folder with OSM tiles> -> public/data/koyler.json
// Streets and houses keep their real plan (1:1). The game map is a compressed one, so the places between the towns move closer
// together: each village lies on the side of its towns where it really is, on dry and gentle ground, and gets a road.
import { mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { rolldown } from 'rolldown'
import { DISTRICTS, HALF } from './districts.mjs'

const RAW = process.argv[2]
const r1 = (v) => Math.round(v * 10) / 10
const W = JSON.parse(readFileSync('public/data/elazig.json', 'utf8'))
{
  globalThis.window ??= globalThis
}
const out = join(mkdtempSync(join(tmpdir(), 'koy-')), 'lib.mjs')
const bundle = await rolldown({ input: 'scripts/villages-lib.ts', platform: 'node', transform: { define: { 'import.meta.env': '{}' } }, logLevel: 'silent' })
await bundle.write({ file: out, format: 'esm', codeSplitting: false })
const { ground } = await import(pathToFileURL(out).href)
const G = ground(W)
const H = (x, z) => G.hf.at(x, z)

// ---- raw data ----
const roads = new Map(),
  blds = new Map()
let places = []
for (const f of readdirSync(RAW)) {
  if (!f.endsWith('.json')) continue
  const el = JSON.parse(readFileSync(join(RAW, f), 'utf8')).elements
  if (f.startsWith('r_')) for (const e of el) roads.set(e.id, e)
  else if (f.startsWith('b_')) for (const e of el) blds.set(e.id, e)
  else if (f.startsWith('places')) places = el
}
console.log('ham', roads.size, 'yol', blds.size, 'bina', places.length, 'yer')
const KZ = 110574
const kx = (lat) => 111320 * Math.cos((lat * Math.PI) / 180)
const O = W.origin
const CTRL = [{ id: 'merkez', name: 'Merkez', lat: O.lat, lon: O.lon, cx: 0, cz: 0 }, ...DISTRICTS]
const M = W.merkez,
  B = W.bounds
const rects = [
  { x0: M.x0, x1: M.x1, z0: M.z0, z1: M.z1, name: 'Merkez' },
  ...DISTRICTS.map((d) => ({ x0: d.cx - HALF, x1: d.cx + HALF, z0: d.cz - HALF, z1: d.cz + HALF, name: d.name })),
]
const inRect = (r, x, z, m = 0) => x > r.x0 - m && x < r.x1 + m && z > r.z0 - m && z < r.z1 + m

// ---- which places are already on the map (Merkez and the towns are drawn 1:1) ----
const labels = [],
  out0 = []
const seen = []
for (const p of places.sort((a, b) => 'village hamlet'.includes(b.tags.place) - 'village hamlet'.includes(a.tags.place))) {
  const n = p.tags.name,
    k = p.tags.place
  if (!n || !['village', 'hamlet', 'neighbourhood', 'suburb', 'quarter', 'isolated_dwelling'].includes(k)) continue
  if (seen.some((s) => s.n === n && Math.hypot((s.lat - p.lat) * KZ, (s.lon - p.lon) * kx(p.lat)) < 900)) continue
  seen.push({ n, lat: p.lat, lon: p.lon })
  let home = null
  for (const [i, c] of CTRL.entries()) {
    const x = c.cx + (p.lon - c.lon) * kx(c.lat),
      z = c.cz - (p.lat - c.lat) * KZ
    if (inRect(rects[i], x, z)) home = { x, z, d: c.name }
  }
  if (home) labels.push({ n, k, x: r1(home.x), z: r1(home.z) })
  else out0.push({ n, k, lat: p.lat, lon: p.lon })
}
console.log('haritada zaten yeri olan', labels.length, 'eklenecek', out0.length)

// ---- cut every village out of the raw data ----
const CS = 0.01
const cell = (lat, lon) => Math.floor(lat / CS) + ',' + Math.floor(lon / CS)
const put = (m, k, v) => (m.get(k) ?? m.set(k, []).get(k)).push(v)
const bg = new Map(),
  rg = new Map()
for (const b of blds.values()) if (b.geometry?.length > 3) put(bg, cell(b.geometry[0].lat, b.geometry[0].lon), b)
for (const r of roads.values()) if (r.geometry?.length > 1) for (const k of new Set(r.geometry.map((g) => cell(g.lat, g.lon)))) put(rg, k, r)
const near = (m, lat, lon) => {
  const s = new Set()
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const e of m.get(cell(lat + i * CS, lon + j * CS)) ?? []) s.add(e)
  return s
}
const vg = new Map()
for (const v of out0) put(vg, cell(v.lat, v.lon), v)
function box(p) {
  // smallest rectangle round a footprint, along one of its sides
  let best = null
  const n = p.length / 2
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n,
      a = Math.atan2(p[j * 2 + 1] - p[i * 2 + 1], p[j * 2] - p[i * 2]),
      c = Math.cos(a),
      s = Math.sin(a)
    let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9
    for (let k = 0; k < n; k++) {
      const u = p[k * 2] * c + p[k * 2 + 1] * s,
        v = -p[k * 2] * s + p[k * 2 + 1] * c
      u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v)
    }
    const A = (u1 - u0) * (v1 - v0)
    if (!best || A < best.A) {
      const u = (u0 + u1) / 2, v = (v0 + v1) / 2
      best = { A, w: u1 - u0, l: v1 - v0, a, x: u * c - v * s, z: u * s + v * c }
    }
  }
  return best
}
const rng = (seed) => () => {
  seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
const TYPE = (t) =>
  t.building === 'mosque' || t.amenity === 'place_of_worship' || /cami|mescit/i.test(t.name ?? '') ? 1
  : t.building === 'school' || t.amenity === 'school' || /okul/i.test(t.name ?? '') ? 2
  : ['industrial', 'warehouse', 'shed', 'barn', 'farm_auxiliary', 'garage', 'garages', 'cowshed', 'stable', 'roof', 'hut', 'greenhouse'].includes(t.building) ? 3 : 0
const segD = (x, z, p, i) => {
  const vx = p[i + 2] - p[i], vz = p[i + 3] - p[i + 1]
  const t = Math.max(0, Math.min(1, ((x - p[i]) * vx + (z - p[i + 1]) * vz) / (vx * vx + vz * vz || 1)))
  return Math.hypot(x - p[i] - vx * t, z - p[i + 1] - vz * t)
}
const villages = []
let given = 0, guessed = 0
for (const v of out0) {
  const KX = kx(v.lat)
  const X = (g) => (g.lon - v.lon) * KX, Z = (g) => -(g.lat - v.lat) * KZ
  const rivals = [...near(vg, v.lat, v.lon)].filter((o) => o !== v).map((o) => [X(o), Z(o)])
  const mine = (x, z) => rivals.every(([a, b]) => Math.hypot(x - a, z - b) >= Math.hypot(x, z))
  const hs = []
  for (const b of near(bg, v.lat, v.lon)) {
    const p = b.geometry.slice(0, -1).flatMap((g) => [X(g), Z(g)])
    const q = box(p)
    if (!q || q.A < 14 || Math.hypot(q.x, q.z) > 330 || !mine(q.x, q.z)) continue
    hs.push({ ...q, t: TYPE(b.tags), f: parseInt(b.tags['building:levels']) || 0, d: Math.hypot(q.x, q.z) })
  }
  hs.sort((a, b) => a.d - b.d)
  hs.length = Math.min(hs.length, 90)
  const rad = Math.max(130, Math.min(300, hs.length ? hs[Math.floor(hs.length * 0.92)].d + 35 : 170))
  let homes = hs.filter((h) => h.d < rad + 12)
  // streets, cut at the edge of the village
  let rs = []
  for (const w of near(rg, v.lat, v.lon)) {
    const main = ['trunk', 'primary', 'secondary', 'tertiary', 'motorway'].includes(w.tags.highway)
    if (w.tags.tunnel === 'yes') continue
    let run = []
    const flush = () => {
      if (run.length >= 4) rs.push({ w: main ? 6.4 : w.tags.highway === 'track' ? 3.4 : 4.6, t: w.tags.highway === 'track' || /unpaved|gravel|ground|dirt|earth/.test(w.tags.surface ?? '') ? 1 : 0, n: w.tags.name, p: run })
      run = []
    }
    let lx = NaN, lz = NaN
    for (const g of w.geometry) {
      const x = r1(X(g)), z = r1(Z(g))
      const is = Math.hypot(x, z) < rad, was = Math.hypot(lx, lz) < rad
      if (is !== was && lx === lx) {
        // the point where it crosses the edge
        let a = 0, b = 1
        for (let k = 0; k < 12; k++) { const m = (a + b) / 2; (Math.hypot(lx + (x - lx) * m, lz + (z - lz) * m) < rad) === was ? (a = m) : (b = m) }
        const c = [r1(lx + (x - lx) * a), r1(lz + (z - lz) * a)]
        if (was) { run.push(...c); flush() } else run.push(...c)
      }
      if (is && !(run.length && Math.hypot(x - run.at(-2), z - run.at(-1)) < 1.2)) run.push(x, z)
      lx = x; lz = z
    }
    flush()
  }
  const rnd = rng(Math.round(v.lat * 1e5) ^ Math.round(v.lon * 1e5))
  let est = 0
  if (!rs.length) {
    // no street on the map: one lane through the houses
    const a = homes.length > 2 ? Math.atan2(homes.at(-1).z - homes[0].z, homes.at(-1).x - homes[0].x) : rnd() * 6.28
    const p = []
    for (let s = -90; s <= 90; s += 22.5) p.push(r1(Math.cos(a) * s - Math.sin(a) * Math.sin(s / 40) * 9), r1(Math.sin(a) * s + Math.cos(a) * Math.sin(s / 40) * 9))
    rs.push({ w: 4.2, t: 1, p })
    est = 1
  }
  // pieces that hang in the air are joined to the biggest one, or left out
  const key = (x, z) => Math.round(x * 5) + ',' + Math.round(z * 5)
  for (let guard = 0; guard < 12; guard++) {
    const id = new Map(), par = rs.map((_, i) => i)
    const f = (i) => (par[i] === i ? i : (par[i] = f(par[i])))
    rs.forEach((r, i) => { for (let k = 0; k < r.p.length; k += 2) { const q = key(r.p[k], r.p[k + 1]); id.has(q) ? (par[f(i)] = f(id.get(q))) : id.set(q, i) } })
    const len = new Map()
    rs.forEach((r, i) => len.set(f(i), (len.get(f(i)) ?? 0) + r.p.length))
    if (len.size < 2) break
    const big = [...len].sort((a, b) => b[1] - a[1])[0][0]
    let best = null
    rs.forEach((r, i) => { if (f(i) !== big) for (let k = 0; k < r.p.length; k += 2) rs.forEach((o, j) => { if (f(j) === big) for (let q = 0; q < o.p.length; q += 2) { const d = Math.hypot(r.p[k] - o.p[q], r.p[k + 1] - o.p[q + 1]); if (!best || d < best.d) best = { d, i: f(i), p: [r.p[k], r.p[k + 1], o.p[q], o.p[q + 1]] } } }) })
    if (best.d < 90 && !homes.some((h) => segD(h.x, h.z, best.p, 0) < Math.min(h.w, h.l) / 2 + 2)) rs.push({ w: 4, t: 1, p: best.p })
    else rs = rs.filter((_, i) => f(i) !== best.i)
  }
  // nothing may stand on a street
  const off = (x, z) => { let m = 1e9; for (const r of rs) for (let i = 0; i + 3 < r.p.length; i += 2) m = Math.min(m, segD(x, z, r.p, i) - r.w / 2); return m }
  homes = homes.filter((h) => {
    const c = Math.cos(h.a), s = Math.sin(h.a)
    for (const [u, w] of [[0, 0], [.5, .5], [-.5, .5], [.5, -.5], [-.5, -.5], [.5, 0], [-.5, 0], [0, .5], [0, -.5]]) if (off(h.x + u * h.w * c - w * h.l * s, h.z + u * h.w * s + w * h.l * c) < 0.5) return false
    return true
  })
  given += homes.length
  // OpenStreetMap shows few or no houses in most villages: the rest is built along the real streets
  const want = v.k === 'village' ? 20 : 9
  if (homes.length < want * 0.6) {
    est = 1
    const pts = []
    for (const r of rs) for (let i = 0; i + 3 < r.p.length; i += 2) {
      const l = Math.hypot(r.p[i + 2] - r.p[i], r.p[i + 3] - r.p[i + 1])
      for (let s = 6 + rnd() * 6; s < l; s += 17 + rnd() * 12) for (const side of [-1, 1]) pts.push({ x: r.p[i] + ((r.p[i + 2] - r.p[i]) * s) / l, z: r.p[i + 1] + ((r.p[i + 3] - r.p[i + 1]) * s) / l, a: Math.atan2(r.p[i + 3] - r.p[i + 1], r.p[i + 2] - r.p[i]), side, w: r.w })
    }
    pts.sort((a, b) => Math.hypot(a.x, a.z) + a.w * -6 - Math.hypot(b.x, b.z) + b.w * 6)
    for (const q of pts) {
      if (homes.length >= want) break
      if (rnd() < 0.25) continue
      const barn = rnd() < 0.22, w = barn ? 11 + rnd() * 7 : 8.5 + rnd() * 5, l = barn ? 6 + rnd() * 2 : 7.5 + rnd() * 3
      const o = (q.w / 2 + l / 2 + 3 + rnd() * 7) * q.side
      const h = { x: q.x - Math.sin(q.a) * o, z: q.z + Math.cos(q.a) * o, w, l, a: q.a + (rnd() - 0.5) * 0.16, t: barn ? 3 : 0, f: 0 }
      const R = Math.hypot(w, l) / 2
      if (off(h.x, h.z) < l / 2 + 1.5 || Math.hypot(h.x, h.z) > rad || homes.some((k) => Math.hypot(k.x - h.x, k.z - h.z) < R + Math.hypot(k.w, k.l) / 2 + 1.5)) continue
      homes.push(h)
      guessed++
    }
  }
  // a village has its mosque; where the map does not say which house it is, a small one stands on free ground near the middle
  if (v.k === 'village' && !homes.some((h) => h.t === 1)) {
    let best = null
    for (let k = 0; k < 260; k++) {
      const a = rnd() * 6.28, d = 10 + rnd() * rad * 0.6, x = Math.cos(a) * d, z = Math.sin(a) * d, o = off(x, z)
      if (o < 9 || o > 40 || homes.some((h) => Math.hypot(h.x - x, h.z - z) < 9 + Math.hypot(h.w, h.l) / 2)) continue
      if (!best || d < best.d) best = { d, x, z }
    }
    // it looks to Mecca, a little west of south from here
    if (best) homes.push({ x: best.x, z: best.z, w: 9.5, l: 10.5, a: 0.24, t: 1, f: 0 })
  }
  villages.push({ ...v, rad, homes, rs, est })
}
console.log('gerçek bina', given, 'yol boyuna eklenen', guessed, 'tahmini köy', villages.filter((v) => v.est).length)

// ---- where they lie on the game map ----
for (const v of villages) {
  let sw = 0, x = 0, z = 0, near = null
  for (const c of CTRL) {
    const dx = (v.lon - c.lon) * kx(c.lat), dz = -(v.lat - c.lat) * KZ, d = Math.hypot(dx, dz)
    if (!near || d < near.d) near = { d, c }
    const w = 1 / (d / 1000 + 1) ** 3, half = c.id === 'merkez' ? 4600 : HALF
    // just outside its town, further out the further it really is
    const k = (half + 250 + 1500 * Math.log1p(d / 9000)) / d
    sw += w; x += w * (c.cx + dx * k); z += w * (c.cz + dz * k)
  }
  v.x = x / sw; v.z = z / sw; v.d = near.c.name
  v.hx = v.x; v.hz = v.z
}
const extra = [...G.extra, ...(W.landmarks ?? [])].filter((e) => !rects.some((r) => inRect(r, e.x, e.z)))
const main = W.roads.filter((r) => !r.u && r.p.some((_, i) => i % 2 === 0 && !rects.some((q) => inRect(q, r.p[i], r.p[i + 1]))))
const EDGE = 420
for (let it = 0; it < 520; it++) {
  const cool = it < 400
  for (const v of villages) {
    if (cool) { v.x += (v.hx - v.x) * 0.004; v.z += (v.hz - v.z) * 0.004 }
    for (const r of rects) {
      const m = v.rad + 70
      if (!inRect(r, v.x, v.z, m)) continue
      const e = [v.x - (r.x0 - m), r.x1 + m - v.x, v.z - (r.z0 - m), r.z1 + m - v.z], k = e.indexOf(Math.min(...e))
      if (k === 0) v.x -= e[0]; else if (k === 1) v.x += e[1]; else if (k === 2) v.z -= e[2]; else v.z += e[3]
    }
    // the shore pushes back
    for (let a = 0; a < 6.28 && it % 3 === 0; a += 0.785) if (G.wet(v.x + Math.cos(a) * v.rad, v.z + Math.sin(a) * v.rad, 25)) { v.x -= Math.cos(a) * 22; v.z -= Math.sin(a) * 22 }
    v.x = Math.max(B.x0 + EDGE + v.rad, Math.min(B.x1 - EDGE - v.rad, v.x))
    v.z = Math.max(B.z0 + EDGE + v.rad, Math.min(B.z1 - EDGE - v.rad, v.z))
  }
  const gr = new Map()
  for (const v of villages) put(gr, Math.floor(v.x / 700) + ',' + Math.floor(v.z / 700), v)
  for (const v of villages) for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const o of gr.get(Math.floor(v.x / 700) + i + ',' + (Math.floor(v.z / 700) + j)) ?? []) {
    if (o === v) continue
    const dx = v.x - o.x || Math.random(), dz = v.z - o.z || 0.1, d = Math.hypot(dx, dz), need = v.rad + o.rad + 60
    if (d >= need) continue
    const k = ((need - d) / d) * 0.32
    v.x += dx * k; v.z += dz * k; o.x -= dx * k; o.z -= dz * k
  }
}
const wetAt = (v, x, z) => { for (let a = 0; a < 6.28; a += 0.4) for (const q of [0.5, 1]) if (G.wet(x + Math.cos(a) * v.rad * q, z + Math.sin(a) * v.rad * q, 18)) return true; return G.wet(x, z, 18) }
const roadHit = (v, x, z) => { let m = 1e9; for (const r of main) for (let i = 0; i + 3 < r.p.length; i += 2) { if (Math.abs(r.p[i] - x) > 700 || Math.abs(r.p[i + 1] - z) > 700) continue; m = Math.min(m, segD(x, z, r.p, i)) } return m }
const steep = (v, x, z) => { let m = 0; for (let a = 0; a < 6.28; a += 0.785) for (const q of [0.4, 0.95]) { const [sx, sz] = G.hf.slope(x + Math.cos(a) * v.rad * q, z + Math.sin(a) * v.rad * q); m = Math.max(m, Math.hypot(sx, sz)) } return m }
const okAt = (v, x, z) => !(x < B.x0 + 300 + v.rad || x > B.x1 - 300 - v.rad || z < B.z0 + 300 + v.rad || z > B.z1 - 300 - v.rad) && !rects.some((r) => inRect(r, x, z, v.rad + 30)) && villages.every((o) => o === v || o.gone || Math.hypot(o.x - x, o.z - z) > o.rad + v.rad + 12) && !extra.some((e) => Math.hypot(e.x - x, e.z - z) < v.rad + 90) && !wetAt(v, x, z)
let gone = 0
for (const v of villages) {
  let best = null
  for (let k = 0; k < 90 || (!best && k < 2200); k++) {
    const a = k * 2.4, d = k ? 34 * Math.sqrt(k) * 1.6 : 0, x = v.x + Math.cos(a) * d, z = v.z + Math.sin(a) * d
    if (!okAt(v, x, z)) continue
    const rh = roadHit(v, x, z)
    if (rh < 45) continue
    // main roads pass by, not through the houses
    const s = steep(v, x, z) * 900 + d * 0.35 + Math.max(0, v.rad + 15 - rh) * 1.2
    if (!best || s < best.s) best = { s, x, z }
  }
  if (!best) { v.gone = true; gone++; continue }
  v.x = r1(best.x); v.z = r1(best.z)
  // homes too close to a big road that brushes the village
  v.homes = v.homes.filter((h) => roadHit(v, v.x + h.x, v.z + h.z) > 14 + Math.hypot(h.w, h.l) / 2)
}
if (gone) console.log('yer bulunamayan', gone, villages.filter((v) => v.gone).map((v) => v.n).join(', '))
const list = villages.filter((v) => !v.gone)

// ---- a road to each: the easiest way over the hills to the nearest road that is already there ----
const C = 45, NX = Math.ceil((B.x1 - B.x0) / C), NZ = Math.ceil((B.z1 - B.z0) / C)
const ci = (x, z) => Math.floor((z - B.z0) / C) * NX + Math.floor((x - B.x0) / C)
const cx = (i) => B.x0 + ((i % NX) + 0.5) * C, cz = (i) => B.z0 + (Math.floor(i / NX) + 0.5) * C
const hh = new Float32Array(NX * NZ), cost = new Float32Array(NX * NZ).fill(1), node = new Map()
for (let i = 0; i < NX * NZ; i++) {
  const x = cx(i), z = cz(i)
  hh[i] = H(x, z)
  if (G.wet(x, z, 24) || rects.some((r) => inRect(r, x, z, 0))) cost[i] = Infinity
}
for (const v of list) for (let i = -8; i <= 8; i++) for (let j = -8; j <= 8; j++) { const k = ci(v.x + i * C, v.z + j * C), d = Math.hypot(cx(k) - v.x, cz(k) - v.z); if (d < v.rad + 12 && cost[k] < 9) cost[k] = 9 }
for (const e of extra) for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) { const k = ci(e.x + i * C, e.z + j * C); if (cost[k] !== undefined) cost[k] = Math.max(cost[k], 8) }
// only roads one can reach from the middle of Elazığ and come back from (the map has loose ends and one-way ramps)
const reach = (() => {
  const K = (x, z) => Math.round(x * 5) + ',' + Math.round(z * 5), fw = new Map(), bw = new Map()
  let c0 = null
  for (const r of W.roads) for (let i = 0; i < r.p.length; i += 2) {
    const a = K(r.p[i], r.p[i + 1]), d = Math.hypot(r.p[i], r.p[i + 1])
    if (r.c <= 3 && !r.o && (!c0 || d < c0.d)) c0 = { d, a }
    if (i + 3 >= r.p.length) continue
    const b = K(r.p[i + 2], r.p[i + 3])
    if (r.o >= 0) { put(fw, a, b); put(bw, b, a) }
    if (r.o <= 0) { put(fw, b, a); put(bw, a, b) }
  }
  const walk = (m) => { const s = new Set([c0.a]), q = [c0.a]; while (q.length) for (const n of m.get(q.pop()) ?? []) if (!s.has(n)) { s.add(n); q.push(n) } return s }
  const A = walk(fw), Z = walk(bw)
  return (x, z) => A.has(K(x, z)) && Z.has(K(x, z))
})()
for (const r of W.roads) if (!r.u && !r.b && r.c <= 4) for (let i = 0; i < r.p.length; i += 2) {
  const x = r.p[i], z = r.p[i + 1]
  if (x < B.x0 || x > B.x1 || z < B.z0 || z > B.z1) continue
  if (!reach(x, z)) continue
  const q = rects.find((q) => inRect(q, x, z))
  if (q && inRect(q, x, z, -160)) continue
  const k = ci(x, z)
  if (!node.has(k)) node.set(k, [x, z])
  if (cost[k] === Infinity && !G.wet(x, z, 10)) cost[k] = 3
}
const nets = [...node.values()]
for (const v of list) { v.g = 1e9; for (const [x, z] of nets) v.g = Math.min(v.g, Math.hypot(x - v.x, z - v.z)) }
list.sort((a, b) => a.g - b.g)
const links = []
let lost = 0
for (const v of list) {
  const start = ci(v.x, v.z), dist = new Map([[start, 0]]), from = new Map(), heap = [[0, start]]
  const up = (e) => { heap.push(e); let i = heap.length - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p } }
  const pop = () => { const t = heap[0], l = heap.pop(); if (heap.length) { heap[0] = l; let i = 0; for (;;) { let m = i; for (const c of [2 * i + 1, 2 * i + 2]) if (c < heap.length && heap[c][0] < heap[m][0]) m = c; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m } } return t }
  let end = -1
  while (heap.length) {
    const [d, u] = pop()
    if (d > dist.get(u)) continue
    if (node.has(u) && node.get(u)[2] !== v) { end = u; break }
    const ux = u % NX, uz = Math.floor(u / NX)
    for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) {
      if ((!a && !b) || (Math.abs(a) === 2 && b % 2 === 0) || (Math.abs(b) === 2 && a % 2 === 0)) continue
      const X = ux + a, Z = uz + b
      if (X < 1 || Z < 1 || X >= NX - 1 || Z >= NZ - 1) continue
      const w = Z * NX + X, own = Math.hypot(cx(w) - v.x, cz(w) - v.z) < v.rad + 20
      if (cost[w] === Infinity) continue
      const l = Math.hypot(a, b) * C, g = Math.abs(hh[w] - hh[u]) / l
      const c = d + l * (own ? 1 : cost[w]) * (1 + (g / 0.05) ** 2 + (g > 0.13 ? 40 : 0))
      if (c < (dist.get(w) ?? 1e18)) { dist.set(w, c); from.set(w, u); up([c, w]) }
    }
  }
  if (end < 0) { v.gone = true; lost++; continue }
  const path = [end]
  while (path[0] !== start) path.unshift(from.get(path[0]))
  const e = node.get(end)
  // leaves the village by the street end that lies in its way
  let k = 0
  while (k < path.length - 1 && Math.hypot(cx(path[k]) - v.x, cz(path[k]) - v.z) < v.rad + 25) k++
  const gate = [cx(path[k]), cz(path[k])]
  let s = null
  for (const r of v.rs) for (let i = 0; i < r.p.length; i += 2) {
    const x = r1(v.x + r.p[i]), z = r1(v.z + r.p[i + 1])
    let d = Math.hypot(x - gate[0], z - gate[1])
    if (v.homes.some((h) => segD(v.x + h.x, v.z + h.z, [x, z, ...gate], 0) < Math.max(h.w, h.l) / 2 + 3)) d += 150
    if (!s || d < s.d) s = { d, x, z }
  }
  let p = [s.x, s.z]
  for (let i = k; i < path.length - 1; i++) p.push(cx(path[i]), cz(path[i]))
  p.push(e[0], e[1])
  if (p.length > 4 && Math.hypot(p.at(-4) - e[0], p.at(-3) - e[1]) < C * 0.8) p.splice(-4, 2)
  // bends rounded off
  for (let q = 0; q < 2; q++) {
    const o = [p[0], p[1]]
    for (let i = 0; i + 3 < p.length; i += 2) o.push(p[i] * 0.75 + p[i + 2] * 0.25, p[i + 1] * 0.75 + p[i + 3] * 0.25, p[i] * 0.25 + p[i + 2] * 0.75, p[i + 1] * 0.25 + p[i + 3] * 0.75)
    o.push(p.at(-2), p.at(-1))
    p = o
  }
  p = p.map(r1)
  v.homes = v.homes.filter((h) => { for (let i = 0; i + 3 < p.length; i += 2) if (segD(v.x + h.x, v.z + h.z, p, i) < Math.min(h.w, h.l) / 2 + 4.5) return false; return true })
  links.push({ n: v.n, p })
  for (let i = 2; i < p.length; i += 2) { const q = ci(p[i], p[i + 1]); if (!node.has(q)) node.set(q, [p[i], p[i + 1]]) }
  for (const r of v.rs) for (let i = 0; i < r.p.length; i += 2) { const x = r1(v.x + r.p[i]), z = r1(v.z + r.p[i + 1]), q = ci(x, z); if (!node.has(q)) node.set(q, [x, z]) }
}
const final = list.filter((v) => !v.gone)
let worst = 0, kmL = 0, steepKm = 0
for (const l of links) for (let i = 0; i + 3 < l.p.length; i += 2) { const d = Math.hypot(l.p[i + 2] - l.p[i], l.p[i + 3] - l.p[i + 1]); kmL += d / 1000; if (d > 5) { const g = Math.abs(H(l.p[i + 2], l.p[i + 3]) - H(l.p[i], l.p[i + 1])) / d; worst = Math.max(worst, g); if (g > 0.16) steepKm += d / 1000 } }
console.log('köy', final.length, 'yolsuz', lost, 'bağlantı km', kmL.toFixed(0), 'en dik yol', (worst * 100).toFixed(0) + '%', '%16 üstü km', steepKm.toFixed(1))

// ---- file: numbers in decimetres, relative to the village ----
const d10 = (v) => Math.round(v * 10)
const count = {}
for (const v of final) count[v.n] = (count[v.n] ?? 0) + 1
const file = {
  v: 1,
  labels,
  villages: final.map((v) => ({
    n: v.n, d: v.d, k: v.k === 'village' ? 0 : 1, x: v.x, z: v.z, r: Math.round(v.rad), ...(v.est ? { e: 1 } : {}), ...(count[v.n] > 1 ? { m: 1 } : {}),
    h: v.homes.flatMap((h) => [d10(h.x), d10(h.z), d10(h.w), d10(h.l), Math.round(h.a * 100), h.t, h.f]),
    s: v.rs.map((r) => [d10(r.w), r.t, r.n ?? 0, ...r.p.map(d10)]),
  })),
  links: links.map((l) => [l.n, ...l.p.map(d10)]),
}
writeFileSync('public/data/koyler.json', JSON.stringify(file))
console.log('KB', Math.round(JSON.stringify(file).length / 1024), 'ev', final.reduce((a, v) => a + v.homes.length, 0), 'sokak', final.reduce((a, v) => a + v.rs.length, 0))
