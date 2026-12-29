export type Tpl = 'yenilik' | 'liste' | 'soru' | 'sade'
export type Fmt = 'kare' | 'dikey' | 'hikaye' | 'yatay'
export type Plat = 'instagram' | 'tiktok' | 'x' | 'facebook' | 'whatsapp'
export type Status = 'taslak' | 'hazir' | 'paylasildi'

export interface Post {
  id: string
  title: string
  tag: string
  sub: string
  tpl: Tpl
  fmt: Fmt
  img: string
  /** focal point of the picture, 0..1, and zoom */
  fx: number
  fy: number
  zoom: number
  text: string
  tags: string
  plats: Plat[]
  shared: Plat[]
  date: string
  time: string
  status: Status
  film?: boolean
}

export const SITE = 'thegameofelazig.vercel.app'
export const CHANNEL = 'https://whatsapp.com/channel/0029Vb9umarIt5s1RhYKnD2g'

export const FORMATS: Record<Fmt, { n: string; w: number; h: number }> = {
  dikey: { n: 'Dikey 4:5', w: 1080, h: 1350 },
  kare: { n: 'Kare 1:1', w: 1080, h: 1080 },
  hikaye: { n: 'Hikâye 9:16', w: 1080, h: 1920 },
  yatay: { n: 'Yatay 16:9', w: 1920, h: 1080 },
}
export const TEMPLATES: Record<Tpl, string> = { yenilik: 'Yenilik', liste: 'Madde madde', soru: 'Soru', sade: 'Sade fotoğraf' }
export const STATUS: Record<Status, string> = { taslak: 'Taslak', hazir: 'Hazır', paylasildi: 'Paylaşıldı' }
export const PLATS: Record<Plat, { n: string; max: number; open: string }> = {
  instagram: { n: 'Instagram', max: 2200, open: 'https://www.instagram.com/' },
  tiktok: { n: 'TikTok', max: 2200, open: 'https://www.tiktok.com/upload' },
  x: { n: 'X', max: 280, open: 'https://x.com/intent/post' },
  facebook: { n: 'Facebook', max: 63206, open: 'https://www.facebook.com/' },
  whatsapp: { n: 'WhatsApp kanalı', max: 4096, open: CHANNEL },
}

/** built-in pictures: name and focal x */
export const LIB: Record<string, [string, number]> = {
  harput: ['Harput Kalesi', 0.49], cami: ['Harput camii', 0.5], sehir: ['Şehir', 0.55], meydan: ['Cumhuriyet Meydanı', 0.5],
  halk: ['Meydandaki insanlar', 0.5], satici: ['Orcik satıcısı', 0.5], forma: ['Elazığspor Store', 0.52], avm: ['AVM', 0.57],
  ioniq: ['Ioniq 6', 0.45], mustang: ['Sarı spor araba', 0.48], surus: ['Sürüş', 0.52], gece: ['Gece sürüşü', 0.5],
  yagmur: ['Yağmur', 0.55], coklu: ['Çok oyunculu', 0.55], keban: ['Keban Barajı', 0.6], palu: ['Palu Kalesi', 0.48],
  hazar: ['Hazar Gölü', 0.45], baskil: ['Baskil meydanı', 0.5],
}

const TAGS = '#Elazığ #TheGameOfElazığ #Gakgoş #oyun #yerlioyun'
type Seed = Pick<Post, 'title' | 'tag' | 'sub' | 'img' | 'text'> & Partial<Post>
export const SEEDS: Seed[] = [
  { title: 'Yeni tanıtım filmi yayında', tag: 'Film', sub: 'Harput’tan Keban’a 83 saniye', img: 'harput', film: true, text: 'Yeni tanıtım filmimiz yayında! 🎬\n\nHarput Kalesi’nden Cumhuriyet Meydanı’na, Hazar Gölü’nden Keban Barajı’na 83 saniyelik bir Elazığ turu.\n\nEn çok hangi sahneyi beğendin? Yorumlara yaz.' },
  { title: 'Keban Barajı oyunda', tag: 'Yeni', sub: 'Vadiye in, barajı yakından gör', img: 'keban', text: 'Keban Barajı artık oyunda! 🌊\n\nArabana atla, Keban yolunu tut ve barajı vadiden seyret.', tags: '#Keban ' + TAGS },
  { title: 'Bütün ilçeler tek haritada', tag: 'Güncelleme', sub: 'Ağın, Keban ve Baskil\nSivrice, Maden ve Alacakaya\nPalu, Arıcak ve Kovancılar\nKarakoçan ve şehir merkezi', tpl: 'liste', img: 'baskil', text: 'Elazığ’ın bütün ilçeleri artık aynı haritada. 🗺️\n\nMerkezden çık, istediğin ilçeye sür. Sen hangi ilçedensin? Yorumlara yaz, etiketle!' },
  { title: 'Meydanda hayat var', tag: 'Yeni', sub: 'Yenilenen insan modelleri', img: 'halk', text: 'Cumhuriyet Meydanı’ndaki gakgoşlar yenilendi. 👋\n\nYürüyen, duran, sohbet eden insanlarla şehir artık daha canlı.' },
  { title: 'Formanı giy, stadyuma gel', tag: 'Mağaza', sub: 'Oyundaki mağaza artık stadyumda', img: 'forma', text: 'Bordo beyaz formanı giy, şehre öyle çık! ⚽\n\nOyundaki forma mağazası artık stadyumun altında.', tags: '#Elazığspor ' + TAGS },
  { title: 'Ioniq 6 garajda, hem de ücretsiz', tag: 'Araç', sub: 'Garaja gir, anahtarı al', img: 'ioniq', text: 'Garajında yeni bir araç var: Ioniq 6. 🚙\n\nOyunda tamamen ücretsiz. Al, modifiye et, Elazığ sokaklarına çık.' },
  { title: 'Arkadaşlarınla aynı şehirde', tag: 'Çok oyunculu', sub: 'Çağır, buluş, birlikte sür', img: 'coklu', text: 'Elazığ’da tek başına gezmek zorunda değilsin. 🚗🚙\n\nÇok oyunculu modda arkadaşlarınla aynı şehirde buluş. Birlikte sürmek istediğin kişiyi etiketle!' },
  { title: 'Hazar Gölü’nde mola', tag: 'Keşfet', sub: 'Sivrice sahiline kadar sür', img: 'hazar', text: 'Şehrin gürültüsünden kaç, Hazar Gölü’ne sür. 🌅\n\nEkran görüntünü al, bizi etiketle, en güzelleri paylaşalım.', tags: '#HazarGölü #Sivrice ' + TAGS },
  { title: 'Orcik mi, pestil mi?', tag: 'Anket', sub: 'Yorumlara yaz', tpl: 'soru', img: 'satici', text: 'Meydandaki satıcıda ikisi de var ama sen hangisini alırsın? 😋\n\n1️⃣ Orcik\n2️⃣ Pestil\n\nYorumlara yaz!' },
  { title: 'Yağmurda su sıçrar', tag: 'Yeni', sub: 'Yenilenen yağmur, su ve yol efektleri', img: 'yagmur', text: 'Yağmur yağınca yollar ıslanıyor, su birikintisinden geçince sular sıçrıyor. 🌧️\n\nYayalara dikkat et, ıslatma!' },
  { title: 'Palu Kalesi’ne çık', tag: 'Keşfet', sub: 'Murat Nehri’nin kıyısında', img: 'palu', text: 'Bugünkü durağımız Palu Kalesi. 🏰\n\nMerkezden yola çık, nehrin kıyısında mola ver.', tags: '#Palu ' + TAGS },
  { title: 'Sırada ne olsun?', tag: 'Sen seç', sub: 'Fikrini yorumlara yaz', tpl: 'soru', img: 'sehir', text: 'Oyuna sırada ne ekleyelim? 🛠️\n\nBir mahalle, bir araç ya da bir görev olabilir. Fikrini yorumlara yaz, en çok istenenleri değerlendirelim.' },
]

export const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

export function make(p: Partial<Post> = {}): Post {
  const img = p.img ?? 'sehir'
  return { id: Math.random().toString(36).slice(2) + Date.now().toString(36), title: '', tag: 'Yeni', sub: '', tpl: 'yenilik', fmt: 'dikey', img, fx: LIB[img]?.[1] ?? 0.5, fy: 0.5, zoom: 1, text: '', tags: TAGS, plats: ['instagram', 'tiktok', 'x', 'facebook', 'whatsapp'], shared: [], date: '', time: '19:00', status: 'taslak', ...p }
}

/** first visit: the ready-made posts, one every second day from tomorrow */
export function seedPosts(): Post[] {
  return SEEDS.map((s, i) => {
    const d = new Date()
    d.setDate(d.getDate() + 1 + i * 2)
    return make({ ...s, date: iso(d), status: 'hazir' })
  })
}

/** the text as it should be pasted on each platform */
export function caption(p: Post, k: Plat): string {
  const tags = p.tags.split(/\s+/).filter(Boolean)
  const link = `🎮 Ücretsiz oyna: ${SITE}`
  const parts = k === 'whatsapp' ? [p.title && `*${p.title}*`, p.text, link] : k === 'x' ? [p.text, link, tags.slice(0, 2).join(' ')] : [p.text, link, tags.join(' ')]
  return parts.filter(Boolean).join('\n\n')
}
/** X counts a link as 23 and emoji as 2 */
export function size(s: string, k: Plat): number {
  if (k !== 'x') return s.length
  let n = 0
  for (const c of s.replace(SITE, 'x'.repeat(23))) n += c.codePointAt(0)! > 0x10ff && !/[\u2000-\u200d\u2010-\u201f]/.test(c) ? 2 : 1
  return n
}
