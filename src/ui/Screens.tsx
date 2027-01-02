import { useEffect, useRef, useState } from 'react'
import type { Game, Hud } from '../game/engine'
import { Icon } from './Icon'
import { PLAYER_CARS, SPECS } from '../game/carmodel'
import { CharacterPanel } from './Character'
import { STATIONS } from '../game/audio'
import { MultiPanel } from './Multi'
import { CATS, catOf, kindTr } from '../game/poicat'

/** the title, two seconds long; it leaves by a CSS animation, which keeps running while the world is being built */
export function Splash() {
  return (
    <div className="screen loading splash">
      <div className="logo">
        <small>OpenStreetMap verisiyle gerçek</small>
        THE GAME OF <b>ELAZIĞ</b>
      </div>
    </div>
  )
}

const INFO: Record<string, { tag: string; blurb: string; stats: number[] }> = {
  sahin: { tag: 'Efsane', blurb: 'Anadolu yollarının kralı. Arkadan itişli, sağlam, nostaljik.', stats: [38, 42, 62] },
  egea: { tag: 'Dengeli', blurb: 'Türkiye’nin en çok satanı. Çevik, rahat ve ekonomik.', stats: [58, 62, 72] },
  marti: { tag: 'Taksi', blurb: 'Martı TAG taksisi. Yolcu al, para kazan.', stats: [58, 62, 74] },
  mustang: { tag: 'Canavar', blurb: '5.0 V8, arkadan itiş. Drift yapmak için doğdu.', stats: [96, 94, 70] },
  hilux: { tag: 'Arazi', blurb: '4×4 pikap. Harput yamaçlarında bile şaşırmaz.', stats: [60, 55, 58] },
  murat: { tag: 'Klasik', blurb: 'Murat 131. Mahalle düğünlerinin yıldızı.', stats: [36, 40, 58] },
  passat: { tag: 'Konfor', blurb: 'Geniş, sessiz ve güçlü dizel. Uzun yol dostu.', stats: [66, 64, 76] },
  corolla: { tag: 'Güvenilir', blurb: 'Bozulmaz, yakmaz, şehir için biçilmiş kaftan.', stats: [58, 60, 74] },
  golf: { tag: 'Sıcak hatch', blurb: 'GTI. Küçük ama çok hızlı, çok çevik.', stats: [78, 82, 82] },
  megane: { tag: 'Pist', blurb: 'RS. Köşelerde yapışır, düzlükte uçar.', stats: [80, 84, 88] },
  m3: { tag: 'Sedan canavarı', blurb: 'Arkadan itişli, 7800 devire çıkan çığlık.', stats: [90, 90, 78] },
  camaro: { tag: 'Kas', blurb: 'V8 gürültüsü ve bitmeyen tork.', stats: [92, 92, 66] },
  gtr: { tag: 'Godzilla', blurb: 'AWD. Yağmurda bile yola yapışır.', stats: [97, 98, 96] },
  ioniq6: { tag: 'Elektrikli', blurb: 'Çift motorlu, sessiz ve rüzgâr gibi. Senin için ücretsiz.', stats: [94, 95, 86] },
  ranger: { tag: 'Çiftlik', blurb: '4×4 pikap. Yokuş, çamur, kar fark etmez.', stats: [58, 58, 62] },
  transit: { tag: 'Yük', blurb: 'Geniş kasa, bol yük. Yokuşta bile çeker.', stats: [48, 44, 54] },
}
const CARS = PLAYER_CARS.map((id) => ({ id, ...INFO[id] }))

export function SettingsPanel({ game, compact }: { game: Game; compact?: boolean }) {
  const [, force] = useState(0)
  const s = game.settings
  const set = (p: Partial<typeof s>) => {
    game.updateSettings(p)
    force((n) => n + 1)
  }
  return (
    <div className={'settings' + (compact ? ' compact' : '')}>
      <h3>Grafik</h3>
      <div className="seg">
        {(['low', 'medium', 'high', 'ultra'] as const).map((q) => (
          <button key={q} className={s.quality === q ? 'on' : ''} onClick={() => set({ quality: q })}>
            {q === 'low' ? 'Performans' : q === 'medium' ? 'Orta' : q === 'high' ? 'Yüksek' : 'Ultra (Fotogerçekçi)'}
          </button>
        ))}
      </div>
      <label>
        <span>Görüş açısı (FOV)</span>
        <b>{s.fov}°</b>
        <input type="range" min={50} max={90} value={s.fov} onChange={(e) => set({ fov: Number(e.target.value) })} />
      </label>
      <label className="check">
        <input type="checkbox" checked={s.dof} onChange={(e) => set({ dof: e.target.checked })} />
        <span>Alan derinliği (uzaklar yumuşak, biraz daha ağır)</span>
      </label>
      <label className="check">
        <input type="checkbox" checked={s.grain} onChange={(e) => set({ grain: e.target.checked })} />
        <span>Film greni (çok hafif sinema dokusu)</span>
      </label>
      <label className="check">
        <input type="checkbox" checked={s.motionFx} onChange={(e) => set({ motionFx: e.target.checked })} />
        <span>Hız bulanıklığı ve renk kayması efekti</span>
      </label>
      <h3>Sürüş</h3>
      <label>
        <span>Direksiyon hassasiyeti</span>
        <b>{s.sens.toFixed(1)}×</b>
        <input type="range" min={0.5} max={2} step={0.1} value={s.sens} onChange={(e) => set({ sens: Number(e.target.value) })} />
      </label>
      <div className="seg">
        {(
          [
            ['stick', 'Joystick'],
            ['wheel', 'Direksiyon'],
            ['tilt', 'Eğim'],
            ['buttons', 'Ok tuşları'],
          ] as const
        ).map(([k, n]) => (
          <button key={k} className={s.steerMode === k ? 'on' : ''} onClick={() => set({ steerMode: k })}>
            {n}
          </button>
        ))}
      </div>
      <small className="hint">Dokunmatik ekranda: joystick, ekrandaki direksiyon, telefonu eğerek veya sol/sağ düğmelerle sür. Klavyede A/D ve ok tuşları, hassasiyet ayarını kullanır.</small>
      {s.steerMode === 'tilt' && (
        <label className="check">
          <input type="checkbox" checked={s.tiltInvert} onChange={(e) => set({ tiltInvert: e.target.checked })} />
          <span>Eğim yönünü ters çevir</span>
        </label>
      )}
      <label className="check">
        <input type="checkbox" checked={s.autoPerf} onChange={(e) => set({ autoPerf: e.target.checked })} />
        <span>Otomatik performans (FPS düşünce çözünürlüğü azalt)</span>
      </label>
      <h3>Oyun</h3>
      <label>
        <span>Trafik yoğunluğu</span>
        <b>{s.traffic}</b>
        <input type="range" min={0} max={90} value={s.traffic} onChange={(e) => set({ traffic: Number(e.target.value) })} />
      </label>
      <div className="seg">
        {(['kmh', 'mph'] as const).map((u) => (
          <button key={u} className={s.units === u ? 'on' : ''} onClick={() => set({ units: u })}>
            {u === 'kmh' ? 'km/h' : 'mph'}
          </button>
        ))}
      </div>
      <label className="check">
        <input type="checkbox" checked={s.showHints} onChange={(e) => set({ showHints: e.target.checked })} />
        <span>Tuş ipuçlarını göster</span>
      </label>
      <label className="check">
        <input type="checkbox" checked={s.lookUp} onChange={(e) => set({ lookUp: e.target.checked })} />
        <span>Sohbette bilgi sorularına internetten (Vikipedi) bak</span>
      </label>
      <label className="check">
        <input type="checkbox" checked={s.showFps} onChange={(e) => set({ showFps: e.target.checked })} />
        <span>FPS sayacı</span>
      </label>
      <h3>Ses</h3>
      <label>
        <span>Ana ses</span>
        <b>{Math.round(s.volume * 100)}%</b>
        <input type="range" min={0} max={1} step={0.05} value={s.volume} onChange={(e) => set({ volume: Number(e.target.value) })} />
      </label>
      <label>
        <span>Başlangıç radyosu</span>
        <select value={s.radioStart} onChange={(e) => set({ radioStart: Number(e.target.value) })}>
          {STATIONS.map((x, i) => (
            <option key={x} value={i}>
              {x}
            </option>
          ))}
        </select>
      </label>
      <h3>Dokunmatik</h3>
      <label>
        <span>Kontrol boyutu</span>
        <b>{Math.round(s.touchSize * 100)}%</b>
        <input type="range" min={0.7} max={1.4} step={0.05} value={s.touchSize} onChange={(e) => set({ touchSize: Number(e.target.value) })} />
      </label>
      <label>
        <span>Kamera hızı</span>
        <b>{s.camSens.toFixed(1)}×</b>
        <input type="range" min={0.4} max={2.5} step={0.1} value={s.camSens} onChange={(e) => set({ camSens: Number(e.target.value) })} />
      </label>
      <label className="check">
        <input type="checkbox" checked={s.camAuto} onChange={(e) => set({ camAuto: e.target.checked })} />
        <span>Kamera 3 saniye sonra kendiliğinden arkaya dönsün</span>
      </label>
      <label className="check">
        <input type="checkbox" checked={s.camInvert} onChange={(e) => set({ camInvert: e.target.checked })} />
        <span>Kamerayı yukarı aşağı ters çevir</span>
      </label>
      <small className="hint">Ekranın boş yerinde parmağını sürükle: etrafa bak. İki parmak: yakınlaştır, uzaklaştır. Çift dokun: kamerayı düzelt.</small>
      {!compact && (
        <button
          className="danger"
          onClick={() => {
            if (confirm('Kayıtlı para sıfırlansın mı?')) {
              game.resetProgress()
              force((n) => n + 1)
            }
          }}
        >
          İlerlemeyi sıfırla
        </button>
      )}
    </div>
  )
}

function Help() {
  return (
    <div className="help">
      <h3>Klavye</h3>
      <ul>
        <li><kbd>W A S D</kbd> / oklar — sür</li>
        <li><kbd>Boşluk</kbd> el freni, yürürken zıpla · <kbd>H</kbd> korna · <kbd>B</kbd> arkaya bak</li>
        <li><kbd>V</kbd> kamera · fare sürükle: etrafa bak</li>
        <li><kbd>M</kbd> harita · <kbd>K</kbd> telefon · <kbd>N</kbd> radyo</li>
        <li><kbd>F</kbd> istasyonda yakıt/onarım · <kbd>R</kbd> aracı düzelt</li>
        <li><kbd>T</kbd> zamanı ilerlet · <kbd>Y</kbd> yağmur · <kbd>P</kbd> duraklat</li>
        <li><kbd>U</kbd> meslek, okul, tezgâh, dükkân ve ev</li>
        <li><kbd>J</kbd> çok oyunculuda hazır sözler</li>
      </ul>
      <h3>Dokunmatik (yatay)</h3>
      <ul>
        <li>Sol joystick: direksiyon · GAZ / FREN sağda</li>
        <li>Boş yerde parmağını sürükle: kamerayı çevir · iki parmak: yakınlaştır · çift dokun: düzelt</li>
        <li>Üst düğmeler: kamera, harita, telefon, duraklat</li>
      </ul>
      <h3>Amaç</h3>
      <p>Telefondan (K) görev al, haritada yol tarifini izle, parayı kazan. Polise çarparsan aranırsın; 9 saniye gözden kaybol.</p>
    </div>
  )
}

type View = 'home' | 'cars' | 'settings' | 'help' | 'about' | 'char' | 'multi'

export function Menu({ game, hud }: { game: Game; hud: Hud }) {
  const [sel, setSel] = useState(0)
  const [view, setView] = useState<View>(() => (new URLSearchParams(location.search).has('oda') ? 'multi' : 'home'))
  const wait = !hud.ready
  useEffect(() => {
    game.setCar(CARS[sel].id)
  }, [sel, game])
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (view === 'cars') {
        if (e.code === 'Enter' && game.owned.includes(CARS[sel].id)) game.startRun()
        if (e.code === 'ArrowRight' || e.code === 'KeyD') setSel((s) => (s + 1) % CARS.length)
        if (e.code === 'ArrowLeft' || e.code === 'KeyA') setSel((s) => (s + CARS.length - 1) % CARS.length)
      } else if (view === 'home' && e.code === 'Enter') setView('cars')
      if (e.code === 'Escape' && view !== 'home') setView('home')
    }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [game, view])
  const c = CARS[sel]
  const sp = SPECS[c.id]
  return (
    <div className={'screen menu' + (wait ? ' waiting' : '') + (view === 'char' ? ' dress' : '')}>
      <div className="menu-photo" style={{ backgroundImage: `url(${import.meta.env.BASE_URL.replace(/play\/$/, '')}shots/menu.jpg?v=3)` }} />
      <div className="menu-title">
        <small>Açık dünya · gerçek harita · 38.67°K 39.22°D</small>
        <h1>
          THE GAME OF <b>ELAZIĞ</b>
        </h1>
        <p>Harput’tan Fırat Üniversitesi’ne, Gazi Caddesi’nden Sürsürü’ye. Her yol, her bina OpenStreetMap’ten.</p>
        <div className="wallet">₺ {hud.money.toLocaleString('tr-TR')}</div>
      </div>
      {view === 'home' && (
        <nav className="menu-nav">
          <button className="primary" onClick={() => setView('cars')}>
            <span><Icon name="play" size={18} /></span> Oyuna Başla
          </button>
          <button disabled={wait} onClick={() => setView('multi')}>
            <span><Icon name="globe" size={18} /></span> Çok Oyunculu
          </button>
          <button onClick={() => setView('char')}>
            <span><Icon name="user" size={18} /></span> Karakter
          </button>
          <button onClick={() => setView('settings')}>
            <span><Icon name="sliders" size={18} /></span> Ayarlar
          </button>
          <button onClick={() => setView('help')}>
            <span><Icon name="gamepad" size={18} /></span> Nasıl Oynanır
          </button>
          <button onClick={() => setView('about')}>
            <span>ℹ</span> Hakkında
          </button>
        </nav>
      )}
      {view === 'cars' && (
        <div className="car-panel">
          <button className="back" onClick={() => setView('home')}>
            <Icon name="left" size={16} /> Ana menü
          </button>
          <div className="car-tabs">
            {CARS.map((x, i) => (
              <button key={x.id} className={i === sel ? 'on' : ''} onClick={() => setSel(i)}>
                {SPECS[x.id].name}
              </button>
            ))}
          </div>
          <div className="car-info">
            <div className="tag">{c.tag}</div>
            <h2>{sp.name}</h2>
            <p>{c.blurb}</p>
            {['Hız', 'İvme', 'Yol tutuş'].map((l, i) => (
              <div className="stat" key={l}>
                <span>{l}</span>
                <div>
                  <i style={{ width: `${c.stats[i]}%` }} />
                </div>
              </div>
            ))}
            <div className="spec-line">
              {sp.drive.toUpperCase()} · {sp.mass} kg · {Math.round(sp.torque)} Nm
            </div>
          </div>
          <button className="go" disabled={!game.owned.includes(c.id)} onClick={() => game.owned.includes(c.id) && game.startRun()}>
            {game.owned.includes(c.id) ? (hud.starting ? 'ŞEHİR KURULUYOR · HAZIR OLUNCA BAŞLAR' : 'SÜRMEYE BAŞLA') : `KİLİTLİ · Galeriden al ₺${game.carPrice(c.id).toLocaleString('tr-TR')}`} <small>Enter</small>
          </button>
        </div>
      )}
      {(view === 'settings' || view === 'help' || view === 'about' || view === 'char' || view === 'multi') && (
        <div className="car-panel wide-panel">
          <button className="back" onClick={() => setView('home')}>
            <Icon name="left" size={16} /> Ana menü
          </button>
          {view === 'settings' && <SettingsPanel game={game} />}
          {view === 'multi' && wait && <p>Şehir kuruluyor, oda birazdan açılacak…</p>}
          {view === 'multi' && !wait && <MultiPanel game={game} onPlay={() => setView('cars')} />}
          {view === 'char' && <CharacterPanel game={game} ready={!wait} />}
          {view === 'help' && <Help />}
          {view === 'about' && (
            <div className="help">
              <h3>The Game Of Elazığ</h3>
              <p>Three.js + React + TypeScript ile yapılmış açık dünya sürüş oyunu.</p>
              <p>Yollar, binalar, işletmeler, parklar ve su alanları © OpenStreetMap katkıcıları (ODbL). Yükseklik: SRTM.</p>
              <p>Gerçek bina cepheleri, Mapillary katkıcılarının sokak fotoğraflarından (CC BY-SA 4.0) ölçülerek 3D modellenir.</p>
              <p>Ses ve müzik tamamen tarayıcıda üretilir; harici dosya yoktur.</p>
            </div>
          )}
        </div>
      )}
      {wait && (
        <div className="menu-load">
          <div className="progress">
            <i style={{ width: `${hud.loadP * 100}%` }} />
          </div>
          <span>{hud.loadMsg}</span>
        </div>
      )}
      <div className="menu-foot">Geceleri camilerin minareleri yeşil yanar. Yağmurda yollar kayganlaşır.</div>
    </div>
  )
}

export function Pause({ game }: { game: Game; hud: Hud }) {
  const [tab, setTab] = useState<'main' | 'settings' | 'multi'>('main')
  return (
    <div className="screen pause">
      <div className="pause-card">
        <h2>DURAKLATILDI</h2>
        {tab === 'main' ? (
          <>
            <button className="go" onClick={() => game.setPaused(false)}>
              DEVAM ET
            </button>
            <button className="wide" onClick={() => setTab('multi')}>
              <Icon name="globe" size={16} /> Çok oyunculu
            </button>
            <button className="wide" onClick={() => setTab('settings')}>
              <Icon name="sliders" size={16} /> Ayarlar
            </button>
            <button className="wide" onClick={() => location.reload()}>
              <Icon name="home2" size={16} /> Ana menüye dön
            </button>
          </>
        ) : (
          <>
            <button className="back" onClick={() => setTab('main')}>
              <Icon name="left" size={16} /> Geri
            </button>
            {tab === 'multi' ? <MultiPanel game={game} onPlay={() => game.setPaused(false)} /> : <SettingsPanel game={game} compact />}
          </>
        )}
      </div>
    </div>
  )
}

export function FullMap({ game, onClose }: { game: Game; onClose: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const view = useRef({ cx: 0, cz: 0, scale: 0.18 })
  const ptrs = useRef(new Map<number, { x: number; y: number }>())
  const moved = useRef(false)
  const pinch = useRef(0)
  const [steps, setSteps] = useState(game.steps)
  const [list, setList] = useState(true)
  const [filters, setFilters] = useState<Set<string>>(new Set())
  const [q, setQ] = useState('')
  const [sel, setSel] = useState<{ name: string; kind: string; x: number; z: number } | null>(null)
  const results = q.trim().length > 1 ? game.searchPlaces(q).slice(0, 8) : []
  const choose = (p: { name: string; kind: string; x: number; z: number }) => {
    setSel(p)
    game.mapSelected = { x: p.x, z: p.z }
    view.current.cx = p.x
    view.current.cz = p.z
    view.current.scale = Math.max(view.current.scale, 0.5)
    setQ('')
  }
  const toggle = (id: string) => {
    const n = new Set(filters)
    if (n.has(id)) n.delete(id)
    else n.add(id)
    setFilters(n)
    game.mapFilters = n
  }
  useEffect(() => {
    const p = game.playerPos()
    view.current = { cx: p.x, cz: p.z, scale: 0.18 }
    let raf = 0
    const loop = () => {
      raf = requestAnimationFrame(loop)
      const c = ref.current
      if (!c) return
      if (c.width !== c.clientWidth || c.height !== c.clientHeight) {
        c.width = c.clientWidth
        c.height = c.clientHeight
      }
      const ctx = c.getContext('2d')
      if (ctx) game.drawFull(ctx, c.width, c.height, view.current)
    }
    raf = requestAnimationFrame(loop)
    const iv = window.setInterval(() => setSteps([...game.steps]), 500)
    game.mapSelected = null
    game.mapFilters = new Set()
    const k = (e: KeyboardEvent) => {
      if (e.code === 'Escape') return onClose()
      // while a place is being typed the letters belong to the box
      if (e.target instanceof HTMLInputElement) return
      if (e.code === 'KeyM') onClose()
      if (e.code === 'Equal' || e.code === 'NumpadAdd') zoom(1.3)
      if (e.code === 'Minus' || e.code === 'NumpadSubtract') zoom(1 / 1.3)
    }
    window.addEventListener('keydown', k)
    return () => {
      cancelAnimationFrame(raf)
      clearInterval(iv)
      window.removeEventListener('keydown', k)
    }
  }, [game, onClose])
  const zoom = (f: number) => {
    const v = view.current
    v.scale = Math.max(0.04, Math.min(2.2, v.scale * f))
  }
  const toWorld = (cx: number, cy: number) => {
    const c = ref.current!
    const r = c.getBoundingClientRect()
    const v = view.current
    return { x: v.cx + (cx - r.left - r.width / 2) / v.scale, z: v.cz + (cy - r.top - r.height / 2) / v.scale }
  }
  const pd = () => {
    const a = [...ptrs.current.values()]
    return a.length > 1 ? Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y) : 0
  }
  const total = steps.reduce((a, s) => a + s.dist, 0)
  return (
    <div className="screen fullmap">
      <canvas
        ref={ref}
        onWheel={(e) => zoom(e.deltaY < 0 ? 1.18 : 1 / 1.18)}
        onPointerDown={(e) => {
          ptrs.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
          moved.current = ptrs.current.size > 1
          pinch.current = pd()
          ;(e.target as HTMLElement).setPointerCapture(e.pointerId)
        }}
        onPointerMove={(e) => {
          const p = ptrs.current.get(e.pointerId)
          if (!p) return
          const v = view.current
          if (ptrs.current.size === 2) {
            ptrs.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
            const d = pd()
            if (pinch.current > 0 && d > 0) zoom(d / pinch.current)
            pinch.current = d
            moved.current = true
            return
          }
          v.cx -= (e.clientX - p.x) / v.scale
          v.cz -= (e.clientY - p.y) / v.scale
          if (Math.abs(e.clientX - p.x) + Math.abs(e.clientY - p.y) > 2) moved.current = true
          p.x = e.clientX
          p.y = e.clientY
        }}
        onPointerUp={(e) => {
          const was = ptrs.current.size
          ptrs.current.delete(e.pointerId)
          if (was === 1 && !moved.current) {
            const w = toWorld(e.clientX, e.clientY)
            const v = view.current
            let best: { name: string; kind: string; x: number; z: number } | null = null
            let bd = (18 / v.scale) ** 2
            for (const p of game.world.data.pois) {
              if (filters.size && !filters.has(catOf(p.k).id)) continue
              const d = (p.x - w.x) ** 2 + (p.z - w.z) ** 2
              if (d < bd) {
                bd = d
                best = { name: p.n, kind: p.k, x: p.x, z: p.z }
              }
            }
            if (best) choose(best)
            else {
              setSel(null)
              game.mapSelected = null
              game.setWaypoint(w.x, w.z)
            }
          }
        }}
        onPointerCancel={(e) => ptrs.current.delete(e.pointerId)}
      />
      <div className="map-top">
        <input className="map-search" placeholder="Ara: okul, hastane, stadyum, apartman, mahalle…" value={q} onChange={(e) => setQ(e.target.value)} />
        {results.length > 0 && (
          <div className="map-results">
            {results.map((p, i) => (
              <div key={i} onClick={() => choose(p)}>
                <span><Icon name={catOf(p.kind).icon} size={18} /></span>
                <b>{p.name}</b>
                <small>{kindTr(p.kind)} · {p.dist >= 1000 ? (p.dist / 1000).toFixed(1) + ' km' : Math.round(p.dist) + ' m'}</small>
              </div>
            ))}
          </div>
        )}
        <div className="chips">
          {CATS.map((c) => (
            <button key={c.id} className={filters.has(c.id) ? 'on' : ''} style={{ borderColor: c.color }} onClick={() => toggle(c.id)}>
              <Icon name={c.icon} size={14} /> {c.label}
            </button>
          ))}
        </div>
      </div>
      {sel && (
        <div className="poi-card">
          <div className="poi-title">
            <span><Icon name={catOf(sel.kind).icon} size={22} /></span>
            <div>
              <b>{sel.name}</b>
              <small>{kindTr(sel.kind)}</small>
            </div>
          </div>
          <div className="poi-actions">
            <button
              onClick={() => {
                game.navigateTo(sel.x, sel.z)
              }}
            >
              <Icon name="nav" size={16} /> Yol tarifi
            </button>
            <button
              onClick={() => {
                setSel(null)
                game.mapSelected = null
              }}
            >
              Kapat
            </button>
          </div>
        </div>
      )}
      <div className="map-ctl">
        <button onClick={() => zoom(1.4)}>＋</button>
        <button onClick={() => zoom(1 / 1.4)}>－</button>
        <button
          onClick={() => {
            const p = game.playerPos()
            view.current.cx = p.x
            view.current.cz = p.z
          }}
        >
          <Icon name="target" size={20} />
        </button>
        <button onClick={onClose}><Icon name="close" size={18} /></button>
      </div>
      {steps.length > 0 && (
        <div className={'dirs' + (list ? '' : ' closed')}>
          <div className="dirs-head" onClick={() => setList(!list)}>
            <b>Yol tarifi</b>
            <small>
              {(total / 1000).toFixed(1)} km · {steps.length} adım
            </small>
            <span><Icon name={list ? 'down' : 'chev'} size={16} /></span>
          </div>
          {list && (
            <ol>
              {steps.map((s, i) => (
                <li
                  key={i}
                  onClick={() => {
                    view.current.cx = s.x
                    view.current.cz = s.z
                    view.current.scale = Math.max(view.current.scale, 0.45)
                  }}
                >
                  <i>{i + 1}</i>
                  <span><Icon name={s.dir === 'L' ? 'turnL' : s.dir === 'R' ? 'turnR' : 'flag'} size={18} /></span>
                  <div>
                    {s.text}
                    <small>{s.dist >= 1000 ? (s.dist / 1000).toFixed(1) + ' km' : Math.round(s.dist) + ' m'} sonra</small>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </div>
      )}
      <div className="map-help">Sürükle: kaydır · Tekerlek/sıkıştır: yakınlaştır · Tıkla: hedef koy · M: kapat</div>
    </div>
  )
}
