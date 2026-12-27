import * as THREE from 'three'

export type BodyKind = 'skin' | 'knit' | 'denim' | 'hair' | 'leather' | 'coat'
const ROUGH: Record<BodyKind, number> = { skin: 0.47, knit: 0.86, denim: 0.82, hair: 0.5, leather: 0.48, coat: 0.88 }

/** height of the cloth or skin at a point of the body, in metres: fine structure that no mesh could carry */
const HEIGHT: Record<BodyKind, string> = {
  knit: 'sin(p.x * 2600.0 + sin(p.y * 1300.0) * 1.2) * sin(p.y * 2100.0) * 0.00011 * bmW + bmN(p * 34.0) * 0.0021 + bmN(p * 90.0) * 0.0005',
  denim: 'sin((p.x + p.z + p.y * 1.6) * 1900.0) * 0.00013 * bmW + bmN(p * vec3(40.0, 22.0, 40.0)) * 0.0026 + bmN(p * 130.0) * 0.0005',
  coat: 'bmN(p * 900.0) * 0.00022 + bmN(p * 26.0) * 0.0024',
  skin: 'bmN(p * 1150.0) * 0.00011 + bmN(p * 420.0) * 0.00016 + bmN(p * 60.0) * 0.0004',
  hair: 'sin(atan(p.x, p.z + 0.02) * 260.0 + bmN(p * 40.0) * 9.0) * 0.00035',
  leather: 'bmN(p * 700.0) * 0.00014 + bmN(p * 70.0) * 0.0005',
}
const TONE: Record<BodyKind, string> = {
  knit: 'diffuseColor.rgb *= 0.93 + 0.14 * bmN(vBody * 21.0) + 0.05 * bmW * sin(vBody.y * 2100.0);',
  denim: 'float fade = smoothstep(0.35, 1.0, vBodyN.z) * (0.6 + 0.6 * bmN(vBody * 14.0)); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.55 + 0.012, fade * 0.45); diffuseColor.rgb *= 0.9 + 0.2 * bmN(vBody * 60.0);',
  coat: 'diffuseColor.rgb *= 0.95 + 0.1 * bmN(vBody * 240.0) * bmF + 0.05 * (1.0 - bmF);',
  skin: 'float bl = bmN(vBody * 46.0); diffuseColor.rgb *= mix(vec3(1.0), vec3(1.05, 0.93, 0.9), bl * 0.75); diffuseColor.rgb *= 0.96 + 0.07 * bmN(vBody * 300.0);',
  hair: 'diffuseColor.rgb *= 0.72 + 0.5 * bmN(vec3(atan(vBody.x, vBody.z + 0.02) * 60.0, vBody.y * 9.0, 0.0));',
  leather: 'diffuseColor.rgb *= 0.9 + 0.2 * bmN(vBody * 60.0);',
}

/**
 * People: cloth, denim, skin and hair with their own weave and pores. The pattern lives in the space of the body part, so it moves
 * with the person instead of swimming over them, and fades out with distance.
 */
export function bodyMaterial(kind: BodyKind, base?: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial {
  const m = base ?? new THREE.MeshStandardMaterial({ roughness: ROUGH[kind], vertexColors: true })
  m.userData.noOv = true
  const before = base?.onBeforeCompile
  m.onBeforeCompile = (sh, r) => {
    before?.call(m, sh, r)
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vBody; varying vec3 vBodyN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBody = position; vBodyN = normal;')
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vBody; varying vec3 vBodyN;
float bmF = 0.0, bmW = 0.0;
float bmH(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float bmN(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(bmH(i), bmH(i + vec3(1, 0, 0)), f.x), mix(bmH(i + vec3(0, 1, 0)), bmH(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(bmH(i + vec3(0, 0, 1)), bmH(i + vec3(1, 0, 1)), f.x), mix(bmH(i + vec3(0, 1, 1)), bmH(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
float bmHt(vec3 p) { return ${HEIGHT[kind]}; }`,
      )
      .replace('#include <color_fragment>', `#include <color_fragment>\nbmF = 1.0 - smoothstep(2.5, 9.0, vViewPosition.z);\nbmW = 1.0 - smoothstep(0.7, 1.9, vViewPosition.z);\n${TONE[kind]}`)
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
if (bmF > 0.01) {
  vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition);
  float h0 = bmHt(vBody);
  float hx = bmHt(vBody + dFdx(vBody)) - h0, hy = bmHt(vBody + dFdy(vBody)) - h0;
  vec3 r1 = cross(sy, normal), r2 = cross(normal, sx);
  float det = dot(sx, r1);
  normal = normalize(abs(det) * normal - sign(det) * (hx * r1 + hy * r2) * bmF);
}`,
      )
    // light bleeds through skin and wraps around the edge of the shadow; cloth has a soft fuzz at grazing angles
    sh.fragmentShader = sh.fragmentShader.replace(
      '#include <opaque_fragment>',
      `float bmE = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 3.0);
${
  kind === 'skin'
    ? 'outgoingLight += diffuseColor.rgb * vec3(0.55, 0.13, 0.07) * (reflectedLight.indirectDiffuse + reflectedLight.directDiffuse) * (0.18 + 0.5 * bmE);'
    : kind === 'knit' || kind === 'coat' || kind === 'denim'
      ? 'outgoingLight += (reflectedLight.indirectDiffuse * 0.5 + diffuseColor.rgb * 0.01) * bmE;'
      : ''
}
#include <opaque_fragment>`,
    )
  }
  m.customProgramCacheKey = () => 'body-' + kind + (base ? '-' + (base.userData.key ?? 'b') : '')
  return m
}
