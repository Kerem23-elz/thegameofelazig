// The game's own ground, for scripts/villages.mjs: villages must not end up in a lake, a river or on a cliff.
import { Heightfield, type WorldData } from '../src/game/data'
import { kebanReservoir } from '../src/game/districts'
import { makeRivers } from '../src/game/river'
import { EXTRA_LANDMARKS } from '../src/game/signature'

export function ground(data: WorldData) {
  const hf = new Heightfield(data.elev.n, new Float32Array(data.elev.data), data.bounds)
  hf.lake = { cx: 4950, cz: 5000, a: 1000, b: 1500, W: 1072, D: 14, sIn: 170, sOut: 130 }
  const keban = kebanReservoir(hf)
  hf.rivers = makeRivers(data)
  return { hf, wet: (x: number, z: number, m: number) => hf.inLake(x, z, m) || (hf.rivers !== null && hf.rivers.near(x, z).d > -m) || keban.has(x, z), extra: EXTRA_LANDMARKS }
}
