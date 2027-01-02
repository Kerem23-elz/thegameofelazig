import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

/**
 * Things people hold: one small mesh each, painted with vertex colours so that all of them share a material.
 * Modelled upright round the middle of the fist (y up, z away from the body) and then laid into the space of the forearm.
 */
export type PropName = 'food' | 'cup' | 'kofte' | 'durum' | 'simit' | 'ekmek' | 'cay' | 'ayran' | 'sise' | 'kutu' | 'poset' | 'ilac' | 'giysi' | 'tabak' | 'tatli' | 'kulah' | 'misir' | 'orcik' | 'tarayici' | 'para' | 'telefon' | 'davul' | 'mum'

const c0 = new THREE.Color()
let seed = 7
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
/** one painted part; `wob` breaks the colour up, `bump` the surface */
function part(g: THREE.BufferGeometry, hex: string, wob = 0.06, bump = 0): THREE.BufferGeometry {
  const n = g.index ? g.toNonIndexed() : g
  n.deleteAttribute('uv')
  const P = n.attributes.position
  const C = new Float32Array(P.count * 3)
  c0.set(hex)
  if (bump) {
    for (let i = 0; i < P.count; i++) {
      const x = P.getX(i), y = P.getY(i), z = P.getZ(i)
      const k = 1 + bump * (Math.sin(x * 310 + z * 190) * Math.sin(y * 270 + x * 120) + 0.5 * Math.sin(y * 610 - z * 430))
      P.setXYZ(i, x * k, y * (1 + (k - 1) * 0.4), z * k)
    }
    n.computeVertexNormals()
  }
  for (let i = 0; i < P.count; i++) {
    const k = 1 + wob * (Math.sin(P.getX(i) * 420 + P.getY(i) * 260) + Math.sin(P.getZ(i) * 380 - P.getY(i) * 170))
    C.set([c0.r * k, c0.g * k, c0.b * k], i * 3)
  }
  n.setAttribute('color', new THREE.BufferAttribute(C, 3))
  return n
}
const lathe = (pts: number[][], seg = 18) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg)
const at = (g: THREE.BufferGeometry, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) => g.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x, y, z)
const ball = (r: number, sx: number, sy: number, sz: number) => new THREE.SphereGeometry(r, 12, 8).scale(sx, sy, sz)
const paper = (r0: number, r1: number, h: number, hex = '#f1ece0') => part(new THREE.CylinderGeometry(r1, r0, h, 14, 3, true).translate(0, 0, 0), hex, 0.03, 0.035)

const MAKE: Record<Exclude<PropName, 'food' | 'cup'>, () => THREE.BufferGeometry[]> = {
  // half a loaf, köfte, tomato and parsley between the crusts, the lower end wrapped in paper
  kofte: () => {
    const out = [-1, 1].map((s) => part(new THREE.CapsuleGeometry(0.03, 0.115, 6, 14).scale(0.62, 1, 1).rotateZ(s * 0.06).translate(s * 0.0175, 0.045, 0), '#c98a45', 0.1, 0.03))
    for (let i = 0; i < 4; i++) out.push(part(at(ball(0.02, 0.7, 0.85, 1.35), 0, 0.012 + i * 0.03, 0.006, 0, 0, i), '#5b2f1b', 0.2, 0.06))
    for (let i = 0; i < 5; i++) out.push(part(at(new THREE.CylinderGeometry(0.019, 0.019, 0.004, 12), 0.003 * (i % 2 ? 1 : -1), 0.018 + i * 0.026, 0.018, 0.2, 0, 1.5), '#cf3a24', 0.1))
    for (let i = 0; i < 14; i++) out.push(part(at(new THREE.PlaneGeometry(0.014, 0.016, 2, 2), (rnd() - 0.5) * 0.012, 0.01 + rnd() * 0.12, 0.03 + rnd() * 0.008, rnd(), rnd() * 3, rnd()), i % 3 ? '#4f8a36' : '#f0ead8', 0.2))
    out.push(paper(0.041, 0.047, 0.1).translate(0, -0.014, 0))
    return out
  },
  durum: () => [part(new THREE.CapsuleGeometry(0.023, 0.15, 6, 14).translate(0, 0.035, 0), '#dcb987', 0.14, 0.05), part(at(ball(0.018, 1, 0.5, 1), 0, 0.124, 0), '#7a3a20', 0.3, 0.1), part(at(ball(0.008, 1, 1, 1), 0.006, 0.13, 0.006), '#cf3a24'), part(at(ball(0.008, 1, 1, 1), -0.008, 0.129, 0), '#4f8a36'), paper(0.025, 0.029, 0.1, '#d9dde0').translate(0, -0.008, 0)],
  simit: () => {
    const g = new THREE.TorusGeometry(0.056, 0.0165, 10, 34)
    const P = g.attributes.position
    for (let i = 0; i < P.count; i++) {
      const a = Math.atan2(P.getY(i), P.getX(i)), k = 1 + 0.06 * Math.sin(a * 11 + P.getZ(i) * 90)
      P.setXYZ(i, P.getX(i) * k, P.getY(i) * k, P.getZ(i) * (1 + 0.12 * Math.sin(a * 11)))
    }
    g.computeVertexNormals()
    const out = [part(g.translate(0, 0.055, 0.01), '#9a5a22', 0.14)]
    for (let i = 0; i < 90; i++) {
      const a = rnd() * 6.283, b = rnd() * 6.283
      out.push(part(at(new THREE.TetrahedronGeometry(0.0026), Math.cos(a) * (0.056 + 0.0168 * Math.cos(b)), 0.055 + Math.sin(a) * (0.056 + 0.0168 * Math.cos(b)), 0.01 + 0.0168 * Math.sin(b)), '#efdcb0', 0.1))
    }
    return out
  },
  ekmek: () => {
    const out = [part(lathe([[0.001, -0.14], [0.026, -0.125], [0.043, -0.08], [0.05, 0], [0.043, 0.08], [0.026, 0.125], [0.001, 0.14]], 20).scale(1, 1, 0.8).translate(0, 0.05, 0.035), '#c58440', 0.14, 0.02)]
    for (let i = -1; i < 2; i++) out.push(part(at(ball(0.02, 0.45, 1.25, 0.3), 0.004, 0.05 + i * 0.062, 0.073, 0, 0, 0.5), '#edcf9a', 0.08))
    out.push(paper(0.055, 0.056, 0.13).scale(1, 1, 0.85).translate(0, 0.0, 0.035))
    return out
  },
  // thin-waisted glass on its saucer
  cay: () => [
    part(lathe([[0.001, -0.044], [0.021, -0.044], [0.023, -0.03], [0.018, -0.008], [0.0205, 0.012], [0.025, 0.026], [0.001, 0.0262]]), '#8a2206', 0.05),
    part(lathe([[0.0255, 0.024], [0.0268, 0.043], [0.0255, 0.043], [0.0245, 0.026]]), '#dfe9ec', 0.02),
    part(lathe([[0.001, -0.05], [0.03, -0.05], [0.05, -0.041], [0.05, -0.0385], [0.03, -0.0465], [0.001, -0.0465]], 26), '#f4efe4', 0.02),
    part(lathe([[0.0488, -0.0405], [0.0505, -0.039], [0.0488, -0.038]], 26), '#b3242c', 0),
  ],
  ayran: () => [
    part(lathe([[0.001, -0.05], [0.032, -0.05], [0.037, -0.02], [0.036, 0.02], [0.041, 0.05], [0.038, 0.05], [0.034, 0.036]], 22), '#b4672f', 0.12, 0.012),
    part(ball(0.0365, 1, 0.42, 1).translate(0, 0.042, 0), '#fbfaf4', 0.03, 0.05),
    part(new THREE.TorusGeometry(0.022, 0.0035, 6, 16, Math.PI).rotateZ(-Math.PI / 2).translate(0.036, 0, 0), '#9a5526'),
  ],
  sise: () => [
    part(lathe([[0.001, -0.09], [0.029, -0.09], [0.031, -0.07], [0.0285, -0.05], [0.031, -0.03], [0.031, 0.045], [0.022, 0.078], [0.0125, 0.096], [0.0125, 0.104]]), '#bfe2f0', 0.04),
    part(new THREE.CylinderGeometry(0.0315, 0.0315, 0.05, 20, 1, true).translate(0, 0.012, 0), '#2468b0', 0.02),
    part(new THREE.CylinderGeometry(0.0318, 0.0318, 0.014, 20, 1, true).translate(0, 0.014, 0), '#ffffff', 0),
    part(new THREE.CylinderGeometry(0.0142, 0.0142, 0.016, 16).translate(0, 0.108, 0), '#2468b0', 0.02),
  ],
  kutu: () => [
    part(lathe([[0.001, -0.06], [0.025, -0.06], [0.0325, -0.052], [0.0325, 0.046], [0.026, 0.057]]), '#a8141c', 0.03),
    part(lathe([[0.001, 0.055], [0.0245, 0.055], [0.0262, 0.0585], [0.027, 0.057]]), '#c9ced2', 0.02),
    part(new THREE.CylinderGeometry(0.0329, 0.0329, 0.016, 20, 1, true).translate(0, -0.004, 0), '#f4f0ea', 0.02),
    part(at(new THREE.TorusGeometry(0.006, 0.0015, 5, 10), 0.003, 0.058, 0, Math.PI / 2), '#dfe3e6'),
  ],
  // carrier bag hanging from the fingers: origin at the handles
  poset: () => {
    const g = new THREE.BoxGeometry(0.28, 0.3, 0.13, 10, 10, 4)
    const P = g.attributes.position
    for (let i = 0; i < P.count; i++) {
      const y = P.getY(i), k = (y + 0.15) / 0.3
      const pinch = 1 - 0.5 * k ** 3, full = 1 + 0.14 * Math.sin(k * Math.PI)
      P.setXYZ(i, P.getX(i) * pinch * full + Math.sin(y * 60 + P.getZ(i) * 40) * 0.006, y, P.getZ(i) * (1 - 0.72 * k ** 2) * full + Math.sin(P.getX(i) * 55 + y * 38) * 0.008)
    }
    g.computeVertexNormals()
    const out = [part(g.translate(0, -0.25, 0), '#f3f3f0', 0.03)]
    for (const s of [-1, 1]) out.push(part(new THREE.TorusGeometry(0.052, 0.006, 5, 14, Math.PI).scale(1, 1.5, 1).translate(0, -0.1, s * 0.018), '#f3f3f0', 0.03))
    out.push(part(new THREE.BoxGeometry(0.2, 0.09, 0.158).translate(0, -0.27, 0), '#c4232b', 0.02))
    return out
  },
  ilac: () => [part(new THREE.BoxGeometry(0.05, 0.11, 0.075).translate(0, 0.02, 0.02), '#fbfbf9', 0.01), part(new THREE.BoxGeometry(0.0512, 0.03, 0.0762).translate(0, -0.012, 0.02), '#1f9d55', 0.01), part(new THREE.BoxGeometry(0.052, 0.008, 0.03).translate(0, 0.045, 0.02), '#c81e2e', 0), part(new THREE.BoxGeometry(0.052, 0.03, 0.008).translate(0, 0.045, 0.02), '#c81e2e', 0)],
  // folded garment, tinted by the instance
  giysi: () => [0, 1, 2, 3].map((i) => part(new THREE.CapsuleGeometry(0.014, 0.2, 4, 10).scale(1, 1, 9).rotateZ(Math.PI / 2).translate(0.03, -0.03 + i * 0.024, 0.12), '#ffffff', 0.03, 0.03)),
  tabak: () => {
    const out = [part(lathe([[0.001, 0], [0.07, 0], [0.115, 0.016], [0.113, 0.019], [0.07, 0.005], [0.001, 0.005]], 30).translate(0, 0.005, 0.1), '#f6f2e8', 0.01)]
    for (let i = 0; i < 7; i++) out.push(part(at(ball(0.02, 1.35, 0.75, 0.95), Math.cos(i * 0.9) * 0.045 * (i ? 1 : 0), 0.022, 0.1 + Math.sin(i * 0.9) * 0.045 * (i ? 1 : 0), 0, i), '#6b3a1e', 0.2, 0.07))
    for (let i = 0; i < 4; i++) out.push(part(at(ball(0.011, 1, 1, 1), -0.06 + i * 0.012, 0.022, 0.06 + (i % 2) * 0.016), i % 2 ? '#cf3a24' : '#5a8f3c', 0.1))
    return out
  },
  tatli: () => {
    const out = [part(lathe([[0.001, 0], [0.06, 0], [0.095, 0.013], [0.093, 0.016], [0.001, 0.005]], 28).translate(0, 0.005, 0.085), '#f6f2e8', 0.01)]
    for (let i = 0; i < 4; i++) {
      const x = (i % 2 ? 1 : -1) * 0.024, z = 0.085 + (i > 1 ? 0.024 : -0.024)
      for (let k = 0; k < 4; k++) out.push(part(new THREE.BoxGeometry(0.04, 0.005, 0.04).translate(x, 0.014 + k * 0.006, z), k % 2 ? '#e0a24a' : '#b8742a', 0.12))
      out.push(part(at(ball(0.009, 1.3, 0.5, 1.3), x, 0.037, z), '#6f9a3a', 0.25))
    }
    return out
  },
  kulah: () => {
    const out = [part(new THREE.ConeGeometry(0.042, 0.15, 16, 3, true).rotateX(Math.PI).translate(0, 0.01, 0), '#e8dcc0', 0.06, 0.02)]
    for (let i = 0; i < 26; i++) out.push(part(at(ball(0.0085, 1, 1, 1), Math.cos(i * 2.4) * 0.0062 * Math.sqrt(i), 0.084 + 0.012 * (1 - i / 26), Math.sin(i * 2.4) * 0.0062 * Math.sqrt(i)), i % 3 ? '#d3a45c' : '#b9803c', 0.1))
    return out
  },
  misir: () => {
    const g = lathe([[0.006, -0.03], [0.022, -0.02], [0.025, 0.03], [0.022, 0.09], [0.004, 0.13]], 22)
    const P = g.attributes.position
    for (let i = 0; i < P.count; i++) {
      const a = Math.atan2(P.getZ(i), P.getX(i)), k = 1 + 0.09 * Math.sin(a * 14)
      P.setXYZ(i, P.getX(i) * k, P.getY(i), P.getZ(i) * k)
    }
    g.computeVertexNormals()
    const out = [part(g, '#efb52e', 0.16)]
    for (let i = 0; i < 4; i++) out.push(part(at(new THREE.ConeGeometry(0.02, 0.12, 5, 1, true).rotateX(Math.PI).scale(1, 1, 0.35), Math.cos(i * 1.57) * 0.016, -0.045, Math.sin(i * 1.57) * 0.016, 0, -i * 1.57), '#a9bd6a', 0.15))
    return out
  },
  orcik: () => Array.from({ length: 9 }, (_, i) => part(ball(0.0145 - Math.abs(i - 4) * 0.0008, 1, 1.15, 1).translate(Math.sin(i) * 0.002, 0.08 - i * 0.024, 0), '#4a1410', 0.25, 0.05)),
  tarayici: () => [part(new THREE.BoxGeometry(0.03, 0.1, 0.034).translate(0, -0.005, 0), '#23262b', 0.02), part(at(new THREE.BoxGeometry(0.056, 0.036, 0.1), 0, 0.058, 0.03, 0.25), '#2c3036', 0.02), part(at(new THREE.BoxGeometry(0.046, 0.02, 0.003), 0, 0.047, 0.081, 0.25), '#ff2a1c', 0)],
  para: () => [-1, 0, 1].map((i) => part(new THREE.PlaneGeometry(0.15, 0.068, 6, 2).rotateX(-Math.PI / 2).rotateY(1.57 + i * 0.14).translate(0.004 * i, 0.012 + i * 0.002, 0.065), i ? '#b98a6a' : '#8f6fa8', 0.1)),
  telefon: () => [part(new THREE.BoxGeometry(0.073, 0.15, 0.009).translate(0, 0.045, 0.012), '#15171a', 0), part(new THREE.BoxGeometry(0.067, 0.142, 0.001).translate(0, 0.045, 0.007), '#9fc4e6', 0.02), part(new THREE.BoxGeometry(0.05, 0.03, 0.0012).translate(0, 0.085, 0.0068), '#f4f6f8', 0), part(new THREE.BoxGeometry(0.05, 0.03, 0.0012).translate(0, 0.045, 0.0068), '#3f8f5a', 0)],
  // drumstick of the davul
  davul: () => [part(new THREE.CylinderGeometry(0.009, 0.012, 0.42, 8).translate(0, 0.15, 0), '#8a5a30', 0.1), part(ball(0.026, 1, 1, 1).translate(0, 0.37, 0), '#7a1622', 0.1)],
  // the candle of the Çayda Çıra on its plate
  mum: () => {
    const out = [part(lathe([[0.001, 0], [0.05, 0], [0.085, 0.014], [0.083, 0.017], [0.001, 0.005]], 26), '#c89a3a', 0.05)]
    for (let i = 0; i < 3; i++) {
      const x = Math.cos(i * 2.1) * 0.03, z = Math.sin(i * 2.1) * 0.03
      out.push(part(new THREE.CylinderGeometry(0.008, 0.009, 0.08, 10).translate(x, 0.045, z), '#f6efdc', 0.02))
      out.push(part(new THREE.ConeGeometry(0.008, 0.03, 8).translate(x, 0.102, z), '#ffb23a', 0.1))
    }
    return out.map((g) => g.translate(0, 0.01, 0.02))
  },
}
export const PROPS = Object.keys(MAKE) as Exclude<PropName, 'food' | 'cup'>[]
/** hangs straight down from the fingers, whatever the arm does */
export const HANGS = new Set<PropName>(['poset'])
/** stays level in the hand */
export const LEVEL = new Set<PropName>(['cay', 'tabak', 'tatli', 'ayran', 'mum', 'giysi'])
export function propGeometry(n: Exclude<PropName, 'food' | 'cup'>): THREE.BufferGeometry {
  const g = mergeGeometries(MAKE[n]())!
  if (!HANGS.has(n) && !LEVEL.has(n)) g.rotateX(Math.PI / 2).translate(0, -0.33, 0.02)
  return g
}

/** what somebody holds after buying this; null = a carrier bag */
export function propOf(id: string, name: string, kind: string): PropName {
  const s = (id + ' ' + name).toLocaleLowerCase('tr-TR')
  const has = (...w: string[]) => w.some((q) => s.includes(q))
  if (has('dürüm', 'ciğer', 'ciger')) return 'durum'
  if (has('çay', 'kahve', 'salep', 'boza', 'çorba') || /\bcay\b/.test(s)) return 'cay'
  if (has('ayran')) return 'ayran'
  if (has('kola', 'gazoz', 'enerji', 'soda', 'şalgam')) return 'kutu'
  if (/\bsu\b/.test(s) || has('suyu', 'limonata', 'şerbet', 'şişe')) return 'sise'
  if (has('simit', 'poğaça', 'açma', 'çörek')) return 'simit'
  if (has('mısır')) return 'misir'
  if (has('kestane', 'leblebi', 'çekirdek', 'kuruyemiş', 'çedene', 'badem')) return 'kulah'
  if (has('orcik')) return 'orcik'
  if (has('tatlı', 'baklava', 'pestil', 'dolanger', 'sütlaç', 'dondurma', 'pasta', 'kadayıf', 'künefe', 'çikolata')) return 'tatli'
  if (has('porsiyon', 'piyaz', 'harput', 'dolma', 'kelecoş', 'sırın', 'içli', 'pilav', 'lahmacun', 'pide', 'tabak')) return 'tabak'
  if (has('köfte', 'sandviç', 'tost', 'burger', 'ekmek arası', 'döner')) return 'kofte'
  if (has('ekmek', 'somun', 'gömme', 'patila')) return 'ekmek'
  if (kind === 'pharmacy') return 'ilac'
  if (kind === 'clothes' || kind === 'fan') return 'giysi'
  return 'poset'
}
/** swallowed rather than bitten */
export const DRINKS = new Set<PropName>(['cay', 'ayran', 'sise', 'kutu', 'cup'])
