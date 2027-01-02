import './panel.css'
import { caption, FORMATS, iso, LIB, make, PLATS, seedPosts, size, STATUS, TEMPLATES, type Plat, type Post } from './data'
import { draw } from './draw'
import { studio } from './video'
import { getImg, imgIds, loadPosts, putImg, savePosts } from './store'

const app = document.getElementById('app')!
const $ = <T extends HTMLElement = HTMLElement>(s: string) => app.querySelector<T>(s)
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
const keys = <T extends object>(o: T) => Object.keys(o) as (keyof T & string)[]

let posts: Post[] = []
let cur = ''
let view: 'liste' | 'takvim' = 'liste'
let month = new Date()
let plat: Plat = 'instagram'
let mine: string[] = []
const pics = new Map<string, HTMLImageElement>()
const logo = new Image()

const post = () => posts.find((p) => p.id === cur)
const day = (d: string, o: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'long', weekday: 'short' }) => new Date(d + 'T12:00').toLocaleDateString('tr-TR', o)
const order = (a: Post, b: Post) => ((a.date || '9999') + a.time).localeCompare((b.date || '9999') + b.time)

// ---------- pictures ----------
function pic(id: string): HTMLImageElement {
  let im = pics.get(id)
  if (im) return im
  im = new Image()
  pics.set(id, im)
  im.onload = () => {
    if (post()?.img === id) paint()
    app.querySelectorAll<HTMLImageElement>(`img[data-pic="${CSS.escape(id)}"]`).forEach((e) => (e.src = im!.src))
  }
  if (LIB[id]) im.src = `/admin/pic/${id}.jpg`
  else void getImg(id).then((b) => b && (im!.src = URL.createObjectURL(b)))
  return im
}
const thumb = (id: string, alt = '') => `<img data-pic="${esc(id)}" src="${LIB[id] ? `/admin/pic/${id}.jpg` : esc(pic(id).src)}" alt="${esc(alt)}" loading="lazy" />`

async function addPic(f: Blob): Promise<string> {
  const bmp = await createImageBitmap(f)
  const k = Math.min(1, 2160 / Math.max(bmp.width, bmp.height))
  const c = document.createElement('canvas')
  c.width = Math.round(bmp.width * k)
  c.height = Math.round(bmp.height * k)
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height)
  const b = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/jpeg', 0.9))
  if (!b) throw new Error('image')
  const id = 'my-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6)
  await putImg(id, b)
  mine.push(id)
  return id
}

// ---------- saving ----------
let timer = 0
function save(now = false) {
  clearTimeout(timer)
  const go = () => savePosts(posts).catch(() => toast('Kaydedilemedi. Tarayıcının gizli modda olmadığından emin ol.'))
  if (now) void go()
  else timer = window.setTimeout(go, 350)
}
let hide = 0
function toast(msg: string, undo?: () => void) {
  const t = $('.toast')!
  t.innerHTML = `<span>${esc(msg)}</span>${undo ? '<button type="button">Geri al</button>' : ''}`
  t.classList.add('on')
  if (undo) t.querySelector('button')!.onclick = () => (undo(), t.classList.remove('on'))
  clearTimeout(hide)
  hide = window.setTimeout(() => t.classList.remove('on'), undo ? 7000 : 3200)
}

// ---------- views ----------
function shell() {
  app.innerHTML = `
  <header class="top">
    <a class="brand" href="/"><img src="/icons/icon-192.png" alt="" /><span>Sosyal medya paneli<small>The Game Of Elazığ</small></span></a>
    <div class="seg" role="group" aria-label="Görünüm"><button type="button" data-view="liste">Paylaşımlar</button><button type="button" data-view="takvim">Takvim</button></div>
    <div class="acts">
      <details class="menu"><summary>Yedek</summary><div><button type="button" data-do="export">Yedeği indir</button><button type="button" data-do="import">Yedekten yükle</button><p>Paylaşımlar yalnızca bu tarayıcıda durur. Başka cihaza geçirmek için yedeği indirip orada yükle.</p></div></details>
      <button type="button" class="pri" data-do="new">Yeni paylaşım</button>
      <form method="post" action="/admin/cikis"><button>Çıkış</button></form>
    </div>
  </header>
  <main><aside class="list"></aside><section class="cal"></section><section class="stage"></section><section class="form"></section></main>
  <input type="file" id="up" accept="image/*" hidden /><input type="file" id="imp" accept="application/json,.json" hidden />
  <div class="toast" role="status" aria-live="polite"></div>`
}

const row = (p: Post) => {
  const late = p.status !== 'paylasildi' && p.date && p.date + p.time < iso(new Date()) + new Date().toTimeString().slice(0, 5)
  return `<button type="button" class="row${p.id === cur ? ' on' : ''}" data-open="${p.id}">${thumb(p.img)}<span><b>${esc(p.title || 'Başlıksız')}</b><small>${p.date ? `${day(p.date)} ${p.time}` : 'Tarih yok'}</small></span><i class="st ${late ? 'gec' : p.status}">${late ? 'Gecikti' : STATUS[p.status]}</i></button>`
}
function list() {
  const s = [...posts].sort(order)
  const a = s.filter((p) => p.status !== 'paylasildi'),
    b = s.filter((p) => p.status === 'paylasildi').reverse()
  const el = $('.list')!,
    y = el.scrollTop
  el.innerHTML = `<h2>Sırada <span>${a.length}</span></h2>${a.map(row).join('') || '<p class="none">Sırada paylaşım yok. Yeni paylaşım düğmesiyle ekle.</p>'}${b.length ? `<h2>Paylaşıldı <span>${b.length}</span></h2>${b.map(row).join('')}` : ''}`
  el.scrollTop = y
}
function calendar() {
  const y = month.getFullYear(),
    m = month.getMonth()
  const first = (new Date(y, m, 1).getDay() + 6) % 7,
    n = new Date(y, m + 1, 0).getDate(),
    today = iso(new Date())
  let h = ''
  for (let i = 0; i < Math.ceil((first + n) / 7) * 7; i++) {
    const d = new Date(y, m, i - first + 1),
      id = iso(d)
    const ps = posts.filter((p) => p.date === id).sort(order)
    h += `<div class="day${d.getMonth() === m ? '' : ' out'}${id === today ? ' now' : ''}"><button type="button" class="num" data-day="${id}" aria-label="${day(id)} gününe paylaşım ekle">${d.getDate()}</button>${ps.map((p) => `<button type="button" class="chip ${p.status}" data-open="${p.id}" title="${esc(p.title)}">${thumb(p.img)}<span>${p.time} ${esc(p.title || 'Başlıksız')}</span></button>`).join('')}</div>`
  }
  $('.cal')!.innerHTML = `<div class="mon"><h2>${month.toLocaleDateString('tr-TR', { month: 'long', year: 'numeric' })}</h2><button type="button" data-mon="-1" aria-label="Önceki ay">‹</button><button type="button" data-mon="0">Bugün</button><button type="button" data-mon="1" aria-label="Sonraki ay">›</button></div><div class="week">${['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'].map((x) => `<b>${x}</b>`).join('')}</div><div class="grid">${h}</div><p class="none">Yeni paylaşım eklemek için günün sayısına bas.</p>`
}

function paint() {
  const p = post(),
    cv = $<HTMLCanvasElement>('#cv')
  if (p && cv) draw(cv, p, pic(p.img), logo)
}
const opts = (o: Record<string, string>, v: string, name: string) => `<div class="seg wrap" role="group">${keys(o).map((k) => `<button type="button" data-set="${name}" data-v="${k}" aria-pressed="${k === v}">${esc(o[k])}</button>`).join('')}</div>`

function editor() {
  const p = post()
  document.body.classList.toggle('edit', !!p)
  if (!p) {
    $('.stage')!.innerHTML = '<p class="none">Soldan bir paylaşım seç ya da yeni bir tane ekle.</p>'
    $('.form')!.innerHTML = ''
    return
  }
  const share = 'canShare' in navigator
  $('.stage')!.innerHTML = `
    <div class="bar"><button type="button" class="back" data-do="close">‹ Liste</button>${opts(Object.fromEntries(keys(FORMATS).map((k) => [k, FORMATS[k].n])), p.fmt, 'fmt')}</div>
    <div class="cvs"><canvas id="cv" tabindex="0" role="img" aria-label="Paylaşım görseli önizlemesi. Ok tuşlarıyla fotoğrafı kaydır."></canvas></div>
    <label class="zoom"><span>Yakınlaştır</span><input type="range" min="1" max="2.5" step="0.01" value="${p.zoom}" data-f="zoom" /><small>Kaydırmak için fotoğrafı sürükle</small></label>
    <div class="go"><button type="button" class="pri" data-do="png">Görseli indir</button><button type="button" data-do="video">9:16 video üret</button>${share ? '<button type="button" data-do="share">Telefondan paylaş</button>' : ''}${p.film ? '<a class="btn" href="/trailer/trailer.mp4" download="the-game-of-elazig-film.mp4">Filmi indir</a>' : ''}</div>`
  $('.form')!.innerHTML = `
    <fieldset><legend>Görsel</legend>
      ${opts(TEMPLATES, p.tpl, 'tpl')}
      <label>Başlık<textarea rows="2" data-f="title" maxlength="120">${esc(p.title)}</textarea></label>
      <div class="two"><label>Rozet<input data-f="tag" maxlength="24" value="${esc(p.tag)}" /></label></div>
      <label>${p.tpl === 'liste' ? 'Maddeler (her satır bir madde)' : 'Alt yazı'}<textarea rows="${p.tpl === 'liste' ? 5 : 2}" data-f="sub" maxlength="400">${esc(p.sub)}</textarea></label>
      <div class="lib"><button type="button" class="add" data-do="upload">Kendi fotoğrafın</button>${[...mine].reverse().concat(keys(LIB)).map((k) => `<button type="button" data-img="${esc(k)}" aria-pressed="${k === p.img}" title="${esc(LIB[k]?.[0] ?? 'Kendi fotoğrafın')}">${thumb(k, LIB[k]?.[0] ?? 'Kendi fotoğrafın')}</button>`).join('')}</div>
    </fieldset>
    <fieldset><legend>Metin</legend>
      <label>Açıklama<textarea rows="7" data-f="text">${esc(p.text)}</textarea></label>
      <label>Hashtagler<input data-f="tags" value="${esc(p.tags)}" /></label>
    </fieldset>
    <fieldset><legend>Paylaş</legend>
      <div class="two"><label>Gün<input type="date" data-f="date" value="${p.date}" /></label><label>Saat<input type="time" data-f="time" value="${p.time}" /></label></div>
      ${opts(STATUS, p.status, 'status')}
      <div class="plats"></div>
    </fieldset>
    <div class="end"><button type="button" data-do="copy">Çoğalt</button><button type="button" class="del" data-do="del">Sil</button></div>`
  plats()
  paint()
}
function plats() {
  const p = post()
  if (!p) return
  const t = caption(p, plat),
    n = size(t, plat),
    max = PLATS[plat].max,
    done = p.shared.includes(plat)
  $('.plats')!.innerHTML = `<div class="tabs" role="tablist">${keys(PLATS).map((k) => `<button type="button" role="tab" data-plat="${k}" aria-selected="${k === plat}">${PLATS[k].n}${p.shared.includes(k) ? ' ✓' : ''}</button>`).join('')}</div>
    <pre>${esc(t)}</pre>
    <p class="cnt${n > max ? ' bad' : ''}">${n > max ? `${n - max} karakter fazla. Açıklamayı kısalt.` : `${n} / ${max} karakter`}</p>
    <div class="go"><button type="button" class="pri" data-do="open">Metni kopyala ve aç</button><button type="button" data-do="text">Kopyala</button><button type="button" data-do="done" aria-pressed="${done}">${done ? 'Paylaşıldı ✓' : 'Paylaşıldı işaretle'}</button></div>`
}
function render() {
  document.body.dataset.view = view
  app.querySelectorAll<HTMLElement>('[data-view]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.view === view)))
  list()
  calendar()
  editor()
}
function select(id: string) {
  cur = id
  render()
  if (id) scrollTo(0, 0)
}

// ---------- actions ----------
const file = (p: Post) => `${(p.title || 'paylasim').toLocaleLowerCase('tr').replace(/[çğıöşü]/g, (c) => 'cgiosu'['çğıöşü'.indexOf(c)]).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}-${p.fmt}`
const blob = (type: string, q?: number) => new Promise<Blob>((ok, no) => $<HTMLCanvasElement>('#cv')!.toBlob((b) => (b ? ok(b) : no(new Error('blob'))), type, q))
function down(b: Blob, name: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(b)
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 20000)
}
async function clip(s: string) {
  try {
    await navigator.clipboard.writeText(s)
    return true
  } catch {
    const t = document.createElement('textarea')
    t.value = s
    document.body.append(t)
    t.select()
    const ok = document.execCommand('copy')
    t.remove()
    return ok
  }
}
function add(p: Post) {
  posts.push(p)
  save(true)
  view = 'liste'
  select(p.id)
}

const actions: Record<string, () => void | Promise<void>> = {
  new: () => add(make({ date: iso(new Date(Date.now() + 864e5)) })),
  close: () => select(''),
  png: async () => {
    down(await blob('image/png'), file(post()!) + '.png')
    toast('Görsel indirildi.')
  },
  video: () => studio(post()!, { pic, logo, mine, esc, thumb, down, toast, name: file(post()!) }),
  share: async () => {
    const p = post()!
    const f = new File([await blob('image/jpeg', 0.93)], file(p) + '.jpg', { type: 'image/jpeg' })
    const text = caption(p, plat)
    if (!navigator.canShare({ files: [f] })) return toast('Bu tarayıcı doğrudan paylaşamıyor. Görseli indirip metni kopyala.')
    // many apps drop the text next to a picture, so it is on the clipboard as well
    void clip(text)
    try {
      await navigator.share({ files: [f], text })
    } catch (e) {
      if ((e as Error).name !== 'AbortError') toast('Paylaşım açılamadı. Görseli indirip metni kopyala.')
    }
  },
  text: async () => toast((await clip(caption(post()!, plat))) ? 'Metin kopyalandı.' : 'Kopyalanamadı. Metni elle seçip kopyala.'),
  open: async () => {
    const t = caption(post()!, plat)
    const w = window.open(plat === 'x' ? `${PLATS.x.open}?text=${encodeURIComponent(t)}` : PLATS[plat].open, '_blank')
    if (w) w.opener = null
    toast((await clip(t)) ? `Metin kopyalandı. ${PLATS[plat].n} sayfasında yapıştır, görseli ekle.` : 'Kopyalanamadı. Metni elle seçip kopyala.')
  },
  done: () => {
    const p = post()!
    p.shared = p.shared.includes(plat) ? p.shared.filter((k) => k !== plat) : [...p.shared, plat]
    p.status = p.shared.length ? 'paylasildi' : 'hazir'
    save(true)
    render()
  },
  copy: () => add({ ...structuredClone(post()!), id: make().id, shared: [], status: 'taslak', date: '' }),
  del: () => {
    const p = post()!,
      i = posts.indexOf(p)
    posts.splice(i, 1)
    save(true)
    select('')
    toast('Paylaşım silindi.', () => {
      posts.splice(i, 0, p)
      save(true)
      select(p.id)
    })
  },
  upload: () => $('#up')!.click(),
  import: () => $('#imp')!.click(),
  export: async () => {
    const img: Record<string, string> = {}
    for (const id of new Set(posts.map((p) => p.img).filter((k) => !LIB[k]))) {
      const b = await getImg(id)
      if (b) img[id] = await new Promise<string>((ok) => {
        const r = new FileReader()
        r.onload = () => ok(r.result as string)
        r.readAsDataURL(b)
      })
    }
    down(new Blob([JSON.stringify({ app: 'elazig-panel', posts, img })], { type: 'application/json' }), `elazig-panel-yedek-${iso(new Date())}.json`)
    toast('Yedek indirildi.')
  },
}

async function restore(f: File) {
  try {
    const d = JSON.parse(await f.text()) as { app?: string; posts?: Partial<Post>[]; img?: Record<string, string> }
    if (d.app !== 'elazig-panel' || !Array.isArray(d.posts)) throw new Error('format')
    for (const [id, u] of Object.entries(d.img ?? {})) {
      if (!/^my-\w+$/.test(id) || !u.startsWith('data:image/')) continue
      await putImg(id, await (await fetch(u)).blob())
      pics.delete(id)
      if (!mine.includes(id)) mine.push(id)
    }
    const base = make()
    for (const raw of d.posts) {
      // only known fields of the expected type get in
      const p = make()
      for (const k of keys(base)) if (typeof raw[k] === typeof base[k] && Array.isArray(raw[k]) === Array.isArray(base[k])) Object.assign(p, { [k]: raw[k] })
      p.film = raw.film === true
      if (!/^\w+$/.test(p.id) || !FORMATS[p.fmt] || !TEMPLATES[p.tpl] || !STATUS[p.status] || !/^(\d{4}-\d\d-\d\d)?$/.test(p.date) || !/^\d\d:\d\d$/.test(p.time)) continue
      const i = posts.findIndex((x) => x.id === p.id)
      if (i < 0) posts.push(p)
      else posts[i] = p
    }
    save(true)
    render()
    toast('Yedek yüklendi.')
  } catch {
    toast('Bu dosya bir panel yedeği değil.')
  }
}

// ---------- events ----------
app.addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('button')
  if (!b) return
  const d = b.dataset,
    p = post()
  if (d.do) {
    b.closest('details')?.removeAttribute('open')
    void Promise.resolve(actions[d.do]()).catch(() => toast('Olmadı, bir kez daha dene.'))
  } else if (d.view) {
    view = d.view as typeof view
    if (view === 'takvim') cur = ''
    render()
  } else if (d.open) {
    view = 'liste'
    select(d.open)
  } else if (d.mon) {
    month = d.mon === '0' ? new Date() : new Date(month.getFullYear(), month.getMonth() + Number(d.mon), 1)
    calendar()
  } else if (d.day) add(make({ date: d.day }))
  else if (d.plat) {
    plat = d.plat as Plat
    plats()
  } else if (p && d.set) {
    Object.assign(p, { [d.set]: d.v })
    save()
    list()
    editor()
    $(`[data-set="${d.set}"][data-v="${d.v}"]`)?.focus()
  } else if (p && d.img) {
    Object.assign(p, { img: d.img, fx: LIB[d.img]?.[1] ?? 0.5, fy: 0.5, zoom: 1 })
    save()
    list()
    app.querySelectorAll<HTMLElement>('[data-img]').forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.img === p.img)))
    $<HTMLInputElement>('[data-f="zoom"]')!.value = '1'
    paint()
  }
})
app.addEventListener('input', (e) => {
  const el = e.target as HTMLInputElement,
    k = el.dataset.f,
    p = post()
  if (!k || !p) return
  if (k === 'time' && !el.value) return
  Object.assign(p, { [k]: k === 'zoom' ? Number(el.value) : el.value })
  save()
  if (k !== 'zoom') plats()
  if (k === 'title' || k === 'date' || k === 'time') list()
  paint()
})
app.addEventListener('change', (e) => {
  const el = e.target as HTMLInputElement,
    f = el.files?.[0]
  if (!f) return
  el.value = ''
  if (el.id === 'imp') void restore(f)
  if (el.id === 'up')
    addPic(f)
      .then((img) => {
        const p = post()
        if (!p) return
        Object.assign(p, { img, fx: 0.5, fy: 0.5, zoom: 1 })
        save(true)
        render()
      })
      .catch(() => toast('Bu fotoğraf açılamadı. JPG veya PNG dene.'))
})
/** moves the picture by a part of the canvas, staying inside its edges */
function pan(dx: number, dy: number) {
  const p = post(),
    cv = $<HTMLCanvasElement>('#cv')
  if (!p || !cv) return
  const im = pic(p.img)
  if (!im.naturalWidth) return
  const k = Math.max(cv.width / im.naturalWidth, cv.height / im.naturalHeight) * p.zoom
  const hw = cv.width / 2 / (im.naturalWidth * k),
    hh = cv.height / 2 / (im.naturalHeight * k)
  p.fx = Math.min(1 - hw, Math.max(hw, p.fx - dx * hw * 2))
  p.fy = Math.min(1 - hh, Math.max(hh, p.fy - dy * hh * 2))
  save()
  paint()
}
let drag: [number, number] | null = null
app.addEventListener('pointerdown', (e) => {
  if ((e.target as HTMLElement).id !== 'cv') return
  drag = [e.clientX, e.clientY]
  ;(e.target as HTMLElement).setPointerCapture(e.pointerId)
})
app.addEventListener('pointermove', (e) => {
  if (!drag) return
  const r = $('#cv')!.getBoundingClientRect()
  pan((e.clientX - drag[0]) / r.width, (e.clientY - drag[1]) / r.height)
  drag = [e.clientX, e.clientY]
})
for (const t of ['pointerup', 'pointercancel'] as const) app.addEventListener(t, () => (drag = null))
app.addEventListener('keydown', (e) => {
  const v = { ArrowLeft: [0.02, 0], ArrowRight: [-0.02, 0], ArrowUp: [0, 0.02], ArrowDown: [0, -0.02] }[e.key]
  if (v && (e.target as HTMLElement).id === 'cv') {
    e.preventDefault()
    pan(v[0], v[1])
  }
})
addEventListener('pagehide', () => save(true))

async function start() {
  shell()
  logo.onload = paint
  logo.src = '/icons/icon-192.png'
  try {
    mine = (await imgIds()).map(String)
    const old = await loadPosts()
    posts = old ?? seedPosts()
    if (!old) save(true)
  } catch {
    posts = seedPosts()
    toast('Bu tarayıcı kayıt tutamıyor. Değişiklikler sayfayı kapatınca silinir.')
  }
  if (matchMedia('(min-width: 900px)').matches) cur = [...posts].sort(order).find((p) => p.status !== 'paylasildi')?.id ?? ''
  render()
}
void start()
