// Trailer director: steps the game with a virtual clock, flies a drone / chase cameras,
// composites titles over the WebGL frame and ships every frame to a local receiver.
// Dev tool only (not part of the production build).
const W = 1920, H = 1080, FPS = 30, DT = 1000 / FPS
const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2)
const lerp = (a, b, t) => a + (b - a) * t
const clamp = (v, a, b) => Math.max(a, Math.min(b, v))

export async function run(opts = {}) {
  const g = window.game
  const hf = g.ctx.hf
  const only = opts.only // optional array of shot names
  const maxFrames = opts.maxFrames ?? 1e9
  const send = opts.send !== false

  // ---- virtual time + manual rAF ----
  if (!window.__dir) {
    const realNow = performance.now.bind(performance)
    const d = (window.__dir = { vt: realNow(), pend: [] })
    performance.now = () => d.vt
    window.requestAnimationFrame = (cb) => (d.pend.push(cb), d.pend.length)
    window.cancelAnimationFrame = () => {}
    await new Promise((r) => setTimeout(r, 400))
  }
  const D = window.__dir
  const step = (scale = 1) => {
    D.vt += DT * scale
    if (!D.pend.length) D.pend.push((t) => g.frame(t)) // game loop dies when the pane is throttled
    const cbs = D.pend.splice(0)
    for (const cb of cbs) cb(D.vt)
  }

  const gl = g.renderer.domElement
  const out = document.createElement('canvas')
  out.width = W; out.height = H
  const c = out.getContext('2d')
  const post = (name, body) => fetch('http://127.0.0.1:5199/' + name, { method: 'POST', body })

  const setCam = (x, y, z, tx, ty, tz, fov = 50, roll = 0) => {
    const gy = hf.at(x, z) + (opts.low ?? 1.2)
    g.drone = { x, y: Math.max(y, gy), z, tx, ty, tz, fov, roll }
  }
  const orbit = (cx, cy, cz, r0, r1, a0, a1, h0, h1, look, u, fov = 48) => {
    const e = ease(u)
    const r = lerp(r0, r1, e), a = lerp(a0, a1, e), h = lerp(h0, h1, e)
    setCam(cx + Math.sin(a) * r, cy + h, cz + Math.cos(a) * r, cx, cy + look, cz, fov)
  }
  const park = (x, z) => (toCar(), g.setCar('sahin', { x: x + 40, z: z + 40, psi: 0 }))

  const LM = Object.fromEntries(g.world.landmarks.map((l) => [l.name, l]))
  const at = (x, z) => ({ x, z, y: hf.at(x, z) })
  const U = at(2583, -3491), E = at(2506, -3511), S = at(2392, -3330)
  const K = LM['Harput Kalesi'], M = LM['Meydan Camii'], A = LM['Elazığ Arkeoloji ve Etnografya Müzesi'], P = { ...LM['Cumhuriyet Meydanı'], z: -83 }

  const keysOff = () => ['KeyW', 'KeyA', 'KeyD', 'KeyS', 'Space'].forEach((k) => g.keys.delete(k))
  const toCar = () => { if (g.atKin) g.leaveHome(); if (!g.onFoot) return; g.peds.moveHero(g.player.x, g.player.z, 0, 0); g.toggleFoot(); if (g.onFoot) console.warn('still on foot') }
  const LONG = { x: -1504.25 - 0.10249 * 2.5 - 0.99473 * 10, z: 514.04 - 0.99473 * 2.5 + 0.10249 * 10, dx: -0.99473, dz: 0.10249 } // a long straight one without houses ahead
  const drive = (id, hour, cam, k = { x: -985, z: -128, dx: 0.93, dz: 0.367 }) => {
    delete g.stepHero; g.lightsOn = hour > 19
    g.post.grade.uniforms.uWet.value = 0
    g.drone = null
    keysOff()
    if (g.inShop) { g.leaveShop(); g.closeShop() }
    toCar()
    const off = k === LONG ? 4.4 : 2 // straight street east of the square
    g.setCar(id, { x: k.x - k.dz * off, z: k.z + k.dx * off, psi: Math.atan2(k.dx, k.dz) })
    g.sky.setHour(hour)
    g.camMode = cam
    g.keys.add('KeyW')
    // the camera starts behind the car, not where the last shot left it; parts from an earlier crash go
    const v = g.player
    g.camPos.set(v.x - k.dx * 7.5, v.y + 2.8, v.z - k.dz * 7.5)
    for (const d of g.debris.splice(0)) d.m.parent?.remove(d.m)
  }

  const leave = () => { if (g.atKin) g.leaveHome(); delete g.stepHero; g.closeShop(); if (g.job) g.leaveFlat(); if (g.inShop) g.leaveShop() }
  const walk = (x, z, yaw) => { g.stepHero = () => {}; g.sky.rainTarget = g.sky.rain = 0; g.post.grade.uniforms.uWet.value = 0; g.lightsOn = false; keysOff(); if (!g.onFoot) { g.player.vx = g.player.vz = 0; g.toggleFoot() } g.setCar('sahin', { x: x - 60, z: z + 60, psi: 0 }); if (!g.onFoot) g.toggleFoot(); g.peds.moveHero(x, z, yaw, 0) }
  const stalls = g.world.shops.filter((q) => q.kind === 'vendor' && Math.hypot(q.x - P.x, q.z - P.z) < 30)
  // open side of a roadside shop: its door lies 1.3 m before the front
  const front = (f) => { let best = [0, 1], bd = -1; for (let i = 0; i < 32; i++) { const a = (i * Math.PI) / 16, x = Math.sin(a), z = Math.cos(a); let d = 0; for (let r = 0.5; r < 7; r += 0.5) if (g.world.bIndex.insideAny(f.x - x * r, f.z - z * r)) d++; for (let r = 0.5; r < 7; r += 0.5) if (g.world.bIndex.insideAny(f.x + x * r, f.z + z * r)) d -= 2; const s = d + (g.world.bIndex.insideAny(f.x - x * 1.45, f.z - z * 1.45) ? 20 : 0); if (s > bd) { bd = s; best = [x, z] } } return { x: best[0], z: best[1] } }

  if (opts.pr) { g.adaptRes = () => {}; g.renderer.setPixelRatio(opts.pr); g.post.composer.setPixelRatio(opts.pr) }
  g.thiefT = 1e9
  const look0 = { gakgos: undefined, kit: undefined, ...g.look }

  // ---- shots ----
  const shots = [
    { name: 'castle', dur: 6.5, label: ['HARPUT KALESİ', 'Elazığ · 1386 m'], setup() { g.startRun(); g.cancelMissionPublic && g.cancelMissionPublic(); park(K.x, K.z); g.sky.setHour(10) }, cam(u) { orbit(K.x, K.y, K.z, 150, 78, -0.95, -0.2, 30, 15, 16, u, 46) } },
    { name: 'mosque', dur: 2.6, label: ['HARPUT ULU CAMİİ', '1156 · Artuklu · eğik tuğla minare'], setup() { park(U.x, U.z); g.sky.setHour(10.8) }, cam(u) { orbit(U.x, U.y, U.z, 70, 46, (opts.ua ?? 0.5) , (opts.ua ?? 0.5) + 1.1, 26, 13, 11, u, 50) } },
    { name: 'kaya', dur: 2.9, label: null, setup() { const h = g.world.home; park(h.doorX + 90, h.doorZ + 90); g.sky.setHour(14.5); this.h = h; const n = g.world.roadIndex.nearest(h.exitX, h.exitZ, 60); const l = Math.hypot(n.x - h.doorX, n.z - h.doorZ); this.l = l; this.o = [(n.x - h.doorX) / l, (n.z - h.doorZ) / l] },
      cam(u) { const h = this.h, [ox, oz] = this.o, e = ease(u), sx = -oz, sz = ox, y = hf.at(h.doorX, h.doorZ), k = lerp(-21, -13, e) * (opts.ks ?? -1), d = this.l + 1; setCam(h.doorX + ox * d + sx * k, y + lerp(1.9, 3.4, e), h.doorZ + oz * d + sz * k, h.doorX - ox * 4, y + lerp(8.4, 9.6, e), h.doorZ - oz * 4, 70) } },
    { name: 'pencere', dur: 2.5, label: null, setup() { const h = g.world.home; park(h.doorX + 90, h.doorZ + 90); g.sky.setHour(13.5); g.lightsOn = false
        const a = g.peds.npcList.find((p) => p.name === 'Suna babaanne'), b = g.peds.npcList.find((p) => p.name === 'Mehmet dede'); this.a = a; this.w = { x: (a.x + b.x) / 2, y: a.y, z: (a.z + b.z) / 2, yaw: a.face0 } },
      cam(u) { const w = this.w, e = ease(u), a = w.yaw + lerp(-0.42, -0.16, e), r = lerp(8.2, 4.6, e); g.drone = { x: w.x + Math.sin(a) * r, y: w.y + lerp(-0.7, 0.4, e), z: w.z + Math.cos(a) * r, tx: w.x, ty: w.y + lerp(0.7, 0.4, e), tz: w.z, fov: 42 } } },
    { name: 'aile', dur: 2.5, label: null, setup() {
        leave(); const h = g.world.home; walk(h.exitX, h.exitZ, 0); g.sky.setHour(15); g.enterKin(); g.kinTalk = () => {}; g.sayOver = () => {}; g.notify = () => {}
        g.setLook({ gakgos: false, kit: 0, shirt: '#6d1429' }); const [s] = g.kin.people; g.kin.update = () => {}
        Object.assign(s, { x: 7199.3, z: 6999.4, yaw: 1.95, move: 0, sit: false, talk: 9, hold: true }); g.peds.moveHero(7200.6, 6999.3, -1.95, 0) },
      cam(u) { const e = ease(u), [s] = g.kin.people; s.talk = 9; g.hud.notice = null; g.drone = { x: 7200 + lerp(1.9, 1.1, e), y: 1.6, z: 6997.15, tx: 7200.6, ty: 1.05, tz: 7000.3, fov: 62 } } },
    { name: 'sehir', dur: 2.5, label: null, setup() { park(-700, -60); g.sky.setHour(15.2) }, cam(u) { const e = ease(u), x = lerp(-1330, -1010, e), z = lerp(-205, -128, e); setCam(x, hf.at(-1010, -128) + lerp(58, 27, e), z, x + 130, hf.at(-900, -95) + lerp(8, 7, e), z + lerp(46, 47, e), 52, lerp(0.05, -0.01, e)) } },
    { name: 'sokak', dur: 2.5, label: null, setup() {
        const best = g.world.shops.filter((q) => q.n === 'BİM').sort((a, b) => Math.hypot(a.x - 1097, a.z - 412) - Math.hypot(b.x - 1097, b.z - 412))[0]
        const n = g.world.roadIndex.nearest(best.x, best.z, 25); this.n = n; this.q = best
        park(n.x + 200, n.z); g.sky.setHour(opts.hs ?? 16.2) },
      cam(u) { const n = this.n, q = this.q, sd = Math.sign((q.x - n.x) * -n.tz + (q.z - n.z) * n.tx) || 1, s = lerp(-24, -14, u), nx = -n.tz * sd, nz = n.tx * sd; const x = n.x + n.tx * s - nx * 2, z = n.z + n.tz * s - nz * 2; setCam(x, hf.at(x, z) + 1.9, z, n.x + nx * 9, hf.at(n.x, n.z) + 3.6, n.z + nz * 9, 46) } },
    { name: 'square', extra: true, dur: 2.5, label: ['CUMHURİYET MEYDANI', 'Atatürk Anıtı · Gerçek yollar'], setup() { park(P.x, P.z); g.sky.setHour(14.2) }, cam(u) { orbit(P.x, P.y, P.z, 64, 38, 2.2, 3.4, 22, 9, 6, u, 52) } },
    { name: 'dusk-gtr', dur: 2.4, label: null, setup() { drive('ioniq6', 14.6, 0, LONG) }, cam() { g.drone = null } },
    { name: 'cockpit', dur: 2.2, label: null, setup() { drive('m3', 8.6, 1, LONG) }, cam() { g.drone = null } },
    { name: 'orbit-car', dur: 2.6, label: null, setup() { drive('ioniq6', 12.6, 2); g.keys.delete('KeyW') }, cam(u) { const v = g.player, a = v.psi + lerp(0.55, 1.5, ease(u)), r = lerp(6.4, 5.6, u); setCam(v.x + Math.sin(a) * r, 0, v.z + Math.cos(a) * r, v.x, v.y - 0.25, v.z, 46); g.drone.y = v.y + lerp(1.0, 1.35, u) } },
    { name: 'night', dur: 2.2, label: null, setup() { drive('golf', 21.3, 0, LONG); g.sky.rainTarget = 1 }, cam() { g.drone = null } },
    { name: 'yagmur', wet: true, dur: 2.3, stillAt: 0.6, label: null, setup() {
        const h = (this.h = { x: -1504.25, z: 514.04, tx: 0.99473, tz: -0.10249 })
        toCar(); keysOff(); g.lightsOn = false; g.lampsOn = () => false; g.setCar('ioniq6', { x: h.x - h.tx * 13.5 + h.tz * 0.8, z: h.z - h.tz * 13.5 - h.tx * 0.8, psi: Math.atan2(h.tx, h.tz) }); g.sky.setHour(13.5); g.sky.rain = g.sky.rainTarget = 1; g.sky.onThunder = () => {}; g.audio.splash = () => {} },
      cam(u) { const h = this.h, y = hf.at(h.x, h.z) + 0.2, v = g.player; g.sky.flash = 0; const d = u < 0.36 ? lerp(-14, -2, u / 0.36) : u < 0.86 ? lerp(-2, 2.4, (u - 0.36) / 0.5) : lerp(2.4, 5.5, (u - 0.86) / 0.14); v.x = h.x + h.tx * d + h.tz * 0.8; v.z = h.z + h.tz * d - h.tx * 0.8; v.psi = Math.atan2(h.tx, h.tz); v.omega = 0; v.vx = h.tx * 13; v.vz = h.tz * 13; g.drone = { x: h.x + h.tx * lerp(7, 6.2, u) + h.tz * 4.6, y: y + 0.85, z: h.z + h.tz * lerp(7, 6.2, u) - h.tx * 4.6, tx: lerp(h.x, v.x, 0.35), ty: y + 0.6, tz: lerp(h.z, v.z, 0.35), fov: 44 } },
      slow(u) { return u > 0.36 && u < 0.86 ? 0.28 : 1 } },
    { name: 'crash', dur: 5, stillAt: 0.86, label: ['GERÇEKÇİ HASAR', 'Ezilme · çatlak cam · kopan parçalar'], setup() { delete g.lampsOn; g.sky.rainTarget = 0; drive('camaro', 13.2, 2); g.orbitPitch = 0.2; g.orbitYaw = 0.6; g.orbitIdle = -999; this.hit = false },
      cam(u) { const v = g.player; const a = opts.xa ?? 0.4 + u * 2.2, r = 9 - 3 * u; setCam(v.x + Math.sin(v.psi + a) * r, v.y + 2.6 - u * 0.8, v.z + Math.cos(v.psi + a) * r, v.x, v.y + 0.7, v.z, 48) },
      slow(u) { return u > 0.36 && u < 0.62 ? 0.2 : u >= 0.62 && u < 0.72 ? lerp(0.2, 1, (u - 0.62) / 0.1) : 1 },
      tick(u) { g.player.hp = Math.max(g.player.hp, 55); if (!this.hit && u > 0.36) { this.hit = true; const v = g.player; g.keys.delete('KeyW'); v.vx *= 0.08; v.vz *= 0.08; for (const [lx, lz, imp] of [[0.3, 2.2, 13], [-0.9, 1.9, 11], [0.9, 0.5, 10], [0, 2.3, 12]]) { v.lastHit.lx = lx; v.lastHit.lz = lz; g.crash(v, imp) } g.shake = 1; g.flashHit = 1 } } },
    { name: 'shop', dur: 2.1, label: null, setup() { g.drone = null; leave(); g.sky.setHour(13); const q = g.world.shops.find((x) => x.n === (opts.sn ?? 'Migros')) ?? g.world.shops.find((x) => x.kind === 'market'); walk(q.x, q.z, 0); g.setLook({ gakgos: false, kit: 0, shirt: '#6d1429' }); g.enterShop(q); this.r = g.shopRoom() },
      cam(u) { const r = this.r, e = ease(u), z = lerp(r.counterZ + 2.6, r.counterZ + 0.35, Math.min(1, u * 1.15)); g.hud.notice = null; g.peds.moveHero(r.counterX + 0.1, z, Math.PI, u < 0.85 ? 1.3 : 0); g.drone = { x: r.counterX + lerp(2.6, 1.9, e), y: lerp(2.15, 1.85, e), z: r.counterZ + lerp(4.2, 3.0, e), tx: r.counterX - 0.3, ty: 1.35, tz: r.counterZ - 1, fov: 58 } } },
    { name: 'tezgah', dur: 2.1, label: null, setup() {
        leave(); toCar(); g.sky.setHour(13.2); const T = g.trade; let q = null
        for (let r = opts.tr ?? 16; r < 30 && !q; r += 1.5) for (let k = 0; k < 24 && !q; k++) { const a = (opts.ta ?? 3.6) + (k * Math.PI) / 12, x = P.x + Math.sin(a) * r, z = P.z + Math.cos(a) * r; if (!T.deny(x, z, a + Math.PI) && stalls.every((v) => Math.hypot(v.x - x, v.z - z) > 6)) q = { x, z, yaw: a + Math.PI } }
        this.q = q; park(P.x + 90, P.z + 60); this.old = g.career.s.stall; g.career.s.stall = { def: 'orcik', stock: { orcik: 40, pestil: 40 }, price: 0, spot: q, rep: 60, permit: 9e9, helper: true, took: 0, sold: 0 }
        T.sync(g.career.s); const crowd = Object.getPrototypeOf(T).crowd; T.crowd = (n, s) => crowd.call(T, 4, s) },
      cam(u) { g.trade.crowd(4, g.career.s); const q = this.q, e = ease(u), a = q.yaw + lerp(-0.76, -0.5, e), r = lerp(7.4, 5.8, e); for (const p of g.peds.peds) if (Math.hypot(p.x - q.x, p.z - q.z) < 9) { p.x += 60; p.z += 60 } setCam(q.x + Math.sin(a) * r, hf.at(q.x, q.z) + 1.85, q.z + Math.cos(a) * r, q.x + Math.sin(q.yaw) * 0.8, hf.at(q.x, q.z) + 1.35, q.z + Math.cos(q.yaw) * 0.8, 46); g.peds.moveHero(q.x + 60, q.z + 60, 0, 0) },
      end() { delete g.trade.crowd; g.career.s.stall = this.old; g.trade.sync(g.career.s) } },
    // ---- new features ----
    { name: 'satici', dur: 2.3, label: null, setup() { leave(); const v = stalls[0]; walk(v.x + 0.3, v.z + 0.3, Math.atan2(P.x - v.x, P.z - v.z) + Math.PI); g.sky.setHour(13.4) },
      cam(u) { for (const p of g.peds.peds) if (Math.hypot(p.x - P.x, p.z - P.z) < 32) { p.x += 90; p.z += 90 } const v = stalls[0], a0 = Math.atan2(v.x - P.x, v.z - P.z), a = a0 + lerp(0.08, -0.16, ease(u)), r = lerp(15, 18.5, ease(u)); const x = P.x + Math.sin(a) * r, z = P.z + Math.cos(a) * r; setCam(x, hf.at(x, z) + 1.75, z, v.x + Math.sin(a0) * 1.5, hf.at(v.x, v.z) + 1.45, v.z + Math.cos(a0) * 1.5, 44) } },
    { name: 'halk', dur: 2.6, label: null, setup() { leave(); toCar(); park(P.x + 90, P.z + 60); g.sky.setHour(13)
        const L = [{ female: true, scarf: 2, coat: true, shirt: 0 }, { female: false, jacket: '#23262d', beard: true }, { female: true, scarf: -1 }, { female: false }, { female: true, scarf: 4 }, { female: false, jacket: '#5a4632' }, { female: true, scarf: -1 }]
        this.p = null; this.dress = () => { this.p = g.peds.peds.slice(0, 7); this.p.forEach((p, i) => { g.peds.look(p); delete p.jacket; delete p.beard; Object.assign(p, { scarf: -1, coat: false, kit: undefined, shirtHex: undefined, mode: undefined, talk: 0, fade: 1, down: -1, wait: 0, vx: 0, vz: 0, active: true, plaza: null }, L[i], { phase: i * 1.3 }) }) }
        this.a = opts.pa ?? 5.2 },
      cam(u) { if (!this.p) this.dress(); const a = this.a, dx = Math.sin(a), dz = Math.cos(a), sx = dz, sz = -dx, bx = P.x + dx * 19, bz = P.z + dz * 19
        this.p.forEach((p, i) => { const f = (i % 2 ? -1.7 : 0) + (i % 3) * 0.35 + u * 2, s = (i - 3) * 0.95; p.x = bx + dx * f + sx * s; p.z = bz + dz * f + sz * s; p.y = hf.at(p.x, p.z) + 0.1; p.yaw = a; p.speed = 0.75; p.wait = 0; p.down = -1; p.plaza = { x: P.x, z: P.z, r: 30 }; p.tx = p.x + dx * 50; p.tz = p.z + dz * 50 })
        for (const p of g.peds.peds.slice(7)) if (Math.hypot(p.x - bx, p.z - bz) < 16) { p.x += 60; p.z += 60 }
        const e = ease(u), r = lerp(9, 7.4, e), k = lerp(-1.8, 0.4, e); const x = bx + dx * r + sx * k, z = bz + dz * r + sz * k; setCam(x, hf.at(x, z) + 1.62, z, bx + dx * 1.5, hf.at(bx, bz) + 0.55, bz + dz * 1.5, 42) } },
    { name: 'pano', extra: true, dur: 2.6, label: null, setup() { leave(); toCar(); const h = g.world.home, d = (b) => Math.hypot(b.x - h.doorX, b.z - h.doorZ); this.b = g.world.billboards.filter((b) => b.ads.some((a) => a === 0 || a === 3)).sort((a, b) => d(a) - d(b))[opts.bi ?? 0]; const b = this.b; park(b.x + 120, b.z + 120); g.sky.setHour(15) },
      cam(u) { const b = this.b, side = b.ads[0] === 0 || b.ads[0] === 3 ? 0 : Math.PI, a = b.yaw + side + lerp(0.5, 0.12, ease(u)), r = lerp(13, 7.6, ease(u)); setCam(b.x + Math.sin(a) * r, b.y + 2.2, b.z + Math.cos(a) * r, b.x, b.y + 3.6, b.z, 46) } },
    { name: 'forma', dur: 2.9, label: null, setup() { const f = g.world.shops.find((q) => q.n === 'Elazığspor Store · Stadyum'); this.f = f; g.setLook({ gakgos: false, kit: 0, shirt: '#6d1429' }); const c = { x: 0, z: 1 }; this.c = c; this.a = Math.atan2(c.x, c.z); walk(f.x + c.x * 3, f.z + c.z * 3, this.a); g.sky.setHour(12.6) },
      cam(u) { const h = g.peds.hero; g.peds.moveHero(h.x, h.z, this.a + lerp(-0.5, 2.9, ease(clamp(u * 1.3 - 0.15, 0, 1))), 0); const a = this.a + lerp(0.5, 0.1, u), r = lerp(5.2, 3.2, ease(u)); setCam(h.x + Math.sin(a) * r, h.y + 1.6, h.z + Math.cos(a) * r, h.x, h.y + 1.2, h.z, 46) } },
    { name: 'avm', dur: 3.2, label: null, setup() { const m = g.world.shops.find((q) => q.n === 'Park 23 AVM'); walk(m.x, m.z, 0); g.enterShop(m); this.z = 0 },
      cam(u) { g.peds.moveHero(8400, 7019 - u * 7, Math.PI, 1.6); g.drone = { x: 8400 + lerp(-1.6, -0.9, u), y: lerp(3.6, 2.2, u), z: 7025.5 - u * 7, tx: 8400, ty: 1.9, tz: 7008 - u * 7, fov: 62 } } },
    { name: 'tribun', dur: 2.0, label: null, setup() { leave(); toCar(); this.s = { x: -2414, z: 382 }; const s = this.s; park(s.x + 120, s.z + 130); g.setLook({ gakgos: false, kit: undefined, shirt: '#1b1c20' }); g.sky.setHour(18.4); g.notify = () => {}; for (let k = 0; k < 60; k++) { g.match.begin('play'); const f = g.match.game; let ok = false; for (let i = 0; i < 5000 && !ok; i++) { f.step(1 / 60); ok = f.phase === 'first' && f.score[0] > f.score[1] && f.party <= 0 && f.ball.z > 14 && f.ball.z < 26 && f.ball.vz > 2 } if (ok) break } g.match.y ??= hf.at(s.x, s.z) },
      cam(u) { const s = this.s, y = g.match.y, e = ease(u); g.match.roar = 6; g.hud.notice = null; g.drone = { x: s.x + lerp(-17, -9, e), y: y + lerp(6.2, 7.2, e), z: s.z + lerp(45, 47.5, e), tx: s.x + lerp(4, 6, e), ty: y + 6, tz: s.z + 68, fov: 50 } } },
    { name: 'mac', dur: 2.0, label: null, setup() { this.s = { x: -2414, z: 382 }; this.b = null },
      cam(u) { const s = this.s, y = g.match.y, e = ease(u); const q = g.match.game.ball; this.b ??= { x: q.x, z: q.z }; const b = this.b; b.x += (q.x - b.x) * 0.08; b.z += (q.z - b.z) * 0.08; g.hud.notice = null; g.drone = { x: s.x + b.x * 0.5 - lerp(17, 13, e), y: y + lerp(7.5, 5, e), z: s.z + b.z - lerp(21, 17, e), tx: s.x + b.x, ty: y + 2.2, tz: s.z + b.z + 4, fov: 50 } } },
    { name: 'kapi', extra: true, dur: 1.6, label: null, setup() { leave(); walk(-1005, -40, 0); g.sky.setHour(19.0); g.setLook({ gakgos: false, kit: undefined, shirt: '#1b1c20' }); g.world.doors.update({ x: -1005, z: -40 }); const d = g.world.doors.random(-1005, -40, 0, 140); this.d = d; walk(d.x + d.nx * 1.3, d.z + d.nz * 1.3, Math.atan2(-d.nx, -d.nz)) },
      cam(u) { const d = this.d, a = Math.atan2(d.nx, d.nz) + 0.5, r = lerp(5.4, 4.2, u); setCam(d.x + Math.sin(a) * r, 0, d.z + Math.cos(a) * r, d.x, d.y + 1.3, d.z, 46); g.drone.y = d.y + 2 } },
    { name: 'ev', extra: true, dur: 2.4, label: null, setup() { g.enterFlat(g.world.doors.near[0]); g.flat.loot.forEach((l) => (l.mesh.visible = true)); g.job.noise = 0 },
      cam(u) { g.peds.moveHero(7397.4 + u * 0.2, 6998.0 - u * 0.6, Math.PI, 0.8); g.drone = { x: 7401.0, y: 2.05, z: lerp(7003.4, 7002.4, u), tx: 7397.2, ty: 0.95, tz: 6997.2, fov: 58 } } },
    { name: 'multi', dur: 3, label: null, setup() {
        if (g.job) g.leaveFlat(); leave(); g.setLook({ gakgos: false, kit: 0, shirt: '#6d1429' }); drive('mustang', 13.4, 0); const T = { x: 0.99473, z: -0.10249 }; this.c = { x: -1504.25 + T.z * 2.5, z: 514.04 - T.x * 2.5, fx: -T.x, fz: -T.z }; { const c = this.c; g.player.place(c.x + c.fx * 10 - c.fz * 4.4, c.z + c.fz * 10 + c.fx * 4.4, Math.atan2(c.fx, c.fz), g.ctx) } const m = g.multi; m.hud.state = 'on'; this.L = [['Gakgoş', 'ioniq6', '#3a86c8', 1.5, 3.0], ['Zülfü', 'hilux', '#b3261e', 10, 3.1], ['Çayda Çıra', 'sahin', '#e8e4da', 12.5, 0.1]].map(([n, c, col, a, b], i) => { const q = m.add(i + 1, n); m.setCar(q, c, { paint: col }); m.setLook(q, {}); return { q, a, b } }); g.notify = () => {}; g.hud.notice = null; g.keys.add('KeyW') },
      cam(u) { const v = g.player, { x, z, fx, fz } = this.c, s = 10 + u * 42; v.x = x + fx * s - fz * 4.4; v.z = z + fz * s + fx * 4.4; v.psi = Math.atan2(fx, fz); v.omega = 0; v.hp = 100; v.y = hf.at(v.x, v.z) + 0.18; v.vy = 0; for (const a of g.traffic.all()) a.v.group.visible = false; v.vx = fx * 14; v.vz = fz * 14
        for (const { q, a, b } of this.L) { const w = a + Math.sin(u * 5 + a) * 0.5; q.s = { x: v.x + fx * w + fz * b, z: v.z + fz * w - fx * b, psi: v.psi, vx: v.vx, vz: v.vz, steer: 0, f: 0 }; q.at = performance.now(); q.bubble && (q.bubbleT = 5) }
        if (!this.said && u > 0.25) { this.said = 1; g.multi.speak(this.L[0].q, 2) }
        const e = ease(u); setCam(v.x - fx * lerp(9.5, 8, e) + fz * lerp(3.4, 2.6, e), 0, v.z - fz * lerp(9.5, 8, e) - fx * lerp(3.4, 2.6, e), v.x + fx * 8 + fz * 1.6, v.y + 2.7, v.z + fz * 8 - fx * 1.6, 56); g.drone.y = v.y + lerp(3.4, 2.7, e) } },
    { name: 'harita', dur: 4, label: null, setup() { if (g.multi.hud.state === 'on') g.multi.leave(false); leave(); toCar(); park(P.x, P.z); g.sky.setHour(13.5) }, cam(u) { orbit(P.x, P.y, P.z, 240, 330, 0.3, 1.4, 150, 230, 0, u, 56) } },
    ...[
      ['baraj', 'KEBAN BARAJI', 'Keban', -9540, -3830, 3.0, 9.6, 0, 0, 0, 0, 0, 0],
      ['cir', 'ÇIRÇIR ŞELALESİ', 'Keban · 3 kademeli şelale', -9914, -3528, 3.0, 11.2, 54, 42, 31, 22, -0.4, 0.25],
      ['palu', 'PALU KALESİ', 'Palu · kaya üstünde kale', 15924, -1105, 2.6, 13, 90, 58, 26, 14, 0.2, 1.2],
      ['hazar', 'HAZAR GÖLÜ', 'Sivrice · göl kıyısı', 4950, 3420, 2.6, 16.8, 80, 62, 34, 20, -0.4, 0.6],
      ['meydan', 'BASKİL', 'İlçe meydanı', -9886, 2289, 2.0, 12.6, 44, 36, 15, 10, -0.75, -0.2],
      ['maden', 'MADEN BAKIR OCAĞI', 'Maden · 11 yerleşim, tek harita', 7443, 7043, 2.0, 15.8, 62, 46, 16, 10, 0.5, 1.2],
    ].map(([id, t1, t2, x, z, dur, hour, r0, r1, h0, h1, a0, a1]) => ({
      name: 'ilce-' + id, extra: id === 'cir' || id === 'maden', dur, label: [t1, t2],
      setup() { park(x, id === 'hazar' ? z - 160 : z); g.sky.setHour(hour); g.drone = null; const gy = hf.at(x, z); let ang = 0; g.world.group.traverse((q) => { if (q.isGroup && Math.hypot(q.position.x - x, q.position.z - z) < 3 && q.children.length > 4) ang = q.rotation.y }); this.ang = ang; this.gy = gy },
      cam(u) { if (id === 'baraj') { const e = ease(u); return setCam(lerp(-9745, -9680, e), lerp(738, 725, e), lerp(-3610, -3670, e), -9500, 714, lerp(-3740, -3728, e), 58, lerp(0.04, 0, e)) } if (id === 'hazar') { const e = ease(u); return setCam(x + lerp(-150, -105, e), hf.lake.W + lerp(26, 46, e), z - lerp(95, 60, e), x + lerp(-70, -40, e), hf.lake.W + 4, z + 160, 60) } orbit(x, this.gy, z, r0, r1, this.ang + a0, this.ang + a1, h0, h1, 9, u, 58) },
    })),
    { name: 'finale', dur: 8, label: null, title: true, setup() { g.leaveShop(); g.closeShop(); keysOff(); park(0, 0); g.sky.setHour(16.6); g.drone = null }, cam(u) { const e = ease(u); const x = lerp(-700, -250, e), z = lerp(520, 330, e); setCam(x, hf.at(x, z) + lerp(240, 560, e), z, K.x - 600, K.y - 60, K.z + 500, 55, lerp(-0.03, 0.03, e)) } },
    // gallery stills only, never part of the film
    { name: 'museum', extra: true, dur: 2, setup() { park(A.x, A.z); g.sky.setHour(15.5) }, cam(u) { orbit(A.x, A.y ?? hf.at(A.x, A.z), A.z, 75, 70, opts.ca ?? 0.6, (opts.ca ?? 0.6) + 0.1, 24, 22, 7, u, 48) } },
    { name: 'harput', extra: true, dur: 2, setup() { park(S.x, S.z); g.sky.setHour(11) }, cam(u) { orbit(S.x, S.y, S.z, 90, 80, opts.ca ?? 0.8, (opts.ca ?? 0.8) + 0.1, 30, 26, 4, u, 50) } },
    { name: 'hirsiz', extra: true, dur: 2, setup() {
        leave(); if (g.atKin) g.leaveHome(); g.setLook({ gakgos: false, kit: 0, shirt: '#6d1429' }); const k = { x: -985, z: -128, dx: 0.93, dz: 0.367 }; this.k = k; walk(k.x, k.z, 0); g.sky.setHour(14.5); this.p = null },
      cam(u) { const k = this.k, a = Math.atan2(-k.dx, -k.dz), s = 14 - u * 6
        this.p ??= g.peds.peds.find((q) => q.active) ?? g.peds.peds[0]; const p = this.p
        Object.assign(p, { active: true, thief: true, fade: 1, down: -1, female: false, scarf: -1, coat: false, jacket: '#17181c', x: k.x + k.dx * s + 0.9 * k.dz, z: k.z + k.dz * s - 0.9 * k.dx, yaw: a, speed: 5, vx: -k.dx * 5, vz: -k.dz * 5, wait: 0, tx: k.x - k.dx * 60, tz: k.z - k.dz * 60 }); p.y = hf.at(p.x, p.z) + 0.1
        g.peds.moveHero(k.x + k.dx * (s + 3.4) - 0.7 * k.dz, k.z + k.dz * (s + 3.4) + 0.7 * k.dx, a, 6)
        for (const q of g.traffic.all()) if (Math.hypot(q.v.x - k.x, q.v.z - k.z) < 30) q.v.group.visible = false
        setCam(k.x + k.dx * (s - 5.2) + 1.6 * k.dz, 0, k.z + k.dz * (s - 5.2) - 1.6 * k.dx, k.x + k.dx * (s + 3), hf.at(k.x, k.z) + 1.0, k.z + k.dz * (s + 3), 44) } },
    { name: 'babaanne', extra: true, dur: 2, setup() {
        leave(); const h = g.world.home; walk(h.exitX, h.exitZ, 0); g.sky.setHour(15); if (!g.atKin) g.enterKin(); g.kinTalk = () => {}
        g.setLook({ gakgos: false, kit: 0, shirt: '#6d1429' }); const [s, m] = g.kin.people; g.kin.update = () => {}
        const X = 7200, Z = 7000; Object.assign(s, { x: X + 0.35, z: Z - 1.15, yaw: 1.2, move: 0, sit: false, talk: 9, hold: true }); this.m = m; g.peds.moveHero(X + 1.75, Z - 1.5, -1.0, 0) },
      cam(u) { const X = 7200, Z = 7000; g.drone = { x: X + (opts.kx ?? 2.9) - u * 0.2, y: opts.ky ?? 1.75, z: Z + (opts.kz ?? 2.6), tx: X + (opts.tx ?? -0.3), ty: 1.0, tz: Z + (opts.tz ?? -1.9), fov: opts.kf ?? 58 } } },
  ].filter((s) => (only ? only.includes(s.name) : !s.extra))

  // ---- HTML overlay (GSAP) rasterised via SVG foreignObject ----
  const ov = { on: opts.overlay !== false }
  if (ov.on) {
    const fr = document.createElement('iframe')
    fr.style.cssText = 'position:fixed;left:-4000px;top:0;width:' + W + 'px;height:' + H + 'px;border:0'
    fr.src = '/tools/trailer-overlay.html#rec'; document.body.appendChild(fr)
    await new Promise((r) => (fr.onload = r))
    const fw = fr.contentWindow; while (!fw.tl) await new Promise((r) => setTimeout(r, 100))
    fw.tl.pause(); await fw.document.fonts.ready
    let css = ''; for (const sh of fw.document.styleSheets) { try { for (const r of sh.cssRules) { const t = r.selectorText || ''; if (/demo-bg|body\.rec|#ui|^html|^\*/.test(t) && !/^\*$/.test(t)) continue; css += r.cssText.replace(/^:root/, '#ovwrap') + '\n' } } catch (e) {} }
    const gf = await (await fetch('https://fonts.googleapis.com/css2?family=Syncopate:wght@400;700&family=JetBrains+Mono:wght@300;400&display=swap')).text()
    let fontCss = gf
    for (const m of [...gf.matchAll(/url\((https:[^)]+)\)/g)]) {
      const b = new Uint8Array(await (await fetch(m[1])).arrayBuffer()); let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode.apply(null, b.subarray(i, i + 8192))
      fontCss = fontCss.replace(m[1], 'data:font/woff2;base64,' + btoa(s))
    }
    css = css+ '#stage{position:absolute!important}'
    const stage = fw.document.getElementById('stage'), ser = new XMLSerializer()
    const head = '<svg xmlns="http://www.w3.org/2000/svg" width="' + W + '" height="' + H + '"><foreignObject width="100%" height="100%"><div id="ovwrap" lang="tr" xml:lang="tr" xmlns="http://www.w3.org/1999/xhtml" style="position:relative;width:' + W + 'px;height:' + H + 'px;overflow:hidden"><style>' + fontCss + css.replace(/<\/?style>/g, '') + '</style>'
    const img = new Image()
    ov.draw = async (T) => {
      fw.setTime(T)
      const svg = head + ser.serializeToString(stage) + '</div></foreignObject></svg>'
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg)
      await img.decode(); c.drawImage(img, 0, 0, W, H)
    }
  }
  // ---- overlay ----
  const font = (w, px) => (c.font = `${w} ${px}px "Segoe UI","Helvetica Neue",Arial,sans-serif`)
  async function overlay(shot, u, t, T) {
    c.clearRect(0, 0, W, H)
    c.drawImage(gl, 0, 0, W, H)
    // vignette
    const vg = c.createRadialGradient(W / 2, H / 2, H * 0.45, W / 2, H / 2, H * 0.95)
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.24)')
    c.fillStyle = vg; c.fillRect(0, 0, W, H)
    if (ov.draw) await ov.draw(T)
    // global fades
    let f = 0
    if (T < 0.9) f = 1 - T / 0.9
    if (T > shots.total - 1.2) f = Math.max(f, (T - (shots.total - 1.2)) / 1.2)
    if (shot.flash && shot.flash > 0) { c.fillStyle = `rgba(255,255,255,${shot.flash})`; c.fillRect(0, 0, W, H) }
    if (f > 0) { c.fillStyle = `rgba(0,0,0,${f})`; c.fillRect(0, 0, W, H) }
  }
  shots.total = opts.total ?? shots.reduce((s, x) => s + x.dur, 0)

  // ---- main loop ----
  let frame = opts.startFrame ?? 0, T = opts.t0 ?? 0
  const timeline = []
  const { shared } = await import(performance.getEntriesByType('resource').map((r) => r.name).find((n) => n.includes('/game/shared.ts')) ?? '/src/game/shared.ts') // the very copy the game uses
  for (const shot of shots) {
    shot.setup()
    g.newMission = () => {}; if (g.marker) g.marker.visible = false
    if (g.mission) g.cancelMission()
    // the night shot rains; every other street starts dry
    if (shot.wet) { shared.uWet.value = 1; if (g.overhaul) g.overhaul.wetNow = 1 }
    else if (shot.name !== 'night') { g.sky.rain = g.sky.rainTarget = 0; shared.uWet.value = 0; if (g.overhaul) g.overhaul.wetNow = 0 }
    // the menu shows its picture shifted to the right; name plates over the sights would lie under the titles
    g.camera.clearViewOffset()
    // the city is built where the camera is: go there, let every piece and its shaders get ready, then settle
    shot.cam(0, T)
    for (let k = 0; k < 40; k++) {
      step(0.05)
      await new Promise((r) => setTimeout(r, 120))
      if (k > 2 && !g.streamer.want.length && g.streamer.pieces.every((p) => !p.g || p.g.parent)) break
    }
    g.world.group.traverse((o) => { if (o.isSprite) o.material.opacity = 0 })
    for (let i = 0; i < 6; i++) step() // settle
    timeline.push({ name: shot.name, start: T, dur: shot.dur })
    const n = Math.round(shot.dur * FPS)
    shot.flash = 0
    const pick = Math.round(n * (shot.stillAt ?? 0.55))
    for (let i = opts.stills ? Math.max(0, pick - 14) : 0; i < (opts.stills ? pick + 1 : n); i++) {
      const u = i / n
      shot.cam(u, T)
      if (shot.tick) shot.tick(u)
      if (shot.name === 'crash' && shot.hit) shot.flash = Math.max(0, shot.flash === 0 && u < 0.4 ? 0.8 : shot.flash - 0.12)
      step(shot.slow ? shot.slow(u) : 1)
      if (opts.stills) {
        if (i === Math.round(n * (shot.stillAt ?? 0.55))) {
          c.clearRect(0, 0, W, H); c.drawImage(gl, 0, 0, W, H)
          await post('still_' + shot.name + (opts.tag ?? '') + '.jpg', out.toDataURL('image/jpeg', 0.9).split(',')[1])
        }
      } else {
        await overlay(shot, u, 0, T)
        const url = out.toDataURL('image/jpeg', 0.92).split(',')[1]
        if (send) await post('f' + String(frame).padStart(5, '0') + '.jpg', url)
      }
      frame++; T += 1 / FPS
      if (frame - (opts.startFrame ?? 0) >= maxFrames) break
    }
    shot.end?.()
    if (frame - (opts.startFrame ?? 0) >= maxFrames) break
  }
  keysOff(); g.drone = null; g.setLook(look0)
  return { frames: frame, seconds: T, timeline }
}
