import * as THREE from 'three'

/** The player's own face: sliders that move the bones and the flesh of the modelled head. All run from −1 to 1, 0 is the face as sculpted. */
export const FACE = [
  ['faceW', 'Yüz genişliği'], ['jawW', 'Çene genişliği'], ['chinL', 'Çene uzunluğu'], ['chinP', 'Çene çıkıklığı'],
  ['cheek', 'Elmacık kemiği'], ['forehead', 'Alın yüksekliği'], ['browH', 'Kaş yüksekliği'], ['eyeS', 'Göz büyüklüğü'],
  ['eyeD', 'Göz aralığı'], ['noseL', 'Burun uzunluğu'], ['noseW', 'Burun genişliği'], ['noseP', 'Burun çıkıklığı'],
  ['mouthW', 'Ağız genişliği'], ['lipF', 'Dudak dolgunluğu'], ['ear', 'Kulak açıklığı'], ['head', 'Kafa uzunluğu'],
] as const
export type FaceKey = (typeof FACE)[number][0]
export type Face = Partial<Record<FaceKey, number>>

/** shared by the materials of everybody; only the row of the player is bent */
export const faceRow = { value: -1 }
export const faceVec = { value: [0, 1, 2, 3].map(() => new THREE.Vector4()) }
export function setFace(f: Face | undefined) {
  const v = FACE.map(([k]) => Math.max(-1.3, Math.min(1.3, Number(f?.[k]) || 0)))
  faceVec.value.forEach((q, i) => q.set(v[i * 4], v[i * 4 + 1], v[i * 4 + 2], v[i * 4 + 3]))
}
const on = (k: FaceKey) => {
  const i = FACE.findIndex((f) => f[0] === k)
  return `uFace[${i >> 2}].${'xyzw'[i & 3]}`
}
/** the same bend for skin, hair, beard, eyes and hats, so that nothing comes apart */
export const FACE_GLSL = `
uniform vec4 uFace[4]; uniform float uFaceRow;
float fG(float v, float c, float s) { float q = (v - c) / s; return exp(-q * q); }
vec3 faceWarp(vec3 p) {
  float k = smoothstep(1.475, 1.515, p.y);
  if (k <= 0.0) return p;
  vec3 o = p; float ax = abs(p.x), sg = p.x < 0.0 ? -1.0 : 1.0, fr = smoothstep(-0.02, 0.05, p.z);
  float nx = fG(p.x, 0.0, 0.022), lip = fG(p.y, 1.545, 0.012) * fr;
  o.x *= 1.0 + 0.10 * ${on('faceW')} * k + 0.16 * ${on('jawW')} * (1.0 - smoothstep(1.525, 1.59, p.y)) * k
    + 0.38 * ${on('noseW')} * fG(p.y, 1.573, 0.013) * nx * fr + 0.28 * ${on('mouthW')} * lip * fG(p.x, 0.0, 0.036);
  o.x += sg * (0.0038 * ${on('eyeD')} * fG(p.y, 1.612, 0.022) * fG(ax, 0.0315, 0.022) * fr
    + 0.007 * ${on('cheek')} * fG(p.y, 1.585, 0.021) * fG(ax, 0.056, 0.026) * fr + 0.009 * ${on('ear')} * smoothstep(0.076, 0.092, ax) * fG(p.y, 1.598, 0.04));
  o.y += -0.013 * ${on('chinL')} * (1.0 - smoothstep(1.502, 1.56, p.y)) * k * fr
    - 0.0075 * ${on('noseL')} * fG(p.y, 1.574, 0.014) * nx * fr
    + 0.0055 * ${on('browH')} * fG(p.y, 1.633, 0.012) * fG(ax, 0.034, 0.03) * fr
    + 0.013 * ${on('forehead')} * smoothstep(1.64, 1.71, p.y) + 0.045 * ${on('head')} * (p.y - 1.59) * k * 2.0
    + (p.y - 1.545) * 0.5 * ${on('lipF')} * lip * fG(p.x, 0.0, 0.026);
  o.z += 0.010 * ${on('chinP')} * fG(p.y, 1.512, 0.019) * fG(p.x, 0.0, 0.034) * fr
    + 0.011 * ${on('noseP')} * fG(p.x, 0.0, 0.0125) * smoothstep(1.562, 1.576, p.y) * (1.0 - smoothstep(1.585, 1.622, p.y)) * smoothstep(0.08, 0.1, p.z)
    + 0.005 * ${on('cheek')} * fG(p.y, 1.583, 0.02) * fG(ax, 0.05, 0.022) * fr + 0.0045 * ${on('lipF')} * lip * fG(p.x, 0.0, 0.026);
  vec2 e = vec2(ax - 0.0315, p.y - 1.6105);
  float q = 0.2 * ${on('eyeS')} * exp(-dot(e, e) / 0.0006) * fr;
  o.x += sg * e.x * q; o.y += e.y * q;
  return o;
}
// eyeballs move as a whole
vec3 eyeWarp(vec3 p) {
  vec3 c = vec3(p.x < 0.0 ? -0.0315 : 0.0315, 1.6105, 0.0718);
  return faceWarp(vec3(c.xy, 0.085)) - vec3(0.0, 0.0, 0.085 - c.z) + (p - c) * (1.0 + 0.2 * ${on('eyeS')});
}
vec3 faceNormal(vec3 p, vec3 n) {
  vec3 t = normalize(cross(n, abs(n.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0))), b = cross(n, t), w = faceWarp(p);
  return normalize(cross(faceWarp(p + t * 0.002) - w, faceWarp(p + b * 0.002) - w));
}
`

// ---- from a photograph ------------------------------------------------------------------------------------------------
export const POINTS = ['sac', 'kasL', 'kasR', 'gozL', 'gozR', 'yanakL', 'yanakR', 'burunL', 'burunR', 'burun', 'agizL', 'agizR', 'ceneL', 'ceneR', 'cene'] as const
export type PointName = (typeof POINTS)[number]
export type Marks = Record<PointName, [number, number]>
export const SIDE = ['alin', 'burunUcu', 'dudak', 'ceneUcu'] as const
export type SideMarks = Record<(typeof SIDE)[number], [number, number]>

/** what the distances between the marks say about the head, against the same distances on the modelled one (metres) */
export function measure(m: Marks, side?: SideMarks | null, beard = false): Face {
  // level the eyes first
  const dx = m.gozR[0] - m.gozL[0],
    dy = m.gozR[1] - m.gozL[1]
  const a = -Math.atan2(dy, dx),
    c = Math.cos(a),
    s = Math.sin(a)
  const cx = (m.gozL[0] + m.gozR[0]) / 2,
    cy = (m.gozL[1] + m.gozR[1]) / 2
  const p = (k: PointName): [number, number] => [(m[k][0] - cx) * c - (m[k][1] - cy) * s, (m[k][0] - cx) * s + (m[k][1] - cy) * c]
  const w = (l: PointName, r: PointName) => Math.abs(p(r)[0] - p(l)[0])
  // metres per pixel; under a full beard only the distance of the eyes can be trusted
  const u = beard ? 0.063 / w('gozL', 'gozR') : 1 / ((p('cene')[1] / 0.1055 + w('yanakL', 'yanakR') / 0.142) / 2)
  const lim = (v: number) => (Number.isFinite(v) ? Math.round(Math.max(-1, Math.min(1, v)) * 100) / 100 : 0)
  const W = w('yanakL', 'yanakR') * u,
    J = w('ceneL', 'ceneR') * u
  const faceW = lim((W / 0.142 - 1) / 0.1)
  const f: Face = {
    faceW,
    jawW: lim((J / (0.121 * (1 + 0.1 * faceW)) - 1) / 0.16),
    chinL: lim((p('cene')[1] * u - 0.1055) / 0.013),
    eyeD: lim((w('gozL', 'gozR') * u - 0.0618) / 0.0076),
    noseW: lim((w('burunL', 'burunR') * u - 0.03) / 0.0085),
    noseL: lim((p('burun')[1] * u - 0.041) / 0.0085),
    mouthW: lim((w('agizL', 'agizR') * u - 0.05) / 0.014),
    browH: lim((-((p('kasL')[1] + p('kasR')[1]) / 2) * u - 0.0232) / 0.0055),
    forehead: lim((-p('sac')[1] * u - 0.0695) / 0.013),
    cheek: lim((W / Math.max(0.09, J) - 1.175) / 0.14),
  }
  if (beard) f.jawW = f.chinL = f.cheek = 0
  if (side) {
    // how far nose and chin stand out before the line from the forehead to the lips
    const [fx, fy] = side.alin,
      [lx, ly] = side.dudak
    const L = Math.hypot(lx - fx, ly - fy) || 1
    const sg = Math.sign((side.burunUcu[0] - fx) * (ly - fy) - (side.burunUcu[1] - fy) * (lx - fx)) || 1
    const out = (q: [number, number]) => (sg * ((q[0] - fx) * (ly - fy) - (q[1] - fy) * (lx - fx))) / L / L
    f.noseP = lim((out(side.burunUcu) - 0.225) / 0.11)
    f.chinP = lim((out(side.ceneUcu) + 0.1) / 0.12)
  }
  return f
}
