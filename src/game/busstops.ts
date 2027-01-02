import { readBothSides } from './signage'
import { rest as pause } from './util'
import * as THREE from 'three'
import type { Heightfield, WorldData } from './data'
import type { BuildingIndex, RoadIndex } from './roadnet'
import { Collector, plain } from './landmarkmodels'
import { makeCanvas } from './util'

export interface BusStop {
  n: string
  x: number
  z: number
  yaw: number
}

const glass = new THREE.MeshStandardMaterial({ color: '#a8c9dc', metalness: 0.6, roughness: 0.1, transparent: true, opacity: 0.32, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true })
const boxLit = new THREE.MeshBasicMaterial({ color: '#f1f6ff', toneMapped: false })
const signCache = new Map<string, THREE.MeshBasicMaterial>()

/** round blue "D" plate + stop name board, painted once per name */
function stopSign(name: string): THREE.MeshBasicMaterial {
  let m = signCache.get(name)
  if (m) return m
  const [cv, g] = makeCanvas(512, 160)
  g.fillStyle = '#0d4a9c'
  g.fillRect(0, 0, 512, 160)
  g.fillStyle = '#ffffff'
  g.fillRect(0, 0, 512, 10)
  g.beginPath()
  g.arc(80, 82, 56, 0, Math.PI * 2)
  g.fill()
  g.fillStyle = '#0d4a9c'
  g.font = '800 86px Arial'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillText('D', 80, 86)
  g.fillStyle = '#fff'
  g.textAlign = 'left'
  let size = 54
  do {
    g.font = `700 ${size}px Arial`
    size -= 3
  } while (g.measureText(name).width > 360 && size > 18)
  g.fillText(name, 150, 70)
  g.font = '500 26px Arial'
  g.fillStyle = '#bcd6f5'
  g.fillText('Elazığ Belediyesi · Otobüs Durağı', 150, 120)
  const t = new THREE.CanvasTexture(cv)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 4
  m = new THREE.MeshBasicMaterial({ map: t, toneMapped: false, side: THREE.DoubleSide })
  m.onBeforeCompile = readBothSides
  signCache.set(name, m)
  return m
}

/** every OSM platform that is a bus stop gets a shelter, a pole sign and a bench at the kerb */
export async function buildBusStops(data: WorldData, hf: Heightfield, roads: RoadIndex, bIndex: BuildingIndex): Promise<{ group: THREE.Group; stops: BusStop[]; update(night: number): void }> {
  const group = new THREE.Group()
  const stops: BusStop[] = []
  for (const p of data.pois) {
    await pause()
    if (p.k !== 'platform' && p.k !== 'bus_station') continue
    if (/demiryolu|^gar\b|gar alt/i.test(p.n)) continue
    if (stops.some((s) => Math.hypot(s.x - p.x, s.z - p.z) < 22)) continue
    const r = roads.nearest(p.x, p.z, 70)
    if (!r) continue
    let nx = p.x - r.x,
      nz = p.z - r.z
    let l = Math.hypot(nx, nz)
    if (l < 0.5) {
      nx = -r.tz
      nz = r.tx
      l = 1
    }
    nx /= l
    nz /= l
    let x = r.x + nx * (r.hw + 2.7),
      z = r.z + nz * (r.hw + 2.7)
    if (bIndex.insideAny(x, z, 1.5)) {
      x = r.x - nx * (r.hw + 2.7)
      z = r.z - nz * (r.hw + 2.7)
      nx = -nx
      nz = -nz
      if (bIndex.insideAny(x, z, 1.5)) continue
    }
    stops.push({ n: p.n, x, z, yaw: Math.atan2(-nx, -nz) })
  }

  const steel = plain('#4a5058', 0.5, 0.6)
  const roof = plain('#d7dde2', 0.5, 0.3)
  const bench = plain('#7a5a3a', 0.85)
  const blue = plain('#0d4a9c', 0.6)
  const c = new Collector()
  const lights: THREE.Mesh[] = []
  void lights
  for (const s of stops) {
    await pause()
    const c1 = new Collector()
    // shelter (local +z faces the road)
    const m = c1.place(0, 0, 0)
    void m
    c1.box(3.6, 0.1, 1.5, 0, 0, 0, plain('#8e8b84', 0.95), plain('#8e8b84', 0.95)) // slab
    c1.box(3.9, 0.14, 1.7, 0, 2.55, 0, roof, roof) // roof
    c1.box(3.9, 0.3, 0.12, 0, 2.7, 0.8, blue, blue)
    for (const sx of [-1.75, 1.75]) c1.cyl(0.05, 0.05, 2.55, sx, 0.1, -0.62, steel, 6)
    for (const sx of [-1.75, 1.75]) c1.cyl(0.05, 0.05, 2.55, sx, 0.1, 0.62, steel, 6)
    c1.add(new THREE.PlaneGeometry(3.5, 2.2), glass, c1.place(0, 1.25, -0.66)) // back glass
    c1.add(new THREE.PlaneGeometry(1.3, 2.2), glass, c1.place(-1.75, 1.25, 0, Math.PI / 2)) // side glass
    c1.box(3.0, 0.07, 0.42, 0, 0.5, -0.42, bench, bench) // bench
    c1.box(0.07, 0.4, 0.4, -1.3, 0.1, -0.42, steel, steel)
    c1.box(0.07, 0.4, 0.4, 1.3, 0.1, -0.42, steel, steel)
    // lit advertising panel at the right end
    c1.box(0.12, 1.9, 1.2, 1.95, 0.35, -0.05, steel, steel)
    c1.add(new THREE.PlaneGeometry(1.0, 1.65), boxLit, c1.place(2.015, 1.2, -0.05, Math.PI / 2))
    // pole sign with the stop name
    c1.cyl(0.04, 0.045, 3.1, -2.4, 0, 0.9, steel, 6)
    c1.add(new THREE.PlaneGeometry(1.5, 0.47), stopSign(s.n), c1.place(-2.4, 2.65, 0.93))
    c1.add(new THREE.PlaneGeometry(1.5, 0.47), stopSign(s.n), c1.place(-2.4, 2.65, 0.87, Math.PI))
    // rubbish bin
    c1.cyl(0.22, 0.2, 0.8, 2.5, 0, -0.2, plain('#2f3a33'), 8)
    for (const [mat, geo] of c1.buckets) {
      for (const g of geo) {
        const cl = g.clone()
        cl.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(s.x, hf.at(s.x, s.z), s.z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), s.yaw), new THREE.Vector3(1, 1, 1)))
        let b = c.buckets.get(mat)
        if (!b) c.buckets.set(mat, (b = []))
        b.push(cl)
      }
    }
  }
  c.build(group)
  return {
    group,
    stops,
    update(night: number) {
      boxLit.color.setScalar(0.55 + 0.45 * night)
    },
  }
}
