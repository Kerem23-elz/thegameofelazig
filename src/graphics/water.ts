import * as THREE from 'three'
import { shared } from '../game/shared'
import { SEA_TILE, seaTexture } from './ocean'
import { waveTexture } from './tiles'

/**
 * Real water has almost no colour of its own: it is dark, it mirrors the sky more the flatter you look at it, and what you
 * see moving is the slope of waves of many sizes. `lake` adds depth (vertex alpha = metres from the shore / 60), see-through
 * shallows and foam running up the beach.
 */
/** centre of the lake: its waves are measured from here, close enough to stay sharp */
export const LAKE_MID = new THREE.Vector2()
export const RIVER_MID = new THREE.Vector2()
/** xz of the middle of the patch of real waves round the camera, and its radius (0 = none) */
export const SWELL = { value: new THREE.Vector3(0, 0, 0) }
/** the swell itself: heading, length and height of each wave train; the same table moves the boats */
export const WAVES: [number, number, number, number][] = [
  [0.82, 0.57, 34, 0.15],
  [0.35, 0.94, 19, 0.085],
  [0.98, -0.2, 11.3, 0.05],
  [-0.3, 0.95, 6.1, 0.026],
  [0.6, -0.8, 3.7, 0.013],
]
/** how far the drops swing to and fro compared with their rise; the crests would only break above 7 */
const STEEP = 2.6
/** height of the water above its level at a place, metres from the shore given */
export function swellAt(x: number, z: number, shore: number, t: number): number {
  const k = Math.max(0, Math.min(1, (shore - 2) / 26))
  let h = 0
  for (const [dx, dz, l, a] of WAVES) {
    const w = 6.28318 / l
    h += a * Math.sin(((x - LAKE_MID.x) * dx + (z - LAKE_MID.y) * dz) * w - Math.sqrt(9.81 * w) * t)
  }
  return h * k * k * (3 - 2 * k)
}
const f = (v: number) => v.toFixed(5)

function build(m: THREE.MeshStandardMaterial, lake: boolean, swell = false, river = false) {
  // three tells programs apart by the text of the hook below, which is the same for all kinds of water
  m.customProgramCacheKey = () => `water-${lake}-${swell}-${river}`
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = shared.uTime
    sh.uniforms.uRefl = shared.uRefl
    sh.uniforms.uCloud = shared.uCloud
    sh.uniforms.uSkyCap = shared.uSkyCap
    sh.uniforms.uRain = shared.uRain
    sh.uniforms.uWave = { value: waveTexture() }
    if (lake && !river) sh.uniforms.uSea = { value: seaTexture() }
    sh.uniforms.uMid = { value: river ? RIVER_MID : LAKE_MID }
    sh.uniforms.uSwell = SWELL
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
${river ? 'attribute vec4 aRiv; varying vec4 vRiv;' : ''}
varying vec3 vWp; varying float vUp; varying vec3 vSw; uniform float uTime; uniform vec2 uMid; uniform vec3 uSwell;`)
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vSw = vec3(0.0);
        ${river ? 'vRiv = aRiv;' : ''}
        ${
          swell
            ? `{ // Gerstner waves: every drop travels in a circle, so crests are narrow and troughs wide; five trains, dying out towards the beach
          // and the edge of the patch
          vec2 sg = vec2(0.0); float sj = 0.0;
          vec2 sp = (modelMatrix * vec4(position, 1.0)).xz - uMid;
          float sk = smoothstep(2.0, 28.0, color.a * 60.0) * (1.0 - smoothstep(uSwell.z * 0.62, uSwell.z * 0.97, distance(sp + uMid, uSwell.xy)));
          ${WAVES.map(([x, z, l, a]) => `{ float w = ${f(6.28318 / l)}, q = dot(sp, vec2(${f(x)}, ${f(z)})) * w - ${f(Math.sqrt((9.81 * 6.28318) / l))} * uTime; vSw.x += ${f(a)} * sin(q); vSw.yz += ${f(a)} * w * cos(q) * vec2(${f(x)}, ${f(z)}); sg += ${f(a * STEEP)} * cos(q) * vec2(${f(x)}, ${f(z)}); sj += ${f(a * STEEP)} * w * sin(q); }`).join('\n          ')}
          vSw.yz /= 1.0 - sj * sk; vSw *= sk; transformed.y += vSw.x; transformed.xz += sg * sk; }`
            : ''
        }`,
      )
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        { vec4 w0 = vec4(transformed, 1.0); vec3 n0 = objectNormal;
        #ifdef USE_INSTANCING
          w0 = instanceMatrix * w0; n0 = mat3(instanceMatrix) * n0;
        #endif
          vWp = (modelMatrix * w0).xyz; vUp = normalize(mat3(modelMatrix) * n0).y; }`,
      )
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        ${river ? 'varying vec4 vRiv;' : ''}
        varying vec3 vWp; varying float vUp; varying vec3 vSw; uniform vec3 uSwell; uniform float uTime, uRefl, uCloud, uSkyCap, uRain; uniform sampler2D uWave; uniform vec2 uMid; ${lake && !river ? 'uniform sampler2D uSea;' : ''}
        mat2 wRot(float a) { float s = sin(a), c = cos(a); return mat2(c, -s, s, c); }
        vec2 wSl(vec2 p) { return texture2D(uWave, p).rg - 0.502; }
        float wFoam = 0.0, wCap = 0.0;`,
      )
      .replace(
        '#include <color_fragment>',
        `${lake && !swell && !river ? 'if (distance(vWp.xz, uSwell.xy) < uSwell.z * 0.985) discard; // the patch of real waves lies here\n        ' : ''}${river ? '// the pattern is carried along by the current: x across the river, y downstream; quick in the middle, slow at the banks\n        vec2 wP = vec2(vRiv.x + sin(vRiv.y / 47.0) * 2.0, vRiv.y - uTime * 1.7);' : lake ? 'vec2 wP = vWp.xz - uMid;' : 'vec2 wP = vWp.xz - floor(cameraPosition.xz / 256.0) * 256.0; // keeps float precision far from the origin'}
        float wDist = length(vWp - cameraPosition);
        vec3 wV = (cameraPosition - vWp) / wDist;
        float wT = uTime;
        float wGust = texture2D(uWave, wP / 256.0 + wT * 0.0012).b;
        vec2 wS = vec2(0.0);
        ${
          lake
            ? `// every layer has its own heading and an odd size, and the whole field is gently bent, so no pattern ever lines up
        vec2 wQ = wP + wSl(wP / 173.0 + wT * 0.0009) * 5.0;
        mat2 wA1 = wRot(0.41), wA2 = wRot(-0.67), wA3 = wRot(1.13), wA4 = wRot(-1.71);
        ${
          river
            ? `wS += wSl(wA1 * wQ / 61.7 + vec2(0.020, 0.013) * wT) * wA1 * 0.20;
        wS += wSl(wA2 * wQ / 23.3 + vec2(0.036, 0.021) * wT) * wA2 * 0.24;`
            : `// the sea of the Fourier transform, once as it is and once turned and smaller; far out both dissolve into the gusts
        vec4 wX = texture2D(uSea, wQ / ${SEA_TILE.toFixed(1)}), wY = texture2D(uSea, wA2 * wQ / ${(SEA_TILE / 3.3).toFixed(1)});
        wS += (wX.rg - 0.502) * 0.44 * (0.55 + 0.7 * wGust); wS += (wY.rg - 0.502) * wA2 * 0.26 * (0.4 + wGust);
        float wJ = (wX.a - 0.5) * 0.75 + (wX.b - 0.5) * 0.35 + (wY.a - 0.5) * 0.2;`
        }
        wS += wSl(wA3 * wQ / 9.1 + vec2(0.062, 0.051) * wT) * wA3 * 0.36 * (0.45 + wGust);
        wS += wSl(wA4 * wQ / 3.7 + vec2(0.13, 0.10) * wT) * wA4 * 0.38 * (0.25 + wGust * 1.3);`
            : `wS += wSl(wP / 5.12 + vec2(0.05, 0.04) * wT) * 0.12;
        wS += wSl(vec2(wP.y, -wP.x) / 2.0 + vec2(-0.09, 0.11) * wT) * 0.16;`
        }
        wS += wSl(wP / 1.28 + vec2(0.30, 0.22) * wT) * (0.20 + uRain * 0.45);
        ${river ? '{ vec2 wB = normalize(vRiv.zw); wS = wS.x * vec2(-wB.y, wB.x) + wS.y * wB; }' : ''}
        float wF = pow(1.0 - clamp(wV.y, 0.0, 1.0), 4.0);
        ${
          lake
            ? `float wM = vColor.a * 60.0; // metres from the shore
        vec3 wDeep = mix(vec3(0.030, 0.150, 0.160), vec3(0.006, 0.036, 0.058), 1.0 - exp(-wM / 26.0));
        wDeep += vec3(0.010, 0.050, 0.045) * max(0.0, texture2D(uWave, wP / 25.6 + vec2(0.02, 0.013) * wT).b - 0.5) * 2.0;
        float wA = max(1.0 - 0.8 * exp(-wM / 6.0), wF);
        float wN = texture2D(uWave, wP / 3.2 + wT * 0.02).b * 0.6 + texture2D(uWave, wP.yx / 1.28 - wT * 0.03).b * 0.4;
        float wRoll = sin(wM * 1.15 + wT * 0.75 + (texture2D(uWave, wP / 32.0).b - 0.5) * 9.0);
        wFoam = smoothstep(0.80, 0.99, wRoll) * exp(-wM / 3.5) * smoothstep(0.42, 0.62, wN);
        wFoam = max(wFoam, exp(-wM / 0.55) * smoothstep(0.35, 0.6, wN));
        wFoam *= smoothstep(0.0, 0.25, wM);
        // crests let the light through, and the steepest ones break
        wDeep += vec3(0.012, 0.075, 0.068) * smoothstep(0.02, 0.26, vSw.x);
        wFoam = max(wFoam, smoothstep(0.22, 0.38, vSw.x + length(vSw.yz) * 0.6) * smoothstep(0.54, 0.72, texture2D(uWave, wP / 0.9 + wT * 0.03).b * 0.5 + wN * 0.5) * 0.4);
        ${river ? '' : '// white horses where the crest is squeezed until it topples\n        wCap = smoothstep(0.30, 0.62, wJ * (0.6 + 0.7 * wGust)) * smoothstep(0.46, 0.74, wN) * smoothstep(10.0, 50.0, wM) * 0.7;\n        wDeep += vec3(0.004, 0.020, 0.019) * smoothstep(0.1, 0.45, wJ);'}
        ${river ? '// silt green, with streaks of foam where the current runs over the stones\n        wDeep = mix(vec3(0.075, 0.15, 0.12), vec3(0.022, 0.075, 0.068), 1.0 - exp(-wM / 14.0));\n        wFoam = max(wFoam * 0.5, smoothstep(0.66, 0.84, texture2D(uWave, wP * vec2(0.09, 0.022)).b * 0.6 + wN * 0.4) * 0.35);' : ''}
        diffuseColor = vec4(mix(mix(wDeep, vec3(0.62, 0.66, 0.66), wFoam), vec3(0.95, 0.98, 1.0), wCap), max(wA, max(wFoam, wCap)) * smoothstep(0.0, 0.5, wM));`
            : `diffuseColor.rgb *= 0.55 + 0.35 * wGust;
        diffuseColor.a = max(diffuseColor.a, wF);`
        }`,
      )
      // the waves too small or too far to see still scatter the light
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(0.07, 0.2, smoothstep(40.0, 900.0, wDist)) + wFoam * 0.6;')
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        if (abs(vUp) > 0.5) {
          vec3 wN3 = normalize(vec3(-wS.x - vSw.y, 1.0, -wS.y - vSw.z));
          wN3 = normalize(wN3 + wV * max(0.0, 0.03 - dot(wN3, wV))); // never tilt away from the eye
          // a wave cannot mirror what is under the lake: a ray that would go down meets the next wave, which shows the sky too
          vec3 wR = reflect(-wV, wN3); wR.y = abs(wR.y) + 0.02; wN3 = normalize(wV + normalize(wR));
          normal = normalize((viewMatrix * vec4(wN3, 0.0)).xyz);
        }`,
      )
      .replace(
        '#include <lights_fragment_maps>',
        `#include <lights_fragment_maps>
        #if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )
        { radiance *= uRefl;
          // roll off softly towards the brightness of the sky on screen
          float wL = max(dot(radiance, vec3(0.3, 0.55, 0.15)), 1e-4), wC = uSkyCap * 1.25;
          radiance *= wC * (1.0 - exp(-wL / wC)) / wL;
          radiance = mix(radiance, vec3(dot(radiance, vec3(0.3, 0.55, 0.15))) * vec3(0.42, 0.46, 0.5), uCloud);
          radiance *= vec3(0.86, 0.93, 0.97) * (1.0 - wFoam * 0.8) * (1.0 - wCap * 0.35); }
        #endif`,
      )
  }
  return m
}

let lakeM: THREE.MeshStandardMaterial | null = null
export const lakeWater = () => (lakeM ??= build(new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, roughness: 0.07, metalness: 0, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true }), true))

let swellM: THREE.MeshStandardMaterial | null = null
/** the same water with real waves in it, for the patch round the camera */
export const swellWater = () => (swellM ??= build(new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, roughness: 0.07, metalness: 0, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true }), true, true))

let riverM: THREE.MeshStandardMaterial | null = null
/** running water: needs aRiv = metres across, metres downstream, heading */
export const riverWater = () => (riverM ??= build(new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, roughness: 0.09, metalness: 0, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true }), true, false, true))

const pools = new Map<string, THREE.MeshStandardMaterial>()
/** ponds, canals and fountain basins */
export function poolWater(color = '#1d4f5c', opacity = 0.8) {
  const k = color + opacity
  let m = pools.get(k)
  if (!m) pools.set(k, (m = build(new THREE.MeshStandardMaterial({ color, transparent: true, opacity, roughness: 0.07, metalness: 0, side: THREE.DoubleSide, forceSinglePass: true }), false)))
  return m
}
