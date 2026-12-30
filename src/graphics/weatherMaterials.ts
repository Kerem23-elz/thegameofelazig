import * as THREE from 'three'
import { shared } from '../game/shared'

/**
 * Wet asphalt. Rain fills the hollows of a painted mask first (puddles), then darkens and polishes the whole road; when it
 * stops the road dries back to matt. Dry -> wet: roughness 0.75 -> 0.18, metalness 0 -> 0.15, reflections up to the real sky.
 */
export const WET = { dryRoughness: 0.75, wetRoughness: 0.18, wetMetalness: 0.15 }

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

let maskPx: Uint8ClampedArray | null = null
/** depth of standing water on the road at a point, 0..1: the same mask and threshold the shader draws */
export function puddleAt(x: number, z: number): number {
  const w = shared.uWet.value
  if (w < 0.05) return 0
  if (!maskPx) maskPx = (puddleRoughnessMap().image as HTMLCanvasElement).getContext('2d')!.getImageData(0, 0, 256, 256).data
  const u = x / 17 - Math.floor(x / 17),
    v = z / 17 - Math.floor(z / 17)
  const m = maskPx[(Math.min(255, Math.floor((1 - v) * 256)) * 256 + Math.min(255, Math.floor(u * 256))) * 4] / 255
  const t = Math.min(1, Math.max(0, (m - (1 - w * 0.24)) / 0.16))
  return t * t * (3 - 2 * t)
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
  sh.uniforms.uRain = shared.uRain
  sh.uniforms.uTime = shared.uTime
  sh.uniforms.puddleRoughnessMap = { value: puddleRoughnessMap() }
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vRoadXZ;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRoadXZ = (modelMatrix * vec4(transformed, 1.0)).xz;')
  sh.fragmentShader = sh.fragmentShader
    .replace(
      '#include <common>',
      `#include <common>
#define WET_ROAD
#ifndef REFL_DECL
#define REFL_DECL
uniform float uRefl, uCloud, uSkyCap;
#endif
uniform float uWet, uRoadNight, uRain, uTime; uniform sampler2D puddleRoughnessMap; varying vec2 vRoadXZ; float wrPud = 0.0;
float wrH(vec2 p){ p = mod(p, 289.0); vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
// one drop per cell and beat: a ring that widens and dies away
vec2 wrRing(vec2 q, float sp){
  vec2 c = floor(q); float b = uTime * sp + wrH(c) * 7.0; float t = fract(b), n = mod(floor(b), 97.0);
  vec2 d = fract(q) - (vec2(wrH(c + n + 3.7), wrH(c + n * 1.7 + 9.1)) * 0.4 + 0.3);
  float l = length(d), e = l - t * 0.34;
  return d / max(l, 0.001) * sin(e * 52.0) * exp(-abs(e) * 22.0) * (1.0 - t) * (1.0 - smoothstep(0.2, 0.3, l));
}`,
    )
    .replace(
      '#include <color_fragment>',
      `#include <color_fragment>
      if (uWet > 0.01) { float wrM = texture2D(puddleRoughnessMap, vRoadXZ / 17.0).r; wrPud = smoothstep(1.0 - uWet * 0.24, 1.16 - uWet * 0.24, wrM); }
      diffuseColor.rgb *= 1.0 - 0.45 * uWet - 0.2 * wrPud;`,
    )
    .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, ${WET.wetRoughness.toFixed(2)}, uWet);`)
    .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>\nmetalnessFactor = mix(metalnessFactor, ${WET.wetMetalness.toFixed(2)}, uWet);\nroughnessFactor = mix(roughnessFactor, 0.04, wrPud);`)
    // still water lies flat: the asphalt grain disappears under it
    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
normal = normalize(mix(normal, nonPerturbedNormal, max(wrPud, uWet * 0.6)));
{ float wrD = length(vViewPosition);
  if (uRain > 0.02 && uWet > 0.15 && wrD < 38.0) {
    vec2 q = vRoadXZ - floor(cameraPosition.xz / 64.0) * 64.0;
    vec2 g = wrRing(q * 3.0, 1.7) + wrRing(q.yx * 2.0 + 0.5, 1.3).yx + wrRing(q * 5.0 + 0.25, 2.1) * 0.7;
    g *= min(1.0, uRain * 1.4) * (0.10 + 0.55 * wrPud) * (1.0 - smoothstep(14.0, 38.0, wrD));
    normal = normalize(normal + (viewMatrix * vec4(g.x, 0.0, g.y, 0.0)).xyz);
  } }`)
    // glow of the town on dark asphalt, so an unlit street is dim instead of a black hole
    .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += (diffuseColor.rgb * 0.16 + 0.004) * vec3(0.8, 0.9, 1.15) * uRoadNight;')
    .replace('#include <lights_fragment_maps>', SKY_REFLECTION('wrPud + uWet * 0.18'))
    // tells the reflection pass (ssr.ts) that this is street
    .replace('#include <opaque_fragment>', '#include <opaque_fragment>\n#ifdef OPAQUE\ngl_FragColor.a = 0.6;\n#endif')
}

/** rain soaks the road in seconds, the sun needs a minute or two to dry it */
export function updateWetness(dt: number, rain: number) {
  shared.uRain.value = rain
  const target = rain > 0.05 ? Math.min(1, rain * 1.6) : 0
  shared.uWet.value += (target - shared.uWet.value) * Math.min(1, dt * (target > shared.uWet.value ? 0.3 : 0.025))
  if (target === 0 && shared.uWet.value < 0.004) shared.uWet.value = 0
}
