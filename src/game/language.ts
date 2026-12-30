/** Small tools for Turkish as it is typed in a chat: turning "I" into "you", sums, dates, capitals, facts about the speaker. */

const lower = (s: string) => s.toLocaleLowerCase('tr')
const clean = (s: string) => lower(s).replace(/[.,!?;:“”"()]/g, ' ').replace(/\s+/g, ' ').trim()

const SWAP: Record<string, string> = { ben: '', benim: 'senin', bana: 'sana', beni: 'seni', bende: 'sende', benden: 'senden', benimle: 'seninle', biz: 'siz', bizim: 'sizin', bize: 'size', bizi: 'sizi', kendim: 'kendin', kendimi: 'kendini', kendime: 'kendine' }
/** words that may stand with "my" in front of the verb */
const MINE = /^(anne|baba|abla|abi|dede|babaanne|anneanne|hala|teyze|amca|dayı|araba|oda|hoca|para|aile)m(.*)$/
const MINE2 = /^(kardeş|arkadaş|sevgil|eş|ev|iş|okul|ked|köpeğ|çocuğ|oğl|kız|patron|sınav|ders|telefon|takım|kuzen|nişanl|başı|canı|karnı|yaş|doğum gün|hayat|bilgisayar)([ıiuü]?)m(.*)$/
/** end in "-dim" without being a verb */
const NOT_VERB = new Set(['kedim', 'adım', 'yardım', 'derdim', 'tadım', 'kendim', 'kadim', 'şeyim', 'hanım', 'resim', 'isim', 'iklim', 'eğitim', 'bölüm', 'ölüm', 'hamam', 'akşam', 'selam', 'tamam', 'annem', 'babam', 'rahmetlim'])

export type Tense = 'now' | 'past' | 'next' | 'must' | 'often' | 'never'
/** "yarın İstanbul’a gidiyorum" → "yarın istanbul’a gidiyorsun" */
export function mirror(raw: string): { text: string; tense: Tense } | null {
  if (raw.includes('?')) return null
  const w = clean(raw).split(' ').filter(Boolean)
  if (w.length < 2 || w.length > 12) return null
  const v = w[w.length - 1]
  if (NOT_VERB.has(v) || w.some((x) => /^(ne|neyi|nereye|nerede|nasıl|neden|niye|kim|kime|kaç|hangi|m[ıiuü])$/.test(x))) return null
  const RULES: [RegExp, string, Tense][] = [
    [/([ıiuü])yorum$/, '$1yorsun', 'now'],
    [/([ıiuü])yordum$/, '$1yordun', 'past'],
    [/acağım$/, 'acaksın', 'next'],
    [/eceğim$/, 'eceksin', 'next'],
    [/malıyım$/, 'malısın', 'must'],
    [/meliyim$/, 'melisin', 'must'],
    [/m([ıiuü])ş[ıiuü]m$/, 'm$1şs$1n', 'past'],
    [/([dt])([ıiuü])m$/, '$1$2n', 'past'],
    [/mam$/, 'mazsın', 'never'],
    [/mem$/, 'mezsin', 'never'],
    [/([aeıiuü])r([ıiuü])m$/, '$1rs$2n', 'often'],
  ]
  for (const [re, to, tense] of RULES) {
    if (!re.test(v)) continue
    // names keep their capital
    const caps = new Map(raw.trim().split(/\s+/).slice(1).filter((x) => /^\p{Lu}/u.test(x)).map((x) => [clean(x), x.replace(/[.,!;:]+$/, '')]))
    const out = w.slice(0, -1).map((x) => caps.get(x) ?? SWAP[x] ?? x.replace(MINE, '$1n$2').replace(MINE2, '$1$2n$3'))
    return { text: [...out, v.replace(re, to)].filter(Boolean).join(' '), tense }
  }
  return null
}

const OPS: Record<string, (a: number, b: number) => number> = { '+': (a, b) => a + b, '-': (a, b) => a - b, '*': (a, b) => a * b, '/': (a, b) => a / b }
export function sum(raw: string): string | null {
  const s = lower(raw).replace(/artı/g, '+').replace(/eksi/g, '-').replace(/çarpı|kere/g, '*').replace(/bölü/g, '/').replace(/(\d)\s*x\s*(\d)/g, '$1*$2').replace(',', '.')
  const m = /(-?\d+(?:\.\d+)?)\s*([+\-*/])\s*(\d+(?:\.\d+)?)/.exec(s)
  if (!m) return null
  const r = OPS[m[2]](Number(m[1]), Number(m[3]))
  return Number.isFinite(r) ? (Math.round(r * 100) / 100).toLocaleString('tr-TR') : 'sıfıra bölünmez ki'
}
const CAPITAL: Record<string, string> = { turkiye: 'Ankara', almanya: 'Berlin', fransa: 'Paris', italya: 'Roma', ispanya: 'Madrid', ingiltere: 'Londra', yunanistan: 'Atina', bulgaristan: 'Sofya', azerbaycan: 'Bakü', gurcistan: 'Tiflis', iran: 'Tahran', irak: 'Bağdat', suriye: 'Şam', misir: 'Kahire', japonya: 'Tokyo', cin: 'Pekin', rusya: 'Moskova', ukrayna: 'Kiev', amerika: 'Washington', abd: 'Washington', kanada: 'Ottawa', brezilya: 'Brasília', arjantin: 'Buenos Aires', hollanda: 'Amsterdam', belcika: 'Brüksel', isvicre: 'Bern', avusturya: 'Viyana', portekiz: 'Lizbon', isvec: 'Stockholm', norvec: 'Oslo', polonya: 'Varşova', romanya: 'Bükreş', hindistan: 'Yeni Delhi', avustralya: 'Canberra', 'guney kore': 'Seul', katar: 'Doha', kibris: 'Lefkoşa' }
const KNOW: [RegExp, string][] = [
  [/plaka/, 'Elazığ’ın plakası 23. Nerede 23 görsem korna çalarım.'],
  [/^((bu )?sehrin |elazigin |buranin |elazig )?nufus/, 'Altı yüz bine yakınız, ama herkes birbirini tanır gibi.'],
  [/^((bu )?sehrin |elazigin |buranin |elazig )?(rakim|yuksekli)/, 'Şehir bin metreden biraz yüksektedir, Harput daha da yukarıda.'],
  [/ilce/, 'On bir ilçemiz var: Merkez, Ağın, Alacakaya, Arıcak, Baskil, Karakoçan, Keban, Kovancılar, Maden, Palu ve Sivrice.'],
  [/dunyanin en yuksek|everest/, 'Everest derler ama bence Harput’tan güzel değildir.'],
  [/ataturk.*kac yasinda|kac yasinda.*ataturk/, '57 yaşında, 10 Kasım 1938’de aramızdan ayrıldı. O gün dokuzu beş geçe herkes durur.'],
  [/ataturk kim(di|dir)?$|ataturk ne zaman (dogdu|oldu)/, '1881’de Selanik’te doğdu, 1938’de aramızdan ayrıldı. Cumhuriyeti kuran adam; yerini kimse dolduramaz.'],
  [/cumhuriyet ne zaman|cumhuriyet kac/, '29 Ekim 1923. O günü her sene bayraklarla kutlarız.'],
  [/(kac|ne kadar) (gun|gunde).*yil|yilda kac gun/, '365 gün, dört senede bir 366.'],
  [/gunes.*(neden|niye)|gok.*mavi/, 'Işık havada dağılırken en çok mavisi saçılırmış. Bizim oğlan okulda öğrenmişti.'],
  [/su(yun)? (kac derecede|kaynama).*(kayna|nokta)|su kacta kaynar/, 'Deniz kıyısında 100 derecede. Elazığ yüksekte olduğundan burada biraz daha erken kaynar, 96–97 derecede.'],
  [/su kac derecede don/, 'Sıfır derecede donar.'],
  [/firat.*(nereden|nerde|nerede) (dogar|dogu|cikar)/, 'Karasu ile Murat, Keban’da birleşir, Fırat olur. Yani bizim buralarda!'],
  [/dunya (yuvarlak|duz)/, 'Yuvarlak tabii! Düz olsa Hazar’ın suyu dökülürdü.'],
]
export function knows(t: string): string | null {
  if (t.includes('baskent')) for (const k of Object.keys(CAPITAL)) if (t.includes(k)) return `${CAPITAL[k]}. Coğrafyam iyiydi benim.`
  return KNOW.find(([re]) => re.test(t))?.[1] ?? null
}
export function today(t: string): string | null {
  const d = new Date()
  if (/gunlerden|hangi gun/.test(t)) return `Bugün ${d.toLocaleDateString('tr-TR', { weekday: 'long' })}.`
  if (/ayin kac|tarih ne|bugun ayin|hangi yil|hangi ay/.test(t)) return `Bugün ${d.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' })}.`
  return null
}

const ENDS_SO = new Set('kedi mantı turşu su tatlı halı sarı mavi rakı sütlü deri spagetti yahni sushi suşi komedi çizgi türkü şarkı futbolcu kivi kaju bilgi elazığ'.split(' '))
/** "pilavı" → "pilav", "köfteyi" → "köfte", "kitabı" → "kitap" */
export function plainWord(v: string): string {
  const w = v.split(' ')
  let l = w.pop()!
  if (/[aeıioöuü]y[ıiuü]$/.test(l)) l = l.slice(0, -2)
  else if (/[^aeıioöuü][ıiuü]$/.test(l) && l.length > 3 && !ENDS_SO.has(l)) l = l.slice(0, -1).replace(/ğ$/, 'k').replace(/b$/, 'p').replace(/([aeıioöuü])c$/, '$1ç')
  return [...w, l].join(' ')
}
const JOB = /(?:^| )(öğretmen|doktor|mühendis|öğrenci|hemşire|avukat|polis|asker|şoför|garson|aşçı|yazılımcı|mimar|esnaf|işçi|memur|müdür|berber|kuaför|çiftçi|gazeteci|futbolcu|eczacı|ressam|müzisyen|emekli|işsiz)(?:y?[ıiuü]m)(?: |$)/
const CITIES = new Set('adana adıyaman afyon ağrı aksaray amasya ankara antalya ardahan artvin aydın balıkesir bartın batman bayburt bilecik bingöl bitlis bolu burdur bursa çanakkale çankırı çorum denizli diyarbakır düzce edirne elazığ erzincan erzurum eskişehir antep gaziantep giresun gümüşhane hakkari hatay ığdır ısparta istanbul izmir maraş kahramanmaraş karabük karaman kars kastamonu kayseri kilis kırıkkale kırklareli kırşehir kocaeli konya kütahya malatya manisa mardin mersin muğla muş nevşehir niğde ordu osmaniye rize sakarya samsun siirt sinop sivas urfa şanlıurfa şırnak tekirdağ tokat trabzon tunceli uşak van yalova yozgat zonguldak ağın baskil karakoçan keban kovancılar maden palu sivrice harput'.split(' '))
/** what somebody tells about themselves */
export function learn(raw: string): { key: string; val: string }[] {
  const s = clean(raw)
  if (raw.includes('?')) return []
  const out: { key: string; val: string }[] = []
  const add = (key: string, val: string | undefined) => {
    const v = val?.trim()
    if (v && v.length > 1 && v.length < 28) out.push({ key, val: key === 'sever' || key === 'sevmez' ? plainWord(v) : v })
  }
  add('yas', /(\d{1,2}) yaşındayım/.exec(s)?.[1])
  const job = JOB.exec(s)?.[1]
  add('is', job ?? /(?:olarak )?(\S+) olarak çalışıyorum/.exec(s)?.[1])
  const home = /(?:^| )(\S{2,16}?)(l[ıiuü])y[ıiuü]m(?: |$)/.exec(s)
  if (home && CITIES.has(home[1])) add('memleket', home[1][0].toLocaleUpperCase('tr') + home[1].slice(1) + home[2])
  const love = /(?:^|ben )(?:çok )?(.{2,24}?)(?:y?[ıiuü])? (?:çok )?(?:seviyorum|severim|bayılırım|bayılıyorum)$/.exec(s)
  if (love && !/^(sen|sizi|seni|onu|bunu|sizin|se)/.test(love[1])) add('sever', /(?:^|ben )(?:çok )?(.{2,26}?) (?:çok )?(?:seviyorum|severim|bayılırım|bayılıyorum)$/.exec(s)?.[1])
  add('sevmez', /(?:^|ben )(.{2,24}?) (?:hiç )?(?:sevmiyorum|sevmem|nefret ediyorum)$/.exec(s)?.[1]?.replace(/nefret/.test(s) ? /[dt][ae]n$/ : /$^/, ''))
  add('hayvan', /(?:^| )(kedi|köpeğ|kuş|balığ|tavşan|kaplumbağa)[ıiuü]?m var/.exec(s)?.[1]?.replace(/ğ$/, 'k'))
  if (/(?:^| )evliyim/.test(s)) add('ev', 'evli')
  if (/(?:^| )(bekarım|bekârım)/.test(s)) add('ev', 'bekâr')
  if (/sınavım var|sınava gir/.test(s)) add('sinav', 'sınav')
  return out
}
/** "çay mı kahve mi" → one of the two, always the same one for the same person */
export function choose(raw: string, who: string): string | null {
  const m = /(\S+)\s+m[ıiuü]\s+(?:yoksa\s+|daha\s+\S+\s+)?(\S+)\s+m[ıiuü]/.exec(clean(raw))
  if (!m) return null
  return m[1 + (hash(who + [m[1], m[2]].sort().join()) % 2)]
}
/** the question word in the harmony of the word before it */
export function mi(v: string): string {
  const l = lower(v).match(/[aeıioöuü]/g)?.at(-1) ?? 'i'
  return 'aı'.includes(l) ? 'mı' : 'ei'.includes(l) ? 'mi' : 'ou'.includes(l) ? 'mu' : 'mü'
}
export function hash(s: string): number {
  let h = 7
  for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0
  return h
}
/** the parts of a longer message */
export const clauses = (raw: string): string[] =>
  raw
    .split(/(?<=[?!.;\n])\s+|,\s+|\s+(?:ayrıca|bir de|bu arada)\s+/i)
    .map((x) => x.trim())
    .filter((x) => x.length > 1)
