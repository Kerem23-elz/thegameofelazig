import * as THREE from 'three'
import type { Heightfield, WorldData } from './data'
import type { BuildingIndex, RoadIndex } from './roadnet'
import { drawQR } from './qr'
import { shared } from './shared'
import { forPhone, makeCanvas } from './util'

/** roadside hoardings along the main roads: steel legs, a lit panel on both faces. About every third face carries the WhatsApp QR code. */
const PW = 6,
  PH = 3,
  LEG = 2.7
const COLS = 2,
  ROWS = 4,
  CW = 1024,
  CH = 512
const N_ADS = COLS * ROWS
const FONT = '"Segoe UI", "Open Sans", Arial, sans-serif'
type Ctx2D = CanvasRenderingContext2D

function txt(x: Ctx2D, s: string, px: number, py: number, size: number, color: string, weight = 800, align: CanvasTextAlign = 'left', max = 9999) {
  x.font = `${weight} ${size}px ${FONT}`
  const w = x.measureText(s).width
  if (w > max) x.font = `${weight} ${Math.floor((size * max) / w)}px ${FONT}`
  x.fillStyle = color
  x.textAlign = align
  x.textBaseline = 'alphabetic'
  x.fillText(s, px, py)
}
function sky(x: Ctx2D, a: string, b: string, c: string) {
  const g = x.createLinearGradient(0, 0, 0, CH)
  g.addColorStop(0, a)
  g.addColorStop(0.62, b)
  g.addColorStop(1, c)
  x.fillStyle = g
  x.fillRect(0, 0, CW, CH)
}
function hills(x: Ctx2D, base: number, amp: number, color: string, f: number, ph: number) {
  x.fillStyle = color
  x.beginPath()
  x.moveTo(0, CH)
  for (let i = 0; i <= CW; i += 8) x.lineTo(i, base - amp * (0.5 + 0.32 * Math.sin(i * f + ph) + 0.18 * Math.sin(i * f * 2.7 + ph * 3)))
  x.lineTo(CW, CH)
  x.fill()
}
/** the speech bubble with a handset that everybody recognises */
function bubble(x: Ctx2D, cx: number, cy: number, r: number, fg: string, bg: string) {
  x.fillStyle = fg
  x.beginPath()
  x.arc(cx, cy, r, 0, 7)
  x.fill()
  x.beginPath()
  x.moveTo(cx - r * 0.95, cy + r * 1.05)
  x.lineTo(cx - r * 0.86, cy + r * 0.3)
  x.lineTo(cx - r * 0.3, cy + r * 0.9)
  x.fill()
  x.strokeStyle = bg
  x.lineCap = 'round'
  x.lineWidth = r * 0.26
  x.beginPath()
  x.arc(cx + r * 0.36, cy - r * 0.36, r * 0.78, Math.PI * 0.62, Math.PI * 0.98)
  x.stroke()
  x.lineWidth = r * 0.36
  for (const a of [Math.PI * 0.62, Math.PI * 0.98]) {
    x.beginPath()
    x.arc(cx + r * 0.36, cy - r * 0.36, r * 0.74, a - 0.06, a + 0.06)
    x.stroke()
  }
}

const ADS: ((x: Ctx2D) => void)[] = [
  // 0: WhatsApp channel, green
  (x) => {
    sky(x, '#0f8f5f', '#0b7a50', '#075e43')
    drawQR(x, CW - 474, 38, 436)
    bubble(x, 92, 96, 46, '#ffffff', '#0d8658')
    txt(x, 'WhatsApp Kanalı', 158, 114, 48, '#ffffff', 800, 'left', 380)
    txt(x, 'KODU OKUT,', 44, 262, 82, '#ffffff', 900, 'left', 480)
    txt(x, 'KANALA KATIL', 44, 346, 82, '#c9ffd9', 900, 'left', 480)
    txt(x, 'The Game Of Elazığ', 44, 448, 40, '#ffffff', 700, 'left', 480)
  },
  // 1: Hazar
  (x) => {
    sky(x, '#2f7fc4', '#a9d6ee', '#e6f3f5')
    hills(x, 330, 130, '#7f98ad', 0.006, 1)
    hills(x, 340, 60, '#5e7d74', 0.011, 4)
    const g = x.createLinearGradient(0, 325, 0, CH)
    g.addColorStop(0, '#5fa7bd')
    g.addColorStop(1, '#0c4863')
    x.fillStyle = g
    x.fillRect(0, 325, CW, 190)
    x.fillStyle = 'rgba(255,255,255,0.35)'
    for (let i = 0; i < 60; i++) x.fillRect((i * 211) % CW, 335 + ((i * 47) % 170), 30 + ((i * 13) % 60), 2)
    x.fillStyle = '#ffffff'
    x.beginPath()
    x.moveTo(800, 180)
    x.lineTo(800, 345)
    x.lineTo(890, 345)
    x.fill()
    x.beginPath()
    x.moveTo(788, 210)
    x.lineTo(788, 345)
    x.lineTo(730, 345)
    x.fill()
    x.fillStyle = '#9b2d2d'
    x.fillRect(722, 352, 176, 16)
    txt(x, 'HAZAR GÖLÜ', 48, 120, 96, '#ffffff', 900)
    txt(x, "Elazığ'ın denizi", 52, 180, 50, '#0c3b57', 700)
  },
  // 2: Elazığspor
  (x) => {
    x.fillStyle = '#7a1230'
    x.fillRect(0, 0, CW, CH)
    x.fillStyle = '#ffffff'
    for (let i = 0; i < 5; i++) x.fillRect(640 + i * 80, 0, 40, CH)
    x.fillStyle = 'rgba(122,18,48,0.9)'
    x.fillRect(0, 0, 610, CH)
    txt(x, 'GAKGOŞLAR', 44, 190, 96, '#ffffff', 900, 'left', 550)
    txt(x, 'SAHADA', 44, 290, 96, '#ffd7a0', 900, 'left', 550)
    txt(x, 'Elazığ Atatürk Stadyumu', 48, 372, 42, '#ffffff', 600, 'left', 550)
    txt(x, 'Forman Elazığspor Store’da', 48, 430, 36, '#ffd7a0', 600, 'left', 550)
  },
  // 3: WhatsApp channel, night edition
  (x) => {
    sky(x, '#0b141a', '#10232b', '#143038')
    drawQR(x, 38, 38, 436)
    bubble(x, 562, 92, 42, '#25d366', '#0b141a')
    txt(x, 'KANALIMIZ AÇILDI', 624, 110, 46, '#25d366', 900, 'left', 370)
    txt(x, 'Yeni araçlar, yeni', 516, 218, 52, '#ffffff', 700, 'left', 470)
    txt(x, 'yerler, ilk haber:', 516, 282, 52, '#ffffff', 700, 'left', 470)
    txt(x, 'WhatsApp kanalı', 516, 362, 62, '#25d366', 900, 'left', 470)
    txt(x, 'Telefonunun kamerasıyla okut', 516, 440, 34, '#9fc0c9', 600, 'left', 470)
  },
  // 4: Ioniq 6
  (x) => {
    sky(x, '#dfe7ec', '#b9c8d1', '#8597a3')
    x.fillStyle = 'rgba(20,30,40,0.22)'
    x.beginPath()
    x.ellipse(600, 402, 380, 20, 0, 0, 7)
    x.fill()
    x.fillStyle = '#22506f'
    x.beginPath()
    x.moveTo(232, 372)
    x.bezierCurveTo(222, 318, 262, 296, 350, 280)
    x.bezierCurveTo(470, 196, 640, 190, 760, 236)
    x.bezierCurveTo(850, 268, 930, 276, 968, 290)
    x.bezierCurveTo(984, 316, 982, 352, 972, 378)
    x.closePath()
    x.fill()
    x.fillStyle = '#0d1c28'
    x.beginPath()
    x.moveTo(392, 282)
    x.bezierCurveTo(490, 216, 640, 206, 742, 246)
    x.lineTo(800, 282)
    x.closePath()
    x.fill()
    for (const cx of [350, 852]) {
      x.fillStyle = '#101418'
      x.beginPath()
      x.arc(cx, 366, 56, 0, 7)
      x.fill()
      x.fillStyle = '#cdd5da'
      x.beginPath()
      x.arc(cx, 366, 38, 0, 7)
      x.fill()
    }
    x.fillStyle = '#ffffff'
    for (let i = 0; i < 4; i++) x.fillRect(240 + i * 12, 306, 8, 8)
    x.fillStyle = '#ff2a2a'
    for (let i = 0; i < 5; i++) x.fillRect(914 + i * 12, 300, 8, 8)
    txt(x, 'IONIQ 6', 44, 110, 92, '#12303f', 900)
    txt(x, 'Tamamen elektrikli. Garajında, ücretsiz.', 48, 168, 40, '#27485a', 600)
    txt(x, 'HYUNDAI', CW - 44, 480, 46, '#12303f', 800, 'right')
  },
  // 5: Harput
  (x) => {
    sky(x, '#3a2350', '#d9764a', '#f6c07a')
    x.fillStyle = '#ffe3a6'
    x.beginPath()
    x.arc(770, 300, 62, 0, 7)
    x.fill()
    hills(x, 420, 120, '#6a3a4a', 0.007, 2)
    x.fillStyle = '#2b1826'
    x.beginPath()
    x.moveTo(420, CH)
    x.lineTo(470, 330)
    for (let i = 0; i < 14; i++) {
      const a = 470 + i * 34
      const t = i % 4 === 1 ? 236 : 284
      x.lineTo(a, t)
      x.lineTo(a + 17, t)
      x.lineTo(a + 17, t + 14)
      x.lineTo(a + 34, t + 14)
    }
    x.lineTo(1000, CH)
    x.fill()
    hills(x, 520, 60, '#1c1019', 0.01, 0)
    txt(x, 'HARPUT KALESİ', 44, 116, 88, '#ffffff', 900)
    txt(x, 'Gün batımını yukarıdan izle', 48, 172, 42, '#ffe3c0', 600)
  },
  // 6: food
  (x) => {
    x.fillStyle = '#f3e4c8'
    x.fillRect(0, 0, CW, CH)
    x.fillStyle = '#8c2f1b'
    x.fillRect(0, 0, CW, 26)
    x.fillRect(0, CH - 26, CW, 26)
    x.fillStyle = '#ffffff'
    x.beginPath()
    x.arc(800, 262, 186, 0, 7)
    x.fill()
    x.strokeStyle = '#d8c6a4'
    x.lineWidth = 10
    x.stroke()
    // içli köfte on a plate
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * 6.283
      x.save()
      x.translate(800 + Math.cos(a) * 92, 262 + Math.sin(a) * 92)
      x.rotate(a)
      const g = x.createRadialGradient(-10, -8, 4, 0, 0, 62)
      g.addColorStop(0, '#e2a35a')
      g.addColorStop(1, '#9a5620')
      x.fillStyle = g
      x.beginPath()
      x.ellipse(0, 0, 60, 30, 0, 0, 7)
      x.fill()
      x.restore()
    }
    x.fillStyle = '#4c7a2c'
    x.beginPath()
    x.arc(800, 262, 26, 0, 7)
    x.fill()
    txt(x, 'Elazığ sofrası', 48, 150, 78, '#8c2f1b', 900)
    txt(x, 'İçli köfte · harput köfte', 50, 238, 46, '#4a3524', 700)
    txt(x, 'orcik · peynirli ekmek', 50, 300, 46, '#4a3524', 700)
    txt(x, 'Meydandaki tezgâhlarda', 50, 420, 42, '#8c2f1b', 600)
  },
  // 7: play together
  (x) => {
    sky(x, '#101a3a', '#273a7a', '#4a62b8')
    x.strokeStyle = 'rgba(255,255,255,0.14)'
    x.lineWidth = 3
    for (let i = -6; i < 7; i++) {
      x.beginPath()
      x.moveTo(512 + i * 30, 330)
      x.lineTo(512 + i * 230, CH)
      x.stroke()
    }
    for (const [cx, col] of [[250, '#ffcf4a'], [512, '#4ad0ff'], [774, '#ff6a5c']] as const) {
      x.fillStyle = col
      x.beginPath()
      x.roundRect(cx - 82, 372, 164, 52, 20)
      x.fill()
      x.beginPath()
      x.roundRect(cx - 50, 334, 100, 52, 20)
      x.fill()
      x.fillStyle = '#0a0f1f'
      for (const s of [-48, 48]) {
        x.beginPath()
        x.arc(cx + s, 426, 19, 0, 7)
        x.fill()
      }
    }
    txt(x, 'ARKADAŞINLA AYNI ŞEHİRDE', 512, 130, 68, '#ffffff', 900, 'center', 940)
    txt(x, 'Oda kur, kodu gönder, birlikte sürün', 512, 208, 46, '#b9d2ff', 600, 'center', 940)
  },
]
const QR_ADS = [0, 3]

function atlas(): THREE.CanvasTexture {
  const [c, x] = makeCanvas(COLS * CW, ROWS * CH)
  ADS.forEach((draw, i) => {
    x.save()
    x.translate((i % COLS) * CW, Math.floor(i / COLS) * CH)
    x.beginPath()
    x.rect(0, 0, CW, CH)
    x.clip()
    draw(x)
    x.restore()
  })
  const t = new THREE.CanvasTexture(forPhone(c))
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 16
  return t
}

function faceMaterial(): THREE.MeshStandardMaterial {
  const map = atlas()
  const m = new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: '#ffffff', roughness: 0.55, metalness: 0 })
  m.userData.noOv = true
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uNight = shared.uNight
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aAd;')
      .replace('#include <uv_vertex>', `#include <uv_vertex>\n{ vec2 o = (vec2(mod(aAd, ${COLS}.0), ${ROWS - 1}.0 - floor(aAd / ${COLS}.0)) + uv) / vec2(${COLS}.0, ${ROWS}.0); vMapUv = o; vEmissiveMapUv = o; }`)
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uNight;')
      // lamps under the frame come on after dark
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= uNight * 0.42;')
  }
  return m
}

export interface Billboard {
  x: number
  z: number
  y: number
  yaw: number
  ads: [number, number]
}

export function buildBillboards(data: WorldData, hf: Heightfield, roads: RoadIndex, bIndex: BuildingIndex, avoid: { x: number; z: number; r: number }[], home: { x: number; z: number } | null) {
  const list: Billboard[] = []
  const free = (x: number, z: number, ax: number, az: number) => {
    // both legs and the panel between them must stand clear of roads, walls and water
    for (const s of [-1, -0.5, 0, 0.5, 1]) {
      const px = x + ax * s * (PW / 2 + 0.3),
        pz = z + az * s * (PW / 2 + 0.3)
      const r = roads.nearest(px, pz, 14)
      if (r && r.d < r.hw + 1.9) return false
      if (bIndex.insideAny(px, pz, 1.6)) return false
    }
    if (hf.inLake(x, z, 12)) return false
    if (avoid.some((a) => Math.hypot(a.x - x, a.z - z) < a.r + 5)) return false
    return Math.abs(hf.at(x + ax * 3, z + az * 3) - hf.at(x - ax * 3, z - az * 3)) < 1.3
  }
  let n = 0
  const place = (px: number, pz: number, tx: number, tz: number, hw: number, gap: number, qr: boolean): boolean => {
    if (list.some((b) => Math.hypot(b.x - px, b.z - pz) < gap)) return false
    // traffic keeps right: the board stands on that side, turned a little towards the lane
    for (const side of [1, -1]) {
      const rx = -tz * side,
        rz = tx * side
      const a = 0.3
      const fx = -tx * side * Math.cos(a) - rx * Math.sin(a),
        fz = -tz * side * Math.cos(a) - rz * Math.sin(a)
      for (const off of [5.4, 6.8, 8.6]) {
        const x = px + rx * (hw + off),
          z = pz + rz * (hw + off)
        if (!free(x, z, fz, -fx)) continue
        const other = 1 + ((n * 5) % (N_ADS - 1))
        const ad = qr || n % 3 === 0 ? QR_ADS[n % 2] : [1, 2, 4, 5, 6, 7][(n * 5) % 6]
        list.push({ x, z, y: Math.min(hf.at(x + fz * 2, z - fx * 2), hf.at(x - fz * 2, z + fx * 2)), yaw: Math.atan2(fx, fz), ads: [ad, other === ad ? 7 : other] })
        n++
        return true
      }
    }
    return false
  }
  // the player's own street gets one with the code
  if (home) {
    let near: { d: number; f: () => boolean }[] = []
    for (const r of data.roads)
      for (let i = 2; i < r.p.length; i += 2) {
        const mx = (r.p[i] + r.p[i - 2]) / 2,
          mz = (r.p[i + 1] + r.p[i - 1]) / 2
        const d = Math.hypot(mx - home.x, mz - home.z)
        const l = Math.hypot(r.p[i] - r.p[i - 2], r.p[i + 1] - r.p[i - 1])
        if (d < 25 || d > 260 || l < 12 || r.c > 4 || r.u || r.b) continue
        near.push({ d, f: () => place(mx, mz, (r.p[i] - r.p[i - 2]) / l, (r.p[i + 1] - r.p[i - 1]) / l, r.w / 2, 60, true) })
      }
    near = near.sort((a, b) => a.d - b.d)
    let got = 0
    for (const c of near) if (got < 2 && c.f()) got++
  }
  for (const r of data.roads) {
    if (r.c > 2 || r.b || r.u) continue
    let run = 60
    for (let i = 2; i < r.p.length && list.length < 90; i += 2) {
      const l = Math.hypot(r.p[i] - r.p[i - 2], r.p[i + 1] - r.p[i - 1])
      run += l
      if (run < 120 || l < 10) continue
      const k = 0.5
      if (place(r.p[i - 2] + (r.p[i] - r.p[i - 2]) * k, r.p[i - 1] + (r.p[i + 1] - r.p[i - 1]) * k, (r.p[i] - r.p[i - 2]) / l, (r.p[i + 1] - r.p[i - 1]) / l, r.w / 2, 330, false)) run = 0
    }
  }

  // ---- drawing: one instanced frame, one instanced pair of faces ----
  const steel = new THREE.MeshStandardMaterial({ color: '#4c5258', roughness: 0.55, metalness: 0.6 })
  const parts: THREE.BufferGeometry[] = []
  const box = (w: number, h: number, d: number, x: number, y: number, z: number, rx = 0) => parts.push(new THREE.BoxGeometry(w, h, d).rotateX(rx).translate(x, y, z).toNonIndexed())
  for (const s of [-1, 1]) {
    box(0.2, LEG + PH + 1.2, 0.2, s * PW * 0.3, (LEG + PH) / 2 - 0.6, 0)
    box(0.7, 0.24, 0.9, s * PW * 0.3, 0.1, 0)
    box(0.12, PH + 0.24, 0.34, s * (PW / 2 + 0.06), LEG + PH / 2, 0)
    box(PW + 0.24, 0.12, 0.34, 0, LEG + PH / 2 + s * (PH / 2 + 0.06), 0)
    // lamp arms on both faces
    for (const x of [-PW * 0.3, 0, PW * 0.3]) {
      box(0.04, 0.04, 0.8, x, LEG - 0.1, s * 0.5)
      box(0.3, 0.1, 0.14, x, LEG - 0.06, s * 0.92, s * 0.5)
    }
  }
  box(PW, PH, 0.2, 0, LEG + PH / 2, 0)
  box(PW + 0.1, 0.04, 0.5, 0, LEG - 0.2, 0)
  const pos: number[] = [],
    nor: number[] = []
  for (const g of parts) {
    pos.push(...(g.attributes.position.array as Float32Array))
    nor.push(...(g.attributes.normal.array as Float32Array))
  }
  const fg = new THREE.BufferGeometry()
  fg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  fg.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
  const group = new THREE.Group()
  group.name = 'billboards'
  const frames = new THREE.InstancedMesh(fg, steel, list.length)
  const plane = new THREE.PlaneGeometry(PW, PH)
  const ad = new Float32Array(list.length * 2)
  plane.setAttribute('aAd', new THREE.InstancedBufferAttribute(ad, 1))
  const faces = new THREE.InstancedMesh(plane, faceMaterial(), list.length * 2)
  const m = new THREE.Matrix4(),
    q = new THREE.Quaternion(),
    up = new THREE.Vector3(0, 1, 0),
    one = new THREE.Vector3(1, 1, 1),
    p = new THREE.Vector3()
  list.forEach((b, i) => {
    q.setFromAxisAngle(up, b.yaw)
    frames.setMatrixAt(i, m.compose(p.set(b.x, b.y, b.z), q, one))
    for (const s of [0, 1]) {
      const a = b.yaw + s * Math.PI
      q.setFromAxisAngle(up, a)
      faces.setMatrixAt(i * 2 + s, m.compose(p.set(b.x + Math.sin(a) * 0.115, b.y + LEG + PH / 2, b.z + Math.cos(a) * 0.115), q, one))
      ad[i * 2 + s] = b.ads[s]
    }
  })
  frames.castShadow = true
  frames.receiveShadow = faces.receiveShadow = true
  frames.computeBoundingSphere()
  faces.computeBoundingSphere()
  frames.frustumCulled = faces.frustumCulled = false
  group.add(frames, faces)
  const solids = list.flatMap((b) => [-1, 1].map((s) => ({ x: b.x + Math.cos(b.yaw) * s * PW * 0.3, z: b.z - Math.sin(b.yaw) * s * PW * 0.3, r: 0.25 })))
  return { group, list, solids }
}
