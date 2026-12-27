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


const keys = ['building', 'amenity', 'shop', 'tourism', 'historic', 'leisure', 'office', 'healthcare', 'man_made', 'public_transport', 'railway', 'aeroway', 'military', 'sport', 'craft', 'emergency', 'landuse']
await overpass('places2', `(node["place"](${B});way["place"]["name"](${B}););out center tags;`)
await overpass('pois2', `(${keys.map((k) => `nwr["name"]["${k}"](${B});`).join('')});out center tags;`, 240)
await overpass('addr', `(nwr["addr:housename"](${B});nwr["name"]["building"~"apartments|residential|dormitory|hotel|office|commercial|retail|school|hospital|university|church|mosque|government"](${B}););out center tags;`, 180)
