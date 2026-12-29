/**
 * Guards /admin on the server: nothing below it (page, scripts, pictures) leaves the host without a valid login.
 * Name and password live only in the environment (ADMIN_USER, ADMIN_PASSWORD), never in this repository.
 */
// the last two catch other spellings of the same place: /%61dmin, //admin
export const config = { matcher: ['/admin', '/admin/:path*', '/(.*%.*)', '/(.*//.*)'] }

/** the path as a file server would read it, or null when it lies outside the panel */
export function adminPath(raw: string): string | null {
  let p = raw
  try {
    for (let i = 0; i < 3 && p.includes('%'); i++) p = decodeURIComponent(p)
  } catch {
    return '/admin/?' // unreadable: refuse
  }
  const out: string[] = []
  for (const s of p.replace(/\\/g, '/').split('/')) if (s === '..') out.pop()
    else if (s && s !== '.') out.push(s)
  return out[0]?.toLowerCase() === 'admin' ? '/' + ['admin', ...out.slice(1)].join('/') + (out.length === 1 && /\/$/.test(p) ? '/' : '') : null
}

const COOKIE = 'elz_admin'
const HOURS = 12
const MIN = 10
const enc = new TextEncoder()
const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('')

async function sign(key: string, text: string) {
  const k = await crypto.subtle.importKey('raw', enc.encode(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  return hex(await crypto.subtle.sign('HMAC', k, enc.encode(text)))
}
/** equal length and no early exit: the time taken says nothing about how much was right */
function same(a: string, b: string) {
  let d = a.length ^ b.length
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i % Math.max(1, b.length))
  return d === 0
}

/** wrong tries per address; each running copy of this function counts for itself, so it slows guessing down rather than ending it */
const tries = new Map<string, { n: number; last: number; until: number }>()

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
function page(body: string, status: number) {
  return new Response(
    `<!doctype html><html lang="tr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Yönetim girişi · The Game Of Elazığ</title><link rel="icon" type="image/png" href="/icons/icon-192.png"><style>
:root{color-scheme:dark}*{box-sizing:border-box;margin:0}body{min-height:100dvh;display:grid;place-items:center;padding:20px;background:#07090d;color:#eaf0f7;font:16px/1.5 'Segoe UI Variable Text','Segoe UI',system-ui,-apple-system,Roboto,Arial,sans-serif}
main{width:100%;max-width:380px;background:#0c1118;border:1px solid rgba(255,255,255,.1);border-radius:18px;padding:28px}img{width:52px;height:52px;border-radius:13px;display:block;margin-bottom:16px}h1{font-size:21px;line-height:1.3}p{color:#9aa7b8;font-size:15px;margin-top:6px}
form{margin-top:22px;display:grid;gap:16px}label{display:grid;gap:6px;font-size:14px;font-weight:600}input{font:inherit;color:inherit;background:#131a24;border:1px solid rgba(255,255,255,.16);border-radius:10px;padding:11px 13px;min-height:46px;width:100%}
button{font:inherit;font-weight:700;border:0;border-radius:10px;min-height:48px;background:#ffb23e;color:#1b1100;cursor:pointer}button:hover{background:#ffc161}:focus-visible{outline:2px solid #ffb23e;outline-offset:2px}.bad{color:#ff8a7a;margin-top:16px}code{color:#eaf0f7}
</style></head><body><main><img src="/icons/icon-192.png" alt="">${body}</main></body></html>`,
    {
      status,
      headers: {
        'content-type': 'text/html; charset=utf-8',
        'cache-control': 'no-store',
        'x-robots-tag': 'noindex, nofollow',
        'x-frame-options': 'DENY',
        'referrer-policy': 'same-origin',
        'content-security-policy': "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
      },
    },
  )
}
const login = (msg = '', user = '', status = 401) =>
  page(
    `<h1>Yönetim paneli</h1><p>Sosyal medya paylaşımlarını hazırlamak için giriş yap.</p>${msg ? `<p class="bad" role="alert">${esc(msg)}</p>` : ''}<form method="post" action="/admin/giris"><label>Kullanıcı adı<input name="user" autocomplete="username" autocapitalize="none" spellcheck="false" required maxlength="100" value="${esc(user)}"></label><label>Şifre<input name="password" type="password" autocomplete="current-password" required maxlength="200"></label><button>Giriş yap</button></form>`,
    status,
  )
const go = (to: string, cookie?: string) => new Response(null, { status: 303, headers: { location: to, 'cache-control': 'no-store', ...(cookie ? { 'set-cookie': cookie } : {}) } })

/** a Response ends the request here; nothing returned lets it through to the file */
export default async function guard(req: Request): Promise<Response | undefined> {
  const url = new URL(req.url)
  const path = adminPath(url.pathname)
  if (path === null) return undefined
  const user = process.env.ADMIN_USER ?? '',
    pass = process.env.ADMIN_PASSWORD ?? ''
  if (!user || pass.length < MIN)
    return page(
      `<h1>Panel henüz açılmadı</h1><p>${user && pass ? `Şifre en az ${MIN} karakter olmalı.` : 'Kullanıcı adı ve şifre daha belirlenmemiş.'} Site sahibi, sunucu ayarlarında <code>ADMIN_USER</code> ve <code>ADMIN_PASSWORD</code> değerlerini girip siteyi yeniden yayınlamalı.</p>`,
      503,
    )
  // a new name or password ends every session that was open
  const key = JSON.stringify([user, pass, 'elz-admin-1'])
  const flags = `Path=/admin; HttpOnly; SameSite=Strict${url.protocol === 'https:' ? '; Secure' : ''}`

  if (req.method === 'POST') {
    const from = req.headers.get('origin')
    if (from && new URL(from).host !== (req.headers.get('host') ?? url.host)) return new Response(null, { status: 403 })
    if (path === '/admin/cikis') return go('/admin/', `${COOKIE}=; ${flags}; Max-Age=0`)
    if (path !== '/admin/giris') return new Response(null, { status: 405 })
    const ip = req.headers.get('x-real-ip') ?? req.headers.get('x-forwarded-for')?.split(',')[0] ?? 'local'
    const t = tries.get(ip)
    if (t && t.until > Date.now()) return login('Çok fazla yanlış deneme oldu. 15 dakika sonra tekrar dene.', '', 429)
    let u = '',
      p = ''
    try {
      const f = await req.formData()
      u = String(f.get('user') ?? '').trim()
      p = String(f.get('password') ?? '')
    } catch {
      return login('Form okunamadı. Tekrar dene.', '', 400)
    }
    const [a, b, c, d] = await Promise.all([sign(key, 'u' + u), sign(key, 'u' + user), sign(key, 'p' + p), sign(key, 'p' + pass)])
    const okU = same(a, b),
      okP = same(c, d)
    if (!(okU && okP)) {
      const n = (t && Date.now() - t.last < 9e5 ? t.n : 0) + 1
      if (tries.size > 5000) tries.clear()
      tries.set(ip, { n: n >= 8 ? 0 : n, last: Date.now(), until: n >= 8 ? Date.now() + 9e5 : 0 })
      await new Promise((r) => setTimeout(r, 700))
      return login('Kullanıcı adı ya da şifre yanlış.', u)
    }
    tries.delete(ip)
    const exp = String(Date.now() + HOURS * 36e5)
    return go('/admin/', `${COOKIE}=${exp}.${await sign(key, exp)}; ${flags}; Max-Age=${HOURS * 3600}`)
  }

  const [exp, mac] = (req.headers.get('cookie')?.match(/(?:^|;\s*)elz_admin=([^;]+)/)?.[1] ?? '').split('.')
  if (exp && mac && Number(exp) > Date.now() && same(mac, await sign(key, exp))) return path === '/admin' ? go('/admin/') : undefined
  // only the page itself asks for a login; scripts and pictures are simply refused
  return /^\/admin(\/|\/index\.html|\/giris)?$/.test(path) ? login() : new Response(null, { status: 401, headers: { 'cache-control': 'no-store' } })
}
