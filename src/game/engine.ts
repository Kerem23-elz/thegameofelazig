import { LightPool } from '../graphics/lightPool'
import type { CinePass } from '../graphics/cinePass'
import { updateLake } from './lake'
import * as THREE from 'three'
import type { KerbCar } from './kerbcars'
import { loadWorldData, type PlaceData, type PoiData } from './data'
import { World } from './world'
import { animateFlags } from './landmarks'
import { SkySystem } from './sky'
import { Particles } from './effects'
import { PostFX } from '../graphics/postProcessing'
import { ReflectionProbe } from '../graphics/reflectionProbe'
import { smoothLeaves } from './props'
import { Graphics, isTouch, pixelRatioFor, screenRatio } from '../graphics'
import { WorldVisualOverhaul } from './overhaul'
import { WorldStreamer } from './streaming'
import { GameAudio, STATIONS } from './audio'
import { PLAYER_CARS, SPECS } from './carmodel'
import { CHAPTERS, GOALS, newStats, type GoalCtx, type Stats } from './story'
import { UPGRADES, cycle, modSpec, newMods, priceOf, stateOf, type CarMods } from './mods'
import { Vehicle, collideVehicles, type PhysicsCtx } from './vehicle'
import { TrafficManager } from './traffic'
import { Pedestrians } from './pedestrians'
import { Boarding } from './boarding'
import { CarDoor } from './cardoor'
import { gesture, hump, LASTS, newRig, type Gesture } from './rig'
import { Service } from './service'
import { BusLine } from './busline'
import { DRINKS, propOf, type PropName } from './handprops'
import { addPassenger, DEFAULT_LOOK, populateCar, type Look } from './humans'
import { EXTRA_LANDMARKS } from './signature'
import { JOBS } from './careerdata'
import { CATALOG, GREET, type Item } from './shopdata'
import type { Shop } from './shops'
import { HOME, grandparentsAtHome } from './home'
import { Company, type Here } from './company'
import { Sagas } from './saga'
import { FOLK, isPal, type Plan, type Who } from './pals'
import { Career, newCareer, type CareerState } from './career'
import { OWN, WorkWorld } from './workworld'
import { Brain, type Line, type Mind, type Scene } from './brain'
import { lookUp } from './learn'
import { Lamp } from '../graphics/lightPool'
import { setFace } from './face'
import { AIRS, type Air } from './turku'
import { Block, HOME_FLOOR, KIN_FLOOR } from './block'
import { clock, HALL, HALL_SOLID, Mosque, NAMAZ, pray, PRAYER, prayer, TIMES } from './mosque'
import { asleep, KIN_SOLID, KINROOM, KinHome } from './kinhome'
import { Bubbles } from './bubbles'
import { brandFor } from './signage'
import { buildShopRoom, INTERIOR_KINDS, SHOP_IN, type ShopInterior } from './interiors'
import { Combat, WEAPONS, WEAPON_ORDER, type WeaponId } from './combat'
import type { AICar } from './traffic'
import { MALL_IN } from './mallinterior'
import { shared } from './shared'
import { Splashes } from './splash'
import { Multi } from './multi'
import { skipHiddenMatrices } from '../graphics/matrices'
import { FLAT, buildFlat, type FlatInfo, type HouseDoor, type Loot } from './burglary'
import { MapRenderer, type MapMarkers } from './map'
import { clamp, damp, lerp, rest } from './util'
import type { Ped } from './pedestrians'
import { KIT_SLEEVE } from './kit'
import { WALK_UP, asphaltLift } from './roads'
import { MatchDay, STADIUM, floodlit, type MatchView } from './match'

export interface ShopView {
  name: string
  role: string
  npc: string
  greet: string
  kind: string
  items: { id: string; n: string; d: string; p: number; bank: boolean }[]
  /** work to be had here */
  work?: { id: string; n: string; d: string }[]
  money: number
  bank: number
}

export interface Hud {
  mode: 'loading' | 'menu' | 'play' | 'pause'
  speedKmh: number
  gear: string
  rpm01: number
  fuel01: number
  hp01: number
  hour: number
  rain: number
  road: string
  district: string
  money: number
  stars: number
  evade: number
  mission: { name: string; dist: number; time: number; reward: number } | null
  /** the story going on, and the bar of the dance */
  saga: { title: string; text: string } | null
  beat: { at: number; hits: number; need: number; left: number; say: string } | null
  waypointDist: number
  prompt: string
  radio: string
  fps: number
  notice: { id: number; text: string; kind: string } | null
  overlay: '' | 'busted' | 'wasted' | 'dead'
  hero: { hp: number; armor: number; weapon: string; id: string; clip: number; ammo: number; melee: boolean; reloading: boolean; aim: boolean; hit: boolean; lock: boolean } | null
  carName: string
  heading: number
  lights: boolean
  /** fronts modelled after street photos are on screen: Mapillary must be credited */
  photoCredit: boolean
  altitude: number
  turn: { text: string; dist: number; dir: 'L' | 'R' | 'S' | 'E' } | null
  /** false while the world is still being built behind the menu */
  ready: boolean
  /** the materials are being made anew after a change of quality */
  warming: boolean
  /** the player has already pressed start and waits for the world */
  starting: boolean
  loadP: number
  loadMsg: string
  foot: boolean
  shop: ShopView | null
  boost: number
  /** scoreboard, while the player is near the stadium */
  match: MatchView | null
  sleeping: boolean
  /** the picture is gone for a moment (graphics context lost) */
  lost?: boolean
  /** talking to somebody */
  chat: { name: string; role: string; log: { me: boolean; text: string; who?: string; src?: { title: string; url: string } }[]; quick: string[]; typing: boolean } | null
  /** at the bells of Kaya Apartmanı */
  bell: boolean
  /** standing in the lift: the floor it shows, the lit buttons and the way it goes */
  lift: { at: number; lit: number[]; dir: number } | null
  /** burglary in progress */
  job: { noise: number; time: number; got: number; value: number } | null
  picking: boolean
  /** tab of the work and trade screen, empty when it is closed */
  work: string
  /** a shift, a lesson or a customer is being dealt with */
  task: boolean
}

export interface Settings {
  quality: 'low' | 'medium' | 'high' | 'ultra'
  traffic: number
  volume: number
  fov: number
  units: 'kmh' | 'mph'
  showFps: boolean
  showHints: boolean
  /** may the people one talks to look things up in Wikipedia? */
  lookUp: boolean
  motionFx: boolean
  /** soft background in normal play as well, not only in the cinematic cameras */
  dof: boolean
  grain: boolean
  radioStart: number
  touchSize: number
  steerMode: 'stick' | 'wheel' | 'tilt' | 'buttons'
  sens: number
  tiltInvert: boolean
  /** looking around with a finger: speed, direction, and whether the camera goes back behind by itself */
  camSens: number
  camInvert: boolean
  camAuto: boolean
  autoPerf: boolean
}

export interface Job {
  fare?: PoiData
  poi: PoiData
  label: string
  dist: number
  reward: number
  limit: number
}
export interface Step {
  text: string
  dist: number
  x: number
  z: number
  dir: 'L' | 'R' | 'S' | 'E'
}

const SAVE = 'elazig-game-v1'

/** furniture footprints in the burgled flat: x, z, width, depth */
const FLAT_SOLID = [
  [-2.4, 2.0, 2.5, 0.9],
  [-2.4, 0.1, 1.1, 0.6],
  [-2.4, -3.7, 2.4, 0.5],
  [-4.9, -3.7, 0.9, 0.5],
  [-4.6, 0.9, 1.3, 1.7],
  [4.4, -2.8, 1.8, 2.2],
  [3.1, -3.7, 0.5, 0.45],
  [5.3, 1.6, 0.6, 1.7],
  [2.4, 3.7, 1.2, 0.5],
]

export class Game {
  hud: Hud = {
    mode: 'menu',
    ready: false,
    warming: false,
    starting: false,
    speedKmh: 0,
    gear: 'N',
    rpm01: 0,
    fuel01: 1,
    hp01: 1,
    hour: 17.6,
    rain: 0,
    road: '',
    district: 'Elazığ',
    money: 1500,
    stars: 0,
    evade: 0,
    mission: null,
    saga: null,
    beat: null,
    waypointDist: 0,
    prompt: '',
    radio: STATIONS[0],
    fps: 60,
    notice: null,
    overlay: '',
    hero: null,
    carName: SPECS.sahin.name,
    heading: 0,
    lights: false,
    photoCredit: false,
    altitude: 0,
    turn: null,
    loadP: 0,
    loadMsg: 'Başlıyor',
    foot: false,
    shop: null,
    boost: 0,
    match: null,
    sleeping: false,
    chat: null,
    bell: false, lift: null, job: null, picking: false, work: '', task: false,
  }
  settings: Settings = { quality: 'medium', traffic: 45, volume: 0.7, fov: 62, units: 'kmh', showFps: false, showHints: true, lookUp: true, motionFx: true, dof: false, grain: true, radioStart: 0, touchSize: 1, steerMode: 'stick', sens: 1, tiltInvert: false, camSens: 1, camInvert: false, camAuto: true, autoPerf: true }
  private listeners = new Set<() => void>()
  renderer: THREE.WebGLRenderer
  scene = skipHiddenMatrices(new THREE.Scene())
  camera = new THREE.PerspectiveCamera(62, 1, 0.6, 70000)
  world!: World
  sky!: SkySystem
  post!: PostFX
  overhaul?: WorldVisualOverhaul
  graphics?: Graphics
  probe?: ReflectionProbe
  streamer?: WorldStreamer
  audio = new GameAudio()
  player!: Vehicle
  traffic!: TrafficManager
  peds!: Pedestrians
  map!: MapRenderer
  smoke = new Particles(2600, false)
  private splashes!: Splashes
  fire = new Particles(1400, true)
  ctx!: PhysicsCtx
  private keys = new Set<string>()
  private clock = new THREE.Clock()
  private acc = 0
  private steerIn = 0
  private camMode = 0
  private camPos = new THREE.Vector3()
  private camDir = new THREE.Vector3(0, 0, 1)
  private orbit = 0
  private orbitPitch = 0
  private orbitIdle = 0
  /** how far the camera stands off, 1 as built; two fingers change it */
  private camZoom = 1
  /** the camera is on its way back behind the hero or the car */
  private camHome = false
  private homeAt = 0
  /** fingers on the picture itself, not on a button */
  private fingers = new Map<number, { x: number; y: number }>()
  private byTouch = false
  private tap = { t: 0, x: 0, y: 0, moved: 0 }
  private lookBack = false
  private shake = 0
  private fovBoost = 0
  private fpsAcc = 0
  private fpsN = 0
  private hudTimer = 0
  private noticeId = 0
  private noticeT = 0
  private raf = 0
  carId = 'sahin'
  multi!: Multi
  private menuAngle = 0
  private lightsOn = false
  private station = 0
  private lamps!: LightPool
  private sirenT = 0
  private horn = false
  // gameplay
  money = 1500
  heat = 0
  private heatCool = 0
  private evade = 0
  private bustT = 0
  private overlayT = 0
  private respawnT = 0
  mission: { name: string; x: number; z: number; node: number; time: number; limit: number; reward: number } | null = null
  waypoint: { x: number; z: number } | null = null
  gps: number[] = []
  private gpsT = 0
  private marker!: THREE.Group
  private gpsMesh!: THREE.Mesh
  private places: PlaceData[] = []
  private roadName = ''
  private nameT = 0
  private lastSafe = { x: 0, z: 0, psi: 0 }
  private spawn = { x: 0, z: 0, psi: 0 }
  private impactCool = 0
  private tmp = new THREE.Vector3()
  private disposed = false
  private servicePrompt = false
  touch = { steer: 0, thr: 0, brk: 0, hb: 0, mx: 0, my: 0 }
  onFoot = false
  combat!: Combat
  /** cars the player left behind, newest last */
  parked: Vehicle[] = []
  private locked = false
  private noLock = false
  bank = 0
  owned: string[] = ['sahin', 'egea', 'mustang', 'hilux', 'marti', 'ioniq6']
  fare: { phase: 'pick' | 'drop'; drop: PoiData; who: string } | null = null
  taxiTrips = 0
  stats: Stats = newStats()
  allMods: Record<string, CarMods> = {}
  garageTab: 'cars' | 'mods' = 'cars'
  curMods(): CarMods {
    return (this.allMods[this.carId] ??= newMods())
  }
  private get armorK() {
    return 1 - 0.25 * this.curMods().armor
  }
  private get suspK() {
    return 1 - 0.35 * this.curMods().susp
  }
  look: Look = { ...DEFAULT_LOOK }
  setLook(p: Partial<Look>) {
    this.look = { ...this.look, ...p }
    this.applyLook()
    this.save()
    this.emit()
  }
  /** the wardrobe of the menu: the real figure of the player stands beside the car and can be turned */
  studio: { turn: number; zoom: number; face: boolean; lamp: Lamp; eye: THREE.Vector3; aim: THREE.Vector3 } | null = null
  openStudio(on: boolean) {
    const h = this.peds?.hero
    if (!h || this.hud.mode !== 'menu') return
    if (!on) {
      if (!this.studio) return
      this.studio.lamp.removeFromParent()
      this.studio = null
      this.peds.removeHero()
      this.peds.portrait(0)
      return
    }
    if (this.studio) return
    const v = this.player
    const a = this.menuOrbit(v.x, v.z, v.spec.length * 1.6 + 4, 0)[0]
    const r = v.spec.length / 2 + 1.1
    this.peds.spawnHero(v.x + Math.sin(a) * r, v.z + Math.cos(a) * r, a)
    h.y = this.ctx.hf.at(h.x, h.z) + 0.04
    h.rig = undefined
    const lamp = new Lamp('#fff2e0', 5, 7, 1.6)
    this.scene.add(lamp)
    this.studio = { turn: 0, zoom: 0, face: false, lamp, eye: new THREE.Vector3(), aim: new THREE.Vector3() }
    this.studioAt = a
  }
  private studioAt = 0
  private studioCamera(dt: number) {
    const s = this.studio!,
      h = this.peds.hero,
      cam = this.camera
    s.zoom = damp(s.zoom, s.face ? 1 : 0, 5, dt)
    h.yaw = h.lastYaw = this.studioAt + s.turn
    h.move = 0
    const k = s.zoom,
      far = 3.9 - 2.95 * k,
      y = h.y + (0.98 + 0.62 * k) * h.scale
    s.eye.set(h.x + Math.sin(this.studioAt) * far, y + 0.12 - 0.08 * k, h.z + Math.cos(this.studioAt) * far)
    cam.position.copy(s.eye)
    cam.up.set(0, 1, 0)
    cam.lookAt(h.x, y, h.z)
    cam.fov = 34 - 6 * k
    const near = 0.15
    if (cam.near !== near) cam.near = near
    const vw = window.innerWidth,
      vh = window.innerHeight
    if (vw > 900) cam.setViewOffset(vw, vh, -vw * 0.27, 0, vw, vh)
    else cam.setViewOffset(vw, vh, vw > vh ? -vw * 0.25 : 0, vw > vh ? 0 : vh * 0.27, vw, vh)
    cam.updateProjectionMatrix()
    s.lamp.position.set(s.eye.x + Math.cos(this.studioAt) * 1.1, y + 0.9, s.eye.z - Math.sin(this.studioAt) * 1.1)
    s.lamp.intensity = 2 + 5 * this.sky.night
    this.peds.eye.copy(cam.position)
    this.peds.portrait(dt)
  }
  applyLook() {
    const l = this.look
    setFace(l.face)
    const h = this.peds?.hero
    if (h) {
      Object.assign(h, { skinHex: l.skin, hairHex: l.hair, hairStyle: l.style, beard: l.beard, trim: l.trim ?? (l.beard ? 4 : undefined), eyeHex: l.eye, glasses: l.glasses, girth: l.build ?? 1, jacket: l.gakgos ? undefined : l.jacket, kit: l.gakgos ? undefined : l.kit, sleeves: (l.sleeves ?? true) && (l.kit === undefined || !!l.gakgos), shirtHex: l.shirt, pantsHex: l.pants, shoeHex: l.shoe, female: l.female, scale: l.height * (l.female ? 0.95 : 1), gakgos: l.gakgos, scarf: l.scarf ?? -1 })
    }
    if (this.player) {
      const out = this.onFoot
      queueMicrotask(() => {
        const d = this.player.occupants?.getObjectByName('driver')
        if (d && out) d.visible = false
      })
      this.player.group.remove(...this.player.group.children.filter((c) => c.name === 'occupants'))
      this.player.occupants = populateCar(this.player.group, this.player.spec, Math.random, 0, true, l)
    }
  }
  // ---------- work, trade and property ----------
  private careerState: CareerState = newCareer()
  career = new Career(this.careerState, {
    money: () => this.money,
    bank: () => this.bank,
    add: (v) => (this.money = Math.max(0, this.money + v)),
    addBank: (v) => (this.bank = Math.max(0, this.bank + v)),
    notify: (x, k) => this.notify(x, k),
    hour: () => this.sky?.hour ?? 12,
    setHour: (h) => this.sky.setHour(h),
    cold: () => this.sky.snowTarget > 0.2,
    rain: () => this.sky.rain > 0.2 && this.sky.snowTarget < 0.2,
    changed: () => {
      this.trade?.sync(this.career.s)
      this.pinList.length = 0
      this.hud.task = !!this.career.session
      if (this.hud.task) this.keys.clear()
      this.hud.money = Math.round(this.money)
      this.save()
      this.emit()
    },
  })
  trade?: WorkWorld
  openWork(tab = 'meslek') {
    if (this.hud.overlay || this.hud.sleeping || !this.trade) return
    this.trade.refresh(Math.floor(this.career.s.clock / 24), this.career.s)
    this.keys.clear()
    this.hud.work = tab
    this.emit()
  }
  closeWork() {
    this.hud.work = ''
    this.emit()
  }
  me() {
    return this.onFoot ? { x: this.peds.hero.x, z: this.peds.hero.z } : { x: this.player.x, z: this.player.z }
  }
  /** right beside one's own car, close enough to open its door */
  private atCar() {
    return this.nearCar() && this.hullDist(this.player) < 0.8
  }
  /** one's place of work: the shift, or what has to happen before it */
  private jobSpot(): { text: string; go: () => void } | null {
    const c = this.career,
      j = c.s.job
    if (!j) return null
    const d = this.distTo(j.site.x, j.site.z)
    if (d > j.site.r || (this.atCar() && d > 2.6) || (j.site.r >= 20 && this.nearBusStop())) return null
    if (!c.noShift()) return { text: `[E] Vardiyaya başla · ${c.jobDef()!.ranks[j.rank]}`, go: () => c.shift() }
    // places with a till offer this inside
    if (this.nearShop()) return null
    return { text: '[E] Sabah mesaisini bekle', go: () => this.awaitShift() }
  }
  /** what E does here because of work, trade or property */
  private workSpot(): { text: string; go: () => void } | null {
    if (!this.onFoot || this.inShop || this.inHome || this.inStand || this.shopOpen) return null
    const c = this.career,
      s = c.s,
      T = this.trade
    if (!T) return null
    const q = s.stall?.spot
    if (q && this.distTo(q.x, q.z) < 2.6) return c.waiting ? { text: `[E] Müşteriye bak · ${c.waiting} kişi bekliyor`, go: () => c.serve() } : { text: '[E] Tezgâhını yönet', go: () => this.openWork('tezgah') }
    const at = (p: { x: number; z: number; nx: number; nz: number; r?: number }) => (p.r ? this.distTo(p.x, p.z) < p.r : this.distTo(p.x + p.nx * 0.9, p.z + p.nz * 0.9) < 1.8)
    const hm = s.homes.find(at)
    if (hm) return hm.let ? { text: 'Kiracın evde · yönetmek için [U]', go: () => this.openWork('emlak') } : { text: `[E] Evine gir · ${hm.n}`, go: () => this.enterHome(hm.n) }
    const work = this.jobSpot()
    if (work && s.job!.site.r < 20) return work
    const sale = T.homes.find(at)
    if (sale) return { text: `[E] Satılık: ${sale.n} · ₺${sale.price.toLocaleString('tr-TR')}`, go: () => this.openWork('emlak') }
    const rent = T.shops.find(at)
    if (rent) return { text: `[E] Kiralık dükkân · ${rent.m2} m² · ayda ₺${rent.rent.toLocaleString('tr-TR')}`, go: () => this.openWork('isletme') }
    const quiet = () => !this.nearShop() && !this.atCar() && !this.nearBusStop()
    if (work && s.job!.site.r >= 20) return work
    const p = c.program()
    if (p) {
      if (performance.now() - this.siteT > 1500) {
        this.siteT = performance.now()
        this.schoolSite = T.sites(p.at, this.peds.hero.x, this.peds.hero.z)[0] ?? null
      }
      const a = this.schoolSite
      if (a && this.distTo(a.x, a.z) < a.r && quiet()) return c.noLesson() ? { text: '[E] Sabah dersini bekle', go: () => this.awaitLesson() } : { text: `[E] Derse gir · ${p.n}`, go: () => c.lesson() }
    }
    return null
  }
  private siteT = 0
  private schoolSite: { x: number; z: number; r: number; n: string } | null = null
  /** puts the stall up one step in front of the player */
  placeStall() {
    const q = this.career.s.stall
    if (!q || !this.trade) return
    if (!this.onFoot || this.inShop || this.inHome) return this.notify('Tezgâh kurmak için sokakta, yürürken ol', 'bad')
    const h = this.peds.hero
    const x = h.x + Math.sin(h.yaw) * 1.5,
      z = h.z + Math.cos(h.yaw) * 1.5
    const why = this.trade.deny(x, z, h.yaw)
    if (why) return this.notify(why, 'bad')
    // the counter faces away from the seller
    q.spot = { x, z, yaw: h.yaw, f: this.trade.busy(x, z) }
    this.notify(`Tezgâhı kurdun · yer puanı %${Math.round(q.spot.f * 100)}`, 'good')
    this.career['d'].changed()
    this.closeWork()
  }
  packStall() {
    const q = this.career.s.stall
    if (!q) return
    q.spot = null
    this.career['d'].changed()
  }
  /** a load to be fetched and brought: for a neighbour, or for one's own shop */
  private errand: { to: PoiData; who: string; pay: number; biz?: string; got: boolean } | null = null
  errands: { from: PoiData; to: PoiData; who: string; what: string; pay: number; dist: number }[] = []
  refreshErrands() {
    const me = this.me()
    const S = this.world.shops.filter((s) => s.id < 900000 && ['market', 'pharmacy', 'bakery', 'cafe', 'restaurant', 'clothes'].includes(s.kind))
      .sort((a, b) => Math.hypot(a.x - me.x, a.z - me.z) - Math.hypot(b.x - me.x, b.z - me.z))
      .slice(0, 60)
    const what: Record<string, string> = { market: 'iki koli içecek', pharmacy: 'ilaç kolisi', bakery: 'çuvalla un', cafe: 'kahve ve bardak', restaurant: 'et ve sebze', clothes: 'askılı gömlekler' }
    this.errands = []
    for (let i = 0; i < 200 && this.errands.length < 4 && S.length > 1; i++) {
      const to = S[Math.floor(Math.random() * S.length)],
        from = S[Math.floor(Math.random() * S.length)]
      const d = Math.hypot(to.x - from.x, to.z - from.z)
      if (to === from || to.n === from.n || d < 300 || d > 3000 || this.errands.some((e) => e.who === to.n)) continue
      this.errands.push({ from: { n: from.n, k: from.kind, x: from.x, z: from.z }, to: { n: to.n, k: to.kind, x: to.x, z: to.z }, who: to.n, what: what[to.kind], dist: d, pay: Math.round((260 + d * 0.28) / 10) * 10 })
    }
    this.emit()
  }
  takeErrand(e: Game['errands'][number]) {
    this.cancelMission()
    this.startMissionTo(e.from, 'Yükü al')
    if (this.mission) {
      this.errand = { to: e.to, who: e.who, pay: e.pay, got: false }
      this.mission.reward = e.pay
    }
    this.errands = this.errands.filter((q) => q !== e)
  }
  /** goods for the own shop, straight from the wholesaler */
  fetchGoods(key: string) {
    const b = this.career.s.biz.find((q) => q.key === key)
    if (!b) return
    const d = (s: Shop) => Math.hypot(s.x - b.spot.x, s.z - b.spot.z)
    const from = this.world.shops.filter((s) => s.id < 900000 && s.kind === 'market' && d(s) > 350).sort((a, c) => d(a) - d(c))[0]
    if (!from) return
    this.cancelMission()
    this.startMissionTo({ n: `Toptancı · ${from.n}`, k: 'supermarket', x: from.x, z: from.z }, 'Malı al')
    if (this.mission) this.errand = { to: { n: b.name, k: 'shop', x: b.spot.x, z: b.spot.z }, who: b.name, pay: 0, biz: key, got: false }
    if (this.errand && this.mission) this.mission.reward = 0
    this.closeWork()
  }
  private errandStep() {
    const e = this.errand!
    if (!e.got) {
      e.got = true
      this.startMissionTo(e.to, 'Teslim et')
      if (this.mission) this.mission.reward = e.pay
      this.audio.chime()
      return
    }
    const late = this.mission!.time < 0
    this.mission = null
    this.errand = null
    this.gpsT = 0
    if (e.biz) {
      const b = this.career.s.biz.find((q) => q.key === e.biz)
      const cost = b ? this.career.order(b, false, true) : 0
      this.notify(cost ? `Mal raflarda · −₺${cost.toLocaleString('tr-TR')} (%10 ucuza)` : 'Raf zaten dolu', 'good')
    } else {
      const pay = late ? Math.round(e.pay * 0.6) : e.pay
      this.career.earn(`${e.who} işi`, pay)
      this.career.s.errands++
      this.stats.missions++
      const k = this.career.s.errands
      this.notify(`${e.who}: eline sağlık! +₺${pay}${k % 3 === 0 && k <= 30 ? ' · toptancı indirimin arttı' : ''}`, 'good')
      this.career['d'].changed()
    }
    this.audio.chime()
  }
  private livelihood(dt: number) {
    const T = this.trade,
      c = this.career
    if (!T) return
    const me = this.me()
    const q = c.s.stall?.spot
    c.attend = !!q && this.onFoot && !this.inShop && !this.inHome && Math.hypot(q.x - me.x, q.z - me.z) < 7
    c.tick(dt / 45, dt)
    const n = q ? c.waiting : 0
    if (n !== T.queued) T.crowd(n, c.s)
    T.update(this.camera.position.x, this.camera.position.z)
    T.refresh(Math.floor(c.s.clock / 24), c.s)
  }

  chapter = 0
  storyInfo() {
    const c = CHAPTERS[this.chapter]
    if (!c) return null
    return { n: this.chapter + 1, of: CHAPTERS.length, title: c.title, intro: c.intro, goal: c.goal, need: c.need, have: Math.min(c.need, c.value(this.stats, this.taxiRating)), reward: c.reward }
  }
  goalsDone: string[] = []
  goalCtx(): GoalCtx {
    let tuned = 0
    for (const m of Object.values(this.allMods)) tuned = Math.max(tuned, m.engine + m.turbo + m.brakes + m.tires + m.weight + m.tank + m.susp + m.armor + m.regen)
    return { stats: this.stats, money: this.money, owned: this.owned.length, tuned, rating: this.taxiRating, trips: this.taxiTrips, shifts: this.career.s.shifts, dips: this.career.s.dips.length, homes: this.career.s.homes.length, biz: this.career.s.biz.length }
  }
  goalList() {
    const c = this.goalCtx()
    return GOALS.map((g) => ({ id: g.id, name: g.name, need: g.need, have: Math.min(g.need, g.value(c)), reward: g.reward, done: this.goalsDone.includes(g.id) }))
  }
  private storyT = 0
  private storyTick(dt: number) {
    this.storyT += dt
    if (this.storyT < 1) return
    this.storyT = 0
    const gc = this.goalCtx()
    for (const g of GOALS) {
      if (!this.goalsDone.includes(g.id) && g.value(gc) >= g.need) {
        this.goalsDone.push(g.id)
        this.money += g.reward
        this.notify(`Hedef tamam: ${g.name} · +₺${g.reward.toLocaleString('tr-TR')}`, 'good')
        this.audio.chime()
        this.save()
      }
    }
    const c = CHAPTERS[this.chapter]
    if (!c || c.value(this.stats, this.taxiRating) < c.need) return
    this.money += c.reward
    this.chapter++
    this.notify(`Bölüm tamam: ${c.title} · +₺${c.reward}`, 'good')
    this.audio.chime()
    setTimeout(() => this.notify(c.outro, 'mission'), 2200)
    const nx = CHAPTERS[this.chapter]
    if (nx) setTimeout(() => this.notify(`Yeni bölüm: ${nx.title} · ${nx.goal}`, 'mission'), 6500)
    this.save()
  }
  private farePax: THREE.Object3D | null = null
  private dropPax() {
    if (this.farePax) this.farePax.parent?.remove(this.farePax)
    this.farePax = null
  }
  taxiRating = 5
  inHome = false
  /** in the grandparents' flat (inHome is set as well) */
  atKin = false
  kin: KinHome | null = null
  /** the inside of Kaya Apartmanı, walked into from the street */
  block: Block | null = null
  /** in a prayer hall (inHome is set as well) */
  inMosque = false
  private hall: Mosque | null = null
  /** seconds into the player's own prayer, −1 otherwise */
  private namaz = -1
  private namazRig = newRig()
  /** family and friends */
  company!: Company
  saga: Sagas | null = null
  private makeSaga() {
    const w = this.world
    return new Sagas({
      scene: this.scene,
      hf: w.hf,
      peds: this.peds,
      match: this.match,
      company: () => this.company,
      me: () => this.me(),
      outside: () => this.onFoot && !this.inShop && !this.inHome && !this.inStand && !this.job && this.hud.mode === 'play',
      inStand: () => this.inStand,
      hour: () => this.sky.hour,
      setHour: (h) => this.sky.setHour(h),
      find: (q) => this.searchPlaces(q)[0],
      open: (x, z, r) => {
        // the nearest spot without houses and roads, going round in a spiral
        for (let i = 0; i < 900; i++) {
          const a = i * 2.4,
            d = Math.sqrt(i) * 4,
            px = x + Math.cos(a) * d,
            pz = z + Math.sin(a) * d
          if (w.roadIndex.clearance(px, pz, r + 8) < r || w.bIndex.insideAny(px, pz, r)) continue
          const h = [0, 1, 2, 3, 4, 5].map((k) => w.hf.at(px + Math.cos(k * 1.047) * r, pz + Math.sin(k * 1.047) * r))
          if (Math.max(...h) - Math.min(...h) < 1.3) return { x: px, z: pz }
        }
        return { x, z }
      },
      way: (x, z) => this.setWaypoint(x, z),
      say: (p, t, n) => this.sayOver(p, t, n),
      notify: (t, k) => this.notify(t, k),
      chime: (up) => this.audio.chime(up),
      drum: (n, v, id) => this.audio.davulZurna(n, v, id),
      applause: () => this.audio.applause(0.8),
      pay: (n) => {
        this.money += n
        this.stats.missions++
        this.save()
      },
      ear: () => this.camera.position,
      night: () => this.sky.night,
    })
  }
  brain = new Brain()
  private bubbles: Bubbles | null = null
  private mate: Ped | null = null
  private mind: Mind | null = null
  private kinMinds: { suna?: Mind; mehmet?: Mind } = {}
  /** in the stands of Atatürk Stadyumu */
  inStand = false
  match!: MatchDay
  /** burglary: the flat, the lock being picked and the current job */
  private flat: FlatInfo | null = null
  pick: { door: HouseDoor; t: number; step: number; miss: number; lo: number; w: number } | null = null
  private job: { door: HouseDoor; noise: number; time: number; loud: number; got: number; value: number } | null = null
  private thief: { p: Ped; at: { x: number; z: number } } | null = null
  private thiefT = 100
  private room() {
    return this.job ? FLAT : this.inMosque ? HALL : this.atKin ? KINROOM : HOME
  }
  inShop: Shop | null = null
  private shopRooms = new Map<string, ShopInterior>()
  private shopBack = { x: 0, z: 0, yaw: 0 }
  private homeBack = { x: 0, z: 0, yaw: 0 }
  boost = 0
  private shopOpen: Shop | null = null
  private footYaw = 0
  private footHold = 0
  touchActive = false
  mapFilters = new Set<string>()
  mapSelected: { x: number; z: number } | null = null
  jobs: Job[] = []
  steps: Step[] = []
  private stepIdx = 0

  constructor(public canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', reversedDepthBuffer: true, stencil: false })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75))
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    // asking whether a program is all right makes the processor wait for the graphics card: only while developing
    this.renderer.debug.checkShaderErrors = import.meta.env.DEV && location.search.includes('gl')
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFShadowMap
    this.camera.position.set(0, 80, 0)
    window.addEventListener('keydown', this.onKey)
    window.addEventListener('keyup', this.onKeyUp)
    window.addEventListener('resize', this.onResize)
    canvas.addEventListener('pointerdown', this.onPointer)
    canvas.addEventListener('contextmenu', this.noMenu)
    window.addEventListener('wheel', this.onWheel, { passive: true })
    document.addEventListener('pointerlockchange', this.onLock)
    window.addEventListener('pointermove', this.onPointerMove)
    window.addEventListener('pointerup', this.onPointerUp)
    window.addEventListener('pointercancel', this.onPointerUp)
    window.addEventListener('blur', () => this.keys.clear())
    canvas.addEventListener('webglcontextlost', this.onLost)
    canvas.addEventListener('webglcontextrestored', this.onBack)
    try {
      const s = JSON.parse(localStorage.getItem(SAVE) || '{}')
      if (typeof s.money === 'number') this.money = Math.max(500, s.money)
      if (typeof s.bank === 'number') this.bank = Math.max(0, s.bank)
      if (typeof s.taxiTrips === 'number') this.taxiTrips = s.taxiTrips
      if (s.stats) this.stats = { ...newStats(), ...s.stats }
      if (Array.isArray(s.goals)) this.goalsDone = s.goals
      if (s.look) this.look = { ...DEFAULT_LOOK, ...s.look }
      // stolen goods an older save still carried to the dealer
      if (Array.isArray(s.bag)) this.money += s.bag.reduce((a: number, b: { v?: number }) => a + (Number(b?.v) || 0), 0)
      if (s.career) Object.assign(this.careerState, s.career)
      if (s.arms) this.savedArms = s.arms
      if (s.mods) for (const k of Object.keys(s.mods)) this.allMods[k] = { ...newMods(), ...s.mods[k] }
      if (typeof s.chapter === 'number') this.chapter = s.chapter
      if (typeof s.taxiRating === 'number') this.taxiRating = s.taxiRating
      if (Array.isArray(s.owned)) this.owned = Array.from(new Set(['sahin', 'egea', 'mustang', 'hilux', 'marti', 'ioniq6', ...s.owned]))
      if (s.settings) this.settings = { ...this.settings, ...s.settings }
      else if (typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches) this.settings = { ...this.settings, quality: 'low', traffic: 14 }
    } catch {
      /* ignore */
    }
    // phones: one-time switch of old saves to the light tier (user can raise it again in settings)
    try {
      if (window.matchMedia?.('(pointer: coarse)').matches && !localStorage.getItem('mobopt2')) {
        this.settings = { ...this.settings, quality: 'low', traffic: Math.min(this.settings.traffic, 14) }
        this.mobFlag = true // persisted together with the first save, so a discarded instance does not consume it
      }
    } catch {
      /* ignore */
    }
  }

  // ---------- plumbing ----------
  subscribe(fn: () => void) {
    this.listeners.add(fn)
    return () => this.listeners.delete(fn)
  }
  emit() {
    this.listeners.forEach((f) => f())
  }
  notify(text: string, kind = 'info') {
    this.noticeId++
    this.hud.notice = { id: this.noticeId, text, kind }
    this.noticeT = 4.2
    this.emit()
  }
  private mobFlag = false
  private savedArms: { o?: WeaponId[]; a?: Record<string, number>; c?: Record<string, number> } | null = null
  private save() {
    try {
      if (this.mobFlag) {
        localStorage.setItem('mobopt2', '1')
        this.mobFlag = false
      }
      localStorage.setItem(SAVE, JSON.stringify({ money: Math.round(this.money), bank: Math.round(this.bank), arms: this.combat ? { o: [...this.combat.owned], a: this.combat.ammo, c: this.combat.clip } : (this.savedArms ?? undefined), owned: this.owned, goals: this.goalsDone, mods: this.allMods, look: this.look, career: this.careerState, stats: this.stats, chapter: this.chapter, taxiTrips: this.taxiTrips, taxiRating: this.taxiRating, settings: this.settings }))
    } catch {
      /* ignore */
    }
  }

  async load() {
    const report = (p: number, msg: string) => {
      if (this.disposed) throw new Error('closed') // a page that was left does not go on building
      performance.mark(msg)
      this.hud.loadP = p
      this.hud.loadMsg = msg
      this.emit()
    }
    report(0.01, 'Elazığ verisi indiriliyor')
    const data = await loadWorldData((p) => report(0.01 + p * 0.04, 'Elazığ verisi indiriliyor'))
    this.places = data.places.filter((p) => ['suburb', 'neighbourhood', 'quarter', 'village', 'hamlet', 'town', 'city'].includes(p.k))
    this.world = await World.build(data, (p, m) => report(0.05 + p * 0.85, m))
    this.map = new MapRenderer(data)
    const w = this.world
    this.ctx = { hf: w.hf.driving(), roads: w.roadIndex, buildings: w.bIndex, wet: 0 }
    report(0.92, 'Gökyüzü, hava durumu ve ışıklar')
    this.scene.add(w.group)
    this.streamer = new WorldStreamer(w.group)
    await this.streamer.sort()
    this.streamer.occluder = w.occluder
    this.streamer.setQuality(this.settings.quality, this.reach())
    ;(window as unknown as { __stream?: WorldStreamer }).__stream = this.streamer
    this.lamps = new LightPool(this.scene)
    this.sky = new SkySystem(this.scene, this.renderer)
    this.sky.onThunder = () => this.audio.thunder()
    this.sky.update(0.016, this.camera, this.camera.position)
    this.sky.refreshEnv()
    this.splashes = new Splashes(this.world.hf, this.audio)
    this.multi = new Multi(this)
    this.scene.add(this.smoke.points, this.fire.points, this.splashes.drops.points)
    this.marker = this.makeMarker()
    this.marker.visible = false
    this.scene.add(this.marker)
    this.gpsMesh = this.makeGps()
    this.scene.add(this.gpsMesh)

    report(0.95, 'Trafik canlandırılıyor · taksiler, dolmuşlar, otobüsler')
    this.traffic = new TrafficManager(this.ctx, w.graph)
    this.traffic.count = this.settings.traffic
    this.scene.add(this.traffic.group)
    this.peds = new Pedestrians(this.ctx.hf, w.graph, w.data.roads, w.plazas)
    this.applyLook()
    this.peds.setNpcs(w.shopNpcs)
    this.trade = new WorkWorld(w, this.peds)
    this.scene.add(this.trade.group)
    const job = this.careerState.job
    if (job) job.site = this.trade.mend(job.site, JOBS.find((j) => j.id === job.id)?.at ?? [])
    this.trade.sync(this.careerState)
    w.villages.onFolk = () => this.peds.setFolk(w.villages.folk)
    w.villages.onFolk()
    this.peds.onSay = (p, t, n) => this.sayOver(p, t, n)
    this.peds.setCount(this.settings.traffic * 1.7)
    this.scene.add(this.peds.group)
    this.peds.solid = w.bIndex
    this.peds.roadIndex = w.roadIndex
    this.peds.avoid = (x, z) => {
      for (const o of w.solids) {
        const dx = x - o.x,
          dz = z - o.z
        const d = Math.hypot(dx, dz)
        if (d < o.r + 0.3 && d > 0.001) return [o.x + (dx / d) * (o.r + 0.3), o.z + (dz / d) * (o.r + 0.3)]
      }
      return w.kerbCars.push(x, z, 0.3)
    }
    this.peds.lift = (x, z) => {
      const c = w.roadIndex.surface(x, z)
      if (c < 0) return 0.18
      return asphaltLift(c) + (c < 5 && !w.roadIndex.asphalt(x, z) ? WALK_UP : 0.005)
    }
    this.match = new MatchDay({ scene: this.scene, hf: w.hf, peds: this.peds, audio: this.audio, notify: (t, k) => this.notify(t, k), fans: { low: 1800, medium: 4500, high: 8000, ultra: 11500 }[this.settings.quality] })
    w.solids.push(...this.match.solids)
    this.company = new Company({
      peds: this.peds,
      match: this.match,
      notify: (t, k) => this.notify(t, k),
      say: (p, t, n) => this.sayOver(p, t, n),
      step: (px, pz, x, z) => this.passable(px, pz, x, z),
      clear: (x, z) => this.inShop || this.inHome ? true : !w.bIndex.insideAny(x, z, 0.35),
      seen: (x, z) => {
        const c = this.camera.position,
          g = this.peds.gaze
        return (x - c.x) * g.x + (z - c.z) * g.z > 0.35 * Math.hypot(x - c.x, z - c.z)
      },
    })
    // everything that stands inside the bowl answers to the floodlights
    const bowl = (o: THREE.Object3D) => o.traverse((m) => {
      const mat = (m as THREE.Mesh).material
      for (const q of Array.isArray(mat) ? mat : mat ? [mat] : []) if ((q as THREE.MeshStandardMaterial).isMeshStandardMaterial) floodlit(q)
    })
    w.group.getObjectByName('st:landmarks')?.children.forEach((c) => {
      if (Math.hypot(c.position.x - STADIUM.x, c.position.z - STADIUM.z) < 5) bowl(c)
    })
    bowl(this.peds.group)
    this.peds.onHeroHit = (sp) => this.combat.hurtHero(sp * 5)
    // eslint-disable-next-line @typescript-eslint/no-this-alias
    const g = this
    this.combat = new Combat({
      scene: this.scene,
      camera: this.camera,
      ctx: this.ctx,
      audio: this.audio,
      smoke: this.smoke,
      fire: this.fire,
      peds: this.peds,
      traffic: this.traffic,
      player: () => g.player,
      parked: () => g.parked,
      onFoot: () => g.onFoot,
      armed: () => g.onFoot && !g.boarding && !g.doing && !g.inStand && !g.inShop && !g.inHome && !g.shopOpen && !g.hud.chat && !g.hud.bell && !g.hud.sleeping && !g.hud.overlay && g.hud.mode === 'play' && g.peds.hero.down < 0,
      camYaw: () => g.footYaw + g.orbit,
      camPitch: () => g.aimPitch(),
      kick: (k) => (g.orbitPitch = clamp(g.orbitPitch - k, -0.75, 0.9)),
      shake: (k) => (g.shake = Math.max(g.shake, k)),
      heat: () => g.heat,
      addHeat: (n, why) => g.addHeat(n, why),
      explode: (v) => g.explode(v),
      pay: (n) => {
        g.money += n
      },
      notify: (t, k) => g.notify(t, k),
      die: () => {
        g.hud.overlay = 'dead'
        g.overlayT = 3.6
      },
      bust: () => {
        if (g.hud.overlay) return
        g.hud.overlay = 'busted'
        g.overlayT = 3
      },
    })
    if (this.savedArms) {
      for (const id of WEAPON_ORDER) if (this.savedArms.o?.includes(id)) this.combat.owned.add(id)
      Object.assign(this.combat.ammo, this.savedArms.a)
      Object.assign(this.combat.clip, this.savedArms.c)
    }
    // spawn near the heart of the city
    const n0 = w.graph.nearest(0, 0, 3, 600)
    const e0 = w.graph.adj[n0].find((e) => e.c <= 3) ?? w.graph.adj[n0][0]
    const dx = w.graph.xs[e0.to] - w.graph.xs[n0],
      dz = w.graph.zs[e0.to] - w.graph.zs[n0]
    this.spawn = { x: w.graph.xs[n0] - (dz / Math.hypot(dx, dz)) * 1.8, z: w.graph.zs[n0] + (dx / Math.hypot(dx, dz)) * 1.8, psi: Math.atan2(dx, dz) }
    // the car waits at the kerb in front of the player's home
    const kerb = w.home && w.roadIndex.nearest(w.home.exitX, w.home.exitZ, 60)
    if (w.home && kerb) {
      const nx = w.home.exitX - kerb.x,
        nz = w.home.exitZ - kerb.z,
        s = Math.sign(nx * -kerb.tz + nz * kerb.tx) || 1
      const off = Math.max(1.2, kerb.hw - 1.3) * s
      // drive on the right: head so that the kerb is on the right-hand side
      this.spawn = { x: kerb.x - kerb.tz * off, z: kerb.z + kerb.tx * off, psi: Math.atan2(kerb.tx * s, kerb.tz * s) }
      w.kerbCars.clear(this.spawn.x, this.spawn.z, 8)
    }
    await rest()
    this.setCar(this.carId)
    await rest()
    await this.traffic.init(this.spawn.x, this.spawn.z)
    for (const a of this.traffic.cars) a.v.sync(0.016, this.ctx)

    // only the streets around the player are made now; the rest of the province follows as the player moves
    await this.streamer.prime(this.spawn.x, this.spawn.z, 420, (p) => report(0.96 + p * 0.03, 'Çevren kuruluyor'))
    this.post = new PostFX(this.renderer, this.scene, this.camera, window.innerWidth, window.innerHeight)
    this.onResize()
    this.applyQuality()
    this.overhaul = new WorldVisualOverhaul({ scene: this.scene, camera: this.camera, renderer: this.renderer, post: this.post, sky: this.sky, worldRoot: this.world.group, hf: this.world.hf, lamps: this.world.props.lamps, player: () => this.player, vehicles: () => [this.player, ...this.traffic.all().map((a) => a.v)], quality: () => this.settings.quality, active: () => !this.inShop && !this.inHome, hero: () => this.peds.hero, onFoot: () => this.onFoot, cabin: () => this.camMode === 1 && !this.drone && this.hud.mode === 'play', floor: () => (this.onFoot ? this.peds.hero.y : undefined), paved: (x, z) => this.world.roadIndex.clearance(x, z, 8) < 3 })
    this.smoke.swirl = 1.5
    this.probe = new ReflectionProbe(this.renderer, this.scene, w.group)
    this.graphics = new Graphics({ scene: this.scene, renderer: this.renderer, camera: this.camera, sky: this.sky, post: this.post, overhaul: this.overhaul, streamer: this.streamer })
    const ov = this.overhaul
    this.streamer.onBuilt = (g) => ov.adoptIn(g)
    const compile = (g: THREE.Object3D) => {
      // the program depends on where it is drawn to: ask for the one the picture pass will use
      const r = this.renderer,
        was = r.getRenderTarget()
      r.setRenderTarget(this.post.composer.readBuffer)
      const p = r.compileAsync(g, this.camera, this.scene)
      r.setRenderTarget(was)
      return p
    }
    this.streamer.compile = compile
    // the materials around the player are translated while the loading screen is still up, not in the first second of play
    report(0.99, 'Malzemeler hazırlanıyor')
    try {
      this.audio.open()
    } catch {
      // no sound device: tried again with the first click
    }
    this.sky.update(0, this.camera, this.player.group.position)
    await this.warm(performance.now() + 12000)
    if (this.disposed) throw new Error('closed')
    this.camPos.set(this.spawn.x + 14, 7, this.spawn.z + 14)
    this.hud.ready = true
    report(1, 'Hazır')
    this.clock.start()
    const loop = () => {
      if (this.disposed) return
      this.raf = requestAnimationFrame(loop)
      this.frame()
    }
    loop()
    if (this.hud.starting) this.startRun()
  }

  /** has the graphics card translate every material of the scene, a few at a time so that the page never stands still */
  private async warm(until: number, again = false) {
    const r = this.renderer,
      seen = new Set<string>(),
      list: THREE.Object3D[] = []
    this.scene.traverse((o) => {
      const m = o as THREE.InstancedMesh & THREE.SkinnedMesh
      if (!m.material || !m.geometry) return
      // the program depends on the material and on these traits of what wears it
      const key = [m.isInstancedMesh, !!m.instanceColor, m.isSkinnedMesh, m.receiveShadow, Object.keys(m.geometry.attributes), Object.keys(m.geometry.morphAttributes)].join()
      let fresh = false
      for (const q of Array.isArray(m.material) ? m.material : [m.material]) {
        const k = q.id + key
        if (!seen.has(k)) fresh = !!seen.add(k)
      }
      if (fresh) list.push(o)
    })
    const jobs: Promise<unknown>[] = []
    performance.mark('ısıtma: derle')
    for (let i = 0; i < list.length; i += 6) {
      const some = list.slice(i, i + 6)
      // stands in for the scene; its lights are counted once, as part of the real one
      const part = new THREE.Object3D()
      part.traverse = (f) => some.forEach(f)
      part.traverseVisible = () => undefined
      const was = r.getRenderTarget()
      r.setRenderTarget(this.post.composer.readBuffer)
      jobs.push(r.compileAsync(part, this.camera, this.scene))
      r.setRenderTarget(was)
      await rest()
    }
    await Promise.race([Promise.all(jobs), new Promise((f) => setTimeout(f, Math.max(0, until - performance.now())))])
    until = performance.now() + 7000
    performance.mark('ısıtma: girdiler')
    // asking a program for its inputs waits for the card: better here than all at once in the first picture
    for (const p of [...(r.info.programs ?? [])] as unknown as { getUniforms(): unknown; getAttributes(): unknown }[]) {
      if (performance.now() > until) return
      p.getUniforms()
      p.getAttributes()
      await rest()
    }
    // what the shadows and the picture effects need is only known by drawing: small rehearsals behind the loading screen
    const cam = this.camera,
      layers = cam.layers.mask,
      lights: THREE.Object3D[] = []
    this.scene.traverse((o) => void ((o as THREE.Light).isLight && lights.push(o)))
    const REHEARSE = 30
    performance.mark('ısıtma: prova')
    for (const l of lights) l.layers.enable(REHEARSE)
    cam.layers.set(REHEARSE)
    const shown = list.filter((o) => {
      for (let q: THREE.Object3D | null = o; q; q = q.parent) if (!q.visible) return false
      return true
    })
    // a stamp-sized picture with the traits of the real one: it is about the programs, not the pixels
    const stamp = this.post.composer.readBuffer.clone()
    stamp.setSize(64, 64)
    const snap = () => {
      const was = r.getRenderTarget()
      r.setRenderTarget(stamp)
      r.render(this.scene, cam)
      r.setRenderTarget(was)
    }
    try {
      this.post.render(0.016)
      await rest()
      for (let i = 0; i < shown.length && !this.disposed && performance.now() < until; i += 6) {
        const some = shown.slice(i, i + 6),
          culled = some.map((o) => o.frustumCulled)
        for (const o of some) {
          o.layers.enable(REHEARSE)
          o.frustumCulled = false
        }
        for (const l of lights) if (l.castShadow) (l as THREE.DirectionalLight).shadow.needsUpdate = true
        r.shadowMap.needsUpdate = true
        snap()
        some.forEach((o, k) => {
          o.layers.disable(REHEARSE)
          o.frustumCulled = culled[k]
        })
        await rest()
      }
      // and everything around the player is handed to the card in small parcels, so that the first picture finds it there
      if (!again) {
        cam.position.set(this.spawn.x + 14, this.player.y + 7, this.spawn.z + 14)
        cam.lookAt(this.player.group.position)
      }
      cam.updateMatrixWorld()
      this.streamer!.setHaze(2.25 / ((this.scene.fog as THREE.FogExp2 | null)?.density || 0.001))
      this.streamer!.update(1, cam.position)
      for (const m of [this.world.kerbCars, this.world.street, this.world.balconies, this.world.doors, this.world.grass]) {
        m.update(cam.position)
        await rest()
      }
      performance.mark('ısıtma: çevre')
      const all: THREE.Object3D[] = []
      this.scene.traverseVisible((o) => void ((o as THREE.Mesh).geometry && all.push(o)))
      for (let i = 0; i < all.length && !this.disposed && performance.now() < until; i += 40) {
        const some = all.slice(i, i + 40)
        const culled = some.map((o) => o.frustumCulled)
        for (const o of some) {
          o.layers.enable(REHEARSE)
          o.frustumCulled = false
        }
        snap()
        some.forEach((o, k) => {
          o.layers.disable(REHEARSE)
          o.frustumCulled = culled[k]
        })
        await rest()
      }
    } finally {
      stamp.dispose()
      cam.layers.mask = layers
      for (const l of lights) l.layers.disable(REHEARSE)
    }
  }

  touchFire(on: boolean) {
    if (on) this.combat.press()
    else this.combat.release()
  }
  touchAim() {
    this.combat.aimHeld = !this.combat.aimHeld
  }

  setCar(id: string, at?: { x: number; z: number; psi: number }) {
    this.carId = id
    if (!this.traffic) return // the menu is up before the world is
    this.fare = null
    this.dropPax()
    this.dropBoarding()
    const spec = SPECS[id]
    if (this.player) {
      this.scene.remove(this.player.group)
    }
    const md = this.curMods()
    const eff = modSpec(spec, md)
    const v = new Vehicle(eff, 'player', md.paint ?? undefined, true, { rim: md.rim, tint: md.tint, spoiler: md.spoiler, neon: md.neon, dash: md.dash, seat: md.seat, wheel: md.wheel, accent: md.accent })
    v.place(at?.x ?? this.spawn.x, at?.z ?? this.spawn.z, at?.psi ?? this.spawn.psi, this.ctx)
    v.fuel = eff.tank * (at ? 1 : 0.85)
    this.player = v
    v.occupants = populateCar(v.group, spec, Math.random, 0, true, this.look)
    this.scene.add(v.group)
    v.sync(0.016, this.ctx)
    this.hud.carName = spec.name
    this.emit()
  }

  startRun() {
    if (!this.hud.ready) {
      this.hud.starting = true
      this.audio.init() // sound may only be opened by a click
      this.audio.resume()
      this.emit()
      return
    }
    this.hud.starting = false
    this.onFoot = false
    this.hud.foot = false
    this.peds?.removeHero()
    if (this.touchCapable()) {
      document.documentElement.requestFullscreen?.().catch(() => undefined)
    }
    this.audio.init()
    this.audio.resume()
    this.audio.setMuted(false)
    this.station = Math.min(1, this.settings.radioStart)
    this.audio.setVolume(this.settings.volume)
    this.audio.setStation(this.station)
    this.hud.radio = STATIONS[this.station]
    this.hud.mode = 'play'
    this.sky.paused = false
    this.player.place(this.spawn.x, this.spawn.z, this.spawn.psi, this.ctx)
    this.camPos.copy(this.player.group.position).add(new THREE.Vector3(-Math.sin(this.spawn.psi) * 9, 4, -Math.cos(this.spawn.psi) * 9))
    this.notify(`Elazığ'a hoş geldin · ${SPECS[this.carId].name}`, 'good')
    this.refreshJobs()
    this.newMission()
    this.emit()
  }

  touchCapable() {
    return window.matchMedia('(pointer: coarse)').matches
  }

  setPaused(p: boolean) {
    if (this.hud.mode === 'loading' || this.hud.mode === 'menu') return
    this.hud.mode = p ? 'pause' : 'play'
    this.sky.paused = p
    this.audio.ezanPause(p)
    this.audio.setMuted(p)
    this.emit()
  }

  updateSettings(p: Partial<Settings>) {
    const q = this.settings.quality
    this.settings = { ...this.settings, ...p }
    this.audio.setVolume(this.settings.volume)
    if (this.post) {
      if (p.quality && p.quality !== q) {
        this.applyQuality()
        if (this.hud.ready) void this.rewarm()
      }
      else if (p.traffic !== undefined) {
        this.crowdSize()
      }
    }
    document.documentElement.style.setProperty('--touch-scale', String(this.settings.touchSize))
    this.save()
    this.emit()
  }

  resetProgress() {
    this.money = 500
    Object.assign(this.careerState, newCareer())
    this.career['d'].changed()
    this.save()
    this.hud.money = 500
    this.emit()
  }

  private perfLow = 0
  private perfHigh = 0
  private before = 0 // fps before the last cut, to see whether it helped
  private stuck = 0 // half-seconds during which smaller pictures are known not to help
  private resScale = 1
  /** share of the usual draw distance: a phone sees less far, and so does a computer whose processor cannot keep up */
  private reach() {
    return (isTouch() ? 0.6 : 1) * (this.lean ? 1 - 0.18 * this.lean : 0.7 + 0.3 * this.resScale)
  }
  /** called twice a second: when frames get slow the picture is drawn smaller at once, and grows back only after a calm while */
  private adaptRes(fps: number) {
    const q = this.settings.quality
    const touch = isTouch()
    // a phone always protects its frame rate; elsewhere the player may switch this off
    if ((!touch && q !== 'ultra' && !this.settings.autoPerf) || this.hud.mode !== 'play' || !this.post) return
    const want = touch || q !== 'ultra' ? 48 : 42
    this.perfLow = fps < want ? this.perfLow + (fps < want * 0.6 ? 2 : 1) : 0
    // a picture coarser than the screen is given its sharpness back as soon as there is some room
    const coarse = q === 'ultra' && !touch && this.resScale < this.nativeScale() - 0.01
    this.perfHigh = fps >= (coarse ? want + 3 : 57) ? this.perfHigh + 1 : 0
    // Ultra is measured in 4K pixels: on a smaller screen its floor lies a little below the screen's own size
    const min = q === 'ultra' && !touch ? Math.min(0.7, this.nativeScale() * 0.8) : touch ? 0.55 : 0.68
    this.strain(fps, want, min)
    this.slim(fps, want)
    if (this.stuck > 0) this.stuck--
    let next = this.resScale
    if (fps < want * 0.4 && this.perfLow >= 2 && !this.before && !this.stuck && this.resScale > min) {
      // far too slow: go straight to the size this graphics card can fill, instead of stepping down through a slide show
      next = Math.max(min, this.resScale * Math.max(0.45, Math.sqrt(fps / want)))
    } else if (this.before && this.perfLow >= 3 && fps < this.before * 1.08) {
      // the processor is the bottleneck, not the picture size: give the sharpness back and leave it
      next = Math.min(1, this.resScale + (this.before < want * 0.6 ? 0.2 : 0.1))
      this.before = 0
      this.stuck = 60
    } else if (this.perfLow >= 3 && this.stuck > 0) return
    else if (this.perfLow >= 3) next = Math.max(min, this.resScale - (fps < want * 0.6 ? 0.2 : 0.1))
    else if (this.perfHigh >= (coarse ? 6 : 16)) next = Math.min(1, this.resScale + 0.08)
    else return
    this.perfLow = this.perfHigh = 0
    if (next === this.resScale) return
    if (next < this.resScale) this.before = fps
    this.resScale = next
    // only the drawing size changes: shadows, traffic and materials are left alone so the switch itself is not felt
    this.renderer.setPixelRatio(screenRatio(q, next))
    this.post.setSamples(this.samples())
    this.streamer?.setQuality(q, this.reach())
    this.onResize()
  }

  /** edge samples per pixel: a 4K picture has fine edges already (and SMAA after it), and more samples there fill the video memory */
  private samples() {
    if (isTouch()) return 2
    const r = pixelRatioFor(this.settings.quality, this.resScale)
    const q = this.settings.quality
    return this.strained || q === 'high' || q === 'ultra' || innerWidth * innerHeight * r * r > 4.5e6 ? 2 : 4
  }
  /** resScale at which the picture has exactly the pixels of the screen */
  private nativeScale() {
    return Math.min(1, (innerWidth * devicePixelRatio) / 3840)
  }
  /** still too slow at the smallest size: give up the costliest effects one by one (0 none, 1 half, 2 all of them) */
  /** the processor cannot keep up: fewer cars and people, shadows drawn less often, a nearer horizon (0 none, 1, 2) */
  private lean = 0
  private leanT = 0
  private slim(fps: number, want: number) {
    if (this.lean >= 2) return
    this.leanT = this.stuck > 0 && fps < want * 0.9 ? this.leanT + 1 : 0
    if (this.leanT < 6) return
    this.leanT = 0
    this.lean++
    this.sky.shadows.slow = Math.max(this.strained, this.lean)
    this.streamer?.setQuality(this.settings.quality, this.reach())
    this.crowdSize()
  }
  private crowdSize() {
    const n = Math.round(this.settings.traffic * (1 - 0.3 * this.lean))
    this.traffic.setCount(n)
    this.peds.setCount(n * 1.7)
  }
  private strained = 0
  private strainT = 0
  private strain(fps: number, want: number, min: number) {
    if (this.strained >= 2 || !this.overhaul) return
    this.strainT = fps < want * 0.75 && this.resScale <= min + 0.02 ? this.strainT + 1 : 0
    if (this.strainT < 6) return
    this.strainT = 0
    this.strained++
    this.overhaul.strain = this.strained
    this.overhaul.applyQuality()
    this.sky.shadows.slow = Math.max(this.strained, this.lean)
    this.post.setSamples(this.samples())
  }

  private scaledFor = ''
  /** another quality means other programs for nearly every material: they are made while a notice is up, or the page would stand still */
  private async rewarm() {
    const turn = ++this.warming
    this.hud.warming = true
    this.emit()
    try {
      await rest()
      await this.warm(performance.now() + 25000, true)
    } catch (e) {
      console.warn(e)
    } finally {
      // a second change while the first was being prepared: the last one puts the notice away
      if (turn === this.warming) {
        this.warming = 0
        this.clock.getDelta()
        // the picture effects are only made with the first real pictures: the notice stays up over those
        for (let i = 0; i < 4; i++) await new Promise((f) => requestAnimationFrame(f))
        if (this.warming) return
        this.hud.warming = false
        this.emit()
      }
    }
  }
  private warming = 0
  applyQuality() {
    const q = this.settings.quality
    if (this.scaledFor !== q) {
      this.scaledFor = q
      // 4K is reached from below: it starts at the size of the screen and grows only while the graphics card keeps up
      this.resScale = q === 'ultra' && !isTouch() ? this.nativeScale() : 1
      this.strained = this.strainT = this.lean = this.leanT = 0
      this.sky.shadows.slow = 0
      if (this.overhaul) this.overhaul.strain = 0
      this.perfLow = this.perfHigh = this.before = this.stuck = 0
    }
    this.renderer.setPixelRatio(screenRatio(q, this.resScale))
    this.renderer.shadowMap.enabled = q !== 'low'
    const touch = isTouch()
    this.sky.shadows.setQuality(q, touch)
    this.post.setSamples(this.samples())
    smoothLeaves(q !== 'low' && this.samples() > 1)
    this.overhaul?.applyQuality()
    this.streamer?.setQuality(q, this.reach())
    this.post.bloom.enabled = q !== 'low'
    this.post.lite = q === 'low'
    this.crowdSize()
    this.onResize()
    this.save()
  }

  // ---------- input ----------
  private onKey = (e: KeyboardEvent) => {
    if (e.repeat && !['KeyH'].includes(e.code)) return
    if (e.target instanceof HTMLInputElement && e.target.type === 'text') return // typing a name or a room code
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab'].includes(e.code)) e.preventDefault()
    this.keys.add(e.code)
    const mode = this.hud.mode
    if (this.hud.work || this.hud.task) return // these screens listen for themselves
    if (this.shopOpen && (e.code === 'Escape' || e.code === 'KeyE')) {
      this.closeShop()
      return
    }
    if (mode === 'play' && (this.hud.chat || this.hud.bell)) {
      if (e.code === 'Escape' || (e.code === 'KeyE' && this.hud.bell)) {
        this.closeChat()
        this.closeBell()
      } else if (this.hud.bell && (e.code === 'Digit1' || e.code === 'Digit2')) this.ring(e.code === 'Digit1' ? 'home' : 'kin')
      return
    }
    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (mode === 'play') this.setPaused(true)
      else if (mode === 'pause') this.setPaused(false)
    }
    if (mode !== 'play') return
    if (this.hud.lift && /^Digit[0-7]$/.test(e.code)) return this.liftTo(+e.code[5])
    switch (e.code) {
      case 'Space':
        if (!e.repeat) this.jump()
        break
      case 'KeyE':
        this.toggleFoot()
        break
      case 'KeyV':
        this.cycleCamera()
        break
      case 'KeyN':
        this.station = (this.station + 1) % STATIONS.length
        this.audio.setStation(this.station)
        this.hud.radio = STATIONS[this.station]
        break
      case 'KeyL':
        this.lightsOn = !this.lightsOn
        break
      case 'KeyT':
        this.sky.setHour(this.sky.hour + 3)
        break
      case 'KeyY':
        this.cycleWeather()
        break
      case 'Digit1':
      case 'Digit2':
      case 'Digit3':
      case 'Digit4':
      case 'Digit5':
      case 'Digit6':
        if (this.onFoot) this.combat.select(WEAPON_ORDER[Number(e.code[5]) - 1])
        break
      case 'KeyQ':
        if (this.onFoot) this.combat.cycle(1)
        break
      case 'KeyC':
        if (this.onFoot) this.combat.press()
        break
      case 'KeyR':
        if (this.onFoot) {
          this.combat.reload()
          break
        }
        this.flipCar()
        break
      case 'KeyF':
        this.service()
        break
      case 'Backspace':
        this.cancelMission()
        break
      case 'KeyH':
        this.audio.horn(true)
        this.horn = true
        break
      case 'KeyB':
        this.lookBack = true
        break
    }
  }
  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code)
    if (e.code === 'KeyH') {
      this.audio.horn(false)
      this.horn = false
    }
    if (e.code === 'KeyB') this.lookBack = false
    if (e.code === 'KeyC') this.combat?.release()
  }
  private dragging = false
  private noMenu = (e: Event) => e.preventDefault()
  private onLock = () => {
    this.locked = document.pointerLockElement === this.canvas
    if (!this.locked && this.combat) {
      this.combat.release()
      this.combat.aimHeld = false
    }
  }
  private onWheel = (e: WheelEvent) => {
    if (this.onFoot && this.hud.mode === 'play' && !this.shopOpen) this.combat.cycle(e.deltaY > 0 ? 1 : -1)
  }
  /** seconds the camera stays where it was put before it goes back behind */
  private camWait(s: number) {
    return !this.byTouch ? s : this.settings.camAuto ? 3 : Infinity
  }
  private turnCamera(dx: number, dy: number) {
    this.orbit -= dx
    this.orbitPitch = clamp(this.orbitPitch + dy, this.onFoot ? -0.75 : -0.2, 0.9)
    this.orbitIdle = 0
    this.camHome = false
  }
  /** the camera was turned or moved by hand */
  get camOff() {
    const d = this.onFoot ? this.peds.hero.yaw - this.footYaw - this.orbit : this.orbit
    return Math.abs(Math.atan2(Math.sin(d), Math.cos(d))) > (this.onFoot ? 0.7 : 0.35) || Math.abs(this.orbitPitch) > 0.12 || Math.abs(this.camZoom - 1) > 0.06
  }
  centreCamera() {
    this.camHome = true
    // fixed at the start: a walking hero turns with the camera and would be chased round and round
    this.homeAt = this.onFoot ? this.peds.hero.yaw - this.footYaw : 0
    this.orbit = Math.atan2(Math.sin(this.orbit), Math.cos(this.orbit))
  }
  private homeCamera(dt: number) {
    if (!this.camHome) return
    const d = Math.atan2(Math.sin(this.homeAt - this.orbit), Math.cos(this.homeAt - this.orbit))
    this.orbit += d * Math.min(1, 9 * dt)
    this.orbitPitch = damp(this.orbitPitch, 0, 9, dt)
    this.camZoom = damp(this.camZoom, 1, 9, dt)
    if (Math.abs(d) < 0.01 && Math.abs(this.orbitPitch) < 0.01 && Math.abs(this.camZoom - 1) < 0.01) {
      this.camHome = false
      this.camZoom = 1
    }
  }
  private fingerDown(e: PointerEvent) {
    if (this.hud.mode !== 'play') return
    // a finger that was lifted outside the page never said so
    if (e.isPrimary) this.fingers.clear()
    this.fingers.set(e.pointerId, { x: e.clientX, y: e.clientY })
    this.byTouch = this.dragging = true
    const t = this.tap,
      now = performance.now()
    if (this.fingers.size > 1) t.t = 0
    else {
      if (now - t.t < 320 && t.moved < 12 && Math.hypot(e.clientX - t.x, e.clientY - t.y) < 40) {
        this.centreCamera()
        t.t = 0
      } else t.t = now
      t.x = e.clientX
      t.y = e.clientY
      t.moved = 0
    }
  }
  private fingerMove(e: PointerEvent) {
    const f = this.fingers.get(e.pointerId)
    if (!f || this.hud.mode !== 'play') return
    // phones do not all report movementX, so the way is measured here
    const dx = e.clientX - f.x,
      dy = e.clientY - f.y
    const other = this.fingers.size > 1 ? [...this.fingers].find(([id]) => id !== e.pointerId)![1] : null
    if (other) {
      const was = Math.hypot(f.x - other.x, f.y - other.y),
        is = Math.hypot(e.clientX - other.x, e.clientY - other.y)
      if (was > 20 && is > 20) this.camZoom = clamp((this.camZoom * was) / is, 0.55, 2)
    }
    f.x = e.clientX
    f.y = e.clientY
    this.tap.moved += Math.hypot(dx, dy)
    if (this.tap.moved < 4) return
    const k = this.settings.camSens * (this.onFoot && this.combat.aiming ? 0.45 : 1) * (other ? 0.5 : 1)
    this.turnCamera(dx * 0.0062 * k, dy * 0.0046 * k * (this.settings.camInvert ? -1 : 1))
  }
  private fingerUp(e: PointerEvent) {
    if (this.fingers.delete(e.pointerId) && !this.fingers.size) this.dragging = false
  }
  private onPointer = (e: PointerEvent) => {
    if (e.pointerType === 'touch') return this.fingerDown(e)
    this.byTouch = false
    if (this.onFoot && this.hud.mode === 'play' && !this.shopOpen) {
      // on foot the mouse aims: the first click captures it, after that left = attack, right = aim
      if (!this.locked && !this.noLock) {
        try {
          const r = this.canvas.requestPointerLock() as unknown as Promise<void> | undefined
          r?.catch?.(() => (this.noLock = true))
        } catch {
          this.noLock = true
        }
        return
      }
      if (e.button === 2) this.combat.aimHeld = true
      else if (e.button === 0) this.combat.press()
      if (this.noLock && e.button === 2) this.dragging = true
      return
    }
    this.dragging = true
  }
  private onPointerMove = (e: PointerEvent) => {
    if (e.pointerType === 'touch') return this.fingerMove(e)
    if ((!this.dragging && !this.locked) || this.hud.mode !== 'play') return
    const k = this.onFoot && this.combat.aiming ? 0.45 : this.locked ? 0.55 : 1
    this.turnCamera(e.movementX * 0.005 * k, e.movementY * 0.004 * k)
  }
  private onPointerUp = (e: PointerEvent) => {
    if (e.pointerType === 'touch') return this.fingerUp(e)
    this.dragging = false
    if (e.button === 2) {
      if (this.combat) this.combat.aimHeld = false
    } else this.combat?.release()
  }
  /** the browser took the graphics card away, as phones do when memory runs short: the picture is black until it comes back */
  private lostT = 0
  private losses = 0
  private onLost = (e: Event) => {
    e.preventDefault()
    this.losses++
    this.hud.lost = true
    this.emit()
    if (this.hud.ready) this.save()
    clearInterval(this.lostT)
    let left = 8
    // it does not always come back by itself: then the page is opened anew, with everything saved
    this.lostT = window.setInterval(() => {
      if (!document.hidden && --left <= 0) {
        clearInterval(this.lostT)
        location.reload()
      }
    }, 1000)
  }
  private onBack = () => {
    clearInterval(this.lostT)
    this.hud.lost = false
    if (!this.hud.ready) return location.reload()
    // the same load would only end the same way: draw less from now on
    if (isTouch() || this.losses > 1) {
      if (this.settings.quality !== 'low') this.settings = { ...this.settings, quality: 'low' }
      this.lean = Math.min(2, this.lean + 1)
      this.crowdSize()
    }
    this.applyQuality()
    this.resScale = Math.max(0.55, this.resScale * 0.8)
    this.onResize()
    // what had been drawn on the card itself is gone and has to be drawn again
    this.sky.renewEnv()
    this.renderer.shadowMap.needsUpdate = true
    this.emit()
  }
  private onResize = () => {
    const w = window.innerWidth,
      h = window.innerHeight
    this.renderer.setSize(w, h, false)
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
    const r = pixelRatioFor(this.settings.quality, this.resScale)
    const iw = Math.max(1, Math.round(w * r)),
      ih = Math.max(1, Math.round(h * r))
    this.post?.resize(iw, ih)
    this.overhaul?.resize(iw, ih)
  }

  private readControls() {
    const k = this.keys
    const gp = navigator.getGamepads?.()[0]
    const down = (...c: string[]) => c.some((x) => k.has(x))
    let thr = down('KeyW', 'ArrowUp') ? 1 : 0
    let brk = down('KeyS', 'ArrowDown') ? 1 : 0
    let steer = ((down('KeyA', 'ArrowLeft') ? 1 : 0) - (down('KeyD', 'ArrowRight') ? 1 : 0)) * Math.min(1, 0.55 + 0.45 * this.settings.sens)
    let hb = down('Space') ? 1 : 0
    if (gp) {
      thr = Math.max(thr, gp.buttons[7]?.value ?? 0)
      brk = Math.max(brk, gp.buttons[6]?.value ?? 0)
      if (Math.abs(gp.axes[0]) > 0.1) steer = -gp.axes[0]
      hb = Math.max(hb, gp.buttons[0]?.pressed ? 1 : 0)
    }
    if (this.touchActive) {
      thr = Math.max(thr, this.touch.thr)
      brk = Math.max(brk, this.touch.brk)
      hb = Math.max(hb, this.touch.hb)
      if (Math.abs(this.touch.steer) > 0.02) steer = Math.max(-1, Math.min(1, this.touch.steer * this.settings.sens))
    }
    return { thr, brk, steer, hb }
  }

  // ---------- on foot ----------
  private nearCar(): boolean {
    const v = this.player
    return !v.dead && Math.hypot(this.peds.hero.x - v.x, this.peds.hero.z - v.z) < Math.max(3.6, v.spec.length * 0.5 + 2)
  }
  aimPitch() {
    return this.orbitPitch * 0.85 - 0.02
  }
  /** distance from the hero to a car's bodywork */
  private hullDist(v: Vehicle) {
    const h = this.peds.hero
    const dx = h.x - v.x,
      dz = h.z - v.z
    const lz = dx * Math.sin(v.psi) + dz * Math.cos(v.psi),
      lx = dx * Math.cos(v.psi) - dz * Math.sin(v.psi)
    return Math.hypot(Math.max(0, Math.abs(lx) - v.spec.width / 2), Math.max(0, Math.abs(lz) - v.spec.length / 2))
  }
  /** someone else's car, or one of the player's earlier cars, within reach */
  private stealTarget(): { ai?: AICar; own?: Vehicle; kerb?: KerbCar } | null {
    let best: { ai?: AICar; own?: Vehicle; kerb?: KerbCar } | null = null,
      bd = 1.9
    for (const v of this.parked) {
      const d = this.hullDist(v)
      if (!v.dead && d < bd) ((bd = d), (best = { own: v }))
    }
    for (const a of this.traffic.all()) {
      if (!a.v.group.visible || a.scripted || a.v.dead || a.v.hp <= 0 || a.v.speed > 8) continue
      const d = this.hullDist(a.v)
      if (d < bd) ((bd = d), (best = { ai: a }))
    }
    const k = this.world.kerbCars.closest(this.peds.hero.x, this.peds.hero.z, bd)
    if (k) best = { kerb: k.car }
    return best
  }
  private boardCar(t: { ai?: AICar; own?: Vehicle; kerb?: KerbCar }) {
    const old = this.player
    old.setLights(false)
    old.controls = { throttle: 0, brake: 0, steer: 0, handbrake: 1 }
    let v: Vehicle
    let out: (() => void) | null = null,
      sits = false
    if (t.own) {
      v = t.own
      this.parked.splice(this.parked.indexOf(v), 1)
      this.notify(v.spec.name + ' · araca bindin')
    } else if (t.kerb) {
      // a parked, locked car: hot-wired on the spot
      const c = t.kerb
      this.world.kerbCars.take(c)
      v = new Vehicle(SPECS[c.spec], 'player', c.color, true)
      v.place(c.x, c.z, c.psi, this.ctx)
      v.fuel = v.spec.tank * (0.2 + Math.random() * 0.6)
      this.scene.add(v.group)
      this.audio.punch(0.5)
      this.addHeat(0.4, 'Araç hırsızlığı')
      this.notify(`${v.spec.name} çaldın!`, 'bad')
    } else {
      const a = t.ai!
      const o = a.v
      v = new Vehicle(o.spec, 'player', a.color, true)
      v.place(o.x, o.z, o.psi, this.ctx)
      Object.assign(v, { hp: o.hp, fuel: o.spec.tank * (0.35 + Math.random() * 0.55), vx: o.vx * 0.4, vz: o.vz * 0.4 })
      this.scene.add(v.group)
      // the driver is pulled out and either runs or squares up
      const s = v.spec.width / 2 + 1
      const police = a.police
      const empty = a.hold
      this.traffic.remove(a)
      out = () => {
        const x = v.x + Math.cos(v.psi) * s - Math.sin(v.psi) * 1.1,
          z = v.z - Math.sin(v.psi) * s - Math.cos(v.psi) * 1.1
        if (!police) this.peds.eject(x, z, v.x, v.z, Math.random() < 0.3)
        else if (!empty) this.peds.addCop(x, z)
        this.audio.punch(0.8)
        this.addHeat(police ? 1.6 : 0.7, police ? 'Polis aracı çaldın' : 'Araç hırsızlığı')
        this.notify(`${o.spec.name} çaldın!`, 'bad')
      }
      sits = !police || !empty
    }
    // the number of lamps in the scene must not change: every material would be translated anew, and the picture stands still for a minute
    for (const l of old.model.headLights) l.visible = false
    for (const l of v.model.headLights) l.visible = true
    if (this.fare) this.cancelMission()
    if (!old.dead) this.parked.push(old)
    else this.scene.remove(old.group)
    while (this.parked.length > 3) this.scene.remove(this.parked.shift()!.group)
    this.player = v
    this.carId = v.spec.id
    this.traffic.obstacles = this.parked
    v.group.remove(...v.group.children.filter((c) => c.name === 'occupants'))
    v.occupants = populateCar(v.group, v.spec, Math.random, 0, true, sits ? undefined : this.look)
    this.hud.carName = v.spec.name
    this.combat.release()
    v.controls.handbrake = 1
    v.sync(0.016, this.ctx)
    const me = () => {
      v.group.remove(...v.group.children.filter((c) => c.name === 'occupants'))
      v.occupants = populateCar(v.group, v.spec, Math.random, 0, true, this.look)
      const d = v.occupants.getObjectByName('driver')
      if (d) d.visible = false
    }
    const b = this.board('in')
    if (!b) {
      out?.()
      me()
      return this.takeWheel()
    }
    b.pulls = sits
    if (sits)
      b.victim = () => {
        out?.()
        me()
      }
    else {
      out?.()
      me()
    }
    this.emit()
  }
  // ---------- getting in and out, and the small movements of every day (boarding.ts, rig.ts) ----------
  private door = new CarDoor()
  boarding: Boarding | null = null
  private doing: { k: Gesture; t: number; then: (() => void) | null; at: number; face: number | null } | null = null
  /** food bought over the counter: eaten once the player has turned away */
  private snack: PropName | null = null
  /** what is being eaten or drunk; one can walk meanwhile */
  private meal: { prop: PropName; t: number } | null = null
  private shopLife: Service | null = null
  private bagT = 0
  /** the goods go over the counter, from hand to hand */
  private handOver(s: Shop, prop: PropName, food: boolean, hex?: string) {
    const h = this.peds.hero
    if (!this.onFoot || this.inStand) return
    const sv = this.shopLife
    if (!sv) return
    const clerk = this.inShop ? sv.nearest(h.x, h.z) : this.peds.npcList.find((p) => p.active && p.shopId === s.id && Math.hypot(p.x - h.x, p.z - h.z) < 4.5)
    const got = () => {
      h.carry = prop
      h.carryHex = hex
      this.bagT = prop === 'poset' ? 75 : food ? 1e9 : prop === 'giysi' ? 1.5 : 20
    }
    this.meal = null
    if (!clerk) return got()
    sv.sell(clerk, prop, { hex, scan: !!this.inShop && ['market', 'pharmacy', 'clothes', 'fan'].includes(s.kind), over: got })
  }
  private leap = -1
  private shutting = 0

  private board(way: 'in' | 'out'): Boarding | null {
    const v = this.player
    const b = Boarding.make(way, v, this.door, {
      hero: this.peds.hero,
      move: (x, z, yaw, sp) => this.peds.moveHero(x, z, yaw, sp),
      blocked: (x, z) => this.ctx.buildings.insideAny(x, z, 0.35),
      sound: (shut) => this.audio.door(shut),
      step: () => this.audio.footstep(0.5, false),
    })
    if (b) {
      b.rate = this.heat >= 1 ? 1.45 : 1.1
      this.boarding = b
      this.shutting = 0
      this.doing = null
      this.combat.release()
    }
    return b
  }
  /** the end of the movement, or a cut to its end */
  private boarded() {
    const b = this.boarding
    if (!b) return
    this.boarding = null
    b.victim?.()
    this.peds.hero.rig = undefined
    if (b.way === 'in') {
      this.door.drop()
      this.takeWheel()
    } else this.shutting = this.door.angle
  }
  private dropBoarding() {
    this.boarding = null
    this.doing = null
    this.snack = null
    this.meal = null
    if (this.peds) this.peds.hero.carry = undefined
    this.leap = -1
    this.shutting = 0
    this.door.drop()
    if (this.peds) this.peds.hero.rig = this.peds.hero.hop = undefined
  }
  private takeWheel() {
    const v = this.player
    this.onFoot = false
    this.peds.removeHero()
    const d = v.occupants?.getObjectByName('driver')
    if (d) d.visible = true
    this.camDir.set(Math.sin(v.psi), 0, Math.cos(v.psi))
    this.orbit = this.orbitPitch = 0
    this.hud.foot = false
    this.emit()
  }
  /** a short movement first, then what it is for */
  private act(k: Gesture, then: (() => void) | null = null, at = 1, face: number | null = null) {
    if (this.doing || this.boarding) return
    this.combat.release()
    this.doing = { k, t: 0, then, at: LASTS[k] * at, face }
  }
  private bus: BusLine | null = null
  private get busy() {
    return !!this.boarding || !!this.bus?.riding || !!this.doing || !!this.saga?.dancing
  }
  private moves(dt: number) {
    const h = this.peds.hero
    const b = this.boarding
    h.aboard = !!b
    if (b) {
      if (h.down >= 0 || this.player.hp <= 0) {
        // shot or run over on the way: the car stays where it is
        b.victim?.()
        this.dropBoarding()
        return
      }
      h.gun = undefined
      b.update(dt)
      if (b.over || (b.free && this.footInput().mag > 0.3)) this.boarded()
    } else if (this.shutting > 0) {
      // left open: it falls shut by itself
      const was = this.shutting
      this.shutting = Math.max(0, was - dt * 2.6)
      this.door.angle = this.shutting
      if (this.shutting === 0) {
        if (was > 0.01) this.audio.door(true)
        this.door.drop()
      }
    } else this.door.drop()
    const a = this.doing
    if (a) {
      a.t += dt
      if (!this.onFoot || h.down >= 0) {
        this.doing = null
        h.rig = undefined
      } else {
        h.gun = undefined
        h.rig = gesture(a.k, Math.min(a.t, LASTS[a.k]))
        if (a.face !== null) h.yaw += Math.atan2(Math.sin(a.face - h.yaw), Math.cos(a.face - h.yaw)) * Math.min(1, 12 * dt)
        if (a.then && a.t >= a.at) {
          const f = a.then
          a.then = null
          f()
        }
        if (this.doing === a && a.t >= LASTS[a.k] && !this.hud.sleeping) {
          this.doing = null
          h.rig = undefined
        }
      }
    } else if (!b && h.rig) h.rig = undefined
    if (this.world.busStops.length) {
      this.bus ??= new BusLine({
        peds: this.peds,
        traffic: this.traffic,
        ctx: this.ctx,
        stops: this.world.busStops,
        sound: (k) => (k === 'card' ? this.audio.beep() : this.audio.air()),
        move: (x, y, z, yaw, speed) => {
          this.peds.moveHero(x, z, yaw, speed)
          h.y = y
        },
        jump: (s) => {
          const x = s.x + Math.sin(s.yaw) * 1.9,
            z = s.z + Math.cos(s.yaw) * 1.9
          this.orbit = 0
          this.camPos.set(x, this.ctx.hf.at(x, z) + 2, z)
          this.keys.clear()
        },
      })
      const q = this.onFoot ? h : this.player
      this.bus.update(dt, q.x, q.z, !this.inShop && !this.inHome && !this.inStand && !this.job)
    }
    ;(this.saga ??= this.makeSaga()).update(dt)
    this.vakit(dt)
    this.calgi(dt)
    if (!this.block && this.world.block) this.block = new Block(this.world.block, this.peds, this.audio.house)
    if (this.block) {
      const b = this.block
      if (!b.group.parent) this.scene.add(b.group)
      const q = this.onFoot ? this.peds.hero : this.player
      b.update(dt, q.x, q.z, this.onFoot ? this.footHold : 0, this.onFoot && !this.inHome && !this.inShop, this.sky.hour)
    }
    const sv = (this.shopLife ??= new Service(this.peds))
    sv.onBeep = () => this.audio.beep()
    sv.update(dt, h, !!this.shopOpen)
    if (this.snack && this.onFoot && !this.shopOpen && !this.busy && !sv.selling) {
      this.meal = { prop: this.snack, t: 0 }
      this.snack = null
      h.carry = undefined
    }
    if (h.gun && h.carry) h.carry = undefined
    if (h.carry && (this.bagT -= dt) < 0) h.carry = undefined
    const ml = this.meal
    if (sv.rig && !a && !b) h.rig = sv.rig
    else if (ml && !a && !b) {
      ml.t += dt
      const k = DRINKS.has(ml.prop) ? 'drink' : 'eat'
      if (ml.t > LASTS[k] || !this.onFoot || h.down >= 0 || h.gun || this.combat.aiming || h.punch !== undefined) this.meal = null
      else {
        h.rig = gesture(k, ml.t)
        h.rig.prop = ml.prop
      }
    }
    if (this.leap >= 0) {
      this.leap += dt
      const t = this.leap
      // knees, off the ground, and softly down again
      const g = newRig()
      const fly = Math.max(0, Math.min(1, (t - 0.14) / 0.52))
      const y = 4 * fly * (1 - fly) * 0.55
      const dip = Math.max(hump(0, 0.1, 0.12, 0.2, t), 0.8 * hump(0.62, 0.7, 0.74, 0.95, t))
      g.hip = { x: 0, y: 0.95 - 0.2 * dip, z: -0.05 * dip, w: Math.min(1, dip * 3) }
      const tuck = Math.sin(Math.PI * fly)
      const run = Math.min(1, h.move / 3)
      for (const i of [0, 1] as const) g.foot[i] = { x: i ? 0.1 : -0.1, y: 0.0785 + tuck * (i ? 0.16 : 0.26), z: 0.02 + tuck * run * (i ? 0.3 : -0.25), w: Math.max(Math.min(1, dip * 3), tuck) }
      for (const i of [0, 1] as const) g.hand[i] = { x: i ? 0.34 : -0.34, y: 1.0 + 0.3 * tuck, z: 0.25, w: tuck * 0.7 }
      g.lean = 0.3 * dip + 0.12 * tuck
      h.rig = g
      h.hop = { x: 0, y }
      if (fly >= 1 && t - dt < 0.66) this.audio.footstep(1, true)
      if (t > 0.95 || h.down >= 0) {
        this.leap = -1
        h.rig = h.hop = undefined
      }
    }
  }
  jump() {
    if (!this.onFoot || this.leap >= 0 || this.busy || this.inStand || this.hud.chat || this.hud.bell || this.hud.sleeping || this.shopOpen || this.pick || this.peds.hero.down >= 0) return
    this.leap = 0
  }

  private distTo(x: number, z: number) {
    const h = this.peds.hero
    return Math.hypot(h.x - x, h.z - z)
  }
  private nearHomeDoor() {
    const hm = this.world.home
    return !!hm && !this.inHome && !this.block?.on && this.distTo(hm.doorX, hm.doorZ) < 1.3
  }
  private shopRoom(): ShopInterior | null {
    const s = this.inShop
    if (!s) return null
    if (!(INTERIOR_KINDS as string[]).includes(s.kind)) return null
    const key = s.kind === 'mall' ? 'mall' : s.kind + '|' + s.n
    let r = this.shopRooms.get(key)
    if (!r) {
      const br = brandFor(s.n, s.kind)
      r = buildShopRoom(s.kind, { n: br.text ?? s.n, bg: s.bg ?? br.bg, fg: s.fg ?? br.fg, look: s.look })
      this.scene.add(r.group)
      this.shopRooms.set(key, r)
      // rooms are quick to build: keep the last few, let the rest go
      for (const [k, old] of this.shopRooms) {
        if (this.shopRooms.size <= 5) break
        if (k === 'mall' || k === key) continue
        this.scene.remove(old.group)
        old.group.traverse((q) => (q as THREE.Mesh).geometry?.dispose())
        this.shopRooms.delete(k)
      }
    }
    return r
  }
  private nearCounter() {
    const r = this.shopRoom()
    if (r?.counters) return !!this.mallCounter()
    return !!r && this.distTo(r.counterX, r.counterZ) < 2.0
  }
  /** the store counter the hero stands at inside a shopping mall */
  private mallCounter() {
    const r = this.shopRoom()
    if (!r?.counters) return null
    for (const k of r.counters) if (this.distTo(k.x, k.z) < 2.1) return k
    return null
  }
  /** a counter as a regular shop, so the normal buy screen can be reused */
  private mallShop(k: NonNullable<ReturnType<Game['mallCounter']>>): Shop {
    const b = k.brand
    return { id: this.inShop?.id ?? 0, n: b.n, kind: b.kind, look: b.look === 'tech' ? 'tech' : undefined, x: k.x, z: k.z, fuel: false, items: b.items, greet: b.greet, npc: { x: k.x, z: k.z, yaw: 0, name: 'Çalışan', role: b.role, shopId: 0, shirt: b.bg, coat: false, female: false, scarf: false, skin: 0, hair: 0 } }
  }
  private nearShopDoor() {
    const r = this.shopRoom()
    return !!r && this.distTo(r.doorX, r.doorZ) < 1.5
  }
  private enterShop(s: Shop) {
    this.inShop = s
    const r = this.shopRoom()
    if (!r) {
      this.inShop = null
      return this.openShop(s)
    }
    const h = this.peds.hero
    this.shopBack = { x: h.x, z: h.z, yaw: h.yaw }
    for (const o of this.shopRooms.values()) o.group.visible = o === r
    ;(this.shopLife ??= new Service(this.peds)).open(r.staff, r.visitors)
    this.peds.groundY = -0.18
    this.peds.moveHero(r.inX, r.inZ, Math.PI, 0)
    this.footYaw = Math.PI
    this.orbit = 0
    this.camPos.set(r.inX, 2.6, r.inZ + 0.8)
    this.keys.clear()
    this.notify(s.n + ' · içeri girdin')
  }
  // ---------- match day ----------
  private matchSpot(): 'gak' | 'mar' | 'gate' | '' {
    const h = this.peds.hero
    if (this.shopOpen || this.inHome || this.inShop) return ''
    return this.match.atGate(h.x, h.z) ? 'gate' : this.match.window(h.x, h.z)
  }
  private matchPrompt(): string {
    const m = this.match,
      s = this.matchSpot()
    if (!s) return ''
    if (!m.open) return m.next()
    if (s === 'gate') return m.ticket ? '[E] Tribüne gir' : 'Önce gişeden bilet al'
    if (m.ticket) return 'Biletin hazır · turnikeden içeri gir'
    return s === 'gak' ? '[E] Gakgoşlar tribünü · kale arkası ₺100' : '[E] Maraton tribünü ₺200'
  }
  private useMatch() {
    const m = this.match,
      s = this.matchSpot()
    if (!m.open || !s) return this.notify(m.next())
    if (s === 'gate') {
      const p = m.enter()
      if (!p) return this.notify('Önce gişeden bilet al', 'bad')
      this.inStand = true
      const q = m.hold(p.x, p.z)
      this.peds.groundY = q.y - 0.18
      this.footYaw = p.yaw
      this.orbit = 0
      this.orbitPitch = 0.1
      this.peds.moveHero(q.x, q.z, p.yaw, 0)
      this.camPos.set(q.x, q.y + 2, q.z)
      return this.notify(m.ticket === 'gak' ? 'Gakgoşlar tribünündesin · E: çık' : 'Maraton tribünündesin · E: çık', 'good')
    }
    if (m.ticket) return this.notify('Biletin zaten var · turnikeden gir')
    const pr = s === 'gak' ? 100 : 200
    if (this.money < pr) return this.notify(`Bilet için ₺${pr} gerekli`, 'bad')
    this.money -= pr
    m.ticket = s
    this.save()
    this.notify(`Bilet alındı · ${s === 'gak' ? 'Gakgoşlar tribünü' : 'Maraton'} · −₺${pr}`, 'good')
  }
  private leaveStand() {
    if (!this.inStand) return
    this.inStand = false
    this.match.freeHero(this.peds.hero)
    this.peds.groundY = null
    const g = this.match.gate()
    this.peds.moveHero(g.x, g.z, 0, 0)
    this.footYaw = 0
    this.orbit = this.orbitPitch = 0
    this.camPos.set(g.x, this.ctx.hf.at(g.x, g.z) + 2, g.z - 4)
  }
  private leaveShop() {
    if (!this.inShop) return
    this.inShop = null
    this.shopLife?.close()
    this.shopRooms.forEach((o) => (o.group.visible = false))
    this.peds.groundY = null
    this.peds.moveHero(this.shopBack.x, this.shopBack.z, this.shopBack.yaw, 0)
    this.footYaw = this.shopBack.yaw
    this.orbit = 0
    this.camPos.set(this.shopBack.x, this.ctx.hf.at(this.shopBack.x, this.shopBack.z) + 2, this.shopBack.z)
    this.keys.clear()
  }
  private nearBed() {
    const hm = this.world.home
    return !!hm && this.inHome && !this.job && !this.atKin && !this.inMosque && this.distTo(hm.bedX, hm.bedZ) < 2.0
  }
  private nearLeave() {
    const hm = this.world.home
    if (this.job && this.flat) return this.distTo(this.flat.outX, this.flat.outZ) < 1.2
    if (this.inMosque && this.hall) return this.distTo(this.hall.leaveX, this.hall.leaveZ) < 1.6
    if (this.atKin && this.kin) return this.distTo(this.kin.leaveX, this.kin.leaveZ) < 1.5
    return !!hm && this.inHome && this.distTo(hm.leaveX, hm.leaveZ) < 1.7
  }
  private enterHome(name = '') {
    this.stats.homeVisits++
    const hm = this.world.home
    if (!hm) return
    const h = this.peds.hero
    this.homeBack = name ? { x: h.x, z: h.z, yaw: h.yaw + Math.PI } : { x: hm.exitX, z: hm.exitZ, yaw: hm.exitYaw }
    this.inHome = true
    this.peds.groundY = 0
    hm.interior.visible = true
    this.peds.moveHero(hm.inX, hm.inZ, -Math.PI / 2, 0)
    this.footYaw = -Math.PI / 2
    this.orbit = 0
    this.camPos.set(h.x, 1.6, h.z)
    this.keys.clear()
    this.notify('Eve girdin · ' + (name || 'Kaya Apartmanı'))
  }
  private leaveHome() {
    if (this.job) return this.leaveFlat()
    const hm = this.world.home
    if (!hm) return
    this.inHome = false
    this.atKin = false
    if (this.inMosque) {
      this.inMosque = false
      this.hall?.leave()
      this.peds.hero.rig = undefined
      this.namaz = -1
    }
    this.kin?.leave()
    this.peds.indoor = []
    this.peds.groundY = null
    hm.interior.visible = false
    this.peds.moveHero(this.homeBack.x, this.homeBack.z, this.homeBack.yaw, 0)
    this.footYaw = this.homeBack.yaw
    this.orbit = 0
    const by = (this.homeBack as { y?: number }).y
    if (by !== undefined) {
      this.peds.groundY = by - 0.18
      this.block!.on = this.block!.inside = true
    }
    this.camPos.set(this.homeBack.x, (by ?? this.ctx.hf.at(this.homeBack.x, this.homeBack.z)) + 2, this.homeBack.z)
    this.keys.clear()
  }
  // ---------- mosques ----------
  private mosqueDoors: { n: string; x: number; z: number }[] | null = null
  /** the door of every mosque on the map, on the side of the street */
  private mosques() {
    return (this.mosqueDoors ??= this.world.data.pois.filter((p) => (p.k === 'place_of_worship' || p.m) && !/kilise|church|türbe/i.test(p.n)).map((p) => ({ n: p.n || 'Cami', ...(this.trade?.approach(p.x, p.z) ?? { x: p.x, z: p.z }) })))
  }
  private nearMosque() {
    if (this.inHome || this.inShop || this.inStand) return null
    const h = this.peds.hero
    return this.mosques().find((m) => Math.abs(m.x - h.x) < 6 && Math.abs(m.z - h.z) < 6 && Math.hypot(m.x - h.x, m.z - h.z) < 5) ?? null
  }
  private enterMosque(m: { n: string }) {
    const h = this.peds.hero
    if (!this.hall) {
      this.hall = new Mosque(this.peds)
      this.scene.add(this.hall.group)
    }
    const k = this.hall
    this.homeBack = { x: h.x, z: h.z, yaw: h.yaw + Math.PI }
    this.inHome = this.inMosque = true
    this.peds.groundY = 0
    this.peds.indoor = k.people
    k.enter(this.sky.hour)
    this.peds.moveHero(k.inX, k.inZ, Math.PI, 0)
    this.footYaw = Math.PI
    this.orbit = 0
    this.camPos.set(k.inX, 2.2, k.inZ + 0.8)
    this.keys.clear()
    const q = prayer(this.sky.hour)
    this.notify(`${m.n} · sıradaki vakit ${NAMAZ[q.next]} ${clock(TIMES[q.next])}`)
  }
  /** takes the free place in the row; with the congregation if it is about to begin */
  private startNamaz() {
    const k = this.hall
    if (!k || this.namaz >= 0) return
    if (!k.praying) k.begin()
    this.peds.moveHero(k.spot.x, k.spot.z, Math.PI, 0)
    this.namaz = 0
    this.keys.clear()
    this.footYaw = Math.PI
    this.orbit = 0.5
    this.orbitPitch = 0.25
  }
  private endNamaz(whole: boolean) {
    this.namaz = -1
    this.peds.hero.rig = undefined
    if (!whole) return
    this.career.s.energy = Math.min(100, this.career.s.energy + 15)
    this.combat.hp = Math.min(100, this.combat.hp + 20)
    this.notify(`${NAMAZ[prayer(this.sky.hour).now]} namazı kılındı · Allah kabul etsin`, 'good')
  }
  private ezanHour = -1
  private ezanT = 0
  /** the call from the minarets five times a day, and what happens in the hall */
  private venues: { x: number; z: number; r: number; hall: boolean }[] | null = null
  private calgiT = 0
  private calgiN = 0
  calgiAir = ''
  /** davul and zurna on the squares by day and before the wedding halls in the evening */
  private calgi(dt: number) {
    const w = this.world
    this.venues ??= [...w.plazas.map((p) => ({ x: p.x, z: p.z, r: p.r, hall: false })), ...w.data.pois.filter((p) => /düğün/i.test(p.n)).map((p) => ({ x: p.x, z: p.z, r: 16, hall: true }))]
    const h = this.sky.hour
    let vol = 0,
      id: Air['id'] = 'dik-halay'
    if (/düğün/i.test(this.inShop?.n ?? '')) vol = 0.5
    else if (!this.saga?.feasting && !this.inHome && !this.inShop && !this.inMosque && !this.inStand && this.ezanT <= 0) {
      const p = this.camera.position
      this.venues.forEach((v, i) => {
        if (v.hall ? h < 17 : h < 10 || h > 21 || Math.floor(h) % 3 === 2) return
        const d = Math.max(0, Math.hypot(v.x - p.x, v.z - p.z) - v.r)
        const q = d > 95 ? 0 : 0.34 * (1 - d / 95) ** 2 * (this.onFoot ? 1 : 0.5)
        if (q <= vol) return
        vol = q
        id = v.hall || (i + Math.floor(h / 3)) % 3 === 0 ? 'dik-halay' : (i + Math.floor(h / 3)) % 3 === 1 ? 'cayda-cira' : 'babos'
      })
    }
    if (vol < 0.01) {
      this.calgiAir = ''
      return
    }
    if (this.calgiAir !== id) {
      this.calgiAir = id
      this.calgiN = this.calgiT = 0
    }
    this.calgiT -= dt
    if (this.calgiT > 0) return
    this.calgiT = Math.max(0.02, this.calgiT + AIRS.find((a) => a.id === id)!.e)
    this.audio.davulZurna(this.calgiN++, vol, id)
  }
  private vakit(dt: number) {
    const h = this.sky.hour,
      was = this.ezanHour
    this.ezanHour = h
    if (was >= 0) {
      // not when the clock was moved by hand or a night was slept through
      const d = (h - was + 24) % 24
      const i = TIMES.findIndex((t) => (t - was + 24) % 24 <= d && d > 0 && d < 1)
      if (i >= 0) {
        this.ezanT = this.audio.ezan(i)
        const q = this.peds.hero,
          p = !this.onFoot ? this.player : this.inHome ? this.homeBack : this.inShop ? this.shopBack : q
        const m = this.mosques().reduce((a, b) => (Math.hypot(a.x - p.x, a.z - p.z) < Math.hypot(b.x - p.x, b.z - p.z) ? a : b))
        this.notify(`${NAMAZ[i]} ezanı okunuyor · en yakın cami: ${m.n}`)
      }
    }
    if (this.ezanT > 0) {
      this.ezanT -= dt
      const p = this.camera.position
      let d = 1e9
      for (const m of this.mosques()) d = Math.min(d, Math.hypot(m.x - p.x, m.z - p.z))
      this.audio.ezanLevel(this.inMosque ? 0.5 : this.inHome || this.inShop ? 0.12 : this.onFoot ? Math.max(0.05, Math.min(0.8, 45 / (d + 30))) : Math.max(0.02, Math.min(0.35, 20 / (d + 30))), this.inHome || !!this.inShop || !this.onFoot)
    }
    const k = this.hall
    if (!this.inMosque || !k) return
    k.update(dt, h, this.sky.night)
    if (this.namaz >= 0) {
      const H = this.peds.hero
      this.namaz = Math.max(0, k.t - 0.3)
      H.rig = this.namazRig
      H.y = 0
      pray(this.namazRig, k.t < 0 ? 2 : this.namaz)
      if (!k.praying || this.namaz >= PRAYER - 0.35) this.endNamaz(true)
    }
  }
  /** which bell at the front door */
  ring(who: 'home' | 'kin') {
    this.closeBell()
    const inside = this.block?.inside
    if (who === 'home') this.enterHome()
    else this.enterKin()
    // who came up the stairs also leaves by the door of the flat
    if (inside) this.homeBack = this.block!.back(who === 'home' ? HOME_FLOOR : KIN_FLOOR, 0)
  }
  /** a button in the cabin of the lift */
  liftTo(f: number) {
    this.block?.go(f)
  }
  closeBell() {
    if (!this.hud.bell) return
    this.hud.bell = false
    this.emit()
  }
  private enterKin() {
    const hm = this.world.home
    if (!hm) return
    if (!this.kin) {
      const [s, m] = grandparentsAtHome()
      this.kin = new KinHome(this.peds.person(s), this.peds.person(m))
      this.scene.add(this.kin.group)
    }
    const k = this.kin
    this.homeBack = { x: hm.exitX, z: hm.exitZ, yaw: hm.exitYaw }
    this.inHome = this.atKin = true
    this.peds.groundY = -0.18
    this.peds.indoor = k.people
    k.enter(this.sky.hour)
    this.peds.moveHero(k.inX, k.inZ, -Math.PI / 2, 0)
    this.footYaw = -Math.PI / 2
    this.orbit = 0
    this.camPos.set(k.inX, 2, k.inZ)
    this.keys.clear()
    this.audio.chime()
    if (asleep(this.sky.hour)) this.notify('Uyuyakalmışlar · sessizce yaklaş')
    else setTimeout(() => this.atKin && !this.hud.chat && this.sayOver(k.people[0], 'Hoş geldin yavrum! Geç otur.', 3.4), 900)
    this.emit()
  }

  // ---------- talking ----------
  /** words over a head; the lips and the hands go with them */
  private sayOver(p: Ped, text: string, secs: number) {
    if (this.hud.mode !== 'play') return
    this.bubbles ??= new Bubbles(this.canvas.parentElement ?? document.body)
    this.bubbles.say(p, text, secs)
    if (p.npc) p.talk = Math.max(p.talk ?? 0, secs * 0.7)
  }
  /** what somebody can know about the player and the city at this moment */
  private scene4(): Scene {
    const h = this.peds.hero,
      v = this.player
    const DIR = ['kuzey', 'kuzeydoğu', 'doğu', 'güneydoğu', 'güney', 'güneybatı', 'batı', 'kuzeybatı']
    return {
      hour: this.sky.hour,
      rain: this.sky.rain > 0.2 && this.sky.snowTarget < 0.2,
      snow: this.sky.snowTarget > 0.2,
      stars: this.hud.stars,
      money: this.money,
      hp: this.combat.hp,
      armed: !!h.gun,
      car: SPECS[this.carId].name,
      carHp: v.hp,
      fuel: v.fuel / v.spec.tank,
      electric: !v.spec.engineNote,
      district: this.hud.district,
      road: this.hud.road,
      flat: this.atKin,
      match: this.match.next(),
      folk: this.company.folk,
      mission: this.hud.mission?.name ?? '',
      find: (q) => {
        const x = this.atKin ? this.homeBack.x : h.x,
          z = this.atKin ? this.homeBack.z : h.z
        const l = this.searchPlaces(q)
        if (!l.length) return null
        // a name as it was said beats everything, then the nearest
        const key = Game.fold(q)
        const own = l.filter((p) => Game.fold(p.name) === key)
        const p = (own.length ? own : l).reduce((a, b) => (Math.hypot(b.x - x, b.z - z) < Math.hypot(a.x - x, a.z - z) ? b : a))
        // north is towards -z
        const a = Math.atan2(p.x - x, -(p.z - z))
        return { name: p.name, x: p.x, z: p.z, dist: Math.hypot(p.x - x, p.z - z), dir: DIR[(Math.round(a / (Math.PI / 4)) + 8) % 8] }
      },
    }
  }
  /** in the flat: is one of the two closer than the door? */
  private talkFirst(): Ped | null {
    const h = this.peds.hero,
      k = this.kin
    const t = k && this.peds.nearestTalker(h.x, h.z, 2.7, true)
    return t && Math.hypot(t.x - h.x, t.z - h.z) < this.distTo(k.leaveX, k.leaveZ) ? t : null
  }
  private mindOf(t: Ped): Mind {
    if (t.mind) return t.mind
    if (isPal(t.who)) return (t.mind = this.brain.mind({ female: t.female, name: t.name, role: t.role, pal: t.who }))
    const kin = t.old ? (t.name?.startsWith('Suna') ? 'suna' : t.name?.startsWith('Mehmet dede') ? 'mehmet' : undefined) : undefined
    const known = kin && this.kinMinds[kin]
    if (known) return (t.mind = known)
    const m = this.brain.mind({ female: t.female, old: t.old || t.gakgos, name: t.name, role: t.role, kin })
    // the same person at the window and in the flat
    if (kin) this.kinMinds[kin] = m
    t.name = m.name
    return (t.mind = m)
  }
  private openChat(t: Ped) {
    const m = this.mindOf(t)
    this.mate = t
    this.mind = m
    t.hold = true
    t.spoke = performance.now()
    this.keys.clear()
    if (this.locked) document.exitPointerLock()
    const h = this.peds.hero
    this.peds.moveHero(h.x, h.z, Math.atan2(t.x - h.x, t.z - h.z), 0)
    this.kinLines = []
    this.kinT = 22
    this.hud.chat = { name: m.name, role: t.who && !isPal(t.who) ? 'Seninle geziyor' : m.kin ? (this.atKin ? '' : '1. kat penceresinde') : t.role || m.job, log: [], quick: [], typing: false }
    this.hear(this.brain.hello(m, this.scene4()), 0)
  }
  /** the player says something */
  chatSay(text: string) {
    const c = this.hud.chat
    if (!c || c.typing || !this.mind) return
    const s = text.trim().slice(0, 120)
    if (!s) return
    c.log = [...c.log, { me: true, text: s }].slice(-30)
    this.peds.hero.talk = 1.2
    const m = this.mind
    const r = this.brain.hear(m, s, this.scene4())
    if (!r.look || !this.settings.lookUp || !navigator.onLine) return this.replyTo(s, r)
    // a question about the world: the answer comes from the encyclopedia, or it is admitted that nobody knows
    c.typing = true
    this.emit()
    void lookUp(r.look).then((f) => {
      if (this.hud.chat !== c || this.mind !== m) return
      this.replyTo(s, f ? this.brain.found(m, this.scene4(), r.look!, f) : r)
    })
  }
  private replyTo(s: string, r: ReturnType<Brain['hello']>) {
    if (!this.mind) return
    this.hear(r, 350 + Math.min(1100, r.text.length * 9) + Math.random() * 300)
    // the other of the two has ears as well
    const o = this.mind.kin && r.act?.t !== 'bye' ? this.kinPair().find((p) => p !== this.mate) : undefined
    if (o && !o.doze) this.kinLines = this.brain.overhear(this.mind, this.mindOf(o), s, this.scene4())
    this.kinT = 1.4 + Math.min(1.1, r.text.length * 0.009) + r.text.length * 0.02
  }
  private hear(r: ReturnType<Brain['hello']>, wait: number) {
    const c = this.hud.chat!
    const t = this.mate!
    const go = () => {
      // walked off or closed in the meantime
      if (this.hud.chat !== c || this.mate !== t) return
      c.typing = false
      c.log = [...c.log, { me: false, text: r.text, src: r.src }].slice(-30)
      c.quick = this.brain.quick(this.mind!, this.scene4())
      t.talk = Math.min(6, 1 + r.text.length * 0.045)
      this.deed(r.act, t)
      this.emit()
    }
    if (!wait) return go()
    c.typing = true
    this.emit()
    setTimeout(go, wait)
  }
  /** what the words lead to */
  private deed(a: ReturnType<Brain['hello']>['act'], t: Ped) {
    if (!a) return
    if (a.t === 'way') this.setWaypoint(a.p.x, a.p.z)
    else if (a.t === 'heal') {
      this.combat.hp = Math.min(100, this.combat.hp + a.v)
      this.notify(`${a.food} · canın +${a.v}`, 'good')
    } else if (a.t === 'money') {
      this.money += a.v
      this.notify(`Harçlık aldın · +₺${a.v}`, 'good')
      this.audio.chime()
      this.save()
    } else if (a.t === 'cheer') {
      t.cheer = true
      setTimeout(() => (t.cheer = false), 1500)
    } else if (a.t === 'bye') {
      const c = this.hud.chat
      setTimeout(() => this.hud.chat === c && this.closeChat(), 1700)
    } else if (a.t === 'come' || a.t === 'stay' || a.t === 'plan') {
      const id = t.who ?? (this.mind?.kin as Who | undefined)
      if (!id) return
      const c = this.hud.chat
      if (a.t === 'stay') {
        // the words are heard before they go
        setTimeout(() => {
          if (this.hud.chat === c) this.closeChat()
          this.company.part(id)
          this.notify(`${FOLK[id].name} eve döndü`)
        }, 1900)
        return
      }
      // whoever stood at the window or sits in the flat comes out with the player
      setTimeout(() => {
        if (this.hud.chat === c && !t.who) this.closeChat()
        this.company.join(id)
      }, t.who && this.company.of(id).state === 'with' ? 0 : 1500)
      if (a.t === 'plan') setTimeout(() => this.outing(a.what, a.p), 1600)
      else this.notify(`${FOLK[id].name} seninle geliyor`, 'good')
    }
  }
  /** the two of them, wherever they are now: in the flat or at the window */
  private kinPair(): Ped[] {
    if (this.atKin) return this.kin?.people ?? []
    if (this.peds.buddies.some((p) => p.old)) return this.peds.buddies.filter((p) => p.old)
    return this.peds.npcList.filter((p) => p.active && p.old && (p.name === 'Suna babaanne' || p.name === 'Mehmet dede'))
  }
  private kinLines: Line[] = []
  private read = 0
  /** left to themselves the two read a page of the encyclopedia now and then, and talk about it later */
  private study() {
    const now = performance.now()
    if (!this.settings.lookUp || !navigator.onLine || (this.read && now - this.read < 420000)) return
    this.read = now
    const what = this.brain.homework()
    if (what) void lookUp(what + ' nedir').then((f) => f && this.brain.learned.reads(what + ' nedir', f))
  }
  private kinT = 9
  /** they put a word in, or talk to each other when nobody asks them anything */
  private kinTalk(dt: number) {
    this.kinT -= dt
    const c = this.hud.chat
    if (this.kinT > 0 || c?.typing) return
    const two = this.kinPair(),
      h = this.peds.hero
    const mine = !!this.mind?.kin
    if (two.length < 2 || two.some((p) => p.doze) || (c && !mine) || !this.onFoot || (!this.atKin && Math.hypot(two[0].x - h.x, two[0].z - h.z) > 16)) {
      this.kinLines = []
      this.kinT = 4
      return
    }
    if (!this.kinLines.length) {
      this.kinLines = this.brain.pair(this.scene4(), !!c)
      this.study()
    }
    const l = this.kinLines.shift()!
    const p = isPal(l.kin) ? this.company.of(l.kin).p : two.find((q) => q.name!.startsWith(l.kin === 'suna' ? 'Suna' : 'Mehmet'))!
    const secs = 2.2 + l.text.length * 0.045
    this.sayOver(p, l.text, secs)
    if (this.kin && this.atKin) this.kin.pair = secs + 0.6
    if (c) {
      c.log = [...c.log, { me: false, text: l.text, who: p.name }].slice(-30)
      this.emit()
    }
    this.kinT = this.kinLines.length ? secs + 0.3 : (c ? 26 : 16) + Math.random() * 18
  }
  closeChat() {
    if (!this.hud.chat) return
    this.kinLines = []
    this.kinT = 10
    this.hud.chat = null
    if (this.mate) {
      this.mate.hold = false
      this.mate.talk = Math.min(this.mate.talk ?? 0, 0.6)
    }
    this.mate = this.mind = null
    this.emit()
  }
  /** once per picture: the talk ends when either of the two is gone */
  private people(dt: number, playing: boolean) {
    const k = this.kin,
      h = this.peds.hero
    if (this.atKin && k && playing) k.update(dt, this.sky.hour, this.sky.night, h.x, h.z)
    if (playing) this.kinTalk(dt)
    // nobody stands at the window while they are asleep or have the player with them
    const up = !this.atKin && !asleep(this.sky.hour)
    this.peds.atWindow((p) => up && !(this.company.of(p.female ? 'suna' : 'mehmet').state === 'with'))
    if (playing) this.together(dt)
    const t = this.mate
    if (t && (!this.onFoot || this.hud.overlay || !t.active || t.down >= 0 || t.mode || h.down >= 0 || Math.hypot(t.x - h.x, t.z - h.z) > (t.reach ?? 0) + 5)) this.closeChat()
    if ((h.talk ?? 0) > 0) h.talk = h.talk! - dt
    this.bubbles?.update(playing ? dt : 0, this.camera, this.canvas.clientWidth, this.canvas.clientHeight, playing)
  }

  // ---------- family and friends ----------
  private here(): Here {
    const kind = !this.onFoot ? 'car' : this.job ? 'out' : this.inStand ? 'stand' : this.atKin ? 'flat' : this.inHome || this.inShop ? 'room' : 'street'
    const key = kind === 'room' ? (this.inHome ? 'home' : 'shop' + this.inShop!.id) : kind
    return { kind, key, hour: this.sky.hour, rain: this.sky.rain > 0.2 && this.sky.snowTarget < 0.2, stars: this.hud.stars, match: this.match.next(), harput: /harput/i.test(this.hud.district), goals: this.match.game?.score[0] ?? 0, car: this.player, fare: !!this.farePax }
  }
  private together(dt: number) {
    const f = this.onFoot ? this.peds.hero : this.player,
      h = this.here(),
      c = this.company
    c.update(dt, h)
    const o = c.plan
    const r = c.check(dt, f.x, f.z, h)
    if (r === 'next' && o) {
      this.notify(`Sıradaki durak: ${o.name}`, 'mission')
      this.setWaypoint(o.x, o.z)
    } else if (r) this.outingDone()
  }
  private outingDone() {
    const c = this.company,
      o = c.plan
    if (!o) return
    c.plan = null
    if (o.what === 'ev') return
    this.stats.outings++
    const pay = o.what === 'mac' ? 300 : 200
    this.money += pay
    this.combat.hp = 100
    this.boost = Math.min(600, this.boost + 90)
    const who = c.party.map((q) => FOLK[q.id].name).join(', ')
    this.notify(`${who} ile ${{ mac: 'maç keyfi', harput: 'Harput gezisi', gez: 'şehir turu', yemek: 'yemek', yer: 'gezi', ev: '' }[o.what]} · keyfin yerinde, can 100 · +₺${pay}`, 'good')
    this.audio.chime()
    this.save()
  }
  /** "maça gidelim": marks the way and tells what to do */
  outing(what: Plan, p?: { name: string; x: number; z: number }) {
    const c = this.company
    if (!c.party.length) return
    const h = this.onFoot && !this.inHome && !this.inShop ? this.peds.hero : this.onFoot ? (this.inHome ? this.homeBack : this.shopBack) : this.player
    const near = (l: { name: string; x: number; z: number }[]) => l.sort((a, b) => Math.hypot(a.x - h.x, a.z - h.z) - Math.hypot(b.x - h.x, b.z - h.z))
    const find = (q: string) => this.searchPlaces(q)[0]
    let stops: { name: string; x: number; z: number }[] = []
    if (what === 'mac') stops = [{ name: 'Atatürk Stadyumu', ...this.match.office() }]
    else if (what === 'ev' && this.world.home) stops = [{ name: 'Kaya Apartmanı', x: this.world.home.doorX, z: this.world.home.doorZ }]
    else if (what === 'harput') stops = [find('harput kalesi') ?? find('harput')].filter(Boolean)
    else if (what === 'yemek') stops = near(this.world.shops.filter((s) => s.kind === 'restaurant').map((s) => ({ name: s.n, x: s.x, z: s.z }))).slice(0, 1)
    else if (what === 'yer' && p) stops = [p]
    else {
      const l = ['kultur park', 'firat universitesi', 'gazi caddesi', 'elazig muzesi', 'izzetpasa camii', 'harput kalesi', 'ulu cami', 'park 23', 'hazar golu'].map(find).filter(Boolean)
      stops = near(l).filter((q) => Math.hypot(q.x - h.x, q.z - h.z) > 150).slice(0, 4).sort(() => Math.random() - 0.5).slice(0, 2)
    }
    if (!stops.length) return this.notify('Oraya giden yol bulunamadı')
    const [a, ...next] = stops
    c.start({ what, name: a.name, x: a.x, z: a.z, next, t: 0 })
    this.setWaypoint(a.x, a.z)
    this.notify(what === 'mac' ? `Maça gidiyorsunuz · ${this.match.open ? 'gişeden bilet al, tribüne gir' : this.match.next()}` : what === 'yemek' ? `${a.name} · bir şeyler ısmarla, beraber yiyin` : what === 'ev' ? 'Eve dönüyorsunuz' : `${a.name} · haritada işaretli${next.length ? `, sonra ${next[0].name}` : ''}`, 'mission')
  }
  /** the page of the telephone */
  folkList() {
    return (['volkan', 'tuba', 'eymen', 'omer', 'egemen', 'ceyhun', 'suna', 'mehmet'] as Who[]).map((id) => ({ id, name: FOLK[id].name, rel: FOLK[id].rel, status: this.company.status(id, this.sky.hour), with: this.company.of(id).state === 'with', coming: this.company.of(id).coming > 0 }))
  }
  callFolk(id: Who) {
    const c = this.company
    if (c.of(id).state === 'with') {
      if (this.mate?.who === id) this.closeChat()
      c.part(id)
      this.notify(`${FOLK[id].name} eve döndü`)
    } else if (this.hud.stars > 1) this.notify('Peşinde polis varken kimse gelmek istemiyor', 'bad')
    else this.notify(c.call(id, this.sky.hour))
  }

  // ---------- burglary ----------
  private nearHouseDoor() {
    const h = this.peds.hero
    return this.world.doors.at(h.x, h.z, 1.7)
  }
  private startPick(door: HouseDoor) {
    if (door.robbed) return this.notify('Bu ev zaten boşaltılmış')
    this.pick = { door, t: 0, step: 0, miss: 0, lo: 0.4, w: 0.2 }
    this.hud.picking = true
    this.keys.clear()
    this.notify('Kilidi aç: iğne yeşildeyken E’ye bas · yürürsen vazgeçersin')
  }
  /** 0..1 position of the lock pick */
  pickPos() {
    return this.pick ? 0.5 - 0.5 * Math.cos(this.pick.t * (2.3 + this.pick.step * 0.75)) : 0
  }
  private tryPick() {
    const k = this.pick
    if (!k) return
    const p = this.pickPos()
    if (p >= k.lo && p <= k.lo + k.w) {
      k.step++
      this.audio.click(1.3)
      if (k.step >= 3) {
        this.stopPick()
        return this.enterFlat(k.door)
      }
      k.w = 0.2 - k.step * 0.04
      k.lo = 0.12 + Math.random() * (0.76 - k.w)
      k.t = 0
    } else {
      k.miss++
      this.audio.click(0.5)
      if (k.miss >= 3) {
        this.stopPick()
        this.addHeat(1, 'Komşular kapıyı zorladığını gördü')
      } else this.notify(`Maymuncuk kaydı · ${3 - k.miss} hakkın kaldı`, 'bad')
    }
  }
  private stopPick() {
    this.pick = null
    this.hud.picking = false
    this.emit()
  }
  private enterFlat(door: HouseDoor) {
    if (!this.flat) {
      this.flat = buildFlat()
      this.scene.add(this.flat.group)
    }
    const f = this.flat
    // a different haul every time
    for (const l of f.loot) l.mesh.visible = Math.random() < 0.72
    if (!f.loot.some((l) => l.mesh.visible)) f.loot[0].mesh.visible = true
    this.homeBack = { x: door.x + door.nx * 1.8, z: door.z + door.nz * 1.8, yaw: Math.atan2(door.nx, door.nz) }
    this.job = { door, noise: 0, time: 75, loud: 0, got: 0, value: 0 }
    door.robbed = true
    this.inHome = true
    this.peds.groundY = -0.18
    f.group.visible = true
    this.peds.moveHero(f.inX, f.inZ, Math.PI, 0)
    this.footYaw = Math.PI
    this.orbit = 0
    this.camPos.set(f.inX, 2, f.inZ + 1.5)
    this.keys.clear()
    this.notify('İçeridesin · ev sahibi uyuyor, koşma!')
  }
  private leaveFlat(paid = true) {
    const j = this.job
    if (!j) return
    this.job = null
    this.hud.job = null
    this.inHome = false
    this.peds.groundY = null
    if (this.flat) this.flat.group.visible = false
    this.peds.moveHero(this.homeBack.x, this.homeBack.z, this.homeBack.yaw, 0)
    this.footYaw = this.homeBack.yaw
    this.orbit = 0
    this.camPos.set(this.homeBack.x, this.ctx.hf.at(this.homeBack.x, this.homeBack.z) + 2, this.homeBack.z)
    this.keys.clear()
    // the haul turns into money on the spot; whoever is caught or carried off gets nothing
    if (j.value && paid) {
      this.money += j.value
      this.audio.chime()
      this.notify(`Soygun bitti · ${j.got} parça · +₺${j.value.toLocaleString('tr-TR')}`, 'good')
      this.save()
    } else this.notify(j.got ? 'Eşyaları geride bıraktın' : 'Eli boş çıktın', 'info')
  }
  private nearLoot(): Loot | null {
    if (!this.job || !this.flat) return null
    let best: Loot | null = null,
      bd = 1.25
    for (const l of this.flat.loot) {
      const d = this.distTo(l.x, l.z)
      if (l.mesh.visible && d < bd) {
        bd = d
        best = l
      }
    }
    return best
  }
  private takeLoot(l: Loot) {
    const j = this.job!
    l.mesh.visible = false
    j.got++
    j.value += l.v
    j.noise += 0.07
    this.notify(`${l.n} · ₺${l.v.toLocaleString('tr-TR')}`, 'good')
    this.audio.chime()
  }
  private crimeTick(dt: number) {
    if (this.pick) {
      this.pick.t += dt
      const h = this.peds.hero
      if (!this.onFoot || h.down >= 0 || h.move > 0.5) this.stopPick()
    }
    const j = this.job
    if (j) {
      const mv = this.peds.hero.move
      j.noise = clamp(j.noise + dt * (mv > 3.2 ? 0.3 : mv > 0.4 ? 0.035 : -0.06), 0, 1)
      j.time -= dt
      if (!j.loud && (j.noise >= 1 || j.time <= 0)) {
        j.loud = 0.001
        this.addHeat(2, j.noise >= 1 ? 'Ev sahibi uyandı, polisi aradı!' : 'Komşular polisi aradı!')
        this.notify('Yakalanmadan çık! Kapıya koş', 'bad')
        this.audio.horn(false)
      }
      if (j.loud) {
        j.loud += dt
        if (j.loud > 12) {
          this.addHeat(1, 'Ev sahibi seni dışarı kovaladı')
          this.leaveFlat()
        }
      }
      this.hud.job = this.job ? { noise: j.noise, time: Math.max(0, j.time), got: j.got, value: j.value } : null
    }
    // now and then somebody else is the burglar
    const x = this.onFoot ? this.peds.hero.x : this.player.x,
      z = this.onFoot ? this.peds.hero.z : this.player.z
    const t = this.thief
    if (t) {
      t.at.x = t.p.x
      t.at.z = t.p.z
      const d = Math.hypot(t.p.x - x, t.p.z - z)
      if (t.p.thief && t.p.active && (t.p.down >= 0 || (this.onFoot && !this.inHome && !this.inShop && d < 1.25))) {
        const r = 600 + Math.floor(Math.random() * 7) * 100
        t.p.thief = false
        if (t.p.down < 0) t.p.down = 0
        this.money += r
        this.thief = null
        this.notify(`Hırsızı yakaladın! Ev sahibinden ₺${r} ödül`, 'good')
        this.audio.chime()
        this.save()
      } else if (!t.p.thief || !t.p.active || d > 160) {
        t.p.thief = false
        this.thief = null
        this.notify('Hırsız kaçtı')
      }
    } else if (!this.inHome && !this.inShop && !this.shopOpen && this.heat < 1 && (this.onFoot || this.player.speed < 16)) {
      this.thiefT -= dt
      if (this.thiefT <= 0) {
        this.thiefT = 170 + Math.random() * 140
        const d = this.world.doors.random(x, z, 22, 75)
        const p = d && this.peds.burglar(d.x + d.nx * 1.6, d.z + d.nz * 1.6, d.x, d.z)
        if (p) {
          this.thief = { p, at: { x: p.x, z: p.z } }
          this.notify('İmdat, hırsız var! Kaçan hırsızı yakala (haritada kırmızı !)', 'bad')
          this.audio.horn(false)
        } else this.thiefT = 20
      }
    }
  }
  private sleep() {
    this.stats.sleeps++
    this.hud.sleeping = true
    this.keys.clear()
    this.emit()
    setTimeout(() => {
      this.career.sleep((31 - this.sky.hour) % 24)
      this.sky.setHour(7)
      this.heat = 0
      this.player.hp = Math.min(100, this.player.hp + 25)
      this.save()
      this.notify('İyi uyudun · saat 07:00 · aranma seviyesi sıfırlandı', 'good')
    }, 1200)
    setTimeout(() => {
      this.hud.sleeping = false
      this.emit()
    }, 2600)
  }

  private nearBusStop() {
    const h = this.peds.hero
    let best: (typeof this.world.busStops)[number] | null = null,
      bd = 4.6
    for (const s of this.world.busStops) {
      const d = Math.hypot(s.x - h.x, s.z - h.z)
      if (d < bd) {
        bd = d
        best = s
      }
    }
    return best
  }

  /** bus stop service: pay the fare and ride to the stop nearest your marked destination (or the next stop along) */
  private rideBus() {
    const from = this.nearBusStop()
    if (!from) return
    if (this.money < 5) return this.notify('Otobüs için ₺5 gerekli', 'bad')
    const goal = this.mission ?? this.waypoint
    let to: (typeof from) | null = null
    if (goal) {
      let bd = Infinity
      for (const s of this.world.busStops) {
        const d = Math.hypot(s.x - goal.x, s.z - goal.z)
        if (s !== from && d < bd) {
          bd = d
          to = s
        }
      }
      if (to && Math.hypot(from.x - goal.x, from.z - goal.z) - bd < 150) to = null
    }
    if (!to) {
      const c = this.world.busStops.filter((s) => s !== from && Math.hypot(s.x - from.x, s.z - from.z) > 350).sort((a, b) => Math.hypot(a.x - from.x, a.z - from.z) - Math.hypot(b.x - from.x, b.z - from.z))
      to = c[Math.floor(Math.random() * Math.min(3, c.length))] ?? null
    }
    if (!to) return this.notify('Bu hattın başka durağı yok')
    this.money -= 5
    const goalStop = to
    const line = this.bus
    if (line && !line.waiting) {
      if (line.call(from, goalStop, () => {
        this.footYaw = goalStop.yaw + Math.PI
        this.notify(`${goalStop.n} durağında indin`, 'good')
      })) return this.notify(`${goalStop.n} otobüsü geliyor · ₺5 · beklemek istemezsen yine E`)
    } else if (line) {
      // in a hurry: straight there
      line.cancel()
      line.reset()
      this.money += 5
    }
    const fx = Math.sin(to.yaw),
      fz = Math.cos(to.yaw)
    const x = to.x + fx * 1.9,
      z = to.z + fz * 1.9
    this.peds.moveHero(x, z, to.yaw + Math.PI, 0)
    this.footYaw = to.yaw + Math.PI
    this.orbit = 0
    this.camPos.set(x, this.ctx.hf.at(x, z) + 2, z)
    this.keys.clear()
    this.notify(`Otobüsle ${to.n} durağına geldin · -₺5`, 'good')
  }

  private nearShop(): Shop | null {
    const h = this.peds.hero
    let best: Shop | null = null,
      bd = 3.6
    for (const s of this.world.shops) {
      let d = Math.hypot(s.x - h.x, s.z - h.z)
      if (s.poly) {
        // shopping malls: anywhere along the walls works, the main door already from the forecourt
        if (d > 260) continue
        d = d < 9 ? Math.min(d, 1) : d
        const p = s.poly
        for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
          const ex = p[i] - p[j],
            ez = p[i + 1] - p[j + 1]
          const t = clamp(((h.x - p[j]) * ex + (h.z - p[j + 1]) * ez) / (ex * ex + ez * ez || 1), 0, 1)
          d = Math.min(d, Math.hypot(h.x - p[j] - ex * t, h.z - p[j + 1] - ez * t))
        }
      } else if (d > 4) {
        // some points of the map data lie inside the building: the pavement in front of it counts too
        if (d > 40 || !this.trade || !this.world.bIndex.insideAny(s.x, s.z, 0.35)) continue
        const a = this.trade.approach(s.x, s.z)
        d = Math.hypot(a.x - h.x, a.z - h.z)
      }
      if (d < bd) {
        bd = d
        best = s
      }
    }
    if (best) return best
    // the chains under the apartment blocks
    const st = this.world.street.at(h.x, h.z, 2.3)
    if (!st) return null
    const hd = this.nearHouseDoor()
    return hd && Math.hypot(hd.x + hd.nx * 0.9 - h.x, hd.z + hd.nz * 0.9 - h.z) < st.d ? null : st.shop
  }
  /** do I work in this shop? any branch of the same house will do */
  private employedAt(s: Shop | null) {
    const n = this.career.s.job?.site.n.toLocaleLowerCase('tr-TR')
    return !!n && !!s && (s.n.toLocaleLowerCase('tr-TR') === n || this.inShop?.n.toLocaleLowerCase('tr-TR') === n)
  }
  /** what the till offers besides goods: one's shift, or the job itself */
  private workItems(s: Shop): Item[] {
    const c = this.career
    const row = (id: string, n: string, d: string) => ({ id: 'work:' + id, n, d, p: 0, bank: true }) as unknown as Item
    if (s.id >= OWN) return []
    if (this.employedAt(s)) {
      const why = c.noShift()
      if (!why) return [row('shift', 'Vardiyaya başla', `${c.jobDef()!.ranks[c.s.job!.rank]} · burada çalışıyorsun`)]
      return [row('wait', 'Sabah mesaisini bekle', why)]
    }
    const ids = s.look === 'tech' ? ['teknodanisman'] : s.look === 'book' || s.look === 'sport' || s.look === 'beauty' ? ['satis'] : { market: ['kasiyer'], pharmacy: ['kalfa'], bakery: ['firinci'], cafe: ['garson'], restaurant: ['garson', 'asci'], bank: ['gise'], clothes: ['satis'], fan: ['satis'], fuel: ['pompaci'], garage: ['usta'] }[s.kind as string] ?? []
    return ids.map((id) => {
      const j = JOBS.find((q) => q.id === id)!
      return row('apply:' + id, `İş başvurusu yap · ${j.n}`, `Ayda net ₺${j.pay[c.startRank(j)].toLocaleString('tr-TR')} · kısa bir görüşme`)
    })
  }
  private awaitLesson() {
    this.career.skip((32.1 - this.sky.hour + 24) % 24)
    this.notify('Sabah oldu · ders başlıyor', 'good')
  }
  /** waits at the place of work for the morning */
  private awaitShift() {
    this.career.skip((30.1 - this.sky.hour + 24) % 24)
    this.notify('Sabah oldu · mesai başlıyor', 'good')
  }
  private workItem(s: Shop, id: string) {
    const c = this.career
    if (id === 'wait') {
      this.awaitShift()
      return this.shopView(s, 'Günaydın, hazırsan başlayalım.')
    }
    this.closeShop()
    if (id === 'shift') return c.shift()
    const j = JOBS.find((q) => q.id === id.slice(6))
    // indoors the hero stands in a room far outside the city: the address is the door they came in by
    const at = this.inShop ? (this.inShop.poly ? this.shopBack : this.inShop) : s
    if (j) c.apply(j, this.trade!.mend({ x: at.x, z: at.z, r: 5, n: s.n }, j.at))
  }
  private openShop(s: Shop) {
    const own = this.trade?.bizOf(s, this.career.s)
    if (own) return this.openWork('isletme:' + own.key)
    this.shopOpen = s
    this.keys.clear()
    const g = s.greet ?? GREET[s.kind]
    this.shopView(s, g[Math.floor(Math.random() * g.length)])
    this.audio.chime()
  }
  private shopView(s: Shop, greet: string) {
    this.hud.shop = {
      work: this.workItems(s),
      name: s.n,
      role: s.npc.role,
      npc: s.npc.name,
      greet,
      kind: s.kind,
      items:
        s.kind === 'garage'
          ? [
              { id: 'tab:cars', n: (this.garageTab === 'cars' ? '> ' : '') + 'Araç galerisi', d: 'Araç seç ve satın al', p: 0, bank: true },
              { id: 'tab:mods', n: (this.garageTab === 'mods' ? '> ' : '') + 'Modifiye atölyesi', d: `Şu an: ${SPECS[this.carId].name}`, p: 0, bank: true },
              ...(this.garageTab === 'mods'
                ? UPGRADES.map((u) => {
                    const m = this.curMods()
                    const maxed = !u.cycle && (m[u.key] as number) >= u.max
                    return { id: 'mod:' + u.key, n: `[${u.group}] ${u.name}`, d: `${u.desc} · ${stateOf(u, m)}`, p: maxed ? 0 : priceOf(u, m), bank: maxed }
                  })
                : PLAYER_CARS.map((id) => SPECS[id]).map((c) => ({ id: c.id, n: c.name + (this.carId === c.id ? ' · kullanımda' : ''), d: `${c.drive.toUpperCase()} · ${Math.round(c.torque)} Nm · ${c.mass} kg`, p: this.owned.includes(c.id) ? 0 : this.carPrice(c.id), bank: this.owned.includes(c.id) }))),
            ]
          : (s.items ?? CATALOG[s.kind]).map((i) => ({ id: i.id, n: i.n, d: i.d, p: i.p, bank: i.fx.t === 'bank' })),
      money: Math.round(this.money),
      bank: Math.round(this.bank),
    }
    this.emit()
  }
  closeShop() {
    this.shopOpen = null
    this.hud.shop = null
    this.emit()
  }
  carPrice(id: string) {
    const c = SPECS[id]
    return Math.round((c.torque * 18 + c.mass * 2.5 + (c.grip - 1) * 6000) / 500) * 500 + 1500
  }
  buyItem(id: string) {
    const s = this.shopOpen
    if (!s) return
    if (id.startsWith('work:')) return this.workItem(s, id.slice(5))
    if (s.kind === 'garage') {
      if (id.startsWith('tab:')) {
        this.garageTab = id === 'tab:mods' ? 'mods' : 'cars'
        return this.shopView(s, this.garageTab === 'mods' ? 'Hangi parçayı takalım?' : 'Hoş geldin, arabanı seç.')
      }
      if (id.startsWith('mod:')) {
        const u = UPGRADES.find((x) => 'mod:' + x.key === id)
        if (!u) return
        const m = this.curMods()
        if (!u.cycle && (m[u.key] as number) >= u.max) return this.shopView(s, 'Bu parça zaten en üst seviyede.')
        const pr = priceOf(u, m)
        if (this.money < pr) return this.shopView(s, 'Param yetmiyor, üzgünüm.')
        this.money -= pr
        Object.assign(m, u.cycle ? cycle(u, m) : { [u.key]: (m[u.key] as number) + 1 })
        const v = this.player
        const fr = v.fuel / v.spec.tank,
          hp = v.hp
        this.setCar(this.carId, { x: v.x, z: v.z, psi: v.psi })
        this.player.fuel = this.player.spec.tank * fr
        this.player.hp = hp
        this.audio.chime()
        this.notify(`${u.name} · −₺${pr.toLocaleString('tr-TR')}`, 'good')
        this.save()
        return this.shopView(s, 'Güzel oldu, bir de arabanı gör!')
      }
      const c = SPECS[id]
      if (!c) return
      if (!this.owned.includes(id)) {
        const pr = this.carPrice(id)
        if (this.money < pr) return this.shopView(s, 'Param yetmiyor, üzgünüm.')
        this.money -= pr
        this.stats.carsBought++
        this.owned.push(id)
        this.notify(`${c.name} satın aldın · −₺${pr.toLocaleString('tr-TR')}`, 'good')
      }
      const ex = this.world.garageExits.get(s.id)
      if (ex) this.setCar(id, ex)
      this.shopView(s, 'İyi yolculuklar!')
      this.audio.chime()
      this.save()
      return
    }
    const it: Item | undefined = (s.items ?? CATALOG[s.kind]).find((i) => i.id === id)
    if (!it) return
    const fx = it.fx
    if (fx.t === 'bank') {
      if (fx.d > 0) {
        const amt = Math.min(fx.d, Math.floor(this.money))
        if (amt <= 0) return this.shopView(s, 'Yatıracak nakdin yok.')
        this.money -= amt
        this.bank += amt
        this.shopView(s, `₺${amt.toLocaleString('tr-TR')} hesabına yatırıldı.`)
      } else {
        const amt = Math.min(-fx.d, Math.floor(this.bank))
        if (amt <= 0) return this.shopView(s, 'Hesabında para yok.')
        this.bank -= amt
        this.money += amt
        this.shopView(s, `₺${amt.toLocaleString('tr-TR')} çektin.`)
      }
      this.audio.chime()
      this.save()
      return
    }
    if (this.money < it.p) return this.shopView(s, 'Param yetmiyor, üzgünüm.')
    this.money -= it.p
    this.stats.buys++
    const v = this.player
    let msg = `${it.n} aldın · −₺${it.p}`
    if (fx.t === 'boost') {
      this.boost = Math.min(600, this.boost + fx.s)
      msg = `${it.n} · hızlı koşu +${fx.s} sn`
    } else if (fx.t === 'fuel') {
      v.fuel = Math.min(v.spec.tank, v.fuel + fx.l)
      msg = `${it.n} · +${fx.l} L yakıt`
    } else if (fx.t === 'repair') {
      v.hp = Math.min(100, v.hp + fx.hp)
      msg = `${it.n} · araç +%${fx.hp} onarıldı`
    } else if (fx.t === 'shirt') {
      this.setLook({ shirt: fx.c, kit: undefined })
      msg = `${it.n} giydin · yeni görünüm`
    } else if (fx.t === 'kit') {
      this.setLook({ shirt: KIT_SLEEVE[fx.k], kit: fx.k })
      msg = `${it.n} giydin · haydi Elazığspor!`
    } else if (fx.t === 'food') {
      this.boost = Math.min(600, this.boost + fx.s)
      this.combat.hp = Math.min(100, this.combat.hp + fx.hp)
      this.snack = propOf(it.id, it.n, s.kind)
      msg = `${it.n} · afiyet olsun! can +${fx.hp}, hızlı koşu +${fx.s} sn`
    } else if (fx.t === 'time') {
      this.career.skip(fx.h)
      msg = `${it.n} · ${fx.h} saat geçti`
    } else if (fx.t === 'heat') {
      this.heat = Math.max(0, this.heat - fx.d)
      msg = `${it.n} · arananlık seviyesi düştü`
    } else if (fx.t === 'weapon' || fx.t === 'ammo') {
      const w = WEAPONS[fx.id]
      if (fx.t === 'weapon') this.combat.give(fx.id, w.pack)
      else this.combat.ammo[fx.id] += w.pack
      msg = fx.t === 'weapon' ? `${w.n} aldın · ${w.pack} mermi` : `${w.n} · +${w.pack} mermi`
    } else if (fx.t === 'armor') {
      this.combat.armor = 100
      msg = 'Çelik yelek giydin'
    } else if (fx.t === 'heal') {
      this.combat.hp = 100
      msg = 'Canın tamamen doldu'
    } else if (fx.t === 'none') msg = fx.msg
    if (s.kind !== 'bank' && s.kind !== 'fuel' && fx.t !== 'time') {
      const edible = fx.t === 'food' || fx.t === 'boost'
      if (fx.t === 'boost') this.snack = propOf(it.id, it.n, s.kind)
      this.handOver(s, edible ? this.snack! : propOf(it.id, it.n, s.kind), edible, fx.t === 'shirt' ? fx.c : fx.t === 'kit' ? '#7a1a32' : undefined)
    }
    this.notify(msg, 'good')
    if (fx.t === 'food' && this.company.party.length) this.saga?.meal()
    if (fx.t === 'food' && this.company.ate(s)) {
      // father and mother do not let anybody else pay
      if (this.company.party.some((q) => q.id === 'volkan' || q.id === 'tuba')) {
        this.money += it.p
        this.notify(`${it.n} · hesabı ${FOLK[this.company.party.find((q) => q.id === 'volkan' || q.id === 'tuba')!.id].name} ödedi, afiyet olsun!`, 'good')
      }
      if (this.company.plan?.what === 'yemek') setTimeout(() => this.outingDone(), 2500)
    }
    this.shopView(s, 'Teşekkürler, yine bekleriz!')
    this.audio.chime()
    this.save()
  }
  private talkTo(own = false): boolean {
    const h = this.peds.hero
    const t = this.peds.nearestTalker(h.x, h.z, 2.7, own)
    if (!t) return false
    this.stats.talks++
    this.openChat(t)
    return true
  }

  toggleFoot() {
    if (this.hud.mode !== 'play' || this.hud.overlay) return
    if (this.shopOpen) return this.closeShop()
    if (this.hud.chat) return this.closeChat()
    if (this.hud.bell) return this.closeBell()
    if (this.hud.sleeping) return
    if (this.boarding) return this.boarded() // a second press: no time for all that
    if (this.doing || this.leap >= 0) return
    if (this.pick) return this.tryPick()
    if (this.saga?.press()) return
    if (this.onFoot && this.block?.on) {
      const p = this.block.press((s) => this.notify(s), (who) => this.ring(who))
      if (p) return this.act(p.hand, p.then, p.hand === 'pat' ? 0.45 : 0.75, p.yaw)
      if (this.block.riding) return
    }
    if (this.onFoot && this.inShop) {
      if (this.nearCounter()) {
        const mc = this.mallCounter()
        return this.openShop(mc ? this.mallShop(mc) : this.inShop)
      }
      if (this.nearShopDoor()) return this.act('door', () => this.leaveShop(), 0.7, 0)
      return void this.talkTo(true)
    }
    if (this.onFoot && this.inMosque) {
      if (this.namaz >= 0) return this.endNamaz(false)
      if (this.nearLeave()) return this.act('door', () => this.leaveHome(), 0.7)
      if (this.peds.hero.z < HALL.z + 4) return this.startNamaz()
      return void this.talkTo(true)
    }
    if (this.onFoot && this.inHome) {
      const lt = this.nearLoot()
      if (lt) return this.act('pickup', () => this.takeLoot(lt), 0.5, Math.atan2(lt.x - this.peds.hero.x, lt.z - this.peds.hero.z))
      if (this.nearBed()) return this.act('sit', () => this.sleep(), 0.6)
      if (this.atKin && this.talkFirst()) return void this.talkTo(true)
      if (this.nearLeave()) return this.job ? this.leaveHome() : this.act('door', () => this.leaveHome(), 0.7)
      if (!this.job) this.talkTo(true)
      return
    }
    if (this.onFoot && this.inStand) return this.leaveStand()
    if (this.onFoot && this.nearHomeDoor()) {
      this.hud.bell = true
      this.keys.clear()
      if (this.locked) document.exitPointerLock()
      return this.emit()
    }
    if (this.onFoot && this.matchSpot()) return this.useMatch()
    const ws = this.workSpot()
    if (ws) return ws.go()
    if (this.onFoot) {
      const ms = this.nearCar() ? null : this.nearMosque()
      if (ms) return this.act('door', () => this.enterMosque(ms), 0.7)
      const sh = this.nearShop()
      if (sh && !this.atCar()) return (INTERIOR_KINDS as string[]).includes(sh.kind) ? this.act('door', () => this.enterShop(sh), 0.7, Math.atan2(sh.x - this.peds.hero.x, sh.z - this.peds.hero.z)) : this.openShop(sh)
      if (!this.nearCar()) {
        const st = this.stealTarget()
        if (st) return this.boardCar(st)
        if (this.talkTo()) return
        if (this.nearBusStop()) return this.rideBus()
        const hd = this.nearHouseDoor()
        if (hd) return this.startPick(hd)
        if (this.talkTo(true)) return
      }
    }
    const v = this.player
    if (!this.onFoot) {
      if (v.speed > 5) {
        this.notify('Önce yavaşla ya da dur')
        return
      }
      // step out on the driver's side (left), fall back to the right
      const lx = Math.cos(v.psi),
        lz = -Math.sin(v.psi)
      let side = 1
      let hx = v.x + lx * (v.spec.width / 2 + 0.9),
        hz = v.z + lz * (v.spec.width / 2 + 0.9)
      if (this.ctx.buildings.insideAny(hx, hz, 0.5)) {
        side = -1
        hx = v.x - lx * (v.spec.width / 2 + 0.9)
        hz = v.z - lz * (v.spec.width / 2 + 0.9)
      }
      void side
      const b = this.board('out')
      this.onFoot = true
      this.orbit = this.orbitPitch = 0
      this.peds.spawnHero(hx, hz, v.psi)
      this.footYaw = v.psi
      if (b) b.update(0.001)
      const d = v.occupants?.getObjectByName('driver')
      if (d) d.visible = false
      v.controls.handbrake = 1
      this.audio.horn(false)
      this.notify('Araçtan indin · Q: silah değiştir')
    } else {
      if (!this.nearCar()) {
        this.notify('Araca yaklaş')
        return
      }
      if (!this.board('in')) this.takeWheel()
      this.notify('Araca biniyorsun')
      if (!this.boarding) return
    }
    this.hud.foot = this.onFoot
  }
  private footInput(): { mx: number; mz: number; mag: number; run: boolean } {
    const k = this.keys
    let f = (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0)
    let sd = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0)
    let run = k.has('ShiftLeft') || k.has('ShiftRight')
    if (this.touchActive && (Math.abs(this.touch.mx) > 0.05 || Math.abs(this.touch.my) > 0.05)) {
      f = this.touch.my
      sd = this.touch.mx
      run = Math.hypot(f, sd) > 0.85
    }
    const l = Math.hypot(f, sd)
    if (l > 1) {
      f /= l
      sd /= l
    }
    // camera-relative: forward = footYaw, right = (-cos, sin)
    const y = this.footYaw + this.orbit
    const mx = Math.sin(y) * f - Math.cos(y) * sd
    const mz = Math.cos(y) * f + Math.sin(y) * sd
    return { mx, mz, mag: Math.min(1, l), run }
  }
  private stepHero(h: number) {
    const hero = this.peds.hero
    if (!hero.active) return
    if (hero.down >= 0 || this.boarding || this.bus?.riding || this.saga?.dancing) return
    if (this.doing || (hero.fell ?? 0) > 0.25 || this.shopOpen || this.hud.chat || this.hud.bell) {
      this.peds.moveHero(hero.x, hero.z, null, 0)
      return
    }
    if (this.hud.sleeping || this.namaz >= 0) {
      this.peds.moveHero(hero.x, hero.z, null, 0)
      return
    }
    const inp = this.footInput()
    const fast = this.boost > 0
    const aiming = this.combat.aiming
    // a shop is a small room: no running into the shelves
    if (this.inShop && this.inShop.kind !== 'mall') inp.run = false
    const sp = inp.mag > 0.02 ? aiming ? 2.1 * Math.max(0.5, inp.mag) : (inp.run ? (fast ? 7.8 : 5.6) : fast ? 2.9 : 2.3) * (inp.run ? 1 : Math.max(0.5, inp.mag)) : 0
    let x = hero.x,
      z = hero.z
    let yaw: number | null = null
    if (sp > 0) {
      x += (inp.mx / Math.max(0.001, Math.hypot(inp.mx, inp.mz))) * sp * h
      z += (inp.mz / Math.max(0.001, Math.hypot(inp.mx, inp.mz))) * sp * h
      const target = Math.atan2(inp.mx, inp.mz)
      let d = target - hero.yaw
      d = Math.atan2(Math.sin(d), Math.cos(d))
      yaw = hero.yaw + d * Math.min(1, 14 * h)
    }
    if (aiming || (this.footFP && !this.inShop && !this.inHome)) {
      const want = this.footYaw + this.orbit
      yaw = hero.yaw + Math.atan2(Math.sin(want - hero.yaw), Math.cos(want - hero.yaw)) * Math.min(1, 22 * h)
    }
    if (this.inStand) {
      const q = this.match.hold(x, z)
      this.peds.groundY = q.y - 0.18
      this.peds.moveHero(q.x, q.z, yaw, sp)
      this.match.hero(hero, sp > 0.3)
      this.footHold = sp
      return
    }
    const bl = !this.inHome && !this.inShop ? this.block?.step(hero.x, hero.z, x, z) : null
    if (bl) {
      x = bl.x
      z = bl.z
      this.peds.groundY = Number.isNaN(bl.y) ? null : bl.y - 0.18
    } else {
      if (!this.inHome && !this.inShop) this.peds.groundY = null
      ;[x, z] = this.passable(hero.x, hero.z, x, z)
    }
    this.peds.moveHero(x, z, yaw, sp)
    this.footHold = sp
  }
  /** a step from (px, pz) to (x, z) as far as walls, furniture, cars and posts allow it */
  private passable(px: number, pz: number, x: number, z: number): [number, number] {
    if (this.inShop?.kind === 'mall') {
      const M = MALL_IN
      x = clamp(x, M.x - M.hw + 0.4, M.x + M.hw - 0.4)
      z = clamp(z, M.z - M.hd + 0.4, M.z + M.hd - 0.5)
      // inside a store bay the partitions keep you in that bay; the corridor is open
      if (Math.abs(px - M.x) > M.cw + 0.2) {
        const bi = Math.floor((pz - (M.z - M.hd)) / M.bay)
        const lo = M.z - M.hd + bi * M.bay + 0.45,
          hi = M.z - M.hd + (bi + 1) * M.bay - 0.45
        z = clamp(z, lo, hi)
      }
      return [x, z]
    }
    if (this.inShop) {
      x = clamp(x, SHOP_IN.x - SHOP_IN.hw + 0.35, SHOP_IN.x + SHOP_IN.hw - 0.35)
      z = clamp(z, SHOP_IN.z - SHOP_IN.hd + 0.35, SHOP_IN.z + SHOP_IN.hd - 0.35)
      // counter is solid
      const cz = SHOP_IN.z - SHOP_IN.hd + 1.35
      if (Math.abs(x - SHOP_IN.x) < 1.75 && z < cz + 0.6) z = cz + 0.6
      if (this.shopLife) [x, z] = this.shopLife.push(x, z)
      return [x, z]
    }
    ;[x, z] = MatchDay.push(x, z)
    if (this.inHome) {
      const R = this.room()
      x = clamp(x, R.x - R.hw + 0.35, R.x + R.hw - 0.35)
      z = clamp(z, R.z - R.hd + 0.35, R.z + R.hd - 0.35)
      if (this.job) {
        // the partition only opens at its doorway; heavy furniture is solid
        const wx = FLAT.x + FLAT.wall
        const open = z > FLAT.z + FLAT.gap0 + 0.25 && z < FLAT.z + FLAT.gap1 - 0.25
        if (!open && (px - wx) * (x - wx) <= 0) x = px
        if (!open && Math.abs(x - wx) < 0.32) x = wx + Math.sign(px - wx || 1) * 0.32
      }
      if (this.job || this.atKin || this.inMosque)
        for (const [bx, bz, bw, bd] of this.job ? FLAT_SOLID : this.inMosque ? HALL_SOLID : KIN_SOLID) {
          const dx = x - R.x - bx,
            dz = z - R.z - bz
          const ox = bw / 2 + 0.28 - Math.abs(dx),
            oz = bd / 2 + 0.28 - Math.abs(dz)
          if (ox > 0 && oz > 0) {
            if (ox < oz) x += Math.sign(dx || 1) * ox
            else z += Math.sign(dz || 1) * oz
          }
        }
      return [x, z]
    }
    // walls
    for (let i = 0; i < 2; i++) {
      const hit = this.ctx.buildings.resolve(x, z, 0.38)
      if (!hit) break
      x += hit.nx * hit.depth
      z += hit.nz * hit.depth
    }
    // cars are solid too
    for (const v of [this.player, ...this.parked, ...this.traffic.all().map((a) => a.v)]) {
    if (!v.group.visible || Math.abs(v.x - x) > 9 || Math.abs(v.z - z) > 9 || (v.role !== 'player' && v.speed > 3)) continue
    const fx = Math.sin(v.psi),
      fz = Math.cos(v.psi)
    for (const off of v.offsets) {
      const cx = v.x + fx * off,
        cz = v.z + fz * off
      const dx = x - cx,
        dz = z - cz
      const dd = Math.hypot(dx, dz)
      const rr = v.radius + 0.4
      if (dd < rr && dd > 0.001) {
        x = cx + (dx / dd) * rr
        z = cz + (dz / dd) * rr
      }
    }
    }
    ;[x, z] = this.world.kerbCars.push(x, z, 0.32)
    for (const o of this.world.solids) {
      const dx = x - o.x,
        dz = z - o.z
      const d = Math.hypot(dx, dz)
      if (d < o.r + 0.3 && d > 0.001) {
        x = o.x + (dx / d) * (o.r + 0.3)
        z = o.z + (dz / d) * (o.r + 0.3)
      }
    }
    return [x, z]
  }

  // ---------- gameplay helpers ----------
  private flipCar() {
    const v = this.player
    const hf = this.ctx.hf
    v.y = hf.at(v.x, v.z) + 0.5
    v.vx *= 0.2
    v.vz *= 0.2
    v.omega = 0
    this.notify('Araç düzeltildi')
  }

  /** shoulder to shoulder with the supporters beside */
  linkArms() {
    if (!this.inStand) return
    const say = this.match.link()
    if (say) this.notify(say, this.match.arms ? 'good' : undefined)
    if (!this.match.arms) return
    const s = this.match.spot()
    this.peds.moveHero(s.x, s.z, s.yaw, 0)
    this.footYaw = s.yaw
  }
  service() {
    if (this.inStand) return this.linkArms()
    const v = this.player
    const stop = this.world.fuelStops.find((s) => Math.hypot(s.x - v.x, s.z - v.z) < 22)
    if (!stop || v.speed > 4) return
    const litres = v.spec.tank - v.fuel
    const repair = 100 - v.hp
    const cost = Math.round(litres * 46 + repair * 5)
    if (cost < 5) return this.notify(this.player.spec.engineNote ? 'Depo dolu, araç sağlam' : 'Batarya dolu, araç sağlam')
    if (this.money < cost) {
      const ratio = this.money / cost
      v.fuel += litres * ratio
      v.hp += repair * ratio
      this.notify('Param yetmedi · kısmi dolum', 'bad')
      this.money = 0
    } else {
      this.money -= cost
      v.fuel = v.spec.tank
      v.hp = 100
      this.notify(`${stop.name} · ${this.player.spec.engineNote ? 'yakıt' : 'hızlı şarj'} + onarım −₺${cost}`, 'good')
    }
    v.dead = false
    v.burning = 0
    this.audio.chime()
    this.save()
  }

  private pickDestination(): PoiData | null {
    const w = this.world
    const kinds = new Set(['restaurant', 'cafe', 'fast_food', 'hotel', 'university', 'hospital', 'supermarket', 'bakery', 'pharmacy', 'clothes', 'mall', 'bank', 'museum', 'fuel', 'school', 'college'])
    const cand = w.data.pois.filter((p) => kinds.has(p.k) && p.n.length > 2 && !p.m)
    for (let i = 0; i < 30; i++) {
      const p = cand[Math.floor(Math.random() * cand.length)]
      if (!p) return null
      const d = Math.hypot(p.x - this.player.x, p.z - this.player.z)
      if (d > 700 && d < 3200) return p
    }
    return cand[0] ?? null
  }

  refreshJobs() {
    const w = this.world
    const kinds = new Set(['restaurant', 'cafe', 'fast_food', 'hotel', 'university', 'hospital', 'supermarket', 'bakery', 'pharmacy', 'clothes', 'mall', 'bank', 'museum', 'fuel', 'school', 'college', 'fountain', 'attraction', 'castle'])
    const cand = w.data.pois.filter((p) => kinds.has(p.k) && p.n.length > 2 && !p.m)
    const out: Job[] = []
    const seen = new Set<string>()
    const verbs = ['Kurye', 'Taksi', 'Acil sipariş', 'Teslimat', 'VIP transfer']
    for (let i = 0; i < 400 && out.length < 6; i++) {
      const p = cand[Math.floor(Math.random() * cand.length)]
      if (!p || seen.has(p.n)) continue
      const d = Math.hypot(p.x - this.player.x, p.z - this.player.z)
      if (d < 500 || d > 3600) continue
      seen.add(p.n)
      out.push({ poi: p, label: verbs[out.length % verbs.length], dist: d, reward: Math.round(120 + d * 0.2), limit: Math.round(d * 1.3 / 11 + 40) })
    }
    // Martı TAG passenger requests
    const names = ['Ayşe', 'Mehmet', 'Elif', 'Can', 'Zeynep', 'Burak', 'Selin', 'Emre', 'Derya', 'Oğuz']
    for (let i = 0; i < 300 && out.filter((o) => o.fare).length < 4; i++) {
      const a = cand[Math.floor(Math.random() * cand.length)]
      const b = cand[Math.floor(Math.random() * cand.length)]
      if (!a || !b || a === b) continue
      const d1 = Math.hypot(a.x - this.player.x, a.z - this.player.z)
      const d2 = Math.hypot(a.x - b.x, a.z - b.z)
      if (d1 < 120 || d1 > 1400 || d2 < 800 || d2 > 3200) continue
      out.push({ fare: b, poi: a, label: `Martı TAG · ${names[i % names.length]}`, dist: d1, reward: Math.round(60 + d2 * 0.2), limit: Math.round((d1 + d2) * 1.3 / 11 + 40) })
    }
    out.sort((x, y) => (x.fare ? 1 : 0) - (y.fare ? 1 : 0) || x.dist - y.dist)
    this.jobs = out
    this.emit()
  }

  acceptJob(j: Job) {
    this.errand = null
    if (j.fare) {
      if (!['taxi', 'marti'].includes(this.carId) || this.onFoot) return this.notify('Taksi şoförlüğü için Martı TAG veya Taksi ile ol (Garaj)', 'bad')
      this.startMissionTo(j.poi, 'Yolcu al')
      if (this.mission) {
        this.mission.reward = 0
        this.fare = { phase: 'pick', drop: j.fare, who: j.label.split('· ')[1] ?? 'Yolcu' }
      }
      return
    }
    this.fare = null
    this.startMissionTo(j.poi, j.label)
  }

  newMission(): void {
    if (!this.jobs.length) this.refreshJobs()
    const j = this.jobs[Math.floor(Math.random() * this.jobs.length)]
    if (j) this.startMissionTo(j.poi, j.label)
  }

  startMissionTo(p: PoiData, verb: string) {
    const g = this.world.graph
    const to = g.nearest(p.x, p.z, 4, 80)
    const from = g.nearest(this.player.x, this.player.z, 4, 150)
    const path = g.path(from, to, 4)
    if (path.length < 2) return this.notify('Bu hedefe yol bulunamadı', 'bad')
    const len = g.pathLength(path)
    const limit = Math.round(len / 11 + 35)
    this.mission = { name: `${verb}: ${p.n}`, x: g.xs[to], z: g.zs[to], node: to, time: limit, limit, reward: Math.round(120 + len * 0.16) }
    this.waypoint = null
    this.gpsT = 0
    this.notify(`Yeni görev · ${p.n} (${(len / 1000).toFixed(1)} km)`, 'mission')
  }

  private borderCool = 0
  /** invisible wall a little inside the terrain data, so nobody drives off into the untextured void */
  private enforceWorldLimits(v: Vehicle, hero: { x: number; z: number }) {
    const b = this.world.data.bounds
    const M = 250
    const x0 = b.x0 + M,
      x1 = b.x1 - M,
      z0 = b.z0 + M,
      z1 = b.z1 - M
    let hit = false
    const lim = (o: { x: number; z: number }, veh?: Vehicle) => {
      const cx = clamp(o.x, x0, x1),
        cz = clamp(o.z, z0, z1)
      if (cx === o.x && cz === o.z) return
      hit = true
      if (veh) {
        if (cx !== o.x) veh.vx = Math.sign(veh.vx) === Math.sign(o.x - cx) ? -veh.vx * 0.2 : veh.vx
        if (cz !== o.z) veh.vz = Math.sign(veh.vz) === Math.sign(o.z - cz) ? -veh.vz * 0.2 : veh.vz
      }
      o.x = cx
      o.z = cz
    }
    lim(v, v)
    if (this.onFoot) lim(hero)
    // Hazar Gölü: wade into the shallows, but not out into open water
    const hf = this.world.hf
    if (hf.lake) {
      const keep = (o: { x: number; z: number }, maxIn: number, veh?: Vehicle) => {
        const s = hf.lakeDist(o.x, o.z)
        if (s <= maxIn) return
        const gx = hf.lakeDist(o.x + 2, o.z) - hf.lakeDist(o.x - 2, o.z),
          gz = hf.lakeDist(o.x, o.z + 2) - hf.lakeDist(o.x, o.z - 2)
        const gl = Math.hypot(gx, gz) || 1
        const nx = gx / gl,
          nz = gz / gl
        o.x -= nx * (s - maxIn)
        o.z -= nz * (s - maxIn)
        if (veh) {
          const vn = veh.vx * nx + veh.vz * nz
          if (vn > 0) {
            veh.vx -= nx * vn * 1.2
            veh.vz -= nz * vn * 1.2
          }
        }
        hit = true
      }
      keep(v, 45, v)
      if (this.onFoot) keep(hero, 14)
      // the rivers are deep and fast: only the edge can be waded
      const rv = hf.rivers
      const bank = (o: { x: number; z: number }, maxIn: number, veh?: Vehicle) => {
        if (!rv || rv.near(o.x, o.z).d <= maxIn || rv.deckAt(o.x, o.z) !== null) return
        const s = rv.near(o.x, o.z).d
        const gx = rv.near(o.x + 2, o.z).d - rv.near(o.x - 2, o.z).d,
          gz = rv.near(o.x, o.z + 2).d - rv.near(o.x, o.z - 2).d
        const gl = Math.hypot(gx, gz) || 1
        o.x -= (gx / gl) * Math.min(3, s - maxIn)
        o.z -= (gz / gl) * Math.min(3, s - maxIn)
        if (veh) {
          veh.vx *= 0.6
          veh.vz *= 0.6
        }
        if (this.borderCool <= 0) {
          this.borderCool = 4
          this.notify('Akıntı güçlü · nehrin ortasına girilmez', 'bad')
        }
      }
      bank(v, 6, v)
      if (this.onFoot) bank(hero, 3.5)
      if (hit && this.borderCool <= 0) {
        this.borderCool = 4
        this.notify('Hazar Gölü · daha derine gidilmez', 'bad')
        hit = false
      }
    }
    this.borderCool -= 1 / 60
    if (hit && this.borderCool <= 0) {
      this.borderCool = 4
      this.notify('Harita sınırı · burası Elazığ’ın sonu, geri dön', 'bad')
    }
  }

  private searchIdx: { name: string; key: string; kind: string; x: number; z: number; pri: number }[] | null = null
  private static fold(s: string) {
    return s.toLocaleLowerCase('tr').replace(/ç/g, 'c').replace(/ğ/g, 'g').replace(/ı/g, 'i').replace(/ö/g, 'o').replace(/ş/g, 's').replace(/ü/g, 'u').replace(/â/g, 'a').replace(/î/g, 'i').replace(/û/g, 'u').replace(/\u0307/g, '')
  }
  /** every named thing on the map: OSM places + POIs, hand-modelled landmarks (lakes, waterfalls, castles…) and districts */
  private buildSearchIndex() {
    const KIND: Record<string, string> = { nature: 'attraction', castle: 'castle', gate: 'attraction', culture: 'theatre', house_old: 'museum', mosque_old: 'place_of_worship', mosque_big: 'place_of_worship', church: 'place_of_worship', tomb: 'tomb', monument: 'attraction', station: 'platform', gov: 'government', office: 'government' }
    const out: { name: string; key: string; kind: string; x: number; z: number; pri: number }[] = []
    const seen = new Set<string>()
    const add = (name: string, kind: string, x: number, z: number, pri = 1) => {
      if (!name) return
      const key = Game.fold(name)
      const id = key + '|' + Math.round(x / 400) + '|' + Math.round(z / 400)
      if (seen.has(id)) return
      seen.add(id)
      out.push({ name, key, kind, x, z, pri })
    }
    const D = this.world.data
    for (const p of D.landmarks ?? []) add(p.n, KIND[p.a] ?? p.a, p.x, p.z, 0)
    for (const p of EXTRA_LANDMARKS) add(p.n, KIND[p.a] ?? p.a, p.x, p.z, 0)
    for (const l of this.world.landmarks) add(l.name, KIND[l.kind] ?? l.kind, l.x, l.z, 0)
    for (const p of D.districts ?? []) add(p.n + ' (ilçe)', 'town', p.x, p.z, 0)
    for (const p of D.places) add(p.k === 'village' ? p.n + ' Köyü' : p.n, 'place', p.x, p.z)
    for (const p of D.pois) add(p.n, p.k, p.x, p.z)
    // every street once, at the middle of its longest piece
    const st = new Map<string, { x: number; z: number; l: number; g: number }>()
    for (const r of D.roads) {
      if (!r.n || r.k) continue
      const m = (r.p.length >> 2) << 1
      const l = Math.hypot(r.p[r.p.length - 2] - r.p[0], r.p[r.p.length - 1] - r.p[1])
      const q = st.get(r.n)
      if (!q || q.l < l) st.set(r.n, { x: r.p[m], z: r.p[m + 1], l, g: r.g ?? 0 })
    }
    for (const [n, q] of st) add(n, 'street', q.x, q.z, q.g ? 3 : 1)
    for (const p of this.world.shops) if (p.kind === 'fan') add(p.n, 'shop', p.x, p.z, 0)
    if (this.world.home) add('Huzurlu Sokak No: 7 · Kaya Apartmanı', 'place', this.world.home.exitX, this.world.home.exitZ, 0)
    return out
  }

  searchPlaces(q: string): { name: string; kind: string; x: number; z: number; dist: number }[] {
    const t = Game.fold(q.trim())
    const v = this.player
    const idx = (this.searchIdx ??= this.buildSearchIndex())
    const words = t.split(/\s+/).filter(Boolean)
    const hits = idx
      .filter((p) => !words.length || words.every((w) => p.key.includes(w)))
      .map((p) => ({ name: p.name, kind: p.kind, x: p.x, z: p.z, dist: Math.hypot(p.x - v.x, p.z - v.z), pre: t && p.key.startsWith(t) ? 0 : 1, pri: p.pri }))
    // best-matching names first (prefix), then nearest
    hits.sort((a, b) => a.pri - b.pri || a.pre - b.pre || a.dist - b.dist)
    return hits.slice(0, 40).map(({ pre: _pre, pri: _pri, ...r }) => r)
  }

  pressHorn(on: boolean) {
    this.horn = on
    this.audio.horn(on)
  }
  /** first-person view on foot */
  private footFP = false
  /** clear, rain, snow, clear again */
  cycleWeather() {
    const s = this.sky
    const next = s.snowTarget > 0.2 ? 0 : s.rainTarget > 0.2 ? 2 : 1
    s.rainTarget = next === 1 ? 1 : 0
    s.snowTarget = next === 2 ? 1 : 0
    this.notify(['Hava açılıyor', 'Yağmur başlıyor', 'Kar başlıyor'][next])
  }
  cycleCamera() {
    if (this.onFoot) {
      this.footFP = !this.footFP
      this.orbitPitch = 0
    } else {
      this.camMode = (this.camMode + 1) % 6
      this.cineT = 99
      this.notify(`Kamera: ${['Takip', 'Sürücü', 'Uzak', 'Ön tampon', 'Alçak takip', 'Sinema 85 mm'][this.camMode]}`)
    }
  }
  cancelMissionPublic() {
    this.cancelMission()
  }
  flipCarPublic() {
    this.flipCar()
  }

  navigateTo(x: number, z: number) {
    this.setWaypoint(x, z)
  }

  setStation(n: number) {
    this.station = n
    this.audio.setStation(n)
    this.hud.radio = STATIONS[n]
    this.emit()
  }

  private computeSteps(path: number[]) {
    const g = this.world.graph
    const P: number[] = []
    for (const n of path) P.push(g.xs[n], g.zs[n])
    const steps: Step[] = []
    let acc = 0
    const total = P.length / 2
    for (let i = 1; i < total - 1; i++) {
      const ax = P[i * 2] - P[i * 2 - 2],
        az = P[i * 2 + 1] - P[i * 2 - 1],
        bx = P[i * 2 + 2] - P[i * 2],
        bz = P[i * 2 + 3] - P[i * 2 + 1]
      acc += Math.hypot(ax, az)
      const la = Math.hypot(ax, az),
        lb = Math.hypot(bx, bz)
      if (la < 0.5 || lb < 0.5) continue
      const ang = Math.atan2(ax * bz - az * bx, ax * bx + az * bz)
      if (Math.abs(ang) > 0.7) {
        const mx = P[i * 2] + bx * 0.5,
          mz = P[i * 2 + 1] + bz * 0.5
        const ri = this.ctx.roads.roadIdx(mx, mz, 8)
        const name = ri >= 0 ? (this.world.data.roads[ri].n ?? '') : ''
        const right = ang > 0
        steps.push({ text: `${Math.abs(ang) > 2.2 ? 'Keskin ' : ''}${right ? 'sağa' : 'sola'} dön${name ? ' · ' + name : ''}`, dist: acc, x: P[i * 2], z: P[i * 2 + 1], dir: right ? 'R' : 'L' })
        acc = 0
      }
    }
    if (total >= 2) {
      acc += Math.hypot(P[total * 2 - 2] - P[total * 2 - 4], P[total * 2 - 1] - P[total * 2 - 3])
      steps.push({ text: 'Hedefe ulaştın', dist: acc, x: P[total * 2 - 2], z: P[total * 2 - 1], dir: 'E' })
    }
    // merge consecutive nearly-adjacent turns (<12 m) into the later one
    this.steps = steps
    this.stepIdx = 0
  }

  private updateTurn() {
    const v = this.player
    const st = this.steps
    while (this.stepIdx < st.length - 1 && Math.hypot(st[this.stepIdx].x - v.x, st[this.stepIdx].z - v.z) < 16) this.stepIdx++
    const s = st[this.stepIdx]
    const tg = this.mission ?? this.waypoint
    if (!s && tg && this.gps.length === 0) {
      this.hud.turn = { text: 'Yol bağlantısı yok · hedefe doğru git', dist: Math.hypot(tg.x - v.x, tg.z - v.z), dir: 'S' }
      return
    }
    this.hud.turn = s ? { text: s.text, dist: Math.hypot(s.x - v.x, s.z - v.z), dir: s.dir } : null
  }

  private cancelMission() {
    this.fare = null
    this.errand = null
    this.dropPax()
    if (!this.mission && !this.waypoint) return
    this.mission = null
    this.waypoint = null
    this.gps = []
    this.marker.visible = false
    this.notify('Rota iptal edildi')
  }

  setWaypoint(x: number, z: number) {
    const g = this.world.graph
    let n = g.nearest(x, z, 4, 200)
    if (n < 0) n = g.nearest(x, z, 5, 600)
    this.waypoint = n >= 0 ? { x: g.xs[n], z: g.zs[n] } : { x, z }
    this.mission = null
    this.gpsT = 0
    this.notify('Hedef işaretlendi', 'mission')
  }

  private updateGps(dt: number) {
    const target = this.mission ?? this.waypoint
    this.marker.visible = !!target
    if (!target) {
      this.gps = []
      this.steps = []
      this.hud.turn = null
      this.gpsMesh.visible = false
      return
    }
    this.updateTurn()
    const t = this.sky ? performance.now() / 1000 : 0
    this.marker.position.set(target.x, this.ctx.hf.at(target.x, target.z), target.z)
    const pulse = 1 + Math.sin(t * 3) * 0.06
    this.marker.scale.set(pulse, 1, pulse)
    this.marker.children[0].rotation.y += dt * 1.5
    this.gpsT -= dt
    if (this.gpsT > 0) return
    this.gpsT = 2.5
    const g = this.world.graph
    // main roads first, then every street; the start and end snap to the closest road of any class
    const snap = (x: number, z: number) => {
      for (const [c, r] of [[4, 150], [5, 250], [5, 800]] as const) {
        const n = g.nearest(x, z, c, r)
        if (n >= 0) return n
      }
      return -1
    }
    const from = snap(this.player.x, this.player.z)
    const to = snap(target.x, target.z)
    let path = g.path(from, to, 4)
    if (path.length < 2) path = g.path(from, to, 5)
    if (path.length < 2) {
      // no road link (separate settlement / off the network): point the way instead of staying silent
      const d = Math.hypot(target.x - this.player.x, target.z - this.player.z)
      this.gps = []
      this.steps = []
      this.gpsMesh.visible = false
      this.hud.turn = { text: 'Yol bağlantısı yok · hedefe doğru git', dist: d, dir: 'S' }
      return
    }
    this.gps = []
    for (const n of path) this.gps.push(g.xs[n], g.zs[n])
    this.computeSteps(path)
    this.rebuildGpsMesh(path)
  }

  private makeMarker(): THREE.Group {
    const g = new THREE.Group()
    const ring = new THREE.Mesh(new THREE.TorusGeometry(9, 0.35, 8, 48).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffd23f', toneMapped: false }))
    ring.position.y = 0.6
    g.add(ring)
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(6, 6, 260, 24, 1, true).translate(0, 130, 0),
      new THREE.MeshBasicMaterial({ color: '#ffcf3a', transparent: true, opacity: 0.22, side: THREE.DoubleSide, forceSinglePass: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }),
    )
    g.add(beam)
    return g
  }

  private makeGps(): THREE.Mesh {
    const N = 360
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 2 * 3), 3).setUsage(THREE.DynamicDrawUsage))
    const idx: number[] = []
    for (let i = 0; i < N - 1; i++) idx.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3)
    geo.setIndex(idx)
    const m = new THREE.Mesh(
      geo,
      new THREE.MeshBasicMaterial({ color: '#2de2ff', transparent: true, opacity: 0.32, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 }),
    )
    m.frustumCulled = false
    m.visible = false
    m.renderOrder = 2
    return m
  }

  private rebuildGpsMesh(path: number[]) {
    const g = this.world.graph
    const hf = this.ctx.hf
    const pos = this.gpsMesh.geometry.attributes.position as THREE.BufferAttribute
    const pts: number[] = []
    // resample to ~6 m so the ribbon hugs the terrain; skip the part already behind the player
    let acc = 0
    const px = this.player.x,
      pz = this.player.z
    for (let i = 0; i + 1 < path.length && acc < 700; i++) {
      const x0 = g.xs[path[i]],
        z0 = g.zs[path[i]],
        x1 = g.xs[path[i + 1]],
        z1 = g.zs[path[i + 1]]
      const l = Math.hypot(x1 - x0, z1 - z0)
      const n = Math.max(1, Math.ceil(l / 6))
      for (let k = 0; k < n; k++) {
        const x = x0 + ((x1 - x0) * k) / n,
          z = z0 + ((z1 - z0) * k) / n
        if (pts.length === 0 && Math.hypot(x - px, z - pz) > 40 && i < 1) continue
        pts.push(x, z)
      }
      acc += l
    }
    const N = Math.min(pts.length / 2, 359)
    for (let i = 0; i < 360; i++) {
      const j = Math.min(i, N - 1)
      const j2 = Math.min(j + 1, N - 1)
      const j0 = Math.max(j - 1, 0)
      const x = pts[j * 2] ?? px,
        z = pts[j * 2 + 1] ?? pz
      let tx = (pts[j2 * 2] ?? x) - (pts[j0 * 2] ?? x),
        tz = (pts[j2 * 2 + 1] ?? z) - (pts[j0 * 2 + 1] ?? z)
      const l = Math.hypot(tx, tz) || 1
      tx /= l
      tz /= l
      const w = 0.8
      pos.setXYZ(i * 2, x - tz * w, hf.at(x - tz * w, z + tx * w) + 0.42, z + tx * w)
      pos.setXYZ(i * 2 + 1, x + tz * w, hf.at(x + tz * w, z - tx * w) + 0.42, z - tx * w)
    }
    pos.needsUpdate = true
    this.gpsMesh.visible = N > 1
    // on foot it lies lower, or it would wash over the shoes
    this.gpsMesh.position.y = this.onFoot ? -0.17 : 0
  }

  /** most knocks go unseen; now and then somebody rings the police. Never makes a chase that is on any worse. */
  private accident(chance: number, reason: string) {
    if (this.heat < 1 && Math.random() < chance) this.addHeat(1 - this.heat, reason)
  }
  private addHeat(amount: number, reason: string) {
    if (this.hud.overlay) return
    const before = Math.floor(this.heat)
    this.heat = Math.min(5.99, this.heat + amount)
    this.evade = 0
    if (Math.floor(this.heat) > before) {
      this.notify(`Aranıyorsun (${Math.floor(this.heat)}/5) · ${reason}`, 'bad')
      this.traffic.spawnPolice(this.onFoot ? this.peds.hero.x : this.player.x, this.onFoot ? this.peds.hero.z : this.player.z, Math.min(5, Math.floor(this.heat) + (Math.floor(this.heat) > 2 ? 1 : 0)))
    }
  }

  /** wake up outside the nearest hospital */
  private toHospital() {
    const h = this.peds.hero
    let bd = Infinity
    for (const p of this.world.data.pois) {
      if (p.k !== 'hospital') continue
      const d = Math.hypot(p.x - h.x, p.z - h.z)
      if (d < bd) {
        bd = d
        this.lastSafe = { x: p.x, z: p.z, psi: 0 }
      }
    }
  }
  private respawnPlayer(cost: number, msg: string) {
    this.dropBoarding()
    if (this.job) this.leaveFlat(false)
    if (this.inShop) this.leaveShop()
    this.leaveStand()
    this.onFoot = false
    this.hud.foot = false
    this.peds.removeHero()
    const drv = this.player.occupants?.getObjectByName('driver')
    if (drv) drv.visible = true
    this.money = Math.max(0, this.money - cost)
    const w = this.world
    const n = w.graph.nearest(this.lastSafe.x, this.lastSafe.z, 3, 500)
    const g = w.graph
    const e = g.adj[n].find((q) => q.c <= 3) ?? g.adj[n][0]
    const dx = g.xs[e.to] - g.xs[n],
      dz = g.zs[e.to] - g.zs[n]
    const l = Math.hypot(dx, dz) || 1
    this.player.place(g.xs[n] - (dz / l) * 1.8, g.zs[n] + (dx / l) * 1.8, Math.atan2(dx, dz), this.ctx)
    this.player.fuel = Math.max(this.player.fuel, this.player.spec.tank * 0.5)
    this.heat = 0
    this.traffic.clearPolice()
    if (this.player.model.dmg.dirty) this.player.model.dmg.repair()
    this.notify(msg, 'bad')
    this.save()
  }

  // ---------- frame ----------
  private frame() {
    const real = this.clock.getDelta()
    const dt = Math.min(real, 0.07)
    // a frame of half a second is a tab that was in the background, not a slow computer
    if (real < 0.5) {
      this.fpsAcc += real
      this.fpsN++
    }
    if (this.fpsAcc > 0.5) {
      this.hud.fps = Math.round(this.fpsN / this.fpsAcc)
      this.adaptRes(this.hud.fps)
      this.fpsAcc = 0
      this.fpsN = 0
    }
    const mode = this.hud.mode
    if (mode === 'loading' || this.warming) return
    const playing = mode === 'play'
    if (playing) {
      this.acc += dt
      const H = 1 / 90
      let n = 0
      while (this.acc >= H && n++ < 7) {
        this.physics(H)
        this.acc -= H
      }
      if (n >= 7) this.acc = 0
      // people walk once per picture, not once per physics step
      this.peds.eye.copy(this.camera.position)
      this.camera.getWorldDirection(this.peds.gaze)
      this.moves(dt)
      const f = this.onFoot ? this.peds.hero : this.player
      const md = this.peds.mood
      md.rain = this.sky.rain > 0.2 && this.sky.snowTarget < 0.2
      md.snow = this.sky.snowTarget > 0.2
      md.hour = this.sky.hour
      md.aim = this.onFoot && this.combat.aiming
      md.horn = this.horn
      this.peds.update(dt, f.x, f.z, this.player, this.traffic.all().map((x) => x.v).filter((x) => x.group.visible))
      this.gameplay(dt)
    }
    const v = this.player
    // visuals
    this.ctx.wet = this.sky.rain > 0.15 ? 1 : 0
    this.syncVisuals(dt, playing || mode === 'menu')
    if (this.boarding || this.shutting > 0) this.door.update()
    this.multi.update(dt)
    this.updateCamera(dt, mode)
    this.people(dt, playing)
    this.world.props.update(dt, performance.now() / 1000, this.sky.night, this.camera.position.x, this.camera.position.z, () => undefined)
    this.match.update(playing || mode === 'menu' ? dt : 0, this.sky.hour, this.sky.night, this.camera.position, playing)
    this.world.plazaUpdate(this.sky.night)
    this.world.busUpdate(this.sky.night)
    this.world.balconies.radius = { low: 0, medium: 90, high: 130, ultra: 170 }[this.settings.quality]
    this.world.balconies.update(this.camera.position)
    this.world.facades.radius = this.inShop || this.inHome ? 0 : { low: 70, medium: 110, high: 150, ultra: 150 }[this.settings.quality]
    this.world.facades.update(dt, this.onFoot ? this.peds.hero.x : v.x, this.onFoot ? this.peds.hero.z : v.z)
    this.world.doors.update(this.camera.position)
    this.world.street.radius = this.settings.quality === 'low' ? 45 : 75
    this.world.street.update(this.camera.position)
    this.world.kerbCars.radius = this.inShop || this.inHome ? 0 : { low: 55, medium: 100, high: 140, ultra: 200 }[this.settings.quality]
    this.world.kerbCars.update(this.camera.position)
    this.world.grass.radius = this.inShop || this.inHome ? 0 : { low: 14, medium: 30, high: 42, ultra: 56 }[this.settings.quality]
    this.world.grass.update(this.camera.position)
    this.world.kofteUpdate(dt, this.camera.position.x, this.camera.position.z, (x, y, z) => this.smoke.emit(x, y, z, (Math.random() - 0.5) * 0.25, 0.55 + Math.random() * 0.5, (Math.random() - 0.5) * 0.25, 0.16, 0.55, 2.2 + Math.random() * 1.6, 0.72, 0.71, 0.69, 0.2, 0.6, -0.15))
    updateLake(this.world.lake, this.world.hf, this.camera.position)
    this.world.parkUpdate(this.sky.night)
    this.world.lmUpdate(this.sky.night)
    this.world.shopUpdate(this.sky.night, this.onFoot ? this.peds.hero.x : this.player.x, this.onFoot ? this.peds.hero.z : this.player.z)
    if (this.hud.mode === 'play') animateFlags(this.world.flags, performance.now() / 1000)
    const scale = (this.renderer.domElement.height * 0.5) / Math.tan((this.camera.fov * Math.PI) / 360)
    if (mode !== 'pause') {
      this.smoke.update(dt, scale)
      this.updateDebris(dt)
      this.fire.update(dt, scale)
      if (!this.inShop && !this.inHome) this.splashes.update(dt, this.camera.position, [this.player, ...this.parked, ...this.traffic.all().map((a) => a.v)], this.peds.crowd(), this.onFoot ? this.peds.hero : null, scale)
    }
    const g = this.post.grade.uniforms
    g.uSpeed.value = damp(g.uSpeed.value, this.settings.motionFx ? clamp((v.speed * 3.6 - 60) / 160, 0, 1) : 0, 3, dt)
    g.uDamage.value = clamp(1 - v.hp / 40, 0, 1) * (0.7 + 0.3 * Math.sin(performance.now() / 180))
    g.uFlash.value = this.sky.flash * 0.6
    shared.uIn.value = this.inShop || this.inHome || this.block?.inside ? 1 : 0
    if (this.overhaul) this.overhaul.settings.grain = this.settings.grain ? 1 : 0
    this.graphics?.updateGraphics(dt, performance.now() / 1000, {
      paused: mode === 'pause',
      indoors: !!(this.inShop || this.inHome),
      quality: this.settings.quality,
      focus: this.onFoot ? this.tmp.set(this.peds.hero.x, this.peds.hero.y, this.peds.hero.z) : v.group.position,
      cars: [this.player, ...this.traffic.all().map((a) => a.v)],
    })
    // portrait screens: widen the vertical FOV so the horizontal view does not collapse to a keyhole
    const cam = this.camera
    const baseFov = cam.fov
    if (cam.aspect < 1) {
      cam.fov = Math.min(92, Math.max(baseFov, (2 * Math.atan(0.72 / cam.aspect) * 180) / Math.PI))
      cam.updateProjectionMatrix()
    }
    this.lamps.update(this.camera.position)
    this.streamer?.cull(cam, this.renderer.shadowMap.needsUpdate ? this.sky.shadows.frusta() : [], !this.inShop && !this.inHome && !this.block?.inside, this.traffic.cars.filter((a) => !a.v.model.headLights.length).map((a) => a.v.group), this.player.group)
    this.post.render(dt)
    this.streamer?.uncull()
    const q = this.settings.quality
    this.probe?.update(
      dt,
      this.onFoot ? this.tmp.set(this.peds.hero.x, this.peds.hero.y, this.peds.hero.z) : v.group.position,
      this.sky.hour,
      (q === 'high' || q === 'ultra') && this.strained < 1 && !isTouch() && !this.inShop && !this.inHome,
      (c) => this.streamer?.cull(c, []),
      () => this.streamer?.uncull(),
    )
    if (cam.fov !== baseFov) {
      cam.fov = baseFov
      cam.updateProjectionMatrix()
    }

    this.hudTimer += dt
    if (this.noticeT > 0) {
      this.noticeT -= dt
      if (this.noticeT <= 0) {
        this.hud.notice = null
        this.emit()
      }
    }
    if (this.hudTimer > 0.066) {
      this.hudTimer = 0
      this.fillHud()
      this.emit()
    }
  }

  private beat = 0
  private physics(h: number) {
    const v = this.player
    const { thr, brk, steer, hb } = this.readControls()
    const target = steer
    const rate = (Math.abs(target) > 0.01 ? 5.5 : 9) * (0.6 + 0.4 * this.settings.sens)
    this.steerIn = lerp(this.steerIn, target, 1 - Math.exp(-rate * h))
    v.controls.throttle = thr
    v.controls.brake = brk
    v.controls.steer = this.steerIn
    v.controls.handbrake = hb
    if (this.hud.overlay || v.hp <= 0) {
      v.controls.throttle = 0
      v.controls.brake = 0.4
      v.controls.steer = 0
    }
    if (this.onFoot) {
      v.controls.throttle = 0
      v.controls.brake = 0
      v.controls.steer = 0
      v.controls.handbrake = 1
      this.stepHero(h)
    }
    v.step(h, this.ctx)
    const hero = this.peds.hero
    this.enforceWorldLimits(v, hero)
    const focus = this.onFoot ? (Object.assign(Object.create(v), { x: hero.x, z: hero.z }) as Vehicle) : v
    this.traffic.update(h, focus, { chase: this.heat >= 1 })
    this.traffic.walkers = this.peds.crossers
    const ais = this.traffic.all()
    this.beat++
    for (const a of ais) {
      if (!a.v.group.visible || a.scripted) continue
      const d2 = (a.v.x - focus.x) ** 2 + (a.v.z - focus.z) ** 2
      // far off a car is a few pixels: half the steps of twice the length look the same
      if (a.police || d2 < 130 * 130) a.v.step(h, this.ctx)
      else if ((this.beat + a.turn) % 2 === 0) a.v.step(h * 2, this.ctx)
    }
    for (const p of this.parked) p.step(h, this.ctx)
    // a braked car holds on a slope instead of creeping
    for (const p of this.onFoot ? [v, ...this.parked] : this.parked)
      if (p.speed < 0.35) p.vx = p.vz = 0
    // collisions
    if (!this.onFoot) {
      this.multi.collide(v)
      const before = v.impact
      this.world.kerbCars.collide(v)
      if (v.impact > before && v.impact > 4 && this.impactCool <= 0) {
        this.impactCool = 0.8
        this.accident(0.04, 'Park halindeki araca çarptın')
      }
    }
    const live: Vehicle[] = [v, ...this.parked]
    for (const a of ais) if (a.v.group.visible) live.push(a.v)
    for (let i = 0; i < live.length; i++)
      for (let j = i + 1; j < live.length; j++) {
        if (collideVehicles(live[i], live[j])) {
          const a = live[i],
            b = live[j]
          if (a === v || b === v) {
            const o = a === v ? b : a
            if (this.impactCool <= 0 && Math.max(a.impact, b.impact) > 2.5) {
              this.impactCool = 0.8
              if (this.onFoot) void 0
              else if (o.role === 'police') v.speed > 8 && this.accident(0.25, 'Polise çarptın')
              else if (v.speed > 8 || o.speed > 6) this.accident(0.06, 'Kaza yaptın')
            }
          }
        }
      }
  }

  private gameplay(dt: number) {
    if (this.inStand && this.match.state === 'none') {
      this.leaveStand()
      this.notify('Tribünler boşaldı · stadyumdan çıktın')
    }
    this.crimeTick(dt)
    this.livelihood(dt)
    this.storyTick(dt)
    this.combat.update(dt)
    if (this.locked && (!this.onFoot || this.shopOpen || this.hud.chat || this.hud.bell)) document.exitPointerLock()
    if (!this.onFoot) this.stats.km += (Math.abs(this.player.speed) * dt) / 1000
    if (this.boost > 0) this.boost = Math.max(0, this.boost - dt)
    const v = this.player
    const w = this.world
    this.impactCool -= dt
    const rg = this.curMods().regen
    if (v.hp > 92 && v.model.dmg.dirty) v.model.dmg.repair()
    if (rg && v.hp > 0 && v.hp < 100) v.hp = Math.min(100, v.hp + dt * 0.35 * rg)
    // impacts -> damage, sound, sparks, shake
    for (const a of [v, ...this.traffic.all().map((x) => x.v)]) {
      if (a.impact > 0) {
        const imp = a.impact
        a.impact = 0
        const dmg = Math.max(0, imp - 3.2) * (a === v ? 2.6 : 3.4) * (a.spec.mass > 5000 ? 0.25 : 1)
        if (dmg > 0) a.damage(a === v ? dmg * this.armorK : dmg)
        if (imp > 2.2 && a.spec.mass < 5000) this.crash(a, imp)
        if (a === v) {
          this.audio.thud(Math.min(1, imp / 14))
          this.shake = Math.max(this.shake, Math.min(1, imp / 18))
          if (imp > 3) this.sparks(v, Math.min(30, imp * 2))
        } else if (imp > 4 && a.group.visible) {
          const d = Math.hypot(a.x - v.x, a.z - v.z)
          if (d < 60) this.audio.thud(Math.min(0.6, imp / 20) * (1 - d / 60))
          if (a.hp <= 0 && !a.dead) {
            a.dead = true
            if (!this.onFoot && d < 14) this.accident(0.2, 'Araç hurdaya döndü')
          }
        }
      }
      if (a.landed > 0 && a === v) {
        this.shake = Math.max(this.shake, Math.min(0.7, a.landed / 14))
        this.audio.thud(Math.min(0.8, a.landed / 14))
        a.landed = 0
      }
      a.landed = 0
      if (a.scrape > 3 && a === v && this.impactCool < 0.3 && a.speed > 2) this.sparks(v, 3)
      a.scrape = 0
    }
    // player death
    if (v.hp <= 0 && this.onFoot) {
      if (!v.dead) {
        this.explode(v)
        this.combat.blast(v.x, v.y + 0.8, v.z, 8, 110, v)
        this.notify('Aracın patladı · sokaktan bir araç al', 'bad')
      }
    } else if (v.hp <= 0 && !this.hud.overlay) {
      if (!v.dead) this.explode(v)
      this.hud.overlay = 'wasted'
      this.overlayT = 3.2
      this.respawnT = 3.2
      this.audio.thud(1)
      this.shake = 1
    }
    if (this.hud.overlay) {
      this.overlayT -= dt
      if (this.overlayT <= 0) {
        const o = this.hud.overlay
        this.hud.overlay = ''
        if (o === 'dead') this.toHospital()
        this.combat.revive()
        this.respawnPlayer(o === 'dead' ? 500 : o === 'wasted' ? 200 : Math.min(this.money, 350 + Math.floor(this.heat) * 150), o === 'dead' ? 'Hastaneden çıktın · −₺500' : o === 'wasted' ? 'Aracın patladı · −₺200 · yeni araç' : 'Yakalandın · ceza ödendi')
      }
    }
    // keep a last known good road position for respawns
    if (!v.offroad && v.speed > 1 && !v.airborne) {
      this.lastSafe.x = v.x
      this.lastSafe.z = v.z
    }
    // police & wanted
    if (this.heat > 0) {
      let nearest = 1e9
      const f = this.onFoot ? this.peds.hero : v
      for (const p of this.traffic.police) if (!p.v.dead) nearest = Math.min(nearest, Math.hypot(p.v.x - f.x, p.v.z - f.z))
      for (const p of this.peds.cops) if (p.active && p.down < 0) nearest = Math.min(nearest, Math.hypot(p.x - f.x, p.z - f.z))
      // reinforcements replace wrecked patrol cars
      this.traffic.police = this.traffic.police.filter((p) => {
        const gone = p.v.dead && p.wreckTime > 12 && Math.hypot(p.v.x - f.x, p.v.z - f.z) > 60
        if (gone) this.traffic.group.remove(p.v.group)
        return !gone
      })
      const want = Math.min(5, Math.floor(this.heat) + (this.heat >= 3 ? 1 : 0))
      if (this.heatCool <= 0 && this.traffic.police.filter((p) => !p.v.dead).length < want) {
        this.heatCool = 7
        this.traffic.spawnPolice(f.x, f.z, Math.min(9, this.traffic.police.length + 1))
      }
      const bustable = !this.onFoot && nearest < 7 && v.speed < 5 && this.heat < 3
      this.bustT = bustable ? this.bustT + dt : Math.max(0, this.bustT - dt * 0.5)
      if (this.bustT > 2.4 && !this.hud.overlay) {
        this.hud.overlay = 'busted'
        this.overlayT = 3
        this.bustT = 0
      }
      // after a mere accident they give up sooner
      const minor = this.heat < 2
      if (nearest > (minor ? 110 : 170)) this.evade += dt
      else this.evade = Math.max(0, this.evade - dt * 2)
      if (this.evade > (minor ? 5 : 9)) {
        const chased = this.heat >= 1
        this.heat = 0
        this.evade = 0
        this.traffic.clearPolice()
        if (chased) this.notify('Polisten kurtuldun', 'good')
      }
      this.sirenT = nearest
    } else this.sirenT = 1e9
    this.heatCool -= dt

    // mission
    if (this.mission) {
      this.mission.time -= dt
      const d = Math.hypot(this.mission.x - v.x, this.mission.z - v.z)
      if (this.fare && this.fare.phase === 'pick' && d < 18 && v.speed < 6) {
        const g = this.world.graph
        const to = g.nearest(this.fare.drop.x, this.fare.drop.z, 4, 80)
        const from = g.nearest(v.x, v.z, 4, 150)
        const path = g.path(from, to, 4)
        if (path.length > 1) {
          const len = g.pathLength(path)
          this.fare.phase = 'drop'
          this.dropPax()
          this.farePax = addPassenger(v.group, SPECS[this.carId], Math.random)
          const lim = Math.round(len / 10 + 30)
          this.mission = { name: `${this.fare.who} > ${this.fare.drop.n}`, x: g.xs[to], z: g.zs[to], node: to, time: lim, limit: lim, reward: Math.round(60 + len * 0.22) }
          this.gpsT = 0
          this.notify(`${this.fare.who} bindi · ${this.fare.drop.n}`, 'mission')
          this.audio.chime()
        } else this.cancelMission()
      } else if (this.errand && d < 18 && v.speed < 6) this.errandStep()
      else if (!this.errand && d < 18 && v.speed < 16 && !(this.fare && this.fare.phase === 'pick')) {
        const tip = this.fare && this.mission.time > 0 ? Math.round(this.mission.reward * 0.15) : 0
        if (this.fare) {
          this.taxiTrips++
          this.stats.trips++
          this.stats.missions++
          this.taxiRating = Math.min(5, Math.max(3, this.taxiRating * 0.8 + (this.mission.time > 0 ? 5 : 3.5) * 0.2))
          this.notify(`Yolcu indi · puan ${this.taxiRating.toFixed(1)} · ${this.taxiTrips}. sefer${tip ? ` · bahşiş ₺${tip}` : ''}`, 'good')
          this.fare = null
          this.dropPax()
          this.money += tip
        }
        const bonus = Math.round(Math.max(0, this.mission.time) * 2)
        const pay = this.mission.reward + bonus
        this.money += pay
        if (!this.fare) this.stats.missions++
        this.notify(`Görev tamam · +₺${pay}${bonus ? ` (süre bonusu ₺${bonus})` : ''}`, 'good')
        this.audio.chime()
        this.mission = null
        this.save()
        setTimeout(() => {
          if (this.hud.mode !== 'play') return
          this.refreshJobs()
          this.notify('Yeni işler için telefonu aç (K)', 'mission')
        }, 3500)
      } else if (this.mission.time < -20) {
        this.notify('Görev süresi doldu', 'bad')
        this.audio.chime(false)
        this.mission = null
        this.errand = null
        setTimeout(() => this.hud.mode === 'play' && this.newMission(), 2500)
      }
    } else if (this.waypoint && Math.hypot(this.waypoint.x - v.x, this.waypoint.z - v.z) < 20) {
      this.waypoint = null
      this.notify('Hedefe ulaştın', 'good')
    }
    this.updateGps(dt)

    // fuel stop prompt
    const stop = w.fuelStops.find((s) => Math.hypot(s.x - v.x, s.z - v.z) < 22)
    this.servicePrompt = !!stop && v.speed < 4
    if (v.fuel <= 0 && !this.hud.overlay) {
      this.hud.prompt = `${this.player.spec.engineNote ? 'Yakıt' : 'Batarya'} bitti! En yakın istasyona it ya da R ile düzelt`
    }

    // names
    this.nameT -= dt
    if (this.nameT <= 0) {
      this.nameT = 0.4
      const q = this.mapSelf()
      const ri = this.ctx.roads.roadIdx(q.x, q.z, 6)
      this.roadName = ri >= 0 ? (w.data.roads[ri].n ?? '') : ''
      let best = 1e12,
        name = 'Elazığ'
      for (const p of this.places) {
        const d = (p.x - q.x) ** 2 + (p.z - q.z) ** 2
        if (d < best) {
          best = d
          name = p.n
        }
      }
      this.hud.district = best < 2500 * 2500 ? name : 'Elazığ'
    }
    // time-based passive income so the economy moves
    // particles from the player's tyres
    this.tyreEffects(v, dt)
    for (const a of this.traffic.all()) this.damageEffects(a.v, dt)
    this.damageEffects(v, dt)
    void w
  }

  private debris: { m: THREE.Mesh; vx: number; vy: number; vz: number; wx: number; wy: number; wz: number; t: number }[] = []
  /** visual damage: dents, cracked glass, torn-off parts, glass shards */
  private crash(a: Vehicle, imp: number) {
    const { lx, lz } = a.lastHit
    const fx = a.model.dmg
    if (this.door.holds(a.model)) this.door.drop() // dents go into the whole skin
    fx.dent(lx, lz, imp)
    fx.crack(lx, lz, imp)
    if (imp > 3) {
      const sx = Math.sin(a.psi),
        cz = Math.cos(a.psi)
      const wx = a.x + sx * lz + cz * lx,
        wz = a.z + cz * lz - Math.sin(a.psi) * lx
      for (let i = 0; i < Math.min(14, imp * 1.4); i++) this.fire.emit(wx, a.y + 0.7, wz, (Math.random() - 0.5) * 5 + a.vx * 0.3, Math.random() * 3 + 0.5, (Math.random() - 0.5) * 5 + a.vz * 0.3, 0.09, 0, 0.6 + Math.random() * 0.6, 0.85, 0.95, 1, 0.95, 1, 9)
    }
    if (imp > 7 && Math.random() < Math.min(0.9, imp / 14)) {
      const part = fx.detach(lx, lz)
      if (part) {
        part.userData.shadow = true
        this.scene.add(part)
        const s = Math.sin(a.psi),
          c = Math.cos(a.psi)
        const dirx = s * Math.sign(lz || 1) * 0.6 + c * Math.sign(lx || 1) * 0.4,
          dirz = c * Math.sign(lz || 1) * 0.6 - s * Math.sign(lx || 1) * 0.4
        this.debris.push({ m: part, vx: a.vx * 0.7 + dirx * (2 + imp * 0.3), vy: 2 + Math.random() * 3, vz: a.vz * 0.7 + dirz * (2 + imp * 0.3), wx: (Math.random() - 0.5) * 8, wy: (Math.random() - 0.5) * 8, wz: (Math.random() - 0.5) * 8, t: 0 })
        if (this.debris.length > 24) {
          const o = this.debris.shift()!
          this.scene.remove(o.m)
        }
        if (a === this.player) this.notify('Parça koptu!', 'bad')
      }
    }
  }
  private updateDebris(dt: number) {
    for (let i = this.debris.length - 1; i >= 0; i--) {
      const d = this.debris[i]
      d.t += dt
      d.vy -= 9.8 * dt
      d.m.position.x += d.vx * dt
      d.m.position.y += d.vy * dt
      d.m.position.z += d.vz * dt
      const g = this.world.hf.at(d.m.position.x, d.m.position.z) + 0.1
      if (d.m.position.y < g) {
        d.m.position.y = g
        d.vy = Math.abs(d.vy) > 1.5 ? -d.vy * 0.3 : 0
        d.vx *= 0.82
        d.vz *= 0.82
        d.wx *= 0.7
        d.wy *= 0.7
        d.wz *= 0.7
      }
      d.m.rotation.x += d.wx * dt
      d.m.rotation.y += d.wy * dt
      d.m.rotation.z += d.wz * dt
      if (d.t > 60) {
        this.scene.remove(d.m)
        this.debris.splice(i, 1)
      }
    }
  }
  private sparks(v: Vehicle, n: number) {
    const fx = Math.sin(v.psi),
      fz = Math.cos(v.psi)
    for (let i = 0; i < n; i++) {
      const side = Math.random() < 0.5 ? -1 : 1
      this.fire.emit(
        v.x + fx * (Math.random() - 0.3) * v.spec.length * 0.5 + Math.cos(v.psi) * side * v.spec.width * 0.5,
        v.y + 0.5,
        v.z + fz * (Math.random() - 0.3) * v.spec.length * 0.5 - Math.sin(v.psi) * side * v.spec.width * 0.5,
        (Math.random() - 0.5) * 9 + v.vx * 0.2,
        Math.random() * 5 + 1,
        (Math.random() - 0.5) * 9 + v.vz * 0.2,
        0.18,
        -0.1,
        0.3 + Math.random() * 0.4,
        1,
        0.7 + Math.random() * 0.2,
        0.25,
        1,
        0.5,
        9,
      )
    }
  }

  private explode(v: Vehicle) {
    for (let i = 0; i < 70; i++) {
      this.fire.emit(v.x, v.y + 0.8, v.z, (Math.random() - 0.5) * 16, Math.random() * 12 + 2, (Math.random() - 0.5) * 16, 1.6 + Math.random() * 2, 3, 0.5 + Math.random() * 0.8, 1, 0.5 + Math.random() * 0.35, 0.12, 0.95, 1.4, 4)
    }
    for (let i = 0; i < 60; i++) {
      this.smoke.emit(v.x, v.y + 1, v.z, (Math.random() - 0.5) * 9, Math.random() * 9 + 2, (Math.random() - 0.5) * 9, 2.5, 4, 2.5 + Math.random() * 2.5, 0.08, 0.08, 0.08, 0.8, 0.7, -1)
    }
    v.vy = 9
    v.airborne = true
    v.omega += (Math.random() - 0.5) * 9
    v.dead = true
  }

  private tyreEffects(v: Vehicle, dt: number) {
    const sp = v.speed
    // loose snow thrown up behind all four wheels
    if (shared.uSnow.value > 0.35 && sp > 4 && !v.airborne) {
      let n = Math.min(90, sp * 3.2) * dt * shared.uSnow.value
      while (n > Math.random()) {
        n--
        const side = Math.random() < 0.5 ? -1 : 1
        const rz = (Math.random() < 0.7 ? -0.5 : 0.5) * v.spec.wheelbase - 0.3
        const wx = v.x + Math.sin(v.psi) * rz + Math.cos(v.psi) * side * v.spec.width * 0.46
        const wz = v.z + Math.cos(v.psi) * rz - Math.sin(v.psi) * side * v.spec.width * 0.46
        this.smoke.emit(wx, v.y + 0.05, wz, v.vx * 0.3 + (Math.random() - 0.5) * 1.5, 0.8 + Math.random() * 1.6, v.vz * 0.3 + (Math.random() - 0.5) * 1.5, 0.12 + Math.random() * 0.25, 1.1, 0.7, 0.9, 0.94, 1, 0.42, 1.4, 5)
      }
    }
    const sliding = v.slip > 0.22 && sp > 5
    const burn = v.controls.handbrake > 0.5 && sp > 6
    if ((sliding || burn || (v.controls.throttle > 0.9 && v.rpm > 3000 && sp < 9 && !v.offroad && v.spec.drive !== 'fwd')) && !v.airborne) {
      const rate = Math.min(14, 5 + sp * 0.25)
      let n = rate * dt
      while (n-- > 0 || Math.random() < n + 1) {
        const side = Math.random() < 0.5 ? -1 : 1
        const rz = -v.spec.wheelbase / 2
        const wx = v.x + Math.sin(v.psi) * rz + Math.cos(v.psi) * side * v.spec.width * 0.45
        const wz = v.z + Math.cos(v.psi) * rz - Math.sin(v.psi) * side * v.spec.width * 0.45
        const c = v.offroad ? [0.55, 0.45, 0.32] : [0.85, 0.85, 0.85]
        this.smoke.emit(wx, v.y - 0.1, wz, v.vx * 0.15 + (Math.random() - 0.5), 0.6 + Math.random(), v.vz * 0.15 + (Math.random() - 0.5), 0.6, 2.4, 1.3 + Math.random(), c[0], c[1], c[2], v.offroad ? 0.16 : 0.07, 0.9, -0.2)
        if (Math.random() > 0.15) break
      }
    } else if (v.offroad && sp > 7 && !v.airborne && Math.random() < dt * 12) {
      const rz = -v.spec.wheelbase / 2
      this.smoke.emit(v.x + Math.sin(v.psi) * rz, v.y - 0.1, v.z + Math.cos(v.psi) * rz, v.vx * 0.1, 0.8, v.vz * 0.1, 0.5, 2, 1.4, 0.58, 0.5, 0.38, 0.3, 0.8, -0.2)
    }
  }

  private damageEffects(v: Vehicle, dt: number) {
    if (!v.group.visible) return
    const fx = Math.sin(v.psi),
      fz = Math.cos(v.psi)
    if (v.hp < 35 && Math.random() < dt * (v.hp < 15 ? 20 : 8)) {
      const dark = v.hp < 15 ? 0.05 : 0.3
      this.smoke.emit(v.x + fx * v.spec.length * 0.35, v.y + 0.9, v.z + fz * v.spec.length * 0.35, (Math.random() - 0.5) * 0.6, 1.6, (Math.random() - 0.5) * 0.6, 0.5, 1.8, 2 + Math.random(), dark, dark, dark, 0.55, 0.6, -0.8)
    }
    if (v.hp < 12 && Math.random() < dt * 30) {
      this.fire.emit(v.x + fx * v.spec.length * 0.35, v.y + 0.8, v.z + fz * v.spec.length * 0.35, (Math.random() - 0.5) * 0.8, 1.5 + Math.random(), (Math.random() - 0.5) * 0.8, 0.5, -0.2, 0.5, 1, 0.55, 0.12, 0.9, 1, -1)
    }
    const cold = Math.max(shared.uSnow.value, 0.35 * shared.uNight.value)
    if (v === this.player && !this.onFoot && v.fuel > 0 && v.spec.id !== 'ioniq6' && v.speed < 30 && Math.random() < dt * (2.5 + 9 * v.throttleSmooth + 12 * cold) * Math.max(0.15, 1 - v.speed / 30)) {
      const bx = v.x - fx * (v.spec.length / 2 + 0.1) + Math.cos(v.psi) * 0.5
      const bz = v.z - fz * (v.spec.length / 2 + 0.1) - Math.sin(v.psi) * 0.5
      const g = 0.62 - 0.45 * shared.uNight.value + 0.2 * cold * (1 - shared.uNight.value)
      this.smoke.emit(bx, v.y + 0.25, bz, v.vx * 0.25 - fx * (0.8 + v.throttleSmooth), 0.18, v.vz * 0.25 - fz * (0.8 + v.throttleSmooth), 0.12, 0.75 + 0.5 * cold, 0.9 + 1.3 * cold, g, g, g * 1.02, 0.07 + 0.08 * v.throttleSmooth + 0.1 * cold, 1.5, -0.12)
    }
  }

  /** are the player's headlights on (switch, dusk or rain)? */
  lampsOn() {
    return this.lightsOn || (!this.onFoot && (this.sky.night > 0.25 || this.sky.rain > 0.5))
  }
  private syncVisuals(dt: number, active: boolean) {
    const v = this.player
    const lightsWanted = this.lampsOn()
    v.setLights(lightsWanted && !(this.onFoot && v.dead), 1)
    this.lightsOn = this.lightsOn && true
    v.sync(dt, this.ctx, this.shake > 0.05 ? this.shake * 0.05 * this.suspK : 0)
    const t = performance.now() / 1000
    const px = this.camera.position.x,
      pz = this.camera.position.z
    for (const p of this.parked) p.sync(dt, this.ctx)
    for (const a of this.traffic.all()) {
      const c = a.v
      if (!c.group.visible) continue
      const d2 = (c.x - px) ** 2 + (c.z - pz) ** 2
      c.group.visible = true
      c.setLights(this.sky.night > 0.25 || this.sky.rain > 0.5, 0)
      c.sync(dt, this.ctx)
      const near = d2 < 90 * 90
      if (c.group.userData.shade !== near || c.group.userData.far !== a.isFar) {
        c.group.userData.shade = near
        c.group.userData.far = a.isFar
        c.group.traverse((o) => {
          // seats, dials and badges never did cast one of their own
          if (!(o as THREE.Mesh).isMesh) return
          o.userData.casts ??= o.castShadow
          o.castShadow = near && o.userData.casts
        })
      }
      if (c.model.bar) {
        const on = Math.floor(t * 6) % 2 === 0
        c.model.bar.blue.color.set(on ? '#2b55ff' : '#0a1a66')
        c.model.bar.red.color.set(on ? '#5a0a0a' : '#ff2a2a')
      }
    }
    this.traffic.drawFar()
    void active
  }

  private menuArc = { x: NaN, z: NaN, r: 0, from: 0, span: 0, dist: [] as number[] }
  private menuDist = 0
  /** the showroom camera circles the car, but only where the road leaves room: never through houses, hedges or trees */
  private menuOrbit(x: number, z: number, r: number, dt: number): [number, number] {
    const N = 72,
      A = this.menuArc
    if (A.r !== r || !(Math.hypot(A.x - x, A.z - z) < 0.5)) {
      const w = this.world
      const free = (a: number, d: number, room: number) => {
        const px = x + Math.sin(a) * d,
          pz = z + Math.cos(a) * d
        return w.roadIndex.clearance(px, pz, 20) < room && !w.bIndex.insideAny(px, pz, 0.5) && !w.bIndex.treeNear(px, pz, 3.6) && !w.solids.some((o) => Math.hypot(o.x - px, o.z - pz) < o.r + 0.6)
      }
      const dist: number[] = []
      for (let i = 0; i < N; i++) {
        const a = (i / N) * Math.PI * 2
        dist.push([1, 0.85, 0.7, 0.58].map((k) => k * r).find((d) => free(a, d, -0.4) && free(a, d * 0.6, 0.6)) ?? 0)
      }
      let from = 0,
        span = 0
      for (let i = 0; i < N; i++) {
        let n = 0
        while (n < N && dist[(i + n) % N]) n++
        if (n > span) [from, span] = [i, n]
      }
      this.menuArc = { x, z, r, from, span, dist }
      this.menuDist = 0
      return this.menuOrbit(x, z, r, dt)
    }
    if (A.span === N || A.span < 3) return [this.menuAngle, r]
    // swing to and fro inside the widest gap
    const k = 0.5 + 0.44 * Math.sin((this.menuAngle * 8) / Math.max(8, A.span * 0.35))
    const i = A.from + k * (A.span - 1)
    const want = Math.min(A.dist[Math.floor(i) % N], A.dist[Math.ceil(i) % N])
    this.menuDist = this.menuDist ? damp(this.menuDist, want, 2, dt) : want
    return [(i / N) * Math.PI * 2, this.menuDist]
  }

  private footCamera(dt: number) {
    const cam = this.camera
    const hero = this.peds.hero
    this.orbitIdle += dt
    this.homeCamera(dt)
    // in the cabin of the lift there is no room behind the player
    const fp = (this.footFP || !!this.block?.riding) && !this.inShop && !this.inHome && !this.boarding
    if (this.boarding && !this.dragging && !this.locked) {
      // over the left shoulder of the car, where the door is seen
      const d = this.player.psi - 0.62 - (this.footYaw + this.orbit)
      this.orbit += Math.atan2(Math.sin(d), Math.cos(d)) * Math.min(1, 3 * dt)
      this.orbitIdle = 0
    }
    this.peds.hideHead = fp
    // camera yaw: mouse drag turns it, otherwise it eases behind the walking direction
    if (!this.footFP && this.footHold > 0.3 && !this.dragging && !this.locked && !this.combat.aiming && this.orbitIdle > this.camWait(0.6)) {
      let d = hero.yaw - (this.footYaw + this.orbit)
      d = Math.atan2(Math.sin(d), Math.cos(d))
      this.orbit += d * Math.min(1, 1.6 * dt)
    }
    const yaw = this.footYaw + this.orbit
    this.footYaw += 0
    const dist = 4.6 * this.camZoom
    const height = 1.9 + this.orbitPitch * dist * 0.9
    let target = new THREE.Vector3(hero.x - Math.sin(yaw) * dist, hero.y + height, hero.z - Math.cos(yaw) * dist)
    const mate = this.mate
    if (mate && this.hud.chat && mate.wave !== undefined) {
      // up to the two at the window, from behind the player
      const d = Math.hypot(mate.x - hero.x, mate.z - hero.z) || 1,
        dx = (mate.x - hero.x) / d,
        dz = (mate.z - hero.z) / d
      target.set(hero.x - dx * 2.4 - dz * 0.9, hero.y + 2.1, hero.z - dz * 2.4 + dx * 0.9)
      this.camPos.lerp(target, 1 - Math.exp(-6 * dt))
      cam.position.copy(this.camPos)
      cam.up.set(0, 1, 0)
      cam.lookAt(mate.x, mate.y + 0.55, mate.z)
      cam.fov = damp(cam.fov, 40, 5, dt)
      cam.updateProjectionMatrix()
      return
    }
    if (mate && this.hud.chat && Math.hypot(mate.x - hero.x, mate.z - hero.z) < 4) {
      // over the player's shoulder at the face of the other, a little to the side so that both are in the picture
      const d = Math.hypot(mate.x - hero.x, mate.z - hero.z) || 1,
        dx = (mate.x - hero.x) / d,
        dz = (mate.z - hero.z) / d
      const R = this.inHome ? this.room() : null
      const solid = (x: number, z: number) => (R ? Math.abs(x - R.x) > R.hw - 0.2 || Math.abs(z - R.z) > R.hd - 0.2 : this.ctx.buildings.insideAny(x, z, 0.25))
      let sx = 1,
        back = 1.25
      const px = () => hero.x - dx * back - dz * 0.95 * sx,
        pz = () => hero.z - dz * back + dx * 0.95 * sx
      if (solid(px(), pz())) sx = -1
      if (solid(px(), pz())) back = 0.2
      if (solid(px(), pz())) sx = 1
      const low = mate.sit ? 0.35 : 0
      target.set(px(), hero.y + 1.72 - low * 0.4, pz())
      if (R) {
        target.x = clamp(target.x, R.x - R.hw + 0.2, R.x + R.hw - 0.2)
        target.z = clamp(target.z, R.z - R.hd + 0.2, R.z + R.hd - 0.2)
      }
      this.camPos.lerp(target, 1 - Math.exp(-7 * dt))
      cam.position.copy(this.camPos)
      cam.up.set(0, 1, 0)
      cam.lookAt(mate.x - dx * d * 0.12, mate.y + 1.12 - low, mate.z - dz * d * 0.12)
      cam.fov = damp(cam.fov, 48, 5, dt)
      cam.updateProjectionMatrix()
      return
    }
    if (this.inShop) {
      // behind the shoulder as in the street, so that up is always ahead; close to a wall the camera rises and looks down instead
      const mall = this.inShop.kind === 'mall'
      const R = mall ? { x: MALL_IN.x, z: MALL_IN.z, hw: MALL_IN.hw - 0.3, hd: MALL_IN.hd - 0.3, h: MALL_IN.h } : SHOP_IN
      const back = mall ? 3.6 : 2.9
      target.x = clamp(hero.x - Math.sin(yaw) * back, R.x - R.hw + 0.25, R.x + R.hw - 0.25)
      target.z = clamp(hero.z - Math.cos(yaw) * back, R.z - R.hd + 0.25, R.z + R.hd - 0.25)
      if (mall && Math.abs(hero.x - R.x) > MALL_IN.cw + 0.2) {
        // the partitions of a store bay are walls too
        const lo = MALL_IN.z - MALL_IN.hd + Math.floor((hero.z - MALL_IN.z + MALL_IN.hd) / MALL_IN.bay) * MALL_IN.bay
        target.z = clamp(target.z, lo + 0.35, lo + MALL_IN.bay - 0.35)
      }
      const room = Math.min(1, Math.hypot(target.x - hero.x, target.z - hero.z) / back)
      target.y = hero.y + 2.72 - 0.67 * room + this.orbitPitch * 0.8
      target.y = clamp(target.y, hero.y + 1.5, Math.min(R.h - 0.25, 3.4))
      this.camPos.lerp(target, 1 - Math.exp(-12 * dt))
      cam.position.copy(this.camPos)
      cam.up.set(0, 1, 0)
      cam.lookAt(hero.x + Math.sin(yaw) * 0.9, hero.y + 1.15, hero.z + Math.cos(yaw) * 0.9)
      cam.fov = damp(cam.fov, this.settings.fov + 10, 5, dt)
      cam.updateProjectionMatrix()
      return
    }
    if (this.inHome) {
      const R = this.room()
      if (this.inMosque) {
        const far = this.namaz >= 0 ? 3.4 : 3.8
        target.x = clamp(hero.x - Math.sin(yaw) * far, R.x - R.hw + 0.7, R.x + R.hw - 0.7)
        target.z = clamp(hero.z - Math.cos(yaw) * far, R.z - R.hd + 0.7, R.z + R.hd - 0.7)
        target.y = clamp(2.1 + this.orbitPitch * 3, 0.9, 4.6)
      } else if (this.atKin) {
        target.x = clamp(hero.x - Math.sin(yaw) * 3, R.x - R.hw + 0.25, R.x + R.hw - 0.25)
        target.z = clamp(hero.z - Math.cos(yaw) * 3, R.z - R.hd + 0.25, R.z + R.hd - 0.25)
        target.y = Math.hypot(target.x - hero.x, target.z - hero.z) < 1.4 ? 2.45 : 2
      } else if (this.job) {
        // over-the-shoulder view that stays inside the flat and on the hero's side of the partition
        const wx = FLAT.x + FLAT.wall,
          left = hero.x < wx
        target.x = clamp(hero.x - Math.sin(yaw) * 2.7, left ? R.x - R.hw + 0.25 : wx + 0.25, left ? wx - 0.25 : R.x + R.hw - 0.25)
        target.z = clamp(hero.z - Math.cos(yaw) * 2.7, R.z - R.hd + 0.25, R.z + R.hd - 0.25)
        const close = Math.hypot(target.x - hero.x, target.z - hero.z)
        target.y = close < 1.4 ? 2.5 : 2.05
      } else {
        target.x = hero.x > R.x ? R.x - R.hw + 0.35 : R.x + R.hw - 0.35
        target.z = hero.z > R.z ? R.z - R.hd + 0.35 : R.z + R.hd - 0.35
        target.y = R.h - 0.45
      }
      this.camPos.lerp(target, 1 - Math.exp(-12 * dt))
      cam.position.copy(this.camPos)
      cam.up.set(0, 1, 0)
      if (this.job || this.atKin || this.inMosque) cam.lookAt(hero.x + Math.sin(yaw) * 0.9, hero.y + 1.2, hero.z + Math.cos(yaw) * 0.9)
      else cam.lookAt(hero.x, hero.y + 0.9, hero.z)
      cam.fov = damp(cam.fov, this.settings.fov + 10, 5, dt)
      cam.updateProjectionMatrix()
      return
    }
    this.shake = Math.max(0, this.shake - dt * 2.4)
    if (fp) {
      // body-cam: eye height with the sway of each step
      const p = this.aimPitch(),
        cp = Math.cos(p),
        fx = Math.sin(yaw),
        fz = Math.cos(yaw)
      const amp = Math.min(1, hero.move / 4)
      const bobY = Math.abs(Math.sin(hero.phase)) * 0.035 * amp,
        sway = Math.sin(hero.phase) * 0.022 * amp
      cam.position.set(hero.x + fx * 0.13 - fz * sway, hero.y + 1.63 * hero.scale + bobY, hero.z + fz * 0.13 + fx * sway)
      if (this.shake > 0) cam.position.add(this.tmp.set((Math.random() - 0.5) * 0.08, (Math.random() - 0.5) * 0.08, 0).multiplyScalar(this.shake))
      this.camPos.copy(cam.position)
      cam.up.set(fz * sway * 0.35, 1, -fx * sway * 0.35)
      cam.lookAt(cam.position.x + fx * cp, cam.position.y - Math.sin(p), cam.position.z + fz * cp)
      cam.fov = damp(cam.fov, this.combat.aimHeld ? 50 : this.settings.fov + 12, 12, dt)
      cam.updateProjectionMatrix()
      return
    }
    if (this.inStand) {
      // over the shoulder, from the row behind, down to the pitch
      const p = this.aimPitch(),
        fx = Math.sin(yaw),
        fz = Math.cos(yaw)
      // shoulder to shoulder: a step back, so that the whole row is in the picture
      const arms = this.match.arms,
        r = arms ? 3.3 : 2.6
      const back = this.match.hold(hero.x - fx * r, hero.z - fz * r)
      target.set(hero.x - fx * r - fz * (arms ? 0 : 0.7), Math.max(hero.y + 2.25, back.y + (arms ? 1.55 : 1.95)), hero.z - fz * r + fx * (arms ? 0 : 0.7))
      this.camPos.lerp(target, 1 - Math.exp(-(arms ? 4 : 12) * dt))
      cam.position.copy(this.camPos)
      cam.up.set(0, 1, 0)
      cam.lookAt(cam.position.x + fx * Math.cos(p), cam.position.y - Math.sin(p) - (this.match.arms ? 0.26 : 0.12), cam.position.z + fz * Math.cos(p))
      cam.fov = damp(cam.fov, this.settings.fov + 4, 5, dt)
      cam.updateProjectionMatrix()
      return
    }
    if (this.block?.inside) {
      const { far, top } = this.block.eye(hero.x, hero.z, yaw, 2.9)
      target.set(hero.x - Math.sin(yaw) * far, hero.y + 1.78 + (1 - far / 2.9) * 0.35 + this.orbitPitch * far * 0.5, hero.z - Math.cos(yaw) * far)
      target.y = Math.min(target.y, hero.y + 2.45, top)
      this.camPos.lerp(target, 1 - Math.exp(-14 * dt))
      cam.position.copy(this.camPos)
      cam.up.set(0, 1, 0)
      cam.lookAt(hero.x + Math.sin(yaw) * 0.9, hero.y + 1.25, hero.z + Math.cos(yaw) * 0.9)
      cam.fov = damp(cam.fov, this.settings.fov + 12, 5, dt)
      cam.updateProjectionMatrix()
      return
    }
    if (this.combat.aiming) {
      // over-the-shoulder view along the line of fire
      const p = this.aimPitch(),
        cp = Math.cos(p),
        fx = Math.sin(yaw),
        fz = Math.cos(yaw)
      const back = this.combat.aimHeld ? 1.7 : 2.7,
        side = 0.55
      target.set(hero.x - fx * back * cp - fz * side, hero.y + 1.62 + Math.sin(p) * back, hero.z - fz * back * cp + fx * side)
      for (let k = 0; k < 5 && this.ctx.buildings.insideAny(target.x, target.z, 0.3); k++) target.lerp(this.tmp.set(hero.x, hero.y + 1.62, hero.z), 0.3)
      target.y = Math.max(target.y, this.ctx.hf.at(target.x, target.z) + 0.35)
      this.camPos.lerp(target, 1 - Math.exp(-22 * dt))
      cam.position.copy(this.camPos)
      cam.up.set(0, 1, 0)
      cam.lookAt(cam.position.x + fx * cp, cam.position.y - Math.sin(p), cam.position.z + fz * cp)
      if (this.shake > 0) cam.position.add(this.tmp.set((Math.random() - 0.5) * 0.12, (Math.random() - 0.5) * 0.12, 0).multiplyScalar(this.shake))
      cam.fov = damp(cam.fov, this.combat.aimHeld ? 46 : this.settings.fov, 12, dt)
      cam.updateProjectionMatrix()
      this.footAudio(dt)
      return
    }
    for (let k = 0; k < 6; k++) {
      if (!this.ctx.buildings.insideAny(target.x, target.z, 0.5) && this.ctx.hf.at(target.x, target.z) + 0.6 < target.y) break
      target = target.lerp(new THREE.Vector3(hero.x, hero.y + height, hero.z), 0.25)
    }
    const gh = this.ctx.hf.at(target.x, target.z) + 0.8
    if (target.y < gh) target.y = gh
    this.camPos.lerp(target, 1 - Math.exp(-(this.boarding ? 5 : 10) * dt))
    cam.position.copy(this.camPos)
    cam.up.set(0, 1, 0)
    cam.lookAt(hero.x + Math.sin(yaw) * 1.5, hero.y + 1.35, hero.z + Math.cos(yaw) * 1.5)
    cam.fov = damp(cam.fov, this.settings.fov + 6 + (this.footHold > 4 ? 6 : 0), 5, dt)
    cam.updateProjectionMatrix()
    if (this.shake > 0) cam.position.y += (Math.random() - 0.5) * 0.25 * this.shake
    this.footAudio(dt)
  }
  private footAudio(dt: number) {
    this.audio.update({ rpm: 800, throttle: 0, speed: 0, slip: 0, rain: this.sky.rain, cover: this.inShop || this.inHome ? 2 : 0, wet: 0, note: this.player.spec.engineNote, offroad: false, sirenGain: this.heat > 0 ? clamp(1 - this.sirenT / 260, 0, 1) : 0, radio: this.station, engineOn: false, scrape: 0 } as never, dt)
  }

  /** free-flying drone camera (null = off); used for aerial tours and trailers */
  drone: { x: number; y: number; z: number; tx: number; ty: number; tz: number; fov: number; roll?: number } | null = null
  private camPull = 0
  private camSide = 0
  private camRoll = 0
  private cineSpot = 0
  private cineT = 0
  /** places a tracking camera can take around the car: angle from its nose, height in metres */
  private static SPOTS: [number, number][] = [
    [0.42, 0.62],
    [-0.42, 0.62],
    [0.12, 0.8],
    [-0.95, 0.75],
    [0.95, 0.75],
    [2.7, 0.7],
    [-2.7, 0.7],
  ]
  /** 4 = low tracking shot beside the rear wheel, 5 = 85 mm at f/1.4 with the grille in focus; returns the field of view */
  private cineCamera(dt: number, v: Vehicle, cine: CinePass | null): number {
    const cam = this.camera
    const L = v.spec.length
    const low = this.camMode === 4
    // focal length on a picture 24 mm high
    const mm = low ? 35 : 85
    const fov = ((2 * Math.atan(12 / mm)) * 180) / Math.PI
    const tall = Math.max(1, 1.5 / cam.aspect) // a phone held upright has to step back
    const dist = low ? L * 0.5 + 3.6 * tall : L * 3.3 * tall
    const place = (ang: number, h: number, d: number) => {
      const a = v.psi + ang
      const x = v.x + Math.sin(a) * d,
        z = v.z + Math.cos(a) * d
      return new THREE.Vector3(x, Math.max(v.y, this.ctx.hf.at(x, z) + 0.2) + h, z)
    }
    const clear = (ang: number, d: number) => {
      const a = v.psi + ang
      for (let k = 0.3; k <= 1.01; k += 0.175) {
        const x = v.x + Math.sin(a) * d * k,
          z = v.z + Math.cos(a) * d * k
        if (this.ctx.buildings.insideAny(x, z, 0.5) || this.ctx.hf.at(x, z) > v.y + 0.6) return false
        if (k > 0.35 && this.world.kerbCars.closest(x, z, 0.5)) return false
      }
      return true
    }
    const spots = Game.SPOTS
    let ang: number, h: number
    let d = dist
    if (low) {
      ang = clear(-2.35, dist) || !clear(2.35, dist) ? -2.35 : 2.35
      h = 0.48
    } else {
      this.cineT += dt
      // a new angle every dozen seconds, sooner when a wall comes between
      if (this.cineT > 12 || !clear(spots[this.cineSpot][0], dist)) {
        if (this.cineT > 1.2) {
          for (let k = 1; k <= spots.length; k++) {
            const n = (this.cineSpot + k) % spots.length
            if (clear(spots[n][0], dist)) {
              this.cineSpot = n
              this.camPos.copy(place(spots[n][0], spots[n][1], dist))
              cine?.cut()
              break
            }
          }
          this.cineT = 0
        }
      }
      ;[ang, h] = spots[this.cineSpot]
      ang += Math.sin(this.cineT * 0.22) * 0.12
    }
    while (d > L * 0.9 && !clear(ang + this.orbit, d)) d *= 0.86
    const target = place(ang + this.orbit, h + Math.max(0, this.orbitPitch) * d * 0.6, d)
    if (this.camPos.distanceToSquared(target) > 45 * 45) {
      this.camPos.copy(target)
      cine?.cut()
    }
    this.camPos.addScaledVector(this.tmp.set(v.vx, 0, v.vz), dt)
    this.camPos.lerp(target, 1 - Math.exp(-(low ? 7 : 3.2) * dt))
    cam.position.copy(this.camPos)
    const T = shared.uTime.value
    cam.position.y += Math.sin(T * 1.7) * 0.006 + (low ? Math.sin(T * 23) * 0.004 * clamp(v.speed / 25, 0, 1) : 0)
    // the grille when it faces the lens, the tail lights otherwise; the low shot looks along the flank
    const nose = Math.cos(ang + this.orbit) > 0 ? 1 : -1
    const mark = v.group.localToWorld(new THREE.Vector3(0, 0.62, nose * L * 0.47))
    cam.up.set(0, 1, 0)
    if (low) cam.lookAt(v.x + Math.sin(v.psi) * 1.6, v.y + 0.78, v.z + Math.cos(v.psi) * 1.6)
    else cam.lookAt(v.x, v.y + v.spec.height * 0.46, v.z)
    cam.updateMatrixWorld(true)
    if (cine) {
      v.group.updateMatrixWorld(true)
      cine.focal = mm
      cine.fstop = low ? 2.8 : 1.4
      cine.focus = low ? Math.max(1.5, cam.position.distanceTo(v.group.position) - 0.4) : Math.max(1.5, mark.applyMatrix4(cam.matrixWorldInverse).z * -1)
      cine.shutter = this.settings.motionFx ? 1 / 48 : 0
      cine.car = {
        matrix: v.group.matrixWorld,
        half: new THREE.Vector3(v.spec.width / 2 + 0.16, v.spec.height + 0.25, L / 2 + 0.14),
        wheelR: v.spec.wheelR,
        wheelBase: v.spec.wheelbase,
        track: v.spec.width,
        spin: v.speedF / v.spec.wheelR,
      }
    }
    return fov
  }

  private updateCamera(dt: number, mode: Hud['mode']) {
    const v = this.player
    const cam = this.camera
    // from the driver's seat the wheel is an arm's length away; depth is reversed, so a close near plane costs no precision far off
    const near = (this.camMode === 1 || this.camMode === 3) && !this.onFoot && !this.drone && mode === 'play' ? 0.05 : this.onFoot && !this.drone && this.block?.inside ? 0.06 : 0.6
    if (cam.near !== near) {
      cam.near = near
      cam.updateProjectionMatrix()
    }
    if (this.drone) {
      this.post?.useCine(false)
      const d = this.drone
      cam.position.set(d.x, d.y, d.z)
      cam.up.set(Math.sin(d.roll ?? 0), Math.cos(d.roll ?? 0), 0)
      cam.lookAt(d.tx, d.ty, d.tz)
      if (Math.abs(cam.fov - d.fov) > 0.01) {
        cam.fov = d.fov
        cam.updateProjectionMatrix()
      }
      return
    }
    const spk = v.speed * 3.6
    const open = mode === 'play' && !this.inShop && !this.inHome,
      film = open && !this.onFoot && this.camMode >= 4,
      soft = open && !film && this.settings.dof && this.strained < 1 && ((this.onFoot && !this.footFP) || (!this.onFoot && (this.camMode === 0 || this.camMode === 2)))
    const pass = this.post?.useCine(film || soft) ?? null
    const cine = film ? pass : null
    if (soft && pass) {
      pass.shutter = 0
      pass.car = null
      pass.focal = 60
      pass.fstop = 4
      pass.focus = Math.max(this.onFoot ? 5 : 9, (this.onFoot ? 0 : cam.position.distanceTo(v.group.position)) + 3)
    }
    if (mode === 'menu' && this.studio) return this.studioCamera(dt)
    if (mode === 'menu') {
      this.menuAngle += dt * 0.25
      const [a, r] = this.menuOrbit(v.x, v.z, v.spec.length * 1.6 + 4, dt)
      const target = new THREE.Vector3(v.x, v.y + 0.9, v.z)
      cam.position.set(target.x + Math.sin(a) * r, v.y + 1.4 + Math.sin(this.menuAngle * 0.7) * 0.4, target.z + Math.cos(a) * r)
      cam.lookAt(target)
      cam.fov = damp(cam.fov, 40, 4, dt)
      const vw = window.innerWidth,
        vh = window.innerHeight
      if (vw > 900) cam.setViewOffset(vw, vh, -vw * 0.3, 0, vw, vh)
      else cam.setViewOffset(vw, vh, 0, vh * 0.12, vw, vh)
      cam.updateProjectionMatrix()
      return
    }
    if (cam.view) cam.clearViewOffset()
    if (mode === 'pause') return
    if (this.onFoot) {
      this.footCamera(dt)
      return
    }
    const drvBody = this.player.occupants?.getObjectByName('driver')
    if (drvBody) drvBody.visible = this.camMode !== 1
    this.player.model.cockpit.arms.visible = this.camMode === 1
    {
      const inside = this.camMode === 1 && !this.onFoot
      const pm = this.player.model.paintMat
      pm.envMapIntensity = inside ? 0.7 : 1
      pm.clearcoat = inside ? 0.6 : 1
    }
    // direction the camera wants to sit behind: blend heading with travel direction
    const vdx = v.vx,
      vdz = v.vz
    const fwd = new THREE.Vector3(Math.sin(v.psi), 0, Math.cos(v.psi))
    if (v.speed > 4) {
      const vel = new THREE.Vector3(vdx, 0, vdz).normalize()
      fwd.lerp(vel, clamp(v.speed / 40, 0, 0.45)).normalize()
    }
    this.camDir.lerp(fwd, 1 - Math.exp(-4.2 * dt)).normalize()
    this.orbitIdle += dt
    this.homeCamera(dt)
    if (!this.dragging && this.orbitIdle > this.camWait(1.8)) {
      this.orbit = Math.atan2(Math.sin(this.orbit), Math.cos(this.orbit))
      this.orbit = damp(this.orbit, 0, 2.5, dt)
      this.orbitPitch = damp(this.orbitPitch, 0, 2.5, dt)
    }
    const back = this.lookBack ? Math.PI : 0
    const yaw = Math.atan2(this.camDir.x, this.camDir.z) + this.orbit + back
    let fovTarget = this.settings.fov + clamp(spk * 0.09, 0, 14) + this.fovBoost
    const L = v.spec.length
    this.shake = Math.max(0, this.shake - dt * 2.4)
    const sh = this.shake * this.shake * this.suspK
    if (this.camMode === 1) {
      // interior view from the driver's eyes; follows body pitch and roll
      v.group.updateMatrixWorld(true)
      const eye = v.model.cockpit.eye.clone()
      v.model.body.localToWorld(eye)
      cam.position.copy(eye)
      const q = v.model.body.getWorldQuaternion(new THREE.Quaternion())
      const yawL = this.orbit + back
      const dir = new THREE.Vector3(Math.sin(yawL), -0.05 - this.orbitPitch * 0.5, Math.cos(yawL)).normalize().applyQuaternion(q)
      cam.up.set(0, 1, 0).applyQuaternion(q)
      cam.lookAt(eye.clone().add(dir))
      fovTarget += 8
    } else if (this.camMode === 3) {
      // bumper camera: a hand's breadth above the road, the whole car's movement in it
      v.group.updateMatrixWorld(true)
      const p = v.model.body.localToWorld(new THREE.Vector3(0, 0.62, (back ? -1 : 1) * (L / 2 + 0.12)))
      cam.position.copy(p)
      const q = v.model.body.getWorldQuaternion(new THREE.Quaternion())
      const yawL = this.orbit + back
      cam.up.set(0, 1, 0).applyQuaternion(q)
      cam.lookAt(p.add(new THREE.Vector3(Math.sin(yawL), 0.02 - this.orbitPitch * 0.5, Math.cos(yawL)).applyQuaternion(q)))
      fovTarget += 10
    } else if (this.camMode >= 4) {
      fovTarget = this.cineCamera(dt, v, cine)
    } else {
      // the camera hangs on a rope: it falls back when the car pulls away, runs up when it brakes, and looks into the bend
      this.camPull = damp(this.camPull, clamp(v.aF * 0.06, -0.45, 0.5), 2, dt)
      this.camSide = damp(this.camSide, clamp(v.omega * Math.min(v.speed, 22) * 0.16, -2, 2), 2.4, dt)
      const far = this.camMode === 2
      const dist = (far ? 15 : 7.2 + L * 0.5) * this.camZoom + clamp(spk * 0.012, 0, 2.5) + this.camPull
      const height = (far ? 7 : 2.4) + v.spec.height * 0.6 + this.orbitPitch * dist * 0.8 - clamp(spk * 0.0025, 0, 0.4)
      let target = new THREE.Vector3(v.x - Math.sin(yaw) * dist, v.y + height, v.z - Math.cos(yaw) * dist)
      // pull the camera in front of walls
      for (let k = 0; k < 6; k++) {
        if (!this.ctx.buildings.insideAny(target.x, target.z, 0.6) && this.ctx.hf.at(target.x, target.z) + 0.7 < target.y) break
        target = target.lerp(new THREE.Vector3(v.x, v.y + height, v.z), 0.22)
      }
      const gh = this.ctx.hf.at(target.x, target.z) + 1.0
      if (target.y < gh) target.y = gh
      // the car's own travel is taken over at once and only the rest is eased, so the distance does not stretch with speed
      if (this.camPos.distanceToSquared(target) < 60 * 60) this.camPos.addScaledVector(this.tmp.set(v.vx, 0, v.vz), dt * 0.72)
      const soft = 1 - Math.exp(-(far ? 4 : 6.5) * dt)
      this.camPos.x += (target.x - this.camPos.x) * soft
      this.camPos.z += (target.z - this.camPos.z) * soft
      this.camPos.y += (target.y - this.camPos.y) * (1 - Math.exp(-4.5 * dt)) // bumps are softened more than bends
      cam.position.copy(this.camPos)
      if (sh > 0) cam.position.add(new THREE.Vector3((Math.random() - 0.5) * sh * 0.5, (Math.random() - 0.5) * sh * 0.5, (Math.random() - 0.5) * sh * 0.5))
      // wind and road at speed: two slow and one quick tremble
      const tr = this.settings.motionFx ? clamp((spk - 70) / 130, 0, 1) * 0.022 : 0
      const T = shared.uTime.value
      cam.position.x += (Math.sin(T * 13.1) + 0.5 * Math.sin(T * 31.7)) * tr
      cam.position.y += (Math.sin(T * 17.3 + 1) + 0.6 * Math.sin(T * 37.9)) * tr
      const ahead = this.lookBack ? -3 : 3 + clamp(spk * 0.02, 0, 3)
      const lookAt = new THREE.Vector3(v.x + Math.sin(yaw) * ahead + Math.cos(yaw) * this.camSide, v.y + 1.1 + v.spec.height * 0.3, v.z + Math.cos(yaw) * ahead - Math.sin(yaw) * this.camSide)
      cam.up.set(0, 1, 0)
      cam.lookAt(lookAt)
      this.camRoll = damp(this.camRoll, clamp(v.omega * v.speedF * 0.0011, -0.07, 0.07), 4, dt)
      cam.rotateZ(-this.camRoll)
    }
    cam.fov = damp(cam.fov, fovTarget, 5, dt)
    cam.updateProjectionMatrix()
    // audio listener-ish
    this.audio.update(
      {
        rpm: v.rpm,
        throttle: v.throttleSmooth,
        speed: v.speed,
        slip: v.slip,
        rain: this.sky.rain,
        cover: this.camMode === 1 ? 1 : 0.3,
        wet: shared.uWet.value,
        note: v.spec.engineNote,
        offroad: v.offroad,
        sirenGain: this.heat > 0 ? clamp(1 - this.sirenT / 260, 0, 1) : 0,
        radio: this.station,
        engineOn: v.fuel > 0 && !v.dead && v.hp > 0,
        scrape: 0,
      },
      dt,
    )
  }

  private fillHud() {
    const v = this.player
    const h = this.hud
    h.speedKmh = Math.round(v.speed * 3.6)
    h.gear = v.gear === 0 ? 'R' : v.speed < 0.5 && v.controls.throttle < 0.05 ? 'N' : String(v.gear)
    h.rpm01 = clamp((v.rpm - 800) / (v.spec.redline - 800), 0, 1)
    h.fuel01 = clamp(v.fuel / v.spec.tank, 0, 1)
    h.hp01 = clamp(v.hp / 100, 0, 1)
    h.hour = this.sky.hour
    h.rain = this.sky.rain
    h.road = this.roadName
    h.money = Math.round(this.money)
    h.stars = Math.floor(this.heat)
    h.evade = this.evade / 9
    h.saga = this.saga?.line ?? null
    h.beat = this.saga?.beat ?? null
    h.mission = this.mission ? { name: this.mission.name, dist: Math.hypot(this.mission.x - v.x, this.mission.z - v.z), time: this.mission.time, reward: this.mission.reward } : null
    h.waypointDist = this.waypoint ? Math.hypot(this.waypoint.x - v.x, this.waypoint.z - v.z) : 0
    h.heading = v.psi
    h.altitude = Math.round(this.ctx.hf.at(v.x, v.z))
    h.lights = this.sky.night > 0.25 || this.lightsOn
    h.photoCredit = this.world.facades.shown > 0
    h.radio = this.audio.onAir
    h.carName = v.spec.name
    if (this.servicePrompt) {
      const cost = Math.round((v.spec.tank - v.fuel) * 46 + (100 - v.hp) * 5)
      h.prompt = cost >= 5 ? `[F] ${this.player.spec.engineNote ? 'Yakıt' : 'Hızlı şarj'} + onarım · ₺${cost}` : ''
    } else if (v.fuel > 0) h.prompt = ''
    h.foot = this.onFoot
    h.lift = (this.onFoot && !this.inHome && this.block?.hud) || null
    const cb = this.combat,
      wp = cb.weapon
    h.hero = this.onFoot ? { hp: Math.ceil(cb.hp), armor: Math.ceil(cb.armor), weapon: wp.n, id: wp.id, clip: cb.clip[wp.id] ?? 0, ammo: cb.ammo[wp.id] ?? 0, melee: !wp.clip, reloading: cb.reloadT > 0, aim: cb.aiming || (this.locked && wp.clip > 0), hit: cb.hitMark > 0, lock: this.locked || this.noLock || this.touchActive } : null
    h.boost = Math.ceil(this.boost)
    h.match = this.match.view(this.inStand || Math.hypot(this.camera.position.x - STADIUM.x, this.camera.position.z - STADIUM.z) < 260)
    if (this.onFoot) {
      let sh = this.shopOpen || this.inHome || this.inShop ? null : this.nearShop()
      if (this.atCar()) sh = null
      const hr = this.peds.hero
      const steal = this.shopOpen || this.inHome || this.inShop ? null : this.stealTarget()
      const talker = this.shopOpen ? null : this.peds.nearestTalker(hr.x, hr.z, 2.7)
      const own = this.shopOpen || talker || this.job ? null : this.peds.nearestTalker(hr.x, hr.z, 2.7, true)
      const lt = this.nearLoot()
      const hd = this.inHome || this.inShop ? null : this.nearHouseDoor()
      const tale = this.hud.sleeping || this.hud.chat || this.hud.bell ? '' : (this.saga?.prompt() || this.block?.prompt() || '')
      h.prompt = tale ? tale : this.busy || this.hud.sleeping || this.hud.chat || this.hud.bell ? '' : this.inStand ? (this.match.arms ? '[F] Bırak · [E] Stadyumdan çık' : '[F] Omuz omuza · [E] Stadyumdan çık') : this.matchSpot() ? this.matchPrompt() : this.pick ? '[E] Pimi oturt' : this.job ? (lt ? `[E] ${lt.n} · al` : this.nearLeave() ? '[E] Sessizce çık' : 'Eşyaları topla · koşma, ses yapma') : this.inShop ? (this.shopOpen ? '' : this.nearCounter() ? (this.mallCounter() ? `[E] ${this.mallCounter()!.brand.n} · ${this.mallCounter()!.brand.role} ile alışveriş${this.employedAt(this.mallShop(this.mallCounter()!)) ? ' ya da iş başı' : ''}` : this.employedAt(this.inShop) ? '[E] İşe başla ya da alışveriş yap' : `[E] ${this.inShop.npc.role} ile alışveriş · iş başvurusu`) : this.nearShopDoor() ? '[E] Dışarı çık' : own ? `[E] ${own.name} ile konuş` : (this.inShop.kind === 'mall' ? 'Mağazalara gir, tezgâha yaklaş: alışveriş · çıkış kapısına yaklaş: çık' : 'Tezgâha yaklaş: alışveriş · kapıya yaklaş: çık')) : this.inMosque ? (this.namaz >= 0 ? '[E] Namazı bırak' : this.nearLeave() ? '[E] Camiden çık' : hr.z < HALL.z + 4 ? `[E] Safa dur · ${NAMAZ[prayer(this.sky.hour).now]} namazı kıl` : 'Öne, saflara yürü: namaz kıl · kapı: çık') : this.inHome ? (this.nearBed() ? '[E] Uyu · sabaha kadar' : this.atKin && this.talkFirst() ? `[E] ${this.talkFirst()!.name} ile konuş` : this.nearLeave() ? '[E] Evden çık' : own ? `[E] ${own.name} ile konuş` : this.atKin ? ( 'Yanlarına git: sohbet et · kapıya yaklaş: çık') : 'Yatağa yaklaş: uyu · kapıya yaklaş: çık') : !this.shopOpen && !this.nearCar() && this.nearMosque() ? `[E] ${this.nearMosque()!.n} · içeri gir` : this.nearHomeDoor() ? '[E] Kaya Apartmanı · evin ya da babaannenle deden' : !this.shopOpen && !sh && this.nearCar() ? '[E] Araca bin' : !this.shopOpen && !sh && steal ? (steal.own ? `[E] ${steal.own.spec.name} · araca bin` : `[E] ${steal.kerb ? SPECS[steal.kerb.spec].name : steal.ai!.v.spec.name} · aracı çal`) : this.nearBusStop() && !this.shopOpen ? (this.bus?.waiting ? '[E] Beklemeden git' : '[E] Otobüse bin · ₺5 · ' + this.nearBusStop()!.n) : this.shopOpen ? '' : sh ? ((INTERIOR_KINDS as string[]).includes(sh.kind) ? `[E] ${sh.n} · içeri gir` : `[E] ${sh.n} · ${sh.npc.role} ile konuş`) : hd && !talker && !this.nearCar() ? (hd.robbed ? 'Bu ev boşaltılmış' : '[E] Kilidi zorla · ev soy') : talker ? `[E] ${talker.name ?? 'Yaya'} ile konuş` : this.nearCar() ? '[E] Araca bin' : own ? `[E] ${own.name} ile konuş` : !h.hero!.lock ? 'Nişan ve dövüş için ekrana tıkla' : ''
    }
    if (this.onFoot && !this.busy && !h.sleeping && !h.chat && !h.bell && !this.pick) {
      if (this.inShop && !this.shopOpen && this.nearCounter() && this.trade?.bizOf(this.inShop, this.career.s)) h.prompt = '[E] Dükkânını yönet'
      else if (!this.nearHomeDoor() && !this.matchSpot()) h.prompt = this.workSpot()?.text ?? h.prompt
    } else if (!this.onFoot && v.speed < 3 && !h.prompt && h.mode === 'play') h.prompt = `[E] Araçtan çık${this.career.s.job && Math.hypot(this.career.s.job.site.x - v.x, this.career.s.job.site.z - v.z) < this.career.s.job.site.r + 12 ? ' · iş yerindesin' : ''}`
    h.mode = this.hud.mode
  }

  // ---------- map API for the UI ----------
  private self = { x: 0, z: 0, psi: 0 }
  /** where the player is on the map: on foot the walker, not the parked car; inside a building the door they went in by */
  private mapSelf() {
    if (!this.onFoot) return this.player
    const h = this.peds.hero
    if (!this.inShop && !this.inHome) this.self = { x: h.x, z: h.z, psi: h.yaw }
    return this.self
  }
  drawMini(ctx: CanvasRenderingContext2D, w: number, h: number) {
    if (!this.map) return
    const v = this.mapSelf()
    this.map.drawMini(ctx, w, h, v.x, v.z, v.psi, this.onFoot ? 300 : 360 + this.player.speed * 4, this.markers())
  }
  drawFull(ctx: CanvasRenderingContext2D, w: number, h: number, view: { cx: number; cz: number; scale: number }) {
    const v = this.mapSelf()
    this.map.drawFull(ctx, w, h, v.x, v.z, v.psi, this.markers(), view)
  }
  markers(): MapMarkers {
    const target = this.mission ?? null
    return {
      gps: this.gps,
      mission: target,
      guns: this.world.shops.filter((s) => s.id >= 210000 && s.id < 210100).map((s) => ({ x: s.x, z: s.z })),
      garages: this.world.shops.filter((s) => s.kind === 'garage').map((s) => ({ x: s.x, z: s.z })),
      pins: this.mapPins(),
      home: this.world.home ? { x: this.world.home.doorX, z: this.world.home.doorZ } : null,
      waypoint: this.waypoint,
      filters: this.mapFilters,
      selected: this.mapSelected,
      turns: this.steps.filter((q) => q.dir !== 'E').map((q) => ({ x: q.x, z: q.z })),
      police: this.traffic?.police.map((p) => ({ x: p.v.x, z: p.v.z })),
    }
  }
  private workPins() {
    const s = this.career.s,
      out: NonNullable<MapMarkers['pins']> = []
    if (s.job) out.push({ x: s.job.site.x, z: s.job.site.z, ch: 'İ', col: '#1f7a8c', label: `İş yerin · ${s.job.site.n}` })
    if (s.stall?.spot) out.push({ x: s.stall.spot.x, z: s.stall.spot.z, ch: 'T', col: '#d9861c', label: 'Tezgâhın' })
    for (const b of s.biz) out.push({ x: b.spot.x, z: b.spot.z, ch: '₺', col: '#1f8a4c', label: b.name })
    for (const h of s.homes) out.push({ x: h.x, z: h.z, ch: 'E', col: '#3a5fc4', label: h.n })
    return out
  }
  private pinList: NonNullable<MapMarkers['pins']> = []
  private mapPins() {
    if (!this.pinList.length)
      this.pinList = [
        ...this.world.shops.filter((s) => s.kind === 'mall').map((s) => ({ x: s.x, z: s.z, ch: 'A', col: '#7a4fd0', label: s.n })),
        ...this.world.shops.filter((s) => s.kind === 'fan').map((s) => ({ x: s.x, z: s.z, ch: '23', col: '#6d1429', label: 'Elazığspor Store' })),
        ...this.workPins(),
        { ...this.match.office(), ch: 'M', col: '#8c1c36', label: 'Stadyum gişesi · Elazığspor maçı' },
        ...this.world.plazas.filter((p) => this.world.shops.some((s) => s.kind === 'vendor' && Math.hypot(s.x - p.x, s.z - p.z) < p.r + 4)).map((p) => ({ x: p.x, z: p.z, ch: 'Y', col: '#c4742a', label: 'Yöresel lezzetler' })),
      ]
    const pins = this.multi.hud.state === 'on' ? [...this.pinList, ...this.multi.pins()] : this.pinList
    return this.thief ? [...pins, { x: this.thief.at.x, z: this.thief.at.z, ch: '!', col: '#e0281e', label: 'Hırsız' }] : pins
  }
  playerPos() {
    return { x: this.player.x, z: this.player.z }
  }

  get gone() {
    return this.disposed
  }
  dispose() {
    this.canvas.removeEventListener('webglcontextlost', this.onLost)
    this.canvas.removeEventListener('webglcontextrestored', this.onBack)
    clearInterval(this.lostT)
    this.bubbles?.dispose()
    this.disposed = true
    cancelAnimationFrame(this.raf)
    window.removeEventListener('keydown', this.onKey)
    window.removeEventListener('keyup', this.onKeyUp)
    window.removeEventListener('resize', this.onResize)
    window.removeEventListener('pointermove', this.onPointerMove)
    window.removeEventListener('pointerup', this.onPointerUp)
    window.removeEventListener('pointercancel', this.onPointerUp)
    window.removeEventListener('wheel', this.onWheel)
    document.removeEventListener('pointerlockchange', this.onLock)
    this.probe?.dispose()
    this.renderer.dispose()
  }
}
