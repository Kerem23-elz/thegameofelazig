import * as THREE from 'three'
import { shared } from './shared'

/**
 * Fallen leaves and scraps of paper that the wind rolls along the street. Each one is moved by the graphics card alone: it drifts through a
 * box that travels with the camera, turns in the eddies of a curl field, comes down, lies still for a while and is lifted again; a car that
 * passes drags them along behind it.
 */
const BOX = 30
export class Leaves {
  readonly mesh: THREE.InstancedMesh
  private u: Record<string, THREE.IUniform>
  private wind = new THREE.Vector2()
  constructor(n: number, ground: { uOvG: THREE.IUniform; uOvGT: THREE.IUniform; uOvLake: THREE.IUniform }) {
    const g = new THREE.BufferGeometry()
    // a leaf folded along its rib
    g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0.1, -1.25, 0.3, 0.1, -0.62, 0.46, 0.17, -0.1, 0.27, 0.1, 0.5, 0, 0.12, 1, -0.27, 0.1, 0.5, -0.46, 0.17, -0.1, -0.3, 0.1, -0.62, 0, 0, -0.1], 3))
    g.setIndex([8, 0, 1, 8, 1, 2, 8, 2, 3, 8, 3, 4, 8, 4, 5, 8, 5, 6, 8, 6, 7, 8, 7, 0])
    const seed = new Float32Array(n * 4)
    for (let i = 0; i < seed.length; i++) seed[i] = Math.random()
    g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 4))
    this.u = {
      uOvG: ground.uOvG,
      uOvGT: ground.uOvGT,
      uOvLake: ground.uOvLake,
      uTime: shared.uTime,
      uSunDir: shared.uSunDir,
      uSunCol: shared.uSunCol,
      uNight: shared.uNight,
      uDrift: { value: new THREE.Vector2() },
      uWind: { value: 1 },
      uAmb: { value: 0.3 },
      uCar: { value: new THREE.Vector4(1e6, 0, 0, 0) },
      uCarDir: { value: new THREE.Vector2(0, 1) },
    }
    const m = new THREE.ShaderMaterial({
      uniforms: this.u,
      side: THREE.DoubleSide,
      vertexShader: /* glsl */ `
        attribute vec4 aSeed; uniform float uTime, uWind; uniform vec2 uDrift, uCarDir, uOvLake; uniform vec4 uCar, uOvG; uniform sampler2D uOvGT;
        varying vec3 vN, vC; varying float vFar;
        // curl of a smooth potential: air that swirls but never piles up
        vec3 curl(vec3 p){
          return vec3(cos(p.y * 1.1 + p.x * 0.4) * 1.1 - cos(p.z * 0.9 + 2.0) * 0.9, cos(p.z * 1.3) * 1.3 - cos(p.x * 1.2 + p.y * 0.3) * 1.2, cos(p.x * 0.8 + 1.0) * 0.8 - cos(p.y * 1.4 + p.z * 0.5) * 1.4);
        }
        mat3 turn(vec3 a, float t){ float c = cos(t), s = sin(t), o = 1.0 - c; return mat3(c + a.x * a.x * o, a.x * a.y * o + a.z * s, a.x * a.z * o - a.y * s, a.x * a.y * o - a.z * s, c + a.y * a.y * o, a.y * a.z * o + a.x * s, a.x * a.z * o + a.y * s, a.y * a.z * o - a.x * s, c + a.z * a.z * o); }
        void main(){
          float rate = 0.05 + 0.06 * aSeed.w, ph = fract(uTime * rate * (0.5 + 0.5 * uWind) + aSeed.z), id = floor(uTime * rate * (0.5 + 0.5 * uWind) + aSeed.z);
          // part of its life in the air, the rest rolling and lying
          float air = smoothstep(0.0, 0.12, ph) * (1.0 - smoothstep(0.3, 0.62, ph)) * step(0.45, fract(aSeed.x * 17.3 + id * 0.37)) * uWind;
          vec2 b = aSeed.xy * ${BOX.toFixed(1)} * 2.0 + uDrift * (0.45 + 0.55 * aSeed.w);
          vec2 xz = mod(b - cameraPosition.xz, ${(BOX * 2).toFixed(1)}) - ${BOX.toFixed(1)} + cameraPosition.xz;
          vec3 w = vec3(xz.x, 0.0, xz.y);
          vec3 c = curl(vec3(xz * 0.35, uTime * 0.6).xzy + aSeed.w * 9.0);
          w.xz += c.xz * (0.25 + 1.1 * air);
          // the wake of the car: behind it, as wide as the car, for some ten metres
          vec2 q = w.xz - uCar.xy; float al = -dot(q, uCarDir), ac = dot(q, vec2(uCarDir.y, -uCarDir.x));
          float wake = smoothstep(-1.5, 0.5, al) * (1.0 - smoothstep(4.0, 15.0, al)) * exp(-ac * ac * 0.35) * smoothstep(4.0, 18.0, uCar.z);
          air = max(air, 0.0) + wake * (0.35 + 0.65 * aSeed.w);
          w.xz += uCarDir * wake * 1.6 + vec2(uCarDir.y, -uCarDir.x) * sin(uTime * 7.0 + aSeed.x * 20.0) * wake * 0.7;
          float gr = uOvG.w + texture2D(uOvGT, (w.xz - uOvG.xy) / uOvG.z + 0.5).r;
          w.y = gr + 0.045 + air * (0.5 + 2.6 * aSeed.y + 0.5 * c.y);
          float sz = 0.026 + 0.03 * aSeed.z; if (uOvLake.y > 0.5 && gr < uOvLake.x + 0.1) sz = 0.0;
          float spin = aSeed.x * 40.0 + (air > 0.02 ? uTime * (2.0 + 5.0 * aSeed.w) : id);
          vec3 ax = normalize(vec3(aSeed.x - 0.5, 0.25 + (1.0 - min(air * 3.0, 1.0)) * 3.0, aSeed.y - 0.5));
          mat3 R = turn(ax, spin);
          vFar = distance(w, cameraPosition);
          vN = R * normalize(vec3(-position.x * 0.6, 1.0, 0.0));
          float k = aSeed.w;
          vC = k < 0.45 ? vec3(0.17, 0.095, 0.04) : k < 0.68 ? vec3(0.30, 0.20, 0.06) : k < 0.82 ? vec3(0.19, 0.06, 0.03) : k < 0.97 ? vec3(0.11, 0.14, 0.04) : vec3(0.5); vC *= 0.7 + 0.6 * fract(aSeed.y * 31.0);
          sz *= 1.0 - smoothstep(${(BOX * 0.75).toFixed(1)}, ${BOX.toFixed(1)}, vFar);
          gl_Position = projectionMatrix * viewMatrix * vec4(w + R * (position * sz), 1.0);
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vN, vC; varying float vFar; uniform vec3 uSunDir, uSunCol; uniform float uAmb;
        void main(){ float d = dot(normalize(vN), uSunDir); gl_FragColor = vec4(vC * (uSunCol * (max(d, 0.0) + 0.45 * max(-d, 0.0)) * 0.3183 + uAmb), 1.0); }`,
    })
    this.mesh = new THREE.InstancedMesh(g, m, n)
    this.mesh.frustumCulled = false
  }
  update(dt: number, on: boolean, rain: number, amb: number, car: { x: number; z: number; psi: number; speed: number } | null) {
    this.mesh.visible = on
    if (!on) return
    const t = shared.uTime.value
    // gusts come and go and turn a little
    const g = 0.35 + 0.65 * Math.max(0, Math.sin(t * 0.13) * 0.6 + Math.sin(t * 0.31 + 2) * 0.4),
      a = 0.6 + 0.5 * Math.sin(t * 0.021)
    this.wind.set(Math.sin(a), Math.cos(a)).multiplyScalar(dt * (0.25 + 1.5 * g) * (1 - 0.8 * rain))
    const d = this.u.uDrift.value as THREE.Vector2
    d.add(this.wind)
    d.x %= BOX * 2000
    d.y %= BOX * 2000
    this.u.uWind.value = g * (1 - 0.9 * rain)
    this.u.uAmb.value = amb
    if (car) {
      this.u.uCar.value.set(car.x, car.z, car.speed, 0)
      this.u.uCarDir.value.set(Math.sin(car.psi), Math.cos(car.psi))
    } else this.u.uCar.value.set(1e6, 0, 0, 0)
  }
}
