import { useEffect, useRef, useState } from 'react'
import type { Game, Hud } from '../game/engine'
import { BIZ, JOBS, MONTH, PROGRAMS, STALL_DEFS, WORKDAYS, tl, type Task } from '../game/careerdata'
import type { Biz, Session, ShopAd } from '../game/career'
import { Icon } from './Icon'

const TABS = [
  ['meslek', 'clipboard', 'Meslek'],
  ['okul', 'school', 'Okul'],
  ['tezgah', 'store', 'Tezgâh'],
  ['isletme', 'bag', 'Dükkân'],
  ['emlak', 'home', 'Ev'],
  ['banka', 'bank', 'Banka'],
] as const
const km = (m: number) => (m >= 1000 ? `${(m / 1000).toFixed(1).replace('.', ',')} km` : `${Math.round(m)} m`)
const pc = (v: number) => `%${Math.round(v * 100)}`

function Bar({ v, hot }: { v: number; hot?: boolean }) {
  return (
    <div className="wk-bar">
      <i className={hot ? 'hot' : ''} style={{ width: `${Math.max(0, Math.min(100, v))}%` }} />
    </div>
  )
}

export function Work({ game, hud }: { game: Game; hud: Hud }) {
  const [start, key] = hud.work.split(':')
  const [tab, setTab] = useState(start)
  const [, force] = useState(0)
  const redraw = () => force((n) => n + 1)
  const c = game.career,
    s = c.s
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement && e.target.type === 'text' && e.code !== 'Escape') return
      if (e.code === 'Escape' || e.code === 'KeyU') game.closeWork()
    }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [game])
  const go = (p: { x: number; z: number }) => {
    game.navigateTo(p.x, p.z)
    game.closeWork()
  }
  const me = game.me()
  const far = (p: { x: number; z: number }) => km(Math.hypot(p.x - me.x, p.z - me.z))
  return (
    <div className="screen phone-wrap" onPointerDown={(e) => e.target === e.currentTarget && game.closeWork()}>
      <div className="work">
        <div className="wk-head">
          <div>
            <b>İş ve hayat</b>
            <small>
              {Math.floor(s.clock / 24) + 1}. gün
            </small>
          </div>
          <div className="wk-cash">
            <span>Cep {tl(hud.money)}</span>
            <span>Banka {tl(game.bank)}</span>
          </div>
          <button className="shop-x" aria-label="Kapat" onClick={() => game.closeWork()}>
            <Icon name="close" size={20} />
          </button>
        </div>
        <div className="wk-tabs">
          {TABS.map(([k, ic, l]) => (
            <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>
              <Icon name={ic} size={18} />
              {l}
            </button>
          ))}
        </div>
        <div className="wk-body">
          {tab === 'meslek' && <Jobs game={game} go={go} far={far} redraw={redraw} />}
          {tab === 'okul' && <School game={game} go={go} far={far} />}
          {tab === 'tezgah' && <StallTab game={game} go={go} />}
          {tab === 'isletme' && <Shops game={game} go={go} far={far} open={key} redraw={redraw} />}
          {tab === 'emlak' && <Homes game={game} go={go} far={far} />}
          {tab === 'banka' && <Bank game={game} />}
        </div>
        {hud.notice && (
          <div key={hud.notice.id} className={`wk-say k-${hud.notice.kind}`}>
            {hud.notice.text}
          </div>
        )}
      </div>
    </div>
  )
}
type P = { game: Game; go: (p: { x: number; z: number }) => void; far: (p: { x: number; z: number }) => string }

function Jobs({ game, go, far, redraw }: P & { redraw: () => void }) {
  const c = game.career,
    j = c.s.job,
    def = c.jobDef()
  const [pick, setPick] = useState('')
  useEffect(() => {
    if (!game.errands.length) game.refreshErrands()
  }, [game])
  const me = game.me()
  const why = c.noShift()
  const need = j ? [150, 420][j.rank] : 0
  return (
    <>
      {j && def && (
        <section className="wk-card on">
          <h4>
            <Icon name={def.icon} size={18} /> {def.ranks[j.rank]}
          </h4>
          <p>
            {j.site.n} · {far(j.site)}
          </p>
          <div className="wk-nums">
            <span>
              Aylık net<b>{tl(def.pay[j.rank])}</b>
            </span>
            <span>
              Vardiya başı<b>{tl(def.pay[j.rank] / WORKDAYS)}</b>
            </span>
            <span>
              Vardiya<b>{j.shifts}</b>
            </span>
          </div>
          {!!need && (
            <>
              <small>
                Terfi: {def.ranks[j.rank + 1]} · {tl(def.pay[j.rank + 1])}
              </small>
              <Bar v={(j.xp / need) * 100} />
            </>
          )}
          <small>{why || 'İş yerinin kapısında ya da içeride, tezgâhta mesaiye başlarsın.'}</small>
          <div className="wk-row">
            <button onClick={() => go(j.site)}>Yol tarifi</button>
            <button className="quiet" onClick={() => c.quit()}>
              İşten ayrıl
            </button>
          </div>
        </section>
      )}
      <h3>İş ilanları</h3>
      <div className="wk-grid">
        {JOBS.filter((d) => d.id !== j?.id).map((d) => {
          const open = pick === d.id
          return (
            <section key={d.id} className="wk-card">
              <h4>
                <Icon name={d.icon} size={18} /> {d.n}
              </h4>
              <p>{d.d}</p>
              <small>
                <em>{tl(d.pay[c.startRank(d)])}</em> / ay net{d.tips ? ' + bahşiş' : ''}
                {!d.need ? '' : c.has(d.need) ? ' · diploman var, kıdemli başlarsın' : ` · kıdemli başlamak için: ${PROGRAMS.find((p) => p.id === d.need)!.n}`}
              </small>
              {open &&
                game.trade?.sites(d.at, me.x, me.z).map((t) => (
                  <button key={t.n} className="wk-site" onClick={() => c.apply(d, t)}>
                    <span>{t.n}</span>
                    <small>{far(t)} · başvur</small>
                  </button>
                ))}
              {!open && (
                <div className="wk-row">
                  <button onClick={() => setPick(d.id)}>İş yerlerini göster</button>
                </div>
              )}
            </section>
          )
        })}
      </div>
      <h3>Esnaf yardım istiyor</h3>
      <small className="wk-note">Arabayla al, götür. Her 3 yardımda toptancı indirimin %1 artar (şu an {pc(c.discount())}).</small>
      <div className="wk-grid">
        {game.errands.map((e) => (
          <section key={e.who} className="wk-card">
            <h4>
              <Icon name="store" size={18} /> {e.who}
            </h4>
            <p>
              {e.from.n} dükkânından {e.what} gelecek.
            </p>
            <small>
              <em>{tl(e.pay)}</em> · {km(e.dist)}
            </small>
            <div className="wk-row">
              <button
                onClick={() => {
                  game.takeErrand(e)
                  game.closeWork()
                }}
              >
                Yardım et
              </button>
            </div>
          </section>
        ))}
      </div>
      <button className="wide" onClick={() => (game.refreshErrands(), redraw())}>
        <Icon name="refresh" size={16} /> Başka esnafa sor
      </button>
      <small className="wk-note">Garson, kasiyer ve pompacı 2027 net asgari ücretini; memur, öğretmen, hemşire, polis ve doktor Temmuz 2026 maaş tablolarını alır. Diğerleri tahmindir. Oyunda bir ay {MONTH} gün, {WORKDAYS} vardiyadır.</small>
    </>
  )
}

function School({ game, go, far }: P) {
  const c = game.career,
    p = c.program()
  const me = game.me()
  const site = p && game.trade?.sites(p.at, me.x, me.z)[0]
  return (
    <>
      {p && (
        <section className="wk-card on">
          <h4>
            <Icon name="school" size={18} /> {p.n}
          </h4>
          <p>
            {site ? `${site.n} · ${far(site)}` : p.place}
          </p>
          <Bar v={(c.s.prog!.done / p.lessons) * 100} />
          <small>
            {c.s.prog!.done}/{p.lessons} dönem · {c.noLesson() || 'Okula git, E ile derse gir. 5 sorudan 3’ünü bil.'}
          </small>
          <div className="wk-row">
            {site && <button onClick={() => go(site)}>Yol tarifi</button>}
            <button className="quiet" onClick={() => c.drop()}>
              Okulu bırak
            </button>
          </div>
        </section>
      )}
      {c.s.dips.length > 0 && (
        <>
          <h3>Diplomaların</h3>
          <div className="wk-chips">
            {c.s.dips.map((d) => (
              <span key={d}>
                <Icon name="check" size={14} /> {PROGRAMS.find((q) => q.id === d)?.n}
              </span>
            ))}
          </div>
        </>
      )}
      <h3>Okullar ve kurslar</h3>
      <div className="wk-grid">
        {PROGRAMS.filter((q) => !c.has(q.id) && q.id !== p?.id).map((q) => (
          <section key={q.id} className="wk-card">
            <h4>{q.n}</h4>
            <p>{q.place}</p>
            <small>
              {q.lessons} dönem · {q.fee ? `kayıt ${tl(q.fee)}` : 'ücretsiz'}
            </small>
            <small>Kazandırır: {q.opens}</small>
            <div className="wk-row">
              <button disabled={!!p} onClick={() => c.enrol(q)}>
                Kaydol
              </button>
            </div>
          </section>
        ))}
      </div>
    </>
  )
}

function StallTab({ game, go }: { game: Game; go: P['go'] }) {
  const c = game.career,
    q = c.s.stall,
    d = c.stallDef()
  const [swap, setSwap] = useState(false)
  const near = !!q?.spot && game.onFoot && Math.hypot(q.spot.x - game.me().x, q.spot.z - game.me().z) < 7
  return (
    <>
      {q && d && (
        <section className="wk-card on">
          <h4>
            <Icon name="store" size={18} /> {d.n}
          </h4>
          <p>{q.spot ? (near ? 'Açık · başındasın, satış yapıyorsun.' : q.helper ? 'Açık · çırağın bakıyor.' : 'Kurulu ama başında kimse yok. Yanına git ya da çırak tut.') : 'Kaldırımda ya da meydanda dur, tezgâhı önüne kur.'}</p>
          <div className="wk-nums">
            <span>
              Toplam satış<b>{tl(q.took)}</b>
            </span>
            <span>
              Saatte müşteri<b>{q.spot ? Math.round(c.stallRate(q, game.hud.hour)) : '-'}</b>
            </span>
            <span>
              İtibar<b>%{Math.round(q.rep)}</b>
            </span>
            <span>
              İzin<b>{q.permit ? `${q.permit} gün` : 'yok'}</b>
            </span>
          </div>
          <div className="wk-row">
            {q.spot ? (
              <>
                {!near && <button onClick={() => go(q.spot!)}>Yol tarifi</button>}
                <button onClick={() => game.packStall()}>Tezgâhı topla</button>
              </>
            ) : (
              <button onClick={() => game.placeStall()}>Buraya kur</button>
            )}
            <button onClick={() => c.permit()}>İzin al · {tl(4200)}</button>
            <button className={q.helper ? 'quiet' : ''} onClick={() => ((q.helper = !q.helper), game.trade?.sync(c.s), game.emit())}>
              {q.helper ? 'Çırağı gönder' : 'Çırak tut · günde ₺3.798'}
            </button>
          </div>
          <label className="wk-slide">
            Fiyat: {q.price === 0 ? 'normal' : (q.price > 0 ? '+' : '−') + pc(Math.abs(q.price))}
            <input type="range" min={-0.2} max={0.5} step={0.05} value={q.price} onChange={(e) => ((q.price = Number(e.target.value)), game.emit())} />
          </label>
          <h5>Toptancı{c.discount() ? ` · ${pc(c.discount())} indirimli` : ''}</h5>
          {d.goods.map((g) => (
            <div className="wk-line" key={g.id}>
              <span>
                {g.n}
                <small>
                  Alış {tl(g.c)} · satış {tl(g.p * (1 + q.price))}
                </small>
              </span>
              <b>{q.stock[g.id] ?? 0}</b>
              {[10, 50].map((n) => (
                <button key={n} onClick={() => c.buyGoods(g.id, n)}>
                  +{n}
                </button>
              ))}
            </div>
          ))}
        </section>
      )}
      {(!q || swap) && (
        <>
          <h3>Tezgâh seç</h3>
          <div className="wk-grid">
            {STALL_DEFS.filter((t) => t.id !== q?.def).map((t) => (
              <section className="wk-card" key={t.id}>
                <h4>{t.n}</h4>
                <p>{t.d}</p>
                <small>
                  En iyi saat {t.peak[0]}:00–{t.peak[1]}:00 · {t.goods.map((g) => g.n).join(', ')}
                </small>
                <div className="wk-row">
                  <button onClick={() => (c.buyStall(t), setSwap(false))}>Al · {tl(t.price)}</button>
                </div>
              </section>
            ))}
          </div>
        </>
      )}
      {q && !swap && (
        <button className="wide" onClick={() => setSwap(true)}>
          Tezgâhı değiştir
        </button>
      )}
      <small className="wk-note">Kalabalık yer çok satar. İzinsiz tezgâha zabıta gelebilir. Başında dururken gelen müşteriye E ile bakarsan bahşiş alırsın.</small>
    </>
  )
}

function Shops({ game, go, far, open, redraw }: P & { open?: string; redraw: () => void }) {
  const c = game.career
  const [sel, setSel] = useState(open ?? c.s.biz[0]?.key ?? '')
  const [ad, setAd] = useState<ShopAd | null>(null)
  const b = c.s.biz.find((q) => q.key === sel)
  return (
    <>
      {c.s.biz.length > 0 && (
        <div className="wk-chips pick">
          {c.s.biz.map((q) => (
            <button key={q.key} className={q.key === sel ? 'on' : ''} onClick={() => setSel(q.key)}>
              {q.ev && '! '}
              {q.name}
            </button>
          ))}
        </div>
      )}
      {b && <Manage key={b.key} game={game} b={b} go={go} redraw={redraw} />}
      {ad ? (
        <OpenShop game={game} ad={ad} back={() => setAd(null)} done={(k) => (setAd(null), setSel(k))} />
      ) : (
        <>
          <h3>Devren büyük işletmeler</h3>
          <div className="wk-grid">
            {[...(game.trade?.big ?? [])].map((a) => {
              const q = BIZ.find((z) => z.id === a.def)!
              return (
                <section className="wk-card" key={`${a.def}${a.x},${a.z}`}>
                  <h4>
                    <Icon name={q.icon} size={18} /> {a.was}
                  </h4>
                  <small>
                    {q.n} · {a.where} · {far(a)}
                  </small>
                  <small>
                    <em>{tl(c.openCost(q, a))}</em> · ayda {tl(a.rent)} gider
                  </small>
                  <div className="wk-row">
                    <button onClick={() => setAd(a)}>Devral</button>
                    <button className="quiet" onClick={() => go(a)}>
                      Gör
                    </button>
                  </div>
                </section>
              )
            })}
          </div>
          <h3>Kiralık dükkânlar</h3>
          <div className="wk-grid">
            {[...(game.trade?.shops ?? [])]
              .sort((x, y) => y.f - x.f)
              .map((a) => (
                <section className="wk-card" key={`${a.x},${a.z}`}>
                  <h4>{a.where}</h4>
                  <small>
                    {a.m2} m² · ayda <em>{tl(a.rent)}</em> · {far(a)}
                  </small>
                  <small>Kalabalık {pc(a.f)}</small>
                  <Bar v={a.f * 100} />
                  <div className="wk-row">
                    <button onClick={() => setAd(a)}>Dükkân aç</button>
                    <button className="quiet" onClick={() => go(a)}>
                      Gör
                    </button>
                  </div>
                </section>
              ))}
          </div>
          <small className="wk-note">İlanlar her gün yenilenir. Kapılarda “Kiralık dükkân” tabelası da asılıdır.</small>
        </>
      )}
    </>
  )
}

function OpenShop({ game, ad, back, done }: { game: Game; ad: ShopAd; back: () => void; done: (k: string) => void }) {
  const c = game.career
  const list = BIZ.filter((q) => (ad.def ? q.id === ad.def : !q.big))
  const [d, setD] = useState(list[0])
  const [name, setName] = useState(ad.was ?? list[0].names[0])
  const fits = (q: typeof d) => ad.m2 >= q.m2 * 0.8
  return (
    <section className="wk-card on">
      <h4>{ad.where}</h4>
      <small>
        {ad.m2} m² · kira {tl(ad.rent)} · kalabalık {pc(ad.f)}
      </small>
      <div className="wk-chips pick">
        {list.map((q) => (
          <button key={q.id} className={q === d ? 'on' : ''} disabled={!fits(q)} title={fits(q) ? '' : `En az ${Math.ceil(q.m2 * 0.8)} m² gerekir`} onClick={() => (setD(q), setName(q.names[0]))}>
            <Icon name={c.has(q.need) ? q.icon : 'lock'} size={14} /> {q.n}
          </button>
        ))}
      </div>
      <p>{d.d}</p>
      <input className="search" type="text" maxLength={26} value={name} placeholder="Dükkânın adı" onChange={(e) => setName(e.target.value)} />
      <div className="wk-nums">
        <span>
          {d.big ? 'Devir bedeli' : 'Kurulum'}<b>{tl(d.setup)}</b>
        </span>
        <span>
          Depozito<b>{tl(ad.rent * 2)}</b>
        </span>
        <span>
          Toplam<b>{tl(c.openCost(d, ad))}</b>
        </span>
      </div>
      <div className="wk-row">
        <button
          disabled={!fits(d) || !name.trim()}
          onClick={() => {
            if (c.openBiz(d, ad, name.trim())) done(c.s.biz[c.s.biz.length - 1].key)
          }}
        >
          {d.big ? 'Devral' : 'Aç'}
        </button>
        <button className="quiet" onClick={back}>
          Vazgeç
        </button>
      </div>
    </section>
  )
}

function Manage({ game, b, go, redraw }: { game: Game; b: Biz; go: P['go']; redraw: () => void }) {
  const c = game.career,
    d = c.def(b)
  const [sure, setSure] = useState(false)
  const want = c.demand(b),
    can = c.capacity(b)
  const top = Math.max(1, ...b.hist.map(Math.abs))
  const inside = !!game.inShop && !!game.trade?.bizOf(game.inShop, c.s)
  const wages = b.staff.reduce((a, w) => a + w.pay, 0)
  return (
    <section className="wk-card on">
      <h4>
        <Icon name={d.icon} size={18} /> {b.name}
      </h4>
      <small>
        {d.n} · {b.spot.where}
      </small>
      {b.ev && (
        <div className="wk-ev">
          <p>{b.ev.t}</p>
          <div className="wk-row">
            <button onClick={() => c.settle(b, true)}>
              {b.ev.a}
              {b.ev.v && b.ev.id !== 'bulk' ? ` · ${tl(b.ev.v)}` : ''}
            </button>
            <button className="quiet" onClick={() => c.settle(b, false)}>
              {b.ev.b}
            </button>
          </div>
        </div>
      )}
      <div className="wk-nums">
        <span>
          Kasa<b className={b.cash < 0 ? 'bad' : ''}>{tl(b.cash)}</b>
        </span>
        <span>
          Bugünkü satış<b>{tl(b.rev)}</b>
        </span>
        <span>
          Müşteri<b>{Math.round(b.cust)}</b>
        </span>
        <span>
          Kaçan<b>{Math.round(b.lost)}</b>
        </span>
      </div>
      {b.hist.length > 0 && (
        <div className="wk-hist" role="img" aria-label="Günlük net kâr">
          {b.hist.map((v, i) => (
            <i key={i} className={v < 0 ? 'bad' : ''} title={tl(v)} style={{ height: `${8 + (Math.abs(v) / top) * 46}px` }} />
          ))}
          <small>Son gün net {tl(b.hist[b.hist.length - 1])}</small>
        </div>
      )}
      <small>İtibar %{Math.round(b.rep)}</small>
      <Bar v={b.rep} />
      <small>
        Raf %{Math.round((b.stock / c.fullStock(d)) * 100)}
      </small>
      <Bar v={(b.stock / c.fullStock(d)) * 100} hot={b.stock < c.fullStock(d) * 0.2} />
      <small className={can < want * 0.85 ? 'bad' : ''}>
        Günde {Math.round(want)} müşteri gelmek istiyor, ekibin {Math.round(can)} kişiye bakabiliyor.
      </small>
      <label className="wk-slide">
        Fiyat: {b.price === 0 ? 'piyasa' : (b.price > 0 ? '+' : '−') + pc(Math.abs(b.price))}
        <input type="range" min={-0.2} max={0.3} step={0.05} value={b.price} onChange={(e) => ((b.price = Number(e.target.value)), redraw())} />
      </label>
      <h5>
        Çalışanlar · ayda {tl(wages)} · kira {tl(b.rent)}
      </h5>
      {b.staff.map((w, i) => (
        <div className="wk-line" key={i}>
          <span>
            {w.n}
            <small>
              Beceri {pc(w.skill)} · {tl(w.pay)}
            </small>
          </span>
          <button className="quiet" onClick={() => c.fire(b, i)}>
            Çıkar
          </button>
        </div>
      ))}
      <div className="wk-row">
        <button onClick={() => c.hire(b)}>İşe al</button>
        <button onClick={() => c.order(b)}>Mal sipariş et</button>
        <button onClick={() => game.fetchGoods(b.key)}>Kendin getir · %10 ucuz</button>
        <button onClick={() => c.advert(b)}>Reklam · {tl(15000)}{b.ad ? ` (${b.ad} gün)` : ''}</button>
        {b.decor < 5 && (
          <button onClick={() => c.redecorate(b)}>
            Dekor {b.decor + 1}. seviye · {tl(c.decorCost(b))}
          </button>
        )}
      </div>
      <label className="wk-check">
        <input type="checkbox" checked={b.auto} onChange={(e) => ((b.auto = e.target.checked), redraw())} /> Raf yarıya inince kasadan kendiliğinden sipariş ver
      </label>
      <div className="wk-row">
        <button onClick={() => c.till(b, -Math.max(0, b.cash))}>Kasadakini al</button>
        <button onClick={() => c.till(b, 10000)}>Kasaya ₺10.000 koy</button>
        {inside ? <button onClick={() => c.counter(b)}>Tezgâha geç, müşteriye bak</button> : <button onClick={() => go(b.spot)}>Yol tarifi</button>}
        <button className="quiet" onClick={() => (sure ? c.sellBiz(b) : setSure(true))}>
          {sure ? `Emin misin? ${tl(c.worth(b))}` : 'Devret'}
        </button>
      </div>
    </section>
  )
}

function Homes({ game, go, far }: P) {
  const c = game.career
  const [sure, setSure] = useState('')
  return (
    <>
      <h3>Evlerin</h3>
      <section className="wk-card">
        <h4>
          <Icon name="home" size={18} /> Kaya Apartmanı
        </h4>
        <small>İlk evin. Satılmaz.</small>
      </section>
      {c.s.homes.map((h) => (
        <section className="wk-card on" key={h.key}>
          <h4>
            <Icon name="home" size={18} /> {h.n}
          </h4>
          <small>
            {h.where} · {h.m2} m² · değeri {tl(h.price)} · {far(h)}
          </small>
          <small>{h.let ? `Kirada · ayda ${tl(h.rent)}` : 'Boş · kapısında E ile girip uyuyabilirsin'}</small>
          <div className="wk-row">
            <button onClick={() => c.letHome(h)}>{h.let ? 'Kiracıyı çıkar' : `Kiraya ver · ${tl(h.rent)}`}</button>
            <button onClick={() => go(h)}>Yol tarifi</button>
            <button className="quiet" onClick={() => (sure === h.key ? c.sellHome(h) : setSure(h.key))}>
              {sure === h.key ? `Emin misin? Eline ${tl(c.homeNet(h))}` : 'Sat'}
            </button>
          </div>
        </section>
      ))}
      <h3>Satılık evler</h3>
      <div className="wk-grid">
        {[...(game.trade?.homes ?? [])]
          .sort((a, b) => a.price - b.price)
          .map((h) => {
            const m = c.mortgage(h)
            return (
              <section className="wk-card" key={`${h.x},${h.z}`}>
                <h4>{h.n}</h4>
                <small>
                  {h.where} · {h.m2} m² · {far(h)}
                </small>
                <small>
                  <em>{tl(h.price)}</em> · kirası {tl(h.rent)}
                </small>
                <small className={m.ok ? '' : 'bad'}>
                  Krediyle: {tl(m.down)} peşin, ayda {tl(m.pay)}
                  {m.ok ? '' : ' · gelirin yetmiyor'}
                </small>
                <div className="wk-row">
                  <button onClick={() => c.buyHome(h, false)}>Peşin al</button>
                  <button disabled={!m.ok} onClick={() => c.buyHome(h, true)}>
                    Krediyle al
                  </button>
                  <button className="quiet" onClick={() => go(h)}>
                    Gör
                  </button>
                </div>
              </section>
            )
          })}
      </div>
      <small className="wk-note">Fiyatlar Elazığ merkez ilan ortalamasına göredir: satış m² başına yaklaşık ₺26.570, kira ₺120. Kredi 120 ay, aylık %2,88 faizle hesaplanır.</small>
    </>
  )
}

function Bank({ game }: { game: Game }) {
  const c = game.career
  const max = c.creditMax()
  const move = (v: number) => {
    const a = v > 0 ? Math.min(v, game.money) : Math.max(v, -game.bank)
    game.money -= a
    game.bank += a
    c['d'].changed()
  }
  return (
    <>
      <div className="wk-nums wk-big">
        <span>
          Aylık gelir<b>{tl(c.income())}</b>
        </span>
        <span>
          Aylık taksit<b>{tl(c.owedMonthly())}</b>
        </span>
        <span>
          Hesap<b>{tl(game.bank)}</b>
        </span>
      </div>
      <div className="wk-row">
        <button onClick={() => move(Infinity)}>Hepsini yatır</button>
        <button onClick={() => move(-Infinity)}>Hepsini çek</button>
      </div>
      <h3>Esnaf kredisi</h3>
      <section className="wk-card">
        <p>{max >= 5000 ? `Gelirine göre en çok ${tl(max)} çekebilirsin. 12 ay, aylık %3,5 faiz.` : 'Kredi için düzenli gelir gerekir: bir işe gir ya da dükkânından kâr et.'}</p>
        <div className="wk-row">
          {[0.25, 0.5, 1].map((k) => {
            const v = Math.floor((max * k) / 5000) * 5000
            return (
              <button key={k} disabled={v < 5000} onClick={() => c.borrow(v)}>
                {tl(v)}
              </button>
            )
          })}
        </div>
      </section>
      {c.s.loans.length > 0 && <h3>Borçların</h3>}
      {c.s.loans.map((l, i) => (
        <section className="wk-card" key={i}>
          <h4>{l.kind === 'ev' ? `Konut · ${c.s.homes.find((h) => h.key === l.key)?.n ?? ''}` : 'Esnaf kredisi'}</h4>
          <small>
            Ayda {tl(l.pay)} · {Math.ceil(l.days / MONTH)} ay · kalan anapara {tl(c.left(l))}
            {l.late ? ` · ${l.late} gün gecikme` : ''}
          </small>
          <div className="wk-row">
            <button onClick={() => c.repay(l)}>Hepsini kapat</button>
          </div>
        </section>
      ))}
      <h3>Hesap hareketleri</h3>
      {c.s.log.length === 0 && <small className="wk-note">Henüz hareket yok.</small>}
      <div className="wk-log">
        {c.s.log.map((q, i) => (
          <div key={i}>
            <span>{q.t}</span>
            <b className={q.v < 0 ? 'bad' : ''}>
              {q.v < 0 ? '−' : '+'}
              {tl(Math.abs(q.v))}
            </b>
          </div>
        ))}
      </div>
    </>
  )
}

/** one question after the other: a shift, a lesson, an interview or a single customer */
export function TaskView({ game, s }: { game: Game; s: Session }) {
  const c = game.career
  const [said, setSaid] = useState<'' | 'ok' | 'no'>('')
  const lock = useRef(false)
  const answer = (ok: boolean) => {
    if (lock.current) return
    lock.current = true
    setSaid(ok ? 'ok' : 'no')
    game.audio.chime(ok)
    setTimeout(() => {
      lock.current = false
      setSaid('')
      c.answer(ok)
    }, 750)
  }
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.code === 'Escape' || (s.done && (e.code === 'Enter' || e.code === 'KeyE'))) c.close()
    }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [c, s.done])
  const t = s.tasks[s.i]
  return (
    <div className="screen phone-wrap">
      <div className={`work task ${said}`}>
        <div className="wk-head">
          <div>
            <b>{s.title}</b>
            {!s.done && s.tasks.length > 1 && (
              <small>
                {s.i + 1}/{s.tasks.length} · {s.ok} doğru
              </small>
            )}
          </div>
          <button className="shop-x" aria-label="Bırak" onClick={() => c.close()}>
            <Icon name="close" size={20} />
          </button>
        </div>
        {s.done ? (
          <div className="wk-body end">
            <h2 className={s.done.good ? '' : 'bad'}>{s.done.head}</h2>
            {s.done.lines.map((l) => (
              <p key={l}>{l}</p>
            ))}
            <button className="wide sel" onClick={() => c.close()}>
              Tamam
            </button>
          </div>
        ) : (
          t && <Ask key={s.i} t={t} said={said} answer={answer} />
        )}
      </div>
    </div>
  )
}

function Ask({ t, said, answer }: { t: Task; said: string; answer: (ok: boolean) => void }) {
  const bar = useRef<HTMLElement>(null)
  const needle = useRef<HTMLElement>(null)
  const pos = useRef(0)
  const over = useRef(answer)
  over.current = answer
  const stop = useRef(false)
  if (said) stop.current = true
  const [got, setGot] = useState<Record<string, number>>({})
  const [hit, setHit] = useState(-1)
  useEffect(() => {
    const t0 = performance.now()
    let id = 0
    const f = () => {
      const s = (performance.now() - t0) / 1000
      if (stop.current) return
      if (bar.current) bar.current.style.width = `${Math.max(0, 1 - s / t.time) * 100}%`
      if (t.k === 'timing') {
        const p = (s * t.speed) % 2
        pos.current = p > 1 ? 2 - p : p
        if (needle.current) needle.current.style.left = `${pos.current * 100}%`
      }
      if (s >= t.time) return over.current(false)
      id = requestAnimationFrame(f)
    }
    id = requestAnimationFrame(f)
    return () => cancelAnimationFrame(id)
  }, [t])
  const press = () => t.k === 'timing' && !stop.current && answer(pos.current >= t.lo && pos.current <= t.lo + t.w)
  const give = () => t.k === 'order' && answer(t.goods.every((g) => (got[g.id] ?? 0) === (t.want[g.id] ?? 0)))
  const fire = useRef<(code: string) => void>(() => undefined)
  fire.current = (code) => {
    if (stop.current) return
    if (t.k === 'timing' && (code === 'Space' || code === 'KeyE')) press()
    if (t.k === 'quiz' && /^Digit[1-3]$/.test(code)) {
      const i = Number(code[5]) - 1
      setHit(i)
      answer(i === t.a)
    }
    if (t.k === 'order' && code === 'Enter') give()
  }
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.repeat) return
      if (e.code === 'Space' || e.code === 'Enter') e.preventDefault()
      fire.current(e.code)
    }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [])
  return (
    <div className="wk-body ask">
      <div className="wk-time">
        <i ref={bar} />
      </div>
      <small>{t.who}</small>
      <p className="wk-q">{t.say}</p>
      {t.k === 'quiz' && (
        <div className="wk-opts">
          {t.opts.map((o, i) => (
            <button
              key={o}
              className={said ? (i === t.a ? 'yes' : i === hit ? 'no' : '') : ''}
              onClick={() => {
                if (said) return
                setHit(i)
                answer(i === t.a)
              }}
            >
              <kbd>{i + 1}</kbd> {o}
            </button>
          ))}
        </div>
      )}
      {t.k === 'timing' && (
        <>
          <div className="wk-meter">
            <i className="zone" style={{ left: `${t.lo * 100}%`, width: `${t.w * 100}%` }} />
            <i className="needle" ref={needle} />
          </div>
          <button className="wide sel" onClick={press}>
            Şimdi! [Boşluk]
          </button>
        </>
      )}
      {t.k === 'order' && (
        <>
          {t.goods.map((g) => (
            <div className="wk-line" key={g.id}>
              <span>
                {g.n}
                <small>{tl(g.p)}</small>
              </span>
              <button aria-label={`${g.n} azalt`} onClick={() => setGot((o) => ({ ...o, [g.id]: Math.max(0, (o[g.id] ?? 0) - 1) }))}>
                −
              </button>
              <b>{got[g.id] ?? 0}</b>
              <button aria-label={`${g.n} ekle`} onClick={() => setGot((o) => ({ ...o, [g.id]: (o[g.id] ?? 0) + 1 }))}>
                +
              </button>
            </div>
          ))}
          <button className="wide sel" onClick={give}>
            Ver · {tl(t.goods.reduce((a, g) => a + g.p * (got[g.id] ?? 0), 0))}
          </button>
        </>
      )}
      {said && <div className={`wk-mark ${said}`}>{said === 'ok' ? 'Doğru!' : 'Olmadı'}</div>}
    </div>
  )
}
