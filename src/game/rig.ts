/**
 * Where hands, feet and hips are meant to be. The joints in between are worked out from that (two-bone inverse kinematics),
 * so a hand really closes round a door handle and a foot stays where it was put down.
 * All places are metres in the space of the person: feet at y = 0, x to the own left, z ahead.
 */
import type { PropName } from './handprops'

export interface Goal {
  x: number
  y: number
  z: number
  w: number // 0 the usual movement .. 1 exactly there
}
export interface Rig {
  hip?: Goal
  /** right, left */
  hand: [Goal | null, Goal | null]
  foot: [Goal | null, Goal | null]
  /** knees turned outwards, radians */
  knee: [number, number]
  /** trunk forward, and over to the own right */
  lean: number
  roll: number
  headX: number
  headY: number
  /** both hands ahead as on a steering wheel */
  wheel: number
  grip: [number, number]
  jaw?: number
  /** the thing in the right hand */
  prop?: PropName
  /** the left one */
  prop2?: PropName
  propHex?: string
  /** how much of it is left, 1 = whole */
  left?: number
  wrist?: [number, number]
  turn?: [number, number]
}
export const newRig = (): Rig => ({ hand: [null, null], foot: [null, null], knee: [0, 0], lean: 0, roll: 0, headX: 0, headY: 0, wheel: 0, grip: [0.2, 0.2] })

export const smooth = (a: number, b: number, t: number) => {
  const k = Math.max(0, Math.min(1, (t - a) / (b - a)))
  return k * k * (3 - 2 * k)
}
/** 0 before a, 1 between b and c, 0 after d */
export const hump = (a: number, b: number, c: number, d: number, t: number) => smooth(a, b, t) * (1 - smooth(c, d, t))
export const mix = (a: number, b: number, k: number) => a + (b - a) * k

export type Gesture = 'door' | 'pickup' | 'give' | 'eat' | 'drink' | 'sit' | 'pat'
export const LASTS: Record<Gesture, number> = { door: 0.75, pickup: 1.1, give: 1.1, eat: 7.2, drink: 5.4, sit: 1.5, pat: 0.9 }

/** everyday movements; t runs in seconds */
export function gesture(k: Gesture, t: number): Rig {
  const r = newRig()
  const T = LASTS[k]
  const plant = (w: number) => {
    r.foot[0] = { x: -0.11, y: 0.0785, z: 0.02, w }
    r.foot[1] = { x: 0.11, y: 0.0785, z: 0.06, w }
  }
  if (k === 'door') {
    // the handle goes down, then the door is pushed open with the weight behind it
    const push = smooth(0.38, T, t)
    r.hand[0] = { x: -0.14, y: 1.03 - 0.05 * smooth(0.28, 0.38, t), z: 0.44 + 0.1 * push, w: smooth(0, 0.28, t) }
    r.grip[0] = smooth(0.15, 0.3, t) * 0.9
    r.lean = 0.06 + 0.1 * push
    r.headX = 0.22
  } else if (k === 'pickup') {
    const d = hump(0, 0.42, 0.62, T, t)
    plant(Math.min(1, d * 3))
    r.hip = { x: 0, y: mix(0.95, 0.5, d), z: -0.16 * d, w: Math.min(1, d * 4) }
    r.hand[0] = { x: -0.12, y: mix(0.75, 0.16, d), z: mix(0.25, 0.42, d), w: hump(0, 0.3, 0.75, T, t) }
    r.hand[1] = { x: 0.2, y: mix(0.8, 0.52, d), z: mix(0.15, 0.26, d), w: d }
    r.grip[0] = smooth(0.4, 0.55, t)
    r.lean = 0.85 * d
    r.headX = 0.25 * d
    r.knee = [0.18, 0.18]
  } else if (k === 'give') {
    const o = hump(0.15, 0.5, 0.7, T, t)
    r.hand[0] = { x: -0.1, y: mix(0.95, 1.16, o), z: mix(0.2, 0.52, o), w: hump(0, 0.25, 0.85, T, t) }
    r.grip[0] = 0.75 * (1 - smooth(0.6, 0.72, t))
    r.lean = 0.08 * o
    r.headX = 0.1
  } else if (k === 'pat') {
    const o = hump(0, 0.3, 0.6, T, t)
    r.hand[0] = { x: -0.12, y: 1.34 + 0.03 * Math.sin(t * 22), z: 0.5, w: o }
  } else if (k === 'eat' || k === 'drink') {
    // look at it, lift it, bite or sip, chew with the hand sunk again
    const on = hump(0, 0.35, T - 0.4, T, t)
    const beat = k === 'eat' ? 1.55 : 1.75
    const n = Math.floor((t - 0.45) / beat),
      u = (((t - 0.45) % beat) + beat) % beat
    const live = t > 0.45 && t < T - 0.6
    const bite = live ? hump(0, 0.38, k === 'eat' ? 0.55 : 0.95, k === 'eat' ? 0.9 : 1.3, u) : 0
    const nip = live && k === 'eat' ? hump(0.34, 0.42, 0.44, 0.56, u) : 0
    const chew = live && k === 'eat' ? smooth(0.6, 0.75, u) * (0.5 + 0.5 * Math.sin(t * 11)) * 0.32 : 0
    r.hand[0] = { x: mix(-0.13, -0.03, bite), y: mix(1.16, k === 'eat' ? 1.475 : 1.49, bite), z: mix(0.3, 0.185 + 0.02 * nip, bite), w: on }
    r.grip[0] = 0.78
    r.wrist = [k === 'eat' ? 0.25 * bite : 0.1 + 0.3 * bite, 0]
    r.headX = k === 'eat' ? 0.16 * (1 - bite) + 0.12 * bite : 0.06 - 0.2 * bite
    r.headY = (1 - bite) * 0.12 * Math.sin(n * 2.3)
    r.jaw = k === 'eat' ? 0.9 * hump(0.18, 0.34, 0.38, 0.46, live ? u : 9) + chew : 0.2 * bite
    r.left = Math.max(0.3, 1 - 0.19 * Math.max(0, live ? n + smooth(0.36, 0.44, u) : t > 1 ? 4 : 0))
    r.prop = k === 'eat' ? 'kofte' : 'cay'
  } else {
    // down on the edge of a bed or a chair
    const d = smooth(0, 0.95, t)
    plant(Math.min(1, d * 4))
    r.hip = { x: 0, y: mix(0.95, 0.56, d), z: -0.36 * d, w: Math.min(1, d * 4) }
    r.lean = 0.55 * Math.sin(Math.PI * d) + 0.12 * d
    r.hand[0] = { x: -0.19, y: mix(0.85, 0.66, d), z: mix(0.15, 0.02, d), w: d }
    r.hand[1] = { x: 0.19, y: mix(0.85, 0.66, d), z: mix(0.15, 0.02, d), w: d }
    r.headX = 0.2 * d
  }
  return r
}
