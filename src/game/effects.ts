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
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      uniforms: { uScale: { value: 800 }, uNight: shared.uNight },
      vertexShader: `
        attribute vec4 aColor; attribute float aSize; uniform float uScale; varying vec4 vC;
        void main(){ vC = aColor; vec4 mv = modelViewMatrix * vec4(position,1.0); vC.a *= smoothstep(${near ? '0.3, 1.2' : '2.5, 9.0'}, -mv.z); gl_PointSize = min(aSize * uScale / max(0.1, -mv.z), 260.0); gl_Position = projectionMatrix * mv; }`,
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
