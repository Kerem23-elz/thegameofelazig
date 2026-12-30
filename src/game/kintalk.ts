import type { Kin, Scene } from './brain'

type Pair = [string, string?]
/** what the other of the two throws in when they hear the talk: the words, and perhaps what comes back */
export const ASIDE: Record<string, Partial<Record<Kin, Pair[]>>> = {
  ac: {
    suna: [['Mehmet, çocuğu lafa tutma, sofraya gelsin!', 'Tamam hanım, tamam.'], ['Açsan söylesene {h}! Dedene değil bana söyle, tencere bende.']],
    mehmet: [['Bana da bir tabak koy Suna!', 'Sen demin yedin Mehmet!'], ['Tuzunu az at bu sefer, tansiyonum var.', 'Tuzsuz köfte olur mu hiç?']],
  },
  cay: {
    suna: [['Çayı ben demledim, o övünüyor!', 'E ben de içiyorum, o da iş.']],
    mehmet: [['Çay mı dediniz? Benimki bitti Suna.', 'Bacağın var, kalk koy!'], ['Şekerliği de getirin gelirken.']],
  },
  araba: {
    suna: [['Yine araba mı konuşuyorsunuz? Kafam şişti!', 'Sen anlamazsın hanım, motor bu.'], ['Hızlı gitme de {h}, gerisi boş laf.']],
    mehmet: [['Araba mı? Lastik havalarına baktın mı {h}?', 'Her şeyi duyarsın, ilacını duymazsın!'], ['Yağını da kontrol et, öyle çıkma yola.']],
  },
  spor: {
    suna: [['Maç günü yine bağırma Mehmet, komşular şikâyet etti.', 'Gol olursa söz veremem.']],
    mehmet: [['Elazığspor mu dedin? Bordo beyaz!', 'Tamam Mehmet, otur, tansiyonun çıkacak.'], ['Hakem geçen hafta penaltımızı yedi, haberin olsun!']],
  },
  hikaye: {
    suna: [['O öyle olmadı Mehmet, yarısını uyduruyorsun!', 'Hikâyenin tuzu o hanım.'], ['Bunu kırk kere anlattı {h}, sen yine dinle, seviniyor.']],
    mehmet: [['Bak bunu iyi anlatır, dinle {h}.', 'Araya girme de anlatayım.'], ['Orada ben de vardım, on altı yaşındaydın Suna, on yedi değil.', 'Yaşımı karıştırma!']],
  },
  ozledim: {
    suna: [['Duydum duydum, bana da söyle {h}!']],
    mehmet: [['E bizi seven yok mu bu evde?', 'Kıskanma Mehmet, sana da sıra gelir.']],
  },
  para: { suna: [['Harçlık mı? Mehmet, cüzdanı çıkar bakayım.', 'Yine mi ben?']], mehmet: [['Babaannenin yastığının altına bak sen asıl.', 'Mehmet! Hani söylemeyecektin!']] },
  polis: { suna: [['Ne polisi? Ne karıştırıyorsun sen {h}?', 'Heyecanlanma Suna, konuşuyoruz.']], mehmet: [['Polis lafı mı geçti? Kapıyı kilitle Suna.', 'Çocuğu korkutma!']] },
  dert: { suna: [['Canın mı sıkkın senin {h}? Gel yanıma, buradayım.']], mehmet: [['Neye üzüldün sen? Kim üzdü torunumu?', 'Dur Mehmet, bir nefes alsın çocuk.']] },
  saglik: { suna: [['Hasta mısın? Nane limon koyuyorum hemen!']], mehmet: [['Babaannene hasta deme, yorganla sarar seni.', 'Sararım tabii!']] },
  hava: { suna: [['Atkını al çıkarken {h}!']], mehmet: [['Dizim sızlıyor, hava dönecek, demedi deme.', 'Senin dizin meteorolojiden iyi.']] },
  is: { suna: [['Çok yorma kendini {h}, iş bitmez.']], mehmet: [['Çalışmak iyidir. Bak ben kırk yıl çalıştım.', 'Yine başladı kırk yıla…']] },
  gorusuruz: { suna: [['Gidiyor musun? Dur, dolaptan bir şey vereyim yanına!']], mehmet: [['Yavaş sür {h}!']] },
  selam: { suna: [['Hoş geldin {h}, elimi yıkayıp geliyorum!']], mehmet: [['Kim gelmiş Suna? Oo, {h}!', 'Gözlüğünü tak da gör.']] },
  suna: { suna: [['Beni mi çekiştiriyorsunuz orada?', 'Övüyoruz hanım, övüyoruz.'], ['Adımı duydum! Ne diyor o Mehmet?']] },
  ask: {
    suna: [['Âşık mı olmuş? Kimmiş, kimlerdenmiş?', 'Suna, çocuğu sıkıştırma!']],
    mehmet: [['Âşık olan yanar {h}, ben elli dört senedir yanıyorum.', 'Ocakta yemek yanıyor, ona bak sen.']],
  },
  sir: {
    suna: [['Bana ne söylemiyormuşsunuz? Duydum hepsini!', 'Eyvah, yakalandık {h}.']],
    mehmet: [['Benden ne saklıyorsunuz bakayım? Kulağım sizde!', 'Bir şey yok Mehmet, sen haberlerine bak.']],
  },
  mehmet: { mehmet: [['Kulağım çınladı, beni mi konuşuyorsunuz?', 'İşine gelince duyuyorsun!'], ['Ben buradayım, yüzüme söyleyin!']] },
  kufur: { suna: [['O nasıl laf öyle? Buradan duydum!']], mehmet: [['Ağzını topla {h}, bu evde öyle konuşulmaz.']] },
}
/** nothing in particular was understood, but something was heard */
export const HALF: Record<Kin, Pair[]> = {
  suna: [['Ne diyor çocuk Mehmet?', '“{soz}” diyor.'], ['Haklı {h}, ben de öyle derim.'], ['Duydum sizi, duvarın da kulağı var!'], ['“{soz}” mu? Bak bunu komşuya anlatırım.', 'Sakın ha Suna!']],
  mehmet: [['Ne dedi Suna? Yarısını kaçırdım.', '“{soz}” dedi, kulağına bir baktır.'], ['Ben televizyona bakıyorum ama dinliyorum, haberin olsun.'], ['Doğru söylüyor çocuk.', 'Sen dinliyor muydun?'], ['“{soz}” ha? Bizim zamanımızda olsa…', 'Başlama yine Mehmet!']],
}

type Talk = [Kin, string][]
/** the two among themselves: out of the hour, the weather, the match and what the player has told */
export function between(c: Scene, facts: Record<string, string>, said: string[], you: string): Talk {
  const T = you || 'torun'
  const all: Talk[] = [
    [['suna', 'Mehmet, sesini kıs şunun!'], ['mehmet', 'Kıstım ya hanım, duymuyorum ki.']],
    [['mehmet', 'Suna, gözlüğüm nerede?'], ['suna', 'Burnunun üstünde Mehmet!'], ['mehmet', 'Hah, demek ondan iyi görüyorum.']],
    [['suna', 'İlacını içtin mi?'], ['mehmet', 'İçtim, içtim… İçtim mi acaba?'], ['suna', 'Getir kutuyu, sayacağım.']],
    [['mehmet', 'Çay taze mi?'], ['suna', 'Şimdi demledim, bekle.']],
    [['suna', 'Bu çocuk hiç yemek yemiyor.'], ['mehmet', 'Sen bana da öyle diyorsun, on kilo aldım.']],
    [['mehmet', 'Bulmacada beş harfli, “sabır”…'], ['suna', 'O ben oluyorum Mehmet.'], ['mehmet', 'Senin adın dört harf.']],
    [['suna', 'Yan komşu yeni perde almış.'], ['mehmet', 'Bizimkinin nesi var?'], ['suna', 'Otuz yaşında!']],
    [['mehmet', 'Karakız’ı satmayacaktım.'], ['suna', 'Yine mi o kamyon? Benden çok onu özledin.'], ['mehmet', 'Seni özlemem, hep yanımdasın.']],
    [['suna', 'Düğünümüzü hatırlıyor musun?'], ['mehmet', 'Mum elini yakmıştı. Hiç unutur muyum?']],
    [['mehmet', 'Yarın Harput’a çıkalım mı?'], ['suna', 'Dizlerin çıkarsa çıkalım.']],
  ]
  const own: Talk[] = []
  if (c.rain) own.push([['suna', 'Çamaşırları topladın mı Mehmet?'], ['mehmet', 'Hangi çamaşırları?'], ['suna', 'Eyvah, ıslandı hepsi!']])
  if (c.snow) own.push([['mehmet', 'Kar bastırdı, sobaya odun at Suna.'], ['suna', 'Kalk sen at, spor olsun.']])
  if (c.hour > 11.5 && c.hour < 13.5) own.push([['mehmet', 'Öğlen oldu, ne var yemekte?'], ['suna', 'Sırın var. Ellerini yıka.']])
  if (c.hour > 18 && c.hour < 23) own.push([['mehmet', 'Haberler başladı, gel.'], ['suna', 'Dizim başlayacak, kumanda bende!']])
  if (/bugün|oynanıyor/i.test(c.match)) own.push([['mehmet', 'Bugün maç var Suna, atkımı ver.'], ['suna', 'Sakın bağırma, tansiyonun çıkar.'], ['mehmet', 'Elazığspor için çıkmayacaksa ne için çıkacak?']])
  if (c.stars > 0) own.push([['suna', `Sirenler çalıyor Mehmet. ${T} bir şeye mi karıştı?`], ['mehmet', 'Karışmaz, benim torunum o. Karışmaz… değil mi?']])
  if (c.carHp < 45) own.push([['mehmet', `${T} arabayı çarpmış, gördün mü?`], ['suna', 'Araba boş ver, kendine bir şey olmasın.']])
  if (facts.is) own.push([['mehmet', `${T} ${facts.is} olmuş, duydun mu?`], ['suna', 'Duydum tabii, bütün apartmana söyledim!']])
  if (facts.sever) own.push([['suna', `${T} “${facts.sever} seviyorum” dedi, aklımda.`], ['mehmet', 'Benim ne sevdiğimi de tut aklında hanım.']])
  if (facts.hayvan) own.push([['suna', `${T} evde ${facts.hayvan} besliyormuş. Bize de getirse.`], ['mehmet', 'Halıya tüy döker, sonra bana kızarsın.']])
  if (facts.sinav) own.push([['suna', `${T} sınava girecekmiş, dua ediyorum.`], ['mehmet', 'Zekidir, bana çekmiş.'], ['suna', 'Allah korusun.']])
  if (facts.dert) own.push([['suna', `${T} biraz üzgündü Mehmet, içime dert oldu.`], ['mehmet', 'Gençtir, geçer. Bir çay koy, konuşuruz.']])
  for (const s of said.slice(-3)) own.push([['mehmet', `${T} “${s}” dedi, sen de duydun mu?`], ['suna', 'Duydum. Hayırlısı olsun, ne diyeyim.']], [['suna', `“${s}” demişti ya, aklım orada kaldı.`], ['mehmet', 'Kurma hemen Suna, sorarız gelince.']])
  const l = own.length && Math.random() < 0.6 ? own : all
  return l[Math.floor(Math.random() * l.length)].map(([k, t]) => [k, t[0].toLocaleUpperCase('tr') + t.slice(1)] as [Kin, string])
}
