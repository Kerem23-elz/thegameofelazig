import * as THREE from 'three'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import { shared } from './shared'

export class Particles {
  private pos: Float32Array
  private col: Float32Array
  private size: Float32Array
  private vel: Float32Array
  private life: Float32Array
  private maxLife: Float32Array
  private grow: Float32Array
  private drag: Float32Array
  private grav: Float32Array
  private a0: Float32Array
  private next = 0
  readonly points: THREE.Points
  private geo = new THREE.BufferGeometry()
  private mat: THREE.ShaderMaterial

  constructor(
    private max: number,
    additive: boolean,
  ) {
    this.pos = new Float32Array(max * 3)
    this.col = new Float32Array(max * 4)
    this.size = new Float32Array(max)
    this.vel = new Float32Array(max * 3)
    this.life = new Float32Array(max)
    this.maxLife = new Float32Array(max).fill(1)
    this.grow = new Float32Array(max)
    this.drag = new Float32Array(max)
    this.grav = new Float32Array(max)
    this.a0 = new Float32Array(max)
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage))
    this.geo.setAttribute('aColor', new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage))
    this.geo.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage))
    this.mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      uniforms: { uScale: { value: 800 }, uNight: shared.uNight },
      vertexShader: `
        attribute vec4 aColor; attribute float aSize; uniform float uScale; varying vec4 vC;
        void main(){ vC = aColor; vec4 mv = modelViewMatrix * vec4(position,1.0); vC.a *= smoothstep(2.5, 9.0, -mv.z); gl_PointSize = min(aSize * uScale / max(0.1, -mv.z), 260.0); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `
        varying vec4 vC; uniform float uNight;
        void main(){ float d = length(gl_PointCoord - 0.5) * 2.0; float a = smoothstep(1.0, 0.15, d) * vC.a; if (a < 0.004) discard; gl_FragColor = vec4(vC.rgb, a); }`,
    })
    this.points = new THREE.Points(this.geo, this.mat)
    this.points.frustumCulled = false
    this.points.renderOrder = 5
  }

  emit(x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number, grow: number, life: number, r: number, g: number, b: number, a: number, drag = 1, grav = 0) {
    const i = this.next
    this.next = (this.next + 1) % this.max
    this.pos.set([x, y, z], i * 3)
    this.vel.set([vx, vy, vz], i * 3)
    this.size[i] = size
    this.grow[i] = grow
    this.life[i] = life
    this.maxLife[i] = life
    this.col.set([r, g, b, a], i * 4)
    this.a0[i] = a
    this.drag[i] = drag
    this.grav[i] = grav
  }

  update(dt: number, scale: number) {
    this.mat.uniforms.uScale.value = scale
    for (let i = 0; i < this.max; i++) {
      if (this.life[i] <= 0) {
        this.size[i] = 0
        continue
      }
      this.life[i] -= dt
      const k = this.life[i] / this.maxLife[i]
      const d = Math.exp(-this.drag[i] * dt)
      this.vel[i * 3] *= d
      this.vel[i * 3 + 1] = this.vel[i * 3 + 1] * d - this.grav[i] * dt
      this.vel[i * 3 + 2] *= d
      this.pos[i * 3] += this.vel[i * 3] * dt
      this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt
      this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt
      this.size[i] += this.grow[i] * dt
      this.col[i * 4 + 3] = this.a0[i] * Math.max(0, k) * Math.min(1, (1 - k) * 8)
      if (this.life[i] <= 0) this.size[i] = 0
    }
    this.geo.attributes.position.needsUpdate = true
    this.geo.attributes.aColor.needsUpdate = true
    this.geo.attributes.aSize.needsUpdate = true
  }
}

const GradeShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uTime: shared.uTime,
    uSpeed: { value: 0 },
    uDamage: { value: 0 },
    uFlash: { value: 0 },
    uNight: shared.uNight,
    uWet: shared.uWet,
    uAspect: { value: 1 },
  },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float uTime, uSpeed, uDamage, uFlash, uNight, uWet, uAspect; varying vec2 vUv;
    float rnd(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))) * 43758.5453); }
    void main(){
      vec2 c = vUv - 0.5;
      float r = length(c * vec2(uAspect, 1.0));
      vec2 dir = normalize(c + 1e-5);
      // radial speed blur + chromatic split
      float blur = uSpeed * 0.035 * smoothstep(0.15, 0.8, r);
      vec3 col = vec3(0.0);
      float tot = 0.0;
      for (int i = 0; i < 7; i++) {
        float f = float(i) / 6.0;
        vec2 o = -dir * blur * f;
        float ch = (0.0004 + uSpeed * 0.002) * r;
        col.r += texture2D(tDiffuse, vUv + o + dir * ch).r;
        col.g += texture2D(tDiffuse, vUv + o).g;
        col.b += texture2D(tDiffuse, vUv + o - dir * ch).b;
        tot += 1.0;
      }
      col /= tot;
      // cinematic grade: teal shadows, warm highlights, mild S-curve, saturation
      float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(col * vec3(0.96, 1.0, 1.03), col * vec3(1.07, 1.0, 0.9), smoothstep(0.05, 0.9, l));
      col = mix(vec3(l), col, 0.92 + 0.16 * uNight);
      col = pow(max(col, 0.0), vec3(1.04));
      // vignette
      float vig = smoothstep(0.95, 0.25, r);
      col *= mix(0.62, 1.0, vig);
      // damage tint
      col = mix(col, col * vec3(1.5, 0.45, 0.4), uDamage * smoothstep(0.25, 0.85, r) * 0.75);
      col += uFlash * 0.25;
      // film grain
      // (film grain removed: it read as screen noise at night)
      gl_FragColor = vec4(col, 1.0);
    }`,
}

export class PostFX {
  composer: EffectComposer
  bloom: UnrealBloomPass
  grade: ShaderPass
  /** low-end devices: skip the HDR/MSAA composer entirely and draw straight to the screen */
  lite = false
  constructor(
    private renderer: THREE.WebGLRenderer,
    private scene: THREE.Scene,
    private camera: THREE.Camera,
    private w: number,
    private h: number,
  ) {
    const rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: 4 })
    // depth texture (resolved from the MSAA buffer) feeds the screen-space AO pass
    rt.depthTexture = new THREE.DepthTexture(w, h, THREE.FloatType)
    this.composer = new EffectComposer(renderer, rt)
    this.composer.addPass(new RenderPass(scene, camera))
    this.bloom = new UnrealBloomPass(new THREE.Vector2(w, h), 0.18, 0.3, 3.2)
    this.composer.addPass(this.bloom)
    this.grade = new ShaderPass(GradeShader)
    this.composer.addPass(this.grade)
    this.composer.addPass(new OutputPass())
  }
  /** MSAA level of the HDR buffers (4 normally, 8 on ultra when the GPU allows it) */
  setSamples(n: number) {
    const max = this.renderer.capabilities.maxSamples
    const s = Math.min(n, max)
    for (const rt of [this.composer.renderTarget1, this.composer.renderTarget2]) {
      if (rt.samples !== s) {
        rt.samples = s
        rt.dispose()
      }
    }
  }
  resize(w: number, h: number) {
    this.composer.setSize(w, h)
    this.grade.uniforms.uAspect.value = w / h
  }
  render(dt: number) {
    if (this.lite) {
      this.renderer.render(this.scene, this.camera)
      return
    }
    this.composer.render(dt)
  }
}
