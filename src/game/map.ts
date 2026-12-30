import { catOf } from './poicat'
import { drawIcon } from './icons'
import type { WorldData } from './data'

const TILE = 500
const ROAD_COL = ['#ffb84d', '#ffe08a', '#ffffff', '#f4f4f0', '#e6e6e1', '#cfcfca']
const ROAD_W = [12, 10.5, 9, 7.5, 6, 4]

interface MapTile {
  roads: number[]
  buildings: number[]
  areas: number[]
}

export interface MapMarkers {
  gps?: number[]
  mission?: { x: number; z: number } | null
  waypoint?: { x: number; z: number } | null
  police?: { x: number; z: number }[]
  turns?: { x: number; z: number }[]
  filters?: Set<string>
  selected?: { x: number; z: number } | null
  pois?: boolean
  home?: { x: number; z: number } | null
  garages?: { x: number; z: number }[]
  guns?: { x: number; z: number }[]
  /** lettered pins: malls, Elazığspor stores, food stalls, the second-hand dealer, a running burglar */
  pins?: { x: number; z: number; ch: string; col: string; label: string }[]
}

/** "Rızaiye Mah. 12. Sokak" is long for a map: the neighbourhood is already written there */
export const shortStreet = (n: string) => n.replace(/^.*? (\d+)\. Sokak$/, '$1. Sk.').replace(/^.*? (\d+)\. Cadde$/, '$1. Cd.').replace(/ Caddesi$/, ' Cd.').replace(/ Bulvarı$/, ' Blv.').replace(/ Sokak$/, ' Sk.')

export class MapRenderer {
  private tiles = new Map<string, MapTile>()
  private full?: HTMLCanvasElement
  private fullScale = 0
  constructor(private data: WorldData) {
    const add = (list: 'roads' | 'buildings' | 'areas', idx: number, p: number[]) => {
      const seen = new Set<string>()
      for (let i = 0; i < p.length; i += 2) {
        const k = Math.floor(p[i] / TILE) + ',' + Math.floor(p[i + 1] / TILE)
        if (seen.has(k)) continue
        seen.add(k)
        let t = this.tiles.get(k)
        if (!t) {
          t = { roads: [], buildings: [], areas: [] }
          this.tiles.set(k, t)
        }
        t[list].push(idx)
      }
    }
    data.roads.forEach((r, i) => add('roads', i, r.p))
    data.buildings.forEach((b, i) => add('buildings', i, b.p))
    data.areas.forEach((a, i) => add('areas', i, a.p))
  }

  private path(ctx: CanvasRenderingContext2D, p: number[], close: boolean) {
    ctx.beginPath()
    ctx.moveTo(p[0], p[1])
    for (let i = 2; i < p.length; i += 2) ctx.lineTo(p[i], p[i + 1])
    if (close) ctx.closePath()
  }

  /** Draw the surroundings. ctx must already be transformed so 1 unit = 1 metre (x east, y south). */
  private drawWorld(ctx: CanvasRenderingContext2D, x0: number, z0: number, x1: number, z1: number, pxPerM: number, detail: number) {
    const roads: number[][] = [[], [], [], [], [], []]
    const bl: number[] = [],
      ar: number[] = []
    const seenR = new Set<number>(),
      seenB = new Set<number>(),
      seenA = new Set<number>()
    for (let tx = Math.floor(x0 / TILE); tx <= Math.floor(x1 / TILE); tx++)
      for (let tz = Math.floor(z0 / TILE); tz <= Math.floor(z1 / TILE); tz++) {
        const t = this.tiles.get(tx + ',' + tz)
        if (!t) continue
        for (const i of t.roads)
          if (!seenR.has(i)) {
            seenR.add(i)
            const r = this.data.roads[i]
            if (r.c <= detail) roads[r.c].push(i)
          }
        if (detail >= 4)
          for (const i of t.buildings)
            if (!seenB.has(i)) {
              seenB.add(i)
              bl.push(i)
            }
        for (const i of t.areas)
          if (!seenA.has(i)) {
            seenA.add(i)
            ar.push(i)
          }
      }
    ctx.lineJoin = 'round'
    ctx.lineCap = 'round'
    for (const i of ar) {
      const a = this.data.areas[i]
      if (a.t === 'river') {
        ctx.strokeStyle = '#4a90c2'
        ctx.lineWidth = Math.max(a.w ?? 3, 3 / pxPerM)
        this.path(ctx, a.p, false)
        ctx.stroke()
        continue
      }
      ctx.fillStyle = a.t === 'water' ? '#4a90c2' : a.t === 'forest' || a.t === 'park' || a.t === 'grass' || a.t === 'pitch' ? '#3d6b45' : '#4a5547'
      this.path(ctx, a.p, true)
      ctx.fill()
    }
    if (bl.length) {
      ctx.fillStyle = '#6a7686'
      for (const i of bl) {
        this.path(ctx, this.data.buildings[i].p, true)
        ctx.fill()
      }
    }
    for (let c = 5; c >= 0; c--) {
      if (!roads[c].length) continue
      const w = Math.max(ROAD_W[c] * 0.55, ROAD_W[c] / Math.max(0.5, pxPerM * 6.5) * 0.9)
      ctx.strokeStyle = '#2a323c'
      ctx.lineWidth = w * 1.35
      for (const i of roads[c]) {
        this.path(ctx, this.data.roads[i].p, false)
        ctx.stroke()
      }
      ctx.strokeStyle = ROAD_COL[c]
      ctx.lineWidth = w
      for (const i of roads[c]) {
        this.path(ctx, this.data.roads[i].p, false)
        ctx.stroke()
      }
    }
  }

  private widths = new Map<string, number>()
  /** street names written along the streets, main roads first, none over another */
  private streetNames(ctx: CanvasRenderingContext2D, x0: number, z0: number, x1: number, z1: number, s: number) {
    const maxC = s > 0.42 ? 5 : s > 0.26 ? 4 : s > 0.11 ? 3 : 2
    if (s < 0.06) return
    const ids = new Set<number>()
    for (let tx = Math.floor(x0 / TILE); tx <= Math.floor(x1 / TILE); tx++)
      for (let tz = Math.floor(z0 / TILE); tz <= Math.floor(z1 / TILE); tz++) for (const i of this.tiles.get(tx + ',' + tz)?.roads ?? []) if (this.data.roads[i].n && this.data.roads[i].c <= maxC) ids.add(i)
    const list = [...ids].sort((a, b) => (this.data.roads[a].g ?? 0) - (this.data.roads[b].g ?? 0) || this.data.roads[a].c - this.data.roads[b].c || a - b)
    const boxes: { x: number; z: number; r: number; n: string }[] = []
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.lineJoin = 'round'
    for (const i of list) {
      const r = this.data.roads[i],
        p = r.p
      const px = r.g ? 10 : r.c <= 2 ? 13 : 11.5
      const text = shortStreet(r.n!)
      let w = this.widths.get(text)
      if (w === undefined) {
        ctx.font = '600 100px "Segoe UI", sans-serif'
        this.widths.set(text, (w = ctx.measureText(text).width / 100))
      }
      const need = (w * px + 6) / s
      // the stretch about as long as the name that bends least, near the middle of the street
      let total = 0
      const at = [0]
      for (let k = 0; k + 3 < p.length; k += 2) at.push((total += Math.hypot(p[k + 2] - p[k], p[k + 3] - p[k + 1])))
      if (total < need * 0.8) continue
      const point = (d: number): [number, number] => {
        let k = 0
        while (k < at.length - 2 && at[k + 1] < d) k++
        const t = Math.max(0, Math.min(1, (d - at[k]) / (at[k + 1] - at[k] || 1)))
        return [p[k * 2] + (p[k * 2 + 2] - p[k * 2]) * t, p[k * 2 + 1] + (p[k * 2 + 3] - p[k * 2 + 1]) * t]
      }
      const every = 620 / s
      const n = Math.max(1, Math.round(total / every))
      for (let q = 0; q < n; q++) {
        const mid = ((q + 0.5) / n) * total
        let best: { x: number; z: number; a: number } | null = null,
          bs = 0.965
        for (const o of [0, -0.2, 0.2, -0.36, 0.36]) {
          const d0 = Math.max(0, Math.min(total - need, mid + (o * total) / n - need / 2)),
            d1 = Math.min(total, d0 + need)
          const [ax, az] = point(d0),
            [bx, bz] = point(d1)
          const chord = Math.hypot(bx - ax, bz - az)
          if (chord < 1) continue
          const straight = chord / (d1 - d0)
          if (straight > bs + 0.004) {
            const [mx, mz] = point((d0 + d1) / 2)
            bs = straight
            best = { x: mx, z: mz, a: Math.atan2(bz - az, bx - ax) }
          }
        }
        if (!best || best.x < x0 || best.x > x1 || best.z < z0 || best.z > z1) continue
        const rad = need / 2
        const { x, z } = best
        const steps = Math.max(1, Math.ceil((need * s) / 26))
        let clash = false
        const mine: typeof boxes = []
        for (let k = 0; k <= steps && !clash; k++) {
          const t = (k / steps - 0.5) * 2 * rad
          const cx = x + Math.cos(best.a) * t,
            cz = z + Math.sin(best.a) * t
          clash = boxes.some((b) => Math.hypot(b.x - cx, b.z - cz) < (b.n === text ? 200 / s : (px * 1.25) / s))
          mine.push({ x: cx, z: cz, r: px / s, n: text })
        }
        if (clash) continue
        boxes.push(...mine)
        let a = best.a
        if (a > Math.PI / 2) a -= Math.PI
        if (a < -Math.PI / 2) a += Math.PI
        ctx.save()
        ctx.translate(x, z)
        ctx.rotate(a)
        ctx.font = `${r.g ? 500 : 700} ${px / s}px "Segoe UI", sans-serif`
        ctx.lineWidth = 3.4 / s
        ctx.strokeStyle = 'rgba(255,255,255,0.92)'
        ctx.fillStyle = r.g ? '#4c5663' : '#12202c'
        ctx.strokeText(text, 0, 0)
        ctx.fillText(text, 0, 0)
        ctx.restore()
      }
    }
  }

  /** the town round the player, north up; drawn anew only when he comes near its edge */
  private sheet: { c: HTMLCanvasElement; x: number; z: number; half: number; k: number; wide: number } | null = null
  private around(cx: number, cz: number, w: number, metersWide: number) {
    const wide = Math.ceil(metersWide / 60) * 60,
      half = wide * 0.75 + 90
    let s = this.sheet
    if (s && s.wide === wide && Math.max(Math.abs(cx - s.x), Math.abs(cz - s.z)) < 80) return s
    const k = (w / wide) * 1.6,
      px = Math.ceil(half * 2 * k)
    s ??= { c: document.createElement('canvas'), x: 0, z: 0, half, k, wide }
    s.c.width = s.c.height = px
    Object.assign(s, { x: cx, z: cz, half, k, wide })
    const g = s.c.getContext('2d')!
    g.fillStyle = '#5b6b52'
    g.fillRect(0, 0, px, px)
    g.scale(k, k)
    g.translate(half - cx, half - cz)
    this.drawWorld(g, cx - half, cz - half, cx + half, cz + half, w / wide, 5)
    return (this.sheet = s)
  }

  drawMini(ctx: CanvasRenderingContext2D, w: number, h: number, cx: number, cz: number, psi: number, metersWide: number, m: MapMarkers) {
    const pxPerM = w / metersWide
    ctx.save()
    ctx.fillStyle = '#5b6b52'
    ctx.fillRect(0, 0, w, h)
    ctx.translate(w / 2, h * 0.58)
    ctx.rotate(psi + Math.PI)
    ctx.scale(pxPerM, pxPerM)
    ctx.translate(-cx, -cz)
    const s = this.around(cx, cz, w, metersWide)
    ctx.drawImage(s.c, s.x - s.half, s.z - s.half, s.half * 2, s.half * 2)
    this.markers(ctx, m, pxPerM, true)
    ctx.restore()
  }

  private markers(ctx: CanvasRenderingContext2D, m: MapMarkers, pxPerM: number, mini: boolean) {
    const u = 1 / pxPerM
    if (m.gps && m.gps.length > 3) {
      ctx.strokeStyle = '#25d9ff'
      ctx.globalAlpha = 0.95
      ctx.lineWidth = (mini ? 5 : 4) * u
      this.path(ctx, m.gps, false)
      ctx.stroke()
      ctx.globalAlpha = 1
    }
    const pin = (x: number, z: number, col: string) => {
      ctx.fillStyle = col
      ctx.strokeStyle = '#fff'
      ctx.lineWidth = 2 * u
      ctx.beginPath()
      ctx.arc(x, z, 7 * u, 0, Math.PI * 2)
      ctx.fill()
      ctx.stroke()
    }
    if (!mini && m.turns)
      m.turns.forEach((t, i) => {
        ctx.fillStyle = '#0b1f2b'
        ctx.strokeStyle = '#25d9ff'
        ctx.lineWidth = 2 * u
        ctx.beginPath()
        ctx.arc(t.x, t.z, 9 * u, 0, Math.PI * 2)
        ctx.fill()
        ctx.stroke()
        ctx.fillStyle = '#fff'
        ctx.font = `bold ${10 * u}px sans-serif`
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText(String(i + 1), t.x, t.z)
      })
    if (m.garages)
      for (const gx of m.garages) {
        pin(gx.x, gx.z, '#ff8a2b')
        ctx.fillStyle = '#fff'
        ctx.font = `bold ${9 * u}px sans-serif`
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        drawIcon(ctx, 'car', gx.x, gx.z, 11 * u, '#fff', 2.4)
        if (!mini) {
          ctx.font = `700 ${11 * u}px "Segoe UI", sans-serif`
          ctx.lineWidth = 3 * u
          ctx.strokeStyle = 'rgba(10,16,22,0.9)'
          ctx.fillStyle = '#ffc48a'
          ctx.strokeText('Galeri', gx.x, gx.z + 17 * u)
          ctx.fillText('Galeri', gx.x, gx.z + 17 * u)
        }
      }
    if (m.guns)
      for (const gx of m.guns) {
        pin(gx.x, gx.z, '#4a5d2e')
        ctx.fillStyle = '#fff'
        ctx.font = `bold ${9 * u}px sans-serif`
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText('S', gx.x, gx.z)
        if (!mini) {
          ctx.font = `700 ${11 * u}px "Segoe UI", sans-serif`
          ctx.lineWidth = 3 * u
          ctx.strokeStyle = 'rgba(10,16,22,0.9)'
          ctx.fillStyle = '#cfe39a'
          ctx.strokeText('Av Bayii', gx.x, gx.z + 17 * u)
          ctx.fillText('Av Bayii', gx.x, gx.z + 17 * u)
        }
      }
    for (const q of m.pins ?? []) {
      pin(q.x, q.z, q.col)
      ctx.fillStyle = '#fff'
      ctx.font = `bold ${9 * u}px sans-serif`
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(q.ch, q.x, q.z)
      if (!mini) {
        ctx.font = `700 ${11 * u}px "Segoe UI", sans-serif`
        ctx.lineWidth = 3 * u
        ctx.strokeStyle = 'rgba(10,16,22,0.9)'
        ctx.strokeText(q.label, q.x, q.z + 17 * u)
        ctx.fillText(q.label, q.x, q.z + 17 * u)
      }
    }
    if (m.home) {
      pin(m.home.x, m.home.z, '#3fa9ff')
      ctx.fillStyle = '#fff'
      ctx.font = `bold ${9 * u}px sans-serif`
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      drawIcon(ctx, 'home', m.home.x, m.home.z, 11 * u, '#fff', 2.4)
      if (!mini) {
        ctx.font = `700 ${11 * u}px "Segoe UI", sans-serif`
        ctx.lineWidth = 3 * u
        ctx.strokeStyle = 'rgba(10,16,22,0.9)'
        ctx.fillStyle = '#9fd4ff'
        ctx.strokeText('Kaya Apartmanı', m.home.x, m.home.z + 17 * u)
        ctx.fillText('Kaya Apartmanı', m.home.x, m.home.z + 17 * u)
      }
    }
    if (m.mission) pin(m.mission.x, m.mission.z, '#ffd23f')
    if (m.waypoint) pin(m.waypoint.x, m.waypoint.z, '#ff4fa3')
    if (m.police)
      for (const p of m.police) {
        ctx.fillStyle = Math.floor(performance.now() / 300) % 2 ? '#3b6bff' : '#ff3b3b'
        ctx.beginPath()
        ctx.arc(p.x, p.z, 5 * u, 0, Math.PI * 2)
        ctx.fill()
      }
  }

  drawFull(ctx: CanvasRenderingContext2D, w: number, h: number, px: number, pz: number, psi: number, m: MapMarkers, view: { cx: number; cz: number; scale: number }) {
    const b = this.data.bounds
    ctx.fillStyle = '#5b6b52'
    ctx.fillRect(0, 0, w, h)
    const s = view.scale
    ctx.save()
    ctx.translate(w / 2, h / 2)
    ctx.scale(s, s)
    ctx.translate(-view.cx, -view.cz)
    const hw = w / 2 / s,
      hh = h / 2 / s
    const detail = s > 0.35 ? 5 : s > 0.17 ? 4 : 3
    this.drawWorld(ctx, view.cx - hw, view.cz - hh, view.cx + hw, view.cz + hh, s, detail)
    this.streetNames(ctx, view.cx - hw, view.cz - hh, view.cx + hw, view.cz + hh, s)
    // region names (mahalle / semt) — large soft letters, fade in/out with zoom
    {
      const fs0 = Math.max(11, Math.min(40, 15 / Math.sqrt(s) * 0.42)) / s
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      for (const p of this.data.places) {
        if (Math.abs(p.x - view.cx) > hw + 400 || Math.abs(p.z - view.cz) > hh + 400) continue
        const big = p.k === 'city' || p.k === 'town' || p.k === 'suburb'
        if (!big && s < 0.14) continue
        const size = big ? fs0 * 1.25 : fs0 * 0.85
        ctx.font = `${big ? 700 : 600} ${size}px "Segoe UI", sans-serif`
        ctx.lineWidth = 3 / s
        ctx.strokeStyle = 'rgba(10,16,22,0.8)'
        ctx.fillStyle = big ? 'rgba(255,236,170,0.8)' : 'rgba(210,225,240,0.7)'
        ctx.strokeText(p.n.toLocaleUpperCase('tr'), p.x, p.z)
        ctx.fillText(p.n.toLocaleUpperCase('tr'), p.x, p.z)
      }
    }
    // POIs by category: dots when zoomed out, icon + name when zoomed in
    if (s > 0.1) {
      const filt = m.filters
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      const placed: number[] = []
      for (const p of this.data.pois) {
        if (Math.abs(p.x - view.cx) > hw || Math.abs(p.z - view.cz) > hh) continue
        const c = catOf(p.k)
        if (filt && filt.size && !filt.has(c.id)) continue
        if ((c.id === 'other' || c.id === 'transit') && s < 0.35) continue
        if (c.id === 'home' && s < 0.45) continue
        if (c.id === 'shop' && s < 0.2 && !/migros|a101|bim|şok|carrefour|avm/i.test(p.n)) continue
        ctx.fillStyle = c.color
        ctx.strokeStyle = 'rgba(8,12,18,0.9)'
        ctx.lineWidth = 1.5 / s
        const important = c.id === 'edu' || c.id === 'health' || c.id === 'sport' || c.id === 'gov' || c.id === 'culture'
        if (s < 0.2 && !important) {
          ctx.beginPath()
          ctx.arc(p.x, p.z, 2.5 / s, 0, Math.PI * 2)
          ctx.fill()
          continue
        }
        ctx.beginPath()
        ctx.arc(p.x, p.z, 9 / s, 0, Math.PI * 2)
        ctx.fill()
        ctx.stroke()
        drawIcon(ctx, c.icon, p.x, p.z, 11 / s, '#fff', 2.4)
        if (s > 0.3 || (s > 0.2 && important)) {
          const key = Math.round(p.x / (60 / s) * 1) * 100000 + Math.round(p.z / (14 / s))
          if (placed.includes(key)) continue
          placed.push(key)
          ctx.font = `600 ${11 / s}px "Segoe UI", sans-serif`
          ctx.lineWidth = 3 / s
          ctx.strokeStyle = 'rgba(10,16,22,0.85)'
          ctx.fillStyle = 'rgba(255,255,255,0.95)'
          ctx.strokeText(p.n, p.x, p.z + 18 / s)
          ctx.fillText(p.n, p.x, p.z + 18 / s)
        }
      }
    }
    if (m.selected) {
      const t = performance.now() / 1000
      ctx.strokeStyle = '#ffd23f'
      ctx.lineWidth = 3 / s
      ctx.beginPath()
      ctx.arc(m.selected.x, m.selected.z, (14 + Math.sin(t * 5) * 2) / s, 0, Math.PI * 2)
      ctx.stroke()
    }
    this.markers(ctx, m, s, false)
    ctx.save()
    ctx.translate(px, pz)
    ctx.rotate(-psi + Math.PI)
    ctx.fillStyle = '#ff3b3b'
    ctx.strokeStyle = '#fff'
    ctx.lineWidth = 2 / s
    ctx.beginPath()
    ctx.moveTo(0, 12 / s)
    ctx.lineTo(-7 / s, -8 / s)
    ctx.lineTo(7 / s, -8 / s)
    ctx.closePath()
    ctx.fill()
    ctx.stroke()
    ctx.restore()
    ctx.restore()
    ctx.strokeStyle = 'rgba(255,255,255,0.2)'
    ctx.strokeRect(((b.x0 - view.cx) * s + w / 2) | 0, ((b.z0 - view.cz) * s + h / 2) | 0, (b.x1 - b.x0) * s, (b.z1 - b.z0) * s)
  }
}
