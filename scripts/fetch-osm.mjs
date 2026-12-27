// Fetches real Elazığ data (OpenStreetMap via Overpass, SRTM-like elevation via Open-Meteo) into data-src/
import { writeFileSync, readFileSync, existsSync, mkdirSync } from 'node:fs'

export const BBOX = { s: 38.65, w: 39.17, n: 38.725, e: 39.285 }
const B = `${BBOX.s},${BBOX.w},${BBOX.n},${BBOX.e}`
const MIRRORS = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter']
mkdirSync('data-src', { recursive: true })

async function overpass(name, body, timeout = 180) {
  const file = `data-src/${name}.json`
  if (existsSync(file) && !process.argv.includes('--force')) return console.log('skip', name)
  const data = `[out:json][timeout:${timeout}];${body}`
  for (let attempt = 0; attempt < 8; attempt++) {
    const url = MIRRORS[attempt % MIRRORS.length]
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'User-Agent': 'elazig-game-dev/1.0', 'Content-Type': 'application/x-www-form-urlencoded' },
        body: 'data=' + encodeURIComponent(data),
      })
      if (!res.ok) throw new Error(String(res.status))
      const txt = await res.text()
      if (!txt.trimStart().startsWith('{')) throw new Error(txt.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').slice(-160))
      JSON.parse(txt)
      writeFileSync(file, txt)
      console.log('ok', name, (txt.length / 1e6).toFixed(2) + 'MB')
      return
    } catch (e) {
      console.log('retry', name, attempt, String(e))
      await new Promise((r) => setTimeout(r, 8000 * (attempt + 1)))
    }
  }
  throw new Error('failed ' + name)
}

await overpass('roads', `way["highway"]["highway"!~"footway|steps|path|cycleway|bridleway|proposed|construction|corridor|elevator"](${B});out geom tags;`)
await overpass('buildings', `way["building"](${B});out geom tags;`)
await overpass(
  'pois',
  `(node["name"][~"^(shop|amenity|tourism|historic|leisure|office)$"~"."](${B});way["name"][~"^(shop|amenity|tourism|historic|leisure|office)$"~"."](${B}););out center tags;`,
)
const areaQs = {
  a_water: `(way["natural"="water"](${B});way["waterway"~"river|stream|canal"](${B}););out geom tags;`,
  a_parks: `(way["leisure"~"park|garden|pitch|stadium"](${B}););out geom tags;`,
  a_landuse: `(way["landuse"~"forest|grass|recreation_ground|cemetery|farmland|meadow|orchard|vineyard"](${B}););out geom tags;`,
  a_natural: `(way["natural"~"wood|scrub|grassland"](${B}););out geom tags;`,
}
for (const [k, q] of Object.entries(areaQs)) {
  try {
    await overpass(k, q, 120)
  } catch (e) {
    console.log('area part failed, continuing', k)
    writeFileSync(`data-src/${k}.json`, '{"elements":[]}')
  }
}
{
  const merged = []
  for (const k of Object.keys(areaQs)) merged.push(...JSON.parse(readFileSync(`data-src/${k}.json`, 'utf8')).elements)
  writeFileSync('data-src/areas.json', JSON.stringify({ elements: merged }))
}
await overpass('places', `node["place"~"suburb|neighbourhood|quarter|village|hamlet|town|city"](${B});out tags;`)

// elevation grid
const GN = 78
const lat = (j) => BBOX.s + ((BBOX.n - BBOX.s) * j) / (GN - 1)
const lon = (i) => BBOX.w + ((BBOX.e - BBOX.w) * i) / (GN - 1)
const elevFile = 'data-src/elevation.json'
if (!existsSync(elevFile) || process.argv.includes('--force')) {
  const pts = []
  for (let j = 0; j < GN; j++) for (let i = 0; i < GN; i++) pts.push([lat(j), lon(i)])
  const out = []
  for (let k = 0; k < pts.length; k += 100) {
    const chunk = pts.slice(k, k + 100)
    const u = `https://api.open-meteo.com/v1/elevation?latitude=${chunk.map((p) => p[0].toFixed(5)).join(',')}&longitude=${chunk.map((p) => p[1].toFixed(5)).join(',')}`
    let ok = false
    for (let a = 0; a < 8 && !ok; a++) {
      const res = await fetch(u)
      if (res.ok) {
        out.push(...(await res.json()).elevation)
        ok = true
      } else {
        console.log('elev retry', res.status)
        await new Promise((r) => setTimeout(r, 5000 * (a + 1)))
      }
    }
    if (!ok) throw new Error('elevation failed')
    process.stdout.write(`\relev ${out.length}/${pts.length}`)
    await new Promise((r) => setTimeout(r, 400))
  }
  writeFileSync(elevFile, JSON.stringify({ n: GN, bbox: BBOX, data: out }))
  console.log('\nok elevation')
}
