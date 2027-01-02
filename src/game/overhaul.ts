/**
 * WorldVisualOverhaul
 * -------------------
 * One central module that layers extra visual fidelity on top of the existing renderer without
 * adding any model or texture file. Everything is shader injection + a few pooled meshes.
 *
 *  1. Procedural detail injection (onBeforeCompile): world-space triplanar micro noise, ground-relative
 *     contact darkening / dust (cheap AO look), wetness + puddles, road wheel tracks and asphalt patches.
 *  2. Aerial perspective: exponential *height* fog + distance tint, patched into three's fog chunks.
 *  3. Post chain: lens pass (speed radial blur, chromatic aberration, anamorphic flare, speed vignette),
 *     optional SMAA, bloom retune. (three r188 no longer ships GTAO/SSAO passes; contact darkening is done in
 *     the material injection above instead of a second geometry pass.) Selective bloom itself is the existing HDR-threshold bloom
 *     (only emissive lamps exceed the threshold) — this module only exposes its tuning.
 *  4. Sun shadow: tightened, texel-snapped follow box (radius is live-adjustable).
 *  5. Fake volumetric light cones for headlights and nearby street lamps, dynamic skid marks,
 *     a live tweak panel (F2) and a small API (`window.__overhaul`).
 *
 * Integration (engine): `this.overhaul = new WorldVisualOverhaul({...host})`, `overhaul.update(dt)` once per
 * frame (after the sky update, before post.render), `overhaul.resize(w,h)`, `overhaul.dispose()`.
 */
import * as THREE from 'three'
import { Bounce } from '../graphics/bounce'
import { seaTexture } from '../graphics/ocean'
import { LAKE_LEVEL, SSR_GLSL, ssrUniforms, ssrWanted } from '../graphics/ssr'
import { Temporal, type Follow } from '../graphics/temporal'
import { Leaves } from './leaves'
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js'
import { SMAAPass } from 'three/examples/jsm/postprocessing/SMAAPass.js'
import { Pass, FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js'
import type { PostFX } from '../graphics/postProcessing'
import { isTouch } from '../graphics'
import { reliefTexture } from '../graphics/surfaces'
import { puddleRoughnessMap, SKY_REFLECTION } from '../graphics/weatherMaterials'
import { shared } from './shared'
import type { SkySystem } from './sky'
import type { Vehicle } from './vehicle'
import type { Heightfield } from './data'

export interface OverhaulHost {
  scene: THREE.Scene
  camera: THREE.PerspectiveCamera
  renderer: THREE.WebGLRenderer
  post: PostFX
  sky: SkySystem
  /** root whose materials receive the procedural injection (terrain, roads, buildings, props) */
  worldRoot: THREE.Object3D
  hf: Heightfield
  /** flat [x,y,z,...] street-lamp head positions */
  lamps: ArrayLike<number>
  player: () => Vehicle
  vehicles: () => Vehicle[]
  quality: () => 'low' | 'medium' | 'high' | 'ultra'
  /** false while in menus / interiors where road effects make no sense */
  active?: () => boolean
  /** height of what one stands on, and whether it is a road or pavement */
  floor?: (x: number, z: number) => number | undefined
  paved?: (x: number, z: number) => boolean
  /** the walker, and whether the player is on foot */
  hero?: () => { x: number; y: number; z: number; yaw: number; move: number } | null
  onFoot?: () => boolean
  /** the eye sits behind the windscreen */
  cabin?: () => boolean
}

export interface OverhaulSettings {
  micro: number // 0..2   procedural micro detail
  dust: number // 0..2   contact darkening + dust
  wet: number // 0..1   manual wetness floor (rain adds on top)
  fog: number // 0.2..6  fog density multiplier
  bloom: number // 0.3..3 bloom strength multiplier
  flare: number // 0..2   anamorphic flare
  rays: number // 0..2   light shafts (god rays)
  blur: number // 0..2   speed radial blur
  lens: number // 0..2   chromatic aberration + speed vignette
  cones: number // 0..2   volumetric cone intensity
  grade: number // 0..2 cinematic grade
  grain: number // 0..2 film grain
  sharp: number // 0..2 sharpening
  haze: number // 0..2 sun in-scatter haze
  skid: boolean
  smaa: boolean
  ao: boolean // depth-based ambient occlusion (high / ultra)
  aoPower: number // 0..2
  panel: boolean
}

const DEFAULTS: OverhaulSettings = { micro: 1, dust: 1, wet: 0, fog: 1, bloom: 1, flare: 0.5, rays: 1, blur: 1, lens: 1, cones: 1, grade: 1, grain: 1, sharp: 1, haze: 1, skid: true, smaa: true, ao: true, aoPower: 1, panel: false }
const STORE = 'ov:settings:v3'

// ---------------------------------------------------------------------------------------------
// shared uniforms (one object -> every patched material reads the same live values)
// ---------------------------------------------------------------------------------------------
const OVU = {
  uOvWet: { value: 0 },
  uOvMicro: { value: 1 },
  uOvDust: { value: 1 },
  uOvSky: { value: new THREE.Color(0.5, 0.6, 0.7) },
  uOvG: { value: new THREE.Vector4(0, 0, 1024, 0) }, // xy centre, z size, w base height
  uOvGT: { value: null as THREE.Texture | null },
  uOvSunDir: { value: new THREE.Vector3(0, 1, 0) },
  uOvSunCol: { value: new THREE.Color(0, 0, 0) },
  uOvBounce: { value: new THREE.Color(0, 0, 0) }, // sunlight thrown back up by the street
  uOvRel: { value: null as THREE.Texture | null },
  uOvPudT: { value: null as THREE.Texture | null },
  uOvLampK: { value: 0 }, // how brightly the street lamps burn
  uRefl: shared.uRefl,
  uSnow: shared.uSnow,
  uOvIn: shared.uIn,
  uOvLake: LAKE_LEVEL,
  uOvTime: shared.uTime,
  uOvSunL: shared.uSunCol,
  uOvSea: { value: null as THREE.Texture | null },
  uCloud: shared.uCloud,
  uSkyCap: shared.uSkyCap,
}

const GLSL_COMMON = /* glsl */ `
varying vec3 vOvW;
`
const GLSL_FRAG_COMMON = /* glsl */ `
varying vec3 vOvW;
uniform float uOvWet, uOvMicro, uOvDust, uSnow, uOvIn;
uniform vec3 uOvSky;
uniform vec4 uOvG;
uniform sampler2D uOvGT, uOvRel, uOvPudT;
uniform vec3 uOvBounce;
uniform float uOvLampK;
#if OV_KIND == 2
uniform vec2 uOvLake; uniform float uOvTime; uniform vec3 uOvSunL; uniform sampler2D uOvSea;
#endif
// a film thinner than light is long: each colour is cancelled at another thickness (nm) and angle
vec3 ovFilm(float t, float c){ return 0.5 + 0.5 * cos(12.566 * 1.45 * t * sqrt(1.0 - (1.0 - c * c) / 2.1) / vec3(650.0, 532.0, 450.0)); }
#ifndef REFL_DECL
#define REFL_DECL
uniform float uRefl, uCloud, uSkyCap;
#endif
// lattice is wrapped first: world coordinates reach tens of thousands and would exhaust float precision (visible as a woven pattern)
float ovHash(vec2 p){ p = mod(p, 289.0); vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float ovVN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(ovHash(i), ovHash(i+vec2(1.,0.)), f.x), mix(ovHash(i+vec2(0.,1.)), ovHash(i+vec2(1.,1.)), f.x), f.y); }
float ovTri(vec3 p, vec3 w){ return ovVN(p.zy)*w.x + ovVN(p.xz)*w.y + ovVN(p.xy)*w.z; }
`
const GLSL_SURFACE = /* glsl */ `
float ovD = length(vOvW - cameraPosition);
float ovLod = 1.0 - smoothstep(70.0, 280.0, ovD);
vec3 ovFn = cross(dFdx(vViewPosition), dFdy(vViewPosition)); // camera-relative: precise far from the origin
ovFn /= max(length(ovFn), 1e-6);
ovFn = (vec4(ovFn, 0.0) * viewMatrix).xyz;
vec3 ovW3 = pow(abs(ovFn), vec3(4.0)); ovW3 /= (ovW3.x + ovW3.y + ovW3.z + 1e-5);
float ovUp = abs(ovFn.y);
float ovN1 = ovTri(vOvW * 1.3, ovW3);
float ovN2 = mix(0.5, ovTri(vOvW * 5.7, ovW3), 1.0 - smoothstep(45.0, 160.0, ovD));
float ovN3 = mix(0.5, ovTri(vOvW * 21.0, ovW3), 1.0 - smoothstep(10.0, 45.0, ovD));
float ovMicro = (ovN1 - 0.5) * 0.16 + (ovN2 - 0.5) * 0.14 + (ovN3 - 0.5) * 0.16 * ovLod;
vec3 ovRel = vec3(0.0);
#if OV_KIND == 0
{
  // plaster relief from three sides, 2 m per tile, plus rain streaks running down the walls
  float ovRk = 1.0 - smoothstep(30.0, 110.0, ovD);
  if (ovRk > 0.0) {
    vec3 rp = vOvW - floor(cameraPosition / 64.0) * 64.0;
    vec4 ra = texture2D(uOvRel, rp.zy * 0.5), rb = texture2D(uOvRel, rp.xz * 0.5), rc = texture2D(uOvRel, rp.xy * 0.5);
    vec2 ga = ra.rg - 0.502, gb = rb.rg - 0.502, gc = rc.rg - 0.502;
    ovRel = (vec3(0.0, ga.y, ga.x) * ovW3.x + vec3(gb.x, 0.0, gb.y) * ovW3.y + vec3(gc.x, gc.y, 0.0) * ovW3.z) * ovRk * uOvMicro;
    float rh = dot(vec3(ra.b, rb.b, rc.b), ovW3);
    diffuseColor.rgb *= 1.0 + (rh - 0.5) * 0.34 * ovRk * uOvMicro;
  }
  // clay tiles on every pitched warm-coloured roof: courses along the slope, barrel rows down it
  float ovTile = smoothstep(0.5, 0.6, ovUp) * (1.0 - smoothstep(0.972, 0.985, ovUp)) * smoothstep(1.35, 1.6, diffuseColor.r / max(diffuseColor.b, 0.001));
  float ovTk = ovTile * (1.0 - smoothstep(25.0, 90.0, ovD));
  if (ovTile > 0.01) {
    vec3 on = ovFn.y < 0.0 ? -ovFn : ovFn;
    vec2 dn = normalize(on.xz + 1e-5);
    vec2 tp = vOvW.xz - floor(cameraPosition.xz / 64.0) * 64.0;
    float tu = dot(tp, vec2(-dn.y, dn.x)) / 0.26, tv = dot(tp, dn) / max(on.y, 0.3) / 0.36;
    float cu = fract(tu), cv = fract(tv);
    float id = ovHash(floor(vec2(tu, tv)) + 91.0);
    diffuseColor.rgb *= mix(1.0, (0.74 + 0.5 * id) * mix(0.55, 1.05, smoothstep(0.0, 0.16, cv)) * (0.72 + 0.4 * sin(cu * 3.14159)), ovTk);
    diffuseColor.rgb *= mix(1.0, 0.86, ovTile * (1.0 - ovTk));
    ovRel = mix(ovRel, vec3(-dn.y, 0.0, dn.x) * -cos(cu * 3.14159) * 0.5 - vec3(dn.x, 0.0, dn.y) * 0.18, ovTk);
  }
  vec2 sq = vec2(vOvW.x + vOvW.z - floor((cameraPosition.x + cameraPosition.z) / 64.0) * 64.0, vOvW.y);
  float st = texture2D(uOvRel, vec2(sq.x * 0.125, sq.y * 0.0625)).a;
  diffuseColor.rgb *= 1.0 - smoothstep(0.5, 0.85, st) * 0.12 * (1.0 - ovUp) * uOvDust * (1.0 - smoothstep(120.0, 320.0, ovD));
}
#endif
#if OV_KIND == 3
  // car paint: orange peel in roughness only, no colour speckle
#else
diffuseColor.rgb *= 1.0 + ovMicro * uOvMicro * (OV_KIND == 2 ? 0.6 : 1.0);
#endif
roughnessFactor = clamp(roughnessFactor + (ovN2 - 0.5) * 0.35 * uOvMicro * ovLod, 0.04, 1.0);

float ovH = 50.0, ovGm = 0.0, ovLamp = 0.0;
{
  vec2 ovq = (vOvW.xz - uOvG.xy) / uOvG.z + 0.5;
  float ovE = max(abs(ovq.x - 0.5), abs(ovq.y - 0.5));
  if (ovE < 0.5) { vec2 ovg = texture2D(uOvGT, ovq).rg; ovLamp = ovg.g; ovH = vOvW.y - (uOvG.w + ovg.r); ovGm = 1.0 - smoothstep(0.40, 0.5, ovE); }
}
#if OV_KIND == 0
  float ovBase = (1.0 - smoothstep(0.0, 3.2, ovH)) * ovGm * (1.0 - ovUp * 0.55);
  diffuseColor.rgb *= 1.0 - ovBase * 0.42 * uOvDust * (0.65 + 0.35 * ovN2);
  float ovDust = smoothstep(0.65, 0.95, ovUp) * ovGm * (1.0 - smoothstep(0.0, 6.0, ovH));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.55, 0.45) * (0.5 + 0.5 * ovN1), ovDust * 0.10 * uOvDust);
#endif

float ovWet = uOvWet;
float ovPud = 0.0, ovOil = 0.0;
vec3 ovGlow = vec3(0.0);
#if OV_KIND < 2
  float ovBlob = 0.42 + 0.3 * texture2D(uOvPudT, vOvW.xz / 17.0).r;
  ovPud = smoothstep(0.65, 0.7, ovBlob + (ovN3 - 0.5) * 0.02) * smoothstep(0.75, 0.95, ovUp) * smoothstep(0.05, 0.5, ovWet) * (1.0 - smoothstep(60.0, 160.0, ovD));
#ifdef WET_ROAD
  ovPud = wrPud; // the road fills its own hollows (weatherMaterials)
#endif
#endif

#if OV_KIND == 1 && defined(USE_MAP)
  {
    float ru = vMapUv.x, rv = vMapUv.y;
    float ovL2 = 1.0 - smoothstep(50.0, 200.0, ovD);
    float lane = fract(ru * 2.0);
    float tr = 1.0 - smoothstep(0.035, 0.085, abs(abs(lane - 0.5) - 0.23));
    tr *= smoothstep(0.02, 0.1, ru) * smoothstep(0.98, 0.9, ru) * ovL2;
    float trk = tr * (0.55 + 0.45 * ovVN(vec2(ru * 34.0, rv * 0.35)));
    float oil = smoothstep(0.78, 0.9, ovVN(vec2(ru * 14.0, rv * 0.18))) * tr;
    // where cars stand and drip, oil floats on the wet road
    { vec2 oc = floor(vOvW.xz / 5.0), of_ = fract(vOvW.xz / 5.0) - 0.25 - 0.5 * vec2(ovHash(oc + 2.3), ovHash(oc + 8.9));
      ovOil = step(0.72, ovHash(oc + 4.1)) * smoothstep(0.17, 0.05, length(of_ * vec2(1.0, 0.7 + 0.5 * ovHash(oc + 1.9))) + (ovVN(vOvW.xz * 2.6) - 0.5) * 0.14) * ovL2 * smoothstep(0.1, 0.5, ovWet); }
    // dry asphalt stays matt: low sun must not turn it into patches of mirror
    roughnessFactor = max(roughnessFactor, mix(0.8, 0.04, smoothstep(0.02, 0.3, ovWet)));
    diffuseColor.rgb *= 1.0 - trk * 0.22 - oil * 0.22;
    roughnessFactor = mix(roughnessFactor, roughnessFactor * mix(0.92, 0.62, ovWet), trk);
    vec2 pc = floor(vOvW.xz / 7.0); vec2 pl = fract(vOvW.xz / 7.0);
    if (ovHash(pc + 3.1) > 0.82) {
      vec2 ctr = vec2(ovHash(pc + 7.7), ovHash(pc + 11.3)) * 0.5 + 0.25;
      vec2 sz = vec2(0.10 + 0.16 * ovHash(pc + 5.5), 0.08 + 0.2 * ovHash(pc + 9.1));
      vec2 dd = abs(pl - ctr) - sz; float m = max(dd.x, dd.y);
      float inside = 1.0 - smoothstep(-0.006, 0.006, m);
      float seam = 1.0 - smoothstep(0.0, 0.012, abs(m));
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * (0.78 + 0.4 * ovHash(pc + 1.7)), inside * 0.9 * ovL2);
      roughnessFactor = mix(roughnessFactor, 0.82, inside * ovL2);
      diffuseColor.rgb *= 1.0 - seam * 0.3 * ovL2;
    }
  }
#endif

#if OV_KIND == 3
  {
    float ovSplash = (1.0 - smoothstep(0.0, 0.85, ovH)) * ovGm;
    float ovDirt = ovSplash * (0.45 + 0.55 * ovN2) * (0.06 + 0.6 * ovWet) * uOvDust; // washed cars: road dirt only in the rain
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.22, 0.18, 0.13), clamp(ovDirt, 0.0, 0.65) * 0.7);
    roughnessFactor = mix(roughnessFactor, 0.75, clamp(ovDirt, 0.0, 0.65));
    float bead = smoothstep(0.62, 0.7, ovTri(vOvW * 38.0, ovW3)) * ovWet * ovUp;
    roughnessFactor = mix(roughnessFactor, 0.03, bead);
  }
#else
diffuseColor.rgb *= mix(1.0, 0.76, ovWet * 0.85);
diffuseColor.rgb *= 1.0 - ovPud * 0.22;
#endif
#if OV_KIND != 3
roughnessFactor = mix(roughnessFactor, roughnessFactor * 0.45 + 0.04, ovWet * 0.7);
#endif
roughnessFactor = mix(roughnessFactor, 0.06, ovPud);
#if OV_KIND == 2
if (uOvLake.y > 0.5) {
  float cD = uOvLake.x - vOvW.y; // metres under water
  // the beach stays dark as far as the waves reach
  float cW = smoothstep(-0.5, -0.15, cD) * (1.0 - smoothstep(60.0, 200.0, ovD));
  diffuseColor.rgb *= 1.0 - 0.38 * cW; roughnessFactor = mix(roughnessFactor, 0.35, cW * 0.7);
  if (cD > 0.0 && ovD < 130.0) {
    // every wave is a lens; where its focus meets the bed a bright line runs over the sand
    vec2 s1 = texture2D(uOvSea, vOvW.xz / 7.1 + uOvTime * 0.011).ba - 0.5, s2 = texture2D(uOvSea, vOvW.zx / 4.3 - uOvTime * 0.017).ba - 0.5;
    float ln = 1.0 - min(abs(s1.x + s2.y) * 5.5, 1.0), l2 = 1.0 - min(abs(s1.y - s2.x) * 5.5, 1.0);
    float ca = ln * ln * ln + l2 * l2 * l2 * 0.7;
    ovGlow = diffuseColor.rgb * uOvSunL * 0.3183 * ca * 1.5 * smoothstep(0.0, 0.35, cD) * exp(-cD * 0.55) * (1.0 - smoothstep(60.0, 130.0, ovD));
    diffuseColor.rgb *= exp(-cD * vec3(0.5, 0.14, 0.11));
  }
}
#endif
#if OV_KIND < 3
if (uSnow > 0.003) {
  // snow settles on whatever faces the sky, in drifts first, and is packed to slush where wheels run
  float sD = ovVN(vOvW.xz * 0.31) * 0.6 + ovN1 * 0.25 + ovN2 * 0.15;
  float sK = smoothstep(0.55, 0.9, ovUp + (ovN2 - 0.5) * 0.25);
  float sEdge = 1.05 - uSnow * 1.25;
  float ovSnow = sK * smoothstep(sEdge, sEdge + 0.3, sD) * mix(1.0, smoothstep(14.0, 30.0, ovD), uOvIn);
  vec3 sCol = vec3(0.80, 0.87, 0.95) * (0.9 + 0.14 * ovN1);
#if OV_KIND == 1 && defined(USE_MAP)
  float sLane = abs(abs(fract(vMapUv.x * 2.0) - 0.5) - 0.23);
  float sRut = (1.0 - smoothstep(0.05, 0.12, sLane + (ovN2 - 0.5) * 0.03)) * smoothstep(0.02, 0.1, vMapUv.x) * smoothstep(0.98, 0.9, vMapUv.x);
  // tread pattern pressed into the ruts
  vec2 sP = (vOvW.xz - floor(cameraPosition.xz / 64.0) * 64.0) * 17.0;
  float sTread = smoothstep(0.35, 0.65, abs(fract(sP.x + sP.y) - 0.5) * 2.0) * smoothstep(0.35, 0.65, abs(fract(sP.x - sP.y) - 0.5) * 2.0) * (1.0 - smoothstep(4.0, 12.0, ovD));
  ovSnow *= 1.0 - sRut * (0.72 + 0.2 * sTread);
  sCol = mix(sCol, vec3(0.42, 0.44, 0.47), 0.35 + 0.3 * sRut);
  ovSnow *= 0.85;
#endif
  diffuseColor.rgb = mix(diffuseColor.rgb, sCol, ovSnow);
  // single crystals flash when the eye passes them
  float sGl = step(0.985, ovHash(floor(vOvW.xz * 60.0) + floor(cameraPosition.xz * 2.0))) * (1.0 - smoothstep(4.0, 18.0, ovD));
  roughnessFactor = mix(roughnessFactor, mix(0.82, 0.12, sGl), ovSnow);
  ovPud *= 1.0 - ovSnow;
}
#endif
`

const patched = new WeakSet<THREE.Material>()

function patchMaterial(m: THREE.MeshStandardMaterial) {
  if (patched.has(m)) return
  patched.add(m)
  for (const t of [m.map, m.normalMap, m.roughnessMap]) if (t && t.anisotropy < 8) t.anisotropy = 8
  const tag = (m.userData.ov as string | undefined) ?? 'world'
  const kind = tag === 'car' ? 3 : tag === 'terrain' ? 2 : tag === 'road' ? 1 : 0
  const prev = m.onBeforeCompile
  const baseKey = m.customProgramCacheKey() // taken before onBeforeCompile is wrapped
  m.onBeforeCompile = (sh, r) => {
    prev.call(m, sh, r)
    if (!sh.vertexShader.includes('#include <project_vertex>') || !sh.fragmentShader.includes('#include <roughnessmap_fragment>')) return
    Object.assign(sh.uniforms, OVU)
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\n' + GLSL_COMMON)
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        { vec4 ow = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          ow = instanceMatrix * ow;
        #endif
          vOvW = (modelMatrix * ow).xyz; }`,
      )
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#define OV_KIND ${kind}\n#define OV_SUN\n#include <common>\n` + GLSL_FRAG_COMMON)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n' + GLSL_SURFACE)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n  normal = normalize(normal + (viewMatrix * vec4((vec3(ovN2, ovN3, ovN1) - 0.5) * 0.05 * uOvMicro * ovLod, 0.0)).xyz - (viewMatrix * vec4(ovRel, 0.0)).xyz * 0.9 * smoothstep(0.3, 0.6, roughnessFactor));`)
      .replace('#include <lights_fragment_maps>', '#ifndef WET_ROAD\n' + SKY_REFLECTION('ovPud * 0.55') + '\n#else\n#include <lights_fragment_maps>\n#endif')
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        { float ovF = pow(1.0 - clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0), 3.0);
          totalEmissiveRadiance += uOvSky * ovPud * (0.03 + 0.1 * ovF) + ovGlow;
          if (ovOil > 0.01) {
            vec3 oF = ovFilm(190.0 + 620.0 * smoothstep(0.0, 1.0, ovOil) + 160.0 * ovN1, clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0));
            totalEmissiveRadiance += max(oF - 0.18, 0.0) * uOvSky * ovOil * (0.16 + 0.5 * ovF);
          }
        #if OV_KIND == 0 || OV_KIND == 3
          totalEmissiveRadiance += diffuseColor.rgb * uOvBounce * (1.0 - 0.75 * ovUp) * exp(-max(ovH, 0.0) / 8.0) * ovGm;
          // light probes: what the lamps of this very street throw on the walls round it
          totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.72, 0.42) * ovLamp * uOvLampK * 0.34 * (1.0 - 0.7 * ovUp) * exp(-max(ovH - 3.0, 0.0) / 5.0) * ovGm;
        #endif
        }`,
      )
  }
  m.customProgramCacheKey = () => baseKey + '|ov' + kind
  m.needsUpdate = true
}

// ---------------------------------------------------------------------------------------------
// aerial-perspective fog (global three.js chunk patch, restored on dispose)
// ---------------------------------------------------------------------------------------------
const chunkBackup: Record<string, string> = {}
function installFogChunks(): boolean {
  const C = THREE.ShaderChunk as unknown as Record<string, string>
  const need = ['fog_pars_vertex', 'fog_vertex', 'fog_pars_fragment', 'fog_fragment']
  if (need.some((k) => !C[k]) || C.fog_fragment.includes('vOvFogP')) return false
  if (!C.fog_fragment.includes('FOG_EXP2') || !C.fog_vertex.includes('mvPosition')) return false
  for (const k of need) chunkBackup[k] = C[k]
  C.fog_pars_vertex = C.fog_pars_vertex.replace('varying float vFogDepth;', 'varying float vFogDepth;\n\tvarying vec3 vOvFogP;')
  C.fog_vertex = C.fog_vertex.replace('vFogDepth = - mvPosition.z;', 'vFogDepth = - mvPosition.z;\n\tvOvFogP = transpose(mat3(viewMatrix)) * mvPosition.xyz;')
  C.fog_pars_fragment = C.fog_pars_fragment.replace('varying float vFogDepth;', 'varying float vFogDepth;\n\tvarying vec3 vOvFogP;\n#ifdef OV_SUN\n\tuniform vec3 uOvSunDir;\n\tuniform vec3 uOvSunCol;\n#endif')
  C.fog_fragment = /* glsl */ `
#ifdef USE_FOG
	#ifdef FOG_EXP2
		float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
		{
			float ovDy = vOvFogP.y;
			float ovB = 0.00085;
			float ovBy = ovB * ovDy;
			float ovInt = abs(ovBy) < 1e-4 ? 1.0 : (1.0 - exp(-ovBy)) / ovBy;
			float ovTau = vFogDepth * 0.000052 * exp(-ovB * (cameraPosition.y - 1080.0)) * ovInt;
			float ovF = 1.0 - exp(-ovTau);
			fogFactor = 1.0 - (1.0 - fogFactor) * (1.0 - ovF);
			// mountains on the horizon keep their shape and shading instead of turning into flat paper cut-outs
			fogFactor *= 1.0 - 0.45 * smoothstep(1100.0, 4500.0, vFogDepth);
			vec3 ovFc = mix(fogColor, fogColor * vec3(0.9, 0.97, 1.1), ovF);
#ifdef OV_SUN
			float ovS = max(dot(normalize(vOvFogP), uOvSunDir), 0.0);
			ovFc += uOvSunCol * (pow(ovS, 8.0) * 0.16 + pow(ovS, 64.0) * 0.45) * fogFactor;
#endif
			gl_FragColor.rgb = mix(gl_FragColor.rgb, ovFc, fogFactor);
		}
	#else
		float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
		gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );
	#endif
#endif
`
  return true
}
function restoreFogChunks() {
  const C = THREE.ShaderChunk as unknown as Record<string, string>
  for (const k of Object.keys(chunkBackup)) {
    C[k] = chunkBackup[k]
    delete chunkBackup[k]
  }
}

// ---------------------------------------------------------------------------------------------
// lens pass: speed radial blur + chromatic aberration + anamorphic flare + speed vignette
// ---------------------------------------------------------------------------------------------
const LensShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uSpeed: { value: 0 },
    uBlur: { value: 1 },
    uLens: { value: 1 },
    uFlare: { value: 1 },
    uRays: { value: 1 },
    uRayLo: { value: 1 },
    uSun: { value: new THREE.Vector2(0.5, 0.5) },
    uSunTint: { value: new THREE.Color(1.0, 0.86, 0.62) },
    uRayTaps: { value: 20 },
    tStreak: { value: null as THREE.Texture | null },
    uAspect: { value: 1 },
    uTexel: { value: new THREE.Vector2(1 / 1280, 1 / 720) },
  },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; uniform sampler2D tStreak; uniform float uSpeed, uBlur, uLens, uFlare, uAspect, uRays, uRayLo; uniform int uRayTaps; uniform vec2 uSun; uniform vec3 uSunTint; uniform vec2 uTexel;
    varying vec2 vUv;
    float lum(vec3 c){ return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
    // HDR buffers can hold Inf/NaN (overflowed highlights): one bad texel must not smear black across the frame
    vec3 safe(vec3 v){ return (v.r >= 0.0 && v.g >= 0.0 && v.b >= 0.0 && v.r < 48.0 && v.g < 48.0 && v.b < 48.0) ? v : (v.r != v.r || v.g != v.g || v.b != v.b) ? vec3(0.0) : clamp(v, 0.0, 48.0); }
    void main(){
      vec2 c = vUv - 0.5; float r = length(c * vec2(uAspect, 1.0));
      float sp = uSpeed;
      float ca = (0.00015 + sp * 0.0022) * uLens * r * r * 4.0;
      float bl = sp * 0.045 * uBlur * smoothstep(0.12, 0.85, r);
      vec3 col;
      if (bl > 0.0004) {
        col = vec3(0.0);
        for (int i = 0; i < 6; i++) {
          float t = float(i) / 5.0;
          vec2 p = vUv - c * bl * t;
          col.r += texture2D(tDiffuse, p - c * ca).r;
          col.g += texture2D(tDiffuse, p).g;
          col.b += texture2D(tDiffuse, p + c * ca).b;
        }
        col /= 6.0;
      } else {
        col = vec3(texture2D(tDiffuse, vUv - c * ca).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv + c * ca).b);
      }
      if (uFlare > 0.001) {
        // anamorphic streaks: the bloom keeps a picture of the bright lights that is blurred sideways only; it is laid out wide here
        vec3 fl = vec3(0.0);
        for (int k = 1; k <= 7; k++) {
          float fk = float(k), o = fk * 0.022 / uAspect;
          vec3 a = safe(texture2D(tStreak, vUv + vec2(o, 0.0)).rgb), b = safe(texture2D(tStreak, vUv - vec2(o, 0.0)).rgb);
          fl += (max(a - 0.12, 0.0) + max(b - 0.12, 0.0)) * exp(-fk * 0.42);
        }
        col += min(fl * vec3(0.34, 0.55, 1.0) * uFlare, vec3(0.35));
      }
      if (uRays > 0.002 && uRayTaps > 0) {
        // light shafts: march from this pixel toward the sun, gathering bright sky that is not blocked by buildings or trees
        vec2 d = (uSun - vUv); float dl = length(d * vec2(uAspect, 1.0));
        vec2 stp = d / float(uRayTaps) * 0.92;
        vec2 p = vUv; float dec = 1.0; vec3 acc = vec3(0.0);
        for (int i = 0; i < 28; i++) {
          if (i >= uRayTaps) break;
          p += stp;
          vec3 sm = safe(texture2D(tDiffuse, p).rgb);
          float l = lum(sm);
          acc += min(sm, vec3(3.0)) * smoothstep(uRayLo, uRayLo * 2.5, l) * dec;
          dec *= 0.94;
        }
        float fall = exp(-dl * 1.6);
        col += min(acc / float(uRayTaps) * uSunTint * uRays * fall * 0.15, vec3(0.13));
      }
      // the lens is sharpest in the middle and goes a touch soft towards the corners
      float soft = smoothstep(0.55, 1.1, r) * 0.7 * uLens;
      if (soft > 0.05) {
        vec2 q = uTexel * soft;
        col = col * 0.4 + (texture2D(tDiffuse, vUv + q).rgb + texture2D(tDiffuse, vUv - q).rgb + texture2D(tDiffuse, vUv + vec2(q.x, -q.y)).rgb + texture2D(tDiffuse, vUv + vec2(-q.x, q.y)).rgb) * 0.15;
      }
      col *= 1.0 - sp * 0.20 * uLens * smoothstep(0.35, 0.95, r);
      gl_FragColor = vec4(col, 1.0);
    }`,
}

const FinalShader = {
  uniforms: { tDiffuse: { value: null as THREE.Texture | null }, uGrade: { value: 1 }, uGrain: { value: 1 }, uSharp: { value: 1 }, uAA: { value: 1 }, uTime: { value: 0 }, uTexel: { value: new THREE.Vector2(1 / 1280, 1 / 720) } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; uniform float uGrade, uGrain, uSharp, uAA, uTime; uniform vec2 uTexel; varying vec2 vUv;
    float h21(vec2 p){ p = fract(p * vec2(233.34, 851.73)); p += dot(p, p + 23.45); return fract(p.x * p.y); }
    // Catmull-Rom in five reads: a picture drawn smaller than the screen keeps clean edges instead of showing its pixels
    vec3 fetch(vec2 uv){
      vec2 sp = uv / uTexel, c1 = floor(sp - 0.5) + 0.5, f = sp - c1;
      vec2 w0 = f * (-0.5 + f * (1.0 - 0.5 * f)), w1 = 1.0 + f * f * (-2.5 + 1.5 * f), w2 = f * (0.5 + f * (2.0 - 1.5 * f)), w3 = f * f * (-0.5 + 0.5 * f);
      vec2 w12 = w1 + w2, a = (c1 - 1.0) * uTexel, b = (c1 + w2 / w12) * uTexel, d = (c1 + 2.0) * uTexel;
      vec4 r = vec4(texture2D(tDiffuse, b).rgb, 1.0) * w12.x * w12.y;
      r += vec4(texture2D(tDiffuse, vec2(b.x, a.y)).rgb, 1.0) * w12.x * w0.y;
      r += vec4(texture2D(tDiffuse, vec2(a.x, b.y)).rgb, 1.0) * w0.x * w12.y;
      r += vec4(texture2D(tDiffuse, vec2(d.x, b.y)).rgb, 1.0) * w3.x * w12.y;
      r += vec4(texture2D(tDiffuse, vec2(b.x, d.y)).rgb, 1.0) * w12.x * w3.y;
      return max(r.rgb / r.a, 0.0);
    }
    void main(){
      vec3 c = fetch(vUv);
      vec3 n = texture2D(tDiffuse, vUv + vec2(0.0, uTexel.y)).rgb, s = texture2D(tDiffuse, vUv - vec2(0.0, uTexel.y)).rgb;
      vec3 e = texture2D(tDiffuse, vUv + vec2(uTexel.x, 0.0)).rgb, w = texture2D(tDiffuse, vUv - vec2(uTexel.x, 0.0)).rgb;
      // stair steps along a strong edge are smoothed in the direction of the edge (stands in for SMAA on medium)
      vec3 lw = vec3(0.3, 0.59, 0.11);
      float ln = dot(n, lw), ls = dot(s, lw), le = dot(e, lw), lW = dot(w, lw), lc = dot(c, lw);
      float hi = max(lc, max(max(ln, ls), max(le, lW))), lo = min(lc, min(min(ln, ls), min(le, lW)));
      float edge = uAA * smoothstep(0.06, 0.16, (hi - lo) / (hi + 0.08));
      if (edge > 0.01) {
        vec2 gd = vec2(ln - ls, lW - le);
        vec2 dr = gd / max(max(abs(gd.x), abs(gd.y)), 1e-4) * uTexel;
        vec3 al = 0.5 * (texture2D(tDiffuse, vUv + dr * 0.5).rgb + texture2D(tDiffuse, vUv - dr * 0.5).rgb);
        vec3 a2 = al * 0.5 + 0.25 * (texture2D(tDiffuse, vUv + dr * 1.4).rgb + texture2D(tDiffuse, vUv - dr * 1.4).rgb);
        float l2 = dot(a2, lw);
        c = mix(c, l2 < lo || l2 > hi ? al : a2, edge * 0.8);
      }
      vec3 mn = min(min(n, s), min(e, w)), mx = max(max(n, s), max(e, w));
      vec3 sh = clamp(c + (c * 4.0 - n - s - e - w) * 0.11 * uSharp * (1.0 - 0.7 * edge), min(mn, c) - 0.015, max(mx, c) + 0.015);
      c = max(sh, 0.0);
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      vec3 g = c;
      // vibrance: dull colours gain the most, strong ones and skin hardly change
      float sat = max(g.r, max(g.g, g.b)) - min(g.r, min(g.g, g.b));
      g = mix(vec3(l), g, 1.0 + (0.32 - 0.3 * smoothstep(0.1, 0.6, sat)) * uGrade);
      g = mix(g, g * g * (3.0 - 2.0 * g), 0.22 * uGrade);
      g *= 1.0 + 0.05 * uGrade;
      g += vec3(-0.004, 0.0, 0.006) * uGrade * (1.0 - smoothstep(0.0, 0.4, l));
      g *= mix(vec3(1.0), vec3(1.025, 1.0, 0.965), smoothstep(0.5, 1.0, l) * uGrade);
      c = clamp(g, 0.0, 1.0);
      // film grain as fine as the screen, only just there and mostly in the middle tones; one step of dither keeps the sky free of bands
      float gl = dot(c, vec3(0.3, 0.59, 0.11));
      float g1 = h21(gl_FragCoord.xy * 0.0131 + fract(uTime * 7.13)), g2 = h21(gl_FragCoord.yx * 0.0173 + fract(uTime * 5.71) + 3.1);
      c += (g1 + g2 - 1.0) * (1.0 / 255.0 + uGrain * 0.022 * sqrt(clamp(gl, 0.0, 1.0)) * (1.0 - 0.6 * gl));
      gl_FragColor = vec4(c, 1.0);
    }`,
}


// ---------------------------------------------------------------------------------------------
// screen-space ambient occlusion (hemisphere SSAO on the MSAA-resolved depth texture, bilateral blur)
// ---------------------------------------------------------------------------------------------
const AO_VERT = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`
const AO_DEPTH = /* glsl */ `
  uniform sampler2D tDepth; uniform mat4 uProj, uProjInv; uniform float uReversed;
  vec3 ovVP(vec2 uv){ float d = textureLod(tDepth, uv, 0.0).r; float z = uReversed > 0.5 ? d : d * 2.0 - 1.0; vec4 p = uProjInv * vec4(uv * 2.0 - 1.0, z, 1.0); return p.xyz / p.w; }
  bool ovSky(vec2 uv){ float d = textureLod(tDepth, uv, 0.0).r; return uReversed > 0.5 ? d <= 1e-7 : d >= 0.99999; }
`
class AOPass extends Pass {
  private aoRT: THREE.WebGLRenderTarget
  private tmpRT: THREE.WebGLRenderTarget
  private aoMat: THREE.ShaderMaterial
  private blurMat: THREE.ShaderMaterial
  private compMat: THREE.ShaderMaterial
  private quad = new FullScreenQuad()
  radius = 1.3
  power = 1
  samples = 12
  /** strength of the contact shadows of the sun, 0 at night and under clouds */
  sun = 0
  /** puddles and the lake mirror the scene */
  mirror = true
  /** samples of the light that bounces between surfaces, 0 = off */
  gi = 0
  bounce: Bounce | null = null
  temporal: Temporal | null = null
  /** rain on the glass in front of the eye: amount, 1 behind a windscreen, seconds */
  readonly drops = new THREE.Vector3()
  private cur: THREE.WebGLRenderTarget | null = null
  private cur2: THREE.WebGLRenderTarget | null = null
  private glass: THREE.ShaderMaterial | null = null
  private w = 2
  private h = 2
  constructor(private camera: THREE.PerspectiveCamera, private scale: number, w: number, h: number) {
    super()
    this.w = w
    this.h = h
    const mk = () => new THREE.WebGLRenderTarget(Math.max(2, Math.floor(w * scale)), Math.max(2, Math.floor(h * scale)), { type: THREE.UnsignedByteType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false })
    this.aoRT = mk()
    this.tmpRT = mk()
    const common = { tDepth: { value: null as THREE.Texture | null }, uProj: { value: new THREE.Matrix4() }, uProjInv: { value: new THREE.Matrix4() }, uReversed: { value: 0 } }
    this.aoMat = new THREE.ShaderMaterial({
      uniforms: { ...common, uRes: { value: new THREE.Vector2(w, h) }, uRadius: { value: 1.3 }, uN: { value: 12 }, uSunV: { value: new THREE.Vector3() }, uSunK: { value: 0 } },
      vertexShader: AO_VERT,
      fragmentShader: /* glsl */ `
        ${AO_DEPTH}
        uniform vec2 uRes; uniform float uRadius, uSunK; uniform vec3 uSunV; uniform int uN; varying vec2 vUv;
        float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
        // screen-space contact shadow: a short walk towards the sun finds what the shadow map is too coarse for
        float contact(vec3 P, vec3 N){
          float far = -P.z;
          if (uSunK <= 0.0 || far > 45.0 || dot(N, uSunV) < 0.05) return 1.0;
          float len = 0.35 + far * 0.012, j = ign(gl_FragCoord.xy + 17.0);
          vec3 O = P + N * (0.012 + far * 0.0016);
          for (int i = 0; i < 9; i++) {
            float s = (float(i) + j) / 9.0;
            vec3 S = O + uSunV * len * s * s;
            vec4 c = uProj * vec4(S, 1.0); vec2 uv = c.xy / c.w * 0.5 + 0.5;
            if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) break;
            float dz = ovVP(uv).z - S.z;
            if (dz > 0.008 + far * 0.0016 && dz < 0.22 + far * 0.01) return smoothstep(0.55, 1.0, s) * (1.0 - smoothstep(30.0, 45.0, far)) + smoothstep(30.0, 45.0, far);
          }
          return 1.0;
        }
        void main(){
          if (ovSky(vUv)) { gl_FragColor = vec4(1.0); return; }
          vec3 P = ovVP(vUv); vec2 t = 1.0 / uRes;
          vec3 Pr = ovVP(vUv + vec2(t.x, 0.0)), Pl = ovVP(vUv - vec2(t.x, 0.0)), Pu = ovVP(vUv + vec2(0.0, t.y)), Pd = ovVP(vUv - vec2(0.0, t.y));
          vec3 dx = abs(Pr.z - P.z) < abs(P.z - Pl.z) ? Pr - P : P - Pl;
          vec3 dy = abs(Pu.z - P.z) < abs(P.z - Pd.z) ? Pu - P : P - Pd;
          vec3 N = normalize(cross(dx, dy));
          if (dot(N, -P) < 0.0) N = -N;
          vec3 T = normalize(abs(N.y) < 0.9 ? cross(N, vec3(0.0, 1.0, 0.0)) : cross(N, vec3(1.0, 0.0, 0.0)));
          vec3 B = cross(N, T);
          float ang = ign(gl_FragCoord.xy) * 6.2831853;
          float rad = uRadius * (0.6 + 0.4 * smoothstep(2.0, 40.0, -P.z));
          float bias = 0.04 + 0.0025 * (-P.z);
          float occ = 0.0;
          for (int i = 0; i < 32; i++) {
            if (i >= uN) break;
            float fi = (float(i) + 0.5) / float(uN);
            float a = ang + float(i) * 2.399963;
            float r = sqrt(fi);
            vec3 L = vec3(cos(a) * r, sin(a) * r, sqrt(max(1.0 - fi, 0.02)));
            float sc = mix(0.12, 1.0, fi * fi);
            vec3 S = P + (T * L.x + B * L.y + N * L.z) * rad * sc;
            vec4 c = uProj * vec4(S, 1.0);
            vec2 uv = c.xy / c.w * 0.5 + 0.5;
            if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0 || ovSky(uv)) continue;
            float z = ovVP(uv).z;
            float rc = smoothstep(0.0, 1.0, rad / max(abs(P.z - z), 1e-3));
            occ += (z >= S.z + bias ? 1.0 : 0.0) * rc;
          }
          float ao = 1.0 - occ / float(uN);
          gl_FragColor = vec4(ao, contact(P, N), 1.0, 1.0);
        }`,
      depthTest: false,
      depthWrite: false,
    })
    this.blurMat = new THREE.ShaderMaterial({
      uniforms: { ...common, tAO: { value: null as THREE.Texture | null }, uDir: { value: new THREE.Vector2(1, 0) } },
      vertexShader: AO_VERT,
      fragmentShader: /* glsl */ `
        ${AO_DEPTH}
        uniform sampler2D tAO; uniform vec2 uDir; varying vec2 vUv;
        void main(){
          if (ovSky(vUv)) { gl_FragColor = vec4(1.0); return; }
          float z0 = ovVP(vUv).z; vec2 sum = vec2(0.0); float ws = 0.0;
          for (int i = -4; i <= 4; i++) {
            vec2 uv = vUv + uDir * float(i);
            float z = ovVP(uv).z;
            float w = exp(-float(i * i) * 0.12) * exp(-abs(z - z0) / (0.03 * abs(z0) + 0.06));
            sum += textureLod(tAO, uv, 0.0).rg * w; ws += w;
          }
          gl_FragColor = vec4(sum / max(ws, 1e-4), 1.0, 1.0);
        }`,
      depthTest: false,
      depthWrite: false,
    })
    this.compMat = new THREE.ShaderMaterial({
      uniforms: { ...common, tDiffuse: { value: null as THREE.Texture | null }, tAO: { value: null as THREE.Texture | null }, uPower: { value: 1 }, uSunK: { value: 0 }, tGi: { value: null as THREE.Texture | null }, uGi: { value: 0 }, ...ssrUniforms() },
      vertexShader: AO_VERT,
      fragmentShader: /* glsl */ `
        ${AO_DEPTH}
        uniform sampler2D tDiffuse, tAO, tGi; uniform float uPower, uSunK, uGi; varying vec2 vUv;
        ${SSR_GLSL}
        void main(){
          vec4 c = texture2D(tDiffuse, vUv);
          if (!ovSky(vUv)) {
            // distance softens: far streets lose their hard pixels
            float fz = -ovVP(vUv).z;
            float cr = smoothstep(120.0, 700.0, fz) * 1.5;
            if (cr > 0.05) {
              vec2 px = cr / vec2(textureSize(tDiffuse, 0));
              vec3 b = c.rgb; float bw = 1.0;
              for (int i = 0; i < 6; i++) {
                float a = float(i) * 1.0472;
                vec2 uv = vUv + vec2(cos(a), sin(a)) * px;
                float w = step(100.0, -ovVP(uv).z); // never pull a near edge into the blur
                b += min(texture2D(tDiffuse, uv).rgb, vec3(4.0)) * w; bw += w;
              }
              c.rgb = b / bw;
            }
            vec2 aoc = texture2D(tAO, vUv).rg; float ao = aoc.r;
            float dist = -ovVP(vUv).z;
            float lum = dot(c.rgb, vec3(0.2126, 0.7152, 0.0722));
            float k = uPower * (1.0 - smoothstep(80.0, 260.0, dist)) * (1.0 - 0.55 * smoothstep(1.5, 6.0, lum));
            c.rgb *= mix(1.0, ao * ao, clamp(k, 0.0, 1.0));
            c.rgb *= 1.0 - (1.0 - aoc.g) * 0.5 * uSunK;
            if (uGi > 0.0) {
              // the picture holds no albedo; what a surface swallows is guessed from its own colour
              float mx = max(c.r, max(c.g, c.b));
              vec3 alb = mix(vec3(0.22), c.rgb / (mx + 1e-4) * 0.5, smoothstep(0.0, 0.05, mx));
              c.rgb += alb * texture2D(tGi, vUv).rgb * uGi;
            }
            if (uSsr > 0.5) c.rgb = ssr(c.rgb, c.a, tDiffuse, vUv, ovVP(vUv));
          }
          gl_FragColor = vec4(c.rgb, 1.0);
        }`,
      depthTest: false,
      depthWrite: false,
    })
  }
  setSize(w: number, h: number) {
    const W = Math.max(2, Math.floor(w * this.scale)),
      H = Math.max(2, Math.floor(h * this.scale))
    this.aoRT.setSize(W, H)
    this.tmpRT.setSize(W, H)
    this.aoMat.uniforms.uRes.value.set(W, H)
    this.w = w
    this.h = h
    this.cur?.setSize(w, h)
    this.cur2?.setSize(w, h)
    this.bounce?.setSize(w, h)
    this.temporal?.setSize(w, h)
  }
  private glassMat() {
    return (this.glass ??= new THREE.ShaderMaterial({
      uniforms: { tDiffuse: { value: null }, tDepth: { value: null }, uProjInv: { value: new THREE.Matrix4() }, uProj: { value: new THREE.Matrix4() }, uReversed: { value: 0 }, uDrop: { value: this.drops }, uAspect: { value: 1 } },
      vertexShader: AO_VERT,
      fragmentShader: /* glsl */ `
        ${AO_DEPTH}
        uniform sampler2D tDiffuse; uniform vec3 uDrop; uniform float uAspect; varying vec2 vUv;
        vec3 h3(vec2 p){ vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yxz + 33.33); return fract((q.xxy + q.yzz) * q.zyx); }
        // one layer of drops: a few in every cell run down in jerks and leave small ones behind. xy = tilt of the water, z = how wet
        vec3 run(vec2 uv, float t, float amt){
          vec2 g = vec2(9.0, 2.2); uv.y += t * 0.11;
          float col = floor(uv.x * g.x); uv.y += h3(vec2(col, 7.0)).x;
          vec2 id = floor(uv * g), st = fract(uv * g) - vec2(0.5, 0.0); vec3 n = h3(id);
          if (n.z > amt) return vec3(0.0);
          float wob = sin(uv.y * 17.0 + n.y * 6.0) * 0.12, x = (n.x - 0.5) * 0.6 + wob * (0.5 - abs(n.x - 0.5));
          float ti = fract(t * 0.23 + n.z * 9.0), y = smoothstep(0.0, 0.82, ti) * smoothstep(1.0, 0.82, ti); y = (y - 0.5) * 0.84 + 0.5;
          vec2 a = g.yx / g.y; vec2 d = (st - vec2(x, y)) * a; float r = 0.30 + 0.16 * n.x;
          float m = smoothstep(r, 0.0, length(d));
          float tail = smoothstep(r * 0.55, 0.0, abs(d.x)) * smoothstep(y - 0.02, y + 0.06, st.y) * smoothstep(1.0, y, st.y);
          float yy = fract(uv.y * 11.0) - 0.5; vec2 q = vec2(d.x, yy * 0.34); float sm = smoothstep(0.15, 0.0, length(q)) * tail;
          return vec3(d * m * 1.5 + q * sm * 1.8, max(m, max(sm, tail * 0.25)));
        }
        vec3 still(vec2 uv, float t, float amt, float sc){
          uv *= sc; vec2 id = floor(uv); vec3 n = h3(id + sc); vec2 d = fract(uv) - 0.5 - (n.xy - 0.5) * 0.6;
          float life = fract(t * (0.05 + 0.05 * n.x) + n.z), a = step(fract(n.z * 13.7), amt) * smoothstep(0.0, 0.05, life) * smoothstep(1.0, 0.4, life);
          float r = 0.12 + 0.24 * n.y * n.y; float m = smoothstep(r, r * 0.35, length(d)) * a;
          return vec3(d / r * m * 0.5, m);
        }
        void main(){
          vec2 p = vec2(vUv.x * uAspect, vUv.y); float t = uDrop.z, cab = uDrop.y, amt = uDrop.x;
          // behind a windscreen only what lies outside the car is seen through the water
          float outside = cab > 0.5 ? (ovSky(vUv) ? 1.0 : smoothstep(1.3, 2.2, -ovVP(vUv).z)) : 1.0;
          if (cab > 0.5) {
            // the wiper has just passed: no water for a moment, then it gathers again
            vec2 w = p - vec2(uAspect * 0.36, -0.12); float a = atan(w.y, w.x), reach = 1.0 - smoothstep(1.02, 1.06, length(w));
            float ph = mod(t * 2.5, 6.2831853), x = clamp((a - 0.28) / 2.3, 0.0, 1.0), th = acos(1.0 - 2.0 * x);
            float since = min(mod(ph - th, 6.2831853), mod(ph - 6.2831853 + th, 6.2831853)) / 6.2831853;
            amt *= mix(1.0, smoothstep(0.02, 0.55, since), reach);
          }
          amt *= outside;
          vec3 w = vec3(0.0);
          if (amt > 0.02) {
            if (cab > 0.5) w += run(p * 1.1, t, amt * 0.9) + run(p * 1.9 + 3.7, t * 1.1, amt * 0.7) + still(p, t, amt, 26.0) + still(p + 5.0, t, amt, 48.0) * 0.8;
            else w += still(p, t * 2.0, amt * 0.16, 7.0) + still(p + 2.3, t * 2.0, amt * 0.2, 13.0);
          }
          float m = clamp(w.z, 0.0, 1.0);
          // a drop is a lens: it shows the street behind it small and upside down
          vec2 o = -w.xy * (cab > 0.5 ? 0.16 : 0.11) * vec2(1.0 / uAspect, 1.0);
          vec3 c = texture2D(tDiffuse, clamp(vUv + o, 0.001, 0.999)).rgb;
          c *= 1.0 - 0.28 * smoothstep(0.35, 0.95, length(w.xy) * 1.6) * m;
          c += min(c, vec3(1.0)) * 0.10 * m;
          gl_FragColor = vec4(c, 1.0);
        }`,
      depthTest: false,
      depthWrite: false,
    }))
  }
  render(renderer: THREE.WebGLRenderer, writeBuffer: THREE.WebGLRenderTarget, readBuffer: THREE.WebGLRenderTarget) {
    const depth = readBuffer.depthTexture
    if (!depth) {
      // no depth available: pass the image through untouched
      this.compMat.uniforms.tDiffuse.value = readBuffer.texture
    }
    const rev = (renderer.capabilities as unknown as { reversedDepthBuffer?: boolean }).reversedDepthBuffer ? 1 : 0
    for (const m of [this.aoMat, this.blurMat, this.compMat]) {
      m.uniforms.tDepth.value = depth
      m.uniforms.uProj.value.copy(this.camera.projectionMatrix)
      m.uniforms.uProjInv.value.copy(this.camera.projectionMatrixInverse)
      m.uniforms.uReversed.value = rev
    }
    if (depth) {
      this.aoMat.uniforms.uRadius.value = this.radius
      this.aoMat.uniforms.uN.value = this.samples
      this.aoMat.uniforms.uSunV.value.copy(shared.uSunDir.value).transformDirection(this.camera.matrixWorldInverse)
      this.aoMat.uniforms.uSunK.value = this.sun
      const draw = (mat: THREE.ShaderMaterial, target: THREE.WebGLRenderTarget | null) => {
        this.quad.material = mat
        renderer.setRenderTarget(target)
        this.quad.render(renderer)
      }
      draw(this.aoMat, this.aoRT)
      this.blurMat.uniforms.tAO.value = this.aoRT.texture
      this.blurMat.uniforms.uDir.value.set(1 / this.aoRT.width, 0)
      draw(this.blurMat, this.tmpRT)
      this.blurMat.uniforms.tAO.value = this.tmpRT.texture
      this.blurMat.uniforms.uDir.value.set(0, 1 / this.aoRT.height)
      draw(this.blurMat, this.aoRT)
      this.compMat.uniforms.tAO.value = this.aoRT.texture
      if (this.gi) {
        this.bounce ??= new Bounce(this.w, this.h, Math.min(0.3, 760 / this.w))
        this.compMat.uniforms.tGi.value = this.bounce.render(renderer, readBuffer.texture, depth, this.camera, rev, this.gi)
      }
    }
    this.compMat.uniforms.uGi.value = depth && this.gi ? 1.5 : 0
    this.compMat.uniforms.tDiffuse.value = readBuffer.texture
    this.compMat.uniforms.uPower.value = depth ? this.power : 0
    this.compMat.uniforms.uSunK.value = depth ? this.sun : 0
    this.compMat.uniforms.uSsr.value = depth && this.mirror && ssrWanted() ? 1 : 0
    this.compMat.uniforms.uSsrWorld.value.copy(this.camera.matrixWorld)
    this.quad.material = this.compMat
    const end = this.renderToScreen ? null : writeBuffer
    const mk = () => new THREE.WebGLRenderTarget(this.w, this.h, { type: THREE.HalfFloatType, depthBuffer: false })
    const wet = !!depth && this.drops.x > 0.02
    renderer.setRenderTarget(depth && (this.temporal || wet) ? (this.cur ??= mk()) : end)
    if (this.clear) renderer.clear()
    this.quad.render(renderer)
    if (!depth) return
    if (this.temporal) this.temporal.render(renderer, this.cur!.texture, depth, this.camera, rev, wet ? (this.cur2 ??= mk()) : end)
    if (wet) {
      const g = this.glassMat(),
        u = g.uniforms
      u.tDiffuse.value = (this.temporal ? this.cur2! : this.cur!).texture
      u.tDepth.value = depth
      u.uProjInv.value.copy(this.camera.projectionMatrixInverse)
      u.uReversed.value = rev
      u.uAspect.value = this.w / this.h
      this.quad.material = g
      renderer.setRenderTarget(end)
      this.quad.render(renderer)
    }
  }
  dispose() {
    this.aoRT.dispose()
    this.tmpRT.dispose()
    this.aoMat.dispose()
    this.blurMat.dispose()
    this.compMat.dispose()
    this.quad.dispose()
    for (const t of [this.cur, this.cur2, this.glass, this.bounce, this.temporal]) t?.dispose()
  }
}

// ---------------------------------------------------------------------------------------------
// volumetric cone material (additive, fresnel faded, distance falloff)
// ---------------------------------------------------------------------------------------------
function coneMaterial(axis: THREE.Vector3, len: number, color: string): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { uI: { value: 0 }, uLen: { value: len }, uAxis: { value: axis }, uCol: { value: new THREE.Color(color) }, uTime: { value: 0 } },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    fog: false,
    vertexShader: `
      #ifdef USE_INSTANCING
      #endif
      uniform vec3 uAxis; uniform float uLen; varying float vT; varying vec3 vN; varying vec3 vV;
      void main(){
        vT = clamp(dot(position, uAxis) / uLen, 0.0, 1.0);
        vec3 nn = normal;
        #ifdef USE_INSTANCING
          mat4 im = modelViewMatrix * instanceMatrix;
        #else
          mat4 im = modelViewMatrix;
        #endif
        vec4 mv = im * vec4(position, 1.0);
        vN = normalize(mat3(im) * nn); vV = -mv.xyz;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      uniform float uI, uTime; uniform vec3 uCol; varying float vT; varying vec3 vN; varying vec3 vV;
      void main(){
        float d = abs(dot(vN, vV)) / max(length(vN) * length(vV), 1e-4);
        float f = d * sqrt(d);
        float om = clamp(1.0 - vT, 0.0, 1.0);
        float fall = om * sqrt(om) * smoothstep(0.0, 0.05, vT) * smoothstep(0.0, 0.12, om);
        float a = uI * f * fall * (0.9 + 0.1 * sin(uTime * 3.0 + vT * 9.0));
        a = (a > 0.0 && a < 8.0) ? a : 0.0;
        gl_FragColor = vec4(uCol * a, 1.0);
      }`,
  })
}

interface ConeSet {
  cones: THREE.Mesh[]
}

// ---------------------------------------------------------------------------------------------
// ground height field (relative height of a fragment above terrain, for contact darkening)
// ---------------------------------------------------------------------------------------------
class GroundField {
  readonly N = 128
  readonly size = 1024
  private tex: THREE.DataTexture
  private f32: Float32Array | null
  private f16: Uint16Array | null
  cx = Infinity
  cz = Infinity
  constructor(private hf: Heightfield, floatLinear: boolean, private lamps: ArrayLike<number>) {
    const n = this.N * this.N
    if (floatLinear) {
      this.f32 = new Float32Array(n * 2)
      this.f16 = null
      this.tex = new THREE.DataTexture(this.f32, this.N, this.N, THREE.RGFormat, THREE.FloatType)
    } else {
      this.f32 = null
      this.f16 = new Uint16Array(n * 2)
      this.tex = new THREE.DataTexture(this.f16, this.N, this.N, THREE.RGFormat, THREE.HalfFloatType)
    }
    this.tex.minFilter = this.tex.magFilter = THREE.LinearFilter
    this.tex.wrapS = this.tex.wrapT = THREE.ClampToEdgeWrapping
    this.tex.generateMipmaps = false
  }
  get texture() {
    return this.tex
  }
  /** one probe every eight metres: how much light of street lamps arrives there */
  private lampLight() {
    const N = this.N,
      g = new Float32Array(N * N),
      s = (N - 1) / this.size,
      P = this.lamps
    for (let k = 0; k + 2 < P.length; k += 3) {
      const u = ((P[k] - this.cx) / this.size + 0.5) * (N - 1),
        v = ((P[k + 2] - this.cz) / this.size + 0.5) * (N - 1)
      if (u < -3 || v < -3 || u > N + 2 || v > N + 2) continue
      for (let j = Math.max(0, Math.ceil(v - 3)); j <= Math.min(N - 1, v + 3); j++)
        for (let i = Math.max(0, Math.ceil(u - 3)); i <= Math.min(N - 1, u + 3); i++) {
          const d2 = ((i - u) ** 2 + (j - v) ** 2) / (s * s)
          g[j * N + i] += Math.exp(-d2 / 160)
        }
    }
    return g
  }
  /** re-bakes when the focus moved far enough; returns true on rebake */
  update(x: number, z: number): boolean {
    if (Math.hypot(x - this.cx, z - this.cz) < 90) return false
    this.cx = Math.round(x / 32) * 32
    this.cz = Math.round(z / 32) * 32
    const base = this.hf.at(this.cx, this.cz)
    const N = this.N
    const L = this.lampLight()
    for (let j = 0; j < N; j++) {
      const wz = this.cz + (j / (N - 1) - 0.5) * this.size
      for (let i = 0; i < N; i++) {
        const wx = this.cx + (i / (N - 1) - 0.5) * this.size
        const h = this.hf.at(wx, wz) - base
        const o = (j * N + i) * 2,
          l = Math.min(1.5, L[j * N + i])
        if (this.f32) (this.f32[o] = h), (this.f32[o + 1] = l)
        else (this.f16![o] = THREE.DataUtils.toHalfFloat(h)), (this.f16![o + 1] = THREE.DataUtils.toHalfFloat(l))
      }
    }
    this.tex.needsUpdate = true
    OVU.uOvG.value.set(this.cx, this.cz, this.size, base)
    return true
  }
  dispose() {
    this.tex.dispose()
  }
}

// ---------------------------------------------------------------------------------------------
// the module
// ---------------------------------------------------------------------------------------------
export class WorldVisualOverhaul {
  settings: OverhaulSettings
  private ground: GroundField
  private lens: ShaderPass
  private fin: ShaderPass
  private aoPass?: AOPass
  private smaaPass?: SMAAPass
  private fogPatched: boolean
  private speed01 = 0
  private wetNow = 0
  private adoptT = 0
  private lampT = 0
  private t = 0
  private qCache: string = ''

  // cones
  private headMat: THREE.ShaderMaterial
  private lampMat: THREE.ShaderMaterial
  private headGeo: THREE.BufferGeometry
  private lampGeo: THREE.BufferGeometry
  private lampMesh: THREE.InstancedMesh
  private coneSets = new WeakMap<Vehicle, ConeSet>()
  private liveCones = new Set<THREE.Mesh>()
  private allCones = new Set<THREE.Mesh>()
  private tmpM = new THREE.Matrix4()
  private tmpQ = new THREE.Quaternion()
  private tmpV = new THREE.Vector3()
  private tmpV2 = new THREE.Vector3()
  private lampSel: number[] = []
  private rayK = 0
  private bounceC = new THREE.Color('#d8c9b0')

  private shifts = false
  private leaves: Leaves | null = null
  private follow: Follow = { matrix: new THREE.Matrix4(), half: new THREE.Vector3() }
  private foot = { x: 0, z: 0, d: 0, side: 1 }

  // skid marks
  private skid: THREE.Mesh
  private skidPos: Float32Array
  private skidCol: Float32Array
  private skidUv: Float32Array
  private round = false
  private skidMax = 3200
  private skidHead = 0
  private skidCount = 0
  private lastWheel: Array<[number, number] | null> = [null, null, null, null]
  private skidDirty = false

  // panel
  private panelEl?: HTMLDivElement
  private keyHandler: (e: KeyboardEvent) => void
  private disposed = false

  constructor(private h: OverhaulHost) {
    this.settings = { ...DEFAULTS }
    try {
      const s = localStorage.getItem(STORE)
      if (s) this.settings = { ...DEFAULTS, ...JSON.parse(s), panel: false, flare: DEFAULTS.flare }
    } catch {
      /* ignore */
    }
    const gl = h.renderer.getContext()
    const floatLinear = !!gl.getExtension('OES_texture_float_linear')
    this.ground = new GroundField(h.hf, floatLinear, h.lamps)
    OVU.uOvGT.value = this.ground.texture
    OVU.uOvRel.value = reliefTexture()
    OVU.uOvPudT.value = puddleRoughnessMap()
    OVU.uOvSea.value = seaTexture()
    const cp = h.camera.position
    this.ground.update(cp.x, cp.z)

    this.fogPatched = installFogChunks()
    this.adopt()
    this.refreshFogMaterials()

    // lens pass sits between bloom and the grade pass
    this.lens = new ShaderPass(LensShader)
    const comp = h.post.composer
    const gradeIdx = comp.passes.indexOf(h.post.grade)
    comp.insertPass(this.lens, gradeIdx >= 0 ? gradeIdx : comp.passes.length - 1)
    const w = h.renderer.domElement.width,
      hh = h.renderer.domElement.height
    this.lens.uniforms.uTexel.value.set(1 / w, 1 / hh)
    this.lens.uniforms.uAspect.value = w / hh

    // final cinematic pass (after tone mapping / output): grade, sharpen, grain
    this.fin = new ShaderPass(FinalShader)
    comp.addPass(this.fin)
    this.fin.uniforms.uTexel.value.set(1 / w, 1 / hh)

    // headlight / lamp cones
    this.headGeo = new THREE.ConeGeometry(7.5, 34, 28, 1, true).translate(0, -17, 0).rotateX(-Math.PI / 2) // apex at origin, +z
    this.lampGeo = new THREE.ConeGeometry(4.6, 9, 24, 1, true).translate(0, -4.5, 0) // apex at origin, -y
    this.headMat = coneMaterial(new THREE.Vector3(0, 0, 1), 34, '#fff1d0')
    this.lampMat = coneMaterial(new THREE.Vector3(0, -1, 0), 9, '#ffd9a0')
    this.lampMesh = new THREE.InstancedMesh(this.lampGeo, this.lampMat, 40)
    this.lampMesh.frustumCulled = false
    this.lampMesh.count = 0
    this.lampMesh.renderOrder = 5
    h.scene.add(this.lampMesh)

    // skid marks (ring buffer of quads)
    const idx: number[] = []
    for (let i = 0; i < this.skidMax; i++) idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3)
    const g = new THREE.BufferGeometry()
    this.skidPos = new Float32Array(this.skidMax * 12)
    this.skidCol = new Float32Array(this.skidMax * 16)
    g.setAttribute('position', new THREE.BufferAttribute(this.skidPos, 3).setUsage(THREE.DynamicDrawUsage))
    g.setAttribute('color', new THREE.BufferAttribute(this.skidCol, 4).setUsage(THREE.DynamicDrawUsage))
    this.skidUv = new Float32Array(this.skidMax * 8)
    g.setAttribute('uv', new THREE.BufferAttribute(this.skidUv, 2).setUsage(THREE.DynamicDrawUsage))
    g.setIndex(idx)
    g.setDrawRange(0, 0)
    // left half: a line with soft sides; right half: the round end of a sole
    const md = new Uint8Array(64 * 32 * 4)
    for (let y = 0; y < 32; y++)
      for (let x = 0; x < 64; x++) {
        const u = ((x % 32) - 15.5) / 15.5,
          v = (y - 15.5) / 15.5
        const r = x < 32 ? Math.abs(u) : Math.hypot(u, v)
        md.fill(255 * Math.max(0, Math.min(1, (1 - r) / 0.3)), (y * 64 + x) * 4, (y * 64 + x) * 4 + 4)
      }
    const mask = new THREE.DataTexture(md, 64, 32)
    mask.minFilter = mask.magFilter = THREE.LinearFilter
    mask.needsUpdate = true
    this.skid = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, alphaMap: mask, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6, side: THREE.DoubleSide, forceSinglePass: true }))
    this.skid.frustumCulled = false
    this.skid.renderOrder = 2
    h.scene.add(this.skid)

    this.keyHandler = (e) => {
      if (e.code === 'F2') {
        e.preventDefault()
        this.togglePanel()
      }
    }
    window.addEventListener('keydown', this.keyHandler)
    ;(window as unknown as { __overhaul?: WorldVisualOverhaul }).__overhaul = this
    this.applyStatic()
  }

  // ---- public API -----------------------------------------------------------------------------
  set<K extends keyof OverhaulSettings>(k: K, v: OverhaulSettings[K]) {
    this.settings[k] = v
    this.applyStatic()
    this.persist()
    this.syncPanel()
  }
  /** sun position by hour of day (0..24); also freezes/unfreezes the day cycle */
  setHour(hour: number, freeze = true) {
    this.h.sky.setHour(hour)
    this.h.sky.paused = freeze
  }
  setRain(v: number) {
    this.h.sky.rainTarget = Math.max(0, Math.min(1, v))
  }
  togglePanel(force?: boolean) {
    const on = force ?? !this.panelEl
    if (on) this.buildPanel()
    else this.destroyPanel()
  }

  /** how much the engine had to give up to keep the game fluid: 1 cheaper contact shading, 2 none and no second edge pass */
  strain = 0
  /** called by the engine after a quality change so passes follow the new tier */
  applyQuality() {
    this.applyStatic()
  }

  resize(w: number, h: number) {
    this.lens.uniforms.uTexel.value.set(1 / w, 1 / h)
    this.lens.uniforms.uAspect.value = w / h
    this.fin.uniforms.uTexel.value.set(1 / w, 1 / h)
    this.aoPass?.setSize(w, h)
  }

  // ---- internals ------------------------------------------------------------------------------
  private persist() {
    try {
      const s = { ...this.settings, panel: false }
      localStorage.setItem(STORE, JSON.stringify(s))
    } catch {
      /* ignore */
    }
  }

  /** settings that need explicit application (passes, shadow box) */
  private applyStatic() {
    const s = this.settings
    OVU.uOvMicro.value = s.micro
    OVU.uOvDust.value = s.dust
    const q = this.h.quality()
    this.lens.enabled = q !== 'low'
    // depth-based AO: high + ultra only
    const wantAo = s.ao && this.strain < 2 && (q === 'high' || q === 'ultra')
    if (wantAo && !this.aoPass) this.createAo(q)
    if (this.aoPass) {
      this.aoPass.enabled = wantAo
      this.aoPass.power = s.aoPower
      this.aoPass.mirror = this.strain < 1 && !isTouch()
      this.aoPass.samples = this.strain ? 8 : q === 'ultra' ? 16 : 12
      this.aoPass.radius = q === 'ultra' ? 1.4 : 1.2
      this.aoPass.gi = this.strain || isTouch() ? 0 : q === 'ultra' ? 14 : 9
      const want = wantAo && this.strain < 2 && !isTouch()
      if (want && !this.aoPass.temporal) {
        const r = this.h.post.composer.readBuffer
        this.aoPass.temporal = new Temporal(r.width, r.height)
        if (!this.shifts) {
          // the picture itself is drawn with the camera moved by part of a pixel
          this.shifts = true
          const rp = this.h.post.composer.passes[0],
            draw = rp.render
          rp.render = (...a: Parameters<typeof draw>) => {
            if (this.aoPass?.enabled) this.aoPass.temporal?.jitter(this.h.camera)
            draw.apply(rp, a)
          }
        }
      } else if (!want && this.aoPass.temporal) {
        this.aoPass.temporal.dispose()
        this.aoPass.temporal = null
      }
    }
    // SMAA
    // the multisampled buffer already smooths edges of geometry; SMAA adds the ones inside textures and highlights
    const smaa = s.smaa && this.strain < 2 && (q === 'high' || q === 'ultra') && !isTouch() && !this.aoPass?.temporal
    if (smaa && !this.smaaPass) {
      try {
        this.smaaPass = new (SMAAPass as unknown as new () => SMAAPass)()
        this.h.post.composer.insertPass(this.smaaPass, this.h.post.composer.passes.indexOf(this.fin))
      } catch (e) {
        console.warn('[overhaul] SMAA unavailable', e)
        this.settings.smaa = false
      }
    } else if (this.smaaPass) this.smaaPass.enabled = smaa
    this.fin.uniforms.uAA.value = this.smaaPass?.enabled || (wantAo && this.aoPass?.temporal) ? 0 : 1
    this.fin.enabled = q !== 'low'
    this.qCache = q
  }

  private createAo(q: string) {
    try {
      const r = this.h.post.composer.readBuffer
      const p = new AOPass(this.h.camera, q === 'ultra' ? 0.6 : 0.5, r.width, r.height)
      this.h.post.composer.insertPass(p, 1)
      this.aoPass = p
    } catch (e) {
      console.warn('[overhaul] AO unavailable', e)
      this.settings.ao = false
    }
  }

  /** gather new world materials (cheap; runs every few seconds so late-built chunks are caught) */
  private adopt() {
    // low tier (phones): no per-pixel injection at all, keeps the stock shaders
    if (this.h.quality() === 'low') return
    this.adoptIn(this.h.worldRoot)
    this.adoptCars()
  }
  /** materials of one freshly built piece of the city, before it is drawn for the first time */
  adoptIn(root: THREE.Object3D) {
    if (this.h.quality() === 'low') return
    root.traverse((o) => {
      const mesh = o as THREE.Mesh
      if (!mesh.isMesh) return
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
      for (const m of mats) {
        const sm = m as THREE.MeshStandardMaterial
        if (!sm || !sm.isMeshStandardMaterial || sm.transparent || sm.userData.noOv || sm.userData.ov === 'dirt') continue
        patchMaterial(sm)
      }
    })
  }
  private adoptCars() {
    for (const v of this.h.vehicles()) {
      v.group?.traverse((o) => {
        const mesh = o as THREE.Mesh
        if (!mesh.isMesh) return
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
        for (const m of mats) {
          const sm = m as THREE.MeshStandardMaterial
          if (sm && !sm.userData.noOv && sm.isMeshStandardMaterial && sm.userData.ov === 'car' && !sm.transparent) patchMaterial(sm)
        }
      })
    }
  }

  /** fog chunk was patched after some programs compiled: force recompile of fog users */
  private refreshFogMaterials() {
    if (!this.fogPatched) return
    this.h.scene.traverse((o) => {
      const mesh = o as THREE.Mesh
      if (!mesh.isMesh) return
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
      for (const m of mats) if (m && (m as THREE.Material & { fog?: boolean }).fog !== false) m.needsUpdate = true
    })
  }

  update(dt: number) {
    if (this.disposed) return
    dt = Math.min(dt, 0.1)
    this.t += dt
    const h = this.h,
      s = this.settings,
      cam = h.camera.position
    const p = h.player()
    const active = h.active ? h.active() : true

    this.adoptT -= dt
    if (this.adoptT <= 0) {
      this.adopt()
      this.adoptT = 3
    }
    if (h.quality() !== this.qCache) this.applyStatic()
    this.ground.update(cam.x, cam.z)

    // wetness follows rain, dries slowly; manual floor from the panel
    const target = Math.max(s.wet, Math.min(1, h.sky.rain * 1.5))
    this.wetNow += (target - this.wetNow) * Math.min(1, dt * (target > this.wetNow ? 0.35 : 0.04))
    OVU.uOvWet.value = this.wetNow
    const fc = (h.scene.fog as THREE.FogExp2 | null)?.color
    const day = 1 - h.sky.night
    if (fc) OVU.uOvSky.value.copy(fc).multiplyScalar(0.2 + 0.4 * day)

    // atmosphere: fog multiplier + extra IBL on wet roads
    const fog = h.scene.fog as THREE.FogExp2 | null
    if (fog && 'density' in fog) fog.density *= s.fog
    h.scene.environmentIntensity *= 1 + this.wetNow * 0.8

    // final pass + sun in-scatter
    const fu = this.fin.uniforms
    fu.uGrade.value = s.grade
    fu.uGrain.value = s.grain
    fu.uSharp.value = s.sharp
    fu.uTime.value = this.t
    const sun = h.sky.sun
    OVU.uOvSunDir.value.copy(sun.position).sub(sun.target.position).normalize()
    const sunUp = Math.max(0, OVU.uOvSunDir.value.y * 3)
    shared.uSunDir.value.copy(OVU.uOvSunDir.value)
    shared.uSunCol.value.copy(sun.color).multiplyScalar(sun.intensity * Math.min(1, sunUp) * (1 - 0.8 * h.sky.rain))
    if (this.aoPass) this.aoPass.sun = Math.min(1, sunUp * 2) * Math.min(1, sun.intensity / 2) * (1 - h.sky.rain) * (1 - h.sky.night)
    OVU.uOvLampK.value = h.sky.night
    OVU.uOvSunCol.value.copy(sun.color).multiplyScalar(Math.min(1, sunUp) * Math.min(1, sun.intensity / 3) * 0.28 * s.haze * (1 - h.sky.rain * 0.6))

    // bounced light: the sunlit street warms the lower storeys and the car sides
    OVU.uOvBounce.value.copy(sun.color).multiply(this.bounceC).multiplyScalar(sun.intensity * Math.min(1, sunUp) * 0.075)

    // lens uniforms
    const kmh = p ? p.speed * 3.6 : 0
    const sp = Math.max(0, Math.min(1, (kmh - 70) / 170))
    this.speed01 += (sp - this.speed01) * Math.min(1, dt * 3)
    const lu = this.lens.uniforms
    lu.uSpeed.value = active ? this.speed01 : 0
    lu.uBlur.value = s.blur
    lu.uLens.value = s.lens
    lu.uFlare.value = s.flare * (0.3 + 0.7 * h.sky.night)
    {
      // project the sun to the screen; rays only when it is in front of the camera, above the horizon, and the weather is clear
      const cam = h.camera
      const sd = h.sky.sunDir
      this.tmpV.copy(cam.position).addScaledVector(sd, 5000).applyMatrix4(cam.matrixWorldInverse)
      const front = this.tmpV.z < 0
      this.tmpV.copy(cam.position).addScaledVector(sd, 5000).project(cam)
      const inView = front ? Math.max(0, 1 - Math.max(Math.abs(this.tmpV.x), Math.abs(this.tmpV.y)) * 0.55) : 0
      const day = Math.max(0, Math.min(1, sd.y * 4)) * (1 - h.sky.night)
      const goal = active ? s.rays * inView * day * (1 - h.sky.rain * 0.85) : 0
      this.rayK += (goal - this.rayK) * Math.min(1, dt * 4)
      lu.uRays.value = this.rayK
      lu.uRayLo.value = 1.6 * h.sky.exposureK
      lu.uSun.value.set(this.tmpV.x * 0.5 + 0.5, this.tmpV.y * 0.5 + 0.5)
      lu.uRayTaps.value = h.quality() === 'low' ? 0 : h.quality() === 'medium' ? 12 : 22
      lu.uSunTint.value.setRGB(1.0, 0.86 + 0.1 * (1 - day), 0.62 + 0.2 * (1 - day))
    }
    lu.tStreak.value = h.post.bloom.renderTargetsHorizontal[1].texture
    this.applyBloom()

    // cones + skid
    const nightK = h.sky.night
    const fogBoost = 1 + (h.sky.rain * 1.2 + (fog ? Math.min(2, fog.density * 4000) : 0))
    const low = h.quality() === 'low'
    const coneI = low ? 0 : Math.max(0, Math.min(1, (nightK - 0.08) * 1.8)) * 0.2 * s.cones * fogBoost
    this.updateHeadCones(coneI, active)
    this.lampT -= dt
    if (this.lampT <= 0) {
      this.lampT = 0.35
      this.selectLamps(!low && nightK > 0.15 && active && s.cones > 0)
    }
    this.lampMat.uniforms.uI.value = Math.min(0.2, coneI * 0.8)
    this.lampMat.uniforms.uTime.value = this.t
    this.headMat.uniforms.uTime.value = this.t
    this.skid.visible = s.skid && !low
    const afoot = !!h.onFoot?.(),
      hero = h.hero?.() ?? null
    if (s.skid && !low && active && p) {
      if (!afoot) this.updateSkid(p)
      else if (hero) this.updateSteps(hero)
      this.flushSkid()
    }
    if (this.aoPass) {
      const t = this.aoPass.temporal
      if (t) {
        // what the camera travels with is looked up where it was itself, not where the street behind it was
        const f = this.follow
        if (afoot && hero) f.matrix.makeRotationY(hero.yaw).setPosition(hero.x, hero.y, hero.z), f.half.set(0.55, 2, 0.55)
        else if (p) p.group.updateMatrixWorld(), f.matrix.copy(p.group.matrixWorld), f.half.set(p.spec.width * 0.56, 2.4, p.spec.length * 0.53)
        t.follow = active ? f : null
      }
      const cab = !!h.cabin?.() && !afoot
      this.aoPass.drops.set(active && !isTouch() ? Math.min(1, h.sky.rain * 1.25) * (cab ? 1 : cam.y > (p?.y ?? 0) - 3 ? 0.55 : 0) : 0, cab ? 1 : 0, this.t)
    }
    const wantLeaves = !low && active && shared.uSnow.value < 0.15 && !shared.uIn.value
    if (wantLeaves && !this.leaves) {
      this.leaves = new Leaves(h.quality() === 'medium' || isTouch() ? 260 : 900, OVU)
      h.scene.add(this.leaves.mesh)
    }
    this.leaves?.update(dt, wantLeaves, h.sky.rain, (0.02 + 0.5 * (1 - nightK)) * h.sky.exposureK * 2, afoot || !p ? null : { x: p.x, z: p.z, psi: p.psi, speed: p.speed })
  }

  private applyBloom() {
    this.h.post.bloomScale = this.settings.bloom
  }

  // ---- headlight cones ------------------------------------------------------------------------
  private updateHeadCones(intensity: number, active: boolean) {
    const cam = this.h.camera.position
    const seen = new Set<THREE.Mesh>()
    if (active && intensity > 0.002) {
      for (const v of this.h.vehicles()) {
        const lights = v.model?.headLights
        if (!lights || !lights.length || !v.group.visible) continue
        if (lights[0].intensity <= 0) continue
        const dx = v.x - cam.x,
          dz = v.z - cam.z
        if (dx * dx + dz * dz > 140 * 140) continue
        let set = this.coneSets.get(v)
        if (!set) {
          set = { cones: [] }
          for (const sl of lights) {
            const cone = new THREE.Mesh(this.headGeo, this.headMat)
            cone.frustumCulled = false
            cone.renderOrder = 6
            cone.position.copy(sl.position)
            const dir = this.tmpV.copy(sl.target.position).sub(sl.position).normalize()
            cone.quaternion.setFromUnitVectors(this.tmpV2.set(0, 0, 1), dir)
            sl.parent?.add(cone)
            this.allCones.add(cone)
            set.cones.push(cone)
          }
          this.coneSets.set(v, set)
        }
        for (const c of set.cones) {
          c.visible = true
          seen.add(c)
          this.liveCones.add(c)
        }
      }
    }
    for (const c of this.liveCones) if (!seen.has(c)) (c.visible = false), this.liveCones.delete(c)
    this.headMat.uniforms.uI.value = intensity
  }

  // ---- street lamp cones ----------------------------------------------------------------------
  private selectLamps(on: boolean) {
    const m = this.lampMesh
    if (!on) {
      m.count = 0
      return
    }
    const L = this.h.lamps,
      cam = this.h.camera.position
    const cand: Array<[number, number]> = []
    for (let i = 0; i + 2 < L.length; i += 3) {
      const dx = L[i] - cam.x,
        dz = L[i + 2] - cam.z
      const d2 = dx * dx + dz * dz
      if (d2 < 95 * 95) cand.push([d2, i])
    }
    cand.sort((a, b) => a[0] - b[0])
    const n = Math.min(40, cand.length)
    for (let k = 0; k < n; k++) {
      const i = cand[k][1]
      this.tmpM.makeTranslation(L[i], L[i + 1] - 0.15, L[i + 2])
      m.setMatrixAt(k, this.tmpM)
    }
    m.count = n
    m.instanceMatrix.needsUpdate = true
  }

  // ---- skid marks -----------------------------------------------------------------------------
  /** what lies on the ground and takes a print: snow, or earth that the rain has softened */
  private soft(x: number, z: number, offroad: boolean): 'snow' | 'mud' | null {
    if (shared.uSnow.value > 0.3) return 'snow'
    return offroad && !this.h.hf.inLake(x, z, 0) ? 'mud' : null
  }
  private updateSkid(v: Vehicle) {
    const slipping = v.slip > 0.3 && v.speed > 5 && !v.offroad
    const bed = v.airborne || v.speed < 0.6 ? null : this.soft(v.x, v.z, v.offroad)
    const fx = Math.sin(v.psi),
      fz = Math.cos(v.psi)
    const rx = fz,
      rz = -fx
    const side = v.spec.width * 0.38
    for (let w = 0; w < 4; w++) {
      const rear = w < 2
      // on firm ground only the sliding rear wheels leave a line
      if (v.airborne || (!bed && !(slipping && rear))) {
        this.lastWheel[w] = null
        continue
      }
      const sgn = w % 2 ? 1 : -1,
        back = (rear ? 0.5 : -0.5) * v.spec.wheelbase
      const x = v.x - fx * back + rx * side * sgn,
        z = v.z - fz * back + rz * side * sgn
      const last = this.lastWheel[w]
      if (!last) {
        this.lastWheel[w] = [x, z]
        continue
      }
      const dx = x - last[0],
        dz = z - last[1]
      const d = Math.hypot(dx, dz)
      if (d < (bed ? 0.9 : 0.5)) continue
      if (d > 6) {
        this.lastWheel[w] = [x, z]
        continue
      }
      const nx = -dz / d,
        nz = dx / d
      if (bed) this.press(last[0], last[1], x, z, nx * 0.1, nz * 0.1, bed)
      else this.pushQuad(last[0], last[1], x, z, nx * 0.11, nz * 0.11, Math.max(0.25, Math.min(0.8, (v.slip - 0.28) * 1.7)))
      this.lastWheel[w] = [x, z]
    }
  }
  /** a groove: dark where it is deep, with the rim that faces the sun catching the light */
  private press(x0: number, z0: number, x1: number, z1: number, nx: number, nz: number, bed: 'snow' | 'mud') {
    const s = shared.uSunDir.value,
      k = nx * s.x + nz * s.z > 0 ? -1 : 1
    const day = 1 - this.h.sky.night,
      m = (this.round ? 0.35 : 1.2) * k
    if (day > 0.2) this.pushQuad(x0 + nx * m, z0 + nz * m, x1 + nx * m, z1 + nz * m, nx * (this.round ? 1 : 0.4), nz * (this.round ? 1 : 0.4), (bed === 'snow' ? 0.32 : 0.16) * day, bed === 'snow' ? [0.9, 0.95, 1] : [0.42, 0.33, 0.22])
    const c = bed === 'snow' ? [0.13 * day, 0.17 * day, 0.25 * day] : [0.05 * day, 0.035 * day, 0.02 * day]
    this.pushQuad(x0, z0, x1, z1, nx, nz, bed === 'snow' ? 0.42 : 0.4 + 0.3 * this.wetNow, c)
  }
  private updateSteps(p: { x: number; z: number; yaw: number; move: number }) {
    const f = this.foot,
      d = Math.hypot(p.x - f.x, p.z - f.z)
    f.x = p.x
    f.z = p.z
    if (d > 2) return
    f.d += d
    if (f.d < (p.move > 3 ? 1.05 : 0.68)) return
    f.d = 0
    f.side = -f.side
    const bed = this.soft(p.x, p.z, this.wetNow > 0.35 && !(this.h.paved?.(p.x, p.z) ?? true))
    if (!bed) return
    const s = Math.sin(p.yaw),
      c = Math.cos(p.yaw)
    const x = p.x + c * 0.1 * f.side,
      z = p.z - s * 0.1 * f.side
    // sole and heel
    this.round = true
    this.press(x - s * 0.04, z - c * 0.04, x + s * 0.17, z + c * 0.17, c * 0.06, -s * 0.06, bed)
    this.press(x - s * 0.145, z - c * 0.145, x - s * 0.025, z - c * 0.025, c * 0.046, -s * 0.046, bed)
    this.round = false
  }
  private flushSkid() {
    if (!this.skidDirty) return
    const g = this.skid.geometry
    g.attributes.position.needsUpdate = true
    g.attributes.color.needsUpdate = true
    g.attributes.uv.needsUpdate = true
    g.setDrawRange(0, this.skidCount * 6)
    this.skidDirty = false
  }
  private pushQuad(x0: number, z0: number, x1: number, z1: number, nx: number, nz: number, a: number, rgb: number[] = [0.02, 0.02, 0.02]) {
    const i = this.skidHead
    const at = (x: number, z: number) => (this.h.floor?.(x, z) ?? this.h.hf.at(x, z)) + 0.05
    const y0 = at(x0, z0),
      y1 = at(x1, z1)
    const P = this.skidPos,
      C = this.skidCol,
      o = i * 12,
      co = i * 16
    P.set([x0 - nx, y0, z0 - nz, x0 + nx, y0, z0 + nz, x1 - nx, y1, z1 - nz, x1 + nx, y1, z1 + nz], o)
    const u = this.round ? 0.51 : 0.01
    this.skidUv.set([u, 0.02, u + 0.48, 0.02, u, 0.98, u + 0.48, 0.98], i * 8)
    for (let k = 0; k < 4; k++) {
      C[co + k * 4] = rgb[0]
      C[co + k * 4 + 1] = rgb[1]
      C[co + k * 4 + 2] = rgb[2]
      C[co + k * 4 + 3] = a
    }
    this.skidHead = (i + 1) % this.skidMax
    this.skidCount = Math.min(this.skidMax, this.skidCount + 1)
    this.skidDirty = true
  }

  // ---- tweak panel (no external dependency) ---------------------------------------------------
  private buildPanel() {
    if (this.panelEl) return
    const el = document.createElement('div')
    el.style.cssText = 'position:fixed;right:12px;top:12px;z-index:99999;width:250px;max-height:90vh;overflow:auto;background:rgba(10,12,18,.86);color:#e8eef7;font:12px/1.3 system-ui,sans-serif;padding:10px 12px;border:1px solid rgba(255,255,255,.18);border-radius:8px;backdrop-filter:blur(6px)'
    el.addEventListener('keydown', (e) => e.stopPropagation())
    el.addEventListener('keyup', (e) => e.stopPropagation())
    const sky = this.h.sky
    const row = (label: string, min: number, max: number, step: number, get: () => number, set: (v: number) => void) => {
      const w = document.createElement('label')
      w.style.cssText = 'display:grid;grid-template-columns:1fr 52px;gap:2px 8px;margin:6px 0 0'
      const t = document.createElement('span')
      t.textContent = label
      const val = document.createElement('span')
      val.style.textAlign = 'right'
      val.dataset.val = '1'
      const inp = document.createElement('input')
      inp.type = 'range'
      inp.min = String(min)
      inp.max = String(max)
      inp.step = String(step)
      inp.style.cssText = 'grid-column:1/3;width:100%'
      inp.value = String(get())
      val.textContent = Number(get()).toFixed(2)
      inp.oninput = () => {
        set(parseFloat(inp.value))
        val.textContent = Number(inp.value).toFixed(2)
      }
      inp.dataset.get = '1'
      ;(inp as unknown as { __get: () => number }).__get = get
      w.append(t, val, inp)
      el.append(w)
    }
    const check = (label: string, get: () => boolean, set: (v: boolean) => void) => {
      const w = document.createElement('label')
      w.style.cssText = 'display:flex;gap:8px;margin:7px 0 0;align-items:center'
      const c = document.createElement('input')
      c.type = 'checkbox'
      c.checked = get()
      c.onchange = () => set(c.checked)
      w.append(c, document.createTextNode(label))
      el.append(w)
    }
    const head = document.createElement('div')
    head.style.cssText = 'font-weight:700;letter-spacing:.08em;margin-bottom:2px'
    head.textContent = 'WORLD VISUAL OVERHAUL · F2'
    el.append(head)
    row('Güneş saati', 0, 24, 0.05, () => sky.hour, (v) => this.setHour(v, true))
    check('Gün döngüsü akışı', () => !sky.paused, (v) => (sky.paused = !v))
    row('Yağmur', 0, 1, 0.01, () => sky.rainTarget, (v) => this.setRain(v))
    row('Islaklık (taban)', 0, 1, 0.01, () => this.settings.wet, (v) => this.set('wet', v))
    row('Sis yoğunluğu ×', 0.2, 6, 0.05, () => this.settings.fog, (v) => this.set('fog', v))
    row('Mikro detay', 0, 2, 0.05, () => this.settings.micro, (v) => this.set('micro', v))
    row('Toz / temas kararması', 0, 2, 0.05, () => this.settings.dust, (v) => this.set('dust', v))
    row('Bloom ×', 0.3, 3, 0.05, () => this.settings.bloom, (v) => this.set('bloom', v))
    row('Sinema renk tonu', 0, 2, 0.05, () => this.settings.grade, (v) => this.set('grade', v))
    row('Film greni', 0, 2, 0.05, () => this.settings.grain, (v) => this.set('grain', v))
    row('Keskinlik', 0, 2, 0.05, () => this.settings.sharp, (v) => this.set('sharp', v))
    row('Güneş sis ışıması', 0, 2, 0.05, () => this.settings.haze, (v) => this.set('haze', v))
    row('Anamorfik flare', 0, 2, 0.05, () => this.settings.flare, (v) => this.set('flare', v))
    row('Süzme ışık (god rays)', 0, 2, 0.05, () => this.settings.rays, (v) => this.set('rays', v))
    row('Hız motion blur', 0, 2, 0.05, () => this.settings.blur, (v) => this.set('blur', v))
    row('Renk sapması / vinyet', 0, 2, 0.05, () => this.settings.lens, (v) => this.set('lens', v))
    row('Hacimsel ışık konileri', 0, 2, 0.05, () => this.settings.cones, (v) => this.set('cones', v))
    check('Lastik izleri', () => this.settings.skid, (v) => this.set('skid', v))
    check('Derinlik AO (yüksek/ultra)', () => this.settings.ao, (v) => this.set('ao', v))
    row('AO gücü', 0, 2, 0.05, () => this.settings.aoPower, (v) => this.set('aoPower', v))
    check('SMAA', () => this.settings.smaa, (v) => this.set('smaa', v))
    document.body.append(el)
    this.panelEl = el
    this.settings.panel = true
  }
  private syncPanel() {
    /* sliders are the source of edits; nothing to push back */
  }
  private destroyPanel() {
    this.panelEl?.remove()
    this.panelEl = undefined
    this.settings.panel = false
  }

  // ---- teardown -------------------------------------------------------------------------------
  dispose() {
    if (this.disposed) return
    this.disposed = true
    window.removeEventListener('keydown', this.keyHandler)
    this.destroyPanel()
    const comp = this.h.post.composer
    for (const p of [this.lens, this.fin, this.smaaPass, this.aoPass]) {
      if (!p) continue
      comp.removePass(p)
      ;(p as unknown as { dispose?: () => void }).dispose?.()
    }
    for (const c of this.allCones) c.parent?.remove(c)
    this.allCones.clear()
    this.liveCones.clear()
    this.h.scene.remove(this.lampMesh, this.skid)
    if (this.leaves) this.h.scene.remove(this.leaves.mesh), this.leaves.mesh.geometry.dispose(), (this.leaves.mesh.material as THREE.Material).dispose()
    this.lampMesh.dispose()
    this.headGeo.dispose()
    this.lampGeo.dispose()
    this.headMat.dispose()
    this.lampMat.dispose()
    this.skid.geometry.dispose()
    ;(this.skid.material as THREE.Material).dispose()
    this.ground.dispose()
    OVU.uOvGT.value = null
    if (this.fogPatched) {
      restoreFogChunks()
      this.refreshFogMaterials()
    }
    const w = window as unknown as { __overhaul?: WorldVisualOverhaul }
    if (w.__overhaul === this) delete w.__overhaul
  }
}
