export type ShopKind = 'pharmacy' | 'market' | 'bakery' | 'cafe' | 'restaurant' | 'bank' | 'clothes' | 'fuel' | 'garage' | 'mall' | 'vendor' | 'fan' | 'fence'

export type Effect =
  | { t: 'boost'; s: number } // faster running for s seconds
  | { t: 'fuel'; l: number } // litres of fuel in the car
  | { t: 'repair'; hp: number }
  | { t: 'shirt'; c: string }
  | { t: 'bank'; d: number } // +deposit / -withdraw (Infinity = all)
  | { t: 'time'; h: number } // hours pass (cinema)
  | { t: 'heat'; d: number } // lowers the wanted level
  | { t: 'weapon'; id: 'smg' | 'shotgun' | 'rpg' }
  | { t: 'ammo'; id: 'pistol' | 'smg' | 'shotgun' | 'rpg' }
  | { t: 'armor' }
  | { t: 'heal' }
  | { t: 'food'; s: number; hp: number } // regional food: health and stamina
  | { t: 'kit'; k: number } // Elazığspor shirt
  | { t: 'none'; msg: string }

export interface Item {
  id: string
  n: string
  d: string
  p: number
  fx: Effect
}

const water: Item = { id: 'su', n: 'Su 0,5 L', d: '20 sn hızlı koşu', p: 8, fx: { t: 'boost', s: 20 } }
const choc: Item = { id: 'cikolata', n: 'Çikolata', d: '60 sn hızlı koşu', p: 25, fx: { t: 'boost', s: 60 } }
const energy: Item = { id: 'enerji', n: 'Enerji içeceği', d: '2 dk hızlı koşu', p: 45, fx: { t: 'boost', s: 120 } }
const jerry: Item = { id: 'bidon', n: 'Yakıt bidonu · 5 L', d: 'Arabaya 5 litre yakıt', p: 230, fx: { t: 'fuel', l: 5 } }
const spray: Item = { id: 'sprey', n: 'Tamir spreyi', d: 'Aracı %20 onarır', p: 180, fx: { t: 'repair', hp: 20 } }

const food = (id: string, n: string, d: string, p: number, s: number, hp: number): Item => ({ id, n, d: `${d} · can +${hp}`, p, fx: { t: 'food', s, hp } })

/** dishes, sweets and drinks of Elazığ and Harput */
export const REGIONAL: Record<string, Item> = {
  harputkofte: food('harputkofte', 'Harput köftesi', 'Bulgurlu, reyhanlı, salçalı suda', 220, 240, 45),
  iclikofte: food('iclikofte', 'İçli köfte', 'Cevizli kıymalı, el açması', 90, 120, 25),
  ciger: food('ciger', 'Ciğer dürüm', 'Közde, bol sumaklı soğanlı', 160, 180, 35),
  kellecos: food('kellecos', 'Kelecoş', 'Tandır ekmeği, kavurma, keş yoğurdu', 190, 240, 40),
  sirin: food('sirin', 'Sırın', 'Yufka rulosu, sarımsaklı yoğurt, tereyağı', 150, 200, 35),
  kofikdolma: food('kofikdolma', 'Kofik dolması', 'Kurutulmuş patlıcan ve biber dolması', 170, 200, 35),
  lobik: food('lobik', 'Lobik çorbası', 'Kuru börülceli yöre çorbası', 80, 120, 25),
  gomme: food('gomme', 'Gömme', 'Külde pişen kavurmalı ekmek', 140, 180, 30),
  patila: food('patila', 'Patila', 'Sacda ince hamur, tereyağlı', 70, 90, 18),
  peynirliekmek: food('peynirliekmek', 'Peynirli ekmek', 'Taş fırından, tulum peynirli', 75, 100, 20),
  orcik: food('orcik', 'Orcik', 'Üzüm şırasına batırılmış ceviz sucuğu', 120, 150, 20),
  pestil: food('pestil', 'Dut pestili', 'Harput dutundan', 80, 110, 14),
  leblebi: food('leblebi', 'Ağın leblebisi', 'Çıtır çıtır, kavrulmuş', 50, 60, 8),
  dilimdolma: food('dilimdolma', 'Cevizli ev baklavası', 'El açması, bol şerbetli', 110, 150, 18),
  tasekmegi: food('tasekmegi', 'Taş ekmeği tatlısı', 'Cevizli, şerbetli sac ekmeği', 95, 140, 18),
  dolanger: food('dolanger', 'Dolanger', 'Cevizli dolama tatlısı', 100, 150, 18),
  sutlu: food('sutlu', 'Sütlaç', 'Fırında, üstü kızarmış', 85, 110, 15),
  cedene: food('cedene', 'Çedene kahvesi', 'Menengiçten, sütlü, közde', 70, 120, 10),
  uzumsuyu: food('uzumsuyu', 'Öküzgözü üzüm suyu', 'Elazığ bağlarından', 60, 80, 10),
  ayran: food('ayran', 'Yayık ayranı', 'Köpüklü, buz gibi', 30, 30, 6),
  cay: food('cay', 'Demli çay', 'İnce belli bardakta', 15, 30, 4),
}

export const FAN_ITEMS: Item[] = [
  { id: 'kit0', n: 'Elazığspor iç saha forması', d: 'Bordo-beyaz çubuklu · 23 numara', p: 850, fx: { t: 'kit', k: 0 } },
  { id: 'kit1', n: 'Elazığspor deplasman forması', d: 'Beyaz, göğsü bordo bantlı', p: 850, fx: { t: 'kit', k: 1 } },
  { id: 'kit2', n: 'Elazığspor üçüncü forma', d: 'Siyah, bordo şeritli', p: 900, fx: { t: 'kit', k: 2 } },
  { id: 'atki', n: 'Bordo-beyaz atkı', d: 'Tribün ateşi · 3 dk hızlı koşu', p: 220, fx: { t: 'boost', s: 180 } },
  { id: 'esofman', n: 'Bordo eşofman üstü', d: 'Yeni görünüm', p: 640, fx: { t: 'shirt', c: '#6d1429' } },
  { id: 'top', n: 'İmzalı futbol topu', d: 'Vitrinin en güzel köşesine', p: 480, fx: { t: 'none', msg: 'İmzalı topu aldın · haydi Elazığspor!' } },
]

export const CATALOG: Record<ShopKind, Item[]> = {
  market: [water, choc, energy, jerry, spray],
  fuel: [water, energy, { id: 'simit', n: 'Simit', d: '30 sn hızlı koşu', p: 15, fx: { t: 'boost', s: 30 } }, jerry, spray],
  pharmacy: [
    { id: 'vitc', n: 'C vitamini', d: '90 sn hızlı koşu', p: 55, fx: { t: 'boost', s: 90 } },
    { id: 'agri', n: 'Ağrı kesici', d: 'Başın ağrımıyor artık', p: 35, fx: { t: 'none', msg: 'Ağrı kesici aldın · iyi geçsin' } },
    { id: 'kolonya', n: 'Limon kolonyası', d: 'Güzel kokarsın', p: 30, fx: { t: 'none', msg: 'Kolonya sıktın · limon kokuyorsun' } },
    { id: 'kit', n: 'Araç ilk yardım seti', d: 'Aracı %30 onarır', p: 260, fx: { t: 'repair', hp: 30 } },
  ],
  bakery: [
    { id: 'simit', n: 'Simit', d: '30 sn hızlı koşu', p: 12, fx: { t: 'boost', s: 30 } },
    { id: 'pogaca', n: 'Poğaça', d: '45 sn hızlı koşu', p: 18, fx: { t: 'boost', s: 45 } },
    { id: 'ekmek', n: 'Sıcak ekmek', d: 'Taptaze', p: 10, fx: { t: 'none', msg: 'Sıcak ekmeğin kokusu ne güzel' } },
    REGIONAL.peynirliekmek,
    REGIONAL.gomme,
    REGIONAL.patila,
    REGIONAL.tasekmegi,
    { id: 'baklava', n: 'Baklava dilimi', d: '2,5 dk hızlı koşu', p: 90, fx: { t: 'boost', s: 150 } },
  ],
  cafe: [
    { id: 'cay', n: 'Çay', d: '30 sn hızlı koşu', p: 15, fx: { t: 'boost', s: 30 } },
    { id: 'kahve', n: 'Türk kahvesi', d: '90 sn hızlı koşu', p: 55, fx: { t: 'boost', s: 90 } },
    REGIONAL.cedene,
    REGIONAL.orcik,
    REGIONAL.dolanger,
    { id: 'tost', n: 'Karışık tost', d: '2 dk hızlı koşu', p: 120, fx: { t: 'boost', s: 120 } },
  ],
  restaurant: [
    { id: 'ayran', n: 'Ayran', d: '20 sn hızlı koşu', p: 20, fx: { t: 'boost', s: 20 } },
    { id: 'corba', n: 'Mercimek çorbası', d: '90 sn hızlı koşu', p: 90, fx: { t: 'boost', s: 90 } },
    { id: 'doner', n: 'Döner', d: '3 dk hızlı koşu', p: 190, fx: { t: 'boost', s: 180 } },
    REGIONAL.harputkofte,
    REGIONAL.iclikofte,
    REGIONAL.kellecos,
    REGIONAL.sirin,
    REGIONAL.kofikdolma,
    REGIONAL.lobik,
    REGIONAL.dolanger,
    REGIONAL.tasekmegi,
  ],
  bank: [
    { id: 'dep1', n: '₺1.000 yatır', d: 'Hesabına para yatır', p: 0, fx: { t: 'bank', d: 1000 } },
    { id: 'dep5', n: '₺5.000 yatır', d: 'Hesabına para yatır', p: 0, fx: { t: 'bank', d: 5000 } },
    { id: 'depall', n: 'Hepsini yatır', d: 'Tüm nakdini yatır', p: 0, fx: { t: 'bank', d: Infinity } },
    { id: 'wd1', n: '₺1.000 çek', d: 'Hesabından para çek', p: 0, fx: { t: 'bank', d: -1000 } },
    { id: 'wdall', n: 'Hepsini çek', d: 'Tüm bakiyeni çek', p: 0, fx: { t: 'bank', d: -Infinity } },
  ],
  garage: [],
  mall: [],
  vendor: [],
  fan: FAN_ITEMS,
  fence: [],
  clothes: [
    { id: 'mavi', n: 'Mavi ceket', d: 'Yeni görünüm', p: 450, fx: { t: 'shirt', c: '#2f5d8a' } },
    { id: 'kirmizi', n: 'Kırmızı tişört', d: 'Yeni görünüm', p: 300, fx: { t: 'shirt', c: '#c0392b' } },
    { id: 'mont', n: 'Siyah mont', d: 'Yeni görünüm', p: 600, fx: { t: 'shirt', c: '#1b1c20' } },
    { id: 'yesil', n: 'Yeşil gömlek', d: 'Yeni görünüm', p: 350, fx: { t: 'shirt', c: '#3d7a5a' } },
  ],
}

export const ROLE: Record<ShopKind, string> = {
  pharmacy: 'Eczacı',
  market: 'Kasiyer',
  bakery: 'Fırıncı',
  cafe: 'Garson',
  restaurant: 'Garson',
  bank: 'Gişe memuru',
  clothes: 'Satış danışmanı',
  fuel: 'Pompacı',
  garage: 'Garaj sorumlusu',
  mall: 'Güvenlik görevlisi',
  vendor: 'Seyyar satıcı',
  fan: 'Mağaza görevlisi',
  fence: 'Emanetçi',
}

export const GREET: Record<ShopKind, string[]> = {
  pharmacy: ['Hoş geldiniz, nasıl yardımcı olabilirim?', 'Buyurun, ne lazımdı?'],
  market: ['Hoş geldin! Poşet ister misin?', 'Buyur abi, bir şey lazım mı?'],
  bakery: ['Fırından yeni çıktı, buyur!', 'Simit sıcak sıcak, buyurun.'],
  cafe: ['Hoş geldin, çayın demli!', 'Buyur, ne içersin?'],
  restaurant: ['Hoş geldiniz, menü hazır.', 'Köftemiz meşhurdur, buyurun.'],
  bank: ['Hoş geldiniz, işleminiz nedir?', 'Sıra numaranızı aldınız mı?'],
  clothes: ['Hoş geldiniz, beden lazım mı?', 'Yeni sezon geldi, bakın.'],
  garage: ['Hoş geldin, arabanı seç.', 'Garajımızda her model var.'],
  fuel: ['Hoş geldin, depoyu dolduralım mı?', 'Buyur abi, ne lazım?'],
  mall: ['Hoş geldiniz.'],
  vendor: ['Buyur gakgoş!'],
  fan: ['Hoş geldin gakgoş, yeni sezon formaları geldi!', 'Bordo-beyaz sana çok yakışır.'],
  fence: ['Nereden geldi diye sormam. Göster bakalım.', 'Temiz mal alırım, temiz para veririm.'],
}

export const TALK = [
  'Merhaba! Elazığ’a hoş geldin.',
  'Harput’a çıktın mı hiç? Manzarası müthiş.',
  'Bugün hava güzel, değil mi?',
  'Fırat Üniversitesi şu tarafta, yolu sorarsan tarif ederim.',
  'Şehir merkezi bugün çok kalabalık.',
  'Köfte yemeden gitme, Elazığ köftesi meşhurdur.',
  'Kış gelmeden Hazar Gölü’ne git, değer.',
  'Arabayı yavaş sür, yaya geçidi var.',
  'Eczane tam şurada, nöbetçi olanı sor.',
  'Çay içtin mi? Demlik hep hazır.',
]

export const FIRST = ['Ahmet', 'Mehmet', 'Mustafa', 'Ali', 'Hasan', 'Hüseyin', 'Emre', 'Burak', 'Ayşe', 'Fatma', 'Zeynep', 'Elif', 'Esra', 'Merve', 'Selin', 'Büşra', 'Yusuf', 'Kerem', 'Can', 'Deniz']
export const LAST = ['Yılmaz', 'Kaya', 'Demir', 'Çelik', 'Şahin', 'Yıldız', 'Aydın', 'Öztürk', 'Arslan', 'Doğan', 'Kılıç', 'Aslan', 'Çetin', 'Koç', 'Kurt']
