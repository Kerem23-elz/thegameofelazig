import * as THREE from 'three'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import { shared } from '../game/shared'

/** night values; by day the threshold rises so sunlit walls never glow */
export const BLOOM = { threshold: 0.88, strength: 0.45, radius: 0.65, dayThreshold: 2.6, dayStrength: 0.18 }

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
    this.bloom = new UnrealBloomPass(new THREE.Vector2(w, h), BLOOM.strength, BLOOM.radius, BLOOM.threshold)
    // a sun glint on car paint reaches luminances in the hundreds: capped, or it flares like a headlight by day
    const hp = (this.bloom as unknown as { materialHighPassFilter: THREE.ShaderMaterial }).materialHighPassFilter
    hp.fragmentShader = hp.fragmentShader.replace('65504.0', '9.0')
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
  /** glow belongs to lamps after dark: threshold and strength follow the hour */
  bloomScale = 1
  setNight(night: number, quality: string) {
    const k = Math.min(1, night * 1.4)
    this.bloom.threshold = BLOOM.dayThreshold + (BLOOM.threshold - BLOOM.dayThreshold) * k
    this.bloom.strength = (BLOOM.dayStrength + (BLOOM.strength - BLOOM.dayStrength) * k) * this.bloomScale * (quality === 'medium' ? 0.85 : 1)
  }
  resize(w: number, h: number) {
    this.composer.setSize(w, h)
    this.bloom.setSize(w, h)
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
