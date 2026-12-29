import { FORMATS, SITE, type Post } from './data'

const FONT = '"Segoe UI Variable Display","Segoe UI",system-ui,-apple-system,Roboto,Arial,sans-serif'

function wrap(c: CanvasRenderingContext2D, s: string, max: number): string[] {
  const out: string[] = []
  for (const para of s.split('\n')) {
    let line = ''
    for (const w of para.split(/\s+/).filter(Boolean)) {
      const t = line ? `${line} ${w}` : w
      if (line && c.measureText(t).width > max) {
        out.push(line)
        line = w
      } else line = t
    }
    if (line) out.push(line)
  }
  return out
}

/** the largest size at which the text fits the width and the number of lines */
function fit(c: CanvasRenderingContext2D, s: string, weight: number, from: number, min: number, max: number, lines: number) {
  let px = from
  for (; ; px -= 4) {
    c.font = `${weight} ${px}px ${FONT}`
    const l = wrap(c, s, max)
    if (px <= min || (l.length <= lines && l.every((x) => c.measureText(x).width <= max))) return { px, l }
  }
}

export function draw(cv: HTMLCanvasElement, p: Post, im: HTMLImageElement | null, logo: HTMLImageElement | null) {
  const { w: W, h: H } = FORMATS[p.fmt]
  if (cv.width !== W || cv.height !== H) {
    cv.width = W
    cv.height = H
  }
  const c = cv.getContext('2d')!
  c.fillStyle = '#0c1118'
  c.fillRect(0, 0, W, H)
  if (im?.naturalWidth) {
    const k = Math.max(W / im.naturalWidth, H / im.naturalHeight) * p.zoom
    const iw = im.naturalWidth * k,
      ih = im.naturalHeight * k
    const x = Math.min(0, Math.max(W - iw, W / 2 - p.fx * iw)),
      y = Math.min(0, Math.max(H - ih, H / 2 - p.fy * ih))
    c.drawImage(im, x, y, iw, ih)
  }
  const pad = 76
  // Instagram and TikTok lay their own buttons over the top and bottom of a story
  const top = p.fmt === 'hikaye' ? 260 : pad,
    bottom = H - (p.fmt === 'hikaye' ? 350 : pad)
  const max = Math.min(W - pad * 2, 1180)
  c.textBaseline = 'alphabetic'
  c.textAlign = 'left'

  const shade = (from: number, a: number) => {
    const g = c.createLinearGradient(0, from, 0, H)
    g.addColorStop(0, 'rgba(7,9,13,0)')
    g.addColorStop(0.45, `rgba(7,9,13,${a * 0.72})`)
    g.addColorStop(1, `rgba(7,9,13,${a})`)
    c.fillStyle = g
    c.fillRect(0, from, W, H - from)
  }
  if (p.tpl === 'soru' || p.tpl === 'liste') {
    c.fillStyle = 'rgba(7,9,13,.5)'
    c.fillRect(0, 0, W, H)
  }

  // footer: logo, name, address
  const foot = (y: number) => {
    const s = 64
    if (logo?.naturalWidth) {
      c.save()
      c.beginPath()
      c.roundRect(pad, y - s, s, s, 15)
      c.clip()
      c.drawImage(logo, pad, y - s, s, s)
      c.restore()
    }
    c.fillStyle = '#fff'
    c.font = `700 27px ${FONT}`
    c.fillText('The Game Of Elazığ', pad + s + 20, y - 36)
    c.fillStyle = '#d5dce5'
    c.font = `500 25px ${FONT}`
    c.fillText(SITE, pad + s + 20, y - 4)
  }
  if (p.tpl === 'sade') {
    shade(H * 0.68, 0.8)
    foot(bottom)
    return
  }

  const soru = p.tpl === 'soru',
    liste = p.tpl === 'liste'
  const h = fit(c, p.title || 'Başlık yaz', 800, soru ? 136 : liste ? 88 : 108, 50, max, soru ? 5 : liste ? 3 : 4)
  const hl = h.px * 1.08
  const subs = p.sub.trim()
  const subPx = liste ? 44 : 40
  c.font = `500 ${subPx}px ${FONT}`
  const items = liste ? subs.split('\n').filter((x) => x.trim()).slice(0, 7).map((x) => wrap(c, x, max - 48)) : [wrap(c, subs, max).slice(0, 4)]
  const subH = subs ? items.reduce((a, l) => a + l.length * subPx * 1.32 + (liste ? 18 : 0), 0) + 26 : 0
  const tagH = p.tag.trim() ? 58 + 30 : 0
  const blockH = tagH + h.l.length * hl + subH
  let y = soru ? Math.max(top, (top + bottom - 100 - blockH) / 2) : bottom - 64 - 54 - blockH
  shade(soru ? H * 0.6 : Math.max(0, y - 170), 0.94)

  if (tagH) {
    c.font = `700 30px ${FONT}`
    const t = p.tag.trim(),
      w = c.measureText(t).width + 44
    c.fillStyle = '#ffb23e'
    c.beginPath()
    c.roundRect(pad, y, w, 58, 14)
    c.fill()
    c.fillStyle = '#1b1100'
    c.fillText(t, pad + 22, y + 40)
    y += tagH
  }
  c.fillStyle = '#fff'
  c.font = `800 ${h.px}px ${FONT}`
  c.shadowColor = 'rgba(0,0,0,.45)'
  c.shadowBlur = 18
  for (const l of h.l) {
    c.fillText(l, pad, y + h.px * 0.86)
    y += hl
  }
  c.shadowBlur = 0
  if (subs) {
    y += 26
    c.font = `500 ${subPx}px ${FONT}`
    for (const it of items) {
      if (liste) {
        c.fillStyle = '#ffb23e'
        c.beginPath()
        c.roundRect(pad, y + subPx * 0.38, 18, 18, 5)
        c.fill()
      }
      c.fillStyle = '#e6ebf1'
      for (const l of it) {
        c.fillText(l, pad + (liste ? 48 : 0), y + subPx * 0.92)
        y += subPx * 1.32
      }
      if (liste) y += 18
    }
  }
  foot(bottom)
}
