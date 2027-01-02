import { LIB, type Post } from './data'
import { frame, H, record, score, TEMPOS, videoType, W, type Reel, type Tempo } from './reel'

interface Host {
  pic: (id: string) => HTMLImageElement
  logo: HTMLImageElement
  mine: string[]
  esc: (s: string) => string
  thumb: (id: string, alt?: string) => string
  down: (b: Blob, name: string) => void
  toast: (s: string) => void
  name: string
}
const ready = async (im: HTMLImageElement) => {
  for (let i = 0; i < 80 && !im.naturalWidth; i++) await new Promise((r) => setTimeout(r, 50))
}

/** the 9:16 video studio of a post */
export function studio(p: Post, h: Host) {
  const box = document.createElement('dialog')
  box.className = 'vid'
  const all = [...h.mine].reverse().concat(Object.keys(LIB))
  // the picture of the post first, then others that go with it
  const rest = Object.keys(LIB).filter((k) => k !== p.img)
  const from = Math.max(0, Object.keys(LIB).indexOf(p.img))
  let picks = [p.img, ...[2, 5, 9, 12].map((n) => rest[(from + n) % rest.length])]
  let secs = 15,
    tempo: Tempo = 'canli'
  const lines = p.sub.split('\n').map((l) => l.trim()).filter(Boolean)
  const seg = (name: string, o: [string, string][], v: string) => `<div class="seg wrap" role="group">${o.map(([k, n]) => `<button type="button" data-${name}="${k}" aria-pressed="${k === v}">${n}</button>`).join('')}</div>`
  box.innerHTML = `<form method="dialog"><h2>9:16 video</h2><button class="x" aria-label="Kapat">✕</button></form>
    <div class="vwrap"><div class="vcv"><canvas width="${W}" height="${H}"></canvas><i hidden></i></div><div class="vset">
      <label>Başlık<textarea rows="2" maxlength="90" data-v="title">${h.esc(p.title)}</textarea></label>
      <label>Rozet<input maxlength="24" data-v="tag" value="${h.esc(p.tag)}" /></label>
      <label>Cümleler (her satır ayrı sahne)<textarea rows="4" maxlength="400" data-v="lines">${h.esc(lines.join('\n'))}</textarea></label>
      <div class="two"><div><small>Süre</small><div class="secs"></div></div><div><small>Müzik hızı</small><div class="temp"></div></div></div>
      <small>Görüntüler: seçtiğin sırayla geçer <b class="n"></b></small><div class="lib vlib"></div>
      <div class="go"><button type="button" class="pri make">Videoyu üret</button><button type="button" class="hear">Sesli önizle</button></div>
      <p class="vmsg" role="status"></p></div></div>`
  document.body.append(box)
  const q = <T extends HTMLElement>(s: string) => box.querySelector<T>(s)!
  const cv = q<HTMLCanvasElement>('canvas'),
    c = cv.getContext('2d', { alpha: false })!,
    msg = q('.vmsg'),
    bar = q('.vcv i')
  const val = (k: string) => q<HTMLInputElement>(`[data-v="${k}"]`).value
  const reel = (): Reel => ({ pics: picks.map(h.pic), foc: picks.map((k) => (k === p.img ? p.fx : (LIB[k]?.[1] ?? 0.5))), title: val('title').trim(), tag: val('tag'), lines: val('lines').split('\n'), secs, tempo, logo: h.logo })
  const paint = () => {
    q('.secs').innerHTML = seg('sec', [['8', '8 sn'], ['15', '15 sn'], ['20', '20 sn'], ['30', '30 sn']], String(secs))
    q('.temp').innerHTML = seg('tempo', Object.entries(TEMPOS), tempo)
    q('.n').textContent = `(${picks.length})`
    q('.vlib').innerHTML = all.map((k) => `<button type="button" data-pick="${h.esc(k)}" aria-pressed="${picks.includes(k)}" title="${h.esc(LIB[k]?.[0] ?? 'Kendi fotoğrafın')}">${h.thumb(k, LIB[k]?.[0] ?? 'Kendi fotoğrafın')}${picks.includes(k) ? `<b>${picks.indexOf(k) + 1}</b>` : ''}</button>`).join('')
  }
  let busy: AbortController | null = null,
    raf = 0,
    t0 = performance.now(),
    ac: AudioContext | null = null
  const hush = () => {
    void ac?.close()
    ac = null
    q('.hear').textContent = 'Sesli önizle'
  }
  const loop = () => {
    raf = requestAnimationFrame(loop)
    if (busy) return
    const r = reel()
    const t = (performance.now() - t0) / 1000
    if (t > r.secs && ac) hush()
    frame(c, r, t % r.secs)
  }
  const again = () => {
    t0 = performance.now()
    if (ac) hush()
  }
  box.addEventListener('input', again)
  box.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('button')
    if (!b) return
    if (busy && !b.classList.contains('make') && !b.classList.contains('x')) return
    const d = b.dataset
    if (d.sec) secs = Number(d.sec)
    else if (d.tempo) tempo = d.tempo as Tempo
    else if (d.pick) {
      const k = d.pick
      if (!picks.includes(k)) picks = [...picks, k].slice(-10)
      else if (picks.length > 1) picks = picks.filter((x) => x !== k)
    } else if (b.classList.contains('hear')) {
      if (ac) return hush()
      const a = (ac = new AudioContext())
      b.textContent = 'Durdur'
      void score(reel()).then((buf) => {
        if (ac !== a) return
        const s = a.createBufferSource()
        s.buffer = buf
        s.connect(a.destination)
        s.start()
        t0 = performance.now()
      })
      return
    } else if (b.classList.contains('make')) return void make()
    else return
    paint()
    again()
  })
  const make = async () => {
    if (busy) return busy.abort()
    hush()
    const a = (busy = new AbortController()),
      r = reel()
    q('.make').textContent = 'Durdur'
    bar.hidden = false
    msg.textContent = `Video kaydediliyor, ${r.secs} saniye sürecek. Bu sekmeyi açık tut.`
    try {
      await Promise.all([...r.pics, h.logo].map(ready))
      const { blob, ext } = await record(cv, r, (k) => (bar.style.width = `${k * 100}%`), a.signal)
      h.down(blob, `${h.name}-video.${ext}`)
      msg.textContent = `Video indirildi: 1080 × 1920, ${r.secs} sn, ${(blob.size / 1048576).toLocaleString('tr-TR', { maximumFractionDigits: 1 })} MB, ${ext.toUpperCase()}.${ext === 'webm' ? ' Bu tarayıcı MP4 yazamıyor; Instagram için Chrome ya da Edge’in güncel sürümüyle üret.' : ''}`
    } catch (e) {
      msg.textContent = (e as Error).name === 'AbortError' ? 'Kayıt durduruldu.' : (e as Error).message || 'Video üretilemedi. Yeniden dene.'
    }
    busy = null
    bar.hidden = true
    q('.make').textContent = 'Videoyu üret'
    again()
  }
  box.addEventListener('close', () => {
    busy?.abort()
    cancelAnimationFrame(raf)
    hush()
    box.remove()
  })
  paint()
  if (!videoType()) msg.textContent = 'Bu tarayıcı video kaydedemiyor. Chrome, Edge ya da Safari ile aç.'
  box.showModal()
  loop()
}
