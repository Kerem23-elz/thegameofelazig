import * as THREE from 'three'
import { shared } from '../game/shared'
import { SWELL } from './water'
import { PROBE } from './reflectionProbe'
import { puddleRoughnessMap } from './weatherMaterials'

/**
 * Reflections of what is on the screen: buildings, cars and lamps in puddles, on wet asphalt and on the lake. A ray is followed
 * through the depth of the finished picture; where it finds nothing, the sky already painted there stays. The code runs inside
 * the pass that adds the contact shading, and only while there is something wet to mirror in.
 */
/** x = level of the lake, y = 1 while the camera is at the shore */
export const LAKE_LEVEL = { value: new THREE.Vector2() }

export const ssrUniforms = () => ({
  uSsr: { value: 0 },
  uSsrWorld: { value: new THREE.Matrix4() },
  uSsrPud: { value: puddleRoughnessMap() },
  uSsrLake: LAKE_LEVEL,
  uWet: shared.uWet,
  uTime: shared.uTime,
  uPrA: PROBE.a,
  uPrB: PROBE.b,
  uPrK: PROBE.k,
})

/** is there anything to do in this frame? */
export const ssrWanted = () => shared.uWet.value > 0.05 || (SWELL.value.z > 0 && LAKE_LEVEL.value.y > 0)

/** needs ovVP(uv), ovSky(uv), uProj */
export const SSR_GLSL = /* glsl */ `
  uniform float uSsr, uWet, uTime; uniform mat4 uSsrWorld; uniform sampler2D uSsrPud; uniform vec2 uSsrLake; uniform samplerCube uPrA, uPrB; uniform vec2 uPrK;
  vec3 ssr(vec3 col, float mark, sampler2D pic, vec2 uv0, vec3 P){
    vec3 cam = uSsrWorld[3].xyz;
    vec3 D = mat3(uSsrWorld) * P;                       // from the eye to the point, world axes
    vec3 N = vec3(0.0, 1.0, 0.0); float amt = 0.0, soft = 0.0;
    float over = cam.y - uSsrLake.x;
    if (uSsrLake.y > 0.5 && over > 0.0 && D.y < 0.0 && -D.y > over + 0.12) {
      // the water is see-through and leaves no depth: meet its level on the way to the lake bed
      float t = over / -D.y; P *= t; D *= t;
      vec2 w = cam.xz + D.xz; float far = length(D);
      float k = 0.055 / (1.0 + far * 0.02);
      N = normalize(vec3(sin(w.x * 0.9 + w.y * 0.5 + uTime * 1.3) + sin(w.y * 2.3 - uTime * 1.9) * 0.6, 1.0 / k, sin(w.y * 1.1 - w.x * 0.4 + uTime * 1.1) + sin(w.x * 2.7 + uTime * 2.1) * 0.6));
      amt = 0.85 * (1.0 - smoothstep(300.0, 600.0, far)); soft = 1.0;
    } else {
      float far = length(P);
      float street = 1.0 - smoothstep(0.7, 0.92, mark); // roads leave a mark in the alpha channel; grass does not shine
      if (uWet < 0.05 || far > 110.0 || street <= 0.0) return col;
      vec2 e = 1.0 / vec2(textureSize(tDepth, 0));
      vec3 a = ovVP(uv0 + vec2(e.x, 0.0)) - P, b = P - ovVP(uv0 - vec2(e.x, 0.0)), c = ovVP(uv0 + vec2(0.0, e.y)) - P, d = P - ovVP(uv0 - vec2(0.0, e.y));
      vec3 g = normalize(mat3(uSsrWorld) * cross(abs(a.z) < abs(b.z) ? a : b, abs(c.z) < abs(d.z) ? c : d));
      float flat_ = smoothstep(0.95, 0.985, abs(g.y));
      if (flat_ <= 0.0) return col;
      N = normalize(mix(g * sign(g.y), vec3(0.0, 1.0, 0.0), 0.6));
      float m = texture2D(uSsrPud, (cam.xz + D.xz) / 17.0).r;
      float pud = smoothstep(1.0 - uWet * 0.24, 1.16 - uWet * 0.24, m);
      amt = max(pud, uWet * 0.45) * flat_ * street * (1.0 - smoothstep(70.0, 110.0, far));
      soft = 1.0 - pud;
    }
    vec3 Vw = normalize(D);
    float F = 0.04 + 0.96 * pow(1.0 - clamp(dot(-Vw, N), 0.0, 1.0), 4.0);
    amt *= F;
    if (amt < 0.012) return col;
    vec3 R = transpose(mat3(uSsrWorld)) * reflect(Vw, N);
    float t = 0.12 + length(P) * 0.004, last = 0.0; vec2 hit = vec2(-1.0);
    for (int i = 0; i < 26; i++) {
      vec3 S = P + R * t;
      if (S.z > -0.1) break;
      vec4 q = uProj * vec4(S, 1.0); vec2 uv = q.xy / q.w * 0.5 + 0.5;
      if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) break;
      float dz = ovSky(uv) ? -1.0 : ovVP(uv).z - S.z;
      if (dz > 0.02 && dz < 0.35 + (t - last) * 1.6) {
        float lo = last, hi = t;
        for (int j = 0; j < 5; j++) {
          float mid = (lo + hi) * 0.5; vec3 M = P + R * mid; vec4 h = uProj * vec4(M, 1.0); vec2 u = h.xy / h.w * 0.5 + 0.5;
          if (ovVP(u).z > M.z) hi = mid; else lo = mid;
          uv = u;
        }
        hit = uv; t = hi; break;
      }
      last = t; t = t * 1.27 + 0.06;
    }
    if (hit.x < 0.0) {
      // the ray left the picture: houses behind the eye or beyond its edge are still in the cube the reflection probe keeps
      if (uPrK.x <= 0.0 || soft > 0.99) return col;
      vec3 Rw = mat3(uSsrWorld) * R; float lod = 0.5 + 3.0 * soft;
      vec4 p = mix(textureLod(uPrA, Rw, lod), textureLod(uPrB, Rw, lod), uPrK.y);
      float a = clamp(p.a * 1.7, 0.0, 1.0) * smoothstep(-0.05, 0.05, Rw.y) * uPrK.x * (1.0 - smoothstep(25.0, 60.0, length(P)));
      return mix(col, min(p.rgb / max(p.a, 0.05), vec3(6.0)), clamp(amt * a, 0.0, 1.0));
    }
    // rough water and merely damp asphalt smear the picture upwards, as long lamp streaks show
    vec2 s = vec2(0.0008, 0.006) * soft * min(1.0, t * 0.12);
    vec3 r = min(texture2D(pic, hit).rgb, vec3(6.0)) * 0.4 + (min(texture2D(pic, hit + s).rgb, vec3(6.0)) + min(texture2D(pic, hit - s).rgb, vec3(6.0))) * 0.3;
    vec2 ed = smoothstep(vec2(0.0), vec2(0.08), hit) * smoothstep(vec2(0.0), vec2(0.08), 1.0 - hit);
    return mix(col, r, clamp(amt * ed.x * ed.y, 0.0, 1.0));
  }
`
