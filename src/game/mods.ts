import type { CarSpec } from './carmodel'

export interface CarMods {
  engine: number
  turbo: number
  brakes: number
  tires: number
  weight: number
  tank: number
  susp: number
  armor: number
  regen: number
  paint: string | null
  rim: string | null
  tint: number
  spoiler: number
  neon: string | null
  dash: string | null
  seat: string | null
  wheel: string | null
  accent: string | null
}

export const newMods = (): CarMods => ({ engine: 0, turbo: 0, brakes: 0, tires: 0, weight: 0, tank: 0, susp: 0, armor: 0, regen: 0, paint: null, rim: null, tint: 0, spoiler: 0, neon: null, dash: null, seat: null, wheel: null, accent: null })

export const PAINTS = ['#f2f0ea', '#a3141c', '#1b4fd1', '#13b5a5', '#f7c400', '#2b2f36', '#c9ccd1', '#e07a2f', '#3d7a5a', '#7a2a8a', '#ff4fa3', '#101010', '#7b3f1d', '#5a6fa8']
export const RIMS = ['#c9ccd1', '#111111', '#f7c400', '#d11a1a', '#3a6ea8', '#b08a2f']
export const NEONS = ['#2ad4ff', '#ff3bd4', '#3dff6a', '#ff3b3b', '#ffd23f', '#b46bff']
export const INTS = ['#25282d', '#5a4a36', '#7a3b22', '#8a1c22', '#1f3a38', '#3a3f52', '#d9d4c7', '#2a6fdb']
export const TINTS = ['Yok', 'Hafif', 'Koyu']
export const SPOILERS = ['Yok', 'Dudak', 'Kanat']

export interface Upgrade {
  key: keyof CarMods
  group: 'Teknik' | 'Konfor' | 'Görünüş' | 'İç mekân'
  name: string
  desc: string
  max: number // levels, or cycle length for cosmetics
  price: number[] | number
  cycle?: boolean
}

export const UPGRADES: Upgrade[] = [
  { key: 'engine', group: 'Teknik', name: 'Motor yazılımı / parçalar', desc: '+%12 tork / seviye', max: 3, price: [4000, 7000, 12000] },
  { key: 'turbo', group: 'Teknik', name: 'Turbo', desc: '+%18 tork, daha yüksek devir', max: 1, price: [9000] },
  { key: 'brakes', group: 'Teknik', name: 'Performans frenleri', desc: '+%10 fren gücü / seviye', max: 3, price: [1500, 2500, 4000] },
  { key: 'tires', group: 'Teknik', name: 'Lastik', desc: '+%5 yol tutuş / seviye', max: 3, price: [2000, 3500, 6000] },
  { key: 'weight', group: 'Teknik', name: 'Hafifletme', desc: '−%4 ağırlık / seviye', max: 2, price: [3000, 6000] },
  { key: 'tank', group: 'Konfor', name: 'Büyük yakıt deposu', desc: '+%20 depo / seviye', max: 2, price: [1200, 2400] },
  { key: 'susp', group: 'Konfor', name: 'Konfor süspansiyonu', desc: 'Çukur ve darbelerde sarsıntı azalır', max: 2, price: [1800, 3200] },
  { key: 'armor', group: 'Konfor', name: 'Güçlendirilmiş kaporta', desc: 'Hasarı azaltır', max: 2, price: [2500, 5000] },
  { key: 'regen', group: 'Konfor', name: 'Oto onarım kiti', desc: 'Araç yavaşça kendini onarır', max: 2, price: [3500, 7000] },
  { key: 'paint', group: 'Görünüş', name: 'Boya', desc: 'Rengi değiştir', max: PAINTS.length, price: 600, cycle: true },
  { key: 'rim', group: 'Görünüş', name: 'Jant rengi', desc: 'Jantları boya', max: RIMS.length, price: 400, cycle: true },
  { key: 'tint', group: 'Görünüş', name: 'Cam filmi', desc: 'Yok · Hafif · Koyu', max: 3, price: 500, cycle: true },
  { key: 'spoiler', group: 'Görünüş', name: 'Spoiler', desc: 'Yok · Dudak · Kanat', max: 3, price: 1200, cycle: true },
  { key: 'neon', group: 'Görünüş', name: 'Neon zemin ışığı', desc: 'Araç altı aydınlatma', max: NEONS.length + 1, price: 900, cycle: true },
  { key: 'dash', group: 'İç mekân', name: 'Torpido rengi', desc: 'Kokpit ve kapı', max: INTS.length, price: 300, cycle: true },
  { key: 'seat', group: 'İç mekân', name: 'Koltuk döşemesi', desc: 'Koltuk rengi', max: INTS.length, price: 300, cycle: true },
  { key: 'wheel', group: 'İç mekân', name: 'Direksiyon', desc: 'Direksiyon rengi', max: INTS.length, price: 250, cycle: true },
  { key: 'accent', group: 'İç mekân', name: 'Aksan şeridi', desc: 'Torpido ışıltılı şerit', max: PAINTS.length, price: 250, cycle: true },
]

export function priceOf(u: Upgrade, m: CarMods): number {
  if (u.cycle) return u.price as number
  const lv = m[u.key] as number
  return (u.price as number[])[Math.min(lv, u.max - 1)]
}

/** Current display text of an upgrade, e.g. "Seviye 2/3" or the chosen option. */
export function stateOf(u: Upgrade, m: CarMods): string {
  if (!u.cycle) return `Seviye ${m[u.key] as number}/${u.max}`
  if (u.key === 'tint') return TINTS[m.tint]
  if (u.key === 'spoiler') return SPOILERS[m.spoiler]
  const v = m[u.key] as string | null
  return v ? 'Takılı: ' + v : 'Orijinal'
}

/** Next option for a cosmetic. */
export function cycle(u: Upgrade, m: CarMods): Partial<CarMods> {
  const list: Record<string, (string | null)[]> = {
    paint: [null, ...PAINTS],
    rim: [null, ...RIMS],
    neon: [null, ...NEONS],
    dash: [null, ...INTS],
    seat: [null, ...INTS],
    wheel: [null, ...INTS],
    accent: [null, ...PAINTS],
  }
  if (u.key === 'tint') return { tint: (m.tint + 1) % 3 }
  if (u.key === 'spoiler') return { spoiler: (m.spoiler + 1) % 3 }
  const l = list[u.key as string]
  const i = l.indexOf(m[u.key] as string | null)
  return { [u.key]: l[(i + 1) % l.length] } as Partial<CarMods>
}

export function modSpec(s: CarSpec, m: CarMods): CarSpec {
  const t = 1 + m.engine * 0.12 + m.turbo * 0.18
  return {
    ...s,
    torque: s.torque * t,
    redline: s.redline * (1 + m.turbo * 0.03),
    brake: s.brake * (1 + m.brakes * 0.1),
    grip: s.grip * (1 + m.tires * 0.05),
    mass: s.mass * (1 - m.weight * 0.04),
    tank: s.tank * (1 + m.tank * 0.2),
  }
}
