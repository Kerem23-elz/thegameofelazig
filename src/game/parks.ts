import * as THREE from 'three'
import { mulberry, pointInPoly, polyCentroid, type Heightfield, type WorldData } from './data'
import type { BuildingIndex, RoadIndex } from './roadnet'
import { signMaterial } from './signage'

export interface ParksResult {
  group: THREE.Group
  blocked(x: number, z: number): boolean
  update(night: number): void
}

function polyArea(p: number[]) {
  let a = 0
  const n = p.length / 2
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n
    a += p[i * 2] * p[j * 2 + 1] - p[j * 2] * p[i * 2 + 1]
  }
  return Math.abs(a / 2)
}

function strip(hf: Heightfield, pts: number[], width: number, lift: number, mat: THREE.Material): THREE.Mesh | null {
  // densify
  const d: number[] = []
  for (let i = 0; i + 3 < pts.length; i += 2) {
    const l = Math.hypot(pts[i + 2] - pts[i], pts[i + 3] - pts[i + 1])
    const k = Math.max(1, Math.ceil(l / 3))
    for (let s = 0; s < k; s++) d.push(pts[i] + ((pts[i + 2] - pts[i]) * s) / k, pts[i + 1] + ((pts[i + 3] - pts[i + 1]) * s) / k)
  }
  d.push(pts[pts.length - 2], pts[pts.length - 1])
  const n = d.length / 2
  if (n < 2) return null
  const pos: number[] = [],
    idx: number[] = []
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - 1),
      b = Math.min(n - 1, i + 1)
    let tx = d[b * 2] - d[a * 2],
      tz = d[b * 2 + 1] - d[a * 2 + 1]
    const l = Math.hypot(tx, tz) || 1
    tx /= l
    tz /= l
    for (const s of [-1, 1]) {
      const x = d[i * 2] - tz * (width / 2) * s,
        z = d[i * 2 + 1] + tx * (width / 2) * s
      pos.push(x, hf.at(x, z) + lift, z)
    }
    if (i > 0) {
      const k = (i - 1) * 2
      idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  const nor: number[] = []
  for (let i = 0; i < pos.length / 3; i++) nor.push(0, 1, 0)
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
  g.setIndex(idx)
  const m = new THREE.Mesh(g, mat)
  m.receiveShadow = true
  return m
}

export function buildParks(data: WorldData, hf: Heightfield, roads: RoadIndex, bIndex: BuildingIndex): ParksResult {
  const group = new THREE.Group()
  const segs: number[][] = []
  const circles: number[][] = []
  const pathMat = new THREE.MeshStandardMaterial({ color: '#d6cbb0', roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })
  const wood = new THREE.MeshStandardMaterial({ color: '#7b5430', roughness: 0.8 })
  const metal = new THREE.MeshStandardMaterial({ color: '#2d3237', roughness: 0.5, metalness: 0.6 })
  const stoneMat = new THREE.MeshStandardMaterial({ color: '#bdb6a6', roughness: 0.75 })
  const water = new THREE.MeshStandardMaterial({ color: '#3b86ad', roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.85 })
  const lampMat = new THREE.MeshStandardMaterial({ color: '#fff3d4', emissive: new THREE.Color('#ffd9a0'), emissiveIntensity: 0.1 })
  const red = new THREE.MeshStandardMaterial({ color: '#c8402f', roughness: 0.6 })
  const yellow = new THREE.MeshStandardMaterial({ color: '#e8b830', roughness: 0.6 })
  const blue = new THREE.MeshStandardMaterial({ color: '#2f6fb5', roughness: 0.6 })
  const roofMat = new THREE.MeshStandardMaterial({ color: '#9a4a36', roughness: 0.8 })
  const flowerCols = ['#d94a6b', '#f0c93a', '#f2f2f2', '#9b59b6', '#ee7b2a', '#e8446d']
  const benchSeat = new THREE.BoxGeometry(1.7, 0.1, 0.5)
  const benchBack = new THREE.BoxGeometry(1.7, 0.45, 0.08)
  const benchLeg = new THREE.BoxGeometry(0.08, 0.45, 0.42)

  for (const a of data.areas) {
    if (a.t !== 'park') continue
    const area = polyArea(a.p)
    if (area < 600) continue
    const rnd = mulberry(Math.floor(a.p[0] * 7 + a.p[1] * 3))
    const [cx, cz] = polyCentroid(a.p)
    const n = a.p.length / 2
    const inside = (x: number, z: number) => pointInPoly(a.p, x, z)
    const ok = (x: number, z: number, pad = 1.5) => {
      if (!inside(x, z) || bIndex.findAt(x, z) >= 0) return false
      const r = roads.nearest(x, z, 12)
      return !(r && r.d < r.hw + pad)
    }
    // path network: inner ring + spokes towards the vertices (star-shaped parks), clipped by the polygon
    const ringPts: number[] = []
    for (let i = 0; i <= n; i++) {
      const k = i % n
      ringPts.push(cx + (a.p[k * 2] - cx) * 0.62, cz + (a.p[k * 2 + 1] - cz) * 0.62)
    }
    const paths: number[][] = [ringPts]
    const spokes = Math.min(5, Math.max(3, Math.round(Math.sqrt(area) / 40)))
    for (let s = 0; s < spokes; s++) {
      const k = Math.floor((s / spokes) * n)
      paths.push([cx, cz, cx + (a.p[k * 2] - cx) * 0.93, cz + (a.p[k * 2 + 1] - cz) * 0.93])
    }
    const wid = area > 4000 ? 3.2 : 2.4
    for (const pth of paths) {
      for (let i = 0; i + 3 < pth.length; i += 2) segs.push([pth[i], pth[i + 1], pth[i + 2], pth[i + 3], wid / 2 + 2.2])
      const m = strip(hf, pth, wid, 0.3, pathMat)
      if (m) group.add(m)
    }
    // sample points along the ring for benches / lamps
    const ringLen: { x: number; z: number; tx: number; tz: number }[] = []
    for (let i = 0; i < n; i++) {
      const k = (i + 1) % n
      const x0 = ringPts[i * 2],
        z0 = ringPts[i * 2 + 1],
        x1 = ringPts[k * 2],
        z1 = ringPts[k * 2 + 1]
      const l = Math.hypot(x1 - x0, z1 - z0)
      const steps = Math.max(1, Math.floor(l / 14))
      for (let s = 0; s < steps; s++) ringLen.push({ x: x0 + ((x1 - x0) * (s + 0.5)) / steps, z: z0 + ((z1 - z0) * (s + 0.5)) / steps, tx: (x1 - x0) / (l || 1), tz: (z1 - z0) / (l || 1) })
    }
    const lampHeads: THREE.Mesh[] = []
    ringLen.forEach((q, i) => {
      const nx = -q.tz,
        nz = q.tx
      if (i % 2 === 0) {
        for (const side of [1, -1]) {
          if (side === -1 && rnd() < 0.5) continue
          const x = q.x + nx * (wid / 2 + 0.8) * side,
            z = q.z + nz * (wid / 2 + 0.8) * side
          if (!ok(x, z)) continue
          const g = new THREE.Group()
          g.position.set(x, hf.at(x, z) + 0.1, z)
          g.rotation.y = Math.atan2(-nx * side, -nz * side)
          const seat = new THREE.Mesh(benchSeat, wood)
          seat.position.y = 0.45
          const back = new THREE.Mesh(benchBack, wood)
          back.position.set(0, 0.75, -0.22)
          back.rotation.x = -0.15
          const l1 = new THREE.Mesh(benchLeg, metal)
          l1.position.set(-0.75, 0.22, 0)
          const l2 = l1.clone()
          l2.position.x = 0.75
          g.add(seat, back, l1, l2)
          group.add(g)
        }
      } else {
        const x = q.x + nx * (wid / 2 + 0.6),
          z = q.z + nz * (wid / 2 + 0.6)
        if (!ok(x, z)) return
        const y = hf.at(x, z) + 0.1
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, 3.6, 8), metal)
        pole.position.set(x, y + 1.8, z)
        const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), lampMat)
        head.position.set(x, y + 3.7, z)
        group.add(pole, head)
        lampHeads.push(head)
      }
    })
    // flower beds
    const beds = Math.min(10, Math.max(3, Math.round(area / 1500)))
    for (let b = 0, tries = 0; b < beds && tries < 60; tries++) {
      const ang = rnd() * 6.283,
        rr = 0.2 + rnd() * 0.7
      const k = Math.floor(rnd() * n)
      const x = cx + (a.p[k * 2] - cx) * rr * Math.cos(ang) * 0.5 + Math.cos(ang) * 6 * rr,
        z = cz + (a.p[k * 2 + 1] - cz) * rr * 0.5 * Math.sin(ang) + Math.sin(ang) * 6 * rr
      if (!ok(x, z, 3)) continue
      b++
      circles.push([x, z, 4])
      const y = hf.at(x, z)
      const R = 1.6 + rnd() * 1.4
      const edge = new THREE.Mesh(new THREE.CylinderGeometry(R, R + 0.1, 0.3, 14), stoneMat)
      edge.position.set(x, y + 0.15, z)
      const soil = new THREE.Mesh(new THREE.CylinderGeometry(R - 0.15, R - 0.15, 0.34, 14), new THREE.MeshStandardMaterial({ color: '#5a3d2a', roughness: 1 }))
      soil.position.set(x, y + 0.17, z)
      group.add(edge, soil)
      const fm = new THREE.MeshStandardMaterial({ color: flowerCols[Math.floor(rnd() * flowerCols.length)], roughness: 0.7 })
      const fl = new THREE.InstancedMesh(new THREE.SphereGeometry(0.17, 6, 5), fm, 26)
      const dm = new THREE.Object3D()
      for (let i = 0; i < 26; i++) {
        const t = rnd() * 6.283,
          rd = Math.sqrt(rnd()) * (R - 0.3)
        dm.position.set(x + Math.cos(t) * rd, y + 0.42, z + Math.sin(t) * rd)
        dm.updateMatrix()
        fl.setMatrixAt(i, dm.matrix)
      }
      group.add(fl)
    }
    const spot = (pad: number) => {
      for (let t = 0; t < 80; t++) {
        const k = Math.floor(rnd() * n)
        const f = 0.15 + rnd() * 0.6
        const x = cx + (a.p[k * 2] - cx) * f,
          z = cz + (a.p[k * 2 + 1] - cz) * f
        if (ok(x, z, pad) && Math.hypot(x - cx, z - cz) > 6) return [x, z] as const
      }
      return null
    }
    // playground
    if (area > 1500) {
      const s = spot(6)
      if (s) {
        const [x, z] = s
        circles.push([x, z, 9])
        const y = hf.at(x, z)
        const base = new THREE.Mesh(new THREE.CylinderGeometry(8, 8, 0.08, 20), new THREE.MeshStandardMaterial({ color: '#b7573f', roughness: 1 }))
        base.position.set(x, y + 0.06, z)
        group.add(base)
        // swing set
        const fr = new THREE.Group()
        fr.position.set(x - 2.2, y, z)
        for (const sx of [-1.6, 1.6]) {
          for (const sz of [-0.8, 0.8]) {
            const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.6, 6), red)
            leg.position.set(sx, 1.3, sz)
            leg.rotation.x = sz * 0.12
            fr.add(leg)
          }
        }
        const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 3.4, 6), red)
        bar.rotation.z = Math.PI / 2
        bar.position.y = 2.55
        fr.add(bar)
        for (const sx of [-0.7, 0.7]) {
          const seat = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.05, 0.22), yellow)
          seat.position.set(sx, 0.7, 0)
          fr.add(seat)
          for (const o of [-0.22, 0.22]) {
            const ch = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 1.85, 4), metal)
            ch.position.set(sx + o, 1.62, 0)
            fr.add(ch)
          }
        }
        group.add(fr)
        // slide
        const sl = new THREE.Group()
        sl.position.set(x + 2.6, y, z)
        const tower = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.1, 1.2), blue)
        tower.position.y = 1.6
        sl.add(tower)
        for (const sx of [-0.55, 0.55])
          for (const sz of [-0.55, 0.55]) {
            const p = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.6, 6), yellow)
            p.position.set(sx, 0.8, sz)
            sl.add(p)
          }
        const ramp = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.06, 3.0), red)
        ramp.position.set(0, 0.85, 2.0)
        ramp.rotation.x = 0.5
        sl.add(ramp)
        const roof = new THREE.Mesh(new THREE.ConeGeometry(1.1, 0.7, 4), red)
        roof.position.y = 2.6
        roof.rotation.y = Math.PI / 4
        sl.add(roof)
        group.add(sl)
      }
    }
    // gazebo (çardak)
    if (area > 2500) {
      const s = spot(5)
      if (s) {
        const [x, z] = s
        circles.push([x, z, 5])
        const y = hf.at(x, z)
        for (let i = 0; i < 6; i++) {
          const t = (i / 6) * 6.283
          const col = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 2.6, 8), wood)
          col.position.set(x + Math.cos(t) * 2.6, y + 1.3, z + Math.sin(t) * 2.6)
          group.add(col)
        }
        const floor = new THREE.Mesh(new THREE.CylinderGeometry(3, 3, 0.2, 6), stoneMat)
        floor.position.set(x, y + 0.1, z)
        const rf = new THREE.Mesh(new THREE.ConeGeometry(3.6, 1.6, 6), roofMat)
        rf.position.set(x, y + 3.4, z)
        group.add(floor, rf)
      }
    }
    // pond with a fountain in the big parks
    if (area > 6000) {
      const s = spot(14)
      if (s) {
        const [x, z] = s
        circles.push([x, z, 11])
        const y = hf.at(x, z)
        const edge = new THREE.Mesh(new THREE.CylinderGeometry(9, 9.3, 0.5, 28), stoneMat)
        edge.position.set(x, y + 0.2, z)
        const w = new THREE.Mesh(new THREE.CylinderGeometry(8.4, 8.4, 0.05, 28), water)
        w.position.set(x, y + 0.46, z)
        const jet = new THREE.Mesh(new THREE.ConeGeometry(0.4, 4, 10), new THREE.MeshStandardMaterial({ color: '#cfeaff', transparent: true, opacity: 0.45 }))
        jet.position.set(x, y + 2.4, z)
        group.add(edge, w, jet)
      }
    }
    // entrance sign
    if (a.n || area > 3000) {
      const k = 0
      const x = cx + (a.p[k * 2] - cx) * 0.97,
        z = cz + (a.p[k * 2 + 1] - cz) * 0.97
      if (ok(x, z, 2)) {
        const g = new THREE.Group()
        g.position.set(x, hf.at(x, z), z)
        g.rotation.y = Math.atan2(cx - x, cz - z)
        const blk = new THREE.Mesh(new THREE.BoxGeometry(4.4, 1.2, 0.6), stoneMat)
        blk.position.y = 0.6
        const sign = new THREE.Mesh(new THREE.PlaneGeometry(4.0, 0.85), signMaterial(a.n ?? 'Park', 'park'))
        sign.position.set(0, 0.62, 0.31)
        g.add(blk, sign)
        group.add(g)
      }
    }
    ;(group.userData.lamps ??= []).push(...lampHeads)
  }

  return {
    group,
    blocked(x: number, z: number) {
      for (const c of circles) if ((x - c[0]) ** 2 + (z - c[1]) ** 2 < c[2] * c[2]) return true
      for (const s of segs) {
        const dx = s[2] - s[0],
          dz = s[3] - s[1]
        const l2 = dx * dx + dz * dz || 1
        const t = Math.max(0, Math.min(1, ((x - s[0]) * dx + (z - s[1]) * dz) / l2))
        if (Math.hypot(x - (s[0] + dx * t), z - (s[1] + dz * t)) < s[4]) return true
      }
      return false
    },
    update(night: number) {
      lampMat.emissiveIntensity = 0.1 + night * 2.2
    },
  }
}
