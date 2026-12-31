import { due, rest } from './util'
import { mulberry, pointInPoly, type BuildingData, type Heightfield, type PoiData, type WorldData } from './data'
import { BuildingIndex, type RoadIndex } from './roadnet'

const BLOCK = new Set(['water', 'river', 'park', 'plaza', 'forest', 'pitch', 'cemetery'])

/** Fills empty lots along the streets of the built-up area with extra apartment blocks. */
const LOCAL: [string, string][] = [
  ['Harput Kebap Salonu', 'restaurant'],
  ['Kayısı Kafe', 'cafe'],
  ['Hazar Kahve Evi', 'cafe'],
  ['Fırat Pastanesi', 'bakery'],
  ['Çiçek Fırını', 'bakery'],
  ['Elazığ Köftecisi', 'restaurant'],
  ['Saray Baklavacısı', 'bakery'],
  ['Keban Çay Evi', 'cafe'],
  ['Yıldız Market', 'convenience'],
  ['Kardeşler Bakkaliye', 'convenience'],
  ['Arslan Giyim', 'clothes'],
  ['Kervan Tekstil', 'clothes'],
  ['Mavi Butik', 'clothes'],
  ['Pınar Büfe', 'fast_food'],
  ['Doğan Lahmacun', 'restaurant'],
  ['Harput Mantı Evi', 'restaurant'],
  ['Nehir Cafe', 'cafe'],
  ['Güneş Kuruyemiş', 'convenience'],
  ['Mastar Döner', 'fast_food'],
  ['Tarihi Çarşı Lokantası', 'restaurant'],
]

export async function fillLots(data: WorldData, hf: Heightfield, roadIndex: RoadIndex, cap = 8500, avoid: { x: number; z: number; r: number }[] = []): Promise<{ buildings: BuildingData[]; shops: PoiData[] }> {
  const existing = new BuildingIndex(data.buildings)
  const rnd = mulberry(777)
  // coarse density grid of the real buildings, so we only densify already urban land
  const CELL = 120
  const dens = new Map<string, number>()
  const key = (x: number, z: number) => Math.floor(x / CELL) + ',' + Math.floor(z / CELL)
  for (const b of data.buildings) {
    const n = b.p.length / 2
    let cx = 0,
      cz = 0
    for (let i = 0; i < n; i++) {
      cx += b.p[i * 2]
      cz += b.p[i * 2 + 1]
    }
    const k = key(cx / n, cz / n)
    dens.set(k, (dens.get(k) ?? 0) + 1)
  }
  const urban = (x: number, z: number) => {
    let s = 0
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) s += dens.get(Math.floor(x / CELL) + dx + ',' + (Math.floor(z / CELL) + dz)) ?? 0
    return s >= 5 || Math.hypot(x, z) < 2600
  }
  const urban2 = (x: number, z: number) => {
    let s = 0
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) s += dens.get(Math.floor(x / CELL) + dx + ',' + (Math.floor(z / CELL) + dz)) ?? 0
    return s >= 3 || Math.hypot(x, z) < 3200
  }
  const blockers = data.areas.filter((a) => BLOCK.has(a.t))
  const bbox = blockers.map((a) => {
    let x0 = 1e9,
      z0 = 1e9,
      x1 = -1e9,
      z1 = -1e9
    for (let i = 0; i < a.p.length; i += 2) {
      x0 = Math.min(x0, a.p[i])
      x1 = Math.max(x1, a.p[i])
      z0 = Math.min(z0, a.p[i + 1])
      z1 = Math.max(z1, a.p[i + 1])
    }
    return [x0, z0, x1, z1]
  })
  const inBlocked = (x: number, z: number) => {
    for (let i = 0; i < blockers.length; i++) {
      const b = bbox[i]
      if (x < b[0] || x > b[2] || z < b[1] || z > b[3]) continue
      if (pointInPoly(blockers[i].p, x, z)) return true
    }
    return false
  }
  const dbg: Record<string, number> = {}
  ;(globalThis as unknown as { __fill: unknown }).__fill = dbg
  const bump = (k: string) => (dbg[k] = (dbg[k] ?? 0) + 1)
  const placed = new Map<string, number>()
  const out: BuildingData[] = []
  const shops: PoiData[] = []
  const main = (r: { c: number; n?: string }) => r.c <= 3 && !!r.n
  const roads = data.roads.filter((r) => !r.k && (r.c <= 4 || (r.c === 5 && Math.hypot(r.p[0], r.p[1]) < 2600)) && !r.b && !r.u && r.p.length >= 4)
  // shuffle so the cap does not favour one district
  for (let i = roads.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1))
    ;[roads[i], roads[j]] = [roads[j], roads[i]]
  }
  roads.sort((x, y) => Number(main(y)) - Number(main(x)))
  interface Row {
    cap: number
    step: number
    w: [number, number]
    d: [number, number]
    gap: number
    ok: (x: number, z: number) => boolean
    levels: (x: number, z: number) => number
  }
  const line = (r: WorldData['roads'][number], row?: Row) => {
    if (out.length >= (row?.cap ?? cap)) return
    const p = r.p
    const isMain = !row && main(r)
    for (let i = 0; i + 3 < p.length; i += 2) {
      const ax = p[i],
        az = p[i + 1],
        bx = p[i + 2],
        bz = p[i + 3]
      const len = Math.hypot(bx - ax, bz - az)
      if (len < 1) continue
      const tx = (bx - ax) / len,
        tz = (bz - az) / len
      for (let s = 0; s < len; s += row?.step ?? (isMain ? 15 : 16)) {
        const px = ax + tx * s,
          pz = az + tz * s
        if (isMain) bump('mainPts')
        if (row ? !row.ok(px, pz) : isMain ? !urban2(px, pz) : !urban(px, pz)) continue
        if (isMain) bump('mainUrban')
        for (const side of [-1, 1]) {
          if (out.length >= (row?.cap ?? cap)) break
          const nx = -tz * side,
            nz = tx * side
          const w = row ? row.w[0] + rnd() * row.w[1] : isMain ? 10.5 + rnd() * 3 : 13 + rnd() * 5
          const d = row ? row.d[0] + rnd() * row.d[1] : 11 + rnd() * 5
          const off = r.w / 2 + (row ? row.gap + rnd() * 2.5 : isMain ? 4.6 : 5.5) + d / 2
          const cx = px + nx * off,
            cz = pz + nz * off
          const CK = isMain ? 9 : 14
          const k = Math.floor(cx / CK) + ',' + Math.floor(cz / CK)
          if (placed.has(k)) {
            if (isMain) bump('placed')
            continue
          }
          // rectangle corners (u along the road, v away from it)
          const pts: number[] = []
          for (const [u, v] of [
            [-w / 2, -d / 2],
            [w / 2, -d / 2],
            [w / 2, d / 2],
            [-w / 2, d / 2],
          ])
            pts.push(cx + tx * u + nx * v, cz + tz * u + nz * v)
          let ok = !avoid.some((a) => Math.hypot(cx - a.x, cz - a.z) < a.r)
          const test: [number, number][] = [[cx, cz]]
          for (let q = 0; q < 4; q++) {
            test.push([pts[q * 2], pts[q * 2 + 1]])
            test.push([(pts[q * 2] + cx) / 2, (pts[q * 2 + 1] + cz) / 2])
          }
          let hMin = 1e9,
            hMax = -1e9
          for (const [x, z] of test) {
            if (existing.insideAny(x, z, 3) || inBlocked(x, z)) {
              if (isMain) bump(existing.insideAny(x, z, 3) ? 'exist' : 'blocked')
              ok = false
              break
            }
            const rn = roadIndex.nearest(x, z, 30)
            if (rn && rn.d < rn.hw + (isMain ? 2.2 : 3.5)) {
              if (isMain) bump('road')
              ok = false
              break
            }
            const h = hf.at(x, z)
            hMin = Math.min(hMin, h)
            hMax = Math.max(hMax, h)
          }
          if (isMain && ok && hMax - hMin > 2.6) bump('slope')
          if (!ok || hMax - hMin > 2.6) continue
          if (isMain) bump('ok')
          for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) placed.set(Math.floor(cx / CK) + dx + ',' + (Math.floor(cz / CK) + dz), 1)
          const lv = row ? row.levels(cx, cz) : isMain ? 4 + Math.floor(rnd() * 4) : rnd() < 0.2 ? 2 + Math.floor(rnd() * 2) : 3 + Math.floor(rnd() * 4)
          out.push({ p: pts, l: lv })
          if (isMain && shops.length < 520 && rnd() < 0.85) {
            const [nm, kd] = LOCAL[Math.floor(rnd() * LOCAL.length)]
            // point just inside the street-facing wall
            shops.push({ n: nm, k: kd, x: cx - nx * (d / 2 - 1.2), z: cz - nz * (d / 2 - 1.2) })
          }
        }
      }
    }
  }
  for (const r of roads) {
    line(r)
    if (due()) await rest()
  }

  // neighbourhoods at the edge of the city that OpenStreetMap shows as streets without houses
  const streets = data.roads.filter((r) => !r.k && r.c >= 2 && r.c <= 5 && !r.b && !r.u && r.p.length >= 4)
  const suburbs = data.places.filter((p) => p.k === 'suburb')
  const reach = (r: { p: number[] }, x: number, z: number, d: number) => Math.min(Math.hypot(r.p[0] - x, r.p[1] - z), Math.hypot(r.p[r.p.length - 2] - x, r.p[r.p.length - 1] - z)) < d
  for (const p of suburbs) {
    const near = (x: number, z: number) => Math.hypot(x - p.x, z - p.z)
    const row: Row = { cap: out.length + 110, step: 19, w: [12, 5], d: [10.5, 4], gap: 5, ok: (x, z) => near(x, z) < 620, levels: () => (rnd() < 0.35 ? 2 + Math.floor(rnd() * 2) : 3 + Math.floor(rnd() * 3)) }
    for (const r of streets) if (reach(r, p.x, p.z, 700)) line(r, row)
    await rest()
  }
  // district towns: blocks of flats round the square, then houses with gardens
  for (const d of data.districts ?? []) {
    const near = (x: number, z: number) => Math.hypot(x - d.x, z - d.z)
    const inTown = streets.filter((r) => reach(r, d.x, d.z, 1150)).sort((a, b) => near(a.p[0], a.p[1]) - near(b.p[0], b.p[1]))
    const row: Row = {
      cap: out.length + 380,
      step: 20,
      w: [9.5, 5],
      d: [8.5, 4],
      gap: 5.5,
      ok: (x, z) => near(x, z) < 1100,
      levels: (x, z) => {
        const k = near(x, z)
        return k < 260 ? 3 + Math.floor(rnd() * 3) : k < 560 ? 2 + Math.floor(rnd() * 2) : 1 + Math.floor(rnd() * 2)
      },
    }
    for (const r of inTown) {
      line(r, row)
      if (due()) await rest()
    }
  }
  return { buildings: out, shops }
}
