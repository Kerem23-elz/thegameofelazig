import * as THREE from 'three'
import { shared } from '../game/shared'
import { PROBE } from './reflectionProbe'

/** strength of what car bodies mirror; one value for all, so paint, glass and chrome belong to the same street */
export const CAR_REFLECTION = { value: 1.9 }

/**
 * Car paint, glass and chrome mirror the street they stand in: a row of house fronts with lit storeys slides over the body as the
 * car drives, in front of the sky that the environment map already holds. No extra drawing is needed for it. On the higher
 * settings the real street takes its place, see reflectionProbe.ts.
 */
export function carGloss<T extends THREE.MeshStandardMaterial>(m: T, kind: 'paint' | 'glass' | 'metal' | 'rim'): T {
  const before = m.onBeforeCompile
  const key = m.customProgramCacheKey()
  m.onBeforeCompile = (sh, r) => {
    before.call(m, sh, r)
    sh.uniforms.uCgNight = shared.uNight
    sh.uniforms.uCgK = CAR_REFLECTION
    sh.uniforms.uCgSnow = shared.uSnow
    sh.uniforms.uCgA = PROBE.a
    sh.uniforms.uCgB = PROBE.b
    sh.uniforms.uCgP = PROBE.k
    sh.uniforms.uCgSunD = shared.uSunDir
    sh.uniforms.uCgSunC = shared.uSunCol
    // the turned face of a wheel: grooves run in circles round the axle
    if (kind === 'rim') sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vCgT;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvCgT = normalMatrix * vec3(0.0, -position.z, position.y);')
    if (kind === 'paint') sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vCgP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvCgP = position;')
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform float uCgNight, uCgK, uCgSnow; uniform samplerCube uCgA, uCgB; uniform vec2 uCgP; uniform vec3 uCgSunD, uCgSunC;
${kind === 'rim' ? 'varying vec3 vCgT;' : ''}
// the street as the probe saw it: colour, and how much of it is not sky
// the probe cannot see the ground right under it, so directions that look down keep the painted street
float cgSide(float y) { return smoothstep(-0.32, -0.1, y); }
vec4 cgProbe(vec3 d, float lod) { vec4 p = mix(textureLod(uCgA, d, lod), textureLod(uCgB, d, lod), uCgP.y); p.a = clamp(p.a * 1.7, 0.0, 1.0) * cgSide(d.y); return vec4(min(p.rgb / max(p.a, 0.05), vec3(8.0)), p.a * uCgP.x); }
${kind === 'paint' ? 'varying vec3 vCgP;' : ''}
float cgH(vec2 p) { p = mod(p, 289.0); vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float cgVn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(cgH(i), cgH(i + vec2(1.0, 0.0)), f.x), mix(cgH(i + vec2(0.0, 1.0)), cgH(i + 1.0), f.x), f.y); }`,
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
  // as bright as the sky beside it, which the lacquer shows dimmed
  float cgDim = clamp(max(envMapIntensity * uCgK * 1.3, 0.6 * uCgNight), 0.0, 1.0);
  vec3 cgG = vec3(1.0, 0.72, 0.42) * uCgNight * cgM * cgW * step(0.45, cgA) * 0.16;
#ifdef USE_CLEARCOAT
  vec3 cgBase = cgT * reflect(-geometryViewDir, geometryNormal);
  vec4 cgPc = vec4(0.0), cgPb = vec4(0.0);
  if (uCgP.x > 0.0) { cgPc = cgProbe(cgR, 0.0); cgPb = cgProbe(cgBase, 3.0); }
  clearcoatRadiance = mix(clearcoatRadiance * mix(cgV, 1.0, uCgP.x * cgSide(cgR.y)) * uCgK + cgG * (1.0 - uCgP.x * cgSide(cgR.y)), cgPc.rgb * cgDim, cgPc.a);
  radiance = mix(radiance * mix(1.0, cgV, 0.6 * (1.0 - uCgP.x * cgSide(cgBase.y))) * uCgK, cgPb.rgb * cgDim, cgPb.a);
#else
  vec4 cgPc = uCgP.x > 0.0 ? cgProbe(cgR, 1.0 + material.roughness * 6.0) : vec4(0.0);
  radiance = mix(radiance * mix(cgV, 1.0, uCgP.x * cgSide(cgR.y)) * uCgK + cgG * (1.0 - uCgP.x * cgSide(cgR.y)), cgPc.rgb * cgDim, cgPc.a);
#endif
}
#endif`,
      )
    if (kind === 'rim')
      sh.fragmentShader = sh.fragmentShader.replace(
        '#include <normal_fragment_begin>',
        `#include <normal_fragment_begin>
#ifdef USE_ANISOTROPY
{ vec3 cgTt = vCgT - normal * dot(vCgT, normal);
  if (dot(cgTt, cgTt) > 1e-8) { cgTt = normalize(cgTt); tbn = mat3(cgTt, cross(normal, cgTt), normal); } }
#endif`,
      )
    // light from behind draws a bright line round the body
    sh.fragmentShader = sh.fragmentShader.replace(
      '#include <opaque_fragment>',
      `{ vec3 cgE = normalize(vViewPosition);
  float cgBk = max(dot(-cgE, (viewMatrix * vec4(uCgSunD, 0.0)).xyz), 0.0);
  outgoingLight += uCgSunC * pow(1.0 - clamp(dot(normal, cgE), 0.0, 1.0), 4.0) * cgBk * cgBk * 0.10; }
#include <opaque_fragment>`,
    )
    if (kind === 'paint')
      sh.fragmentShader = sh.fragmentShader.replace(
        '#include <clearcoat_normal_fragment_maps>',
        `#include <clearcoat_normal_fragment_maps>
{ // metallic paint: deep where the body turns away, bright where it faces you
  float cgF = clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0);
  diffuseColor.rgb *= 0.74 + 0.42 * cgF * cgF;
  // the mica in the lacquer is a film thinner than light is long: its colour shifts as the body turns away
  vec3 cgFm = 0.5 + 0.5 * cos(12.566 * 1.5 * 420.0 * sqrt(1.0 - (1.0 - cgF * cgF) / 2.25) / vec3(650.0, 532.0, 450.0));
  diffuseColor.rgb *= 1.0 + (cgFm - 0.5) * 0.34 * (1.0 - cgF) * smoothstep(0.02, 0.2, max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)));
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
  float cgM2 = smoothstep(0.62, 0.22, vCgP.y) * (0.35 + 0.65 * (0.6 * cgVn(vCgP.zy * vec2(9.0, 13.0)) + 0.4 * cgVn(vCgP.zy * vec2(31.0, 47.0)))) * 0.3;
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.20, 0.17, 0.13), cgM2);
  if (uCgSnow > 0.003) {
    float cgU = (vec4(normal, 0.0) * viewMatrix).y;
    float cgSn = smoothstep(0.72, 0.95, cgU + (cgVn(vCgP.xz * 18.0) - 0.5) * 0.12) * smoothstep(0.15, 0.8, uCgSnow);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.80, 0.87, 0.95), cgSn);
  }
}`,
      )
  }
  m.customProgramCacheKey = () => key + '|cg-' + kind
  return m
}
