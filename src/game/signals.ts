import * as THREE from 'three'
import type { Heightfield } from './data'
import { lampOf, mayWalk, type Arm, type Junction } from './junctions'
import type { NavGraph } from './roadnet'
import { WALK_UP, asphaltLift } from './roads'

/** Traffic lights standing on the pavement beside the stop line, with a head for drivers and one for pedestrians. */
export function buildSignals(graph: NavGraph, hf: Heightfield): { group: THREE.Group; update: () => void } {
  const group = new THREE.Group()
  group.name = 'signals'
  const metal = new THREE.MeshStandardMaterial({ color: '#5d6469', roughness: 0.5, metalness: 0.55 })
  const black = new THREE.MeshStandardMaterial({ color: '#15171a', roughness: 0.6 })
  const M = new THREE.Matrix4(),
    L = new THREE.Matrix4()
  const poles: THREE.Matrix4[] = [],
    bars: THREE.Matrix4[] = [],
    boxes: THREE.Matrix4[] = [],
    small: THREE.Matrix4[] = [],
    feet: THREE.Matrix4[] = [],
    lamps: THREE.Matrix4[] = []
  type Head = { at: number; j: Junction; a: Arm; walk: boolean; last: string }
  const heads: Head[] = []
  const frame = (x: number, y: number, z: number, yaw: number) => M.makeRotationY(yaw).setPosition(x, y, z).clone()
  const local = (f: THREE.Matrix4, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1) => L.makeScale(sx, sy, sz).setPosition(x, y, z).premultiply(f).clone()
  const drivers = (a: Arm, f: THREE.Matrix4, x: number, y: number) => {
    boxes.push(local(f, x, y, 0.12))
    heads.push({ at: lamps.length, j: a.j, a, walk: false, last: '' })
    for (const dy of [0.36, 0, -0.36]) lamps.push(local(f, x, y + dy, 0.255, 1.25, 1.25, 1))
  }
  for (const j of graph.junctions) {
    if (!j.lights) continue
    for (const a of j.arms) {
      const top = asphaltLift(a.c) + WALK_UP
      for (const side of [-1, 1] as const) {
        // -1 = the right-hand kerb of arriving cars
        const arriving = side < 0 && a.in
        if (!(side > 0 ? a.left : a.right) || (!arriving && !a.cross)) continue
        const off = side * (a.hw + 0.42),
          v = arriving ? a.stop - a.walk - 0.55 : 1.95
        const x = a.x - a.dz * off + a.dx * v,
          z = a.z + a.dx * off + a.dz * v
        const y = hf.at(x, z) + top
        const f = frame(x, y, z, Math.atan2(a.dx, a.dz))
        const mast = arriving && a.hw >= 5
        const H = mast ? 5.9 : 3.5
        poles.push(local(f, 0, 0, 0, 1, H, 1))
        feet.push(local(f, 0, 0, 0))
        if (arriving) {
          drivers(a, f, 0, 2.95)
          if (mast) {
            // the arm reaches over the lanes; facing the drivers, the road lies on local -x
            bars.push(local(f, 0, H - 0.12, 0, -Math.min(4.4, a.hw), 1, 1))
            drivers(a, f, -Math.min(4.2, a.hw - 0.2), H - 0.2)
          }
        }
        if (a.cross) {
          // turned towards the people waiting on the opposite kerb
          const wf = frame(x, y, z, Math.atan2(a.dz * side, -a.dx * side))
          small.push(local(wf, 0, 2.05, 0.1))
          heads.push({ at: lamps.length, j, a, walk: true, last: '' })
          for (const dy of [0.13, -0.13]) lamps.push(local(wf, 0, 2.05 + dy, 0.2, 0.8, 0.8, 1))
        }
      }
    }
  }
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, list: THREE.Matrix4[], shadow: boolean) => {
    const im = new THREE.InstancedMesh(geo, mat, Math.max(1, list.length))
    im.count = list.length
    list.forEach((m, i) => im.setMatrixAt(i, m))
    im.castShadow = shadow
    im.frustumCulled = false
    group.add(im)
    return im
  }
  add(new THREE.CylinderGeometry(0.065, 0.085, 1, 8).translate(0, 0.5, 0), metal, poles, true)
  add(new THREE.CylinderGeometry(0.045, 0.06, 1, 6).rotateZ(-Math.PI / 2).translate(0.5, 0, 0), metal, bars, true)
  add(new THREE.CylinderGeometry(0.16, 0.19, 0.3, 8).translate(0, 0.15, 0), black, feet, false)
  add(new THREE.BoxGeometry(0.42, 1.2, 0.24), black, boxes, true)
  add(new THREE.BoxGeometry(0.3, 0.58, 0.18), black, small, false)
  const lampMesh = add(new THREE.CircleGeometry(0.115, 12), new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false }), lamps, false)
  const ON = { R: new THREE.Color('#ff2a1c'), Y: new THREE.Color('#ffb400'), G: new THREE.Color('#16ff6a') }
  const OFF = { R: new THREE.Color('#2a0806'), Y: new THREE.Color('#291c04'), G: new THREE.Color('#04240f') }
  for (let i = 0; i < lamps.length; i++) lampMesh.setColorAt(i, OFF.R)
  return {
    group,
    update() {
      let dirty = false
      for (const h of heads) {
        const s = h.walk ? (mayWalk(h.a, graph.time) ? 'G' : 'R') : lampOf(h.j, h.a.group, graph.time)
        if (s === h.last) continue
        h.last = s
        dirty = true
        const row = h.walk ? (['R', 'G'] as const) : (['R', 'Y', 'G'] as const)
        row.forEach((k, i) => lampMesh.setColorAt(h.at + i, s === k ? ON[k] : OFF[k]))
      }
      if (dirty && lampMesh.instanceColor) lampMesh.instanceColor.needsUpdate = true
    },
  }
}
