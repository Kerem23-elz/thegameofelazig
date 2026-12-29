import * as THREE from 'three'
import { FullScreenQuad, Pass } from 'three/examples/jsm/postprocessing/Pass.js'

const VERT = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`
const COMMON = /* glsl */ `
  uniform sampler2D tDepth; uniform mat4 uProjInv; uniform float uReversed; varying vec2 vUv;
  float raw(vec2 uv){ return textureLod(tDepth, uv, 0.0).r; }
  vec3 viewPos(vec2 uv, float d){ float z = uReversed > 0.5 ? max(d, 1e-6) : min(d, 0.999999) * 2.0 - 1.0; vec4 p = uProjInv * vec4(uv * 2.0 - 1.0, z, 1.0); return p.xyz / p.w; }
  vec3 safe(vec3 v){ return (v.r >= 0.0 && v.g >= 0.0 && v.b >= 0.0) ? min(v, vec3(14.0)) : vec3(0.0); }
`

/** the car the camera follows, as the picture needs it: what moves with it must stay sharp */
export interface CineCar {
  matrix: THREE.Matrix4
  half: THREE.Vector3
  wheelR: number
  wheelBase: number
  track: number
  /** radians per second */
  spin: number
}

/**
 * A real camera's two softnesses. Shutter: everything smears by the way it travels while a 180° shutter is open (1/48 s): the street
 * flows past, wheels turn into discs, the followed car stays sharp. Aperture: out-of-focus points spread into round discs whose size
 * comes from the thin-lens equation.
 */
export class CinePass extends Pass {
  /** metres to the plane in focus, focal length in mm, f-number; f = 0 leaves everything sharp */
  focus = 10
  focal = 85
  fstop = 0
  /** seconds the shutter is open; 0 = off */
  shutter = 0
  car: CineCar | null = null
  private tmp: THREE.WebGLRenderTarget
  private move: THREE.ShaderMaterial
  private lens: THREE.ShaderMaterial
  private quad = new FullScreenQuad()
  private prevView = new THREE.Matrix4()
  private prevCar = new THREE.Matrix4()
  private has = false
  private dt = 1 / 60
  private m = new THREE.Matrix4()

  constructor(
    private camera: THREE.PerspectiveCamera,
    w: number,
    h: number,
  ) {
    super()
    this.tmp = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false })
    const common = () => ({ tDiffuse: { value: null as THREE.Texture | null }, tDepth: { value: null as THREE.Texture | null }, uProjInv: { value: new THREE.Matrix4() }, uReversed: { value: 0 } })
    this.move = new THREE.ShaderMaterial({
      uniforms: {
        ...common(),
        uPrev: { value: new THREE.Matrix4() },
        uPrevCar: { value: new THREE.Matrix4() },
        uToCar: { value: new THREE.Matrix4() },
        uFromCar: { value: new THREE.Matrix4() },
        uHalf: { value: new THREE.Vector3() },
        uWheel: { value: new THREE.Vector4() },
        uK: { value: 0 },
      },
      vertexShader: VERT,
      fragmentShader: /* glsl */ `
        ${COMMON}
        uniform sampler2D tDiffuse; uniform mat4 uPrev, uPrevCar, uToCar, uFromCar; uniform vec3 uHalf; uniform vec4 uWheel; uniform float uK;
        float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
        vec2 proj(mat4 m, vec3 p){ vec4 c = m * vec4(p, 1.0); return c.xy / max(c.w, 1e-3) * 0.5 + 0.5; }
        bool onCar(vec3 l){ return uHalf.x > 0.0 && abs(l.x) < uHalf.x && l.y > 0.03 && l.y < uHalf.y && abs(l.z) < uHalf.z; }
        void main(){
          vec3 P = viewPos(vUv, raw(vUv));
          vec3 L = (uToCar * vec4(P, 1.0)).xyz;
          bool car = onCar(L);
          vec3 base = safe(texture2D(tDiffuse, vUv).rgb);
          float j = ign(gl_FragCoord.xy) - 0.5;
          if (car) {
            // rims and tyres: the picture is smeared round the axle, not along a line
            float az = L.z > 0.0 ? uWheel.y : -uWheel.y;
            vec2 r = vec2(L.y - uWheel.x, L.z - az);
            if (abs(uWheel.w) > 0.02 && length(r) < uWheel.x * 0.97 && abs(L.x) > uWheel.z - 0.16) {
              vec3 s = vec3(0.0);
              for (int i = 0; i < 12; i++) {
                float a = clamp(uWheel.w, -2.2, 2.2) * ((float(i) + 0.5 + j) / 12.0 - 0.5);
                float c = cos(a), n = sin(a);
                vec3 q = vec3(L.x, uWheel.x + c * r.x - n * r.y, az + n * r.x + c * r.y);
                s += safe(texture2D(tDiffuse, proj(uFromCar, q)).rgb);
              }
              gl_FragColor = vec4(s / 12.0, 1.0);
              return;
            }
          }
          vec2 was = car ? proj(uPrevCar, L) : proj(uPrev, P);
          vec2 v = (vUv - was) * uK;
          float len = length(v);
          v *= min(1.0, 0.09 / max(len, 1e-5));
          if (len < 0.0006) { gl_FragColor = vec4(base, 1.0); return; }
          vec3 sum = base; float n = 1.0;
          for (int i = 0; i < 12; i++) {
            vec2 uv = vUv + v * ((float(i) + 0.5 + j) / 12.0 - 0.5);
            if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) continue;
            if (!car && uHalf.x > 0.0 && onCar((uToCar * vec4(viewPos(uv, raw(uv)), 1.0)).xyz)) continue; // the sharp car does not leak into the street
            sum += safe(texture2D(tDiffuse, uv).rgb); n += 1.0;
          }
          gl_FragColor = vec4(sum / n, 1.0);
        }`,
      depthTest: false,
      depthWrite: false,
    })
    this.lens = new THREE.ShaderMaterial({
      uniforms: { ...common(), uFocus: { value: 10 }, uCoc: { value: 0 }, uAspect: { value: 1 }, uMax: { value: 0.02 } },
      vertexShader: VERT,
      fragmentShader: /* glsl */ `
        ${COMMON}
        uniform sampler2D tDiffuse; uniform float uFocus, uCoc, uAspect, uMax;
        // radius of the disc a point spreads into, as a share of the picture height; negative = nearer than the focus
        float coc(float z){ return clamp(uCoc * (z - uFocus) / max(z, 0.3), -uMax, uMax); }
        void main(){
          vec3 c0 = safe(texture2D(tDiffuse, vUv).rgb);
          if (uCoc <= 0.0) { gl_FragColor = vec4(c0, 1.0); return; }
          float z0 = -viewPos(vUv, raw(vUv)).z, r0 = coc(z0);
          vec3 sum = c0; float n = 1.0;
          for (int i = 1; i < 56; i++) {
            float f = sqrt(float(i) / 56.0) * uMax, a = float(i) * 2.3999632;
            vec2 uv = vUv + vec2(cos(a) / uAspect, sin(a)) * f;
            float z = -viewPos(uv, raw(uv)).z, r = coc(z);
            float reach = abs(r);
            if (z > z0) reach = min(reach, abs(r0)); // the far blur never creeps over something sharp in front of it
            float w = smoothstep(f - 0.0012, f + 0.0004, reach);
            sum += safe(texture2D(tDiffuse, uv).rgb) * w; n += w;
          }
          gl_FragColor = vec4(sum / n, 1.0);
        }`,
      depthTest: false,
      depthWrite: false,
    })
  }

  setSize(w: number, h: number) {
    this.tmp.setSize(w, h)
  }
  /** the view jumped: there is no previous picture to compare with */
  cut() {
    this.has = false
  }

  render(r: THREE.WebGLRenderer, write: THREE.WebGLRenderTarget, read: THREE.WebGLRenderTarget, delta: number, _mask: boolean) {
    // the scene's depth lies in the buffer that was drawn first; after an odd number of passes that is the other one
    const depth = (this.depthIn ?? read).depthTexture
    const inRead = depth === read.depthTexture
    this.needsSwap = inRead
    this.dt = Math.max(1 / 240, Math.min(0.1, delta))
    const cam = this.camera
    const rev = (r.capabilities as unknown as { reversedDepthBuffer?: boolean }).reversedDepthBuffer ? 1 : 0
    for (const m of [this.move, this.lens]) {
      m.uniforms.tDepth.value = depth
      m.uniforms.uProjInv.value.copy(cam.projectionMatrixInverse)
      m.uniforms.uReversed.value = rev
    }
    const u = this.move.uniforms
    const view = cam.matrixWorldInverse
    if (!this.has) this.prevView.copy(view)
    // all matrices start from the camera, so nothing loses precision far from the origin
    u.uPrev.value.copy(cam.projectionMatrix).multiply(this.m.copy(this.prevView).multiply(cam.matrixWorld))
    if (this.car) {
      const c = this.car
      if (!this.has) this.prevCar.copy(c.matrix)
      u.uToCar.value.copy(c.matrix).invert().multiply(cam.matrixWorld)
      u.uFromCar.value.copy(cam.projectionMatrix).multiply(this.m.copy(view).multiply(c.matrix))
      u.uPrevCar.value.copy(cam.projectionMatrix).multiply(this.m.copy(this.prevView).multiply(this.prevCar))
      u.uHalf.value.copy(c.half)
      u.uWheel.value.set(c.wheelR, c.wheelBase / 2, c.track / 2, c.spin * this.shutter)
      this.prevCar.copy(c.matrix)
    } else u.uHalf.value.set(0, 0, 0)
    this.prevView.copy(view)
    u.uK.value = this.has ? this.shutter / this.dt : 0
    this.has = true

    let src = read.texture
    if (this.shutter > 0) {
      u.tDiffuse.value = src
      this.draw(r, this.move, this.tmp)
      src = this.tmp.texture
    } else {
      // the lens pass may write into the buffer it would read from: work on a copy
      this.lens.uniforms.uCoc.value = 0
      this.lens.uniforms.tDiffuse.value = src
      this.draw(r, this.lens, this.tmp)
      src = this.tmp.texture
    }
    const l = this.lens.uniforms
    // thin lens, on a picture 24 mm high: diameter = f² / (N (S - f)) · |z - S| / z
    const f = this.focal / 1000
    l.uCoc.value = this.fstop > 0 ? (f * f) / (this.fstop * Math.max(0.1, this.focus - f)) / 0.024 / 2 : 0
    l.uFocus.value = this.focus
    l.uAspect.value = cam.aspect
    l.uMax.value = 0.02
    l.tDiffuse.value = src
    this.draw(r, this.lens, inRead ? write : read)
  }
  /** the buffer the scene was drawn into, set by the owner */
  depthIn: THREE.WebGLRenderTarget | null = null
  private draw(r: THREE.WebGLRenderer, m: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget) {
    this.quad.material = m
    r.setRenderTarget(to)
    this.quad.render(r)
  }
  dispose() {
    this.tmp.dispose()
    this.move.dispose()
    this.lens.dispose()
    this.quad.dispose()
  }
}
