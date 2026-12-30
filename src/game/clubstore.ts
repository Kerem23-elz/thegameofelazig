import * as THREE from 'three'
import { Collector, plain } from './landmarkmodels'
import { bodyPart, prepareBody } from './body'
import { KIT_CODE, crest, kitMaterial, kitPoster } from './kit'
import { bodyMaterial } from '../graphics/bodyMaterials'
import { FAN_ITEMS } from './shopdata'
import type { Heightfield } from './data'
import type { Shop } from './shops'
import { makeCanvas, rest } from './util'

/** a place for a store: the middle of the wall it leans on, the way it faces, its width and height */
export interface StoreSpot {
  n: string
  x: number
  z: number
  nx: number
  nz: number
  w: number
  h: number
  /** floor height when the shop stands on a raised base; steps lead down to the ground */
  y?: number
}

let signM: THREE.Material | null = null
function signBoard() {
  if (signM) return signM
  const [cv, g] = makeCanvas(1536, 128)
  g.fillStyle = '#5f1023'
  g.fillRect(0, 0, 1536, 128)
  g.fillStyle = '#ffffff'
  g.fillRect(0, 120, 1536, 8)
  g.font = '800 84px Arial'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillText('ELAZIĞSPOR STORE', 790, 62)
  crest(g, 290, 60, 1.6, '#ffffff')
  crest(g, 1290, 60, 1.6, '#ffffff')
  const map = new THREE.CanvasTexture(cv)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 8
  return (signM = new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: '#ffffff', emissiveIntensity: 0.4, roughness: 0.55 }))
}

/** glazed club shop: claret portal, lit sign, mannequins in both shirts, shirts on the back wall */
function storefront(W: number, H: number): THREE.Group {
  const D = 1.7
  const c = new Collector()
  const claret = plain('#64122a', 0.45),
    pale = plain('#e9e5df', 0.8),
    dark = plain('#1d2023', 0.45, 0.5),
    wood = plain('#a88560', 0.65),
    glass = new THREE.MeshStandardMaterial({ color: '#cfe0e6', transparent: true, opacity: 0.16, roughness: 0.06, metalness: 0.4, depthWrite: false }),
    lamp = new THREE.MeshBasicMaterial({ color: '#fff0d2' })
  const top = H - 1.05
  c.box(W, 0.14, D + 0.5, 0, 0, D / 2 + 0.1, plain('#8f8c86', 0.85), plain('#8f8c86', 0.85))
  c.box(W - 0.4, top, 0.08, 0, 0.1, 0.06, pale, pale)
  c.box(W - 0.4, 0.05, D - 0.3, 0, 0.14, D / 2, wood, wood)
  c.box(W, 1.05, D + 0.15, 0, top, D / 2, claret, claret)
  c.add(new THREE.PlaneGeometry(Math.min(W - 0.5, 11.4), 0.95), signBoard(), c.place(0, top + 0.52, D + 0.1))
  c.box(W - 0.8, 0.04, 0.3, 0, top - 0.05, D * 0.6, lamp, lamp)
  for (const s of [-1, 1]) c.box(0.45, H, D + 0.25, s * (W / 2 - 0.22), 0, D / 2, claret, claret)
  // glass panes either side of the open door
  const side = W / 2 - 0.45 - 1.1
  for (const s of [-1, 1]) {
    c.box(side, top - 0.14, 0.03, s * (1.1 + side / 2), 0.14, D - 0.05, glass, glass)
    const n = Math.max(1, Math.round(side / 2.4))
    for (let i = 0; i <= n; i++) c.box(0.07, top - 0.1, 0.1, s * (1.1 + (i * side) / n), 0.1, D - 0.05, dark, dark)
    c.box(side, 0.1, 0.1, s * (1.1 + side / 2), 0.14, D - 0.05, dark, dark)
    // shirts on the wall
    const m = Math.max(1, Math.floor(side / 1.35))
    for (let i = 0; i < m; i++) c.add(new THREE.PlaneGeometry(1.05, 1.26), kitPoster(i, i % 4 > 1), c.place(s * (1.5 + ((i + 0.5) * (side - 0.4)) / m), 1.95, 0.13))
  }
  // the way in: lit hall behind an open leaf
  c.box(2.1, top - 0.2, 0.05, 0, 0.14, 0.12, plain('#c9b79a', 0.8), dark)
  c.box(0.9, 1.05, 0.5, 0, 0.14, 0.45, claret, wood)
  c.box(1.6, 0.03, 0.9, 0, 0.17, D + 0.1, plain('#3a1a20', 0.9), dark)
  const g = new THREE.Group()
  c.build(g)
  // mannequins
  const per = Math.max(1, Math.floor(side / 1.5))
  const N = per * 2
  const torso = bodyPart('torso', true),
    arm = bodyPart('sleeve', true)
  const body = new THREE.InstancedMesh(torso, bodyMaterial('knit', kitMaterial(torso, 'body')), N)
  const arms = new THREE.InstancedMesh(arm, bodyMaterial('knit', kitMaterial(torso, 'sleeve', arm)), N * 2)
  const white = new THREE.MeshStandardMaterial({ color: '#dcdad5', roughness: 0.35, vertexColors: true })
  const parts = (['head', 'pelvis'] as const).map((n) => new THREE.InstancedMesh(bodyPart(n, true), white, N))
  const limb = (['bareArm', 'thigh'] as const).map((n) => new THREE.InstancedMesh(bodyPart(n, true), white, N * 2))
  const M = new THREE.Matrix4(),
    L = new THREE.Matrix4(),
    col = new THREE.Color()
  for (let i = 0; i < N; i++) {
    const s = i < per ? -1 : 1,
      k = i % 2
    M.makeRotationY(s * -0.22).setPosition(s * (1.75 + (((i % per) + 0.5) * (side - 0.7)) / per), 0.02, 1.0)
    body.setMatrixAt(i, M)
    body.setColorAt(i, col.set(KIT_CODE[k]))
    for (const p of parts) p.setMatrixAt(i, M)
    for (const a of [-1, 1]) {
      const j = i * 2 + (a > 0 ? 1 : 0)
      L.makeRotationZ(a * 0.12).setPosition(a * 0.192, 1.375, 0).premultiply(M)
      arms.setMatrixAt(j, L)
      arms.setColorAt(j, col.set(a > 0 ? KIT_CODE[k] : k ? '#ff00ff' : '#0000ff'))
      limb[0].setMatrixAt(j, L)
      L.makeTranslation(a * 0.1, 0.93, 0).premultiply(M)
      limb[1].setMatrixAt(j, L)
    }
  }
  g.add(body, arms, ...parts, ...limb)
  return g
}

/** the club's shops: under the stadium's south stand facing Stadyum Meydanı, and at the two malls */
export async function buildClubStores(spots: StoreSpot[], hf: Heightfield): Promise<{ group: THREE.Group; shops: Shop[] }> {
  const group = new THREE.Group()
  group.name = 'clubstores'
  const shops: Shop[] = []
  // the bodies of the mannequins are carved here for the first time
  await prepareBody(['torso', 'sleeve', 'head', 'pelvis', 'bareArm', 'thigh'], true)
  for (let i = 0; i < spots.length; i++) {
    const s = spots[i]
    await rest()
    const g = storefront(s.w, s.h)
    const ground = hf.at(s.x + s.nx * 3, s.z + s.nz * 3)
    const y = s.y ?? ground + 0.02
    g.position.set(s.x, y, s.z)
    if (y - ground > 0.12) {
      const c = new Collector(),
        stone = plain('#a5a097', 0.82),
        drop = y - ground,
        n = Math.max(2, Math.round(drop / 0.16))
      for (let k = 0; k < n; k++) c.box(9, 0.9, 0.36, 0, -0.9 - (k * drop) / n + 0.06, 2.4 + k * 0.34, stone, stone)
      c.box(9, 0.9, 5, 0, -drop - 0.86, 2.4 + n * 0.34 + 2.3, stone, stone)
      const q = new THREE.Group()
      c.build(q)
      g.add(q)
    }
    g.rotation.y = Math.atan2(s.nx, s.nz)
    group.add(g)
    const x = s.x + s.nx * 3.1,
      z = s.z + s.nz * 3.1,
      id = 220000 + i
    shops.push({ id, n: s.n, kind: 'fan', x, z, fuel: false, items: FAN_ITEMS, npc: { x, z, yaw: 0, name: 'Gakgoş Murat', role: 'Mağaza görevlisi', shopId: id, shirt: '#6d1429', coat: false, female: false, scarf: false, skin: 1, hair: 1 } })
  }
  return { group, shops }
}
