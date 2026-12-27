import { CATALOG, REGIONAL, type Item, type ShopKind } from './shopdata'
import { BRANDS } from './malldata'

/** A shop under an apartment block. Signs carry the chain's name and colours only, no logos. */
export interface Chain {
  n: string
  /** lettering on the sign when it differs from the name */
  sign?: string
  sub?: string
  bg: string
  fg: string
  accent?: string
  font?: 'heavy' | 'light' | 'serif' | 'italic'
  kind: ShopKind
  look?: 'tech' | 'sport' | 'book' | 'tyre' | 'beauty'
  role: string
  greet: string[]
  items: Item[]
}

const boost = (id: string, n: string, p: number, s: number): Item => ({ id, n, d: `${s >= 60 ? s / 60 + ' dk' : s + ' sn'} hızlı koşu`, p, fx: { t: 'boost', s } })
const food = (id: string, n: string, p: number, s: number, hp: number): Item => ({ id, n, d: `${Math.round(s / 60)} dk hızlı koşu · can +${hp}`, p, fx: { t: 'food', s, hp } })
const wear = (id: string, n: string, p: number, c: string): Item => ({ id, n, d: 'Yeni görünüm', p, fx: { t: 'shirt', c } })
const say = (id: string, n: string, d: string, p: number, msg: string): Item => ({ id, n, d, p, fx: { t: 'none', msg } })
const fix = (id: string, n: string, p: number, hp: number): Item => ({ id, n, d: `Aracı %${hp} onarır`, p, fx: { t: 'repair', hp } })
const can = (id: string, p: number, l: number): Item => ({ id, n: `Yakıt bidonu · ${l} L`, d: `Arabaya ${l} litre yakıt`, p, fx: { t: 'fuel', l } })
const mall = (id: string) => BRANDS.find((b) => b.id === id)!.items

/** discount grocers share a shelf, each with its own prices */
const grocery = (k: string, f: number): Item[] => {
  const p = (v: number) => Math.round(v * f)
  return [boost(k + '1', 'Su 1,5 L', p(12), 20), food(k + '2', 'Ekmek, peynir, zeytin', p(95), 120, 20), boost(k + '3', 'Çikolata', p(28), 60), boost(k + '4', 'Enerji içeceği', p(48), 120), food(k + '5', 'Dondurulmuş pizza', p(140), 180, 30), food(k + '6', 'Meyve sepeti', p(110), 120, 25), can(k + '7', p(235), 5), fix(k + '8', 'Cam suyu ve bakım seti', p(170), 15)]
}
const phone = (k: string, op: string): Item[] => [
  say(k + '1', '20 GB internet paketi', 'Harita hiç takılmaz', 320, `${op} paketi yüklendi · haritan hep açık`),
  say(k + '2', 'Yeni hat', 'Numaranı taşı', 250, `${op} hattın açıldı`),
  boost(k + '3', 'Kablosuz kulaklık', 690, 120),
  say(k + '4', 'Akıllı telefon', '128 GB, çift kamera', 14500, 'Yeni telefonun hayırlı olsun'),
  { id: k + '5', n: 'Araç kamerası', d: 'Arananlık seviyesi −1', p: 1450, fx: { t: 'heat', d: 1 } },
]
const bankGreet = ['Hoş geldiniz, işleminiz nedir?', 'Sıra numaranız geldi, buyurun.']
const bank = (n: string, bg: string, fg: string, o: Partial<Chain> = {}): Chain => ({ n, bg, fg, kind: 'bank', role: 'Gişe memuru', greet: bankGreet, items: CATALOG.bank, ...o })
const marketGreet = ['Hoş geldiniz, poşet ister misiniz?', 'Buyurun, kasaya alabilirim.']
const storeGreet = ['Hoş geldiniz, bedeninizi sorabilirsiniz.', 'Yeni sezon geldi, bakın.']
const eatGreet = ['Hoş geldiniz, ne alırsınız?', 'Menü yapalım mı?']

/** The count must stay prime (47): every step along a street then visits all chains before one repeats. */
export const CHAINS: Chain[] = [
  { n: 'BİM', bg: '#d6001c', fg: '#ffffff', font: 'italic', kind: 'market', role: 'Kasiyer', greet: marketGreet, items: grocery('bim', 0.85) },
  bank('Ziraat Bankası', '#e30613', '#ffffff'),
  { n: "Domino's Pizza", bg: '#006491', fg: '#ffffff', accent: '#e31837', kind: 'restaurant', role: 'Kasiyer', greet: eatGreet, items: [food('dm1', 'Orta boy karışık pizza', 290, 240, 45), food('dm2', 'Bol sucuklu pizza', 310, 240, 45), food('dm3', 'Sarımsaklı ekmek', 95, 90, 15), boost('dm4', 'Kola 1 L', 60, 45), boost('dm5', 'Sufle', 110, 90)] },
  { n: 'LC Waikiki', sign: 'LC WAIKIKI', bg: '#0057b8', fg: '#ffffff', kind: 'clothes', role: 'Satış danışmanı', greet: storeGreet, items: mall('lcw') },
  { n: 'Türk Telekom', bg: '#00a1e0', fg: '#ffffff', kind: 'market', look: 'tech', role: 'Müşteri temsilcisi', greet: ['Hoş geldiniz, hattınız bizde mi?'], items: phone('tt', 'Türk Telekom') },
  { n: 'Eczane', sign: 'ECZANE', bg: '#f4f4f2', fg: '#d6001c', accent: '#d6001c', kind: 'pharmacy', role: 'Eczacı', greet: ['Geçmiş olsun, nasıl yardımcı olabilirim?'], items: [{ id: 'ec0', n: 'Tedavi ve pansuman', d: 'Canın tamamen dolar', p: 180, fx: { t: 'heal' } }, ...CATALOG.pharmacy] },
  { n: 'Simit Sarayı', bg: '#c8102e', fg: '#ffffff', font: 'serif', kind: 'bakery', role: 'Fırıncı', greet: ['Simitler yeni çıktı, buyurun.'], items: CATALOG.bakery },
  { n: 'ŞOK Market', sign: 'ŞOK', bg: '#ffd400', fg: '#e30613', kind: 'market', role: 'Kasiyer', greet: marketGreet, items: grocery('sok', 0.88) },
  bank('Halkbank', '#0067b1', '#ffffff'),
  { n: 'Burger King', sign: 'BURGER KING', bg: '#d62300', fg: '#ffe9b0', kind: 'restaurant', role: 'Kasiyer', greet: ['Whopper menü yapalım mı?'], items: mall('bk') },
  { n: 'Koton', sign: 'KOTON', bg: '#111111', fg: '#ffffff', font: 'light', kind: 'clothes', role: 'Satış danışmanı', greet: storeGreet, items: [wear('kt1', 'Keten gömlek', 520, '#d9cbb0'), wear('kt2', 'Siyah kazak', 640, '#17181b'), wear('kt3', 'Mercan tişört', 290, '#e2725b'), wear('kt4', 'Haki ceket', 1150, '#5d6244'), wear('kt5', 'Lacivert triko', 580, '#1d2f57')] },
  { n: 'Turkcell', bg: '#ffc72c', fg: '#0a2f6c', kind: 'market', look: 'tech', role: 'Müşteri temsilcisi', greet: ['Hoş geldiniz, size özel paketler var.'], items: phone('tc', 'Turkcell') },
  { n: 'Starbucks', sign: 'STARBUCKS', bg: '#00704a', fg: '#ffffff', kind: 'cafe', role: 'Barista', greet: ['Bardağa hangi ismi yazalım?'], items: mall('starbucks') },
  { n: 'A101', bg: '#0092c8', fg: '#ffffff', accent: '#e30613', kind: 'market', role: 'Kasiyer', greet: marketGreet, items: grocery('a101', 0.86) },
  bank('VakıfBank', '#fcd116', '#1b1b1b'),
  { n: 'Popeyes', sign: 'POPEYES', bg: '#f26b00', fg: '#ffffff', kind: 'restaurant', role: 'Kasiyer', greet: eatGreet, items: [food('pp1', 'Çıtır tavuk kovası', 380, 300, 50), food('pp2', 'Acılı kanat', 210, 180, 30), food('pp3', 'Tavuk dürüm', 170, 150, 28), boost('pp4', 'Biscuit', 55, 45), boost('pp5', 'Limonata', 60, 45)] },
  { n: 'Gratis', sign: 'gratis', bg: '#ff2d7a', fg: '#ffffff', kind: 'pharmacy', look: 'beauty', role: 'Danışman', greet: ['Hoş geldiniz, kartınız var mı?'], items: [say('gr1', 'Yüz maskesi', 'Cildin ışıldar', 90, 'Maske yaptın · cildin ışıldıyor'), say('gr2', 'Parfüm', 'Güzel kokarsın', 420, 'Parfüm sıktın · çok güzel kokuyorsun'), boost('gr3', 'Vitamin', 120, 90), say('gr4', 'Saç şekillendirici', 'Saçın yerinde', 130, 'Saçını şekillendirdin')] },
  { n: 'DeFacto', bg: '#f3f3f1', fg: '#111111', font: 'light', accent: '#111111', kind: 'clothes', role: 'Satış danışmanı', greet: storeGreet, items: [wear('df1', 'Oversize tişört · krem', 260, '#e8dcc4'), wear('df2', 'Kot gömlek', 540, '#4a6f9c'), wear('df3', 'Yeşil sweatshirt', 430, '#2f6b4f'), wear('df4', 'Kahverengi kaban', 1300, '#5a4030')] },
  { n: 'Kahve Dünyası', bg: '#5a2d1a', fg: '#f6d9a4', font: 'serif', kind: 'cafe', role: 'Barista', greet: ['Hoş geldiniz, çikolata ikramımız.'], items: [boost('kd1', 'Türk kahvesi', 85, 90), boost('kd2', 'Salep', 120, 120), boost('kd3', 'Çikolata fondü', 220, 180), boost('kd4', 'Sütlü çikolata', 75, 60), boost('kd5', 'Soğuk kahve', 130, 150)] },
  bank('Türkiye İş Bankası', '#003a8f', '#ffffff', { sign: 'İŞ BANKASI' }),
  { n: 'Teknosa', sign: 'teknosa', bg: '#ff6a00', fg: '#ffffff', kind: 'market', look: 'tech', role: 'Teknoloji danışmanı', greet: ['Hoş geldiniz, kampanyalı ürünlerimiz var.'], items: mall('teknosa') },
  { n: 'Migros', sign: 'MİGROS', bg: '#f47920', fg: '#ffffff', kind: 'market', role: 'Kasiyer', greet: ['Hoş geldiniz, Money kartınız var mı?'], items: mall('migros') },
  { n: 'Köfteci Yusuf', bg: '#8c1515', fg: '#ffffff', font: 'serif', kind: 'restaurant', role: 'Usta', greet: ['Köfteler ızgarada, buyurun.'], items: [food('ky1', 'Porsiyon köfte', 260, 240, 50), food('ky2', 'Sucuk ekmek', 150, 150, 30), food('ky3', 'Piyaz', 80, 60, 12), REGIONAL.ayran, food('ky4', 'Şekerpare', 90, 90, 14)] },
  { n: 'Vodafone', sign: 'vodafone', bg: '#e60000', fg: '#ffffff', kind: 'market', look: 'tech', role: 'Müşteri temsilcisi', greet: ['Hoş geldiniz, numaranızı taşıyalım mı?'], items: phone('vf', 'Vodafone') },
  { n: 'PTT', bg: '#ffd400', fg: '#00539f', kind: 'bank', role: 'Gişe memuru', greet: ['Hoş geldiniz, kargo mu fatura mı?'], items: [say('pt1', 'Kargo gönder', 'Harput’tan bir hediye yolla', 95, 'Kargon yola çıktı'), say('pt2', 'Fatura öde', 'Evin faturaları kapanır', 450, 'Kaya Apartmanı’nın faturaları ödendi'), ...CATALOG.bank] },
  { n: 'Mavi', sign: 'mavi', bg: '#102a63', fg: '#ffffff', kind: 'clothes', role: 'Satış danışmanı', greet: ['Kot reyonu şurada, buyurun.'], items: mall('mavi') },
  { n: 'Komagene', bg: '#1f7a3a', fg: '#ffffff', accent: '#e30613', kind: 'restaurant', role: 'Usta', greet: ['Acılı mı acısız mı?'], items: [food('km1', 'Çiğ köfte dürüm', 90, 120, 22), food('km2', 'Porsiyon çiğ köfte', 140, 150, 30), food('km3', 'Mega dürüm', 130, 180, 32), boost('km4', 'Şalgam', 35, 30), REGIONAL.ayran] },
  bank('Garanti BBVA', '#00854a', '#ffffff'),
  { n: 'CarrefourSA', bg: '#17408b', fg: '#ffffff', accent: '#e4002b', kind: 'market', role: 'Kasiyer', greet: marketGreet, items: grocery('crf', 1) },
  { n: 'D&R', bg: '#e4002b', fg: '#ffffff', kind: 'market', look: 'book', role: 'Kitap danışmanı', greet: ['Hoş geldiniz, çok satanlar şurada.'], items: mall('dr') },
  { n: 'Mado', sign: 'MADO', bg: '#3c5a2a', fg: '#f3e3b5', font: 'serif', kind: 'cafe', role: 'Garson', greet: ['Dondurmamız bıçakla kesilir, buyurun.'], items: [food('md1', 'Maraş dondurması', 130, 90, 15), food('md2', 'Fıstıklı baklava', 190, 150, 20), food('md3', 'Künefe', 180, 150, 22), boost('md4', 'Çay', 25, 30), food('md5', 'Serpme kahvaltı', 420, 300, 60)] },
  { n: 'FLO', bg: '#f58220', fg: '#ffffff', kind: 'clothes', role: 'Satış danışmanı', greet: ['Kaç numara giyiyorsunuz?'], items: [boost('fl1', 'Koşu ayakkabısı', 1250, 300), boost('fl2', 'Spor ayakkabı', 890, 240), boost('fl3', 'Trekking botu', 1600, 360), wear('fl4', 'Deri ceket · siyah', 1900, '#191a1c')] },
  { n: 'Lassa Lastik', sign: 'LASSA', sub: 'lastik · bakım', bg: '#1b1f27', fg: '#ffcc00', font: 'italic', kind: 'market', look: 'tyre', role: 'Lastik ustası', greet: ['Hoş geldin usta, balans mı lastik mi?'], items: [fix('ls1', 'Hızlı bakım', 420, 40), fix('ls2', 'Komple bakım', 1100, 100), can('ls3', 240, 5), can('ls4', 460, 10), say('ls5', 'Rot balans', 'Direksiyon titremez', 350, 'Rot balans yapıldı · araba yolunda düz gidiyor')] },
  bank('Akbank', '#dc0005', '#ffffff', { sign: 'AKBANK' }),
  { n: 'KFC', bg: '#c4122f', fg: '#ffffff', font: 'italic', kind: 'restaurant', role: 'Kasiyer', greet: eatGreet, items: [food('kf1', 'Kova menü', 420, 300, 55), food('kf2', 'Zinger burger', 230, 200, 35), food('kf3', 'Tenders', 180, 150, 28), boost('kf4', 'Patates', 85, 60), boost('kf5', 'Kola', 50, 30)] },
  { n: 'Watsons', sign: 'watsons', bg: '#00a19a', fg: '#ffffff', kind: 'pharmacy', look: 'beauty', role: 'Danışman', greet: ['Hoş geldiniz, bakım ürünlerinde indirim var.'], items: mall('watsons') },
  { n: 'Tarım Kredi Kooperatif Market', sign: 'TARIM KREDİ MARKET', bg: '#00763d', fg: '#ffffff', kind: 'market', role: 'Kasiyer', greet: marketGreet, items: [...grocery('tk', 0.8), REGIONAL.leblebi, REGIONAL.pestil] },
  { n: 'Vatan Bilgisayar', sign: 'VATAN BİLGİSAYAR', bg: '#0b4ea2', fg: '#ffffff', accent: '#e30613', kind: 'market', look: 'tech', role: 'Teknoloji danışmanı', greet: ['Hoş geldiniz, bilgisayar mı bakıyorsunuz?'], items: [say('vt1', 'Oyuncu bilgisayarı', 'The Game Of Elazığ 4K', 38000, 'Oyuncu bilgisayarı eve gönderildi'), say('vt2', 'Klavye ve fare', 'Işıklı', 1400, 'Yeni klavyen çok iyi'), boost('vt3', 'Taşınabilir hoparlör', 850, 180), { id: 'vt4', n: 'Araç kamerası', d: 'Arananlık seviyesi −1', p: 1380, fx: { t: 'heat', d: 1 } }] },
  { n: 'Espressolab', sign: 'ESPRESSOLAB', bg: '#1c1c1c', fg: '#ffffff', font: 'light', kind: 'cafe', role: 'Barista', greet: ['Hoş geldin, bugün hangi çekirdek?'], items: [boost('el1', 'Espresso', 70, 60), boost('el2', 'Flat white', 115, 120), boost('el3', 'Cold brew', 130, 180), boost('el4', 'San Sebastian cheesecake', 165, 120)] },
  bank('Yapı Kredi', '#004b93', '#ffffff'),
  { n: "McDonald's", bg: '#c8102e', fg: '#ffc72c', kind: 'restaurant', role: 'Kasiyer', greet: eatGreet, items: [food('mc1', 'Big Mac menü', 340, 240, 48), food('mc2', 'McChicken', 210, 180, 32), boost('mc3', 'Patates', 90, 60), boost('mc4', 'McFlurry', 95, 90), boost('mc5', 'Kahve', 60, 60)] },
  { n: 'Decathlon', sign: 'DECATHLON', bg: '#0082c3', fg: '#ffffff', font: 'italic', kind: 'market', look: 'sport', role: 'Spor danışmanı', greet: ['Hoş geldin sporcu!'], items: mall('decathlon') },
  { n: 'Komşufırın', bg: '#f3e6c8', fg: '#8c3b12', font: 'serif', kind: 'bakery', role: 'Fırıncı', greet: ['Günaydın komşu, ne verelim?'], items: [...CATALOG.bakery.slice(0, 3), food('kf6', 'Su böreği', 110, 120, 20), food('kf7', 'Açma', 25, 45, 6), REGIONAL.peynirliekmek] },
  bank('DenizBank', '#0099d8', '#ffffff'),
  { n: 'Tavuk Dünyası', bg: '#e6a200', fg: '#4a1c0a', kind: 'restaurant', role: 'Garson', greet: ['Kekikli tavuk günün menüsü.'], items: [food('td1', 'Kekikli tavuk', 270, 240, 45), food('td2', 'Barbekü tavuk', 280, 240, 45), food('td3', 'Sezar salata', 190, 120, 25), REGIONAL.ayran] },
  { n: 'Elazığspor Store', sign: 'ELAZIĞSPOR STORE', bg: '#6d1429', fg: '#ffffff', kind: 'fan', role: 'Mağaza görevlisi', greet: ['Hoş geldin gakgoş, formalar geldi!'], items: mall('elazigspor') },
  { n: 'Harput Sofrası', sub: 'yöresel lezzetler', bg: '#7a3d1c', fg: '#ffe9b0', font: 'serif', kind: 'restaurant', role: 'Aşçı', greet: ['Bugün kelecoş var, buyurun.'], items: mall('sofra') },
]
