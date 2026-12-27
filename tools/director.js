// Trailer director: steps the game with a virtual clock, flies a drone / chase cameras,
// composites titles over the WebGL frame and ships every frame to a local receiver.
// Dev tool only (not part of the production build).
const W = 1280, H = 720, FPS = 30, DT = 1000 / FPS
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
  const toCar = () => { if (!g.onFoot) return; g.peds.moveHero(g.player.x, g.player.z, 0, 0); g.toggleFoot(); if (g.onFoot) console.warn('still on foot') }
  const drive = (id, hour, cam) => {
    delete g.stepHero; g.lightsOn = hour > 19
    g.post.grade.uniforms.uWet.value = 0
    g.drone = null
    keysOff()
    if (g.inShop) { g.leaveShop(); g.closeShop() }
    toCar()
    const k = { x: -985, z: -128, dx: 0.93, dz: 0.367 } // straight street east of the square
    g.setCar(id, { x: k.x - k.dz * 2, z: k.z + k.dx * 2, psi: Math.atan2(k.dx, k.dz) })
    g.sky.setHour(hour)
    g.camMode = cam
    g.keys.add('KeyW')
  }

  const leave = () => { delete g.stepHero; g.closeShop(); if (g.job) g.leaveFlat(); if (g.inShop) g.leaveShop() }
  const walk = (x, z, yaw) => { g.stepHero = () => {}; g.sky.rainTarget = g.sky.rain = 0; g.post.grade.uniforms.uWet.value = 0; g.lightsOn = false; keysOff(); if (!g.onFoot) { g.player.vx = g.player.vz = 0; g.toggleFoot() } g.setCar('sahin', { x: x - 60, z: z + 60, psi: 0 }); if (!g.onFoot) g.toggleFoot(); g.peds.moveHero(x, z, yaw, 0) }
  const stalls = g.world.shops.filter((q) => q.kind === 'vendor' && Math.hypot(q.x - P.x, q.z - P.z) < 30)
  // open side of a roadside shop: its door lies 1.3 m before the front
  const front = (f) => { let best = [0, 1], bd = -1; for (let i = 0; i < 32; i++) { const a = (i * Math.PI) / 16, x = Math.sin(a), z = Math.cos(a); let d = 0; for (let r = 0.5; r < 7; r += 0.5) if (g.world.bIndex.insideAny(f.x - x * r, f.z - z * r)) d++; for (let r = 0.5; r < 7; r += 0.5) if (g.world.bIndex.insideAny(f.x + x * r, f.z + z * r)) d -= 2; const s = d + (g.world.bIndex.insideAny(f.x - x * 1.45, f.z - z * 1.45) ? 20 : 0); if (s > bd) { bd = s; best = [x, z] } } return { x: best[0], z: best[1] } }

  if (opts.pr) { g.adaptRes = () => {}; g.renderer.setPixelRatio(opts.pr); g.post.composer.setPixelRatio(opts.pr) }
  g.thiefT = 1e9

  // ---- shots ----
  const shots = [
    { name: 'castle', dur: 6.5, label: ['HARPUT KALESİ', 'Elazığ · 1386 m'], setup() { g.startRun(); g.cancelMissionPublic && g.cancelMissionPublic(); park(K.x, K.z); g.sky.setHour(10) }, cam(u) { orbit(K.x, K.y, K.z, 150, 78, -0.95, -0.2, 30, 15, 16, u, 46) } },
    { name: 'mosque', dur: 5.5, label: ['HARPUT ULU CAMİİ', '1156 · Artuklu · eğik tuğla minare'], setup() { park(U.x, U.z); g.sky.setHour(10.8) }, cam(u) { orbit(U.x, U.y, U.z, 70, 46, (opts.ua ?? 0.5) , (opts.ua ?? 0.5) + 1.1, 26, 13, 11, u, 50) } },
    { name: 'sehir', dur: 5, label: null, setup() { park(-700, -60); g.sky.setHour(17.2) }, cam(u) { const e = ease(u), x = lerp(-1330, -1010, e), z = lerp(-205, -128, e); setCam(x, hf.at(-1010, -128) + lerp(58, 27, e), z, x + 130, hf.at(-900, -95) + lerp(8, 7, e), z + lerp(46, 47, e), 52, lerp(0.05, -0.01, e)) } },
    { name: 'sokak', dur: 2.5, label: null, setup() { walk(-960, -120, 1); g.sky.setHour(17.5) }, cam(u) { const x = lerp(-992, -972, u), z = lerp(-131, -123, u); setCam(x, hf.at(x, z) + 1.7, z, -900, hf.at(-900, -95) + 3.6, -95, 46) } },
    { name: 'square', dur: 2.5, label: ['CUMHURİYET MEYDANI', 'Atatürk Anıtı · Gerçek yollar'], setup() { park(P.x, P.z); g.sky.setHour(14.2) }, cam(u) { orbit(P.x, P.y, P.z, 64, 38, 2.2, 3.4, 22, 9, 6, u, 52) } },
    { name: 'dusk-gtr', dur: 2.4, label: ['15 ARAÇ', 'Galeriden al, modifiye et'], setup() { drive('gtr', 17.6, 0) }, cam() { g.drone = null } },
    { name: 'cockpit', dur: 2.2, label: null, setup() { drive('m3', 8.6, 1) }, cam() { g.drone = null } },
    { name: 'orbit-car', dur: 2.6, label: null, setup() { drive('mustang', 17.2, 2); g.orbitPitch = 0.1; g.orbitIdle = -999 }, cam(u) { g.drone = null; g.orbitYaw = lerp(2.9, 4.4, u) } },
    { name: 'night', dur: 4.5, label: ['GÜN, GECE, YAĞMUR', 'Canlı hava ve ışık döngüsü'], setup() { drive('golf', 21.3, 0); g.sky.rainTarget = 1 }, cam() { g.drone = null } },
    { name: 'crash', dur: 5, label: ['GERÇEKÇİ HASAR', 'Ezilme · çatlak cam · kopan parçalar'], setup() { g.sky.rainTarget = 0; drive('camaro', 15.2, 2); g.orbitPitch = 0.2; g.orbitYaw = 0.6; g.orbitIdle = -999; this.hit = false },
      cam(u) { const v = g.player; const a = 0.4 + u * 2.2, r = 9 - 3 * u; setCam(v.x + Math.sin(v.psi + a) * r, v.y + 2.6 - u * 0.8, v.z + Math.cos(v.psi + a) * r, v.x, v.y + 0.7, v.z, 48) },
      slow(u) { return u > 0.36 && u < 0.62 ? 0.2 : u >= 0.62 && u < 0.72 ? lerp(0.2, 1, (u - 0.62) / 0.1) : 1 },
      tick(u) { if (!this.hit && u > 0.36) { this.hit = true; const v = g.player; g.keys.delete('KeyW'); v.vx *= 0.08; v.vz *= 0.08; for (const [lx, lz, imp] of [[0.3, 2.2, 13], [-0.9, 1.9, 11], [0.9, 0.5, 10], [0, 2.3, 12]]) { v.lastHit.lx = lx; v.lastHit.lz = lz; g.crash(v, imp) } g.shake = 1; g.flashHit = 1 } } },
    { name: 'shop', dur: 4.2, label: ['DÜKKÂNLARA GİR', 'Market, eczane, fırın, kafe, banka'], setup() { g.drone = null; keysOff(); g.sky.setHour(13); g.setCar('sahin'); const s = g.world.shops.find((x) => x.kind === 'market'); if (!g.onFoot) g.toggleFoot(); g.peds.moveHero(s.x, s.z, 0, 0); g.toggleFoot() }, cam() { if (g.inShop && !this.walked) { this.walked = true; g.keys.add('KeyW') } }, },
    // ---- new features ----
    { name: 'satici', dur: 4, label: null, setup() { leave(); const v = stalls[0]; walk(v.x + 0.3, v.z + 0.3, Math.atan2(P.x - v.x, P.z - v.z) + Math.PI); g.sky.setHour(17.3) },
      cam(u) { const v = stalls[0], a0 = Math.atan2(v.x - P.x, v.z - P.z), a = a0 + lerp(0.08, -0.16, ease(u)), r = lerp(15, 18.5, ease(u)); const x = P.x + Math.sin(a) * r, z = P.z + Math.cos(a) * r; setCam(x, hf.at(x, z) + 1.75, z, v.x + Math.sin(a0) * 1.5, hf.at(v.x, v.z) + 1.45, v.z + Math.cos(a0) * 1.5, 44) } },
    { name: 'forma', dur: 3.6, label: null, setup() { const f = g.world.shops.find((q) => q.id === 220000); this.f = f; g.setLook({ kit: 0, shirt: '#6d1429' }); const c = front(f); this.c = c; this.a = Math.atan2(c.x, c.z); walk(f.x + c.x * 1.4, f.z + c.z * 1.4, this.a); g.sky.setHour(15.6) },
      cam(u) { const h = g.peds.hero; g.peds.moveHero(h.x, h.z, this.a + lerp(-0.5, 2.9, ease(clamp(u * 1.3 - 0.15, 0, 1))), 0); const a = this.a + lerp(0.5, 0.1, u), r = lerp(5.2, 3.2, ease(u)); setCam(h.x + Math.sin(a) * r, h.y + 1.6, h.z + Math.cos(a) * r, h.x, h.y + 1.2, h.z, 46) } },
    { name: 'avm', dur: 3.4, label: null, setup() { const m = g.world.shops.find((q) => q.n === 'Park 23 AVM'); walk(m.x, m.z, 0); g.enterShop(m); this.z = 0 },
      cam(u) { g.peds.moveHero(8400, 7019 - u * 7, Math.PI, 1.6); g.drone = { x: 8400 + lerp(-1.6, -0.9, u), y: lerp(3.6, 2.2, u), z: 7025.5 - u * 7, tx: 8400, ty: 1.9, tz: 7008 - u * 7, fov: 62 } } },
    { name: 'kapi', dur: 1.6, label: null, setup() { leave(); walk(-1005, -40, 0); g.sky.setHour(19.0); g.setLook({ kit: undefined, shirt: '#1b1c20' }); g.world.doors.update({ x: -1005, z: -40 }); const d = g.world.doors.random(-1005, -40, 0, 140); this.d = d; walk(d.x + d.nx * 1.3, d.z + d.nz * 1.3, Math.atan2(-d.nx, -d.nz)) },
      cam(u) { const d = this.d, a = Math.atan2(d.nx, d.nz) + 0.5, r = lerp(5.4, 4.2, u); setCam(d.x + Math.sin(a) * r, 0, d.z + Math.cos(a) * r, d.x, d.y + 1.3, d.z, 46); g.drone.y = d.y + 2 } },
    { name: 'ev', dur: 2.4, label: null, setup() { g.enterFlat(g.world.doors.near[0]); g.flat.loot.forEach((l) => (l.mesh.visible = true)); g.job.noise = 0 },
      cam(u) { g.peds.moveHero(7397.4 + u * 0.2, 6998.0 - u * 0.6, Math.PI, 0.8); g.drone = { x: 7401.0, y: 2.05, z: lerp(7003.4, 7002.4, u), tx: 7397.2, ty: 0.95, tz: 6997.2, fov: 58 } } },
    { name: 'hirsiz', dur: 3, label: null, setup() { g.leaveFlat(); g.bag = []; g.addHeat = () => {}; g.setLook({ kit: 0, shirt: '#6d1429' }); g.sky.setHour(15.2); this.k = { x: -985, z: -128, dx: 0.93, dz: 0.36 }; const k = this.k; walk(k.x, k.z, Math.atan2(k.dx, k.dz)); g.thief = null; this.p = g.peds.burglar(k.x + k.dx * 4, k.z + k.dz * 4, k.x, k.z) },
      cam(u) { const k = this.k, s = u * 3 * 4.7; if (this.p) { this.p.x = k.x + k.dx * (4 + s); this.p.z = k.z + k.dz * (4 + s); this.p.tx = k.x; this.p.tz = k.z } g.peds.moveHero(k.x + k.dx * (s * 1.12), k.z + k.dz * (s * 1.12), Math.atan2(k.dx, k.dz), 5); const m = s + 3, x = k.x + k.dx * (m + 7) + k.dz * 2.6, z = k.z + k.dz * (m + 7) - k.dx * 2.6; setCam(x, 0, z, k.x + k.dx * m, hf.at(k.x + k.dx * m, k.z + k.dz * m) + 1.1, k.z + k.dz * m, 48); g.drone.y = hf.at(x, z) + 1.5 } },
    { name: 'harita', dur: 4, label: null, setup() { leave(); toCar(); park(P.x, P.z); g.sky.setHour(13.5) }, cam(u) { orbit(P.x, P.y, P.z, 240, 330, 0.3, 1.4, 150, 230, 0, u, 56) } },
    ...[
      ['cir', 'ÇIRÇIR ŞELALESİ', 'Keban · 3 kademeli şelale', -9914, -3528, 3.0, 11.2, 54, 42, 31, 22, -0.4, 0.25],
      ['palu', 'PALU KALESİ', 'Palu · kaya üstünde kale', 15924, -1105, 2.6, 16.6, 90, 58, 26, 14, 0.2, 1.2],
      ['hazar', 'HAZAR GÖLÜ', 'Sivrice · göl kıyısı', 4950, 3420, 2.6, 17.8, 80, 62, 34, 20, -0.4, 0.6],
      ['maden', 'MADEN BAKIR OCAĞI', 'Maden · 11 yerleşim, tek harita', 7443, 7043, 2.0, 15.8, 62, 46, 16, 10, 0.5, 1.2],
    ].map(([id, t1, t2, x, z, dur, hour, r0, r1, h0, h1, a0, a1]) => ({
      name: 'ilce-' + id, dur, label: [t1, t2],
      setup() { park(x, id === 'hazar' ? z - 160 : z); g.sky.setHour(hour); g.drone = null; const gy = hf.at(x, z); let ang = 0; g.world.group.traverse((q) => { if (q.isGroup && Math.hypot(q.position.x - x, q.position.z - z) < 3 && q.children.length > 4) ang = q.rotation.y }); this.ang = ang; this.gy = gy },
      cam(u) { if (id === 'hazar') { const e = ease(u); return setCam(x + lerp(-150, -105, e), hf.lake.W + lerp(26, 46, e), z - lerp(95, 60, e), x + lerp(-70, -40, e), hf.lake.W + 4, z + 160, 60) } orbit(x, this.gy, z, r0, r1, this.ang + a0, this.ang + a1, h0, h1, 9, u, 58) },
    })),
    { name: 'finale', dur: 8, label: null, title: true, setup() { g.leaveShop(); g.closeShop(); keysOff(); park(0, 0); g.sky.setHour(18.3); g.drone = null }, cam(u) { const e = ease(u); const x = lerp(-700, -250, e), z = lerp(520, 330, e); setCam(x, hf.at(x, z) + lerp(240, 560, e), z, K.x - 600, K.y - 60, K.z + 500, 55, lerp(-0.03, 0.03, e)) } },
    // gallery stills only, never part of the film
    { name: 'museum', extra: true, dur: 2, setup() { park(A.x, A.z); g.sky.setHour(15.5) }, cam(u) { orbit(A.x, A.y ?? hf.at(A.x, A.z), A.z, 75, 70, opts.ca ?? 0.6, (opts.ca ?? 0.6) + 0.1, 24, 22, 7, u, 48) } },
    { name: 'harput', extra: true, dur: 2, setup() { park(S.x, S.z); g.sky.setHour(16) }, cam(u) { orbit(S.x, S.y, S.z, 90, 80, opts.ca ?? 0.8, (opts.ca ?? 0.8) + 0.1, 30, 26, 4, u, 50) } },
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
  const { shared } = await import('/src/game/shared.ts')
  for (const shot of shots) {
    shot.setup()
    // the night shot rains; every other street starts dry
    if (shot.name !== 'night') { g.sky.rain = g.sky.rainTarget = 0; shared.uWet.value = 0; if (g.overhaul) g.overhaul.wetNow = 0 }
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
    if (frame - (opts.startFrame ?? 0) >= maxFrames) break
  }
  keysOff(); g.drone = null
  return { frames: frame, seconds: T, timeline }
}
