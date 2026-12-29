import type { WorldData } from './data'
import { planKofteciler } from './kofteciler'

/** Places OpenStreetMap does not know yet. Runs once, before anything is indexed or built. */
export function applyCorrections(data: WorldData) {
  if (data.buildings.some((b) => b.n === 'Kaya Apartmanı')) return
  // Huzurlu Sokak runs between Domino's and the town hall; No: 7 stands on its free east side
  const street = data.roads.find((r) => !r.n && r.p.length === 6 && Math.abs(r.p[0] + 4071.4) < 0.5 && Math.abs(r.p[1] - 782.8) < 0.5)
  if (street) street.n = 'Huzurlu Sokak'
  const cx = -4034.9,
    cz = 741.8
  const tx = 0.3713,
    tz = -0.9285 // along the street
  const p: number[] = []
  for (const [u, v] of [[-13.5, -7], [13.5, -7], [13.5, 7], [-13.5, 7]]) p.push(cx + tx * u - tz * v, cz + tz * u + tx * v)
  data.buildings.push({ ...data.buildings[0], p, l: 8, t: 0, n: 'Kaya Apartmanı' })
  planKofteciler(data)
}
