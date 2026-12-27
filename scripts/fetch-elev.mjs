// Real terrain heights for the Elazığ bounding box (SRTM via OpenTopoData, Open-Meteo as fallback)
import { writeFileSync, existsSync } from 'node:fs'
const BBOX = { s: 38.65, w: 39.17, n: 38.725, e: 39.285 }
const GN = 78
const lat = (j) => BBOX.s + ((BBOX.n - BBOX.s) * j) / (GN - 1)
const lon = (i) => BBOX.w + ((BBOX.e - BBOX.w) * i) / (GN - 1)
const elevFile = 'data-src/elevation.json'
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
if (!existsSync(elevFile)) {
  const pts = []
  for (let j = 0; j < GN; j++) for (let i = 0; i < GN; i++) pts.push([lat(j), lon(i)])
  const out = []
  for (let k = 0; k < pts.length; k += 100) {
    const chunk = pts.slice(k, k + 100)
    let got = null
    for (let a = 0; a < 10 && !got; a++) {
      try {
        const loc = chunk.map((p) => `${p[0].toFixed(5)},${p[1].toFixed(5)}`).join('|')
        const res = await fetch(`https://api.opentopodata.org/v1/srtm30m?locations=${loc}`, { headers: { 'User-Agent': 'elazig-game-dev/1.0' } })
        if (res.ok) {
          const j = await res.json()
          if (j.status === 'OK') got = j.results.map((r) => r.elevation ?? 1000)
        } else console.log('opentopo', res.status)
      } catch (e) {
        console.log('err', String(e))
      }
      if (!got) await sleep(3000 * (a + 1))
    }
    if (!got) throw new Error('elevation failed at ' + k)
    out.push(...got)
    process.stdout.write(`\relev ${out.length}/${pts.length}`)
    await sleep(1100)
  }
  writeFileSync(elevFile, JSON.stringify({ n: GN, bbox: BBOX, data: out }))
  console.log('\nok elevation')
}
