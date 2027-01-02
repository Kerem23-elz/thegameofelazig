import { useEffect, useRef } from 'react'
import type { Game, Hud } from '../game/engine'
import { MultiHudView } from './Multi'
import { Icon } from './Icon'
import { isTouchDevice } from './Touch'
import { BellView, ChatView } from './Chat'

const fmtClock = (h: number) => {
  const hh = Math.floor(h),
    mm = Math.floor((h - hh) * 60)
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`
}
const fmtDist = (m: number) => (m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${Math.round(m)} m`)
const fmtTime = (s: number) => {
  const sign = s < 0 ? '-' : ''
  s = Math.abs(s)
  return `${sign}${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`
}

function Minimap({ game }: { game: Game }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    let raf = 0
    let last = 0
    const loop = (t: number) => {
      raf = requestAnimationFrame(loop)
      if (t - last < 33) return
      last = t
      const c = ref.current
      if (!c || game.hud.mode !== 'play') return
      const ctx = c.getContext('2d')
      if (ctx) game.drawMini(ctx, c.width, c.height)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [game])
  return <canvas ref={ref} width={240} height={240} className="mini-canvas" />
}

function Gauge({ hud, units }: { hud: Hud; units: string }) {
  const R = 74
  const start = (150 * Math.PI) / 180,
    sweep = (240 * Math.PI) / 180
  const pt = (a: number, r: number) => [90 + Math.cos(a) * r, 90 + Math.sin(a) * r]
  const arc = (k: number, r: number) => {
    const [x0, y0] = pt(start, r)
    const [x1, y1] = pt(start + sweep * k, r)
    return `M${x0},${y0} A${r},${r} 0 ${sweep * k > Math.PI ? 1 : 0} 1 ${x1},${y1}`
  }
  const ticks = []
  for (let i = 0; i <= 8; i++) {
    const a = start + (sweep * i) / 8
    const [x0, y0] = pt(a, R - 9),
      [x1, y1] = pt(a, R + 2)
    ticks.push(<line key={i} x1={x0} y1={y0} x2={x1} y2={y1} stroke={i >= 7 ? '#ff5b5b' : '#9fb2c8'} strokeWidth={i % 2 ? 1 : 2} />)
  }
  const red = hud.rpm01 > 0.86
  return (
    <div className="gauge">
      <svg viewBox="0 0 180 180">
        <defs>
          <linearGradient id="rg" x1="0" x2="1">
            <stop offset="0" stopColor="#2de2ff" />
            <stop offset="0.7" stopColor="#ffd166" />
            <stop offset="1" stopColor="#ff4d4d" />
          </linearGradient>
        </defs>
        <path d={arc(1, R)} stroke="rgba(255,255,255,0.12)" strokeWidth="9" fill="none" strokeLinecap="round" />
        <path d={arc(Math.max(0.005, hud.rpm01), R)} stroke="url(#rg)" strokeWidth="9" fill="none" strokeLinecap="round" style={{ filter: red ? 'drop-shadow(0 0 6px #ff4d4d)' : 'drop-shadow(0 0 5px #2de2ff88)' }} />
        {ticks}
      </svg>
      <div className="gauge-mid">
        <div className="speed">{units === 'mph' ? Math.round(hud.speedKmh * 0.621) : hud.speedKmh}</div>
        <div className="unit">{units === 'mph' ? 'mph' : 'km/h'}</div>
      </div>
      <div className="gear" style={{ color: hud.gear === 'R' ? '#ff6b6b' : '#fff' }}>
        {hud.gear}
      </div>
    </div>
  )
}

function Bars({ hud }: { hud: Hud }) {
  return (
    <div className="bars">
      <div className="bar">
        <span><Icon name="fuel" size={16} /></span>
        <i style={{ width: `${hud.fuel01 * 100}%`, background: hud.fuel01 < 0.15 ? '#ff5b5b' : '#ffd166' }} />
      </div>
      <div className="bar">
        <span><Icon name="wrench" size={16} /></span>
        <i style={{ width: `${hud.hp01 * 100}%`, background: hud.hp01 < 0.3 ? '#ff5b5b' : '#6be584' }} />
      </div>
    </div>
  )
}

/** three-pin lock: the needle swings, E sets the pin while it is over the green part */
function LockPick({ game }: { game: Game }) {
  const needle = useRef<HTMLElement>(null)
  const zone = useRef<HTMLElement>(null)
  const pins = useRef<HTMLDivElement>(null)
  useEffect(() => {
    let id = 0
    const f = () => {
      id = requestAnimationFrame(f)
      const k = game.pick
      if (!k) return
      if (needle.current) needle.current.style.left = `${game.pickPos() * 100}%`
      if (zone.current) {
        zone.current.style.left = `${k.lo * 100}%`
        zone.current.style.width = `${k.w * 100}%`
      }
      if (pins.current) Array.from(pins.current.children).forEach((c, i) => c.classList.toggle('on', i < k.step))
    }
    f()
    return () => cancelAnimationFrame(id)
  }, [game])
  return (
    <div className="lockpick">
      <b>Kilit</b>
      <div className="lp-pins" ref={pins}><i /><i /><i /></div>
      <div className="lp-bar"><i ref={zone} className="lp-zone" /><i ref={needle} className="lp-needle" /></div>
    </div>
  )
}

/** the light that runs through the bar: every frame, not only when the numbers change */
function BeatBar({ at }: { at: () => number }) {
  const dot = useRef<HTMLElement>(null)
  useEffect(() => {
    let id = 0
    const run = () => {
      if (dot.current) dot.current.style.left = `${at() * 100}%`
      id = requestAnimationFrame(run)
    }
    run()
    return () => cancelAnimationFrame(id)
  })
  return (
    <div>
      <span />
      <i ref={dot} />
    </div>
  )
}

export function HudView({ game, hud }: { game: Game; hud: Hud }) {
  const touch = isTouchDevice()
  const locKey = hud.road || hud.district
  const lastLoc = useRef('')
  const locRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!hud.district || lastLoc.current === hud.district) return
    lastLoc.current = hud.district
    const el = locRef.current
    if (!el) return
    el.classList.remove('flash')
    void el.offsetWidth
    el.classList.add('flash')
  }, [hud.district])
  const stars = []
  for (let i = 0; i < 5; i++) stars.push(<span key={i} className={i < hud.stars ? (Math.floor(Date.now() / 350) % 2 ? 'star on blink' : 'star on') : 'star'}><Icon name="star" size={16} /></span>)
  const mission = hud.mission
  return (
    <div className="hud">
      <div className="hud-top-left">
        <div className="clock">{fmtClock(hud.hour)}</div>
        <div className="weather">
          <Icon name={hud.rain > 0.2 ? 'rain' : hud.hour > 6 && hud.hour < 19.5 ? 'sun' : 'moon'} size={16} /> {hud.altitude} m
        </div>
      </div>
      <div className="hud-top-right">
        <div className="money">₺ {hud.money.toLocaleString('tr-TR')}</div>
        {hud.stars > 0 && <div className="stars">{stars}</div>}
        {hud.stars > 0 && hud.evade > 0.02 && (
          <div className="evade">
            <i style={{ width: `${hud.evade * 100}%` }} />
          </div>
        )}
      </div>
      <div className="district" ref={locRef}>
        {hud.district}
      </div>
      {mission && (
        <div className="mission">
          <div className="m-title">{mission.name}</div>
          <div className="m-row">
            <span>{fmtDist(mission.dist)}</span>
            <span className={mission.time < 0 ? 'late' : ''}>{fmtTime(mission.time)}</span>
            <span className="reward">₺{mission.reward}</span>
          </div>
        </div>
      )}
      {!mission && hud.waypointDist > 0 && (
        <div className="mission">
          <div className="m-title">Hedef</div>
          <div className="m-row">
            <span>{fmtDist(hud.waypointDist)}</span>
          </div>
        </div>
      )}
      {hud.saga && (
        <div className={`mission saga${mission || hud.waypointDist > 0 ? ' low' : ''}`}>
          <div className="m-title">{hud.saga.title}</div>
          <p>{hud.saga.text}</p>
        </div>
      )}
      {hud.beat && (
        <div className="beat">
          <b>{hud.beat.say || `${hud.beat.hits}/${hud.beat.need}`}</b>
          <BeatBar at={() => game.saga?.beat?.at ?? 0} />
          <small>{hud.beat.left} ölçü kaldı</small>
        </div>
      )}
      {hud.turn && !hud.job && (
        <div className="turn">
          <span className="arrow"><Icon name={hud.turn.dir === 'L' ? 'turnL' : hud.turn.dir === 'R' ? 'turnR' : hud.turn.dir === 'E' ? 'flag' : 'up'} size={34} /></span>
          <div>
            <b>{fmtDist(hud.turn.dist)}</b>
            <small>{hud.turn.text}</small>
          </div>
        </div>
      )}
      {game.multi.hud.state === 'on' && <MultiHudView game={game} />}
      <div className="mini-wrap">
        <Minimap game={game} />
        <div className="mini-n" style={{ transform: `rotate(${(-hud.heading * 180) / Math.PI - 180}deg)` }}>
          <b>K</b>
        </div>
        <div className="mini-ring" />
      </div>
      <div className="road-name">{hud.road || '\u00a0'}</div>
      {hud.hero ? (
        <div className="arms">
          <div className="arms-name">{hud.hero.weapon}</div>
          <div className="arms-ammo">
            {hud.hero.melee ? '—' : hud.hero.reloading ? <small>Dolduruluyor…</small> : <>{hud.hero.clip}<small> / {hud.hero.ammo}</small></>}
          </div>
          <div className="hpbar hp"><i style={{ width: `${hud.hero.hp}%` }} /></div>
          {hud.hero.armor > 0 && <div className="hpbar ar"><i style={{ width: `${hud.hero.armor}%` }} /></div>}
        </div>
      ) : (
        <div className="cluster">
          <Gauge hud={hud} units={game.settings.units} />
          <Bars hud={hud} />
          <div className="carname">{hud.carName}</div>
        </div>
      )}
      {hud.hero?.aim && <div className={hud.hero.hit ? 'cross hit' : 'cross'}><i /><i /><i /><i /><b /></div>}
      {hud.hero && hud.hero.hp < 45 && <div className="hurt" style={{ opacity: 1 - hud.hero.hp / 45 }} />}
      <div className="radio">
        <span className="eq">
          <i />
          <i />
          <i />
          <i />
        </span>
        {hud.radio} <small>[N]</small>
      </div>
      {hud.picking && <LockPick game={game} />}
      {hud.job && (
        <div className="heist">
          <div><span>Süre</span><b>{fmtTime(hud.job.time)}</b><span>Çanta</span><b>{hud.job.got} parça · ₺{hud.job.value.toLocaleString('tr-TR')}</b></div>
          <div className={hud.job.noise > 0.7 ? 'noise hot' : 'noise'}><span>Ses</span><i><em style={{ width: `${hud.job.noise * 100}%` }} /></i></div>
        </div>
      )}
      {hud.sleeping && <div className="sleepfade"><Icon name="sleep" size={96} /></div>}
      {hud.match && (
        <div className="matchbar">
          <span>{hud.match.home}</span>
          <b>{hud.match.score[0]} – {hud.match.score[1]}</b>
          <span>{hud.match.away}</span>
          <small>{hud.match.info}</small>
        </div>
      )}
      {hud.match?.chant && <div className="chant" key={hud.match.chant}><Icon name="mic" size={16} /> {hud.match.chant}</div>}
      {hud.boost > 0 && !hud.job && <div className="boost"><Icon name="bolt" size={16} /> Hızlı koşu · {hud.boost} sn</div>}
      {hud.shop && (
        <div className="shop-back" onPointerDown={(e) => e.stopPropagation()}>
          <div className="shop">
            <div className="shop-head">
              <div>
                <b>{hud.shop.name}</b>
                <small>
                  {hud.shop.role} · {hud.shop.npc}
                </small>
              </div>
              <button className="shop-x" onClick={() => game.closeShop()}>
                <Icon name="close" size={18} />
              </button>
            </div>
            <div className="shop-say">“{hud.shop.greet}”</div>
            <div className="shop-wallet">
              <span>Nakit ₺{hud.shop.money.toLocaleString('tr-TR')}</span>
              {hud.shop.kind === 'bank' && <span>Hesap ₺{hud.shop.bank.toLocaleString('tr-TR')}</span>}
            </div>
            <div className="shop-list">
              {hud.shop.work?.map((it) => (
                <button key={it.id} className="shop-item shop-work" disabled={it.id === 'work:no'} onClick={() => game.buyItem(it.id)}>
                  <span>
                    <b>{it.n}</b>
                    <small>{it.d}</small>
                  </span>
                </button>
              ))}
              {hud.shop.items.map((it) => (
                <button key={it.id} className="shop-item" disabled={!it.bank && hud.shop!.money < it.p} onClick={() => game.buyItem(it.id)}>
                  <span>
                    <b>{it.n}</b>
                    <small>{it.d}</small>
                  </span>
                  {!it.bank && <em>₺{it.p}</em>}
                </button>
              ))}
            </div>
            <div className="shop-foot">Çıkmak için Esc ya da E</div>
          </div>
        </div>
      )}
      {hud.chat && <ChatView key={hud.chat.name} game={game} chat={hud.chat} />}
      {hud.bell && <BellView game={game} />}
      {hud.lift && (
        <div className="lift" onPointerDown={(e) => e.stopPropagation()}>
          <b>{hud.lift.dir ? (hud.lift.dir > 0 ? '▲' : '▼') : ''}{hud.lift.at || 'Z'}</b>
          <div>
            {[7, 6, 5, 4, 3, 2, 1, 0].map((f) => (
              <button key={f} className={hud.lift!.lit.includes(f) ? 'on' : ''} onClick={() => game.liftTo(f)} aria-label={f ? f + '. kat' : 'Zemin kat'}>
                {f || 'Z'}
              </button>
            ))}
          </div>
          <small>1. kat babaannenler · 3. kat evin</small>
        </div>
      )}
      {hud.prompt &&
        (touch && /^\[[EF]\]/.test(hud.prompt) ? (
          <button className="prompt tap" onClick={() => (hud.prompt[1] === 'F' ? game.service() : game.toggleFoot())}>
            {hud.prompt.slice(4).replace(/ · \[[EF]\].*$/, '')}
          </button>
        ) : (
          <div className="prompt">{hud.prompt}</div>
        ))}
      {hud.lost && (
        <div className="gl-lost">
          <b>Görüntü tazeleniyor</b>
          <small>Telefonun belleği doldu · oyunun kaydedildi</small>
        </div>
      )}
      {hud.notice && (
        <div key={hud.notice.id} className={`toast ${hud.notice.kind}`}>
          {hud.notice.text}
        </div>
      )}
      {hud.overlay === 'busted' && <div className="big busted">YAKALANDIN</div>}
      {hud.overlay === 'dead' && <div className="big wasted">ÖLDÜN</div>}
      {hud.overlay === 'wasted' && <div className="big wasted">ARAÇ PATLADI</div>}
      {game.settings.showFps && <div className="fps">{hud.fps} FPS</div>}
      {hud.photoCredit && <a className="photo-credit" href="https://www.mapillary.com" target="_blank" rel="noreferrer">Cepheler Mapillary fotoğraflarından modellendi · CC BY-SA</a>}
      {game.settings.showHints && <div className="keys">
        {hud.foot ? 'WASD yürü · Shift koş · Boşluk zıpla · Sol tık / C saldır · Sağ tık nişan · 1-6 / Q silah · R doldur · E bin / çal / konuş · M harita · U iş ve ev · P duraklat' : <>WASD sür · Boşluk el freni · H korna · V kamera · B arkaya bak · N radyo · M harita · K telefon · F istasyon · R düzelt · T zaman · Y yağmur · P duraklat</>}
      </div>}
      <span hidden>{locKey}</span>
    </div>
  )
}
