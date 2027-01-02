/**
 * The Atatürk monument as it stands on the governor's square: a dark bronze in a long open overcoat, one foot ahead, the hat lifted
 * in the right hand, on a round drum clad in wine-red marble; lower walls of the same stone sweep out on both sides under a black
 * railing, three flag poles on each side. Modelled after press photos of the wreath ceremonies.
 */
import * as THREE from 'three'
import { frozen, peopleReady, restPose, type BodyMesh } from './people'
import { makeCanvas } from './util'
import { mulberry } from './data'
import type { Collector } from './landmarkmodels'

/** feet of the figure on y = 0, a person's size */
function figure(): THREE.BufferGeometry[] {
  const p = restPose(false)
  p.girth = 1.02
  p.headY = -0.16
  p.headX = -0.04
  p.sway = 0.25
  p.curl = 0.75
  p.curlL = 0.55
  // the hat goes up beside the face, the other hand rests at the coat
  p.rig = {
    hand: [{ x: -0.36, y: 1.5, z: 0.33, w: 1 }, { x: 0.17, y: 1.07, z: 0.2, w: 1 }],
    foot: [{ x: -0.11, y: 0.085, z: 0.17, w: 1 }, { x: 0.12, y: 0.085, z: -0.13, w: 1 }],
    hip: { x: 0, y: 0.935, z: 0, w: 1 },
    knee: [0.12, 0.2],
    lean: -0.02,
    roll: 0,
    headX: 0,
    headY: 0,
    wheel: 0,
    grip: [0.8, 0.5],
  }
  const parts: [BodyMesh, number, string][] = [
    ['coat', 0, '#fff'],
    ['pantsM', 0, '#fff'],
    ['shoes', 0, '#fff'],
    ['handsM', 0, '#fff'],
    ['headB', 0, '#fff'],
    ['hairB', 0, '#fff'],
  ]
  const out = [frozen(p, parts, 0, 0)]
  // skirts of the overcoat, open in front and blown back a little
  const N = 56,
    R = 12
  const pos: number[] = [],
    uv: number[] = [],
    idx: number[] = []
  for (let j = 0; j <= R; j++)
    for (let i = 0; i <= N; i++) {
      const v = j / R
      const a = 0.42 + (i / N) * (Math.PI * 2 - 0.84) // 0 = straight ahead
      const back = 0.5 - 0.5 * Math.cos(a)
      const fold = Math.sin(a * 11 + Math.sin(a * 3) * 1.4) * 0.016 * v + Math.sin(a * 5 + 1) * 0.02 * v * v
      const rx = 0.205 + 0.1 * v + fold,
        rz = 0.15 + 0.075 * v + 0.07 * v * v * back + fold
      pos.push(Math.sin(a) * rx, 1.02 - 0.6 * v - 0.03 * v * back, Math.cos(a) * rz - 0.03 * v * v)
      uv.push(i / N, v)
    }
  for (let j = 0; j < R; j++)
    for (let i = 0; i < N; i++) {
      const a = j * (N + 1) + i,
        b = a + N + 1
      idx.push(a, b, a + 1, a + 1, b, b + 1)
      idx.push(a, a + 1, b, a + 1, b + 1, b)
    }
  // both faces of the cloth have their own points, or the light cancels out
  const half = pos.length / 3
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute([...pos, ...pos], 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute([...uv, ...uv], 2))
  g.setIndex(idx.map((n, k) => (k % 12 < 6 ? n : n + half)))
  g.computeVertexNormals()
  out.push(g)
  // lapels and collar
  for (const s of [-1, 1]) out.push(new THREE.BoxGeometry(0.07, 0.34, 0.018).rotateZ(s * 0.24).rotateX(-0.1).translate(s * 0.062, 1.28, 0.158))
  // the hat: round crown with a dent, rolled brim; held by the brim
  const hat = new THREE.LatheGeometry(
    [[0, 0.118], [0.05, 0.126], [0.082, 0.12], [0.094, 0.09], [0.1, 0.02], [0.103, 0.006], [0.14, -0.002], [0.158, 0.012], [0.16, 0.018], [0.15, 0.006], [0.1, -0.006], [0, -0.006]].map(([x, y]) => new THREE.Vector2(x, y)),
    26,
  )
  hat.scale(1, 1, 1.14)
  out.push(hat.rotateX(0.5).rotateZ(0.25).translate(-0.385, 1.515, 0.44))
  return out
}

let marbleMat: THREE.MeshStandardMaterial | null = null
/** Elazığ vişne mermeri: the wine-red, white-veined stone quarried at Alacakaya */
export function cherryMarble(): THREE.MeshStandardMaterial {
  if (marbleMat) return marbleMat
  const S = 512
  const [cv, x] = makeCanvas(S, S)
  const r = mulberry(23)
  x.fillStyle = '#5d3a3d'
  x.fillRect(0, 0, S, S)
  for (let i = 0; i < 900; i++) {
    x.fillStyle = ['#4a2b2f', '#6f4649', '#7c5556', '#3f2428', '#80605f'][Math.floor(r() * 5)] + '66'
    x.beginPath()
    x.ellipse(r() * S, r() * S, 4 + r() * 30, 3 + r() * 14, r() * 3, 0, 6.283)
    x.fill()
  }
  for (let i = 0; i < 90; i++) {
    let px = r() * S,
      py = r() * S,
      a = r() * 6.283
    x.strokeStyle = `rgba(${214 + r() * 30},${196 + r() * 30},${192 + r() * 30},${0.12 + r() * 0.5})`
    x.lineWidth = 0.5 + r() * r() * 4
    x.beginPath()
    x.moveTo(px, py)
    for (let k = 0; k < 12; k++) {
      a += (r() - 0.5) * 1.3
      px += Math.cos(a) * 14
      py += Math.sin(a) * 14
      x.lineTo(px, py)
    }
    x.stroke()
  }
  // joints between the slabs
  x.strokeStyle = 'rgba(30,18,18,.75)'
  x.lineWidth = 2
  for (const k of [0, 0.5]) {
    x.beginPath()
    x.moveTo(0, k * S)
    x.lineTo(S, k * S)
    x.moveTo(k * S, 0)
    x.lineTo(k * S, S)
    x.stroke()
  }
  const t = new THREE.CanvasTexture(cv)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  marbleMat = new THREE.MeshStandardMaterial({ map: t, roughness: 0.22, metalness: 0 })
  return marbleMat
}

/** wall along a curve, with its top slab; uv in metres */
function sweep(path: [number, number][], h: number, t: number): THREE.BufferGeometry {
  const pos: number[] = [],
    uv: number[] = []
  const side = path.map((p, i) => {
    const a = path[Math.max(0, i - 1)],
      b = path[Math.min(path.length - 1, i + 1)]
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
    const nx = (-(b[1] - a[1]) / l) * t * 0.5,
      nz = ((b[0] - a[0]) / l) * t * 0.5
    return [p[0] + nx, p[1] + nz, p[0] - nx, p[1] - nz]
  })
  let run = 0
  const quad = (a: number[], b: number[], c: number[], d: number[], u0: number, u1: number, v0: number, v1: number) => {
    pos.push(...a, ...b, ...c, ...a, ...c, ...d)
    uv.push(u0, v0, u1, v0, u1, v1, u0, v0, u1, v1, u0, v1)
  }
  for (let i = 0; i + 1 < path.length; i++) {
    const p = side[i],
      q = side[i + 1]
    const u0 = run / 2
    run += Math.hypot(q[0] - p[0], q[1] - p[1])
    const u1 = run / 2
    quad([p[0], 0, p[1]], [q[0], 0, q[1]], [q[0], h, q[1]], [p[0], h, p[1]], u0, u1, 0, h / 2)
    quad([q[2], 0, q[3]], [p[2], 0, p[3]], [p[2], h, p[3]], [q[2], h, q[3]], u1, u0, 0, h / 2)
    quad([p[0], h, p[1]], [q[0], h, q[1]], [q[2], h, q[3]], [p[2], h, p[3]], u0, u1, 0, t / 2)
  }
  for (const s of [side[0], side[side.length - 1]]) {
    quad([s[0], 0, s[1]], [s[2], 0, s[3]], [s[2], h, s[3]], [s[0], h, s[1]], 0, t / 2, 0, h / 2)
    quad([s[2], 0, s[3]], [s[0], 0, s[1]], [s[0], h, s[1]], [s[2], h, s[3]], 0, t / 2, 0, h / 2)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.computeVertexNormals()
  return g
}

const bronze = new THREE.MeshStandardMaterial({ color: '#4a4138', roughness: 0.4, metalness: 0.85 })
/** just the figure, `s` times life size, standing at y */
export function bronzeAtaturk(c: Collector, y: number, z: number, s: number) {
  if (!peopleReady()) return
  for (const g of figure()) c.add(g, bronze, c.place(0, y, z, 0, 0, 0, s, s, s))
}

export function ataturkMonument(c: Collector, plain: (hex: string, rough?: number, metal?: number) => THREE.MeshStandardMaterial) {
  const red = cherryMarble()
  const pale = plain('#d3cdc4', 0.35)
  const iron = plain('#16181a', 0.45, 0.6)
  // polished floor in front, two low steps
  c.box(23, 0.14, 15, 0, 0, 2.2, plain('#a9a6a2', 0.16), plain('#8f8c88', 0.3))
  // the drum
  const H = 2.25
  const drum = new THREE.CylinderGeometry(3.3, 3.45, H, 56, 1, true).translate(0, H / 2, 0)
  const u = drum.attributes.uv
  for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * 11, (u.getY(i) * H) / 2)
  c.add(drum, red, c.place(0, 0.14, -2.4))
  c.cyl(3.58, 3.58, 0.16, 0, 0.14 + H, -2.4, pale, 56)
  c.cyl(1.25, 1.35, 0.22, 0, 0.3 + H, -2.4, red, 40)
  // wings: out from the drum, forward at the ends
  for (const s of [-1, 1]) {
    const path: [number, number][] = []
    for (let i = 0; i <= 18; i++) {
      const t = i / 18
      path.push([s * (2.9 + 8.2 * t), -3.6 + Math.sin(t * Math.PI) * -0.9 + t * t * 4.4])
    }
    c.add(sweep(path, 1.25, 0.55), red, c.place(0, 0.14, 0))
    c.add(sweep(path, 0.09, 0.68), pale, c.place(0, 1.39, 0))
    // railing on the wall
    let d = 0
    for (let i = 1; i < path.length; i++) {
      const [ax, az] = path[i - 1],
        [bx, bz] = path[i]
      const l = Math.hypot(bx - ax, bz - az),
        ry = Math.atan2(-(bz - az), bx - ax)
      for (const yy of [1.62, 2.5]) c.add(new THREE.BoxGeometry(l + 0.02, 0.045, 0.045), iron, c.place((ax + bx) / 2, yy, (az + bz) / 2, ry))
      for (; d < l; d += 0.16) c.cyl(0.013, 0.013, 1.14, ax + ((bx - ax) * d) / l, 1.48, az + ((bz - az) * d) / l, iron, 5)
      d -= l
      if (i % 5 === 0) c.box(0.34, 1.5, 0.34, bx, 1.45, bz, iron, iron)
    }
    for (const [x, z, h] of [[5.2, -5.9, 13], [7.4, -5.6, 11.5], [9.6, -4.9, 10]]) {
      c.cyl(0.22, 0.26, 0.3, s * x, 0, z, pale, 12)
      c.flag(s * x, 0.3, z, h, s < 0 ? 0 : 0.2)
    }
    // flower beds along the foot of the walls
    c.box(4.6, 0.35, 1.1, s * 6.6, 0.14, -2.3, pale, plain('#3b2a1e', 0.95))
    c.run(() => {
      const r = mulberry(7 + s)
      for (let i = 0; i < 130; i++) {
        const m = plain(['#c81e2c', '#f2f0ea', '#d8273a', '#3f7434', '#4c8240'][Math.floor(r() * 5)], 0.8)
        c.add(new THREE.IcosahedronGeometry(0.06 + r() * 0.05, 0), m, c.place(s * 6.6 + (r() - 0.5) * 4.3, 0.55 + r() * 0.1, -2.3 + (r() - 0.5) * 0.9, r() * 6))
      }
    })
  }
  // the wreath of the last ceremony, on its stand
  const green = plain('#2c5a2c', 0.85)
  c.add(new THREE.TorusGeometry(0.5, 0.13, 8, 30), green, c.place(-1.5, 1.05, 1.9, 0, -0.16))
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * 6.283
    c.add(new THREE.IcosahedronGeometry(0.085, 1), plain(i % 2 ? '#d01c2a' : '#f5f2ec', 0.75), c.place(-1.5 + Math.cos(a) * 0.5, 1.05 + Math.sin(a) * 0.49, 1.99 + Math.sin(a) * -0.08))
  }
  for (const s of [-1, 1]) c.cyl(0.02, 0.02, 1.7, -1.5 + s * 0.3, 0.14, 1.95, iron, 6, false, 0, s * 0.14)
  bronzeAtaturk(c, 0.52 + H, -2.4, 2.15)
}
