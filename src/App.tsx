import { useEffect, useRef, useState } from 'react'
import { Game, type Hud } from './game/engine'
import { HudView } from './ui/Hud'
import { FullMap, Menu, Pause, Splash } from './ui/Screens'
import { Phone } from './ui/Phone'
import { TaskView, Work } from './ui/Work'
import { TouchControls, isTouchDevice } from './ui/Touch'

const canDraw = () => {
  try {
    return !!document.createElement('canvas').getContext('webgl2')
  } catch {
    return false
  }
}
const drawable = canDraw()

export default function App({ about }: { about: string }) {
  // search engines and old browsers get the page about the game in place of a black screen
  return drawable ? <Play /> : <div dangerouslySetInnerHTML={{ __html: about }} />
}

function Play() {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [game, setGame] = useState<Game | null>(null)
  const [hud, setHud] = useState<Hud | null>(null)
  const [map, setMap] = useState(false)
  const [phone, setPhone] = useState(false)
  const touch = isTouchDevice()
  const [, setPortrait] = useState(false)
  useEffect(() => {
    if (!touch) return
    const f = () => {
      const p = window.innerHeight > window.innerWidth
      setPortrait(p)
      document.documentElement.classList.toggle('portrait', p)
    }
    f()
    window.addEventListener('resize', f)
    window.addEventListener('orientationchange', f)
    return () => {
      window.removeEventListener('resize', f)
      window.removeEventListener('orientationchange', f)
      document.documentElement.classList.remove('portrait')
    }
  }, [touch])
  const [error, setError] = useState('')

  useEffect(() => {
    const g = new Game(canvas.current!)
    setGame(g)
    const off = g.subscribe(() => setHud({ ...g.hud }))
    g.load().catch((e) => {
      if (g.gone) return // left before it was ready
      console.error(e)
      setError(String(e?.stack ?? e))
    })
    ;(window as unknown as { game: Game }).game = g
    return () => {
      off()
      g.dispose()
    }
  }, [])

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || game?.hud.chat || game?.hud.bell) return
      if (e.code === 'KeyM' && game?.hud.mode === 'play' && !map) setMap(true)
      if (e.code === 'KeyU' && !(e.target instanceof HTMLInputElement) && game?.hud.mode === 'play' && !map && !phone && !game.hud.shop) game.openWork()
      if (e.code === 'KeyK' && game?.hud.mode === 'play' && !phone) setPhone(true)
    }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [game, map, phone])

  const overlay = map || phone || !!hud?.work || !!hud?.task
  useEffect(() => {
    if (!game) return
    if (overlay) game.setPaused(true)
    else if (game.hud.mode === 'pause' && !hud?.overlay) game.setPaused(false)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [overlay])

  return (
    <>
      <canvas ref={canvas} className="stage" />
      {hud && game && (
        <>
          {hud.mode === 'menu' && <Menu game={game} hud={hud} />}
          {(hud.mode === 'play' || hud.mode === 'pause') && <HudView game={game} hud={hud} />}
          {hud.mode === 'play' && touch && !hud.chat && !hud.bell && !hud.shop && <TouchControls game={game} foot={hud.foot} onMap={() => setMap(true)} onPhone={() => setPhone(true)} />}
          {hud.mode === 'pause' && !overlay && <Pause game={game} hud={hud} />}
          {phone && <Phone game={game} hud={hud} onClose={() => setPhone(false)} />}
          {hud.work && !hud.task && <Work key={hud.work} game={game} hud={hud} />}
          {hud.task && game.career.session && <TaskView game={game} s={game.career.session} />}
          {map && <FullMap game={game} onClose={() => setMap(false)} />}
        </>
      )}
      {hud?.warming && <div className="warming" role="status">Grafikler hazırlanıyor…</div>}
      <Splash />
      {error && <pre className="error">{error}</pre>}
    </>
  )
}
