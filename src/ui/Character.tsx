import { useEffect, useRef, useState } from 'react'
import type { PointerEvent as Ptr } from 'react'
import type { Game } from '../game/engine'
import { Icon } from './Icon'
import { SKIN, HAIR, SHIRTS, PANTS, SCARF, type Look } from '../game/humans'
import { FACE, SIDE, measure, type Face, type Marks, type PointName, type SideMarks } from '../game/face'
import { findMarks, readColours } from '../game/facescan'

const SKIN_X = [...SKIN, '#f7dcc4', '#7a4f33', '#5e3b26']
const HAIR_X = [...HAIR, '#c9a86a', '#8a2f1c', '#d9d9d9']
const EYES = ['#5a3218', '#3a2212', '#6d5a2c', '#4c5f4a', '#5f7f93', '#6c7378']
const JACKETS = ['#2a2d33', '#5a4030', '#2f3b2f', '#33415c', '#7a1622', '#8a8375']
const SHOES = ['#1c1b1b', '#f0f0f0', '#6b3d1e', '#233a63', '#a02020']
const HAIR_M: [number, string][] = [[0, 'Kısa'], [1, 'Dalgalı'], [4, 'Yandan'], [5, 'Uzun'], [6, 'Topuz'], [2, 'Dazlak'], [3, 'Şapka'], [7, 'Kasket']]
const HAIR_F: [number, string][] = [[1, 'Uzun'], [0, 'Topuz'], [4, 'Kısa'], [2, 'Dazlak'], [3, 'Şapka']]
const TRIMS = ['Yok', 'Kirli sakal', 'Bıyık', 'Keçi sakalı', 'Tam sakal']
const TABS = [['yuz', 'Yüz'], ['sac', 'Saç · sakal'], ['vucut', 'Vücut'], ['giysi', 'Kıyafet']] as const

function Swatches({ list, value, onPick }: { list: string[]; value: string; onPick: (c: string) => void }) {
  return (
    <div className="swatches">
      {list.map((c) => (
        <button key={c} aria-label={c} className={c.toLowerCase() === value.toLowerCase() ? 'on' : ''} style={{ background: c }} onClick={() => onPick(c)} />
      ))}
      <input type="color" value={value} onChange={(e) => onPick(e.target.value)} title="Özel renk" />
    </div>
  )
}
function Seg<T extends number | boolean>({ list, value, onPick }: { list: [T, string][]; value: T; onPick: (v: T) => void }) {
  return (
    <div className="seg wrap">
      {list.map(([v, n]) => (
        <button key={String(v)} className={v === value ? 'on' : ''} onClick={() => onPick(v)}>
          {n}
        </button>
      ))}
    </div>
  )
}

const W = 640,
  H = 480
const NAMES: Record<PointName, string> = {
  sac: 'Saç çizgisi', kasL: 'Kaş', kasR: 'Kaş', gozL: 'Göz bebeği', gozR: 'Göz bebeği', yanakL: 'Yüz kenarı', yanakR: 'Yüz kenarı', burunL: 'Burun kanadı', burunR: 'Burun kanadı', burun: 'Burun altı',
  agizL: 'Ağız köşesi', agizR: 'Ağız köşesi', ceneL: 'Çene kenarı', ceneR: 'Çene kenarı', cene: 'Çene ucu',
}
const SIDE_NAMES: Record<(typeof SIDE)[number], string> = { alin: 'Alın', burunUcu: 'Burun ucu', dudak: 'Dudak', ceneUcu: 'Çene ucu' }
const LINES: PointName[][] = [['sac', 'yanakL', 'ceneL', 'cene', 'ceneR', 'yanakR', 'sac'], ['burunL', 'burun', 'burunR'], ['agizL', 'agizR'], ['kasL', 'gozL'], ['kasR', 'gozR']]

/** A still picture with marks that can be pulled into place. */
function Marked<T extends string>({ img, marks, names, lines, onMove }: { img: HTMLCanvasElement; marks: Record<T, [number, number]>; names: Record<T, string>; lines: T[][]; onMove: (k: T, p: [number, number]) => void }) {
  const box = useRef<SVGSVGElement>(null)
  const cv = useRef<HTMLCanvasElement>(null)
  const [held, setHeld] = useState<T | null>(null)
  useEffect(() => {
    cv.current?.getContext('2d')?.drawImage(img, 0, 0)
  }, [img])
  const move = (e: Ptr) => {
    if (!held || !box.current) return
    const r = box.current.getBoundingClientRect()
    onMove(held, [Math.max(0, Math.min(W, ((e.clientX - r.left) / r.width) * W)), Math.max(0, Math.min(H, ((e.clientY - r.top) / r.height) * H))])
  }
  return (
    <div className="scan-box marks">
      <canvas ref={cv} width={W} height={H} />
      <svg ref={box} viewBox={`0 0 ${W} ${H}`} onPointerMove={move} onPointerUp={() => setHeld(null)} onPointerCancel={() => setHeld(null)}>
        {lines.map((l) => (
          <polyline key={l.join()} points={l.map((k) => marks[k].join()).join(' ')} />
        ))}
        {(Object.keys(marks) as T[]).map((k) => (
          <g
            key={k}
            className={held === k ? 'on' : ''}
            onPointerDown={(e) => {
              setHeld(k)
              box.current?.setPointerCapture(e.pointerId)
            }}
          >
            <circle className="grab" cx={marks[k][0]} cy={marks[k][1]} r={17} />
            <circle cx={marks[k][0]} cy={marks[k][1]} r={5} />
            <title>{names[k]}</title>
          </g>
        ))}
      </svg>
      {held && <b className="what">{names[held]}</b>}
    </div>
  )
}

/** Reads face shape and colours from the camera or a chosen picture. Everything is worked out on this device; nothing is stored or sent. */
function FaceScan({ onResult, onClose }: { onResult: (p: Partial<Look>) => void; onClose: () => void }) {
  const video = useRef<HTMLVideoElement>(null)
  const [err, setErr] = useState('')
  const [live, setLive] = useState(false)
  const [busy, setBusy] = useState(false)
  const [front, setFront] = useState<{ img: HTMLCanvasElement; marks: Marks; sure: number } | null>(null)
  const [side, setSide] = useState<{ img: HTMLCanvasElement; marks: SideMarks } | null>(null)
  const [step, setStep] = useState<'on' | 'kontrol' | 'yan' | 'yankontrol'>('on')
  const wants = step === 'on' || step === 'yan'
  useEffect(() => {
    if (!wants) return
    let dead = false,
      s: MediaStream | null = null
    setLive(false)
    const ask = navigator.mediaDevices?.getUserMedia({ video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 960 } }, audio: false })
    if (!ask) setErr('Bu tarayıcı kameraya izin vermiyor. Fotoğraf seçebilirsin.')
    ask
      ?.then((q) => {
        if (dead) return q.getTracks().forEach((t) => t.stop())
        s = q
        if (video.current) {
          video.current.srcObject = q
          void video.current.play()
          setLive(true)
          setErr('')
        }
      })
      .catch(() => setErr('Kamera açılamadı. Kamera iznini kontrol et ya da fotoğraf seç.'))
    return () => {
      dead = true
      s?.getTracks().forEach((t) => t.stop())
    }
  }, [wants])
  const sheet = () => {
    const c = document.createElement('canvas')
    c.width = W
    c.height = H
    return [c, c.getContext('2d', { willReadFrequently: true })!] as const
  }
  const take = (c: HTMLCanvasElement) => {
    if (step === 'on') {
      const r = findMarks(c.getContext('2d')!.getImageData(0, 0, W, H))
      setFront({ img: c, marks: r.marks, sure: r.sure })
      setStep('kontrol')
    } else {
      setSide({ img: c, marks: { alin: [W * 0.4, H * 0.3], burunUcu: [W * 0.33, H * 0.52], dudak: [W * 0.38, H * 0.64], ceneUcu: [W * 0.4, H * 0.78] } })
      setStep('yankontrol')
    }
  }
  /** several pictures in a row, averaged: less grain, and a blink does no harm */
  const capture = async () => {
    const v = video.current
    if (!v?.videoWidth || busy) return
    setBusy(true)
    const sum = new Float32Array(W * H * 4)
    const N = 6
    const [c, x] = sheet()
    const k = Math.max(W / v.videoWidth, H / v.videoHeight)
    for (let i = 0; i < N; i++) {
      x.setTransform(-1, 0, 0, 1, W, 0)
      x.drawImage(v, (W - v.videoWidth * k) / 2, (H - v.videoHeight * k) / 2, v.videoWidth * k, v.videoHeight * k)
      const d = x.getImageData(0, 0, W, H).data
      for (let j = 0; j < d.length; j++) sum[j] += d[j]
      await new Promise((r) => setTimeout(r, 70))
    }
    const out = x.createImageData(W, H)
    for (let j = 0; j < sum.length; j++) out.data[j] = sum[j] / N
    x.putImageData(out, 0, 0)
    setBusy(false)
    take(c)
  }
  const file = async (f: File | undefined) => {
    if (!f) return
    try {
      const b = await createImageBitmap(f)
      const [c, x] = sheet()
      // a portrait fills the height; the face is brought into the oval by pulling the marks
      const k = Math.max(W / b.width, H / b.height) * (b.height > b.width ? 0.75 : 1)
      x.fillStyle = '#555'
      x.fillRect(0, 0, W, H)
      x.drawImage(b, (W - b.width * k) / 2, b.height > b.width ? 0 : (H - b.height * k) / 2, b.width * k, b.height * k)
      b.close()
      take(c)
    } catch {
      setErr('Bu dosya açılamadı. JPG ya da PNG seç.')
    }
  }
  const finish = () => {
    if (!front) return
    const img = front.img.getContext('2d')!.getImageData(0, 0, W, H)
    const c = readColours(img, front.marks)
    onResult({ ...c, face: measure(front.marks, side?.marks, c.trim === 4) })
    onClose()
  }
  return (
    <div className="scan">
      {wants && (
        <>
          <div className="scan-box">
            <video ref={video} playsInline muted />
            {step === 'on' ? (
              <svg className="guide" viewBox={`0 0 ${W} ${H}`}>
                <ellipse cx={W / 2} cy={H * 0.52} rx={134} ry={170} />
                <path d={`M210 217H430M320 90V420`} />
              </svg>
            ) : (
              <svg className="guide" viewBox={`0 0 ${W} ${H}`}>
                <path d="M300 90Q245 110 252 170L212 250Q225 268 246 268L240 292 246 312 240 330Q246 372 290 384" />
              </svg>
            )}
          </div>
          <p>{step === 'on' ? 'Karşıya bak: saç çizgin ovalin üstüne, çenen altına, gözlerin yatay çizgiye gelsin. Gözlük ve kasketi çıkar, ışık önden gelsin.' : 'Başını yana çevir: burnun ve çenen yandan görünsün. Burun ve çene çıkıklığı buradan ölçülür.'}</p>
          {err && <p className="err">{err}</p>}
          <div className="row">
            <button className="go" onClick={() => void capture()} disabled={!live || busy}>
              {busy ? 'Okunuyor…' : 'Çek'}
            </button>
            <label className="back pick">
              Fotoğraf seç
              <input type="file" accept="image/*" onChange={(e) => void file(e.target.files?.[0])} />
            </label>
            {step === 'yan' && (
              <button className="back" onClick={finish}>
                Yandan çekmeden bitir
              </button>
            )}
          </div>
        </>
      )}
      {step === 'kontrol' && front && (
        <>
          <Marked img={front.img} marks={front.marks} names={NAMES} lines={LINES} onMove={(k, p) => setFront({ ...front, marks: { ...front.marks, [k]: p } })} />
          <p>{front.sure > 0.35 ? 'Noktalar yüzüne oturdu mu? Kayan varsa parmağınla ya da fareyle yerine çek.' : 'Yüzü net seçemedim. Noktaları yerlerine çek ya da daha aydınlık bir yerde yeniden çek.'}</p>
          <div className="row">
            <button className="go" onClick={() => setStep('yan')}>
              Yandan da oku
            </button>
            <button className="back" onClick={finish}>
              Bu kadar yeter, uygula
            </button>
            <button className="back" onClick={() => setStep('on')}>
              Yeniden çek
            </button>
          </div>
        </>
      )}
      {step === 'yankontrol' && side && (
        <>
          <Marked img={side.img} marks={side.marks} names={SIDE_NAMES} lines={[[...SIDE]]} onMove={(k, p) => setSide({ ...side, marks: { ...side.marks, [k]: p } })} />
          <p>Dört noktayı yerine çek: alın, burun ucu, dudakların birleştiği yer, çene ucu.</p>
          <div className="row">
            <button className="go" onClick={finish}>
              Yüzümü oluştur
            </button>
            <button className="back" onClick={() => setStep('yan')}>
              Yeniden çek
            </button>
          </div>
        </>
      )}
      <p className="priv">
        <Icon name="lock" size={14} /> Görüntü yalnızca bu cihazda işlenir; kaydedilmez, hiçbir yere gönderilmez. Saklanan yalnız yüz ölçüleri ve renklerdir.
      </p>
      <button className="back" onClick={onClose}>
        Vazgeç
      </button>
    </div>
  )
}

export function CharacterPanel({ game, ready }: { game: Game; ready: boolean }) {
  const [, force] = useState(0)
  const [scan, setScan] = useState(false)
  const [tab, setTab] = useState<(typeof TABS)[number][0]>('yuz')
  const drag = useRef<number | null>(null)
  const l = game.look
  const set = (p: Partial<typeof l>) => {
    game.setLook(p)
    force((n) => n + 1)
  }
  useEffect(() => {
    if (ready) game.openStudio(true)
    return () => game.openStudio(false)
  }, [game, ready])
  const near = tab === 'yuz' || tab === 'sac'
  useEffect(() => {
    if (game.studio) game.studio.face = near
  }, [game, near, ready])
  const f: Face = l.face ?? {}
  const chance = () => set({ face: Object.fromEntries(FACE.map(([k]) => [k, Math.round((Math.random() + Math.random() - 1) * 100) / 100])) })
  return (
    <>
      {ready && (
        <div
          className="studio-pad"
          title="Sürükle: döndür · tekerlek: yaklaş"
          onPointerDown={(e) => {
            drag.current = e.clientX
            e.currentTarget.setPointerCapture(e.pointerId)
          }}
          onPointerMove={(e) => {
            if (drag.current === null || !game.studio) return
            game.studio.turn += (e.clientX - drag.current) * 0.011
            drag.current = e.clientX
          }}
          onPointerUp={() => (drag.current = null)}
          onPointerCancel={() => (drag.current = null)}
          onWheel={(e) => {
            if (game.studio) game.studio.face = e.deltaY < 0
          }}
        />
      )}
      <div className="char-panel">
        {scan ? (
          <FaceScan onResult={(p) => set({ ...p, gakgos: false })} onClose={() => setScan(false)} />
        ) : (
          <>
            <button className="go" onClick={() => setScan(true)}>
              <Icon name="camera" size={18} /> Yüzümü kameradan oku
            </button>
            {!ready && <p className="priv">Şehir kurulunca karakterin burada üç boyutlu görünecek.</p>}
            <div className="seg">
              {TABS.map(([k, n]) => (
                <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>
                  {n}
                </button>
              ))}
            </div>
            <div className="char-opts">
              {tab === 'yuz' && (
                <>
                  <h4>Ten · göz</h4>
                  <Swatches list={SKIN_X} value={l.skin} onPick={(c) => set({ skin: c })} />
                  <Swatches list={EYES} value={l.eye ?? EYES[0]} onPick={(c) => set({ eye: c })} />
                  <h4>Yüz şekli</h4>
                  {FACE.map(([k, n]) => (
                    <label key={k}>
                      <span>{n}</span>
                      <input type="range" min={-1} max={1} step={0.02} value={f[k] ?? 0} onChange={(e) => set({ face: { ...f, [k]: Number(e.target.value) } })} />
                    </label>
                  ))}
                  <div className="row">
                    <button className="back" onClick={chance}>
                      Rastgele
                    </button>
                    <button className="back" onClick={() => set({ face: undefined })}>
                      Sıfırla
                    </button>
                  </div>
                  <h4>Gözlük</h4>
                  <Seg list={[[0, 'Yok'], [1, 'Şeffaf'], [2, 'Güneş']]} value={l.glasses ?? 0} onPick={(v) => set({ glasses: v })} />
                </>
              )}
              {tab === 'sac' && (
                <>
                  <h4>Saç</h4>
                  <Seg list={l.female ? HAIR_F : HAIR_M} value={l.scarf !== undefined && l.scarf >= 0 ? -1 : l.style} onPick={(v) => set({ style: v, scarf: undefined, gakgos: false })} />
                  <Swatches list={HAIR_X} value={l.hair} onPick={(c) => set({ hair: c })} />
                  {l.female ? (
                    <>
                      <h4>Başörtüsü</h4>
                      <div className="swatches">
                        {SCARF.map((c, i) => (
                          <button key={c} aria-label={c} className={l.scarf === i ? 'on' : ''} style={{ background: c }} onClick={() => set({ scarf: l.scarf === i ? undefined : i })} />
                        ))}
                      </div>
                    </>
                  ) : (
                    <>
                      <h4>Sakal</h4>
                      <Seg list={TRIMS.map((n, i) => [i, n] as [number, string])} value={l.trim ?? (l.beard ? 4 : 0)} onPick={(v) => set({ trim: v, beard: v === 4 })} />
                    </>
                  )}
                </>
              )}
              {tab === 'vucut' && (
                <>
                  <h4>Cinsiyet</h4>
                  <Seg list={[[false, 'Erkek'], [true, 'Kadın']]} value={l.female} onPick={(v) => set(v ? { female: true, gakgos: false, beard: false, trim: undefined, style: 1 } : { female: false, scarf: undefined, style: 0 })} />
                  <h4>Ölçüler</h4>
                  <label>
                    <span>Boy · {Math.round(l.height * 172)} cm</span>
                    <input type="range" min={0.9} max={1.12} step={0.01} value={l.height} onChange={(e) => set({ height: Number(e.target.value) })} />
                  </label>
                  <label>
                    <span>Yapı · {(l.build ?? 1) < 0.95 ? 'zayıf' : (l.build ?? 1) > 1.07 ? 'iri' : 'orta'}</span>
                    <input type="range" min={0.88} max={1.18} step={0.01} value={l.build ?? 1} onChange={(e) => set({ build: Number(e.target.value) })} />
                  </label>
                </>
              )}
              {tab === 'giysi' && (
                <>
                  <label className="check">
                    <input
                      type="checkbox"
                      checked={!!l.gakgos}
                      onChange={(e) => set(e.target.checked ? { gakgos: true, female: false, scarf: undefined, trim: 4, beard: true, shirt: '#e9e6de', pants: '#23252a', shoe: '#1c1b1b' } : { gakgos: false })}
                    />
                    <span>Gakgoş: sekiz köşe kasket, yelek, kuşak</span>
                  </label>
                  <h4>Üst</h4>
                  <Seg list={[[true, 'Uzun kol'], [false, 'Kısa kol']]} value={l.sleeves ?? true} onPick={(v) => set({ sleeves: v })} />
                  <Swatches list={SHIRTS} value={l.shirt} onPick={(c) => set({ shirt: c })} />
                  <h4>Ceket</h4>
                  <div className="swatches">
                    <button className={'none' + (l.jacket ? '' : ' on')} onClick={() => set({ jacket: undefined })} aria-label="Ceketsiz" />
                    {JACKETS.map((c) => (
                      <button key={c} aria-label={c} className={l.jacket === c ? 'on' : ''} style={{ background: c }} onClick={() => set({ jacket: c })} />
                    ))}
                  </div>
                  <h4>Pantolon</h4>
                  <Swatches list={PANTS} value={l.pants} onPick={(c) => set({ pants: c })} />
                  <h4>Ayakkabı</h4>
                  <Swatches list={SHOES} value={l.shoe} onPick={(c) => set({ shoe: c })} />
                </>
              )}
            </div>
          </>
        )}
      </div>
    </>
  )
}
