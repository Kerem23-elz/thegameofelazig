import * as THREE from 'three'
import { Heightfield, hash, polyCentroid, pointInPoly, type BuildingData } from './data'
import { shared } from './shared'
import { later } from './streaming'
import { BAY, N_CHAINS, ROWS, SIGN_H, SIGN_Y0, signAtlas, type ShopWall } from './streetshops'

const TILE = 500
const FLOOR_H = 3.0

const WALLS = ['#e8dcc4', '#e2d3b5', '#d9c9a8', '#ece4d3', '#d8cdb9', '#e5cfa8', '#dcb99a', '#e0c0a8', '#cfc6b6', '#f0ead9', '#d6b48c', '#c9a98a', '#bfb8aa', '#e9d9b0', '#d9d2c4', '#eadfc8', '#d7c5c0', '#e6c9a0', '#ccb79a', '#e3d0b0', '#dcd3c0', '#e9c9a6']
const STONE = ['#b09878', '#a38b6c', '#c0aa86', '#9c8466', '#b8a283']
const PITCH = ['#9a4a35', '#a8523a', '#b4623f', '#80402e', '#6f3b2c', '#8c8a86']
const ROOFS = ['#8c8782', '#7c726a', '#6f6c68', '#928b84']
const TILES = ['#a0583f', '#93503a', '#b0654a']

export interface MosqueInfo {
  x: number
  z: number
  y: number
  roofY: number
  w: number
  l: number
  angle: number
  name?: string
}

export interface BuildingsResult {
  group: THREE.Group
  mosques: MosqueInfo[]
  heights: number[]
  baseY: number[]
  /** wall runs of residential blocks, used by the near-range 3D balconies */
  apts: AptBlock[]
  shopWalls: ShopWall[]
}
export interface AptBlock {
  x: number
  z: number
  y0: number
  y1: number
  /** street level of the ground floor */
  g: number
  floors: number
  seed: number
  color: string
  /** ax, az, bx, bz, u0 per wall */
  walls: number[]
}

export function floorsFor(b: BuildingData, i: number, area: number, cx: number, cz: number): number {
  if (b.l > 0) return b.l
  const r = hash(i + 0.5),
    r2 = hash(i * 1.37 + 9)
  const d = Math.hypot(cx, cz)
  switch (b.t) {
    case 1:
      return 3.4
    case 2:
      return 3 + Math.floor(r * 2)
    case 3:
      return 5 + Math.floor(r * 3)
    case 4:
      return 1.6 + r * 1.2
    case 5:
      return 2 + Math.floor(r * 3)
    case 6:
      return 1 + Math.floor(r * 2)
  }
  if (area < 45) return 1
  if (area < 90) return 1 + Math.floor(r * 2.4)
  if (d < 1400) return 5 + Math.floor(r * 4 + (r2 > 0.9 ? 4 : 0))
  if (d < 3200) return 3 + Math.floor(r * 5)
  return 2 + Math.floor(r * 3)
}

function polyArea(p: number[]) {
  let a = 0
  const n = p.length / 2
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n
    a += p[i * 2] * p[j * 2 + 1] - p[j * 2] * p[i * 2 + 1]
  }
  return Math.abs(a / 2)
}

interface Acc {
  pos: number[]
  nor: number[]
  col: number[]
  uv: number[]
  meta: number[]
  bay: number[]
  idx: number[]
  /** shop walls in this tile */
  walls: ShopWall[]
}

export function makeFacadeMaterial(): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, metalness: 0 })
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uNight = shared.uNight
    sh.uniforms.uBal = shared.uBal
    sh.uniforms.uSigns = { value: signAtlas() }
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 aUv; attribute vec4 aMeta; attribute vec3 aBay; flat varying vec3 vBay; varying vec2 vBUv; flat varying vec4 vBMeta; varying vec3 vBW; varying vec3 vBN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBUv = aUv; vBMeta = aMeta; vBay = aBay; vBW = (modelMatrix * vec4(position, 1.0)).xyz; vBN = normal;')
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uNight, uBal; uniform sampler2D uSigns; flat varying vec3 vBay; float bShop = 0.0; vec3 bKeep = vec3(0.0); float bGls = 0.0; varying vec2 vBUv; flat varying vec4 vBMeta; varying vec3 vBW; varying vec3 vBN; vec3 bRoom = vec3(1.0, 0.76, 0.42); float bNear = 0.0; float h12(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }\nfloat vns(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h12(i), h12(i + vec2(1.0, 0.0)), f.x), mix(h12(i + vec2(0.0, 1.0)), h12(i + vec2(1.0, 1.0)), f.x), f.y); }\nfloat bH = 0.0;\nvec3 bumpN(vec3 pos, vec3 n, float h, float k){ vec3 dpx = dFdx(pos), dpy = dFdy(pos); float dhx = dFdx(h), dhy = dFdy(h); vec3 r1 = cross(dpy, n), r2 = cross(n, dpx); float det = dot(dpx, r1); vec3 g = sign(det) * (dhx * r1 + dhy * r2); return normalize(abs(det) * n - k * g); }')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float wmask = 0.0; float lit = 0.0; float conc = 0.0;
        if (vBMeta.x > 0.5) {
          float t = vBMeta.w;
          vec2 cellSize = vec2(3.4, 3.0);
          if (t > 5.5 && t < 6.5) cellSize = vec2(3.0, 2.9);
          vec2 cell = floor(vBUv / cellSize);
          vec2 f = fract(vBUv / cellSize);
          vec2 lo = vec2(0.2, 0.2), hi = vec2(0.8, 0.84);
          if (t > 4.5 && t < 5.5 && cell.y < 0.5) { lo = vec2(0.06, 0.08); hi = vec2(0.94, 0.9); }
          vec2 aa = clamp(fwidth(vBUv / cellSize) * 0.75, 0.0005, 0.08);
          float inWin = smoothstep(lo.x - aa.x, lo.x + aa.x, f.x) * (1.0 - smoothstep(hi.x - aa.x, hi.x + aa.x, f.x)) * smoothstep(lo.y - aa.y, lo.y + aa.y, f.y) * (1.0 - smoothstep(hi.y - aa.y, hi.y + aa.y, f.y));
          float hasWin = 1.0 - step(3.5, t) * step(t, 4.5);
          float top = step(cell.y + 0.5, vBMeta.z) * step(0.0, vBUv.y);
          float bDist = length(vBW - cameraPosition);
          float rnd = h12(cell + vBMeta.y * 37.0);
          wmask = inWin * hasWin * top;
          // exposed concrete (floor slabs, columns, rough plinth) with painted plaster in between
          bool stoneT = t > 0.5 && t < 1.5;
          float notStone = stoneT ? 0.0 : 1.0;
          float slab = step(f.y, 0.16) * top * notStone;
          float colm = step(fract(vBUv.x / 7.0), 0.045) * top * notStone * (1.0 - step(3.5, t) * step(t, 4.5));
          float plinth = (1.0 - smoothstep(1.2, 1.7, vBUv.y)) * notStone;
          conc = max(max(slab, colm), plinth);
          float gFar = 1.0 - smoothstep(18.0, 70.0, bDist);
          float gn = (vns(vBUv * 2.3) - 0.5) * 0.09 + (vns(vBUv * vec2(0.5, 0.24) + vBMeta.y * 9.0) - 0.5) * 0.16 + (vns(vBUv * 27.0) - 0.5) * 0.12 * gFar;
          bH += (vns(vBUv * 34.0) - 0.5) * 0.006 * gFar * (1.0 - inWin);
          vec3 concC = vec3(0.52, 0.51, 0.49) * (1.0 + gn * 2.2);
          diffuseColor.rgb = mix(diffuseColor.rgb * (1.0 + gn * 0.9), concC, conc * 0.85);
          float strk = smoothstep(0.5, 0.8, vns(vec2(vBUv.x * 3.1, vBUv.y * 0.12 + vBMeta.y * 17.0))) * (1.0 - smoothstep(0.0, 0.85, f.y)) * (1.0 - conc);
          diffuseColor.rgb *= 1.0 - 0.1 * strk;
          diffuseColor.rgb *= 1.0 - 0.18 * (1.0 - smoothstep(0.6, 3.5, vBUv.y));
          diffuseColor.rgb *= 0.94 + 0.12 * h12(cell * 0.31 + vBMeta.y);
          // masonry coursing on stone facades: staggered blocks with dark mortar joints
          if (stoneT) {
            float row = floor(vBUv.y / 0.42);
            float bx = fract((vBUv.x + mod(row, 2.0) * 0.45) / 0.9);
            float by = fract(vBUv.y / 0.42);
            float mortar = 1.0 - step(0.05, bx) * step(0.07, by);
            float blk = h12(vec2(floor((vBUv.x + mod(row, 2.0) * 0.45) / 0.9), row) + vBMeta.y);
            diffuseColor.rgb *= 0.88 + 0.22 * blk;
            diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.45, mortar * (1.0 - wmask));
            bH -= mortar * 0.07 * (1.0 - wmask);
          }
          // rain streaks running down from every sill, plus soot near the roofline
          float streak = step(0.5, h12(vec2(cell.x, floor(vBUv.y / 3.0) + vBMeta.y))) * smoothstep(0.35, 0.5, f.x) * (1.0 - smoothstep(0.5, 0.65, f.x)) * (1.0 - smoothstep(0.0, 0.2, f.y)) * (1.0 - wmask) * top;
          diffuseColor.rgb *= 1.0 - 0.16 * streak;
          // cornice: a pale projecting band just under the roof edge
          float topY = vBMeta.z * cellSize.y;
          float cor = smoothstep(topY - 0.55, topY - 0.45, vBUv.y) * (1.0 - smoothstep(topY - 0.12, topY - 0.05, vBUv.y));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.84, 0.82, 0.77), cor * 0.6 * notStone);
          float eave = smoothstep(topY - 0.05, topY + 0.02, vBUv.y);
          diffuseColor.rgb *= 1.0 - 0.3 * eave;
          diffuseColor.rgb *= 1.0 - 0.28 * smoothstep(topY - 1.1, topY - 0.58, vBUv.y) * step(vBUv.y, topY - 0.55) * notStone;
          lit = step(0.6, rnd) * (0.55 + 0.45 * h12(cell * 1.7 + 3.0));
          vec3 glass = mix(vec3(0.07, 0.1, 0.14), vec3(0.22, 0.31, 0.4), h12(cell + 1.3) * 0.8);
          // sky reflection: fresnel + vertical gradient + a diagonal glint across the pane
          vec3 Vn = normalize(vNormal); vec3 Vd = normalize(vViewPosition);
          float fres = pow(1.0 - clamp(abs(dot(Vn, Vd)), 0.0, 1.0), 2.2);
          float pv = clamp((f.y - lo.y) / (hi.y - lo.y), 0.0, 1.0);
          vec3 skyR = mix(vec3(0.62, 0.74, 0.86), vec3(0.88, 0.93, 0.98), pv);
          float refl = (0.28 + 0.5 * fres) * (1.0 - 0.85 * uNight);
          // interior mapping: a box room is ray-traced behind every pane, so windows have real depth up close
          bNear = 1.0 - smoothstep(45.0, 110.0, length(vBW - cameraPosition));
          if (bNear > 0.0) {
            vec3 rd = vBW - cameraPosition; vec3 wn = normalize(vBN);
            vec3 q = vec3(dot(rd, vec3(-wn.z, 0.0, wn.x)) / cellSize.x, rd.y / cellSize.y, max(-dot(rd, wn), 1e-3) / 3.6);
            q += vec3(equal(q, vec3(0.0))) * 1e-5;
            vec3 tt = vec3(((q.x > 0.0 ? 1.0 : 0.0) - f.x) / q.x, ((q.y > 0.0 ? 1.0 : 0.0) - f.y) / q.y, 1.0 / q.z);
            float tm = min(tt.x, min(tt.y, tt.z));
            vec3 hp = vec3(f, 0.0) + q * tm;
            float rh = h12(cell * 1.31 + vBMeta.y * 11.0);
            vec3 wallR = mix(vec3(0.82, 0.74, 0.6), mix(vec3(0.62, 0.72, 0.7), vec3(0.78, 0.6, 0.52), step(0.66, rh)), step(0.33, rh));
            vec3 rc = tt.z <= tm ? wallR : (tt.y <= tm ? (q.y > 0.0 ? vec3(0.93, 0.92, 0.88) : vec3(0.42, 0.28, 0.17)) : wallR * 0.78);
            if (tt.z <= tm) {
              // furniture and a picture on the back wall
              rc = mix(rc, vec3(0.24, 0.18, 0.15), step(0.12 + rh * 0.2, hp.x) * step(hp.x, 0.55 + rh * 0.3) * step(hp.y, 0.36));
              rc = mix(rc, vec3(0.3, 0.42, 0.5), step(0.42, hp.x) * step(hp.x, 0.66) * step(0.52, hp.y) * step(hp.y, 0.74) * step(0.4, rh));
            }
            rc *= 1.0 - 0.45 * hp.z;
            glass = mix(glass, rc * 0.34, bNear);
            bRoom = mix(bRoom, rc * vec3(1.25, 0.98, 0.62), bNear);
            refl *= mix(1.0, 0.55, bNear);
          }
          glass = mix(glass, skyR, refl);
          float gl = fract(f.x * 0.6 + f.y * 0.9 + h12(cell));
          glass += 0.1 * smoothstep(0.35, 0.5, gl) * (1.0 - smoothstep(0.5, 0.65, gl)) * (1.0 - uNight);
          // curtains / blinds in some windows
          float curt = step(0.85, h12(cell * 2.3 + vBMeta.y * 9.0)) * (1.0 - lit);
          glass = mix(glass, mix(vec3(0.82, 0.76, 0.64), vec3(0.62, 0.7, 0.78), h12(cell + 5.0)), curt * 0.6);
          diffuseColor.rgb = mix(diffuseColor.rgb, glass, wmask * 0.92);
          // window frames + sill
          float frame = inWin * hasWin * top * (1.0 - smoothstep(lo.x + 0.03 - aa.x, lo.x + 0.03 + aa.x, f.x) * (1.0 - smoothstep(hi.x - 0.03 - aa.x, hi.x - 0.03 + aa.x, f.x)) * smoothstep(lo.y + 0.035 - aa.y, lo.y + 0.035 + aa.y, f.y) * (1.0 - smoothstep(hi.y - 0.035 - aa.y, hi.y - 0.035 + aa.y, f.y)));
          vec3 frameC = (t > 4.5 && t < 5.5) ? vec3(0.16, 0.18, 0.2) : vec3(0.9, 0.9, 0.88);
          diffuseColor.rgb = mix(diffuseColor.rgb, frameC, frame * 0.9);
          bH += -wmask * 0.045 + frame * 0.03 + slab * 0.02;
          float mull = inWin * hasWin * top * step(abs(f.x - (lo.x + hi.x) * 0.5), 0.022) * step(0.5, h12(cell * 1.9 + 7.0));
          diffuseColor.rgb = mix(diffuseColor.rgb, frameC, mull * 0.9);
          // the lintel and the left jamb throw a shadow into the window recess
          float rec = max(smoothstep(hi.y - 0.2, hi.y, f.y), 1.0 - smoothstep(lo.x, lo.x + 0.1, f.x)) * inWin * hasWin * top;
          diffuseColor.rgb *= 1.0 - 0.45 * rec;
          wmask *= 1.0 - max(frame, mull);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.78, 0.76, 0.72), step(lo.y - 0.05, f.y) * step(f.y, lo.y) * step(lo.x - 0.04, f.x) * step(f.x, hi.x + 0.04) * top * hasWin);
          bool apt = t > 6.5 || t < 0.5;
          if (apt) {
            // balconies: slab edge + railing bars on a share of the window columns
            float bal = step(0.45, fract(cell.x * 0.61803399 + vBMeta.y * 7.31)) * top * step(0.5, cell.y) * (uBal > 0.0 ? smoothstep(uBal * 0.8, uBal, bDist) : 1.0);
            float slab = step(f.y, 0.07) * bal;
            float rail = step(0.07, f.y) * step(f.y, 0.34) * bal * step(0.06, f.x) * step(f.x, 0.94);
            float bars = step(0.55, fract(vBUv.x * 4.0));
            vec3 railC = mix(vec3(0.22, 0.24, 0.26), vec3(0.7), bars);
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.85, 0.82), slab);
            diffuseColor.rgb = mix(diffuseColor.rgb, railC, rail * 0.78);
            // split air-conditioner outdoor unit
            float ac = step(0.9, h12(cell * 3.1 + vBMeta.y * 5.0)) * top * step(0.5, cell.y) * step(0.7, f.x) * step(f.x, 0.92) * step(0.42, f.y) * step(f.y, 0.58);
            vec2 acp = (f - vec2(0.79, 0.5)) * cellSize;
            float fan = smoothstep(0.2, 0.18, length(acp));
            diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.74, 0.74, 0.72), vec3(0.16) + 0.12 * step(0.5, fract(length(acp) * 22.0)), fan), ac);
            // street level: a row of small shops, each with its own sign, goods in the window or a closed shutter
            float shop = step(0.0, vBUv.y) * step(vBUv.y, 3.0) * step(0.35, vBMeta.y);
            float su = vBUv.x / 6.8; float sid = floor(su); float sx = fract(su) * 6.8; float sy = vBUv.y;
            // only whole bays trade; the chain comes from integers, so the CPU knows the same one
            float bi = sid - vBay.x;
            float trade = bi > -0.5 && bi < vBay.y - 0.5 ? step(0.5, mod(floor(vBay.z / exp2(max(bi, 0.0))), 2.0)) : 0.0;
            float code = floor(vBMeta.x + 0.5) - 1.0;
            float chain = mod(mod(code, ${N_CHAINS}.0) + (1.0 + floor(code / ${N_CHAINS}.0)) * sid, ${N_CHAINS}.0);
            float s1 = h12(vec2(sid * 1.7, vBMeta.y * 91.0));
            vec2 sgUv = vec2(1.0 - (sx - 0.12) / 6.56, (sy - ${SIGN_Y0}) / ${SIGN_H});
            vec2 sgSc = vec2(0.5, 1.0 / ${ROWS}.0);
            vec2 sgO = vec2(mod(chain, 2.0) * 0.5, 1.0 - (floor(chain * 0.5) + 1.0) / ${ROWS}.0);
            vec2 sdx = dFdx(vBUv) * vec2(-0.1524, 1.389) * sgSc, sdy = dFdy(vBUv) * vec2(-0.1524, 1.389) * sgSc;
            vec3 sgC = textureGrad(uSigns, sgO + clamp(sgUv, 0.0, 1.0) * sgSc, sdx, sdy).rgb;
            vec3 brandC = textureGrad(uSigns, sgO + vec2(0.03, 0.5) * sgSc, vec2(0.0), vec2(0.0)).rgb;
            float bay = step(0.22, sx) * step(sx, 6.58) * trade;
            float gls = shop * bay * step(0.34, sy) * step(sy, 2.2);
            float door = step(4.7, sx) * step(sx, 5.75) * trade;
            gls = max(gls, shop * door * step(0.06, sy) * step(sy, 2.2));
            float bar = max(step(abs(sx - 4.66), 0.045), max(step(abs(sx - 5.79), 0.045), max(step(abs(sx - 2.4), 0.03), step(abs(sy - 2.17), 0.05)))) * gls;
            vec3 pil = mix(vec3(0.5, 0.48, 0.45), vec3(0.32, 0.31, 0.31), step(0.5, s1));
            vec3 col = pil * (0.9 + 0.2 * vns(vBUv * 6.0));
            // goods on shelves, shifted by the view angle so the shop has depth
            vec3 srd = vBW - cameraPosition; vec3 swn = normalize(vBN);
            vec2 par = vec2(dot(srd, vec3(-swn.z, 0.0, swn.x)), srd.y) / max(-dot(srd, swn), 0.35);
            vec2 gp = vec2(sx, sy) + clamp(par, -2.0, 2.0) * 1.1;
            vec2 gc = floor(gp * vec2(8.5, 3.1));
            vec2 gf = fract(gp * vec2(8.5, 3.1));
            float g1 = h12(gc + sid * 7.0), g2 = h12(gc * 1.7 + 9.0 + sid);
            vec3 goods = mix(vec3(0.62, 0.5, 0.36), 0.42 + 0.3 * cos(6.283 * (vec3(0.0, 0.25, 0.45) + g1)), 0.4);
            goods *= step(gf.y, 0.45 + 0.45 * g2) * step(0.08, gf.x) * step(gf.x, 0.92) * step(gp.y, 2.0) * step(0.2, gp.y) * 0.85 + 0.15;
            vec3 inside = mix(goods, vec3(0.4, 0.34, 0.28), smoothstep(35.0, 90.0, bDist));
            vec3 paneC = inside * 0.17 + mix(vec3(0.02, 0.03, 0.04), vec3(0.3, 0.36, 0.42), smoothstep(0.2, 2.6, sy + 0.7 * vns(vec2(vBUv.x * 0.7, sy * 1.6)))) * (0.35 + 0.8 * fres) * (1.0 - 0.85 * uNight);
            // vinyl band with the chain's colour, and its name again at eye level
            float vin = step(0.34, sy) * step(sy, 0.62) * (1.0 - door);
            float nmB = step(0.5, sx) * step(sx, 4.3) * step(1.42, sy) * step(sy, 1.82);
            vec3 nmC = textureGrad(uSigns, sgO + clamp(vec2(1.0 - (sx - 0.5) / 3.8, (sy - 1.42) / 0.4), 0.0, 1.0) * sgSc, sdx * 1.73, sdy * 1.73).rgb;
            paneC = mix(paneC, brandC, vin * 0.8);
            paneC = mix(paneC, nmC, nmB * smoothstep(0.12, 0.4, length(nmC - brandC)) * 0.85);
            col = mix(col, paneC, gls);
            col = mix(col, vec3(0.14, 0.15, 0.16), bar);
            // sign board (a raised one stands in front of it near the camera)
            float sgn = shop * trade * step(0.12, sx) * step(sx, 6.68) * step(${SIGN_Y0}, sy) * step(sy, ${SIGN_Y0 + SIGN_H});
            col = mix(col, sgC, sgn);
            // shadow under the first floor slab
            col *= 1.0 - 0.35 * smoothstep(1.7, 2.26, sy) * step(sy, 2.28) ;
            diffuseColor.rgb = mix(diffuseColor.rgb, col, shop);
            bH = mix(bH, sgn * 0.05 - gls * 0.05 + bar * 0.03, shop);
            conc *= 1.0 - shop;
            float shopGlass = gls * (1.0 - bar);
            bShop = shop * (shopGlass + sgn);
            bRoom = mix(bRoom, sgn > 0.5 ? sgC * 1.2 : inside * vec3(0.62, 0.52, 0.38), shop);
            wmask *= 1.0 - shop;
            lit *= 1.0 - shop;
            wmask = max(wmask, shopGlass * 0.55);
            bGls = shop;
          }
          bGls = max(bGls, wmask); bKeep = diffuseColor.rgb;
        }`,
      )
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nif (vBMeta.x > 0.5) { normal = normalize(mix(normal, normalize(vNormal), wmask)); normal = bumpN(-vViewPosition, normal, bH, 0.5); }')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, bKeep, bGls);\nroughnessFactor = mix(mix(0.66, 0.96, conc), 0.05, wmask);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = mix(0.0, 0.8, wmask);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += (wmask * lit * 1.5 + bShop * 0.8) * uNight * bRoom;')
  }
  return m
}

export function buildBuildings(buildings: BuildingData[], hf: Heightfield, mosquePoly: Set<number>, skip?: Set<number>): BuildingsResult {
  const group = new THREE.Group()
  const tiles = new Map<string, number[]>()
  /** walls with shops of every building, in the order of its edges */
  const wallsOf = new Map<number, ShopWall[]>()
  const shopWalls: ShopWall[] = []
  const mosques: MosqueInfo[] = []
  const heights: number[] = []
  const baseY: number[] = []
  const apts: AptBlock[] = []
  const c = new THREE.Color()
  const roofBoxes: { x: number; y: number; z: number; sx: number; sy: number; sz: number; ry: number; c: THREE.Color }[] = []
  const roofTanks: { x: number; y: number; z: number }[] = []
  const roofSolar: { x: number; y: number; z: number; ry: number }[] = []
  const roofDishes: { x: number; y: number; z: number; ry: number }[] = []

  /** without `a`: works out sizes, shops and roof equipment once. With `a`: writes the walls and roof of the house into it. */
  const house = (bi: number, a: Acc | null) => {
    const b = buildings[bi]
    if (!a) {
      // walls face outward only for one winding: normalise so no footprint renders inside-out
      let sa = 0
      const m = b.p.length / 2
      for (let i = 0; i < m; i++) {
        const j = (i + 1) % m
        sa += b.p[i * 2] * b.p[j * 2 + 1] - b.p[j * 2] * b.p[i * 2 + 1]
      }
      if (sa < 0) {
        const r: number[] = []
        for (let i = m - 1; i >= 0; i--) r.push(b.p[i * 2], b.p[i * 2 + 1])
        b.p = r
      }
    }
    const p = b.p
    const n = p.length / 2
    const area = polyArea(p)
    const [cx, cz] = polyCentroid(p)
    const isMosque = b.t === 1 || mosquePoly.has(bi)
    if (isMosque && b.t !== 1) b.t = 1
    let floors = floorsFor(b, bi, area, cx, cz)
    const harput = !isMosque && Math.hypot(cx - 2313, cz + 3331) < 900
    if (harput) floors = Math.min(floors, 1 + Math.floor(hash(bi * 1.9) * 2.2))
    let minG = Infinity,
      maxG = -Infinity
    for (let i = 0; i < n; i++) {
      const g = hf.at(p[i * 2], p[i * 2 + 1])
      minG = Math.min(minG, g)
      maxG = Math.max(maxG, g)
    }
    const gc = hf.at(cx, cz)
    minG = Math.min(minG, gc)
    maxG = Math.max(maxG, gc)
    const t = b.t ?? 0
    let H = floors * FLOOR_H + (t === 5 ? 0.9 : 0.3)
    if (t === 4) H = Math.max(5, floors * 4.2)
    if (isMosque) {
      H = 11
      floors = 3.4
    }
    const y0 = minG - 0.6,
      y1 = maxG + H
    if (!a) {
      heights.push(H)
      baseY.push(y0)
      if (skip?.has(bi)) return
      const key = Math.floor(cx / TILE) + ',' + Math.floor(cz / TILE)
      const l = tiles.get(key)
      if (l) l.push(bi)
      else tiles.set(key, [bi])
    }
    const r = hash(bi * 3.1)
    const pitched = !isMosque && !harput && n === 4 && t !== 4 && t !== 5 && area < 900 && (t === 6 || hash(bi * 4.1) < (area < 250 ? 0.85 : 0.42))
    const wallCol = harput ? STONE[Math.floor(r * STONE.length)] : isMosque ? '#efe6d2' : t === 4 ? '#b9b8b2' : t === 3 ? '#e8ebee' : t === 2 ? '#e6d9b8' : WALLS[Math.floor(r * WALLS.length)]
    const roofCol = harput ? '#6e5b47' : pitched ? PITCH[Math.floor(hash(bi * 6.1) * PITCH.length)] : isMosque ? '#7a7f7d' : t === 6 ? TILES[Math.floor(r * TILES.length)] : ROOFS[Math.floor(hash(bi * 7.7) * ROOFS.length)]
    const wc = new THREE.Color(wallCol)
    c.set(roofCol)
    const rc = c.clone()
    const tint = 0.84 + 0.16 * hash(bi * 5.3)
    wc.multiplyScalar(tint)
    const metaT = t === 0 ? 7 : t
    // old Harput houses, huts and one-room buildings have no shopfront (seed below the shop threshold)
    const code = Math.floor(hash(bi * 9.7) * N_CHAINS * (N_CHAINS - 1))
    const wallMeta = [1 + code, hash(bi * 2.3) * (harput || area < 60 ? 0.34 : 1), Math.max(0.01, floors), metaT]

    // walls: storeys are counted from the street, whatever is below shows as a plinth
    const gl = minG + (maxG - minG) * 0.55
    let edgeU = 0
    let shopWall = 0
    const apt: AptBlock | null = !a && metaT > 6.5 && !harput && floors >= 2 ? { x: cx, z: cz, y0, y1, g: gl, floors, seed: wallMeta[1], color: '#' + wc.getHexString(), walls: [] } : null
    if (apt) apts.push(apt)
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n
      const ax = p[i * 2],
        az = p[i * 2 + 1],
        bx = p[j * 2],
        bz = p[j * 2 + 1]
      const dx = bx - ax,
        dz = bz - az
      const len = Math.hypot(dx, dz)
      if (len < 0.05) continue
      const nx = dz / len,
        nz = -dx / len
      const base = a ? a.pos.length / 3 : 0
      if (a) a.pos.push(ax, y0, az, bx, y0, bz, bx, y1, bz, ax, y1, az)
      for (let k = 0; a && k < 4; k++) {
        a.nor.push(nx, 0, nz)
        a.col.push(wc.r, wc.g, wc.b)
        a.meta.push(...wallMeta)
      }
      // windows and shops are centred on the wall: nothing gets cut off at a corner
      const shops = metaT > 6.5 && wallMeta[1] >= 0.35
      const nb = shops ? Math.min(23, Math.floor(len / BAY)) : 0
      const cell = nb ? BAY : 3.4
      const margin = metaT > 6.5 ? (len - (nb || Math.floor(len / cell)) * cell) / 2 : 0
      const first = Math.ceil((edgeU + margin) / cell - 1e-6)
      const u0 = metaT > 6.5 ? first * cell - margin : edgeU,
        u1 = u0 + len
      if (nb && !a) {
        const w: ShopWall = { ax, az, bx, bz, g: gl, u0, first, count: nb, code, mask: 2 ** nb - 1, vi: 0 }
        shopWalls.push(w)
        const l = wallsOf.get(bi)
        if (l) l.push(w)
        else wallsOf.set(bi, [w])
      } else if (nb && a) {
        // the wall remembers which of its shops were closed while it was away
        const w = wallsOf.get(bi)![shopWall++]
        w.vi = base
        a.walls.push(w)
        while (a.bay.length < base * 3) a.bay.push(0)
        for (let k = 0; k < 4; k++) a.bay.push(first, nb, w.mask)
      }
      apt?.walls.push(ax, az, bx, bz, u0)
      a?.uv.push(u0, y0 - gl, u1, y0 - gl, u1, y1 - gl, u0, y1 - gl)
      a?.idx.push(base, base + 2, base + 1, base, base + 3, base + 2)
      edgeU = u1 + 1.7
    }
    if (a) roofOf(a)
    else kit()
    function roofOf(a: Acc) {
    // roof
    const contour: THREE.Vector2[] = []
    for (let i = 0; i < n; i++) contour.push(new THREE.Vector2(p[i * 2], p[i * 2 + 1]))
    const tris = THREE.ShapeUtils.triangulateShape(contour, [])
    const rbase = a.pos.length / 3
    for (let i = 0; i < n; i++) {
      a.pos.push(p[i * 2], y1, p[i * 2 + 1])
      a.nor.push(0, 1, 0)
      a.col.push(rc.r, rc.g, rc.b)
      a.uv.push(p[i * 2], p[i * 2 + 1])
      a.meta.push(0, 0, 0, 0)
    }
    for (const tr of tris) {
      const [i0, i1, i2] = tr
      const cy = (p[i1 * 2] - p[i0 * 2]) * (p[i2 * 2 + 1] - p[i0 * 2 + 1]) - (p[i1 * 2 + 1] - p[i0 * 2 + 1]) * (p[i2 * 2] - p[i0 * 2])
      // up-facing winding: y = uz*vx - ux*vz
      if (cy < 0) a.idx.push(rbase + i0, rbase + i1, rbase + i2)
      else a.idx.push(rbase + i0, rbase + i2, rbase + i1)
    }

    if (pitched) {
      // hipped tile roof with eaves
      const P = (i: number) => [p[i * 2], p[i * 2 + 1]]
      const L0 = Math.hypot(P(1)[0] - P(0)[0], P(1)[1] - P(0)[1])
      const L1 = Math.hypot(P(2)[0] - P(1)[0], P(2)[1] - P(1)[1])
      // reorder so edge 0-1 is the long side
      const o = L0 >= L1 ? [0, 1, 2, 3] : [1, 2, 3, 0]
      const eaves = 0.6
      const cs = o.map((k) => {
        const x = P(k)[0],
          z = P(k)[1]
        const dx = x - cx,
          dz = z - cz
        const d = Math.hypot(dx, dz) || 1
        return [x + (dx / d) * eaves, z + (dz / d) * eaves]
      })
      const Lg = Math.max(L0, L1),
        Wd = Math.min(L0, L1)
      const ux = (cs[1][0] - cs[0][0]) / (Math.hypot(cs[1][0] - cs[0][0], cs[1][1] - cs[0][1]) || 1),
        uz = (cs[1][1] - cs[0][1]) / (Math.hypot(cs[1][0] - cs[0][0], cs[1][1] - cs[0][1]) || 1)
      const m1 = [(cs[1][0] + cs[2][0]) / 2, (cs[1][1] + cs[2][1]) / 2],
        m3 = [(cs[3][0] + cs[0][0]) / 2, (cs[3][1] + cs[0][1]) / 2]
      const hip = Math.min(Lg * 0.5, Wd * 0.5 + 0.2)
      const ra = Lg - Wd < 1 ? [cx, cz] : [m1[0] - ux * hip, m1[1] - uz * hip]
      const rb = Lg - Wd < 1 ? [cx, cz] : [m3[0] + ux * hip, m3[1] + uz * hip]
      const rh = Math.max(1.4, Math.min(3.6, Wd * 0.32))
      const ey = y1 - 0.1
      const V = (q: number[], y: number) => [q[0], y, q[1]]
      const tri = (A: number[], B: number[], C: number[]) => {
        const abx = B[0] - A[0],
          aby = B[1] - A[1],
          abz = B[2] - A[2],
          acx = C[0] - A[0],
          acy = C[1] - A[1],
          acz = C[2] - A[2]
        let nx = aby * acz - abz * acy,
          ny = abz * acx - abx * acz,
          nz = abx * acy - aby * acx
        const l = Math.hypot(nx, ny, nz) || 1
        nx /= l
        ny /= l
        nz /= l
        const flip = ny < 0
        const base = a.pos.length / 3
        for (const q2 of flip ? [A, C, B] : [A, B, C]) {
          a.pos.push(q2[0], q2[1], q2[2])
          a.nor.push(flip ? -nx : nx, flip ? -ny : ny, flip ? -nz : nz)
          a.col.push(rc.r, rc.g, rc.b)
          a.uv.push(0, 0)
          a.meta.push(0, 0, 0, 0)
        }
        a.idx.push(base, base + 1, base + 2)
      }
      const c0 = V(cs[0], ey),
        c1 = V(cs[1], ey),
        c2 = V(cs[2], ey),
        c3 = V(cs[3], ey),
        Ra = V(ra, y1 + rh),
        Rb = V(rb, y1 + rh)
      tri(c0, c1, Ra)
      tri(c0, Ra, Rb)
      tri(c1, c2, Ra)
      tri(c2, c3, Rb)
      tri(c2, Rb, Ra)
      tri(c3, c0, Rb)
    }

    // parapet ring around the roof edge (outside + inside faces) for a real skyline
    if (!isMosque && t !== 6 && !pitched) {
      const pc = wc.clone().multiplyScalar(0.93)
      const PH = 0.85
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n
        const ax = p[i * 2],
          az = p[i * 2 + 1],
          bx = p[j * 2],
          bz = p[j * 2 + 1]
        const dx = bx - ax,
          dz = bz - az
        const len = Math.hypot(dx, dz)
        if (len < 0.3) continue
        const nx = dz / len,
          nz = -dx / len
        for (const side of [1, -1]) {
          const base = a.pos.length / 3
          a.pos.push(ax, y1, az, bx, y1, bz, bx, y1 + PH, bz, ax, y1 + PH, az)
          for (let k = 0; k < 4; k++) {
            a.nor.push(nx * side, 0, nz * side)
            a.col.push(pc.r, pc.g, pc.b)
            a.meta.push(0, 0, 0, 0)
            a.uv.push(0, 0)
          }
          if (side > 0) a.idx.push(base, base + 2, base + 1, base, base + 3, base + 2)
          else a.idx.push(base, base + 1, base + 2, base, base + 2, base + 3)
        }
      }
    }
    }
    function kit() {
    // rooftop clutter: stair-head box, water tank, solar water heater, dish
    if (!isMosque && !pitched && !harput && t !== 4 && floors >= 2.5 && area > 60) {
      const rr = hash(bi * 9.7)
      const ry = y1 + 0.85
      const tryPlace = (ox: number, oz: number) => pointInPoly(p, cx + ox, cz + oz)
      if (tryPlace(0, 0) && area > 90) roofBoxes.push({ x: cx, y: ry, z: cz, sx: 2.6, sy: 2.5, sz: 2.8, ry: rr * 3, c: wc })
      if (rr > 0.25 && tryPlace(3.4, 1.5)) {
        roofTanks.push({ x: cx + 3.4, y: ry, z: cz + 1.5 })
      }
      if (rr > 0.45 && tryPlace(-3.2, -2)) {
        roofSolar.push({ x: cx - 3.2, y: ry, z: cz - 2, ry: rr * 6 })
      }
      if (rr > 0.6 && tryPlace(1.5, -3)) roofDishes.push({ x: cx + 1.5, y: ry, z: cz - 3, ry: rr * 9 })
    }

    if (isMosque) {
      // oriented bounding box from the longest edge
      let best = 0,
        ang = 0
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n
        const l = Math.hypot(p[j * 2] - p[i * 2], p[j * 2 + 1] - p[i * 2 + 1])
        if (l > best) {
          best = l
          ang = Math.atan2(p[j * 2 + 1] - p[i * 2 + 1], p[j * 2] - p[i * 2])
        }
      }
      const ca = Math.cos(ang),
        sa = Math.sin(ang)
      let u0 = 1e9,
        u1 = -1e9,
        v0 = 1e9,
        v1 = -1e9
      for (let i = 0; i < n; i++) {
        const u = (p[i * 2] - cx) * ca + (p[i * 2 + 1] - cz) * sa
        const v = -(p[i * 2] - cx) * sa + (p[i * 2 + 1] - cz) * ca
        u0 = Math.min(u0, u)
        u1 = Math.max(u1, u)
        v0 = Math.min(v0, v)
        v1 = Math.max(v1, v)
      }
      const mx = cx + ca * (u0 + u1) * 0.5 - sa * (v0 + v1) * 0.5
      const mz = cz + sa * (u0 + u1) * 0.5 + ca * (v0 + v1) * 0.5
      mosques.push({ x: mx, z: mz, y: minG, roofY: y1, w: u1 - u0, l: v1 - v0, angle: ang, name: b.n })
    }
    }
  }
  for (let i = 0; i < buildings.length; i++) house(i, null)

  const mat = makeFacadeMaterial()
  for (const [key, list] of tiles) {
    const [tx, tz] = key.split(',').map(Number)
    let walls: ShopWall[] = []
    later(group, {
      kind: 'buildings',
      x: (tx + 0.5) * TILE,
      z: (tz + 0.5) * TILE,
      r: TILE * 0.75,
      *make(into) {
        const a: Acc = { pos: [], nor: [], col: [], uv: [], meta: [], bay: [], idx: [], walls: [] }
        for (let i = 0; i < list.length; i++) {
          house(list[i], a)
          if (i % 12 === 11) yield
        }
        const g = new THREE.BufferGeometry()
        g.setAttribute('position', new THREE.Float32BufferAttribute(a.pos, 3))
        g.setAttribute('normal', new THREE.Float32BufferAttribute(a.nor, 3))
        g.setAttribute('color', new THREE.Float32BufferAttribute(a.col, 3))
        yield
        g.setAttribute('aUv', new THREE.Float32BufferAttribute(a.uv, 2))
        g.setAttribute('aMeta', new THREE.Float32BufferAttribute(a.meta, 4))
        while (a.bay.length < a.pos.length) a.bay.push(0)
        const bay = new THREE.Float32BufferAttribute(a.bay, 3)
        g.setAttribute('aBay', bay)
        // a shop may have been closed while the house was going up
        for (const w of a.walls) {
          w.attr = bay
          for (let v = 0; v < 4; v++) bay.setZ(w.vi + v, w.mask)
        }
        walls = a.walls
        g.setIndex(a.idx)
        g.computeBoundingSphere()
        const m = new THREE.Mesh(g, mat)
        m.castShadow = true
        m.receiveShadow = true
        into.add(m)
      },
      drop() {
        for (const w of walls) w.attr = undefined
        walls = []
      },
    })
  }
  // instanced rooftop details
  const dummy = new THREE.Object3D()
  const inst = (geo: THREE.BufferGeometry, mat: THREE.Material, items: { x: number; y: number; z: number; ry?: number; c?: THREE.Color }[], cast = true) => {
    // one batch per district block, so what is far away or behind the camera is not drawn
    const cells = new Map<string, typeof items>()
    for (const it of items) {
      const k = Math.floor(it.x / 400) + ',' + Math.floor(it.z / 400)
      const l = cells.get(k)
      if (l) l.push(it)
      else cells.set(k, [it])
    }
    geo.userData.shared = true
    for (const [k, l] of cells) {
      const [i, j] = k.split(',').map(Number)
      later(group, { kind: 'roof', x: (i + 0.5) * 400, z: (j + 0.5) * 400, r: 290, make: (into) => block(into, geo, mat, l, cast) })
    }
  }
  const block = (into: THREE.Group, geo: THREE.BufferGeometry, mat: THREE.Material, items: { x: number; y: number; z: number; ry?: number; c?: THREE.Color }[], cast: boolean) => {
    const im = new THREE.InstancedMesh(geo, mat, items.length)
    items.forEach((it, i) => {
      dummy.position.set(it.x, it.y, it.z)
      dummy.rotation.set(0, it.ry ?? 0, 0)
      const bx = it as { sx?: number; sy?: number; sz?: number }
      dummy.scale.set(bx.sx ?? 1, bx.sy ?? 1, bx.sz ?? 1)
      dummy.updateMatrix()
      im.setMatrixAt(i, dummy.matrix)
      if (it.c) im.setColorAt(i, it.c)
    })
    im.castShadow = cast
    im.receiveShadow = true
    im.computeBoundingSphere()
    into.add(im)
  }
  inst(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), new THREE.MeshStandardMaterial({ roughness: 0.9 }), roofBoxes)
  inst(new THREE.CylinderGeometry(0.75, 0.75, 1.5, 12).translate(0, 0.75, 0), new THREE.MeshStandardMaterial({ color: '#d7dde2', roughness: 0.5, metalness: 0.2 }), roofTanks)
  const solarGeo = new THREE.BoxGeometry(1.3, 0.06, 2.0)
  solarGeo.rotateX(-0.6)
  solarGeo.translate(0, 0.9, 0)
  inst(solarGeo, new THREE.MeshStandardMaterial({ color: '#25405e', roughness: 0.2, metalness: 0.6 }), roofSolar)
  const tankGeo = new THREE.CylinderGeometry(0.28, 0.28, 1.4, 10)
  tankGeo.rotateZ(Math.PI / 2)
  tankGeo.translate(0, 1.6, -0.7)
  inst(tankGeo, new THREE.MeshStandardMaterial({ color: '#e8ecee', roughness: 0.4 }), roofSolar)
  const dishGeo = new THREE.SphereGeometry(0.45, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2.4)
  dishGeo.rotateX(-1.2)
  dishGeo.translate(0, 1.1, 0)
  inst(dishGeo, new THREE.MeshStandardMaterial({ color: '#d9dcde', roughness: 0.4, side: THREE.DoubleSide }), roofDishes, false)
  return { group, mosques, heights, baseY, apts, shopWalls }
}

/** Domes and minarets for every mosque polygon — the skyline of Elazığ. */
export function buildMosques(mosques: MosqueInfo[]): THREE.Group {
  const group = new THREE.Group()
  const domeGeo = new THREE.SphereGeometry(1, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2)
  const domeMat = new THREE.MeshStandardMaterial({ color: '#8d9a97', roughness: 0.35, metalness: 0.6 })
  const parts: THREE.BufferGeometry[] = []
  const shaft = new THREE.CylinderGeometry(0.85, 1.15, 1, 12).translate(0, 0.5, 0)
  const bal = new THREE.CylinderGeometry(1.75, 1.45, 0.7, 12)
  const cap = new THREE.ConeGeometry(1.1, 4.2, 12)
  void parts
  const minaretMat = new THREE.MeshStandardMaterial({ color: '#efe8da', roughness: 0.7 })
  const capMat = new THREE.MeshStandardMaterial({ color: '#7f8a88', roughness: 0.4, metalness: 0.5 })
  const ringMat = new THREE.MeshStandardMaterial({ color: '#223322', emissive: new THREE.Color('#6dff9a'), emissiveIntensity: 0, roughness: 0.5 })
  ringMat.onBeforeCompile = (sh) => {
    sh.uniforms.uNight = shared.uNight
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uNight;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance = vec3(0.35, 1.0, 0.55) * uNight * 2.2;')
  }
  const nMin = mosques.length * 2
  const domes = new THREE.InstancedMesh(domeGeo, domeMat, mosques.length)
  const shafts = new THREE.InstancedMesh(shaft, minaretMat, nMin)
  const bals = new THREE.InstancedMesh(bal, minaretMat, nMin)
  const caps = new THREE.InstancedMesh(cap, capMat, nMin)
  const rings = new THREE.InstancedMesh(new THREE.TorusGeometry(1.3, 0.16, 6, 16).rotateX(Math.PI / 2), ringMat, nMin)
  const m4 = new THREE.Matrix4(),
    q = new THREE.Quaternion(),
    s = new THREE.Vector3(),
    pv = new THREE.Vector3()
  let mi = 0
  mosques.forEach((m, i) => {
    const R = Math.max(4, Math.min(m.w, m.l) * 0.38)
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), -m.angle)
    pv.set(m.x, m.roofY - 0.2, m.z)
    domes.setMatrixAt(i, m4.compose(pv, q, s.set(R, R * 0.95, R)))
    const H = 24 + hash(i * 1.9) * 9
    const cnt = m.w * m.l > 400 ? 2 : 1
    for (let k = 0; k < 2; k++) {
      const place = k < cnt
      const sx = k === 0 ? 1 : -1
      const lx = sx * (m.w / 2 + 1.4)
      const lz = (m.l / 2 + 1.4) * (k === 0 ? 1 : -1)
      const wx = m.x + Math.cos(m.angle) * lx - Math.sin(m.angle) * lz
      const wz = m.z + Math.sin(m.angle) * lx + Math.cos(m.angle) * lz
      const sc = place ? 1 : 0
      const y = m.y - 0.5
      const idQ = new THREE.Quaternion()
      shafts.setMatrixAt(mi, m4.compose(pv.set(wx, y, wz), idQ, s.set(sc, H * sc, sc)))
      bals.setMatrixAt(mi, m4.compose(pv.set(wx, y + H * 0.78, wz), idQ, s.set(sc, sc, sc)))
      rings.setMatrixAt(mi, m4.compose(pv.set(wx, y + H * 0.78 - 0.45, wz), idQ, s.set(sc, sc, sc)))
      caps.setMatrixAt(mi, m4.compose(pv.set(wx, y + H + 2.1 * sc, wz), idQ, s.set(sc, sc, sc)))
      mi++
    }
  })
  for (const im of [domes, shafts, bals, caps, rings]) {
    im.castShadow = true
    im.frustumCulled = false
    group.add(im)
  }
  return group
}
