import * as THREE from 'three'
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js'

/**
 * Clouds with a body: rays walk through a layer between 1,300 and 2,900 m above the city, and from every point inside a cloud a second
 * short walk towards the sun finds how deep in its own shadow it lies. That is far too much for every pixel of every frame, so the whole
 * sky is kept as a round picture (the zenith in the middle, the horizon at the rim) which is renewed strip by strip; two finished
 * pictures fade into each other, and clouds drift slowly enough that nobody sees it.
 * The picture holds light, not colour: r = sunlight that got through, g = light from the sky, a = how dense.
 */
const N3 = 48
let noise: THREE.Data3DTexture | null = null
/** tiling 3-D noise: r = billows (inverted cells in three sizes), g = soft value noise */
function noiseTexture(): THREE.Data3DTexture {
  if (noise) return noise
  let s = 20231
  const rnd = () => ((s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff) / 0x7fffffff)
  const data = new Uint8Array(N3 * N3 * N3 * 2)
  const out = new Float32Array(N3 * N3 * N3)
  for (const [cells, w] of [[4, 0.6], [8, 0.28], [16, 0.12]]) {
    const pts = new Float32Array(cells ** 3 * 3)
    for (let i = 0; i < pts.length; i++) pts[i] = rnd()
    const size = N3 / cells
    for (let z = 0; z < N3; z++)
      for (let y = 0; y < N3; y++)
        for (let x = 0; x < N3; x++) {
          const fx = x / size,
            fy = y / size,
            fz = z / size
          const ix = Math.floor(fx),
            iy = Math.floor(fy),
            iz = Math.floor(fz)
          let best = 9
          // the half of the cell a point lies in tells which neighbours can be nearest
          const ax = fx - ix < 0.5 ? -1 : 0,
            ay = fy - iy < 0.5 ? -1 : 0,
            az = fz - iz < 0.5 ? -1 : 0
          for (let c = az; c <= az + 1; c++)
            for (let b = ay; b <= ay + 1; b++)
              for (let a = ax; a <= ax + 1; a++) {
                const o = (((iz + c + cells) % cells) * cells * cells + ((iy + b + cells) % cells) * cells + ((ix + a + cells) % cells)) * 3
                const dx = ix + a + pts[o] - fx,
                  dy = iy + b + pts[o + 1] - fy,
                  dz = iz + c + pts[o + 2] - fz
                const d = dx * dx + dy * dy + dz * dz
                if (d < best) best = d
              }
          out[(z * N3 + y) * N3 + x] += w * Math.max(0, 1 - Math.sqrt(best))
        }
  }
  const L = 6,
    grid = new Float32Array(L ** 3).map(() => rnd())
  const sm = (t: number) => t * t * (3 - 2 * t)
  const at = (x: number, y: number, z: number) => grid[((z % L) * L + (y % L)) * L + (x % L)]
  for (let z = 0; z < N3; z++)
    for (let y = 0; y < N3; y++)
      for (let x = 0; x < N3; x++) {
        const fx = (x / N3) * L,
          fy = (y / N3) * L,
          fz = (z / N3) * L
        const ix = Math.floor(fx),
          iy = Math.floor(fy),
          iz = Math.floor(fz)
        const u = sm(fx - ix),
          v = sm(fy - iy),
          w = sm(fz - iz)
        let n = 0
        for (let k = 0; k < 8; k++) n += at(ix + (k & 1), iy + ((k >> 1) & 1), iz + (k >> 2)) * (k & 1 ? u : 1 - u) * ((k >> 1) & 1 ? v : 1 - v) * (k >> 2 ? w : 1 - w)
        const i = (z * N3 + y) * N3 + x
        data[i * 2] = Math.max(0, Math.min(255, out[i] * 300))
        data[i * 2 + 1] = n * 255
      }
  noise = new THREE.Data3DTexture(data, N3, N3, N3)
  noise.format = THREE.RGFormat
  noise.type = THREE.UnsignedByteType
  noise.wrapS = noise.wrapT = noise.wrapR = THREE.RepeatWrapping
  noise.minFilter = noise.magFilter = THREE.LinearFilter
  noise.unpackAlignment = 1
  noise.needsUpdate = true
  return noise
}

const BAKE = /* glsl */ `
precision highp sampler3D;
varying vec2 vUv;
uniform sampler3D tNoise; uniform float uTime, uCover; uniform vec3 uSun; uniform int uSteps, uShade;
const float LO = 1300.0, HI = 2900.0;
float density(vec3 p, bool fine){
  float h = (p.y - LO) / (HI - LO);
  if (h < 0.0 || h > 1.0) return 0.0;
  vec3 q = p + vec3(uTime * 14.0, 0.0, uTime * 5.5);
  float big = texture(tNoise, q * vec3(1.0, 0.6, 1.0) / 21000.0).g * 0.55 + texture(tNoise, q * vec3(1.0, 0.8, 1.0) / 9000.0 + 0.37).g * 0.45;
  float bil = texture(tNoise, q / 5200.0).r;
  // flat underneath, heaped on top; towering only where the cover is thick
  float prof = smoothstep(0.0, 0.1, h) * (1.0 - smoothstep(0.25 + 0.6 * uCover, 0.62 + 0.38 * uCover, h));
  float d = (big * 0.72 + bil * 0.42) * prof - (0.80 - uCover * 0.62);
  if (d <= 0.0) return 0.0;
  if (fine) {
    vec3 w = q + vec3(0.0, -uTime * 9.0, 0.0);
    float e = texture(tNoise, w / 1350.0).r * 0.62 + texture(tNoise, w / 430.0).r * 0.38;
    d -= (1.0 - e) * 0.10 * (1.0 - smoothstep(0.1, 0.34, d));
  }
  return clamp(d * 3.4, 0.0, 1.0);
}
float hash(vec2 p){ vec3 a = fract(vec3(p.xyx) * 0.1031); a += dot(a, a.yzx + 33.33); return fract((a.x + a.y) * a.z); }
void main(){
  vec2 q = vUv * 2.0 - 1.0; float r = length(q);
  if (r > 1.0) { gl_FragColor = vec4(0.0); return; }
  // the rim is spread out: most of what one sees of the sky is low
  float el = (1.0 - r) * (1.0 - r) * 0.4 + (1.0 - r) * 0.6; el *= 1.5707963;
  vec3 d = vec3(q / max(r, 1e-4) * cos(el), sin(el)).xzy;
  // the layer follows the curve of the earth, or it would never come down to the horizon
  float R = 620000.0, b = R * d.y;
  float t0 = -b + sqrt(b * b + 2.0 * R * LO + LO * LO), t1 = -b + sqrt(b * b + 2.0 * R * HI + HI * HI);
  if (t0 > 60000.0) { gl_FragColor = vec4(0.0); return; }
  t1 = min(t1, t0 + 9000.0);
  float st = (t1 - t0) / float(uSteps), t = t0 + st * hash(gl_FragCoord.xy);
  float T = 1.0, sun = 0.0, sky = 0.0;
  vec3 L = normalize(vec3(uSun.x, max(uSun.y, 0.1), uSun.z));
  for (int i = 0; i < 64; i++) {
    if (i >= uSteps || T < 0.02) break;
    vec3 p = d * t; p.y += (p.x * p.x + p.z * p.z) / (2.0 * R);
    float k = density(p, true);
    if (k > 0.003) {
      float od = 0.0, s = 70.0;
      vec3 w = p;
      for (int j = 0; j < 6; j++) { if (j >= uShade) break; w += L * s; od += density(w, j < 2) * s; s *= 1.7; }
      // light that has been scattered more than once comes out of thick cloud too: three fading octaves
      float S = 0.0, a = 1.0, e = 1.0;
      for (int o = 0; o < 3; o++) { S += a * exp(-od * 0.0042 * e); a *= 0.46; e *= 0.3; }
      float powder = 1.0 - 0.6 * exp(-k * 7.0);
      float h = clamp((p.y - LO) / (HI - LO), 0.0, 1.0);
      float dT = exp(-k * st * 0.0055);
      sun += T * (1.0 - dT) * S / 1.67 * powder;
      sky += T * (1.0 - dT) * (0.45 + 0.55 * h);
      T *= dT;
    }
    t += st;
  }
  float A = 1.0 - T, far = 1.0 - smoothstep(26000.0, 58000.0, t0);
  gl_FragColor = vec4(A > 0.001 ? sun / A : 0.0, A > 0.001 ? sky / A : 0.0, 0.0, A * far);
}`

const SHOW = /* glsl */ `
varying vec3 vDir;
uniform sampler2D tA, tB; uniform float uMix; uniform vec3 uSun, uLight, uDark;
void main(){
  vec3 d = normalize(vDir);
  if (d.y < 0.002) discard;
  float el = asin(clamp(d.y, 0.0, 1.0)) / 1.5707963;
  // inverse of 0.4 x² + 0.6 x
  float x = (-0.6 + sqrt(0.36 + 1.6 * el)) / 0.8;
  vec2 uv = normalize(d.xz + 1e-6) * (1.0 - x) * 0.5 + 0.5;
  vec4 c = mix(texture2D(tA, uv), texture2D(tB, uv), uMix);
  if (c.a < 0.003) discard;
  float m = dot(d, uSun);
  // thin edges in front of the sun light up
  float hg = 0.5 * pow(max(m, 0.0), 6.0) + 1.6 * pow(max(m, 0.0), 48.0);
  vec3 col = uDark * (0.55 + 0.75 * c.g) + uLight * c.r * (0.86 + hg * (1.0 - 0.7 * c.a));
  gl_FragColor = vec4(col, c.a * 0.97 * smoothstep(0.0, 0.05, d.y));
}`

export class CloudDome {
  mesh: THREE.Mesh
  u: Record<string, THREE.IUniform>
  private rt: THREE.WebGLRenderTarget[]
  private bake: THREE.ShaderMaterial
  private quad: FullScreenQuad
  private strip = -1
  /** which picture is being drawn; the other two are on show */
  private work = 2
  private last = { cover: -1, x: 9, z: 9 }

  constructor(
    private size: number,
    private strips: number,
    steps: number,
    shade: number,
  ) {
    this.rt = [0, 1, 2].map(() => new THREE.WebGLRenderTarget(size, size, { depthBuffer: false, generateMipmaps: false }))
    this.bake = new THREE.ShaderMaterial({
      uniforms: { tNoise: { value: noiseTexture() }, uTime: { value: 0 }, uCover: { value: 0.4 }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uSteps: { value: steps }, uShade: { value: shade } },
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
      fragmentShader: BAKE,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    })
    this.quad = new FullScreenQuad(this.bake)
    this.u = {
      tA: { value: this.rt[0].texture },
      tB: { value: this.rt[1].texture },
      uMix: { value: 0 },
      uSun: { value: new THREE.Vector3(0, 1, 0) },
      uLight: { value: new THREE.Color('#ffffff') },
      uDark: { value: new THREE.Color('#8793a5') },
    }
    this.mesh = new THREE.Mesh(
      new THREE.SphereGeometry(30000, 48, 24),
      new THREE.ShaderMaterial({
        uniforms: this.u,
        side: THREE.BackSide,
        transparent: true,
        depthWrite: false,
        fog: false,
        vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: SHOW,
      }),
    )
    this.mesh.renderOrder = -1
  }

  private draw(r: THREE.WebGLRenderer, k: number, from: number, to: number) {
    const t = this.rt[k],
      old = r.getRenderTarget(),
      auto = r.autoClear
    t.scissorTest = true
    t.scissor.set(0, from, this.size, to - from)
    r.autoClear = false
    r.setRenderTarget(t)
    this.quad.render(r)
    r.setRenderTarget(old)
    r.autoClear = auto
  }

  /** `cover` 0 (a few heaps) .. 1 (closed) */
  update(r: THREE.WebGLRenderer, time: number, cover: number, sun: THREE.Vector3) {
    const b = this.bake.uniforms
    ;(this.u.uSun.value as THREE.Vector3).copy(sun)
    const jump = Math.abs(cover - this.last.cover) > 0.25 || Math.hypot(sun.x - this.last.x, sun.z - this.last.z) > 0.35
    if (jump) {
      // another hour or another weather: all at once
      b.uTime.value = time
      b.uCover.value = cover
      b.uSun.value.copy(sun)
      this.draw(r, 0, 0, this.size)
      this.draw(r, 1, 0, this.size)
      this.u.tA.value = this.rt[0].texture
      this.u.tB.value = this.rt[1].texture
      this.u.uMix.value = 1
      this.work = 2
      this.strip = -1
      this.last = { cover, x: sun.x, z: sun.z }
      return
    }
    if (this.strip < 0) {
      // the whole picture shows one moment
      b.uTime.value = time
      b.uCover.value = cover
      b.uSun.value.copy(sun)
      this.last = { cover, x: sun.x, z: sun.z }
      this.strip = 0
    }
    const h = this.size / this.strips
    this.draw(r, this.work, Math.floor(this.strip * h), Math.floor((this.strip + 1) * h))
    this.strip++
    this.u.uMix.value = Math.min(1, this.strip / this.strips)
    if (this.strip >= this.strips) {
      const b0 = (this.work + 2) % 3 // shown last
      this.u.tA.value = this.rt[b0].texture
      this.u.tB.value = this.rt[this.work].texture
      this.u.uMix.value = 0
      this.work = (this.work + 1) % 3
      this.strip = -1
    }
  }
}
