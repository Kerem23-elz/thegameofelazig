import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { CHAINS } from './chains'
import type { Heightfield } from './data'
import type { BuildingIndex } from './roadnet'
import { shared } from './shared'
import type { Shop } from './shops'

export const BAY = 6.8 // width of one shop along the wall, metres
export const N_CHAINS = CHAINS.length
const COLS = 2
export const ROWS = Math.ceil(N_CHAINS / COLS)
export const SIGN_Y0 = 2.26
export const SIGN_H = 0.72

/** Which chain sits in a bay. The facade shader runs the same integer arithmetic, so both always agree. */
export const chainAt = (code: number, sid: number) => ((code % N_CHAINS) + (1 + Math.floor(code / N_CHAINS)) * sid) % N_CHAINS

let atlas: THREE.CanvasTexture | null = null
/** every sign, painted once at full length */
export function signAtlas(): THREE.CanvasTexture {
  if (atlas) return atlas
  const cv = document.createElement('canvas')
  cv.width = cv.height = 2048
  const c = cv.getContext('2d')!
  const w = 2048 / COLS,
    h = 2048 / ROWS
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  CHAINS.forEach((b, i) => {
    const x = (i % COLS) * w,
      y = Math.floor(i / COLS) * h
    c.save()
    c.beginPath()
    c.rect(x, y, w, h)
    c.clip()
    c.fillStyle = b.bg
    c.fillRect(x, y, w, h)
    // light box: brighter in the middle, folded metal rim
    const g = c.createLinearGradient(0, y, 0, y + h)
    g.addColorStop(0, 'rgba(255,255,255,.16)')
    g.addColorStop(0.45, 'rgba(255,255,255,0)')
    g.addColorStop(1, 'rgba(0,0,0,.18)')
    c.fillStyle = g
    c.fillRect(x, y, w, h)
    if (b.accent) {
      c.fillStyle = b.accent
      c.fillRect(x, y + h - 9, w, 9)
    }
    const pharm = b.sign === 'ECZANE'
    const face = b.font === 'serif' ? 'Georgia, "Times New Roman", serif' : '"Segoe UI", Arial, sans-serif'
    const style = `${b.font === 'italic' ? 'italic ' : ''}${b.font === 'light' ? 600 : 900}`
    const text = b.sign ?? b.n
    let size = 66
    do c.font = `${style} ${size}px ${face}`
    while (c.measureText(text).width > w * (b.sub ? 0.55 : 0.8) && --size > 20)
    const cy = y + h / 2 + (b.accent ? -2 : 3)
    const cx = x + w / 2 - (b.sub ? 110 : 0)
    c.fillStyle = 'rgba(0,0,0,.28)'
    c.fillText(text, cx + 2, cy + 3)
    c.fillStyle = b.fg
    c.fillText(text, cx, cy)
    const tw = c.measureText(text).width
    if (b.sub) {
      c.font = `600 30px ${face}`
      c.textAlign = 'left'
      c.fillText(b.sub, cx + tw / 2 + 28, cy + 6)
      c.textAlign = 'center'
    }
    if (pharm) for (const s of [-1, 1]) {
      c.fillStyle = '#d6001c'
      c.beginPath()
      c.arc(cx + s * (tw / 2 + 62), cy, 31, 0, 7)
      c.fill()
      c.fillStyle = '#fff'
      c.font = '900 44px Arial'
      c.fillText('E', cx + s * (tw / 2 + 62), cy + 2)
    }
    c.strokeStyle = 'rgba(20,20,22,.55)'
    c.lineWidth = 5
    c.strokeRect(x + 3, y + 3, w - 6, h - 6)
    c.restore()
  })
  atlas = new THREE.CanvasTexture(cv)
  atlas.colorSpace = THREE.SRGBColorSpace
  atlas.anisotropy = 8
  return atlas
}

/** one wall with shops, written by buildBuildings */
export interface ShopWall {
  ax: number
  az: number
  bx: number
  bz: number
  g: number // floor level of the shops
  u0: number
  first: number
  count: number
  code: number
  mask: number
  /** where the mask lives in the geometry, so a bay can be closed later */
  attr?: THREE.BufferAttribute
  acc?: object
  vi: number
}

interface Bay {
  w: ShopWall
  i: number // index within the wall
  chain: number
  x: number // middle of the bay on the wall
  z: number
  nx: number
  nz: number
  dx: number // door spot on the pavement
  dz: number
  drop: number // how far the pavement lies below the shop floor
}

const MAX = 260
const CELL = 60

/** The shops under the apartment blocks: raised signs, awnings and door steps near the camera, and who trades where. */
export class StreetShops {
  group = new THREE.Group()
  radius = 75
  private grid = new Map<string, ShopWall[]>()
  private bays = new Map<ShopWall, Bay[]>()
  private near: Bay[] = []
  private sign: THREE.InstancedMesh
  private awning: THREE.InstancedMesh
  private step: THREE.InstancedMesh
  private id = new THREE.InstancedBufferAttribute(new Float32Array(MAX), 1)
  private lx = 1e9
  private lz = 1e9

  constructor(
    walls: ShopWall[],
    private hf: Heightfield,
    private bIndex: BuildingIndex,
  ) {
    for (const w of walls) {
      const L = Math.hypot(w.bx - w.ax, w.bz - w.az)
      for (let t = 0; t <= Math.ceil(L / CELL); t++) {
        const f = Math.min(1, (t * CELL) / L)
        const k = this.key(w.ax + (w.bx - w.ax) * f, w.az + (w.bz - w.az) * f)
        const l = this.grid.get(k)
        if (!l) this.grid.set(k, [w])
        else if (!l.includes(w)) l.push(w)
      }
    }
    const board = new THREE.BoxGeometry(BAY - 0.24, SIGN_H, 0.17).translate(0, SIGN_Y0 + SIGN_H / 2, 0.085)
    const uv = board.attributes.uv,
      nor = board.attributes.normal
    for (let i = 0; i < uv.count; i++) if (nor.getZ(i) < 0.5) uv.setXY(i, 0.012, 0.5)
    board.setAttribute('aId', this.id)
    const sm = new THREE.MeshStandardMaterial({ map: signAtlas(), roughness: 0.42 })
    sm.onBeforeCompile = (sh) => {
      sh.uniforms.uNight = shared.uNight
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float aId;')
        .replace('#include <uv_vertex>', `#include <uv_vertex>\nvMapUv = vec2((mod(aId, ${COLS}.0) + uv.x) / ${COLS}.0, 1.0 - (floor(aId / ${COLS}.0) + 1.0 - uv.y) / ${ROWS}.0);`)
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float uNight;')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * 1.1 * uNight;')
    }
    // sloped canvas with a scalloped front edge and two arms
    const canvas = new THREE.BufferGeometry()
    const p: number[] = [],
      idx: number[] = [],
      W = BAY / 2 - 0.3
    p.push(-W, 2.24, 0.03, W, 2.24, 0.03, W, 1.94, 1.05, -W, 1.94, 1.05)
    idx.push(0, 2, 1, 0, 3, 2)
    const n = 16
    for (let i = 0; i < n; i++) {
      const a = -W + (2 * W * i) / n,
        b = -W + (2 * W * (i + 1)) / n,
        o = p.length / 3
      p.push(a, 1.94, 1.05, b, 1.94, 1.05, b, 1.78, 1.06, (a + b) / 2, 1.73, 1.06, a, 1.78, 1.06)
      idx.push(o, o + 4, o + 3, o, o + 3, o + 2, o, o + 2, o + 1)
    }
    canvas.setAttribute('position', new THREE.Float32BufferAttribute(p, 3))
    canvas.setIndex(idx)
    canvas.computeVertexNormals()
    const steps = mergeGeometries([new THREE.BoxGeometry(1.5, 1, 0.75).translate(0, -0.5, 0.37), new THREE.BoxGeometry(1.7, 0.5, 0.4).translate(0, -0.75, 0.94)])!
    const mk = (g: THREE.BufferGeometry, m: THREE.Material) => {
      const im = new THREE.InstancedMesh(g, m, MAX)
      im.count = 0
      im.frustumCulled = false
      im.castShadow = im.receiveShadow = true
      this.group.add(im)
      return im
    }
    this.sign = mk(board, sm)
    this.awning = mk(canvas, new THREE.MeshStandardMaterial({ roughness: 0.9, side: THREE.DoubleSide }))
    this.step = mk(steps, new THREE.MeshStandardMaterial({ color: '#a9a499', roughness: 0.92 }))
  }

  private key(x: number, z: number) {
    return Math.floor(x / CELL) + ',' + Math.floor(z / CELL)
  }
  private *around(x: number, z: number, r: number) {
    const seen = new Set<ShopWall>()
    for (let i = Math.floor((x - r) / CELL); i <= Math.floor((x + r) / CELL); i++)
      for (let j = Math.floor((z - r) / CELL); j <= Math.floor((z + r) / CELL); j++)
        for (const w of this.grid.get(i + ',' + j) ?? [])
          if (!seen.has(w)) {
            seen.add(w)
            yield w
          }
  }
  private close(w: ShopWall, i: number) {
    const bit = 1 << i
    if (!(w.mask & bit)) return
    w.mask &= ~bit
    if (!w.attr) return
    for (let v = 0; v < 4; v++) w.attr.setZ(w.vi + v, w.mask)
    w.attr.addUpdateRange(w.vi * 3, 12)
    w.attr.needsUpdate = true
  }
  /** no shop within r metres of this point: something else stands there (a house door, a modelled shop) */
  block(x: number, z: number, r: number) {
    for (const w of this.around(x, z, r + 8)) for (const b of this.of(w)) if (Math.hypot(b.x - x, b.z - z) < r) this.close(w, b.i)
    this.lx = 1e9
  }

  /** the trading bays of a wall; bays facing a neighbour or buried in a slope are closed on first look */
  private of(w: ShopWall): Bay[] {
    let l = this.bays.get(w)
    if (!l) {
      l = []
      const L = Math.hypot(w.bx - w.ax, w.bz - w.az)
      const ux = (w.bx - w.ax) / L,
        uz = (w.bz - w.az) / L,
        nx = uz,
        nz = -ux
      for (let i = 0; i < w.count; i++) {
        const t = (w.first + i + 0.5) * BAY - w.u0,
          d = t - BAY / 2 + 5.22
        const x = w.ax + ux * t,
          z = w.az + uz * t
        const dx = w.ax + ux * d + nx * 0.9,
          dz = w.az + uz * d + nz * 0.9
        const drop = w.g - this.hf.at(dx, dz)
        if (drop > 1.1 || drop < -0.55 || this.bIndex.insideAny(x + nx * 1.5, z + nz * 1.5) || this.bIndex.insideAny(dx, dz)) {
          this.close(w, i)
          continue
        }
        l.push({ w, i, chain: chainAt(w.code, w.first + i), x, z, nx, nz, dx, dz, drop })
      }
      this.bays.set(w, l)
    }
    return l.filter((b) => w.mask & (1 << b.i))
  }

  update(cam: THREE.Vector3) {
    if (Math.hypot(cam.x - this.lx, cam.z - this.lz) < 8) return
    this.lx = cam.x
    this.lz = cam.z
    const l: [number, Bay][] = []
    for (const w of this.around(cam.x, cam.z, this.radius))
      for (const b of this.of(w)) {
        const d = Math.hypot(b.x - cam.x, b.z - cam.z)
        if (d < this.radius) l.push([d, b])
      }
    l.sort((a, b) => a[0] - b[0])
    this.near = l.slice(0, MAX).map((e) => e[1])
    const m = new THREE.Matrix4(),
      q = new THREE.Quaternion(),
      up = new THREE.Vector3(0, 1, 0),
      p = new THREE.Vector3(),
      s = new THREE.Vector3(1, 1, 1),
      col = new THREE.Color()
    let na = 0,
      ns = 0
    this.near.forEach((b, i) => {
      q.setFromAxisAngle(up, Math.atan2(b.nx, b.nz))
      m.compose(p.set(b.x, b.w.g, b.z), q, s.set(1, 1, 1))
      this.sign.setMatrixAt(i, m)
      this.id.setX(i, b.chain)
      const c = CHAINS[b.chain]
      if (c.kind === 'bakery' || c.kind === 'cafe' || c.kind === 'restaurant') {
        this.awning.setMatrixAt(na, m)
        this.awning.setColorAt(na++, col.set(c.bg).multiplyScalar(0.8))
      }
      if (b.drop > 0.14) {
        m.compose(p.set(b.dx - b.nx * 0.9, b.w.g + 0.04, b.dz - b.nz * 0.9), q, s.set(1, b.drop + 0.12, 1))
        this.step.setMatrixAt(ns++, m)
      }
    })
    this.sign.count = this.near.length
    this.awning.count = na
    this.step.count = ns
    this.id.needsUpdate = true
    for (const im of [this.sign, this.awning, this.step]) im.instanceMatrix.needsUpdate = true
    if (this.awning.instanceColor) this.awning.instanceColor.needsUpdate = true
  }

  /** the shop whose door is within r metres */
  at(x: number, z: number, r: number): { shop: Shop; d: number } | null {
    let best: Bay | null = null,
      bd = r
    for (const w of this.around(x, z, r + 1))
      for (const b of this.of(w)) {
        const d = Math.hypot(b.dx - x, b.dz - z)
        if (d < bd) {
          bd = d
          best = b
        }
      }
    if (!best) return null
    const c = CHAINS[best.chain]
    const id = 400000 + best.chain
    return { d: bd, shop: { id, n: c.n, kind: c.kind, look: c.look, bg: c.bg, fg: c.fg, x: best.dx, z: best.dz, fuel: false, items: c.items, greet: c.greet, npc: { x: best.dx, z: best.dz, yaw: 0, name: 'Çalışan', role: c.role, shopId: id, shirt: c.bg, coat: false, female: false, scarf: false, skin: 0, hair: 0 } } }
  }
  /** nearest open bay of a chain, for the map, the tests and the film */
  nearest(x: number, z: number, r: number, chain?: number): Bay | null {
    let best: Bay | null = null,
      bd = r
    for (const w of this.around(x, z, r))
      for (const b of this.of(w)) {
        const d = Math.hypot(b.x - x, b.z - z)
        if (d < bd && (chain === undefined || b.chain === chain)) {
          bd = d
          best = b
        }
      }
    return best
  }
}
