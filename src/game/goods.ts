import * as THREE from 'three'
import { mulberry } from './data'
import { Collector, plain } from './landmarkmodels'
import { makeCanvas } from './util'

/**
 * Food and shop goods, modelled by hand. All packages share one picture sheet, so a full shelf costs a single draw call;
 * every dish has its own small painted texture. Everything is added to a Collector and merged with the rest of the scene.
 */

// ---------- package sheet: 8 x 8 cells, the last row holds plain colours ----------
type Kind = 'box' | 'can' | 'bag' | 'bottle' | 'jar' | 'carton' | 'tube'
interface Pack {
  t: string
  s: string
  kind: Kind
  bg: string
  fg: string
  a: string
  /** cap, lid or the liquid seen through the bottle */
  cap?: number
  pic?: 'wheat' | 'leaf' | 'drop' | 'fruit' | 'star' | 'cross' | 'bean' | 'wave' | 'cow' | 'sun'
}
const COL = ['#f4f2ec', '#1d1f22', '#c4232b', '#1f5fae', '#2f8a46', '#eeb41f', '#7a4a26', '#d9dde0', '#5b2316', '#e8792a', '#9fd3ea', '#3d7a2e', '#8a1f4a', '#b9bec2', '#f0dca8', '#4a2f7a']
const P = (t: string, s: string, kind: Kind, bg: string, fg: string, a: string, pic?: Pack['pic'], cap?: number): Pack => ({ t, s, kind, bg, fg, a, pic, cap })
const MARKET: Pack[] = [
  P('MAKARNA', 'Burgu 500 g', 'bag', '#1d4f9c', '#ffffff', '#f2c230', 'wheat'),
  P('PİRİNÇ', 'Baldo 1 kg', 'bag', '#f6f1e2', '#1e6b38', '#1e6b38', 'wheat'),
  P('BULGUR', 'Pilavlık 1 kg', 'bag', '#e8b64a', '#5a2c10', '#8a4a1a', 'wheat'),
  P('MERCİMEK', 'Kırmızı 1 kg', 'bag', '#e4642a', '#ffffff', '#ffd9a0', 'bean'),
  P('NOHUT', 'Koçbaşı 1 kg', 'bag', '#f0dca8', '#7a3c12', '#b5762c', 'bean'),
  P('UN', 'Buğday 2 kg', 'bag', '#fbfaf5', '#b3242c', '#d9a83a', 'wheat'),
  P('ŞEKER', 'Toz 1 kg', 'bag', '#ffffff', '#1c5ca8', '#5fb0e4', 'star'),
  P('ÇAY', 'Siyah 1 kg', 'box', '#a81e24', '#ffe9b0', '#2f7a3a', 'leaf'),
  P('BİSKÜVİ', 'Kakaolu', 'box', '#5a2c18', '#ffe2b0', '#e8a23c', 'sun'),
  P('GOFRET', 'Fındıklı', 'box', '#d9232e', '#ffffff', '#f5c23a', 'star'),
  P('KRAKER', 'Susamlı', 'box', '#f2b22a', '#7a1f14', '#ffffff', 'wheat'),
  P('MISIR GEVREĞİ', 'Ballı 375 g', 'box', '#2a7ec4', '#ffffff', '#ffc933', 'sun'),
  P('KÜP ŞEKER', '750 g', 'box', '#e8f1f8', '#174d92', '#4f9fd8', 'star'),
  P('TUZ', 'İyotlu 750 g', 'box', '#20519a', '#ffffff', '#e23a36', 'wave'),
  P('KAKAO', '100 g', 'box', '#3c1d12', '#f3cf92', '#b06a30', 'bean'),
  P('SÜT', 'Yarım yağlı 1 L', 'carton', '#f7fbff', '#1b62b4', '#56b4ea', 'cow'),
  P('AYRAN', 'Yayık 1 L', 'carton', '#ffffff', '#1c8a4c', '#8ad0a4', 'cow'),
  P('VİŞNE', 'Meyve nektarı 1 L', 'carton', '#8c1230', '#ffffff', '#e23a5a', 'fruit'),
  P('KAYISI', 'Meyve nektarı 1 L', 'carton', '#f08a1c', '#ffffff', '#ffd25a', 'fruit'),
  P('PORTAKAL', 'Meyve suyu 1 L', 'carton', '#f5a81c', '#1f6b2c', '#ffffff', 'fruit'),
  P('SALÇA', 'Domates 830 g', 'can', '#c81e1e', '#ffffff', '#3b8a34', 'fruit'),
  P('BEZELYE', 'Konserve 800 g', 'can', '#3b8f3c', '#ffffff', '#c8e67a', 'bean'),
  P('TON BALIĞI', '160 g', 'can', '#1e4f8f', '#ffffff', '#f2c230', 'wave'),
  P('MISIR', 'Konserve 400 g', 'can', '#f4c62a', '#1f6b2c', '#ffffff', 'bean'),
  P('KOLA', '330 ml', 'can', '#a8141c', '#ffffff', '#3a0a0c', 'wave'),
  P('GAZOZ', 'Sade 330 ml', 'can', '#e8f4fa', '#1f78b8', '#3aa655', 'drop'),
  P('LİMONATA', '330 ml', 'can', '#f7dc3c', '#2b7a34', '#ffffff', 'fruit'),
  P('ENERJİ', '250 ml', 'can', '#17181c', '#3fe08a', '#3fe08a', 'star'),
  P('SU', 'Doğal kaynak', 'bottle', '#dff2fb', '#1766ac', '#4aa8e0', 'drop', 10),
  P('SODA', 'Maden suyu', 'bottle', '#1f7a48', '#ffffff', '#bfe8cc', 'drop', 4),
  P('ZEYTİNYAĞI', 'Sızma 1 L', 'bottle', '#f0e8c8', '#3c5a1c', '#7a8f2a', 'leaf', 11),
  P('AYÇİÇEK YAĞI', '1 L', 'bottle', '#f7c81e', '#a32018', '#ffffff', 'sun', 5),
  P('KETÇAP', 'Tatlı 600 g', 'bottle', '#c9201e', '#ffffff', '#ffd23a', 'fruit', 2),
  P('BAL', 'Süzme çiçek 850 g', 'jar', '#f5b52a', '#5a2c08', '#ffffff', 'sun', 9),
  P('REÇEL', 'Vişne 380 g', 'jar', '#f9efe4', '#a01636', '#c4244a', 'fruit', 12),
  P('TURŞU', 'Karışık 680 g', 'jar', '#eef3dc', '#3a6b22', '#7aa83c', 'leaf', 11),
  P('ZEYTİN', 'Siyah 700 g', 'jar', '#efe8da', '#2a2230', '#5b6b2a', 'leaf', 1),
  P('DETERJAN', 'Matik 4 kg', 'box', '#1553b0', '#ffffff', '#ff8a1c', 'wave'),
  P('SABUN', '4 adet', 'box', '#f3e6ef', '#8a2a6a', '#d77ab4', 'leaf'),
  P('BULAŞIK', 'Limonlu 750 ml', 'bottle', '#f4ee4a', '#1f6b3a', '#ffffff', 'drop', 5),
]
const PHARMA: Pack[] = [
  P('AĞRI KESİCİ', '20 tablet', 'box', '#ffffff', '#c81e2e', '#c81e2e', 'cross'),
  P('VİTAMİN C', '1000 mg', 'tube', '#f58a1c', '#ffffff', '#ffd84a', 'sun', 0),
  P('D VİTAMİNİ', 'Damla', 'box', '#fdf6e0', '#d98a12', '#f5c23a', 'sun'),
  P('ŞURUP', 'Öksürük 150 ml', 'bottle', '#ffffff', '#2a5fa8', '#7ab4e8', 'drop', 8),
  P('PASTİL', 'Boğaz 24 adet', 'box', '#1f8a5a', '#ffffff', '#bff0d4', 'leaf'),
  P('BURUN SPREYİ', '10 ml', 'box', '#e6f4fb', '#1a6fb0', '#4fb4e6', 'wave'),
  P('GÜNEŞ KREMİ', '50+ SPF', 'tube', '#ffcf3a', '#c4481a', '#ffffff', 'sun', 9),
  P('NEMLENDİRİCİ', '200 ml', 'tube', '#f4f8fb', '#3a7ab0', '#a8d4ec', 'drop', 3),
  P('DİŞ MACUNU', '75 ml', 'box', '#d61f2c', '#ffffff', '#3ac0e8', 'wave'),
  P('BANDAJ', '40 adet', 'box', '#f3dcc0', '#a8442a', '#d9905a', 'cross'),
  P('ŞAMPUAN', 'Bebek 500 ml', 'bottle', '#fbe98a', '#c8801a', '#ffffff', 'drop', 5),
  P('ÇİNKO', 'Magnezyum', 'tube', '#3a4fa0', '#ffffff', '#9ab0f4', 'star', 0),
]
const PACKS = [...MARKET, ...PHARMA]
const GRID = 8
let sheetM: THREE.MeshStandardMaterial | null = null

const coarse = () => typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: coarse)').matches

function picture(g: CanvasRenderingContext2D, k: NonNullable<Pack['pic']>, x: number, y: number, r: number, col: string, fg: string) {
  g.save()
  g.translate(x, y)
  g.fillStyle = col
  g.strokeStyle = col
  const ell = (a: number, b: number, w: number, h: number, t = 0) => {
    g.beginPath()
    g.ellipse(a, b, w, h, t, 0, 7)
    g.fill()
  }
  if (k === 'wheat')
    for (const s of [-1, 0, 1]) {
      g.save()
      g.rotate(s * 0.45)
      for (let i = 0; i < 5; i++) for (const q of [-1, 1]) ell(q * r * 0.13, r * 0.35 - i * r * 0.26, r * 0.1, r * 0.19, q * 0.5)
      g.fillRect(-r * 0.03, 0, r * 0.06, r)
      g.restore()
    }
  else if (k === 'leaf') for (let i = -1; i < 2; i++) ell(i * r * 0.5, i ? r * 0.15 : -r * 0.15, r * 0.26, r * 0.72, i * 0.7)
  else if (k === 'drop') {
    g.beginPath()
    g.moveTo(0, -r)
    g.bezierCurveTo(r * 0.3, -r * 0.3, r * 0.7, 0, r * 0.62, r * 0.4)
    g.arc(0, r * 0.35, r * 0.62, 0.1, Math.PI - 0.1)
    g.bezierCurveTo(-r * 0.7, 0, -r * 0.3, -r * 0.3, 0, -r)
    g.fill()
  } else if (k === 'fruit') {
    ell(-r * 0.3, r * 0.1, r * 0.55, r * 0.55)
    g.globalAlpha = 0.75
    ell(r * 0.38, r * 0.25, r * 0.48, r * 0.48)
    g.globalAlpha = 1
    g.fillStyle = '#3f8f3a'
    ell(0, -r * 0.6, r * 0.4, r * 0.16, -0.5)
  } else if (k === 'star') {
    g.beginPath()
    for (let i = 0; i < 20; i++) g[i ? 'lineTo' : 'moveTo'](Math.cos(i * 0.314) * r * (i % 2 ? 0.6 : 0.95), Math.sin(i * 0.314) * r * (i % 2 ? 0.6 : 0.95))
    g.fill()
  } else if (k === 'cross') {
    g.fillRect(-r * 0.25, -r * 0.8, r * 0.5, r * 1.6)
    g.fillRect(-r * 0.8, -r * 0.25, r * 1.6, r * 0.5)
  } else if (k === 'bean') for (let i = 0; i < 13; i++) ell(Math.cos(i * 2.4) * r * 0.24 * Math.sqrt(i), Math.sin(i * 2.4) * r * 0.2 * Math.sqrt(i), r * 0.2, r * 0.15, i)
  else if (k === 'wave') {
    g.lineWidth = r * 0.26
    g.lineCap = 'round'
    for (let j = -1; j < 2; j++) {
      g.beginPath()
      for (let i = 0; i <= 12; i++) g.lineTo(-r + (i * r) / 6, j * r * 0.48 + Math.sin(i * 0.9) * r * 0.17)
      g.stroke()
    }
  } else if (k === 'cow') {
    // a glass of milk
    g.beginPath()
    g.moveTo(-r * 0.5, -r * 0.8)
    g.lineTo(r * 0.5, -r * 0.8)
    g.lineTo(r * 0.38, r * 0.85)
    g.lineTo(-r * 0.38, r * 0.85)
    g.fill()
    g.fillStyle = '#ffffff'
    g.fillRect(-r * 0.4, -r * 0.4, r * 0.78, r * 1.1)
  } else {
    ell(0, 0, r * 0.5, r * 0.5)
    for (let i = 0; i < 10; i++) {
      g.rotate(0.628)
      g.fillRect(r * 0.6, -r * 0.06, r * 0.34, r * 0.12)
    }
  }
  void fg
  g.restore()
}

/** the picture sheet all packages are printed from */
export function packMat(): THREE.MeshStandardMaterial {
  if (sheetM) return sheetM
  const S = coarse() ? 1024 : 2048,
    q = S / GRID
  const [cv, g] = makeCanvas(S, S)
  PACKS.forEach((p, i) => {
    const x = (i % GRID) * q,
      y = Math.floor(i / GRID) * q
    g.save()
    g.beginPath()
    g.rect(x, y, q, q)
    g.clip()
    g.fillStyle = p.bg
    g.fillRect(x, y, q, q)
    // a sweep of the second colour, then the picture, the name and the small print
    g.fillStyle = p.a
    g.globalAlpha = 0.9
    g.beginPath()
    g.moveTo(x, y + q * 0.86)
    g.quadraticCurveTo(x + q * 0.5, y + q * 0.7, x + q, y + q * 0.84)
    g.lineTo(x + q, y + q)
    g.lineTo(x, y + q)
    g.fill()
    g.globalAlpha = 1
    g.fillRect(x, y, q, q * 0.07)
    if (p.pic) picture(g, p.pic, x + q / 2, y + q * 0.6, q * 0.16, p.a, p.fg)
    g.fillStyle = p.fg
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    let f = q * 0.2
    do g.font = `900 ${f}px "Segoe UI", Arial, sans-serif`
    while (g.measureText(p.t).width > q * (p.kind === 'box' || p.kind === 'bag' || p.kind === 'carton' ? 0.84 : 0.6) && --f > 6)
    g.fillText(p.t, x + q / 2, y + q * 0.24)
    g.font = `600 ${q * 0.075}px "Segoe UI", Arial, sans-serif`
    g.fillText(p.s, x + q / 2, y + q * 0.38)
    g.restore()
  })
  COL.forEach((c, i) => {
    g.fillStyle = c
    g.fillRect((i % GRID) * q, (6.5 + 0.5 * Math.floor(i / GRID) + 0.5) * q, q, q / 2)
  })
  const t = new THREE.CanvasTexture(cv)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 4
  return (sheetM = new THREE.MeshStandardMaterial({ map: t, roughness: 0.42 }))
}

/** moves a geometry's 0..1 uv into a cell of the sheet */
function toCell(g: THREE.BufferGeometry, i: number, from = 0, count = Infinity) {
  const uv = g.attributes.uv as THREE.BufferAttribute
  const cx = i % GRID,
    cy = Math.floor(i / GRID)
  for (let k = from; k < Math.min(uv.count, from + count); k++) uv.setXY(k, (cx + 0.02 + clamp01(uv.getX(k)) * 0.96) / GRID, 1 - (cy + 0.02 + (1 - clamp01(uv.getY(k))) * 0.96) / GRID)
  return g
}
const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v)
/** the whole geometry in one plain colour of the sheet */
function toColour(g: THREE.BufferGeometry, c: number, from = 0, count = Infinity) {
  const uv = g.attributes.uv as THREE.BufferAttribute
  const u = ((c % GRID) + 0.5) / GRID,
    v = 1 - (7 + 0.25 + 0.5 * Math.floor(c / GRID)) / GRID
  for (let k = from; k < Math.min(uv.count, from + count); k++) uv.setXY(k, u, v)
  return g
}
/** a round wall in two halves: the label looks forward and, once more, backward */
function wrap(rt: number, rb: number, h: number, i: number, hs = 1) {
  return [0, 1].map((k) => toCell(new THREE.CylinderGeometry(rt, rb, h, coarse() ? 5 : 8, hs, true, -Math.PI / 2 + k * Math.PI, Math.PI), i))
}

interface Flat {
  p: Float32Array
  n: Float32Array
  u: Float32Array
}
const flatC = new WeakMap<THREE.BufferGeometry, Flat>()
/** plain triangle lists, read once per shape */
function flat(list: THREE.BufferGeometry[]): Flat {
  const old = flatC.get(list[0])
  if (old) return old
  const q = list.map((g) => (g.index ? g.toNonIndexed() : g))
  const join = (k: string) => {
    const out = new Float32Array(q.reduce((a, g) => a + g.attributes[k].array.length, 0))
    let o = 0
    for (const g of q) {
      out.set(g.attributes[k].array as Float32Array, o)
      o += g.attributes[k].array.length
    }
    return out
  }
  const f = { p: join('position'), n: join('normal'), u: join('uv') }
  flatC.set(list[0], f)
  return f
}
/** many copies at once: hundreds of packages become one geometry without a clone for each. Matrices only turn and move. */
function many(c: Collector, m: THREE.Material, items: [Flat, THREE.Matrix4][]) {
  if (!items.length) return
  const nv = items.reduce((a, [f]) => a + f.p.length, 0)
  const P = new Float32Array(nv),
    N = new Float32Array(nv),
    U = new Float32Array((nv / 3) * 2)
  let o = 0,
    uo = 0
  for (const [f, { elements: e }] of items) {
    const { p, n } = f
    for (let i = 0; i < p.length; i += 3, o += 3) {
      const x = p[i],
        y = p[i + 1],
        z = p[i + 2],
        a = n[i],
        b = n[i + 1],
        d = n[i + 2]
      P[o] = e[0] * x + e[4] * y + e[8] * z + e[12]
      P[o + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]
      P[o + 2] = e[2] * x + e[6] * y + e[10] * z + e[14]
      N[o] = e[0] * a + e[4] * b + e[8] * d
      N[o + 1] = e[1] * a + e[5] * b + e[9] * d
      N[o + 2] = e[2] * a + e[6] * b + e[10] * d
    }
    U.set(f.u, uo)
    uo += f.u.length
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(P, 3))
  g.setAttribute('normal', new THREE.BufferAttribute(N, 3))
  g.setAttribute('uv', new THREE.BufferAttribute(U, 2))
  const b = c.buckets.get(m)
  if (b) b.push(g)
  else c.buckets.set(m, [g])
}

interface Shape {
  w: number
  h: number
  d: number
  parts: THREE.BufferGeometry[]
}
const shapes = new Map<number, Shape>()
/** one package, standing on y = 0 and looking to +z */
function pack(i: number): Shape {
  const old = shapes.get(i)
  if (old) return old
  const p = PACKS[i]
  const parts: THREE.BufferGeometry[] = []
  let w = 0.15,
    h = 0.2,
    d = 0.08
  if (p.kind === 'box') {
    const big = /DETERJAN/.test(p.t),
      small = i >= MARKET.length || /SABUN|KAKAO|GOFRET/.test(p.t)
    ;[w, h, d] = big ? [0.24, 0.28, 0.12] : small ? [0.13, 0.085 + (i % 3) * 0.02, 0.06] : [0.15, 0.2 + (i % 3) * 0.025, 0.07]
    parts.push(toCell(new THREE.BoxGeometry(w, h, d).translate(0, h / 2, 0), i))
  } else if (p.kind === 'bag') {
    ;[w, h, d] = [0.15, 0.23, 0.09]
    const g = new THREE.BoxGeometry(w, h, d, 3, 5, 2)
    const a = g.attributes.position
    for (let k = 0; k < a.count; k++) {
      const y = a.getY(k) / h + 0.5,
        x = a.getX(k) / (w / 2)
      // filled belly, flat welded top
      const full = y > 0.95 ? 0.1 : 0.75 + 0.5 * Math.sin(Math.PI * Math.min(1, y * 1.05))
      a.setZ(k, a.getZ(k) * full * (1 - 0.35 * x * x))
      a.setX(k, a.getX(k) * (y > 0.95 ? 1.02 : 1 - 0.05 * Math.sin(y * 9)))
    }
    g.computeVertexNormals()
    parts.push(toCell(g.translate(0, h / 2, 0), i))
  } else if (p.kind === 'carton') {
    ;[w, h, d] = [0.09, 0.24, 0.07]
    parts.push(toCell(new THREE.BoxGeometry(w, 0.2, d).translate(0, 0.1, 0), i))
    const top = new THREE.CylinderGeometry(0.0001, 1, 1, 4, 1).rotateY(Math.PI / 4)
    parts.push(toColour(top.scale((w / 2) * 1.414, 0.035, (d / 2) * 1.414).translate(0, 0.2175, 0), 7))
    parts.push(toColour(new THREE.CylinderGeometry(0.014, 0.014, 0.02, 8).translate(0.015, 0.222, 0.016), i % 2 ? 2 : 3))
  } else if (p.kind === 'can') {
    const drink = /ml/.test(p.s),
      flat = /BALI/.test(p.t),
      r = drink ? 0.032 : flat ? 0.042 : 0.048
    h = drink ? 0.122 : flat ? 0.04 : 0.118
    w = d = r * 2
    for (const g of wrap(r, r, h * 0.9, i)) parts.push(g.translate(0, h / 2, 0))
    for (const s of [0, 1]) parts.push(toColour(new THREE.CylinderGeometry(s ? r * 0.84 : r, s ? r : r * 0.84, h * 0.05, 14).translate(0, s ? h * 0.975 : h * 0.025, 0), 13))
  } else if (p.kind === 'tube') {
    ;[w, h, d] = [0.055, 0.15, 0.04]
    for (const g of wrap(0.026, 0.02, 0.12, i, 3)) {
      const a = g.attributes.position
      for (let k = 0; k < a.count; k++) a.setZ(k, a.getZ(k) * (1 - 0.9 * Math.max(0, a.getY(k) / 0.12 + 0.5)))
      g.computeVertexNormals()
      parts.push(g.translate(0, 0.088, 0))
    }
    parts.push(toColour(new THREE.CylinderGeometry(0.019, 0.019, 0.028, 10).translate(0, 0.014, 0), p.cap ?? 0))
  } else {
    const jar = p.kind === 'jar',
      r = jar ? 0.045 : 0.038
    h = jar ? 0.135 : 0.27
    w = d = r * 2
    const liquid = jar ? ({ BAL: 9, REÇEL: 12, TURŞU: 11, ZEYTİN: 1 } as Record<string, number>)[p.t] ?? 9 : (p.cap ?? 10)
    const pr = jar
      ? [[0, 0], [r * 0.92, 0], [r, 0.008], [r, 0.1], [r * 0.82, 0.112]]
      : [[0, 0], [r * 0.9, 0], [r, 0.01], [r, 0.165], [r * 0.8, 0.195], [r * 0.38, 0.225], [r * 0.36, 0.25]]
    parts.push(toColour(new THREE.LatheGeometry(pr.map(([a, b]) => new THREE.Vector2(a, b)), coarse() ? 9 : 14), liquid))
    for (const g of wrap(r * 1.015, r * 1.015, jar ? 0.07 : 0.095, i)) parts.push(g.translate(0, jar ? 0.052 : 0.09, 0))
    parts.push(toColour(new THREE.CylinderGeometry(jar ? r * 0.9 : r * 0.44, jar ? r * 0.9 : r * 0.44, 0.022, 12).translate(0, jar ? 0.122 : 0.258, 0), jar ? (i % 2 ? 2 : 5) : p.t === 'SU' ? 3 : p.t === 'SODA' ? 13 : 0))
  }
  const s = { w, h, d, parts }
  shapes.set(i, s)
  return s
}
const of = (...k: Kind[]) => MARKET.map((p, i) => [p, i] as const).filter(([p]) => k.includes(p.kind)).map(([, i]) => i)
const SETS = {
  market: [[...of('bag')], [...of('box')], [...of('can').slice(0, 4), ...of('jar')], [...of('carton'), ...of('bottle').slice(2)]],
  drinks: [of('bottle').slice(0, 2), of('can').slice(4), of('carton'), of('can').slice(4)],
  pharmacy: [PHARMA.map((_, k) => MARKET.length + k)],
}
export type GoodsSet = keyof typeof SETS

/** fills a board `len` wide with packages in blocks of the same article, as in a real shop. Local x runs along the board. */
function face(c: Collector, root: THREE.Matrix4, len: number, y: number, z: number, list: number[], maxH: number, rnd: () => number, back: boolean, deep = 1) {
  const items: [Flat, THREE.Matrix4][] = []
  let x = -len / 2 + 0.03,
    n = Math.floor(rnd() * list.length)
  while (x < len / 2 - 0.06) {
    let i = list[n++ % list.length]
    for (let k = 0; k < list.length && pack(i).h > maxH; k++) i = list[n++ % list.length]
    const s = pack(i)
    const many = s.w > 0.12 ? 2 : 3
    for (let k = 0; k < many && x + s.w < len / 2 - 0.01; k++) {
      // now and then one has been sold
      if (rnd() > 0.07)
        for (let r = 0; r < deep; r++) {
          const m = new THREE.Matrix4().makeRotationY((back ? Math.PI : 0) + (rnd() - 0.5) * 0.12).setPosition(x + s.w / 2, y, z - (back ? -1 : 1) * r * (s.d + 0.01))
          items.push([flat(s.parts), m.premultiply(root)])
          if (s.h * 2 + 0.01 < maxH && PACKS[i].kind !== 'bottle' && PACKS[i].kind !== 'tube' && PACKS[i].kind !== 'bag' && r === 0) items.push([flat(s.parts), new THREE.Matrix4().makeTranslation(0, s.h, 0).multiply(m)])
        }
      x += s.w + 0.012
    }
    x += 0.012
  }
  many(c, packMat(), items)
}

/** one board of packages, seen from the front (a shop window) */
export function row(c: Collector, x: number, y: number, z: number, len: number, set: GoodsSet, r: number, maxH = 0.34) {
  const sets = SETS[set]
  face(c, c.place(x, 0, z), len, y, 0, sets[r % sets.length], maxH, mulberry(r * 31 + Math.floor(Math.abs(len * 97))), false)
}

let tagM: THREE.MeshStandardMaterial | null = null
/** the strip with price tags along a shelf's edge */
function tags() {
  if (tagM) return tagM
  const [cv, g] = makeCanvas(1024, 32)
  g.fillStyle = '#e9ebec'
  g.fillRect(0, 0, 1024, 32)
  g.font = '900 19px Arial'
  g.textAlign = 'center'
  for (let i = 0; i < 9; i++) {
    const sale = i % 4 === 2
    g.fillStyle = sale ? '#f5d21e' : '#ffffff'
    g.fillRect(12 + i * 113, 3, 84, 26)
    g.fillStyle = sale ? '#c0141c' : '#1b1d20'
    g.fillText('₺' + ['24,90', '59,50', '12,75', '89,90', '34,50', '149', '19,95', '74,90', '42,00'][i], 54 + i * 113, 23)
  }
  const t = new THREE.CanvasTexture(cv)
  t.colorSpace = THREE.SRGBColorSpace
  t.wrapS = THREE.RepeatWrapping
  t.anisotropy = 4
  return (tagM = new THREE.MeshStandardMaterial({ map: t, roughness: 0.5 }))
}

/** a shop shelf, goods on both sides (or only in front) */
export function gondola(c: Collector, x: number, z: number, ry: number, len: number, set: GoodsSet = 'market', o: { h?: number; both?: boolean; seed?: number; accent?: string } = {}) {
  const H = o.h ?? 1.5,
    both = o.both ?? true,
    rnd = mulberry(Math.floor(Math.abs(x * 71 + z * 37) * 10) + (o.seed ?? 3))
  const white = plain('#eceeee', 0.45, 0.15),
    grey = plain('#c9cdd0', 0.4, 0.35),
    foot = plain('#3a3e43', 0.6)
  const root = c.place(x, 0, z, ry)
  const box = (w: number, h: number, d: number, px: number, py: number, pz: number, m: THREE.Material) => c.add(new THREE.BoxGeometry(w, h, d), m, new THREE.Matrix4().makeTranslation(px, py + h / 2, pz).premultiply(root))
  const sides = both ? [1, -1] : [1]
  box(len, 0.1, both ? 0.5 : 0.28, 0, 0, both ? 0 : 0.1, foot)
  box(len, H - 0.1, 0.025, 0, 0.1, 0, white)
  for (const e of [-1, 1]) box(0.03, H, both ? 0.5 : 0.28, (e * len) / 2, 0, both ? 0 : 0.1, grey)
  const sets = SETS[set],
    rows = 4,
    step = (H - 0.16) / rows
  for (let r = 0; r < rows; r++) {
    const y = 0.12 + r * step
    for (const s of sides) {
      box(len - 0.03, 0.02, 0.225, 0, y, s * 0.13, white)
      const t = new THREE.PlaneGeometry(len - 0.03, 0.045)
      const uv = t.attributes.uv
      for (let k = 0; k < uv.count; k++) uv.setX(k, (uv.getX(k) * len) / 1.1 + r * 0.2)
      c.add(t, tags(), new THREE.Matrix4().makeRotationY(s > 0 ? 0 : Math.PI).setPosition(0, y + 0.005, s * 0.245).premultiply(root))
      face(c, root, len - 0.06, y + 0.021, s * 0.185, sets[(r + (s > 0 ? 0 : 2)) % sets.length], step - 0.035, rnd, s < 0)
    }
  }
  const top = plain(o.accent ?? '#c4232b', 0.5)
  box(len + 0.03, 0.05, both ? 0.1 : 0.06, 0, H - 0.05, 0, top)
}

let bandM: THREE.MeshBasicMaterial | null = null
/** upright cooler with a glass door; it looks to +z before turning */
export function fridge(c: Collector, x: number, z: number, ry: number, seed = 1) {
  const rnd = mulberry(900 + seed)
  const root = c.place(x, 0, z, ry)
  const at = (px: number, py: number, pz: number, a = 0) => new THREE.Matrix4().makeRotationY(a).setPosition(px, py, pz).premultiply(root)
  const box = (w: number, h: number, d: number, px: number, py: number, pz: number, m: THREE.Material) => c.add(new THREE.BoxGeometry(w, h, d), m, at(px, py + h / 2, pz))
  const body = plain('#23262a', 0.45, 0.3),
    inner = plain('#f3f7fa', 0.5),
    steel = plain('#c3c8cc', 0.3, 0.7)
  if (!bandM) {
    const [cv, g] = makeCanvas(256, 64)
    const gr = g.createLinearGradient(0, 0, 256, 0)
    gr.addColorStop(0, '#0d5fae')
    gr.addColorStop(1, '#22a6d8')
    g.fillStyle = gr
    g.fillRect(0, 0, 256, 64)
    g.fillStyle = '#fff'
    g.font = '900 32px "Segoe UI", Arial'
    g.textAlign = 'center'
    g.fillText('SOĞUK İÇECEK', 128, 44, 236)
    const t = new THREE.CanvasTexture(cv)
    t.colorSpace = THREE.SRGBColorSpace
    bandM = new THREE.MeshBasicMaterial({ map: t })
  }
  const W = 0.8,
    D = 0.62
  box(W, 0.14, D, 0, 0, 0, body)
  box(W, 0.28, D, 0, 1.78, 0, body)
  box(W, 1.64, 0.05, 0, 0.14, -D / 2 + 0.025, inner)
  for (const s of [-1, 1]) box(0.05, 1.64, D, s * (W / 2 - 0.025), 0.14, 0, body)
  c.add(new THREE.PlaneGeometry(W - 0.06, 0.2), bandM, at(0, 1.92, D / 2 + 0.003))
  const light = new THREE.MeshBasicMaterial({ color: '#f4fbff' })
  for (const s of [-1, 1]) box(0.02, 1.55, 0.02, s * (W / 2 - 0.065), 0.18, D / 2 - 0.07, light)
  for (let r = 0; r < 5; r++) {
    const y = 0.16 + r * 0.32
    box(W - 0.12, 0.012, D - 0.14, 0, y, -0.02, steel)
    face(c, root, W - 0.14, y + 0.013, 0.17, SETS.drinks[(r + seed) % 4], 0.3, rnd, false, 2)
  }
  // door: thin frame, clear pane, long handle
  const glass = clearGlass()
  c.add(new THREE.PlaneGeometry(W - 0.1, 1.6), glass, at(0, 0.96, D / 2 + 0.012))
  for (const s of [-1, 1]) box(0.045, 1.66, 0.03, s * (W / 2 - 0.024), 0.13, D / 2 + 0.012, body)
  box(W, 0.045, 0.03, 0, 0.13, D / 2 + 0.012, body)
  box(W, 0.045, 0.03, 0, 1.74, D / 2 + 0.012, body)
  c.add(new THREE.CylinderGeometry(0.013, 0.013, 0.55, 8), steel, at(W / 2 - 0.07, 1.0, D / 2 + 0.06))
}
let glassM: THREE.MeshStandardMaterial | null = null
export function clearGlass() {
  return (glassM ??= new THREE.MeshStandardMaterial({ color: '#d6ecf6', transparent: true, opacity: 0.16, roughness: 0.04, metalness: 0.3, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true }))
}

let tillM: THREE.MeshBasicMaterial | null = null
/** till: drawer, touch screen, customer display, receipt printer, scanner and card reader. The screen looks to -z, at the cashier; the customer sees the back. */
export function till(c: Collector, x: number, y: number, z: number, ry = 0) {
  if (ry) {
    const t = new Collector(),
      m = c.place(x, y, z, ry)
    till(t, 0, 0, 0)
    for (const [mat, list] of t.buckets) for (const g of list) c.add(g, mat, m)
    return
  }
  const dark = plain('#1d2024', 0.45, 0.2),
    mid = plain('#3a3f45', 0.5),
    paper = plain('#fbfbf7', 0.8)
  if (!tillM) {
    const [cv, g] = makeCanvas(256, 160)
    g.fillStyle = '#10243a'
    g.fillRect(0, 0, 256, 160)
    g.fillStyle = '#eaf2f8'
    g.fillRect(6, 6, 120, 120)
    g.fillStyle = '#16324c'
    g.font = '700 12px Arial'
    ;['Orcik      120,00', 'Ekmek       15,00', 'Ayran       25,00', 'Peynir      89,90'].forEach((t, i) => g.fillText(t, 12, 26 + i * 20))
    g.fillStyle = '#1f9d55'
    g.fillRect(6, 132, 244, 22)
    g.fillStyle = '#fff'
    g.font = '900 16px Arial'
    g.fillText('TOPLAM  ₺249,90', 60, 149)
    for (let i = 0; i < 12; i++) {
      g.fillStyle = ['#e07a2a', '#2f7fd0', '#c9303a', '#3a9a5a'][i % 4]
      g.fillRect(134 + (i % 3) * 40, 6 + Math.floor(i / 3) * 31, 36, 27)
    }
    const t = new THREE.CanvasTexture(cv)
    t.colorSpace = THREE.SRGBColorSpace
    tillM = new THREE.MeshBasicMaterial({ map: t })
  }
  c.box(0.42, 0.1, 0.4, x, y, z, mid, dark)
  c.box(0.38, 0.06, 0.012, x, y + 0.02, z - 0.205, dark, dark)
  c.cyl(0.025, 0.04, 0.14, x, y + 0.1, z + 0.04, dark, 10)
  c.add(new THREE.BoxGeometry(0.36, 0.25, 0.025), dark, c.place(x, y + 0.34, z + 0.03, 0, 0.22))
  c.add(new THREE.PlaneGeometry(0.33, 0.215), tillM, c.place(x, y + 0.337, z + 0.0155, Math.PI, -0.22))
  // what the customer sees: a small display on a post
  c.cyl(0.012, 0.012, 0.3, x + 0.25, y, z + 0.12, mid, 8)
  c.box(0.2, 0.075, 0.03, x + 0.25, y + 0.3, z + 0.12, dark, dark)
  c.add(new THREE.PlaneGeometry(0.17, 0.05), new THREE.MeshBasicMaterial({ color: '#5fe0b0' }), c.place(x + 0.25, y + 0.337, z + 0.137))
  // receipt printer with its paper
  c.box(0.15, 0.13, 0.19, x - 0.34, y, z, mid, dark)
  const roll = new THREE.PlaneGeometry(0.08, 0.16, 1, 5)
  const a = roll.attributes.position
  for (let k = 0; k < a.count; k++) a.setZ(k, 0.05 * Math.pow(a.getY(k) / 0.16 + 0.5, 2))
  roll.computeVertexNormals()
  c.add(roll, paper, c.place(x - 0.34, y + 0.2, z + 0.02))
  // card reader and hand scanner
  c.add(new THREE.BoxGeometry(0.085, 0.035, 0.17), dark, c.place(x + 0.46, y + 0.045, z + 0.18, 0.2, 0.35))
  c.add(new THREE.BoxGeometry(0.065, 0.003, 0.05), new THREE.MeshBasicMaterial({ color: '#8fd6ff' }), c.place(x + 0.452, y + 0.079, z + 0.135, 0.2, 0.35))
  c.box(0.07, 0.02, 0.09, x - 0.52, y, z + 0.1, dark, dark)
  c.add(new THREE.CylinderGeometry(0.016, 0.02, 0.13, 8), dark, c.place(x - 0.52, y + 0.08, z + 0.1, 0, 0.25))
  c.add(new THREE.BoxGeometry(0.06, 0.045, 0.1), dark, c.place(x - 0.52, y + 0.15, z + 0.12, 0, 0.3))
}

// ---------- painted food textures ----------
const foodC = new Map<string, THREE.MeshStandardMaterial>()
type Brush = (g: CanvasRenderingContext2D, S: number, rnd: () => number) => void
function food(key: string, rough: number, paint: Brush, o: { bump?: number; gloss?: number; S?: number } = {}): THREE.MeshStandardMaterial {
  let m = foodC.get(key)
  if (m) return m
  const S = o.S ?? 256
  const [cv, g] = makeCanvas(S, S)
  paint(g, S, mulberry(key.length * 97 + key.charCodeAt(0)))
  const t = new THREE.CanvasTexture(cv)
  t.colorSpace = THREE.SRGBColorSpace
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.anisotropy = 4
  // a wet or sugared skin reflects like lacquer
  m = o.gloss ? new THREE.MeshPhysicalMaterial({ map: t, roughness: rough, clearcoat: o.gloss, clearcoatRoughness: 0.18 }) : new THREE.MeshStandardMaterial({ map: t, roughness: rough })
  if (o.bump) {
    m.bumpMap = t
    m.bumpScale = o.bump
  }
  foodC.set(key, m)
  return m
}
const blot = (g: CanvasRenderingContext2D, S: number, rnd: () => number, n: number, r0: number, r1: number, cols: string[], alpha = 0.5) => {
  for (let i = 0; i < n; i++) {
    const r = r0 + rnd() * (r1 - r0),
      x = rnd() * S,
      y = rnd() * S
    g.globalAlpha = alpha * (0.4 + rnd() * 0.6)
    g.fillStyle = cols[Math.floor(rnd() * cols.length)]
    // also across the edge, so that the picture repeats without a seam
    for (const dx of [-S, 0, S]) for (const dy of [-S, 0, S]) if (x + dx > -r && x + dx < S + r && y + dy > -r && y + dy < S + r) {
      g.beginPath()
      g.ellipse(x + dx, y + dy, r, r * (0.5 + rnd() * 0.5), rnd() * 3, 0, 7)
      g.fill()
    }
  }
  g.globalAlpha = 1
}
const base = (col: string, f?: Brush): Brush => (g, S, rnd) => {
  g.fillStyle = col
  g.fillRect(0, 0, S, S)
  f?.(g, S, rnd)
}
const MAT = {
  must: () => food('must', 0.3, base('#4f1d10', (g, S, r) => { blot(g, S, r, 90, 6, 34, ['#7a3216', '#36110a', '#652714', '#8f4420'], 0.45); blot(g, S, r, 60, 1, 4, ['#b06a3a', '#e0b890'], 0.25) }), { gloss: 0.9 }),
  pestil: () => food('pestil', 0.5, base('#8a4317', (g, S, r) => { blot(g, S, r, 70, 10, 46, ['#a85c22', '#6a2e0f', '#bb7530'], 0.35); blot(g, S, r, 260, 1, 3, ['#f2dcb4'], 0.35) }), { gloss: 0.35 }),
  meat: () => food('meat', 0.72, base('#6a3319', (g, S, r) => { blot(g, S, r, 120, 4, 18, ['#4a200f', '#8a4a26', '#39170b'], 0.55); blot(g, S, r, 50, 1, 4, ['#3f6a24', '#c9a070'], 0.7) }), { bump: 1.6 }),
  bread: () => food('bread', 0.82, base('#cf9346', (g, S, r) => {
    const gr = g.createLinearGradient(0, 0, 0, S)
    gr.addColorStop(0, '#e6bd7c')
    gr.addColorStop(0.5, '#b8702a')
    gr.addColorStop(1, '#e6bd7c')
    g.fillStyle = gr
    g.fillRect(0, 0, S, S)
    blot(g, S, r, 90, 4, 22, ['#a55e20', '#dcae68', '#8e4c18'], 0.3)
    blot(g, S, r, 200, 1, 3, ['#fbf1dc'], 0.4)
  }), { bump: 0.6 }),
  crumb: () => food('crumb', 0.95, base('#f4e7c6', (g, S, r) => blot(g, S, r, 190, 2, 8, ['#dfc896', '#fff8e6', '#cfae74'], 0.55)), { bump: 1 }),
  simit: () => food('simit', 0.7, base('#9a561a', (g, S, r) => { blot(g, S, r, 50, 6, 26, ['#7c3f10', '#b87228'], 0.45); blot(g, S, r, 620, 2.2, 3.4, ['#f4dca6', '#e3bd78', '#fbeac4'], 1) }), { bump: 1.2 }),
  flat: () => food('flat', 0.75, base('#d79c4a', (g, S, r) => { blot(g, S, r, 60, 5, 22, ['#a8621e', '#8a4712', '#e6bd78'], 0.55); blot(g, S, r, 70, 4, 11, ['#fff2cc', '#f6dd9a'], 0.95); blot(g, S, r, 60, 1, 4, ['#3f7a2c'], 0.9) }), { bump: 1 }),
  syrup: () => food('syrup', 0.25, base('#c07a22', (g, S, r) => { blot(g, S, r, 80, 5, 20, ['#a35c12', '#e0a848', '#8a460c'], 0.5); for (let i = 0; i < 26; i++) { g.fillStyle = i % 2 ? '#8f4e10' : '#e3b05a'; g.globalAlpha = 0.35; g.fillRect(0, (i * S) / 26, S, 2) } g.globalAlpha = 1 }), { gloss: 1 }),
  nut: () => food('nut', 0.8, base('#7c9a34', (g, S, r) => blot(g, S, r, 260, 3, 9, ['#a8c04a', '#5c7a22', '#c9d47a', '#8a7a2a'], 0.85)), { bump: 1 }),
  apple: () => food('apple', 0.3, base('#b81d1f', (g, S, r) => { blot(g, S, r, 40, 8, 34, ['#d8442c', '#8f1218'], 0.4); for (let i = 0; i < 90; i++) { g.globalAlpha = 0.1; g.fillStyle = '#f0b03c'; g.fillRect(r() * S, 0, 1 + r() * 3, S * (0.2 + r() * 0.5)) } g.globalAlpha = 1; blot(g, S, r, 120, 0.8, 1.8, ['#f6dca0'], 0.7) })),
  orange: () => food('orange', 0.5, base('#ee7f12', (g, S, r) => { blot(g, S, r, 30, 12, 40, ['#f59a2a', '#dc6a08'], 0.35); blot(g, S, r, 420, 1, 2, ['#c95a04', '#ffc06a'], 0.5) }), { bump: 0.8 }),
  tomato: () => food('tomato', 0.24, base('#cf2414', (g, S, r) => blot(g, S, r, 40, 12, 44, ['#e4482a', '#a8160c'], 0.35))),
  green: () => food('green', 0.5, base('#2f6b26', (g, S, r) => { for (let i = 0; i < 40; i++) { g.globalAlpha = 0.4; g.fillStyle = i % 2 ? '#5f9a3c' : '#1e4a18'; g.fillRect(r() * S, 0, 2 + r() * 6, S) } g.globalAlpha = 1; blot(g, S, r, 120, 1, 3, ['#8fbf5a'], 0.6) }), { bump: 0.8 }),
  purple: () => food('purple', 0.2, base('#2e1438', (g, S, r) => blot(g, S, r, 30, 12, 44, ['#4c2258', '#1b0a24'], 0.5))),
  lemon: () => food('lemon', 0.45, base('#f2cf22', (g, S, r) => blot(g, S, r, 260, 1, 2.4, ['#d9ac0c', '#fff08a'], 0.6)), { bump: 0.8 }),
  apricot: () => food('apricot', 0.6, base('#ee9a34', (g, S, r) => blot(g, S, r, 50, 10, 40, ['#f6bb62', '#dd6e22', '#e8842c'], 0.4))),
  corn: () => food('corn', 0.4, base('#a87412', (g, S) => {
    for (let y = 0; y < 20; y++) for (let x = 0; x < 12; x++) {
      g.fillStyle = ['#f2c63a', '#e8b224', '#f7d864', (x * 7 + y * 3) % 11 ? '#eebc2c' : '#6a3a10'][(x * 5 + y * 3) % 4]
      g.beginPath()
      g.ellipse(((x + 0.5) * S) / 12, ((y + 0.5) * S) / 20, S / 26, S / 46, 0, 0, 7)
      g.fill()
    }
  }), { bump: 1.6 }),
  chestnut: () => food('chestnut', 0.32, base('#4a1f10', (g, S, r) => { for (let i = 0; i < 60; i++) { g.globalAlpha = 0.3; g.fillStyle = i % 2 ? '#7a3a1c' : '#2c1008'; g.fillRect(r() * S, 0, 1 + r() * 5, S) } g.globalAlpha = 1 })),
  sauce: () => food('sauce', 0.4, base('#a82408', (g, S, r) => { blot(g, S, r, 70, 6, 28, ['#c93c12', '#7e1604', '#d9561c'], 0.5); blot(g, S, r, 40, 1, 5, ['#f2b04a', '#3f7a24'], 0.8) }), { gloss: 0.35 }),
  ball: () => food('ball', 0.55, base('#7d3014', (g, S, r) => { blot(g, S, r, 110, 4, 18, ['#9c3c18', '#5a1f0c', '#b04a20'], 0.5); blot(g, S, r, 60, 1, 4, ['#d9a05a', '#3f6a24'], 0.6) }), { bump: 1 }),
  vine: () => food('vine', 0.45, base('#4c5a1c', (g, S, r) => { blot(g, S, r, 60, 6, 28, ['#6b7a2a', '#343f12'], 0.5); for (let i = 0; i < 14; i++) { g.globalAlpha = 0.35; g.fillStyle = '#9aa650'; g.fillRect(0, r() * S, S, 1.5) } g.globalAlpha = 1 }), { gloss: 0.15 }),
}
/** a lump: a sphere whose skin goes in and out */
const lumpC = new Map<string, THREE.BufferGeometry>()
function lump(seed: number, rough = 0.12, ws = 10, hs = 7) {
  const key = `${seed}|${rough}|${ws}`
  let g = lumpC.get(key)
  if (g) return g
  g = new THREE.SphereGeometry(1, ws, hs)
  const a = g.attributes.position
  for (let i = 0; i < a.count; i++) {
    const x = a.getX(i),
      y = a.getY(i),
      z = a.getZ(i)
    const k = 1 + rough * (Math.sin(x * 5 + seed) * 0.5 + Math.sin(y * 6 + seed * 2.1) * 0.4 + Math.sin(z * 7 + seed * 3.7) * 0.5)
    a.setXYZ(i, x * k, y * k, z * k)
  }
  g.computeVertexNormals()
  lumpC.set(key, g)
  return g
}

// ---------- food ----------
let orcikG: THREE.BufferGeometry[] | null = null
/** orcik: walnuts on a string, dipped again and again in boiled grape must. Hangs down from (x, y, z). */
export function orcik(c: Collector, x: number, y: number, z: number, k = 0) {
  orcikG ??= [0, 1, 2].map((s) => {
    const rnd = mulberry(40 + s)
    const pts: THREE.Vector2[] = [new THREE.Vector2(0.001, -0.43)]
    const n = 7
    for (let i = 0; i < n; i++) {
      const r = 0.021 + rnd() * 0.006,
        y0 = -0.415 + i * 0.053
      pts.push(new THREE.Vector2(r * 0.72, y0), new THREE.Vector2(r, y0 + 0.018), new THREE.Vector2(r * 0.97, y0 + 0.034))
    }
    pts.push(new THREE.Vector2(0.012, -0.04), new THREE.Vector2(0.004, -0.02))
    const g = new THREE.LatheGeometry(pts, 9)
    const a = g.attributes.position
    // not quite straight, and thicker where the must has run down
    for (let i = 0; i < a.count; i++) {
      const q = a.getY(i)
      const th = Math.atan2(a.getZ(i), a.getX(i))
      const b = 1 + 0.16 * Math.sin(th * 2 + q * 60 + s) + 0.12 * Math.sin(th * 3 - q * 90)
      a.setXYZ(i, a.getX(i) * b + Math.sin(q * 9 + s) * 0.006, q, a.getZ(i) * b + Math.cos(q * 7 + s * 2) * 0.004)
    }
    g.computeVertexNormals()
    return g
  })
  c.add(orcikG[k % 3], MAT.must(), c.place(x, y, z, k * 1.7))
  c.cyl(0.0025, 0.0025, 0.03, x, y - 0.025, z, plain('#f6f1e4', 0.9), 4)
}

/** pestil: thin fruit leather, folded and piled; `rolls` adds a few rolled up */
export function pestil(c: Collector, x: number, y: number, z: number, seed = 0, rolls = true) {
  const rnd = mulberry(70 + seed)
  for (let i = 0; i < 7; i++) {
    const g = new THREE.BoxGeometry(0.25, 0.007, 0.19, 8, 1, 5)
    const a = g.attributes.position,
      f = rnd() * 6
    for (let k = 0; k < a.count; k++) a.setY(k, a.getY(k) + Math.sin(a.getX(k) * 22 + f) * 0.0025 + Math.cos(a.getZ(k) * 26 + f) * 0.002 + 0.012 * Math.pow(Math.abs(a.getX(k)) / 0.125, 6) * (i === 6 ? 1 : 0))
    g.computeVertexNormals()
    c.add(g, MAT.pestil(), c.place(x + (rnd() - 0.5) * 0.02, y + 0.006 + i * 0.0095, z + (rnd() - 0.5) * 0.02, (rnd() - 0.5) * 0.16))
  }
  if (!rolls) return
  for (let i = 0; i < 3; i++) {
    const g = new THREE.CylinderGeometry(0.019, 0.019, 0.17, 12)
    c.add(g, MAT.pestil(), c.place(x - 0.06 + i * 0.045, y + 0.092 + (i === 1 ? 0.004 : 0), z, 0.1, Math.PI / 2))
    for (const s of [-1, 1]) c.add(new THREE.TorusGeometry(0.01, 0.003, 5, 12), plain('#3c1808', 0.5), c.place(x - 0.06 + i * 0.045 + s * 0.0085, y + 0.092, z + s * 0.085, 0.1))
  }
}

/** meatball patty */
const kofte = (c: Collector, x: number, y: number, z: number, a: number, k = 0, s = 1) => c.add(lump(k % 4, 0.1), MAT.meat(), c.place(x, y, z, a, 0, 0, 0.058 * s, 0.022 * s, 0.032 * s))

const sprig = (c: Collector, x: number, y: number, z: number, n: number, rnd: () => number, r = 0.05) => {
  const m = plain('#3d8a2c', 0.8)
  for (let i = 0; i < n; i++) c.add(new THREE.ConeGeometry(0.009, 0.018, 3), m, c.place(x + (rnd() - 0.5) * 2 * r, y, z + (rnd() - 0.5) * 2 * r, rnd() * 6, rnd() * 2, rnd() * 2, 1, 0.5, 1))
}

/** a plate of Harput köfte: small balls of bulgur and meat in their sauce */
export function harputPlate(c: Collector, x: number, y: number, z: number, s = 1) {
  const rnd = mulberry(11)
  const cer = plain('#f8f7f2', 0.15)
  const pr = [[0, 0], [0.07, 0], [0.075, 0.008], [0.125, 0.026], [0.128, 0.03], [0.075, 0.014], [0, 0.012]].map(([a, b]) => new THREE.Vector2(a * s, b * s))
  c.add(new THREE.LatheGeometry(pr, 24), cer, c.place(x, y, z))
  c.add(new THREE.CylinderGeometry(0.1 * s, 0.085 * s, 0.006 * s, 20), MAT.sauce(), c.place(x, y + 0.021 * s, z))
  for (let i = 0; i < 13; i++) {
    const a = i * 2.4,
      q = 0.024 * Math.sqrt(i) * s
    c.add(lump(i % 4, 0.07, 9, 6), MAT.ball(), c.place(x + Math.cos(a) * q, y + (0.034 + (i < 4 ? 0.014 : 0)) * s, z + Math.sin(a) * q, a, 0, 0, 0.019 * s, 0.017 * s, 0.019 * s))
  }
  sprig(c, x, y + 0.062 * s, z, 9, rnd, 0.05 * s)
}

let loafG: THREE.BufferGeometry | null = null
/** Turkish loaf, pointed at the ends and cut along the top */
export function loaf(c: Collector, x: number, y: number, z: number, a = 0, s = 1) {
  if (!loafG) {
    loafG = new THREE.SphereGeometry(1, 20, 12)
    const p = loafG.attributes.position
    for (let i = 0; i < p.count; i++) {
      const px = p.getX(i),
        py = p.getY(i),
        pz = p.getZ(i)
      const cut = py > 0.3 ? 0.13 * Math.exp(-Math.pow(pz * 6, 2)) * (Math.abs(px) < 0.75 ? 1 : 0) : 0
      const lip = py > 0.3 ? 0.07 * Math.exp(-Math.pow((Math.abs(pz) - 0.3) * 7, 2)) * (Math.abs(px) < 0.75 ? 1 : 0) : 0
      p.setXYZ(i, px * 0.17, Math.max(-0.45, py - cut + lip) * 0.055, pz * 0.058)
    }
    loafG.computeVertexNormals()
  }
  c.add(loafG, MAT.bread(), c.place(x, y + 0.026 * s, z, a, 0, 0, s, s, s))
}

/** half a loaf filled with köfte, tomato, onion and parsley, in a paper sleeve */
export function kofteEkmek(c: Collector, x: number, y: number, z: number, a = 0) {
  const rnd = mulberry(5)
  const ca = Math.cos(a),
    sa = Math.sin(a)
  const at = (px: number, pz: number): [number, number] => [x + px * ca + pz * sa, z - px * sa + pz * ca]
  const half = new THREE.SphereGeometry(1, 18, 7, 0, Math.PI * 2, 0, Math.PI / 2)
  c.add(half, MAT.bread(), c.place(x, y + 0.03, z, a, Math.PI, 0, 0.13, 0.03, 0.052))
  c.add(new THREE.CircleGeometry(1, 20), MAT.crumb(), c.place(x, y + 0.031, z, a, -Math.PI / 2, 0, 0.126, 0.049, 1))
  c.add(half, MAT.bread(), c.place(...([at(0, -0.02)[0], y + 0.062, at(0, -0.02)[1]] as [number, number, number]), a, -0.38, 0, 0.13, 0.042, 0.052))
  for (let i = 0; i < 4; i++) {
    const [px, pz] = at(-0.08 + i * 0.053, 0.014)
    kofte(c, px, y + 0.05, pz, a + 1.4, i, 0.8)
    const [tx, tz] = at(-0.06 + i * 0.05, 0.036)
    c.add(new THREE.CylinderGeometry(0.02, 0.02, 0.004, 12), MAT.tomato(), c.place(tx, y + 0.046, tz, a, 0.9))
    c.add(new THREE.TorusGeometry(0.014, 0.002, 5, 12), plain('#f2e6f0', 0.5), c.place(tx + 0.01, y + 0.056, tz, a, 0.5))
  }
  const [sx, sz] = at(0, 0.03)
  sprig(c, sx, y + 0.062, sz, 8, rnd, 0.05)
  const wrap = new THREE.CylinderGeometry(0.062, 0.056, 0.13, 14, 1, true, 0, Math.PI * 1.5)
  const [wx, wz] = at(-0.07, 0)
  c.add(wrap, sheet('#f5f2ea'), c.place(wx, y + 0.045, wz, a, 0, Math.PI / 2, 0.75, 1, 0.95))
}
const sheetC = new Map<string, THREE.MeshStandardMaterial>()
function sheet(col: string) {
  let m = sheetC.get(col)
  if (!m) sheetC.set(col, (m = new THREE.MeshStandardMaterial({ color: col, roughness: 0.85, side: THREE.DoubleSide })))
  return m
}

/** charcoal grill with köfte and skewers; w x d at (x, z), top of the counter at y */
export function grill(c: Collector, x: number, y: number, z: number, w = 1.0, d = 0.5, bare = false) {
  const dark = plain('#1e2022', 0.6, 0.4),
    bar = plain('#8d9296', 0.35, 0.8),
    ember = new THREE.MeshStandardMaterial({ color: '#2a0d06', emissive: '#ff4a10', emissiveIntensity: 0.9, roughness: 1 }),
    ash = plain('#4a4643', 1)
  c.box(w, 0.13, d, x, y, z, dark, ash)
  const rnd = mulberry(8)
  for (let i = 0; i < 34; i++) c.add(lump(i % 4, 0.25, 6, 4), i % 3 ? ember : ash, c.place(x + (rnd() - 0.5) * (w - 0.1), y + 0.133, z + (rnd() - 0.5) * (d - 0.1), rnd() * 6, 0, 0, 0.032, 0.016, 0.026))
  for (const s of [-1, 1]) c.box(w, 0.04, 0.02, x, y + 0.13, z + (s * d) / 2, dark, dark)
  for (let i = 0; i < Math.floor(w / 0.045); i++) c.add(new THREE.BoxGeometry(0.006, 0.006, d), bar, c.place(x - w / 2 + 0.03 + i * 0.045, y + 0.172, z))
  if (bare) return
  for (let i = 0; i < 12; i++) kofte(c, x - w * 0.42 + (i % 6) * 0.12, y + 0.195, z - 0.11 + Math.floor(i / 6) * 0.19, 1.5 + (rnd() - 0.5) * 0.4, i, 1.15)
  for (let k = 0; k < 2; k++) {
    const sx = x + w * 0.31 + k * 0.1
    c.add(new THREE.BoxGeometry(0.008, 0.003, d + 0.2), bar, c.place(sx, y + 0.19, z + 0.05))
    for (let i = 0; i < 6; i++) c.add(lump(i % 4, 0.12, 8, 6), i % 2 ? (i % 4 === 1 ? MAT.tomato() : MAT.green()) : MAT.meat(), c.place(sx, y + 0.195, z - 0.17 + i * 0.062, i, 0, 0, 0.024, 0.018, 0.026))
  }
}

/** copper tray of syrupy pastry rolls with pistachio */
export function tatliTray(c: Collector, x: number, y: number, z: number, r = 0.36, kind = 0) {
  const cop = plain('#b87333', 0.28, 0.85)
  const pr = [[0, 0], [r * 0.95, 0], [r, 0.05], [r * 1.03, 0.055], [r * 0.97, 0.05], [r * 0.93, 0.012], [0, 0.012]].map(([a, b]) => new THREE.Vector2(a, b))
  c.add(new THREE.LatheGeometry(pr, 28), cop, c.place(x, y, z))
  const nut = new THREE.CylinderGeometry(0.02, 0.02, 0.003, 8)
  if (kind) {
    // diamonds, cut edge to edge
    for (let i = -4; i <= 4; i++)
      for (let j = -4; j <= 4; j++) {
        const px = (i + j) * 0.052,
          pz = (i - j) * 0.036
        if (Math.hypot(px, pz) > r - 0.06) continue
        const g = new THREE.CylinderGeometry(0.046, 0.05, 0.036, 4)
        c.add(g, MAT.syrup(), c.place(x + px, y + 0.03, z + pz, 0, 0, 0, 1, 1, 0.68))
        c.add(nut, MAT.nut(), c.place(x + px, y + 0.049, z + pz))
      }
  } else {
    for (let ring = 0; ring < 3; ring++) {
      const q = r - 0.075 - ring * 0.1,
        n = Math.floor((q * 6.28) / 0.062)
      for (let i = 0; i < n; i++) {
        const a = (i / n) * 6.283
        c.add(new THREE.CylinderGeometry(0.023, 0.023, 0.085, 9), MAT.syrup(), c.place(x + Math.sin(a) * q, y + 0.036, z + Math.cos(a) * q, a, Math.PI / 2))
        c.add(nut, MAT.nut(), c.place(x + Math.sin(a) * (q + 0.043), y + 0.036, z + Math.cos(a) * (q + 0.043), a, Math.PI / 2))
      }
    }
  }
}

/** simit with sesame */
export function simit(c: Collector, x: number, y: number, z: number, tilt = 0, a = 0) {
  const g = new THREE.TorusGeometry(0.068, 0.02, 8, 20)
  const uv = g.attributes.uv
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 3, uv.getY(i))
  const p = g.attributes.position
  // the twist of the two strands
  for (let i = 0; i < p.count; i++) {
    const th = Math.atan2(p.getY(i), p.getX(i)),
      r = Math.hypot(p.getX(i), p.getY(i))
    const k = 1 + (0.09 * Math.sin(th * 9 + p.getZ(i) * 90) * (r - 0.05)) / 0.04
    p.setXY(i, p.getX(i) * k, p.getY(i) * k)
  }
  g.computeVertexNormals()
  c.add(g, MAT.simit(), c.place(x, y, z, a, Math.PI / 2 + tilt))
}
/** round flat bread with cheese */
export function flatBread(c: Collector, x: number, y: number, z: number, r = 0.2, k = 0) {
  const g = new THREE.CylinderGeometry(r, r * 0.97, 0.024, 22)
  c.add(g, MAT.flat(), c.place(x, y + 0.012, z, k * 1.3))
  const rim = new THREE.TorusGeometry(r * 0.94, 0.016, 7, 26)
  c.add(rim, MAT.bread(), c.place(x, y + 0.022, z, 0, Math.PI / 2))
}
/** stuffed rolls in a copper pot */
export function dolmaPot(c: Collector, x: number, y: number, z: number, k: number) {
  const cop = plain('#b87333', 0.28, 0.85)
  const pr = [[0, 0], [0.19, 0], [0.22, 0.03], [0.25, 0.16], [0.265, 0.165], [0.24, 0.155], [0.215, 0.1], [0, 0.1]].map(([a, b]) => new THREE.Vector2(a, b))
  c.add(new THREE.LatheGeometry(pr, 24), cop, c.place(x, y, z))
  for (const s of [-1, 1]) c.add(new THREE.TorusGeometry(0.035, 0.007, 6, 12, Math.PI), cop, c.place(x + s * 0.255, y + 0.12, z, 0, s * -0.1, s * -1.2))
  const m = k === 0 ? MAT.sauce() : k === 1 ? MAT.crumb() : MAT.vine()
  // laid in rings, side by side, a few on top
  for (const [n, r, h] of [[15, 0.17, 0.115], [9, 0.1, 0.122], [4, 0.045, 0.128], [7, 0.085, 0.158]])
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.283 + r * 9
      c.add(lump(i % 4, 0.07, 8, 6), m, c.place(x + Math.sin(a) * r, y + h, z + Math.cos(a) * r, a + (i % 3) * 0.14, 0, 0, 0.029, 0.026, 0.046))
    }
  sprig(c, x, y + 0.186, z, 6, mulberry(k + 2), 0.06)
}
/** coffee pots in hot sand, cups on saucers */
export function cezve(c: Collector, x: number, y: number, z: number, a = 0) {
  const cop = plain('#b87333', 0.22, 0.9)
  const pr = [[0, 0], [0.05, 0], [0.056, 0.02], [0.04, 0.07], [0.036, 0.08], [0.047, 0.1], [0.043, 0.1], [0.033, 0.082], [0, 0.08]].map(([q, b]) => new THREE.Vector2(q, b))
  c.add(new THREE.LatheGeometry(pr, 16), cop, c.place(x, y, z))
  c.add(new THREE.CylinderGeometry(0.034, 0.034, 0.004, 14), plain('#3a1f10', 0.5), c.place(x, y + 0.084, z))
  c.add(new THREE.CylinderGeometry(0.005, 0.008, 0.17, 8), plain('#5a3418', 0.5), c.place(x + Math.sin(a) * 0.125, y + 0.115, z + Math.cos(a) * 0.125, a, Math.PI / 2 - 0.22))
}
export function cup(c: Collector, x: number, y: number, z: number, tea = false) {
  if (tea) {
    const pr = [[0, 0.004], [0.017, 0.004], [0.022, 0.02], [0.016, 0.04], [0.024, 0.075]].map(([q, b]) => new THREE.Vector2(q, b))
    c.add(new THREE.LatheGeometry(pr, 12), plain('#a8320f', 0.08), c.place(x, y, z))
    c.add(new THREE.CylinderGeometry(0.0235, 0.0235, 0.002, 12), plain('#7c1e08', 0.1), c.place(x, y + 0.07, z))
  } else {
    const pr = [[0, 0.004], [0.018, 0.004], [0.03, 0.025], [0.032, 0.05], [0.029, 0.05], [0.026, 0.025], [0, 0.04]].map(([q, b]) => new THREE.Vector2(q, b))
    c.add(new THREE.LatheGeometry(pr, 12), plain('#f8f7f2', 0.15), c.place(x, y, z))
    c.add(new THREE.CylinderGeometry(0.028, 0.028, 0.003, 12), plain('#2e160a', 0.35), c.place(x, y + 0.043, z))
    c.add(new THREE.TorusGeometry(0.012, 0.003, 5, 10), plain('#f8f7f2', 0.15), c.place(x + 0.034, y + 0.028, z))
  }
  c.add(new THREE.CylinderGeometry(0.048, 0.032, 0.007, 16), plain('#f8f7f2', 0.15), c.place(x, y + 0.003, z))
}
/** a bunch of flowers in a bucket: open blooms with a ring of petals */
export function flowers(c: Collector, x: number, y: number, z: number, col: string, k = 0) {
  const green = plain('#3f7a3a', 0.85),
    petal = plain(col, 0.75),
    heart = plain(k === 1 ? '#6a4416' : '#f0c23a', 0.8)
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4 + k,
      q = 0.05 * Math.sqrt(i),
      px = x + Math.cos(a) * q * 1.15,
      pz = z + Math.sin(a) * q * 1.15,
      py = y + 0.47 - q * 0.35 + (i % 2) * 0.03
    c.cyl(0.005, 0.005, py - y - 0.2, x + Math.cos(a) * q * 0.9, y + 0.2, z + Math.sin(a) * q * 0.9, green, 5)
    const lean = 0.35 + q * 3
    for (const [n, r, t] of [[7, 0.03, 0.35], [5, 0.017, 0.8]])
      for (let j = 0; j < n; j++) {
        const b = (j / n) * 6.283
        const m = c.place(px, py, pz, Math.atan2(Math.cos(a), Math.sin(a)), lean).multiply(new THREE.Matrix4().makeRotationY(b)).multiply(new THREE.Matrix4().makeRotationX(-t).setPosition(0, 0.004, r))
        c.add(lump(0, 0, 6, 4), petal, m.multiply(new THREE.Matrix4().makeScale(0.014, 0.005, 0.022)))
      }
    c.add(lump(0, 0, 7, 5), heart, c.place(px, py + 0.008, pz, 0, 0, 0, 0.011, 0.009, 0.011))
  }
  for (let i = 0; i < 6; i++) c.add(lump(1, 0, 6, 4), green, c.place(x + Math.sin(i * 1.05) * 0.085, y + 0.3, z + Math.cos(i * 1.05) * 0.085, i * 1.05, -0.7, 0, 0.016, 0.004, 0.05))
}
/** paper cone filled with roasted chestnuts, standing in a rack */
export function chestnutCone(c: Collector, x: number, y: number, z: number, k: number) {
  c.add(new THREE.ConeGeometry(0.05, 0.17, 12, 1, true).rotateX(Math.PI).translate(0, 0.085, 0), sheet('#e6d3a8'), c.place(x, y, z, k))
  c.add(new THREE.TorusGeometry(0.038, 0.004, 5, 14), plain('#b9bec2', 0.3, 0.8), c.place(x, y + 0.12, z, 0, Math.PI / 2))
  for (const s of [-1, 1]) c.cyl(0.003, 0.003, 0.12, x + s * 0.038, y, z, plain('#b9bec2', 0.3, 0.8), 5)
  for (let i = 0; i < 5; i++) chestnut(c, x + Math.cos(i * 1.3) * (i ? 0.024 : 0), y + 0.168 + (i ? 0 : 0.014), z + Math.sin(i * 1.3) * (i ? 0.024 : 0), i + k)
}
export function cornCob(c: Collector, x: number, y: number, z: number, a = 0) {
  const g = new THREE.CapsuleGeometry(0.026, 0.13, 5, 12)
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const k = 1 - 0.28 * Math.max(0, p.getY(i) / 0.09)
    p.setX(i, p.getX(i) * k)
    p.setZ(i, p.getZ(i) * k)
  }
  g.computeVertexNormals()
  c.add(g, MAT.corn(), c.place(x, y, z, a, Math.PI / 2))
  for (let i = 0; i < 3; i++) c.add(new THREE.ConeGeometry(0.018, 0.13, 4), plain('#8fa83c', 0.8), c.place(x - Math.sin(a) * 0.1 + Math.cos(a) * (i - 1) * 0.02, y - 0.006, z - Math.cos(a) * 0.1, a + (i - 1) * 0.35, -Math.PI / 2, 0, 1, 1, 0.3))
}
export const chestnut = (c: Collector, x: number, y: number, z: number, k: number) => {
  c.add(lump(k % 4, 0.06, 9, 6), MAT.chestnut(), c.place(x, y, z, k * 2.1, 0.3, 0, 0.033, 0.02, 0.029))
  // the slit, burst open over the fire
  if (k % 2) c.add(new THREE.SphereGeometry(1, 6, 4), MAT.crumb(), c.place(x, y + 0.014, z, k * 2.1, 0.3, 0, 0.022, 0.008, 0.006))
}

// ---------- greengrocer ----------
export type Fruit = 'apple' | 'orange' | 'tomato' | 'cucumber' | 'aubergine' | 'lemon' | 'apricot' | 'grape'
const fruitG = new Map<string, THREE.BufferGeometry>()
function fruitGeo(k: Fruit, lite: boolean) {
  const key = k + lite
  let g = fruitG.get(key)
  if (g) return g
  const a = lite ? 7 : 12,
    b = lite ? 5 : 8
  if (k === 'cucumber' || k === 'aubergine') {
    g = new THREE.CapsuleGeometry(k === 'cucumber' ? 0.019 : 0.027, k === 'cucumber' ? 0.13 : 0.1, lite ? 2 : 4, lite ? 6 : 10).rotateZ(Math.PI / 2)
    const p = g.attributes.position
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i)
      if (k === 'aubergine') {
        const q = 1 + 0.35 * clamp01(x / 0.08 + 0.3)
        p.setY(i, p.getY(i) * q)
        p.setZ(i, p.getZ(i) * q)
      }
      p.setZ(i, p.getZ(i) + x * x * 1.4)
    }
  } else {
    const r = k === 'grape' ? 0.013 : k === 'apricot' ? 0.026 : 0.038
    g = new THREE.SphereGeometry(r, a, b)
    const p = g.attributes.position
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i) / r,
        q = Math.hypot(p.getX(i), p.getZ(i)) / r
      if (k === 'apple' || k === 'tomato' || k === 'apricot') p.setY(i, (y - (y > 0 ? (k === 'apple' ? 0.42 : 0.24) : 0.2) * Math.sign(y) * Math.exp(-q * q * 7)) * r * (k === 'tomato' ? 0.82 : 0.95))
      if (k === 'tomato') {
        const th = Math.atan2(p.getZ(i), p.getX(i)),
          w = 1 + 0.04 * Math.cos(th * 5)
        p.setX(i, p.getX(i) * w)
        p.setZ(i, p.getZ(i) * w)
      }
      if (k === 'lemon') p.setX(i, p.getX(i) * (1.15 + 0.3 * Math.pow(Math.abs(p.getX(i)) / r, 6)))
    }
  }
  g.computeVertexNormals()
  fruitG.set(key, g)
  return g
}
const FM: Record<Fruit, () => THREE.Material> = { apple: MAT.apple, orange: MAT.orange, tomato: MAT.tomato, cucumber: MAT.green, aubergine: MAT.purple, lemon: MAT.lemon, apricot: MAT.apricot, grape: MAT.purple }

/** a slatted crate heaped with fruit, tipped to the buyer (+z). `lite` for the street, where hundreds may be in view. */
export function crate(c: Collector, x: number, y: number, z: number, ry: number, k: Fruit, o: { w?: number; d?: number; tilt?: number; lite?: boolean; seed?: number } = {}) {
  const w = o.w ?? 0.5,
    d = o.d ?? 0.34,
    h = 0.14,
    lite = o.lite ?? coarse()
  const rnd = mulberry(30 + (o.seed ?? 0))
  const wood = plain('#c9a26a', 0.85),
    dark = plain('#8f6a3c', 0.9)
  const root = c.place(x, y, z, ry, o.tilt ?? 0)
  const box = (bw: number, bh: number, bd: number, px: number, py: number, pz: number, m: THREE.Material) => c.add(new THREE.BoxGeometry(bw, bh, bd), m, new THREE.Matrix4().makeTranslation(px, py + bh / 2, pz).premultiply(root))
  box(w, 0.012, d, 0, 0, 0, dark)
  for (let i = 0; i < (lite ? 1 : 2); i++) {
    const sh = lite ? 0.12 : 0.052,
      sy = 0.012 + i * 0.066
    for (const s of [-1, 1]) {
      box(w, sh, 0.01, 0, sy, (s * d) / 2, wood)
      box(0.01, sh, d, (s * w) / 2, sy, 0, wood)
    }
  }
  if (!lite) for (const a of [-1, 1]) for (const b of [-1, 1]) box(0.022, h + 0.01, 0.022, a * (w / 2 - 0.015), 0, b * (d / 2 - 0.015), dark)
  const g = fruitGeo(k, lite),
    m = FM[k]()
  const long = k === 'cucumber' || k === 'aubergine'
  const sx = k === 'grape' ? 0.024 : k === 'apricot' ? 0.05 : long ? (k === 'cucumber' ? 0.17 : 0.17) : 0.074,
    sz = k === 'grape' ? 0.024 : k === 'apricot' ? 0.05 : long ? (k === 'cucumber' ? 0.039 : 0.062) : 0.074
  const nx = Math.max(1, Math.floor((w - 0.02) / sx)),
    nz = Math.max(1, Math.floor((d - 0.02) / sz))
  const items: [Flat, THREE.Matrix4][] = []
  // a full bed below the rim, a second layer in the hollows
  box(w - 0.02, 0.06, d - 0.02, 0, 0.012, 0, dark)
  for (let l = 0; l < 2; l++)
    for (let i = 0; i < nx - l; i++)
      for (let j = 0; j < nz - l; j++) {
        if (l && rnd() < 0.2) continue
        const px = (i - (nx - 1 - l) / 2) * sx + (rnd() - 0.5) * sx * 0.16,
          pz = (j - (nz - 1 - l) / 2) * sz + (rnd() - 0.5) * sz * 0.16,
          py = 0.108 + l * sz * 0.66 + rnd() * 0.006
        const e = new THREE.Euler(long ? rnd() * 0.3 : rnd() * 0.9, long ? (rnd() - 0.5) * 0.3 : rnd() * 6, long ? 0 : rnd() * 0.7)
        items.push([flat([g]), new THREE.Matrix4().makeRotationFromEuler(e).setPosition(px, py, pz).premultiply(root)])
        if (!lite && k === 'aubergine') c.add(new THREE.SphereGeometry(0.0225, 7, 5), plain('#4f7a34', 0.8), new THREE.Matrix4().makeRotationFromEuler(e).multiply(new THREE.Matrix4().makeTranslation(-0.062, 0, 0.004)).setPosition(new THREE.Vector3(-0.062, 0, 0.006).applyEuler(e).add(new THREE.Vector3(px, py, pz))).premultiply(root))
        if (!lite && (k === 'apple' || k === 'tomato') && l) c.add(new THREE.ConeGeometry(k === 'apple' ? 0.003 : 0.014, k === 'apple' ? 0.02 : 0.005, 5), plain(k === 'apple' ? '#5a3a1c' : '#3f7a2a', 0.8), new THREE.Matrix4().makeRotationFromEuler(e).multiply(new THREE.Matrix4().makeTranslation(0, k === 'apple' ? 0.034 : 0.03, 0)).setPosition(new THREE.Vector3(0, k === 'apple' ? 0.034 : 0.03, 0).applyEuler(e).add(new THREE.Vector3(px, py, pz))).premultiply(root))
      }
  many(c, m, items)
}
/** a heap of fruit in a round basket */
export function basket(c: Collector, x: number, y: number, z: number, k: Fruit, r = 0.25) {
  const w = plain('#a8763c', 0.9)
  const pr = [[0, 0], [r * 0.8, 0], [r, 0.09], [r * 1.05, 0.095], [r * 0.95, 0.085], [0, 0.07]].map(([a, b]) => new THREE.Vector2(a, b))
  c.add(new THREE.LatheGeometry(pr, 20), w, c.place(x, y, z))
  const g = fruitGeo(k, k === 'grape'),
    m = FM[k](),
    s = k === 'grape' ? 0.026 : k === 'apricot' ? 0.051 : 0.074
  for (let l = 0; l < 3; l++) {
    const q = r * (0.9 - l * 0.28),
      n = Math.floor(Math.pow(q / (s * 0.52), 2) * 0.8)
    for (let i = 0; i < n; i++) {
      const a = i * 2.4 + l,
        t = q * Math.sqrt((i + 0.4) / n)
      c.add(g, m, c.place(x + Math.cos(a) * t, y + 0.095 + l * s * 0.62 + (1 - t / q) * s * 0.25, z + Math.sin(a) * t, a, (i % 5) * 0.3))
    }
  }
}
