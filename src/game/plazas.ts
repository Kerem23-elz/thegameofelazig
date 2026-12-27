import * as THREE from 'three'
import { mulberry, type Heightfield, type WorldData } from './data'
import type { BuildingIndex, RoadIndex } from './roadnet'
import { makeCanvas } from './util'
import { signMaterial } from './signage'
import { shared } from './shared'
import { cardFoliage } from './props'

export interface Plaza {
  name: string
  x: number
  z: number
  r: number
}

export interface PlazasResult {
  group: THREE.Group
  plazas: Plaza[]
  update(night: number): void
}

function stoneTexture(): THREE.CanvasTexture {
  const S = 256
  const [cv, ctx] = makeCanvas(S, S)
  const rnd = mulberry(77)
  ctx.fillStyle = '#cdc6b6'
  ctx.fillRect(0, 0, S, S)
  const n = 4
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const v = 188 + rnd() * 36
      ctx.fillStyle = `rgb(${v},${v - 4},${v - 16})`
      ctx.fillRect((i * S) / n + 2, (j * S) / n + 2, S / n - 4, S / n - 4)
    }
  ctx.strokeStyle = 'rgba(70,64,52,0.55)'
  ctx.lineWidth = 3
  for (let i = 0; i <= n; i++) {
    ctx.beginPath()
    ctx.moveTo((i * S) / n, 0)
    ctx.lineTo((i * S) / n, S)
    ctx.moveTo(0, (i * S) / n)
    ctx.lineTo(S, (i * S) / n)
    ctx.stroke()
  }
  const t = new THREE.CanvasTexture(cv)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return t
}

function polar(hf: Heightfield, cx: number, cz: number, r0: number, r1: number, lift: number, mat: THREE.Material, segs = 40, rings = 5): THREE.Mesh {
  const pos: number[] = [],
    uv: number[] = [],
    idx: number[] = []
  for (let r = 0; r <= rings; r++) {
    const rad = r0 + ((r1 - r0) * r) / rings
    for (let s = 0; s <= segs; s++) {
      const a = (s / segs) * Math.PI * 2
      const x = cx + Math.cos(a) * rad,
        z = cz + Math.sin(a) * rad
      pos.push(x, hf.at(x, z) + lift, z)
      uv.push(x / 4, z / 4)
    }
  }
  for (let r = 0; r < rings; r++)
    for (let s = 0; s < segs; s++) {
      const a = r * (segs + 1) + s,
        b = a + segs + 1
      idx.push(a, a + 1, b, a + 1, b + 1, b)
    }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(idx)
  g.computeVertexNormals()
  // computeVertexNormals may flip depending on winding; force up
  const nor = g.getAttribute('normal') as THREE.BufferAttribute
  for (let i = 0; i < nor.count; i++) nor.setXYZ(i, 0, 1, 0)
  const m = new THREE.Mesh(g, mat)
  m.receiveShadow = true
  return m
}

export function buildPlazas(data: WorldData, hf: Heightfield, roads: RoadIndex, bIndex: BuildingIndex): PlazasResult {
  const group = new THREE.Group()
  const plazas: Plaza[] = []
  const stone = stoneTexture()
  const floorMat = new THREE.MeshStandardMaterial({ map: stone, roughness: 0.85, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 })
  const inlayMat = new THREE.MeshStandardMaterial({ color: '#8c4a3a', roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })
  const marble = new THREE.MeshStandardMaterial({ color: '#ece8de', roughness: 0.4, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })
  const stoneMat = new THREE.MeshStandardMaterial({ color: '#bdb6a6', roughness: 0.75 })
  const bronze = new THREE.MeshStandardMaterial({ color: '#5a4a32', roughness: 0.45, metalness: 0.7 })
  const wood = new THREE.MeshStandardMaterial({ color: '#7b5430', roughness: 0.8 })
  const metal = new THREE.MeshStandardMaterial({ color: '#2d3237', roughness: 0.5, metalness: 0.6 })
  const water = new THREE.MeshStandardMaterial({ color: '#3b86ad', roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.85 })
  const leaf = new THREE.MeshStandardMaterial({ color: '#4f8a3a', roughness: 0.9, flatShading: true })
  const trunk = new THREE.MeshStandardMaterial({ color: '#5a4332', roughness: 0.95 })
  const lampMat = new THREE.MeshStandardMaterial({ color: '#fff3d4', emissive: new THREE.Color('#ffd9a0'), emissiveIntensity: 0.1 })
  void shared

  const benchGeo = new THREE.BoxGeometry(1.8, 0.1, 0.5)
  const backGeo = new THREE.BoxGeometry(1.8, 0.5, 0.08)
  const legGeo = new THREE.BoxGeometry(0.08, 0.45, 0.45)

  for (const a of data.areas) {
    if (a.t !== 'plaza') continue
    let sx = 0,
      sz = 0
    const n = a.p.length / 2
    for (let i = 0; i < n; i++) {
      sx += a.p[i * 2]
      sz += a.p[i * 2 + 1]
    }
    const cx = sx / n,
      cz = sz / n
    const R = Math.hypot(a.p[0] - cx, a.p[1] - cz)
    plazas.push({ name: a.n ?? 'Meydan', x: cx, z: cz, r: R })
    const rnd = mulberry(Math.floor(cx * 3 + cz))
    const y0 = hf.at(cx, cz)
    const ok = (x: number, z: number, pad = 1.2) => {
      if (bIndex.findAt(x, z) >= 0) return false
      const r = roads.nearest(x, z, 12)
      return !(r && r.d < r.hw + pad)
    }

    group.add(polar(hf, cx, cz, 0, R, 0.1, floorMat))
    group.add(polar(hf, cx, cz, R * 0.62, R * 0.67, 0.13, inlayMat, 40, 1))
    group.add(polar(hf, cx, cz, R * 0.92, R * 0.97, 0.13, inlayMat, 40, 1))
    group.add(polar(hf, cx, cz, 0, R * 0.2, 0.14, marble, 32, 2))

    // centre piece: fountain or monument depending on the square
    const isFountain = /Hürriyet|Kültür|Elysium/.test(a.n ?? '')
    const centre = new THREE.Group()
    centre.position.set(cx, y0 + 0.1, cz)
    if (isFountain) {
      const pool = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.17, R * 0.17, 0.7, 28), stoneMat)
      pool.position.y = 0.35
      centre.add(pool)
      const wat = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.15, R * 0.15, 0.05, 28), water)
      wat.position.y = 0.66
      centre.add(wat)
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.6, 2.6, 12), stoneMat)
      col.position.y = 1.5
      centre.add(col)
      const bowl = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 0.5, 0.5, 16), stoneMat)
      bowl.position.y = 2.7
      centre.add(bowl)
      const jet = new THREE.Mesh(new THREE.ConeGeometry(0.35, 2.4, 10), new THREE.MeshStandardMaterial({ color: '#cfeaff', transparent: true, opacity: 0.45, roughness: 0.1 }))
      jet.position.y = 4.2
      centre.add(jet)
    } else {
      for (let i = 0; i < 3; i++) {
        const w = 5.4 - i * 1.4
        const step = new THREE.Mesh(new THREE.BoxGeometry(w, 0.5, w), stoneMat)
        step.position.y = 0.25 + i * 0.5
        centre.add(step)
      }
      const ped = new THREE.Mesh(new THREE.BoxGeometry(1.8, 3.2, 1.8), stoneMat)
      ped.position.y = 1.5 + 1.6
      centre.add(ped)
      // bronze figure: long coat, arm out
      const coat = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.52, 1.5, 10), bronze)
      coat.position.y = 4.1 + 0.85
      centre.add(coat)
      const chest = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.55, 10), bronze)
      chest.position.y = 4.1 + 1.85
      centre.add(chest)
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 10), bronze)
      head.position.y = 4.1 + 2.3
      centre.add(head)
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.9), bronze)
      arm.position.set(0.4, 4.1 + 1.95, 0.4)
      arm.rotation.y = 0.5
      centre.add(arm)
    }
    if (!/Cumhuriyet/.test(a.n ?? '')) group.add(centre)

    // ring of benches facing the middle, lamps between them
    const nb = Math.max(8, Math.round(R * 0.4))
    for (let i = 0; i < nb; i++) {
      const ang = (i / nb) * Math.PI * 2 + 0.2
      const rr = R * 0.8
      const x = cx + Math.cos(ang) * rr,
        z = cz + Math.sin(ang) * rr
      if (!ok(x, z)) continue
      const g = new THREE.Group()
      g.position.set(x, hf.at(x, z) + 0.12, z)
      g.rotation.y = -ang - Math.PI / 2
      const seat = new THREE.Mesh(benchGeo, wood)
      seat.position.y = 0.45
      const back = new THREE.Mesh(backGeo, wood)
      back.position.set(0, 0.75, -0.22)
      back.rotation.x = -0.15
      const l1 = new THREE.Mesh(legGeo, metal)
      l1.position.set(-0.8, 0.22, 0)
      const l2 = l1.clone()
      l2.position.x = 0.8
      g.add(seat, back, l1, l2)
      g.traverse((o) => (o.castShadow = true))
      group.add(g)
    }
    const nl = Math.max(6, Math.round(R * 0.25))
    const lampHeads: THREE.Mesh[] = []
    for (let i = 0; i < nl; i++) {
      const ang = (i / nl) * Math.PI * 2 + 0.2 + Math.PI / nl
      const rr = R * 0.88
      const x = cx + Math.cos(ang) * rr,
        z = cz + Math.sin(ang) * rr
      if (!ok(x, z)) continue
      const y = hf.at(x, z) + 0.12
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 4.2, 8), metal)
      pole.position.set(x, y + 2.1, z)
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8), lampMat)
      head.position.set(x, y + 4.3, z)
      group.add(pole, head)
      lampHeads.push(head)
    }
    // trees in stone planters
    const nt = Math.max(5, Math.round(R * 0.2))
    for (let i = 0; i < nt; i++) {
      const ang = (i / nt) * Math.PI * 2 + 0.5 + rnd() * 0.2
      const rr = R * (0.45 + rnd() * 0.1)
      const x = cx + Math.cos(ang) * rr,
        z = cz + Math.sin(ang) * rr
      if (!ok(x, z, 2)) continue
      const y = hf.at(x, z) + 0.12
      const planter = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.2, 0.5, 12), stoneMat)
      planter.position.set(x, y + 0.25, z)
      const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.18, 2.4, 6), trunk)
      tr.position.set(x, y + 1.6, z)
      const { geo, mat } = cardFoliage('round', ['#4f8a3a', '#5d8a3c', '#6b9444'][i % 3])
      const crown = new THREE.Mesh(geo, mat)
      const cs = 1.1 + rnd() * 0.25
      crown.position.set(x, y + 3.9, z)
      crown.scale.set(cs * 1.5, cs * 1.35, cs * 1.5)
      crown.rotation.y = rnd() * 6.28
      crown.castShadow = true
      group.add(planter, tr, crown)
    }
    // name stone at the edge nearest the city centre
    const ang0 = Math.atan2(-cz, -cx)
    for (let k = 0; k < 12; k++) {
      const ang = ang0 + (k % 2 ? 1 : -1) * Math.floor((k + 1) / 2) * 0.3
      const x = cx + Math.cos(ang) * R * 0.97,
        z = cz + Math.sin(ang) * R * 0.97
      if (!ok(x, z, 2)) continue
      const g = new THREE.Group()
      g.position.set(x, hf.at(x, z) + 0.12, z)
      g.rotation.y = -ang - Math.PI / 2
      const blk = new THREE.Mesh(new THREE.BoxGeometry(5, 1.1, 0.7), stoneMat)
      blk.position.y = 0.55
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 0.8), signMaterial(a.n ?? 'Meydan', 'gov'))
      sign.position.set(0, 0.6, 0.36)
      g.add(blk, sign)
      group.add(g)
      break
    }
    ;(group as THREE.Group & { _lamps?: THREE.Mesh[] })._lamps = [...((group as THREE.Group & { _lamps?: THREE.Mesh[] })._lamps ?? []), ...lampHeads]
  }

  const lamps = (group as THREE.Group & { _lamps?: THREE.Mesh[] })._lamps ?? []
  return {
    group,
    plazas,
    update(night: number) {
      lampMat.emissiveIntensity = 0.1 + night * 2.2
      void lamps
    },
  }
}
