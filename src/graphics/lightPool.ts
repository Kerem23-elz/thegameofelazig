import * as THREE from 'three'

/**
 * three.js rebuilds every shader in sight when the number of lights changes, which froze the picture for seconds (once for 50)
 * whenever a taxi drove up or a door opened. Lamps are therefore only markers; a fixed handful of real lights stands in for
 * the ones that matter most at the moment.
 */
const POINTS = 3
const all = new Set<Lamp | Glow>()

/** a point light in name only */
export class Lamp extends THREE.Object3D {
  color: THREE.Color
  constructor(
    color: string,
    public intensity: number,
    public distance: number,
    public decay: number,
  ) {
    super()
    this.color = new THREE.Color(color)
    all.add(this)
  }
}
/** the light of a room from all sides */
export class Glow extends THREE.Object3D {
  color: THREE.Color
  ground: THREE.Color
  constructor(
    color: string,
    ground: string,
    public intensity: number,
  ) {
    super()
    this.color = new THREE.Color(color)
    this.ground = new THREE.Color(ground)
    all.add(this)
  }
}

const at = new THREE.Vector3()
export class LightPool {
  private points = Array.from({ length: POINTS }, () => new THREE.PointLight('#ffffff', 0, 10, 1.6))
  private hemi = new THREE.HemisphereLight('#ffffff', '#888888', 0)
  constructor(private scene: THREE.Scene) {
    scene.add(...this.points, this.hemi)
  }
  update(eye: THREE.Vector3) {
    const near: { l: Lamp; d: number }[] = []
    let glow: Glow | null = null
    for (const l of all) {
      if (l.intensity <= 0) continue
      let o: THREE.Object3D | null = l
      while (o && o.visible && o !== this.scene) o = o.parent
      if (o !== this.scene) continue
      if (l instanceof Glow) glow = l
      else near.push({ l, d: at.setFromMatrixPosition(l.matrixWorld).distanceToSquared(eye) / l.intensity })
    }
    near.sort((a, b) => a.d - b.d)
    this.points.forEach((p, i) => {
      const l = near[i]?.l
      p.intensity = l ? l.intensity : 0
      if (!l) return
      p.color.copy(l.color)
      p.distance = l.distance
      p.decay = l.decay
      l.updateWorldMatrix(true, false)
      p.position.setFromMatrixPosition(l.matrixWorld)
    })
    this.hemi.intensity = glow ? glow.intensity : 0
    if (glow) {
      this.hemi.color.copy(glow.color)
      this.hemi.groundColor.copy(glow.ground)
    }
  }
}
