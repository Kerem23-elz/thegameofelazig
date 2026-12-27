// Fetches OSM + elevation for each Elazığ district centre (2.8 km blocks) into data-src/districts/<id>.json
import { writeFileSync, readFileSync, existsSync, mkdirSync } from 'node:fs'

import { DISTRICTS, HALF } from './districts.mjs'
const GN = 36
const MIRRORS = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter']
mkdirSync('data-src/districts', { recursive: true })
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

async function overpass(body, timeout = 120) {
  const data = `[out:json][timeout:${timeout}];${body}`
  for (let a = 0; a < 8; a++) {
    try {
      const res = await fetch(MIRRORS[a % MIRRORS.length], { method: 'POST', headers: { 'User-Agent': 'elazig-game-dev/1.0', 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'data=' + encodeURIComponent(data) })
      if (!res.ok) throw new Error(String(res.status))
      const txt = await res.text()
      if (!txt.trimStart().startsWith('{')) throw new Error('not json')
      return JSON.parse(txt).elements
    } catch (e) {
      console.log('  retry', a, String(e))
      await sleep(6000 * (a + 1))
    }
  }
  throw new Error('overpass failed')
}

for (const d of DISTRICTS) {
  const file = `data-src/districts/${d.id}.json`
  if (existsSync(file) && !process.argv.includes('--force')) {
    console.log('skip', d.id)
    continue
  }
  const dLat = HALF / 110574,
    dLon = HALF / (111320 * Math.cos((d.lat * Math.PI) / 180))
  const bb = { s: d.lat - dLat, n: d.lat + dLat, w: d.lon - dLon, e: d.lon + dLon }
  const B = `${bb.s},${bb.w},${bb.n},${bb.e}`
  console.log('fetch', d.id)
  const roads = await overpass(`way["highway"]["highway"!~"footway|steps|path|cycleway|bridleway|proposed|construction|corridor|elevator"](${B});out geom tags;`)
  await sleep(2500)
  const buildings = await overpass(`way["building"](${B});out geom tags;`)
  await sleep(2500)
  const pois = await overpass(`(node["name"][~"^(shop|amenity|tourism|historic|leisure|office)$"~"."](${B});way["name"][~"^(shop|amenity|tourism|historic|leisure|office)$"~"."](${B}););out center tags;`)
  await sleep(2500)
  let areas = []
  try {
    areas = await overpass(`(way["natural"~"water|wood|scrub|grassland"](${B});way["waterway"~"river|stream|canal"](${B});way["leisure"~"park|garden|pitch|stadium"](${B});way["landuse"~"forest|grass|recreation_ground|cemetery|farmland|meadow|orchard|vineyard"](${B}););out geom tags;`)
  } catch {
    console.log('  areas failed, continuing')
  }
  await sleep(2500)
  // elevation
  const pts = []
  for (let j = 0; j < GN; j++) for (let i = 0; i < GN; i++) pts.push([bb.s + ((bb.n - bb.s) * j) / (GN - 1), bb.w + ((bb.e - bb.w) * i) / (GN - 1)])
  const elev = []
  for (let k = 0; k < pts.length; k += 100) {
    const ch = pts.slice(k, k + 100)
    let got = null
    for (let a = 0; a < 10 && !got; a++) {
      try {
        const loc = ch.map((p) => p[0].toFixed(5) + ',' + p[1].toFixed(5)).join('|')
        const res = await fetch('https://api.opentopodata.org/v1/srtm30m?locations=' + loc, { headers: { 'User-Agent': 'elazig-game-dev/1.0' } })
        if (res.ok) {
          const j = await res.json()
          if (j.status === 'OK') got = j.results.map((r) => r.elevation ?? 1000)
        } else console.log('  opentopo', res.status)
      } catch (e) {
        console.log('  elev err', String(e).slice(0, 60))
      }
      if (!got) await sleep(3000 * (a + 1))
    }
    if (!got) throw new Error('elevation failed')
    elev.push(...got)
    await sleep(1200)
  }
  writeFileSync(file, JSON.stringify({ ...d, bbox: bb, n: GN, elev, roads, buildings, pois, areas }))
  console.log('  ok', d.id, { roads: roads.length, buildings: buildings.length, pois: pois.length, areas: areas.length, elevRange: [Math.min(...elev), Math.max(...elev)] })
}
