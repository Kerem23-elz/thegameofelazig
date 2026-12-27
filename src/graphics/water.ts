import * as THREE from 'three'
import { shared } from '../game/shared'
import { waveTexture } from './tiles'

/**
 * Real water has almost no colour of its own: it is dark, it mirrors the sky more the flatter you look at it, and what you
 * see moving is the slope of waves of many sizes. `lake` adds depth (vertex alpha = metres from the shore / 60), see-through
 * shallows and foam running up the beach.
 */
/** centre of the lake: its waves are measured from here, close enough to stay sharp */
export const LAKE_MID = new THREE.Vector2()

function build(m: THREE.MeshStandardMaterial, lake: boolean) {
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = shared.uTime
    sh.uniforms.uRefl = shared.uRefl
    sh.uniforms.uCloud = shared.uCloud
    sh.uniforms.uSkyCap = shared.uSkyCap
    sh.uniforms.uRain = shared.uRain
    sh.uniforms.uWave = { value: waveTexture() }
    sh.uniforms.uMid = { value: LAKE_MID }
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWp; varying float vUp;')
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
        varying vec3 vWp; varying float vUp; uniform float uTime, uRefl, uCloud, uSkyCap, uRain; uniform sampler2D uWave; uniform vec2 uMid;
        mat2 wRot(float a) { float s = sin(a), c = cos(a); return mat2(c, -s, s, c); }
        vec2 wSl(vec2 p) { return texture2D(uWave, p).rg - 0.502; }
        float wFoam = 0.0;`,
      )
      .replace(
        '#include <color_fragment>',
        `${lake ? 'vec2 wP = vWp.xz - uMid;' : 'vec2 wP = vWp.xz - floor(cameraPosition.xz / 256.0) * 256.0; // keeps float precision far from the origin'}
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
        wS += wSl(wA1 * wQ / 61.7 + vec2(0.020, 0.013) * wT) * wA1 * 0.20;
        wS += wSl(wA2 * wQ / 23.3 + vec2(0.036, 0.021) * wT) * wA2 * 0.24;
        wS += wSl(wA3 * wQ / 9.1 + vec2(0.062, 0.051) * wT) * wA3 * 0.36 * (0.45 + wGust);
        wS += wSl(wA4 * wQ / 3.7 + vec2(0.13, 0.10) * wT) * wA4 * 0.38 * (0.25 + wGust * 1.3);`
            : `wS += wSl(wP / 5.12 + vec2(0.05, 0.04) * wT) * 0.12;
        wS += wSl(vec2(wP.y, -wP.x) / 2.0 + vec2(-0.09, 0.11) * wT) * 0.16;`
        }
        wS += wSl(wP / 1.28 + vec2(0.30, 0.22) * wT) * (0.20 + uRain * 0.45);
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
        diffuseColor = vec4(mix(wDeep, vec3(0.62, 0.66, 0.66), wFoam), max(wA, wFoam) * smoothstep(0.0, 0.5, wM));`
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
          vec3 wN3 = normalize(vec3(-wS.x, 1.0, -wS.y));
          wN3 = normalize(wN3 + wV * max(0.0, 0.03 - dot(wN3, wV))); // never tilt away from the eye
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
          radiance *= vec3(0.86, 0.93, 0.97) * (1.0 - wFoam * 0.8); }
        #endif`,
      )
  }
  return m
}

let lakeM: THREE.MeshStandardMaterial | null = null
export const lakeWater = () => (lakeM ??= build(new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, roughness: 0.07, metalness: 0, depthWrite: false, side: THREE.DoubleSide }), true))

const pools = new Map<string, THREE.MeshStandardMaterial>()
/** ponds, canals and fountain basins */
export function poolWater(color = '#1d4f5c', opacity = 0.8) {
  const k = color + opacity
  let m = pools.get(k)
  if (!m) pools.set(k, (m = build(new THREE.MeshStandardMaterial({ color, transparent: true, opacity, roughness: 0.07, metalness: 0, side: THREE.DoubleSide }), false)))
  return m
}
