import { SunShadows } from '../graphics/cascades'
import * as THREE from 'three'
import { Sky } from 'three/examples/jsm/objects/Sky.js'
import { mulberry } from './data'
import { clamp, lerp, makeCanvas, smoothstep } from './util'
import { shared } from './shared'

const LAT = (38.67 * Math.PI) / 180
const DECL = (14 * Math.PI) / 180

export const EXPOSURE = 0.95
const HAZE = {
  morning: { c: new THREE.Color('#b8c6d4'), d: 0.0018 },
  noon: { c: new THREE.Color('#aec5dc'), d: 0.001 },
  sunset: { c: new THREE.Color('#d6a083'), d: 0.0012 },
  night: { c: new THREE.Color('#080d1a'), d: 0.0022 },
}

export class SkySystem {
  hour = 17.6
  paused = false
  rain = 0
  rainTarget = 0
  /** snowfall, 0..1; what has settled on the ground is shared.uSnow */
  snow = 0
  snowTarget = 0
  private flakes!: THREE.Points
  night = 0
  sunDir = new THREE.Vector3(0, 1, 0)
  sunElev = 1
  flash = 0
  onThunder?: () => void

  readonly sun = new THREE.DirectionalLight('#fff2dc', 3)
  readonly moon = new THREE.DirectionalLight('#9bb4ff', 0)
  readonly hemi = new THREE.HemisphereLight('#bcd6ff', '#6b5f4a', 0.6)
  private sky = new Sky()
  private envSky = new Sky()
  private envScene = new THREE.Scene()
  private pmrem: THREE.PMREMGenerator
  private envRT?: THREE.WebGLRenderTarget
  private lastEnvHour = -99
  private clouds: THREE.Mesh
  private stars: THREE.Points
  private moonSprite: THREE.Sprite
  private rainLines: THREE.LineSegments
  private nextLightning = 8
  private goldC = new THREE.Color('#ffb060')
  private fog: THREE.FogExp2
  private fogC = new THREE.Color()
  private expU = { value: 1 }
  /** light level of the hour relative to the fixed exposure */
  exposureK = 1
  private cloudU: Record<string, THREE.IUniform>
  private tmpC = new THREE.Color()
  readonly group = new THREE.Group()
  readonly shadows: SunShadows
  private keyLight = this.sun
  private tmpV = new THREE.Vector3()
  private keyDir = new THREE.Vector3(0, 1, 0)
  private envGround = new THREE.MeshBasicMaterial({ color: '#000' })

  constructor(
    private scene: THREE.Scene,
    private renderer: THREE.WebGLRenderer,
  ) {
    this.pmrem = new THREE.PMREMGenerator(renderer)
    this.fog = new THREE.FogExp2("#b9cde0", 0.0001)
    scene.fog = this.fog

    this.sky.scale.setScalar(40000)
    this.envSky.scale.setScalar(40000)
    for (const s of [this.sky, this.envSky]) {
      const u = s.material.uniforms
      u.turbidity.value = 5
      u.rayleigh.value = 1.6
      u.mieCoefficient.value = 0.004
      u.mieDirectionalG.value = 0.7
    }
    this.group.add(this.sky)
    this.envScene.add(this.envSky)
    // half of what a car door or a wall reflects is the street, not the sky
    const ground = new THREE.Mesh(new THREE.CircleGeometry(19000, 48).rotateX(-Math.PI / 2), this.envGround)
    ground.position.y = -40
    this.envScene.add(ground)
    // the physical sky reaches luminances of 20+ around the sun, which bloom then smears over the whole city:
    // a soft shoulder keeps its hue but caps it near white, only the sun disc itself stays HDR
    // both the visible sky and its reflection lose the postcard blue: hazier, paler, whiter towards the horizon
    for (const [sm, disc] of [[this.sky.material as THREE.ShaderMaterial, 1], [this.envSky.material as THREE.ShaderMaterial, 0]] as const) sm.fragmentShader = sm.fragmentShader.replace(
      'gl_FragColor = vec4( texColor, 1.0 );',
      `float skL = max( max( texColor.r, texColor.g ), max( texColor.b, 1e-4 ) );
			float skM = skL < 0.85 ? skL : 0.85 + 0.85 * ( 1.0 - exp( -( skL - 0.85 ) / 2.2 ) );
			vec3 skC = texColor * ( ${disc} == 1 ? skM / skL : 1.0 );
			float skG = dot( skC, vec3( 0.2126, 0.7152, 0.0722 ) );
			skC = mix( vec3( skG ), skC, 0.6 );
			skC = mix( skC, vec3( skG ) * vec3( 1.02, 1.0, 0.98 ), 0.55 * pow( 1.0 - clamp( direction.y, 0.0, 1.0 ), 7.0 ) );
			gl_FragColor = vec4( skC + uNightK * mix( vec3( 0.016, 0.022, 0.045 ), vec3( 0.1, 0.075, 0.06 ), pow( 1.0 - clamp( direction.y, 0.0, 1.0 ), 6.0 ) ) + float( ${disc} ) * vec3( 1.0, 0.9, 0.72 ) * 7.0 * smoothstep( 150.0, 900.0, skL ), 1.0 );\n\t\t\tgl_FragColor.rgb = min( gl_FragColor.rgb, vec3( 3000.0 ) );${disc ? '\n\t\t\tgl_FragColor.rgb *= uExpK;' : ''}`,
    )
    const sm = this.sky.material as THREE.ShaderMaterial
    sm.uniforms.uExpK = this.expU
    sm.fragmentShader = 'uniform float uExpK;\n' + sm.fragmentShader

    for (const q of [this.sky, this.envSky]) {
      // city glow: the night sky is never pure black above a town
      const m = q.material as THREE.ShaderMaterial
      m.uniforms.uNightK = shared.uNight
      m.fragmentShader = 'uniform float uNightK;\n' + m.fragmentShader
    }

    // sun and moon only hold colour and strength; the lights that shine and cast shadows are the cascades
    this.sun.visible = this.moon.visible = false
    this.group.add(this.sun, this.moon, this.hemi)
    this.shadows = new SunShadows(scene)

    // clouds
    this.cloudU = {
      uTime: { value: 0 },
      uCover: { value: 0.45 },
      uSun: { value: new THREE.Vector3(0, 1, 0) },
      uLight: { value: new THREE.Color('#ffffff') },
      uDark: { value: new THREE.Color('#8793a5') },
    }
    this.clouds = new THREE.Mesh(
      new THREE.SphereGeometry(30000, 40, 20),
      new THREE.ShaderMaterial({
        uniforms: this.cloudU,
        side: THREE.BackSide,
        transparent: true,
        depthWrite: false,
        fog: false,
        vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
        fragmentShader: `
          varying vec3 vDir; uniform float uTime; uniform float uCover; uniform vec3 uSun; uniform vec3 uLight; uniform vec3 uDark;
          float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
          float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
          float fbm(vec2 p){ float a=0.5, s=0.0; for(int i=0;i<6;i++){ s+=a*n(p); p=p*2.03+vec2(7.1,3.3); a*=0.5; } return s; }
          void main(){
            vec3 d = normalize(vDir);
            if (d.y < 0.0) discard;
            vec2 uv = d.xz / (d.y + 0.12) * 2.7 + vec2(uTime*0.004, uTime*0.0016);
            float f = fbm(uv);
            float dens = smoothstep(1.0 - uCover, 1.0 - uCover + 0.17, f);
            float f2 = fbm(uv + uSun.xz * 0.07);
            float lightK = clamp(0.55 + (f - f2) * 4.5, 0.0, 1.0);
            vec3 col = mix(uDark, uLight, lightK);
            float edge = smoothstep(0.0, 0.25, d.y);
            gl_FragColor = vec4(col, dens * edge * 0.92);
          }`,
      }),
    )
    this.clouds.renderOrder = -1
    this.group.add(this.clouds)

    // stars
    const rnd = mulberry(5)
    const sp = new Float32Array(380 * 3)
    for (let i = 0; i < 380; i++) {
      const u = rnd() * 2 - 1,
        a = rnd() * Math.PI * 2
      const r = Math.sqrt(1 - u * u)
      const y = Math.abs(u)
      sp.set([Math.cos(a) * r * 28000, y * 28000, Math.sin(a) * r * 28000], i * 3)
    }
    const sg = new THREE.BufferGeometry()
    sg.setAttribute('position', new THREE.BufferAttribute(sp, 3))
    this.stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: '#ffffff', size: 1.5, sizeAttenuation: false, transparent: true, opacity: 0, depthWrite: false, fog: false }))
    this.stars.renderOrder = -2
    this.group.add(this.stars)

    const [mc, mx] = makeCanvas(128, 128)
    const g = mx.createRadialGradient(64, 64, 10, 64, 64, 60)
    g.addColorStop(0, 'rgba(255,255,245,1)')
    g.addColorStop(0.55, 'rgba(240,244,255,0.95)')
    g.addColorStop(0.62, 'rgba(200,210,255,0.25)')
    g.addColorStop(1, 'rgba(200,210,255,0)')
    mx.fillStyle = g
    mx.fillRect(0, 0, 128, 128)
    this.moonSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(mc), transparent: true, depthWrite: false, fog: false }))
    this.moonSprite.scale.setScalar(2200)
    this.group.add(this.moonSprite)

    // rain streaks, animated entirely on the GPU
    const N = 5000
    const off = new Float32Array(N * 2 * 3),
      end = new Float32Array(N * 2)
    for (let i = 0; i < N; i++) {
      const x = (rnd() - 0.5) * 70,
        y = rnd() * 40,
        z = (rnd() - 0.5) * 70
      off.set([x, y, z, x, y, z], i * 6)
      end[i * 2] = 0
      end[i * 2 + 1] = 1
    }
    const rg = new THREE.BufferGeometry()
    rg.setAttribute('position', new THREE.BufferAttribute(off, 3))
    rg.setAttribute('aEnd', new THREE.BufferAttribute(end, 1))
    this.rainLines = new THREE.LineSegments(
      rg,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        fog: false,
        uniforms: { uTime: shared.uTime, uCam: { value: new THREE.Vector3() }, uAlpha: { value: 0 }, uVel: { value: new THREE.Vector3(2, -30, 1) } },
        vertexShader: `
          attribute float aEnd; uniform float uTime; uniform vec3 uCam; uniform vec3 uVel; varying float vA;
          void main(){
            vec3 box = vec3(70.0, 40.0, 70.0);
            vec3 p = position + uVel * uTime;
            p = mod(p, box) - box * 0.5;
            vec3 wp = uCam + p;
            wp += -normalize(uVel) * aEnd * 0.9;
            vA = 1.0 - aEnd * 0.8;
            vA *= smoothstep(35.0, 8.0, length(p));
            gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
          }`,
        fragmentShader: `uniform float uAlpha; varying float vA; void main(){ gl_FragColor = vec4(0.78, 0.84, 0.95, vA * uAlpha); }`,
      }),
    )
    this.rainLines.frustumCulled = false
    this.rainLines.visible = false
    this.group.add(this.rainLines)
    const F = 9000,
      fp = new Float32Array(F * 3)
    for (let i = 0; i < F * 3; i++) fp[i] = rnd() * 48
    const fg = new THREE.BufferGeometry()
    fg.setAttribute('position', new THREE.BufferAttribute(fp, 3))
    this.flakes = new THREE.Points(
      fg,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        fog: false,
        uniforms: { uTime: shared.uTime, uCam: { value: new THREE.Vector3() }, uAlpha: { value: 0 }, uSize: { value: 18 } },
        // flakes stand in the world and drift past the camera; each one sways in its own rhythm
        vertexShader: `
          uniform float uTime, uSize; uniform vec3 uCam; varying float vA;
          void main(){
            float k = fract(position.x * 7.31 + position.z * 3.17);
            vec3 q = position + vec3(0.9, -1.5 - k * 1.1, 0.4) * uTime;
            q.xz += vec2(sin(uTime * (0.8 + k) + position.y), cos(uTime * (0.7 + k) + position.x)) * 0.45;
            q = mod(q - uCam, 48.0) - 24.0;
            float d = length(q);
            vA = smoothstep(24.0, 12.0, d) * smoothstep(0.35, 1.4, d);
            gl_Position = projectionMatrix * viewMatrix * vec4(uCam + q, 1.0);
            gl_PointSize = clamp(uSize * (0.6 + k) / gl_Position.w, 1.2, uSize * 0.55);
          }`,
        fragmentShader: `uniform float uAlpha; varying float vA; void main(){ float r = length(gl_PointCoord - 0.5); gl_FragColor = vec4(vec3(0.93, 0.96, 1.0), smoothstep(0.5, 0.12, r) * vA * uAlpha); }`,
      }),
    )
    this.flakes.frustumCulled = false
    this.flakes.visible = false
    scene.add(this.flakes)
    scene.add(this.group)
  }

  setHour(h: number) {
    this.hour = ((h % 24) + 24) % 24
  }

  private updateSun() {
    const H = ((this.hour - 12) * 15 * Math.PI) / 180
    const sinE = Math.sin(LAT) * Math.sin(DECL) + Math.cos(LAT) * Math.cos(DECL) * Math.cos(H)
    const east = -Math.cos(DECL) * Math.sin(H)
    const north = Math.sin(DECL) * Math.cos(LAT) - Math.cos(DECL) * Math.sin(LAT) * Math.cos(H)
    this.sunDir.set(east, sinE, -north).normalize()
    this.sunElev = sinE
  }

  update(dt: number, cam: THREE.Camera, focus: THREE.Vector3) {
    if (!this.paused) this.hour = (this.hour + dt / 45) % 24
    shared.uTime.value += dt
    this.updateSun()
    const e = this.sunElev
    this.night = smoothstep(0.1, -0.12, e)
    const day = smoothstep(-0.05, 0.3, e)
    const dusk = 1 - Math.abs(clamp(e / 0.28, -1, 1)) // 1 at horizon

    this.rain += (this.rainTarget - this.rain) * Math.min(1, dt * 0.35)
    this.snow += (this.snowTarget - this.snow) * Math.min(1, dt * 0.35)
    const lie = this.snowTarget > 0.05 ? 1 : 0
    const s0 = shared.uSnow.value
    shared.uSnow.value = Math.abs(lie - s0) < 0.004 ? lie : s0 + (lie - s0) * Math.min(1, dt * (lie ? 0.09 : 0.05))
    // for light, clouds and haze a snowy sky is a rainy one
    const rainK = Math.max(this.rain, this.snow * 0.8)
    shared.uNight.value = this.night

    // lightning
    this.flash = Math.max(0, this.flash - dt * 3.2)
    if (this.rain > 0.6) {
      this.nextLightning -= dt
      if (this.nextLightning < 0) {
        this.flash = 1
        this.nextLightning = 7 + Math.random() * 16
        setTimeout(() => this.onThunder?.(), 350 + Math.random() * 1400)
      }
    }

    const golden = (1 - clamp((e - 0.1) / 0.5, 0, 1)) * day
    const su = this.sky.material.uniforms
    su.sunPosition.value.copy(this.sunDir)
    su.rayleigh.value = lerp(0.2, 1.8, day) + dusk * 1.2 + golden * 1.1
    su.turbidity.value = lerp(2, 2.6, day) + rainK * 10
    su.mieCoefficient.value = 0.0016 + rainK * 0.03 + dusk * 0.003 + golden * 0.0035
    this.envSky.material.uniforms.sunPosition.value.copy(this.sunDir)
    this.envSky.material.uniforms.rayleigh.value = su.rayleigh.value
    this.envSky.material.uniforms.turbidity.value = su.turbidity.value
    this.envSky.material.uniforms.mieCoefficient.value = su.mieCoefficient.value

    // sunlight / moonlight
    const warm = this.tmpC.set('#ffe6c2').lerp(new THREE.Color('#ff9550'), dusk * 0.8)
    const gold = 1 - clamp((e - 0.1) / 0.5, 0, 1) // long golden hour
    warm.lerp(this.goldC, gold * 0.55)
    this.sun.color.copy(warm)
    this.sun.intensity = Math.max(0, smoothstep(-0.04, 0.22, e)) * (2.45 - rainK * 1.75)
    this.sun.intensity *= 1 - 0.55 * shared.uWet.value * gold // wet asphalt mirrors a low sun
    this.moon.intensity = this.night * 0.8 * (1 - rainK * 0.5)
    this.hemi.intensity = lerp(0.5, 0.6, day) * (1 - rainK * 0.35) + this.flash * 1.6
    this.hemi.color.set('#d6dde8').lerp(new THREE.Color('#4a5676'), this.night).lerp(new THREE.Color('#ffb98a'), dusk * 0.4 * day)
    this.hemi.groundColor.set('#6b5f4a').lerp(new THREE.Color('#2e2a28'), this.night)

    const lightDir = e > 0.02 ? this.sunDir : this.sunDir.clone().multiplyScalar(-1).setY(Math.abs(this.sunDir.y) + 0.35).normalize()
    const light = e > -0.02 ? this.sun : this.moon
    this.keyLight = light
    this.keyDir.copy(lightDir)

    // haze by hour: cool morning, clear noon, amber sunset, navy night; every step blends
    const high = smoothstep(0.12, 0.5, e)
    const low = this.hour < 12 ? HAZE.morning : HAZE.sunset
    const fc = this.fogC.copy(low.c).lerp(HAZE.noon.c, high).lerp(HAZE.night.c, this.night)
    let den = lerp(lerp(low.d, HAZE.noon.d, high), HAZE.night.d, this.night)
    fc.lerp(this.tmpC.set('#7d8791').multiplyScalar(lerp(0.12, 1, day)), rainK * 0.8)
    den += rainK * 0.0009
    // haze lies in the valley: from high above the city the view is clear
    den *= lerp(1, 0.28, smoothstep(60, 420, cam.position.y - focus.y))
    fc.addScalar(this.flash * 0.35)
    this.fog.color.copy(fc)
    this.fog.density = den
    this.scene.background = fc

    // fixed film exposure; the light itself is balanced to it, so noon is not burnt out and dusk is not black
    const k = (this.exposureK = (lerp(1.45, 0.36, day) + dusk * 0.14) / EXPOSURE)
    this.renderer.toneMappingExposure = EXPOSURE
    this.sun.intensity *= k
    this.moon.intensity *= k
    this.hemi.intensity *= k * (1 + this.night) // street glow: shaded walls and asphalt stay readable after dark
    this.expU.value = k

    // clouds
    this.cloudU.uTime.value = shared.uTime.value
    this.cloudU.uCover.value = 0.39 + rainK * 0.56
    ;(this.cloudU.uSun.value as THREE.Vector3).copy(this.sunDir)
    ;(this.cloudU.uLight.value as THREE.Color).set('#ffffff').lerp(new THREE.Color('#ffb27a'), Math.max(dusk * 0.7, golden * 0.6)).multiplyScalar(lerp(0.05, 1.05, day)).lerp(new THREE.Color('#5d6573'), rainK * 0.6)
    ;(this.cloudU.uDark.value as THREE.Color).set('#7f8da3').multiplyScalar(lerp(0.03, 0.9, day)).lerp(new THREE.Color('#444b55'), rainK * 0.7)
    ;(this.cloudU.uLight.value as THREE.Color).multiplyScalar(k)
    ;(this.cloudU.uDark.value as THREE.Color).multiplyScalar(k)

    // celestial bodies follow the camera
    this.group.position.copy(cam.position)
    ;(this.stars.material as THREE.PointsMaterial).opacity = clamp(this.night * 1.1, 0, 1) * 0.45 * (1 - rainK)
    this.moonSprite.position.copy(this.sunDir).multiplyScalar(-26000)
    this.moonSprite.position.y = Math.abs(this.moonSprite.position.y)
    ;(this.moonSprite.material as THREE.SpriteMaterial).opacity = this.night * (1 - rainK)
    this.moonSprite.visible = this.night > 0.02
    this.sky.visible = true

    this.rainLines.visible = this.rain > 0.03
    this.flakes.visible = this.snow > 0.03
    const fu = (this.flakes.material as THREE.ShaderMaterial).uniforms
    fu.uCam.value.copy(cam.position)
    fu.uAlpha.value = clamp(this.snow * 1.2, 0, 1) * lerp(0.35, 0.95, day)
    fu.uSize.value = this.renderer.domElement.height * 0.02
    const ru = (this.rainLines.material as THREE.ShaderMaterial).uniforms
    ru.uCam.value.copy(cam.position).sub(this.group.position) // rain is parented to group, which follows the camera
    ru.uCam.value.set(0, 0, 0)
    ru.uAlpha.value = clamp(this.rain * 0.55, 0, 0.6)

    // refresh reflections now and then
    if (Math.abs(this.hour - this.lastEnvHour) > 0.12 || (Math.abs(this.hour - this.lastEnvHour) > 23 && this.lastEnvHour > 0)) this.refreshEnv()
    this.scene.environmentIntensity = lerp(0.15, 0.3, day) * (1 - rainK * 0.3) * k + this.flash
  }

  /** hands colour and strength of the hour to the lights that cast shadows; true when a map must be redrawn */
  updateShadows(eye: THREE.Vector3, focus: THREE.Vector3, jump: boolean): boolean {
    const other = this.keyLight === this.sun ? this.moon : this.sun
    const od = other === this.sun ? this.sunDir : this.tmpV.copy(this.sunDir).negate().setY(Math.abs(this.sunDir.y) + 0.35).normalize()
    return this.shadows.update(this.keyLight, other, this.keyDir, od, eye, focus, jump)
  }

  /** the light of the sky after the graphics card was lost: the old tools point at pictures that no longer exist */
  renewEnv() {
    this.pmrem = new THREE.PMREMGenerator(this.renderer)
    this.envRT = undefined
    this.refreshEnv()
  }
  refreshEnv() {
    this.lastEnvHour = this.hour
    const lit = smoothstep(-0.05, 0.3, this.sunElev)
    this.envGround.color.setRGB(0.235, 0.215, 0.19).multiplyScalar(0.03 + lit)
    const rt = this.pmrem.fromScene(this.envScene, 0, 1, 100000)
    this.envRT?.dispose()
    this.envRT = rt
    this.scene.environment = rt.texture
  }
}
