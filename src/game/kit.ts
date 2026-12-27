import * as THREE from 'three'
import { makeCanvas } from './util'

/** Elazığspor shirts (claret and white, no club logo): 0 home, 1 away, 2 third */
export const KIT_SLEEVE = ['#6d1429', '#f1efe9', '#17181b']
/** instance colour that tells the shader which shirt to draw */
export const KIT_CODE = ['#000000', '#bc0000', '#ff0000']
const CLARET = '#6d1429',
  WHITE = '#f4f2ec',
  BLACK = '#17181b'
const S = 256

function paint(g: CanvasRenderingContext2D, x0: number, y0: number, k: number, back: boolean) {
  g.save()
  g.beginPath()
  g.rect(x0, y0, S, S)
  g.clip()
  g.translate(x0, y0)
  g.fillStyle = k === 0 ? CLARET : k === 1 ? WHITE : BLACK
  g.fillRect(0, 0, S, S)
  if (k === 0) {
    g.fillStyle = WHITE
    for (let i = 0; i < 5; i++) g.fillRect(14 + i * 51, 0, 24, S)
  } else if (k === 1) {
    g.fillStyle = CLARET
    if (!back) g.fillRect(0, 82, S, 52)
    g.fillRect(0, S - 16, S, 10)
  } else {
    g.fillStyle = CLARET
    g.fillRect(28, 0, 9, S)
    g.fillRect(S - 37, 0, 9, S)
  }
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  const ink = k === 1 ? (back ? CLARET : WHITE) : WHITE
  if (k === 0) {
    g.fillStyle = CLARET
    if (back) g.fillRect(52, 52, 152, 158)
    else g.fillRect(46, 88, 164, 40)
  }
  g.fillStyle = ink
  if (back) {
    g.font = '800 23px Arial'
    g.fillText('ELAZIĞSPOR', S / 2, 68, 140)
    g.font = '900 122px Arial'
    g.fillText('23', S / 2, 144)
  } else {
    g.font = '900 34px Arial'
    g.fillText('ELAZIĞ', S / 2, 109, 152)
    // round badge with the plate number instead of a crest
    g.fillStyle = k === 1 ? CLARET : WHITE
    g.beginPath()
    g.arc(172, 62, 13, 0, 7)
    g.fill()
    g.fillStyle = k === 1 ? WHITE : CLARET
    g.font = '800 15px Arial'
    g.fillText('23', 172, 63)
  }
  g.restore()
}

let atlas: THREE.CanvasTexture | null = null
function kitAtlas() {
  if (atlas) return atlas
  const [cv, g] = makeCanvas(S * 3, S * 2)
  for (let k = 0; k < 3; k++) {
    paint(g, k * S, 0, k, false)
    paint(g, k * S, S, k, true)
  }
  atlas = new THREE.CanvasTexture(cv)
  atlas.colorSpace = THREE.SRGBColorSpace
  atlas.anisotropy = 8
  return atlas
}

/** cloth that projects the shirt print onto the sculpted torso */
export function kitMaterial(geo: THREE.BufferGeometry): THREE.MeshStandardMaterial {
  geo.computeBoundingBox()
  const b = geo.boundingBox!
  const m = new THREE.MeshStandardMaterial({ roughness: 0.78, vertexColors: true })
  m.userData.noOv = true
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uKit = { value: kitAtlas() }
    sh.uniforms.uLo = { value: new THREE.Vector2(b.min.x, b.min.y) }
    sh.uniforms.uSz = { value: new THREE.Vector2(b.max.x - b.min.x, b.max.y - b.min.y) }
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vKP; varying float vKN; varying float vKit;')
      .replace('#include <color_vertex>', '#include <color_vertex>\nvColor.rgb = color.rgb; vKP = position; vKN = normal.z; vKit = 0.0;\n#ifdef USE_INSTANCING_COLOR\nvKit = instanceColor.r > 0.8 ? 2.0 : (instanceColor.r > 0.2 ? 1.0 : 0.0);\n#endif')
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vKP; varying float vKN; varying float vKit; uniform sampler2D uKit; uniform vec2 uLo, uSz;')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        vec2 kq = clamp((vKP.xy - uLo) / uSz, 0.004, 0.996);
        float kBack = step(vKN, 0.0);
        if (kBack > 0.5) kq.x = 1.0 - kq.x;
        vec2 kuv = vec2((floor(vKit + 0.5) + kq.x) / 3.0, (kq.y + 1.0 - kBack) / 2.0);
        diffuseColor.rgb *= textureGrad(uKit, kuv, dFdx(vKP.xy) / uSz / vec2(3.0, 2.0), dFdy(vKP.xy) / uSz / vec2(3.0, 2.0)).rgb;`,
      )
  }
  return m
}

const posters = new Map<string, THREE.MeshStandardMaterial>()
/** a shirt pinned to a wall or shown in a shop window */
export function kitPoster(k: number, back: boolean): THREE.MeshStandardMaterial {
  const key = k + '|' + back
  let m = posters.get(key)
  if (!m) {
    const [cv, g] = makeCanvas(320, 384)
    g.beginPath()
    g.moveTo(112, 40)
    g.quadraticCurveTo(160, 74, 208, 40)
    g.lineTo(254, 58)
    g.lineTo(316, 150)
    g.lineTo(268, 182)
    g.lineTo(248, 150)
    g.lineTo(250, 356)
    g.lineTo(70, 356)
    g.lineTo(72, 150)
    g.lineTo(52, 182)
    g.lineTo(4, 150)
    g.lineTo(66, 58)
    g.closePath()
    g.save()
    g.clip()
    g.fillStyle = KIT_SLEEVE[k]
    g.fillRect(0, 0, 320, 384)
    g.translate(68, 36)
    g.scale(0.72, 1.26)
    paint(g, 0, 0, k, back)
    g.restore()
    g.strokeStyle = 'rgba(0,0,0,0.35)'
    g.lineWidth = 2
    g.stroke()
    const t = new THREE.CanvasTexture(cv)
    t.colorSpace = THREE.SRGBColorSpace
    t.anisotropy = 4
    posters.set(key, (m = new THREE.MeshStandardMaterial({ map: t, alphaTest: 0.5, roughness: 0.85, side: THREE.DoubleSide })))
  }
  return m
}
