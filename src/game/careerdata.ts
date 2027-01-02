import type { ShopKind } from './shopdata'

/** Wages, prices and trades. What was looked up on 1 January 2027 is marked "gerçek"; the rest are guesses that fit it.
 *  Minimum wage 2027: net 36.521,10 · cost to the employer 53.170,43. Civil servants: table of July 2026.
 *  Flats in the middle of Elazığ: about 26.570 per m² to buy and 120 per m² to rent. Housing loan: 2,88 % a month over 120 months. */

export const MIN_WAGE = 36521
export const MIN_COST = 53170
/** a month in the game: seven days, five of them at work */
export const MONTH = 7
export const WORKDAYS = 5
/** one day in the game stands for this many real ones, so takings fit monthly rents and wages */
export const DAYK = 30 / MONTH
export const HOUSE_M2 = 26570
export const RENT_M2 = 120
/** well below the real rents, so a first shop comes within reach */
export const SHOP_RENT_M2 = 100
export const HOUSE_RATE = 0.0288
export const HOUSE_MONTHS = 120
export const TRADE_RATE = 0.035
export const TRADE_MONTHS = 12
export const DOWN = 0.3

export type Subject = 'genel' | 'saglik' | 'para' | 'trafik' | 'mutfak' | 'motor' | 'evrak' | 'satis' | 'teknoloji' | 'tamir'
export type TaskKind = 'order' | 'change' | 'timing' | Subject

export interface JobDef {
  id: string
  n: string
  icon: string
  /** net pay a month for each rank */
  pay: [number, number, number]
  ranks: [string, string, string]
  real: boolean
  need?: string
  /** kinds of places one can work at */
  at: string[]
  tasks: TaskKind[]
  tips?: number
  d: string
}

const up = (v: number): [number, number, number] => [v, Math.round(v * 1.1), Math.round(v * 1.22)]

export const JOBS: JobDef[] = [
  { id: 'garson', n: 'Garson', icon: 'food', pay: up(MIN_WAGE), ranks: ['Garson', 'Kıdemli garson', 'Şef garson'], real: true, at: ['restaurant', 'cafe', 'fast_food'], tasks: ['order', 'order', 'change'], tips: 90, d: 'Siparişi doğru al, hesabı doğru kes. Bahşiş sana kalır.' },
  { id: 'kasiyer', n: 'Market kasiyeri', icon: 'cart', pay: up(MIN_WAGE), ranks: ['Kasiyer', 'Kasa sorumlusu', 'Mağaza müdürü'], real: true, at: ['supermarket', 'convenience'], tasks: ['order', 'change', 'change'], d: 'Ürünleri okut, para üstünü şaşırma.' },
  { id: 'pompaci', n: 'Pompacı', icon: 'fuel', pay: up(MIN_WAGE), ranks: ['Pompacı', 'Vardiya sorumlusu', 'İstasyon müdürü'], real: true, at: ['fuel'], tasks: ['change', 'motor', 'timing'], tips: 60, d: 'Depoyu doldur, camı sil, hesabı al.' },
  { id: 'satis', n: 'Satış danışmanı', icon: 'bag', pay: up(Math.round(MIN_WAGE * 1.05)), ranks: ['Satış danışmanı', 'Reyon sorumlusu', 'Mağaza müdürü'], real: false, at: ['clothes', 'mall', 'furniture'], tasks: ['satis', 'order', 'change'], tips: 0, d: 'Müşteriye doğru ürünü bul.' },
  { id: 'kalfa', n: 'Eczane kalfası', icon: 'pill', pay: up(Math.round(MIN_WAGE * 1.1)), ranks: ['Eczane çırağı', 'Kalfa', 'Kıdemli kalfa'], real: false, at: ['pharmacy'], tasks: ['order', 'saglik', 'change'], d: 'Reçetedekini raftan bul, hesabı al.' },
  { id: 'firinci', n: 'Fırıncı', icon: 'bread', pay: up(Math.round(MIN_WAGE * 1.3)), ranks: ['Hamurkâr', 'Pişirici', 'Fırın ustası'], real: false, need: 'ascilik', at: ['bakery'], tasks: ['timing', 'timing', 'mutfak'], d: 'Ekmeği tam kızarınca çıkar.' },
  { id: 'asci', n: 'Aşçı', icon: 'burger', pay: up(Math.round(MIN_WAGE * 1.6)), ranks: ['Aşçı yardımcısı', 'Aşçı', 'Aşçıbaşı'], real: false, need: 'ascilik', at: ['restaurant', 'fast_food'], tasks: ['timing', 'mutfak', 'order'], d: 'Harput köftesi senden sorulur.' },
  { id: 'usta', n: 'Oto tamircisi', icon: 'wrench', pay: up(Math.round(MIN_WAGE * 1.5)), ranks: ['Kalfa', 'Usta', 'Baş usta'], real: false, need: 'motor', at: ['garage', 'tyres', 'car_wash'], tasks: ['motor', 'timing', 'motor'], tips: 120, d: 'Arızayı bul, cıvatayı tam sık.' },
  { id: 'gise', n: 'Banka gişe görevlisi', icon: 'bank', pay: up(Math.round(MIN_WAGE * 1.8)), ranks: ['Gişe görevlisi', 'Bireysel danışman', 'Şube yöneticisi'], real: false, need: 'iktisat', at: ['bank'], tasks: ['change', 'para', 'evrak'], d: 'Kuruşu kuruşuna.' },
  { id: 'memur', n: 'Devlet memuru', icon: 'gov', pay: [72103, 77500, 107144], ranks: ['Memur', 'Şef', 'Şube müdürü'], real: true, need: 'iktisat', at: ['government', 'townhall'], tasks: ['evrak', 'evrak', 'para'], d: 'Evrakı doğru masaya gönder.' },
  { id: 'hemsire', n: 'Hemşire', icon: 'health', pay: up(76323), ranks: ['Hemşire', 'Servis hemşiresi', 'Sorumlu hemşire'], real: true, need: 'hemsirelik', at: ['hospital', 'clinic'], tasks: ['saglik', 'saglik', 'timing'], d: 'Hastayı doğru bölüme yönlendir.' },
  { id: 'teknodanisman', n: 'Teknoloji danışmanı', icon: 'phone', pay: up(Math.round(MIN_WAGE * 1.15)), ranks: ['Teknoloji danışmanı', 'Kıdemli danışman', 'Mağaza müdürü'], real: false, at: ['computer', 'mall'], tasks: ['teknoloji', 'order', 'change'], d: 'Telefon, bilgisayar, tablet: müşteriye doğrusunu seç.' },
  { id: 'teknisyen', n: 'Bilgisayar teknisyeni', icon: 'wrench', pay: up(Math.round(MIN_WAGE * 1.45)), ranks: ['Teknisyen', 'Kıdemli teknisyen', 'Servis şefi'], real: false, need: 'bilisim', at: ['computer'], tasks: ['tamir', 'timing', 'tamir'], tips: 80, d: 'Bozulan bilgisayarı ve telefonu ayağa kaldır.' },
  { id: 'adlibilisim', n: 'Adli bilişim uzmanı', icon: 'shield', pay: up(Math.round(MIN_WAGE * 2.4)), ranks: ['Adli bilişim uzmanı', 'Kıdemli uzman', 'Laboratuvar sorumlusu'], real: false, need: 'teknoloji', at: ['police'], tasks: ['teknoloji', 'evrak', 'teknoloji'], d: 'Dijital delili bozmadan incele.' },
  { id: 'yazilim', n: 'Yazılım mühendisi', icon: 'phone', pay: up(Math.round(MIN_WAGE * 2.6)), ranks: ['Yazılım geliştirici', 'Kıdemli geliştirici', 'Takım lideri'], real: false, need: 'teknoloji', at: ['n:Fırat Teknokent'], tasks: ['teknoloji', 'timing', 'teknoloji'], d: 'Hatayı bul, sistemi ayakta tut.' },
  { id: 'ogretmen', n: 'Öğretmen', icon: 'school', pay: up(77702), ranks: ['Öğretmen', 'Uzman öğretmen', 'Başöğretmen'], real: true, need: 'ogretmenlik', at: ['school'], tasks: ['genel', 'genel', 'genel'], d: 'Çocukların sorularını cevapla.' },
  { id: 'polis', n: 'Polis memuru', icon: 'shield', pay: up(86283), ranks: ['Polis memuru', 'Kıdemli memur', 'Komiser yardımcısı'], real: true, need: 'pomem', at: ['police'], tasks: ['trafik', 'evrak', 'trafik'], d: 'Şehrin huzuru sana emanet.' },
  { id: 'doktor', n: 'Doktor', icon: 'health', pay: [98421, 112000, 128612], ranks: ['Pratisyen hekim', 'Asistan hekim', 'Uzman hekim'], real: true, need: 'tip', at: ['hospital', 'clinic'], tasks: ['saglik', 'saglik', 'saglik'], d: 'Ekmeğini en uzun okuldan sonra kazanırsın.' },
]

export interface ProgramDef {
  id: string
  n: string
  at: string[]
  place: string
  lessons: number
  fee: number
  topics: Subject[]
  opens: string
}
export const PROGRAMS: ProgramDef[] = [
  { id: 'ascilik', n: 'Aşçılık kursu', at: ['school'], place: 'Halk eğitim · en yakın okul', lessons: 2, fee: 0, topics: ['mutfak'], opens: 'Aşçı ve fırıncılıkta kıdemli başlangıç' },
  { id: 'motor', n: 'Oto tamir kursu', at: ['school'], place: 'Halk eğitim · en yakın okul', lessons: 2, fee: 0, topics: ['motor'], opens: 'Oto tamirciliğinde kıdemli başlangıç' },
  { id: 'bilisim', n: 'Bilgisayar ve telefon tamiri kursu', at: ['n:100. Yıl Mesleki ve Teknik Anadolu Lisesi'], place: '100. Yıl Mesleki ve Teknik Anadolu Lisesi', lessons: 2, fee: 0, topics: ['tamir', 'teknoloji'], opens: 'Bilgisayar teknisyenliğinde kıdemli başlangıç' },
  { id: 'girisim', n: 'Girişimcilik kursu', at: ['school'], place: 'Halk eğitim · en yakın okul', lessons: 2, fee: 0, topics: ['para', 'satis'], opens: 'Tezgâh ve dükkânına +%10 müşteri' },
  { id: 'iktisat', n: 'İktisat Fakültesi', at: ['university'], place: 'Fırat Üniversitesi', lessons: 5, fee: 1500, topics: ['para', 'evrak', 'genel'], opens: 'Banka ve memurlukta kıdemli başlangıç' },
  { id: 'teknoloji', n: 'Teknoloji Fakültesi', at: ['n:Teknoloji Fakültesi'], place: 'Fırat Üniversitesi · Teknoloji Fakültesi', lessons: 5, fee: 1500, topics: ['teknoloji', 'motor', 'teknoloji'], opens: 'Yazılım mühendisliği ve adli bilişimde kıdemli başlangıç' },
  { id: 'ogretmenlik', n: 'Eğitim Fakültesi', at: ['university'], place: 'Fırat Üniversitesi', lessons: 5, fee: 1500, topics: ['genel'], opens: 'Öğretmenlikte kıdemli başlangıç, kurs merkezi açma' },
  { id: 'hemsirelik', n: 'Hemşirelik', at: ['university'], place: 'Fırat Üniversitesi', lessons: 5, fee: 1500, topics: ['saglik', 'genel'], opens: 'Hemşirelikte kıdemli başlangıç' },
  { id: 'pomem', n: 'Polis Meslek Eğitimi', at: ['police'], place: 'Polis merkezi', lessons: 4, fee: 0, topics: ['trafik', 'genel'], opens: 'Poliste kıdemli başlangıç' },
  { id: 'eczacilik', n: 'Eczacılık Fakültesi', at: ['university'], place: 'Fırat Üniversitesi', lessons: 7, fee: 2500, topics: ['saglik', 'para'], opens: 'Eczane açma' },
  { id: 'tip', n: 'Tıp Fakültesi', at: ['university'], place: 'Fırat Üniversitesi', lessons: 9, fee: 2500, topics: ['saglik'], opens: 'Doktorlukta kıdemli başlangıç' },
]

export interface Good {
  id: string
  n: string
  p: number
  /** what it costs at the wholesaler */
  c: number
}
const g = (id: string, n: string, p: number, c: number): Good => ({ id, n, p, c })

export interface StallDef {
  id: string
  n: string
  sign: string
  price: number
  col: [string, string]
  goods: Good[]
  /** customers per hour at a good place */
  rate: number
  /** best hours */
  peak: [number, number]
  d: string
}
export const STALL_DEFS: StallDef[] = [
  { id: 'simit', n: 'Simit ve çay arabası', sign: 'SICAK SİMİT · ÇAY', price: 12000, col: ['#b3261e', '#fff3da'], goods: [g('simit', 'Simit', 20, 12), g('cay', 'Çay', 20, 5), g('peynir', 'Peynir', 25, 14)], rate: 34, peak: [6, 11], d: 'En ucuz başlangıç. Sabahları iş yapar.' },
  { id: 'misir', n: 'Mısır tezgâhı', sign: 'KÖZDE MISIR', price: 15000, col: ['#d99a1c', '#fffbe8'], goods: [g('koz', 'Közde mısır', 60, 24), g('bardak', 'Bardakta mısır', 70, 30)], rate: 15, peak: [14, 21], d: 'Öğleden sonra ve akşam.' },
  { id: 'kestane', n: 'Kestaneci', sign: 'KESTANE KEBAP', price: 16000, col: ['#5a2f1a', '#ffe2a6'], goods: [g('k100', 'Kestane 100 g', 100, 55), g('k200', 'Kestane 200 g', 190, 105)], rate: 12, peak: [16, 22], d: 'Kar ve soğukta iki kat satar.' },
  { id: 'orcik', n: 'Orcik ve pestil tezgâhı', sign: 'HARPUT ORCİK · PESTİL', price: 22000, col: ['#7a1730', '#f3ead8'], goods: [g('orcik', 'Orcik', 120, 70), g('pestil', 'Dut pestili', 80, 44), g('leblebi', 'Ağın leblebisi', 50, 27)], rate: 12, peak: [11, 19], d: 'Elazığ’ın meşhuru.' },
  { id: 'meyve', n: 'Manav tezgâhı', sign: 'TAZE MEYVE', price: 26000, col: ['#2f7a3f', '#f6fbe9'], goods: [g('elma', 'Elma 1 kg', 50, 30), g('uzum', 'Öküzgözü üzüm 1 kg', 90, 54), g('kayisi', 'Kuru kayısı paketi', 160, 98)], rate: 14, peak: [9, 19], d: 'Bağdan taze.' },
  { id: 'cicek', n: 'Çiçek tezgâhı', sign: 'ÇİÇEK', price: 20000, col: ['#9a2a6a', '#fff0f6'], goods: [g('gul', 'Tek gül', 80, 35), g('buket', 'Buket', 350, 190)], rate: 7, peak: [12, 20], d: 'Az müşteri, iyi kâr.' },
  { id: 'kofte', n: 'Köfteci arabası', sign: 'HARPUT KÖFTE EKMEK', price: 48000, col: ['#8c1c36', '#fff6df'], goods: [g('yarim', 'Yarım köfte ekmek', 180, 92), g('ayran', 'Ayran', 30, 14), g('tursu', 'Turşu', 25, 9)], rate: 14, peak: [12, 23], d: 'Pahalı ama en çok kazandıran.' },
]

export interface BizDef {
  id: string
  n: string
  kind: ShopKind
  icon: string
  m2: number
  setup: number
  basket: number
  /** share of the price that the goods cost */
  cogs: number
  /** customers on a real day at a good place */
  base: number
  /** customers one worker can look after */
  cap: number
  need?: string
  goods: Good[]
  names: string[]
  d: string
  /** taken over as it stands: kinds of place on the map that are for sale */
  big?: string[]
}
export const BIZ: BizDef[] = [
  { id: 'cayocagi', n: 'Çay ocağı', kind: 'cafe', icon: 'coffee', m2: 50, setup: 80000, basket: 62, cogs: 0.24, base: 190, cap: 110, goods: [g('cay', 'Çay', 20, 5), g('oralet', 'Oralet', 25, 6), g('kahve', 'Türk kahvesi', 70, 18), g('soda', 'Soda', 30, 12)], names: ['Gakgoş Çay Evi', 'Demli Çay Ocağı', 'Kürsübaşı Çay Evi'], d: 'Küçük sermaye, sadık müşteri.' },
  { id: 'bakkal', n: 'Bakkal', kind: 'market', icon: 'cart', m2: 80, setup: 180000, basket: 185, cogs: 0.77, base: 230, cap: 125, goods: [g('ekmek', 'Ekmek', 20, 15), g('sut', 'Süt 1 L', 55, 44), g('yumurta', 'Yumurta 10’lu', 90, 72), g('makarna', 'Makarna', 30, 22)], names: ['Mahalle Bakkalı', 'Çınar Market', 'Bereket Bakkaliyesi'], d: 'Çok müşteri, az kâr payı.' },
  { id: 'firin', n: 'Fırın', kind: 'bakery', icon: 'bread', m2: 110, setup: 350000, basket: 74, cogs: 0.46, base: 430, cap: 190, goods: [g('ekmek', 'Ekmek', 20, 9), g('simit', 'Simit', 20, 9), g('peynirli', 'Peynirli ekmek', 90, 42), g('pogaca', 'Poğaça', 25, 11)], names: ['Harput Taş Fırın', 'Köşe Fırın', 'Bereket Fırını'], d: 'Sabahın ilk kokusu.' },
  { id: 'kafe', n: 'Kafe', kind: 'cafe', icon: 'coffee', m2: 120, setup: 400000, basket: 195, cogs: 0.31, base: 150, cap: 60, goods: [g('latte', 'Latte', 130, 38), g('filtre', 'Filtre kahve', 110, 28), g('cheesecake', 'Cheesecake', 170, 62), g('limonata', 'Limonata', 100, 28)], names: ['Hazar Kafe', 'Kafe 23', 'Gazi Kahve'], d: 'Öğrenciye yakınsa dolar taşar.' },
  { id: 'lokanta', n: 'Lokanta', kind: 'restaurant', icon: 'food', m2: 140, setup: 550000, basket: 330, cogs: 0.43, base: 140, cap: 46, goods: [g('kofte', 'Harput köftesi', 220, 96), g('corba', 'Mercimek çorbası', 90, 28), g('pilav', 'Pilav', 80, 24), g('ayran', 'Ayran', 30, 13)], names: ['Ana Eli Lokantası', 'Harput Sofrası', 'Gakgoş Lokantası'], d: 'Çok emek, çok kazanç.' },
  { id: 'giyim', n: 'Giyim mağazası', kind: 'clothes', icon: 'bag', m2: 90, setup: 300000, basket: 920, cogs: 0.58, base: 38, cap: 24, goods: [g('tisort', 'Tişört', 350, 200), g('gomlek', 'Gömlek', 650, 380), g('pantolon', 'Pantolon', 900, 520), g('corap', 'Çorap', 60, 30)], names: ['Moda Elazığ', 'Şık Giyim', 'Butik 23'], d: 'Az müşteri, büyük fiş.' },
  { id: 'eczane', n: 'Eczane', kind: 'pharmacy', icon: 'pill', m2: 70, setup: 650000, basket: 430, cogs: 0.72, base: 105, cap: 55, need: 'eczacilik', goods: [g('agri', 'Ağrı kesici', 90, 64), g('vit', 'C vitamini', 160, 112), g('krem', 'El kremi', 140, 92), g('bant', 'Yara bandı', 50, 32)], names: ['Şifa Eczanesi', 'Merkez Eczanesi', 'Umut Eczanesi'], d: 'Eczacılık diploması ister.' },
  { id: 'kurs', n: 'Özel kurs merkezi', kind: 'bank', icon: 'school', m2: 250, setup: 900000, basket: 560, cogs: 0.07, base: 44, cap: 22, need: 'ogretmenlik', goods: [g('deneme', 'Deneme sınavı', 150, 20), g('kitap', 'Soru bankası', 320, 180), g('kalem', 'Kalem', 30, 12), g('defter', 'Defter', 60, 32)], names: ['Başarı Kurs Merkezi', 'Fırat Akademi', 'Hedef 23 Kurs'], d: 'Kendi okulunu yönet. Öğretmenlik diploması ister.' },
  { id: 'petrol', n: 'Akaryakıt istasyonu', kind: 'market', icon: 'fuel', big: ['fuel'], m2: 900, setup: 2600000, basket: 1150, cogs: 0.84, base: 420, cap: 150, goods: [g('su', 'Su', 15, 6), g('kahve', 'Hazır kahve', 60, 24), g('cam', 'Cam suyu', 90, 48), g('sandvic', 'Sandviç', 110, 55)], names: ['Gakgoş Petrol', 'Hazar Petrol'], d: 'Gece gündüz müşteri, litrede az kâr.' },
  { id: 'dugun', n: 'Düğün salonu', kind: 'restaurant', icon: 'music', big: ['dugun'], m2: 1600, setup: 2200000, basket: 620, cogs: 0.34, base: 240, cap: 70, goods: [g('serbet', 'Şerbet', 40, 10), g('pasta', 'Düğün pastası', 140, 52), g('kavurma', 'Kavurma', 260, 130), g('ayran', 'Ayran', 30, 13)], names: ['Çayda Çıra Düğün Salonu', 'Hazar Balo Salonu'], d: 'Her akşam davul zurna; mutfak ve garson işi.' },
  { id: 'super', n: 'Süpermarket', kind: 'market', icon: 'cart', big: ['supermarket'], m2: 700, setup: 1800000, basket: 390, cogs: 0.79, base: 620, cap: 170, goods: [g('un', 'Un 5 kg', 190, 150), g('yag', 'Ayçiçek yağı', 320, 262), g('peynir', 'Beyaz peynir', 280, 214), g('cay', 'Çay 1 kg', 240, 186)], names: ['Gakgoş Market', 'Bereket Süpermarket'], d: 'Koca raflar, hızlı dönen mal.' },
  { id: 'otel', n: 'Otel', kind: 'bank', icon: 'hotel', big: ['hotel', 'guest_house'], m2: 3200, setup: 4800000, basket: 2400, cogs: 0.2, base: 85, cap: 16, goods: [g('kahvalti', 'Açık büfe kahvaltı', 350, 130), g('havlu', 'Havlu takımı', 180, 90), g('servis', 'Oda servisi', 420, 160), g('transfer', 'Havaalanı transferi', 600, 250)], names: ['Gakgoş Otel', 'Hazar Palas', 'Harput Konak Otel'], d: 'Müşteri değil misafir: kat görevlisi, resepsiyon, kahvaltı.' },
  { id: 'avm', n: 'Alışveriş merkezi', kind: 'mall', icon: 'bag', big: ['mall'], m2: 9000, setup: 9500000, basket: 260, cogs: 0.12, base: 1900, cap: 420, goods: [g('kira', 'Stant kirası', 900, 120), g('otopark', 'Otopark', 60, 8), g('sinema', 'Sinema bileti', 190, 80), g('hediye', 'Hediye kartı', 500, 430)], names: ['Gakgoş AVM', 'Elazığ Park AVM'], d: 'Mağazaların kirası, otopark, sinema.' },
]

export interface Quiz {
  q: string
  a: string
  w: [string, string]
}
const q = (t: string, a: string, w1: string, w2: string): Quiz => ({ q: t, a, w: [w1, w2] })

export const QUIZ: Record<Subject, Quiz[]> = {
  genel: [
    q('Elazığ’ın plaka kodu kaçtır?', '23', '44', '12'),
    q('Hazar Gölü hangi ilçemizdedir?', 'Sivrice', 'Ağın', 'Karakoçan'),
    q('Keban Barajı hangi nehrin üzerindedir?', 'Fırat', 'Kızılırmak', 'Sakarya'),
    q('Harput Kalesi’nin halk arasındaki öbür adı nedir?', 'Süt Kalesi', 'Bal Kalesi', 'Ak Kale'),
    q('Türkiye Cumhuriyeti hangi yıl ilan edildi?', '1923', '1920', '1938'),
    q('İstiklal Marşı’nın şairi kimdir?', 'Mehmet Akif Ersoy', 'Yahya Kemal Beyatlı', 'Orhan Veli Kanık'),
    q('Üçgenin iç açıları toplamı kaç derecedir?', '180', '90', '360'),
    q('Güneş sisteminin en büyük gezegeni hangisidir?', 'Jüpiter', 'Mars', 'Dünya'),
    q('Bitkiler fotosentezde havadan hangi gazı alır?', 'Karbondioksit', 'Oksijen', 'Azot'),
    q('Hangisi doğru yazılmıştır?', 'herkes', 'herkez', 'herkeş'),
    q('Hangisi doğru yazılmıştır?', 'yalnız', 'yanlız', 'yalınız'),
    q('Hangisi doğru yazılmıştır?', 'şoför', 'şöför', 'şöfor'),
    q('Hangisi doğru yazılmıştır?', 'kılavuz', 'klavuz', 'kulavuz'),
    q('“Cömert” sözcüğünün zıt anlamlısı nedir?', 'Cimri', 'Zengin', 'Yiğit'),
    q('“Okul” sözcüğünün eş anlamlısı nedir?', 'Mektep', 'Kitap', 'Sınıf'),
    q('Bir yüzyıl kaç yıldır?', '100', '10', '1000'),
    q('Türkiye’nin en büyük gölü hangisidir?', 'Van Gölü', 'Tuz Gölü', 'Hazar Gölü'),
    q('Deniz seviyesinde su kaç derecede kaynar?', '100 °C', '80 °C', '120 °C'),
  ],
  saglik: [
    q('Türkiye’de acil çağrı numarası kaçtır?', '112', '155', '118'),
    q('Hasta: “Kolumun üstüne düştüm, şişti.” Hangi bölüm?', 'Ortopedi', 'Göz', 'Dermatoloji'),
    q('Hasta: “Kulağım ağrıyor, az duyuyorum.” Hangi bölüm?', 'Kulak burun boğaz', 'Üroloji', 'Ortopedi'),
    q('Hasta: “Cildimde kaşıntılı döküntü var.” Hangi bölüm?', 'Dermatoloji', 'Kardiyoloji', 'Göz'),
    q('Hasta: “Uzağı bulanık görüyorum.” Hangi bölüm?', 'Göz', 'Nöroloji', 'Kulak burun boğaz'),
    q('Hasta: “Kalbim sık sık çarpıyor.” Hangi bölüm?', 'Kardiyoloji', 'Ortopedi', 'Dermatoloji'),
    q('Hasta: “Böbreğimde taş varmış.” Hangi bölüm?', 'Üroloji', 'Göz', 'Kardiyoloji'),
    q('5 yaşındaki çocuğun ateşi var. Hangi bölüm?', 'Çocuk sağlığı', 'Dâhiliye', 'Üroloji'),
    q('Küçük bir yanıkta ilk ne yapılır?', 'Serin akan suya tutulur', 'Diş macunu sürülür', 'Su toplayan yer patlatılır'),
    q('Burun kanarken baş nasıl tutulur?', 'Hafif öne eğik', 'Geriye yatık', 'Yana yatık'),
    q('Yetişkinde dinlenirken normal nabız dakikada kaçtır?', '60–100', '20–40', '140–180'),
    q('Yetişkine temel yaşam desteğinde oran kaçtır?', '30 bası, 2 soluk', '5 bası, 5 soluk', '10 bası, 1 soluk'),
    q('İnsülini hangi organ üretir?', 'Pankreas', 'Karaciğer', 'Dalak'),
    q('Hangi kan grubu acilde herkese verilebilir?', '0 Rh negatif', 'AB Rh pozitif', 'A Rh pozitif'),
    q('Vücudun en büyük organı hangisidir?', 'Deri', 'Karaciğer', 'Akciğer'),
    q('Yetişkin insanda kaç kemik vardır?', '206', '106', '306'),
    q('İnsan kalbi kaç odacıklıdır?', '4', '2', '6'),
    q('Hastaya dokunmadan önce ilk iş nedir?', 'Elleri temizlemek', 'Dosyayı imzalamak', 'Pencereyi kapatmak'),
  ],
  para: [
    q('Kâr nasıl bulunur?', 'Gelirden gider çıkarılır', 'Gelirle gider toplanır', 'Gider ikiye bölünür'),
    q('200 liralık ürüne %10 indirim yapılırsa kaç lira olur?', '180', '190', '160'),
    q('100 liraya aldığın malı 130 liraya sattın. Kârın yüzde kaç?', '%30', '%13', '%70'),
    q('Enflasyon ne demektir?', 'Fiyatların genel olarak artması', 'Faizlerin sıfırlanması', 'Üretimin durması'),
    q('Arz aynı kalıp talep artarsa fiyat ne olur?', 'Yükselir', 'Düşer', 'Değişmez'),
    q('Dükkân kirası nasıl bir giderdir?', 'Sabit gider', 'Değişken gider', 'Gelir'),
    q('Bilançoda borçlar hangi tarafta yer alır?', 'Pasif', 'Aktif', 'Hiçbiri'),
    q('5.000 ₺ gelir, 3.800 ₺ gider. Kâr kaç lira?', '1.200', '8.800', '2.200'),
    q('Günde 40 müşteri, kişi başı 50 ₺. Günlük ciro?', '2.000 ₺', '900 ₺', '4.000 ₺'),
    q('Stok bitince ne olur?', 'Satış kaçar', 'Kira azalır', 'Vergi sıfırlanır'),
    q('Hangisi bankaya para yatırıp faiz almaktır?', 'Mevduat', 'Kredi', 'Çek'),
    q('Kredi borcunu geciktirirsen ne olur?', 'Gecikme faizi işler', 'Borç silinir', 'Faiz düşer'),
  ],
  trafik: [
    q('Aksi işaret yoksa şehir içinde otomobil hız sınırı kaçtır?', '50 km/s', '70 km/s', '90 km/s'),
    q('Işıksız yaya geçidinde öncelik kimdedir?', 'Yayada', 'Sürücüde', 'Hızlı olanda'),
    q('B sınıfı ehliyet için en az kaç yaş gerekir?', '18', '16', '21'),
    q('Siren çalan ambulansı görünce ne yaparsın?', 'Yol veririm', 'Peşine takılırım', 'Hızlanırım'),
    q('Kazada yaralı varsa ilk ne yapılır?', 'Yer güvene alınır, 112 aranır', 'Yaralı hemen araçtan çekilir', 'Fotoğraf çekilir'),
    q('Arka koltukta emniyet kemeri takılır mı?', 'Evet, zorunludur', 'Hayır', 'Yalnız geceleri'),
    q('Sarı ışık yanıp sönüyorsa ne yapılır?', 'Yavaşlanır, kontrollü geçilir', 'Hızla geçilir', 'Kontak kapatılır'),
    q('Direksiyonda telefon elde tutulur mu?', 'Hayır, yasaktır', 'Yalnız mesaj için', 'Trafik yoksa evet'),
    q('Kayıp çocuk ihbarı aldın. İlk iş?', 'Eşkâlini alıp ekiplere bildirmek', 'Ertesi günü beklemek', 'Dilekçe istemek'),
    q('Kırmızı sekizgen levha ne demektir?', 'Dur', 'Yol ver', 'Park yeri'),
    q('Olay yerindeki eşyalara ne yapılır?', 'Dokunulmaz, korunur', 'Toplanıp atılır', 'Yerleri değiştirilir'),
  ],
  mutfak: [
    q('Çiğ et ve salata nasıl doğranır?', 'Ayrı tahtalarda', 'Aynı tahtada', 'Fark etmez'),
    q('Buzdolabı yaklaşık kaç derece olmalı?', '4 °C', '15 °C', '25 °C'),
    q('Orcik neyden yapılır?', 'Ceviz ve üzüm şırası', 'Fındık ve süt', 'Nohut ve tahin'),
    q('Harput köftesinin içinde et ile ne vardır?', 'Bulgur', 'Makarna', 'Patates'),
    q('Ekmeği kabartan nedir?', 'Maya', 'Tuz', 'Un'),
    q('Mutfağa girince ilk iş nedir?', 'Elleri yıkamak', 'Ocağı açmak', 'Tadına bakmak'),
    q('Kızgın yağ alev aldı. Ne yaparsın?', 'Ocağı kapatıp kapağını örterim', 'Su dökerim', 'Tavayı taşırım'),
    q('Dondurulmuş et nerede çözdürülür?', 'Buzdolabında', 'Güneşte', 'Kaloriferde'),
    q('Ağın ilçemiz hangi lezzetiyle ünlüdür?', 'Leblebi', 'Pişmaniye', 'Lokum'),
    q('Gömme neyin altında pişer?', 'Közün ve külün', 'Buharın', 'Yağın'),
  ],
  motor: [
    q('Otomobil aküsü kaç volttur?', '12 V', '220 V', '1,5 V'),
    q('Motor yağı ne işe yarar?', 'Parçaları yağlar, aşınmayı azaltır', 'Yakıt yerine yanar', 'Camı temizler'),
    q('Frene basınca “gıcırtı” geliyor. Önce neye bakılır?', 'Balatalara', 'Silecek lastiğine', 'Farlara'),
    q('Hararet göstergesi yükseldi. Neye bakılır?', 'Soğutma suyuna', 'Radyoya', 'Kapı kilidine'),
    q('Lastik basıncı ne zaman ölçülür?', 'Lastik soğukken', 'Uzun yoldan hemen sonra', 'Yağmurda'),
    q('Direksiyon düz yolda sağa çekiyor. Ne yapılır?', 'Rot ayarı', 'Yağ değişimi', 'Akü şarjı'),
    q('Dizel araca benzin konulmuş. Ne yaparsın?', 'Çalıştırmadan depoyu boşaltırım', 'Çalıştırıp denerim', 'Su eklerim'),
    q('Marşa basınca yalnızca “tık” sesi geliyor. Olası neden?', 'Zayıf akü', 'Kirli cam', 'Dolu depo'),
    q('Triger kayışı zamanında değişmezse ne olabilir?', 'Motor ağır hasar görür', 'Lastik söner', 'Far yanmaz'),
    q('Yakıt alırken motor nasıl olmalı?', 'Kapalı', 'Çalışır', 'Yüksek devirde'),
  ],
  evrak: [
    q('Vatandaş: “Kimlik kartımı yenileyeceğim.” Nereye?', 'Nüfus müdürlüğü', 'Vergi dairesi', 'Tapu müdürlüğü'),
    q('Vatandaş: “Ev satacağım.” Nereye?', 'Tapu müdürlüğü', 'Nüfus müdürlüğü', 'Emniyet'),
    q('Vatandaş: “Dükkân açtım, vergi kaydı lazım.” Nereye?', 'Vergi dairesi', 'Tapu müdürlüğü', 'Nüfus müdürlüğü'),
    q('Vatandaş: “İş yeri açma ruhsatı istiyorum.” Nereye?', 'Belediye', 'Hastane', 'Adliye'),
    q('Vatandaş: “Çöpler alınmadı.” Nereye?', 'Belediye', 'Tapu müdürlüğü', 'Vergi dairesi'),
    q('Vatandaş: “Dava açacağım.” Nereye?', 'Adliye', 'Belediye', 'Nüfus müdürlüğü'),
    q('Dilekçenin sonunda ne olmalı?', 'Tarih ve imza', 'Fotoğraf', 'Pul koleksiyonu'),
    q('Vatandaşın kişisel bilgisi kime verilir?', 'Yetkisi olmayan kimseye verilmez', 'Soran herkese', 'Komşusuna'),
    q('Eksik evrakla gelene ne yapılır?', 'Eksiği söylenir, yol gösterilir', 'Evrak atılır', 'Sıradan çıkarılır'),
  ],
  teknoloji: [
    q('İkilik sayı sisteminde 101 kaç eder?', '5', '3', '101'),
    q('Bir bayt kaç bittir?', '8', '10', '2'),
    q('Bilgisayarın geçici belleği hangisidir?', 'RAM', 'SSD', 'Ekran kartı'),
    q('Güneş paneli neyi elektriğe çevirir?', 'Işığı', 'Sesi', 'Rüzgârı'),
    q('Mekatronik hangi alanları birleştirir?', 'Makine, elektronik ve yazılım', 'Kimya ve tarih', 'Hukuk ve iktisat'),
    q('Ohm yasası hangisidir?', 'V = I × R', 'E = m × c²', 'F = m × a'),
    q('Elektrik direncinin birimi nedir?', 'Ohm', 'Volt', 'Watt'),
    q('Güçlü parola hangisidir?', 'Uzun, harf, rakam ve işaret karışık', '123456', 'Doğum tarihin'),
    q('Bankandan geldiğini söyleyen bir ileti parolanı istiyor.', 'Yanıtlamam, bankayı ararım', 'Hemen yazarım', 'Arkadaşıma iletirim'),
    q('Adli bilişim ne yapar?', 'Dijital delilleri inceler', 'Bina boyar', 'Reçete yazar'),
    q('Programdaki hatayı bulup düzeltmeye ne denir?', 'Hata ayıklama', 'Biçimlendirme', 'Yazdırma'),
    q('Aynı işi tekrar tekrar yaptırmak için ne yazılır?', 'Döngü', 'Yorum satırı', 'Başlık'),
    q('Dosyaların kaybolmasın diye ne yaparsın?', 'Düzenli yedek alırım', 'Ekranı silerim', 'Fişi çekerim'),
    q('Çelik esas olarak hangi iki elementten oluşur?', 'Demir ve karbon', 'Bakır ve kalay', 'Altın ve gümüş'),
    q('Arızalı elektrik panosunda ilk iş nedir?', 'Enerjiyi kesmek', 'Islak bezle silmek', 'Kabloyu çekmek'),
  ],
  tamir: [
    q('Bilgisayar hiç açılmıyor. Önce neye bakarsın?', 'Fiş ve güç kablosuna', 'Fare altlığına', 'Duvar kâğıdına'),
    q('Bilgisayar çok ısınıyor, fan gürültülü.', 'Fan ve tozu temizlerim', 'Ekranı değiştiririm', 'Klavyeyi sökerim'),
    q('Bilgisayar çok yavaş açılıyor, diski eski tip. Ne önerirsin?', 'SSD takmak', 'Yeni fare', 'Daha büyük masa'),
    q('Telefonun şarjı çabuk bitiyor, üç yıllık.', 'Bataryayı ölçer, gerekirse değiştiririm', 'Kılıfını değiştiririm', 'Ekranı silerim'),
    q('Telefon suya düştü. İlk ne yapılır?', 'Kapatılır, şarja takılmaz', 'Hemen şarja takılır', 'Saç kurutmayla kavrulur'),
    q('Parça takmadan önce vücuttaki durağan elektrik için ne yaparsın?', 'Topraklı metale dokunurum', 'Elimi ıslatırım', 'Halıda yürürüm'),
    q('Tamirden önce müşterinin dosyaları için ne yaparsın?', 'İzin alır, yedeklerim', 'Silerim', 'Arkadaşıma gösteririm'),
    q('Ekranda görüntü yok ama bilgisayar çalışıyor.', 'Ekran kablosunu kontrol ederim', 'Modemi atarım', 'Yazıcıyı açarım'),
    q('Batarya şişmiş. Ne yaparsın?', 'Kullanmam, güvenle değiştiririm', 'İğneyle delerim', 'Üstüne bastırırım'),
  ],
  satis: [
    q('Müşteri: “Kışın giyeceğim, kar var.” Ne önerirsin?', 'Mont', 'Keten gömlek', 'Sandalet'),
    q('Müşteri: “Düğüne gideceğim.” Ne önerirsin?', 'Takım elbise', 'Eşofman', 'Şort'),
    q('Ürün dar geldi, fişi yanında. Ne yaparsın?', 'Uygun bedenle değiştiririm', 'Görmezden gelirim', 'Fişi yırtarım'),
    q('Müşteri: “Maça gideceğim.” Ne önerirsin?', 'Bordo-beyaz atkı', 'Kravat', 'Terlik'),
    q('İki müşteri aynı anda soru sordu.', 'Sırayla, ikisiyle de ilgilenirim', 'İkisini de bırakırım', 'Yalnız kalabalık olana bakarım'),
    q('Müşteri fiyatı pahalı buldu. Ne yaparsın?', 'Uygun bir seçenek gösteririm', 'Tartışırım', 'Kapıyı gösteririm'),
    q('Kasada fiyat etiketten yüksek çıktı.', 'Etiketteki fiyatı uygularım', 'Yükseğini alırım', 'Etiketi saklarım'),
    q('Vitrin en iyi nasıl olur?', 'Sade, temiz, mevsime uygun', 'Dağınık', 'Karanlık'),
  ],
}

export type Task =
  | { k: 'order'; who: string; say: string; goods: Good[]; want: Record<string, number>; time: number }
  | { k: 'quiz'; who: string; say: string; opts: string[]; a: number; time: number }
  | { k: 'timing'; who: string; say: string; lo: number; w: number; speed: number; time: number }

const pick = <T,>(l: readonly T[]) => l[Math.floor(Math.random() * l.length)]
const shuffle = <T,>(l: T[]) => {
  for (let i = l.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[l[i], l[j]] = [l[j], l[i]]
  }
  return l
}
export const tl = (n: number) => '₺' + Math.round(n).toLocaleString('tr-TR')

const CUST = ['Ayşe Hanım', 'Mehmet Amca', 'Zeynep', 'Hasan Abi', 'Fatma Teyze', 'Emre', 'Elif', 'Yusuf Dayı', 'Merve', 'Ali Usta', 'Büşra', 'Hüseyin Bey', 'Selin', 'Kemal Amca']
const ASK = ['Kolay gelsin! %', 'Selam gakgoş, %', 'Hayırlı işler. %', 'Bana %', 'Acelem var: %']
const opts = (a: string, w: string[]) => {
  const o = shuffle([a, ...w])
  return { opts: o, a: o.indexOf(a) }
}

/** goods in the shape the customer says them: "2 çay, 1 simit lütfen" */
export function orderTask(goods: Good[], most = 3): Extract<Task, { k: 'order' }> {
  const l = shuffle([...goods]).slice(0, 1 + Math.floor(Math.random() * Math.min(3, goods.length)))
  const want: Record<string, number> = {}
  for (const i of l) want[i.id] = 1 + Math.floor(Math.random() * most)
  const txt = l.map((i) => `${want[i.id]} ${i.n.toLocaleLowerCase('tr-TR')}`).join(', ')
  const s = pick(ASK).replace('%', txt) + ' alayım.'
  return { k: 'order', who: pick(CUST), say: s[0].toLocaleUpperCase('tr-TR') + s.slice(1), goods, want, time: 11 + l.length * 4 }
}
function changeTask(): Task {
  const bill = 15 + 5 * Math.floor(Math.random() * 90)
  const note = [50, 100, 200, 500, 1000].find((n) => n > bill) ?? 1000
  const c = note - bill
  const near = shuffle([c + 10, c - 10, c + 50, c + 5, c + 100].filter((v) => v > 0 && v !== c)).slice(0, 2)
  return { k: 'quiz', who: pick(CUST), say: `Hesap ${tl(bill)}. ${tl(note)} uzattı. Para üstü kaç lira?`, ...opts(tl(c), near.map(tl)), time: 16 }
}
function sumTask(): Task {
  const a = 6 + Math.floor(Math.random() * 30),
    b = 3 + Math.floor(Math.random() * 9)
  const mul = Math.random() < 0.5
  const r = mul ? a * b : a * 7 - b
  return { k: 'quiz', who: 'Öğrenci', say: mul ? `Öğretmenim, ${a} × ${b} kaç eder?` : `Öğretmenim, ${a * 7} − ${b} kaç eder?`, ...opts(String(r), [String(r + 10), String(Math.max(1, r - (b % 2 ? 2 : 3)))]), time: 20 }
}
const TIMING: Record<string, string[]> = {
  firinci: ['Ekmek kızarıyor, tam zamanında çıkar!', 'Peynirli ekmeğin altı pişti mi? Yeşilde çek!'],
  asci: ['Köfteyi yanmadan çevir!', 'Pilavın altını tam vaktinde kapat!'],
  usta: ['Cıvatayı tam tork değerinde bırak!', 'Motor ayarını yeşilde tut!'],
  pompaci: ['Depoyu taşırmadan dur!', 'Tam istenen litrede bırak!'],
  teknisyen: ['Lehimi tam ısıda yap!', 'Ekranı yeşilde yerine oturt!'],
  yazilim: ['Yeni sürümü trafik sakinken yayına al!', 'Sunucu yükünü yeşilde tut!'],
  hemsire: ['Serumun hızını doğru ayarla!', 'Tansiyon aletini doğru yerde durdur!'],
}
export function makeTask(job: JobDef, kind: TaskKind, used: Set<string>, goods: Good[]): Task {
  if (kind === 'order') return orderTask(goods)
  if (kind === 'change') return changeTask()
  if (kind === 'timing') return { k: 'timing', who: job.n, say: pick(TIMING[job.id] ?? ['Tam zamanında dur!']), lo: 0.2 + Math.random() * 0.5, w: 0.13 + Math.random() * 0.06, speed: 0.75 + Math.random() * 0.45, time: 12 }
  if (kind === 'genel' && job.id === 'ogretmen' && Math.random() < 0.4) return sumTask()
  return quizTask(kind, used, job.id === 'ogretmen' ? 'Öğrenci' : undefined)
}
export function quizTask(sub: Subject, used: Set<string>, who = 'Soru'): Task {
  const pool = QUIZ[sub].filter((i) => !used.has(i.q))
  const i = pick(pool.length ? pool : QUIZ[sub])
  used.add(i.q)
  return { k: 'quiz', who, say: i.q, ...opts(i.a, i.w), time: 20 }
}
export const JOB_GOODS: Record<string, Good[]> = {
  garson: BIZ.find((b) => b.id === 'lokanta')!.goods,
  asci: BIZ.find((b) => b.id === 'lokanta')!.goods,
  kasiyer: BIZ.find((b) => b.id === 'bakkal')!.goods,
  satis: BIZ.find((b) => b.id === 'giyim')!.goods,
  teknodanisman: [g('kulaklik', 'Kulaklık', 900, 600), g('kablo', 'Şarj kablosu', 250, 120), g('mouse', 'Kablosuz fare', 600, 380), g('usb', 'USB bellek', 350, 220)],
  kalfa: BIZ.find((b) => b.id === 'eczane')!.goods,
}
export const WORKERS = ['Ahmet', 'Mustafa', 'Hatice', 'Emine', 'Murat', 'Derya', 'Serkan', 'Gül', 'Oğuz', 'Nurcan', 'Halil', 'Sevgi', 'Cemal', 'Yasemin']
