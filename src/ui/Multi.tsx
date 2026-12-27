import { useEffect, useState } from 'react'
import type { Game } from '../game/engine'
import { cleanName, PHRASES } from '../game/multi'
import { cleanCode } from '../net/room'
import { Icon } from './Icon'

const dist = (m: number) => (m < 0 ? 'bekleniyor' : m < 1000 ? `${Math.round(m)} m` : `${(m / 1000).toFixed(1)} km`)

export function MultiPanel({ game, onPlay }: { game: Game; onPlay: () => void }) {
  const m = game.multi,
    h = m.hud
  const [name, setName] = useState(h.me)
  const [code, setCode] = useState(() => cleanCode(new URLSearchParams(location.search).get('oda') ?? ''))
  const [copied, setCopied] = useState(false)
  const go = (f: () => void) => () => {
    m.setName(name)
    setName(m.hud.me)
    f()
  }
  if (h.state === 'joining')
    return (
      <div className="multi">
        <h3>Bağlanılıyor…</h3>
        <p>Oda: {h.code}</p>
        <button className="wide" onClick={() => m.leave(false)}>
          Vazgeç
        </button>
      </div>
    )
  if (h.state === 'on')
    return (
      <div className="multi">
        <h3>{h.open ? 'Herkese açık oda' : 'Oda kodu'}</h3>
        <div className="bigcode">{h.code}</div>
        <button
          className="wide"
          onClick={() => {
            const url = m.link()
            const ok = () => {
              setCopied(true)
              window.setTimeout(() => setCopied(false), 2000)
            }
            if (navigator.share && matchMedia('(pointer: coarse)').matches) navigator.share({ title: 'The Game Of Elazığ', text: 'Odama gel', url }).catch(() => undefined)
            else navigator.clipboard?.writeText(url).then(ok, () => window.prompt('Bağlantıyı kopyala', url))
          }}
        >
          <Icon name="share" size={16} /> {copied ? 'Bağlantı kopyalandı' : 'Davet bağlantısı'}
        </button>
        <div>
          <div className="who">
            <i className="dot" style={{ background: '#fff' }} />
            <b>{h.me} (sen)</b>
            {h.host && <small>oda sahibi</small>}
          </div>
          {h.friends.map((f) => (
            <div className="who" key={f.id}>
              <i className="dot" style={{ background: f.color }} />
              <b>{f.name}</b>
              <small>{dist(f.dist)}</small>
              {game.hud.mode !== 'menu' && (
                <button className="wide" onClick={() => m.goTo(f.id)}>
                  Yanına git
                </button>
              )}
            </div>
          ))}
        </div>
        {h.host && <p className="fine">Oda sende duruyor: çıkarsan herkes için kapanır.</p>}
        <button className="go" onClick={onPlay}>
          {game.hud.mode === 'menu' ? 'ARACINI SEÇ' : 'OYUNA DÖN'}
        </button>
        <button className="wide" onClick={() => m.leave()}>
          Odadan çık
        </button>
      </div>
    )
  return (
    <div className="multi">
      <h3>Çok oyunculu</h3>
      <p>Aynı şehirde en çok 8 kişi. Hesap gerekmez.</p>
      <input type="text" aria-label="Oyundaki adın" placeholder="Oyundaki adın" maxLength={14} value={name} onChange={(e) => setName(e.target.value)} onBlur={() => setName(cleanName(name))} />
      <button className="go" onClick={go(() => m.quick())}>
        HEMEN KATIL <small>herkese açık oda</small>
      </button>
      <button className="wide" onClick={go(() => m.create())}>
        Arkadaşların için oda kur
      </button>
      <div className="row2">
        <input type="text" className="code" aria-label="Oda kodu" placeholder="KOD" maxLength={10} value={code} onChange={(e) => setCode(cleanCode(e.target.value))} />
        <button className="wide" disabled={code.length < 4} onClick={go(() => m.join(code))}>
          Kodla katıl
        </button>
      </div>
      <p className="fine">
        Oyuncular birbirine doğrudan bağlanır; bu yüzden odadaki cihazlar birbirinin IP adresini görebilir. Gerçek adını yazma. Ayrıntı:{' '}
        <a href="/privacy.html" target="_blank" rel="noreferrer">
          gizlilik
        </a>
      </p>
    </div>
  )
}

export function MultiHudView({ game }: { game: Game }) {
  const m = game.multi
  const [open, setOpen] = useState(false)
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.code === 'KeyJ' && !e.repeat) return setOpen((o) => !o)
      const n = open && /^Digit[1-8]$/.test(e.code) ? Number(e.code[5]) - 1 : -1
      if (n < 0) return
      e.stopImmediatePropagation() // not the weapon keys now
      m.say(n)
      setOpen(false)
    }
    window.addEventListener('keydown', k, true)
    return () => window.removeEventListener('keydown', k, true)
  }, [open, m])
  return (
    <div className="crew" onPointerDown={(e) => e.stopPropagation()}>
      {m.hud.friends.map((f) => (
        <div key={f.id}>
          <i className="dot" style={{ background: f.color }} />
          {f.name} <small>{dist(f.dist)}</small>
        </div>
      ))}
      {!m.hud.friends.length && <small>Oda {m.hud.code} · bekleniyor</small>}
      <button onClick={() => setOpen(!open)}>Söz söyle [J]</button>
      {open && (
        <div className="phrases">
          {PHRASES.map((p, i) => (
            <button
              key={p}
              onClick={() => {
                m.say(i)
                setOpen(false)
              }}
            >
              {i + 1}. {p}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
