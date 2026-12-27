import { FAN_ITEMS, REGIONAL, type Item, type ShopKind } from './shopdata'

/** Chain stores found in Turkish shopping malls. Signs use the brand's name and colours only (no logos). */
export interface Brand {
  id: string
  n: string
  bg: string
  fg: string
  role: string
  look: 'rack' | 'shelf' | 'tech' | 'cafe' | 'cinema' | 'bank' | 'sport'
  kind: ShopKind // what the cashier is treated as for the HUD
  greet: string[]
  items: Item[]
}

const shirt = (id: string, n: string, p: number, c: string): Item => ({ id, n, d: 'Yeni görünüm', p, fx: { t: 'shirt', c } })
const boost = (id: string, n: string, d: string, p: number, s: number): Item => ({ id, n, d, p, fx: { t: 'boost', s } })

export const BRANDS: Brand[] = [
  {
    id: 'lcw', n: 'LC Waikiki', bg: '#0057b8', fg: '#ffffff', role: 'Satış danışmanı', look: 'rack', kind: 'clothes',
    greet: ['Hoş geldiniz, yeni sezon reyonda.', 'Beden lazım mı?'],
    items: [shirt('lcw1', 'Basic tişört · lacivert', 220, '#1f3a6e'), shirt('lcw2', 'Basic tişört · beyaz', 200, '#e9e9e4'), shirt('lcw3', 'Kapüşonlu sweat · gri', 420, '#6d7178'), shirt('lcw4', 'Kareli gömlek · kırmızı', 380, '#b3342b')],
  },
  {
    id: 'mavi', n: 'Mavi', bg: '#102a63', fg: '#ffffff', role: 'Satış danışmanı', look: 'rack', kind: 'clothes',
    greet: ['Hoş geldin, kot reyonu şurada.', 'Denim ceketlere bak istersen.'],
    items: [shirt('mv1', 'Denim ceket', 900, '#3c5f8f'), shirt('mv2', 'Siyah polo', 450, '#1b1c20'), shirt('mv3', 'Yeşil gömlek', 520, '#3d7a5a'), shirt('mv4', 'Bordo sweat', 480, '#7a2234')],
  },
  {
    id: 'teknosa', n: 'Teknosa', bg: '#ff6a00', fg: '#ffffff', role: 'Teknoloji danışmanı', look: 'tech', kind: 'market',
    greet: ['Hoş geldiniz, kampanyalı ürünlerimiz var.', 'Telefon mu bakıyorsunuz?'],
    items: [
      boost('tk1', 'Kablosuz kulaklık', '2 dk hızlı koşu · müzikle tempo', 650, 120),
      { id: 'tk2', n: 'Araç kamerası (dashcam)', d: 'Arananlık seviyesi −1', p: 1400, fx: { t: 'heat', d: 1 } },
      { id: 'tk3', n: 'Powerbank 20.000 mAh', d: 'Telefonun hep dolu', p: 480, fx: { t: 'none', msg: 'Powerbank aldın · telefon artık hep dolu' } },
      { id: 'tk4', n: 'Akıllı saat', d: 'Zamanı hep bilirsin', p: 2200, fx: { t: 'none', msg: 'Akıllı saat taktın · adımların sayılıyor' } },
    ],
  },
  {
    id: 'decathlon', n: 'Decathlon', bg: '#0082c3', fg: '#ffffff', role: 'Spor danışmanı', look: 'sport', kind: 'market',
    greet: ['Hoş geldin sporcu!', 'Koşu ayakkabıları şu tarafta.'],
    items: [boost('dc1', 'Koşu ayakkabısı', '5 dk hızlı koşu', 900, 300), boost('dc2', 'Protein bar', '1 dk hızlı koşu', 60, 60), boost('dc3', 'İzotonik içecek', '2 dk hızlı koşu', 70, 120), { id: 'dc4', n: 'Bisiklet kaskı', d: 'Güvenlik önce', p: 400, fx: { t: 'none', msg: 'Kaskını taktın · güvendesin' } }],
  },
  {
    id: 'starbucks', n: 'Starbucks', bg: '#00704a', fg: '#ffffff', role: 'Barista', look: 'cafe', kind: 'cafe',
    greet: ['Hoş geldin, adın ne yazalım bardağa?', 'Bugün ne içersin?'],
    items: [boost('sb1', 'Filtre kahve', '90 sn hızlı koşu', 95, 90), boost('sb2', 'Latte', '2 dk hızlı koşu', 130, 120), boost('sb3', 'Soğuk kahve', '2,5 dk hızlı koşu', 150, 150), boost('sb4', 'Çikolatalı kurabiye', '1 dk hızlı koşu', 70, 60)],
  },
  {
    id: 'bk', n: 'Burger King', bg: '#d62300', fg: '#ffe9b0', role: 'Kasiyer', look: 'cafe', kind: 'restaurant',
    greet: ['Hoş geldiniz, menünüzü seçin.', 'Whopper menü yapalım mı?'],
    items: [boost('bk1', 'Whopper menü', '4 dk hızlı koşu', 330, 240), boost('bk2', 'Tavuk burger', '3 dk hızlı koşu', 240, 180), boost('bk3', 'Patates kızartması', '1 dk hızlı koşu', 90, 60), boost('bk4', 'Kola', '30 sn hızlı koşu', 50, 30)],
  },
  {
    id: 'migros', n: 'Migros', bg: '#f47920', fg: '#ffffff', role: 'Kasiyer', look: 'shelf', kind: 'market',
    greet: ['Hoş geldiniz, Money kartınız var mı?', 'Poşet ister misiniz?'],
    items: [boost('mg1', 'Su 0,5 L', '20 sn hızlı koşu', 8, 20), boost('mg2', 'Çikolata', '1 dk hızlı koşu', 28, 60), boost('mg3', 'Enerji içeceği', '2 dk hızlı koşu', 50, 120), { id: 'mg4', n: 'Yakıt bidonu · 5 L', d: 'Arabaya 5 litre yakıt', p: 240, fx: { t: 'fuel', l: 5 } }],
  },
  {
    id: 'watsons', n: 'Watsons', bg: '#00a19a', fg: '#ffffff', role: 'Danışman', look: 'shelf', kind: 'pharmacy',
    greet: ['Hoş geldiniz, kartınız var mı?', 'Bakım ürünlerinde indirim var.'],
    items: [boost('wt1', 'C vitamini', '90 sn hızlı koşu', 60, 90), { id: 'wt2', n: 'Güneş kremi', d: 'Cildin korunuyor', p: 240, fx: { t: 'none', msg: 'Güneş kremi sürdün · cildin korunuyor' } }, { id: 'wt3', n: 'Parfüm', d: 'Güzel kokarsın', p: 700, fx: { t: 'none', msg: 'Parfüm sıktın · çok hoş kokuyorsun' } }, { id: 'wt4', n: 'Araç ilk yardım seti', d: 'Aracı %30 onarır', p: 270, fx: { t: 'repair', hp: 30 } }],
  },
  {
    id: 'dr', n: 'D&R', bg: '#e4002b', fg: '#ffffff', role: 'Kitap danışmanı', look: 'shelf', kind: 'market',
    greet: ['Hoş geldiniz, çok satanlar şurada.', 'Kitap mı müzik mi?'],
    items: [{ id: 'dr1', n: 'Elazığ rehberi', d: 'Şehri tanı', p: 160, fx: { t: 'none', msg: 'Rehberi karıştırdın · Harput’u mutlaka gör' } }, { id: 'dr2', n: 'Roman', d: 'Uzun bir hikâye', p: 220, fx: { t: 'none', msg: 'Romana daldın · zamanın nasıl geçtiğini anlamadın' } }, { id: 'dr3', n: 'Türkü albümü', d: 'Radyoya eşlik et', p: 180, fx: { t: 'none', msg: 'Türkü albümü aldın' } }],
  },
  {
    id: 'cinema', n: 'Cinemaximum', bg: '#1b1b1f', fg: '#ffd23f', role: 'Gişe', look: 'cinema', kind: 'cafe',
    greet: ['Hoş geldiniz, hangi film?', 'Seans birazdan başlıyor.'],
    items: [{ id: 'ci1', n: 'Sinema bileti', d: 'Film izle · 3 saat geçer', p: 280, fx: { t: 'time', h: 3 } }, { id: 'ci2', n: 'Bilet + mısır menü', d: '3 saat geçer · 2 dk hızlı koşu', p: 400, fx: { t: 'time', h: 3 } }, boost('ci3', 'Mısır', '1 dk hızlı koşu', 110, 60)],
  },
  {
    id: 'autoplus', n: 'Oto Plus', bg: '#222831', fg: '#ffb300', role: 'Oto aksesuar uzmanı', look: 'sport', kind: 'market',
    greet: ['Hoş geldin usta, araca ne lazım?', 'Yağ, cam suyu, bakım… buyur.'],
    items: [{ id: 'op1', n: 'Tamir spreyi', d: 'Aracı %20 onarır', p: 170, fx: { t: 'repair', hp: 20 } }, { id: 'op2', n: 'Kaporta onarım seti', d: 'Aracı %50 onarır', p: 420, fx: { t: 'repair', hp: 50 } }, { id: 'op3', n: 'Yakıt bidonu · 5 L', d: 'Arabaya 5 litre yakıt', p: 230, fx: { t: 'fuel', l: 5 } }, { id: 'op4', n: 'Yakıt bidonu · 20 L', d: 'Arabaya 20 litre yakıt', p: 880, fx: { t: 'fuel', l: 20 } }],
  },
  {
    id: 'bank', n: 'Banka · ATM', bg: '#0c6b3a', fg: '#ffffff', role: 'Gişe memuru', look: 'bank', kind: 'bank',
    greet: ['Hoş geldiniz, işleminiz nedir?'],
    items: [
      { id: 'dep1', n: '₺1.000 yatır', d: 'Hesabına para yatır', p: 0, fx: { t: 'bank', d: 1000 } },
      { id: 'depall', n: 'Hepsini yatır', d: 'Tüm nakdini yatır', p: 0, fx: { t: 'bank', d: Infinity } },
      { id: 'wd1', n: '₺1.000 çek', d: 'Hesabından para çek', p: 0, fx: { t: 'bank', d: -1000 } },
      { id: 'wdall', n: 'Hepsini çek', d: 'Tüm bakiyeni çek', p: 0, fx: { t: 'bank', d: -Infinity } },
    ],
  },
  {
    id: 'elazigspor', n: 'Elazığspor Store', bg: '#6d1429', fg: '#ffffff', role: 'Mağaza görevlisi', look: 'rack', kind: 'fan',
    greet: ['Hoş geldin gakgoş, formalar geldi!', 'Bu hafta maç var, forman hazır mı?'],
    items: [...FAN_ITEMS],
  },
  {
    id: 'sofra', n: 'Harput Sofrası', bg: '#7a3d1c', fg: '#ffe9b0', role: 'Aşçı', look: 'cafe', kind: 'restaurant',
    greet: ['Hoş geldiniz, yöresel ne yersiniz?', 'Bugün kelecoş var, buyurun.'],
    items: ['harputkofte', 'iclikofte', 'kellecos', 'sirin', 'kofikdolma', 'gomme', 'lobik', 'dolanger', 'tasekmegi', 'cedene', 'ayran'].map((k) => REGIONAL[k]),
  },
]

const none = (id: string, n: string, d: string, p: number, msg: string): Item => ({ id, n, d, p, fx: { t: 'none', msg } })
const repair = (id: string, n: string, d: string, p: number, hp: number): Item => ({ id, n, d, p, fx: { t: 'repair', hp } })
const fuel = (id: string, n: string, p: number, l: number): Item => ({ id, n: `${n} · ${l} L`, d: `Arabaya ${l} litre yakıt`, p, fx: { t: 'fuel', l } })

/** second, larger range per store */
const MORE: Record<string, Item[]> = {
  lcw: [shirt('lcw5', 'Yeşil polo', 340, '#2f7a4f'), shirt('lcw6', 'Bordo kazak', 460, '#6e1f2e'), shirt('lcw7', 'Sarı yağmurluk', 650, '#e0b320'), shirt('lcw8', 'Siyah mont', 980, '#17181c')],
  mavi: [shirt('mv5', 'Beyaz gömlek', 560, '#f0efe9'), shirt('mv6', 'Turuncu tişört', 360, '#d9742a'), shirt('mv7', 'Gri kapüşonlu', 620, '#73777e'), shirt('mv8', 'Lacivert blazer', 1400, '#162447')],
  teknosa: [boost('tk5', 'Bluetooth hoparlör', '3 dk hızlı koşu · müzik keyfi', 900, 180), none('tk6', 'Tablet', 'Yol tarifi elinin altında', 5200, 'Tablet aldın · harita elinin altında'), none('tk7', 'Oyun konsolu', 'Eve gidince oyna', 9800, 'Konsol aldın · eve gidince oynarsın'), { id: 'tk8', n: 'Radar dedektörü', d: 'Arananlık seviyesi −2', p: 2800, fx: { t: 'heat', d: 2 } }, none('tk9', 'Telefon kılıfı', 'Düşürsen de sorun yok', 190, 'Telefon kılıfı taktın')],
  decathlon: [boost('dc5', 'Spor çorabı', '1 dk hızlı koşu', 90, 60), boost('dc6', 'Jel enerji', '90 sn hızlı koşu', 85, 90), shirt('dc7', 'Koşu tişörtü · turuncu', 330, '#e06a1b'), shirt('dc8', 'Eşofman üstü · mavi', 520, '#245f9b'), none('dc9', 'Kamp çadırı', 'Hazar Gölü kıyısı için', 1900, 'Çadır aldın · Hazar Gölü’nde kamp yapabilirsin')],
  starbucks: [boost('sb5', 'Mocha', '2 dk hızlı koşu', 140, 120), boost('sb6', 'Karamelli macchiato', '2,5 dk hızlı koşu', 155, 150), boost('sb7', 'Cheesecake', '90 sn hızlı koşu', 125, 90), boost('sb8', 'Sıcak çikolata', '90 sn hızlı koşu', 110, 90), boost('sb9', 'Meyveli soda', '1 dk hızlı koşu', 100, 60)],
  bk: [boost('bk5', 'Çifte burger menü', '5 dk hızlı koşu', 380, 300), boost('bk6', 'Soğan halkası', '1 dk hızlı koşu', 85, 60), boost('bk7', 'Sundae dondurma', '1 dk hızlı koşu', 75, 60), boost('bk8', 'Çocuk menü', '2 dk hızlı koşu', 210, 120), boost('bk9', 'Nugget', '90 sn hızlı koşu', 120, 90)],
  migros: [boost('mg5', 'Ayran', '20 sn hızlı koşu', 14, 20), boost('mg6', 'Muz (kg)', '40 sn hızlı koşu', 45, 40), boost('mg7', 'Sandviç', '3 dk hızlı koşu', 90, 180), repair('mg8', 'Cam suyu + bakım seti', 'Aracı %10 onarır', 90, 10), fuel('mg9', 'Yakıt bidonu', 880, 20)],
  watsons: [boost('wt5', 'Magnezyum', '2 dk hızlı koşu', 130, 120), none('wt6', 'Dudak balmı', 'Soğuğa karşı', 70, 'Dudak balmı sürdün · soğuk artık sorun değil'), none('wt7', 'Şampuan', 'Pırıl pırıl saçlar', 160, 'Saçların pırıl pırıl'), repair('wt8', 'Büyük ilk yardım çantası', 'Aracı %45 onarır', 540, 45)],
  dr: [none('dr4', 'Tarih kitabı: Harput', 'Kalenin hikâyesi', 240, 'Harput Kalesi’nin tarihini okudun'), none('dr5', 'Çizgi roman', 'Eğlenceli bir kaçamak', 130, 'Çizgi roman okuyup güldün'), none('dr6', 'Elazığ haritası', 'Katlanır şehir haritası', 90, 'Harita açtın · Harput yolu şu tarafta'), none('dr7', 'Defter + kalem seti', 'Not al', 150, 'Defter aldın · notlarını yazdın')],
  cinema: [{ id: 'ci4', n: 'Gece seansı bileti', d: 'Gece yarısına kadar film · 6 saat geçer', p: 380, fx: { t: 'time', h: 6 } }, { id: 'ci5', n: 'Çocuk filmi bileti', d: '2 saat geçer', p: 190, fx: { t: 'time', h: 2 } }, boost('ci6', 'Gazoz', '30 sn hızlı koşu', 60, 30), boost('ci7', 'Çikolatalı gofret', '1 dk hızlı koşu', 80, 60)],
  autoplus: [repair('op5', 'Komple bakım paketi', 'Aracı tamamen onarır', 1100, 100), none('op6', 'Araç kokusu', 'Araban güzel kokar', 60, 'Araç kokusu astın'), none('op7', 'Telefon tutucu', 'Navigasyon gözünün önünde', 220, 'Telefon tutucu taktın'), fuel('op8', 'Yakıt bidonu', 1750, 40), none('op9', 'Oto paspas seti', 'İçerisi temiz kalır', 340, 'Paspaslar takıldı')],
  bank: [{ id: 'dep5', n: '₺5.000 yatır', d: 'Hesabına para yatır', p: 0, fx: { t: 'bank', d: 5000 } }, { id: 'wd5', n: '₺5.000 çek', d: 'Hesabından para çek', p: 0, fx: { t: 'bank', d: -5000 } }],
}
for (const b of BRANDS) b.items.push(...(MORE[b.id] ?? []))
