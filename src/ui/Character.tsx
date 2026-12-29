import { useEffect, useRef, useState } from 'react'
import type { Game } from '../game/engine'
import { Icon } from './Icon'
import { SKIN, HAIR, SHIRTS, PANTS } from '../game/humans'

const SKIN_X = [...SKIN, '#f7dcc4', '#7a4f33', '#5e3b26']
const HAIR_X = [...HAIR, '#c9a86a', '#8a2f1c', '#d9d9d9']
const SHOES = ['#1c1b1b', '#f0f0f0', '#6b3d1e', '#233a63', '#a02020']
const STYLES = ['Kısa', 'Uzun', 'Dazlak', 'Şapka']

const hex = (r: number, g: number, b: number) => '#' + [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('')

function Swatches({ list, value, onPick }: { list: string[]; value: string; onPick: (c: string) => void }) {
  return (
    <div className="swatches">
      {list.map((c) => (
        <button key={c} className={c.toLowerCase() === value.toLowerCase() ? 'on' : ''} style={{ background: c }} onClick={() => onPick(c)} />
      ))}
      <input type="color" value={value} onChange={(e) => onPick(e.target.value)} title="Özel renk" />
    </div>
  )
}

/** Local-only face colour scan: samples skin and hair colour from a still frame. Nothing is uploaded or stored. */
function FaceScan({ onResult, onClose }: { onResult: (skin: string, hair: string) => void; onClose: () => void }) {
  const video = useRef<HTMLVideoElement>(null)
  const stream = useRef<MediaStream | null>(null)
  const [err, setErr] = useState('')
  useEffect(() => {
    let dead = false
    navigator.mediaDevices
      ?.getUserMedia({ video: { facingMode: 'user', width: 640, height: 480 }, audio: false })
      .then((s) => {
        if (dead) return s.getTracks().forEach((t) => t.stop())
        stream.current = s
        if (video.current) {
          video.current.srcObject = s
          void video.current.play()
        }
      })
      .catch(() => setErr('Kamera açılamadı. Tarayıcıda kamera iznini kontrol et.'))
    return () => {
      dead = true
      stream.current?.getTracks().forEach((t) => t.stop())
    }
  }, [])
  const avg = (ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) => {
    const d = ctx.getImageData(x, y, w, h).data
    const px: number[][] = []
    for (let i = 0; i < d.length; i += 4) px.push([d[i], d[i + 1], d[i + 2]])
    // trim brightest and darkest 20% (glare, shadows) by luminance
    px.sort((a, b) => a[0] * 0.3 + a[1] * 0.59 + a[2] * 0.11 - (b[0] * 0.3 + b[1] * 0.59 + b[2] * 0.11))
    const cut = Math.floor(px.length * 0.2)
    const mid = px.slice(cut, px.length - cut)
    const s = mid.reduce((a, p) => [a[0] + p[0], a[1] + p[1], a[2] + p[2]], [0, 0, 0])
    return [s[0] / mid.length, s[1] / mid.length, s[2] / mid.length]
  }
  const capture = () => {
    const v = video.current
    if (!v || !v.videoWidth) return
    const W = v.videoWidth,
      H = v.videoHeight
    const c = document.createElement('canvas')
    c.width = W
    c.height = H
    const ctx = c.getContext('2d', { willReadFrequently: true })!
    ctx.drawImage(v, 0, 0)
    // the on-screen oval is centred; cheeks/forehead sit in its middle band, hair just above it
    const l1 = avg(ctx, W * 0.38, H * 0.52, W * 0.07, H * 0.08)
    const l2 = avg(ctx, W * 0.55, H * 0.52, W * 0.07, H * 0.08)
    const skin = [(l1[0] + l2[0]) / 2, (l1[1] + l2[1]) / 2, (l1[2] + l2[2]) / 2]
    const hair = avg(ctx, W * 0.4, H * 0.08, W * 0.2, H * 0.07)
    // gentle lift so webcam darkening does not turn skin muddy
    const lift = (c3: number[], k: number) => c3.map((x) => Math.min(255, x * k))
    onResult(hex(...(lift(skin, 1.06) as [number, number, number])), hex(...(lift(hair, 1.0) as [number, number, number])))
    onClose()
  }
  return (
    <div className="scan">
      <div className="scan-box">
        <video ref={video} playsInline muted />
        <div className="oval" />
        <div className="hairband" />
      </div>
      {err ? <p className="err">{err}</p> : <p>Yüzünü ovalin içine hizala, saçın üstteki şeritte kalsın. İyi ışıkta çek.</p>}
      <p className="priv"><Icon name="lock" size={14} /> Görüntü yalnızca bu cihazda işlenir; kaydedilmez ve hiçbir yere gönderilmez. Sadece ten ve saç rengi alınır.</p>
      <div className="row">
        <button className="go" onClick={capture} disabled={!!err}>
          Çek ve renkleri al
        </button>
        <button className="back" onClick={onClose}>
          Vazgeç
        </button>
      </div>
    </div>
  )
}

export function CharacterPanel({ game }: { game: Game }) {
  const [, force] = useState(0)
  const [scan, setScan] = useState(false)
  const l = game.look
  const set = (p: Partial<typeof l>) => {
    game.setLook(p)
    force((n) => n + 1)
  }
  return (
    <div className="char-panel">
      <div className="char-preview">
        <div className="fig">
          {l.style === 3 && <i className="cap" style={{ background: l.shirt }} />}
          <i className="hair" style={{ background: l.style === 2 ? 'transparent' : l.hair, height: l.style === 1 ? 46 : 22 }} />
          <i className="head" style={{ background: l.skin }}>
            {l.beard && <b style={{ background: l.hair }} />}
          </i>
          <i className="body" style={{ background: l.shirt }} />
          <i className="arm a" style={{ background: l.shirt }} />
          <i className="arm b" style={{ background: l.shirt }} />
          <i className="leg a" style={{ background: l.pants }} />
          <i className="leg b" style={{ background: l.pants }} />
          <i className="shoe a" style={{ background: l.shoe }} />
          <i className="shoe b" style={{ background: l.shoe }} />
        </div>
        <button className="go" onClick={() => setScan(true)}>
          <Icon name="camera" size={18} /> Kamerayla tara
        </button>
      </div>
      {scan ? (
        <FaceScan
          onResult={(skin, hair) => set({ skin, hair })}
          onClose={() => setScan(false)}
        />
      ) : (
        <div className="char-opts">
          <h4>Cinsiyet · Boy</h4>
          <div className="seg">
            <button className={!l.female ? 'on' : ''} onClick={() => set({ female: false })}>
              Erkek
            </button>
            <button className={l.female ? 'on' : ''} onClick={() => set({ female: true })}>
              Kadın
            </button>
          </div>
          <label>
            <span>Boy</span>
            <b>{Math.round(l.height * 172)} cm</b>
            <input type="range" min={0.9} max={1.12} step={0.01} value={l.height} onChange={(e) => set({ height: Number(e.target.value) })} />
          </label>
          <h4>Ten rengi</h4>
          <Swatches list={SKIN_X} value={l.skin} onPick={(c) => set({ skin: c })} />
          <h4>Saç</h4>
          <div className="seg">
            {STYLES.map((n, i) => (
              <button key={n} className={l.style === i ? 'on' : ''} onClick={() => set({ style: i })}>
                {n}
              </button>
            ))}
          </div>
          <Swatches list={HAIR_X} value={l.hair} onPick={(c) => set({ hair: c })} />
          <label className="check">
            <input type="checkbox" checked={l.beard} onChange={(e) => set({ beard: e.target.checked })} />
            <span>Sakal</span>
          </label>
          <h4>Yöresel kıyafet</h4>
          <label className="check">
            <input
              type="checkbox"
              checked={!!l.gakgos}
              onChange={(e) => set(e.target.checked ? { gakgos: true, female: false, beard: true, shirt: '#e9e6de', pants: '#23252a', shoe: '#1c1b1b' } : { gakgos: false })}
            />
            <span>Gakgoş: sekiz köşe kasket, yelek, kuşak</span>
          </label>
          <h4>Üst</h4>
          <Swatches list={SHIRTS} value={l.shirt} onPick={(c) => set({ shirt: c })} />
          <h4>Pantolon</h4>
          <Swatches list={PANTS} value={l.pants} onPick={(c) => set({ pants: c })} />
          <h4>Ayakkabı</h4>
          <Swatches list={SHOES} value={l.shoe} onPick={(c) => set({ shoe: c })} />
        </div>
      )}
    </div>
  )
}
