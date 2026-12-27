import { writeFileSync } from 'node:fs'
const list = [
  ['Harput Kalesi', 'castle'], ['Harput Ulu Camii', 'mosque_old'], ['Sara Hatun Camii', 'mosque_old'], ['Arap Baba Türbesi', 'tomb'],
  ['Meryem Ana Kilisesi Harput', 'church'], ['Balak Gazi Türbesi', 'tomb'], ['Dabakhane Mescidi', 'mosque_old'], ['Elazığ Kent Müzesi', 'mansion'],
  ['Elazığ Arkeoloji ve Etnografya Müzesi', 'museum'], ['Şefik Gül Kültür Evi', 'house_old'], ['Kapalı Çarşı Elazığ', 'bazaar'], ['Bakırcılar Çarşısı Elazığ', 'bazaar'],
  ['Buğday Ambarı Harput', 'warehouse_old'], ['Eski Hükümet Konağı Elazığ', 'mansion'], ['Elazığ Valiliği', 'gov'], ['Elazığ Belediyesi', 'gov'],
  ['Elazığ Adliyesi', 'court'], ['Elazığ Öğretmenevi', 'hotel'], ['Fırat Üniversitesi Rektörlüğü', 'university'], ['Fırat Üniversitesi Hastanesi', 'hospital'],
  ['Fethi Sekin Şehir Hastanesi', 'hospital'], ['Elazığ Atatürk Stadyumu', 'stadium'], ['Elazığ Garı', 'station'], ['Elazığ Otogarı', 'busterm'],
  ['Elazığ Emniyet Müdürlüğü', 'police'], ['Elazığ Orduevi', 'gov'], ['Elazığ Kapalı Spor Salonu', 'sporthall'], ['Atatürk Kültür Merkezi Elazığ', 'culture'],
  ['15 Temmuz Demokrasi Meydanı Elazığ', 'monument'], ['Elazığ Ticaret ve Sanayi Odası', 'office'], ['Elazığ PTT', 'post'], ['Elazığ Eğitim ve Araştırma Hastanesi', 'hospital'],
  ['Elazığ Ulu Camii', 'mosque_big'], ['Elazığ Çarşı Camii', 'mosque_big'], ['Hürriyet Camii Elazığ', 'mosque_big'], ['Mimar Sinan Camii Elazığ', 'mosque_big'],
  ['Ahmet Efendi Camii Elazığ', 'mosque_big'], ['Elazığ Kültür Parkı', 'gate'], ['Elazığ Hacı Hasan Camii', 'mosque_big'], ['Gazi Caddesi Elazığ', 'monument'],
  ['Elazığ Şehir Tiyatrosu', 'culture'], ['Elazığ Kütüphanesi', 'library'], ['Elazığ Lisesi', 'school'], ['Elazığ Anadolu Lisesi', 'school'],
  ['Fırat Üniversitesi Tıp Fakültesi', 'university'], ['Fırat Üniversitesi Mühendislik Fakültesi', 'university'], ['Elazığ Hükümet Konağı', 'gov'], ['Harput Tabyası', 'castle'],
  ['Elazığ Zafer Anıtı', 'monument'], ['Elazığ Atatürk Anıtı', 'monument'], ['Elazığ Kaymakamlık', 'gov'], ['Elazığ Il Sağlık Müdürlüğü', 'office'],
]
const out = []
for (const [name, kind] of list) {
  const url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(name)}&format=json&limit=1&viewbox=39.17,38.725,39.285,38.65&bounded=1`
  try {
    const r = await fetch(url, { headers: { 'User-Agent': 'elazig-game-dev/1.0' } })
    const j = await r.json()
    if (j[0]) {
      out.push({ n: name, kind, lat: +j[0].lat, lon: +j[0].lon, disp: j[0].display_name.slice(0, 80) })
      console.log('OK ', name, j[0].lat, j[0].lon)
    } else console.log('-- ', name)
  } catch (e) {
    console.log('ERR', name, String(e).slice(0, 60))
  }
  await new Promise((r) => setTimeout(r, 1200))
}
writeFileSync('data-src/landmarks-geo.json', JSON.stringify(out, null, 1))
