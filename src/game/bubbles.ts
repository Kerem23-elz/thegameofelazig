import * as THREE from 'three'
import type { Ped } from './pedestrians'

interface B {
  el: HTMLDivElement
  p: Ped | null
  t: number
}
/** a few words over somebody's head; three at a time are enough */
export class Bubbles {
  private list: B[] = []
  private v = new THREE.Vector3()
  constructor(parent: HTMLElement) {
    for (let i = 0; i < 3; i++) {
      const el = document.createElement('div')
      el.className = 'bubble'
      el.hidden = true
      parent.appendChild(el)
      this.list.push({ el, p: null, t: 0 })
    }
  }
  say(p: Ped, text: string, secs = 2.6) {
    const b = this.list.find((q) => q.p === p) ?? this.list.find((q) => !q.p)
    if (!b) return
    b.p = p
    b.t = secs
    b.el.textContent = text
  }
  update(dt: number, cam: THREE.PerspectiveCamera, w: number, h: number, on: boolean) {
    for (const b of this.list) {
      if (!b.p) continue
      b.t -= dt
      const p = b.p
      if (b.t <= 0 || !p.active || p.down >= 0) {
        b.p = null
        b.el.hidden = true
        continue
      }
      const v = this.v.set(p.x, p.y + (p.sit ? 1.5 : 1.98) * p.scale, p.z)
      const d = v.distanceTo(cam.position)
      v.project(cam)
      const show = on && d < 24 && v.z < 1 && Math.abs(v.x) < 1 && Math.abs(v.y) < 1
      b.el.hidden = !show
      if (show) b.el.style.transform = `translate(${((v.x + 1) * w) / 2}px, ${((1 - v.y) * h) / 2}px) translate(-50%, -100%)`
    }
  }
  dispose() {
    for (const b of this.list) b.el.remove()
  }
}
