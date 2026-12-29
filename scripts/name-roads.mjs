// Gives every street in public/data/elazig.json a name.
//  1. names newly added to OpenStreetMap (data-src/roads-named.json), matched by position
//  2. a named street keeps its name where it plainly runs straight on
//  3. streets without a name in OpenStreetMap get a number inside their neighbourhood; those carry g:1, so the game can tell them from real names
import { readFileSync, writeFileSync } from 'node:fs'
const F = 'public/data/elazig.json'
const d = JSON.parse(readFileSync(F, 'utf8'))
const R = d.roads
for (const r of R) if (r.g) delete r.n, delete r.g // safe to run again
const KX = 111320 * Math.cos((d.origin.lat * Math.PI) / 180), KZ = 110574
const count = () => R.filter((r) => r.n).length
console.log('start', count())

// ---- 1 ----
const osm = JSON.parse(readFileSync('data-src/roads-named.json', 'utf8')).elements.map((e) => ({ n: e.tags.name, p: e.geometry.flatMap((g) => [(g.lon - d.origin.lon) * KX, -(g.lat - d.origin.lat) * KZ]) }))
const segDist = (x, z, p) => {
  let b = 1e9
  for (let i = 0; i + 3 < p.length; i += 2) {
    const dx = p[i + 2] - p[i], dz = p[i + 3] - p[i + 1]
    const t = Math.max(0, Math.min(1, ((x - p[i]) * dx + (z - p[i + 1]) * dz) / (dx * dx + dz * dz || 1)))
    b = Math.min(b, Math.hypot(p[i] + dx * t - x, p[i + 1] + dz * t - z))
  }
  return b
}
const M = d.merkez
for (const r of R) {
  if (r.n || r.p[0] < M.x0 || r.p[0] > M.x1 || r.p[1] < M.z0 || r.p[1] > M.z1) continue
  const mx = [], P = r.p
  for (let i = 0; i + 3 < P.length; i += 2) mx.push((P[i] + P[i + 2]) / 2, (P[i + 1] + P[i + 3]) / 2)
  const hit = osm.find((o) => {
    for (let i = 0; i < mx.length; i += 2) if (segDist(mx[i], mx[i + 1], o.p) > 2.5) return false
    return true
  })
  if (hit && !/yol(u|u\))$|geçit/i.test(hit.n)) r.n = hit.n
}
// Köfteciler Sokağı is officially Horasan Sokak, off Gazi Caddesi in İzzetpaşa; its shops (No: 3, 5, 7) are listed at this spot
const k = R.find((r) => Math.abs(r.p[0] + 356) < 2 && Math.abs(r.p[1] + 45) < 2 && r.p.length === 6)
if (!k) throw new Error('Horasan Sokak')
k.n = 'Köfteciler Sokağı (Horasan Sokak)'
console.log('after OSM', count())

// ---- 2 ----
const key = (x, z) => Math.round(x) + ',' + Math.round(z)
const ends = new Map()
R.forEach((r, i) => {
  for (const e of [0, 1]) {
    const p = r.p, a = e ? p.length - 2 : 0, b = e ? p.length - 4 : 2
    const l = Math.hypot(p[a] - p[b], p[a + 1] - p[b + 1]) || 1
    const q = { i, e, dx: (p[a] - p[b]) / l, dz: (p[a + 1] - p[b + 1]) / l }
    const s = key(p[a], p[a + 1])
    ends.has(s) ? ends.get(s).push(q) : ends.set(s, [q])
  }
})
/** the street that carries straight on from this end, if exactly one clearly does */
const onward = (i, e, max = -0.9) => {
  const p = R[i].p, a = e ? p.length - 2 : 0
  const l = ends.get(key(p[a], p[a + 1])) ?? []
  const me = l.find((q) => q.i === i && q.e === e)
  if (!me) return null
  let best = null, bd = max
  for (const q of l) if (q.i !== i) { const c = q.dx * me.dx + q.dz * me.dz; if (c < bd) (bd = c), (best = q) }
  return best
}
for (let round = 0; round < 3; round++) {
  const give = []
  R.forEach((r, i) => {
    if (!r.n || r.n.startsWith('Köfteciler')) return
    for (const e of [0, 1]) {
      const q = onward(i, e, -0.94)
      if (q && !R[q.i].n && Math.abs(R[q.i].c - r.c) <= 1 && R[q.i].c < 5) give.push([q.i, r.n])
    }
  })
  for (const [i, n] of give) R[i].n ??= n
}
console.log('after joining', count())

// ---- 3 ----
const len = (p) => { let s = 0; for (let i = 0; i + 3 < p.length; i += 2) s += Math.hypot(p[i + 2] - p[i], p[i + 3] - p[i + 1]); return s }
const quarters = d.places.filter((p) => ['suburb', 'neighbourhood', 'quarter'].includes(p.k) && p.n !== 'Harput')
quarters.push({ n: 'Harput Mah.', x: 2313, z: -3330 })
const area = (x, z) => {
  const t = (d.districts ?? []).find((q) => Math.abs(q.x - x) < q.h && Math.abs(q.z - z) < q.h)
  if (t) return t.n
  let b = null, bd = 1e9
  for (const q of quarters) { const s = Math.hypot(q.x - x, q.z - z); if (s < bd) (bd = s), (b = q.n) }
  return b
}
const done = new Set(), streets = []
R.forEach((r, i) => {
  if (r.n || done.has(i) || r.c < 2 || (r.c === 5 && len(r.p) < 90)) return
  const g = [i]
  done.add(i)
  for (const e0 of [0, 1]) {
    let at = i, e = e0
    for (;;) {
      const q = onward(at, e)
      if (!q || done.has(q.i) || R[q.i].n || R[q.i].c !== r.c) break
      done.add(q.i)
      g.push(q.i)
      at = q.i
      e = 1 - q.e
    }
  }
  const big = g.reduce((a, b) => (len(R[b].p) > len(R[a].p) ? b : a)), p = R[big].p, m = (p.length >> 2) << 1
  streets.push({ g, c: r.c, a: area(p[m], p[m + 1]), x: p[m], z: p[m + 1] })
})
const no = {}
// numbered from north-west to south-east, the way a reader scans the map
streets.sort((a, b) => Math.floor(a.z / 120) - Math.floor(b.z / 120) || a.x - b.x)
for (const s of streets) {
  const kind = s.c <= 3 ? 'Cadde' : 'Sokak', q = s.a + kind
  no[q] = (no[q] ?? 0) + 1
  for (const i of s.g) (R[i].n = `${s.a} ${no[q]}. ${kind}`), (R[i].g = 1)
}
console.log('after numbering', count(), 'of', R.length, '| real names', new Set(R.filter((r) => r.n && !r.g).map((r) => r.n)).size, '| numbered', streets.length)
writeFileSync(F, JSON.stringify(d))
