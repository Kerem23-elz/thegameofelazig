import * as THREE from 'three'

const plain = THREE.Object3D.prototype.updateMatrixWorld

function visit(o: THREE.Object3D, force: boolean) {
  if (!o.visible) return
  if (o.updateMatrixWorld !== plain) return o.updateMatrixWorld(force) // cameras and the like have their own way
  if (o.matrixAutoUpdate) o.updateMatrix()
  if (o.matrixWorldNeedsUpdate || force) {
    if (o.matrixWorldAutoUpdate) {
      if (o.parent) o.matrixWorld.multiplyMatrices(o.parent.matrixWorld, o.matrix)
      else o.matrixWorld.copy(o.matrix)
    }
    o.matrixWorldNeedsUpdate = false
    force = true
  }
  const c = o.children
  for (let i = 0; i < c.length; i++) visit(c[i], force)
}

/**
 * The city holds some 30 000 objects and only a seventh of them is switched on at a time, yet three.js places every one of them
 * again in each frame (about 14 ms). Hidden branches are skipped here; they are placed in the frame in which they appear.
 */
export function skipHiddenMatrices(scene: THREE.Scene): THREE.Scene {
  scene.updateMatrixWorld = function (force?: boolean) {
    if (this.matrixAutoUpdate) this.updateMatrix()
    if (this.matrixWorldNeedsUpdate || force) {
      this.matrixWorld.copy(this.matrix)
      this.matrixWorldNeedsUpdate = false
      force = true
    }
    for (const c of this.children) visit(c, !!force)
  }
  return scene
}
