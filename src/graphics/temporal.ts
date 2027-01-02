import * as THREE from 'three'
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js'

const VERT = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`
const halton = (i: number, b: number) => {
  let f = 1,
    r = 0
  for (; i > 0; i = Math.floor(i / b)) r += (f /= b) * (i % b)
  return r
}

/** what the camera travels with (the car, the walker): it must not be taken for a part of the street */
export interface Follow {
  matrix: THREE.Matrix4
  half: THREE.Vector3
}

/**
 * Every frame is drawn a fraction of a pixel beside the last one, and the frames are laid over each other where the same point of the world
 * was seen before. Fences, wires and far windows stop crawling, and a picture drawn small gains the detail of several. What no longer
 * fits the neighbourhood of a pixel is cut off, so moving things leave no trail.
 */
export class Temporal {
  private hist: THREE.WebGLRenderTarget[]
  private mat: THREE.ShaderMaterial
  private out: THREE.ShaderMaterial
  private quad = new FullScreenQuad()
  private cur = 0
  private n = 0
  private has = false
  private prev = new THREE.Matrix4()
  private prevF = new THREE.Matrix4()
  private m = new THREE.Matrix4()
  private vp = new THREE.Matrix4()
  private at = new THREE.Vector3()
  private was: [number, number] = [0, 0]
  follow: Follow | null = null

  constructor(w: number, h: number) {
    this.hist = [0, 1].map(() => new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false }))
    this.mat = new THREE.ShaderMaterial({
      uniforms: {
        tCur: { value: null },
        tHist: { value: null },
        tDepth: { value: null },
        uProjInv: { value: new THREE.Matrix4() },
        uView: { value: new THREE.Matrix4() },
        uPrev: { value: new THREE.Matrix4() },
        uTo: { value: new THREE.Matrix4() },
        uFromPrev: { value: new THREE.Matrix4() },
        uHalf: { value: new THREE.Vector3() },
        uReversed: { value: 0 },
        uK: { value: 0 },
        uE: { value: new THREE.Vector2() },
      },
      vertexShader: VERT,
      fragmentShader: /* glsl */ `
        varying vec2 vUv; uniform sampler2D tCur, tHist, tDepth; uniform mat4 uProjInv, uView, uPrev, uTo, uFromPrev; uniform vec3 uHalf; uniform float uReversed, uK; uniform vec2 uE;
        // bright lamps are weighed down, or one of them would outvote the eight pixels round it
        vec3 tm(vec3 c){ c = (c.r >= 0.0 && c.g >= 0.0 && c.b >= 0.0) ? min(c, vec3(60.0)) : vec3(0.0); return c / (1.0 + max(c.r, max(c.g, c.b))); }
        vec3 un(vec3 c){ return c / max(1.0 - max(c.r, max(c.g, c.b)), 0.016); }
        vec3 yc(vec3 c){ return vec3(dot(c, vec3(0.25, 0.5, 0.25)), 0.5 * (c.r - c.b), dot(c, vec3(-0.25, 0.5, -0.25))); }
        vec3 rg(vec3 c){ float t = c.x - c.z; return vec3(t + c.y, c.x + c.z, t - c.y); }
        vec3 sharp(vec2 uv){
          vec2 sp = uv / uE, c1 = floor(sp - 0.5) + 0.5, f = sp - c1;
          vec2 w0 = f * (-0.5 + f * (1.0 - 0.5 * f)), w1 = 1.0 + f * f * (-2.5 + 1.5 * f), w2 = f * (0.5 + f * (2.0 - 1.5 * f)), w3 = f * f * (-0.5 + 0.5 * f);
          vec2 w12 = w1 + w2, a = (c1 - 1.0) * uE, b = (c1 + w2 / w12) * uE, d = (c1 + 2.0) * uE;
          vec4 r = vec4(texture2D(tHist, b).rgb, 1.0) * w12.x * w12.y;
          r += vec4(texture2D(tHist, vec2(b.x, a.y)).rgb, 1.0) * w12.x * w0.y;
          r += vec4(texture2D(tHist, vec2(a.x, b.y)).rgb, 1.0) * w0.x * w12.y;
          r += vec4(texture2D(tHist, vec2(d.x, b.y)).rgb, 1.0) * w3.x * w12.y;
          r += vec4(texture2D(tHist, vec2(b.x, d.y)).rgb, 1.0) * w12.x * w3.y;
          return max(r.rgb / r.a, 0.0);
        }
        void main(){
          vec3 c0 = yc(tm(texture2D(tCur, vUv).rgb)), m1 = c0, m2 = c0 * c0;
          float far = texture2D(tDepth, vUv).r; vec2 at = vUv;
          for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
            if (x == 0 && y == 0) continue;
            vec2 uv = vUv + vec2(float(x), float(y)) * uE;
            vec3 c = yc(tm(texture2D(tCur, uv).rgb)); m1 += c; m2 += c * c;
            // the edge of a near thing moves with it, not with the wall behind
            float d = texture2D(tDepth, uv).r;
            if (uReversed > 0.5 ? d > far : d < far) { far = d; at = uv; }
          }
          m1 /= 9.0; vec3 sd = sqrt(max(m2 / 9.0 - m1 * m1, 0.0));
          float z = uReversed > 0.5 ? max(far, 1e-6) : min(far, 0.999999) * 2.0 - 1.0;
          vec4 p = uProjInv * vec4(at * 2.0 - 1.0, z, 1.0); vec4 W = uView * vec4(p.xyz / p.w, 1.0);
          if (uHalf.x > 0.0) { vec3 l = (uTo * W).xyz; if (abs(l.x) < uHalf.x && abs(l.z) < uHalf.z && l.y > 0.04 && l.y < uHalf.y) W = uFromPrev * vec4(l, 1.0); }
          vec4 q = uPrev * W; vec2 uv = vUv + (q.xy / q.w * 0.5 + 0.5 - at);
          float k = uK;
          if (q.w <= 0.0 || uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) k = 0.0;
          vec3 o = c0;
          if (k > 0.0) {
            vec3 h = yc(sharp(uv)), lo = m1 - sd * 1.2, hi = m1 + sd * 1.2;
            vec3 mid = 0.5 * (lo + hi), ext = 0.5 * (hi - lo) + 1e-4, v = h - mid, a = abs(v / ext);
            float big = max(a.x, max(a.y, a.z));
            if (big > 1.0) h = mid + v / big;
            float fast = length((uv - vUv) / uE);
            k *= mix(1.0, 0.86, smoothstep(2.0, 24.0, fast));
            o = mix(c0, h, k);
          }
          gl_FragColor = vec4(max(rg(o), 0.0), 1.0);
        }`,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    })
    this.out = new THREE.ShaderMaterial({
      uniforms: { tHist: { value: null }, uE: { value: new THREE.Vector2() } },
      vertexShader: VERT,
      fragmentShader: /* glsl */ `
        varying vec2 vUv; uniform sampler2D tHist; uniform vec2 uE;
        vec3 un(vec3 c){ return c / max(1.0 - max(c.r, max(c.g, c.b)), 0.016); }
        void main(){
          vec3 c = texture2D(tHist, vUv).rgb;
          // what laying pictures over each other takes from the contrast of fine detail
          vec3 b = (texture2D(tHist, vUv + vec2(uE.x, 0.0)).rgb + texture2D(tHist, vUv - vec2(uE.x, 0.0)).rgb + texture2D(tHist, vUv + vec2(0.0, uE.y)).rgb + texture2D(tHist, vUv - vec2(0.0, uE.y)).rgb) * 0.25;
          c = clamp(c + (c - b) * 0.28, c * 0.8, c * 1.2 + 0.004);
          gl_FragColor = vec4(un(min(c, vec3(0.984))), 1.0);
        }`,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    })
  }
  setSize(w: number, h: number) {
    for (const t of this.hist) t.setSize(w, h)
    this.has = false
  }
  /** moves the camera by part of a pixel for the picture about to be drawn */
  jitter(cam: THREE.PerspectiveCamera) {
    this.n = (this.n % 8) + 1
    const { width: w, height: h } = this.hist[0]
    const e = cam.projectionMatrix.elements
    this.was = [e[8], e[9]]
    // remembered without the shift: the history has none
    this.vp.multiplyMatrices(cam.projectionMatrix, this.m.copy(cam.matrixWorld).invert())
    e[8] += ((halton(this.n, 2) - 0.5) * 2) / w
    e[9] += ((halton(this.n, 3) - 0.5) * 2) / h
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert()
  }
  private steady(cam: THREE.PerspectiveCamera) {
    const e = cam.projectionMatrix.elements
    e[8] = this.was[0]
    e[9] = this.was[1]
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert()
  }
  /** `to` null draws to the screen */
  render(r: THREE.WebGLRenderer, pic: THREE.Texture, depth: THREE.Texture, cam: THREE.PerspectiveCamera, rev: number, to: THREE.WebGLRenderTarget | null) {
    const u = this.mat.uniforms,
      t = this.hist[1 - this.cur]
    const jump = this.at.distanceToSquared(cam.position) > 64
    this.at.copy(cam.position)
    u.tCur.value = pic
    u.tHist.value = this.hist[this.cur].texture
    u.tDepth.value = depth
    u.uProjInv.value.copy(cam.projectionMatrixInverse)
    u.uView.value.copy(cam.matrixWorld)
    u.uPrev.value.copy(this.has ? this.prev : this.vp)
    u.uReversed.value = rev
    u.uK.value = this.has && !jump ? 0.91 : 0
    u.uE.value.set(1 / t.width, 1 / t.height)
    const f = this.follow
    if (f) {
      u.uHalf.value.copy(f.half)
      u.uTo.value.copy(f.matrix).invert()
      u.uFromPrev.value.copy(this.has ? this.prevF : f.matrix)
      this.prevF.copy(f.matrix)
    } else u.uHalf.value.set(0, 0, 0)
    this.quad.material = this.mat
    r.setRenderTarget(t)
    this.quad.render(r)
    this.cur = 1 - this.cur
    this.prev.copy(this.vp)
    this.has = true
    this.out.uniforms.tHist.value = t.texture
    this.out.uniforms.uE.value.set(1 / t.width, 1 / t.height)
    this.quad.material = this.out
    r.setRenderTarget(to)
    this.quad.render(r)
    this.steady(cam)
  }
  cut() {
    this.has = false
  }
  dispose() {
    for (const t of [...this.hist, this.mat, this.out, this.quad]) t.dispose()
  }
}
