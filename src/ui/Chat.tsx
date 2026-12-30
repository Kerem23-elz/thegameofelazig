import { useEffect, useRef, useState } from 'react'
import type { Game, Hud } from '../game/engine'
import { Icon } from './Icon'
import { isTouchDevice } from './Touch'

/** talking to somebody: what was said, a few suggestions and a line to write whatever you like */
export function ChatView({ game, chat }: { game: Game; chat: NonNullable<Hud['chat']> }) {
  const [text, setText] = useState('')
  const end = useRef<HTMLDivElement>(null)
  const field = useRef<HTMLInputElement>(null)
  useEffect(() => {
    end.current?.scrollIntoView({ block: 'end' })
  }, [chat.log.length, chat.typing])
  useEffect(() => {
    // the key that opened the talk must not end up in the line
    const t = isTouchDevice() ? 0 : window.setTimeout(() => field.current?.focus(), 60)
    return () => clearTimeout(t)
  }, [])
  const send = (s: string) => {
    if (!s.trim() || chat.typing) return
    game.chatSay(s)
    setText('')
  }
  return (
    <div className="talk" onPointerDown={(e) => e.stopPropagation()}>
      <div className="talk-head">
        <b>{chat.name}</b>
        <small>{chat.role}</small>
        <button className="shop-x" aria-label="Kapat" onClick={() => game.closeChat()}>
          <Icon name="close" size={18} />
        </button>
      </div>
      <div className="talk-log" aria-live="polite">
        {chat.log.map((l, i) => (
          <p key={i} className={l.me ? 'me' : undefined}>{l.who && <b>{l.who}</b>}{l.text}{l.src && <a href={l.src.url} target="_blank" rel="noopener noreferrer">Kaynak: {l.src.title}</a>}</p>
        ))}
        {chat.typing && <p className="dots"><i /><i /><i /></p>}
        <div ref={end} />
      </div>
      <div className="talk-quick">
        {chat.quick.map((t) => (
          <button key={t} disabled={chat.typing} onClick={() => send(t)}>{t}</button>
        ))}
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          send(text)
        }}
      >
        <input
          ref={field}
          type="text"
          value={text}
          maxLength={120}
          autoComplete="off"
          enterKeyHint="send"
          placeholder="İstediğini yaz…"
          aria-label="Mesaj"
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            e.stopPropagation()
            if (e.key === 'Escape') game.closeChat()
          }}
        />
        <button type="submit" disabled={chat.typing || !text.trim()}>Söyle</button>
      </form>
    </div>
  )
}

/** the bells at the front door of Kaya Apartmanı */
export function BellView({ game }: { game: Game }) {
  return (
    <div className="shop-back" onPointerDown={(e) => e.stopPropagation()}>
      <div className="shop bells">
        <div className="shop-head">
          <div>
            <b>Kaya Apartmanı</b>
            <small>Kime gidiyorsun?</small>
          </div>
          <button className="shop-x" aria-label="Kapat" onClick={() => game.closeBell()}>
            <Icon name="close" size={18} />
          </button>
        </div>
        <div className="shop-list">
          <button className="shop-item" onClick={() => game.ring('home')}>
            <span><b>Kendi evim</b><small>Uyu, dinlen, oyunu kaydet</small></span>
            <em>1</em>
          </button>
          <button className="shop-item" onClick={() => game.ring('kin')}>
            <span><b>Suna babaanne ile Mehmet dede</b><small>1. kat · sofra kurulu, çay demli</small></span>
            <em>2</em>
          </button>
        </div>
        <div className="shop-foot">1 ya da 2’ye bas · çıkmak için Esc</div>
      </div>
    </div>
  )
}
