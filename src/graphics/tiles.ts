import * as THREE from 'three'

/** deterministic little generator, so every visit draws the same road and the same lake */
const rng = (s: number) => () => (s = (s * 16807) % 2147483647) / 2147483647

function dataTex(d: Uint8Array, S: number): THREE.DataTexture {
  const t = new THREE.DataTexture(d as Uint8Array<ArrayBuffer>, S, S, THREE.RGBAFormat, THREE.UnsignedByteType)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.minFilter = THREE.LinearMipmapLinearFilter
  t.magFilter = THREE.LinearFilter
  t.generateMipmaps = true
  t.anisotropy = 16
  t.needsUpdate = true
  return t
}
const b8 = (v: number) => Math.max(0, Math.min(255, Math.round(v * 255)))

let waves: THREE.DataTexture | null = null
/** tiling patch of wind waves: rg = slope, b = height. Sampled at several sizes to build open water. */
export function waveTexture(): THREE.DataTexture {
  if (waves) return waves
  const S = 256
  const r = rng(91)
  const comps: number[][] = []
  for (let i = 0; i < 64; i++) {
    const k = 2 + Math.pow(r(), 1.7) * 26
    const a = 0.5 + (r() + r() + r() - 1.5) * 1.5 // mostly one wind direction
    const kx = Math.round(Math.cos(a) * k),
      ky = Math.round(Math.sin(a) * k)
    const kk = Math.hypot(kx, ky)
    if (kk < 1) continue
    comps.push([kx, ky, Math.pow(kk, -1.45), Math.floor(r() * S)])
  }
  const sin = new Float32Array(S),
    cos = new Float32Array(S)
  for (let i = 0; i < S; i++) {
    sin[i] = Math.sin((i / S) * Math.PI * 2)
    cos[i] = Math.cos((i / S) * Math.PI * 2)
  }
  const h = new Float32Array(S * S),
    gx = new Float32Array(S * S),
    gy = new Float32Array(S * S)
  let mg = 0,
    mh = 0
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      let a = 0,
        b = 0,
        c = 0
      for (const [kx, ky, am, ph] of comps) {
        const i = (((kx * x + ky * y + ph) % S) + S) % S
        a += am * sin[i]
        b += am * kx * cos[i]
        c += am * ky * cos[i]
      }
      const o = y * S + x
      h[o] = a
      gx[o] = b
      gy[o] = c
      mg += b * b + c * c
      mh += a * a
    }
  // full range = three standard deviations; the rare steeper crest is clipped
  mg = 3 * Math.sqrt(mg / (2 * S * S))
  mh = 3 * Math.sqrt(mh / (S * S))
  const d = new Uint8Array(S * S * 4)
  for (let i = 0; i < S * S; i++) {
    d[i * 4] = b8(0.5 + (gx[i] / mg) * 0.5)
    d[i * 4 + 1] = b8(0.5 + (gy[i] / mg) * 0.5)
    d[i * 4 + 2] = b8(0.5 + (h[i] / mh) * 0.5)
    d[i * 4 + 3] = 255
  }
  return (waves = dataTex(d, S))
}

let grit: THREE.DataTexture | null = null
/** 1.6 m of asphalt: crushed stones of many greys set in bitumen. rg = slope, b = brightness of the stone, a = height */
export function asphaltGrit(): THREE.DataTexture {
  if (grit) return grit
  const S = 512
  const r = rng(4711)
  const h = new Float32Array(S * S),
    c = new Float32Array(S * S).fill(0.3)
  for (let i = 0; i < 26000; i++) {
    const cx = r() * S,
      cy = r() * S
    const big = r()
    const q = 1.1 + big * big * 3.1
    const el = 0.7 + r() * 0.6,
      an = r() * Math.PI,
      ca = Math.cos(an),
      sa = Math.sin(an)
    const top = 0.45 + r() * 0.55
    const tone = 0.32 + r() * 0.4 + (r() > 0.93 ? 0.28 : 0)
    const R = Math.ceil(q * 1.4)
    for (let y = -R; y <= R; y++)
      for (let x = -R; x <= R; x++) {
        const u = (x * ca + y * sa) / (q * el),
          v = (-x * sa + y * ca) / q
        const d = u * u + v * v
        if (d >= 1) continue
        const o = ((((cy + y) | 0) + S) % S) * S + ((((cx + x) | 0) + S) % S)
        const hh = top * Math.sqrt(1 - d * 0.85)
        if (hh > h[o]) {
          h[o] = hh
          c[o] = tone * (0.8 + 0.2 * (1 - d))
        }
      }
  }
  const d = new Uint8Array(S * S * 4)
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const o = y * S + x
      const gx = h[y * S + ((x + 1) % S)] - h[y * S + ((x + S - 1) % S)]
      const gy = h[((y + 1) % S) * S + x] - h[((y + S - 1) % S) * S + x]
      d[o * 4] = b8(0.5 + gx * 0.5)
      d[o * 4 + 1] = b8(0.5 + gy * 0.5)
      d[o * 4 + 2] = b8(c[o])
      d[o * 4 + 3] = b8(h[o])
    }
  return (grit = dataTex(d, S))
}

let wear: THREE.DataTexture | null = null
/** 16 m of road history: r = open cracks, g = cracks sealed with tar, b = oil and water stains, a = soft large-scale variation */
export function roadWear(): THREE.DataTexture {
  if (wear) return wear
  const S = 1024
  const layer = (draw: (x: CanvasRenderingContext2D) => void) => {
    const c = document.createElement('canvas')
    c.width = c.height = S
    const x = c.getContext('2d', { willReadFrequently: true })!
    x.fillStyle = '#000'
    x.fillRect(0, 0, S, S)
    x.lineCap = x.lineJoin = 'round'
    draw(x)
    return x.getImageData(0, 0, S, S).data
  }
  const tiled = (x: CanvasRenderingContext2D, f: () => void) => {
    for (const a of [-S, 0, S])
      for (const b of [-S, 0, S]) {
        x.save()
        x.translate(a, b)
        f()
        x.restore()
      }
  }
  const walk = (r: () => number, n: number, step: number, wob: number) => {
    const p: number[] = [r() * S, r() * S]
    let a = r() * Math.PI * 2
    for (let i = 0; i < n; i++) {
      a += (r() - 0.5) * wob
      p.push(p[p.length - 2] + Math.cos(a) * step, p[p.length - 1] + Math.sin(a) * step)
    }
    return p
  }
  const stroke = (x: CanvasRenderingContext2D, p: number[]) => {
    x.beginPath()
    x.moveTo(p[0], p[1])
    for (let i = 2; i < p.length; i += 2) x.lineTo(p[i], p[i + 1])
    x.stroke()
  }
  const r = rng(77)
  const cr = layer((x) => {
    for (let i = 0; i < 9; i++) {
      const p = walk(r, 60, 9, 1.3)
      const arms = Array.from({ length: 5 }, () => {
        const q = walk(r, 14, 7, 1.6)
        const k = Math.floor(r() * 58) * 2
        const dx = p[k] - q[0],
          dy = p[k + 1] - q[1]
        return q.map((v, j) => v + (j % 2 ? dy : dx))
      })
      tiled(x, () => {
        x.strokeStyle = '#fff'
        x.lineWidth = 1.5
        stroke(x, p)
        x.strokeStyle = '#aaa'
        x.lineWidth = 1
        for (const q of arms) stroke(x, q)
      })
    }
    // crocodile cracking in a few tired spots
    for (let i = 0; i < 4; i++) {
      const cx = r() * S,
        cy = r() * S
      const segs: number[][] = []
      for (let k = 0; k < 70; k++) {
        const a = r() * 6.28,
          d = Math.sqrt(r()) * 62
        const px = Math.round((cx + Math.cos(a) * d) / 11) * 11 + r() * 5,
          py = Math.round((cy + Math.sin(a) * d) / 11) * 11 + r() * 5
        const b = Math.floor(r() * 4) * 1.57 + r() * 0.7
        segs.push([px, py, px + Math.cos(b) * 13, py + Math.sin(b) * 13])
      }
      tiled(x, () => {
        x.strokeStyle = '#bbb'
        x.lineWidth = 1.1
        for (const q of segs) stroke(x, q)
      })
    }
  })
  const tar = layer((x) => {
    for (let i = 0; i < 5; i++) {
      const p = walk(r, 70, 10, 0.75)
      const w = 4 + r() * 3
      tiled(x, () => {
        x.strokeStyle = '#fff'
        x.lineWidth = w
        stroke(x, p)
      })
    }
  })
  const blobs = (x: CanvasRenderingContext2D, n: number, r0: number, r1: number, al: number) => {
    for (let i = 0; i < n; i++) {
      const cx = r() * S,
        cy = r() * S,
        q = r0 + r() * (r1 - r0),
        a = al * (0.4 + r() * 0.6)
      tiled(x, () => {
        const g = x.createRadialGradient(cx, cy, 0, cx, cy, q)
        g.addColorStop(0, `rgba(255,255,255,${a})`)
        g.addColorStop(0.6, `rgba(255,255,255,${a * 0.6})`)
        g.addColorStop(1, 'rgba(255,255,255,0)')
        x.fillStyle = g
        x.fillRect(cx - q, cy - q, q * 2, q * 2)
      })
    }
  }
  const stain = layer((x) => {
    blobs(x, 60, 4, 16, 0.8)
    blobs(x, 14, 20, 50, 0.4)
  })
  const macro = layer((x) => {
    blobs(x, 60, 80, 260, 0.3)
    blobs(x, 240, 16, 70, 0.14)
  })
  const d = new Uint8Array(S * S * 4)
  for (let i = 0; i < S * S; i++) {
    d[i * 4] = cr[i * 4]
    d[i * 4 + 1] = tar[i * 4]
    d[i * 4 + 2] = stain[i * 4]
    d[i * 4 + 3] = macro[i * 4]
  }
  return (wear = dataTex(d, S))
}

let lid: THREE.DataTexture | null = null
/** a cast-iron manhole cover, 84 cm: rg = slope, b = shade, a = where it lies */
export function manhole(): THREE.DataTexture {
  if (lid) return lid
  const S = 256
  const h = new Float32Array(S * S),
    a = new Float32Array(S * S)
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const u = (x + 0.5) / S - 0.5,
        v = (y + 0.5) / S - 0.5,
        r = Math.hypot(u, v),
        i = y * S + x
      a[i] = Math.min(1, Math.max(0, (0.485 - r) * 90))
      const step = (k: number) => Math.min(1, Math.max(0, k * 70 + 0.5))
      // frame, gap, rim of the lid, studs in a chequered pattern, two holes for the lifting key
      let q = r > 0.43 ? 0.85 : r > 0.41 ? 0 : r > 0.36 ? 0.8 : 0.35
      if (r < 0.35) {
        const p = (u + v) * 15,
          w = (u - v) * 15
        const bar = (Math.floor(p) + Math.floor(w)) % 2 === 0 ? p - Math.floor(p) : w - Math.floor(w)
        q = 0.35 + 0.5 * step(0.24 - Math.abs(bar - 0.5))
        if (r < 0.1) q = r > 0.085 ? 0.8 : 0.4
        if (Math.hypot(Math.abs(u) - 0.24, v) < 0.022) q = 0
      }
      h[i] = q
    }
  const d = new Uint8Array(S * S * 4)
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const i = y * S + x,
        at = (p: number, q: number) => h[Math.max(0, Math.min(S - 1, q)) * S + Math.max(0, Math.min(S - 1, p))]
      d[i * 4] = b8(0.502 - (at(x + 1, y) - at(x - 1, y)) * 0.16)
      d[i * 4 + 1] = b8(0.502 - (at(x, y + 1) - at(x, y - 1)) * 0.16)
      d[i * 4 + 2] = b8(h[i])
      d[i * 4 + 3] = b8(a[i])
    }
  lid = dataTex(d, S)
  lid.wrapS = lid.wrapT = THREE.ClampToEdgeWrapping
  return lid
}
