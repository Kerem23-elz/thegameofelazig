import * as THREE from 'three'

/**
 * For meshes whose copies change while playing. The colours exist from the start: a mesh that gets its first colour in the
 * middle of the game needs another shader program, and the picture freezes until that is translated.
 */
export function tinted(im: THREE.InstancedMesh) {
  im.setColorAt(0, new THREE.Color(1, 1, 1))
}

/** shows the first n copies and sends only those to the graphics card; an empty mesh is not drawn at all */
export function showCopies(im: THREE.InstancedMesh, n: number) {
  im.count = n
  im.visible = n > 0
  if (!n) return
  for (const a of [im.instanceMatrix, im.instanceColor]) {
    if (!a) continue
    a.clearUpdateRanges()
    a.addUpdateRange(0, n * a.itemSize)
    a.needsUpdate = true
  }
}
