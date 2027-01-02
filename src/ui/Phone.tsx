import { useEffect, useMemo, useState } from 'react'
import type { Game, Hud } from '../game/engine'
import { STATIONS } from '../game/audio'
import { clock, NAMAZ, TIMES } from '../game/mosque'
import { Icon } from './Icon'

const fmtD = (m: number) => (m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${Math.round(m)} m`)
const KIND: Record<string, string> = {'restaurant': 'food', 'cafe': 'coffee', 'fast_food': 'burger', 'hotel': 'hotel', 'university': 'school', 'hospital': 'health', 'supermarket': 'cart', 'bakery': 'bread', 'pharmacy': 'pill', 'fuel': 'fuel', 'bank': 'bank', 'school': 'school', 'museum': 'gov', 'mall': 'bag', 'castle': 'castle'}

type Tab = 'folk' | 'jobs' | 'story' | 'nav' | 'radio' | 'world'

export function Phone({ game, hud, onClose }: { game: Game; hud: Hud; onClose: () => void }) {
  const [tab, setTab] = useState<Tab>('jobs')
  const [q, setQ] = useState('')
  const [, force] = useState(0)
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.code === 'Escape' || (e.code === 'KeyK' && !(e.target instanceof HTMLInputElement))) onClose()
    }
    window.addEventListener('keydown', k)
    if (!game.jobs.length) game.refreshJobs()
    return () => window.removeEventListener('keydown', k)
  }, [game, onClose])
  const places = useMemo(() => (tab === 'nav' ? game.searchPlaces(q) : []), [tab, q, game])
  const time = `${String(Math.floor(hud.hour)).padStart(2, '0')}:${String(Math.floor((hud.hour % 1) * 60)).padStart(2, '0')}`
  return (
    <div className="screen phone-wrap" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="phone">
        <div className="phone-bar">
          <span>{time}</span>
          <span>Elazığ · 5G</span>
          <span>₺ {hud.money.toLocaleString('tr-TR')}</span>
        </div>
        <div className="phone-body">
          {tab === 'jobs' && (
            <>
              <button
                className="wide sel"
                onClick={() => {
                  onClose()
                  game.openWork()
                }}
              >
                <Icon name="clipboard" size={16} /> Meslek, okul, dükkân ve ev
              </button>
              <h3>Görevler</h3>
              {hud.mission && (
                <div className="job active">
                  <b>{hud.mission.name}</b>
                  <small>
                    {fmtD(hud.mission.dist)} · ₺{hud.mission.reward}
                  </small>
                  <button onClick={() => (game.cancelMissionPublic(), force((n) => n + 1))}>İptal</button>
                </div>
              )}
              {game.jobs.map((j, i) => (
                <div className="job" key={i}>
                  <b>
                    <Icon name={j.fare ? 'taxi' : (KIND[j.poi.k] ?? 'pin')} size={16} /> {j.label}: {j.poi.n}{j.fare ? ` > ${j.fare.n}` : ''}
                  </b>
                  <small>
                    {fmtD(j.dist)} · {Math.floor(j.limit / 60)}:{String(j.limit % 60).padStart(2, '0')} · <em>₺{j.reward}</em>
                  </small>
                  <button
                    onClick={() => {
                      game.acceptJob(j)
                      onClose()
                    }}
                  >
                    Kabul et
                  </button>
                </div>
              ))}
              <button className="wide" onClick={() => (game.refreshJobs(), force((n) => n + 1))}>
                <Icon name="refresh" size={16} /> Yeni işleri getir
              </button>
            </>
          )}
          {tab === 'story' &&
            (() => {
              const st = game.storyInfo()
              const goals = (
                <>
                  <h3>Hikâye görevleri</h3>
                  {(game.saga?.list() ?? []).map((q) => (
                    <div className={`job${q.on ? ' active' : ''}`} key={q.id}>
                      <b>{q.done && <Icon name="check" size={14} />} {q.title}</b>
                      <small>
                        {q.who} · <em>₺{(q.done ? Math.round(q.reward / 4) : q.reward).toLocaleString('tr-TR')}</em>
                      </small>
                      <p>{q.on ? `${q.step + 1}/${q.steps} · ${q.text}` : q.intro}</p>
                      <button
                        onClick={() => {
                          if (q.on) game.saga?.stop()
                          else game.saga?.start(q.id)
                          force((n) => n + 1)
                          if (!q.on) onClose()
                        }}
                      >
                        {q.on ? 'Vazgeç' : q.done ? 'Yeniden yaşa' : 'Başla'}
                      </button>
                    </div>
                  ))}
                  <h3>Hedefler</h3>
                  {game.goalList().map((g) => (
                    <div className="job" key={g.id} style={g.done ? { opacity: 0.55 } : undefined}>
                      <b>{g.done && <Icon name="check" size={14} />} {g.name}</b>
                      <small>
                        {g.have.toLocaleString('tr-TR')}/{g.need.toLocaleString('tr-TR')} · <em>₺{g.reward.toLocaleString('tr-TR')}</em>
                      </small>
                    </div>
                  ))}
                </>
              )
              if (!st)
                return (
                  <>
                    <h3>Hikaye</h3>
                    <p>Tüm bölümleri tamamladın. Elazığ artık senin şehrin!</p>
                    <small>
                      {game.taxiTrips} taksi yolculuğu · puan {game.taxiRating.toFixed(1)} · {game.stats.km.toFixed(0)} km
                    </small>
                    {goals}
                  </>
                )
              return (
                <>
                  <h3>
                    Bölüm {st.n}/{st.of} · {st.title}
                  </h3>
                  <p>{st.intro}</p>
                  <div className="job active">
                    <b>{st.goal}</b>
                    <small>
                      {st.have}/{st.need} · ödül <em>₺{st.reward}</em>
                    </small>
                    <div className="stat">
                      <div>
                        <i style={{ width: `${(st.have / st.need) * 100}%` }} />
                      </div>
                    </div>
                  </div>
                  <small>
                    {game.taxiTrips} taksi yolculuğu · puan {game.taxiRating.toFixed(1)} · {game.stats.km.toFixed(1)} km
                  </small>
                  {goals}
                </>
              )
            })()}
          {tab === 'folk' && (
            <>
              <h3>Birlikte ne yapalım?</h3>
              {!game.folkList().some((p) => p.with) && <small>Önce birini çağır, yanına gelince seç.</small>}
              <div className="folk-plans">
                {(
                  [
                    ['mac', 'sport', 'Maça git'],
                    ['harput', 'castle', 'Harput’a çık'],
                    ['gez', 'map', 'Şehri gez'],
                    ['yemek', 'food', 'Yemek ye'],
                    ['ev', 'home', 'Eve dön'],
                  ] as const
                ).map(([k, ic, l]) => (
                  <button
                    key={k}
                    className="wide"
                    disabled={!game.folkList().some((p) => p.with)}
                    onClick={() => {
                      game.outing(k)
                      onClose()
                    }}
                  >
                    <Icon name={ic} size={16} /> {l}
                  </button>
                ))}
              </div>
              <h3>Kişiler</h3>
              {game.folkList().map((p) => (
                <div className="job folk" key={p.id}>
                  <b>
                    <Icon name="user" size={16} /> {p.name}
                  </b>
                  <small>
                    {p.rel} · {p.status}
                  </small>
                  <button disabled={p.coming} onClick={() => (game.callFolk(p.id), force((n) => n + 1))}>
                    {p.with ? 'Eve yolla' : p.coming ? 'Geliyor' : 'Çağır'}
                  </button>
                </div>
              ))}
            </>
          )}
          {tab === 'nav' && (
            <>
              <h3>Navigasyon</h3>
              <input className="search" placeholder="Yer ara: Migros, Fırat Üniversitesi, eczane…" value={q} onChange={(e) => setQ(e.target.value)} />
              {places.map((p, i) => (
                <div className="job" key={i}>
                  <b>
                    <Icon name={KIND[p.kind] ?? 'pin'} size={16} /> {p.name}
                  </b>
                  <small>{fmtD(p.dist)}</small>
                  <button
                    onClick={() => {
                      game.navigateTo(p.x, p.z)
                      onClose()
                    }}
                  >
                    Git
                  </button>
                </div>
              ))}
            </>
          )}
          {tab === 'radio' && (
            <>
              <h3>Radyo</h3>
              {STATIONS.map((s, i) => (
                <button key={s} className={`wide ${hud.radio.startsWith(s) ? 'sel' : ''}`} onClick={() => game.setStation(i)}>
                  <Icon name={i === 0 ? 'stop' : 'play'} size={14} /> {s}
                </button>
              ))}
            </>
          )}
          {tab === 'world' && (
            <>
              <h3>Dünya</h3>
              <label>
                Saat · {time}
                <input type="range" min={0} max={23.75} step={0.25} value={Math.round(hud.hour * 4) / 4} onChange={(e) => (game.sky.setHour(Number(e.target.value)), force((n) => n + 1))} />
              </label>
              <small className="ezan">Ezan: {NAMAZ.map((n, i) => `${n} ${clock(TIMES[i])}`).join(' · ')}</small>
              <button className="wide" onClick={() => game.cycleWeather()}>
                <Icon name="rain" size={16} /> Havayı değiştir: açık, yağmur, kar
              </button>
              <button className="wide" onClick={() => game.flipCarPublic()}>
                <Icon name="wrench" size={16} /> Aracı düzelt
              </button>
            </>
          )}
        </div>
        <div className="phone-tabs">
          {(
            [
              ['jobs', 'clipboard', 'Görev'],
              ['folk', 'user', 'Kişiler'],
              ['story', 'book', 'Hikaye'],
              ['nav', 'pin', 'Yer'],
              ['radio', 'radio', 'Radyo'],
              ['world', 'sliders', 'Ayar'],
            ] as const
          ).map(([k, ic, l]) => (
            <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>
              <span><Icon name={ic} size={20} /></span>
              {l}
            </button>
          ))}
          <button onClick={onClose}>
            <span><Icon name="close" size={20} /></span>Kapat
          </button>
        </div>
      </div>
    </div>
  )
}
