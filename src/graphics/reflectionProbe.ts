import * as THREE from 'three'

/**
 * A reflection probe that travels with the player: the street round the car as a small cube picture, so paint, chrome and glass
 * mirror the houses that really stand there. One side is drawn at a time and never two in one picture; when all six are done the
 * new cube fades in over the old one. Where the cube is empty the sky of the environment map shows.
 */
const SIZE = 128
const FAR = 170
/** metres from the middle of the cube that are left out: the player's own car */
const NEAR = 2.9

const make = () => {
  const rt = new THREE.WebGLCubeRenderTarget(SIZE, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter })
  ;(rt.texture as THREE.Texture & { mipmapsAutoUpdate: boolean }).mipmapsAutoUpdate = false
  return rt
}
/** read by carMaterials.ts; k = how much of the probe is to be seen, m = the way from cube A to cube B */
export const PROBE = { a: { value: null as THREE.Texture | null }, b: { value: null as THREE.Texture | null }, k: { value: new THREE.Vector2() } }

export class ReflectionProbe {
  private rts = [make(), make()]
  private cube = new THREE.CubeCamera(NEAR, FAR, this.rts[0])
  private front = 0
  private side = -1
  private beat = 0
  private filled = 0
  private at = new THREE.Vector3(1e9, 0, 0)
  private when = -1
  private keep = new Set(['st:terrain', 'st:roads', 'st:buildings', 'st:landmarks', 'st:plazas', 'st:props'])
  private lit = new WeakMap<THREE.Object3D, boolean>()
  private clear = new THREE.Color()
  constructor(
    private renderer: THREE.WebGLRenderer,
    private scene: THREE.Scene,
    private world: THREE.Object3D,
  ) {
    PROBE.a.value = this.rts[0].texture
    PROBE.b.value = this.rts[1].texture
    PROBE.k.value.set(0, 0)
    this.cube.coordinateSystem = renderer.coordinateSystem
    this.cube.updateCoordinateSystem()
  }
  private hasLight(o: THREE.Object3D) {
    let r = this.lit.get(o)
    if (r === undefined) {
      r = false
      o.traverse((q) => void ((q as THREE.Light).isLight && (r = true)))
      this.lit.set(o, r)
    }
    return r
  }
  /** call after the picture is drawn, when the shadow maps are up to date */
  update(dt: number, at: THREE.Vector3, hour: number, on: boolean, cull: (c: THREE.PerspectiveCamera) => void, uncull: () => void) {
    const k = PROBE.k.value
    k.x += ((on && this.filled > 0 ? 1 : 0) - k.x) * Math.min(1, dt * 3)
    if (k.x < 0.002) k.x = 0
    if (!on) {
      this.side = -1
      this.at.x = 1e9
      this.filled = 0
      return
    }
    const goal = this.front
    k.y += Math.sign(goal - k.y) * Math.min(Math.abs(goal - k.y), dt * 2.5)
    if (this.side < 0) {
      // nothing new is begun before the last change has faded in
      if (Math.abs(goal - k.y) > 0.01 || (at.distanceToSquared(this.at) < 36 && Math.abs(hour - this.when) < 0.25)) return
      this.at.copy(at)
      this.at.y += 1
      this.when = hour
      this.side = 0
      this.beat = 0
    }
    if (++this.beat % 3) return
    this.draw(this.rts[1 - this.front], this.side++, cull, uncull)
    if (this.side > 5) {
      this.side = -1
      this.front = 1 - this.front
      if (!this.filled++) k.y = this.front
      this.at.y -= 1
    }
  }
  private draw(rt: THREE.WebGLCubeRenderTarget, side: number, cull: (c: THREE.PerspectiveCamera) => void, uncull: () => void) {
    const r = this.renderer
    this.cube.position.copy(this.at)
    this.cube.updateMatrixWorld(true)
    const cam = this.cube.children[side] as THREE.PerspectiveCamera
    // lamps have to stay, or every material would need another program; whatever holds none is left out
    const off: THREE.Object3D[] = []
    const hide = (o: THREE.Object3D) => {
      if (o.visible && !this.hasLight(o)) {
        o.visible = false
        off.push(o)
      }
    }
    for (const o of this.scene.children)
      if (o === this.world) for (const c of o.children) this.keep.has(c.name) || hide(c)
      else if (this.hasLight(o) && !(o as THREE.Light).isLight) o.children.forEach(hide)
      else hide(o)
    cull(cam)
    const rtWas = r.getRenderTarget(),
      alpha = r.getClearAlpha(),
      auto = r.shadowMap.needsUpdate,
      ac = r.autoClear
    r.getClearColor(this.clear)
    r.setClearColor(0x000000, 0)
    r.shadowMap.needsUpdate = false
    r.autoClear = true
    const tex = rt.texture as THREE.Texture & { mipmapsAutoUpdate: boolean }
    tex.mipmapsAutoUpdate = side === 5
    r.setRenderTarget(rt, side)
    r.render(this.scene, cam)
    tex.mipmapsAutoUpdate = false
    r.setRenderTarget(rtWas)
    r.setClearColor(this.clear, alpha)
    r.shadowMap.needsUpdate = auto
    r.autoClear = ac
    uncull()
    for (const o of off) o.visible = true
  }
  dispose() {
    PROBE.k.value.set(0, 0)
    PROBE.a.value = PROBE.b.value = null
    for (const t of this.rts) t.dispose()
  }
}
