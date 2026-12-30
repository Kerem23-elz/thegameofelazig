import * as THREE from 'three'
import type { GameAudio } from './audio'
import { chantOf, roundOf, type Chant, type ChantId } from './chant'
import type { Heightfield } from './data'
import { Football, type MatchEvent } from './football'
import type { Ped, Pedestrians } from './pedestrians'

/** centre of Elazığ Atatürk Stadyumu; the pitch runs along z */
export const STADIUM = { x: -2414, z: 382 }
/** ticket office on the forecourt and the gate beside it, in stadium coordinates */
const OFFICE = { x: -21, z: 82 }
const GATE = { x: -8, z: 78 }
const DOORS = 16.5,
  KICKOFF = 19

/** the club's 2026-27 squad; shirt numbers only where a source gives one */
const SQUAD: { n: string; no?: number }[] = [
  { n: 'Furkan Köse', no: 77 },
  { n: 'Erhan Kartal', no: 20 },
  { n: 'Çağlayan Menderes', no: 4 },
  { n: 'Emir Alagöz' },
  { n: 'Onur Eriş' },
  { n: 'Feyyaz Belen', no: 6 },
  { n: 'Ali Yeşilyurt', no: 58 },
  { n: 'Bünyamin Güler', no: 27 },
  { n: 'Mert Örnek' },
  { n: 'Sertaç Çam', no: 7 },
  { n: 'Kemal Rüzgar' },
]
const RIVALS = [
  { n: 'Somaspor', shirt: '#e9e9e6', shorts: '#17181a' },
  { n: 'Ankaraspor', shirt: '#2a5fb0', shorts: '#f0f0ee' },
  { n: 'Şanlıurfaspor', shirt: '#e6bd22', shorts: '#1d6b3a' },
  { n: 'Kastamonuspor', shirt: '#25262b', shorts: '#25262b' },
  { n: 'Menemen FK', shirt: '#e2c81f', shorts: '#1c2f66' },
  { n: 'Isparta 32 SK', shirt: '#2c8a4a', shorts: '#f0f0ee' },
]

/** floodlights: walls, seats, grass and people inside the bowl shine back, without one more lamp for the whole city to pay for */
const flood = { value: 0 }
export function floodlit(m: THREE.Material) {
  if (m.userData.flood) return
  m.userData.flood = true
  const prev = m.onBeforeCompile
  const key = m.customProgramCacheKey()
  m.onBeforeCompile = (sh, r) => {
    prev.call(m, sh, r)
    sh.uniforms.uFlood = flood
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uFlood;')
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        if (uFlood > 0.0) {
          vec3 fP = (inverse(viewMatrix) * vec4(-vViewPosition, 1.0)).xyz - vec3(${STADIUM.x}.0, 0.0, ${STADIUM.z}.0);
          float fIn = step(abs(fP.x), 63.0) * step(abs(fP.z), 72.0);
          float fPitch = 1.0 - 0.45 * smoothstep(34.0, 60.0, max(abs(fP.x), abs(fP.z) - 18.0));
          totalEmissiveRadiance += diffuseColor.rgb * uFlood * fIn * fPitch;
        }`,
      )
  }
  m.customProgramCacheKey = () => key + '|flood'
  m.needsUpdate = true
}

/** a supporter: standing body, head and two arms that go up when the stand jumps */
function fanGeometry() {
  const pos: number[] = [],
    nor: number[] = [],
    col: number[] = [],
    fix: number[] = [],
    arm: number[] = [],
    idx: number[] = []
  const add = (g: THREE.BufferGeometry, x: number, y: number, z: number, hex: string, fixed: number, a: number) => {
    const b = pos.length / 3
    const p = g.attributes.position,
      n = g.attributes.normal,
      c = new THREE.Color(hex)
    for (let i = 0; i < p.count; i++) {
      pos.push(p.getX(i) + x, p.getY(i) + y, p.getZ(i) + z)
      nor.push(n.getX(i), n.getY(i), n.getZ(i))
      col.push(c.r, c.g, c.b)
      fix.push(fixed)
      arm.push(a)
    }
    const q = g.index
    if (q) for (let i = 0; i < q.count; i++) idx.push(b + q.getX(i))
    else for (let i = 0; i < p.count; i++) idx.push(b + i)
  }
  add(new THREE.CylinderGeometry(0.23, 0.17, 0.6, 6, 1, true).scale(1, 1, 0.62), 0, 1.13, 0, '#ffffff', 0, 0)
  add(new THREE.CylinderGeometry(0.05, 0.23, 0.08, 6, 1, true).scale(1, 1, 0.62), 0, 1.47, 0, '#e8e8e8', 0, 0)
  add(new THREE.CylinderGeometry(0.17, 0.13, 0.83, 5, 1, true).scale(1, 1, 0.7), 0, 0.42, 0, '#262b36', 1, 0)
  add(new THREE.SphereGeometry(0.115, 7, 5).scale(0.9, 1.15, 1), 0, 1.6, 0, '#b98262', 1, 0)
  add(new THREE.SphereGeometry(0.125, 7, 3, 0, Math.PI * 2, 0, Math.PI * 0.42).scale(0.95, 1.1, 1.05), 0, 1.625, -0.015, '#1e1713', 1, 0)
  for (const s of [-1, 1]) {
    add(new THREE.CylinderGeometry(0.056, 0.048, 0.32, 5, 1, true), s * 0.26, 1.25, 0.02, '#f0f0f0', 0, s)
    // the elbow is bent and there is a fist at the end, or raised arms would look like fence posts
    add(new THREE.CylinderGeometry(0.041, 0.03, 0.27, 5, 1, true).rotateX(-0.55), s * 0.26, 0.99, 0.085, '#b98262', 1, s)
    add(new THREE.SphereGeometry(0.047, 5, 4), s * 0.26, 0.85, 0.17, '#b98262', 1, s)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  g.setAttribute('aFix', new THREE.Float32BufferAttribute(fix, 1))
  g.setAttribute('aArm', new THREE.Float32BufferAttribute(arm, 1))
  g.setIndex(idx)
  return g
}
/** what the stand is doing: 0..1 each, and the beat of the song */
interface Mood {
  beat: { value: number }
  hug: { value: number }
  sad: { value: number }
  /** the visitors' corner feels the opposite */
  awayJoy: { value: number }
  awaySad: { value: number }
}
function fanMaterial(time: { value: number }, jump: { value: number }, mood: Mood) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.85, vertexColors: true })
  m.userData.noOv = true
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uT = time
    sh.uniforms.uJump = jump
    sh.uniforms.uBeat = mood.beat
    sh.uniforms.uHug = mood.hug
    sh.uniforms.uSad = mood.sad
    sh.uniforms.uAwayJoy = mood.awayJoy
    sh.uniforms.uAwaySad = mood.awaySad
    sh.uniforms.uFlood = flood
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
attribute float aFix, aArm, aAway;
uniform float uT, uJump, uBeat, uHug, uSad, uAwayJoy, uAwaySad;
// lays the straight arm of the model along shoulder - elbow - hand
vec3 fanArm(vec3 p, float s, vec3 e, vec3 h) {
  vec3 a = vec3(0.24 * s, 1.4, 0.0);
  bool up = p.y > 1.092;
  float t = up ? (1.41 - p.y) / 0.32 : (1.105 - p.y) / 0.255;
  vec3 o = vec3(p.x - 0.26 * s, 0.0, p.z - (up ? 0.02 : mix(0.015, 0.17, clamp(t, 0.0, 1.0))));
  vec3 from = up ? a : e, to = up ? e : h;
  vec3 d = normalize(to - from);
  vec3 u = normalize(cross(d, vec3(0.12, 0.2, 1.0))), v = cross(d, u);
  return mix(from, to, t) + u * o.x + v * o.z;
}`)
      .replace('#include <color_vertex>', '#include <color_vertex>\nvColor.rgb = mix(color.rgb * instanceColor.rgb, color.rgb, aFix);')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        { float ph = fract(sin(dot(instanceMatrix[3].xz, vec2(12.9898, 78.233))) * 43758.5453);
          float mine = smoothstep(ph * 0.75, ph * 0.75 + 0.25, mix(uJump, uAwayJoy, aAway));
          float beat = abs(sin(3.14159 * uBeat + ph * 0.7));
          float hug = uHug * (1.0 - aAway);
          float sad = smoothstep(ph * 0.5, ph * 0.5 + 0.4, mix(uSad, uAwaySad, aAway));
          mine *= (1.0 - hug) * (1.0 - sad);
          vec3 rest = transformed;
          // both arms swing up round the shoulder
          float a = abs(aArm) * mine * (2.35 + 0.5 * beat);
          vec3 sh0 = vec3(0.25 * aArm, 1.4, 0.0);
          vec3 q = transformed - sh0;
          transformed = mix(transformed, sh0 + vec3(q.x, q.y * cos(a) - q.z * sin(a), -q.y * sin(a) + q.z * cos(a)), abs(aArm));
          float sd = sign(aArm);
          if (abs(aArm) > 0.5 && hug > 0.01) {
            // hands on the shoulders of the two next to you
            transformed = mix(transformed, fanArm(rest, sd, vec3(0.5 * sd, 1.36, -0.1), vec3(0.72 * sd, 1.47, -0.02)), hug);
          }
          if (sad > 0.01) {
            float how = fract(ph * 7.31);
            if (abs(aArm) > 0.5) {
              // hands to the head, before the face, or just hanging
              vec3 e = how < 0.5 ? vec3(0.42 * sd, 1.55, 0.1) : vec3(0.2 * sd, 1.22, 0.24);
              vec3 h = how < 0.5 ? vec3(0.1 * sd, 1.71, 0.03) : vec3(0.05 * sd, 1.58, 0.15);
              if (how < 0.78) transformed = mix(transformed, fanArm(rest, sd, e, h), sad);
            } else if (transformed.y > 1.44) {
              // the head sinks
              float n = sad * (how < 0.5 ? 0.2 : 0.55);
              vec3 k = transformed - vec3(0.0, 1.46, 0.0);
              transformed = vec3(k.x, 1.46 + k.y * cos(n) - k.z * sin(n), k.y * sin(n) + k.z * cos(n));
            }
            transformed.z += sad * 0.05 * smoothstep(0.8, 1.5, transformed.y);
          }
          // the whole row leans to one side and to the other, feet stay where they are
          transformed.x += hug * sin(3.14159 * uBeat + ph * 0.25) * 0.13 * transformed.y;
          transformed.y += hug * abs(sin(3.14159 * uBeat + ph * 0.25)) * 0.09;
          transformed.y += mine * beat * 0.24 + sin(uT * 1.3 + ph * 40.0) * 0.012;
          transformed.x += sin(uT * 0.8 + ph * 60.0) * 0.03 * step(0.9, transformed.y); }`,
      )
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uFlood;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * uFlood * 0.62;')
  }
  return m
}

const text = (w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) => {
  const cv = document.createElement('canvas')
  cv.width = w
  cv.height = h
  draw(cv.getContext('2d')!)
  const t = new THREE.CanvasTexture(cv)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return t
}

export interface MatchView {
  home: string
  away: string
  score: [number, number]
  info: string
  /** words of the chant that is being sung */
  chant: string
}
export interface MatchDeps {
  scene: THREE.Scene
  hf: Heightfield
  peds: Pedestrians
  audio: GameAudio
  notify: (t: string, k?: string) => void
  fans: number
}

export class MatchDay {
  group = new THREE.Group()
  state: 'none' | 'doors' | 'play' | 'after' = 'none'
  game: Football | null = null
  rival = RIVALS[0]
  /** ticket in the pocket, and the stand it is for */
  ticket: '' | 'gak' | 'mar' = ''
  /** circles nobody can walk through */
  solids: { x: number; z: number; r: number }[] = []
  private day = 0
  private played = -1
  private hour = -1
  private y: number
  private bowl = new THREE.Group()
  private time = { value: 0 }
  private jump = { value: 0 }
  private gakJump = { value: 0 }
  private mood: Mood = { beat: { value: 0 }, hug: { value: 0 }, sad: { value: 0 }, awayJoy: { value: 0 }, awaySad: { value: 0 } }
  private crowd!: THREE.InstancedMesh
  private gak!: THREE.InstancedMesh
  private crowdMax = 0
  private flags!: THREE.InstancedMesh
  private actors: Ped[] = []
  private queue: Ped[] = []
  private names: THREE.Sprite[] = []
  private ball: THREE.Mesh
  private boards: { ctx: CanvasRenderingContext2D; tex: THREE.CanvasTexture }
  private shown = ''
  private wait = 0
  private drum = 0
  /** seconds of grief left, of the gasp after a chance, and of the visitors' joy */
  private grief = 0
  private gasp = 0
  private away = 0
  private song: { id: ChantId; c: Chant; from: number; len: number } | null = null
  private sung: ChantId[] = []
  /** when the goal song starts, on the clock of the sound: a slow machine must not be late for it */
  private due = 0
  private gap = 2
  private jeer = 6
  /** the hero has his arms round the neighbours */
  private linked = false
  private mates: Ped[] = []
  private roar = 0
  private acc = 0

  constructor(private d: MatchDeps) {
    const { hf, scene } = d
    this.y = hf.at(STADIUM.x, STADIUM.z) - 0.05
    this.group.name = 'match'
    this.group.position.set(STADIUM.x, this.y, STADIUM.z)
    this.bowl.visible = false
    this.group.add(this.bowl)
    scene.add(this.group)
    this.buildOffice()
    this.buildCrowd()
    const cv = document.createElement('canvas')
    cv.width = 512
    cv.height = 200
    const tex = new THREE.CanvasTexture(cv)
    tex.colorSpace = THREE.SRGBColorSpace
    this.boards = { ctx: cv.getContext('2d')!, tex }
    for (const s of [-1, 1]) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(11.4, 4.4), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }))
      m.position.set(s * 45.62, 14.6, s * 63.57)
      m.rotation.y = Math.atan2(-s, -s)
      this.group.add(m)
    }
    this.ball = new THREE.Mesh(
      new THREE.SphereGeometry(0.13, 14, 10),
      new THREE.MeshBasicMaterial({
        map: text(128, 64, (c) => {
          c.fillStyle = '#f4f4f2'
          c.fillRect(0, 0, 128, 64)
          c.fillStyle = '#23262b'
          for (let i = 0; i < 9; i++) c.fillRect((i * 29) % 128, 8 + ((i * 17) % 48), 11, 9)
        }),
      }),
    )
    this.bowl.add(this.ball)
    for (let i = 0; i < 23; i++) this.actors.push(this.person(i < 11 ? 0 : i < 22 ? 1 : 2, i % 11))
    SQUAD.forEach((p, i) => {
      const label = (p.no ? p.no + '  ' : '') + p.n
      const t = text(384, 64, (c) => {
        c.font = 'bold 34px Arial'
        c.textAlign = 'center'
        c.textBaseline = 'middle'
        const w = c.measureText(label).width + 28
        c.fillStyle = 'rgba(92,18,36,.82)'
        c.beginPath()
        c.roundRect(192 - w / 2, 6, w, 52, 14)
        c.fill()
        c.fillStyle = '#fff'
        c.fillText(label, 192, 33)
      })
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, toneMapped: false }))
      s.scale.set(3.6, 0.6, 1)
      this.names[i] = s
      this.bowl.add(s)
    })
    // supporters queueing at the windows
    for (let i = 0; i < 12; i++) {
      const p = d.peds.stranger()
      const w = i % 4,
        k = Math.floor(i / 4)
      p.x = STADIUM.x + OFFICE.x - 4.5 + w * 3 + (Math.random() - 0.5) * 0.3
      p.z = STADIUM.z + OFFICE.z + 3.4 + k * 0.95 + Math.random() * 0.2
      p.y = hf.at(p.x, p.z) + 0.14
      p.yaw = Math.PI + (Math.random() - 0.5) * 0.4
      d.peds.wear(p, i % 3 ? 0 : 1)
      this.queue.push(p)
    }
    // four supporters who stand beside the hero
    for (let i = 0; i < 4; i++) {
      const p = d.peds.stranger()
      Object.assign(p, { female: false, scarf: -1, coat: false, scale: 1 + (i % 3) * 0.015 })
      d.peds.wear(p, i % 2 ? 0 : 1)
      this.mates.push(p)
    }
    this.paint()
  }

  // ---------- models ----------
  private buildOffice() {
    const { hf } = this.d
    const g = new THREE.Group()
    const at = (x: number, z: number) => hf.at(STADIUM.x + x, STADIUM.z + z) - this.y
    const std = (color: string, roughness = 0.7) => new THREE.MeshStandardMaterial({ color, roughness })
    const claret = std('#6e1c30'),
      white = std('#e9e6df'),
      dark = std('#1c2026', 0.35),
      pave = std('#a8a59c', 0.9),
      steel = std('#b9bfc4', 0.35),
      lit = new THREE.MeshBasicMaterial({ color: '#ffe9bd' })
    const box = (w: number, h: number, dd: number, x: number, y: number, z: number, m: THREE.Material) => {
      const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, dd), m)
      o.position.set(x, y + h / 2, z)
      o.castShadow = o.receiveShadow = true
      g.add(o)
    }
    const { x, z } = OFFICE
    const y = at(x, z)
    box(18, 1.12, 9.5, x + 1.5, y - 1, z + 1.8, pave)
    box(12.4, 2.9, 2.4, x, y + 0.1, z, white)
    box(12.9, 0.24, 4.2, x, y + 3.0, z + 0.7, claret)
    for (let i = 0; i < 4; i++) {
      const wx = x - 4.5 + i * 3
      box(1.5, 1.15, 0.06, wx, y + 1.15, z + 1.2, lit)
      box(1.7, 0.09, 0.5, wx, y + 1.06, z + 1.4, steel)
      for (const s of [-0.8, 0, 0.8]) box(0.06, 1.2, 0.09, wx + s, y + 1.13, z + 1.22, dark)
    }
    const plate = (w: number, h: number, label: string, px: number, py: number, pz: number, bg = '#6e1c30') => {
      const t = text(Math.round(w * 90), Math.round(h * 90), (c) => {
        const W = c.canvas.width,
          H = c.canvas.height
        c.fillStyle = bg
        c.fillRect(0, 0, W, H)
        c.fillStyle = '#fff'
        c.textAlign = 'center'
        c.textBaseline = 'middle'
        c.font = `bold ${H * 0.62}px Arial`
        c.fillText(label, W / 2, H * 0.54, W * 0.92)
      })
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t }))
      m.position.set(px, py, pz)
      g.add(m)
    }
    plate(9, 0.85, 'ELAZIĞSPOR · BİLET GİŞESİ', x, y + 3.75, z + 2.55)
    plate(5.2, 0.42, 'GAKGOŞLAR · KALE ARKASI ₺100', x - 3, y + 2.62, z + 1.22, '#23272e')
    plate(5.2, 0.42, 'MARATON ₺200', x + 3, y + 2.62, z + 1.22, '#23272e')
    // turnstiles in front of the south stand
    const gy = at(GATE.x, GATE.z)
    box(7, 1.1, 6, GATE.x, gy - 1, GATE.z - 0.6, pave)
    for (let i = 0; i <= 4; i++) box(0.22, 1.05, 1.3, GATE.x - 2.6 + i * 1.3, gy + 0.1, GATE.z - 1.4, steel)
    for (let i = 0; i < 4; i++) for (const r of [0, 1, 2]) box(0.6, 0.045, 0.045, GATE.x - 2.1 + i * 1.3, gy + 0.78 - r * 0.28, GATE.z - 1.4, steel)
    for (const s of [-3, 3]) box(0.2, 3.1, 0.2, GATE.x + s, gy + 0.1, GATE.z - 1.4, claret)
    box(6.4, 0.2, 0.5, GATE.x, gy + 3.1, GATE.z - 1.4, claret)
    plate(5.6, 0.7, 'STADYUM GİRİŞİ', GATE.x, gy + 2.7, GATE.z - 1.1)
    this.group.add(g)
    for (let i = 0; i < 5; i++) this.solids.push({ x: STADIUM.x + x - 5 + i * 2.5, z: STADIUM.z + z, r: 1.35 })
  }

  private buildCrowd() {
    type Seat = { x: number; y: number; z: number; ry: number; gak: boolean; away: boolean }
    const seats: Seat[] = []
    const stand = (len: number, rows: number, rise: number, x: number, z: number, ry: number, end: string) => {
      const cols = Math.round(len * 2),
        aisle = Math.round(cols / Math.round(len / 13)),
        cs = Math.cos(ry),
        sn = Math.sin(ry)
      for (let r = 0; r < rows; r++)
        for (let q = 0; q < cols; q++) {
          if (q % aisle < 2 || r === Math.round(rows * 0.72)) continue
          const lx = r * 0.85 + 0.42,
            lz = (q + 0.5) / 2 - len / 2
          seats.push({ x: x + lx * cs + lz * sn, y: 0.9 + (r + 1) * rise, z: z - lx * sn + lz * cs, ry: ry - Math.PI / 2, gak: end === 's', away: end === 'n' && q > cols * 0.8 })
        }
    }
    stand(124, 22, 0.58, 41, 0, 0, 'e')
    stand(124, 22, 0.58, -41, 0, Math.PI, 'w')
    stand(80, 16, 0.62, 0, -60, Math.PI / 2, 'n')
    stand(80, 16, 0.62, 0, 60, -Math.PI / 2, 's')
    for (let i = seats.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1))
      ;[seats[i], seats[j]] = [seats[j], seats[i]]
    }
    const base = fanGeometry()
    const make = (list: Seat[], jump: { value: number }, colour: (s: Seat) => string) => {
      const geo = base.clone()
      geo.setAttribute('aAway', new THREE.InstancedBufferAttribute(new Float32Array(list.map((s) => (s.away ? 1 : 0))), 1))
      const im = new THREE.InstancedMesh(geo, fanMaterial(this.time, jump, this.mood), list.length)
      const m = new THREE.Matrix4(),
        q = new THREE.Quaternion(),
        up = new THREE.Vector3(0, 1, 0),
        c = new THREE.Color()
      list.forEach((s, i) => {
        const k = 0.94 + Math.random() * 0.12
        q.setFromAxisAngle(up, s.ry + (Math.random() - 0.5) * 0.35)
        im.setMatrixAt(i, m.compose(new THREE.Vector3(s.x + (Math.random() - 0.5) * 0.08, s.y - (s.gak ? 0 : 0.3), s.z), q, new THREE.Vector3(k, k, k)))
        im.setColorAt(i, c.set(colour(s)))
      })
      im.frustumCulled = false
      im.castShadow = false
      im.receiveShadow = true
      this.bowl.add(im)
      return im
    }
    const pick = (a: string[]) => a[Math.floor(Math.random() * a.length)]
    // the hero and the four beside him have their own places, and nobody stands in the camera behind them
    const room = (s: Seat) => {
      const h = this.seatOf(s.gak ? 'gak' : 'mar')
      const along = s.gak ? s.x - h.x : s.z - h.z,
        up = s.gak ? s.z - h.z : s.x - h.x
      return !(Math.abs(along) < 1.45 && up > -0.45 && up < 3.6)
    }
    const main = seats.filter((s) => !s.gak && room(s)).slice(0, this.d.fans)
    this.crowd = make(main, this.jump, (s) => (s.away ? pick(['#d9d9d5', '#3b4250', '#8a8f96']) : Math.random() < 0.58 ? pick(['#7a1a2c', '#6d1429', '#8a2236']) : pick(['#e8e4dc', '#2c3442', '#54606c', '#a99a80', '#1d1f24', '#39506e'])))
    this.crowdMax = main.length
    this.gak = make(seats.filter((s) => s.gak && room(s)).slice(0, Math.min(1500, Math.round(this.d.fans * 0.35))), this.gakJump, () => (Math.random() < 0.85 ? pick(['#7a1a2c', '#6d1429', '#84192f']) : '#efece6'))
    // flags waved by the Gakgoşlar
    const F = 30
    const fg = new THREE.PlaneGeometry(2.3, 1.45, 10, 1).translate(1.2, 2.6, 0)
    const fm = new THREE.MeshStandardMaterial({
      side: THREE.DoubleSide,
      roughness: 0.8,
      map: text(256, 160, (c) => {
        for (let i = 0; i < 5; i++) {
          c.fillStyle = i % 2 ? '#f2efe9' : '#74162c'
          c.fillRect(0, i * 32, 256, 32)
        }
        c.fillStyle = '#74162c'
        c.fillRect(74, 34, 108, 92)
        c.fillStyle = '#fff'
        c.font = 'bold 82px Arial'
        c.textAlign = 'center'
        c.textBaseline = 'middle'
        c.fillText('23', 128, 84)
      }),
    })
    fm.userData.noOv = true
    fm.onBeforeCompile = (sh) => {
      sh.uniforms.uT = this.time
      sh.uniforms.uSad = this.mood.sad
      sh.uniforms.uFlood = flood
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT, uSad;').replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        { float ph = instanceMatrix[3].x * 1.7 + instanceMatrix[3].z;
          transformed.z += sin(transformed.x * 2.4 - uT * 7.0 + ph) * 0.2 * transformed.x * 0.5;
          float a = mix(sin(uT * 1.9 + ph) * 0.55, 1.05 + 0.1 * sin(ph), uSad);
          transformed.xy = mat2(cos(a), sin(a), -sin(a), cos(a)) * transformed.xy; }`,
      )
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uFlood;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * uFlood * 0.6;')
    }
    this.flags = new THREE.InstancedMesh(fg, fm, F)
    const m = new THREE.Matrix4()
    for (let i = 0; i < F; i++) {
      const r = 2 + Math.floor(Math.random() * 13)
      // not before the eyes of the hero
      let fx = -36 + (i * 72) / F + Math.random() * 2
      const h = this.seatOf('gak').x
      if (fx > h - 3.5 && fx < h + 4.5) fx += fx < h ? -4 : 5
      this.flags.setMatrixAt(i, m.makeRotationY(Math.PI + (Math.random() - 0.5) * 0.5).setPosition(fx, 0.9 + (r + 1) * 0.62 + 0.3, 60 + r * 0.85))
    }
    this.flags.frustumCulled = false
    this.bowl.add(this.flags)
    const banner = (w: number, h: number, label: string, x: number, y: number, z: number, ry: number) => {
      const o = new THREE.Mesh(
        new THREE.PlaneGeometry(w, h),
        new THREE.MeshStandardMaterial({
          roughness: 0.85,
          map: text(2048, Math.round((2048 * h) / w), (c) => {
            const H = c.canvas.height
            c.fillStyle = '#6d1429'
            c.fillRect(0, 0, 2048, H)
            c.fillStyle = '#f4f1ea'
            c.fillRect(0, 6, 2048, 7)
            c.fillRect(0, H - 13, 2048, 7)
            c.font = `bold ${H * 0.66}px Arial`
            c.textAlign = 'center'
            c.textBaseline = 'middle'
            c.fillText(label, 1024, H * 0.54, 1960)
          }),
        }),
      )
      o.position.set(x, y, z)
      o.rotation.y = ry
      floodlit(o.material as THREE.Material)
      this.bowl.add(o)
    }
    banner(46, 1.7, 'GAKGOŞLAR  ·  23  ·  ELAZIĞSPOR', 0, 2.75, 60.1, Math.PI)
    banner(24, 1.5, 'HERKES GAKGOŞ, HER YER ELAZIĞ', 40.7, 2.45, 0, -Math.PI / 2)
  }

  private person(side: 0 | 1 | 2, i: number): Ped {
    const p = this.d.peds.stranger()
    Object.assign(p, { female: false, scarf: -1, coat: false, jacket: undefined, sleeves: false, beard: i % 3 === 1, hairStyle: i % 5 === 4 ? 2 : 0, girth: 0.97, scale: 1.02 + (i % 4) * 0.012, skin: i % 3, shoeHex: ['#e8e8e8', '#ff5a36', '#1c1b1b', '#d7f03c'][i % 4] })
    if (side === 0 && i) this.d.peds.wear(p, 0)
    if (side === 0) Object.assign(p, i ? { pantsHex: '#6d1429', sockHex: '#6d1429' } : { shirtHex: '#2f9e5b', pantsHex: '#1f6f40', sockHex: '#2f9e5b', sleeves: true })
    if (side === 2) Object.assign(p, { shirtHex: '#d9e021', pantsHex: '#17181b', sockHex: '#17181b' })
    return p
  }
  private dress() {
    for (let i = 11; i < 22; i++) {
      const p = this.actors[i]
      if (i === 11) Object.assign(p, { shirtHex: '#e0762a', pantsHex: '#1c1d20', sockHex: '#e0762a', sleeves: true })
      else Object.assign(p, { shirtHex: this.rival.shirt, pantsHex: this.rival.shorts, sockHex: this.rival.shirt })
    }
  }

  // ---------- places ----------
  /** height of the terrace under a point of a stand, in stadium coordinates */
  private terrace(stand: 'gak' | 'mar', x: number, z: number) {
    const u = stand === 'mar' ? x - 41 : z - 60
    const [rows, rise] = stand === 'mar' ? [22, 0.58] : [16, 0.62]
    return 0.9 + (Math.max(0, Math.min(rows - 1, Math.floor(u / 0.85))) + 1) * rise
  }
  private seatOf(stand: 'gak' | 'mar') {
    return stand === 'mar' ? { x: 41 + 9.5 * 0.85, z: 1 } : { x: 3, z: 60 + 6.5 * 0.85 }
  }
  /** where the hero stands after the turnstile; yaw looks at the pitch */
  enter(): { x: number; z: number; yaw: number } | null {
    if (!this.ticket) return null
    const s = this.seatOf(this.ticket)
    return { x: STADIUM.x + s.x, z: STADIUM.z + s.z, yaw: this.ticket === 'mar' ? -Math.PI / 2 : Math.PI }
  }
  gate() {
    return { x: STADIUM.x + GATE.x, z: STADIUM.z + GATE.z + 1.6 }
  }
  office() {
    return { x: STADIUM.x + OFFICE.x, z: STADIUM.z + OFFICE.z + 3 }
  }
  /** keeps the hero on the terrace; returns the height of the step under the feet */
  hold(x: number, z: number): { x: number; z: number; y: number } {
    const st = this.ticket === 'mar' ? 'mar' : 'gak'
    const lim = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))
    let lx = x - STADIUM.x,
      lz = z - STADIUM.z
    if (st === 'mar') {
      lx = lim(lx, 41.4, 41 + 21 * 0.85)
      lz = lim(lz, -60, 60)
    } else {
      lz = lim(lz, 60.4, 60 + 15 * 0.85)
      lx = lim(lx, -38, 38)
    }
    return { x: STADIUM.x + lx, z: STADIUM.z + lz, y: this.y + this.terrace(st, lx, lz) }
  }
  /** the closed stadium is solid from outside */
  static push(x: number, z: number): [number, number] {
    const lx = x - STADIUM.x,
      lz = z - STADIUM.z
    const ox = 66.4 - Math.abs(lx),
      oz = 74.9 - Math.abs(lz)
    if (ox <= 0 || oz <= 0) return [x, z]
    return ox < oz ? [STADIUM.x + Math.sign(lx) * 66.4, z] : [x, STADIUM.z + Math.sign(lz) * 74.9]
  }
  /** which window the hero stands at */
  window(x: number, z: number): 'gak' | 'mar' | '' {
    const lx = x - STADIUM.x - OFFICE.x,
      lz = z - STADIUM.z - OFFICE.z
    if (Math.abs(lx) > 6.6 || lz < 0.8 || lz > 4) return ''
    return lx < 0 ? 'gak' : 'mar'
  }
  atGate(x: number, z: number) {
    const g = this.gate()
    return Math.hypot(x - g.x, z - g.z) < 3.4
  }
  get open() {
    return this.state === 'doors' || (this.state === 'play' && this.game?.phase !== 'over')
  }
  /** when is the next match, in words */
  next(): string {
    if (this.state === 'doors') return `Bugün 19:00 · Elazığspor – ${this.rival.n}`
    if (this.state !== 'none') return `Maç oynanıyor · Elazığspor – ${this.rival.n}`
    const today = this.day % 2 === 0 && this.played !== this.day && this.hour < KICKOFF
    return `Sıradaki maç: ${today ? 'bugün' : this.day % 2 ? 'yarın' : 'iki gün sonra'} 19:00 · gişe 16:30’da açılır`
  }

  // ---------- running ----------
  private event = (e: MatchEvent) => {
    const us = e.team === 0
    const s = this.game!.score
    const near = this.loud > 0.02
    if (e.type === 'goal') {
      this.stopSong()
      if (us) {
        this.roar = 7
        this.grief = 0
        this.gap = 5
        this.due = this.d.audio.now() + 1.8
        this.d.audio.shout('gol', 1.25)
      } else {
        this.roar = 0
        this.grief = 7.5
        this.away = 7
        this.gap = 8.5
        this.d.audio.shout('ahh', 1, 0.15)
        this.d.audio.shout('gol', 0.16, 0.2)
        this.d.audio.shout('islik', 0.35, 2.6)
      }
      const who = us ? SQUAD[e.by!].n : this.rival.n
      this.d.notify(us ? `GOOOL! ${who} ${e.minute}’ · Elazığspor ${s[0]} – ${s[1]} ${this.rival.n}` : `Gol yedik · Elazığspor ${s[0]} – ${s[1]} ${this.rival.n} (${e.minute}’)`, us ? 'good' : 'bad')
      this.d.audio.cheer(this.loud * (us ? 1 : 0.35), us)
    } else if (e.type === 'whistle') {
      this.d.audio.whistle(this.loud, 1)
      this.d.audio.shout('alkis', 0.8)
      if (e.minute < 40) this.d.notify(`Maç başladı · Elazığspor – ${this.rival.n}`, 'mission')
    } else if (e.type === 'half') {
      this.d.audio.whistle(this.loud, 2)
      this.stopSong()
      this.gap = 6
      this.d.audio.shout(s[0] < s[1] ? 'yuh' : 'alkis', 0.8, 0.8)
      if (near) this.d.notify(`İlk yarı bitti · ${s[0]} – ${s[1]}`)
    } else if (e.type === 'end') {
      this.d.audio.whistle(this.loud, 3)
      this.d.notify(`Maç bitti · Elazığspor ${s[0]} – ${s[1]} ${this.rival.n}`, s[0] > s[1] ? 'good' : 'mission')
      this.stopSong()
      this.roar = s[0] > s[1] ? 7 : 0
      this.grief = s[0] < s[1] ? 22 : 0
      this.away = s[0] < s[1] ? 16 : 0
      this.due = s[0] > s[1] ? this.d.audio.now() + 3.5 : 0
      this.gap = s[0] > s[1] ? 6 : s[0] < s[1] ? 24 : 6
      this.d.audio.shout(s[0] > s[1] ? 'gol' : s[0] < s[1] ? 'ahh' : 'alkis', 1.1, 1.2)
      if (s[0] >= s[1]) this.d.audio.shout('alkis', 0.7, 3)
      this.state = 'after'
      this.wait = 45
    } else if (e.type === 'save' || e.type === 'miss') {
      // our chance goes begging, or our keeper holds it
      if (us === (e.type === 'miss')) {
        this.d.audio.shout('uuu', 0.95)
        this.gasp = 1.7
      } else this.d.audio.shout('alkis', 0.7, 0.2)
    } else if (e.type === 'shot') this.d.audio.cheer(this.loud * 0.3, true)
    this.paint()
  }
  // ---------- the choir ----------
  private stopSong() {
    this.linked = false
    this.due = 0
    if (!this.song) return
    this.song = null
    this.d.audio.hush()
  }
  private start(id: ChantId) {
    const c = chantOf(id)
    this.song = { id, c, from: this.d.audio.now(), len: roundOf(id) * c.reps }
    this.sung = [id, ...this.sung].slice(0, 3)
    this.d.audio.sing(id, roundOf(id), c.reps, (c.gain ?? 1) * (this.state === 'doors' ? 0.6 : 1))
  }
  private nextSong() {
    const s = this.game?.score ?? [0, 0]
    const joy = this.roar > 0
    const pool: ChantId[] =
      this.state === 'after' ? ['omuz', 'oley', 'elazig']
      : this.state === 'doors' ? ['elazig', 'bordo', 'gakgos']
      : joy ? ['oley', 'zipla']
      : s[0] < s[1] ? ['haydi', 'enbuyuk', 'gakgos', 'elazig', 'omuz']
      : ['elazig', 'bordo', 'omuz', 'gakgos', 'enbuyuk', 'zipla', 'omuz', ...(s[0] > s[1] ? (['oley'] as const) : [])]
    const fit = (l: ChantId[]) => l.filter((x) => !this.sung.includes(x) && (this.d.audio.knows(x) || !this.d.audio.ready))
    // every other song is the real stand
    const live = fit(['gercek1', 'gercek3'])
    const fresh = live.length && !chantOf(this.sung[0] ?? 'elazig').file ? live : fit(pool)
    if (fresh.length) this.start(fresh[Math.floor(Math.random() * fresh.length)])
    else this.gap = 1.5
  }
  /** the hero calls the stand to stand shoulder to shoulder, or lets go again; returns what to tell the player */
  link(): string {
    if (this.linked) {
      this.linked = false
      return ''
    }
    if (this.grief > 0) return 'Tribün gole üzülüyor, birazdan dene'
    this.linked = true
    if (!this.song?.c.hug) this.start('omuz')
    return 'Omuz omuza! · yürü: bırak'
  }
  /** where the hero stands between the others */
  spot() {
    const s = this.seatOf(this.ticket === 'mar' ? 'mar' : 'gak')
    return { x: STADIUM.x + s.x, z: STADIUM.z + s.z, yaw: this.ticket === 'mar' ? -Math.PI / 2 : Math.PI }
  }
  get arms() {
    return this.linked
  }
  /** what the hero feels, unless he walks about */
  hero(p: Ped, moving: boolean) {
    if (moving) this.linked = false
    const still = !moving
    p.hug = still && this.linked
    p.grief = still && !this.linked && (this.grief > 0 || this.gasp > 0)
    p.cheer = still && !this.linked && !p.grief && (this.roar > 0 || !!this.song?.c.jump)
    p.hop = p.hug ? this.sway(0) : p.cheer ? { x: 0, y: Math.abs(Math.sin(Math.PI * this.mood.beat.value)) * 0.16 } : undefined
  }
  freeHero(p: Ped) {
    this.linked = p.hug = p.grief = p.cheer = false
    p.hop = undefined
  }
  private sway(ph: number) {
    const b = Math.PI * this.mood.beat.value + ph * 0.25
    return { x: Math.sin(b) * 0.13, y: Math.abs(Math.sin(b)) * 0.09 }
  }
  private stand(dt: number, running: boolean) {
    const m = this.mood
    if (running) {
      this.grief = Math.max(0, this.grief - dt)
      this.gasp = Math.max(0, this.gasp - dt)
      this.away = Math.max(0, this.away - dt)
    }
    const at = this.song ? this.d.audio.now() - this.song.from : 0
    if (this.song && at > this.song.len) {
      this.song = null
      this.linked = false
      this.gap = 3 + Math.random() * 5
    }
    if (running && this.state !== 'none' && this.loud > 0.02) {
      if (this.due && this.d.audio.now() >= this.due) {
        this.due = 0
        if (this.d.audio.knows('golmuzigi')) this.start('golmuzigi')
      }
      if (!this.song && this.grief <= 0 && (this.gap -= dt) <= 0) this.nextSong()
      // whistles while the visitors are in front of our goal
      const f = this.game
      if (this.state === 'play' && f && f.party <= 0 && f.ball.z * f.dir(0) < -26 && (this.jeer -= dt) <= 0) {
        this.jeer = 7 + Math.random() * 8
        this.d.audio.shout('islik', 0.55)
      }
    }
    m.beat.value = this.song ? (Math.max(0, at - 0.07) * this.song.c.bpm) / 60 : m.beat.value + dt * 1.66
    const go = (u: { value: number }, v: number, k: number) => (u.value += (v - u.value) * Math.min(1, dt * k))
    go(m.hug, this.song?.c.hug ? 1 : 0, 2.5)
    go(m.sad, this.grief > 0 ? 1 : this.gasp > 0 ? 0.55 : 0, this.gasp > 0 ? 6 : 2.2)
    go(m.awayJoy, this.away > 0 ? 1 : 0.1, 3)
    go(m.awaySad, this.roar > 0 ? 1 : 0, 2)
  }
  /** how loud the stadium is where the camera is */
  private loud = 0
  /** ready a match; also used to try it out */
  begin(state: 'doors' | 'play') {
    this.rival = RIVALS[(this.day >> 1) % RIVALS.length]
    this.dress()
    this.game = new Football(Math.random, [1.28, 0.88], 105, this.event)
    this.state = 'doors'
    this.played = this.day
    this.wait = 0
    if (state === 'play') this.kickOff()
    this.paint()
  }
  private kickOff() {
    this.state = 'play'
    this.game!.start()
  }
  private clear() {
    this.stopSong()
    this.grief = this.gasp = this.away = this.roar = 0
    this.state = 'none'
    this.game = null
    this.ticket = ''
    this.paint()
  }
  private paint() {
    const { ctx: c, tex } = this.boards
    const g = this.game
    const key = g ? [g.phase, g.minute, ...g.score, this.state].join() : 'off'
    if (key === this.shown) return
    this.shown = key
    c.fillStyle = '#0b0f14'
    c.fillRect(0, 0, 512, 200)
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillStyle = '#ffcf5a'
    if (!g) {
      c.font = 'bold 42px Arial'
      c.fillText('ELAZIĞ ATATÜRK', 256, 74)
      c.fillText('STADYUMU', 256, 126)
    } else {
      c.font = 'bold 34px Arial'
      c.fillText('ELAZIĞSPOR', 128, 36, 230)
      c.fillText(this.rival.n.toLocaleUpperCase('tr-TR'), 384, 36, 230)
      c.fillStyle = '#fff'
      c.font = 'bold 104px Arial'
      c.fillText(`${g.score[0]} - ${g.score[1]}`, 256, 104)
      c.fillStyle = '#7ee29a'
      c.font = 'bold 32px Arial'
      c.fillText(this.info(), 256, 174)
    }
    tex.needsUpdate = true
  }
  private info() {
    const g = this.game!
    return g.phase === 'pre' ? 'BAŞLAMA 19:00' : g.phase === 'break' ? 'DEVRE ARASI' : g.phase === 'over' ? 'MAÇ SONU' : g.minute + '’'
  }
  view(near: boolean): MatchView | null {
    return this.game && near ? { home: 'Elazığspor', away: this.rival.n, score: [...this.game.score], info: this.info(), chant: this.song?.c.text ?? '' } : null
  }

  update(dt: number, hour: number, night: number, cam: THREE.Vector3, running: boolean) {
    // calendar: a home match every other day
    if (this.hour >= 0 && hour < this.hour - 6) this.day++
    this.hour = hour
    if (this.state === 'none' && this.day % 2 === 0 && this.played !== this.day && hour >= DOORS && hour < KICKOFF + 2) {
      this.begin('doors')
      if (running) this.d.notify(`Bugün maç var! 19:00 · Elazığspor – ${this.rival.n} · bilet stadyumun gişesinde (haritada M)`, 'mission')
    }
    if (this.state === 'doors' && (hour >= KICKOFF || hour < DOORS - 1)) this.kickOff()
    if (this.state === 'after' && running && (this.wait -= dt) <= 0) this.clear()

    const dist = Math.hypot(cam.x - STADIUM.x, cam.z - STADIUM.z)
    const on = !!this.game
    this.loud = !on ? 0 : dist < 75 ? 1 : Math.max(0, 1 - (dist - 75) / 380) ** 2
    const f = this.game
    const fill = !on ? 0 : this.state === 'doors' ? Math.min(1, 0.12 + Math.max(0, hour - DOORS) / 2.3) : this.state === 'after' ? Math.max(0, Math.min(1, this.wait / 40)) : 1
    this.bowl.visible = on && dist < 900
    this.group.visible = dist < 1200
    const goalFlood = on ? 0.22 + Math.min(1, night * 1.2) * 0.38 : 0
    flood.value += (goalFlood - flood.value) * Math.min(1, dt * 1.5)
    if (running) {
      this.roar = Math.max(0, this.roar - dt)
      if (f) {
        this.acc = Math.min(0.1, this.acc + dt)
        while (this.acc >= 1 / 60) {
          f.step(1 / 60)
          this.acc -= 1 / 60
        }
      }
    }
    this.stand(dt, running)
    const c = this.song?.c
    const hot = this.roar > 0 ? 1 : this.grief > 0 ? 0 : c?.jump ? 0.75 : c ? 0.42 : f && f.phase !== 'pre' && Math.abs(f.ball.z) > 36 ? 0.3 : 0.06
    this.jump.value += (hot - this.jump.value) * Math.min(1, dt * 2.5)
    this.gakJump.value += ((this.roar > 0 || c?.jump ? 1 : this.grief > 0 ? 0 : c ? 0.75 : this.state === 'play' ? 0.5 : 0.3) - this.gakJump.value) * Math.min(1, dt * 2)
    this.noise(dt, running, hot)

    const seen = on && dist < 260
    const showQ = on && (this.state === 'doors' || this.state === 'play') && dist < 260
    this.d.peds.extras = seen ? [...this.actors, ...(showQ ? this.queue : []), ...(this.ticket ? this.mates.slice(0, Math.max(0, 4 - this.own)) : [])] : []
    this.d.peds.fanZone = on ? { x: STADIUM.x, z: STADIUM.z, r: 420 } : null
    if (!this.bowl.visible) return
    this.time.value += dt
    this.crowd.count = Math.round(this.crowdMax * 0.94 * fill)
    this.gak.count = Math.round(this.gak.instanceMatrix.count * Math.min(1, fill * 1.3))
    if (f && seen) this.pose(f, dt, cam)
    if (seen && this.ticket) this.beside(dt)
    if (Math.floor(this.time.value * 2) % 2 === 0) this.paint()
  }
  /** the four beside the hero feel and sing with the rest */
  /** the player's own people stand next to them, the strangers further along */
  friends(l: Ped[], dt: number) {
    this.own = l.length
    this.row(l, 0, dt)
  }
  private own = 0
  private beside(dt: number) {
    this.row(this.mates.slice(0, Math.max(0, 4 - this.own)), this.own, dt)
  }
  private row(l: Ped[], from: number, dt: number) {
    const s = this.spot(),
      hug = this.linked || !!this.song?.c.hug
    l.forEach((p, n) => {
      const i = n + from
      const k = [-1, 1, -2, 2][i] * 0.56
      const along = this.ticket === 'mar'
      p.x = s.x + (along ? 0 : k)
      p.z = s.z + (along ? k : 0)
      p.y = this.y + this.terrace(along ? 'mar' : 'gak', s.x - STADIUM.x, s.z - STADIUM.z)
      p.yaw = s.yaw
      p.move = 0
      p.phase += dt * 2
      p.hug = hug
      p.grief = !hug && (this.grief > 0 || this.gasp > 0)
      p.cheer = !hug && !p.grief && (this.roar > 0 || (!!this.song && (this.song.c.jump || i % 2 === 0)))
      p.hop = hug ? this.sway(0) : p.cheer ? { x: 0, y: Math.abs(Math.sin(Math.PI * this.mood.beat.value + i * 0.3)) * 0.16 } : undefined
    })
  }
  private pose(f: Football, dt: number, cam: THREE.Vector3) {
    const grass = this.y + 0.09
    const put = (a: Ped, x: number, z: number, yaw: number, sp: number) => {
      a.x = STADIUM.x + x
      a.z = STADIUM.z + z
      a.y = grass
      a.yaw = yaw
      a.move = sp
      a.phase += dt * (1.2 + sp * 1.55)
    }
    f.players.forEach((p, i) => {
      const a = this.actors[i]
      put(a, p.x, p.z, p.yaw, p.sp)
      a.shoot = p.kick
      a.cheer = f.party > 0 && p.team === f.partyTeam && p.i > 0
    })
    // the referee keeps ten metres off the ball
    const r = this.actors[22]
    const tx = f.ball.x * 0.7 + 8,
      tz = f.ball.z * 0.86
    const rx = r.x - STADIUM.x || 5,
      rz = r.z - STADIUM.z
    const d = Math.hypot(tx - rx, tz - rz)
    const sp = Math.abs(rx) > 60 || Math.abs(rz) > 80 ? 1e4 : d < 1 ? 0 : Math.min(5.5, d)
    const k = d ? Math.min(1, (sp * dt) / d) : 0
    put(r, rx + (tx - rx) * k, rz + (tz - rz) * k, d > 2 ? Math.atan2(tx - rx, tz - rz) : Math.atan2(f.ball.x - rx, f.ball.z - rz), Math.min(5.5, sp))
    this.ball.position.set(f.ball.x, f.ball.y + 0.12, f.ball.z)
    this.ball.rotation.x += (f.players.reduce((s, p) => Math.max(s, p.sp), 0) * dt) / 0.13
    this.names.forEach((s, i) => {
      const p = f.players[i]
      const q = Math.hypot(cam.x - STADIUM.x - p.x, cam.y - this.y, cam.z - STADIUM.z - p.z)
      s.visible = q < 115
      const g = Math.max(0.55, Math.min(1.5, q / 48))
      s.scale.set(3.6 * g, 0.6 * g, 1)
      s.position.set(p.x, 2.25 + g * 0.3, p.z)
    })
  }
  private noise(dt: number, running: boolean, hot: number) {
    const v = running ? this.loud : 0
    this.d.audio.crowd(v * (this.state === 'doors' ? 0.35 : this.grief > 0 ? 0.28 : 0.5 + Math.min(0.3, hot) + (this.roar > 0 ? 0.35 : 0)))
    if (v > 0.03) this.d.audio.tuneUp()
    this.d.audio.choirLevel(v, v >= 1)
    // the songs bring their own drums
    if (v < 0.02 || this.state !== 'play' || this.song || this.grief > 0) return
    // the Gakgoşlar drum: dum – dum – dumdumdum
    this.drum += dt
    const B = [0, 0.55, 1.1, 1.38, 1.66]
    const T = 2.4
    const a = (this.drum - dt) % T,
      b = this.drum % T
    for (const t of B) if (a <= t && b > t && b > a) this.d.audio.standDrum(v, t > 0.6)
  }
}
