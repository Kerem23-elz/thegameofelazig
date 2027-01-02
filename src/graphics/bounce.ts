import * as THREE from 'three'
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js'

const VERT = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`
const DEPTH = /* glsl */ `
  varying vec2 vUv; uniform sampler2D tDepth; uniform mat4 uProjInv; uniform float uReversed;
  float raw(vec2 uv){ return textureLod(tDepth, uv, 0.0).r; }
  bool sky(float d){ return uReversed > 0.5 ? d <= 1e-7 : d >= 0.99999; }
  vec3 vp(vec2 uv){ float d = raw(uv); vec4 p = uProjInv * vec4(uv * 2.0 - 1.0, uReversed > 0.5 ? d : d * 2.0 - 1.0, 1.0); return p.xyz / p.w; }
`

/**
 * Light that has already met a surface goes on and colours its neighbours: a sunlit brick wall warms the pavement, a red neon sign paints
 * the wet asphalt red. Worked out from the picture itself: every point looks at a handful of others round it, and whatever faces it and is
 * close throws its light over. Drawn small, smoothed along surfaces, and steadied over time by the temporal pass.
 */
export class Bounce {
  private small: THREE.WebGLRenderTarget
  private a: THREE.WebGLRenderTarget
  private b: THREE.WebGLRenderTarget
  private shrink: THREE.ShaderMaterial
  private gather: THREE.ShaderMaterial
  private blur: THREE.ShaderMaterial
  private quad = new FullScreenQuad()
  private frame = 0
  constructor(
    w: number,
    h: number,
    private k: number,
  ) {
    const mk = () => new THREE.WebGLRenderTarget(Math.max(2, Math.floor(w * k)), Math.max(2, Math.floor(h * k)), { type: THREE.HalfFloatType, depthBuffer: false })
    this.small = mk()
    this.a = mk()
    this.b = mk()
    const common = () => ({ tDiffuse: { value: null as THREE.Texture | null }, tDepth: { value: null as THREE.Texture | null }, uProjInv: { value: new THREE.Matrix4() }, uReversed: { value: 0 } })
    const off = { depthTest: false, depthWrite: false, toneMapped: false }
    this.shrink = new THREE.ShaderMaterial({
      uniforms: { ...common(), uE: { value: new THREE.Vector2() } },
      vertexShader: VERT,
      fragmentShader: /* glsl */ `
        uniform sampler2D tDiffuse; uniform vec2 uE; ${DEPTH}
        vec3 s(vec2 o){ vec3 c = texture2D(tDiffuse, vUv + o * uE).rgb; return (c.r >= 0.0 && c.g >= 0.0 && c.b >= 0.0) ? min(c, vec3(7.0)) : vec3(0.0); }
        void main(){
          // the sky already shines on everything through the environment map
          if (sky(raw(vUv))) { gl_FragColor = vec4(0.0); return; }
          gl_FragColor = vec4((s(vec2(-0.25)) + s(vec2(0.25)) + s(vec2(-0.25, 0.25)) + s(vec2(0.25, -0.25))) * 0.25, 1.0);
        }`,
      ...off,
    })
    this.gather = new THREE.ShaderMaterial({
      uniforms: { ...common(), uE: { value: new THREE.Vector2() }, uProj: { value: new THREE.Vector2(1, 1) }, uFrame: { value: 0 }, uN: { value: 12 } },
      vertexShader: VERT,
      fragmentShader: /* glsl */ `
        uniform sampler2D tDiffuse; uniform vec2 uE, uProj; uniform float uFrame; uniform int uN; ${DEPTH}
        float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
        void main(){
          float d0 = raw(vUv);
          vec3 P = vp(vUv);
          if (sky(d0) || -P.z > 160.0) { gl_FragColor = vec4(0.0); return; }
          vec3 r = vp(vUv + vec2(uE.x, 0.0)) - P, l = P - vp(vUv - vec2(uE.x, 0.0)), u = vp(vUv + vec2(0.0, uE.y)) - P, d = P - vp(vUv - vec2(0.0, uE.y));
          vec3 N = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(u.z) < abs(d.z) ? u : d));
          if (dot(N, P) > 0.0) N = -N;
          // about four metres round the point, never more than a third of the picture
          vec2 R = min(uProj * 2.0 / -P.z, vec2(0.34));
          float j = ign(gl_FragCoord.xy + 5.588238 * uFrame), an = j * 6.2831853;
          vec3 sum = vec3(0.0);
          for (int i = 0; i < 20; i++) {
            if (i >= uN) break;
            float f = (float(i) + fract(j * 7.31)) / float(uN), a = an + float(i) * 2.399963;
            vec2 uv = vUv + vec2(cos(a), sin(a)) * R * (0.04 + 0.96 * f);
            if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) continue;
            vec4 c = textureLod(tDiffuse, uv, 0.0);
            if (c.a < 0.5) continue;
            vec3 D = vp(uv) - P; float q = dot(D, D); D *= inversesqrt(q + 1e-4);
            // outer samples stand for more of the picture
            sum += c.rgb * clamp(dot(N, D) - 0.06, 0.0, 1.0) * (0.3 + 1.7 * f) / (1.0 + q * 0.35);
          }
          gl_FragColor = vec4(sum / float(uN) * (1.0 - smoothstep(90.0, 160.0, -P.z)), 1.0);
        }`,
      ...off,
    })
    this.blur = new THREE.ShaderMaterial({
      uniforms: { ...common(), uE: { value: new THREE.Vector2() } },
      vertexShader: VERT,
      fragmentShader: /* glsl */ `
        uniform sampler2D tDiffuse; uniform vec2 uE; ${DEPTH}
        void main(){
          float z = vp(vUv).z; vec3 s = vec3(0.0); float w = 0.0;
          for (int i = -4; i <= 4; i++) {
            vec2 uv = vUv + uE * float(i) * 1.5;
            float k = exp(-float(i * i) * 0.11) * exp(-abs(vp(uv).z - z) / (0.04 * abs(z) + 0.08));
            s += texture2D(tDiffuse, uv).rgb * k; w += k;
          }
          gl_FragColor = vec4(s / max(w, 1e-4), 1.0);
        }`,
      ...off,
    })
  }
  setSize(w: number, h: number) {
    for (const t of [this.small, this.a, this.b]) t.setSize(Math.max(2, Math.floor(w * this.k)), Math.max(2, Math.floor(h * this.k)))
  }
  render(r: THREE.WebGLRenderer, pic: THREE.Texture, depth: THREE.Texture, cam: THREE.PerspectiveCamera, rev: number, n: number): THREE.Texture {
    const { width: w, height: h } = this.a
    for (const m of [this.shrink, this.gather, this.blur]) {
      m.uniforms.tDepth.value = depth
      m.uniforms.uProjInv.value.copy(cam.projectionMatrixInverse)
      m.uniforms.uReversed.value = rev
      m.uniforms.uE.value.set(1 / w, 1 / h)
    }
    const draw = (m: THREE.ShaderMaterial, src: THREE.Texture, to: THREE.WebGLRenderTarget) => {
      m.uniforms.tDiffuse.value = src
      this.quad.material = m
      r.setRenderTarget(to)
      this.quad.render(r)
    }
    const g = this.gather.uniforms
    g.uProj.value.set(cam.projectionMatrix.elements[0], cam.projectionMatrix.elements[5])
    g.uFrame.value = this.frame = (this.frame + 1) % 64
    g.uN.value = n
    draw(this.shrink, pic, this.small)
    draw(this.gather, this.small.texture, this.a)
    this.blur.uniforms.uE.value.set(1 / w, 0)
    draw(this.blur, this.a.texture, this.b)
    this.blur.uniforms.uE.value.set(0, 1 / h)
    draw(this.blur, this.b.texture, this.a)
    return this.a.texture
  }
  dispose() {
    for (const t of [this.small, this.a, this.b, this.shrink, this.gather, this.blur, this.quad]) t.dispose()
  }
}
