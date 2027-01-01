export interface Stats {
  missions: number
  trips: number
  sleeps: number
  homeVisits: number
  talks: number
  buys: number
  carsBought: number
  km: number
  /** days out with family or friends */
  outings: number
}

export const newStats = (): Stats => ({ missions: 0, trips: 0, sleeps: 0, homeVisits: 0, talks: 0, buys: 0, carsBought: 0, km: 0, outings: 0 })

export interface Chapter {
  title: string
  intro: string
  goal: string
  need: number
  value: (s: Stats, rating: number) => number
  reward: number
  outro: string
}

export const CHAPTERS: Chapter[] = [
  { title: 'Yeni Şehir', intro: 'Elazığ’a taşındın. Cebinde az para, önünde koca bir şehir var. Önce ilk işini yap.', goal: 'Telefondan 1 görev tamamla', need: 1, value: (s) => s.missions, reward: 300, outro: 'İlk kazancın cebinde. Şehir seni tanımaya başladı.' },
  { title: 'Kaya Apartmanı', intro: 'Belediyenin ilerisindeki Kaya Apartmanı artık evin. Anahtarı eline al.', goal: 'Evine gir (E, ev kapısında)', need: 1, value: (s) => s.homeVisits, reward: 200, outro: 'Küçük ama sıcak. Burası senin üssün.' },
  { title: 'Esnafla Tanış', intro: 'Mahallede tanıdık yüz lazım. Bakkala, eczaneye, kafeye uğra.', goal: 'Dükkânlardan 3 alışveriş yap', need: 3, value: (s) => s.buys, reward: 250, outro: 'Artık esnaf seni "komşu" diye çağırıyor.' },
  { title: 'Uzun Bir Gün', intro: 'Yorgunsun. Evde yatağa uzanmanın vakti geldi.', goal: 'Evinde uyu (E, yatakta)', need: 1, value: (s) => s.sleeps, reward: 200, outro: 'Sabah taptaze uyandın. Şehir seni bekliyor.' },
  { title: 'Martı TAG’de İlk Gün', intro: 'Şehirde taksiye çok talep var. Martı TAG ile yolcu taşı.', goal: '3 taksi yolculuğu yap', need: 3, value: (s) => s.trips, reward: 600, outro: 'Yolcular memnun. Puanın yükseliyor.' },
  { title: 'Araba Merakı', intro: 'Şehir Garajı’nda hayalindeki araba seni bekliyor. Haritada turuncu Galeri işaretini ara.', goal: 'Galeriden 1 araç satın al', need: 1, value: (s) => s.carsBought, reward: 500, outro: 'Anahtar teslim. Yeni arabayla yollar başka güzel.' },
  { title: 'Harput Turu', intro: 'Bir şehri tanımanın en iyi yolu sürmek. Elazığ’ın sokaklarını arşınla.', goal: 'Toplam 25 km sür', need: 25, value: (s) => Math.floor(s.km), reward: 800, outro: 'Harput’tan Sürsürü’ye, her sokağı biliyorsun.' },
  { title: 'Şehrin Taksicisi', intro: 'Herkes seni tanıyor. Martı TAG’in en iyi şoförü olma zamanı.', goal: '15 yolculuk ve 4.5+ puan', need: 15, value: (s, r) => (r >= 4.5 ? s.trips : Math.min(s.trips, 14)), reward: 2000, outro: 'Elazığ artık senin şehrin. Hikâye burada bitmiyor: yollar hâlâ seni bekliyor.' },
]

export interface GoalCtx {
  stats: Stats
  money: number
  owned: number
  tuned: number // best total upgrade levels on one car
  rating: number
  trips: number
  shifts: number
  dips: number
  homes: number
  biz: number
}
export interface Goal {
  id: string
  name: string
  need: number
  value: (c: GoalCtx) => number
  reward: number
}
export const GOALS: Goal[] = [
  { id: 'rich1', name: '₺25.000 biriktir', need: 25000, value: (c) => c.money, reward: 1000 },
  { id: 'rich2', name: '₺100.000 biriktir', need: 100000, value: (c) => c.money, reward: 5000 },
  { id: 'cars5', name: '5 araca sahip ol', need: 5, value: (c) => c.owned, reward: 2000 },
  { id: 'cars10', name: '10 araca sahip ol', need: 10, value: (c) => c.owned, reward: 6000 },
  { id: 'tune', name: 'Bir aracı 12 seviye modifiye et', need: 12, value: (c) => c.tuned, reward: 3000 },
  { id: 'taxi50', name: '50 taksi yolculuğu', need: 50, value: (c) => c.trips, reward: 4000 },
  { id: 'km200', name: '200 km sür', need: 200, value: (c) => Math.floor(c.stats.km), reward: 3000 },
  { id: 'shop30', name: 'Esnaftan 30 alışveriş yap', need: 30, value: (c) => c.stats.buys, reward: 1500 },
  { id: 'outing5', name: 'Ailenle, arkadaşlarınla 5 kez gez', need: 5, value: (c) => c.stats.outings, reward: 1500 },
  { id: 'work1', name: 'İlk maaşını al', need: 1, value: (c) => c.shifts, reward: 1000 },
  { id: 'work20', name: '20 vardiya çalış', need: 20, value: (c) => c.shifts, reward: 10000 },
  { id: 'dip1', name: 'Bir okulu bitir', need: 1, value: (c) => c.dips, reward: 5000 },
  { id: 'biz1', name: 'Kendi dükkânını aç', need: 1, value: (c) => c.biz, reward: 15000 },
  { id: 'biz3', name: '3 işletmen olsun', need: 3, value: (c) => c.biz, reward: 50000 },
  { id: 'home1', name: 'Ev satın al', need: 1, value: (c) => c.homes, reward: 20000 },
  { id: 'sleep10', name: '10 gece uyu', need: 10, value: (c) => c.stats.sleeps, reward: 1000 },
]
