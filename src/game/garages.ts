import * as THREE from 'three'
import { mulberry, pointInPoly, type BuildingData, type Heightfield, type WorldData } from './data'
import { BuildingIndex, type RoadIndex } from './roadnet'
import { Collector, plain } from './landmarkmodels'
import { later } from './streaming'
import { signMaterial } from './signage'
import type { NpcDef, Shop } from './shops'
import { FIRST, LAST } from './shopdata'
import { buildCarModel, SPECS, PLAYER_CARS } from './carmodel'

export interface GaragePlan {
  x: number
  z: number
  rot: number // local +z faces the road
  w: number
  d: number
  building: number
}

const BLOCK = new Set(['water', 'river', 'park', 'plaza', 'forest', 'pitch', 'cemetery'])
const W = 20,
  D = 13

/** Finds free lots along main streets for the city garages and returns their footprints. */
export function planGarages(data: WorldData, hf: Heightfield, roadIndex: RoadIndex, buildings: BuildingData[]): { plans: GaragePlan[]; footprints: BuildingData[] } {
  const idx = new BuildingIndex(buildings)
  const rnd = mulberry(91)
  const targets: [number, number][] = [
    [-1000, -60], // Cumhuriyet Meydanı
    [0, 0],
    [1400, 500],
    [-1900, 700],
  ]
  const blockers = data.areas.filter((a) => BLOCK.has(a.t))
  const blocked = (x: number, z: number) => blockers.some((a) => pointInPoly(a.p, x, z))
  const roads = data.roads.filter((r) => r.c <= 3 && !r.b && !r.u && r.p.length >= 4)
  const plans: GaragePlan[] = []
  const footprints: BuildingData[] = []
  const bBase = buildings.length
  for (const [tx, tz] of targets) {
    let best: (GaragePlan & { pts: number[]; sc: number }) | null = null
    for (const r of roads) {
      for (let i = 0; i + 3 < r.p.length; i += 2) {
        const ax = r.p[i],
          az = r.p[i + 1],
          bx = r.p[i + 2],
          bz = r.p[i + 3]
        const len = Math.hypot(bx - ax, bz - az)
        if (len < 1 || Math.hypot(ax - tx, az - tz) > 900) continue
        const ux = (bx - ax) / len,
          uz = (bz - az) / len
        for (let s = 0; s < len; s += 18) {
          for (const side of [-1, 1]) {
            const px = ax + ux * s,
              pz = az + uz * s
            const nx = -uz * side,
              nz = ux * side
            const off = r.w / 2 + 7 + D / 2
            const cx = px + nx * off,
              cz = pz + nz * off
            if (plans.some((p) => Math.hypot(p.x - cx, p.z - cz) < 500)) continue
            const sc = Math.hypot(cx - tx, cz - tz) + rnd() * 5
            if (best && sc >= best.sc) continue
            const pts: number[] = []
            for (const [u, v] of [
              [-W / 2, -D / 2],
              [W / 2, -D / 2],
              [W / 2, D / 2],
              [-W / 2, D / 2],
            ])
              pts.push(cx + ux * u + nx * v, cz + uz * u + nz * v)
            let ok = !blocked(cx, cz)
            let hMin = 1e9,
              hMax = -1e9
            const test: [number, number][] = [[cx, cz]]
            for (let q = 0; q < 4; q++) {
              test.push([pts[q * 2], pts[q * 2 + 1]])
              test.push([(pts[q * 2] + cx) / 2, (pts[q * 2 + 1] + cz) / 2])
              // forecourt in front of the doors
              test.push([cx - nx * (D / 2 + 3) + ux * (q - 1.5) * 4, cz - nz * (D / 2 + 3) + uz * (q - 1.5) * 4])
            }
            for (const [x, z] of test) {
              if (!ok) break
              if (idx.insideAny(x, z, 4)) ok = false
              const rn = roadIndex.nearest(x, z, 30)
              if (rn && rn.d < rn.hw + 1.5 && Math.hypot(x - cx, z - cz) < W) {
                // the forecourt may touch the sidewalk, the hall may not
                if (Math.hypot(x - cx, z - cz) < D) ok = false
              }
              const h = hf.at(x, z)
              hMin = Math.min(hMin, h)
              hMax = Math.max(hMax, h)
            }
            if (!ok || hMax - hMin > 2.2) continue
            // local +z points at the road: -normal
            best = { x: cx, z: cz, rot: Math.atan2(-nx, -nz), w: W, d: D, building: -1, pts, sc }
          }
        }
      }
    }
    if (best) {
      best.building = bBase + footprints.length
      footprints.push({ p: best.pts, l: 1 })
      plans.push({ x: best.x, z: best.z, rot: best.rot, w: W, d: D, building: best.building })
    }
  }
  return { plans, footprints }
}

export interface GaragesResult {
  group: THREE.Group
  shops: Shop[]
  npcs: NpcDef[]
  exits: Map<number, { x: number; z: number; psi: number }>
  update(night: number, fx: number, fz: number): void
}

const glassMat = new THREE.MeshStandardMaterial({ color: '#a9cbe0', metalness: 0.7, roughness: 0.08, transparent: true, opacity: 0.4, depthWrite: false })
const lampMat = new THREE.MeshBasicMaterial({ color: '#fff3d0', toneMapped: false })
const glowMat = new THREE.MeshStandardMaterial({ color: '#f1e6cf', emissive: new THREE.Color('#ffd89a'), emissiveIntensity: 0.15, roughness: 0.9 })

export function buildGarages(plans: GaragePlan[], hf: Heightfield): GaragesResult {
  const group = new THREE.Group()
  const shops: Shop[] = []
  const npcs: NpcDef[] = []
  const exits = new Map<number, { x: number; z: number; psi: number }>()
  plans.forEach((p, i) => {
    const rnd = mulberry(900 + i)
    const raise = function* (into: THREE.Group) {
    const rnd = mulberry(500 + i)
    const c = new Collector()
    c.sign = (text, w, h, x, y, z, ry) => {
      c.add(new THREE.PlaneGeometry(w, h), signMaterial(text, 'garage'), new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z))
    }
    const wall = plain('#cfd2d6', 0.9)
    const dark = plain('#2a2d31', 0.5)
    const door = plain('#8b9199', 0.5, 0.6)
    const red = plain('#c0262d', 0.5)
    // slab + hall (local +z = street side, hall occupies z in [-D/2, D/2])
    c.box(p.w + 6, 0.12, p.d + 9, 0, 0, 3.5, plain('#6e7074', 0.95), plain('#6e7074', 0.95))
    c.box(p.w, 5.2, p.d, 0, 0.1, 0, wall, wall)
    c.box(p.w + 0.6, 0.35, p.d + 0.6, 0, 5.3, 0, red, red)
    // three roller doors on the street wall
    for (const dx of [-6.2, -2.2, 1.8]) {
      c.box(3.4, 3.2, 0.18, dx, 0.1, p.d / 2 + 0.02, door, door)
      for (let k = 0; k < 6; k++) c.box(3.3, 0.04, 0.2, dx, 0.4 + k * 0.5, p.d / 2 + 0.04, dark, dark)
    }
    // office glass + door on the right
    c.box(3.6, 2.6, 0.2, 6.9, 0.1, p.d / 2 + 0.02, dark, dark)
    c.box(3.3, 2.3, 0.05, 6.9, 0.2, p.d / 2 + 0.13, glowMat, glowMat)
    c.add(new THREE.PlaneGeometry(3.3, 2.3), glassMat, new THREE.Matrix4().makeTranslation(6.9, 1.35, p.d / 2 + 0.16))
    c.sign('Şehir Garajı', 11, 1.6, -2.2, 4.1, p.d / 2 + 0.08, 0)
    // canopy over the office entrance
    c.box(4.6, 0.12, 1.6, 6.9, 2.95, p.d / 2 + 0.8, red, red)
    c.box(0.1, 2.9, 0.1, 4.7, 0.1, p.d / 2 + 1.5, dark, dark)
    c.box(0.1, 2.9, 0.1, 9.1, 0.1, p.d / 2 + 1.5, dark, dark)
    c.box(0.6, 0.18, 0.6, 6.9, 2.75, p.d / 2 + 0.9, lampMat, lampMat)
    // display cars are the real, drivable models: added below as separate objects
    const g = new THREE.Group()
    c.build(g, false)
    // forecourt: five cars from the player's own fleet (Corolla, Hilux, Golf, Mustang…), each in a random colour
    const fleet = PLAYER_CARS.filter((id) => id !== 'marti' && id !== 'transit')
    const cols = ['#c0392b', '#2f5d8a', '#e8e8e6', '#1c1f24', '#d9a400', '#5e6b73', '#2d6a4f', '#7a1f2b']
    const slots: [number, number, number][] = [[-8.5, p.d / 2 + 6.5, 0.35], [-3.6, p.d / 2 + 8.2, -0.25], [1.4, p.d / 2 + 6.8, 0.15], [6.4, p.d / 2 + 9.4, -0.4], [11.8, p.d / 2 + 5.6, 0.5]]
    const pick = fleet.slice().sort(() => rnd() - 0.5)
    for (const [k, [lx, lz, ry]] of slots.entries()) {
      yield
      const id = pick[k % pick.length]
      const m = buildCarModel(SPECS[id], cols[Math.floor(rnd() * cols.length)]).group
      m.position.set(lx, 0.1, lz)
      m.rotation.y = ry
      m.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) {
          o.castShadow = false
          o.matrixAutoUpdate = true
        }
      })
      g.add(m)
    }
    g.position.set(p.x, hf.at(p.x, p.z), p.z)
    g.rotation.y = p.rot
    into.add(g)
    }
    later(group, { kind: 'garage', x: p.x, z: p.z, r: 14, make: raise })
    const s = Math.sin(p.rot),
      co = Math.cos(p.rot)
    const toW = (lx: number, lz: number): [number, number] => [p.x + lx * co + lz * s, p.z - lx * s + lz * co]
    const [ix, iz] = toW(6.9, p.d / 2 + 1.6)
    const [nx, nz] = toW(7.8, p.d / 2 + 1.4)
    const npc: NpcDef = {
      x: nx,
      z: nz,
      yaw: p.rot + Math.PI * 0.8,
      name: FIRST[Math.floor(rnd() * FIRST.length)] + ' ' + LAST[Math.floor(rnd() * LAST.length)],
      role: 'Garaj sorumlusu',
      shopId: 100000 + i,
      shirt: '#2b4f8c',
      coat: false,
      female: false,
      scarf: false,
      skin: Math.floor(rnd() * 6),
      hair: Math.floor(rnd() * 6),
    }
    npcs.push(npc)
    shops.push({ id: 100000 + i, n: 'Şehir Garajı', kind: 'garage', x: ix, z: iz, npc, fuel: false })
    const [ex, ez] = toW(-3, p.d / 2 + 6.5)
    exits.set(100000 + i, { x: ex, z: ez, psi: p.rot })
  })
  return {
    group,
    shops,
    npcs,
    exits,
    update() {
      /* the streamer builds and removes the halls */
    },
  }
}
