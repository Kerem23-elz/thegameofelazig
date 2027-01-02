import * as THREE from 'three'
import { facadeMat, plain, type Collector, type Ctx } from './landmarkmodels'
import { cardFoliage } from './props'

/**
 * Elazığ Atatürk Stadyumu. Local frame: pitch centre at the origin, long axis along z (north–south),
 * main stand on the +x side (the Atatürk Bulvarı side). Modelled after photos of the finished ground: one
 * continuous flat roof, brown/louvred facade, white seats with bordo lettering.
 */
let glowM: THREE.MeshBasicMaterial | null = null
let netM: THREE.MeshBasicMaterial | null = null
let boardM: THREE.MeshBasicMaterial | null = null
const glow = () => (glowM ??= new THREE.MeshBasicMaterial({ color: '#fff4cf', toneMapped: false }))
/** 12 cm mesh, one texture tile per metre */
const net = () => {
  if (netM) return netM
  const cv = document.createElement('canvas')
  cv.width = cv.height = 128
  const x = cv.getContext('2d')!
  x.strokeStyle = '#fff'
  x.lineWidth = 2
  for (let i = 0; i <= 8; i++) {
    x.moveTo(i * 16, 0)
    x.lineTo(i * 16, 128)
    x.moveTo(0, i * 16)
    x.lineTo(128, i * 16)
  }
  x.stroke()
  const t = new THREE.CanvasTexture(cv)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.anisotropy = 8
  return (netM = new THREE.MeshBasicMaterial({ color: '#f2f2f2', map: t, transparent: true, opacity: 0.75, side: THREE.DoubleSide, forceSinglePass: true, depthWrite: false }))
}
const netPlane = (w: number, h: number) => {
  const g = new THREE.PlaneGeometry(w, h)
  const uv = g.attributes.uv
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w, uv.getY(i) * h)
  return g
}
const board = () => (boardM ??= new THREE.MeshBasicMaterial({ color: '#10161d', toneMapped: false }))

/** flat rounded rectangle path (half sizes hx, hz, corner radius r) */
function rr(s: THREE.Path, hx: number, hz: number, r: number, rev = false) {
  const pts: [number, number][] = []
  const arc = (cx: number, cz: number, a0: number) => {
    for (let i = 0; i <= 10; i++) {
      const a = a0 + (i / 10) * (Math.PI / 2)
      pts.push([cx + Math.cos(a) * r, cz + Math.sin(a) * r])
    }
  }
  arc(hx - r, hz - r, 0)
  arc(-hx + r, hz - r, Math.PI / 2)
  arc(-hx + r, -hz + r, Math.PI)
  arc(hx - r, -hz + r, Math.PI * 1.5)
  if (rev) pts.reverse()
  pts.forEach(([x, z], i) => (i ? s.lineTo(x, z) : s.moveTo(x, z)))
  s.closePath()
}
/** a flat ring between two rounded rectangles, lying on the ground */
function ringFlat(c: Collector, hxo: number, hzo: number, ro: number, hxi: number, hzi: number, ri: number, y: number, m: THREE.Material) {
  const sh = new THREE.Shape()
  rr(sh, hxo, hzo, ro)
  const hole = new THREE.Path()
  rr(hole, hxi, hzi, ri, true)
  sh.holes.push(hole)
  const g = new THREE.ShapeGeometry(sh, 4)
  g.rotateX(Math.PI / 2) // shape y -> world z, facing up
  c.add(g, m, c.place(0, y + 0.22, 0))
}

function flat(c: Collector, w: number, l: number, x: number, y: number, z: number, m: THREE.Material, ry = 0) {
  c.add(new THREE.PlaneGeometry(w, l).rotateX(-Math.PI / 2), m, c.place(x, y + 0.22, z, ry))
}

/** stepped stand: d runs outward from the pitch, extruded along the stand's length */
function tribune(c: Collector, len: number, rows: number, rise: number, run: number, m: THREE.Material, x: number, z: number, ry: number, y0 = 0) {
  const s = new THREE.Shape()
  s.moveTo(0, -1.6)
  s.lineTo(0, 0.9)
  for (let i = 0; i < rows; i++) {
    s.lineTo((i + 1) * run, 0.9 + i * rise)
    s.lineTo((i + 1) * run, 0.9 + (i + 1) * rise)
  }
  s.lineTo(rows * run, -1.6)
  s.closePath()
  const g = new THREE.ExtrudeGeometry(s, { depth: len, bevelEnabled: false })
  g.translate(0, 0, -len / 2)
  c.add(g, m, c.place(x, y0, z, ry))
}

/** seat rows only (treads and risers), u along the stand as seen from the pitch, v up the rows */
function seatGeometry(len: number, rows: number, rise: number, run: number) {
  const p: number[] = [],
    n: number[] = [],
    u: number[] = []
  const h = len / 2
  const quad = (x0: number, y0: number, x1: number, y1: number, nx: number, ny: number, v0: number, v1: number) => {
    const A = [x0, y0, -h, 0, v0],
      B = [x0, y0, h, 1, v0],
      C = [x1, y1, h, 1, v1],
      D = [x1, y1, -h, 0, v1]
    for (const q of [A, B, C, A, C, D]) {
      p.push(q[0], q[1], q[2])
      n.push(nx, ny, 0)
      u.push(q[3], q[4])
    }
  }
  for (let i = 0; i < rows; i++) {
    const x = i * run - 0.05,
      y = 0.9 + i * rise
    quad(x, y - (i ? 0 : 0.9), x, y + rise, -1, 0, i / rows, (i + 0.6) / rows)
    quad(x, y + rise, x + run, y + rise, 0, 1, (i + 0.6) / rows, (i + 1) / rows)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2))
  return g
}

const seatMats = new Map<string, THREE.Material>()
/** one texel block per seat: white, with letters and a loose scatter of bordo seats towards the ends */
function seatMaterial(len: number, rows: number, text: string) {
  const key = len + '|' + rows + '|' + text
  const hit = seatMats.get(key)
  if (hit) return hit
  const cols = Math.round(len * 2)
  const mask = document.createElement('canvas')
  mask.width = cols
  mask.height = rows
  const mc = mask.getContext('2d', { willReadFrequently: true })!
  mc.fillStyle = '#fff'
  mc.textAlign = 'center'
  mc.textBaseline = 'middle'
  const lh = rows * 0.62
  mc.font = `bold ${Math.round(lh * 1.3)}px Arial`
  const step = text.length > 2 ? cols / (text.length + 2) : cols / 6
  // seats are wider apart than rows are tall on screen, so stretch the letters a little
  for (let i = 0; i < text.length; i++) {
    mc.save()
    mc.translate(cols / 2 + (i - (text.length - 1) / 2) * step, rows * 0.38)
    mc.scale(1.7, 1)
    mc.fillText(text[i], 0, 0)
    mc.restore()
  }
  const d = mc.getImageData(0, 0, cols, rows).data
  const S = 8
  const cv = document.createElement('canvas')
  cv.width = cols * S
  cv.height = rows * S
  const x = cv.getContext('2d')!
  x.fillStyle = '#8f8c88'
  x.fillRect(0, 0, cv.width, cv.height)
  let seed = 7
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
  const aisle = Math.round(cols / Math.round(len / 13))
  for (let r = 0; r < rows; r++) for (let q = 0; q < cols; q++) {
    if (q % aisle < 2 || r === Math.round(rows * 0.72)) continue
    const edge = Math.abs(q / cols - 0.5) * 2
    const red = d[(r * cols + q) * 4 + 3] > 110 || rnd() < Math.max(0, edge - 0.72) * 1.5
    x.fillStyle = red ? '#5c1626' : '#efedea'
    x.fillRect(q * S + 1, r * S + 1, S - 2, S - 1)
  }
  const t = new THREE.CanvasTexture(cv)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  const m = new THREE.MeshStandardMaterial({ map: t, roughness: 0.6 })
  seatMats.set(key, m)
  return m
}

const textMats = new Map<string, THREE.Material>()
/** cut-out lettering on a transparent plane */
function textMaterial(text: string, color: string) {
  const key = text + color
  const hit = textMats.get(key)
  if (hit) return hit
  const cv = document.createElement('canvas')
  const x = cv.getContext('2d')!
  const font = 'bold 110px Arial'
  x.font = font
  cv.width = Math.ceil(x.measureText(text).width) + 16
  cv.height = 128
  x.font = font
  x.fillStyle = color
  x.textAlign = 'center'
  x.textBaseline = 'middle'
  x.fillText(text, cv.width / 2, 68)
  const t = new THREE.CanvasTexture(cv)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  const m = new THREE.MeshStandardMaterial({ map: t, alphaTest: 0.4, roughness: 0.5, emissive: new THREE.Color(color), emissiveIntensity: 0.25 })
  textMats.set(key, m)
  return m
}

/** four mitred roof planes between an outer and an inner rectangle */
function roofRing(c: Collector, o: [number, number], i: [number, number], yo: number, yi: number, m: THREE.Material, up: boolean) {
  const O = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => new THREE.Vector3(a * o[0], yo, b * o[1]))
  const I = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => new THREE.Vector3(a * i[0], yi, b * i[1]))
  const p: number[] = [],
    uv: number[] = []
  for (let k = 0; k < 4; k++) {
    const n = (k + 1) % 4
    const q = up ? [O[k], I[k], I[n], O[k], I[n], O[n]] : [O[k], I[n], I[k], O[k], O[n], I[n]]
    for (const v of q) {
      p.push(v.x, v.y, v.z)
      uv.push(v.x / 8, v.z / 8)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.computeVertexNormals()
  c.add(g, m, new THREE.Matrix4())
}

export function ataturkStadyumu(k: Ctx) {
  const { c, rnd } = k
  const concrete = facadeMat('plaster', '#cfcac0')
  const concreteD = plain('#8f8c86', 0.9)
  const steel = plain('#cdd2d6', 0.45, 0.55)
  const steelD = plain('#5c6269', 0.5, 0.6)
  const glassC = facadeMat('glass', '#5f86a6')
  const grassA = plain('#4c8a3a', 0.95)
  const grassB = plain('#58994276'.slice(0, 7), 0.95)
  const verge = plain('#5a7d3b', 0.95)
  const white = plain('#f4f4f0', 0.7)
  const pave = plain('#a8a59c', 0.9)
  const HX = 34,
    HZ = 52.5
  const bordo = plain('#6e1c30', 0.65)
  const clubRed = plain('#a3152c', 0.5)
  const pale = plain('#c9c6bf', 0.85)
  const darkGlass = plain('#27323b', 0.25, 0.4)
  const trim = plain('#eceeee', 0.5, 0.2)
  const underM = plain('#8d9599', 0.7, 0.2)
  const copper = plain('#7b4a30', 0.55)
  const copperD = plain('#55311f', 0.7)
  const louvre = plain('#a4a7aa', 0.5, 0.3)
  const roofM = plain('#d3d7da', 0.45, 0.35)

  // ---- ground: verge, paved apron, mown pitch stripes, red track ----
  flat(c, 130, 150, 0, 0.02, 0, verge)
  flat(c, HX * 2 + 14, HZ * 2 + 14, 0, 0.05, 0, plain('#4a7f37', 0.95))
  flat(c, 20, 130, 56, 0.04, 0, pave)
  for (let i = 0; i < 14; i++) flat(c, HX * 2 + 4, (HZ * 2 + 4) / 14, 0, 0.08, -HZ - 2 + (i + 0.5) * ((HZ * 2 + 4) / 14), i % 2 ? grassA : grassB)
  // ---- pitch markings ----
  const line = (x0: number, z0: number, x1: number, z1: number) => {
    const L = Math.hypot(x1 - x0, z1 - z0)
    flat(c, 0.14, L, (x0 + x1) / 2, 0.18, (z0 + z1) / 2, white, Math.atan2(x1 - x0, z1 - z0))
  }
  line(-HX, -HZ, HX, -HZ)
  line(-HX, HZ, HX, HZ)
  line(-HX, -HZ, -HX, HZ)
  line(HX, -HZ, HX, HZ)
  line(-HX, 0, HX, 0)
  const ringAt = (r: number, x: number, z: number, a0 = 0, al = Math.PI * 2) =>
    c.add(new THREE.RingGeometry(r - 0.07, r + 0.07, 48, 1, a0, al).rotateX(-Math.PI / 2), white, c.place(x, 0.4, z))
  ringAt(9.15, 0, 0)
  ringAt(0.3, 0, 0)
  for (const s of [-1, 1]) {
    const gz = s * HZ
    for (const [hw, d] of [[20.15, 16.5], [9.16, 5.5]]) {
      line(-hw, gz - s * d, hw, gz - s * d)
      line(-hw, gz, -hw, gz - s * d)
      line(hw, gz, hw, gz - s * d)
    }
    ringAt(0.25, 0, gz - s * 11)
    ringAt(9.15, 0, gz - s * 11, s < 0 ? -Math.PI / 2 - 0.93 : Math.PI / 2 - 0.93, 1.86)
    // goal: posts, crossbar, net box
    for (const px of [-3.66, 3.66]) c.cyl(0.06, 0.06, 2.44, px, 0, gz, white, 8)
    c.cyl(0.06, 0.06, 7.32, 0, 2.44, gz, white, 8, false, 0, Math.PI / 2)
    c.add(netPlane(7.32, 2.44), net(), c.place(0, 1.22, gz + s * 2.2))
    c.add(netPlane(7.32, 2.2).rotateX(-Math.PI / 2), net(), c.place(0, 2.44, gz + s * 1.1))
    for (const px of [-3.66, 3.66]) c.add(netPlane(2.2, 2.44).rotateY(Math.PI / 2), net(), c.place(px, 1.22, gz + s * 1.1))
  }
  // ---- advertising boards around the track ----
  const adCols = ['#d63a2f', '#2d6cb3', '#f2b705', '#2b9a5d', '#e8e8e8', '#6a3d9a'].map((h) => plain(h, 0.6))
  for (let i = 0; i < 24; i++) {
    const z = -50 + i * 4.25
    for (const sx of [-1, 1]) c.box(0.12, 0.9, 4, sx * 37.6, 0.3, z, adCols[(i + (sx > 0 ? 3 : 0)) % 6], adCols[(i + 1) % 6])
  }
  for (let i = 0; i < 9; i++) for (const sz of [-1, 1]) c.box(4, 0.9, 0.12, -17 + i * 4.25, 0.3, sz * 57.6, adCols[(i + 2) % 6], adCols[i % 6])
  // dugouts
  for (const sz of [-8, 8]) {
    c.box(0.15, 2.2, 8, 37.2, 0, sz, plain('#2b333a'), steelD)
    c.box(2.6, 0.12, 8, 38.4, 2.2, sz, steel, steel)
    c.box(0.6, 0.5, 7, 37.9, 0.2, sz, plain('#d63a2f'), plain('#d63a2f'))
  }

  // ---- stands: white seats, bordo lettering ("ELAZIĞ" on the long sides, "23" behind the goals) ----
  const stand = (len: number, rows: number, rise: number, x: number, z: number, ry: number, text: string) => {
    tribune(c, len, rows, rise, 0.85, concreteD, x, z, ry, -0.07)
    c.add(seatGeometry(len, rows, rise, 0.85), seatMaterial(len, rows, text), c.place(x, 0, z, ry))
  }
  stand(124, 22, 0.58, 41, 0, 0, 'ELAZIĞ')
  stand(124, 22, 0.58, -41, 0, Math.PI, 'ELAZIĞ')
  stand(80, 16, 0.62, 0, -60, Math.PI / 2, '23')
  stand(80, 16, 0.62, 0, 60, -Math.PI / 2, '23')
  // corners are closed by bordo blocks with a glazed lounge on top
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    c.box(22, 7, 11, sx * 51.2, 0, sz * 67.7, bordo, concreteD)
    c.box(21, 3, 10, sx * 51.2, 7, sz * 67.7, glassC, concreteD)
    c.box(22, 1.2, 11, sx * 51.2, 10, sz * 67.7, bordo, concreteD)
  }
  // scoreboards above two opposite corners
  for (const s of [-1, 1]) {
    const ry = Math.atan2(-s, -s)
    c.add(new THREE.BoxGeometry(12, 5, 0.5), steelD, c.place(s * 46, 14.6, s * 64, ry))
    c.add(new THREE.PlaneGeometry(11.4, 4.4), board(), c.place(s * 45.75, 14.6, s * 63.75, ry))
  }
  // lodge at the top of the main stand
  c.box(4, 3.2, 60, 61.5, 13.4, 0, bordo, concreteD)
  c.box(0.2, 1.9, 58, 59.4, 14, 0, glassC, glassC)

  // ---- facade: brown panels, grey louvres and open balcony floors under a flat roof ----
  const TOP = 19.4
  const FX = 66
  const FZ = 74.5
  type Bay = ['b' | 'c' | 'l', number]
  const facade = (ry: number, out: number, bays: Bay[]) => {
    const cs = Math.cos(ry),
      sn = Math.sin(ry)
    const bx = (w: number, h: number, d: number, lx: number, y: number, o: number, m: THREE.Material) => c.box(w, h, d, lx * cs + o * sn, y, -lx * sn + o * cs, m, m, ry)
    const total = bays.reduce((t, q) => t + q[1], 0)
    bx(total, TOP, 0.6, 0, 0, out - 2.4, darkGlass)
    let at = -total / 2
    for (const [kind, w] of bays) {
      const lx = at + w / 2
      at += w
      bx(0.5, TOP, 2.4, at - w + 0.25, 0, out - 1.2, pale)
      if (kind === 'c') {
        bx(w - 0.5, TOP - 4.4, 0.5, lx + 0.25, 4.4, out - 0.2, copper)
        for (let j = 1; j < Math.round(w / 3); j++) bx(0.07, TOP - 4.4, 0.54, lx - w / 2 + (j * w) / Math.round(w / 3), 4.4, out - 0.2, copperD)
        bx(w, 0.5, 2.4, lx, 4, out - 1.2, pale)
      } else if (kind === 'l') {
        for (let y = 4.4; y < TOP - 0.3; y += 0.62) bx(w - 0.6, 0.36, 0.35, lx + 0.25, y, out - 0.1, louvre)
        bx(w, 0.5, 2.4, lx, 3.9, out - 1.2, pale)
      } else {
        for (let fl = 1; fl <= 3; fl++) {
          const y = fl * 4.75
          bx(w, 0.9, 2.4, lx, y - 0.45, out - 1.2, pale)
          for (const r of [0.75, 1.0, 1.25, 1.5]) bx(w - 0.5, 0.05, 0.05, lx, y + r - 0.2, out - 0.1, steel)
          for (let j = 0; j <= Math.round(w / 2.5); j++) bx(0.06, 1.0, 0.06, lx - w / 2 + 0.3 + (j * (w - 0.6)) / Math.round(w / 2.5), y + 0.4, out - 0.1, steel)
        }
      }
    }
    bx(0.5, TOP, 2.4, total / 2 - 0.25, 0, out - 1.2, pale)
    bx(total, 0.8, 2.6, 0, TOP - 0.8, out - 1.2, pale)
  }
  const long: Bay[] = [['b', 30], ['c', 14], ['b', 12], ['l', 13], ['l', 13], ['b', 7], ['l', 13], ['b', 20], ['c', 27]]
  const short: Bay[] = [['c', 22], ['b', 20], ['l', 14], ['b', 20], ['l', 14], ['b', 20], ['c', 22]]
  facade(Math.PI / 2, FX, long)
  facade(-Math.PI / 2, FX, long)
  facade(0, FZ, short)
  facade(Math.PI, FZ, short)
  for (const z of [-34, 0, 34]) c.box(5, 0.3, 9, FX + 1.5, 3.6, z, steelD, steelD)

  // ---- roof: one mitred ring over all four stands, rising slightly towards the pitch ----
  const ro: [number, number] = [68.5, 77],
    ri: [number, number] = [40, 57.5]
  const yo = 20,
    yi = 21.6
  roofRing(c, ro, ri, yo + 0.5, yi + 0.5, roofM, true)
  roofRing(c, ro, ri, yo - 0.4, yi - 0.1, underM, false)
  for (const s of [-1, 1]) {
    c.box(0.25, 0.9, ro[1] * 2, s * ro[0], yo - 0.4, 0, trim, trim)
    c.box(ro[0] * 2, 0.9, 0.25, 0, yo - 0.4, s * ro[1], trim, trim)
    c.box(0.3, 1.1, ri[1] * 2, s * ri[0], yi - 0.3, 0, steel, steel)
    c.box(ri[0] * 2, 1.1, 0.3, 0, yi - 0.3, s * ri[1], steel, steel)
  }
  // white raking girders under the roof, floodlights along its inner edge
  const lamps = glow()
  const girder = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, t: number) => {
    const d = new THREE.Vector3(x1 - x0, y1 - y0, z1 - z0)
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize())
    c.add(new THREE.BoxGeometry(t, d.length(), t), trim, new THREE.Matrix4().compose(new THREE.Vector3((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), q, new THREE.Vector3(1, 1, 1)))
  }
  for (const s of [-1, 1]) {
    for (let i = 0; i < 13; i++) {
      const z = -57 + i * 9.5
      girder(s * 63, yo - 0.9, z, s * 40.4, yi - 0.4, z, 0.4)
      girder(s * 62.5, 13.5, z, s * 53, 20.2, z, 0.35)
    }
    for (let i = 0; i < 9; i++) {
      const x = -38 + i * 9.5
      girder(x, yo - 0.9, s * 72, x, yi - 0.4, s * 57.9, 0.4)
      girder(x, 11, s * 73, x, 20.4, s * 65, 0.35)
    }
    for (let i = 0; i < 40; i++) c.box(0.5, 0.5, 0.9, s * 40, yi + 0.9, -56.5 + i * 2.9, lamps, steelD)
    for (let i = 0; i < 26; i++) c.box(0.9, 0.5, 0.5, -37.5 + i * 3, yi + 0.9, s * 57.5, lamps, steelD)
  }

  // ---- red letters on the roof edge, and the club sign on the forecourt ----
  c.add(new THREE.PlaneGeometry(50, 3.6), textMaterial('ELAZIĞ ATATÜRK STADYUMU', '#c4142f'), c.place(ro[0] - 0.4, yo + 2.3, 6, Math.PI / 2))
  c.add(new THREE.PlaneGeometry(50, 3.6), textMaterial('ELAZIĞ ATATÜRK STADYUMU', '#c4142f'), c.place(-ro[0] + 0.4, yo + 2.3, -6, -Math.PI / 2))
  c.box(0.9, 1.3, 11, 71.2, 0, 24, clubRed, clubRed)
  c.add(new THREE.PlaneGeometry(10.6, 1.1), textMaterial('—  1967 - ∞  —', '#ffffff'), c.place(71.68, 0.65, 24, Math.PI / 2))
  c.box(0.35, 1.9, 9.4, 71.2, 1.3, 23.4, clubRed, clubRed)
  c.add(new THREE.PlaneGeometry(9.2, 1.8), textMaterial('ELAZIĞSPOR', '#ffffff'), c.place(71.4, 2.25, 23.4, Math.PI / 2))
  {
    const sh = new THREE.Shape()
    sh.moveTo(-1.3, 1.6)
    sh.lineTo(1.3, 1.6)
    sh.lineTo(1.3, -0.3)
    sh.quadraticCurveTo(1.1, -1.4, 0, -2)
    sh.quadraticCurveTo(-1.1, -1.4, -1.3, -0.3)
    const gW = new THREE.ShapeGeometry(sh)
    c.add(gW, white, c.place(71.75, 2.3, 29.6, Math.PI / 2))
    c.add(gW, clubRed, c.place(71.8, 2.3, 29.6, Math.PI / 2, 0, 0, 0.88, 0.88, 1))
    c.add(new THREE.PlaneGeometry(2.2, 0.55), textMaterial('ELAZIĞSPOR', '#ffffff'), c.place(71.85, 2.2, 29.6, Math.PI / 2))
  }
  // ---- surroundings: fence, flags, trees, benches ----
  for (let i = 0; i <= 40; i++) {
    const z = -72 + i * 3.6
    c.cyl(0.05, 0.05, 2.4, 73.5, 0, z, steelD, 5)
  }
  for (const z of [-48, -16, 16, 48]) c.flag(72.6, 0, z, 12)
  const leaf = (x: number, z: number, s: number) => {
    c.cyl(0.18 * s, 0.26 * s, 2.8 * s, x, 0, z, plain('#5b4331'), 6)
    const { geo, mat } = cardFoliage('round', ['#4f7a35', '#5d8a3c', '#6b9444'][Math.floor(rnd() * 3)])
    c.add(geo, mat, c.place(x, 4.1 * s, z, rnd() * 6, 0, 0, 2.6 * s, 2.3 * s, 2.6 * s))
  }
  for (let i = 0; i < 12; i++) leaf(-71.5, -60 + i * 11, 1 + rnd() * 0.3)
  // the club shop looks out on Stadyum Meydanı: no trees before its windows
  for (let i = 0; i < 3; i++) leaf([-46, -36, -1][i], 80, 1 + rnd() * 0.3)
  for (let i = 0; i < 6; i++) leaf(-30 + i * 12, -80, 1 + rnd() * 0.3)
  for (let i = 0; i < 8; i++) for (const sx of [73.8]) c.cyl(0.07, 0.09, 4.2, sx + 1, 0, -56 + i * 16, steelD, 6)
}
