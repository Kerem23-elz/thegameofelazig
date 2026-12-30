import { rest as pause } from './util'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import * as THREE from 'three'
import { mulberry, type Heightfield, type WorldData } from './data'
import { Collector, plain } from './landmarkmodels'
import { shared } from './shared'
import { FIRST, LAST, REGIONAL, type Item } from './shopdata'
import type { NpcDef, Shop } from './shops'
import { makeCanvas } from './util'

/**
 * Köfteciler Sokağı, officially Horasan Sokak: the lane of köfte houses off Gazi Caddesi in İzzetpaşa. OpenStreetMap has the
 * lane but neither its name nor its buildings, so both are put there here.
 */
export const KOFTE_NAME = 'Köfteciler Sokağı (Horasan Sokak)'
const WALL = 6.6 // house fronts, metres from the middle of the lane
const DEEP = 11

interface Lot {
  x: number // middle of the front, on the wall
  z: number
  yaw: number // the way the front looks
  w: number
  side: 1 | -1
}
const NAMES: [string, string, string][] = [
  ['Amcanın Yeri', '#a3161b', '#fff4dc'],
  ['Piknik 23', '#0f5132', '#ffffff'],
  ['Hacıbey Köfte', '#14213d', '#ffd166'],
  ['Gakgoş Köfte Salonu', '#7a1228', '#ffffff'],
  ['Salçalı Köfte Evi', '#c8371c', '#fff1c9'],
  ['Harput Izgara', '#2b2118', '#f3c677'],
  ['Közde Köfte', '#8b2a10', '#ffe9c4'],
  ['Çarşı Köftecisi', '#1c5c6b', '#ffffff'],
  ['Usta Eli Köfte', '#b3261e', '#ffffff'],
  ['Aslan Köfte', '#5a3a12', '#ffe3a3'],
  ['Palu Köftecisi', '#264653', '#f4e9cd'],
  ['Şişçi Baba', '#6a040f', '#ffd98a'],
]
const KOFTE: Record<string, Item> = {
  salcali: { id: 'salcalikofte', n: 'Salçalı köfte', d: 'Elazığ usulü, közde, bol salçalı ekmek arası · can +45', p: 170, fx: { t: 'food', s: 240, hp: 45 } },
  porsiyon: { id: 'kofteporsiyon', n: 'Porsiyon ızgara köfte', d: 'Közlenmiş biber, domates, sumaklı soğan · can +55', p: 260, fx: { t: 'food', s: 280, hp: 55 } },
  salgam: { id: 'piyaz', n: 'Piyaz', d: 'Kuru fasulye, soğan, sumak · can +12', p: 60, fx: { t: 'food', s: 60, hp: 12 } },
}

const lane = (data: WorldData) => data.roads.find((r) => r.n === KOFTE_NAME)

function lots(data: WorldData): Lot[] {
  const r = lane(data)
  if (!r) return []
  const out: Lot[] = []
  for (const side of [1, -1] as const)
    for (let i = 0; i + 3 < r.p.length; i += 2) {
      const dx = r.p[i + 2] - r.p[i],
        dz = r.p[i + 3] - r.p[i + 1],
        L = Math.hypot(dx, dz),
        tx = dx / L,
        tz = dz / L
      const w = 8.4
      // corners stay free for the streets that cross
      for (let s = 13; s + w <= L - 9; s += w) {
        const m = s + w / 2
        out.push({ x: r.p[i] + tx * m - tz * WALL * side, z: r.p[i + 1] + tz * m + tx * WALL * side, yaw: Math.atan2(tz * side, -tx * side), w, side })
      }
    }
  return out
}

/** the houses themselves, before anything is indexed */
export function planKofteciler(data: WorldData) {
  lots(data).forEach((l, i) => {
    const fx = Math.sin(l.yaw),
      fz = Math.cos(l.yaw)
    const p: number[] = []
    for (const [u, v] of [[-l.w / 2, 0], [l.w / 2, 0], [l.w / 2, -DEEP], [-l.w / 2, -DEEP]]) p.push(l.x + fz * u + fx * v, l.z - fx * u + fz * v)
    data.buildings.push({ p, l: 2 + ((i * 7) % 3 ? 1 : 0), t: 0, n: 'Köfteciler Sokağı' })
  })
  const r = lane(data)
  if (r) data.pois.push({ n: 'Köfteciler Sokağı', k: 'attraction', x: r.p[2], z: r.p[3] })
}

const tex = (cv: HTMLCanvasElement) => {
  const t = new THREE.CanvasTexture(cv)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return t
}
/** the whole street in a few draw calls: plain paints become vertex colours, the rest is joined by material */
function melt(group: THREE.Group) {
  group.updateMatrixWorld(true)
  const back = group.matrixWorld.clone().invert()
  const wood = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.68 }),
    metal = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.36, metalness: 0.75 })
  const sets = new Map<THREE.Material, THREE.BufferGeometry[]>()
  const gone: THREE.Mesh[] = []
  group.traverse((o) => {
    const m = o as THREE.Mesh
    if (!m.isMesh || (m as unknown as THREE.InstancedMesh).isInstancedMesh || Array.isArray(m.material)) return
    const s = m.material as THREE.MeshStandardMaterial
    const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone()
    g.applyMatrix4(back.clone().multiply(m.matrixWorld))
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k)
    let to: THREE.Material = s
    if (s.isMeshStandardMaterial && !s.map && !s.transparent && s.onBeforeCompile === THREE.Material.prototype.onBeforeCompile && s.emissive.getHex() === 0 && !s.vertexColors) {
      to = s.metalness > 0.3 ? metal : wood
      const n = g.getAttribute('position').count,
        c = new Float32Array(n * 3)
      for (let i = 0; i < n; i++) s.color.toArray(c, i * 3)
      g.setAttribute('color', new THREE.BufferAttribute(c, 3))
    }
    const l = sets.get(to)
    if (l) l.push(g)
    else sets.set(to, [g])
    gone.push(m)
  })
  for (const m of gone) {
    m.removeFromParent()
    m.geometry.dispose()
  }
  for (const [mat, l] of sets) {
    const m = new THREE.Mesh(mergeGeometries(l)!, mat)
    m.castShadow = mat === wood || mat === metal || (mat as THREE.MeshStandardMaterial).side === THREE.DoubleSide
    m.receiveShadow = true
    group.add(m)
  }
}
/** a dining room 5.2 m deep: x along the front, y up, z inwards, metres */
const ROOM = /* glsl */ `
float rh(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float rb(vec2 p, vec2 c, vec2 h) { vec2 q = abs(p - c) - h; return 1.0 - smoothstep(-0.006, 0.006, max(q.x, q.y)); }
vec3 backWall(vec2 p, float s) {
  // white tiles up to the shoulder, warm plaster above
  vec2 t = p / vec2(0.3, 0.15); t.x += 0.5 * mod(floor(t.y), 2.0); vec2 f = fract(t);
  float j = step(0.03, f.x) * step(0.06, f.y);
  vec3 c = p.y < 1.55 ? mix(vec3(0.42, 0.38, 0.33), vec3(0.8, 0.77, 0.7) * (0.92 + 0.12 * rh(floor(t))), j) : mix(vec3(0.72, 0.5, 0.29), vec3(0.62, 0.3, 0.2), step(1.5, s));
  c = mix(c, vec3(0.3, 0.17, 0.09), rb(p, vec2(0.0, 1.57), vec2(20.0, 0.035)));
  // framed photographs, the menu board
  float k = floor(p.x / 0.9 + 0.5); vec2 q = vec2(p.x - k * 0.9, p.y - 2.02 - 0.05 * mod(k, 2.0));
  c = mix(c, vec3(0.14, 0.08, 0.05), rb(q, vec2(0.0), vec2(0.27, 0.2)));
  vec3 ph = mix(vec3(0.5, 0.62, 0.7), vec3(0.36, 0.42, 0.22), smoothstep(-0.02, 0.0, 0.06 * sin(q.x * 14.0 + k * 2.0) - q.y));
  c = mix(c, ph * (0.7 + 0.5 * rh(vec2(k, s))), rb(q, vec2(0.0), vec2(0.23, 0.16)));
  float bx = s < 0.5 ? -1.6 : 1.3;
  c = mix(c, vec3(0.05, 0.07, 0.06), rb(p, vec2(bx, 2.0), vec2(0.75, 0.34)));
  float ln = step(0.45, fract(p.y * 9.0)) * step(0.35, rh(floor(p * vec2(26.0, 9.0))));
  c = mix(c, vec3(0.85, 0.82, 0.7), ln * rb(p, vec2(bx, 1.96), vec2(0.66, 0.25)) * 0.8);
  // hood over the coals and the steel counter
  c = mix(c, vec3(0.5, 0.53, 0.55) * (0.8 + 0.4 * p.y / 2.6), rb(p, vec2(-bx, 1.95), vec2(0.95 - (p.y - 1.7) * 0.5, 0.26)));
  c = mix(c, vec3(1.6, 0.5, 0.12), rb(p, vec2(-bx, 1.14), vec2(0.75, 0.03)));
  c = mix(c, vec3(0.55, 0.58, 0.6) * (0.75 + 0.25 * step(0.02, abs(fract(p.x * 1.2) - 0.5))), rb(p, vec2(-bx, 0.55), vec2(1.1, 0.55)));
  return c;
}
vec3 room(vec3 o, vec3 d, float s) {
  const float DEEP = 5.2, TALL = 2.62, HALF = 4.0;
  vec3 e = vec3(d.x > 0.0 ? HALF : -HALF, d.y > 0.0 ? TALL : 0.0, DEEP);
  vec3 t = (e - o) / (d + vec3(equal(d, vec3(0.0))) * 1e-5);
  float m = min(t.x, min(t.y, t.z)); vec3 p = o + d * m; vec3 c;
  if (m == t.z) c = backWall(p.xy, s);
  else if (m == t.x) c = backWall(vec2(p.z + 7.0, p.y), s) * 0.82;
  else if (d.y > 0.0) { // ceiling with its lamps
    c = vec3(0.7, 0.66, 0.6); vec2 q = vec2(mod(p.x, 2.0) - 1.0, mod(p.z, 1.7) - 0.85);
    c = mix(c, vec3(2.4, 2.1, 1.6), 1.0 - smoothstep(0.11, 0.13, length(q))); c *= 0.8 + 0.5 * exp(-3.0 * length(q));
  } else { // chequered floor
    vec2 q = floor(p.xz / 0.4); c = mix(vec3(0.5, 0.45, 0.38), vec3(0.24, 0.14, 0.1), mod(q.x + q.y, 2.0));
    vec2 g = fract(p.xz / 0.4); c *= 0.7 + 0.3 * step(0.02, min(g.x, g.y));
    vec2 w = vec2(mod(p.x, 2.0) - 1.0, mod(p.z - 0.6, 1.7) - 0.85); c *= 1.0 - 0.5 * exp(-4.0 * dot(w, w)); // shade under the tables
  }
  c *= 1.0 - 0.07 * p.z;
  // table tops and their legs, chairs beside them: slabs and thin upright cards met by the same ray
  float best = m;
  if (d.y < 0.0) {
    float a = (0.74 - o.y) / d.y; vec3 h = o + d * a;
    vec2 q = vec2(mod(h.x, 2.0) - 1.0, mod(h.z - 0.6, 1.7) - 0.85);
    if (a > 0.0 && a < best && h.z > 0.6 && abs(q.x) < 0.45 && abs(q.y) < 0.35) {
      best = a; c = mix(vec3(0.75, 0.72, 0.65), vec3(0.6, 0.1, 0.08), step(0.5, fract((q.x + 5.0) * 6.0)) * 0.55 + step(0.5, fract((q.y + 5.0) * 6.0)) * 0.4);
      c = mix(c, vec3(0.95), 1.0 - smoothstep(0.1, 0.11, length(q - vec2(0.18, 0.08)))); c = mix(c, vec3(0.32, 0.14, 0.07), 1.0 - smoothstep(0.05, 0.06, length(q - vec2(0.18, 0.08))));
      c = mix(c, vec3(0.6, 0.12, 0.08), 1.0 - smoothstep(0.03, 0.036, length(q + vec2(0.22, 0.1))));
    }
  }
  for (int i = 0; i < 3; i++) {
    float z = 1.45 + 1.7 * float(i), a = (z - o.z) / d.z; if (a > best) break;
    vec3 h = o + d * a; float x = mod(h.x, 2.0) - 1.0, u = abs(x);
    float leg = step(abs(u - 0.38), 0.025) * step(h.y, 0.74);
    float ch = step(abs(u - 0.82), 0.02) * step(h.y, 0.92) + step(abs(u - 0.68), 0.16) * step(abs(h.y - 0.45), 0.025) + step(abs(u - 0.54), 0.018) * step(h.y, 0.45);
    if (leg + ch > 0.0) { c = vec3(0.3, 0.16, 0.08) * (1.0 - 0.07 * z); break; }
  }
  return c;
}
`
function signTexture(n: string, bg: string, fg: string) {
  const [cv, g] = makeCanvas(1024, 144)
  const gr = g.createLinearGradient(0, 0, 0, 144)
  gr.addColorStop(0, bg)
  gr.addColorStop(1, '#' + new THREE.Color(bg).multiplyScalar(0.6).getHexString())
  g.fillStyle = gr
  g.fillRect(0, 0, 1024, 144)
  g.strokeStyle = fg
  g.lineWidth = 4
  g.strokeRect(10, 10, 1004, 124)
  g.fillStyle = fg
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  let s = 92
  do g.font = `800 ${(s -= 2)}px Georgia, "Times New Roman", serif`
  while (g.measureText(n).width > 800)
  g.fillText(n, 512, 66)
  g.font = '600 24px "Segoe UI", sans-serif'
  g.fillText('KÖFTE · IZGARA · PİYAZ', 512, 118)
  // skewers left and right
  for (const x of [70, 954]) {
    g.save()
    g.translate(x, 72)
    g.rotate(x < 500 ? -0.5 : 0.5)
    g.fillRect(-2, -52, 4, 104)
    for (let i = -2; i <= 2; i++) {
      g.beginPath()
      g.ellipse(0, i * 18, 11, 7, 0, 0, 7)
      g.fill()
    }
    g.restore()
  }
  return tex(cv)
}

export async function buildKofteciler(data: WorldData, hf: Heightfield) {
  const group = new THREE.Group()
  group.name = 'st:kofteciler'
  const shops: Shop[] = [],
    npcs: NpcDef[] = [],
    solids: { x: number; z: number; r: number }[] = [],
    grills: { x: number; y: number; z: number }[] = [],
    fronts: { x: number; z: number }[] = []
  const wood = plain('#7b4a28', 0.6),
    steel = plain('#b9bec2', 0.32, 0.8),
    dark = plain('#26221f', 0.75),
    cloth = plain('#f3efe4', 0.85),
    meat = plain('#4d2414', 0.55),
    green = plain('#4f8a2e', 0.5),
    tomato = plain('#c3281c', 0.4)
  const coal = new THREE.MeshStandardMaterial({ color: '#2a0f06', emissive: '#ff4a12', emissiveIntensity: 1.6, roughness: 1 })
  const bulb = new THREE.MeshBasicMaterial({ color: '#ffdf9e', toneMapped: false })
  const glass = new THREE.MeshStandardMaterial({ color: '#dfeaf0', transparent: true, opacity: 0.14, roughness: 0.03, metalness: 0.2, depthWrite: false })
  const night = shared.uNight
  const glowing: { m: THREE.MeshStandardMaterial; day: number; night: number }[] = []
  const lit = (t: THREE.Texture, day: number, nt: number, rough: number) => {
    const m = new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: '#ffffff', emissiveIntensity: day, roughness: rough })
    glowing.push({ m, day, night: nt })
    return m
  }
  // interior mapping: behind the glass a whole dining room is ray-traced, with nothing but one flat pane drawn
  const rooms = [0, 1, 2].map((s) => {
    const m = new THREE.MeshStandardMaterial({ color: '#000000', emissive: '#ffffff', emissiveIntensity: 0.5, roughness: 1 })
    m.userData.noOv = true
    m.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vRm;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRm = uv;')
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec2 vRm;\n' + ROOM)
        .replace('#include <emissivemap_fragment>', `{
          vec3 n = normalize(vNormal), up = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz), rt = cross(up, n), d = -normalize(vViewPosition);
          totalEmissiveRadiance *= room(vec3(vRm, 0.0), vec3(dot(d, rt), dot(d, up), max(-dot(d, n), 0.02)), ${s.toFixed(1)});
        }`)
    }
    m.customProgramCacheKey = () => 'kofte-room' + s
    glowing.push({ m, day: 0.42, night: 0.85 })
    return m
  })
  let id = 240000
  const all = lots(data)
  const stripes = new Map<string, THREE.Material>()
  const stripe = (a: string) => {
    let m = stripes.get(a)
    if (!m) {
      const [cv, g] = makeCanvas(256, 32)
      for (let i = 0; i < 8; i++) (g.fillStyle = i % 2 ? '#f6f1e4' : a), g.fillRect(i * 32, 0, 32, 32)
      stripes.set(a, (m = new THREE.MeshStandardMaterial({ map: tex(cv), roughness: 0.88, side: THREE.DoubleSide })))
    }
    return m
  }
  for (let i = 0; i < all.length; i++) {
    const l = all[i]
    await pause()
    const [n, bg, fg] = NAMES[i % NAMES.length]
    const rnd = mulberry(900 + i)
    const c = new Collector()
    const paint = plain(bg, 0.45)
    const W = l.w - 0.3
    // ground-floor front: pilasters, fascia, folding glass, room behind it
    const pane = new THREE.PlaneGeometry(W - 0.5, 2.62)
    const uv = pane.getAttribute('uv') as THREE.BufferAttribute
    for (let k = 0; k < uv.count; k++) uv.setXY(k, (uv.getX(k) - 0.5) * (W - 0.5), uv.getY(k) * 2.62)
    c.add(pane, rooms[i % 3], c.place(0, 1.46, 0.05))
    // the shop itself, where no building stands behind the front
    c.box(W - 0.06, 3.6, 3, 0, 0.1, -1.5, plain('#b9ae9a', 0.9), plain('#6d665c', 0.95))
    c.box(W, 0.18, 0.42, 0, 0, 0.21, plain('#8d8578', 0.8), plain('#a39b8c', 0.8))
    for (const s of [-1, 1]) c.box(0.3, 3.5, 0.34, s * (W / 2 - 0.15), 0, 0.17, paint, paint)
    c.box(W, 0.14, 0.36, 0, 2.76, 0.18, paint, paint)
    c.add(new THREE.PlaneGeometry(W - 0.6, 2.6), glass, c.place(0, 1.46, 0.3))
    for (let k = 0; k <= 5; k++) c.box(0.06, 2.58, 0.07, -W / 2 + 0.32 + (k * (W - 0.64)) / 5, 0.18, 0.3, dark, dark)
    c.box(W - 0.6, 0.06, 0.07, 0, 0.98, 0.3, dark, dark)
    c.box(W, 0.86, 0.2, 0, 2.9, 0.14, dark, dark)
    c.add(new THREE.PlaneGeometry(W - 0.06, 0.84), lit(signTexture(n, bg, fg), 0.12, 0.95, 0.4), c.place(0, 3.33, 0.25))
    for (let k = 0; k < 4; k++) {
      const x = -W / 2 + 0.9 + (k * (W - 1.8)) / 3
      c.box(0.04, 0.04, 0.5, x, 3.92, 0.45, dark, dark)
      c.cone(0.1, 0.13, x, 3.82, 0.7, dark, 10)
      c.sphere(0.05, x, 3.82, 0.7, bulb)
    }
    // awning
    c.add(new THREE.PlaneGeometry(W, 1.75), stripe(bg), c.place(0, 2.62, 1.08, 0, -1.25))
    c.add(new THREE.PlaneGeometry(W, 0.26), stripe(bg), c.place(0, 2.22, 1.91))
    for (const s of [-1, 1]) c.add(new THREE.CylinderGeometry(0.02, 0.02, 1.7, 6), steel, c.place(s * (W / 2 - 0.1), 2.5, 1.05, 0, 1.2))
    // charcoal grill with its hood pipe, at one end of the front
    const gx = (i % 2 ? 1 : -1) * (W / 2 - 1.15)
    c.box(1.5, 0.62, 0.56, gx, 0.26, 0.95, steel, dark)
    c.box(1.36, 0.05, 0.42, gx, 0.87, 0.95, dark, coal)
    for (const a of [-0.65, 0.65]) for (const b of [-0.2, 0.2]) c.box(0.05, 0.28, 0.05, gx + a, 0, 0.95 + b, dark, dark)
    for (let k = 0; k < 9; k++) {
      c.box(0.012, 0.012, 0.66, gx - 0.6 + k * 0.15, 0.96, 0.98, steel, steel)
      for (let q = 0; q < 3; q++) c.add(new THREE.SphereGeometry(0.048, 9, 7).scale(0.85, 0.6, 1.35), k % 4 === 3 ? (q % 2 ? green : tomato) : meat, c.place(gx - 0.6 + k * 0.15, 0.985, 0.82 + q * 0.13))
    }
    // two small tables with stools on the pavement
    const seats: [number, number, number, number][] = []
    for (let t = 0; t < 2; t++) {
      const tx = -gx * 0.25 + (t ? 1.35 : -0.85) * (i % 2 ? -1 : 1),
        tz = 1.25
      c.cyl(0.03, 0.03, 0.68, tx, 0, tz, dark, 8)
      c.cyl(0.2, 0.22, 0.03, tx, 0, tz, dark, 14)
      c.cyl(0.4, 0.4, 0.03, tx, 0.69, tz, i % 3 ? wood : cloth, 22)
      c.cyl(0.11, 0.09, 0.02, tx - 0.14, 0.72, tz + 0.05, cloth, 14)
      for (let q = 0; q < 4; q++) c.add(new THREE.SphereGeometry(0.03, 7, 5).scale(1.4, 0.6, 0.8), q === 3 ? tomato : meat, c.place(tx - 0.17 + (q % 2) * 0.06, 0.755, tz + 0.03 + (q >> 1) * 0.05))
      c.cyl(0.03, 0.022, 0.09, tx + 0.16, 0.72, tz - 0.06, cloth, 10)
      c.cyl(0.02, 0.026, 0.1, tx + 0.02, 0.72, tz - 0.2, tomato, 8)
      for (let q = 0; q < 3; q++) {
        const a = q * 2.09 + rnd() * 0.6,
          sx = tx + Math.sin(a) * 0.62,
          sz = tz + Math.cos(a) * 0.5
        c.cyl(0.16, 0.16, 0.05, sx, 0.4, sz, wood, 14)
        if (rnd() < 0.62) seats.push([sx, sz, tx, tz])
        for (let e = 0; e < 3; e++) c.cyl(0.014, 0.018, 0.42, sx + Math.sin(e * 2.1) * 0.12, 0, sz + Math.cos(e * 2.1) * 0.12, dark, 6)
      }
    }
    const g = new THREE.Group()
    c.build(g)
    const fx = Math.sin(l.yaw),
      fz = Math.cos(l.yaw)
    // the slab follows the pavement in front of the door
    const y = hf.at(l.x + fx * 1.2, l.z + fz * 1.2) + 0.13
    g.position.set(l.x, y, l.z)
    g.rotation.y = l.yaw
    group.add(g)
    const at = (u: number, v: number): [number, number] => [l.x + fz * u + fx * v, l.z - fx * u + fz * v]
    const [qx, qz] = at(gx, 0.95)
    grills.push({ x: qx, y: y + 1, z: qz })
    solids.push({ x: qx, z: qz, r: 0.75 })
    for (let t = 0; t < 2; t++) {
      const [sx, sz] = at(-gx * 0.25 + (t ? 1.35 : -0.85) * (i % 2 ? -1 : 1), 1.25)
      solids.push({ x: sx, z: sz, r: 0.5 })
    }
    const [nx, nz] = at(gx + (gx > 0 ? -1.1 : 1.1), 0.75)
    const npc: NpcDef = { x: nx, z: nz, yaw: l.yaw, name: FIRST[Math.floor(rnd() * 8)] + ' Usta ' + LAST[Math.floor(rnd() * LAST.length)], role: 'Köfte ustası', shopId: id, shirt: '#f2f1ec', coat: false, female: false, scarf: false, skin: Math.floor(rnd() * 5), hair: Math.floor(rnd() * 5) }
    npcs.push(npc)
    // people eating at the tables
    for (const [sx, sz, tx, tz] of seats) {
      const [x, z] = at(sx, sz),
        [mx, mz] = at(tx, tz)
      const female = rnd() < 0.35
      npcs.push({ x, z, yaw: Math.atan2(mx - x, mz - z), name: (female ? ['Ayşe', 'Zeynep', 'Elif', 'Hatice'] : ['Ali', 'Murat', 'Hasan', 'Yusuf'])[Math.floor(rnd() * 4)], role: 'Müşteri', shopId: -1, shirt: ['#7a2f35', '#2f4a63', '#c9c3b4', '#4d5d48', '#23262b', '#8a6f4d'][Math.floor(rnd() * 6)], coat: false, female, scarf: female && rnd() < 0.5, skin: Math.floor(rnd() * 5), hair: Math.floor(rnd() * 5), sit: true, y: y - 0.02 })
    }
    const [dx, dz] = at(gx + (gx > 0 ? -1.1 : 1.1), 2.2)
    shops.push({
      id: id++, n, kind: 'vendor', x: dx, z: dz, fuel: false, npc,
      items: [KOFTE.salcali, KOFTE.porsiyon, KOFTE.salgam, REGIONAL.harputkofte, REGIONAL.iclikofte, REGIONAL.ayran, REGIONAL.cay],
      greet: ['Köfteciler Sokağı’na hoş geldin gakgoş! Közde yeni pişti.', 'Salçalı mı olsun, porsiyon mu?', 'Otur hele, ayranın benden!'],
    })
    fronts.push({ x: l.x, z: l.z })
  }

  // ---- the arch over the mouth of the lane and strings of lamps along it ----
  const r = lane(data)
  if (r) {
    const c = new Collector()
    const dx = r.p[2] - r.p[0],
      dz = r.p[3] - r.p[1],
      L = Math.hypot(dx, dz)
    const tx = dx / L,
      tz = dz / L
    const ax = r.p[0] + tx * 10.5,
      az = r.p[1] + tz * 10.5,
      ay = hf.at(ax, az)
    const yaw = Math.atan2(-tx, -tz)
    const iron = plain('#3a1016', 0.5, 0.4)
    for (const s of [-1, 1]) {
      c.box(0.46, 5.2, 0.46, s * 5.1, -0.3, 0, iron, iron)
      c.box(0.62, 0.5, 0.62, s * 5.1, -0.1, 0, dark, dark)
      c.sphere(0.2, s * 5.1, 5.15, 0, bulb)
    }
    c.box(10.4, 1.25, 0.3, 0, 4.35, 0, iron, iron)
    const [cv, q] = makeCanvas(2048, 256)
    q.fillStyle = '#6d0f1f'
    q.fillRect(0, 0, 2048, 256)
    q.strokeStyle = '#f2c14e'
    q.lineWidth = 10
    q.strokeRect(16, 16, 2016, 224)
    q.fillStyle = '#fff3d6'
    q.textAlign = 'center'
    q.textBaseline = 'middle'
    q.font = '800 138px Georgia, serif'
    q.fillText('KÖFTECİLER SOKAĞI', 1024, 112)
    q.font = '600 40px "Segoe UI", sans-serif'
    q.fillStyle = '#f2c14e'
    q.fillText('HORASAN SOKAK · İZZETPAŞA MAHALLESİ', 1024, 208)
    const sm = lit(tex(cv), 0.14, 0.95, 0.45)
    c.add(new THREE.PlaneGeometry(10.1, 1.24), sm, c.place(0, 4.97, 0.16))
    c.add(new THREE.PlaneGeometry(10.1, 1.24), sm, c.place(0, 4.97, -0.16, Math.PI))
    const g = new THREE.Group()
    c.build(g)
    g.position.set(ax, ay, az)
    g.rotation.y = yaw
    group.add(g)
    for (const s of [-1, 1]) solids.push({ x: ax - tz * 5.1 * s, z: az + tx * 5.1 * s, r: 0.4 })
    // lamps hang from front to front
    const lamps: THREE.Matrix4[] = [],
      wire: number[] = []
    for (let i = 0; i + 3 < r.p.length; i += 2) {
      const sx = r.p[i + 2] - r.p[i],
        sz = r.p[i + 3] - r.p[i + 1],
        l = Math.hypot(sx, sz)
      for (let s = 17; s < l - 9; s += 8.4) {
        const x = r.p[i] + (sx * s) / l,
          z = r.p[i + 1] + (sz * s) / l,
          y = hf.at(x, z) + 5
        let last: [number, number, number] | null = null
        for (let k = 0; k <= 12; k++) {
          const o = (k / 12 - 0.5) * 2 * WALL
          const p: [number, number, number] = [x - (sz / l) * o, y - (1 - (o / WALL) ** 2) * 0.75, z + (sx / l) * o]
          if (last) wire.push(...last, ...p)
          last = p
          if (k && k < 12) lamps.push(new THREE.Matrix4().makeTranslation(p[0], p[1] - 0.09, p[2]))
        }
      }
    }
    const lm = new THREE.InstancedMesh(new THREE.SphereGeometry(0.06, 8, 6), bulb, lamps.length)
    lamps.forEach((m, i) => lm.setMatrixAt(i, m))
    lm.computeBoundingSphere()
    group.add(lm)
    const wg = new THREE.BufferGeometry()
    wg.setAttribute('position', new THREE.Float32BufferAttribute(wire, 3))
    group.add(new THREE.LineSegments(wg, new THREE.LineBasicMaterial({ color: '#1b1b1b' })))
  }
  melt(group)
  let t = 0
  const mx = all.length ? all.reduce((s, l) => s + l.x, 0) / all.length : 1e9,
    mz = all.length ? all.reduce((s, l) => s + l.z, 0) / all.length : 1e9
  /** smoke over the grills; `puff` puts one into the smoke system */
  const update = (dt: number, cx: number, cz: number, puff: (x: number, y: number, z: number) => void) => {
    if (Math.hypot(cx - mx, cz - mz) > 220) return
    for (const q of glowing) q.m.emissiveIntensity = q.day + (q.night - q.day) * night.value
    coal.emissiveIntensity = 1.5 + 0.35 * Math.sin(performance.now() * 0.004) + 0.2 * Math.sin(performance.now() * 0.013)
    t += dt
    while (t > 0.05 && grills.length) {
      t -= 0.05
      const g = grills[Math.floor(Math.random() * grills.length)]
      if (Math.hypot(g.x - cx, g.z - cz) < 90) puff(g.x + (Math.random() - 0.5) * 1.1, g.y, g.z + (Math.random() - 0.5) * 0.3)
    }
    if (t > 1) t = 0
  }
  return { group, shops, npcs, solids, fronts, update }
}
