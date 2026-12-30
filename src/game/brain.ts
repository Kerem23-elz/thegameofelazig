/**
 * What the people of the city think and say. Everything happens on the player's own machine: no service is asked,
 * nothing that is typed leaves the game. A sentence is folded to plain letters, matched against stems (Turkish piles its
 * endings onto the word, so a stem is enough) with room for typing errors, and answered out of what the person knows:
 * who they are, what was said before, the hour, the weather, the match, the state of the player.
 */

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
}
export interface Place {
  name: string
  x: number
  z: number
  dist: number
  dir: string
}
export type Act = { t: 'way'; p: Place } | { t: 'heal'; v: number; food: string } | { t: 'money'; v: number } | { t: 'flee' } | { t: 'bye' } | { t: 'cheer' }
export interface Reply {
  text: string
  act?: Act
}
export type Kin = 'suna' | 'mehmet'
type Trait = 'neseli' | 'huysuz' | 'sakin' | 'konuskan'
export interface Mind {
  name: string
  kin?: Kin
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
}
interface Memory {
  you: string
  bond: Record<Kin, number>
  met: Record<Kin, number>
  gift: string
  facts: Record<string, string>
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
      else if (typos && k.length >= 5 && w.length >= k.length - 1 && (close(w.slice(0, k.length), k) || close(w.slice(0, k.length + 1), k) || close(w.slice(0, k.length - 1), k))) b = Math.max(b, 0.7 + k.length * 0.06)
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
const BAD = ['kotu', 'uzgun', 'mutsuz', 'yorgun', 'berbat', 'iyi degil', 'fena$', 'bitkin', 'moral', 'canim sik', 'dertli', 'agla', 'yalniz']
const WAY = ['nerede', 'nerde', 'nasil gid', 'nasil var', 'yol tarif', 'tarif et', 'yolu goster', 'yolu', 'goster', 'ariyorum', 'en yakin', 'ne tarafta', 'ne tarafa', 'nereden', 'git', 'gotur', 'var mi', 'biliyor musun', 'bul$']
const STOP = new Set('nerede nerde neresi nasil giderim gidilir gidebilirim gitmek gidecegim gidiyorum varirim yol yolu yolunu tarif tarifi et eder misin musun misiniz bana goster gosterir ariyorum en yakin yakinda yakinlarda ne tarafta tarafa nereden bir var mi biliyor musunuz bul istiyorum lazim burada buralarda bu su o acaba ben sen de da ya hangi kadar uzak mi mu soyle soyler lutfen git gotur iyi guzel'.split(' '))

const SMALL: Record<string, Lines> = {
  unknown: ['Onu tam anlayamadım {h}, başka türlü söyle hele.', 'Bak onu bilmem {h}. Ama Elazığ’ı, yolları, yemekleri sor, anlatırım.', 'Hmm… “{soz}” dedin ya, biraz açsana {h}.', 'Allah Allah, “{soz}” ha? Ben duymadım bunu.', 'Valla {h}, o konuda sana yalan söylemeyeyim, bilmiyorum.'],
  suna: ['Kulağım ağır işitiyor {h}, bir daha söyle.', '“{soz}” mu dedin? Bu yeni laflara aklım ermiyor {h}. Yemek yapayım ben sana.', 'Bilmem ki {h}, sen dedene sor onu, o televizyondan her şeyi duyuyor.'],
  mehmet: ['“{soz}” dedin… Bizim zamanımızda yoktu bu {h}. Anlat da öğreneyim.', 'Onu bilmem {h}, ama yol sorarsan, araba sorarsan buradayım.', 'Dur gözlüğümü takayım, sanki öyle daha iyi duyuyorum. Bir daha söyle {h}.'],
}

export class Brain {
  mem: Memory
  constructor() {
    const d: Memory = { you: '', bond: { suna: 5, mehmet: 5 }, met: { suna: 0, mehmet: 0 }, gift: '', facts: {} }
    try {
      const s = JSON.parse(localStorage.getItem(STORE) || '{}')
      this.mem = { ...d, ...s, bond: { ...d.bond, ...s.bond }, met: { ...d.met, ...s.met }, facts: { ...s.facts } }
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
  mind(o: { female: boolean; old?: boolean; name?: string; role?: string; kin?: Kin }): Mind {
    return {
      name: o.name ?? pick(o.female ? WOMEN : MEN) + ' ' + pick(LAST),
      kin: o.kin,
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
    }
  }

  private call(m: Mind): string {
    const you = this.mem.you
    if (you && Math.random() < 0.4) return you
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
      .replace('{is}', m.job)
      .replace('{semt}', c.district || 'merkez')
      .replace('{arac}', c.car)
      .replace('{mac}', c.match)
      .replace('{soz}', soz)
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
    if (c.armed && !m.kin) return this.say(m, c, ['Aman {h}, indir şunu elinden! Ne istiyorsan söyle.', 'Silahla konuşulmaz {h}, korkutma insanı.'])
    if (m.bond < -3 && !m.kin) return this.say(m, c, ['Yine mi sen? Önce bir özür dile.', 'Seninle konuşacak bir şeyim yok.'])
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

    // ---- the answer to what was asked ----
    let best: Intent | null = null,
      bs = 0
    for (const i of INTENTS) {
      const s = fit(text, words, i.k)
      if (s > bs) {
        bs = s
        best = i
      }
    }
    if (best?.id === 'hikaye') best = INTENTS.find((i) => (i.id === 'fikra' || i.id === 'bilmece') && fit(text, words, i.k) > 0) ?? best
    if (best?.id === 'selam' && m.turns > 2 && text.includes('iyi geceler')) best = INTENTS.find((i) => i.id === 'gorusuruz')!
    const strong = bs > 2.2 || (best?.id === 'kufur' && bs > 0)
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
      const r = this.way(m, c, text, wayS > 1.5 && (bs < 1.4 || place))
      if (r) return r
    }
    if (best && bs >= 1) return this.use(m, c, best)
    if (isYes || isNo) return this.say(m, c, isYes ? ['Tamam {h}, iyi o zaman.', 'Güzel. Başka?', 'Anlaştık {h}.'] : ['Peki {h}, sen bilirsin.', 'Olsun, zorla değil ya {h}.'])
    if (fit(text, words, GOOD) > 0) return this.say(m, c, ['Ne güzel {h}, hep iyi olsun.', 'Sevindim {h}.'])
    if (fit(text, words, BAD) > 0) return this.comfort(m, c, raw)
    // no idea; perhaps it is a place
    const p = words.length <= 4 ? this.way(m, c, text, false) : null
    if (p) return p
    const soz = raw.trim().split(/\s+/).slice(0, 4).join(' ').replace(/[?.!,“”"]+$/, '')
    return this.say(m, c, m.kin ? [...SMALL[m.kin], ...SMALL.unknown.slice(2, 4)] : SMALL.unknown, soz)
  }
  private use(m: Mind, c: Scene, i: Intent): Reply {
    if (i.bond) this.feel(m, i.bond)
    m.topic = i.id
    m.asked.add(i.id)
    if (i.id === 'kufur' && !m.kin) {
      const act: Act | undefined = m.bond <= -5 ? { t: 'bye' } : undefined
      return this.say(m, c, i.any as Lines, '', act)
    }
    const l = (m.kin && i[m.kin]) || i.any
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
        return yes || words.length < 3 ? this.tale(m, c) : null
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
    switch (m.ask) {
      case 'ac': return ['Evet, çok açım', 'Sağ ol, tokum']
      case 'cay': return ['Olur, demli olsun', 'Hayır, sağ ol']
      case 'nasil': return ['İyiyim, sen nasılsın?', 'Pek iyi değilim']
      case 'harput': return ['Evet, gittim', 'Hayır, gitmedim']
      case 'takim': return ['Elazığspor!', 'Takım tutmuyorum']
      case 'hikaye': return ['Evet, anlat', 'Sonra dinlerim']
      case 'bilmece?': return ['Sor bakalım', 'Hayır']
      case 'bilmece': return ['Pes ediyorum', 'Bir ipucu yok mu?']
      case 'yol': return ['Stadyum nerede?', 'En yakın eczane nerede?', 'Harput Kalesi nerede?', 'Hayır, sağ ol']
      case 'lokanta':
      case 'eczane': return ['Evet, göster', 'Gerek yok']
    }
    const all: [string, string][] = m.kin
      ? [['hikaye', 'Eskileri anlat'], ['ac', 'Karnım aç'], ['x', 'Harçlık verir misin?'], ['cay', 'Çay var mı?'], m.kin === 'suna' ? ['mehmet', 'Dedem nasıl?'] : ['suna', 'Babaannem nasıl?'], ['bilmece', 'Bilmece sor'], ['araba', 'Arabam nasıl?'], ['spor', 'Maç ne zaman?'], ['ozledim', 'Seni seviyorum'], ['harput', 'Harput’u anlat']]
      : [['nasilsin', 'Nasılsın?'], ['kimsin', 'Adın ne?'], ['harput', 'Nereyi gezeyim?'], ['ac', 'Ne yenir burada?'], ['spor', 'Maç ne zaman?'], ['is', 'Ne iş yapıyorsun?'], ['fikra', 'Fıkra anlat'], ['gorev', 'Canım sıkıldı'], ['hikaye', 'Eskiden nasıldı?'], ['hava', 'Hava nasıl?']]
    const gift = this.mem.gift === new Date().toDateString()
    const l = all.filter(([id, t]) => !m.asked.has(id) && !(id === 'x' && (gift || !c.flat)) && t).slice(0, 3)
    if (l.length < 2) m.asked.clear()
    const out = l.map((x) => x[1])
    if (!m.kin) out.splice(1, 0, 'En yakın eczane nerede?')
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
/** what the grandparents say to each other, or to themselves */
export const HOMETALK: [Kin, string][][] = [
  [['suna', 'Mehmet, sesini kıs şunun!'], ['mehmet', 'Kıstım ya hanım, duymuyorum ki.']],
  [['mehmet', 'Suna, gözlüğüm nerede?'], ['suna', 'Burnunun üstünde Mehmet!']],
  [['suna', 'İlacını içtin mi?'], ['mehmet', 'İçtim, içtim… İçtim mi acaba?']],
  [['mehmet', 'Çay taze mi?'], ['suna', 'Şimdi demledim, bekle.']],
  [['suna', 'Bu torun hiç yemek yemiyor.'], ['mehmet', 'Sen de bana yemediğimi söylüyorsun, on kilo aldım.']],
  [['mehmet', 'Yarın hava açacakmış.'], ['suna', 'Halıları silkeleriz o zaman.']],
]
