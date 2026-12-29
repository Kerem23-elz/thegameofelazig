import * as THREE from 'three'
import type { SkySystem } from '../game/sky'
import type { WorldStreamer } from '../game/streaming'
import type { WorldVisualOverhaul } from '../game/overhaul'
import type { Vehicle } from '../game/vehicle'
import { shared } from '../game/shared'
import type { PostFX } from './postProcessing'
import { ContactShadows } from './contactShadow'
import { updateWetness } from './weatherMaterials'

export type Quality = 'low' | 'medium' | 'high' | 'ultra'

/** most pixels a frame may cost, whatever the screen: a 4K phone or TV is drawn smaller and scaled up by the browser */
const PIXELS: Record<Quality, number> = { low: 1.0e6, medium: 2.4e6, high: 4.2e6, ultra: 8.3e6 }
const PIXELS_TOUCH: Record<Quality, number> = { low: 0.75e6, medium: 1.2e6, high: 1.8e6, ultra: 2.6e6 }
export const isTouch = () => typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: coarse)').matches

export function pixelRatioFor(q: Quality, scale: number): number {
  const w = Math.max(1, window.innerWidth),
    h = Math.max(1, window.innerHeight)
  const want = q === 'ultra' && !isTouch() ? Math.max(window.devicePixelRatio, 3840 / w) : Math.min(q === 'high' && !isTouch() ? Math.max(1.25, window.devicePixelRatio) : window.devicePixelRatio, { low: 1, medium: 1.5, high: 2, ultra: 2 }[q])
  const cap = Math.sqrt((isTouch() ? PIXELS_TOUCH : PIXELS)[q] / (w * h))
  return Math.max(0.3, Math.min(3, want, cap) * scale)
}

/** the canvas itself: always as fine as the screen (up to twice), whatever size the 3D picture inside is drawn at */
export function screenRatio(q: Quality, scale: number): number {
  const inner = pixelRatioFor(q, scale)
  if (q === 'low') return inner
  const cap = Math.sqrt((isTouch() ? 2.6e6 : 8.3e6) / (Math.max(1, window.innerWidth) * Math.max(1, window.innerHeight)))
  return Math.max(inner, Math.min(window.devicePixelRatio, 2, cap))
}

export interface GraphicsState {
  paused: boolean
  indoors: boolean
  quality: Quality
  focus: THREE.Vector3
  cars: Vehicle[]
}
interface Host {
  scene: THREE.Scene
  renderer: THREE.WebGLRenderer
  camera: THREE.PerspectiveCamera
  sky: SkySystem
  post: PostFX
  overhaul: WorldVisualOverhaul
  streamer?: WorldStreamer
}

/** every per-frame graphics update in one place, called once from the game loop right before drawing */
export class Graphics {
  private contact = new ContactShadows()
  private lastHour = -1
  constructor(private h: Host) {
    h.scene.add(this.contact.mesh)
  }

  updateGraphics(delta: number, _elapsedTime: number, s: GraphicsState) {
    const { sky, camera, scene, post, overhaul, streamer } = this.h
    sky.update(s.paused ? 0 : delta, camera, s.focus)
    updateWetness(s.paused ? 0 : delta, sky.rain)
    if (s.indoors) sky.sun.intensity = sky.moon.intensity = sky.hemi.intensity = 0
    post.setNight(sky.night, s.quality)
    const fog = scene.fog as THREE.FogExp2
    // beyond this distance everything has dissolved in the haze: no need to draw it
    streamer?.setHaze(2.25 / fog.density)
    streamer?.update(delta, camera.position)
    overhaul.update(delta)
    // the sky mirrored in water and puddles is as bright as the sky itself
    shared.uRefl.value = Math.min(9, (0.95 * sky.exposureK) / Math.max(0.03, scene.environmentIntensity))
    // people inside a car cannot be made out from across the street
    for (let i = 1; i < s.cars.length; i++) {
      const c = s.cars[i]
      const d2 = c.group.position.distanceToSquared(camera.position) * (camera.fov / 62) ** 2 // a zoomed-in view counts as closer
      if (c.occupants) c.occupants.visible = d2 < 40 * 40
      c.model.setDetail(d2 < 45 * 45)
    }
    // near cascade every other frame, the wide ones less often: the lag is invisible and it halves the cost
    const sm = this.h.renderer.shadowMap
    sm.autoUpdate = false
    if (sky.updateShadows(camera.position, s.focus, Math.abs(sky.hour - this.lastHour) > 0.05)) sm.needsUpdate = true
    this.lastHour = sky.hour
    shared.uSkyCap.value = 0.85 * sky.exposureK * (1 - 0.85 * sky.night)
    shared.uCloud.value = Math.min(1, Math.max(sky.rain, sky.snow * 0.8) * 1.3) * (1 - 0.8 * sky.night)
    this.contact.update(s.cars, camera.position, !s.indoors)
  }

  dispose() {
    this.contact.mesh.removeFromParent()
    this.contact.dispose()
  }
}
