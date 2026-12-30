import type { Plugin } from 'vite'

/**
 * What search engines, link previews and answer engines read. Every page's title and description stay in its own HTML; from
 * them this adds canonical address, preview cards and structured data at build time. Questions come from the page itself, so
 * the structured answers can never say something the visitor does not see.
 */
export const SITE = 'https://thegameofelazig.vercel.app'
const NAME = 'The Game Of Elazığ'

interface Page {
  url: string
  image: string
  alt: string
  crumb?: string
}
const PAGES: Record<string, Page> = {
  '/index.html': { url: '/', image: '/trailer/poster.jpg', alt: 'The Game Of Elazığ tanıtım filminden bir kare' },
  '/hakkinda.html': { url: '/hakkinda.html', image: '/shots/mosque.jpg', alt: 'Oyunda Harput ve tarihi camisi', crumb: 'Oyun Hakkında' },
  '/galeri.html': { url: '/galeri.html', image: '/shots/finale.jpg', alt: 'Oyunda gün batımında Elazığ panoraması', crumb: 'Galeri' },
  '/indir.html': { url: '/indir.html', image: '/shots/duskgtr.jpg', alt: 'Oyunda gün batımında sürüş', crumb: 'İndir' },
  '/privacy.html': { url: '/privacy.html', image: '/trailer/poster.jpg', alt: 'The Game Of Elazığ', crumb: 'Gizlilik Politikası' },
  '/play/index.html': { url: '/play/', image: '/trailer/poster.jpg', alt: 'The Game Of Elazığ tanıtım filminden bir kare', crumb: 'Online Oyna' },
}

const text = (html: string) =>
  html
    .replace(/<svg[\s\S]*?<\/svg>/g, '')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, ' ')
    .trim()
const attr = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')

const site = { '@type': 'WebSite', '@id': SITE + '/#site', name: NAME, url: SITE + '/', inLanguage: 'tr', publisher: { '@id': SITE + '/#yapimci' } }
const maker = { '@type': 'Person', '@id': SITE + '/#yapimci', name: 'Kerem Demir', url: 'https://yazilimci-kerem.github.io/yazlimci-kerem.github.io/' }
const game = (description: string) => ({
  '@type': ['VideoGame', 'WebApplication'],
  '@id': SITE + '/#oyun',
  name: NAME,
  url: SITE + '/',
  description,
  image: ['/trailer/poster.jpg', '/shots/castle.jpg', '/shots/finale.jpg'].map((p) => SITE + p),
  screenshot: ['/shots/orbitcar.jpg', '/shots/night.jpg', '/shots/hazar.jpg'].map((p) => SITE + p),
  inLanguage: 'tr',
  genre: ['Açık dünya', 'Sürüş', 'Simülasyon'],
  applicationCategory: 'GameApplication',
  applicationSubCategory: '3D açık dünya sürüş oyunu',
  gamePlatform: ['Web tarayıcısı', 'Android', 'iPhone', 'Bilgisayar'],
  operatingSystem: 'Windows, macOS, Linux, Android, iOS',
  browserRequirements: 'WebGL 2 destekleyen güncel bir tarayıcı',
  playMode: ['SinglePlayer', 'MultiPlayer'],
  numberOfPlayers: { '@type': 'QuantitativeValue', minValue: 1, maxValue: 8 },
  isAccessibleForFree: true,
  offers: { '@type': 'Offer', price: '0', priceCurrency: 'TRY', availability: 'https://schema.org/InStock', url: SITE + '/play/' },
  potentialAction: { '@type': 'PlayAction', target: SITE + '/play/' },
  gameLocation: { '@type': 'City', name: 'Elazığ', geo: { '@type': 'GeoCoordinates', latitude: 38.67, longitude: 39.22 }, containedInPlace: { '@type': 'Country', name: 'Türkiye' } },
  author: { '@id': maker['@id'] },
  publisher: { '@id': maker['@id'] },
  trailer: { '@id': SITE + '/#film' },
})
const film = {
  '@type': 'VideoObject',
  '@id': SITE + '/#film',
  name: 'The Game Of Elazığ tanıtım filmi',
  description: "Oyunun kendi motorundan alınan tanıtım filmi: Harput Kalesi, şehir merkezi, Hazar Gölü ve sürüş görüntüleri.",
  thumbnailUrl: [SITE + '/trailer/poster.jpg'],
  contentUrl: SITE + '/trailer/trailer.mp4',
  uploadDate: '2026-12-29T22:26:31+03:00',
  duration: 'PT1M23S',
  inLanguage: 'tr',
}

function questions(html: string) {
  return [...html.matchAll(/<details class="faq"><summary>([\s\S]*?)<\/summary>([\s\S]*?)<\/details>/g)].map((m) => ({ '@type': 'Question', name: text(m[1]), acceptedAnswer: { '@type': 'Answer', text: text(m[2]) } }))
}

export function seo(): Plugin {
  return {
    name: 'seo',
    transformIndexHtml: {
      order: 'pre',
      handler(html, ctx) {
        const p = PAGES[ctx.path]
        if (!p) return html
        const title = text(html.match(/<title>([\s\S]*?)<\/title>/)?.[1] ?? NAME)
        const about = (html.match(/<meta name="description" content="([^"]*)"/)?.[1] ?? '').replace(/&amp;/g, '&')
        const url = SITE + p.url,
          image = SITE + p.image
        const graph: object[] = [site, maker, { '@type': 'WebPage', '@id': url + '#sayfa', url, name: title, description: about, inLanguage: 'tr', isPartOf: { '@id': site['@id'] }, about: { '@id': SITE + '/#oyun' }, primaryImageOfPage: { '@type': 'ImageObject', url: image, width: 1280, height: 720 } }]
        if (p.crumb) graph.push({ '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: 'Ana Sayfa', item: SITE + '/' }, { '@type': 'ListItem', position: 2, name: p.crumb, item: url }] })
        if (p.url !== '/privacy.html') graph.push(game(p.url === '/' ? about : "Gerçek Elazığ haritasında geçen, tarayıcıda çalışan ücretsiz 3D açık dünya sürüş oyunu."))
        if (p.url === '/' || p.url === '/galeri.html') graph.push(film)
        const q = questions(html)
        if (q.length) graph.push({ '@type': 'FAQPage', '@id': url + '#sorular', inLanguage: 'tr', mainEntity: q })
        const json = JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }).replace(/</g, '\\u003c')
        const meta = (k: 'name' | 'property', n: string, c: string) => `<meta ${k}="${n}" content="${attr(c)}" />`
        const head = [
          `<link rel="canonical" href="${url}" />`,
          `<link rel="alternate" hreflang="tr" href="${url}" />`,
          `<link rel="alternate" hreflang="x-default" href="${url}" />`,
          meta('name', 'robots', 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1'),
          meta('name', 'author', 'Kerem Demir'),
          meta('property', 'og:type', 'website'),
          meta('property', 'og:site_name', NAME),
          meta('property', 'og:locale', 'tr_TR'),
          meta('property', 'og:url', url),
          meta('property', 'og:title', title),
          meta('property', 'og:description', about),
          meta('property', 'og:image', image),
          meta('property', 'og:image:width', '1280'),
          meta('property', 'og:image:height', '720'),
          meta('property', 'og:image:alt', p.alt),
          meta('name', 'twitter:card', 'summary_large_image'),
          meta('name', 'twitter:title', title),
          meta('name', 'twitter:description', about),
          meta('name', 'twitter:image', image),
          meta('name', 'twitter:image:alt', p.alt),
          `<script type="application/ld+json">${json}</script>`,
        ]
        return html.replace(/^[ \t]*<meta property="og:[^>]*>\r?\n/gm, '').replace('</head>', head.join('\n') + '\n</head>')
      },
    },
  }
}
