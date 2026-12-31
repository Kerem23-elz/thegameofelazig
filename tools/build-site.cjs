// Generates the static site pages (index, hakkinda, galeri, indir) + the SVG icon sprite.
// Run from the project root:  node tools/build-site.cjs
const fs = require('fs')

// ---------- icon sprite (shared with the game's icon set) ----------
const src = fs.readFileSync('src/game/icons.ts', 'utf8')
const ICONS = {}
for (const m of src.matchAll(/^\s{2}(\w+): '([^']+)',$/gm)) ICONS[m[1]] = m[2]
ICONS.menu = 'M4 7h16 M4 12h16 M4 17h16'
ICONS.info = 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z M12 11v5 M12 7.8h.01'
ICONS.plus = 'M12 5v14 M5 12h14'
const FILL = new Set(['play', 'bolt', 'star'])
const sprite =
  '<svg xmlns="http://www.w3.org/2000/svg" style="display:none">' +
  Object.entries(ICONS)
    .map(([k, d]) => `<symbol id="${k}" viewBox="0 0 24 24"><path d="${d}"${FILL.has(k) ? ' fill="currentColor"' : ''}/></symbol>`)
    .join('') +
  '</svg>'
fs.writeFileSync('public/site/icons.svg', sprite)

const ic = (n, c = '') => `<svg class="ic ${c}" aria-hidden="true"><use href="/site/icons.svg#${n}"/></svg>`

// ---------- shared chrome ----------
const NAV = [
  ['/', 'Ana Sayfa', 'home'],
  ['/hakkinda.html', 'Oyun Hakkında', 'about'],
  ['/galeri.html', 'Galeri', 'gallery'],
  ['/indir.html', 'İndir', 'download'],
]
const header = (page) => `
<header class="hd">
  <div class="wrap">
    <a class="brand" href="/" aria-label="Ana sayfa"><img src="/icons/icon-192.png" alt="" /><span>The Game Of Elazığ<small>Açık dünya sürüş oyunu</small></span></a>
    <nav class="nav" id="nav" aria-label="Ana menü">
      ${NAV.map(([h, t, k]) => `<a class="l${k === page ? ' on' : ''}" href="${h}">${t}</a>`).join('\n      ')}
    </nav>
    <div class="hd-cta">
      <a class="btn pri sm" href="/play/">${ic('play', 'fill')} Online Oyna</a>
      <button class="burger" aria-label="Menü" aria-expanded="false" aria-controls="nav">${ic('menu')}</button>
    </div>
  </div>
</header>`

const footer = `
<footer class="ft">
  <div class="wrap">
    <div class="ft-grid">
      <div>
        <a class="brand" href="/"><img src="/icons/icon-192.png" alt="" /><span>The Game Of Elazığ<small>Açık dünya sürüş oyunu</small></span></a>
        <p>Gerçek Elazığ haritasında, tarayıcıda çalışan 3D açık dünya sürüş oyunu. Kurulum yok, hesap yok.</p>
      </div>
      <div><h4>Sayfalar</h4><ul>${NAV.map(([h, t]) => `<li><a href="${h}">${t}</a></li>`).join('')}</ul></div>
      <div><h4>Oyun</h4><ul><li><a href="/play/">Online oyna</a></li><li><a href="/indir.html#android">Android'e yükle</a></li><li><a href="/indir.html#ios">iPhone'a yükle</a></li><li><a href="/indir.html#pc">Bilgisayara yükle</a></li></ul></div>
      <div><h4>Bilgi</h4><ul><li><a href="/hakkinda.html#kontroller">Kontroller</a></li><li><a href="/hakkinda.html#teknik">Teknik bilgiler</a></li><li><a href="/hakkinda.html#sss">Sık sorulanlar</a></li><li><a href="/privacy">Gizlilik politikası</a></li><li><a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">Harita verisi: OpenStreetMap</a></li></ul></div>
    </div>
    <div class="ft-bot">
      <span>© ${new Date().getFullYear()} The Game Of Elazığ</span>
      <span class="made">Powered and secured by <a href="https://yazilimci-kerem.github.io/yazlimci-kerem.github.io/" target="_blank" rel="noopener noreferrer">Kerem Demir</a></span>
    </div>
  </div>
</footer>`

const head = (title, desc, img = '/trailer/poster.jpg') => `<!doctype html>
<html lang="tr">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
<title>${title}</title>
<meta name="description" content="${desc}" />
<meta property="og:type" content="website" />
<meta property="og:title" content="${title}" />
<meta property="og:description" content="${desc}" />
<meta property="og:image" content="${img}" />
<meta name="theme-color" content="#07090d" />
<link rel="manifest" href="/manifest.webmanifest" />
<link rel="icon" type="image/png" sizes="192x192" href="/icons/icon-192.png" />
<link rel="apple-touch-icon" href="/icons/apple-touch-icon.png" />
<link rel="stylesheet" href="/site/site.css" />
</head>`

const page = (page, title, desc, body, img) => `${head(title, desc, img)}
<body>
${header(page)}
<main>
${body}
</main>
${footer}
<script src="/site/site.js" defer></script>
</body>
</html>
`

const filmDialog = `
<dialog class="film" id="film" aria-label="Tanıtım filmi">
  <button class="round" aria-label="Kapat">${ic('close')}</button>
  <video controls playsinline preload="none" poster="/trailer/poster.jpg"><source src="/trailer/trailer.mp4" type="video/mp4" /></video>
</dialog>`

const band = `
<section class="sec"><div class="wrap">
  <div class="band rv">
    <h2>Hoş geldin gakgoş, memleket seni bekliyor.</h2>
    <p>Hesap yok, kurulum yok. Tarayıcıdan aç, istersen telefonuna uygulama gibi yükle. Çayın demli, yolun açık olsun.</p>
    <div class="cta"><a class="btn pri lg" href="/play/">${ic('play', 'fill')} Online Oyna</a><a class="btn lg" href="/indir.html">${ic('download')} Nasıl indirilir</a></div>
  </div>
</div></section>`

// ---------- index ----------
const WHATSAPP = 'https://whatsapp.com/channel/0029Vb9umarIt5s1RhYKnD2g'
const SH = (n) => `/shots/${n}.jpg`
const home = `
<section class="hero">
  <video id="bgfilm" autoplay muted loop playsinline poster="/trailer/poster.jpg" preload="metadata">
    <source src="/trailer/trailer-480.mp4" type="video/mp4" media="(max-width: 760px)" />
    <source src="/trailer/trailer.mp4" type="video/mp4" />
  </video>
  <div class="wrap in">
    <span class="pill"><i></i> Gakgoşlar diyarından · Ücretsiz</span>
    <h1>The Game<br />of <b>Elazığ</b></h1>
    <p class="sub">Harput'un taşından Fırat'ın ovasına, gakgoşlar diyarı Elazığ'ı gönlümüzden çıkarıp ekrana taşıdık. Kalesini, Ulu Camii'ni, çarşısını, sokağını gerçeğine benzettik. Gel, memleketi bir de bu gözle gez.</p>
    <div class="cta">
      <a class="btn pri lg" href="/play/">${ic('play', 'fill')} Hemen Oyna</a>
      <button class="btn lg" data-film>${ic('play')} Filmi sesli izle</button>
      <a class="btn lg" href="/indir.html">${ic('download')} İndir</a>
    </div>
    <div class="meta">
      <div><b>16</b>sürülebilir araç</div>
      <div><b>25.000+</b>bina · 780 yerleşim</div>
      <div><b>18</b>modifiye parçası</div>
      <div><b>24 saat</b>gün-gece döngüsü</div>
    </div>
  </div>
  <div class="vctl"><button class="round" id="bgpp" aria-label="Arka plan videosunu duraklat"><svg class="ic" aria-hidden="true"><use href="/site/icons.svg#pause"/></svg></button></div>
</section>

<section class="sec"><div class="wrap">
  <div class="head rv"><span class="eyebrow">Elazığ sevdası</span><h2 class="t">Bu oyun, bir memleket sevdasının işi.</h2><p class="lead">Elazığ'da büyüyen de, Elazığ'ı bir kere görüp gönlünü kaptıran da bilir: bu şehrin bir havası var. Harput'un yamaçlarında sabah sisi, Hazar'dan esen serin rüzgâr, çarşıda köfte kokusu, gakgoşun sıcak muhabbeti. Hepsini bir araya getirmeye çalıştık. Yollar ve binalar gerçek haritadan, yapıtlar gerçek fotoğraflarından, sevgi ise bizden.</p></div>

  <div class="row rv">
    <div class="shot"><img loading="lazy" src="${SH('castle')}" alt="Harput Kalesi'nin drone görüntüsü" /><span class="tag">${ic('drone')} Drone görüntüsü · Harput Kalesi</span></div>
    <div><span class="num">01</span><h3>Harput'un taşı, Elazığ'ın yüzü</h3><p>Harput Kalesi kayanın üstünde kendi yerinde duruyor. Eğri minaresiyle Harput Ulu Camii, Sara Hatun, Arap Baba, Meryem Ana, Şefik Gül Evi: Harput'u sokak sokak gezersin. Toplam 110 yapıt, gerçek fotoğraflarına bakılarak elle modellendi.</p>
      <ul class="ticks"><li>${ic('check')}<span>Harput'tan Valilik'e, Gar'dan Kültür Parkı'na 110 özel yapıt</span></li><li>${ic('check')}<span>Gerçek yükseklikler: Harput yamaçları 1.386 metreye çıkar</span></li><li>${ic('check')}<span>Mahalle adları, yön tarifi ve haritada arama</span></li></ul></div>
  </div>

  <div class="row rev rv">
    <div class="shot"><img loading="lazy" src="${SH('orbitcar')}" alt="Modifiye edilmiş spor araba" /><span class="tag">${ic('car')} 16 araç · 18 modifiye parçası</span></div>
    <div><span class="num">02</span><h3>Direksiyona geç, memleketi gez</h3><p>Galeriden yeni araç al, atölyede motor, turbo, fren ve lastiğini yükselt; boya, jant, spoiler ve neon ile kendine göre yap.</p>
      <ul class="ticks"><li>${ic('check')}<span>Her aracın kendi kokpiti ve direksiyonu tutan ellerin</span></li><li>${ic('check')}<span>Teknik, konfor, görünüş ve iç mekân ayarları</span></li><li>${ic('check')}<span>Takip, kokpit ve serbest kamera</span></li></ul></div>
  </div>

  <div class="row rv">
    <div class="shot"><img loading="lazy" src="${SH('crash')}" alt="Çarpışma sonrası ezilmiş araç" /><span class="tag">${ic('crash')} Gerçek zamanlı hasar</span></div>
    <div><span class="num">03</span><h3>Kaporta ezilir, hatıra kalır</h3><p>Kaporta çarpma noktasında ezilir, ön ve arka cam çatlar, tampon ve aynalar yola düşer. Aracı tamir edince eski hâline döner.</p>
      <ul class="ticks"><li>${ic('check')}<span>Çarpma şiddetine göre ezilme derinliği</span></li><li>${ic('check')}<span>Kopan parçalar yolda fizikle yuvarlanır</span></li><li>${ic('check')}<span>Zırh ve onarım kiti gibi dayanıklılık parçaları</span></li></ul></div>
  </div>

  <div class="row rev rv">
    <div class="shot"><img loading="lazy" src="${SH('shop')}" alt="Market içi" /><span class="tag">${ic('store')} Dükkân içleri</span></div>
    <div><span class="num">04</span><h3>Esnafa uğra, hâl hatır sor</h3><p>Market, eczane, fırın, kafe, lokanta, banka ve giyim mağazalarının içi var. Tezgâha git, esnafla bir selam ver, alışverişini yap. Elazığ'da kimse kapıdan eli boş dönmez.</p>
      <ul class="ticks"><li>${ic('check')}<span>Yedi farklı dükkân türü, her birinin kendi düzeni</span></li><li>${ic('check')}<span>Taksi, kurye ve VIP transfer görevleri</span></li><li>${ic('check')}<span>Çok oyunculu: oda kur, bağlantıyı gönder, 8 kişiye kadar birlikte gez</span></li><li>${ic('check')}<span>Sekiz bölümlük hikâye ve dokuz uzun vadeli hedef</span></li></ul></div>
  </div>
</div></section>

<section class="sec alt"><div class="wrap">
  <div class="head rv"><span class="eyebrow">Galeri</span><h2 class="t">Memleketten kareler</h2><p class="lead">Hepsi oyunun kendi motorundan alındı. Harput'tan şehir merkezine bir göz at.</p></div>
  <div class="mosaic rv">
    <a href="/galeri.html"><img loading="lazy" src="${SH('mosque')}" alt="Harput Ulu Camii" /><span>Harput Ulu Camii</span></a>
    <a href="/galeri.html"><img loading="lazy" src="${SH('square')}" alt="Cumhuriyet Meydanı" /><span>Cumhuriyet Meydanı</span></a>
    <a href="/galeri.html"><img loading="lazy" src="${SH('cockpit')}" alt="Kokpit" /><span>Kokpit</span></a>
    <a href="/galeri.html"><img loading="lazy" src="${SH('night')}" alt="Gece ve yağmur" /><span>Gece ve yağmur</span></a>
    <a href="/galeri.html"><img loading="lazy" src="${SH('harput')}" alt="Harput sokakları" /><span>Harput sokakları</span></a>
    <a href="/galeri.html"><img loading="lazy" src="${SH('finale')}" alt="Şehir panoraması" /><span>Şehir panoraması</span></a>
  </div>
  <div style="margin-top:30px"><a class="btn" href="/galeri.html">${ic('layers')} Tüm galeriyi gör</a></div>
</div></section>
<section class="sec"><div class="wrap">
  <div class="wa rv">
    <a class="qr" href="${WHATSAPP}" target="_blank" rel="noopener noreferrer"><img src="/site/whatsapp-qr.svg" width="240" height="240" alt="WhatsApp kanalı karekodu" /></a>
    <div>
      <span class="eyebrow">WhatsApp kanalı</span>
      <h2>Yeni araç, yeni sokak: ilk haber kanalda.</h2>
      <p>Telefonunun kamerasını karekoda tut ya da düğmeye dokun. Aynı karekodu oyunda şehrin reklam panolarında da görürsün.</p>
      <a class="btn lg wabtn" href="${WHATSAPP}" target="_blank" rel="noopener noreferrer">Kanala katıl</a>
    </div>
  </div>
</div></section>
${band}
${filmDialog}`

// ---------- hakkinda ----------
const MODS = [
  ['Teknik', 'wrench', 'Motor (3 seviye), turbo, fren (3), lastik (3), hafifletme (2). Tork, fren, yol tutuş ve ağırlık gerçekten değişir.'],
  ['Konfor', 'shield', 'Büyük depo, konfor süspansiyonu (kamera sarsıntısı azalır), güçlendirilmiş kaporta, oto onarım kiti.'],
  ['Görünüş', 'layers', 'Boya, jant rengi, cam filmi, spoiler (dudak ya da kanat) ve neon zemin ışığı.'],
  ['İç mekân', 'user', 'Torpido, koltuk, direksiyon ve aksan şeridi renkleri. Her aracın kendi iç tasarımı vardır.'],
]
const about = `
<section class="phead">
  <div class="bg"><img src="${SH('mosque')}" alt="" /></div>
  <div class="wrap"><div class="crumb"><a href="/">Ana Sayfa</a> ${ic('chev')} Oyun Hakkında</div><h1>Oyun hakkında</h1><p class="lead">Elazığ'ı seven bir ekibin, Elazığ'ı seven herkes için yaptığı oyun. Neler sunduğunu, nasıl oynandığını ve hangi yapıtların gerçeğine benzetildiğini burada bulursun.</p></div>
</section>
<div class="wrap doc">
  <aside class="toc" aria-label="İçindekiler">
    <a href="#sehir" class="on">Şehir ve harita</a><a href="#yapitlar">110 yapıt</a><a href="#surus">Sürüş ve araçlar</a><a href="#cokoyunculu">Çok oyunculu</a><a href="#modifiye">Modifiye</a><a href="#hasar">Hasar sistemi</a><a href="#gorev">Görev ve hikâye</a><a href="#karakter">Karakter</a><a href="#kontroller">Kontroller</a><a href="#teknik">Teknik bilgiler</a><a href="#sss">Sık sorulanlar</a>
  </aside>
  <div class="legal">
    <section id="sehir" class="rv"><h2>${ic('map')} Şehir ve harita</h2>
      <p>Harput'un kayalıklarından Fırat Üniversitesi'ne, Gar'dan Kültür Parkı'na kadar bu şehir bizim için bir sevda. Oyunun haritası uydurma değil. Yol ağı, bina taban alanları, camiler, parklar ve işletmeler OpenStreetMap'ten alınır; arazi yükseklikleri gerçek verilerle şekillenir. Bu yüzden Harput'taki kale, tarihi çarşı ve şehir merkezi gerçek yerlerinde durur.</p>
      <p>Merkez ve Harput'a ek olarak Ağın, Alacakaya, Arıcak, Baskil, Keban, Karakoçan, Kovancılar, Maden, Palu ve Sivrice ilçe merkezleri de haritada. İlçelerin yolları ve binaları OpenStreetMap'ten gelir. OSM'de bina verisi eksik olan yerlerde sokaklar boyunca bina blokları üretildi. Gerçek mesafeler yüzlerce kilometre tuttuğu için ilçeler birbirine yaklaştırıldı: her biri Merkez'den ya da komşu ilçeden bir karayoluyla bağlanır. Navigasyondan (telefon) ilçe adını yazıp rota alabilirsin.</p>
      <img class="fig" loading="lazy" src="${SH('castle')}" alt="Harput Kalesi" />
      <div class="facts"><div><b>780</b><span>yerleşim: Merkez, 10 ilçe, köyler ve mezralar</span></div><div><b>25.000+</b><span>bina</span></div><div><b>1.386 m</b><span>Harput Kalesi yüksekliği</span></div><div><b>24 saat</b><span>gün ve gece döngüsü</span></div><div><b>Yağmur</b><span>ve sis, gerçek zamanlı hava</span></div></div>
      <p>Haritayı <kbd>M</kbd> ile açıp yer arayabilir, yol tarifi alabilirsin. Mahalle adları ekranın üstünde belirir.</p></section>

    <section id="surus" class="rv"><h2>${ic('car')} Sürüş ve araçlar</h2>
      <p>On altı araç sürebilirsin: sedan ve hatchback'ler, spor otomobiller, pikaplar, minibüs ve Martı TAG taksi. Her aracın ağırlığı, torku, yol tutuşu ve fren gücü farklıdır; yokuşta ve virajda fark edersin.</p>
      <p>Takip kamerası, kokpit ve serbest kamera arasında geçiş yapabilirsin. Kokpitte direksiyonu tutan ellerini görürsün; her araç kendi torpido ve direksiyon tasarımına sahiptir. Galeriden yeni araç alırsın, araçların hepsi menüde ve galeride aynı listedir.</p>
      <img class="fig" loading="lazy" src="${SH('cockpit')}" alt="Kokpit görünümü" /></section>

    <section id="cokoyunculu" class="rv"><h2>${ic('globe')} Çok oyunculu</h2>
      <p>Ana menüdeki <b>Çok Oyunculu</b> ile herkese açık bir odaya gir ya da arkadaşların için oda kurup kodunu veya bağlantısını gönder. Aynı şehirde en çok 8 kişi birbirinin aracını ve karakterini görür, hazır sözlerle selamlaşır. Hesap gerekmez.</p>
      <p>Trafik, görevler ve para herkesin kendi oyununda kalır; saat ve hava oda sahibine göre ortaktır. Oda sahibi çıkarsa oda kapanır. Okul ya da iş yeri gibi bazı ağlar oyuncuların doğrudan bağlanmasını engelleyebilir.</p></section>

    <section id="yapitlar" class="rv"><h2>${ic('castle')} 110 yapıt, gerçeğine benzetildi</h2>
      <p>Haritadan seçtiğimiz yüz yapıtı tek tek elle modelledik. Her birinin kendi silüeti, malzemesi ve ayrıntısı var: Harput Kalesi kayanın üstünde, Harput Ulu Camii eğri tuğla minaresi ve gri düz çatısıyla, Şefik Gül Evi çıkmalı ahşap katıyla.</p>
      <div class="chips">${['Harput Kalesi','Harput Ulu Camii','Sara Hatun Camii','Meydan Camii','Ağa Camii','Arap Baba Türbesi','Üryan Baba Türbesi','Babamansur Türbesi','Ahi Musa Türbesi','Meryem Ana Kilisesi','Şefik Gül Kültür Evi','Kahve Fincanı Müzesi','Muzıkî Müzesi','Alacalı Camii','Harput Esediye Camii','Ahmet Bey Camii','Harput İlköğretim Okulu','TRT Harput Verici İstasyonu','Arkeoloji ve Etnografya Müzesi','Elazığ Valiliği','Elazığ Belediyesi','Elazığ Garı','Orduevi','Atatürk Kültür Merkezi','Kültür Parkı Kapısı','Elazığ Lisesi','Anadolu Lisesi','Atatürk Anıtı','Beyaz Çeşme',"50'ler Çarşısı",'DoubleTree Hotel','Akgün Otel','Polis Merkezi','Süryani Kadim Kilisesi','Ermeni Protestan Kilisesi','Lunapark Dönme Dolap','Devlet Tiyatrosu','Nurettin Ardıçoğlu Kültür Merkezi','Cineworld','İtfaiye Müdürlüğü','Ticaret Borsası','Hazar Düğün Sarayı','Uygur İş Merkezi','Karabulut Plaza','City Blue Pansiyon','Zafran Mesire Yeri','Asri Mezarlığı','Askerlik Şubesi','Salih Omurtak Kışlası','54. Bakım Merkezi','Subay Lojmanları','Bayındırlık Lojmanı','Çevre ve Şehircilik İl Müdürlüğü','Fırat Liman Başkanlığı','Fırat Ü. Rektörlük','Fırat Üniversitesi','Fırat Ü. Hastanesi','Fethi Sekin Şehir Hastanesi (merkez)','Fethi Sekin Şehir Hastanesi','Fırat Teknokent','Fırat Ü. Spor Salonu','Eğitim Fakültesi','Ahmet Kabaklı KYK Yurdu','Anadolu Hastanesi','Medikalpak Hastanesi','Ruh Hastalıkları Hastanesi','Dr. İkbal Demirtaş Hastanesi','Gazi Teknik Lisesi','Şehit Eyyüp Oğuz Fen Lisesi','Gazi Anadolu Lisesi','75. Yıl Anadolu Lisesi','100. Yıl Meslek Lisesi','Mehmet Zeki Okulu','Namık Kemal İlkokulu','Salim Hazardağlı İlkokulu','Mehmet Akif Ersoy İlkokulu','İstiklal İlkokulu','Çarşı Camii','Saray Camii','Hasan Tahsinpaşa Camii','Kırklar Camii','Fetih Camii','Doğukent Camii','İmam Efendi Camii','Malabadi Camii','Kışla Camii','İhsaniye Camii','Bölge Camisi','Tevfikiye Camii','Onurlar Camii','İzzet Paşa Camii','Sürsürü Yeşil Camii','Müyesser Emin Canpolat Camii','Hacı Feti Camii','Hacı Mustafa Şahin Camii','Çimento Fabrikası Camii','Hacı Sabri Camii','İmam-ı Azam Camii','Hacı Osman Camii','Karşıyaka Camii','Çırçır Şelalesi (Keban)','Palu Kalesi','Saklıkapı Kanyonu (Baskil)','Golan Kaplıcaları (Karakoçan)','Erimli Şelalesi (Arıcak)','Gölalan Gölcüğü (Ağın)','Alacakaya Mermer Ocağı','Hazar Gölü (Sivrice)','Maden Bakır Ocağı','Kovancılar Saat Kulesi'].map((n) => `<span class="chip">${n}</span>`).join('')}</div></section>

    <section id="modifiye" class="rv"><h2>${ic('wrench')} Modifiye atölyesi</h2>
      <p>Şehir Garajı'ndaki atölyede arabana toplam 18 parça takabilirsin. Parçaların bir kısmı performansı, bir kısmı yalnızca görünümü değiştirir.</p>
      <table class="tb"><thead><tr><th>Grup</th><th>Neler var</th></tr></thead><tbody>${MODS.map((m) => `<tr><td>${m[0]}</td><td>${m[2]}</td></tr>`).join('')}</tbody></table>
      <p>Her aracın ayarı ayrı saklanır. Boya, jant, spoiler ve neon, dışarıdan görünür.</p></section>

    <section id="hasar" class="rv"><h2>${ic('crash')} Hasar sistemi</h2>
      <p>Araç hasarı yalnızca bir can çubuğu değil, gözle görülür. Çarpma noktasında kaporta çöker, ön ve arka camlarda çatlak ağı oluşur, sert çarpışmada tampon ve aynalar kopup yola düşer. Parçalar fizikle yuvarlanır, bir süre sonra kaybolur.</p>
      <img class="fig" loading="lazy" src="${SH('crash')}" alt="Hasarlı araç" />
      <p>Zırhlı kaporta hasarı azaltır, onarım kiti aracı yavaşça iyileştirir. Aracı tamir ettiğinde tüm görsel hasar da sıfırlanır.</p></section>

    <section id="gorev" class="rv"><h2>${ic('taxi')} Görev ve hikâye</h2>
      <p>Telefonundan (<kbd>K</kbd>) iş alırsın: taksi yolcusu taşırsın, kurye paketi teslim edersin ya da VIP transfer yaparsın. Yolcu alıp bırakırsın, bahşiş kazanırsın, puanın yükselir.</p>
      <div class="chips"><span class="chip">${ic('taxi')} Martı TAG taksi</span><span class="chip">${ic('bag')} Kurye</span><span class="chip">${ic('star')} VIP transfer</span><span class="chip">${ic('book')} 8 bölümlük hikâye</span><span class="chip">${ic('target')} 9 uzun vadeli hedef</span></div>
      <p>Hedefler: belirli bir servete ulaşmak, araç koleksiyonu yapmak, tam seviye modifiye, taksi seferleri, kilometre ve daha fazlası. Her biri para ödülü verir.</p>
      <img class="fig" loading="lazy" src="${SH('shop')}" alt="Market içi" />
      <p>Market, eczane, fırın, kafe, lokanta, banka ve giyim dükkânlarının içine girebilirsin. Tezgâha yaklaşıp satıcıyla konuşursun.</p></section>

    <section id="karakter" class="rv"><h2>${ic('user')} Karakter</h2>
      <p>Ana menüdeki Karakter ekranında ten rengini, saç stilini ve rengini, sakalı, kıyafet renklerini ve boyunu seçersin. İstersen kameranla yüzünü tarat: ten ve saç rengin karaktere uygulanır.</p>
      <div class="notice" style="margin:22px 0">${ic('lock')}<div><b>Gizlilik.</b> Kamera görüntüsü yalnızca senin cihazında işlenir; kaydedilmez, hiçbir yere gönderilmez. Sadece birkaç renk değeri alınır. Yüzünün şeklini 3 boyuta çevirmez.</div></div></section>

    <section id="kontroller" class="rv"><h2>${ic('gamepad')} Kontroller</h2>
      <table class="tb"><thead><tr><th>Tuş</th><th>İşlev</th></tr></thead><tbody>
        <tr><td><kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd></td><td>Gaz, direksiyon, fren ve geri</td></tr>
        <tr><td><kbd>Boşluk</kbd></td><td>El freni</td></tr>
        <tr><td><kbd>V</kbd> <kbd>B</kbd></td><td>Kamera değiştir, arkaya bak</td></tr>
        <tr><td><kbd>M</kbd> <kbd>K</kbd></td><td>Harita, telefon</td></tr>
        <tr><td><kbd>H</kbd> <kbd>N</kbd></td><td>Korna, radyo</td></tr>
        <tr><td><kbd>R</kbd> <kbd>P</kbd></td><td>Aracı düzelt, duraklat</td></tr>
        <tr><td><kbd>T</kbd> <kbd>Y</kbd></td><td>Günün saatini değiştir, yağmuru aç / kapat</td></tr>
      </tbody></table>
      <p>Dükkân ve garaj girişlerinde ekrandaki ipucunu izle. Telefonda sürüş yöntemini Ayarlar'dan seçersin: joystick, ekran direksiyonu, ok tuşları ya da telefonu eğerek. Hassasiyet ve grafik kalitesi de ayarlanabilir.</p></section>

    <section id="teknik" class="rv"><h2>${ic('layers')} Teknik bilgiler</h2>
      <p>Oyun three.js ile çizilir, React ve TypeScript ile yazılmıştır. Harita verisi OpenStreetMap katkıcılarına aittir. Oyun bir web uygulamasıdır (PWA): ana ekrana eklenince kendi simgesiyle tam ekran açılır, ilk yüklemeden sonra çevrimdışı da çalışır.</p>
      <div class="chips"><span class="chip">${ic('globe')} Tarayıcıda çalışır</span><span class="chip">${ic('wifi')} Çevrimdışı destek</span><span class="chip">${ic('shield')} Hesap ve izleme yok</span><span class="chip">${ic('phone')} Telefon, tablet, bilgisayar</span></div></section>

    <section id="sss" class="rv"><h2>${ic('info')} Sık sorulanlar</h2>
      <details class="faq"><summary>Ücretsiz mi?<svg class="ic"><use href="/site/icons.svg#down"/></svg></summary><p>Evet. Hesap açmak ya da bir şey kurmak gerekmez.</p></details>
      <details class="faq"><summary>İnternet gerekir mi?<svg class="ic"><use href="/site/icons.svg#down"/></svg></summary><p>İlk açılışta oyun dosyaları ve harita verisi indirilir (yaklaşık 3 MB). Sonrasında çevrimdışı açılır.</p></details>
      <details class="faq"><summary>Telefonda takılıyor, ne yapmalıyım?<svg class="ic"><use href="/site/icons.svg#down"/></svg></summary><p>Ayarlar'dan grafik kalitesini düşür, trafik yoğunluğunu azalt. Oyun, kare hızı düşünce çözünürlüğü kendiliğinden azaltır.</p></details>
      <details class="faq"><summary>iPhone'da çalışır mı?<svg class="ic"><use href="/site/icons.svg#down"/></svg></summary><p>Safari ile açıp Ana Ekrana Ekle dersen çalışır. Adımlar için İndir sayfasına bak.</p></details>
      <details class="faq"><summary>Kamera izni neden isteniyor?<svg class="ic"><use href="/site/icons.svg#down"/></svg></summary><p>Yalnızca Karakter ekranındaki yüz tarama için. İzin vermezsen renkleri elle seçersin. Görüntü cihazından çıkmaz.</p></details>
    </section>
  </div>
</div>
${band}`

// ---------- galeri ----------
const G = [
  ['castle', 'Harput Kalesi', 'Şafakta drone görüntüsü', 'drone'],
  ['mosque', 'Harput · Meydan Camii', 'Tarihi çarşının üzerinden uçuş', 'drone'],
  ['museum', 'Arkeoloji ve Etnografya Müzesi', 'Şehir merkezinden yükselen kamera', 'drone'],
  ['square', 'Cumhuriyet Meydanı', 'Kuş bakışı, gerçek yol ağı', 'drone'],
  ['duskgtr', 'Gün batımında sürüş', 'Takip kamerası', 'surus'],
  ['cockpit', 'Kokpit', 'Direksiyonu tutan ellerinle', 'surus ic'],
  ['orbitcar', 'Serbest kamera', 'Aracın etrafında dön', 'surus'],
  ['night', 'Gece ve yağmur', 'Yanan pencereler, ıslak yol', 'surus'],
  ['crash', 'Gerçek zamanlı hasar', 'Ezilme, çatlak cam, kopan parçalar', 'surus'],
  ['shop', 'Market içi', 'Raflar, tezgâh, kasiyer', 'ic'],
  ['satici', 'Yöresel lezzetler', 'Meydanda Harput orciği ve pestil satan tezgâh', 'yaya'],
  ['forma', 'Elazığspor Store', 'Bordo beyaz forma, 23 numara', 'yaya'],
  ['avm', 'AVM içi', '14 mağaza, hepsine girilir', 'ic'],
  ['soygun', 'Ev soygunu', 'Kilidi aç, sessiz ol, süreyi kaçırma', 'ic'],
  ['hirsiz', 'Hırsız kovalamaca', 'Yakala, ödülü kap', 'yaya'],
  ['hazar', 'Hazar Gölü', 'Sivrice kıyısı, iskele ve yelkenliler', 'drone'],
  ['finale', 'Şehir panoraması', 'Gün batımında Elazığ ve Harput tepeleri', 'drone'],
]
const gallery = `
<section class="phead">
  <div class="bg"><img src="${SH('finale')}" alt="" /></div>
  <div class="wrap"><div class="crumb"><a href="/">Ana Sayfa</a> ${ic('chev')} Galeri</div><h1>Galeri</h1><p class="lead">Tanıtım filmi ve oyunun kendi motorundan alınmış kareler.</p></div>
</section>
<section class="sec" style="padding-top:60px"><div class="wrap">
  <div class="vid rv"><video controls playsinline preload="none" poster="/trailer/poster.jpg"><source src="/trailer/trailer-480.mp4" type="video/mp4" media="(max-width: 760px)" /><source src="/trailer/trailer.mp4" type="video/mp4" /></video></div>
  <div class="filters" role="tablist"><button class="on" data-f="all">Tümü</button><button data-f="drone">Drone</button><button data-f="surus">Sürüş</button><button data-f="yaya">Yaya</button><button data-f="ic">İç mekân</button></div>
  <div class="gal">
    ${G.map((g) => `<figure data-c="${g[3]}"><img loading="lazy" src="${SH(g[0])}" alt="${g[1]}" /><figcaption><b>${g[1]}</b><span>${g[2]}</span></figcaption></figure>`).join('\n    ')}
  </div>
</div></section>
<div class="lb" role="dialog" aria-modal="true" aria-label="Görsel"><button class="round x" aria-label="Kapat">${ic('close')}</button><button class="round p" aria-label="Önceki">${ic('left')}</button><button class="round n" aria-label="Sonraki">${ic('right')}</button><div><img alt="" /><div class="cap"></div></div></div>
${band}`

// ---------- indir ----------
const download = `
<section class="phead">
  <div class="bg"><img src="${SH('duskgtr')}" alt="" /></div>
  <div class="wrap"><div class="crumb"><a href="/">Ana Sayfa</a> ${ic('chev')} İndir</div><h1>İndir</h1><p class="lead">Mağaza ve APK yok. Oyun bir web uygulaması: tarayıcıdan ana ekrana eklersin, kendi simgesiyle tam ekran açılır.</p></div>
</section>
<section class="sec" style="padding-top:60px"><div class="wrap">
  <div class="rv" style="display:flex;gap:12px;flex-wrap:wrap;margin-bottom:34px"><button class="btn pri lg" id="installBtn" hidden>${ic('download')} Uygulamayı şimdi yükle</button><a class="btn lg" href="/play/">${ic('play', 'fill')} Yüklemeden oyna</a></div>
  <div class="tabs rv" role="tablist"><button data-t="android">${ic('android')} Android</button><button data-t="ios">${ic('apple')} iPhone / iPad</button><button data-t="pc">${ic('monitor')} Bilgisayar</button></div>

  <div class="pane" id="p-android">
    <ol class="steps">
      <li><b>Chrome ile aç</b><span>Bu siteyi Chrome'da açıp <b>Online Oyna</b>'ya dokun. Oyun yüklensin.</span></li>
      <li><b>Menüyü aç</b><span>Sağ üstteki üç nokta menüsüne dokun.</span></li>
      <li><b>“Uygulamayı yükle” ya da “Ana ekrana ekle”</b><span>Seçeneği seç ve onayla.</span></li>
      <li><b>Ana ekrandan başlat</b><span>Elazığ simgesine dokun. Oyun tam ekran, yatay açılır.</span></li>
    </ol>
    <div class="phone"><div class="scr"><div class="big"><img src="/icons/icon-192.png" alt="" /></div><b>The Game Of Elazığ</b><span>Ana ekrana eklendi</span></div></div>
  </div>
  <div class="pane" id="p-ios">
    <ol class="steps">
      <li><b>Safari ile aç</b><span>Mutlaka Safari kullan. Chrome ve diğer tarayıcılardan iPhone'da ana ekrana eklenemez.</span></li>
      <li><b>Paylaş simgesine dokun</b><span>Alttaki kare ve yukarı ok simgesi.</span></li>
      <li><b>“Ana Ekrana Ekle”</b><span>Listeyi aşağı kaydır ve bu seçeneği seç.</span></li>
      <li><b>Ekle</b><span>Sağ üstte Ekle'ye dokun. Simge ana ekranında belirir, oradan aç.</span></li>
    </ol>
    <div class="phone"><div class="scr"><div class="big">${ic('share')}</div><b>Ana Ekrana Ekle</b><span>Safari · Paylaş menüsü</span></div></div>
  </div>
  <div class="pane" id="p-pc">
    <ol class="steps">
      <li><b>Chrome ya da Edge ile aç</b><span>Oyun sayfasına git.</span></li>
      <li><b>Yükle simgesine tıkla</b><span>Adres çubuğunun sağındaki Yükle simgesi. Ya da menü, sonra Uygulamayı yükle.</span></li>
      <li><b>Onayla</b><span>Oyun kendi penceresinde açılır ve masaüstüne kısayol eklenir.</span></li>
    </ol>
    <div class="phone" style="aspect-ratio:16/11;width:min(420px,100%);border-radius:18px;border-width:7px"><div class="scr"><div class="big"><img src="/icons/icon-192.png" alt="" /></div><b>The Game Of Elazığ</b><span>Masaüstü uygulaması</span></div></div>
  </div>

  <div class="notice rv">${ic('info')}<div><b>İpucu.</b> İlk açılışta oyun dosyaları ve harita verisi indirilir (yaklaşık 3 MB). Sonrasında çevrimdışı da açılır. Telefonda cihazı yatay tut; takılırsa Ayarlar'dan grafik kalitesini düşür.</div></div>
</div></section>
<section class="sec alt"><div class="wrap">
  <div class="head rv"><span class="eyebrow">Gereksinimler</span><h2 class="t">Neye ihtiyacın var?</h2></div>
  <div class="reqs rv">
    <div>${ic('globe')}<b>Güncel tarayıcı</b><span>Chrome, Edge, Firefox ya da Safari. WebGL 2 desteği gerekir.</span></div>
    <div>${ic('phone')}<b>Telefon, tablet ya da bilgisayar</b><span>Dokunmatik ve klavye kontrolü hazır. Telefonu yatay tut.</span></div>
    <div>${ic('wifi')}<b>İlk açılışta internet</b><span>Yaklaşık 3 MB indirir, sonra çevrimdışı çalışır.</span></div>
    <div>${ic('shield')}<b>Hesap yok</b><span>Kayıt ya da ödeme yok. İlerlemen cihazında saklanır.</span></div>
  </div>
</div></section>
${band}`

const privacy = `
<section class="sec"><div class="wrap" style="max-width:820px">
  <div class="head"><span class="eyebrow">Gizlilik</span><h1 class="t">Gizlilik Politikası</h1><p>Son güncelleme: ${new Date().toISOString().slice(0, 10)}</p></div>
  <div class="legal">
    <h2>Kısaca</h2>
    <p>The Game Of Elazığ ücretsiz bir tarayıcı oyunudur; hesap, kayıt ya da ödeme istemez. Oyun ilerlemeniz yalnızca cihazınızda durur ve bize gönderilmez. Buna karşılık site üçüncü taraf hizmetleriyle bağlantılıdır: reklam için Google AdSense, bina cepheleri için Mapillary ve yalnızca çok oyunculu modu açarsanız oyuncuları buluşturan PeerJS ile Google ve Cloudflare STUN sunucuları. Bu hizmetlerin hangi verileri alabileceği aşağıda açıklanmıştır.</p>
    <h2>Reklamlar (Google AdSense)</h2>
    <p>Site Google AdSense ile ilişkilendirilmiştir ve sayfalarda Google reklamları gösterilebilir. Reklam gösterildiğinde Google ve iş ortakları çerez ya da benzeri tanımlayıcılar kullanabilir; IP adresiniz, tarayıcı ve cihaz bilgileriniz ile reklam etkileşimleriniz Google tarafından işlenebilir. Üçüncü taraf satıcılar (Google dâhil), bu siteye ve başka sitelere önceki ziyaretlerinize dayalı reklamlar sunmak için çerez kullanabilir. Kişiselleştirilmiş reklamları <a href="https://adssettings.google.com" target="_blank" rel="noopener noreferrer">Google Reklam Ayarları</a> sayfasından kapatabilirsiniz. Ayrıntılar: <a href="https://policies.google.com/technologies/partner-sites" target="_blank" rel="noopener noreferrer">Google, iş ortağı sitelerden gelen bilgileri nasıl kullanır</a>.</p>
    <h2>Bina cepheleri (Mapillary)</h2>
    <p>Bu özellik açık olduğunda oyun, arabanızın ya da karakterinizin oyun haritasındaki yerinin çevresi için Mapillary'den (Meta) sokak fotoğrafı ister ve binaları bu fotoğraflardan ölçerek modeller. Gönderilen konum oyun içindeki konumdur; gerçek konumunuza erişilmez ve konum izni istenmez. Her internet isteğinde olduğu gibi IP adresiniz ve tarayıcı bilgileriniz Mapillary'ye ulaşır. Fotoğraf listesi ve ölçüler tekrar istenmesin diye tarayıcınızda (IndexedDB) saklanır; fotoğrafların kendisi oyunda gösterilmez. Ayrıntılar: <a href="https://www.mapillary.com/privacy" target="_blank" rel="noopener noreferrer">Mapillary gizlilik politikası</a>.</p>
    <h2>Çok oyunculu mod (isteğe bağlı)</h2>
    <p>Bu mod yalnızca siz bir odaya girerseniz çalışır. Oyuncuların tarayıcıları birbirine doğrudan (WebRTC ile) bağlanır; bunun için oda kodu ve bağlantı bilgileri herkese açık PeerJS buluşturma sunucusundan geçer, IP adresinizi öğrenmek için de Google ve Cloudflare'in STUN sunucularına istek gider. Bu nedenle <b>IP adresiniz bu hizmetlere ulaşır ve bağlandığınız oyuncunun cihazı tarafından görülebilir</b>. Oyunculara yazdığınız takma ad, aracınız, karakterinizin görünüşü ve oyun haritasındaki konumunuz iletilir; gerçek konumunuz iletilmez. Serbest yazışma ve ses yoktur, yalnızca hazır sözler vardır. Bu bilgiler bizim tarafımızdan kaydedilmez. Takma ad olarak gerçek adınızı kullanmayın. Çocukların bu modu bir büyüğün bilgisiyle kullanmasını öneririz.</p>
    <h2>WhatsApp kanalı</h2>
    <p>Ana sayfadaki ve oyundaki karekod WhatsApp'a (Meta) giden bir bağlantıdır. Siz bağlantıyı açmadıkça WhatsApp'a veri gönderilmez; açtığınızda WhatsApp'ın kendi gizlilik koşulları geçerlidir.</p>
    <h2>Cihazınızda saklanan veriler</h2>
    <p>Oyun ilerlemeniz (para, banka bakiyesi, araçlar, modifiyeler, görev durumu, ayarlar ve çok oyunculu takma adınız) tarayıcınızın yerel depolamasında (localStorage) tutulur ve bize gönderilmez. Bu veriyi ve Mapillary önbelleğini tarayıcınızdaki site verilerini silerek istediğiniz zaman kaldırabilirsiniz.</p>
    <h2>Kamera (isteğe bağlı)</h2>
    <p>Karakter oluşturma ekranındaki yüz tarama özelliği kameranıza erişmek için izin ister. Bu özellik isteğe bağlıdır. Görüntü yalnızca cihazınızda işlenir, kaydedilmez ve hiçbir yere gönderilmez. İzni dilediğiniz zaman tarayıcı ayarlarından geri alabilirsiniz.</p>
    <h2>Çevrimdışı önbellek</h2>
    <p>Oyun hızlı açılsın ve çevrimdışı çalışabilsin diye tarayıcınız oyun dosyalarını (harita verisi, dokular, kod) önbelleğe alır. Bu dosyalar kişisel veri içermez.</p>
    <h2>Barındırma ve harita verisi</h2>
    <p>Site Vercel üzerinde barındırılır. Barındırma sağlayıcıları, tüm web sitelerinde olduğu gibi, teknik amaçlarla standart sunucu kayıtları (IP adresi, tarayıcı türü, istek zamanı) tutabilir. Bu kayıtlar bizim tarafımızdan işlenmez. Oyundaki harita, yol ve bina verileri <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> katkıcılarına aittir (ODbL).</p>
    <h2>Çocuklar</h2>
    <p>Oyun her yaştan oyuncuya uygundur ve biz çocuklardan bilerek kişisel veri toplamayız. Reklamlar için yukarıdaki AdSense bölümü geçerlidir.</p>
    <h2>Haklarınız</h2>
    <p>Sunucularımızda kişisel verinizi tutmadığımız için silinecek ya da düzeltilecek bir kayıt yoktur. Cihazınızdaki oyun verisini dilediğiniz zaman silebilirsiniz. Google, Mapillary ve diğer hizmetlerin işlediği veriler için bu şirketlerin kendi sayfalarındaki yolları kullanabilirsiniz. 6698 sayılı KVKK ve ilgili mevzuat kapsamındaki sorularınız için aşağıdaki geliştirici sayfası üzerinden bize ulaşabilirsiniz.</p>
    <h2>Değişiklikler</h2>
    <p>Bu politika değiştiğinde yeni hâli bu sayfada, güncelleme tarihiyle birlikte yayımlanır.</p>
    <h2>İletişim</h2>
    <p>Geliştirici: <a href="https://yazilimci-kerem.github.io/yazlimci-kerem.github.io/" target="_blank" rel="noopener noreferrer">Kerem Demir</a></p>
  </div>
</div></section>`

fs.writeFileSync('index.html', page('home', 'The Game Of Elazığ · Gerçek Elazığ\'da 3D açık dünya sürüş oyunu', 'Gerçek Elazığ haritasında 3D açık dünya sürüş oyunu. 16 araç, modifiye, hasar sistemi, taksi görevleri ve dükkân içleri. Tarayıcıda oyna ya da telefona yükle.', home))
fs.writeFileSync('hakkinda.html', page('about', 'Oyun Hakkında · The Game Of Elazığ', 'The Game Of Elazığ nedir? Şehir, araçlar, modifiye, hasar sistemi, görevler, karakter ve kontroller.', about, SH('mosque')))
fs.writeFileSync('galeri.html', page('gallery', 'Galeri · The Game Of Elazığ', 'Tanıtım filmi ve oyundan drone, sürüş ve iç mekân görüntüleri.', gallery, SH('finale')))
fs.writeFileSync('indir.html', page('download', 'İndir · The Game Of Elazığ', 'Android, iPhone ve bilgisayara ana ekrana ekleyerek yükle. Mağaza ve APK gerekmez.', download, SH('duskgtr')))
fs.writeFileSync('privacy.html', page('privacy', 'Gizlilik Politikası · The Game Of Elazığ', 'The Game Of Elazığ gizlilik politikası: cihazınızda saklanan veriler, Google AdSense reklamları ve Mapillary bağlantısı.', privacy))
console.log('site built')

// sitemap + robots: set SITE_URL (e.g. https://oyunun-adi.netlify.app) before running to put the real address in
const SITE = (process.env.SITE_URL || 'https://thegameofelazig.vercel.app').replace(/\/$/, '')
const today = new Date().toISOString().slice(0, 10)
const urls = [['/', 1.0], ['/hakkinda.html', 0.8], ['/galeri.html', 0.7], ['/indir.html', 0.8], ['/play/', 0.9], ['/privacy', 0.3]]
fs.writeFileSync('public/sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map(([u, p]) => `  <url><loc>${SITE}${u}</loc><lastmod>${today}</lastmod><priority>${p}</priority></url>`).join('\n')}\n</urlset>\n`)
fs.writeFileSync('public/robots.txt', `User-agent: *\nAllow: /\n\nSitemap: ${SITE}/sitemap.xml\n`)
