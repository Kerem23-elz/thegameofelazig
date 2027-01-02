import { Villages } from './villages'
import { applyCorrections } from './corrections'
import { buildClubStores } from './clubstore'
import { buildGunShops } from './gunshops'
import { Balconies } from './balconies'
import { buildGraffiti } from './graffiti'
import { Occluder } from './occluder'
import { buildBillboards, type Billboard } from './billboards'
import { StreetShops } from './streetshops'
import { MapillaryFacades } from './mapillaryFacades'
import { KerbCars } from './kerbcars'
import { Grass } from './grass'
import { buildVendors } from './vendors'
import { HouseDoors } from './burglary'
import type { GroundInfo } from './terrain'
import * as THREE from 'three'
import { Heightfield, pointInPoly, type WorldData } from './data'
import { findJunctions } from './junctions'
import { BuildingIndex, NavGraph, RoadIndex } from './roadnet'
import { buildTerrain } from './terrain'
import { buildRoads } from './roads'
import { buildRivers, makeRivers } from './river'
import { buildKofteciler } from './kofteciler'
import { buildLake, lakeOutline } from './lake'
import { buildBusStops, type BusStop } from './busstops'
import { buildBuildings, buildMosques, type MosqueInfo } from './buildings'
import { buildLandmarks, mallBuilding } from './landmarks'
import { buildPlazas, type Plaza } from './plazas'
import { buildParks } from './parks'
import { fillLots } from './fillers'
import { buildKeban, buildWelcome, kebanReservoir } from './districts'
import { EXTRA_LANDMARKS } from './signature'
import { buildGarages, planGarages } from './garages'
import { Lamp } from '../graphics/lightPool'
import { buildHome, grandparents, type HomeInfo } from './home'
import type { LMTarget } from './landmarkmodels'
import { buildShops, type Shop, type NpcDef } from './shops'
import { blocksOnLandmarks, buildLandmarkModels, levelGround, replacedBuildings, resolveLandmarks } from './landmarkmodels'
import type * as THREE_T from 'three'
import { buildProps, type FuelStop, type Landmark, type PropsResult } from './props'
import { surface } from '../graphics/surfaces'
import { prepareBody } from './body'
import { rest, tick } from './util'

export class World {
  group = new THREE.Group()
  hf!: Heightfield
  graph!: NavGraph
  roadIndex!: RoadIndex
  bIndex!: BuildingIndex
  props!: PropsResult
  mosques: MosqueInfo[] = []
  fuelStops: FuelStop[] = []
  landmarks: Landmark[] = []
  flags: THREE_T.Mesh[] = []
  heights: number[] = []
  plazas: Plaza[] = []
  plazaUpdate: (night: number) => void = () => undefined
  busStops: BusStop[] = []
  busUpdate: (night: number) => void = () => undefined
  parkUpdate: (night: number) => void = () => undefined
  lmUpdate: (night: number) => void = () => undefined
  lmCount = 0
  villages!: Villages
  balconies!: Balconies
  occluder!: Occluder
  street!: StreetShops
  /** nearby house fronts modelled after street photos (Mapillary) */
  facades!: MapillaryFacades
  kerbCars!: KerbCars
  grass!: Grass
  lake!: THREE.Group
  doors!: HouseDoors
  /** round obstacles on the squares (food stalls) */
  solids: { x: number; z: number; r: number }[] = []
  billboards: Billboard[] = []
  shops: Shop[] = []
  home: HomeInfo | null = null
  block: LMTarget | null = null
  garageExits = new Map<number, { x: number; z: number; psi: number }>()
  shopNpcs: NpcDef[] = []
  shopUpdate: (night: number, x: number, z: number) => void = () => undefined

  kofteUpdate: Awaited<ReturnType<typeof buildKofteciler>>['update'] = () => undefined

  constructor(public data: WorldData) {}

  /** whatever was added to the town by hand gets its dot on the map, its card and its place in the search as well */
  private putOnMap() {
    const P = this.data.pois
    const near = new Set(P.map((p) => p.n + Math.round(p.x / 90) + ',' + Math.round(p.z / 90)))
    const add = (n: string, k: string, x: number, z: number) => {
      for (const i of [-1, 0, 1]) for (const j of [-1, 0, 1]) if (near.has(n + (Math.round(x / 90) + i) + ',' + (Math.round(z / 90) + j))) return
      near.add(n + Math.round(x / 90) + ',' + Math.round(z / 90))
      P.push({ n, k, x, z })
    }
    const KIND: Record<string, string> = { market: 'convenience', garage: 'car_repair', vendor: 'restaurant', fan: 'clothes', mall: 'mall', bakery: 'bakery', cafe: 'cafe', restaurant: 'restaurant', bank: 'bank', pharmacy: 'pharmacy', clothes: 'clothes', fuel: 'fuel' }
    for (const s of this.shops) add(s.n, KIND[s.kind] ?? 'shop', s.x, s.z)
    for (const s of this.busStops) add(s.n, 'bus_station', s.x, s.z)
    for (const s of this.plazas) add(s.name, 'square', s.x, s.z)
    for (const m of this.mosques) if (!P.some((p) => (p.k === 'place_of_worship' || p.m) && Math.hypot(p.x - m.x, p.z - m.z) < 45)) add(m.name ?? 'Mahalle Camii', 'place_of_worship', m.x, m.z)
    if (this.home) add('Kaya Apartmanı', 'apartments', this.home.exitX, this.home.exitZ)
    for (const l of this.data.landmarks ?? []) add(l.n, ({ stadium: 'stadium', hospital: 'hospital', gov: 'government', school: 'school', university: 'university', mosque_big: 'place_of_worship', mosque_old: 'place_of_worship', hotel: 'hotel', tomb: 'tomb' } as Record<string, string>)[l.a] ?? 'attraction', l.x, l.z)
  }

  static async build(data: WorldData, report: (p: number, msg: string) => void): Promise<World> {
    const w = new World(data)
    const step = async (p: number, msg: string) => {
      report(p, msg)
      await tick()
    }
    await step(0.05, 'Yükseklik haritası işleniyor · Elazığ platosu')
    w.hf = new Heightfield(data.elev.n, new Float32Array(data.elev.data), data.bounds)
    w.hf.lake = { cx: 4950, cz: 5000, a: 1000, b: 1500, W: 1072, D: 14, sIn: 170, sOut: 130 }
    data.areas.push({ t: 'water', p: lakeOutline(w.hf) } as (typeof data.areas)[number])

    const keban = kebanReservoir(w.hf)
    data.areas.push({ t: 'water', p: keban.outline, n: 'Keban Baraj Gölü' })
    w.hf.rivers = makeRivers(data)
    w.hf.rivers.bridges(data.roads, w.hf)
    data.pois.push({ n: 'Fırat Nehri', k: 'attraction', x: -9890, z: -3560 }, { n: 'Murat Nehri', k: 'attraction', x: 15990, z: -1120 })
    // the faculty is only a bus stop in the map data; its building has no name there (place: the faculty's own web site)
    data.pois.push({ n: 'Teknoloji Fakültesi', k: 'university', x: -2552, z: -741 })
    for (const p of data.pois) if (p.n === 'fırat teknokent') p.n = 'Fırat Teknokent'
    data.pois.push({ n: 'Keban Barajı', k: 'attraction', x: -9540, z: -3800 })
    applyCorrections(data)
    await step(0.12, 'Yol ağı kuruluyor · ' + data.roads.length.toLocaleString('tr-TR') + ' gerçek yol')
    await rest()
    w.graph = new NavGraph(data.roads)
    await rest()
    w.roadIndex = new RoadIndex(data.roads)
    await rest()
    w.graph.setJunctions(findJunctions(w.graph, w.roadIndex))

    await step(0.2, 'Bina izleri indeksleniyor · ' + data.buildings.length.toLocaleString('tr-TR') + ' bina')
    const extra = await fillLots(data, w.hf, w.roadIndex, 8500, EXTRA_LANDMARKS.filter((e) => e.w).map((e) => ({ x: e.x, z: e.z, r: e.a === 'nature' ? 68 : Math.max(e.w!, e.l ?? 0) / 2 + 12 })))
    // none of them may stand in a landmark (the stadium, a mosque, a school…)
    const real = data.buildings.length
    data.buildings = data.buildings.concat(extra.buildings)
    await rest()
    const onSite = blocksOnLandmarks(resolveLandmarks(data, new BuildingIndex(data.buildings), w.roadIndex), data.buildings, real)
    const gone = [...onSite].map((i) => data.buildings[i].p)
    data.buildings = data.buildings.filter((_, i) => !onSite.has(i))
    data.pois = data.pois.concat(extra.shops.filter((s) => !gone.some((p) => pointInPoly(p, s.x, s.z))))
    await rest()
    const gp = planGarages(data, w.hf, w.roadIndex, data.buildings)
    data.buildings = data.buildings.concat(gp.footprints)
    await rest()
    w.bIndex = new BuildingIndex(data.buildings)
    await rest()
    const lmTargets = resolveLandmarks(data, w.bIndex, w.roadIndex)
    levelGround(lmTargets, w.hf)
    const mosquePoly = new Set<number>()
    for (const p of data.pois) {
      if (!p.m && p.k !== 'place_of_worship') continue
      let bi = w.bIndex.findAt(p.x, p.z)
      if (bi < 0) bi = w.bIndex.nearestBuilding(p.x, p.z, 18)
      if (bi >= 0) mosquePoly.add(bi)
    }

    await step(0.3, 'Arazi kaplanıyor · Harput yamaçları')
    const terrainG = await buildTerrain(data, w.hf)
    terrainG.name = 'st:terrain'
    w.group.add(terrainG)
    await rest()
    w.lake = buildLake(w.hf)
    w.group.add(w.lake)
    await rest()
    w.group.add(buildRivers(w.hf.rivers, w.hf))
    await rest()
    const dam = buildKeban(w.hf, keban)
    dam.group.name = 'st:keban'
    w.group.add(dam.group)
    await rest()
    const wel = buildWelcome(data, w.hf, w.roadIndex)
    wel.name = 'st:welcome'
    w.group.add(wel)

    await step(0.5, 'Asfalt seriliyor · caddeler, kaldırımlar')
    const roadsG = buildRoads(data.roads, w.hf, w.graph, w.roadIndex).group
    roadsG.name = 'st:roads'
    w.group.add(roadsG)

    await step(0.62, 'Binalar yükseliyor · cepheler, pencereler')
    await rest()
    const sh = buildShops(data, w.hf, w.roadIndex, w.bIndex)
    sh.group.name = 'st:shops'
    w.group.add(sh.group)
    w.shops = sh.shops
    w.shopNpcs = sh.npcs
    await rest()
    const ga = buildGarages(gp.plans, w.hf)
    w.group.add(ga.group)
    w.shops = w.shops.concat(ga.shops)
    w.shopNpcs = w.shopNpcs.concat(ga.npcs)
    w.garageExits = ga.exits
    w.shopUpdate = (n, x, z) => {
      sh.update(n, x, z)
      ga.update(n, x, z)
    }
    w.block = lmTargets.find((t) => t.n === 'Kaya Apartmanı') ?? null
    w.home = buildHome(w.block ?? undefined)
    if (w.home) w.group.add(w.home.interior)
    const skipB = replacedBuildings(lmTargets)
    data.buildings.forEach((bd, i) => {
      if (w.hf.inLake(bd.p[0], bd.p[1], 40) || keban.has(bd.p[0], bd.p[1])) skipB.add(i)
    })
    for (const i of sh.skipBuildings) skipB.add(i)
    for (const p of gp.plans) skipB.add(p.building)
    // malls get a commercial glass front instead of flats with balconies
    for (const p of data.pois) {
      const i = p.k === 'mall' ? mallBuilding(data, p) : -1
      if (i >= 0) data.buildings[i].t = 5
    }
    await rest()
    const b = buildBuildings(data.buildings, w.hf, mosquePoly, skipB)
    b.group.name = 'st:buildings'
    w.group.add(b.group)
    w.mosques = b.mosques
    w.heights = b.heights
    await rest()
    w.balconies = new Balconies(b.apts, w.bIndex)
    await rest()
    w.occluder = new Occluder(data.buildings, skipB, b.heights, b.baseY)
    await rest()
    w.group.add(buildGraffiti(w.bIndex, w.roadIndex, w.hf, data.buildings, skipB))
    w.group.add(w.balconies.group)
    await rest()
    w.street = new StreetShops(b.shopWalls, w.hf, w.bIndex)
    w.group.add(w.street.group)
    await rest()
    w.villages = new Villages(data.villages ?? [], w.hf, w.roadIndex, w.bIndex)
    w.group.add(w.villages.group)
    await rest()
    w.facades = new MapillaryFacades(data, skipB, data.buildings, b.heights, w.hf, w.roadIndex, w.bIndex, w.balconies)
    w.group.add(w.facades.group)

    await step(0.78, 'Camiler ve minareler dikiliyor · ' + b.mosques.length)
    w.group.add(buildMosques(b.mosques))

    await rest()
    const pk = buildParks(data, w.hf, w.roadIndex, w.bIndex)
    pk.group.name = 'st:parks'
    w.group.add(pk.group)
    w.parkUpdate = pk.update

    await step(0.86, 'Ağaçlar, sokak lambaları, tabelalar yerleştiriliyor')
    await rest()
    w.props = await buildProps(data, w.hf, w.graph, w.roadIndex, w.bIndex, b.heights, b.baseY, pk.blocked, sh.handled)
    w.props.group.name = 'st:props'
    w.group.add(w.props.group)
    w.fuelStops = [...w.props.fuelStops, ...sh.fuelStops]
    w.landmarks = w.props.landmarks

    await rest()
    const bs = await buildBusStops(data, w.hf, w.roadIndex, w.bIndex)
    bs.group.name = 'st:busstops'
    w.group.add(bs.group)
    w.busStops = bs.stops
    w.busUpdate = bs.update

    await rest()
    w.kerbCars = await KerbCars.build(data.roads, w.hf, w.graph, w.roadIndex, w.bIndex)
    w.group.add(w.kerbCars.group)

    await rest()
    const gs = buildGunShops(w.hf, w.roadIndex, w.bIndex)
    w.group.add(gs.group)
    w.shops.push(...gs.shops)

    await rest()
    const pz = buildPlazas(data, w.hf, w.roadIndex, w.bIndex)
    pz.group.name = 'st:plazas'
    w.group.add(pz.group)
    w.plazas = pz.plazas
    w.plazaUpdate = pz.update
    await rest()
    const vd = await buildVendors(w.plazas, w.hf, w.roadIndex, w.bIndex)
    w.group.add(vd.group)
    w.shops.push(...vd.shops)
    w.shopNpcs.push(...vd.npcs)
    await rest()
    const kf = await buildKofteciler(data, w.hf)
    w.group.add(kf.group)
    w.shops.push(...kf.shops)
    w.shopNpcs.push(...kf.npcs)
    for (const f of kf.fronts) {
      w.street.block(f.x, f.z, 4.4)
      w.kerbCars.clear(f.x, f.z, 9)
    }
    w.kofteUpdate = kf.update
    w.solids = vd.solids.concat(dam.solids, kf.solids)

    for (const k of ['plaster', 'wood', 'paving', 'tile'] as const) {
      surface(k, '#ffffff')
      await rest()
    }
    const lmm = await buildLandmarkModels(lmTargets, w.hf)
    lmm.group.name = 'st:landmarks'
    w.group.add(lmm.group)
    w.lmUpdate = lmm.update
    w.lmCount = lmm.count
    const kaya = lmTargets.find((t) => t.n === 'Kaya Apartmanı')
    if (kaya) {
      const kin = grandparents(kaya)
      w.shopNpcs.push(...kin)
      // by night the light of their living room falls on their faces
      const lamp = new Lamp('#ffd9a6', 0, 5, 1.6)
      const yaw = kin[0].yaw
      lamp.position.set((kin[0].x + kin[1].x) / 2 + Math.sin(yaw) * 1.1, kin[0].y! + 1.9, (kin[0].z + kin[1].z) / 2 + Math.cos(yaw) * 1.1)
      w.group.add(lamp)
      w.lmUpdate = (n) => {
        lmm.update(n)
        lamp.intensity = n * 3.2
      }
    }

    await rest()
    const lm = buildLandmarks(data, w.hf, w.roadIndex)
    lm.mallDoors.forEach((d, i) => {
      w.shops.push({ id: 200000 + i, n: d.n, kind: 'mall', x: d.x, z: d.z, poly: d.poly, fuel: false, npc: { x: d.x, z: d.z, yaw: 0, name: 'Güvenlik', role: 'Güvenlik görevlisi', shopId: 200000 + i, shirt: '#1b3a6b', coat: false, female: false, scarf: false, skin: 0, hair: 0 } })
    })
    await rest()
    const cs = await buildClubStores([...lm.stores, { n: 'Elazığspor Store · Stadyum', x: -2396, z: 456.6, nx: 0, nz: 1, w: 24, h: 3.95, y: w.hf.at(-2414, 382) }], w.hf)
    cs.group.name = 'st:clubstores'
    w.group.add(cs.group)
    w.shops.push(...cs.shops)
    for (const d of lm.mallDoors) w.kerbCars.clear(d.x, d.z, 9)
    for (const d of w.shops) if (d.kind === 'fan' || d.kind === 'vendor') w.kerbCars.clear(d.x, d.z, 5)
    lm.group.name = 'st:landmarks'
    w.group.add(lm.group)
    w.flags = lm.flags

    await rest()
    const bb = buildBillboards(
      data,
      w.hf,
      w.roadIndex,
      w.bIndex,
      [
        ...lmTargets.map((t) => ({ x: t.x, z: t.z, r: Math.hypot(t.w, t.l) / 2 })),
        ...w.plazas.map((t) => ({ x: t.x, z: t.z, r: t.r })),
        ...gp.plans.map((t) => ({ x: t.x, z: t.z, r: Math.hypot(t.w, t.d) / 2 })),
        ...w.busStops.map((t) => ({ x: t.x, z: t.z, r: 3 })),
        ...w.shops.map((t) => ({ x: t.x, z: t.z, r: 4 })),
        ...w.fuelStops.map((t) => ({ x: t.x, z: t.z, r: 14 })),
      ],
      w.home ? { x: w.home.doorX, z: w.home.doorZ } : null,
    )
    w.group.add(bb.group)
    w.billboards = bb.list
    w.solids = w.solids.concat(bb.solids)

    // shops with a modelled front keep their piece of wall to themselves
    for (const s of w.shops) if (!s.poly) w.street.block(s.x, s.z, 7)
    await rest()
    w.doors = new HouseDoors(b.apts, w.hf, w.roadIndex, w.bIndex, [...w.shops, ...(w.home ? [{ x: w.home.doorX, z: w.home.doorZ }] : [])])
    w.doors.onDoor = (x, z) => w.street.block(x, z, 4.6)
    w.group.add(w.doors.group)
    w.facades.doors = w.doors
    w.facades.taken = [...w.shops, ...(w.home ? [{ x: w.home.doorX, z: w.home.doorZ }] : [])]

    // grass keeps clear of everything that is paved or built on
    const discs: [number, number, number][] = [
      ...w.plazas.map((p): [number, number, number] => [p.x, p.z, p.r + 1]),
      ...gp.plans.map((p): [number, number, number] => [p.x, p.z, Math.hypot(p.w, p.d) / 2 + 3]),
      ...w.busStops.map((p): [number, number, number] => [p.x, p.z, 3]),
      ...w.shops.map((p): [number, number, number] => [p.x, p.z, 2.5]),
      ...lmTargets.map((p): [number, number, number] => [p.x, p.z, Math.hypot(p.w, p.l) / 2]),
      ...bb.solids.map((p): [number, number, number] => [p.x, p.z, 0.6]),
    ]
    const dg = new Map<string, [number, number, number][]>()
    for (const d of discs)
      for (let i = Math.floor((d[0] - d[2]) / 40); i <= Math.floor((d[0] + d[2]) / 40); i++)
        for (let j = Math.floor((d[1] - d[2]) / 40); j <= Math.floor((d[1] + d[2]) / 40); j++) {
          const k = i + ',' + j
          const l = dg.get(k)
          if (l) l.push(d)
          else dg.set(k, [d])
        }
    await rest()
    w.grass = new Grass(terrainG.userData.ground as GroundInfo, (x, z) => {
      const r = w.roadIndex.nearest(x, z, 14)
      if (r && r.d < r.hw + 0.62) return true
      if (w.bIndex.insideAny(x, z) || w.bIndex.resolve(x, z, 0.7)) return true
      if (dg.get(Math.floor(x / 40) + ',' + Math.floor(z / 40))?.some((d) => Math.hypot(d[0] - x, d[1] - z) < d[2])) return true
      return pk.blocked(x, z) || w.hf.inLake(x, z, 3)
    })
    w.group.add(w.grass.group)

    w.putOnMap()
    // the limbs people are made of
    await prepareBody(['fist', 'foreArm', 'upArm', 'shin', 'shoe'], true)
    await step(0.98, 'Son rötuşlar')
    return w
  }
}
