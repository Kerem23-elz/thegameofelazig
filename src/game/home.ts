import { Glow, Lamp } from '../graphics/lightPool'
import * as THREE from 'three'
import { KIN } from './apartments'
import type { NpcDef } from './shops'
import { Collector, plain, type LMTarget } from './landmarkmodels'

/** The interior lives far outside the city so it never overlaps real geometry. */
export const HOME = { x: 7000, z: 7000, hw: 3.4, hd: 2.8, h: 2.8 }

export interface HomeInfo {
  interior: THREE.Group
  light: Lamp
  doorX: number // outside door (world)
  doorZ: number
  exitX: number // where the hero stands after leaving
  exitZ: number
  exitYaw: number
  inX: number // where the hero appears indoors
  inZ: number
  bedX: number
  bedZ: number
  leaveX: number // indoor door spot
  leaveZ: number
}

const mkMat = (hex: string, rough = 0.85) => plain(hex, rough)

function buildInterior(): { g: THREE.Group; light: Lamp } {
  const g = new THREE.Group()
  const c = new Collector()
  const { hw, hd, h } = HOME
  const wall = mkMat('#e7dfd0', 0.95)
  const floor = mkMat('#9a7a55', 0.7)
  const ceil = mkMat('#f2efe8', 0.95)
  const wood = mkMat('#6e4a2c', 0.7)
  const fabric = mkMat('#3d5f86', 0.95)
  const pillow = mkMat('#f4f1ea', 0.95)
  const dark = mkMat('#25282c', 0.6)
  // shell (centred on 0,0; group is moved to HOME later)
  c.box(hw * 2, 0.1, hd * 2, 0, -0.1, 0, floor, floor)
  c.box(hw * 2, 0.1, hd * 2, 0, h, 0, ceil, ceil)
  c.box(hw * 2, h, 0.15, 0, 0, -hd - 0.08, wall, wall)
  c.box(hw * 2, h, 0.15, 0, 0, hd + 0.08, wall, wall)
  c.box(0.15, h, hd * 2, -hw - 0.08, 0, 0, wall, wall)
  c.box(0.15, h, hd * 2, hw + 0.08, 0, 0, wall, wall)
  c.box(hw * 2, 0.12, 0.05, 0, 0.0, -hd + 0.03, mkMat('#cfc6b4'), mkMat('#cfc6b4'))
  // rug
  c.box(2.6, 0.02, 1.8, 0.2, 0.0, 0.3, mkMat('#a3392f', 1), mkMat('#a3392f', 1))
  c.box(2.2, 0.025, 1.4, 0.2, 0.0, 0.3, mkMat('#d9b36a', 1), mkMat('#d9b36a', 1))
  // bed against the back-left corner
  c.box(1.6, 0.35, 2.1, -hw + 1.0, 0.0, -hd + 1.2, wood, wood)
  c.box(1.5, 0.22, 2.0, -hw + 1.0, 0.35, -hd + 1.2, pillow, pillow)
  c.box(1.5, 0.12, 1.3, -hw + 1.0, 0.5, -hd + 1.55, fabric, fabric)
  c.box(1.7, 0.9, 0.1, -hw + 1.0, 0.0, -hd + 0.12, wood, wood)
  c.box(0.55, 0.14, 0.35, -hw + 0.55, 0.56, -hd + 0.4, pillow, pillow)
  c.box(0.55, 0.14, 0.35, -hw + 1.4, 0.56, -hd + 0.4, pillow, pillow)
  // nightstand + lamp
  c.box(0.45, 0.5, 0.4, -hw + 2.2, 0.0, -hd + 0.3, wood, wood)
  const lampM = new THREE.MeshStandardMaterial({ color: '#ffe3a8', emissive: new THREE.Color('#ffcf7a'), emissiveIntensity: 1.2 })
  c.cyl(0.12, 0.16, 0.22, -hw + 2.2, 0.5, -hd + 0.3, lampM, 10)
  // wardrobe on the left wall
  c.box(0.6, 2.0, 1.3, -hw + 0.3, 0.0, 0.7, wood, wood)
  c.box(0.02, 1.7, 0.02, -hw + 0.62, 0.15, 0.6, dark, dark)
  // desk + chair on the right wall
  c.box(0.7, 0.05, 1.4, hw - 0.4, 0.74, -0.6, wood, wood)
  for (const dz of [-1.2, -0.0]) c.box(0.06, 0.74, 0.06, hw - 0.1, 0.0, dz - 0.0, wood, wood)
  c.box(0.45, 0.04, 0.45, hw - 1.2, 0.45, -0.6, dark, dark)
  c.box(0.45, 0.5, 0.05, hw - 1.4, 0.45, -0.6, dark, dark)
  c.box(0.35, 0.25, 0.03, hw - 0.5, 0.8, -0.6, new THREE.MeshBasicMaterial({ color: '#7fc7ff' }), dark)
  // sofa under the front window
  c.box(1.9, 0.4, 0.8, 0.8, 0.0, hd - 0.6, mkMat('#7a4b3a', 0.95), mkMat('#7a4b3a', 0.95))
  c.box(1.9, 0.5, 0.2, 0.8, 0.4, hd - 0.15, mkMat('#7a4b3a', 0.95), mkMat('#7a4b3a', 0.95))
  // window (sky-bright pane) on the front wall
  const winM = new THREE.MeshBasicMaterial({ color: '#bfe2ff', toneMapped: false })
  c.box(1.8, 1.2, 0.05, 0.8, 1.1, hd - 0.02, winM, winM)
  c.box(1.9, 0.06, 0.08, 0.8, 1.05, hd - 0.04, wood, wood)
  c.box(0.05, 1.2, 0.08, 0.8, 1.1, hd - 0.04, wood, wood)
  // door on the right wall near the front (exit)
  c.box(0.08, 2.05, 0.95, hw - 0.01, 0.0, hd - 0.8, mkMat('#5a3a22', 0.7), mkMat('#5a3a22', 0.7))
  c.box(0.1, 0.06, 0.06, hw - 0.05, 1.0, hd - 1.15, mkMat('#c9a24a', 0.3), mkMat('#c9a24a', 0.3))
  // framed picture
  c.box(0.05, 0.6, 0.9, -hw + 0.02, 1.5, -0.4, dark, dark)
  c.box(0.04, 0.5, 0.8, -hw + 0.05, 1.5, -0.4, mkMat('#4b8a6a'), mkMat('#4b8a6a'))
  c.build(g, false)
  const light = new Lamp('#ffd9a0', 9, 14, 1.6)
  light.position.set(0, h - 0.4, 0)
  g.add(light)
  g.add(new Glow('#fff1dc', '#8a6a4a', 0.45))
  g.position.set(HOME.x, 0, HOME.z)
  g.visible = false
  return { g, light }
}

/** Kaya Apartmanı, modelled by hand in apartments.ts, is the player's home. The garden gate is its front door. */
export function buildHome(lm: LMTarget | undefined): HomeInfo | null {
  if (!lm) return null
  const F = Math.max(12, Math.min(16, lm.l)) / 2 // half depth, as in huzurlu7
  const ca = Math.cos(lm.ang),
    sa = Math.sin(lm.ang)
  const toW = (lx: number, lz: number): [number, number] => [lm.cx + lx * ca - lz * sa, lm.cz + lx * sa + lz * ca]
  const [doorX, doorZ] = toW(3.4, F + 3.6)
  const [exitX, exitZ] = toW(3.4, F + 5.4)
  const { g: interior, light } = buildInterior()
  return {
    interior,
    light,
    doorX,
    doorZ,
    exitX,
    exitZ,
    exitYaw: Math.atan2(-sa, ca),
    inX: HOME.x + HOME.hw - 1.6,
    inZ: HOME.z + HOME.hd - 1.0,
    bedX: HOME.x - HOME.hw + 1.4,
    bedZ: HOME.z - HOME.hd + 1.6,
    leaveX: HOME.x + HOME.hw - 0.7,
    leaveZ: HOME.z + HOME.hd - 0.9,
  }
}

/** Suna babaanne and Mehmet dede at their window on the third floor, waving to whoever comes down the street */
export function grandparents(lm: LMTarget): NpcDef[] {
  const F = Math.max(12, Math.min(16, lm.l)) / 2
  const ca = Math.cos(lm.ang),
    sa = Math.sin(lm.ang)
  const at = (lx: number, lz: number) => ({ x: lm.cx + lx * ca - lz * sa, z: lm.cz + lx * sa + lz * ca, y: (lm.y ?? 0) + KIN.floor + 0.28, yaw: Math.atan2(-sa, ca) })
  const base = { shopId: -1, coat: false, reach: 9, old: true, role: '' }
  return [
    {
      ...base,
      ...at(KIN.x - 0.42, F - 0.35),
      name: 'Suna babaanne',
      female: true,
      scarf: true,
      skin: 3,
      hair: 4,
      shirt: '#6d4a63',
      wave: 0,
      lines: ['Hoş geldin yavrum! Aç mısın, sofra hazır.', 'Kuzum üstünü sıkı giy, hava serin.', 'Sana içli köfte yaptım, soğutma!', 'Yavaş sür o arabayı evladım, aklım sende kalıyor.', 'Allah yolunu açık etsin kuzum.'],
    },
    {
      ...base,
      ...at(KIN.x + 0.42, F - 0.35),
      name: 'Mehmet dede',
      female: false,
      scarf: false,
      skin: 0,
      hair: 4,
      hairHex: '#e8e6e0',
      shirt: '#dcd8cc',
      jacket: '#5a4636',
      wave: 1,
      lines: ['Gel hele torunum, çay demledim.', 'Bizim zamanımızda buralar hep bağ bahçeydi.', 'Elazığspor maçı var mı bu hafta torunum?', 'Arabanın yağına suyuna baktın mı evlat?', 'Babaannen sabahtan beri camda seni bekliyor.'],
    },
  ]
}
