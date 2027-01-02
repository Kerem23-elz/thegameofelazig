import * as THREE from 'three'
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
    /** keep particles solid close to the lens (water drops); smoke fades out there */
    near = false,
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
      defines: { PUFF: additive || near ? '0.0' : '0.28' },
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      uniforms: { uScale: { value: 800 }, uNight: shared.uNight },
      vertexShader: `
        attribute vec4 aColor; attribute float aSize; uniform float uScale; varying vec4 vC; varying float vId;
        void main(){ vC = aColor; vId = float(gl_VertexID); vec4 mv = modelViewMatrix * vec4(position,1.0); vC.a *= smoothstep(${near ? '0.3, 1.2' : '2.5, 9.0'}, -mv.z); gl_PointSize = min(aSize * uScale / max(0.1, -mv.z), 260.0); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `
        varying vec4 vC; varying float vId; uniform float uNight;
        void main(){ vec2 q = gl_PointCoord - 0.5; float an = atan(q.y, q.x); float d = length(q) * 2.0 * (1.0 + PUFF * (sin(an * 3.0 + vId) * 0.55 + sin(an * 5.0 - vId * 2.3) * 0.3)); float a = smoothstep(1.0, 0.15, d) * vC.a; if (a < 0.004) discard; gl_FragColor = vec4(vC.rgb, a); }`,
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

  /** how strongly the eddies of the air pull at a light particle */
  swirl = 0

  update(dt: number, scale: number) {
    const T = shared.uTime.value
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
      if (this.swirl && this.grav[i] < 1) {
        // curl of a smooth potential: smoke rolls up into itself and never gathers in one place
        const x = this.pos[i * 3] * 1.25,
          y = this.pos[i * 3 + 1] * 1.25 - T * 0.9,
          z = this.pos[i * 3 + 2] * 1.25
        const f = this.swirl * (1.15 - k) * dt
        this.vel[i * 3] += (Math.cos(y * 1.1 + x * 0.4) * 1.1 - Math.cos(z * 0.9 + 2) * 0.9 + 0.7 * Math.cos(y * 2.7 - z)) * f
        this.vel[i * 3 + 1] += (Math.cos(z * 1.3) * 1.3 - Math.cos(x * 1.2 + y * 0.3) * 1.2) * f * 0.6
        this.vel[i * 3 + 2] += (Math.cos(x * 0.8 + 1) * 0.8 - Math.cos(y * 1.4 + z * 0.5) * 1.4 + 0.7 * Math.cos(x * 2.5 + y)) * f
      }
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
