import { fold } from './brain'

/**
 * What the people of the city learn while they talk: what the player meant by a sentence that was misunderstood, answers the
 * player taught them, and what they read in Wikipedia. It stays on the player's own machine.
 */
interface Book {
  /** a sentence that was misunderstood → how it was put when it was understood */
  alias: Record<string, string>
  /** a question → the answer the player gave */
  taught: Record<string, string>
  /** a question → what the encyclopedia said */
  read: Record<string, Found>
  /** a sentence → topics it is not about */
  not: Record<string, string[]>
}
export interface Found {
  title: string
  text: string
  url: string
  /** where it was found, when that is not Wikipedia */
  site?: string
}
const STORE = 'elazig:ogrendi'
const LIMIT = 150

const stems = (k: string) => k.split(' ').map((w) => w.slice(0, 5))
/** the key that says the same thing: letter for letter, or nearly all of the words */
export function nearest(keys: string[], k: string): string | null {
  if (keys.includes(k)) return k
  const a = new Set(stems(k))
  if (a.size < 3) return null
  let best: string | null = null,
    bs = 0.79
  for (const q of keys) {
    const b = new Set(stems(q))
    let n = 0
    for (const w of a) if (b.has(w)) n++
    const s = n / (a.size + b.size - n)
    if (s > bs) {
      bs = s
      best = q
    }
  }
  return best
}

export class Learned {
  book: Book = { alias: {}, taught: {}, read: {}, not: {} }
  constructor() {
    try {
      const s = JSON.parse(localStorage.getItem(STORE) || '{}')
      for (const k of ['alias', 'taught', 'read', 'not'] as const) if (s[k] && typeof s[k] === 'object') Object.assign(this.book[k], s[k])
    } catch {
      /* starts from nothing */
    }
  }
  private save() {
    for (const k of ['alias', 'taught', 'read', 'not'] as const) {
      const all = Object.keys(this.book[k])
      for (const old of all.slice(0, Math.max(0, all.length - LIMIT))) delete this.book[k][old]
    }
    try {
      localStorage.setItem(STORE, JSON.stringify(this.book))
    } catch {
      /* ignore */
    }
  }
  private get<T>(m: Record<string, T>, raw: string): T | null {
    const k = nearest(Object.keys(m), fold(raw))
    return k === null ? null : m[k]
  }
  private put<T>(m: Record<string, T>, raw: string, v: T) {
    const k = fold(raw)
    if (!k || k === '__proto__') return
    delete m[k]
    m[k] = v
    this.save()
  }
  meaning = (raw: string) => this.get(this.book.alias, raw)
  answer = (raw: string) => this.get(this.book.taught, raw)
  known = (raw: string) => this.get(this.book.read, raw)
  wrong = (raw: string) => this.book.not[fold(raw)] ?? []
  means(raw: string, better: string) {
    if (fold(raw) !== fold(better)) this.put(this.book.alias, raw, better)
  }
  teach(raw: string, answer: string) {
    this.put(this.book.taught, raw, answer)
  }
  reads(raw: string, f: Found) {
    this.put(this.book.read, raw, f)
  }
  /** what came out of this sentence was not what was meant */
  forget(raw: string, topic: string) {
    const k = fold(raw)
    for (const m of [this.book.alias, this.book.taught, this.book.read]) {
      const n = nearest(Object.keys(m), k)
      if (n !== null) delete m[n]
    }
    if (topic) this.put(this.book.not, raw, [...new Set([...this.wrong(raw), topic])].slice(-4))
    else this.save()
  }
}

// ---------- the encyclopedia ----------
const API = 'https://tr.wikipedia.org/w/api.php?format=json&origin=*&action=query&redirects=1&'
interface Page {
  title: string
  extract?: string
  index?: number
  pageprops?: { wikibase_item?: string }
}
/** first and second person, family, the game itself: no matter for an encyclopedia, and nobody else's business */
const OWN = /(^| )(ben|sen|biz|siz|benim|senin|bizim|sizin|bana|sana|bize|size|beni|seni|bizi|sizi|bende|sende|annem|babam|kardesim|abim|ablam|dedem|babaannem|babaanne|dede|torun|arkadasim|sevgilim|esim|adim|ismim|numaram|sifrem|adresim|evim|okulum|hocam|mac|maci|macimiz|gorev\w*|harclik|bugun|yarin|dun|simdi|bu aksam)( |$)/
/** "my …", "our …": people and things of the player's own life */
const MINE = /(^| )(anne|baba|og[lu]|kiz|es|dede|nine|arkadas|sevgili|kardes|abi|abla|amca|dayi|hala|teyze|yenge|enist|hoca|komsu|patron|doktor|ev|okul|is|adres|telefon|numara|ism|isim|ad|soyad|ogretmen|kuzen|yegen|nisanli|koca|kari|cocu|koy|mahalle|sinif|sokag|apartman|hastal|maas|hesab|sifre)\w{0,6}?(m|m[iu]z)([iuea]|[iu]n|[nd][iuea]n?|yle|la|le)?( |$)/
const VERB = /(s[iu]n|s[iu]n[iu]z|yorum|yoruz|[aeiu]r[iu]m|[dt][iu]m|[dt][iu]k|ay[iu]m|ey[iu]m|al[iu]m|el[iu]m|cag[iu]m|ceg[iu]m|yim|mam|mem|marsin|mezsin)$/
const NAMES = new Set('volkan ahmet mehmet mustafa ali hasan huseyin emre burak yusuf can murat serkan ibrahim omer firat kerem eren efe mert kaan arda berk baris cem deniz enes furkan gokhan hakan halil ismail kemal onur osman ozan salih selim sinan tolga ugur umut yasin zafer ayse fatma zeynep elif esra merve selin busra hatice emine gulsen derya hazar sevda tuba suna asli aylin begum beren betul burcu ceren damla defne dilek ebru ece eda ela gamze gizem hande irem kubra melis nur ozge pinar seda sema sevgi sibel sude tugba yagmur yasemin'.split(' '))
/** is this a question about the world? "sure" when it cannot be anything else */
export function wonders(raw: string): 'sure' | 'maybe' | null {
  const t = fold(raw)
  const w = t.split(' ')
  if (w.length < 2 || w.length > 14 || OWN.test(t) || MINE.test(t.replace(/(^| )(islam|evrim|adam|esma|kizamik|islem|eslem|evlem)\w*/g, ' ')) || VERB.test(w[w.length - 1])) return null
  // no numbers that could be a phone, no addresses
  if (/\d{5,}|@|www|http/.test(raw)) return null
  const what = fold(subject(raw))
  // a first name alone is somebody the player knows, not a volcano
  if (NAMES.has(what) && !/nedir$/.test(t)) return null
  if (!what.split(' ').some((x) => x && !DETAIL.test(x))) return null
  if (w.length < 6 && /(^| )(kim|nedir)$/.test(t)) return 'sure'
  if (/(nedir|kimdir|neydi|kimdi|ne demek(tir)?|hakkinda bilgi( ver)?|kac (metre|kilometre|derece\w*|yil\w*|yasinda oldu))$/.test(t)) return 'sure'
  if (/(^| )(kim|kimler|ne zaman|nerede|nereden|nereye|hangi|kac|kacinci|ne kadar|kac yasinda|kac yilinda|kac derecede)( |$)/.test(t) && /(^| )(dogdu|oldu|yapti|yapmis|icat|buldu|kesfet\w*|kuruldu|kurdu|fethe\w*|yazdi|yazmis|besteledi|yasar|yasadi|dogar|dokulur|kaynar|donar|erir|uzak\w*|nufus\w*|yuksek\w*|uzunlu\w*|agirli\w*|savas\w*|bulunur|cikar|basladi|bitti|ilan|kazandi|yikildi|acildi)( |$)/.test(t)) return 'sure'
  if (/^(turkiye|dunya|avrupa|asya)\w* (nin |nın )?en /.test(t) || /nufusu (ne|kac)/.test(t)) return 'sure'
  return /(^| )(ne|kim|kimin|nerede|nerde|neresi|nereden|kac|hangi|hangisi|neden|niye|nasil|ne zaman|ne kadar)( |$)/.test(t) ? 'maybe' : null
}
/** what is asked about the thing: looked for in the article, not in the titles */
const DETAIL = /^(dogdu|dogum|oldu|olum|yapti|yapmis|yapildi|icat|etti|edildi|buldu|kesfetti|kuruldu|kurdu|yazdi|yasar|yasadi|yasinda|dogar|dokulur|kaynar|donar|erir|uzak|uzakta|uzakligi|nufus\w*|yuksek\w*|uzunlu\w*|agirli\w*|metre|kilometre|km|derece\w*|yil|yilda|yilinda|bulunur|cikar|basladi|bitti|kazandi|acildi|yikildi|tane|kisi|insan)$/
const ASKING = new Set('nedir ne neydi kimdir kim kimdi kimin demek demektir hakkinda bilgi ver bana soyle anlat anlatir misin mi mu acaba peki sence internetten internette bak bakar arastir ara google vikipediden vikipedi nerede nereden nereye kacinci nerededir neresi nerdedir nasil neden niye kac kactir hangi hangisi ne kadar zaman bir biliyor musun misiniz var midir olur eder edilir lutfen dede babaanne'.split(' '))
export function subject(raw: string): string {
  return raw
    .replace(/[?!.,;:“”"()]/g, ' ')
    .split(/\s+/)
    .filter((w) => w && !ASKING.has(fold(w)))
    // "türkiyenin" → "türkiye"
    .map((w) => w.replace(/^(\p{L}{4,}[aeıioöuüAEI])['’]?n[ıiuü]n$/u, '$1'))
    .join(' ')
    .trim()
}
/** the service is asked gently: a pause between two calls, and silence for as long as it wants */
let quiet = 0,
  lastCall = 0
async function ask<T>(url: string, ms = 4500): Promise<T | null> {
  if (Date.now() < quiet) return null
  const gap = lastCall + 700 - Date.now()
  lastCall = Math.max(Date.now(), lastCall + 700)
  if (gap > 0) await new Promise((r) => setTimeout(r, gap))
  const c = new AbortController()
  const t = setTimeout(() => c.abort(), ms)
  try {
    const r = await fetch(url, { signal: c.signal, credentials: 'omit', referrerPolicy: 'no-referrer' })
    if (!r.ok) {
      // the header is a number of seconds or a date
      const s = Number(r.headers.get('Retry-After'))
      quiet = Date.now() + (s > 0 ? Math.min(s, 3600) : 300) * 1000
      return null
    }
    return (await r.json()) as T
  } catch {
    return null
  } finally {
    clearTimeout(t)
  }
}
async function get(q: string): Promise<Page[]> {
  const j = await ask<{ query?: { pages?: Record<string, Page> } }>(API + q)
  return Object.values(j?.query?.pages ?? {}).sort((a, b) => (a.index ?? 0) - (b.index ?? 0))
}

// ---------- plain facts: numbers, dates and names come from the database, not out of a sentence ----------
const DATA = 'https://www.wikidata.org/w/api.php?format=json&origin=*&'
interface Claim {
  rank: string
  mainsnak: { datavalue?: { value: { amount?: string; unit?: string; time?: string; precision?: number; id?: string } } }
  qualifiers?: { P585?: { datavalue?: { value: { time: string } } }[] }
}
const FACTS: [RegExp, string, (v: string) => string][] = [
  [/nufus|kac kisi yas/, 'P1082', (v) => `Nüfusu ${v}.`],
  [/kac metre|yuksekli|rakim/, 'P2044|P2048', (v) => `Yüksekliği ${v}.`],
  [/kac kilometre|uzunlug/, 'P2043', (v) => `Uzunluğu ${v}.`],
  [/yuzolcum|kac kilometrekare/, 'P2046', (v) => `Yüzölçümü ${v}.`],
  [/(ne zaman|kac yilinda) (kuruldu|acildi|yapildi)|kurulus tarihi/, 'P571', (v) => `Kuruluşu: ${v}.`],
  [/kim (icat|buldu|kesfet)|icat eden|mucidi/, 'P61', (v) => `${v} icat etmiş.`],
  [/kim yaz(di|mis)|yazari/, 'P50', (v) => `Yazarı ${v}.`],
  [/kim kur(du|mus)|kurucusu/, 'P112', (v) => `Kuran: ${v}.`],
  [/baskenti/, 'P36', (v) => `Başkenti ${v}.`],
]
const UNIT: Record<string, string> = { Q11573: 'metre', Q828224: 'kilometre', Q712226: 'kilometrekare', Q174728: 'santimetre', '1': '' }
const AY = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık']
/** undefined: not a question of this kind; null: it is, but there is no value */
async function fact(q: string, item: string | undefined): Promise<string | null | undefined> {
  const f = FACTS.find(([re]) => re.test(q))
  if (!f) return undefined
  if (!item) return null
  for (const p of f[1].split('|')) {
    const j = await ask<{ claims?: Record<string, Claim[]> }>(`${DATA}action=wbgetclaims&entity=${item}&property=${p}`)
    const all = (j?.claims?.[p] ?? []).filter((c) => c.rank !== 'deprecated' && c.mainsnak.datavalue)
    if (!all.length) continue
    const top = all.filter((c) => c.rank === 'preferred')
    const when = (c: Claim) => c.qualifiers?.P585?.[0]?.datavalue?.value.time ?? ''
    const l = (top.length ? top : all).sort((a, b) => (when(a) < when(b) ? 1 : -1))
    const v = l[0].mainsnak.datavalue!.value
    if (v.amount) {
      const u = UNIT[(v.unit ?? '1').split('/').pop()!]
      if (u === undefined) continue
      const y = /^\+(\d{4})/.exec(when(l[0]))?.[1]
      return f[2](`${Number(v.amount).toLocaleString('tr-TR', { maximumFractionDigits: 1 })} ${u}`.trim()) + (y && p === 'P1082' ? ` Bu, ${y} yılının sayısı.` : '')
    }
    if (v.time) {
      const m = /^([+-])0*(\d+)-(\d\d)-(\d\d)/.exec(v.time)
      if (!m || (v.precision ?? 0) < 9) continue
      return f[2]((v.precision === 11 ? `${+m[4]} ${AY[+m[3] - 1]} ` : v.precision === 10 ? `${AY[+m[3] - 1]} ` : '') + m[2] + (m[1] === '-' ? ' (milattan önce)' : ''))
    }
    const ids = l.slice(0, 3).map((c) => c.mainsnak.datavalue!.value.id).filter(Boolean)
    const n = await ask<{ entities?: Record<string, { labels?: Record<string, { value: string }> }> }>(`${DATA}action=wbgetentities&ids=${ids.join('|')}&props=labels&languages=tr|en`)
    const names = ids.map((i) => n?.entities?.[i!]?.labels).map((x) => x?.tr?.value ?? x?.en?.value).filter(Boolean)
    if (names.length) return f[2](names.join(', '))
  }
  return null
}
const tidy = (s: string) =>
  s
    .replace(/\([^()]*\)/g, (b) => (/\d\s?(m|km|metre)\)$/.test(b) ? b.slice(1, -1) : ' '))
    .replace(/\([^()]*\)/g, ' ')
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\s+([,.;:])/g, '$1')
    .replace(/\s+/g, ' ')
    .trim()
/** sentences; a dot after a number, a single letter or a short form does not end one */
export function sentences(s: string): string[] {
  const out: string[] = []
  for (const line of s.split(/\n+/)) {
    if (/^\s*=+ (Kaynakça|Dış bağlantılar|Ayrıca bakınız|Notlar|Dipnotlar)/.test(line)) break
    if (/^\s*=/.test(line) || /arşivlendi|[Ee]rişim tarihi|ISBN/.test(line)) continue
    let from = 0
    const l = tidy(line)
    for (const m of l.matchAll(/[.!?](?=\s+[“"A-ZÇĞİÖŞÜ0-9])/g)) {
      const head = l.slice(from, m.index)
      if (/(^|[\s“"])(\d{1,3}|\p{L}|[IVX]+|[Dd]r|[Pp]rof|[Dd]oç|[Aa]v|vb|vs|yy|[Mm]\.?[ÖöSs]|[Ss]t|[Hh]z|bkz|yakl)$/u.test(head)) continue
      out.push(l.slice(from, m.index + 1).trim())
      from = m.index + 1
    }
    if (from < l.length) out.push(l.slice(from).trim())
  }
  return out.filter((x) => x.length > 12)
}
const MONTH = /\b(1\d{3}|20\d{2}|M\.?Ö\.?|yüzyıl)\b|(Ocak|Şubat|Mart|Nisan|Mayıs|Haziran|Temmuz|Ağustos|Eylül|Ekim|Kasım|Aralık)/
/** which sentence of the article answers the question? */
export function bestSentence(question: string, title: string, text: string): string | null {
  const q = fold(question)
  const t = fold(title).split(' ')
  const want = fold(subject(question))
    .split(' ')
    .filter((w) => w.length > 2 && !t.some((x) => x.slice(0, 4) === w.slice(0, 4)))
    .map((w) => w.slice(0, 5))
  // the very thing that is asked must be in the sentence: "doğar", "icat", "nüfus"
  const point = fold(subject(question)).split(' ').filter((w) => DETAIL.test(w) && !/^(etti|edildi|metre|kilometre|km|yil|yilda|yilinda|yasinda|uzak\w*|kisi|insan|tane|yukse\w*)$/.test(w)).map((w) => ({ dogar: 'dog', oldu: 'ol', kuruldu: 'kur', kurdu: 'kur', yapti: 'yap', yapildi: 'yap', yazdi: 'yaz', buldu: 'bul', acildi: 'aci' })[w] ?? w.slice(0, 5))
  const when = /ne zaman|hangi (yil|tarih)|kac yilinda|kacinci/.test(q)
  const num = /(^| )kac|ne kadar|nufus|uzunlu|yuksekli/.test(q)
  const who = /(^| )kim(in|ler)?( |$)/.test(q)
  const where = /nere/.test(q)
  if (!want.length && !when && !num) return null
  let best: string | null = null,
    bs = 1.4
  sentences(text).slice(0, 160).forEach((s, i) => {
    if (s.length > 420) return
    const f = ' ' + fold(s)
    let n = 0
    for (const w of want) if (f.includes(' ' + w)) n += 1.5
    if ((want.length && !n) || !point.every((w) => f.includes(' ' + w))) return
    if (when) n += MONTH.test(s) ? 1.2 : -1.5
    if (/(^| )(kilo)?metre/.test(q) && !/\d[\d.,]*\s?(metre|km|kilometre|m)(?![a-zçğıöşü])/i.test(s)) return
    if (num) n += /\d/.test(s) ? 1.2 : -1.5
    if (who && /\s\p{Lu}\p{Ll}+/u.test(s.slice(4))) n += 0.4
    if (where && /[’'](?:[dt][ae]|n[dı])/.test(s)) n += 0.4
    if (t.some((x) => x.length > 2 && f.includes(' ' + x.slice(0, 5)))) n += 0.6
    n += Math.max(0, 1.4 - i * 0.12) - s.length / 900
    if (n > bs) {
      bs = n
      best = s
    }
  })
  return best
}
const MONTHS = ['ocak', 'subat', 'mart', 'nisan', 'mayis', 'haziran', 'temmuz', 'agustos', 'eylul', 'ekim', 'kasim', 'aralik']
/** born, died, and how old: out of the dates behind the name */
export function lifetime(intro: string, q: string): string | null {
  const born = /ne zaman dogdu|dogum (tarihi|yili)|kac yilinda dogdu/.test(q),
    died = /ne zaman oldu|olum (tarihi|yili)|kac yilinda oldu/.test(q),
    age = /kac yasinda/.test(q)
  if (!born && !died && !age) return null
  const bracket = /\(([^()]*\d{4}[^()]*)\)/.exec(intro.slice(0, 500))?.[1]
  if (!bracket) return null
  const d = [...bracket.matchAll(/(\d{1,2}) (\p{L}+) (\d{4})/gu)].map((m) => ({ s: m[0], y: +m[3], o: MONTHS.indexOf(fold(m[2])) * 31 + +m[1] }))
  if (!d.length) return null
  if (born) return `${d[0].s} tarihinde doğmuş.`
  if (died) return d[1] ? `${d[1].s} tarihinde ölmüş.` : null
  const now = new Date()
  const e = d[1] ?? { y: now.getFullYear(), o: now.getMonth() * 31 + now.getDate(), s: '' }
  const n = e.y - d[0].y - (e.o < d[0].o ? 1 : 0)
  return n < 0 || n > 125 ? null : d[1] ? `${n} yaşında ölmüş (${d[0].s} – ${d[1].s}).` : `${n} yaşında, ${d[0].s} doğumlu.`
}
const cut = (s: string, n: number) => (s.length <= n ? s : s.slice(0, s.lastIndexOf(' ', n)).replace(/[,;:]$/, '') + '…')

/** children play this as well */
const ADULT = /porn|erotik|xhamster|seks|cinsel|fahise|genelev|uyusturucu|eroin|kokain|bomba yap|iskence|tecavuz/
/** looks a question up; null when nothing fits or there is no connection */
export async function lookUp(question: string): Promise<Found | null> {
  const all = subject(question)
  const what = all.split(' ').filter((w) => !DETAIL.test(fold(w))).join(' ') || all
  if (what.length < 2 || ADULT.test(fold(question))) return null
  const q = fold(question)
  const plain = /nedir|kimdir|neydi|kimdi|(^| )kim$|ne demek|hakkinda|(^| )anlat/.test(q)
  // one word alone means the best known thing of that name
  const known = plain || !what.includes(' ')
  // titles only (other names of the article count too), or else a famous page that merely mentions the word wins
  const s = encodeURIComponent(known ? what.split(' ').map((w) => 'intitle:' + w.replace(/[^\p{L}\d]/gu, '')).join(' ') : what)
  const pages = (await get(`generator=search&gsrlimit=10${known ? '&gsrqiprofile=popular_inclinks_pv' : ''}&gsrsearch=${s}&prop=extracts|pageprops&ppprop=wikibase_item&exintro=1&explaintext=1&exlimit=10`)).filter((p) => p.extract && !ADULT.test(fold(p.title + ' ' + p.extract.slice(0, 300))) && !/anlam ayrımı/.test(p.title) && !/şu anlamlara gelebilir/.test(p.extract.slice(0, 160)))
  if (!pages.length) return null
  const words = fold(what).split(' ').filter((w) => w.length > 1)
  // the article whose name is in the question comes first
  const rate = (p: Page) => {
    const t = fold(p.title.replace(/\s*\(.*\)/, '')).split(' ')
    let hit = 0
    for (const w of t) if (words.some((x) => x.slice(0, 5) === w.slice(0, 5))) hit++
    const named = plain && hit < words.length && words.every((x) => fold(p.extract!.slice(0, 200)).includes(x.slice(0, 5)))
    // "nedir" is not about somebody of that name
    const person = /nedir|ne demek/.test(q) && /\((d\.|doğ|\d{1,2} \p{L}+ \d{4})/u.test(p.extract!.slice(0, 160))
    return (named ? 0.7 : 0) - (person ? 1.2 : 0) + (hit / t.length) * (known ? 0.5 : 1) + Math.min(1, hit / words.length) - (p.index ?? 0) * (known ? 0.12 : 0.08) - (p.title.includes('(') ? 0.4 : 0)
  }
  pages.sort((a, b) => rate(b) - rate(a))
  const p = pages[0]
  if (rate(p) < 0.3) return null
  const url = 'https://tr.wikipedia.org/wiki/' + encodeURIComponent(p.title.replace(/ /g, '_'))
  // "who is …" wants a person
  if (/(^| )kim(dir|di)?$/.test(q) && !/\d{4}|doğumlu|kişi|adıdır|grub|karakter/.test(p.extract!.slice(0, 260))) return null
  const life = lifetime(p.extract!, q)
  if (life) return { title: p.title, text: life, url }
  const data = await fact(q, p.pageprops?.wikibase_item)
  if (data) return { title: p.title, text: data, url: 'https://www.wikidata.org/wiki/' + p.pageprops!.wikibase_item, site: 'Vikiveri' }
  // a number out of some sentence would be a guess
  if (data === null && /nufus|metre|yuksekli|uzunlug|yuzolcum/.test(q)) return null
  if (!plain) {
    const full = await get(`titles=${encodeURIComponent(p.title)}&prop=extracts&explaintext=1`)
    const a = bestSentence(question, p.title, full[0]?.extract ?? p.extract!)
    if (a) return { title: p.title, text: cut(a, 300), url }
    // better no answer than one to another question
    if (/(^| )(kac|kim|kimin|kimler|hangi|neden|niye|nasil)|ne kadar|ne zaman|nereden/.test(q)) return null
  }
  const l = sentences(p.extract!)
  if (!l.length) return null
  let text = l[0]
  if (l[1] && text.length + l[1].length < 280) text += ' ' + l[1]
  return { title: p.title, text: cut(text, 320), url }
}
/** things the two read about on their own when nobody visits; nothing of the player is in it */
export const STUDY = ['Harput', 'Hazar Gölü', 'Çayda çıra', 'Keban Barajı', 'Fırat Nehri', 'Elazığ', 'Palu', 'Karakoçan', 'Balak Gazi', 'Türk kahvesi', 'Çay', 'Tofaş', 'Anadolu', 'Kürsübaşı', 'Leylek', 'Ay', 'Nasreddin Hoca', 'Âşık Veysel', 'Neşet Ertaş', 'Kapadokya']
