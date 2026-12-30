import * as THREE from 'three'
import type { Quality } from './index'

/**
 * Cascaded sun shadows. Three shadow maps around the camera share one light: a fine one for the street in front of you, a middle
 * one for the block and a wide one that reaches 250 m. three's own CSM addon takes over onBeforeCompile of every material, which
 * would undo the road, wall and body shaders of this project; here the choice of cascade is written into the shared light chunk
 * instead, so every lit material has it without being touched.
 */
const RADIUS = [26, 85, 250]
const DEPTH = [300, 520, 900]
const BIAS = [-0.00012, -0.0002, -0.0003]
const NORMAL_BIAS = [0.025, 0.07, 0.22]
/** a distant map changes little from frame to frame */
const EVERY = [2, 4, 12]

const chunk = THREE.ShaderChunk as Record<string, string>
const DIR_SHADOW = /#if defined\( USE_SHADOWMAP \) && \( UNROLLED_LOOP_INDEX < NUM_DIR_LIGHT_SHADOWS \)[\s\S]*?#endif\s*RE_Direct\([^;]*;/
if (!chunk.lights_fragment_begin.includes('csmLit')) {
  const src = chunk.lights_fragment_begin
  if (!DIR_SHADOW.test(src)) throw new Error('cascades: light chunk of this three version is not the expected one')
  const [r0, r1, r2] = RADIUS.map((r) => r.toFixed(1))
  const tap = (i: number) => `getShadow( directionalShadowMap[ ${i} ], directionalLightShadows[ ${i} ].shadowMapSize, directionalLightShadows[ ${i} ].shadowIntensity, directionalLightShadows[ ${i} ].shadowBias, directionalLightShadows[ ${i} ].shadowRadius, vDirectionalShadowCoord[ ${i} ] )`
  // two metres towards the sun, in the depth of the near map
  const up2 = (2 / DEPTH[0]).toFixed(5)
  chunk.lights_fragment_begin = src
    .replace(
      DIR_SHADOW,
      (own) => `#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS == 3 && ( UNROLLED_LOOP_INDEX < 3 )
			// the three maps belong to one sun: it is added once, with the shadow of the cascade this point lies in
			#if UNROLLED_LOOP_INDEX == 0
			directLight.color *= csmLit;
			RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
			#endif
		#else
		${own}
		#endif`,
    )
    .replace(
      'IncidentLight directLight;',
      `IncidentLight directLight;
#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS == 3
	float csmLit = 1.0;
	if ( receiveShadow ) {
		float csmD = length( geometryPosition );
		if ( csmD < ${r0} ) {
			csmLit = ${tap(0)};
			// contact hardening: what is thrown from more than two metres away has a wide soft edge, what stands on the ground a crisp one.
			// The compare sampler gives no depth, so both kinds of caster are told apart by asking again from two metres nearer the sun.
			// Written out by hand with one turned pattern for all: three calls of getShadow made every material slow to compile.
			vec3 csmP = vDirectionalShadowCoord[ 0 ].xyz / vDirectionalShadowCoord[ 0 ].w;
			#ifdef USE_REVERSED_DEPTH_BUFFER
			csmP.z += ${up2} - directionalLightShadows[ 0 ].shadowBias;
			#else
			csmP.z += directionalLightShadows[ 0 ].shadowBias - ${up2};
			#endif
			float csmPhi = interleavedGradientNoise( gl_FragCoord.xy ) * PI2;
			vec2 csmA = vec2( cos( csmPhi ), sin( csmPhi ) ) / directionalLightShadows[ 0 ].shadowMapSize, csmB = vec2( - csmA.y, csmA.x );
			#define CSM_T( u, v ) texture( directionalShadowMap[ 0 ], vec3( csmP.xy + csmA * u + csmB * v, csmP.z ) )
			float csmFar = ( CSM_T( 1.2, 0.0 ) + CSM_T( -0.6, 1.04 ) + CSM_T( -0.6, -1.04 ) ) / 3.0;
			float csmWide = ( csmFar + CSM_T( -4.4, 0.4 ) + CSM_T( 2.6, -4.3 ) + CSM_T( 2.9, 5.6 ) + CSM_T( -5.2, -6.0 ) + CSM_T( 8.6, 0.6 ) + CSM_T( -5.0, 6.9 ) ) / 7.0;
			csmLit = csmWide * clamp( ( csmLit + 0.03 ) / ( csmFar + 0.03 ), 0.0, 1.0 );
			float k = smoothstep( ${r0} * 0.82, ${r0} * 0.98, csmD );
			if ( k > 0.0 ) csmLit = mix( csmLit, ${tap(1)}, k );
		} else if ( csmD < ${r1} ) {
			csmLit = ${tap(1)};
			float k = smoothstep( ${r1} * 0.85, ${r1} * 0.98, csmD );
			if ( k > 0.0 ) csmLit = mix( csmLit, ${tap(2)}, k );
		} else if ( csmD < ${r2} ) csmLit = mix( ${tap(2)}, 1.0, smoothstep( ${r2} * 0.85, ${r2} * 0.98, csmD ) );
	}
#endif`,
    )
}

// specular anti-aliasing: where the relief changes from pixel to pixel the highlight is widened instead of flickering
if (!chunk.lights_physical_fragment.includes('saaV')) {
  const was = 'material.roughness = min( material.roughness, 1.0 );'
  if (!chunk.lights_physical_fragment.includes(was)) throw new Error('cascades: material chunk of this three version is not the expected one')
  chunk.lights_physical_fragment = chunk.lights_physical_fragment.replace(
    was,
    `${was}
{ vec3 saaX = dFdx( normal ), saaY = dFdy( normal );
  float saaV = min( 0.35 * ( dot( saaX, saaX ) + dot( saaY, saaY ) ), 0.16 );
  float saaA = material.roughness * material.roughness;
  material.roughness = sqrt( sqrt( min( saaA * saaA + saaV, 1.0 ) ) ); }`,
  )
}

const right = new THREE.Vector3(),
  up = new THREE.Vector3(),
  at = new THREE.Vector3(),
  Y = new THREE.Vector3(0, 1, 0)

export class SunShadows {
  readonly lights: THREE.DirectionalLight[] = []
  /** the weaker of sun and moon, without shadows; always present so the shaders never have to be rebuilt at dusk */
  private rest = new THREE.DirectionalLight()
  private n = 0
  private single = false
  private on = true
  /** 0..2: how much less often the maps are drawn on a struggling computer */
  slow = 0
  constructor(private scene: THREE.Scene) {
    for (let i = 0; i < 3; i++) {
      const l = new THREE.DirectionalLight()
      l.castShadow = true
      l.shadow.autoUpdate = false
      l.shadow.needsUpdate = true
      l.shadow.mapSize.set(2048, 2048)
      this.lights.push(l)
      // not in the sky's group: that one travels with the camera and would carry the shadow box along twice
      scene.add(l, l.target)
      this.box(i, RADIUS[i])
    }
    scene.add(this.rest, this.rest.target)
  }
  private box(i: number, r: number) {
    const s = this.lights[i].shadow,
      c = s.camera
    c.left = c.bottom = -r
    c.right = c.top = r
    c.near = 1
    c.far = DEPTH[i]
    c.updateProjectionMatrix()
    s.bias = BIAS[i]
    s.normalBias = NORMAL_BIAS[i]
    s.radius = [2.6, 2, 1.5][i]
    s.needsUpdate = true
  }
  /** Performans: none. Orta and phones: one map. Yüksek and Ultra: three cascades. */
  setQuality(q: Quality, touch: boolean) {
    this.on = q !== 'low'
    this.single = touch || q === 'medium'
    const size = touch ? 1024 : 2048
    this.lights.forEach((l, i) => {
      l.visible = i === 0 || (this.on && !this.single)
      l.castShadow = this.on
      const s = l.shadow
      if (s.mapSize.x !== size) {
        s.mapSize.set(size, size)
        s.map?.dispose()
        s.map = null
      }
    })
    this.box(0, this.single ? 90 : RADIUS[0])
    if (this.single) {
      this.lights[0].shadow.camera.far = DEPTH[1]
      this.lights[0].shadow.camera.updateProjectionMatrix()
      this.lights[0].shadow.normalBias = NORMAL_BIAS[1]
    }
    this.n = 0
  }
  /** returns whether a map has to be drawn this frame */
  update(key: THREE.DirectionalLight, other: THREE.DirectionalLight, dir: THREE.Vector3, otherDir: THREE.Vector3, eye: THREE.Vector3, focus: THREE.Vector3, jump: boolean): boolean {
    this.rest.color.copy(other.color)
    this.rest.intensity = other.intensity
    this.rest.target.position.copy(eye)
    this.rest.position.copy(eye).addScaledVector(otherDir, 100)
    right.crossVectors(dir, Y).normalize()
    up.crossVectors(right, dir).normalize()
    let any = false
    const first = this.n === 0
    this.n++
    this.lights.forEach((l, i) => {
      l.color.copy(key.color)
      // only the first one lights the scene, see the shader above
      l.intensity = i === 0 ? key.intensity : 0
      const due = first || jump || (this.n + i) % (EVERY[i] * (1 + this.slow)) === 0
      if (this.on && !due) return
      const c = l.shadow.camera
      const texel = (c.right - c.left) / l.shadow.mapSize.x
      const from = this.single ? focus : eye
      at.copy(right).multiplyScalar(Math.round(from.dot(right) / texel) * texel)
      at.addScaledVector(up, Math.round(from.dot(up) / texel) * texel).addScaledVector(dir, from.dot(dir))
      l.target.position.copy(at)
      l.position.copy(at).addScaledVector(dir, c.far * 0.5)
      l.updateMatrixWorld()
      l.target.updateMatrixWorld()
      if (this.on && l.visible) {
        l.shadow.needsUpdate = true
        any = true
      }
    })
    return any
  }
  private seen = [0, 1, 2].map(() => new THREE.Frustum())
  private m4 = new THREE.Matrix4()
  /** what the maps that are drawn in this picture can see */
  frusta(): THREE.Frustum[] {
    const out: THREE.Frustum[] = []
    this.lights.forEach((l, i) => {
      if (!this.on || !l.visible || !l.castShadow || !l.shadow.needsUpdate) return
      l.shadow.updateMatrices(l)
      const c = l.shadow.camera
      out.push(this.seen[i].setFromProjectionMatrix(this.m4.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse), c.coordinateSystem, c.reversedDepth))
    })
    return out
  }
  dispose() {
    for (const l of this.lights) {
      l.shadow.map?.dispose()
      this.scene.remove(l, l.target)
    }
    this.scene.remove(this.rest, this.rest.target)
  }
}
