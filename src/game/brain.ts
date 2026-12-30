/**
 * What the people of the city think and say. The talking happens on the player's own machine; only a question about the world
 * ("kuantum nedir") may be handed on as `look`, for the engine to look up in Wikipedia. A sentence is folded to plain letters, matched against stems (Turkish piles its
 * endings onto the word, so a stem is enough) with room for typing errors, and answered out of what the person knows:
 * who they are, what was said before, the hour, the weather, the match, the state of the player.
 */

import { choose, clauses, hash, knows, learn, mi, mirror, sum, today, type Tense } from './language'
import { SERIOUS, SMALLTALK, type Small } from './smalltalk'
import { SENSE } from './sense'
import { Learned, STUDY, subject, wonders, type Found } from './learn'
import { ASIDE, between, HALF } from './kintalk'
import { ABOUT, about, agree, FOLK, HELLO, NAMED, OWN, together, wish, type Folk, type Kin, type Pal, type Plan, type Who } from './pals'

export interface Scene {
  hour: number
  rain: boolean
  snow: boolean
  stars: number
  money: number
  hp: number
  armed: boolean
  car: string
  carHp: number
  fuel: number
  electric: boolean
  district: string
  road: string
  /** inside the grandparents' flat */
  flat: boolean
  /** next match, in words */
  match: string
  mission: string
  find(q: string): Place | null
  /** where the family and the friends are */
  folk?: Folk
}
export interface Place {
  name: string
  x: number
  z: number
  dist: number
  dir: string
}
export type Act = { t: 'way'; p: Place } | { t: 'heal'; v: number; food: string } | { t: 'money'; v: number } | { t: 'flee' } | { t: 'bye' } | { t: 'cheer' } | { t: 'come' } | { t: 'stay' } | { t: 'plan'; what: Plan; p?: Place }
export interface Reply {
  text: string
  act?: Act
  /** a question about the world that is worth looking up; `text` is what is said if nothing is found */
  look?: string
  src?: { title: string; url: string }
}
export type { Kin }
type Trait = 'neseli' | 'huysuz' | 'sakin' | 'konuskan'
export interface Mind {
  name: string
  kin?: Kin
  /** one of the player's own family or friends */
  pal?: Pal
  female: boolean
  old: boolean
  job: string
  trait: Trait
  fan: boolean
  bond: number
  used: Set<string>
  topic: string
  ask: string
  turns: number
  met: number
  last: string
  tale: number
  part: number
  riddle: number
  asked: Set<string>
  /** the player's last words, folded */
  heard: string
  /** the last answer came out of real understanding */
  sure: boolean
  /** what the player said last, and what it was taken for */
  prev: string
  took: string
  /** the sentence that is being cleared up or taught */
  q: string
  /** a sentence nobody understood */
  miss: string
}
interface Memory {
  you: string
  bond: Record<Kin, number>
  met: Record<Kin, number>
  gift: string
  facts: Record<string, string>
  /** a few things the player told the grandparents, word for word */
  said: string[]
}
export interface Line {
  kin: Who
  text: string
}

const STORE = 'elazig:tanidik'
const MAP: Record<string, string> = { ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u', â: 'a', î: 'i', û: 'u' }
export const fold = (s: string) =>
  s
    .toLocaleLowerCase('tr')
    .replace(/[çğıöşüâîû]/g, (c) => MAP[c])
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
const pick = <T>(l: readonly T[]): T => l[Math.floor(Math.random() * l.length)]

/** at most one letter wrong, missing or too many */
function close(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false
  let i = 0,
    j = 0,
    e = 0
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      i++
      j++
      continue
    }
    if (++e > 1) return false
    if (a[i + 1] === b[j] && a[i] === b[j + 1]) {
      i += 2
      j += 2
    } else if (a.length > b.length) i++
    else if (b.length > a.length) j++
    else {
      i++
      j++
    }
  }
  return e + (a.length - i) + (b.length - j) <= 1
}
/** how well a sentence fits a list of stems: "a b" phrase, "ab$" whole word, "abc" beginning of a word */
function fit(text: string, words: string[], keys: string[], typos = true): number {
  let s = 0
  for (const k of keys) {
    if (k.includes(' ')) {
      if ((' ' + text).includes(' ' + k)) s += 1.6 + k.length * 0.12
      continue
    }
    if (k.endsWith('$')) {
      if (words.includes(k.slice(0, -1))) s += 1.3 + k.length * 0.05
      continue
    }
    let b = 0
    for (const w of words) {
      if (w.startsWith(k)) b = Math.max(b, 1 + k.length * 0.12)
      else if (typos && k.length >= 6 && w[0] === k[0] && w.length >= k.length - 1 && (close(w.slice(0, k.length), k) || close(w.slice(0, k.length + 1), k) || close(w.slice(0, k.length - 1), k))) b = Math.max(b, 0.7 + k.length * 0.06)
    }
    s += b
  }
  return s
}

type Lines = string[]
interface Intent {
  id: string
  k: string[]
  any: Lines | ((m: Mind, c: Scene) => Lines)
  suna?: Lines | ((m: Mind, c: Scene) => Lines)
  mehmet?: Lines | ((m: Mind, c: Scene) => Lines)
  bond?: number
}
// "text|x" also asks the question x; the next answer is read with it in mind

const INTENTS: Intent[] = [
  {
    id: 'selam',
    k: ['merhaba', 'selam', 'meraba', 'gunaydin', 'iyi gunler', 'iyi aksamlar', 'iyi geceler', 'hey$', 'alo$', 'slm$', 'mrb$', 'naber$', 'hosbulduk', 'hos bulduk', 'sa$'],
    any: ['Aleykümselam {h}, buyur.', 'Merhaba {h}, {gun}! Nasılsın?|nasil', '{gun} {h}. Bir şey mi soracaktın?', 'Selam {h}! Hayırdır, yol mu arıyorsun?|yol'],
    suna: ['Hoş geldin {h}, {gun}! Nasılsın, iyi misin?|nasil', 'Oy {h}, gözüm yollarda kaldı. Aç mısın?|ac', 'Aleykümselam {h}. Gel yanıma, bir göreyim seni. Nasılsın?|nasil'],
    mehmet: ['Aleykümselam {h}. Gel otur hele, çay içer misin?|cay', 'Ooo {h}, hoş geldin! Nasıl gidiyor işler?|nasil', '{gun} {h}. Babaannen de demin seni soruyordu.'],
  },
  {
    id: 'nasilsin',
    k: ['nasilsin', 'nasilsiniz', 'naber', 'ne haber', 'ne var ne yok', 'iyi misin', 'keyfin', 'nasil gidiyor', 'halin', 'ne yapiyorsun', 'napiyorsun', 'napiyon', 'nabiyon', 'ne ediyorsun', 'neydiyon'],
    any: (m, c) => [
      m.trait === 'huysuz' ? 'Nasıl olayım, fatura derdi işte. Sen nasılsın?|nasil' : 'Çok şükür {h}, iyiyim. Sen nasılsın?|nasil',
      `${m.job}${ek(m.job)}, koşturuyoruz işte. Senden ne haber?|nasil`,
      c.rain ? 'Islandım ama iyiyim. Şemsiyeyi evde unutmuşum.' : c.snow ? 'Üşüyorum {h}, bir çay içsem kendime geleceğim.' : 'İyiyim, hava alıyorum. Bu şehirde yürümek de başka.',
    ],
    suna: ['İyiyim {h}, dizlerim biraz sızlıyor ama seni gördüm ya, geçti. Sen nasılsın?|nasil', 'Şükür {h}. Hamur açtım, çorba kaynattım, bir de camdan yolu gözledim.', 'Dedenle atışıyorduk yine, televizyonun sesini kısmıyor. Ama iyiyiz çok şükür.'],
    mehmet: ['Eh, yaş seksene dayandı {h}, bugün de ayaktayız çok şükür.', 'İyiyim {h}. Gazeteyi bitirdim, bulmacada bir kelime kaldı. Sen nasılsın?|nasil', 'Babaannen sağ olsun, tansiyon hapımı unutturmuyor. İyiyim.'],
  },
  {
    id: 'kimsin',
    k: ['adin ne', 'ismin', 'adiniz', 'kimsin', 'sen kim', 'kendini tanit', 'kendinden bahset', 'tanisalim', 'adin$', 'kimlerden'],
    any: ['Ben {ad}. {is} olarak çalışıyorum. Senin adın ne?|ad', '{ad} derler bana, {semt} tarafındanım. Sen kimsin?|ad'],
    suna: ['Suna babaannen ben {h}, beni de mi unuttun! Elli küsur yıldır şu Mehmet dedenle aynı sofraya oturuyoruz.', 'Suna’yım ben {h}. Harput’ta doğdum, bu şehre gelin indim.'],
    mehmet: ['Mehmet dedenim ben {h}. Kırk yıl direksiyon salladım bu yollarda, şimdi emeklilik.', 'Ben Mehmet, buraların eski şoförü. Keban yolunu gözüm kapalı bilirim.'],
  },
  {
    id: 'is',
    k: ['ne is yap', 'isin ne', 'meslek', 'nerede calis', 'calisiyor musun', 'ne isle'],
    any: ['{is} olarak çalışıyorum {h}. Peki sen ne iş yapıyorsun?|is', 'Yıllardır aynı iş: {is}. Yorucu ama ekmek parası.', 'Bak bu soruyu severim: {is}. Sen ne yapıyorsun?|is'],
    suna: ['Benim işim ev, sofra, bir de dedene laf yetiştirmek {h}.', 'Gençliğimde halı dokurdum, şimdi torunlara patik örüyorum.'],
    mehmet: ['Kırk sene kamyon, sonra dolmuş. Bir kere bile kırmızıda geçmedim.', 'Şofördüm {h}. Şimdi işim şu çayı soğutmadan içmek.'],
  },
  {
    id: 'yas',
    k: ['kac yasin', 'yasin kac', 'yasiniz', 'kac yas'],
    any: ['Yaşımı sorma {h}, ruhum genç.', 'Kimliktekini mi soruyorsun, hissettiğimi mi?'],
    suna: ['Kadına yaş sorulur mu {h}! Yetmiş altı oldum işte, kimseye deme.'],
    mehmet: ['Yetmiş dokuz {h}. Ama merdiveni hâlâ ikişer çıkarım, babaannene sor.'],
  },
  {
    id: 'saat',
    k: ['saat kac', 'saati', 'saat$'],
    any: ['Saat {saat} {h}.', 'Dur bakayım… {saat}.'],
    suna: (_m, c) => ['Duvar saatine bakayım… {saat} olmuş {h}.' + (c.hour > 22 || c.hour < 5 ? ' Bu saatte ne işin var ayakta?' : '')],
    mehmet: ['Köstekli saatim şaşmaz: {saat}.'],
  },
  {
    id: 'hava',
    k: ['hava', 'yagmur', 'kar yag', 'soguk', 'sicak', 'usud', 'gunes', 'semsiye'],
    any: (_m, c) => (c.rain ? ['Bardaktan boşanırcasına yağıyor {h}, yollar kaygan, yavaş git.', 'Bu yağmur çiftçiye yarar, bana da nezle.'] : c.snow ? ['Kar bastırdı! Harput yolu şimdi bembeyazdır.', 'Elazığ’ın karı kuru olur, üşütmez derler; inanma, üşütür.'] : c.hour > 20 || c.hour < 6 ? ['Gece serin olur burada, ceketsiz çıkma.', 'Gökyüzü açık, Harput’tan yıldızlar ne güzel görünür şimdi.'] : ['Hava güzel {h}, tam Hazar’a gitmelik.', 'Bugün hava mis. Yazın bir de kuru sıcağımızı gör!']),
    suna: (_m, c) => (c.rain || c.snow ? ['Üstünü sıkı giy {h}, yelek vereyim mi sana?', 'Bu havada çorba içilir. Islak ayakla durma öyle!'] : ['Hava güzel ama akşama serinler, ceketini al {h}.', 'Çamaşırı astım, çabuk kurur bu havada.']),
    mehmet: (_m, c) => (c.rain ? ['Yağmurda ilk on dakika en kaygan zamandır {h}. Takip mesafeni iki katına çıkar.'] : c.snow ? ['Karda ani fren yapma {h}, vitesle yavaşla.'] : ['Dizim sızlamıyorsa yağmur yok demektir. Bugün sızlamıyor.', 'Bu hava yol havası {h}. Eskiden olsa Sivrice’ye balığa giderdik.']),
  },
  {
    id: 'ac',
    k: ['aciktim', 'acim$', 'karnim ac', 'yemek', 'ne pisir', 'ne yap yemek', 'sofra', 'corba', 'kofte', 'doy', 'yiyecek', 'lokanta', 'restoran', 'orcik', 'sirin$', 'gomme', 'tatli', 'ne yenir', 'kahvalti'],
    any: ['Harput köftesi yemeden dönme {h}. Yanına da ayran.', 'Sırın dedin mi akan sular durur: yufka, yoğurt, tereyağı.', 'Orcik al, yolda yersin. Cevizi bol olanı seç. Lokanta mı arıyorsun?|lokanta', 'Kışın kellecoş, yazın gömme. Ama en güzeli evde yapılanı.'],
    suna: (_m, c) => (c.flat ? ['Otur {h}, içli köfte sıcacık. Yer misin?|ac', 'Sırın yaptım, üstüne tereyağı gezdirdim. Koyayım mı tabağına?|ac', 'Dolaptan orcik de çıkarırım. Önce çorba: içer misin?|ac'] : ['Orada durma {h}, yukarı gel de karnını doyurayım. Kapının zilini çal.', 'Harput köftesi yoğurdum, gel eve ye!']),
    mehmet: (_m, c) => (c.flat ? ['Babaannenin içli köftesini yemeden kalkma. Bir tabak getirsin mi?|ac', 'Çayın yanına Ağın leblebisi iyi gider {h}. Çay koyayım mı?|cay'] : ['Yukarı gel {h}, babaannen sofrayı kurdu.']),
  },
  {
    id: 'cay',
    k: ['cay$', 'cayi', 'cayin', 'cay ic', 'demli', 'kahve', 'su ver', 'susad'],
    any: ['Çaya hayır denmez {h}, ama şimdi işim var. Şu ilerideki kahvede demlisi olur.', 'Çayı tavşan kanı içeceksin, yoksa içmeyeceksin.', 'Bir çay borcun olsun {h}.'],
    suna: (_m, c) => (c.flat ? ['Hemen doldurayım {h}. Demli mi içersin?|cay'] : ['Çay ocakta, yukarı çık {h}!']),
    mehmet: (_m, c) => (c.flat ? ['Demlik hep hazır. Koyayım mı bir bardak?|cay', 'Şekeri kıtlama atarız biz {h}. İçer misin?|cay'] : ['Çay demledim, gel yukarı {h}. Zili çal yeter.']),
  },
  {
    id: 'aile',
    k: ['torun', 'cocuk', 'evli', 'karin$', 'kocan', 'anne', 'baba$', 'babam', 'kardes', 'ailen', 'sevgili', 'evlen'],
    any: ['İki çocuk var {h}, ikisi de telefondan başını kaldırmıyor.', 'Aile iyi çok şükür. Bayramda hepimiz toplanırız.', 'Bizim evde son sözü ben söylerim: “Peki canım.”', 'Kardeşim Almanya’da, her yaz gelir Hazar’a gider.'],
    suna: ['Üç çocuk büyüttüm {h}, hepsi başka şehirde. Bir tek sen gelip gidiyorsun.', 'Evlenecek yaşa geldin mi sen? Gözüm açık gitmesin!', 'Çeyiz sandığım hâlâ duruyor {h}, içinde sana da bir şey var.'],
    mehmet: ['Aile her şeyden önce gelir {h}. Yolun sonu hep eve çıkmalı.', 'Babaanneni ilk düğünde gördüm, çayda çıra oynuyordu. O gün bitti benim iş.'],
  },
  {
    id: 'suna',
    k: ['babaanne', 'suna', 'suna babaanne', 'hanimin'],
    any: ['Suna teyzeyi kim tanımaz? Mahallenin en güzel içli köftesi onundur.', 'Kaya Apartmanı’ndaki Suna teyze mi? Hep camdan el sallar.'],
    suna: ['Efendim {h}, buradayım, söyle.', 'Söyle {h}, babaannen dinliyor.'],
    mehmet: ['Babaannen mi? Mutfaktadır. Sesimi duymasın ama içli köftesi annemi geçti.', 'Elli dört yıllık hanım {h}. Bir gün küs yatmadık.'],
  },
  {
    id: 'mehmet',
    k: ['dede', 'mehmet', 'kocan nas', 'deden'],
    any: ['Mehmet amca eski şofördür, bütün şehir tanır.', 'O dede camdan herkese selam verir, ben de el sallarım.'],
    suna: ['Deden mi? Televizyonun karşısında uyur, “uyumuyorum, dinliyorum” der.', 'Mehmet gençken bir yakışıklıydı {h}, kamyonuyla mahalleye girdi mi herkes bakardı.'],
    mehmet: ['Buyur {h}, dedeni dinlemeye mi geldin?', 'Söyle aslanım, kulağım sende.'],
  },
  {
    id: 'harput',
    k: ['harput', 'kale', 'ulu cami', 'balak', 'arap baba', 'buzluk', 'egri minare', 'tarihi', 'gez', 'nereyi gor', 'nereye gid', 'turist'],
    any: ['Harput Kalesi’ne çık {h}, bütün ova ayağının altında. “Süt Kalesi” de derler.', 'Ulu Cami’nin minaresi eğridir, sekiz yüz yıldır da öyle durur.', 'Buzluk Mağarası’nı gördün mü? Yazın içi buz tutar. Gittin mi Harput’a?|harput', 'Balak Gazi’nin heykeli Harput’un girişinde seni karşılar.'],
    suna: ['Ben Harput’ta doğdum {h}. Evimizin damından bütün ova görünürdü.', 'Arap Baba’ya dua etmeye giderdik eskiden. Sen gittin mi Harput’a?|harput'],
    mehmet: ['Harput yolunu kamyonla kışın çıkardım {h}, zincirsiz! Sen yapma ama.', 'Kaleyi Urartular yapmış derler. Harcına süt katılmış diye anlatırdı dedem. Gittin mi sen?|harput'],
  },
  {
    id: 'hazar',
    k: ['hazar', 'gol$', 'golu', 'gole', 'sivrice', 'yuz', 'balik', 'plaj', 'keban', 'baraj', 'firat nehri'],
    any: ['Hazar Gölü yirmi küsur kilometre {h}, deniz gibi. Dibinde batık kent var.', 'Sivrice’de bir balık ye, gün batımını izle, gerisini unut.', 'Keban Barajı’nı gördün mü? Suyu bıraktılar mı yer titrer.'],
    suna: ['Hazar’a pikniğe giderdik, semaver kurardık {h}. Suyu soğuktur, terli girme!'],
    mehmet: ['Keban Barajı yapılırken az çimento taşımadım {h}. Yetmişli yılların başı.', 'Hazar’ın kıyı yolu virajlıdır, manzaraya dalıp direksiyonu bırakma.'],
  },
  {
    id: 'spor',
    k: ['elazigspor', 'elazig spor', 'mac', 'futbol', 'gol at', 'takim', 'stadyum', 'stat$', 'taraftar', 'tribun', 'bordo', 'lig$'],
    any: (m) => (m.fan ? ['Elazığspor bizim sevdamız {h}! Bordo beyaz! {mac}. Sen hangi takımlısın?|takim', '{mac}. Tribünde omuz omuza yapacağız, gel sen de!'] : ['Futboldan pek anlamam ama maç günü şehir bayram yeri olur. {mac}.', 'Bizim oğlan hasta Elazığsporlu. {mac}. Sen hangi takımlısın?|takim']),
    suna: ['Ben toptan anlamam {h}, ama Elazığspor yenilince deden iki gün konuşmuyor.', 'Dedene atkı ördüm bordo beyaz, onsuz maç izlemiyor.'],
    mehmet: ['1967’de kuruldu bu takım, ben o günü bilirim {h}! {mac}.', '{mac}. Radyodan dinlerim, kalbim televizyona dayanmıyor. Sen hangi takımlısın?|takim'],
  },
  {
    id: 'araba',
    k: ['araba', 'arac', 'motor$', 'lastik', 'fren', 'benzin', 'sarj', 'yakit', 'ioniq', 'sahin', 'surus', 'hiz', 'trafik', 'ehliyet', 'tamir'],
    any: (_m, c) => [c.carHp < 45 ? 'Senin {arac} epey hırpalanmış {h}, bir servise göster.' : 'Senin {arac} güzelmiş {h}, güle güle kullan.', 'Merkezde park yeri bulmak piyangodan zor.', c.fuel < 0.2 ? (c.electric ? 'Şarjın bitmek üzeredir, istasyona uğra.' : 'Yakıtın azalmış olmasın, istasyona uğra.') : 'Kavşakta korna çalan çok, yol veren az {h}.'],
    suna: ['O {arac} hızlı gidiyor {h}, yüreğim ağzıma geliyor. Yavaş sür!', 'Emniyet kemerini takıyorsun değil mi? Söz ver babaannene.'],
    mehmet: (_m, c) => [c.carHp < 45 ? '{arac} dökülüyor {h}! Kaportayı, freni bir ustaya göster.' : '{arac} sağlam araba. Yağına suyuna bak, o da sana bakar.', c.electric ? 'Elektrikli araba… Kaputu açıyorum, motor yok! Dünya değişti {h}.' : 'Motorun sesini dinle {h}, derdini sana söyler.', 'Virajdan önce yavaşlanır, virajda değil. Kırk yıllık tecrübe.'],
  },
  {
    id: 'para',
    k: ['para', 'harclik', 'borc', 'zengin', 'fakir', 'lira', 'maas', 'pahali'],
    any: (_m, c) => [c.money > 50000 ? 'Senin durumun iyi galiba {h}, bir çay ısmarlarsın artık.' : 'Para mı? Ben de arıyorum {h}. Bulursan haber et.', 'Taksicilik, kargo… Telefonundan görev al, iyi kazandırıyor.', 'Her şey pahalandı {h}, pazarda filem boş dönüyor.'],
  },
  {
    id: 'polis',
    k: ['polis', 'araniyor', 'hirsiz', 'cald', 'silah', 'suc', 'hapis', 'kavga', 'dov', 'oldur'],
    any: (_m, c) => (c.stars > 0 ? ['Polis seni arıyor {h}! Ben bir şey görmedim, sen de beni görmedin.', 'Siren sesleri senin için mi? Bir süre gözden kaybol.'] : ['Beladan uzak dur {h}, bu şehir sakin şehirdir.', 'Bak o işlere bulaşma. Mahallede herkes birbirini tanır.']),
    suna: (_m, c) => (c.stars > 0 ? ['Polisler seni mi arıyor {h}? Ben seni böyle mi büyüttüm! Eve gir, biraz uyu.', 'Tansiyonum çıktı {h}! Ne yaptın sen?'] : ['Haram lokma yeme {h}, helalinden kazan. Babaannenin tek isteği bu.', 'O silahı evime sokma! Sofraya silahla oturulmaz.']),
    mehmet: (_m, c) => (c.stars > 0 ? ['Kaçmakla bitmez {h}. Yatsın ortalık, sonra işini düzelt.'] : ['Yiğitlik yumrukta değil {h}, sözünde durmakta.', 'Ben bu yaşa kadar karakolun kapısından girmedim. Sen de girme.']),
  },
  {
    id: 'gorev',
    k: ['gorev', 'is var', 'ne yapay', 'ne yapsam', 'sikild', 'canim sikil', 'yardim', 'eglen'],
    any: (_m, c) => [c.mission ? `Senin “${c.mission}” işin yok muydu? Onu bitir önce.` : 'Telefonundan görev al {h}: taksi, kargo, ne ararsan.', 'Canın mı sıkıldı? Harput’a çık ya da Hazar’a sür, açılırsın.', 'Bir bilmece sorayım mı?|bilmece?'],
    suna: ['Sıkıldıysan gel fasulye ayıklayalım {h}. Olmadı bir bilmece sorayım mı?|bilmece?', 'Gençken can sıkıntısı mı olur! Anlatayım mı sana eski günleri?|hikaye'],
    mehmet: ['Tavla atalım mı desem, zarları babaannen sakladı. Bir hikâye anlatayım mı?|hikaye', 'Boş duranı Allah sevmez {h}. Bir bilmece sorayım mı?|bilmece?'],
  },
  {
    id: 'hikaye',
    k: ['hikaye', 'masal', 'anlat', 'eskiden', 'eski gunler', 'gencligin', 'ani$', 'anilar', 'hatira', 'gecmis', 'sizin zaman'],
    any: ['Eskiden bu caddede faytonlar vardı {h}, babam anlatırdı.', 'Şehrin adı önce Mamuretülaziz’di, sonra Elaziz, sonra Elazığ oldu.', '1937’de Atatürk geldiğinde bütün şehir sokağa dökülmüş, dedem anlatırdı.', '2020’deki depremde hepimiz sokaktaydık {h}. Komşuluğun ne olduğunu o gece gördüm.'],
  },
  { id: 'fikra', k: ['fikra', 'espri', 'saka', 'guldur', 'komik'], any: ['Adam doktora gitmiş: “Doktor bey, unutkanım.” “Ne zamandır?” “Ne, ne zamandır?”', 'Dolmuşçuya sormuşlar: “Kaç kişi alır bu araba?” “Sen bin, gerisini ben düşünürüm.”', 'Müşteri: “Çorbamda sinek var!” Garson: “Bağırma abi, herkes ister.”', 'Temel saatini neden buzluğa koymuş? Zamanı dondurmak için.'] },
  { id: 'bilmece', k: ['bilmece', 'bulmaca', 'oyun oyna'], any: ['Sorayım bakalım|bilmece?'] },
  {
    id: 'muzik',
    k: ['muzik', 'sarki', 'turku', 'cayda cira', 'oyun hava', 'halay', 'kursubasi', 'klarnet', 'radyo', 'dans'],
    any: ['Çayda Çıra bizim oyunumuz: ellerde mum, ortalık karanlık. Bir düğünde görmelisin.', 'Kürsübaşı gecelerinde maya, hoyrat okunur {h}. İçin titrer.', 'Klarnetsiz düğün mü olur burada!'],
    suna: ['Düğünümde Çayda Çıra oynadık {h}, mum elimi yaktı, sesimi çıkarmadım.'],
    mehmet: ['Enver Demirbağ okudu mu susacaksın {h}. Kamyonda kaseti sarardı, kalemle düzeltirdim.'],
  },
  { id: 'ozledim', k: ['ozled', 'seviyorum', 'canim babaanne', 'canim dede', 'iyi ki', 'opey', 'opuyorum', 'saril', 'elini'], bond: 2, any: ['Sağ ol {h}, içim ısındı.', 'Güzel söz söyleyen güzel duyar {h}.'], suna: ['Ben de seni {h}! Gel bir sarılayım. Kokunu özlemişim.', 'Gözümün nuru, iki gözüm. Allah seni başımızdan eksik etmesin.'], mehmet: ['Ben de seni {h}. Gözlerim doldu bak, toz kaçtı herhalde.', 'Elini öptürmem, gel sarılalım {h}.'] },
  { id: 'tesekkur', k: ['tesekkur', 'sagol', 'sag ol', 'eyvallah', 'tsk$', 'eline saglik', 'minnettar', 'allah razi'], bond: 1, any: ['Rica ederim {h}.', 'Eyvallah {h}, ne demek.', 'Lafı mı olur {h}.'], suna: ['Afiyet şifa olsun {h}.', 'Sen sağ ol {h}, varlığın yeter.'], mehmet: ['Sen sağ ol {h}. Büyükler boşuna mı var?'] },
  { id: 'ovgu', k: ['guzelsin', 'yakisikli', 'harika', 'supersin', 'cok iyi', 'mukemmel', 'aferin', 'helal', 'tatlisin'], bond: 1, any: ['Utandırma beni {h}!', 'Senin güzelliğin {h}.'], suna: ['Ay deli çocuk! Yanaklarım kızardı.'], mehmet: ['Eh, gençken bir de görecektin {h}.'] },
  { id: 'ozur', k: ['ozur', 'pardon', 'affet', 'kusura bakma', 'bagisla'], bond: 2, any: ['Olur öyle {h}, dert etme.', 'Tamam {h}, geçti gitti.'], suna: ['Ben sana darılır mıyım {h}? Geçti gitti.'], mehmet: ['Özür dilemek büyüklüktür {h}. Unuttum bile.'] },
  { id: 'kufur', k: ['aptal', 'salak', 'gerizekali', 'mal misin', 'mal$', 'defol', 'siktir', 'amk$', 'aq$', 'orospu', 'pic$', 'serefsiz', 'igrenc', 'nefret', 'cirkin', 'sus$', 'kes sesini', 'bunak', 'manyak', 'lan$', 'ahmak'], bond: -3, any: ['Ağzını topla! Ben sana saygısızlık etmedim.', 'Ayıp be {h}. Büyüklerin sana bunu mu öğretti?', 'Senin derdin benimle değil galiba. Yürü git işine.'], suna: ['O nasıl laf {h}! Ağzına biber sürerim bak.', 'Ben sana böyle mi öğrettim? Kırıldım şimdi.'], mehmet: ['Bu evde o lafı bir daha duymayayım {h}.', 'Büyüğünle konuşuyorsun, sözünü tart.'] },
  { id: 'deprem', k: ['deprem', 'sallan'], any: ['24 Ocak 2020… Unutur muyuz {h}. Çantam hâlâ kapının yanında.', 'Sivrice merkezliydi, 6,8. Allah bir daha göstermesin.'], suna: ['O gece dedenle dış kapının önünde sabahladık {h}. Komşular battaniye getirdi.'] },
  { id: 'saglik', k: ['hasta', 'agri', 'doktor', 'ilac', 'yaraland', 'tansiyon', 'basim agr'], any: (_m, c) => [c.hp < 50 ? 'Yüzün solmuş {h}, bir eczaneye uğra.|eczane' : 'Sağlık olsun {h}, gerisi boş.', 'Fırat Üniversitesi’nin hastanesi iyidir, orayı bir sor.'], suna: ['Nane limon kaynatayım sana {h}. Ateşin var mı bakayım?', 'Terli terli su içtin değil mi? Bilirim ben seni.'], mehmet: ['Doktor bana “yürü” dedi {h}, ben de salonda volta atıyorum.'] },
  { id: 'okul', k: ['okul', 'universite', 'sinav', 'ders', 'ogrenci', 'oku'], any: ['Fırat Üniversitesi 1975’te kuruldu, şehrin yarısı öğrenci artık.', 'Derslerini aksatma {h}, sonra pişman olursun.'], suna: ['Okuyacaksın {h}! Ben okuyamadım, içimde uktedir.'], mehmet: ['İlkokulu bitirdim, gerisini yollar öğretti {h}. Sen oku.'] },
  { id: 'dua', k: ['dua', 'allah', 'namaz', 'cami', 'bayram', 'ramazan', 'insallah'], any: ['İnşallah {h}, hayırlısı.', 'Allah gönlüne göre versin {h}.'], suna: ['Her namazda adını anıyorum {h}. Allah yolunu açık etsin.'], mehmet: ['Bayram namazından sonra ilk çayı burada içersin {h}, söz mü?'] },
  { id: 'gakgos', k: ['gakgo', 'gakgos', 'sive', 'lehce', 'elazigli'], any: ['Gakgo demek “kardeş, yiğit” demek burada. Sekiz köşe kasketi görürsen anla.', 'Biz “gadanı alam” deriz {h}: derdin bana gelsin demek.'], mehmet: ['Gakgoşun kasketi sekiz köşelidir {h}. Sözü bir, kapısı açık olur.'] },
  { id: 'yapay', k: ['yapay zeka', 'robot', 'bot$', 'gercek misin', 'program', 'bilgisayar', 'oyun mu', 'npc'], any: ['Robot mu? Ayaklarım bu kadar ağrıdığına göre değilim {h}.', 'Ben bu oyunun bir sakiniyim {h}. Sokağın dışını pek bilmem ama burayı iyi bilirim.'], suna: ['O ne demek {h}? Ben senin babaannenim, bir de bu oyunun içindeyim, o kadar.'], mehmet: ['Bilgisayarın içinde yaşıyorum diyorlar {h}. Çay buraya da geliyor, sorun yok.'] },
  { id: 'uyku', k: ['uyu', 'yorgun', 'uykum', 'dinlen'], any: ['Eve git de dinlen {h}. Kaya Apartmanı’nda değil mi evin?', 'Uykusuz direksiyona geçilmez {h}.'], suna: ['Git yat {h}, gözlerin kapanıyor. Yorganı üstüne çek.'], mehmet: ['Ben de şu koltukta biraz gözümü dinlendireyim {h}.'] },
  { id: 'gorusuruz', k: ['gorusuruz', 'hosca', 'hosca kal', 'gule gule', 'bay bay', 'bye$', 'bb$', 'kactim', 'gidiyorum', 'gitmem lazim', 'kendine iyi bak', 'allaha emanet'], any: ['Görüşürüz {h}, yolun açık olsun.', 'Hadi eyvallah {h}!', 'Kendine iyi bak {h}.'], suna: ['Güle güle {h}, arkandan su dökerim. Varınca haber et!', 'Allah’a emanet ol {h}. Yine gel, bekletme.'], mehmet: ['Yolun açık olsun {h}. Aynalarına bak, acele etme.'] },
]

/** "öğretmen" → "öğretmenim" */
function ek(job: string): string {
  const v = [...job.toLocaleLowerCase('tr')].filter((c) => 'aıoueiöü'.includes(c)).pop() ?? 'a'
  const h = 'aı'.includes(v) ? 'ı' : 'ei'.includes(v) ? 'i' : 'ou'.includes(v) ? 'u' : 'ü'
  return ('aıoueiöü'.includes(job[job.length - 1]) ? 'y' : '') + h + 'm'
}

const JOBS = ['öğretmen', 'hemşire', 'berber', 'fırıncı', 'öğrenci', 'terzi', 'muhasebeci', 'garson', 'elektrikçi', 'eczacı kalfası', 'kuyumcu', 'bağcı', 'mühendis', 'dolmuş şoförü', 'çiftçi', 'gazeteci', 'tezgâhtar']
const MEN = ['Ahmet', 'Mustafa', 'Ali', 'Hasan', 'Hüseyin', 'Emre', 'Burak', 'Yusuf', 'Can', 'Murat', 'Serkan', 'İbrahim', 'Ömer', 'Balak', 'Fırat']
const WOMEN = ['Ayşe', 'Fatma', 'Zeynep', 'Elif', 'Esra', 'Merve', 'Selin', 'Büşra', 'Hatice', 'Emine', 'Gülşen', 'Derya', 'Hazar', 'Sevda']
const LAST = ['Yılmaz', 'Kaya', 'Demir', 'Çelik', 'Şahin', 'Yıldız', 'Aydın', 'Öztürk', 'Arslan', 'Doğan', 'Kılıç', 'Çetin', 'Koç', 'Kurt']

const RIDDLES: [string, string[], string][] = [
  ['Dışı var içi yok, dayak yer suçu yok. Bil bakalım?', ['top'], 'Top!'],
  ['Ben giderim o gider, önümde tin tin eder. Nedir?', ['baston', 'golge'], 'Baston.'],
  ['Çarşıdan aldım bir tane, eve geldim bin tane. Nedir?', ['nar$', 'nar '], 'Nar!'],
  ['Uzun yoldan kuş gelir, ne söylese hoş gelir. Nedir?', ['mektup'], 'Mektup.'],
  ['Kat kat ama yufka değil, ağlatır ama dert değil. Nedir?', ['sogan'], 'Soğan!'],
  ['Yer altında yağlı kayış. Nedir?', ['yilan'], 'Yılan.'],
  ['Gökte gördüm köprü, rengi yedi türlü. Nedir?', ['gokkusag', 'gok kusag', 'ebemkus', 'ebem kus'], 'Gökkuşağı.'],
]
const TALES: Record<Kin, string[][]> = {
  suna: [
    ['Yıl yetmiş iki {h}. Harput’ta bir düğün var, ben on yedi yaşında bir kız. Işıkları söndürdüler, Çayda Çıra başladı. Devam edeyim mi?|hikaye', 'Elimde tabak, tabakta mum. Bir baktım kapıda uzun boylu bir delikanlı, üstünde yağ lekeli gömlek. Mum elimi yaktı, haberim yok! Sonrasını ister misin?|hikaye', 'Ertesi hafta kamyonuyla kapımızdan on iki kere geçti. Babam “Bu kamyon yolunu mu kaybetti?” dedi. Kaybetmemiş {h}, bulmuş. İşte Mehmet dedenle öyle evlendik.'],
    ['Bir kış yol kapandı, evde un bitti. Dört aile tek kapıda toplandık. Anlatayım mı devamını?|hikaye', 'Biri bulgur getirdi, biri pekmez, ben de son yağımı koydum. Tek tencereden yirmi kişi yedik. O bulgurun tadı hâlâ damağımda {h}.'],
    ['Çocukken Buzluk Mağarası’ndan buz getirirdik yazın. Eşeğe yükler, üstüne saman örterdik. Devam edeyim mi?|hikaye', 'Ben bir gün buzu kendi küfeme koydum, eve varana kadar yarısı eridi, sırtım sırılsıklam! Annem hem kızdı hem güldü {h}.'],
  ],
  mehmet: [
    ['Yetmiş üçün kışı {h}. Keban’a çimento taşıyorum, tipi bastırdı, göz gözü görmüyor. Devam edeyim mi?|hikaye', 'Önümde bir otobüs yan yatmış. İndim, yolcuları kamyonun kasasına aldım, brandayı çektim, türkü söyleye söyleye şehre indirdik. Sonunu söyleyeyim mi?|hikaye', 'İçlerinden biri yıllar sonra kapımı çaldı, doktor olmuş. “O gün üşümedim amca” dedi. Kırk yıllık maaşım odur {h}.'],
    ['İlk arabam altmış iki model bir kamyondu, adı “Karakız”. Anlatayım mı?|hikaye', 'Karakız yokuşta su kaynatırdı. Bir gün Harput rampasında durdu, “hadi kızım” dedim, torpidosuna vurdum, çalıştı! Hurdaya verirken direksiyonunu söktüm {h}, hâlâ kilerde durur.'],
    ['Elazığspor’un bir deplasmanı vardı, kasaya kırk kişi bindirdim. Sonra ne oldu dersin, anlatayım mı?|hikaye', 'Yolda lastik patladı. Kırk kişi kamyonu omuzladı, ben lastiği değiştirdim! Maça ikinci yarıda yetiştik, golü gördük. Omuz omuza dediğin odur {h}.'],
  ],
}
const YES = ['evet', 'olur', 'tamam', 'tabii', 'tabi$', 'isterim', 'hadi', 'aynen', 'he$', 'hee$', 'ok$', 'anlat', 'devam', 'sor$', 'yerim', 'icerim', 'koy$', 'gittim', 'cok ac', 'acim', 'elbette', 'lutfen', 'getir', 'seve seve', 'olsun', 'sonra', 'ver$', 'e$', 'evt$']
const NO = ['hayir', 'yok$', 'istemem', 'istemiyorum', 'sonra bak', 'tokum', 'olmaz', 'gitmedim', 'yo$', 'bosver', 'gerek yok', 'icmem', 'yemem', 'hic$', 'degilim', 'bilmiyorum', 'bilmem', 'pes$']
const GOOD = ['iyi', 'super', 'harika', 'guzel', 'bomba', 'sukur', 'fena degil', 'mutlu', 'keyif', 'cok iyi']
const BAD = ['kotu', 'uzgun', 'mutsuz', 'yorgun', 'berbat', 'iyi degil', 'fena$', 'bitkin', 'moral', 'canim sik', 'dertli', 'agla', 'yalniz', 'yorul', 'kavga', 'ayril', 'kovul', 'isten cik', 'isten at', 'uyuyami', 'carptim', 'kirdim', 'dustum', 'bozuldu', 'kaybet', 'korkuyor']
const WAY = ['nerede', 'nerde', 'nasil gid', 'nasil var', 'yol tarif', 'tarif et', 'yolu goster', 'yolu', 'goster', 'ariyorum', 'en yakin', 'ne tarafta', 'ne tarafa', 'nereden', 'git', 'gotur', 'var mi', 'biliyor musun', 'bul$']
const STOP = new Set('nerede nerde neresi nasil giderim gidilir gidebilirim gitmek gidecegim gidiyorum varirim yol yolu yolunu tarif tarifi et eder misin musun misiniz bana goster gosterir ariyorum en yakin yakinda yakinlarda ne tarafta tarafa nereden bir var mi biliyor musunuz bul istiyorum lazim burada buralarda bu su o acaba ben sen de da ya hangi kadar uzak mi mu soyle soyler lutfen git gotur iyi guzel'.split(' '))

const SMALL: Record<string, Lines> = {
  unknown: ['Onu tam anlayamadım {h}, başka türlü söyle hele.', 'Bak onu bilmem {h}. Ama Elazığ’ı, yolları, yemekleri sor, anlatırım.', 'Hmm… “{soz}” dedin ya, biraz açsana {h}.', 'Allah Allah, “{soz}” ha? Ben duymadım bunu.', 'Valla {h}, o konuda sana yalan söylemeyeyim, bilmiyorum.'],
  suna: ['Kulağım ağır işitiyor {h}, bir daha söyle.', '“{soz}” mu dedin? Bu yeni laflara aklım ermiyor {h}. Yemek yapayım ben sana.', 'Bilmem ki {h}, sen dedene sor onu, o televizyondan her şeyi duyuyor.'],
  mehmet: ['“{soz}” dedin… Bizim zamanımızda yoktu bu {h}. Anlat da öğreneyim.', 'Onu bilmem {h}, ama yol sorarsan, araba sorarsan buradayım.', 'Dur gözlüğümü takayım, sanki öyle daha iyi duyuyorum. Bir daha söyle {h}.'],
}

/** an answer to something told in passing: shows it was understood, and asks on */
const TOLD: Record<Tense, Lines> = {
  now: ['Demek {ayna}. Nasıl gidiyor peki?|acik', '{ayna} ha? Anlat biraz, merak ettim.|acik', 'Hmm, {ayna} demek. Ne zamandır {h}?|acik'],
  past: ['Ya, demek {ayna}. Sonra ne oldu?|acik', '{ayna} öyle mi? Anlatsana biraz.|acik', 'Bak sen, {ayna} ha! Memnun musun peki?|acik'],
  next: ['{ayna} demek. Hayırlısı olsun {h}! Heyecanlı mısın?|acik', 'Ne güzel, {ayna}. Bir hazırlığın var mı?|acik'],
  must: ['Madem {ayna}, erteleme {h}. Seni tutan ne?|acik', '{ayna} diyorsun. Bir ucundan başla, gerisi gelir.'],
  often: ['Demek {ayna}. Ben de hep aynı şeyleri yaparım, insan alışıyor.', '{ayna} ha? Güzel huymuş {h}.'],
  never: ['Demek {ayna}. Bir sebebi var mı {h}?|acik', '{ayna} öyle mi? Herkesin bir huyu var.'],
}
const OPEN: Record<'any' | Kin, Lines> = {
  any: ['Anladım {h}. Ben olsam aynısını yapardım.', 'Haklısın, insan böyle şeyleri birine anlatmak istiyor.', 'Demek öyle. Hayırlısı neyse o olsun {h}.', 'Vallahi ilginçmiş. Bunu kimseye anlattın mı?|acik'],
  suna: ['Dinliyorum {h}, anlat, ferahlarsın.', 'Oy {h}, ne güzel anlatıyorsun. Hep gel böyle anlat.', 'İçine sinen neyse onu yap {h}, ben arkandayım.', 'Bak bunu duyduğuma sevindim. Sen iyi ol yeter.'],
  mehmet: ['Hmm. Ben senin yaşındayken de böyleydi {h}, dünya değişti insan aynı.', 'Doğrusunu sen bilirsin {h}. Ama acele etme, düşün.', 'Aferin {h}, anlatman iyi. İçine atan adam çabuk yaşlanır.', 'Dur, bunu not edeyim de babaannene ben anlatayım!'],
}
/** when somebody hears a new fact about the player */
const NEWS: Record<string, Lines> = {
  yas: ['{v} yaş ha? En güzel zamanın {h}, kıymetini bil.', '{v}… Göstermiyorsun {h}!'],
  is: ['Demek {v}! Allah kolaylık versin {h}, zor mu?|acik', '{v} ha? Güzel iş {h}. Severek mi yapıyorsun?|acik'],
  memleket: ['{v} ha? Başımızın üstünde yerin var {h}!', 'Demek {v}! Oranın insanı sıcak olur {h}.'],
  sever: ['{v} ha? Zevkin yerinde {h}, aklımda tutarım.', 'Ben de severim aslında. {v} dedin ya, canım çekti şimdi.'],
  sevmez: ['{v} yok o zaman, tamam. Herkesin damak tadı, huyu başka.', 'Sevmiyorsan zorlama {h}. Not ettim: {v} yok.'],
  hayvan: ['Demek {v} besliyorsun. Ne güzel! Adı ne?|acik', 'Evde {v} olunca eve neşe gelir {h}. Yaramaz mı?|acik'],
  ev: ['{v} demek. Hayırlısı neyse o olsun {h}.'],
  sinav: ['Sınavın mı var? Bir gece önce erken yat, kahvaltını yap. Yaparsın sen {h}!', 'Sınav dediğin bir gün sürer {h}, telaş etme. Çalıştın mı?|acik'],
}
const FAV: [RegExp, Lines][] = [
  [/renk/, ['bordo', 'lacivert', 'yeşil', 'beyaz']],
  [/yemek/, ['içli köfte', 'Harput köftesi', 'sırın', 'kelecoş']],
  [/tatli/, ['dolanger', 'orcik', 'baklava', 'sütlaç']],
  [/takim/, ['Elazığspor']],
  [/mevsim/, ['ilkbahar', 'sonbahar', 'yaz']],
  [/sarki|turku|muzik/, ['“Yüksek minarede kandiller yanar”', 'eski Harput türküleri', 'uzun havalar']],
  [/film|dizi/, ['eski Yeşilçam filmleri', '“Hababam Sınıfı”', '“Selvi Boylum Al Yazmalım”']],
  [/yer|mekan/, ['Hazar Gölü’nün kıyısı', 'Harput’ta ikindi vakti', 'Köfteciler Sokağı']],
  [/hayvan/, ['kedi', 'at', 'köpek']],
  [/araba/, ['eski Şahin', 'dayanıklı ne varsa', 'kamyon']],
]
/** questions nobody has an answer ready for: at least the kind of question is understood */
const KINDS: [RegExp, Lines][] = [
  [/(^| )kac( |$)|ne kadar/, ['Tam sayısını bilmem {h}, uydurmayayım şimdi.', 'Valla saymadım {h}, ama az değildir.']],
  [/(^| )kim(i|e|in|ler)?( |$)/, ['Onu tanımam {h}. Kimin nesidir?|ogret', 'Bilmiyorum kim olduğunu. Sen biliyorsan söyle, öğreneyim.|ogret']],
  [/ne zaman/, ['Gününü bilmem {h}. Bir bilene sor da boşuna bekleme.', 'Onu ben de merak ediyorum {h}.']],
  [/neden|niye|nicin/, ['İyi soru {h}. Bence her şeyin bir sebebi var ama bunun sebebini bilmiyorum.', 'Ben de düşündüm bunu, tam çözemedim. Sen ne dersin?|acik']],
  [/nasil/, ['Ustasına sormak lazım {h}, ben yanlış anlatırım.', 'Yapmadım hiç, yalan olmasın. Sen denedin mi?|acik']],
  [/(^| )(ne|nedir|neydi)( |$)/, ['Adını duydum ama ne olduğunu anlatacak kadar bilmem {h}. Sen biliyorsan anlat, öğreneyim.|ogret', 'Onu bilmiyorum {h}, açık söyleyeyim.']],
  [/(^| )m[iu](sin|yim|yiz|siniz|dir|ydi)?( |$)/, []],
]

/** "that is not what I meant" */
const WRONG = /yanlis anla|yanlis cevap|oyle demedim|(onu|bunu|sunu) (sormadim|demedim|demek istemedim|kastetmedim)|beni anla(mi|ma)|anlamadin|ne alaka|alakasi yok|alakasiz|sacmaladin|konu o degil|^(hayir )?(bu |o )?(yanlis|dogru degil)$/
const KINSHIP = 'babam|annem|kardeşim|abim|ablam|dayım|amcam|teyzem|halam|yengem|eniştem|arkadaşım|kuzenim|yeğenim|eşim|sevgilim|öğretmenim|hocam|komşum|oğlum|kızım|kedim|köpeğim|kuşum'
/** "Volkan benim babam", "babamın adı Volkan" */
function relation(raw: string): { who: string; rel: string } | null {
  const s = raw.toLocaleLowerCase('tr').replace(/[.,!:“”"]/g, ' ').replace(/\s+/g, ' ').trim()
  if (s.includes('?')) return null
  const a = new RegExp(`^(\\p{L}{2,14}) (?:benim |bizim )?(?:en yakın )?(${KINSHIP})(?: olur| oluyor)?$`, 'u').exec(s)
  const b = new RegExp(`(?:^| )(${KINSHIP})[ıiuü]n (?:adı|ismi) (\\p{L}{2,14})$`, 'u').exec(s)
  const who = a?.[1] ?? b?.[2],
    rel = a?.[2] ?? b?.[1]
  if (!who || !rel || /^(senin|sizin|bu|o|şu|onun|benim|bizim|oğlun|kızın|ne|kim|neydi|nedir|canım|güzel|sevgili|merhaba|selam|evet|hayır|biri)$/.test(who)) return null
  return { who, rel }
}
/** words that teach nothing */
const EMPTY = /^(evet|hayir|tamam|peki|olur|yok|bilmem|bilmiyorum|ben de|bosver|selam|merhaba|neyse|ok|he|sen|sus|gorusuruz|hosca kal|iyi|sagol|tesekkur\w*|eyvallah|hm+)( |$)/

export class Brain {
  learned = new Learned()
  mem: Memory
  constructor() {
    const d: Memory = { you: '', bond: { suna: 5, mehmet: 5 }, met: { suna: 0, mehmet: 0 }, gift: '', facts: {}, said: [] }
    try {
      const s = JSON.parse(localStorage.getItem(STORE) || '{}')
      this.mem = { ...d, ...s, bond: { ...d.bond, ...s.bond }, met: { ...d.met, ...s.met }, facts: { ...s.facts }, said: Array.isArray(s.said) ? s.said : [] }
    } catch {
      this.mem = d
    }
  }
  private save() {
    try {
      localStorage.setItem(STORE, JSON.stringify(this.mem))
    } catch {
      /* ignore */
    }
  }
  mind(o: { female: boolean; old?: boolean; name?: string; role?: string; kin?: Kin; pal?: Pal }): Mind {
    return {
      name: o.name ?? pick(o.female ? WOMEN : MEN) + ' ' + pick(LAST),
      kin: o.kin,
      pal: o.pal,
      female: o.female,
      old: !!o.old,
      job: o.role ? o.role.toLocaleLowerCase('tr') : o.old ? 'emekli' : pick(JOBS),
      trait: pick(['neseli', 'huysuz', 'sakin', 'konuskan'] as const),
      fan: Math.random() < 0.55,
      bond: o.kin ? this.mem.bond[o.kin] : 0,
      used: new Set(),
      topic: '',
      ask: '',
      turns: 0,
      met: o.kin ? this.mem.met[o.kin] : 0,
      last: '',
      tale: Math.floor(Math.random() * 3),
      part: 0,
      riddle: -1,
      asked: new Set(),
      heard: '',
      sure: true,
      prev: '',
      took: '',
      q: '',
      miss: '',
    }
  }

  private call(m: Mind): string {
    const you = this.mem.you
    if (you && Math.random() < 0.4) return you
    if (m.pal) return pick(FOLK[m.pal].call)
    return m.kin === 'suna' ? pick(['yavrum', 'kuzum', 'evladım', 'canım']) : m.kin === 'mehmet' ? pick(['torunum', 'evlat', 'aslanım']) : m.old ? pick(['evladım', 'yavrum']) : m.bond < -1 ? 'arkadaşım' : pick(['kardeşim', 'hemşerim', 'gakgo', 'canım kardeşim'])
  }
  private fill(t: string, m: Mind, c: Scene, soz = ''): string {
    const hh = Math.floor(c.hour),
      mm = Math.floor((c.hour - hh) * 60)
    const s = t
      .replace(/\{h\}/g, () => this.call(m))
      .replace('{gun}', c.hour < 5 ? 'gecen hayırlı olsun' : c.hour < 11 ? 'günaydın' : c.hour < 18 ? 'iyi günler' : 'iyi akşamlar')
      .replace('{saat}', `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`)
      .replace('{ad}', m.name)
      .replace('{rel}', m.pal ? FOLK[m.pal].rel : '')
      .replace('{is}', m.job)
      .replace('{semt}', c.district || 'merkez')
      .replace('{arac}', c.car)
      .replace('{mac}', c.match)
      .replace('{soz}', () => soz)
    // every sentence starts with a capital
    return s.replace(/(^|[.!?…] )(\p{Ll})/gu, (_a, p: string, l: string) => p + l.toLocaleUpperCase('tr'))
  }
  /** one of the lines, but none that this person has already used while there are others left */
  private say(m: Mind, c: Scene, lines: Lines, soz = '', act?: Act): Reply {
    let free = lines.filter((l) => !m.used.has(l))
    if (!free.length) {
      for (const l of lines) m.used.delete(l)
      free = lines.length > 1 ? lines.filter((l) => l !== m.last) : lines
    }
    const l = pick(free)
    m.used.add(l)
    m.last = l
    const [text, ask] = l.split('|')
    m.ask = ask ?? ''
    if (m.ask === 'bilmece?' && text.startsWith('Sorayım')) return this.riddle(m, c)
    return { text: this.fill(text, m, c, soz), act }
  }
  private riddle(m: Mind, c: Scene): Reply {
    m.riddle = (m.riddle < 0 ? Math.floor(Math.random() * RIDDLES.length) : m.riddle + 1) % RIDDLES.length
    m.ask = 'bilmece'
    return { text: this.fill(RIDDLES[m.riddle][0], m, c) }
  }
  private tale(m: Mind, c: Scene): Reply {
    const kin = m.kin!
    const t = TALES[kin][m.tale % TALES[kin].length]
    const [text, ask] = t[m.part].split('|')
    m.part++
    if (m.part >= t.length) {
      m.part = 0
      m.tale++
    }
    m.ask = ask ?? ''
    m.topic = 'hikaye'
    return { text: this.fill(text, m, c) }
  }
  private feel(m: Mind, d: number) {
    m.bond = Math.max(-6, Math.min(10, m.bond + d))
    if (m.kin) {
      this.mem.bond[m.kin] = m.bond
      this.save()
    }
  }

  /** the first words when the player comes up */
  hello(m: Mind, c: Scene): Reply {
    m.met++
    m.turns = 0
    m.part = 0
    if (m.kin) {
      this.mem.met[m.kin] = m.met
      this.save()
    }
    if (c.armed && !m.kin && !m.pal) return this.say(m, c, ['Aman {h}, indir şunu elinden! Ne istiyorsan söyle.', 'Silahla konuşulmaz {h}, korkutma insanı.'])
    if (m.bond < -3 && !m.kin) return this.say(m, c, ['Yine mi sen? Önce bir özür dile.', 'Seninle konuşacak bir şeyim yok.'])
    if (m.pal) {
      const l = HELLO[FOLK[m.pal].group as keyof typeof HELLO]
      return this.say(m, c, c.folk?.party.includes(m.pal) ? l.party : c.flat ? l.flat : l.any)
    }
    if (m.kin === 'suna') {
      if (c.stars > 0) return this.say(m, c, ['Dışarıda sirenler çalıyor {h}, senin için mi yoksa?', 'Beti benzin atmış {h}! Peşinde polis mi var?'])
      if (c.armed) return this.say(m, c, ['O elindeki ne {h}! Evime silah sokma, ayağını çıkardığın yere bırak.'])
      if (c.hp < 60) return this.say(m, c, ['Yüzün gözün ne hâlde {h}! Otur, bir çorba koyayım. İçer misin?|ac'])
      if (c.hour < 5) return this.say(m, c, ['Gecenin bu saatinde hayırdır {h}? Bir derdin mi var?|nasil'])
      if (m.met === 1) return this.say(m, c, [c.flat ? 'Hoş geldin yavrum, ayakkabını çıkar da geç! Aç mısın?|ac' : 'Yavrum hoş geldin! Yukarı gel, sofra hazır. Zile bas, kapıyı açayım.'])
      if (this.mem.facts.dert) {
        const d = this.mem.facts.dert
        delete this.mem.facts.dert
        this.save()
        return this.say(m, c, [`Geçen sefer keyfin yoktu (“${d}” demiştin). Şimdi nasılsın {h}?|nasil`])
      }
      return this.say(m, c, c.flat ? ['Hoş geldin {h}! Aç mısın?|ac', 'Gel {h}, tam da seni anıyorduk. Nasılsın?|nasil', 'Terliğini giy {h}, yer soğuk. Çay ister misin?|cay'] : ['{h}! Buradayım, camda. Nasılsın?|nasil', 'Yukarı gelsene {h}, içli köfte sıcak!', 'Üşütürsün orada {h}, gel eve!'])
    }
    if (m.kin === 'mehmet') {
      if (c.stars > 0) return this.say(m, c, ['Sokakta polis dolanıyor {h}. Otur, soluklan, anlat bakalım.'])
      if (c.carHp < 45) return this.say(m, c, ['{arac} ne hâle gelmiş {h}! Kime çarptın?', 'Arabanın sesini duydum {h}, bir yeri tıngırdıyor.'])
      if (this.mem.facts.is && Math.random() < 0.4) return this.say(m, c, [`Hoş geldin {h}. ${this.mem.facts.is} demiştin, işler nasıl?|nasil`])
      return this.say(m, c, c.flat ? ['Ooo {h}, hoş geldin! Otur, çay koyayım mı?|cay', 'Gel {h}, tam haberler başlıyordu. Nasıl gidiyor?|nasil', 'Hoş geldin {h}. Bir hikâyem var, dinler misin?|hikaye'] : ['Gel hele {h}, çay demledim! Zile bas.', 'Selamünaleyküm {h}! Araba sağlam mı?', '{h}! Yola çıkmadan lastiklerine bak ha!'])
    }
    if (c.stars > 1) return this.say(m, c, ['Seni haberlerde mi gördüm ben? Neyse, buyur {h}.', 'Polisler buralarda dolanıyor, dikkat et {h}.'])
    if (m.met > 1) return this.say(m, c, ['Yine karşılaştık {h}! Nasılsın?|nasil', 'Ooo {h}, şehir küçük işte. Buyur?'])
    if (c.hour >= 22 || c.hour < 5) return this.say(m, c, ['Bu saatte korkuttun beni {h}. Buyur?', 'İyi geceler {h}. Yolunu mu kaybettin?|yol'])
    if (c.rain) return this.say(m, c, ['Çabuk söyle {h}, ıslanıyoruz!', 'Yağmurda sohbet de güzel olur aslında. Buyur {h}?'])
    return this.say(m, c, m.trait === 'huysuz' ? ['Buyur, acelem var.', 'Ne vardı {h}?'] : ['Merhaba {h}, buyur?', '{gun} {h}! Bir şey mi soracaktın?', 'Selam {h}, seni buralarda ilk görüyorum. Adın ne?|ad', 'Buyur {h}, yol mu soracaksın?|yol'])
  }

  private way(m: Mind, c: Scene, text: string, sure: boolean): Reply | null {
    const w = text.split(' ').filter((x) => x.length > 1 && !STOP.has(x))
    if (!w.length) return sure ? ((m.ask = 'yol'), { text: this.fill('Nereyi arıyorsun {h}? Adını söyle, tarif edeyim.', m, c) }) : null
    const cut = (s: string, n: number) => (s.length - n >= 3 ? s.slice(0, s.length - n) : s)
    let p: Place | null = null
    // the endings of the words go one letter at a time: "stadyuma" → "stadyum"
    for (let n = 0; n <= 3 && !p; n++) p = c.find(w.map((x) => cut(x, n)).join(' '))
    if (!p && sure)
      for (const x of [...w].sort((a, b) => b.length - a.length))
        for (let n = 0; n <= 3 && !p; n++) if (x.length - n >= 4) p = c.find(cut(x, n))
    if (!p) return sure ? this.say(m, c, ['Orayı çıkaramadım {h}. Telefonundaki haritaya bir bak istersen.', 'Bilmediğim yere tarif vermem {h}, yanlış yollarım seni.']) : null
    const d = p.dist > 950 ? `${(p.dist / 1000).toFixed(1).replace('.', ',')} kilometre` : `${Math.max(10, Math.round(p.dist / 10) * 10)} metre`
    m.ask = ''
    m.topic = 'yol'
    return this.say(m, c, [`${p.name} ${p.dir} tarafında, ${d} kadar. Haritana işaretledim {h}.`, `${p.name}… Şuradan ${p.dir} yönüne, aşağı yukarı ${d}. Yolu haritana koydum.`], '', { t: 'way', p })
  }

  hear(m: Mind, raw: string, c: Scene): Reply {
    raw = raw.replace(/[|{}<>]+/g, ' ').trim()
    const now = fold(raw)
    const grave = this.grave(raw)
    if (WRONG.test(now) && !grave) return this.corrected(m, c)
    const was = m.ask
    const out = grave ? null : this.outing(m, c, now)
    if (out) return out
    // the people around the player: who is who
    const only = was === 'ogret' ? /^(\p{L}+) (?:kim|kimdir)\W*$/u.exec(m.q.toLocaleLowerCase('tr').trim())?.[1] : undefined
    const rel = grave || raw.includes('?') ? null : relation(raw) ?? (only ? relation(only + ' ' + raw.replace(/^benim /i, '')) : null)
    if (rel) {
      this.mem.facts['kisi:' + fold(rel.who)] = rel.rel
      this.save()
      m.sure = true
      m.q = ''
      m.heard = now
      m.topic = 'aile'
      const N = rel.who[0].toLocaleUpperCase('tr') + rel.who.slice(1)
      const yours = rel.rel.slice(0, -1) + 'n'
      if (m.kin && rel.rel === 'babam') return this.say(m, c, m.kin === 'suna' ? [`${N} benim oğlan ya {h}! Adını kulağına ben fısıldadım. Nasıl, iyi mi?|acik`] : [`${N}, benim oğlan! Bilmez miyim {h}. İşleri nasıl gidiyor?|acik`])
      return this.say(m, c, [`${N}, ${yours} demek. Aklıma yazdım {h}. İyi anlaşıyor musunuz?|acik`, `Tamam {h}, ${N} deyince ${yours} gelecek aklıma. Nasıl biri?|acik`])
    }
    if (was === 'ogret' && m.q && !grave && !raw.includes('?') && !/(^| )(kim(ler|dir)?|ne|nedir|nerede|nerde|nasil|neden|niye|kac|m[iu])$/.test(now) && !EMPTY.test(now) && !wonders(raw) && !mirror(raw) && now.length > 2) {
      this.learned.teach(m.q, raw)
      m.q = ''
      m.heard = now
      return this.say(m, c, ['Demek öyle! Bunu öğrendim {h}, bir daha sorarsan bilirim.', 'Bak bunu bilmiyordum {h}. Aklıma yazdım.'])
    }
    const q = was === 'duzelt' ? m.q : '',
      miss = m.miss
    m.miss = ''
    if (was === 'duzelt') m.ask = ''
    // what was learned before: another way to put it, the player's own answer, the encyclopedia
    const known = !grave && this.remembers(m, raw, c)
    const alias = grave ? null : this.learned.meaning(raw)
    if (alias) m.heard = ''
    const r = known || this.reply(m, alias || raw, c)
    if (alias) m.heard = now
    if (m.ask === 'ogret' && !r.look) m.q = raw
    if (m.sure && !EMPTY.test(now)) {
      if (q) this.learned.means(q, raw)
      else if (miss && now !== fold(miss) && now.split(' ').some((w) => w.length > 3 && fold(miss).split(' ').some((x) => x.slice(0, 4) === w.slice(0, 4)))) this.learned.means(miss, raw)
    }
    if (!m.sure && !r.look) m.miss = raw
    m.prev = raw
    m.took = m.sure ? m.topic : ''
    return q && m.sure && !r.look ? { ...r, text: this.fill('Ha, şimdi anladım! ', m, c) + r.text } : r
  }
  /** "gel benimle", "maça gidelim": only those who know the player go out with them */
  private outing(m: Mind, c: Scene, t: string): Reply | null {
    const me = m.pal ?? m.kin
    if (!me || !c.folk) return null
    const yes = m.ask === 'cikalim' && fit(t, t.split(' '), YES, false) > 0
    const w = (m.ask === 'plan' && t.split(' ').length < 4 ? wish(t + ' gidelim') : null) ?? wish(t) ?? (yes ? { what: m.topic === 'harput' ? ('harput' as const) : ('gez' as const) } : null)
    if (!w) return null
    const party = c.folk.party.includes(me)
    if (w.what === 'kal' && !party) return null
    // at her own table nobody has to go out for a meal
    if (w.what === 'yemek' && m.kin && c.flat && !/disari|lokanta|kofteci|restoran/.test(t)) return null
    m.sure = true
    m.topic = 'x'
    m.heard = t
    m.miss = ''
    if (w.what === 'kal') return this.say(m, c, agree(me, 'kal'), '', { t: 'stay' })
    if (c.stars > 1) return this.say(m, c, agree(me, 'polis'))
    if (!party && c.folk.full) return this.say(m, c, agree(me, 'dolu'))
    if (w.what === 'gel') return party ? this.say(m, c, ['Yanındayım ya {h}, yürü!', 'Hadi {h}, sen önden git.']) : this.say(m, c, agree(me, 'gel'), '', { t: 'come' })
    if (w.what !== 'yer') return this.say(m, c, agree(me, w.what), '', { t: 'plan', what: w.what })
    const p = c.find(w.place!)
    if (p) return this.say(m, c, agree(me, 'yer'), '', { t: 'plan', what: 'yer', p })
    return this.say(m, c, party ? ['Orayı bilmiyorum {h}, ama sen sür, gelirim.'] : agree(me, 'gel'), '', party ? undefined : { t: 'come' })
  }
  /** Volkan, Tuba, Eymen, Ömer, Egemen, Ceyhun: who they are, where they are, when they come */
  private folk(m: Mind, c: Scene, t: string): Reply | null {
    const me = m.pal ?? m.kin
    if (!me) return null
    const f = c.folk ?? { visit: [], party: [], full: false }
    let n = NAMED.exec(t)?.[2] as Pal | undefined
    const told = n && this.mem.facts['kisi:' + n]
    // somebody else of the same name whom the player has told about
    if (told && told !== { volkan: 'babam', tuba: 'annem', eymen: 'kuzenim', omer: 'kuzenim', egemen: 'arkadaşım', ceyhun: 'arkadaşım' }[n!]) return null
    const own = /(^| )(babamin|annemin|babam|annem|kuzen\w*|arkadas\w*|annemler|babamlar|bizimkiler|ailem)( |$)/.exec(t)?.[2]
    if (!n && own) {
      if (/^kuzen/.test(own) && /kim|ad[iu]|isim|ism|var m/.test(t)) return this.say(m, c, m.kin ? ['Eymen ile Ömer senin kuzenlerin {h}. İkisi bir araya gelince ev yıkılır!'] : ['Eymen ile Ömer {h}, kuzenlerin.'])
      if (/^arkadas/.test(own) && /kim(ler)?( |$)|ad[iu]( |$)|ad[ln]ar|isim/.test(t)) return this.say(m, c, ['Egemen ile Ceyhun var ya {h}! Çağır, beraber gezin.'])
      if (/^babam/.test(own)) n = 'volkan'
      else if (/^annem/.test(own) || own === 'bizimkiler' || own === 'ailem') n = 'tuba'
      else if (/^kuzen/.test(own)) n = 'eymen'
      if (!n) return null
      if (/(adi|ismi) (ne|neydi|nedir)$/.test(t)) return this.say(m, c, [`${FOLK[n].name} ya {h}, unutur muyum hiç!`])
      if (!/nerede|nerde|ne zaman|gelecek|geliyor|gelir|geldi mi|nasil(dir|lar)?$|ne yap|napiyo|iyi mi|ozle/.test(t)) return null
    }
    if (!n) return null
    const topic = /ozle/.test(t) ? 'ozle' : /nerede|nerde/.test(t) ? 'nerede' : /ne zaman|gelecek|geliyor|gelir|gelmis|geldi mi/.test(t) ? 'nezaman' : /nasil|ne yap|napiyo|iyi mi/.test(t) ? 'nasil' : /(^| )kim|taniyor|tanir|hatirl|biliyor|bilir/.test(t) || t.split(' ').length < 3 ? 'kim' : null
    if (!topic) return null
    m.topic = 'aile'
    return this.say(m, c, about(n, me, topic, f))
  }
  /** the player says it was taken the wrong way: that reading is dropped, and asked what was meant */
  private corrected(m: Mind, c: Scene): Reply {
    const p = m.prev
    m.miss = ''
    m.sure = true
    if (!p) return this.say(m, c, ['Kusura bakma {h}. Ne demek istedin, bir daha söyle.'])
    this.learned.forget(p, m.took)
    m.q = p
    m.topic = ''
    if (wonders(p)) return this.say(m, c, ['Öyle mi? Doğrusu ne {h}? Söyle de öğreneyim.|ogret', 'Yanlış mı bildim? Sen doğrusunu söyle {h}, aklımda tutayım.|ogret'])
    return this.say(m, c, ['Kusura bakma {h}, yanlış anlamışım. “{soz}” derken ne demek istedin?|duzelt', 'Yanlış anladım demek. Başka türlü söyle {h}, bu sefer aklımda tutacağım.|duzelt'], this.short(p))
  }
  private remembers(m: Mind, raw: string, c: Scene): Reply | null {
    const a = this.learned.answer(raw)
    if (a) {
      m.sure = true
      m.ask = ''
      m.topic = 'x'
      return { text: this.fill(pick(['Sen öğretmiştin {h}: ', 'Bunu senden öğrendim {h}: ']), m, c) + `“${a}”` }
    }
    const f = this.learned.known(raw)
    return f ? this.found(m, c, raw, f, true) : null
  }
  /** what the encyclopedia said, in the words of the one who read it */
  found(m: Mind, c: Scene, question: string, f: Found, again = false): Reply {
    if (!again) this.learned.reads(question, f)
    m.sure = true
    m.ask = ''
    m.topic = 'x'
    m.took = 'x'
    m.miss = ''
    const lead = again ? ['Bunu geçen okumuştum {h}. ', 'Hatırlıyorum bunu {h}. '] : m.kin === 'suna' ? ['Dur, gözlüğümü taktım, baktım {h}. ', 'Torunun gösterdiği yere baktım {h}. '] : m.kin ? ['Ansiklopediye baktım {h}. ', 'Dur bakayım… Buldum {h}. '] : ['Telefondan baktım {h}. ', 'Bir saniye… Buldum. ']
    return { text: this.fill(pick(lead), m, c) + f.text, src: { title: (f.site ?? 'Vikipedi') + ', ' + f.title, url: f.url } }
  }
  /** something to read when nobody asks anything */
  homework(): string | null {
    const l = STUDY.filter((s) => !this.learned.known(s + ' nedir'))
    return l.length ? pick(l) : null
  }
  private grave(raw: string): boolean {
    const t = this.plain(raw)
    return SERIOUS.some((x) => x.re.test(t))
  }
  /** folded, but "öldü" (died) and "oldu" (became) stay apart */
  private plain(raw: string): string {
    const t = fold(raw)
    if (!/(^| )oldu$/.test(t) || /öldü/i.test(raw)) return t
    const kin = /(dedem|ninem|babaannem|anneannem|babam|annem|amcam|dayim|halam|teyzem|kedim|kedi|kopegim|kusum|baligim|arkadasim) oldu$/.test(t)
    // typed without Turkish letters it can only be guessed
    return kin && !/[çğışöü]/i.test(raw) ? t : t + ' '
  }
  private reply(m: Mind, raw: string, c: Scene): Reply {
    const now = fold(raw)
    if (now.length > 3 && now === m.heard && (!m.ask || m.ask === 'acik')) {
      m.heard = ''
      return this.say(m, c, m.kin ? ['Onu demin söyledin {h}, unutkan olan benim hani?', 'Duydum {h}, duydum. Başka?'] : ['Bunu az önce de söyledin {h}.', 'Aynı şeyi iki kere duydum, yoksa kulağım mı çınlıyor?'])
    }
    m.heard = now
    const parts = clauses(raw).slice(0, 4)
    if (parts.length < 2) return this.one(m, raw, c)
    // several things at once: each is answered, as far as it is understood
    const got: Reply[] = []
    const ask0 = m.ask
    for (const p of parts) {
      const ask = m.ask
      const r = this.one(m, p, c)
      if (r.look && !got.length) return r
      if (!m.sure || r.look) {
        m.ask = ask
        continue
      }
      got.push(r)
      if (got.length === 2 || r.act?.t === 'bye' || r.act?.t === 'heal') break
    }
    if (!got.length) {
      m.ask = ask0
      return this.one(m, raw, c)
    }
    if (got.length === 1) return got[0]
    // the first answer does not end in a question of its own
    const first = got[0].text.replace(/([.!…]) [^.!?…]*\?$/, '$1')
    return { text: first === got[1].text ? first : first + ' ' + got[1].text, act: got[1].act ?? got[0].act }
  }
  /** remembers what the player tells; the first thing that was not known yet */
  private note(raw: string): { key: string; val: string } | null {
    let fresh: { key: string; val: string } | null = null
    for (const f of learn(raw)) {
      if (this.mem.facts[f.key] !== f.val) fresh ??= f
      this.mem.facts[f.key] = f.val
    }
    if (fresh) this.save()
    return fresh
  }
  private recall(m: Mind, c: Scene, t: string): Reply | null {
    const f = this.mem.facts
    const who = /^(\w+)(?:yi|yu|i|u)? (?:kim|kimdir|kimdi|taniyor musun|hatirliyor musun)$/.exec(t)?.[1]
    const rel = who && (f['kisi:' + who] ?? f['kisi:' + who.replace(/[iu]$/, '')] ?? f['kisi:' + who.replace(/y[iu]$/, '')])
    if (who && rel) return this.say(m, c, [`${rel[0].toLocaleUpperCase('tr') + rel.slice(1, -1)}n değil mi {h}? Söylemiştin, unutmam.`])
    const what = new RegExp('^(' + fold(KINSHIP.replace(/\|/g, ' ')).replace(/ /g, '|') + ')[iu]n (?:adi|ismi) (?:ne|neydi|nedir)$').exec(t)?.[1]
    if (what) {
      const k = Object.keys(f).find((x) => x.startsWith('kisi:') && fold(f[x]) === what)
      return k ? this.say(m, c, [`${k[5].toLocaleUpperCase('tr') + k.slice(6)} demiştin {h}.`]) : this.say(m, c, ['Onu söylemedin {h}. Adı ne?|ogret', 'Bilmiyorum {h}, hiç söylemedin. Neydi?|ogret'])
    }
    const not = () => this.say(m, c, ['Onu söylemedin ki {h}. Söyle de aklımda tutayım.', 'Bilmiyorum {h}, hiç anlatmadın.'])
    if (/kac yasindayim|yasim kac/.test(t)) return f.yas ? this.say(m, c, [`${f.yas} demiştin {h}. Unutmadım.`]) : not()
    if (/ne is yapiyorum|benim isim ne|meslegim ne/.test(t)) return f.is ? this.say(m, c, [`“${f.is}” demiştin {h}, unutur muyum?`]) : not()
    if (/nereliyim|memleketim nere/.test(t)) return f.memleket ? this.say(m, c, [`${f.memleket[0].toLocaleUpperCase('tr') + f.memleket.slice(1)} değil misin {h}?`]) : not()
    if (/(neyi|ne) sev(iyorum|erim|digimi)/.test(t)) return f.sever ? this.say(m, c, [`“${f.sever}” demiştin {h}, aklımda.`]) : not()
    if (/hakkimda ne|beni ne kadar tani|ne hatirliyorsun|beni hatirliyor musun|beni taniyor musun/.test(t)) {
      const yer = f.memleket && f.memleket[0].toLocaleUpperCase('tr') + f.memleket.slice(1)
      const l = [this.mem.you && `adın ${this.mem.you}`, f.yas && `${f.yas} yaşındasın`, yer && `${yer} olduğunu söylemiştin`, f.is && `iş deyince “${f.is}” demiştin`, f.sever && `“${f.sever}” seversin`, f.hayvan && `evde ${f.hayvan} besliyorsun`].filter(Boolean)
      return l.length ? this.say(m, c, [`Tabii ki {h}: ${l.join(', ')}. Bak, hepsi aklımda.`]) : this.say(m, c, ['Yüzünü biliyorum ama seni az tanıyorum {h}. Anlat: adın ne?|ad'])
    }
    return null
  }
  private one(m: Mind, raw: string, c: Scene): Reply {
    m.sure = true
    // "çok acıktım babaanne": the name of the one spoken to says nothing about the matter
    raw = this.bare(m, raw)
    const t = fold(raw)
    const grave = this.small(m, c, this.plain(raw), SERIOUS)
    if (grave) return grave
    const r = this.folk(m, c, t) ?? this.recall(m, c, t)
    if (r) {
      if (m.ask === 'ogret') m.q = raw
      return r
    }
    if (/^(benim )?(ev|eve|evim|evime|evimiz)( \w+)? (nasil (gid|don)|nerede|nerde|yolu)/.test(t)) {
      const home = this.way(m, c, 'kaya apartmani', false)
      if (home) return home
    }
    const ab = m.pal && ABOUT.find((x) => x.re.test(t))?.by[FOLK[m.pal].group as keyof typeof OWN]
    if (ab) return this.say(m, c, ab)
    if (m.ask !== 'bilmece' && m.ask !== 'ad') {
      const ask = m.ask
      const s = this.small(m, c, t, SENSE.filter((x) => (!x.id || x.id !== ask) && !(x.id && this.learned.wrong(raw).includes(x.id))))
      if (s) return s
    }
    const n = sum(raw)
    if (n) return this.say(m, c, m.old ? [`Dur, parmakla sayayım… ${n}. Bakkal defteri tuttum ben zamanında {h}!`, `${n} eder {h}. Hesap makinesi yokken böyle yapardık.`] : [`${n} eder {h}.`, `Kafadan yapayım… ${n}.`])
    const k = today(t) ?? knows(t)
    if (k) return this.say(m, c, [k])
    if (wonders(raw) === 'sure' && m.ask !== 'bilmece') return this.wonder(m, c, raw)
    const fav = /en (cok )?sev(digin|diginiz)/.test(t) && FAV.find(([re]) => re.test(t))
    if (fav) {
      const v = fav[1][hash(m.name) % fav[1].length]
      return this.say(m, c, [`${v[0].toLocaleUpperCase('tr') + v.slice(1)} derim {h}, başkasına değişmem. Seninki ne?|acik`])
    }
    const one = choose(raw, m.name)
    if (one) return this.say(m, c, [`Bana sorarsan ${one}, {h}.`, `${one} derim. Ama sen içinden geleni yap {h}.`])
    const lk = /^(?:sen |siz )?(.{2,24}?) (?:sever mi|seviyor mu)s/.exec(raw.toLocaleLowerCase('tr').trim())
    if (lk && !/^(ben|sen|siz)/.test(lk[1])) {
      const v = lk[1]
      return this.say(m, c, hash(m.name + v) % 3 ? [`${v} ${mi(v)}? Severim tabii {h}. Ya sen?|acik`, `Sevmez miyim! ${v} dedin mi akan sular durur.`] : [`${v} ${mi(v)}? Pek aram yoktur {h}. Sen seviyor musun?|acik`])
    }
    const news = m.ask === 'ad' ? null : this.note(raw)
    if (news) {
      this.feel(m, 1)
      m.topic = news.key === 'is' ? 'is' : 'x'
      return this.say(m, c, NEWS[news.key].map((l) => l.replace(/\{v\}/g, () => news.val)))
    }
    return this.small(m, c, t, SMALLTALK) ?? this.think(m, raw, c)
  }
  /** a question about the world: worth looking up, and if that fails the player may teach it */
  private wonder(m: Mind, c: Scene, raw: string): Reply {
    m.q = raw
    m.topic = 'x'
    return { ...this.say(m, c, ['Onu bilmiyorum {h}, açık söyleyeyim. Sen biliyorsan öğret, aklımda tutarım.|ogret', 'Bilemedim {h}. Doğrusunu biliyorsan söyle, öğreneyim.|ogret', 'Uydurmayayım {h}, bilmiyorum. Sen biliyor musun?|ogret']), look: raw }
  }
  private small(m: Mind, c: Scene, t: string, list: Small[]): Reply | null {
    const s = list.find((x) => x.re.test(t) && ((m.kin && x[m.kin]) || x.any))
    if (!s) return null
    m.topic = s.id ?? 'x'
    if (list === SERIOUS && m.kin && s.id === 'dert') {
      this.mem.facts.dert = t.slice(0, 40)
      this.save()
    }
    const own = m.pal && s.id && ['kimsin', 'is', 'ozledim'].includes(s.id) ? this.own(m, s.id) : undefined
    return this.say(m, c, own ?? ((m.kin && s[m.kin]) || s.any!))
  }
  private own(m: Mind, id: string): Lines | undefined {
    return m.pal && OWN[FOLK[m.pal].group as keyof typeof OWN][id]
  }
  /** what was said, without the name of the one it was said to */
  private bare(m: Mind, raw: string): string {
    if (!m.kin) return raw
    const s = raw.replace(m.kin === 'suna' ? /(^|[\s,])(babaanne(m|ciğim|cim)?|suna)(?=[\s,.!?]*$)|^babaanne(m|ciğim|cim)?[\s,!]+/gi : /(^|[\s,])(dede(m|ciğim|cim)?|mehmet)(?=[\s,.!?]*$)|^dede(m|ciğim|cim)?[\s,!]+/gi, '').trim()
    return fold(s) ? s : raw
  }
  /** the other one of the two listens, and now and then has a word to say */
  overhear(to: Mind, other: Mind, raw: string, c: Scene): Line[] {
    raw = this.bare(to, raw.replace(/[|{}<>]+/g, ' ').trim())
    const me = other.kin!
    // no remarks from the side when it is about life and death
    if (to.topic === 'kriz') return []
    if (!to.kin) return []
    const l = ASIDE[to.topic]?.[me]
    const named = fold(raw).includes(me === 'suna' ? 'babaanne' : 'dede') || to.topic === me
    if (Math.random() > (named ? 0.9 : l ? 0.5 : 0.22)) return []
    const free = (l ?? HALF[me]).filter((p) => !other.used.has(p[0]))
    if (!free.length) {
      for (const p of l ?? HALF[me]) other.used.delete(p[0])
      return []
    }
    const p = pick(free)
    other.used.add(p[0])
    const soz = this.short(raw)
    const out: Line[] = [{ kin: me, text: this.fill(p[0], other, c, soz) }]
    if (p[1]) out.push({ kin: to.kin!, text: this.fill(p[1], to, c, soz) })
    return out
  }
  private aired = new Set<string>()
  /** a talk between the two, without the player */
  pair(c: Scene, live: boolean): Line[] {
    const f = c.folk
    if (f && c.flat && f.visit.length + f.party.length && Math.random() < 0.6) {
      const v = together(f, true, c)
      if (v && !this.aired.has(v[0][1])) {
        this.aired.add(v[0][1])
        return v.map(([kin, text]) => ({ kin, text }))
      }
    }
    // what was said a moment ago is not yet a memory
    const said = live ? [] : this.mem.said
    // now and then one of them tells what they have read
    if (Math.random() < 0.3) {
      const s = STUDY.filter((x) => !this.aired.has(x)).map((x) => [x, this.learned.known(x + ' nedir')] as const).filter(([, f]) => f)
      if (s.length) {
        const [x, f] = pick(s)
        this.aired.add(x)
        const one = Math.random() < 0.5
        const text = f!.text.length > 170 ? (f!.text.match(/^.{30,170}?[.!](?= |$)/)?.[0] ?? '') : f!.text
        if (text) return [{ kin: one ? 'mehmet' : 'suna', text: `Bugün ansiklopedide okudum. ${text}` }, { kin: one ? 'suna' : 'mehmet', text: pick(one ? ['Maşallah Mehmet, bu yaştan sonra profesör oldun.', 'Bak bunu bilmiyordum. Torun gelince ona da anlat.'] : ['Aferin Suna, sen de az değilsin!', 'Ben onu biliyordum da… Neyse, bilmiyordum.']) }]
      }
    }
    let l = between(c, this.mem.facts, said, this.mem.you)
    for (let i = 0; i < 14 && this.aired.has(l[0][1]); i++) l = between(c, this.mem.facts, said, this.mem.you)
    if (this.aired.has(l[0][1])) this.aired.clear()
    this.aired.add(l[0][1])
    return l.map(([kin, text]) => ({ kin, text }))
  }
  private short(raw: string): string {
    const w = raw.trim().replace(/[?.!,“”"]+$/, '').split(/\s+/)
    return w.slice(0, 5).join(' ') + (w.length > 5 ? '…' : '')
  }
  private think(m: Mind, raw: string, c: Scene): Reply {
    const text = fold(raw)
    const words = text.split(' ').filter(Boolean)
    const ask = m.ask
    m.ask = ''
    m.turns++
    if (!words.length) return this.say(m, c, ['Efendim {h}?', 'Söyle {h}, dinliyorum.'])
    const yes = fit(text, words, YES, false),
      no = fit(text, words, NO, false)
    const isYes = yes > 0 && yes >= no,
      isNo = no > yes

    // "my name is …"
    const nm = /(?:^| )(?:ad[ıi]m|ismim)\s+(\S+)/.exec(raw.toLocaleLowerCase('tr').replace(/[.,!?]/g, ''))
    const named = nm && !['ne', 'yol', 'bir', 'neydi', 'nedir', 'yolu', 'para', 'harçlık', 'yardım', 'göster', 'anlat'].includes(nm[1]) ? nm[1] : ask === 'ad' && words.length <= 2 && !isNo && fit(text, words, [...WAY, 'merhaba', 'selam', 'sana', 'neden']) === 0 ? raw.trim().split(/\s+/)[0].toLocaleLowerCase('tr').replace(/[^\p{L}]/gu, '') : ''
    if (named && named.length > 1 && named.length < 15) {
      this.mem.you = named[0].toLocaleUpperCase('tr') + named.slice(1)
      this.save()
      this.feel(m, 1)
      return this.say(m, c, m.kin ? [`Ben senin adını bilmez miyim ${this.mem.you}! Kulağına ben okudum.`] : [`Memnun oldum ${this.mem.you}. Ben de ${m.name}.`, `${this.mem.you}… Güzel isim. Ben ${m.name}, aklında olsun.`])
    }
    if (/(adimi|ismimi|beni) (hatirl|bil|tani|unut)|adim ne/.test(text)) return this.say(m, c, this.mem.you ? [`${this.mem.you} değil misin sen? Unutur muyum hiç!`] : ['Adını söylemedin ki {h}. Neydi?|ad'])

    if (/(annemi|babami|anneannemi|kardesimi|ailemi|sevgilimi|arkadasimi) \w*\s?ozle/.test(text)) return this.say(m, c, m.kin ? ['Özlersin tabii {h}. Ara, sesini duy. Biz de buradayız.', 'Özlemek sevmektendir {h}. Bir telefon et, olmaz mı?'] : ['Zor tabii {h}. Bir ara istersen, sesini duymak iyi gelir.'])
    if (/(^| )asik|sevgilim|hoslaniyorum|kiz arkadas|erkek arkadas|(bir kiz|bir oglan) var/.test(text)) {
      m.topic = 'ask'
      return this.say(m, c, m.kin === 'suna' ? ['Oy {h}, gözlerin parlıyor zaten! O da seni seviyor mu?|acik', 'Getir de tanışalım {h}, sofraya bir tabak daha koyarım.'] : m.kin ? ['Sevda güzel şey {h}. Ben babaannene ilk gün bir mendil verdim, hâlâ saklar. Ona söyledin mi?|acik'] : ['Ooo {h}, hayırlı olsun! Söyledin mi kendisine?|acik', 'Aşk başa gelen çekilir {h}. Bir çay ısmarla, konuş.'])
    }
    if (/(elazigspor|takim|mac).*(yenildi|kaybett|maglup)|(yenildi|kaybett|maglup).*mac/.test(text)) {
      m.topic = 'spor'
      return this.say(m, c, ['Canları sağ olsun {h}, haftaya telafi ederiz. Bordo beyaz bırakılmaz!', 'Üzüldüm {h}. Ama iyi günde herkes taraftar, asıl kötü günde belli olur.'])
    }
    if (/ne yapmaliyim|ne yapayim|ne yapsam|akil ver|tavsiye|nasihat|ne onerirsin/.test(text)) {
      const w = m.kin && this.mem.said.at(-1)
      return this.say(m, c, m.kin === 'suna' ? ['Önce karnını doyur, sonra düşün {h}. Aç karna karar verilmez.', w ? `“${w}” demiştin, ondan mı bu? Kalbin ne diyorsa onu yap {h}.|acik` : 'Kalbin ne diyorsa onu yap {h}, ben duacınım.'] : m.kin ? ['Bir gece üstüne yat {h}. Sabah aynı şeyi istiyorsan doğrudur.', w ? `“${w}” dedin ya… Acele etme, önce artısını eksisini yaz.` : 'Kâğıdı ikiye böl, bir yana iyisini bir yana kötüsünü yaz {h}.'] : ['Ben olsam önce bir bilene sorardım {h}.', 'Küçük bir adım at {h}, gerisi gelir.'])
    }
    if (m.kin && /(babaanne|dede)\w* (sakin )?soyleme/.test(text)) {
      m.topic = 'sir'
      return this.say(m, c, ['Aramızda {h}, ağzım mühürlü. Ama bu evde sır durmaz, haberin olsun.', 'Tamam {h}, söylemem. Yavaş konuş, duyar şimdi!'])
    }
    const mir = mirror(raw)
    const tell = (id: string): Reply => {
      if (m.kin) {
        this.mem.said = [...this.mem.said.filter((x) => x !== raw.trim()), raw.trim().replace(/[.!]+$/, '')].slice(-5)
        this.save()
      }
      m.topic = id
      return this.say(m, c, TOLD[mir!.tense].map((l) => l.replace('{ayna}', () => mir!.text)))
    }

    // ---- the answer to what was asked ----
    let best: Intent | null = null,
      bs = 0
    const wrong = this.learned.wrong(raw)
    for (const i of INTENTS) {
      const s = wrong.includes(i.id) ? 0 : fit(text, words, i.k)
      if (s > bs) {
        bs = s
        best = i
      }
    }
    if (best?.id === 'hikaye') best = INTENTS.find((i) => (i.id === 'fikra' || i.id === 'bilmece') && fit(text, words, i.k) > 0) ?? best
    if (best?.id === 'selam' && m.turns > 2 && text.includes('iyi geceler')) best = INTENTS.find((i) => i.id === 'gorusuruz')!
    const strong = bs > 2.2 || (best?.id === 'kufur' && bs > 0)
    // told about oneself: that counts more than a single word that sounds like a topic
    if (mir && ask !== 'bilmece' && best?.id !== 'saglik' && fit(text, words, BAD) > 0) return this.comfort(m, c, raw)
    if (mir && ask !== 'bilmece' && (!best || bs < 2.7)) {
      const away = best?.id === 'gorusuruz' && words.filter((w) => !['ben', 'artik', 'simdi', 'hadi', 'eve', 'neyse'].includes(w)).length < 2
      if (!away && !['selam', 'nasilsin', 'ac', 'cay', 'saglik', 'uyku', 'gorev', 'ozledim', 'ozur', 'kufur', 'tesekkur', 'ovgu', text.includes('olmak') ? '' : 'polis'].includes(best?.id ?? '-') && (best || !(ask && ask !== 'acik'))) return tell(best && best.id !== 'gorusuruz' ? best.id : 'anlat')
    }
    if (ask && !strong) {
      const a = this.answer(m, c, ask, text, words, isYes, isNo)
      if (a) return a
    }
    // pocket money, once a day
    if (m.kin && fit(text, words, ['harclik', 'para ver', 'para lazim', 'param yok']) > 0) {
      const day = new Date().toDateString()
      if (this.mem.gift === day) return this.say(m, c, m.kin === 'suna' ? ['Dedenden aldın ya {h}, bugünlük o kadar!'] : ['Bugünkü harçlığını verdim ya {h}. Yarına Allah kerim.'])
      if (!c.flat) return this.say(m, c, ['Camdan atacak değilim {h}, yukarı gel de vereyim.'])
      this.mem.gift = day
      this.save()
      return this.say(m, c, m.kin === 'suna' ? ['Yastığın altında biriktirmiştim {h}. Al, dedene deme!'] : ['Al {h}, cüzdanın boş gezmesin. Babaannen duymasın!'], '', { t: 'money', v: 250 })
    }
    if (m.kin && best?.id === 'hikaye') return this.tale(m, c)
    if (/^(neden|niye|nasil yani|sonra|ee+|peki|ciddi misin|gercekten|oyle mi|hadi ya|vay)\b/.test(text) && words.length <= 3) {
      if (m.topic === 'hikaye' && m.kin) return this.tale(m, c)
      const t = INTENTS.find((i) => i.id === m.topic)
      if (t && Math.random() < 0.65) return this.use(m, c, t)
      return this.say(m, c, ['Öyle işte {h}, uzun hikâye.', 'Valla öyle {h}, yalanım varsa ne olayım.', 'Hayat {h}, sorma gitsin.'])
    }
    // the way to somewhere
    const wayS = fit(text, words, WAY)
    const place = /nere|nerde|nasil g|nasil v|tarif|yakin|ariyor|goster|tarafta|yolu/.test(text)
    if (wayS > 0 && (place || bs < 1) && (!strong || wayS > 1.6) && !['kimsin', 'is', 'nasilsin', 'gorusuruz', 'kufur', 'suna', 'mehmet'].includes(best?.id ?? '')) {
      const world = wonders(raw) && !/(^| )(market|bakkal|bim|a101|sok|eczane|hastane|okul|cami|banka|atm|otel|park|benzinlik|istasyon|tamirci|lokanta|restoran|kahve|durak|otogar|havaalani|stadyum|avm|cadde\w*|sokak|mahalle\w*)( |$)/.test(text)
      const r = this.way(m, c, text, place && wayS > 1 && !world)
      if (r) return r
      if (world && place) return this.wonder(m, c, raw)
    }
    if (best && bs >= 1 && !(wonders(raw) && bs < 1.5 && !text.includes('elazig'))) return this.use(m, c, best)
    // something was told: it is given back the way a listener does
    if (mir && fit(text, words, BAD) === 0) return tell('anlat')
    if (/^(ya |peki |peki ya )?(sen|siz|sizin|senin|seninki)( nasil\w*)?$/.test(text)) return this.say(m, c, m.old ? ['Ben mi? Yaş ilerledi ama keyfim yerinde {h}.', 'Bana bakma {h}, biz yaşayacağımızı yaşadık. Sen iyi ol.'] : ['Ben de öyle {h}, idare ediyoruz.', 'Bende değişen bir şey yok {h}, iş ev iş.'])
    if (isYes || isNo) return this.say(m, c, isYes ? ['Tamam {h}, iyi o zaman.', 'Güzel. Başka?', 'Anlaştık {h}.'] : ['Peki {h}, sen bilirsin.', 'Olsun, zorla değil ya {h}.'])
    if (fit(text, words, GOOD) > 0) return this.say(m, c, ['Ne güzel {h}, hep iyi olsun.', 'Sevindim {h}.'])
    if (fit(text, words, BAD) > 0) return this.comfort(m, c, raw)
    // no idea; perhaps it is a place
    const p = words.length <= 4 ? this.way(m, c, text, false) : null
    if (p) return p
    const question = raw.includes('?') || /(^| )(ne|neyi|kim|kimi|kimin|kimdir|nedir|nerede|nerde|nereye|nasil|neden|niye|kac|hangi|hangisi|m[iu]|m[iu]s[iu]n|m[iu]s[iu]n[iu]z|m[iu]y[iu]m|m[iu]d[iu]r)( |$)|[a-z]yorm[iu]?s[iu]n$/.test(text)
    if (ask === 'acik' && !question) return this.say(m, c, m.kin ? [...OPEN[m.kin], ...OPEN.any.slice(0, 2)] : OPEN.any)
    if (wonders(raw)) return this.wonder(m, c, raw)
    m.sure = false
    const kind = KINDS.find(([re]) => re.test(text))
    if (kind) return this.say(m, c, kind[1].length ? kind[1] : hash(m.name + text) % 2 ? ['Bence evet {h}, ama yemin etmem.', 'Olabilir {h}, neden olmasın?'] : ['Sanmıyorum {h}, ama yanılabilirim.', 'Bana sorarsan hayır. Sen ne dersin?|acik'])
    const soz = this.short(raw)
    return this.say(m, c, m.kin ? [...SMALL[m.kin], ...SMALL.unknown.slice(2, 4)] : SMALL.unknown, soz)
  }
  private use(m: Mind, c: Scene, i: Intent): Reply {
    if (i.bond) this.feel(m, i.bond)
    m.topic = i.id
    // something about the player's own people that was not understood word for word: a listener asks on
    if (i.id === 'aile' && /(^| )(babam|annem|kardesim|abim|ablam|dedem|ailem|amcam|dayim|teyzem|halam)/.test(m.heard)) return this.say(m, c, m.kin ? ['Anlat {h}, ben onların her hâlini bilirim. Sonra ne oldu?|acik', 'Aile dediğin böyle {h}, bir gülersin bir kızarsın. Sen ne dedin peki?|acik', 'Hepsinin yeri ayrı bende {h}. Selamımı söyle, olur mu?'] : ['Ailenden söz ediyorsun, ne güzel {h}. Aranız iyi mi?|acik', 'Kıymetini bil {h}, aile başka. Birlikte mi oturuyorsunuz?|acik'])
    m.asked.add(i.id)
    if (i.id === 'kufur' && !m.kin) {
      const act: Act | undefined = m.bond <= -5 ? { t: 'bye' } : undefined
      return this.say(m, c, i.any as Lines, '', act)
    }
    const l = this.own(m, i.id) ?? ((m.kin && i[m.kin]) || i.any)
    let act: Act | undefined
    if (i.id === 'gorusuruz') act = { t: 'bye' }
    if (i.id === 'spor' && m.fan) act = { t: 'cheer' }
    return this.say(m, c, typeof l === 'function' ? l(m, c) : l, '', act)
  }
  private comfort(m: Mind, c: Scene, raw: string): Reply {
    if (m.kin) {
      this.mem.facts.dert = raw.trim().slice(0, 40)
      this.save()
    }
    this.feel(m, 1)
    if (m.pal) return this.say(m, c, FOLK[m.pal].group === 'anababa' ? ['Gel yanıma {h}. Ne olduysa beraber çözeriz, anlat.|acik', 'Biz hep arkandayız {h}. İçinde tutma, konuşalım.|acik'] : ['Anlat {h}, dinliyorum. Yalnız değilsin.|acik', 'Sıkma canını {h}, yanındayım. Biraz yürüyelim mi?|cikalim'])
    return this.say(m, c, m.kin === 'suna' ? ['Gel dizimin dibine otur {h}. Her gecenin sabahı var. Bir tabak yemek koyayım mı?|ac', 'Üzülme {h}, ben dua ederim, geçer. Anlat, içinde kalmasın.'] : m.kin === 'mehmet' ? ['Yokuş çıkmadan manzara görünmez {h}. Geçer. Çay içelim mi?|cay', 'Dert dediğin lastik gibi {h}: patlar, değiştirir, yoluna gidersin.'] : ['Canını sıkma {h}, geçer. Hazar’a git, suya bak, iyi gelir.', 'Üzüldüm {h}. Bir çay iç, bir büyüğünle konuş; iyi gelir.'])
  }
  private answer(m: Mind, c: Scene, ask: string, text: string, words: string[], yes: boolean, no: boolean): Reply | null {
    // a question or a wish of one's own is not the answer to an open question
    if ((ask === 'takim' || ask === 'is') && /(^| )(ne|nasil\w*|ner\w+|kac|kim\w*|neden|niye|anlat|sor|soyle|mi|misin|musun|var|merhaba|selam|tesekkur\w*|gorusuruz)( |$)/.test(text)) return null
    switch (ask) {
      case 'ac':
        if (yes) return c.flat ? (this.feel(m, 1), this.say(m, c, m.kin === 'suna' ? ['Al {h}, üç tane koydum, bitince yine koyarım. Afiyet olsun!', 'Ye {h}, tabakta bırakma, arkandan ağlar.', 'Oh, yediğini gördüm ya, ben de doydum.'] : ['Suna! Bir tabak getir, torun acıkmış! Afiyet olsun {h}.'], '', { t: 'heal', v: 60, food: 'İçli köfte yedin' })) : this.say(m, c, ['Yukarı gel öyleyse {h}! Zile bas.'])
        if (no) return this.say(m, c, m.kin === 'suna' ? ['Tokum diyen de iki tabak yiyor {h}. Paket yapayım giderken.', 'Olmaz öyle, süzülmüşsün! Az koyarım.', 'Peki {h}, ama ocakta duruyor, bil.'] : ['Babaannene söyleme, küser {h}.'])
        return null
      case 'cay':
        if (yes || fit(text, words, ['demli', 'acik', 'sekersiz', 'sekerli', 'bir bardak', 'cay']) > 0) return c.flat ? this.say(m, c, ['Tavşan kanı! Al {h}, dökme üstüne.', 'Buyur {h}, ince belli bardakta. Şekeri yanında.'], '', { t: 'heal', v: 25, food: 'Çay içtin' }) : this.say(m, c, ['Gel o zaman {h}, zile bas!'])
        if (no) return this.say(m, c, ['Çaysız muhabbet olur mu {h}? Neyse, canın sağ olsun.'])
        return null
      case 'nasil':
        if (fit(text, words, BAD) > 0) return this.comfort(m, c, text)
        if (fit(text, words, GOOD) > 0 || yes) return this.say(m, c, m.kin ? ['Oh, çok şükür {h}. Senin iyi olman bize yeter.', 'İyi ol da {h}, gerisi gelir.'] : ['Ne güzel {h}, keyfin daim olsun.', 'Sevindim {h}. Bir şey lazım olursa sor.', 'İyi iyi {h}. Harput’a çıktın mı bu aralar?|harput'])
        return null
      case 'harput':
        if (yes) return this.say(m, c, ['Güzel, değil mi {h}? Akşamüstü bir daha git, ışığı başka olur.', 'Demek gördün eğri minareyi. Düzeltmeye kalkma sakın!'])
        if (no) {
          const p = c.find('harput kalesi')
          return p ? this.say(m, c, ['Olur mu öyle şey {h}! Haritana işaretledim, hemen çık.'], '', { t: 'way', p }) : this.say(m, c, ['Mutlaka git {h}.'])
        }
        return null
      case 'takim':
        if (fit(text, words, ['elazig', 'bordo', 'gakgos', 'sizin', 'bizim']) > 0) {
          this.feel(m, 1)
          return this.say(m, c, ['İşte bu! Omuz omuza {h}! Bordo beyaz!', 'Helal {h}! Maçta görüşürüz.'], '', { t: 'cheer' })
        }
        if (no) return this.say(m, c, ['Takımsız olmaz, seni Elazığsporlu yaptım {h}.'])
        this.mem.facts.takim = text.slice(0, 24)
        this.save()
        return this.say(m, c, ['Eh, olsun {h}. Ama bu şehirdeyken Elazığspor!', 'Saygı duyarım. Yine de bir maça gel, fikrin değişir {h}.'])
      case 'is':
        this.mem.facts.is = text.replace(/^(ben|bir)\s+/, '').slice(0, 26)
        this.save()
        return this.say(m, c, ['Allah kolaylık versin {h}. Ekmek kolay kazanılmıyor.', 'Güzel iş {h}. Severek yapıyorsan ne âlâ.'])
      case 'hikaye':
        if (no) return this.say(m, c, ['Peki {h}, başka zamana kalsın.'])
        return yes || (words.length < 3 && fit(text, words, ['selam', 'merhaba', 'naber$', 'nasilsin']) === 0) ? this.tale(m, c) : null
      case 'bilmece?':
        return no ? this.say(m, c, ['Korktun mu yoksa {h}?']) : yes ? this.riddle(m, c) : null
      case 'bilmece': {
        const r = RIDDLES[m.riddle]
        if (fit(text, words, r[1]) > 0) {
          this.feel(m, 1)
          return this.say(m, c, ['Bildin! Aferin {h}. Bir tane daha?|bilmece?', 'Vay be, kafa çalışıyor {h}! Bir daha sorayım mı?|bilmece?'], '', { t: 'cheer' })
        }
        if (no || text.includes('cevap') || text.includes('soyle')) return this.say(m, c, [`Cevabı: ${r[2]} Bir tane daha?|bilmece?`])
        return this.say(m, c, [`Yok, değil! Cevap: ${r[2]} Bir daha sorayım mı?|bilmece?`, `Bilemedin {h}: ${r[2]} Yenisini sorayım mı?|bilmece?`])
      }
      case 'yol':
        if (no) return this.say(m, c, ['İyi {h}, bilen gezer zaten.'])
        if (yes && words.length < 2) {
          m.ask = 'yol'
          return { text: this.fill('Nereye gideceksin {h}?', m, c) }
        }
        return this.way(m, c, text, words.length <= 4 && fit(text, words, ['merhaba', 'selam', 'nasilsin']) === 0)
      case 'lokanta':
      case 'eczane':
        return yes ? this.way(m, c, ask, true) : no ? this.say(m, c, ['Peki {h}.']) : null
    }
    return null
  }

  /** what the player might want to say next */
  quick(m: Mind, c: Scene): string[] {
    const me = m.pal ?? m.kin
    const with0 = !!me && !!c.folk?.party.includes(me)
    switch (m.ask) {
      case 'plan': return ['Maça gidelim', 'Harput’a çıkalım', 'Yemek yiyelim', 'Şehri gezelim']
      case 'cikalim': return ['Olur, gidelim', 'Sonra gideriz']
      case 'ac': return ['Evet, çok açım', 'Sağ ol, tokum']
      case 'cay': return ['Olur, demli olsun', 'Hayır, sağ ol']
      case 'nasil': return ['İyiyim, sen nasılsın?', 'Pek iyi değilim']
      case 'harput': return ['Evet, gittim', 'Hayır, gitmedim']
      case 'takim': return ['Elazığspor!', 'Takım tutmuyorum']
      case 'hikaye': return ['Evet, anlat', 'Sonra dinlerim']
      case 'bilmece?': return ['Sor bakalım', 'Hayır']
      case 'bilmece': return ['Pes ediyorum', 'Bir ipucu yok mu?']
      case 'yol': return ['Stadyum nerede?', 'En yakın eczane nerede?', 'Harput Kalesi nerede?', 'Hayır, sağ ol']
      case 'ogret': return ['Ben de bilmiyorum', 'Boş ver']
      case 'lokanta':
      case 'eczane': return ['Evet, göster', 'Gerek yok']
    }
    if (m.pal) return [...(with0 ? [] : ['Gel benimle']), ...['Maça gidelim', 'Harput’a çıkalım', 'Yemek yiyelim', 'Şehri gezelim'].slice(0, with0 ? 4 : 3), with0 ? 'Artık eve dönebilirsin' : 'Nasılsın?', 'Görüşürüz']
    const all: [string, string][] = m.kin
      ? [['hikaye', 'Eskileri anlat'], ['ac', 'Karnım aç'], ['x', 'Harçlık verir misin?'], ['cay', 'Çay var mı?'], m.kin === 'suna' ? ['mehmet', 'Dedem nasıl?'] : ['suna', 'Babaannem nasıl?'], ['bilmece', 'Bilmece sor'], ['araba', 'Arabam nasıl?'], ['spor', 'Maç ne zaman?'], ['ozledim', 'Seni seviyorum'], ['harput', 'Harput’u anlat']]
      : [['nasilsin', 'Nasılsın?'], ['kimsin', 'Adın ne?'], ['harput', 'Nereyi gezeyim?'], ['ac', 'Ne yenir burada?'], ['spor', 'Maç ne zaman?'], ['is', 'Ne iş yapıyorsun?'], ['fikra', 'Fıkra anlat'], ['gorev', 'Canım sıkıldı'], ['hikaye', 'Eskiden nasıldı?'], ['hava', 'Hava nasıl?']]
    const gift = this.mem.gift === new Date().toDateString()
    const l = all.filter(([id, t]) => !m.asked.has(id) && !(id === 'x' && (gift || !c.flat)) && t).slice(0, 3)
    if (l.length < 2) m.asked.clear()
    const out = l.map((x) => x[1])
    if (!m.kin) out.splice(1, 0, 'En yakın eczane nerede?')
    if (m.kin && c.folk) out.splice(1, 0, with0 ? pick(['Artık eve dönebilirsin', 'Yemeğe lokantaya gidelim']) : pick(['Hadi gezelim', 'Harput’a çıkalım', 'Maça gidelim']))
    out.push('Görüşürüz')
    return out
  }
}

/** two people who stop for a word: lines in turn */
export function gossip(c: Pick<Scene, 'rain' | 'snow' | 'hour'>): string[] {
  const l: string[][] = [
    ['Akşam çaya gelin!', 'Geliriz inşallah.', 'Orcik de var!'],
    ['Maça gidecek misin?', 'Kaçırır mıyım hiç!', 'Omuz omuza!'],
    ['Pazar ateş pahası.', 'Sorma, domatese bakamıyorum.'],
    ['Oğlan üniversiteyi kazandı!', 'Maşallah, gözün aydın!'],
    ['Hazar’a gidelim pazar günü.', 'Semaver benden!'],
    ['Suna teyze yine el salladı.', 'Allah uzun ömür versin.'],
    ['Nerelerdesin, görünmüyorsun?', 'İş güç işte, sen nasılsın?', 'İyi, çok şükür.'],
    ['Dizinin sonunu izledin mi?', 'Anlatma, izlemedim daha!'],
  ]
  if (c.rain) l.push(['Şemsiyen var mı?', 'Yok, koş koş!'], ['Bu yağmur dinmez.', 'Çiftçiye yarar.'])
  if (c.snow) l.push(['Yarın okullar tatil mi?', 'Çocuklar dua ediyor!'])
  if (c.hour > 20 || c.hour < 6) l.push(['Geç oldu, eve gidelim.', 'Bir çay daha içseydik.'])
  return pick(l)
}
const SHOUT = {
  korna: ['Ne çalıyorsun kardeşim!', 'Sağır mıyız?', 'Acelen ne?', 'Tamam be, gördük!'],
  hiz: ['Yavaş be!', 'Burada çocuk var!', 'Ehliyeti nereden aldın?', 'Az kalsın çarpıyordu!'],
  silah: ['Silahı var!', 'Aman Allah’ım!', 'Kaçın!', 'Polis çağırın!'],
  selam: ['Selam gakgo!', 'Kolay gelsin.', 'Hayırlı günler.', 'Merhaba hemşerim.', 'Eyvallah.'],
  gece: ['Hayırlı geceler.', 'Geç kaldık yine.', 'İyi akşamlar.'],
  yagmur: ['Of, ıslandım!', 'Şemsiyeyi unuttum!'],
  carpma: ['Önüne baksana!', 'Pardon kardeşim.', 'Yavaş yavaş…'],
} as const
export const shout = (k: keyof typeof SHOUT): string => pick(SHOUT[k])
