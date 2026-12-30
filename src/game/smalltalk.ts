import type { Kin } from './brain'

/** the things people really ask each other; a line ending in "|x" asks the question x. The first pattern that fits answers. */
export interface Small {
  re: RegExp
  any?: string[]
  suna?: string[]
  mehmet?: string[]
  /** counts as this topic for the one who listens */
  id?: string
}
export const SERIOUS: Small[] = [
  {
    re: /intihar|olmek istiyorum|yasamak istemiyorum|kendimi oldur|canima kiy|kendime zarar/,
    id: 'kriz',
    any: ['Dur {h}, bunu duyduğuma üzüldüm ve ciddiye alıyorum. Şu an yalnız kalma; güvendiğin birini hemen ara. Türkiye’de 112’yi de arayabilirsin. Ben oyundaki bir karakterim, ama sana gerçekten yardım edecek insanlar var.'],
  },
  {
    re: /(oldu$|vefat|cenaze|kaybettik|rahmetli|basin sag|topraga ver)/,
    id: 'dert',
    any: ['Başın sağ olsun {h}. Allah rahmet eylesin, mekânı cennet olsun. Anlatmak istersen dinlerim.|acik'],
    suna: ['Başımız sağ olsun {h}. Gel, otur yanıma. Ağlamak ayıp değil. Nasıl biriydi, anlat bana.|acik'],
    mehmet: ['Başın sağ olsun {h}. Acı söze sığmaz. Yanındayım, istersen susarız, istersen anlatırsın.|acik'],
  },
  {
    re: /hastane(?!\w* (nere|nerde|yolu|nasil|ne tarafta|var))|ameliyat|kanser|yogun bakim|agir hasta|kaza gecirdi/,
    id: 'dert',
    any: ['Geçmiş olsun {h}, Allah şifa versin. Şimdi durum nasıl?|acik', 'Çok geçmiş olsun {h}. Yanında ol, sesini duyması bile iyi gelir.'],
    suna: ['Geçmiş olsun {h}! Hemen dua edeyim. Şimdi nasıl, doktor ne dedi?|acik'],
    mehmet: ['Geçmiş olsun {h}. Metin ol. Bir ihtiyaç varsa söyle, araba kapıda. Doktor ne diyor?|acik'],
  },
]
export const SMALLTALK: Small[] = [
  { re: /nasil tanis|nasil evlen|nasil asik|ilk gorus/, id: 'ask', any: ['Askerden döndüm, bir düğünde gördüm. Gerisi kısmet {h}.', 'Üniversitede, yağmurda aynı saçağın altında. Film gibi yani.'], suna: ['Çeşme başında {h}! Kovam devrildi, “dur ben doldurayım” dedi. Hâlâ dolduruyor.'], mehmet: ['Çeşme başında gördüm {h}. Kovasını ben devirdim aslında, hâlâ bilmiyor.'] },
  { re: /hayatin anlami|neden yasiyoruz|niye yasiyoruz/, any: ['Büyük soru {h}. Bence sevdiklerinle bir sofrada oturmak. Seninki ne?|acik'], suna: ['Sofranın kalabalık olması {h}. Gerisi laf.'], mehmet: ['Yolun kendisi {h}. Varınca yük iniyor, muhabbet bitiyor.'] },
  { re: /mutlu mu(sun|sunuz)/, any: ['Çoğu gün evet {h}. Kötü günde de yarını bekliyorum. Sen mutlu musun?|acik'], suna: ['Sen kapıdan girince mutluyum {h}. Sen mutlu musun?|acik'], mehmet: ['Çayım sıcak, hanımım yanımda. Daha ne olsun {h}?'] },
  { re: /(neden|neyden|nelerden|olumden|bir seyden|karanliktan) kork|korkuyor mu(sun|sunuz)|korkar mi(sin|siniz)/, any: ['Sevdiklerimi kaybetmekten korkarım {h}. Gerisi hallolur. Ya sen?|acik'], suna: ['Bir tek size bir şey olmasından korkarım {h}.'], mehmet: ['Bu yaşta ölümden değil, babaannenin öfkesinden korkarım {h}.'] },
  { re: /evli mi(sin|siniz)|bekar mi(sin|siniz)/, any: ['Evliyim {h}, on iki yıl oldu. Son sözü ben söylerim: “Peki canım.”', 'Bekârım {h}, annem her bayram birini buluyor!'], suna: ['Elli dört yıldır {h}. Kazana kapak bulduk işte.'], mehmet: ['Evliyim tabii {h}, bak, hanım oradan bakıyor.'] },
  { re: /cocu(gun|klarin|gunuz|klariniz) var|kac cocu/, any: ['İki tane {h}, biri okulda biri evde. Ev savaş alanı!', 'Yok daha {h}, kısmet.'], suna: ['Üç tane büyüttüm {h}. Biri senin baban, yaramazlığın da ondan.'], mehmet: ['Üç çocuk, bir sürü torun {h}. Ama sen ayrısın, onlara deme.'] },
  { re: /borc ver|borc para/, any: ['Ben de ay sonunu bekliyorum {h}, kusura bakma.', 'Dostlukla borç bir cebe girmez {h}.'] },
  { re: /^(ha){2,}h?$|^(sj|asj|sksk|random)\w*|cok komik|guldum|kahkaha/, any: ['Güldürdüm ya seni, günüm kurtuldu {h}!', 'Gül gül {h}, gülmek bedava.'], suna: ['Oy, gülüşünü yerim senin {h}!'], mehmet: ['Gördün mü, hâlâ formdayım {h}!'] },
  { re: /komik degil|sacma|kotu espri/, any: ['Tamam {h}, bir dahakine çalışır gelirim.', 'Herkesin mizahı başka {h}, alınmadım.'] },
  { re: /nerede yenir|nerde yenir|ne yenir|nerede yemek|yemek nerede/, id: 'ac', any: ['Köfteciler Sokağı’na git {h}, kokusu seni bulur. İçli köfteyle Harput köftesini iste.', 'Çarşıda sor {h}, herkes kendi ustasını över. Orciğin de tadına bak.'] },
  { re: /asker(lik|ligi|de|e)/, any: ['Sarıkamış’ta yaptım {h}, soğuğunu hâlâ rüyamda görüyorum.', 'Herkesin askerlik hikâyesi vardır {h}, benimki biraz uzun!'], suna: ['Deden askerdeyken her hafta mektup yazdım {h}, hepsi sandıkta.'], mehmet: ['Sarıkamış’ta yirmi ay {h}! Orada kamyon sürmeyi öğrendim. Kar boyumu geçiyordu.'] },
  { re: /komsu/, any: ['Komşular iyi {h}, eski mahalle kalmadı ama selam sabah sürüyor.'], suna: ['Üst kattaki halı silkeliyor {h}, yan komşu da yeni perde almış. Bizimkilerin nesi var?'], mehmet: ['Komşunun oğlu araba almış, her sabah kornayla uyandırıyor beni {h}.'] },
  { re: /televizyon|dizi|film|haberler/, any: ['Akşam bir dizi var, ailecek takılırız {h}. Sen ne izlersin?|acik'], suna: ['Dizimde kız nihayet anneannesini buldu {h}! Deden haber açınca kaçırıyorum.'], mehmet: ['Haber izlerim {h}, bir de eski kovboy filmleri. Babaannen kumandayı saklıyor.'] },
  { re: /(isim|isler|is|dersler\w*) (cok )?(yogun|zor|fazla|stres)|cok calisiyorum|vaktim yok/, id: 'is', any: ['Bir nefes al {h}, iş bitmez, ömür biter.', 'Sırayla yap {h}, hepsine birden bakınca büyük görünür. En zoru hangisi?|acik'] },
  { re: /hava.*soguk|usudum|usuyorum|donuyorum/, id: 'hava', any: ['Kalın giyin {h}, Elazığ’ın ayazı şakaya gelmez.'], suna: ['Atkını taktın mı {h}? Gel sobanın yanına.'], mehmet: ['Bir odun daha atayım sobaya {h}, otur şöyle.'] },
  { re: /hava.*sicak|terledim|bunaldim|yaniyorum/, id: 'hava', any: ['Gölgeden yürü {h}, bol su iç. Hazar’da serinlemek var şimdi.'], suna: ['Buz gibi ayran yaptım {h}, iç de kendine gel.'] },
  { re: /evleniyorum|evlenecegim|nisanlandim|nisanlaniyorum/, id: 'ask', any: ['Hayırlı olsun {h}! Allah bir yastıkta kocatsın. Düğün ne zaman?|acik'], suna: ['Aman Allah’ım {h}, gözüm aydın! Çeyizini ben işleyeceğim. Kimmiş, anlat!|acik'], mehmet: ['Hayırlı olsun {h}! Düğünde halay başı benim, dizime söz geçiririm.'] },
  { re: /dogum gunum|yas gunum/, any: ['İyi ki doğdun {h}! Nice sağlıklı yıllara.'], suna: ['İyi ki doğdun {h}! Mum yok ama kocaman bir tepsi baklava var.'], mehmet: ['İyi ki doğdun {h}! Doğduğun gün Karakız’la hastaneye nasıl gittik bir bilsen.'] },
  { re: /yeni yil|yilbasi/, any: ['Mutlu yıllar {h}! Sağlık olsun, gerisi gelir.'], suna: ['Mutlu yıllar {h}! Kestane attım sobaya.'] },
  { re: /bayram/, any: ['Bayramın mübarek olsun {h}! Büyüklerin elini öptün mü?|acik'], suna: ['Bayramda şekerin en güzelini sana ayırırım {h}.'] },
  { re: /(sinavi|sinavdan|dersi|dersten) (gec|kazan|yuksek|iyi)|mezun oldum|universiteyi kazan/, id: 'okul', any: ['Tebrikler {h}! Emeğin karşılığını almışsın.'], suna: ['Aferin benim {h}! Bütün apartmana söyleyeceğim!'], mehmet: ['Aslan be! Alnından öperim {h}.'] },
  { re: /(sinavdan|dersten) (kal|kot|dus)|sinavim kotu|zayif aldim/, id: 'dert', any: ['Bir sınavla dünya batmaz {h}. Neresi zor geldi, oradan başla.|acik'], suna: ['Canın sağ olsun {h}, bir dahaki sefere yaparsın. Gel, bir şey ye.'], mehmet: ['Ben ehliyeti üçüncüde aldım {h}, kırk yıl kaza yapmadım. Yine dene.'] },
  { re: /canim sikil|sikildim|yapacak bir sey yok/, any: ['Harput’a çık {h}, rüzgâr alır sıkıntıyı.', 'Birini ara, bir çay için {h}. Yalnız başına daha çok sıkılır insan.'], suna: ['Gel hamur açalım {h}, eli iş tutanın canı sıkılmaz.'], mehmet: ['Tavla açayım mı {h}? Yenilince küsmek yok.'] },
  { re: /tavla|okey oyna|satranc|kagit oyna/, any: ['Oynarım {h}, ama iddiasına çay ısmarlarsın.'], mehmet: ['Tavlada beni yenen daha doğmadı {h}. Geçen yıl bir kere yenildim, o da zar tuttu.'], suna: ['Deden tavlada yenilince zarı suçlar {h}, sakın inanma.'] },
  { re: /telefon|internet|bilgisayar|instagram|tiktok|youtube/, any: ['Elimizden düşmüyor {h}. Bazen kapatıp yürümek iyi geliyor.'], suna: ['Ben bir tek yeşil tuşu bilirim {h}, bas konuş.'], mehmet: ['Torunlardan biri kurdu, “kaydır” diyor {h}. Neyi kaydıracağım, yağlı mı bu?'] },
  { re: /oyun oyna|bilgisayar oyunu|video oyun/, any: ['Oynarım arada {h}. Bizim şehrin oyunu varmış diyorlar, doğru mu?'], mehmet: ['Bizim oyunumuz çelik çomaktı {h}. Seninki ne?|acik'] },
  { re: /uzayli|ufo/, any: ['Gelseler önce orcik ikram ederiz {h}, sonra konuşuruz.', 'Görmedim {h}, ama Harput’ta gece yıldızlara bakınca insan düşünüyor.'] },
  { re: /hayalet|cin var|peri/, any: ['Eskiler Harput’ta neler anlatır neler {h}. Ben görmedim, görmek de istemem.'], suna: ['Geceleyin öyle şeyler konuşulmaz {h}!'] },
  { re: /siyaset|secim|cumhurbaskan|parti(ye|si)|oy ver/, any: ['Siyaset konuşunca çay soğuyor {h}, başka şey konuşalım.'], suna: ['Bu evde siyaset yasak {h}, geçen bayram az kalsın sofra dağılıyordu.'] },
  { re: /zengin ol|piyango|milyoner/, any: ['Zengin olsan ne alırdın {h}? Ben Hazar’da küçük bir ev.|acik'], mehmet: ['Bizim zenginliğimiz sizsiniz {h}. Ama piyango çıkarsa Karakız’ı geri alırım.'] },
  { re: /en buyuk hayal|hayalin ne|hayalin var/, any: ['Küçük bir dükkân, önünde iki sandalye {h}. Senin hayalin ne?|acik'], suna: ['Hepinizi bir sofrada görmek {h}. Senin hayalin ne?|acik'], mehmet: ['Karakız’la bir kere daha Keban yolu {h}. Ya seninki?|acik'] },
  { re: /pisman/, any: ['Söyleyemediğim sözlere pişmanım {h}, söylediklerime değil. Sen?|acik'], mehmet: ['Karakız’ı satmak {h}. Bir de fotoğraflarını az çekmek.'], suna: ['Okuyamadığıma {h}. O yüzden sen oku diye dilimde tüy bitiyor.'] },
  { re: /yalan soyle|bana yalan|dogru mu soyl/, any: ['Yalanım yok {h}, bilmediğimi de bilmiyorum derim.'] },
  { re: /ne dusunuyorsun|ne diyorsun buna|sence nasil/, any: ['Dürüst olayım {h}: sen ne istediğini zaten biliyorsun gibi geliyor. Yanılıyor muyum?|acik', 'Bence acele etme {h}, iki kere düşün.'] },
  { re: /emin misin|dogru mu bu/, any: ['Bildiğim bu {h}. Yanlışsam düzelt, alınmam.', 'Yüzde seksen eminim {h}, yirmisi nazar payı.'] },
  { re: /beni sevi?yor mu(sun|sunuz)/, id: 'ozledim', any: ['Yeni tanıştık ama kanım ısındı {h}.'], suna: ['O nasıl soru {h}? Canımsın sen benim!'], mehmet: ['Sevmesem son çayı sana verir miyim {h}?'] },
  { re: /bana kiz(gin|din) mi|kustun mu|darildin mi/, any: ['Yok {h}, niye kızayım?', 'Alındım biraz ama geçti {h}.'], suna: ['Sana küsülür mü {h}? Azıcık naz yaptım.'] },
  { re: /araba al(ir|sana|$)|motor al(ir|sana|$)/, id: 'araba', any: ['Kendim yürüyorum {h}, sana nasıl araba alayım!'], mehmet: ['Sen bir çalış, yarısını koy, öteki yarısını konuşuruz {h}.'], suna: ['Dedene sor {h}, benim param yastığın altında, araba parası etmez.'] },
  { re: /uyu(dun|yor) mu(sun|sunuz)?|iyi uyudun/, any: ['Deliksiz uyudum {h}. Sen uykunu alabildin mi?|acik'], mehmet: ['Uyumam ben {h}, gözümü dinlendiririm.'], suna: ['Dedenin horlamasıyla ne kadar uyunursa o kadar {h}.'] },
  { re: /nereye gidiyor|nereden geliyor|nereye boyle/, any: ['Çarşıya iniyorum {h}, iki ekmek bir haber. Sen nereye?|acik', 'İşten çıktım, eve {h}. Ayaklarım isyan ediyor.'], suna: ['Nereye gideyim {h}, evim burada, ocak burada.'] },
]
