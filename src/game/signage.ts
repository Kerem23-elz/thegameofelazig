import * as THREE from 'three'
import { makeCanvas } from './util'
import { shared } from './shared'

interface Brand {
  re: RegExp
  bg: string
  fg: string
  text?: string
  accent?: string
  fuel?: boolean
}

const BRANDS: Brand[] = [
  { re: /^bim\b|^bİm\b|^bi̇m/i, bg: '#d6001c', fg: '#ffffff', text: 'BİM' },
  { re: /^şok|^sok\b/i, bg: '#ffd400', fg: '#e30613', text: 'ŞOK' },
  { re: /^a101|^a 101/i, bg: '#0072bc', fg: '#ffffff', text: 'A101' },
  { re: /migros/i, bg: '#f58220', fg: '#ffffff', text: 'migros' },
  { re: /carrefour/i, bg: '#17408b', fg: '#ffffff', text: 'CarrefourSA', accent: '#e4002b' },
  { re: /opet/i, bg: '#003da5', fg: '#ffd200', text: 'OPET', accent: '#e4002b', fuel: true },
  { re: /^shell/i, bg: '#fbce07', fg: '#dd1d21', text: 'Shell', fuel: true },
  { re: /petrol ofisi|^po\b/i, bg: '#e30613', fg: '#ffffff', text: 'PETROL OFİSİ', accent: '#003da5', fuel: true },
  { re: /^bp\b/i, bg: '#009b3a', fg: '#ffe600', text: 'bp', fuel: true },
  { re: /total/i, bg: '#ed1c24', fg: '#ffffff', text: 'TOTAL', accent: '#0050aa', fuel: true },
  { re: /aytemiz|moil|remoil|lukoil|alpet|kadoil|sunpet|termo|turkuaz/i, bg: '#14337a', fg: '#ffffff', fuel: true },
  { re: /ziraat/i, bg: '#e30613', fg: '#ffffff', text: 'Ziraat Bankası' },
  { re: /halk ?bank/i, bg: '#0067b1', fg: '#ffffff', text: 'Halkbank' },
  { re: /vak[ıi]f ?bank/i, bg: '#fcd116', fg: '#1b1b1b', text: 'VakıfBank' },
  { re: /(türkiye )?iş bank|işbank/i, bg: '#003a8f', fg: '#ffffff', text: 'İŞ BANKASI' },
  { re: /garanti/i, bg: '#00a651', fg: '#ffffff', text: 'Garanti BBVA' },
  { re: /akbank/i, bg: '#e30613', fg: '#ffffff', text: 'Akbank' },
  { re: /yap[ıi] kredi/i, bg: '#004b93', fg: '#ffffff', text: 'Yapı Kredi' },
  { re: /deniz ?bank/i, bg: '#0099d8', fg: '#ffffff', text: 'DenizBank' },
  { re: /qnb|finansbank/i, bg: '#6b1e7e', fg: '#ffffff', text: 'QNB' },
  { re: /ing\b/i, bg: '#ff6200', fg: '#ffffff', text: 'ING' },
  { re: /ptt/i, bg: '#ffd400', fg: '#00539f', text: 'PTT' },
  { re: /turkcell/i, bg: '#ffc72c', fg: '#0a2f6c', text: 'Turkcell' },
  { re: /vodafone/i, bg: '#e60000', fg: '#ffffff', text: 'Vodafone' },
  { re: /türk telekom|turk telekom/i, bg: '#00a1e0', fg: '#ffffff', text: 'Türk Telekom' },
  { re: /mc ?donald/i, bg: '#da291c', fg: '#ffc72c', text: "McDonald's" },
  { re: /burger king/i, bg: '#f5821f', fg: '#ffffff', text: 'BURGER KING', accent: '#0033a0' },
  { re: /starbucks/i, bg: '#00704a', fg: '#ffffff', text: 'STARBUCKS' },
  { re: /kahve dünyası/i, bg: '#5a2d1a', fg: '#f6d9a4', text: 'Kahve Dünyası' },
  { re: /domino/i, bg: '#006491', fg: '#ffffff', text: "Domino's", accent: '#e31837' },
  { re: /popeyes/i, bg: '#f26b00', fg: '#ffffff', text: 'POPEYES' },
  { re: /simit sarayı/i, bg: '#c8102e', fg: '#ffffff', text: 'Simit Sarayı' },
  { re: /lc ?waikiki|lcw/i, bg: '#ffffff', fg: '#1d4f9c', text: 'LC WAIKIKI', accent: '#e30613' },
  { re: /koton/i, bg: '#111111', fg: '#ffffff', text: 'KOTON' },
  { re: /defacto/i, bg: '#ffffff', fg: '#111111', text: 'DeFacto' },
  { re: /boyner/i, bg: '#111111', fg: '#ffffff', text: 'BOYNER' },
  { re: /teknosa/i, bg: '#0057b8', fg: '#ffffff', text: 'teknosa' },
  { re: /media ?markt/i, bg: '#df0000', fg: '#ffffff', text: 'MediaMarkt' },
  { re: /vatan/i, bg: '#e30613', fg: '#ffffff', text: 'VATAN' },
  { re: /tekzen/i, bg: '#f26f21', fg: '#ffffff', text: 'TEKZEN' },
  { re: /koçtaş|koctas/i, bg: '#ff6a13', fg: '#ffffff', text: 'KOÇTAŞ' },
  { re: /bauhaus/i, bg: '#e2001a', fg: '#ffffff', text: 'BAUHAUS' },
  { re: /gratis/i, bg: '#ff2d7a', fg: '#ffffff', text: 'gratis' },
  { re: /watsons/i, bg: '#00a1de', fg: '#ffffff', text: 'watsons' },
  { re: /çiçek sepeti/i, bg: '#e6007e', fg: '#ffffff' },
  { re: /yeşilyurt|özbal|nokta|ekomini|hakmar|tarım kredi/i, bg: '#1f7a3a', fg: '#ffffff' },
  { re: /eczane/i, bg: '#ffffff', fg: '#d6001c', text: 'ECZANE', accent: '#d6001c' },
  { re: /hastane|hospital|sağlık|klinik|poliklinik/i, bg: '#ffffff', fg: '#0a5aa8', accent: '#d6001c' },
  { re: /üniversite|university|fakülte|okul|lise|ilkokul|ortaokul/i, bg: '#14346b', fg: '#ffffff' },
  { re: /otel|hotel|hilton/i, bg: '#2b1b0f', fg: '#e8c27a' },
  { re: /cami|mescit/i, bg: '#0f5a3a', fg: '#ffffff' },
  { re: /fırın|ekmek|pastane|börek/i, bg: '#8c5a2b', fg: '#fff2d2' },
  { re: /kuaför|berber/i, bg: '#222a38', fg: '#ffffff' },
  { re: /restoran|lokanta|kebap|köfte|döner|pide|lahmacun|çorba|kafe|cafe|kafeterya/i, bg: '#7a1f1f', fg: '#ffffff' },
  { re: /banka|bank|atm/i, bg: '#12326e', fg: '#ffffff' },
  { re: /oto|lastik|servis|galeri|motor/i, bg: '#2b2f36', fg: '#ffcc33' },
]

export function brandFor(name: string, kind = ''): Brand {
  for (const b of BRANDS) if (b.re.test(name)) return b
  const palette: Record<string, [string, string]> = {
    pharmacy: ['#ffffff', '#d6001c'],
    fuel: ['#14337a', '#ffffff'],
    supermarket: ['#1f7a3a', '#ffffff'],
    convenience: ['#1f7a3a', '#ffffff'],
    clothes: ['#222222', '#ffffff'],
    restaurant: ['#7a1f1f', '#ffffff'],
    fast_food: ['#b3261e', '#ffffff'],
    cafe: ['#4a2f1e', '#f6e3c3'],
    bank: ['#12326e', '#ffffff'],
    hotel: ['#2b1b0f', '#e8c27a'],
    hospital: ['#ffffff', '#0a5aa8'],
    school: ['#14346b', '#ffffff'],
    university: ['#14346b', '#ffffff'],
    bakery: ['#8c5a2b', '#fff2d2'],
    hairdresser: ['#222a38', '#ffffff'],
    jewelry: ['#2a1f10', '#f2cf72'],
    mobile_phone: ['#0b3c6d', '#ffffff'],
    electronics: ['#0b3c6d', '#ffffff'],
  }
  const p = palette[kind] ?? ['#2f3a4a', '#ffffff']
  return { re: /./, bg: p[0], fg: p[1] }
}

const texCache = new Map<string, THREE.CanvasTexture>()
const matCache = new Map<string, THREE.MeshStandardMaterial>()

export function signTexture(name: string, kind: string): THREE.CanvasTexture {
  const key = name + '|' + kind
  const hit = texCache.get(key)
  if (hit) return hit
  const br = brandFor(name, kind)
  const W = 512,
    H = 128
  const [c, ctx] = makeCanvas(W, H)
  ctx.fillStyle = br.bg
  ctx.fillRect(0, 0, W, H)
  if (br.accent) {
    ctx.fillStyle = br.accent
    ctx.fillRect(0, H - 14, W, 14)
  }
  ctx.strokeStyle = 'rgba(0,0,0,0.35)'
  ctx.lineWidth = 6
  ctx.strokeRect(3, 3, W - 6, H - 6)
  const label = br.text ?? name
  let size = 84
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = br.fg
  const hasPharm = /eczane/i.test(name) || kind === 'pharmacy'
  const maxW = hasPharm ? W - 150 : W - 40
  do {
    ctx.font = `800 ${size}px "Segoe UI", Arial, sans-serif`
    size -= 4
  } while (ctx.measureText(label).width > maxW && size > 20)
  const cx = hasPharm ? W / 2 + 40 : W / 2
  ctx.fillText(label, cx, H / 2 + 4)
  if (hasPharm) {
    ctx.fillStyle = '#d6001c'
    ctx.beginPath()
    ctx.arc(70, H / 2, 46, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#fff'
    ctx.font = '900 64px Arial'
    ctx.fillText('E', 70, H / 2 + 4)
  }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  texCache.set(key, t)
  return t
}

/** a board that is seen from behind carries the words on that side too, not their mirror image */
export const readBothSides = (sh: { fragmentShader: string }) => {
  sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', THREE.ShaderChunk.map_fragment.replace('texture2D( map, vMapUv )', 'texture2D( map, vec2( gl_FrontFacing ? vMapUv.x : 1.0 - vMapUv.x, vMapUv.y ) )'))
}
export function signMaterial(name: string, kind: string): THREE.MeshStandardMaterial {
  const key = name + '|' + kind
  let m = matCache.get(key)
  if (m) return m
  const tex = signTexture(name, kind)
  m = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.5, side: THREE.DoubleSide })
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uNight = shared.uNight
    readBothSides(sh)
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uNight;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * (0.12 + 1.15 * uNight);')
  }
  matCache.set(key, m)
  return m
}

export function textSprite(text: string, color = '#ffffff', bg = 'rgba(0,0,0,0.55)', font = 700): THREE.Sprite {
  const W = 512,
    H = 96
  const [c, ctx] = makeCanvas(W, H)
  ctx.fillStyle = bg
  ctx.beginPath()
  ctx.roundRect(4, 8, W - 8, H - 16, 18)
  ctx.fill()
  ctx.fillStyle = color
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  let size = 56
  do {
    ctx.font = `${font} ${size}px "Segoe UI", Arial, sans-serif`
    size -= 3
  } while (ctx.measureText(text).width > W - 40 && size > 16)
  ctx.fillText(text, W / 2, H / 2 + 2)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, fog: false }))
  s.scale.set(16, 3, 1)
  return s
}

/** Blue Turkish street-name plate. */
export function streetPlateMaterial(name: string): THREE.MeshStandardMaterial {
  const key = 'plate|' + name
  let m = matCache.get(key)
  if (m) return m
  // a numbered street carries its neighbourhood in small letters above the number
  const two = name.match(/^(.* Mah\.|[^\d(]+) (\d+\. (?:Sokak|Cadde))$/) ?? name.match(/^(.+) \((.+)\)$/)
  const main = two ? (two[2].startsWith('Horasan') ? two[1] : two[2]) : name
  const sub = two ? (two[2].startsWith('Horasan') ? two[2] : two[1]) : ''
  const [c, ctx] = makeCanvas(512, 128)
  ctx.fillStyle = '#0b4aa2'
  ctx.fillRect(0, 0, 512, 128)
  ctx.strokeStyle = '#fff'
  ctx.lineWidth = 6
  ctx.strokeRect(8, 8, 496, 112)
  ctx.fillStyle = '#fff'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  let size = 64
  do {
    ctx.font = `700 ${size}px "Segoe UI", Arial, sans-serif`
    size -= 3
  } while (ctx.measureText(main).width > 470 && size > 18)
  ctx.fillText(main, 256, sub ? 82 : 66)
  if (sub) {
    ctx.font = '600 25px "Segoe UI", Arial, sans-serif'
    ctx.fillText(sub.toLocaleUpperCase('tr'), 256, 33)
  }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  m = new THREE.MeshStandardMaterial({ map: t, roughness: 0.4, metalness: 0.2, side: THREE.DoubleSide })
  m.onBeforeCompile = readBothSides
  matCache.set(key, m)
  return m
}

/** forget a plate nobody is near any more */
export function dropPlate(name: string) {
  const m = matCache.get('plate|' + name)
  if (!m) return
  m.map?.dispose()
  m.dispose()
  matCache.delete('plate|' + name)
}
