import { rest as pause } from './util'
import * as THREE from 'three'
import { mulberry, type Heightfield } from './data'
import type { BuildingIndex, RoadIndex } from './roadnet'
import type { Plaza } from './plazas'
import type { NpcDef, Shop } from './shops'
import { Collector, plain } from './landmarkmodels'
import { FIRST, LAST, REGIONAL, type Item } from './shopdata'
import { makeCanvas } from './util'

type Goods = 'orcik' | 'kofte' | 'tatli' | 'ekmek' | 'kahve' | 'dolma' | 'dondurma'
interface Stall {
  k: Goods
  n: string
  role: string
  col: [string, string]
  items: string[]
  greet: string[]
}

const STALLS: Stall[] = [
  { k: 'orcik', n: 'Harput Orcik & Pestil', role: 'Orcikçi', col: ['#7a1730', '#f3ead8'], items: ['orcik', 'pestil', 'leblebi', 'uzumsuyu'], greet: ['Orcik taze gakgoş, cevizi bol!', 'Dut pestilimiz ev yapımı, bir tadına bak.'] },
  { k: 'kofte', n: 'Harput Köftesi', role: 'Köfteci', col: ['#b3261e', '#f7f1e4'], items: ['harputkofte', 'iclikofte', 'ciger', 'ayran'], greet: ['Köfte közde, ekmek arası yapayım mı?', 'Harput köftesi yemeden Elazığ’dan gidilmez!'] },
  { k: 'tatli', n: 'Gakgoş Tatlıcısı', role: 'Tatlıcı', col: ['#d99a2b', '#fff6df'], items: ['dilimdolma', 'tasekmegi', 'dolanger', 'sutlu'], greet: ['Dolanger sıcak, şerbeti yeni döküldü!', 'Tatlı yiyelim tatlı konuşalım gakgoş.'] },
  { k: 'ekmek', n: 'Peynirli Ekmek & Gömme', role: 'Fırıncı', col: ['#2f6b4f', '#f3ead8'], items: ['peynirliekmek', 'gomme', 'patila', 'ayran'], greet: ['Peynirli ekmek fırından yeni çıktı!', 'Gömme ister misin, tereyağlı?'] },
  { k: 'kahve', n: 'Çedene Kahvesi', role: 'Kahveci', col: ['#4a2f1e', '#e9d9b8'], items: ['cedene', 'cay', 'uzumsuyu', 'leblebi'], greet: ['Çedene kahvesi közde pişiyor, buyur otur.', 'Bir çay, bir muhabbet?'] },
  { k: 'dolma', n: 'Ana Eli Yöresel Mutfak', role: 'Aşçı', col: ['#245f8f', '#f6f3ea'], items: ['kofikdolma', 'sirin', 'lobik', 'kellecos'], greet: ['Kofik dolması yaptım, anan eli değmiş gibi!', 'Sırın sıcak, buyur evladım.'] },
]

/** glass-topped barrows with umbrellas: regional food sellers on every square */
export async function buildVendors(plazas: Plaza[], hf: Heightfield, roads: RoadIndex, bIndex: BuildingIndex) {
  const group = new THREE.Group()
  group.name = 'st:vendors'
  const shops: Shop[] = []
  const npcs: NpcDef[] = []
  const solids: { x: number; z: number; r: number }[] = []
  const glass = new THREE.MeshStandardMaterial({ color: '#cfe4ee', transparent: true, opacity: 0.22, roughness: 0.05, metalness: 0.4, depthWrite: false })
  const bulb = new THREE.MeshBasicMaterial({ color: '#ffe2a6', toneMapped: false })
  const wood = plain('#8a5c36', 0.75),
    steel = plain('#b9bec2', 0.3, 0.8),
    dark = plain('#24272a', 0.7)
  const sign = (s: Stall) => {
    const [cv, g] = makeCanvas(512, 112)
    g.fillStyle = s.col[0]
    g.fillRect(0, 0, 512, 112)
    g.strokeStyle = s.col[1]
    g.lineWidth = 5
    g.strokeRect(9, 9, 494, 94)
    g.fillStyle = s.col[1]
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    let f = 54
    do g.font = `700 ${f--}px Georgia, serif`
    while (g.measureText(s.n).width > 460)
    g.fillText(s.n, 256, 59)
    const t = new THREE.CanvasTexture(cv)
    t.colorSpace = THREE.SRGBColorSpace
    t.anisotropy = 4
    return new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: '#ffffff', emissiveIntensity: 0.18, roughness: 0.7 })
  }
  const signs = STALLS.map(sign)

  const goods = (c: Collector, k: Goods, rnd: () => number) => {
    const y = 0.98
    if (k === 'orcik') {
      // strings of walnut in grape must hang from a rail, pestil sheets lie on the counter
      c.box(1.7, 0.03, 0.03, 0, 1.78, 0.1, steel, steel)
      for (let i = 0; i < 17; i++) for (let j = 0; j < 6; j++) c.add(new THREE.SphereGeometry(0.026, 7, 5).scale(1, 1.35, 1), plain(['#5a2415', '#6e2f1a', '#472012'][(i + j) % 3], 0.35), c.place(-0.8 + i * 0.1, 1.72 - j * 0.062, 0.1))
      for (let i = 0; i < 4; i++) c.box(0.3, 0.02 + i * 0.012, 0.24, -0.6 + i * 0.4, y, 0.12, plain(['#7a3d1c', '#9a5a24', '#5b2a18', '#b0702e'][i], 0.45), plain(['#7a3d1c', '#9a5a24', '#5b2a18', '#b0702e'][i], 0.45), rnd() * 0.3)
    } else if (k === 'kofte') {
      c.box(1.0, 0.16, 0.5, -0.3, y, 0, dark, plain('#d1461c', 0.9))
      for (let i = 0; i < 12; i++) c.add(new THREE.SphereGeometry(0.05, 9, 7).scale(1.25, 0.55, 0.8), plain(i % 3 ? '#5e2f1a' : '#7a4022', 0.55), c.place(-0.72 + (i % 6) * 0.17, y + 0.2, -0.12 + Math.floor(i / 6) * 0.24, rnd()))
      for (let i = 0; i < 5; i++) c.add(new THREE.SphereGeometry(0.1, 10, 8).scale(1.5, 0.6, 0.8), plain('#c98f48', 0.8), c.place(0.45 + (i % 2) * 0.24, y + 0.07 + Math.floor(i / 2) * 0.09, -0.05, 0.3))
      for (let i = 0; i < 4; i++) c.sphere(0.055, 0.42 + i * 0.12, y + 0.05, 0.28, plain(i % 2 ? '#c3281c' : '#4f8a2e', 0.4))
    } else if (k === 'tatli') {
      for (let r = 0; r < 2; r++) {
        const x = -0.45 + r * 0.9
        c.cyl(0.36, 0.34, 0.05, x, y, 0.02, plain('#b87333', 0.3, 0.8), 24)
        for (let i = 0; i < 14; i++) {
          const a = i * 2.4,
            q = 0.075 * Math.sqrt(i)
          c.box(0.09, 0.05, 0.09, x + Math.cos(a) * q, y + 0.05, 0.02 + Math.sin(a) * q, plain(r ? '#c98a2f' : '#a65a1e', 0.25), plain(i % 2 ? '#7c9a3a' : '#d9a44a', 0.3), a)
        }
      }
    } else if (k === 'ekmek') {
      for (let i = 0; i < 10; i++) c.add(new THREE.CylinderGeometry(0.2, 0.2, 0.035, 18), plain(i % 2 ? '#d5a052' : '#c58a3c', 0.8), c.place(-0.6 + (i % 4) * 0.4, y + 0.03 + Math.floor(i / 4) * 0.045, 0.02, 0, (rnd() - 0.5) * 0.12))
      for (let i = 0; i < 4; i++) c.cyl(0.15, 0.15, 0.006, -0.6 + i * 0.4, y + 0.14, 0.02, plain('#f3e6c0', 0.6), 16)
    } else if (k === 'kahve') {
      c.box(0.9, 0.12, 0.4, -0.3, y, 0, plain('#b87333', 0.3, 0.85), plain('#c9b28a', 0.95))
      for (let i = 0; i < 3; i++) {
        c.cyl(0.05, 0.07, 0.11, -0.6 + i * 0.28, y + 0.12, 0, plain('#b87333', 0.25, 0.9), 14)
        c.box(0.2, 0.015, 0.02, -0.46 + i * 0.28, y + 0.2, 0, wood, wood, 0.4)
      }
      c.cyl(0.13, 0.17, 0.32, 0.5, y, 0, steel, 16) // çaydanlık
      c.cyl(0.09, 0.12, 0.18, 0.5, y + 0.32, 0, steel, 16)
      for (let i = 0; i < 6; i++) c.cyl(0.028, 0.02, 0.08, 0.2 + (i % 3) * 0.08, y, 0.22 + Math.floor(i / 3) * 0.09, plain('#a8381a', 0.1), 8)
    } else {
      for (let r = 0; r < 3; r++) {
        c.cyl(0.25, 0.2, 0.17, -0.58 + r * 0.58, y, 0.02, plain('#b87333', 0.3, 0.85), 20)
        c.cyl(0.235, 0.235, 0.01, -0.58 + r * 0.58, y + 0.16, 0.02, plain(['#9a3b1a', '#d9c79a', '#7c3f1c'][r], 0.5), 20)
        for (let i = 0; i < 7; i++) c.add(new THREE.SphereGeometry(0.05, 8, 6).scale(1.3, 0.8, 0.9), plain(['#7a1f1a', '#e4d3a8', '#54331a'][r], 0.5), c.place(-0.58 + r * 0.58 + Math.cos(i * 0.9) * 0.14, y + 0.18, 0.02 + Math.sin(i * 0.9) * 0.14, i))
      }
    }
  }

  let id = 230000
  for (let pi = 0; pi < plazas.length; pi++) {
    const p = plazas[pi]
    const rnd = mulberry(700 + pi)
    let made = 0
    for (let k = 0; k < 40 && made < STALLS.length; k++) {
      await pause()
      const a = k * 1.09 + pi
      const r = p.r * 0.68
      const x = p.x + Math.cos(a) * r,
        z = p.z + Math.sin(a) * r
      const near = roads.nearest(x, z, 14)
      if ((near && near.d < near.hw + 2.5) || bIndex.insideAny(x, z) || bIndex.resolve(x, z, 2)) continue
      if (solids.some((s) => Math.hypot(s.x - x, s.z - z) < 6)) continue
      const si = made
      const s = STALLS[si]
      // the counter looks at the middle of the square
      const yaw = Math.atan2(p.x - x, p.z - z)
      const c = new Collector()
      const paint = plain(s.col[0], 0.5),
        pale = plain(s.col[1], 0.6)
      c.box(1.9, 0.62, 0.86, 0, 0.3, 0, paint, wood)
      c.box(2.02, 0.05, 0.98, 0, 0.92, 0, wood, wood)
      for (const dx of [-0.62, 0, 0.62]) c.box(0.5, 0.42, 0.02, dx, 0.4, 0.44, pale, pale)
      for (const sx of [-1, 1]) {
        c.add(new THREE.TorusGeometry(0.3, 0.028, 8, 24), dark, c.place(sx * 0.99, 0.31, 0, Math.PI / 2))
        for (let i = 0; i < 4; i++) c.add(new THREE.BoxGeometry(0.02, 0.58, 0.02), steel, c.place(sx * 0.99, 0.31, 0, 0, (i * Math.PI) / 4))
        for (const sz of [-1, 1]) c.box(0.035, 1.12, 0.035, sx * 0.94, 0.95, sz * 0.42, steel, steel)
      }
      c.add(new THREE.PlaneGeometry(1.9, 0.42), glass, c.place(0, 1.2, 0.45))
      c.add(new THREE.PlaneGeometry(1.95, 0.42), signs[si], c.place(0, 1.98, 0.47))
      c.add(new THREE.PlaneGeometry(1.95, 0.42), signs[si], c.place(0, 1.98, -0.47, Math.PI))
      c.box(1.95, 0.04, 0.96, 0, 2.17, 0, wood, wood)
      for (const dx of [-0.6, 0, 0.6]) c.sphere(0.05, dx, 1.74, 0.36, bulb)
      goods(c, s.k, rnd)
      // striped umbrella
      c.cyl(0.03, 0.03, 0.9, 0, 2.15, 0, steel, 8)
      for (let i = 0; i < 12; i++) {
        const g = new THREE.ConeGeometry(1.75, 0.55, 3, 1, true, (i * Math.PI) / 6, Math.PI / 6)
        c.add(g, i % 2 ? umb(s.col[1]) : umb(s.col[0]), c.place(0, 3.05, 0))
      }
      c.box(0.5, 0.42, 0.36, 1.35, 0, -0.3, wood, plain('#d9c79a', 0.9))
      const g = new THREE.Group()
      c.build(g)
      const y = hf.at(x, z) + 0.12
      g.position.set(x, y, z)
      g.rotation.y = yaw
      group.add(g)
      const fx = Math.sin(yaw),
        fz = Math.cos(yaw)
      const npc: NpcDef = { x: x - fx * 0.95, z: z - fz * 0.95, yaw, name: FIRST[Math.floor(rnd() * 8)] + ' ' + LAST[Math.floor(rnd() * LAST.length)], role: s.role, shopId: id, shirt: s.col[0], coat: false, female: s.k === 'dolma', scarf: s.k === 'dolma', skin: Math.floor(rnd() * 5), hair: Math.floor(rnd() * 5) }
      npcs.push(npc)
      shops.push({ id: id++, n: s.n, kind: 'vendor', x: x + fx * 1.5, z: z + fz * 1.5, fuel: false, npc, items: s.items.map((q) => REGIONAL[q]).filter(Boolean) as Item[], greet: s.greet })
      solids.push({ x, z, r: 1.0 })
      made++
    }
  }
  return { group, shops, npcs, solids }
}

const umbC = new Map<string, THREE.MeshStandardMaterial>()
function umb(hex: string) {
  let m = umbC.get(hex)
  if (!m) umbC.set(hex, (m = new THREE.MeshStandardMaterial({ color: hex, roughness: 0.9, side: THREE.DoubleSide })))
  return m
}
