import * as THREE from 'three'
import { shared } from '../game/shared'

export type BodyKind = 'skin' | 'knit' | 'denim' | 'hair' | 'leather' | 'coat' | 'face' | 'eye'
const ROUGH: Record<BodyKind, number> = { skin: 0.47, knit: 0.86, denim: 0.82, hair: 0.5, leather: 0.48, coat: 0.88, face: 0.46, eye: 0.16 }

/** height of the cloth or skin at a point of the body, in metres: fine structure that no mesh could carry */
const HEIGHT: Record<BodyKind, string> = {
  knit: 'sin(p.x * 2600.0 + sin(p.y * 1300.0) * 1.2) * sin(p.y * 2100.0) * 0.00011 * bmW + bmN(p * 34.0) * 0.0021 + bmN(p * 90.0) * 0.0005',
  denim: 'sin((p.x + p.z + p.y * 1.6) * 1900.0) * 0.00013 * bmW + bmN(p * vec3(40.0, 22.0, 40.0)) * 0.0026 + bmN(p * 130.0) * 0.0005',
  coat: 'bmN(p * 900.0) * 0.00022 + bmN(p * 26.0) * 0.0024',
  skin: 'bmN(p * 1150.0) * 0.00011 + bmN(p * 420.0) * 0.00016 + bmN(p * 60.0) * 0.0004',
  face: 'bmN(p * 1250.0) * 0.00012 + bmN(p * 430.0) * 0.00018 + bmN(p * 90.0) * 0.0002',
  eye: '0.0',
  hair: 'bmStrand(p) * 0.0011',
  leather: 'bmN(p * 700.0) * 0.00014 + bmN(p * 70.0) * 0.0005',
}
const TONE: Record<BodyKind, string> = {
  knit: 'diffuseColor.rgb *= 0.93 + 0.14 * bmN(vBody * 21.0) + 0.05 * bmW * sin(vBody.y * 2100.0);',
  denim: 'float fade = smoothstep(0.35, 1.0, vBodyN.z) * (0.6 + 0.6 * bmN(vBody * 14.0)); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.55 + 0.012, fade * 0.45); diffuseColor.rgb *= 0.9 + 0.2 * bmN(vBody * 60.0);',
  coat: 'diffuseColor.rgb *= 0.95 + 0.1 * bmN(vBody * 240.0) * bmF + 0.05 * (1.0 - bmF);',
  skin: 'float bl = bmN(vBody * 46.0); diffuseColor.rgb *= mix(vec3(1.0), vec3(1.05, 0.93, 0.9), bl * 0.75); diffuseColor.rgb *= 0.96 + 0.07 * bmN(vBody * 300.0);',
  // brows of single hairs, lips, stubble, flushed cheeks: painted in the space of the sculpted head
  face: `float bl = bmN(vBody * 46.0);
diffuseColor.rgb *= mix(vec3(1.0), vec3(1.05, 0.93, 0.9), bl * 0.6) * (0.95 + 0.09 * bmN(vBody * 260.0));
if (vBody.z > 0.02 && vBody.y > 1.5) {
  vec2 fp = vec2(abs(vBody.x), vBody.y);
  float front = smoothstep(0.03, 0.055, vBody.z);
  diffuseColor.rgb *= mix(vec3(1.0), vec3(1.06, 0.8, 0.76), 0.5 * exp(-dot((fp - vec2(0.041, 1.578)) * 52.0, (fp - vec2(0.041, 1.578)) * 52.0)) * front);
  diffuseColor.rgb *= mix(vec3(1.0), vec3(1.05, 0.82, 0.78), 0.45 * exp(-dot((fp - vec2(0.0, 1.581)) * 75.0, (fp - vec2(0.0, 1.581)) * 75.0)) * front);
  diffuseColor.rgb *= mix(vec3(1.0), vec3(0.84, 0.72, 0.72), 0.6 * exp(-dot((fp - vec2(0.031, 1.6085)) * vec2(48.0, 78.0), (fp - vec2(0.031, 1.6085)) * vec2(48.0, 78.0))) * front);
  float t = clamp(fp.x / 0.0235, 0.0, 1.0);
  float lipT = mix(1.5535 - 0.0008 * exp(-fp.x * fp.x / 0.000009), 1.5478, pow(t, 1.7)), lipB = mix(1.5365, 1.546, t * t);
  float lip = smoothstep(-0.0006, 0.0010, lipT - fp.y) * smoothstep(-0.0008, 0.0014, fp.y - lipB) * step(fp.x, 0.0245) * front;
  float fem = step(vMix.w, -0.01);
  vec3 lc = mix(vec3(0.88, 0.7, 0.66), vec3(0.9, 0.52, 0.51), fem) * (0.86 + 0.2 * bmN(vec3(vBody.x * 900.0, vBody.y * 120.0, 0.0)));
  diffuseColor.rgb *= mix(vec3(1.0), lc, lip * 0.9);
  bmLip = lip;
  // shaved beard
  float sh = smoothstep(1.585, 1.566, fp.y + (0.035 - fp.x) * 0.25 * step(fp.x, 0.035)) + smoothstep(0.004, 0.0, abs(fp.y - 1.5605) - 0.004) * step(fp.x, 0.024);
  sh = clamp(sh, 0.0, 1.0) * smoothstep(0.0, 0.02, vBody.z - 0.015) * (1.0 - lip) * smoothstep(1.493, 1.506, fp.y) * max(0.0, vMix.w);
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.6, 0.62, 0.66), sh * (0.35 + 0.65 * mix(0.5, smoothstep(0.45, 0.7, bmN(vBody * 1400.0)), bmF)));
  // brows
  float bt = (fp.x - 0.0085) / 0.0425;
  if (bt > -0.1 && bt < 1.1) {
    float bc = 1.6292 + 0.0052 * sin(clamp(bt, 0.0, 1.0) * 2.35) + fem * 0.0012;
    float bw = mix(0.0040, 0.0010, pow(clamp(bt, 0.0, 1.0), 1.6)) * mix(1.0, 0.66, fem);
    float edge = smoothstep(bw * 1.25, bw * 0.45, abs(fp.y - bc)) * smoothstep(-0.08, 0.06, bt) * smoothstep(1.06, 0.9, bt);
    float ln = bmN(vec3((fp.x * 0.75 - (fp.y - bc) * (1.0 - bt) * 1.6) * 1500.0, (fp.y - bc) * 260.0, 3.0));
    float hair = edge * mix(0.8, smoothstep(0.24, 0.55, ln + edge * 0.28), bmF);
    diffuseColor.rgb = mix(diffuseColor.rgb, vMix.rgb * 0.7 + 0.004, hair * 0.94 * front);
  }
}`,
  eye: `vec3 ec = vBody - vec3(sign(vBody.x) * 0.0315, 1.6105, 0.0718);
if (vAux > 0.5) {
  vec3 ed = normalize(ec); float er = length(ed.xy), ea = atan(ed.y, ed.x);
  vec3 iris = vColor.rgb * (0.55 + 0.75 * bmN(vec3(ea * 9.0, er * 6.0, 1.0)) * smoothstep(0.42, 0.2, er)) * (1.0 + 1.2 * smoothstep(0.26, 0.17, er));
  iris *= 1.0 - 0.75 * smoothstep(0.36, 0.42, er);
  iris = mix(vec3(0.004), iris, smoothstep(0.135, 0.165, er));
  vec3 white = mix(vec3(0.70, 0.66, 0.62), vec3(0.62, 0.36, 0.31), smoothstep(0.6, 0.98, er) * 0.8);
  diffuseColor.rgb = mix(iris, white, smoothstep(0.405, 0.435, er));
  // the lids throw their shadow on the ball
  diffuseColor.rgb *= 0.34 + 0.66 * smoothstep(0.0046, 0.0008, ec.y) * smoothstep(-0.0062, -0.0030, ec.y) * smoothstep(0.0150, 0.0105, abs(ec.x));
} else diffuseColor.rgb = vec3(0.008, 0.006, 0.005);`,
  hair: `float st = bmStrand(vBody);
if (vAux < 0.98) {
  // single hairs break up the hairline
  float cut = bmN(vec3(vBody.x * 900.0, vBody.y * 170.0, vBody.z * 900.0));
  if (cut * 0.16 + 0.008 > vAux && vViewPosition.z < 14.0) discard;
}
diffuseColor.rgb *= mix(0.85, 0.42 + 1.1 * st, bmF * 0.85 + 0.15) * (0.8 + 0.4 * bmN(vBody * 55.0));`,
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
  const aux = kind === 'hair' || kind === 'eye'
  m.onBeforeCompile = (sh, r) => {
    before?.call(m, sh, r)
    sh.uniforms.uBmSunD = shared.uSunDir
    sh.uniforms.uBmSunC = shared.uSunCol
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vBody; varying vec3 vBodyN;${aux ? '\nattribute float aAux; varying float vAux;' : ''}${kind === 'face' ? '\nattribute vec4 aMix; varying vec4 vMix;' : ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvBody = position; vBodyN = normal;${aux ? ' vAux = aAux;' : ''}${kind === 'face' ? ' vMix = aMix;' : ''}`)
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vBody; varying vec3 vBodyN;${aux ? ' varying float vAux;' : ''}${kind === 'face' ? ' varying vec4 vMix;' : ''}
uniform vec3 uBmSunD, uBmSunC;
float bmF = 0.0, bmW = 0.0, bmLip = 0.0;
float bmH(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float bmN(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(bmH(i), bmH(i + vec3(1, 0, 0)), f.x), mix(bmH(i + vec3(0, 1, 0)), bmH(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(bmH(i + vec3(0, 0, 1)), bmH(i + vec3(1, 0, 1)), f.x), mix(bmH(i + vec3(0, 1, 1)), bmH(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
// strands fall away from the crown
float bmStrand(vec3 p) {
  vec3 c = p - vec3(0.004, 1.735, -0.035);
  float a = atan(c.x, c.z), r = length(c.xz);
  float w = bmN(p * 38.0) * 0.5;
  float down = smoothstep(1.70, 1.62, p.y);
  float u = mix(a * 34.0 + w * 5.0, a * 62.0 + w * 4.0, down);
  return bmN(vec3(u * 1.7, mix(r, p.y, down) * 26.0, 1.0)) * 0.6 + bmN(vec3(u * 5.1, mix(r, p.y, down) * 40.0, 7.0)) * 0.4;
}
float bmHt(vec3 p) { return ${HEIGHT[kind]}; }`,
      )
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${kind === 'face' ? 'roughnessFactor = mix(roughnessFactor + 0.1 * bmN(vBody * 70.0) - 0.05, 0.27, bmLip);' : kind === 'hair' ? 'roughnessFactor = 0.36 + 0.3 * bmStrand(vBody);' : ''}`)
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
// the sun behind somebody lights the edge of the outline
{ float bk = max(dot(-normalize(vViewPosition), (viewMatrix * vec4(uBmSunD, 0.0)).xyz), 0.0); outgoingLight += uBmSunC * (diffuseColor.rgb * 0.5 + 0.05) * bmE * bk * bk * 0.45; }
${
  kind === 'skin' || kind === 'face'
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
