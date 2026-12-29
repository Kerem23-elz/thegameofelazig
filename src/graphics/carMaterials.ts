import * as THREE from 'three'
import { shared } from '../game/shared'

/** strength of what car bodies mirror; one value for all, so paint, glass and chrome belong to the same street */
export const CAR_REFLECTION = { value: 1.9 }

/**
 * Car paint, glass and chrome mirror the street they stand in: a row of house fronts with lit storeys slides over the body as the
 * car drives, in front of the sky that the environment map already holds. No extra drawing is needed for it.
 */
export function carGloss<T extends THREE.MeshStandardMaterial>(m: T, kind: 'paint' | 'glass' | 'metal'): T {
  const before = m.onBeforeCompile
  const key = m.customProgramCacheKey()
  m.onBeforeCompile = (sh, r) => {
    before.call(m, sh, r)
    sh.uniforms.uCgNight = shared.uNight
    sh.uniforms.uCgK = CAR_REFLECTION
    sh.uniforms.uCgSnow = shared.uSnow
    if (kind === 'paint') sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vCgP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvCgP = position;')
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform float uCgNight, uCgK, uCgSnow;
${kind === 'paint' ? 'varying vec3 vCgP;' : ''}
float cgH(vec2 p) { p = mod(p, 289.0); vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }`,
      )
      .replace(
        '#include <lights_fragment_maps>',
        `#include <lights_fragment_maps>
#ifdef USE_ENVMAP
{
  mat3 cgT = transpose(mat3(viewMatrix));
#ifdef USE_CLEARCOAT
  vec3 cgN = geometryClearcoatNormal;
#else
  vec3 cgN = geometryNormal;
#endif
  vec3 cgR = cgT * reflect(-geometryViewDir, cgN);
  // where the mirrored ray meets the house fronts, 13 m away
  float cgL = 13.0 / max(length(cgR.xz), 0.12);
  vec3 cgP = cameraPosition - cgT * vViewPosition + cgR * cgL;
  float cgY = cgR.y * cgL + 0.8;
  vec2 cgC = floor(cgP.xz / 9.0);
  float cgA = cgH(cgC), cgB = 5.0 + 11.0 * cgH(cgC + 17.0);
  float cgS = 0.25 + 0.03 * vViewPosition.z;
  float cgM = (1.0 - smoothstep(cgB - cgS, cgB + cgS, cgY)) * smoothstep(-0.2, 0.5, cgY);
  float cgW = smoothstep(0.3, 0.3 + cgS, fract(cgY / 3.1)) * (1.0 - smoothstep(0.86 - cgS * 0.3, 0.86, fract(cgY / 3.1)));
  float cgV = mix(1.0, 0.3 + 0.26 * cgA - 0.12 * cgW, cgM);
  vec3 cgG = vec3(1.0, 0.72, 0.42) * uCgNight * cgM * cgW * step(0.45, cgA) * 0.16;
#ifdef USE_CLEARCOAT
  clearcoatRadiance = clearcoatRadiance * cgV * uCgK + cgG;
  radiance *= mix(1.0, cgV, 0.6) * uCgK;
#else
  radiance = radiance * cgV * uCgK + cgG;
#endif
}
#endif`,
      )
    if (kind === 'paint')
      sh.fragmentShader = sh.fragmentShader.replace(
        '#include <clearcoat_normal_fragment_maps>',
        `#include <clearcoat_normal_fragment_maps>
{ // metallic paint: deep where the body turns away, bright where it faces you
  float cgF = clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0);
  diffuseColor.rgb *= 0.74 + 0.42 * cgF * cgF;
  float cgD = length(vViewPosition);
  float cgNr = 1.0 - smoothstep(4.0, 14.0, cgD);
#ifdef USE_CLEARCOAT
  if (cgNr > 0.0) {
    // hair scratches in the lacquer: only seen as arcs around a highlight
    vec2 cgS2 = vCgP.xz * 90.0 + vCgP.y * 40.0;
    float cgSc = cgH(floor(vec2(cgS2.x + cgS2.y * 0.31, cgS2.y * 0.08))) - 0.5, cgSd = cgH(floor(vec2(cgS2.y - cgS2.x * 0.27, cgS2.x * 0.07)) + 41.0) - 0.5;
    clearcoatNormal = normalize(clearcoatNormal + vec3(cgSc, cgSd, 0.0) * 0.012 * cgNr);
  }
#endif
  // road film on the sills and behind the wheels
  float cgM2 = smoothstep(0.62, 0.22, vCgP.y) * (0.35 + 0.65 * cgH(floor(vCgP.zy * vec2(26.0, 34.0)))) * 0.3;
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.20, 0.17, 0.13), cgM2);
  if (uCgSnow > 0.003) {
    float cgU = (vec4(normal, 0.0) * viewMatrix).y;
    float cgSn = smoothstep(0.72, 0.95, cgU + (cgH(floor(vCgP.xz * 18.0)) - 0.5) * 0.12) * smoothstep(0.15, 0.8, uCgSnow);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.80, 0.87, 0.95), cgSn);
  }
}`,
      )
  }
  m.customProgramCacheKey = () => key + '|cg-' + kind
  return m
}
