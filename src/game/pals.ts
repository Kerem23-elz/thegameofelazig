import type { Scene } from './brain'

/** the family and the friends of the player: who they are, how they talk and what they say when they are out together */
export type Kin = 'suna' | 'mehmet'
export type Pal = 'volkan' | 'tuba' | 'eymen' | 'omer' | 'egemen' | 'ceyhun'
export type Who = Kin | Pal
export type Plan = 'mac' | 'harput' | 'gez' | 'yemek' | 'ev' | 'yer'
export type Group = 'anababa' | 'kuzen' | 'arkadas'

export const PALS: Pal[] = ['volkan', 'tuba', 'eymen', 'omer', 'egemen', 'ceyhun']
export const isPal = (s: string | undefined): s is Pal => !!s && (PALS as string[]).includes(s)
export const FOLK: Record<Who, { name: string; rel: string; group: Group | 'buyuk'; call: string[] }> = {
  suna: { name: 'Suna babaanne', rel: 'babaannen', group: 'buyuk', call: [] },
  mehmet: { name: 'Mehmet dede', rel: 'deden', group: 'buyuk', call: [] },
  volkan: { name: 'Volkan', rel: 'baban', group: 'anababa', call: ['aslanım', 'evladım', 'canım'] },
  tuba: { name: 'Tuba', rel: 'annen', group: 'anababa', call: ['canım', 'kuzum', 'bir tanem'] },
  eymen: { name: 'Eymen', rel: 'kuzenin', group: 'kuzen', call: ['kuzen', 'kuzi'] },
  omer: { name: 'Ömer', rel: 'kuzenin', group: 'kuzen', call: ['kuzen', 'reis'] },
  egemen: { name: 'Egemen', rel: 'arkadaşın', group: 'arkadas', call: ['kanka', 'gakgo'] },
  ceyhun: { name: 'Ceyhun', rel: 'arkadaşın', group: 'arkadas', call: ['kardeşim', 'gakgo'] },
}
/** what the game knows about them at this moment */
export interface Folk {
  /** staying with the grandparents */
  visit: Who[]
  /** out with the player */
  party: Who[]
  full: boolean
}
type Lines = string[]

// ---------- how each group answers what everybody is asked ("text|x" also asks the question x) ----------
export const OWN: Record<Group, Record<string, Lines>> = {
  anababa: {
    selam: ['Hoş geldin {h}! Nasılsın, iyi misin?|nasil', 'Gel bakayım {h}, özledim seni. Nasılsın?|nasil'],
    nasilsin: ['Seni gördüm, daha iyi oldum {h}. Sen nasılsın?|nasil', 'İyiyiz {h}. Yol biraz yordu ama değdi. Sen anlat.|acik'],
    kimsin: ['Beni tanımadın mı {h}? Ben {ad}, {rel} ya!'],
    is: ['İstanbul’da koşturmaca işte {h}. Buraya gelince nefes alıyorum.'],
    aile: ['Bizim ailede kimse kimseyi yalnız bırakmaz {h}. İstanbul’da da olsak aklımız sende.', 'Babaannenle dedene iyi bak {h}, onlar da sana bakıyor.'],
    ozledim: ['Biz de seni çok özledik {h}. İnsan İstanbul’da en çok seni arıyor.', 'Gel bir sarılayım {h}!'],
    harput: ['Çocukken seni Harput’a çıkarırdık {h}. Yine çıkalım mı?|cikalim'],
    spor: ['Uzun zamandır Elazığspor maçına gitmedim {h}. Bilet bulursan gidelim!'],
    para: ['Paran var mı {h}? Lazım olursa söyle, çekinme.'],
    gorusuruz: ['Kendine dikkat et {h}. Telefonunu açık tut!', 'Görüşürüz {h}. Hızlı sürme!'],
    suna: ['Annemin sofrası gibisi yok {h}. İstanbul’da o tadı bulamıyoruz.'],
    mehmet: ['Dedenin hikâyelerini hâlâ aynı heyecanla dinliyorum {h}.'],
    uyku: ['Erken yat {h}, uykusuz direksiyona geçme.'],
  },
  kuzen: {
    selam: ['Oo {h}, sonunda! Nasılsın?|nasil', 'Selam {h}! Bugün ne yapıyoruz?|plan'],
    nasilsin: ['İyiyim {h}, canım gezmek istiyor. Senden ne haber?|nasil', 'Bomba gibiyim {h}! Plan ne?|plan'],
    kimsin: ['{ad} ben {h}, kuzenin! Bu kadar mı unuttun?'],
    is: ['Şu an işim gezmek {h}, gerisini sonra düşünürüz.'],
    aile: ['Biz kuzenler bir araya gelince ev yerinden oynuyor {h}.', 'Babaannemin evinde toplanmak gibisi yok {h}.'],
    ozledim: ['Ben de seni özledim {h}. Hadi bir yerlere gidelim!'],
    harput: ['Harput’a çıkalım mı {h}? Kaleden fotoğraf çekeriz.|cikalim'],
    spor: ['Maça gidelim {h}! Omuz omuza yaparız.'],
    gorusuruz: ['Görüşürüz {h}! Bir dahaki sefere daha uzun kalırım.'],
    suna: ['Babaannem beni görünce ilk “zayıflamışsın” dedi {h}.'],
    mehmet: ['Dedem yine o kamyon hikâyesini anlattı {h}, ezbere biliyorum artık.'],
  },
  arkadas: {
    selam: ['Naber {h}! Ne yapıyoruz bugün?|plan', 'Oo {h}, ben de seni arayacaktım. Nasılsın?|nasil'],
    nasilsin: ['İyiyim {h}, evde sıkıldım. Bir yere gidelim mi?|cikalim', 'Aynı {h}, sen nasılsın?|nasil'],
    kimsin: ['{ad} ben {h}, dalga mı geçiyorsun?'],
    is: ['Boş ver şimdi işi gücü {h}, gezelim biraz.'],
    aile: ['Bizimkiler iyi {h}, sizinkilere de selam söyle.'],
    ozledim: ['Ben de {h}! Bu aralar az görüştük, telafi edelim.'],
    harput: ['Harput’ta gün batımı kaçmaz {h}. Çıkalım mı?|cikalim'],
    spor: ['Bordo beyaz! Maç varsa ben hazırım {h}.'],
    gorusuruz: ['Görüşürüz {h}. Canın sıkılırsa ara!'],
    suna: ['Suna teyzenin içli köftesi efsane {h}, bir daha çağırsın.'],
    mehmet: ['Mehmet amca geçen arabamı sordu, lastiklere kadar {h}.'],
  },
}
/** things people like to know about them that the lines for strangers would get wrong */
export const ABOUT: { re: RegExp; by: Partial<Record<Group, Lines>> }[] = [
  { re: /kac kardes|evli m[iu]s|cocug?u?n? var m|kocan|karin$/, by: { anababa: ['Bizim en kıymetlimiz sensin {h}, gerisini sen zaten biliyorsun.'], kuzen: ['Onu sen benden iyi bilirsin {h}, aynı aileyiz!'], arkadas: ['Yahu {h}, beni kaç yıldır tanıyorsun!'] } },
  { re: /nereli|nerede (otur|yas)|nerden gel|nereden gel|istanbul/, by: { anababa: ['İstanbul’dan geldik {h}. Kalabalık, telaş… Burada hava bile başka.', 'İstanbul’da yaşıyoruz ama kalbimiz burada {h}.'], kuzen: ['Babaannemi, dedemi ve seni görmeye geldim {h}.'], arkadas: ['Elazığlıyım {h}, başka yerde duramam.'] } },
  { re: /ne zaman (gid|don)|ne kadar kal|kac gun kal/, by: { anababa: ['Birkaç gün buradayız {h}. Sonra yine geliriz, söz.'], kuzen: ['Biraz daha buradayım {h}. Tadını çıkaralım!'], arkadas: ['Ben buradayım {h}, bir yere gittiğim yok.'] } },
  { re: /ne zaman gel/, by: { anababa: ['Yeni geldik {h}, daha bavulu açmadık.'], kuzen: ['Yeni geldim {h}!'], arkadas: ['Sen çağır, ben hemen gelirim {h}.'] } },
]
export const HELLO: Record<Group, { flat: Lines; party: Lines; any: Lines }> = {
  anababa: {
    flat: ['{h}! Gel, bir sarılayım. Nasılsın?|nasil', 'İşte geldi bizimki! Seni görmek için İstanbul’dan geldik {h}.', 'Otur yanımıza {h}. Neler yapıyorsun, anlat.|acik'],
    party: ['Efendim {h}?', 'Seninle gezmek iyi geldi {h}. Söyle?', 'Buyur {h}, sırada ne var?|plan'],
    any: ['Söyle {h}.', '{h}, iyi ki geldin. Nasılsın?|nasil'],
  },
  kuzen: {
    flat: ['{h}! Evde oturmayalım, bir yere gidelim mi?|cikalim', 'Geldin sonunda {h}! Plan ne?|plan', 'Oo {h}! Babaannem beni doyurana kadar bırakmıyor.'],
    party: ['Söyle {h}, sırada ne var?|plan', 'Efendim {h}?', 'Güzel gidiyor {h}. Şimdi nereye?|plan'],
    any: ['Naber {h}?|nasil'],
  },
  arkadas: {
    flat: ['Suna teyze beni de sofraya oturttu {h}, kalkamıyorum!', 'Burası çok rahat {h}. Çıkıyor muyuz?|cikalim'],
    party: ['Söyle {h}!', 'Şimdi nereye {h}?|plan', 'Ne var ne yok {h}?|nasil'],
    any: ['Geldim {h}! Ne yapıyoruz?|plan'],
  },
}

// ---------- who is who, asked of anybody who belongs to them ----------
export const NAMED = /(^| )(volkan|tuba|eymen|omer|egemen|ceyhun)/
const ACC: Record<Pal, string> = { volkan: 'Volkan’ı', tuba: 'Tuba’yı', eymen: 'Eymen’i', omer: 'Ömer’i', egemen: 'Egemen’i', ceyhun: 'Ceyhun’u' }
export function about(n: Pal, asker: Who, topic: 'kim' | 'nerede' | 'nezaman' | 'nasil' | 'ozle', f: Folk): Lines {
  const p = FOLK[n],
    here = f.visit.includes(n),
    out = f.party.includes(n)
  if (n === asker) return topic === 'nasil' ? ['İyiyim işte {h}, karşındayım!'] : ['O benim {h}, karşında duruyorum!']
  const N = p.name
  if (out && topic !== 'kim') return [`${N} yanında ya {h}!`, `Yanında duran kim peki {h}? ${N} orada.`]
  const elder = asker === 'suna' || asker === 'mehmet'
  if (topic === 'kim') {
    if (n === 'volkan') return elder ? ['Volkan bizim oğlan, senin baban {h}. İstanbul’da yaşıyor.', asker === 'suna' ? 'Volkan’ı ben büyüttüm {h}! Senin baban, benim ilk göz ağrım.' : 'Volkan benim oğlum, senin baban {h}. Direksiyonu ona ben öğrettim.'] : ['Volkan senin baban {h}. İstanbul’da yaşıyor.']
    if (n === 'tuba') return elder ? ['Tuba bizim gelin, senin annen {h}. Kızımdan ayırmam onu.', 'Tuba, annen {h}. İstanbul’dalar Volkan’la, aklımız hep onlarda.'] : ['Tuba senin annen {h}. Volkan’la İstanbul’dalar.']
    if (p.group === 'kuzen') return elder ? [`${N} senin kuzenin {h}, bizim torun. Bir geldi mi ev şenlenir.`, `${ACC[n]} bilmez miyim {h}? Kuzenin o. Eymen de Ömer de gözümüzün nuru.`] : [`${N} senin kuzenin {h}.`]
    return elder ? [`${N} senin arkadaşın {h}, Elazığ’dan. Efendi çocuk, severim.`, `Egemen’le Ceyhun senin arkadaşların {h}. İkisini de sofraya beklerim.`] : [`${N} senin arkadaşın {h}. Üçünüz hep beraber gezersiniz.`]
  }
  if (topic === 'nerede') {
    if (here) return asker !== 'egemen' && asker !== 'ceyhun' ? [`${N} bizde ya {h}, evde oturuyor.`] : [`${N} babaannenlerde {h}, yukarı çıkarsan görürsün.`]
    return p.group === 'anababa' ? [`${N} İstanbul’da {h}. Telefonundan çağır, gelirler.`] : p.group === 'kuzen' ? [`${N} evinde {h}. Telefonundan çağırırsan gelir.`] : [`${N} buralarda bir yerdedir {h}. Telefonundan ara, hemen gelir.`]
  }
  if (topic === 'nezaman') return here ? [`${N} geldi ya {h}, evde!`] : p.group === 'arkadas' ? [`Sen ara, ${N} on dakikaya gelir {h}.`] : [`Yakında gelir {h}, eli kulağında. Telefonundan bir çağır istersen.`]
  if (topic === 'ozle') return elder ? [`Ben de ${ACC[n]} özledim {h}. Bir çağır da gelsin.`] : ['Özlenir tabii {h}. Bir ara istersen.']
  return here ? [`${N} iyi {h}, burada, kendin sor!`] : [`${N} iyi çok şükür {h}. ${p.group === 'anababa' ? 'İstanbul’un telaşı işte. Seni soruyor hep.' : 'Geçen konuştuk, sana selamı var.'}`]
}

// ---------- "come with me", "let us go to the match" ----------
const WE = /(^| )(gidelim|gidek|gitsek|gidiyoruz|gidiyor muyuz|gider miyiz|gidebilir miyiz|gidicez|gidecegiz|cikalim|cikak|ciksak|cikar miyiz|gezelim|gezek|gezsek|gezer miyiz|dolasalim|dolasak|dolassak|turlayalim|yiyelim|yiyek|yesek|yer miyiz|izleyelim|izlesek|gelir mis\w*|gelsene|gelsenize|geliyor mus\w*|gelsen|gelmek ister mis\w*|var mis\w*|gotureyim|goturuyorum)( |$)|(^| )(gel|gelin)$/
const STAY = /(^| )((eve|evine) (don|git|donebilirsin|gidebilirsin)|(burada|burda|sen) kal|gelme(ne gerek yok)?|(artik )?gidebilirsin|sen git|ayrilalim|dagilalim|pesimi birak|takip etme|beni yalniz birak)( |$)/
export interface Wish {
  what: Plan | 'gel' | 'kal'
  /** the words that name the place */
  place?: string
}
export function wish(t: string): Wish | null {
  if (/(^| )(nasil|nerede|nerde|neden|niye|ne zaman|kim|dun|gitmistik|gittim|gittik)( |$)/.test(t)) return null
  if (STAY.test(t)) return { what: 'kal' }
  if (!WE.test(t)) return null
  if (/(^| )(mac|maca|maci|stad|stat|stadyum\w*|stadyuma|tribun\w*|elazigspor\w*)( |$)/.test(t)) return { what: 'mac' }
  if (/(^| )harput/.test(t)) return { what: 'harput' }
  if (/(^| )(yemek|yemege|yiyelim|yiyek|yesek|yer miyiz|kofte\w*|lokanta\w*|restoran\w*|kebap\w*|kebab\w*|ciger\w*|doner\w*|kahvalti\w*)( |$)/.test(t)) return { what: 'yemek' }
  const p = /^(?:(?:hadi|haydi|hayde|gel|benimle|bizimle|beraber|birlikte|babaanne|dede|sen|siz|kanka|kuzen|bugun|simdi) )*(.+?)(?:ya|ye|a|e|na|ne)(?: birlikte| beraber)? (?:gidelim|gidek|gitsek|cikalim|gider miyiz|gelir mis\w*|gelsene|gidiyoruz|gidebilir miyiz)/.exec(t)?.[1]
  if (/(^| )(ev|bizim ev)$/.test(p ?? '')) return { what: 'ev' }
  if (p && p.length > 2 && !/(^| )(disari|gezmey|gezintiy|dolasmay|bir yer|bi yer|yurumey|yuruyus|tur|bir tur|sehri|bir yerler|bi yerler|hava almay)$/.test(p)) return { what: 'yer', place: p }
  if (/gez|dolas|turla|tur at|sehr|yuru|disari|bir yer|bi yer|hava al/.test(t)) return { what: 'gez' }
  return { what: 'gel' }
}
export const AGREE: Record<Plan | 'gel' | 'kal' | 'dolu' | 'polis', Partial<Record<Who | Group | 'any', Lines>>> = {
  gel: {
    suna: ['Dur, hırkamı alayım, geliyorum {h}. Yavaş yürü ama!', 'Olur {h}, ev kaçmıyor ya. Kolumdan tut.'],
    mehmet: ['Kasketimi aldım mı tamamdır {h}. Yürü bakalım!', 'Geliyorum {h}. Arabayı sen sür, ben yolu söylerim.'],
    anababa: ['Seve seve {h}. Hadi çıkalım.', 'Tamam {h}, yanındayım.'],
    any: ['Geldim {h}, yürü!', 'Hadi {h}, ben hazırım.'],
  },
  kal: {
    suna: ['Peki {h}, ben eve döneyim, yemek ocakta. Geç kalma!'],
    mehmet: ['İyi {h}, ben eve geçeyim, haberler başlar. Dikkat et kendine.'],
    anababa: ['Tamam {h}, biz eve geçiyoruz. Haber ver bize.'],
    any: ['Tamam {h}, görüşürüz. Ararsın!', 'Oldu {h}, ben kaçtım. Güzeldi!'],
  },
  mac: {
    suna: ['Maça mı? Kulağıma pamuk koyarım, gelirim {h}! Dedenin atkısını da takarım.'],
    mehmet: ['Elazığspor mu? Beklediğim laf buydu {h}! Atkım cebimde, yürü!'],
    anababa: ['Yıllar oldu maça gitmeyeli {h}. Hadi gidelim, bordo beyaz!'],
    any: ['İşte bu {h}! Formamı giydim, yürü gidelim. Bordo beyaz!', 'Maça her zaman varım {h}! Omuz omuza!'],
  },
  harput: {
    suna: ['Harput’a mı! Doğduğum yer {h}. Arabayla çıkalım ama, dizlerim yokuşu sevmez.'],
    mehmet: ['Harput’a çıkalım {h}. Yokuşta ikinci vites, unutma!'],
    anababa: ['Harput’u çok özledim {h}. Hadi, yolu sen göster.'],
    any: ['Harput’a varım {h}! Kaleden şehre bakarız.', 'Güzel fikir {h}. Yolda müzik benden!'],
  },
  gez: {
    suna: ['Gezelim {h}, evde otura otura paslandım.'],
    mehmet: ['Bir tur atalım {h}. Sana eski sokakları göstereyim.'],
    anababa: ['Olur {h}, biraz dolaşalım. Şehir ne kadar değişmiş bakalım.'],
    any: ['Hadi {h}, şehri turlayalım!', 'Gezmek mi? Sorulur mu {h}, yürü!'],
  },
  yemek: {
    suna: ['Dışarıda yemek mi? Benimki kadar olmaz ama gelirim {h}.'],
    mehmet: ['Karnım da zil çalıyordu {h}. Köfte olsun, yanında ayran!'],
    anababa: ['Hadi yiyelim {h}. Hesap bizden, itiraz istemem!'],
    any: ['Açlıktan ölüyordum {h}! Köfteciye gidelim.', 'Yemeğe hayır denmez {h}. Yürü!'],
  },
  ev: { any: ['Tamam {h}, eve dönelim.', 'Hadi eve {h}, yorulduk zaten.'] },
  yer: { any: ['Olur {h}, oraya gidelim. Haritana işaretledim.', 'Gidelim {h}! Yolu haritana koydum.'] },
  dolu: { any: ['Kalabalık oldunuz {h}, arabaya da sığmayız. Bir dahaki sefere.', 'Yanında dört kişi var {h}, ben sonra gelirim.'] },
  polis: { any: ['Peşinde polis varken mi {h}? Önce şu işi hallet.', 'Siren sesi var {h}, ben şimdi gelmem.'] },
}
export function agree(who: Who | undefined, what: keyof typeof AGREE): Lines {
  const a = AGREE[what],
    g = who && FOLK[who].group
  return (who && a[who]) ?? (g && g !== 'buyuk' ? a[g] : undefined) ?? a.any ?? AGREE.gel.any!
}

// ---------- out together: what they say on their own ----------
export type Moment = 'geldi' | 'yuru' | 'surus' | 'hizli' | 'carpti' | 'polis' | 'dukkan' | 'ev' | 'yagmur' | 'mac' | 'gol' | 'harput' | 'varis' | 'yemek' | 'sigmadi' | 'gece'
const MOMENT: Record<Moment, Partial<Record<Who | Group | 'any', Lines>>> = {
  geldi: {
    suna: ['Geldim yavrum, soluklanayım bir.'],
    mehmet: ['Buradayım. Hangi yöne?'],
    anababa: ['Geldik! Nereye gidiyoruz?'],
    any: ['Geldim! Nereye?', 'Buradayım, yürü!'],
  },
  yuru: {
    suna: ['Şu fırın eskiden bahçeydi, inanır mısın?', 'Yavaş yürü yavrum, yetişemiyorum.', 'Hava iyi geldi, şükür.'],
    mehmet: ['Bu caddede tek şerit vardı benim zamanımda.', 'Dizler sağlam, merak etme.', 'Bak şu ustanın ekmeği meşhurdu.'],
    volkan: ['Çocukken bu sokaklarda top oynardım.', 'Şehir büyümüş, ama kokusu aynı.', 'İstanbul’da böyle yürüyemiyoruz.'],
    tuba: ['Ne güzel, hep beraberiz.', 'Bir fotoğraf çekelim mi burada?', 'Üşümüyorsun değil mi?'],
    eymen: ['Koşu yarışı var mısın kuzen?', 'Orcik alalım mı yolda?', 'Burayı videoya çekeyim.'],
    omer: ['Benim ayaklar yoruldu, arabayla mı gitsek?', 'Şuradan dönsek daha kısa sanki.', 'Kuzen, acıktım ben.'],
    egemen: ['Kanka akşama halı saha var, geliyor musun?', 'Şu arabaya bak, ses sistemine bak!', 'Bir çay içseydik iyiydi.'],
    ceyhun: ['Geçen burada kimi gördüm, tahmin et.', 'Hava tam gezmelik gardaş.', 'Bugün günlerden ne, onu bile unuttum.'],
  },
  surus: {
    suna: ['Kemerini taktın mı yavrum?', 'Ne güzel sürüyorsun, dedene benzemiyorsun.', 'Camı az aç, içim daraldı.'],
    mehmet: ['Takip mesafeni koru.', 'Vitesi zorlama, dinle motoru.', 'Kırk sene bu yolları ben sürdüm.'],
    volkan: ['Güzel sürüyorsun, içim rahat.', 'Şu kavşakta dikkat et, eskiden de karışıktı.', 'Radyoyu aç, yol müziksiz olmaz.'],
    tuba: ['Yavaş yavaş gidelim, acelemiz yok.', 'Manzara ne güzel!', 'Telefonuna bakma sürerken, olur mu?'],
    eymen: ['Müziğin sesini aç kuzen!', 'Bir dahaki sefere öne ben oturuyorum.', 'Bu araba tam yol arabası.'],
    omer: ['Kuzen, klima çalışıyor mu?', 'Daha çok var mı?', 'Benzin yeter mi, baktın mı?'],
    egemen: ['Kanka araba yağ gibi gidiyor.', 'Şarkıyı değiştir, bu olmadı.', 'Bir gün bana da sürdürürsün artık.'],
    ceyhun: ['Şuradan sağa dönersek kestirme.', 'Bu şarkı çok iyi, elleme!', 'Yol sakin bugün.'],
  },
  hizli: {
    suna: ['Yavaş! Yüreğim ağzıma geldi!'],
    mehmet: ['Ayağını çek gazdan, yarış mı bu?'],
    volkan: ['Hızını düşür, lütfen.'],
    tuba: ['Çok hızlısın, korkuyorum!'],
    any: ['Uçuyoruz kanka, yavaş biraz!', 'Vay be, hızlıyız! Ama frene de bas.'],
  },
  carpti: {
    suna: ['Aman Allah’ım! Bir yerine bir şey oldu mu?'],
    mehmet: ['Ben ne dedim? Takip mesafesi!'],
    anababa: ['İyi misin? Bir şeyin var mı?', 'Dikkat et ne olur!'],
    any: ['Oha! İyi misin?', 'Kaporta gitti gardaş…'],
  },
  polis: {
    suna: ['Bu sirenler bize mi? Ne yaptın sen?'],
    mehmet: ['Kenara çek, polise karşı gelinmez!'],
    anababa: ['Ne oluyor? Hemen dur, konuşalım!'],
    any: ['Polis! Kanka ne yaptık biz?', 'Ben bir şey görmedim, haberin olsun!'],
  },
  dukkan: {
    suna: ['Bunun pazarda yarısına var yavrum.'],
    mehmet: ['Fişi al, sonra lazım olur.'],
    anababa: ['Bir şey lazımsa al, ben öderim.'],
    any: ['Şundan da alsak mı?', 'Ben bir su alayım.', 'Çabuk ol, dışarıda bekletme.'],
  },
  ev: { any: ['Evin güzelmiş, çay var mı?', 'Oh, biraz oturalım.'], suna: ['Şu evi bir havalandır yavrum!'], anababa: ['Evine iyi bakmışsın, aferin.'] },
  yagmur: { any: ['Islandık! Bir yere girelim.', 'Şemsiye getiren var mı?'], suna: ['Başını ört, üşüteceksin!'], anababa: ['Yağmur bastırdı, arabaya geçelim.'] },
  gece: { any: ['Saat geç oldu, farkında mısın?', 'Gece Elazığ’ı başka güzel.'], suna: ['Bu saatte ben çoktan uyurdum.'] },
  mac: {
    suna: ['Bu gürültüde dedenin sesi bile duyulmuyor!'],
    mehmet: ['Presi önde kursunlar, ben söylüyorum kimse dinlemiyor!', 'Şu kanattan gelsek iş tamam.'],
    anababa: ['Atmosfer müthiş! İyi ki gelmişiz.', 'Haydi Elazığspor!'],
    any: ['Omuz omuza!', 'Bordo! Beyaz! En büyük Elazığ!', 'Bu maç bizim, göreceksin!'],
  },
  gol: { any: ['GOOOL! Gördün mü onu?', 'İşte bu be! GOL!'], suna: ['Attık mı? Attık! Aferin çocuklara!'], mehmet: ['GOL! Tansiyonum çıktı ama değdi!'] },
  harput: {
    suna: ['Ben burada doğdum yavrum. Her taşını bilirim.', 'Şu rüzgârı özlemişim.'],
    mehmet: ['Kale Urartulardan kalma, harcına süt katılmış derler.', 'Ulu Cami’nin minaresi eğridir, düzeltmeye kalkma sakın.'],
    volkan: ['Babam beni de buraya getirirdi.', 'Bütün Elazığ ayağımızın altında.'],
    tuba: ['Manzaraya bak… İyi ki çıktık.', 'Burada bir aile fotoğrafı şart.'],
    any: ['Kaleden şehir minicik görünüyor!', 'Gün batımını da bekleyelim mi?', 'Buranın havası başka ya.'],
  },
  varis: { any: ['Geldik! Güzel yermiş.', 'İşte burası. Biraz dolaşalım.'], mehmet: ['Yolu benden iyi biliyorsun artık.'], anababa: ['Güzel seçim, burayı sevdim.'] },
  yemek: {
    suna: ['Eline sağlık ustanın, ama benimki daha iyi.'],
    mehmet: ['Yanına bir de ayran… Tamamdır.'],
    anababa: ['Afiyet olsun! Hesabı ben aldım.'],
    any: ['Ellerine sağlık, efsane olmuş!', 'Bir porsiyon daha yer miyiz?', 'Doydum, yuvarlanarak gideceğim.'],
  },
  sigmadi: { any: ['Arabada yer kalmadı, ben arkadan geliyorum!'] },
}
export function speak(who: Who, m: Moment): string {
  const a = MOMENT[m],
    g = FOLK[who].group
  const l = a[who] ?? (g !== 'buyuk' ? a[g] : undefined) ?? a.any ?? ['…']
  return l[Math.floor(Math.random() * l.length)]
}

/** talks in the flat and on the way in which the visitors take part */
export function together(f: Folk, flat: boolean, c: Pick<Scene, 'match'>): [Who, string][] | null {
  const all: [Who, string][][] = flat
    ? [
        [['suna', 'Volkan, zayıflamışsın sen İstanbul’da.'], ['volkan', 'Anne, iki kilo aldım!'], ['suna', 'Yetmez, bir tabak daha ye.']],
        [['mehmet', 'Yol nasıldı oğlum?'], ['volkan', 'Malatya’dan sonra açıldı baba, rahat geldik.']],
        [['tuba', 'Anne, eline sağlık, içli köfte nefis.'], ['suna', 'Tarifini yazdım sana kızım, bavuluna koydum.']],
        [['volkan', 'Baba, tansiyon ilacını içiyor musun?'], ['mehmet', 'İçiyorum oğlum, annen sayıyor.']],
        [['tuba', 'Burada çay bile başka demleniyor.'], ['mehmet', 'Suyu Harput’tan kızım, ondan.']],
        [['eymen', 'Dede, kamyon hikâyesini anlatsana!'], ['mehmet', 'Hangisini? Kar olanı mı, köprü olanı mı?'], ['eymen', 'İkisini de!']],
        [['omer', 'Babaanne, orcik kaldı mı?'], ['suna', 'Dolabın üstünde yavrum, ama önce çorba.']],
        [['eymen', 'Ömer yine kumandayı almış.'], ['omer', 'Sıra bende, sen dün aldın!'], ['suna', 'Kavga etmeyin, terlik geliyor!']],
        [['suna', 'Oh, evim doldu, çok şükür.'], ['mehmet', 'Doldu da, koltuğumu kaptılar Suna.']],
        [['volkan', 'Çocukken bu masada ders çalışırdım.'], ['suna', 'Çalışmazdın, uyurdun oğlum.']],
        [['egemen', 'Suna teyze, bu köfte satılır valla.'], ['suna', 'Satılmaz, yenir yavrum. Uzat tabağını.']],
        [['ceyhun', 'Mehmet amca, benim araba ses yapıyor.'], ['mehmet', 'Nasıl ses? Tıkır tıkır mı, gıcır gıcır mı?']],
      ]
    : [
        [['eymen', 'Ömer, son gelen çayları öder!'], ['omer', 'Haksızlık, sen hep önde başlıyorsun!']],
        [['egemen', 'Ceyhun, geçen maçta penaltı mıydı o?'], ['ceyhun', 'Net penaltıydı! Hakem uyuyordu.']],
        [['volkan', 'Tuba, burayı hatırladın mı?'], ['tuba', 'Hatırlamaz mıyım? İlk çayımızı şurada içmiştik.']],
        [['suna', 'Mehmet, hızlı yürüme!'], ['mehmet', 'Sen yavaşsın hanım, ben değil.']],
        [['ceyhun', 'Eymen, Harput mu güzel çarşı mı?'], ['eymen', 'Orcik nerede varsa orası güzel.']],
        [['egemen', 'Ömer, halı sahada kaleye geçer misin?'], ['omer', 'Geçerim ama gol yersek suç benim değil.']],
        [['mehmet', 'Volkan, arabayı sen sürseydin.'], ['volkan', 'Bırak baba, gayet iyi sürüyor.']],
        [['suna', 'Tuba kızım, üşüdün mü?'], ['tuba', 'Yok anne, iyiyim. Hırkan sende kalsın.']],
        [['egemen', 'Akşama ne yapıyoruz?'], ['ceyhun', /bugün|oynanıyor/i.test(c.match) ? 'Maç var ya, unuttun mu?' : 'Çay ocağı, sonrası Allah kerim.']],
      ]
  const there = (w: Who) => f.party.includes(w) || (flat && (f.visit.includes(w) || w === 'suna' || w === 'mehmet'))
  const l = all.filter((t) => t.every(([w]) => there(w)) && t.some(([w]) => isPal(w) || !flat))
  return l.length ? l[Math.floor(Math.random() * l.length)] : null
}
