import { useEffect, useRef, useState } from 'react'
import type { Game } from '../game/engine'
import { Icon } from './Icon'

export const isTouchDevice = () => typeof window !== 'undefined' && (window.matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window)

function Hold({ label, cls, onDown, onUp }: { label: React.ReactNode; cls: string; onDown: () => void; onUp: () => void }) {
  return (
    <button
      className={`tbtn ${cls}`}
      onPointerDown={(e) => {
        e.preventDefault()
        ;(e.target as HTMLElement).setPointerCapture(e.pointerId)
        onDown()
      }}
      onPointerUp={onUp}
      onPointerCancel={onUp}
      onLostPointerCapture={onUp}
      onContextMenu={(e) => e.preventDefault()}
    >
      {label}
    </button>
  )
}

function Wheel({ game }: { game: Game }) {
  const el = useRef<HTMLDivElement>(null)
  const rot = useRef(0)
  const pid = useRef<number | null>(null)
  const last = useRef(0)
  const set = (r: number) => {
    rot.current = r
    if (el.current) el.current.style.transform = `rotate(${r}deg)`
    game.touch.steer = -Math.max(-1, Math.min(1, r / 100))
  }
  const ang = (e: React.PointerEvent) => {
    const b = el.current!.parentElement!.getBoundingClientRect()
    return (Math.atan2(e.clientY - (b.top + b.height / 2), e.clientX - (b.left + b.width / 2)) * 180) / Math.PI
  }
  useEffect(() => {
    let raf = 0
    const tick = () => {
      if (pid.current === null && Math.abs(rot.current) > 0.5) set(rot.current * 0.82)
      else if (pid.current === null && rot.current !== 0) set(0)
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [])
  return (
    <div
      className="wheel"
      onPointerDown={(e) => {
        e.preventDefault()
        pid.current = e.pointerId
        ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
        last.current = ang(e)
      }}
      onPointerMove={(e) => {
        if (pid.current !== e.pointerId) return
        const a = ang(e)
        let d = a - last.current
        if (d > 180) d -= 360
        if (d < -180) d += 360
        last.current = a
        set(Math.max(-110, Math.min(110, rot.current + d)))
      }}
      onPointerUp={() => (pid.current = null)}
      onPointerCancel={() => (pid.current = null)}
    >
      <div className="wheel-rim" ref={el}>
        <i className="sp a" />
        <i className="sp b" />
        <i className="sp c" />
        <b className="hub" />
        <em className="top" />
      </div>
    </div>
  )
}

function ArrowButtons({ game }: { game: Game }) {
  return (
    <div className="arrows">
      <Hold label={<Icon name="left" size={30} />} cls="arrow" onDown={() => (game.touch.steer = 1)} onUp={() => (game.touch.steer = 0)} />
      <Hold label={<Icon name="right" size={30} />} cls="arrow" onDown={() => (game.touch.steer = -1)} onUp={() => (game.touch.steer = 0)} />
    </div>
  )
}

function TiltPad({ game }: { game: Game }) {
  const [state, setState] = useState<'idle' | 'on' | 'denied'>('idle')
  const [deg, setDeg] = useState(0)
  const enable = async () => {
    const DO = (window as unknown as { DeviceOrientationEvent?: { requestPermission?: () => Promise<string> } }).DeviceOrientationEvent
    try {
      if (DO?.requestPermission) {
        const r = await DO.requestPermission()
        if (r !== 'granted') return setState('denied')
      }
      setState('on')
    } catch {
      setState('denied')
    }
  }
  useEffect(() => {
    if (state !== 'on') return
    const h = (e: DeviceOrientationEvent) => {
      const a = (screen.orientation?.angle ?? (window.orientation as number) ?? 90) as number
      let t = e.beta ?? 0
      if (a === 90) t = -t
      else if (a === 0 || a === 180) t = e.gamma ?? 0
      if (game.settings.tiltInvert) t = -t
      setDeg(t)
      const dz = 3
      const v = Math.abs(t) < dz ? 0 : (Math.abs(t) - dz) / 27
      game.touch.steer = Math.max(-1, Math.min(1, Math.sign(t) * v))
    }
    window.addEventListener('deviceorientation', h)
    return () => {
      window.removeEventListener('deviceorientation', h)
      game.touch.steer = 0
    }
  }, [state, game])
  return (
    <div className="tilt">
      {state !== 'on' ? (
        <button className="tbtn small" onClick={enable}>
          {state === 'denied' ? 'İzin verilmedi · tekrar dene' : <><Icon name="tilt" size={16} /> Eğim sensörünü aç</>}
        </button>
      ) : (
        <div className="tiltbar">
          <i style={{ transform: `translateX(${Math.max(-1, Math.min(1, deg / 30)) * 60}px)` }} />
          <small>Telefonu direksiyon gibi çevir</small>
        </div>
      )}
    </div>
  )
}

/** shown only while the camera has been turned by hand: puts it back behind */
function CameraFix({ game }: { game: Game }) {
  const [off, setOff] = useState(false)
  useEffect(() => {
    const t = setInterval(() => setOff(game.camOff), 250)
    return () => clearInterval(t)
  }, [game])
  if (!off) return null
  return (
    <button className="tbtn small fix" aria-label="Kamerayı düzelt" onClick={() => game.centreCamera()}>
      <Icon name="focus" size={20} />
    </button>
  )
}

export function TouchControls({ game, foot, onMap, onPhone }: { game: Game; foot: boolean; onMap: () => void; onPhone: () => void }) {
  const base = useRef<HTMLDivElement>(null)
  const knob = useRef<HTMLDivElement>(null)
  const pid = useRef<number | null>(null)

  useEffect(() => {
    game.touchActive = true
    return () => {
      game.touchActive = false
      game.touch.steer = game.touch.thr = game.touch.brk = game.touch.hb = 0
    }
  }, [game])

  const move = (e: React.PointerEvent) => {
    const b = base.current!.getBoundingClientRect()
    const R = b.width / 2
    let dx = e.clientX - (b.left + R)
    let dy = e.clientY - (b.top + R)
    const l = Math.hypot(dx, dy)
    if (l > R) {
      dx = (dx / l) * R
      dy = (dy / l) * R
    }
    knob.current!.style.transform = `translate(${dx}px, ${dy}px)`
    game.touch.mx = dx / R
    game.touch.my = -dy / R
    const k = dx / R
    game.touch.steer = -Math.sign(k) * Math.min(1, Math.pow(Math.abs(k) * 1.15, 1.2))
  }
  const end = () => {
    pid.current = null
    knob.current!.style.transform = 'translate(0,0)'
    game.touch.steer = 0
    game.touch.mx = 0
    game.touch.my = 0
  }

  return (
    <div className="touch">
      {!foot && game.settings.steerMode === 'wheel' && <Wheel game={game} />}
      {!foot && game.settings.steerMode === 'buttons' && <ArrowButtons game={game} />}
      {!foot && game.settings.steerMode === 'tilt' && <TiltPad game={game} />}
      <div
        className="stick"
        style={foot || game.settings.steerMode === 'stick' ? undefined : { display: 'none' }}
        ref={base}
        onPointerDown={(e) => {
          e.preventDefault()
          pid.current = e.pointerId
          ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
          move(e)
        }}
        onPointerMove={(e) => pid.current === e.pointerId && move(e)}
        onPointerUp={end}
        onPointerCancel={end}
      >
        <div className="knob" ref={knob} />
        <span className="sl"><Icon name="left" size={18} /></span>
        <span className="sr"><Icon name="right" size={18} /></span>
      </div>
      {foot && game.inStand && (
        <div className="pedals">
          <button className="tbtn small" onClick={() => game.linkArms()}>OMUZ OMUZA</button>
        </div>
      )}
      {foot && !game.inStand && !game.inShop && (
        <div className="pedals">
          <button className="tbtn small" onClick={() => game.combat.cycle(1)}>SİLAH</button>
          <button className="tbtn small" onClick={() => game.combat.reload()}>DOLDUR</button>
          <button className="tbtn small" onClick={() => game.touchAim()}>NİŞAN</button>
          <Hold label="SALDIR" cls="brake" onDown={() => game.touchFire(true)} onUp={() => game.touchFire(false)} />
        </div>
      )}
      <div className="pedals" style={foot ? { display: 'none' } : undefined}>
        <Hold label="FREN" cls="brake" onDown={() => (game.touch.brk = 1)} onUp={() => (game.touch.brk = 0)} />
        <Hold label="GAZ" cls="gas" onDown={() => (game.touch.thr = 1)} onUp={() => (game.touch.thr = 0)} />
      </div>
      {foot && (
        <div className="side-btns">
          <Hold label="KOŞ" cls="small" onDown={() => (game.touch.thr = 1)} onUp={() => (game.touch.thr = 0)} />
          <Hold label="ZIPLA" cls="small" onDown={() => game.jump()} onUp={() => undefined} />
        </div>
      )}
      <div className="side-btns" style={foot ? { display: 'none' } : undefined}>
        <Hold label="EL FRENİ" cls="small" onDown={() => (game.touch.hb = 1)} onUp={() => (game.touch.hb = 0)} />
        <Hold label="KORNA" cls="small" onDown={() => game.pressHorn(true)} onUp={() => game.pressHorn(false)} />
      </div>
      <CameraFix game={game} />
      <div className="top-btns">
        <button className="tbtn small" onClick={() => game.toggleFoot()}>
          <Icon name="door" size={20} />
        </button>
        <button className="tbtn small" onClick={() => game.cycleCamera()}>
          <Icon name="camera" size={20} />
        </button>
        <button className="tbtn small" onClick={onMap}>
          <Icon name="map" size={20} />
        </button>
        <button className="tbtn small" onClick={onPhone}>
          <Icon name="phone" size={20} />
        </button>
        <button className="tbtn small" onClick={() => game.setPaused(true)}>
          <Icon name="pause" size={20} />
        </button>
      </div>
    </div>
  )
}
