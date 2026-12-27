import * as THREE from 'three'
import { makeCanvas } from './util'

/**
 * Elazığspor shirts, redrawn from the club's own pictures: 0 home "Vişne Mermeri" (claret and white marble stripes),
 * 1 away "Harput Kilim" (claret with a kilim weave and yellow piping). Everything is painted in millimetres on the cloth.
 */
export const KIT_SLEEVE = ['#7a1a2c', '#741a2e']
/** instance colour that tells the shader which shirt to draw */
export const KIT_CODE = ['#000000', '#ff0000']
export const KITS = 2
/** older saves may hold a shirt that is no longer made */
export const kitId = (k: number | undefined) => (k === undefined ? undefined : k >= 0 && k < KITS ? k : 0)

const CLARET = '#741829',
  CLARET2 = '#6d1629',
  DARK = '#4a0d1c',
  WHITE = '#f3f2f0',
  GOLD = '#eab818'
const P = 512
type G = CanvasRenderingContext2D
const seeded = (s: number) => () => (s = (s * 16807) % 2147483647) / 2147483647

/** a crack of marble: a jagged line with short side branches */
function vein(g: G, r: () => number, x: number, y: number, len: number, color: string, w: number) {
  g.strokeStyle = color
  g.lineWidth = w
  g.beginPath()
  g.moveTo(x, y)
  let a = Math.PI / 2 + (r() - 0.5) * 0.9
  const forks: [number, number, number][] = []
  for (let d = 0; d < len; ) {
    const s = 5 + r() * 12
    a += (r() - 0.5) * 1.1
    a = Math.max(0.5, Math.min(2.6, a))
    x += Math.cos(a) * s
    y += Math.sin(a) * s
    d += s
    g.lineTo(x, y)
    if (r() < 0.2) forks.push([x, y, a + (r() < 0.5 ? -0.9 : 0.9)])
  }
  g.stroke()
  g.lineWidth = w * 0.6
  for (const [fx, fy, fa] of forks) {
    g.beginPath()
    g.moveTo(fx, fy)
    g.lineTo(fx + Math.cos(fa) * 9, fy + Math.sin(fa) * 9)
    g.lineTo(fx + Math.cos(fa + 0.4) * 17, fy + Math.sin(fa + 0.4) * 17)
    g.stroke()
  }
}
function marble(g: G, seed: number, x0: number, x1: number, h: number, white: boolean) {
  const r = seeded(seed)
  g.save()
  g.beginPath()
  g.rect(x0, 0, x1 - x0, h)
  g.clip()
  for (let i = 0; i < 26; i++) {
    const x = x0 + r() * (x1 - x0),
      y = r() * h,
      q = 14 + r() * 38
    const f = g.createRadialGradient(x, y, 0, x, y, q)
    f.addColorStop(0, white ? 'rgba(150,150,156,0.10)' : r() < 0.5 ? 'rgba(40,4,12,0.28)' : 'rgba(150,40,56,0.22)')
    f.addColorStop(1, 'rgba(0,0,0,0)')
    g.fillStyle = f
    g.fillRect(x - q, y - q, q * 2, q * 2)
  }
  for (let i = 0; i < Math.max(2, ((x1 - x0) * h) / 9000); i++) {
    const x = x0 + r() * (x1 - x0),
      y = r() * h * 0.9,
      len = 40 + r() * 130
    if (white) vein(g, r, x, y, len, 'rgba(120,120,126,0.32)', 0.8)
    else {
      const s = Math.floor(r() * 1e6) + 1
      vein(g, seeded(s), x + 1, y + 1, len, 'rgba(28,14,10,0.75)', 1.5)
      vein(g, seeded(s), x, y, len, 'rgba(206,176,150,0.75)', 0.8)
    }
  }
  g.restore()
}
/** dark woven motifs of a Harput kilim: diamonds, hooks, arrows and trees in mirrored columns */
function kilim(g: G, w: number, h: number) {
  g.save()
  g.strokeStyle = 'rgba(52,12,20,0.62)'
  g.lineWidth = 2.2
  const r = seeded(23)
  const motif = (k: number, s: number) => {
    g.beginPath()
    if (k === 0) {
      g.moveTo(0, -s)
      g.lineTo(s, 0)
      g.lineTo(0, s)
      g.lineTo(-s, 0)
      g.closePath()
      g.moveTo(0, -s * 0.45)
      g.lineTo(s * 0.45, 0)
      g.lineTo(0, s * 0.45)
      g.lineTo(-s * 0.45, 0)
      g.closePath()
    } else if (k === 1) {
      for (const q of [-1, 1]) for (const t of [-0.7, 0, 0.7]) {
        g.moveTo(0, t * s)
        g.lineTo(q * s * 0.8, t * s - s * 0.6)
      }
      g.moveTo(0, -s * 1.3)
      g.lineTo(0, s * 1.2)
    } else if (k === 2) {
      g.moveTo(-s, -s * 0.5)
      for (let i = 0; i < 5; i++) g.lineTo(-s + (i + 0.5) * s * 0.4, i % 2 ? -s * 0.5 : s * 0.5)
    } else if (k === 3) {
      for (const q of [-1, 1]) {
        g.moveTo(0, 0)
        g.lineTo(q * s, 0)
        g.lineTo(q * s, -s * 0.7)
        g.lineTo(q * s * 0.45, -s * 0.7)
        g.lineTo(q * s * 0.45, -s * 0.35)
      }
      g.moveTo(0, -s)
      g.lineTo(0, s)
    } else {
      g.moveTo(-s, -s)
      g.lineTo(s, s)
      g.moveTo(s, -s)
      g.lineTo(-s, s)
      g.moveTo(-s * 1.2, 0)
      g.lineTo(s * 1.2, 0)
      g.moveTo(0, -s * 1.2)
      g.lineTo(0, s * 1.2)
    }
    g.stroke()
  }
  const plan = Array.from({ length: 6 * 24 }, () => [Math.floor(r() * 5), 6 + r() * 4])
  for (let row = 0; row < 24; row++)
    for (let c = 0; c < 6; c++) {
      const [k, s] = plan[row * 6 + c]
      for (const q of [-1, 1]) {
        const x = q * (12 + c * 25),
          y = row * 25 + (c % 2) * 12
        if (Math.abs(x) > w / 2 || y > h) continue
        g.save()
        g.translate(x, y)
        g.scale(q, 1)
        motif(k, s)
        g.restore()
      }
    }
  g.restore()
}
function shieldPath(g: G, s: number) {
  g.beginPath()
  g.moveTo(-24 * s, -27 * s)
  g.quadraticCurveTo(-12 * s, -27 * s, 0, -32 * s)
  g.quadraticCurveTo(12 * s, -27 * s, 24 * s, -27 * s)
  g.lineTo(23 * s, 0)
  g.quadraticCurveTo(20 * s, 20 * s, 0, 33 * s)
  g.quadraticCurveTo(-20 * s, 20 * s, -23 * s, 0)
  g.closePath()
}
/** club crest: red field with crescent and star, the name on a diagonal band, Çayda Çıra candles, 1967 */
export function crest(g: G, x: number, y: number, s: number, rim: string) {
  g.save()
  g.translate(x, y)
  shieldPath(g, s * 1.1)
  g.fillStyle = rim
  g.fill()
  shieldPath(g, s)
  g.fillStyle = '#ece9e6'
  g.fill()
  g.save()
  shieldPath(g, s)
  g.clip()
  g.fillStyle = '#c8142a'
  g.beginPath()
  g.moveTo(-30 * s, -40 * s)
  g.lineTo(30 * s, -40 * s)
  g.lineTo(30 * s, -19 * s)
  g.lineTo(-30 * s, 5 * s)
  g.fill()
  g.fillStyle = '#fff'
  g.beginPath()
  g.arc(-8 * s, -15 * s, 7.4 * s, 0, 7)
  g.fill()
  g.fillStyle = '#c8142a'
  g.beginPath()
  g.arc(-5.8 * s, -15 * s, 6 * s, 0, 7)
  g.fill()
  g.fillStyle = '#fff'
  g.beginPath()
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5,
      q = (i % 2 ? 1.5 : 3.7) * s
    g.lineTo(4 * s + Math.cos(a) * q, -16 * s + Math.sin(a) * q)
  }
  g.fill()
  g.rotate(-0.38)
  g.fillStyle = '#fff'
  g.fillRect(-32 * s, -7 * s, 64 * s, 11.5 * s)
  g.fillStyle = '#2a1216'
  g.font = `800 ${8.4 * s}px Arial`
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillText('ELAZIĞSPOR', 0, -1 * s, 45 * s)
  g.rotate(0.38)
  g.fillStyle = CLARET
  g.beginPath()
  g.ellipse(0, 15 * s, 10 * s, 3.2 * s, 0, 0, Math.PI)
  g.fill()
  for (let i = -2; i <= 2; i++) {
    g.fillRect((i * 3.6 - 0.6) * s, 8.5 * s, 1.3 * s, 6.4 * s)
    g.beginPath()
    g.ellipse(i * 3.6 * s, 6.8 * s, 0.95 * s, 1.8 * s, 0, 0, 7)
    g.fill()
  }
  g.font = `700 ${5.2 * s}px Arial`
  g.fillText('1967', 0, 23.5 * s)
  g.restore()
  g.restore()
}
/** maker's mark: a diamond in a diamond with the name below */
function maker(g: G, x: number, y: number, s: number, ink: string) {
  g.save()
  g.translate(x, y)
  g.fillStyle = ink
  const d = (a: number, b: number) => {
    g.moveTo(-a * s, 0)
    g.lineTo(0, -b * s)
    g.lineTo(a * s, 0)
    g.lineTo(0, b * s)
    g.closePath()
  }
  g.beginPath()
  d(29, 14)
  d(20.5, 9.2)
  d(14.5, 6.4)
  d(7, 2.9)
  g.fill('evenodd')
  g.font = `800 ${15.5 * s}px "Trebuchet MS", Arial`
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillText('umbro', 0, 23 * s)
  g.restore()
}
function sponsor(g: G, y: number) {
  g.save()
  g.translate(0, y)
  g.font = '900 45px "Stencil", "Rockwell Extra Bold", "Arial Black", Arial'
  g.textAlign = 'left'
  g.textBaseline = 'alphabetic'
  g.lineJoin = 'round'
  g.strokeStyle = '#fff'
  g.lineWidth = 9
  g.strokeText('KOLİN', -58, 24, 166)
  g.fillStyle = '#fff'
  g.fillRect(-113, -48, 85, 78)
  g.fillStyle = '#dba62a'
  for (const [a, b] of [[-109, -44], [-68, -44], [-109, -5]]) g.fillRect(a, b, 35, 32)
  g.fillText('KOLİN', -58, 24, 166)
  g.restore()
}
/** hem tag */
function tag(g: G, x: number, y: number) {
  g.fillStyle = '#fff'
  g.fillRect(x - 10, y - 17, 20, 34)
  g.fillStyle = '#c8142a'
  g.fillRect(x - 10, y + 11, 20, 6)
  crest(g, x, y - 6, 0.24, CLARET)
}

/** body of the shirt, w × h millimetres, x measured from the middle, y from the collar down */
function body(g: G, k: number, back: boolean, w: number, h: number) {
  const X = w / 2
  if (k === 0) {
    g.fillStyle = CLARET
    g.fillRect(-X, 0, w, h)
    marble(g, back ? 91 : 17, -X, X, h, false)
    const white = back ? [[-104, 104]] : [[-37, 37], [-164, -104], [104, 164]]
    for (const [a, b] of white) {
      g.fillStyle = WHITE
      g.fillRect(a, 0, b - a, h)
      marble(g, 300 + a, a, b, h, true)
    }
  } else {
    g.fillStyle = CLARET2
    g.fillRect(-X, 0, w, h)
    if (!back) {
      kilim(g, w, h)
      g.strokeStyle = GOLD
      g.lineWidth = 5
      for (const q of [-1, 1]) {
        g.beginPath()
        g.moveTo(q * 200, 105)
        g.quadraticCurveTo(q * 158, 190, q * 158, 290)
        g.quadraticCurveTo(q * 160, 430, q * 172, h)
        g.stroke()
      }
    }
  }
  const ink = k === 0 ? CLARET : GOLD
  if (back) {
    g.fillStyle = ink
    g.font = '600 15px "Trebuchet MS", Arial'
    g.textAlign = 'center'
    g.fillText(k === 0 ? 'Vişne Mermeri' : 'Harput Kilim', 0, 92)
  } else {
    maker(g, -92, 142, 0.95, ink)
    crest(g, 98, 146, 0.95, k === 0 ? '#2a1216' : GOLD)
    if (k === 0) sponsor(g, 262)
    tag(g, -128, h - 52)
  }
  // stitched hem
  g.fillStyle = 'rgba(0,0,0,0.12)'
  g.fillRect(-X, h - 17, w, 1.6)
}
/** collar trim: rings around the neck opening, seen from the front or the back */
function collarColors(k: number): string[] {
  return k === 0 ? [CLARET, WHITE, CLARET] : [GOLD, DARK, GOLD]
}
/** sleeve unrolled: x goes once around the arm (outer side in the middle), y from the shoulder to the cuff */
function sleeve(g: G, k: number, w: number, h: number) {
  g.fillStyle = k === 0 ? CLARET : CLARET2
  g.fillRect(0, 0, w, h)
  if (k === 0) {
    marble(g, 55, 0, w, h, false)
    g.fillStyle = WHITE
    g.fillRect(w * 0.36, 0, w * 0.28, h)
  }
  const c = k === 0 ? [CLARET, WHITE, CLARET] : [GOLD, GOLD, DARK]
  c.forEach((q, i) => {
    g.fillStyle = q
    g.fillRect(0, h - 30 + i * 10, w, 10.5)
  })
}

let atlas: THREE.CanvasTexture | null = null
/** columns: shirts · rows: front, back, sleeve */
function kitAtlas(w: number, h: number) {
  if (atlas) return atlas
  const [cv, g] = makeCanvas(P * KITS, P * 3)
  const cell = (cx: number, cy: number, mw: number, mh: number, mid: boolean, f: () => void) => {
    g.save()
    g.beginPath()
    g.rect(cx * P, cy * P, P, P)
    g.clip()
    g.translate(cx * P + (mid ? P / 2 : 0), cy * P)
    g.scale(P / mw, P / mh)
    f()
    g.restore()
  }
  for (let k = 0; k < KITS; k++) {
    cell(k, 0, w, h, true, () => body(g, k, false, w, h))
    cell(k, 1, w, h, true, () => body(g, k, true, w, h))
    cell(k, 2, 400, 260, false, () => sleeve(g, k, 400, 260))
  }
  atlas = new THREE.CanvasTexture(cv)
  atlas.colorSpace = THREE.SRGBColorSpace
  atlas.anisotropy = 8
  return atlas
}

/** cloth that projects the shirt print onto the sculpted torso, or wraps the sleeve print around the upper arm */
export function kitMaterial(torso: THREE.BufferGeometry, part: 'body' | 'sleeve', arm?: THREE.BufferGeometry): THREE.MeshStandardMaterial {
  torso.computeBoundingBox()
  const b = torso.boundingBox!
  const t = kitAtlas((b.max.x - b.min.x) * 1000, (b.max.y - b.min.y) * 1000)
  const q = part === 'body' ? b : (arm!.computeBoundingBox(), arm!.boundingBox!)
  const m = new THREE.MeshStandardMaterial({ roughness: 0.72, vertexColors: true })
  m.userData.noOv = true
  m.userData.key = 'kit-' + part
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uKit = { value: t }
    sh.uniforms.uLo = { value: new THREE.Vector2(q.min.x, q.min.y) }
    sh.uniforms.uSz = { value: new THREE.Vector2(q.max.x - q.min.x, q.max.y - q.min.y) }
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vKP; varying float vKN; varying float vKit; varying float vSide;')
      .replace(
        '#include <color_vertex>',
        `#include <color_vertex>
        vColor.rgb = color.rgb; vKP = position; vKN = normal.z; vKit = 0.0; vSide = 1.0;
        #ifdef USE_INSTANCING_COLOR
        vKit = instanceColor.r > 0.5 ? 1.0 : 0.0;
        vSide = instanceColor.b > 0.5 ? -1.0 : 1.0;
        #endif`,
      )
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vKP; varying float vKN; varying float vKit; varying float vSide; uniform sampler2D uKit; uniform vec2 uLo, uSz;')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        ${
          part === 'body'
            ? `vec2 kq = clamp((vKP.xy - uLo) / uSz, 0.004, 0.996);
        float kBack = step(vKN, 0.0);
        if (kBack > 0.5) kq.x = 1.0 - kq.x;
        float row = kBack;
        vec2 kd = 1.0 / uSz;
        vec3 kc = textureGrad(uKit, vec2((floor(vKit + 0.5) + kq.x) / ${KITS}.0, (kq.y + 2.0 - row) / 3.0), dFdx(vKP.xy) * kd / vec2(${KITS}.0, 3.0), dFdy(vKP.xy) * kd / vec2(${KITS}.0, 3.0)).rgb;
        // knitted collar around the neck opening; the kilim shirt has a V at the front
        vec3 tA = vKit > 0.5 ? vec3(0.82, 0.48, 0.01) : vec3(0.17, 0.009, 0.022), tB = vKit > 0.5 ? vec3(0.07, 0.005, 0.013) : vec3(0.88);
        float nr = length(vec2(vKP.x, (vKP.z + 0.02) * 0.95)) - 0.066;
        float ny = vKP.y - 1.452 + vKP.z * 0.22;
        if (length(vec2(nr, ny)) < 0.0165) kc = abs(ny - 0.001) < 0.0032 ? tB : tA;
        if (vKit > 0.5 && vKP.z > 0.03 && ny < 0.0) {
          float v = abs(vKP.x) / 0.052 + (1.437 - vKP.y) / 0.062;
          if (v < 1.0) kc = v > 0.86 || v < 0.7 && v > 0.56 ? tA : tB;
        }`
            : `vec2 kq = vec2(0.5 + atan(vKP.z, vKP.x * vSide) / 6.28318, clamp((vKP.y - uLo.y) / uSz.y, 0.004, 0.996));
        vec3 kc = textureGrad(uKit, vec2((floor(vKit + 0.5) + clamp(kq.x, 0.004, 0.996)) / ${KITS}.0, kq.y / 3.0), dFdx(vKP.xy) * 2.0, dFdy(vKP.xy) * 2.0).rgb;`
        }
        diffuseColor.rgb *= kc;`,
      )
  }
  return m
}

const posters = new Map<string, THREE.MeshStandardMaterial>()
/** a shirt pinned to a wall or shown in a shop window */
export function kitPoster(k0: number, back: boolean): THREE.MeshStandardMaterial {
  const k = k0 % KITS
  const key = k + '|' + back
  let m = posters.get(key)
  if (m) return m
  const [cv, g] = makeCanvas(640, 768)
  g.translate(320, 34)
  g.scale(1.06, 1.06)
  const torso = () => {
    g.beginPath()
    g.moveTo(-78, 6)
    g.quadraticCurveTo(0, back ? 22 : 60, 78, 6)
    g.lineTo(176, 44)
    g.quadraticCurveTo(168, 170, 174, 300)
    g.quadraticCurveTo(172, 500, 186, 668)
    g.quadraticCurveTo(0, 690, -186, 668)
    g.quadraticCurveTo(-172, 500, -174, 300)
    g.quadraticCurveTo(-168, 170, -176, 44)
    g.closePath()
  }
  for (const s of [-1, 1]) {
    g.save()
    g.scale(s, 1)
    const arm = () => {
      g.beginPath()
      g.moveTo(170, 42)
      g.quadraticCurveTo(222, 66, 246, 132)
      g.lineTo(290, 262)
      g.lineTo(190, 292)
      g.lineTo(166, 190)
      g.closePath()
    }
    arm()
    g.save()
    g.clip()
    g.translate(214, 40)
    g.rotate(-0.3)
    g.translate(-110, 0)
    g.scale(0.55, 1.03)
    sleeve(g, k, 400, 255)
    g.restore()
    const f = g.createLinearGradient(170, 0, 280, 60)
    f.addColorStop(0, 'rgba(0,0,0,0.38)')
    f.addColorStop(0.4, 'rgba(255,255,255,0.08)')
    f.addColorStop(1, 'rgba(0,0,0,0.25)')
    arm()
    g.fillStyle = f
    g.fill()
    g.restore()
  }
  torso()
  g.save()
  g.clip()
  g.save()
  g.translate(0, 8)
  g.scale(1.06, 1.18)
  body(g, k, back, 400, 566)
  g.restore()
  // soft folds
  const r = seeded(9)
  for (let i = 0; i < 16; i++) {
    const x = -170 + r() * 340,
      y = 60 + r() * 560
    const f = g.createLinearGradient(x - 22, 0, x + 22, 0)
    f.addColorStop(0, 'rgba(0,0,0,0)')
    f.addColorStop(0.5, i % 2 ? 'rgba(0,0,0,0.13)' : 'rgba(255,255,255,0.10)')
    f.addColorStop(1, 'rgba(0,0,0,0)')
    g.save()
    g.translate(x, y)
    g.rotate((r() - 0.5) * 0.5)
    g.translate(-x, -y)
    g.fillStyle = f
    g.fillRect(x - 22, y - 120, 44, 240)
    g.restore()
  }
  g.restore()
  collarColors(k).forEach((c, i) => {
    g.strokeStyle = c
    g.lineWidth = 7
    g.beginPath()
    g.moveTo(-76 - i * 5, 8 + i * 3)
    if (k === 1 && !back) {
      g.lineTo(0, 92 + i * 7)
      g.lineTo(76 + i * 5, 8 + i * 3)
    } else g.quadraticCurveTo(0, (back ? 24 : 74) + i * 13, 76 + i * 5, 8 + i * 3)
    g.stroke()
  })
  const t = new THREE.CanvasTexture(cv)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  posters.set(key, (m = new THREE.MeshStandardMaterial({ map: t, alphaTest: 0.5, roughness: 0.78, side: THREE.DoubleSide })))
  return m
}
