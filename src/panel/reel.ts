import { FORMATS, SITE, type Post } from './data'

/** Vertical videos made in the browser: pictures that move, words that arrive, and a davul with a clarinet-like tune. */
export const W = FORMATS.hikaye.w,
  H = FORMATS.hikaye.h,
  FPS = 30
export type Tempo = 'sakin' | 'canli' | 'hizli'
export const TEMPOS: Record<Tempo, string> = { sakin: 'Sakin', canli: 'Canlı', hizli: 'Hızlı' }
export interface Reel {
  pics: HTMLImageElement[]
  /** where each picture's subject lies, 0..1 */
  foc: number[]
  title: string
  tag: string
  lines: string[]
  secs: number
  tempo: Tempo
  logo: HTMLImageElement | null
}
const BPM: Record<Tempo, number> = { sakin: 92, canli: 120, hizli: 138 }
const FONT = '"Segoe UI Variable Display","Segoe UI",system-ui,-apple-system,Roboto,Arial,sans-serif'
const cl = (v: number) => Math.max(0, Math.min(1, v))
const out = (t: number) => 1 - (1 - cl(t)) ** 4
const back = (t: number) => {
  const q = cl(t) - 1
  return 1 + 2.4 * q * q * q + 1.4 * q * q
}

/** the cuts fall on the beat */
export function plan(r: Reel) {
  const bar = 240 / BPM[r.tempo]
  const end = Math.min(3.2, r.secs * 0.28)
  const n = Math.max(1, Math.round((r.secs - end) / bar))
  const cut = (r.secs - end) / n
  return { shots: Array.from({ length: n }, (_, i) => [i * cut, (i + 1) * cut] as const), end: r.secs - end, beat: cut / 4 }
}

function cover(c: CanvasRenderingContext2D, im: HTMLImageElement, f: number, zoom: number, dx: number, dy: number) {
  if (!im.naturalWidth) return
  const k = Math.max(W / im.naturalWidth, H / im.naturalHeight) * zoom,
    w = im.naturalWidth * k,
    h = im.naturalHeight * k
  c.drawImage(im, Math.min(0, Math.max(W - w, W / 2 - f * w + dx)), Math.min(0, Math.max(H - h, (H - h) / 2 + dy)), w, h)
}
/** words one by one, each rising into its place */
function words(c: CanvasRenderingContext2D, s: string, x: number, y: number, max: number, px: number, lines: number, t: number, gone: number, mark = false): number {
  let size = px
  let rows: string[][] = []
  for (; size > 40; size -= 4) {
    c.font = `800 ${size}px ${FONT}`
    rows = [[]]
    for (const w of s.split(/\s+/).filter(Boolean)) {
      const row = rows[rows.length - 1]
      if (row.length && c.measureText([...row, w].join(' ')).width > max) rows.push([w])
      else row.push(w)
    }
    if (rows.length <= lines && rows.every((q) => c.measureText(q.join(' ')).width <= max)) break
  }
  const lh = size * 1.1
  let i = 0
  for (let r = 0; r < rows.length; r++) {
    let at = x
    for (const w of rows[r]) {
      const a = back((t - i * 0.07) / 0.42) * (1 - cl(gone)),
        ty = y - (rows.length - r - 1) * lh
      const ww = c.measureText(w + ' ').width
      if (a > 0.01) {
        c.save()
        c.globalAlpha = cl(a)
        c.translate(at, ty + (1 - a) * 46 - gone * 40)
        if (mark) {
          c.fillStyle = '#ffb23e'
          c.beginPath()
          c.roundRect(-14, -size * 0.86, (ww + 3) * cl(a), size * 1.14, 10)
          c.fill()
          c.fillStyle = '#1b1100'
        } else {
          c.shadowColor = 'rgba(0,0,0,.55)'
          c.shadowBlur = 20
          c.fillStyle = '#fff'
        }
        c.fillText(w, 0, 0)
        c.restore()
      }
      at += ww
      i++
    }
  }
  return rows.length * lh
}

/** the picture at one moment */
export function frame(c: CanvasRenderingContext2D, r: Reel, t: number) {
  const { shots, end, beat } = plan(r)
  c.globalAlpha = 1
  c.setTransform(1, 0, 0, 1, 0, 0)
  c.fillStyle = '#0c1118'
  c.fillRect(0, 0, W, H)
  c.textBaseline = 'alphabetic'
  c.textAlign = 'left'
  const shot = (i: number, time: number) => {
    const [a, b] = shots[Math.min(shots.length - 1, i)],
      u = (time - a) / (b - a),
      n = i % r.pics.length,
      im = r.pics[n]
    if (!im) return
    // in, across, out, up: a different move each time
    const m = i % 4,
      e = u * u * (3 - 2 * u) * 0.35 + u * 0.65
    const kick = 0.018 * Math.exp(-((time % beat) / beat) * 5)
    const z = (m === 0 ? 1.06 + 0.16 * e : m === 2 ? 1.22 - 0.15 * e : 1.15) + kick
    cover(c, im, r.foc[n] ?? 0.5, z, m === 1 ? (0.5 - e) * 150 : m === 3 ? (e - 0.5) * 110 : 0, m === 3 ? (0.5 - e) * 130 : 0)
  }
  const last = t >= end
  const i = last ? shots.length - 1 : shots.findIndex(([a, b]) => t >= a && t < b)
  shot(Math.max(0, i), Math.min(t, end))
  // the next picture slides over the old one, sideways and upwards by turns
  const since = t - (shots[i]?.[0] ?? 0)
  if (!last && i > 0 && since < 0.34) {
    const q = out(since / 0.34)
    c.save()
    c.fillStyle = '#0c1118'
    c.fillRect(0, 0, W, H)
    const side = i % 2 === 0
    c.save()
    c.translate(side ? -W * 0.3 * q : 0, side ? 0 : -H * 0.25 * q)
    shot(i - 1, shots[i - 1][1] - 0.001)
    c.fillStyle = `rgba(7,9,13,${0.6 * q})`
    c.fillRect(0, 0, W, H)
    c.restore()
    c.beginPath()
    if (side) c.rect(W * (1 - q), 0, W, H)
    else c.rect(0, H * (1 - q), W, H)
    c.clip()
    c.translate(side ? W * (1 - q) * 0.5 : 0, side ? 0 : H * (1 - q) * 0.5)
    shot(i, t)
    c.restore()
  }
  const g = c.createLinearGradient(0, H * 0.42, 0, H)
  g.addColorStop(0, 'rgba(7,9,13,0)')
  g.addColorStop(0.5, 'rgba(7,9,13,.62)')
  g.addColorStop(1, 'rgba(7,9,13,.9)')
  c.fillStyle = g
  c.fillRect(0, H * 0.42, W, H * 0.58)
  const g2 = c.createLinearGradient(0, 0, 0, 420)
  g2.addColorStop(0, 'rgba(7,9,13,.6)')
  g2.addColorStop(1, 'rgba(7,9,13,0)')
  c.fillStyle = g2
  c.fillRect(0, 0, W, 420)
  const X = 76,
    M = W - 2 * X - 60, // the buttons of the app stand on the right
    base = H - 430
  if (!last) {
    // the title stays for the first part, then one line after the other
    const say = [r.title || 'The Game Of Elazığ', ...r.lines.filter((l) => l.trim())]
    const head = Math.min(end * 0.42, Math.max(2.4, end / say.length))
    const each = say.length > 1 ? (end - head) / (say.length - 1) : end
    const k = t < head || say.length < 2 ? 0 : Math.min(say.length - 1, 1 + Math.floor((t - head) / each))
    const t0 = k ? head + (k - 1) * each : 0,
      t1 = k ? t0 + each : say.length < 2 ? end : head
    const gone = cl((t - (t1 - 0.22)) / 0.22)
    const h = words(c, say[k], X, base, M, k ? 84 : 124, k ? 4 : 5, t - t0 - 0.12, k === say.length - 1 ? 0 : gone, k > 0)
    if (!k && r.tag.trim()) {
      const a = back((t - 0.05) / 0.4) * (1 - gone)
      c.save()
      c.globalAlpha = cl(a)
      c.font = `700 34px ${FONT}`
      const w = c.measureText(r.tag.trim()).width + 48,
        y = base - h - 62
      c.translate(X - (1 - a) * 60, y)
      c.fillStyle = '#ffb23e'
      c.beginPath()
      c.roundRect(0, -46, w, 64, 15)
      c.fill()
      c.fillStyle = '#1b1100'
      c.fillText(r.tag.trim(), 24, -2)
      c.restore()
    }
  } else {
    // the closing card
    const q = t - end
    c.fillStyle = `rgba(9,12,17,${0.84 * out(q / 0.5)})`
    c.fillRect(0, 0, W, H)
    const a = back(q / 0.55),
      s = 250 * a
    if (r.logo?.naturalWidth && a > 0) {
      c.save()
      c.beginPath()
      c.roundRect(W / 2 - s / 2, H * 0.36 - s / 2, s, s, s * 0.23)
      c.clip()
      c.drawImage(r.logo, W / 2 - s / 2, H * 0.36 - s / 2, s, s)
      c.restore()
    }
    c.textAlign = 'center'
    const line = (txt: string, y: number, px: number, col: string, at: number, weight = 800) => {
      const b = back((q - at) / 0.45)
      c.globalAlpha = cl(b)
      c.font = `${weight} ${px}px ${FONT}`
      c.fillStyle = col
      c.fillText(txt, W / 2, y + (1 - b) * 40)
    }
    line('The Game Of Elazığ', H * 0.36 + 250, 92, '#fff', 0.15)
    line('Tarayıcıda oyna, indirme yok', H * 0.36 + 330, 44, '#d5dce5', 0.28, 500)
    const b = back((q - 0.42) / 0.45) * (1 + 0.02 * Math.sin(q * 6))
    c.globalAlpha = cl(b)
    c.font = `700 46px ${FONT}`
    const w = (c.measureText(SITE).width + 90) * b
    c.fillStyle = '#ffb23e'
    c.beginPath()
    c.roundRect(W / 2 - w / 2, H * 0.36 + 400, w, 104, 52)
    c.fill()
    c.fillStyle = '#1b1100'
    c.fillText(SITE, W / 2, H * 0.36 + 468)
    c.textAlign = 'left'
    c.globalAlpha = 1
  }
  // how much is left
  c.fillStyle = 'rgba(255,255,255,.25)'
  c.fillRect(0, H - 8, W, 8)
  c.fillStyle = '#ffb23e'
  c.fillRect(0, H - 8, W * cl(t / r.secs), 8)
}

/** davul, a shaker and a reed tune of our own in hicaz, as long as the video */
export async function score(r: Reel, rate = 48000): Promise<AudioBuffer> {
  const a = new OfflineAudioContext(2, Math.ceil(r.secs * rate), rate)
  const { beat, end } = plan(r)
  const bus = a.createGain()
  const comp = a.createDynamicsCompressor()
  bus.connect(comp).connect(a.destination)
  bus.gain.setValueAtTime(0.85, 0)
  bus.gain.setValueAtTime(0.85, Math.max(0, r.secs - 0.9))
  bus.gain.linearRampToValueAtTime(0, r.secs)
  const noise = a.createBuffer(1, rate, rate)
  const nd = noise.getChannelData(0)
  for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1
  const env = (t: number, g: number, d: number) => {
    const n = a.createGain()
    n.gain.setValueAtTime(0.0001, t)
    n.gain.exponentialRampToValueAtTime(g, t + 0.006)
    n.gain.exponentialRampToValueAtTime(0.0001, t + d)
    n.connect(bus)
    return n
  }
  const dum = (t: number, g = 0.9) => {
    const o = a.createOscillator()
    o.frequency.setValueAtTime(128, t)
    o.frequency.exponentialRampToValueAtTime(52, t + 0.13)
    o.connect(env(t, g, 0.42))
    o.start(t)
    o.stop(t + 0.45)
  }
  const tek = (t: number, g: number, f: number, d: number) => {
    const s = a.createBufferSource(),
      b = a.createBiquadFilter()
    s.buffer = noise
    b.type = 'bandpass'
    b.frequency.value = f
    b.Q.value = 1.1
    s.connect(b).connect(env(t, g, d))
    s.start(t, (t * 7.3) % 0.5)
    s.stop(t + d + 0.02)
  }
  for (let b = 0; b * beat < r.secs - 0.15; b++) {
    const t = b * beat,
      q = b % 4
    if (t >= end && b * beat - end > beat) {
      if (q === 0) dum(t, 0.5)
      continue
    }
    dum(t, q === 0 ? 1 : 0.55)
    if (q === 1 || q === 3) tek(t, 0.5, 1900, 0.12)
    tek(t + beat / 2, 0.28, 2600, 0.08)
    if (q === 3) dum(t + beat * 0.5, 0.7)
    for (let s = 0; s < 4; s++) tek(t + (s * beat) / 4, s % 2 ? 0.05 : 0.09, 7800, 0.05)
  }
  // steps of hicaz from D; one phrase answers the other
  const SC = [0, 1, 4, 5, 7, 8, 10, 12]
  const PH = [[4, 1], [5, 0.5], [4, 0.5], [3, 1], [2, 1], [3, 0.5], [2, 0.5], [1, 0.5], [2, 0.5], [0, 2], [2, 0.5], [3, 0.5], [4, 1], [6, 0.5], [5, 0.5], [4, 1], [3, 0.5], [2, 0.5], [1, 1], [0, 2]]
  let t = beat * 4
  for (let i = 0; t < end - 0.05; i++) {
    const [d, l] = PH[i % PH.length],
      len = l * beat,
      f = 293.66 * 2 ** (SC[d] / 12)
    const o = a.createOscillator(),
      o2 = a.createOscillator(),
      lp = a.createBiquadFilter(),
      g = a.createGain(),
      vib = a.createOscillator(),
      vg = a.createGain()
    o.type = 'sawtooth'
    o2.type = 'square'
    o.frequency.setValueAtTime(f * 0.97, t)
    o.frequency.exponentialRampToValueAtTime(f, t + 0.05)
    o2.frequency.value = f * 1.003
    vib.frequency.value = 5.6
    vg.gain.setValueAtTime(0, t)
    vg.gain.linearRampToValueAtTime(l >= 1 ? f * 0.011 : 0, t + len * 0.7)
    vib.connect(vg)
    vg.connect(o.frequency)
    vg.connect(o2.frequency)
    lp.type = 'lowpass'
    lp.frequency.value = f * 4.2
    lp.Q.value = 2
    g.gain.setValueAtTime(0.0001, t)
    g.gain.linearRampToValueAtTime(0.13, t + 0.03)
    g.gain.setValueAtTime(0.11, t + len * 0.8)
    g.gain.linearRampToValueAtTime(0.0001, t + len)
    o.connect(lp)
    o2.connect(lp)
    lp.connect(g).connect(bus)
    for (const x of [o, o2, vib]) {
      x.start(t)
      x.stop(t + len + 0.02)
    }
    t += len
  }
  return a.startRendering()
}

const TYPES = ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/mp4;codecs=avc1.42E028,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm']
export const videoType = () => (typeof MediaRecorder === 'undefined' ? null : (TYPES.find((t) => MediaRecorder.isTypeSupported(t)) ?? null))

/** plays the reel once into a file; the page must stay in front, since a hidden tab draws no pictures */
export async function record(cv: HTMLCanvasElement, r: Reel, tell: (k: number) => void, stop: AbortSignal): Promise<{ blob: Blob; ext: string }> {
  const type = videoType()
  if (!type) throw new Error('Bu tarayıcı video kaydedemiyor. Chrome, Edge ya da Safari ile dene.')
  cv.width = W
  cv.height = H
  const c = cv.getContext('2d', { alpha: false })!
  frame(c, r, 0)
  const sound = await score(r)
  const ac = new AudioContext({ sampleRate: 48000 })
  if (!(await Promise.race([ac.resume().then(() => true), new Promise<boolean>((no) => setTimeout(() => no(false), 3000))]))) {
    void ac.close()
    throw new Error('Tarayıcı sesi açmadı. Düğmeye bir kez daha bas.')
  }
  const src = ac.createBufferSource(),
    dest = ac.createMediaStreamDestination()
  src.buffer = sound
  src.connect(dest)
  const st = cv.captureStream(FPS)
  for (const tr of dest.stream.getAudioTracks()) st.addTrack(tr)
  const rec = new MediaRecorder(st, { mimeType: type, videoBitsPerSecond: 12_000_000, audioBitsPerSecond: 160_000 })
  const parts: Blob[] = []
  rec.ondataavailable = (e) => e.data.size && parts.push(e.data)
  const done = new Promise<void>((ok, no) => {
    rec.onstop = () => ok()
    rec.onerror = () => no(new Error('Kayıt yarıda kesildi. Yeniden dene.'))
  })
  let why = ''
  rec.start(500)
  const t0 = ac.currentTime + 0.06
  src.start(t0)
  await new Promise<void>((ok) => {
    const hide = () => {
      if (document.hidden) why = 'Sekme arkada kalınca kayıt durdu. Bu sayfa açıkken yeniden dene.'
    }
    document.addEventListener('visibilitychange', hide)
    const step = () => {
      const t = ac.currentTime - t0
      if (t >= r.secs || stop.aborted || why) {
        document.removeEventListener('visibilitychange', hide)
        return ok()
      }
      frame(c, r, Math.max(0, t))
      tell(cl(t / r.secs))
      requestAnimationFrame(step)
    }
    step()
  })
  if (!why && !stop.aborted) {
    frame(c, r, r.secs)
    await new Promise((ok) => setTimeout(ok, 120))
  }
  rec.stop()
  await done
  for (const tr of st.getTracks()) tr.stop()
  void ac.close()
  if (stop.aborted) throw new DOMException('dur', 'AbortError')
  if (why) throw new Error(why)
  return { blob: new Blob(parts, { type: type.split(';')[0] }), ext: type.includes('mp4') ? 'mp4' : 'webm' }
}
