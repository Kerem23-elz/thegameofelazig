import * as THREE from 'three'

interface Car {
  group: THREE.Object3D
  spec: { length: number; width: number }
}
const MAX = 64

/** soft dark patch under every car nearby, so it sits on the road at any hour and at every quality level */
export class ContactShadows {
  readonly mesh: THREE.InstancedMesh
  private m = new THREE.Matrix4()
  private s = new THREE.Vector3()
  private p = new THREE.Vector3()
  constructor() {
    const c = document.createElement('canvas')
    c.width = c.height = 128
    const x = c.getContext('2d')!
    const d = x.createImageData(128, 128)
    for (let j = 0; j < 128; j++)
      for (let i = 0; i < 128; i++) {
        // rounded box with a wide feathered rim
        const ax = Math.max(0, Math.abs(i / 63.5 - 1) - 0.42) / 0.58,
          ay = Math.max(0, Math.abs(j / 63.5 - 1) - 0.62) / 0.38
        const k = Math.max(0, 1 - Math.hypot(ax, ay))
        d.data[(j * 128 + i) * 4 + 3] = 255 * k * k * (3 - 2 * k)
      }
    x.putImageData(d, 0, 0)
    const map = new THREE.CanvasTexture(c)
    const mat = new THREE.MeshBasicMaterial({ map, color: '#000000', transparent: true, opacity: 0.62, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5 })
    this.mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), mat, MAX)
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 1
    this.mesh.count = 0
  }
  update(cars: Car[], cam: THREE.Vector3, on: boolean) {
    let n = 0
    if (on)
      for (const v of cars) {
        if (n >= MAX) break
        const g = v.group
        if (!g.visible || (g.position.x - cam.x) ** 2 + (g.position.z - cam.z) ** 2 > 110 * 110) continue
        g.updateMatrixWorld()
        this.m.copy(g.matrixWorld)
        this.m.scale(this.s.set(v.spec.width * 1.42, 1, v.spec.length * 1.2))
        this.p.setFromMatrixPosition(this.m)
        this.m.setPosition(this.p.x, this.p.y + 0.035, this.p.z)
        this.mesh.setMatrixAt(n++, this.m)
      }
    this.mesh.count = n
    if (n) this.mesh.instanceMatrix.needsUpdate = true
  }
  dispose() {
    const m = this.mesh.material as THREE.MeshBasicMaterial
    m.map?.dispose()
    m.dispose()
    this.mesh.geometry.dispose()
    this.mesh.dispose()
  }
}
