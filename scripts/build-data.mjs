// Converts raw OSM + elevation (data-src/) into a compact local-meter world file: public/data/elazig.json
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { mergeDistricts } from './merge-districts.mjs'

const ORIGIN = { lat: 38.6745, lon: 39.2255 }
const KX = 111320 * Math.cos((ORIGIN.lat * Math.PI) / 180)
const KZ = 110574
const px = (lon) => (lon - ORIGIN.lon) * KX
const pz = (lat) => -(lat - ORIGIN.lat) * KZ
const r1 = (v) => Math.round(v * 10) / 10
const read = (n) => {
  try {
    return JSON.parse(readFileSync(`data-src/${n}.json`, 'utf8'))
  } catch {
    return { elements: [] }
  }
}
const areaParts = ['a_water', 'a_parks', 'a_landuse', 'a_natural'].flatMap((k) => read(k).elements)

const roadsRaw = read('roads').elements
const bldRaw = read('buildings').elements
const poiRaw = read('pois').elements
const areaRaw = areaParts
const placeRaw = [...read('places2').elements.map((e) => ({ ...e, lat: e.lat ?? e.center?.lat, lon: e.lon ?? e.center?.lon }))]
const elev = read('elevation')

function line(geom) {
  const out = []
  let lx = 1e9,
    lz = 1e9
  for (const g of geom) {
    const x = r1(px(g.lon)),
      z = r1(pz(g.lat))
    if (Math.abs(x - lx) < 0.2 && Math.abs(z - lz) < 0.2) continue
    out.push(x, z)
    lx = x
    lz = z
  }
  return out
}

const CLASS = { motorway: 0, trunk: 0, motorway_link: 0, trunk_link: 0, primary: 1, primary_link: 1, secondary: 2, secondary_link: 2, tertiary: 3, tertiary_link: 3, residential: 4, unclassified: 4, living_street: 4, pedestrian: 5, service: 5, track: 5 }
const WIDTH = [14, 12, 10, 8.5, 6.6, 4.2]

const roads = []
for (const w of roadsRaw) {
  if (!w.geometry || w.geometry.length < 2) continue
  const c = CLASS[w.tags.highway]
  if (c === undefined) continue
  const p = line(w.geometry)
  if (p.length < 4) continue
  let width = WIDTH[c]
  const lanes = parseInt(w.tags.lanes)
  if (lanes) width = Math.max(width, lanes * 3.2 + (w.tags.oneway === 'yes' ? 0 : 0.4))
  const ow = w.tags.oneway === 'yes' ? 1 : w.tags.oneway === '-1' ? -1 : w.tags.junction === 'roundabout' ? 1 : 0
  const r = { c, w: Math.round(width * 10) / 10, o: ow, p }
  if (w.tags.name) r.n = w.tags.name
  if (w.tags.bridge && w.tags.bridge !== 'no') r.b = 1
  if (w.tags.tunnel && w.tags.tunnel !== 'no') r.u = 1
  roads.push(r)
}

function area2(p) {
  let a = 0
  for (let i = 0, n = p.length / 2; i < n; i++) {
    const j = (i + 1) % n
    a += p[i * 2] * p[j * 2 + 1] - p[j * 2] * p[i * 2 + 1]
  }
  return a / 2
}

const buildings = []
for (const w of bldRaw) {
  if (!w.geometry || w.geometry.length < 4) continue
  let p = line(w.geometry)
  const n = p.length / 2
  if (Math.abs(p[0] - p[n * 2 - 2]) < 0.3 && Math.abs(p[1] - p[n * 2 - 1]) < 0.3) p = p.slice(0, -2)
  if (p.length < 6) continue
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
  else if (t.building === 'school' || t.amenity === 'school' || t.building === 'university' || t.amenity === 'university') b.t = 2
  else if (t.building === 'hospital' || t.amenity === 'hospital') b.t = 3
  else if (t.building === 'industrial' || t.building === 'warehouse' || t.building === 'garage' || t.building === 'garages' || t.building === 'shed' || t.building === 'roof') b.t = 4
  else if (t.building === 'commercial' || t.building === 'retail' || t.shop) b.t = 5
  else if (t.building === 'house' || t.building === 'detached' || t.building === 'hut' || t.building === 'cabin') b.t = 6
  if (name) b.n = name
  buildings.push(b)
}

const pois = []
for (const e of poiRaw) {
  const tg = e.tags
  const lat = e.lat ?? e.center?.lat,
    lon = e.lon ?? e.center?.lon
  if (lat === undefined || !tg.name) continue
  const k = tg.shop || tg.amenity || tg.tourism || tg.historic || tg.leisure || tg.office
  if (!k) continue
  if (['bench', 'waste_basket', 'parking_space', 'bicycle_parking', 'drinking_water', 'fountain', 'toilets', 'shelter', 'vending_machine', 'post_box', 'telephone', 'recycling'].includes(k)) continue
  pois.push({ n: tg.name, k: /avm/i.test(tg.name) ? 'mall' : k, x: r1(px(lon)), z: r1(pz(lat)), ...(tg.religion === 'muslim' || /cami/i.test(tg.name) ? { m: 1 } : {}), ...(tg.brand ? { b: tg.brand } : {}) })
}

const SKIP = new Set(['bench', 'waste_basket', 'parking_space', 'parking', 'bicycle_parking', 'drinking_water', 'toilets', 'shelter', 'vending_machine', 'post_box', 'telephone', 'recycling', 'yes', 'roof', 'garage', 'garages', 'shed', 'hut', 'service', 'industrial', 'farm', 'farm_auxiliary', 'ruins_building'])
const seen = new Set(pois.map((p) => p.n + '|' + Math.round(p.x / 30) + '|' + Math.round(p.z / 30)))
for (const file of ['pois2', 'addr']) {
  for (const e of read(file).elements) {
    const tg = e.tags
    const lat = e.lat ?? e.center?.lat,
      lon = e.lon ?? e.center?.lon
    if (lat === undefined || !(tg.name || tg['addr:housename'])) continue
    const name = tg.name || tg['addr:housename']
    const cand = [tg.amenity, tg.shop, tg.tourism, tg.historic, tg.leisure, tg.office, tg.healthcare, tg.building, tg.man_made, tg.public_transport, tg.railway, tg.aeroway, tg.military, tg.sport, tg.craft, tg.emergency, tg.landuse]
    const k = cand.find((c) => c && !SKIP.has(c))
    if (!k) continue
    const x = r1(px(lon)),
      z = r1(pz(lat))
    const key = name + '|' + Math.round(x / 30) + '|' + Math.round(z / 30)
    if (seen.has(key)) continue
    seen.add(key)
    pois.push({ n: name, k: /avm/i.test(name) ? 'mall' : k, x, z, ...(tg.religion === 'muslim' || /cami/i.test(name) ? { m: 1 } : {}) })
  }
}

const areas = []
for (const w of areaRaw) {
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
  const p = line(w.geometry)
  if (p.length < 6 && type !== 'river') continue
  areas.push({ t: type, p, ...(t.name ? { n: t.name } : {}) })
}

// Squares: OSM has none registered here, so anchor named squares next to real landmarks and fit them into open ground.
{
  const find = (re) => pois.find((p) => re.test(p.n))
  const anchors = [
    ['Cumhuriyet Meydanı', find(/^Cumhuriyet Meydanı/)],
    ['Hürriyet Meydanı', find(/^Valilik$/)],
    ['Atatürk Kültür Merkezi Meydanı', find(/Atatürk Kültür Merkezi/)],
    ['Belediye Meydanı', find(/Elazığ Belediyesi/)],
    ['Elysium Park Meydanı', find(/Elysium Park/)],
    ['Stadyum Meydanı', find(/Atatürk Stadyumu/)],
  ].filter((a) => a[1])
  const hard = [{ n: 'Harput Meydanı', x: 0, z: 0 }]
  void hard
  const ring = (cx, cz, r, k = 28) => Array.from({ length: k }, (_, i) => [r1(cx + Math.cos((i / k) * 6.2832) * r), r1(cz + Math.sin((i / k) * 6.2832) * r)]).flat()
  const bpts = []
  for (const b of buildings) for (let i = 0; i < b.p.length; i += 2) bpts.push([b.p[i], b.p[i + 1]])
  const rpts = []
  for (const rd of roads) if (rd.c <= 4 && !rd.u) for (let i = 0; i + 3 < rd.p.length; i += 2) for (let t = 0; t < 1; t += 0.2) rpts.push([rd.p[i] + (rd.p[i + 2] - rd.p[i]) * t, rd.p[i + 1] + (rd.p[i + 3] - rd.p[i + 1]) * t])
  const roadHits = (cx, cz, r) => { let n = 0; for (const q of rpts) if (Math.abs(q[0] - cx) < r && Math.abs(q[1] - cz) < r && Math.hypot(q[0] - cx, q[1] - cz) < r) n++; return n }
  const free = (cx, cz, r) => {
    for (const q of bpts) if (Math.abs(q[0] - cx) < r + 3 && Math.abs(q[1] - cz) < r + 3 && Math.hypot(q[0] - cx, q[1] - cz) < r + 3) return false
    return true
  }
  // parks: OSM leisure=park polygons are usually missing here, so grow an organic park around each park point
  const hasPark = (x, z) => areas.some((ar) => ar.t === 'park' && Math.hypot(ar.p[0] - x, ar.p[1] - z) < 150)
  for (const pk of pois.filter((p) => p.k === 'park' && !/avm|meydan/i.test(p.n))) {
    if (hasPark(pk.x, pk.z)) continue
    let best = null
    for (let dx = -120; dx <= 120; dx += 12)
      for (let dz = -120; dz <= 120; dz += 12) {
        const cx = pk.x + dx,
          cz = pk.z + dz
        let r = 0
        for (let rr = 64; rr >= 24; rr -= 4) if (free(cx, cz, rr)) { r = rr; break }
        const score = r - Math.hypot(dx, dz) * 0.06 - (r ? roadHits(cx, cz, r) * 0.25 : 0)
        if (r && (!best || score > best.score)) best = { cx, cz, r, score }
      }
    if (!best) continue
    const k = 32,
      ph = (pk.x * 0.013) % 6.28
    const p = Array.from({ length: k }, (_, i) => {
      const a = (i / k) * 6.2832
      const rr = best.r * (0.84 + 0.16 * Math.sin(3 * a + ph))
      return [r1(best.cx + Math.cos(a) * rr), r1(best.cz + Math.sin(a) * rr)]
    }).flat()
    areas.push({ t: 'park', p, n: pk.n === 'Park' ? 'Park' : pk.n })
    console.log('park', pk.n, best.cx, best.cz, best.r)
  }

  for (const [name, a] of anchors) {
    let best = null
    for (let dx = -90; dx <= 90; dx += 10)
      for (let dz = -90; dz <= 90; dz += 10) {
        const cx = a.x + dx,
          cz = a.z + dz
        let r = 0
        for (let rr = 34; rr >= 14; rr -= 4) if (free(cx, cz, rr)) { r = rr; break }
        const score = r - Math.hypot(dx, dz) * 0.1 - (r ? roadHits(cx, cz, r) * 0.35 : 0)
        if (r && (!best || score > best.score)) best = { cx, cz, r, score }
      }
    if (!best) continue
    areas.push({ t: 'plaza', p: ring(best.cx, best.cz, best.r), n: name })
    pois.push({ n: name, k: 'square', x: r1(best.cx), z: r1(best.cz) })
    console.log('square', name, best.cx, best.cz, best.r)
  }
}

// 70 landmark models: researched/geocoded notable structures first, then the most important named POIs
const landmarks = []
{
  const KMAP = { hospital: 'hospital', museum: 'museum', government: 'gov', townhall: 'gov', hotel: 'hotel', mall: 'mall', school: 'school', place_of_worship: 'mosque_big', university: 'university', college: 'university', police: 'police', station: 'station' }
  const near = (x, z) => landmarks.some((l) => Math.hypot(l.x - x, l.z - z) < 70)
  let geo = []
  try { geo = JSON.parse(readFileSync('data-src/landmarks-geo.json', 'utf8')) } catch {}
  for (const g of geo) {
    if (g.kind === 'monument' && /Gazi Caddesi/.test(g.n)) continue
    const x = r1(px(g.lon)), z = r1(pz(g.lat))
    if (near(x, z)) continue
    landmarks.push({ n: g.n.replace(/ Harput$| Elazığ$/, ''), a: g.kind, x, z, src: 'osm' })
  }
  const cap = { mosque_big: 16, school: 7, hospital: 6, hotel: 3, mall: 4, gov: 4, museum: 3, university: 3, police: 2, station: 1 }
  const cnt = {}
  for (const p of pois) {
    if (landmarks.length >= 70) break
    const a = KMAP[p.k]
    if (!a || !p.n || /^(park|durak)$/i.test(p.n)) continue
    if (a === 'mosque_big' && !(p.m || /cami|mescit/i.test(p.n))) continue
    if ((cnt[a] || 0) >= cap[a]) continue
    if (near(p.x, p.z)) continue
    cnt[a] = (cnt[a] || 0) + 1
    landmarks.push({ n: p.n, a, x: p.x, z: p.z, src: 'poi' })
  }
  // top up with remaining mosques / schools if still short
  for (const p of pois) {
    if (landmarks.length >= 70) break
    const a = KMAP[p.k]
    if ((a === 'mosque_big' || a === 'school' || a === 'hospital') && p.n && !near(p.x, p.z)) landmarks.push({ n: p.n, a, x: p.x, z: p.z, src: 'poi' })
  }
  console.log('landmarks', landmarks.length, Object.entries(landmarks.reduce((m, l) => ((m[l.a] = (m[l.a] || 0) + 1), m), {})).map((e) => e.join(':')).join(' '))
}

const places = placeRaw.filter((p) => p.tags.name && p.lat !== undefined).map((p) => ({ n: p.tags.name, k: p.tags.place, x: r1(px(p.lon)), z: r1(pz(p.lat)) }))

const { bbox, n, data } = elev
const bounds = { x0: r1(px(bbox.w)), x1: r1(px(bbox.e)), z0: r1(pz(bbox.n)), z1: r1(pz(bbox.s)) }
// rows go from south (j=0) to north; the game grid runs z0(north)..z1(south), so flip rows
const grid = []
for (let j = n - 1; j >= 0; j--) for (let i = 0; i < n; i++) grid.push(Math.round(data[j * n + i] * 10) / 10)

let world = { origin: ORIGIN, bounds, roads, buildings, pois, areas, places, landmarks, elev: { n, data: grid } }
if (!process.argv.includes('--merkez-only')) world = mergeDistricts(world).world
mkdirSync('public/data', { recursive: true })
writeFileSync('public/data/elazig.json', JSON.stringify(world))
const mn = Math.min(...world.elev.data),
  mx = Math.max(...world.elev.data)
console.log({ roads: world.roads.length, buildings: world.buildings.length, pois: world.pois.length, areas: world.areas.length, places: world.places.length, bounds: world.bounds, elevRange: [mn, mx] })
console.log('named roads:', new Set(roads.filter((r) => r.n).map((r) => r.n)).size)
