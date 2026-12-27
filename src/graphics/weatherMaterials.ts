import * as THREE from 'three'
import { shared } from '../game/shared'

/**
 * Wet asphalt. Rain fills the hollows of a painted mask first (puddles), then darkens and polishes the whole road; when it
 * stops the road dries back to matt. Dry -> wet: roughness 0.85 -> 0.15, metalness 0 -> 0.15, reflections up to the real sky.
 */
export const WET = { dryRoughness: 0.85, wetRoughness: 0.15, wetMetalness: 0.15 }

let mask: THREE.CanvasTexture | null = null
/** white = hollow that fills with water; one tile covers 17 m of road */
export function puddleRoughnessMap(): THREE.CanvasTexture {
  if (mask) return mask
  const S = 256
  const c = document.createElement('canvas')
  c.width = c.height = S
  const x = c.getContext('2d')!
  x.fillStyle = '#000'
  x.fillRect(0, 0, S, S)
  let s = 7
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647
  for (let i = 0; i < 46; i++) {
    const px = rnd() * S,
      py = rnd() * S,
      r = 6 + rnd() * 24
    for (let k = 0; k < 5; k++) {
      const a = px + (rnd() - 0.5) * r * 1.6,
        b = py + (rnd() - 0.5) * r * 1.6,
        q = r * (0.35 + rnd() * 0.5)
      // drawn nine times over so the mask tiles
      for (const ox of [-S, 0, S])
        for (const oy of [-S, 0, S]) {
          const g = x.createRadialGradient(a + ox, b + oy, 0, a + ox, b + oy, q)
          g.addColorStop(0, 'rgba(255,255,255,0.75)')
          g.addColorStop(1, 'rgba(255,255,255,0)')
          x.fillStyle = g
          x.fillRect(a + ox - q, b + oy - q, q * 2, q * 2)
        }
    }
  }
  mask = new THREE.CanvasTexture(c)
  mask.wrapS = mask.wrapT = THREE.RepeatWrapping
  mask.anisotropy = 8
  return mask
}

/** mirror-like surfaces must show the sky at its real brightness, not at the dimmed level used for ambient light */
export const SKY_REFLECTION = (amount: string) => `#include <lights_fragment_maps>
#if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )
  radiance *= mix(1.0, uRefl, clamp(${amount}, 0.0, 1.0));
  // the raw sky is many times brighter near the sun than the sky on screen; a mirror cannot outshine what it mirrors
  radiance *= mix(1.0, min(1.0, uSkyCap / max(dot(radiance, vec3(0.3, 0.55, 0.15)), 1e-4)), clamp((${amount}) * 4.0, 0.0, 1.0));
  // the reflection map is always a clear sky: under rain clouds the mirror image is grey and dim
  radiance = mix(radiance, vec3(dot(radiance, vec3(0.3, 0.55, 0.15))) * vec3(0.42, 0.46, 0.5), uCloud);
#endif`

/** called from the road material's onBeforeCompile */
export function wetRoad(sh: THREE.WebGLProgramParametersWithUniforms) {
  sh.uniforms.uWet = shared.uWet
  sh.uniforms.uRefl = shared.uRefl
  sh.uniforms.uCloud = shared.uCloud
  sh.uniforms.uSkyCap = shared.uSkyCap
  sh.uniforms.uRoadNight = shared.uNight
  sh.uniforms.puddleRoughnessMap = { value: puddleRoughnessMap() }
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vRoadXZ;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRoadXZ = (modelMatrix * vec4(transformed, 1.0)).xz;')
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <common>', '#include <common>\n#define WET_ROAD\n#ifndef REFL_DECL\n#define REFL_DECL\nuniform float uRefl, uCloud, uSkyCap;\n#endif\nuniform float uWet, uRoadNight; uniform sampler2D puddleRoughnessMap; varying vec2 vRoadXZ; float wrPud = 0.0;')
    .replace(
      '#include <color_fragment>',
      `#include <color_fragment>
      if (uWet > 0.01) { float wrM = texture2D(puddleRoughnessMap, vRoadXZ / 17.0).r; wrPud = smoothstep(1.0 - uWet * 0.24, 1.16 - uWet * 0.24, wrM); }
      diffuseColor.rgb *= 1.0 - 0.45 * uWet - 0.2 * wrPud;`,
    )
    .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, ${WET.wetRoughness.toFixed(2)}, uWet);`)
    .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>\nmetalnessFactor = mix(metalnessFactor, ${WET.wetMetalness.toFixed(2)}, uWet);\nroughnessFactor = mix(roughnessFactor, 0.04, wrPud);`)
    // still water lies flat: the asphalt grain disappears under it
    .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(mix(normal, nonPerturbedNormal, max(wrPud, uWet * 0.6)));')
    // glow of the town on dark asphalt, so an unlit street is dim instead of a black hole
    .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += (diffuseColor.rgb * 0.16 + 0.004) * vec3(0.8, 0.9, 1.15) * uRoadNight;')
    .replace('#include <lights_fragment_maps>', SKY_REFLECTION('wrPud * 0.55 + uWet * 0.12'))
}

/** rain soaks the road in seconds, the sun needs a minute or two to dry it */
export function updateWetness(dt: number, rain: number) {
  const target = rain > 0.05 ? Math.min(1, rain * 1.6) : 0
  shared.uWet.value += (target - shared.uWet.value) * Math.min(1, dt * (target > shared.uWet.value ? 0.3 : 0.025))
  if (target === 0 && shared.uWet.value < 0.004) shared.uWet.value = 0
}
