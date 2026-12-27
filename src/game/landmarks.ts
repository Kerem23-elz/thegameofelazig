import * as THREE from 'three'
import { poolWater } from '../graphics/water'
import { pointInPoly, polyCentroid, type Heightfield, type WorldData } from './data'
import { makeCanvas } from './util'
import { signMaterial } from './signage'
import type { StoreSpot } from './clubstore'

let flagTex: THREE.CanvasTexture | null = null
function flagTexture() {
  if (flagTex) return flagTex
  const [c, ctx] = makeCanvas(300, 200)
  ctx.fillStyle = '#e30a17'
  ctx.fillRect(0, 0, 300, 200)
  ctx.fillStyle = '#fff'
  ctx.beginPath()
  ctx.arc(110, 100, 52, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#e30a17'
  ctx.beginPath()
  ctx.arc(126, 100, 42, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#fff'
  ctx.beginPath()
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5 - Math.PI / 2
    const r = i % 2 ? 11 : 26
    ctx.lineTo(168 + Math.cos(a) * r, 100 + Math.sin(a) * r)
  }
  ctx.fill()
  flagTex = new THREE.CanvasTexture(c)
  flagTex.colorSpace = THREE.SRGBColorSpace
  return flagTex
}

const stone = new THREE.MeshStandardMaterial({ color: '#cfc6b4', roughness: 0.85 })
const darkStone = new THREE.MeshStandardMaterial({ color: '#8f8a80', roughness: 0.9 })
const metal = new THREE.MeshStandardMaterial({ color: '#c8cdd2', metalness: 0.8, roughness: 0.35 })
const water = poolWater()
const grassM = new THREE.MeshStandardMaterial({ color: '#4e7d3a', roughness: 0.95 })
const standM = new THREE.MeshStandardMaterial({ color: '#b6b9bd', roughness: 0.8, side: THREE.DoubleSide })
const seatM = new THREE.MeshStandardMaterial({ color: '#c0262d', roughness: 0.7, side: THREE.DoubleSide })

export interface LandmarkBuild {
  group: THREE.Group
  flags: THREE.Mesh[]
  /** where you step into each shopping mall */
  mallDoors: { n: string; x: number; z: number; poly?: number[] }[]
  /** wall beside the mall entrance where the club shop goes */
  stores: StoreSpot[]
}

/** index of the footprint a shopping-mall POI belongs to, or -1 */
export function mallBuilding(data: WorldData, p: { x: number; z: number }): number {
  let best = -1
  let bd = 140
  data.buildings.forEach((b, i) => {
    if (b.p.length < 6) return
    if (pointInPoly(b.p, p.x, p.z)) {
      const area = Math.abs(b.p.reduce((a, _, j, arr) => (j % 2 ? a : a + (arr[j] * arr[(j + 3) % arr.length] - arr[(j + 2) % arr.length] * arr[j + 1])), 0)) / 2
      if (area > 400) {
        best = i
        bd = -1
      }
      return
    }
    if (bd < 0) return
    const [cx, cz] = polyCentroid(b.p)
    const d = Math.hypot(cx - p.x, cz - p.z)
    if (d < bd) {
      bd = d
      best = i
    }
  })
  return best
}

type LandmarksDoors = { n: string; x: number; z: number; poly?: number[] }[]
export function buildLandmarks(data: WorldData, hf: Heightfield, roads?: import('./roadnet').RoadIndex): LandmarkBuild {
  const group = new THREE.Group()
  const flags: THREE.Mesh[] = []
  const flagMat = new THREE.MeshBasicMaterial({ map: flagTexture(), side: THREE.DoubleSide })

  const flagPole = (x: number, z: number, h = 14) => {
    const y = hf.at(x, z)
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.1, h, 8), metal)
    pole.position.set(x, y + h / 2, z)
    group.add(pole)
    const fg = new THREE.PlaneGeometry(3.6, 2.4, 10, 4)
    fg.translate(1.8, 0, 0)
    const f = new THREE.Mesh(fg, flagMat)
    f.position.set(x, y + h - 1.4, z)
    f.userData.base = Float32Array.from(fg.attributes.position.array as Float32Array)
    group.add(f)
    flags.push(f)
  }

  const fountain = (x: number, z: number, r = 4) => {
    const y = hf.at(x, z)
    const basin = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.05, 0.7, 28), stone)
    basin.position.set(x, y + 0.35, z)
    const wtr = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.92, r * 0.92, 0.05, 28), water)
    wtr.position.set(x, y + 0.62, z)
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.4, 2.2, 10), stone)
    col.position.set(x, y + 1.5, z)
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 0.5, 0.45, 18), stone)
    bowl.position.set(x, y + 2.4, z)
    group.add(basin, wtr, col, bowl)
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2
      const b = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.12, 0.45), darkStone)
      b.position.set(x + Math.cos(a) * (r + 2.2), y + 0.5, z + Math.sin(a) * (r + 2.2))
      b.rotation.y = -a + Math.PI / 2
      group.add(b)
    }
  }

  const stadium = (x: number, z: number) => {
    const y0 = hf.at(x, z)
    const field = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 0.3, 40).scale(36, 1, 55), grassM)
    field.position.set(x, y0 + 0.2, z)
    group.add(field)
    // raked stands as a lathe around an oval
    const pts: THREE.Vector2[] = []
    for (let i = 0; i <= 8; i++) pts.push(new THREE.Vector2(48 + i * 4.5, 1 + i * 1.8))
    const stand = new THREE.Mesh(new THREE.LatheGeometry(pts, 48).scale(1, 1, 1.4), seatM)
    stand.position.set(x, y0, z)
    group.add(stand)
    const roofPts = [new THREE.Vector2(86, 16), new THREE.Vector2(70, 17.2), new THREE.Vector2(60, 17.4)]
    const roof = new THREE.Mesh(new THREE.LatheGeometry(roofPts, 48, 0, Math.PI * 2).scale(1, 1, 1.4), standM)
    roof.position.set(x, y0 + 2, z)
    group.add(roof)
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4
      const tx = x + Math.cos(a) * 85,
        tz = z + Math.sin(a) * 118
      const ty = hf.at(tx, tz)
      const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.8, 38, 8), metal)
      tower.position.set(tx, ty + 19, tz)
      const head = new THREE.Mesh(new THREE.BoxGeometry(7, 3, 0.6), new THREE.MeshBasicMaterial({ color: '#fff6d6', toneMapped: false }))
      head.position.set(tx, ty + 38, tz)
      head.lookAt(x, ty + 20, z)
      group.add(tower, head)
    }
    flagPole(x + 40, z - 70, 18)
  }

  const gate = (x: number, z: number, name: string, rot: number) => {
    const y = hf.at(x, z)
    const g = new THREE.Group()
    for (const s of [-1, 1]) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(2.2, 8, 2.2), stone)
      p.position.set(s * 7, 4, 0)
      g.add(p)
    }
    const beam = new THREE.Mesh(new THREE.BoxGeometry(16.4, 1.6, 2.6), stone)
    beam.position.set(0, 8.6, 0)
    g.add(beam)
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(12, 2.4), signMaterial(name, 'university'))
    sign.position.set(0, 10.4, 1.35)
    g.add(sign)
    const sign2 = sign.clone()
    sign2.position.z = -1.35
    sign2.rotation.y = Math.PI
    g.add(sign2)
    g.position.set(x, y, z)
    g.rotation.y = rot
    group.add(g)
  }

  const pylon = (x: number, z: number, name: string, kind: string, h = 16) => {
    const y = hf.at(x, z)
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.7, h, 0.7), metal)
    post.position.set(x, y + h / 2, z)
    const board = new THREE.Mesh(new THREE.BoxGeometry(7.5, 3.6, 0.5), signMaterial(name, kind))
    board.position.set(x, y + h + 1.4, z)
    group.add(post, board)
  }

  const colonnade = (x: number, z: number) => {
    const y = hf.at(x, z)
    const base = new THREE.Mesh(new THREE.BoxGeometry(16, 0.8, 6), stone)
    base.position.set(x, y + 0.4, z)
    group.add(base)
    for (let i = 0; i < 6; i++) {
      const c = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.45, 6, 12), stone)
      c.position.set(x - 6.25 + i * 2.5, y + 3.8, z + 2)
      group.add(c)
    }
    const pedi = new THREE.Mesh(new THREE.CylinderGeometry(3.6, 3.6, 16.4, 3).rotateZ(Math.PI / 2).rotateX(Math.PI / 2), stone)
    pedi.scale.set(1, 0.3, 1)
    pedi.position.set(x, y + 7.4, z + 2)
    group.add(pedi)
  }

  const tomb = (x: number, z: number) => {
    const y = hf.at(x, z)
    const body = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.8, 4.5, 8), stone)
    body.position.set(x, y + 2.25, z)
    const roof = new THREE.Mesh(new THREE.ConeGeometry(3, 3.5, 8), new THREE.MeshStandardMaterial({ color: '#6f7f7a', roughness: 0.5, metalness: 0.4 }))
    roof.position.set(x, y + 6.3, z)
    group.add(body, roof)
  }

  // AVM: sign band on the real building, roof billboard, entrance canopy, glass strip
  const mallDoors: LandmarksDoors = []
  const stores: StoreSpot[] = []
  const mallFacade = (p: { n: string; x: number; z: number }) => {
    const best = mallBuilding(data, p)
    if (best < 0) {
      mallDoors.push({ n: p.n, x: p.x, z: p.z })
      return pylon(p.x + 14, p.z + 14, p.n, 'mall', 22)
    }
    const b = data.buildings[best]
    const n = b.p.length / 2
    // the front is a long wall with free ground before it, as close to a street as possible
    let li = 0,
      ll = 1,
      nx = 0,
      nz = 1,
      bs = -1e9
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n
      const ex = b.p[j * 2] - b.p[i * 2],
        ez = b.p[j * 2 + 1] - b.p[i * 2 + 1]
      const l = Math.hypot(ex, ez)
      if (l < 3) continue
      const mx = b.p[i * 2] + ex / 2,
        mz = b.p[i * 2 + 1] + ez / 2
      let ox = ez / l,
        oz = -ex / l
      if (pointInPoly(b.p, mx + ox * 0.5, mz + oz * 0.5)) {
        ox = -ox
        oz = -oz
      }
      const blocked = data.buildings.some((q, k) => k !== best && Math.abs(q.p[0] - mx) < 90 && Math.abs(q.p[1] - mz) < 90 && (pointInPoly(q.p, mx + ox * 2.5, mz + oz * 2.5) || pointInPoly(q.p, mx + ox * 6, mz + oz * 6)))
      const sc = Math.min(l, 40) - (roads ? Math.min(60, Math.max(0, roads.clearance(mx + ox * 4, mz + oz * 4, 60))) * 0.6 : 0) - (blocked ? 200 : 0)
      if (sc > bs) {
        bs = sc
        li = i
        ll = l
        nx = ox
        nz = oz
      }
    }
    const j = (li + 1) % n
    const mx = (b.p[li * 2] + b.p[j * 2]) / 2,
      mz = (b.p[li * 2 + 1] + b.p[j * 2 + 1]) / 2
    const H = Math.max(10, (b.l || 3) * 3.2)
    const y = hf.at(mx, mz)
    const g = new THREE.Group()
    g.position.set(mx + nx * 0.2, y, mz + nz * 0.2)
    g.rotation.y = Math.atan2(nx, nz)
    mallDoors.push({ n: p.n, x: mx + nx * 2.2, z: mz + nz * 2.2, poly: b.p })
    if (/^(Park 23|Elysium Park) AVM$/.test(p.n)) stores.push({ n: `Elazığspor Store · ${p.n}`, x: mx + nx * 0.35 + nz * 14.6, z: mz + nz * 0.35 - nx * 14.6, nx, nz, w: 14, h: 4.5 })
    const mat = signMaterial(p.n, 'mall')
    const band = new THREE.Mesh(new THREE.PlaneGeometry(Math.min(ll * 0.8, 34), 3.4), mat)
    band.position.set(0, H - 2.2, 0.05)
    g.add(band)
    const glass = new THREE.Mesh(new THREE.BoxGeometry(Math.min(ll * 0.9, 40), 4.2, 0.2), new THREE.MeshStandardMaterial({ color: '#27465c', metalness: 0.85, roughness: 0.08, emissive: new THREE.Color('#ffd89a'), emissiveIntensity: 0.04 }))
    glass.position.set(0, 2.4, 0.1)
    g.add(glass)
    // lit entrance portal with sliding doors
    const add = (w: number, h: number, d: number, x: number, y2: number, z: number, m: THREE.Material) => {
      const q = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m)
      q.position.set(x, y2, z)
      g.add(q)
    }
    const frame = new THREE.MeshStandardMaterial({ color: '#23272b', roughness: 0.4, metalness: 0.7 })
    const warm = new THREE.MeshBasicMaterial({ color: '#ffe3ae' })
    const pane = new THREE.MeshStandardMaterial({ color: '#b7d3de', transparent: true, opacity: 0.35, roughness: 0.04, metalness: 0.6, depthWrite: false })
    add(6.4, 0.5, 0.9, 0, 3.55, 0.5, frame)
    for (const sx of [-3.1, 3.1]) add(0.25, 3.4, 0.9, sx, 1.7, 0.5, frame)
    add(5.9, 3.2, 0.06, 0, 1.7, 0.26, warm)
    for (const sx of [-2.2, 2.2]) add(1.5, 3.1, 0.05, sx, 1.65, 0.8, pane)
    for (const sx of [-2.95, -1.45, 1.45, 2.95]) add(0.08, 3.1, 0.1, sx, 1.65, 0.8, frame)
    add(4.4, 0.04, 2.4, 0, 0.12, 2.0, new THREE.MeshStandardMaterial({ color: '#33373b', roughness: 0.95 }))
    const inS = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 0.8), signMaterial('GİRİŞ', 'mall'))
    inS.position.set(0, 4.25, 0.35)
    g.add(inS)
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(14, 0.35, 6), metal)
    canopy.position.set(0, 4.8, 3)
    g.add(canopy)
    for (const sx of [-6.5, 6.5]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 4.8, 8), metal)
      col.position.set(sx, 2.4, 5.7)
      g.add(col)
    }
    const roofBoard = new THREE.Mesh(new THREE.BoxGeometry(Math.min(ll * 0.6, 22), 4.2, 0.4), mat)
    roofBoard.position.set(0, H + 2.4, -1)
    g.add(roofBoard)
    group.add(g)
  }

  const hospitalSign = (x: number, z: number, name: string) => pylon(x + 12, z + 12, name, 'hospital', 22)

  for (const p of data.pois) {
    switch (p.k) {
      case 'townhall':
      case 'government':
      case 'police':
      case 'fire_station':
        flagPole(p.x + 6, p.z + 4)
        break
      case 'school':
        if (Math.random() < 0.7) flagPole(p.x + 5, p.z + 5, 11)
        break
      case 'university':
        gate(p.x + 30, p.z + 50, p.n, 0)
        flagPole(p.x, p.z, 16)
        break
      case 'hospital':
        hospitalSign(p.x, p.z, p.n)
        flagPole(p.x - 8, p.z + 5, 12)
        break
      case 'stadium':
        break // modelled by the signature builder (stadium.ts)
      case 'museum':
        colonnade(p.x + 12, p.z + 10)
        break
      case 'mall':
        mallFacade(p)
        pylon(p.x + 24, p.z + 24, p.n, 'mall', 20)
        break
      case 'tomb':
        tomb(p.x + 7, p.z + 7)
        break
      case 'park':
        if (p.n.length > 4 || Math.random() < 0.5) fountain(p.x, p.z, 3.6)
        break
      default:
    }
  }

  return { group, flags, mallDoors, stores }
}

export function animateFlags(flags: THREE.Mesh[], t: number) {
  for (const f of flags) {
    const base = f.userData.base as Float32Array
    const pos = f.geometry.attributes.position as THREE.BufferAttribute
    for (let i = 0; i < pos.count; i++) {
      const x = base[i * 3]
      pos.setZ(i, Math.sin(x * 2.2 - t * 5 + f.position.x) * 0.16 * x * 0.5)
    }
    pos.needsUpdate = true
  }
}
