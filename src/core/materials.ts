import * as THREE from 'three';

/** Uniforms shared by every surface, so light, wind and the gull's shadow agree everywhere. */
export const shared = {
  uTime: { value: 0 },
  uGullShadow: { value: null as THREE.DepthTexture | null },
  uGullShadowMatrix: { value: new THREE.Matrix4() },
  uFolkShadow: { value: null as THREE.DepthTexture | null },
  uFolkShadowMatrix: { value: new THREE.Matrix4() },
  uNoise: { value: null as THREE.Texture | null },
  /** gull position in view space: scenery between it and the lens dissolves */
  uGullFeet: { value: 0 },
  uGullView: { value: new THREE.Vector3(0, 0, -3) },
};

export const SUN_DIR = new THREE.Vector3(-0.62, 0.6, 0.42).normalize();
export const SUN_COLOR = new THREE.Color('#FFE3B8');
export const FOG_COLOR = new THREE.Color('#D8E6E4');

const VERT_PARS = /* glsl */ `
attribute vec4 mat;
varying vec4 vMat;
varying vec2 vUvD;
varying vec3 vWPos;
varying vec3 vGullShadow;
varying vec3 vFolkShadow;
uniform mat4 uGullShadowMatrix;
uniform mat4 uFolkShadowMatrix;
uniform float uTime;
`;
const FRAG_PARS = /* glsl */ `
varying vec4 vMat;
varying vec2 vUvD;
varying vec3 vWPos;
varying vec3 vGullShadow;
varying vec3 vFolkShadow;
uniform highp sampler2DShadow uFolkShadow;
uniform highp sampler2DShadow uGullShadow;
uniform sampler2D uNoise;
uniform float uTime;
uniform vec3 uGullView;
uniform float uGullFeet;
float folkShadow() {
  vec3 q = vFolkShadow; float edge = max(abs(q.x - 0.5), abs(q.y - 0.5)); if (edge > 0.499 || q.z > 1.0) return 1.0;
  float o = 0.8 / 1536.0; return mix(0.25 * (texture(uFolkShadow, q + vec3(o, 0.5 * o, 0.0)) + texture(uFolkShadow, q + vec3(-0.5 * o, o, 0.0)) + texture(uFolkShadow, q + vec3(-o, -0.5 * o, 0.0)) + texture(uFolkShadow, q + vec3(0.5 * o, -o, 0.0))), 1.0, smoothstep(0.44, 0.499, edge));
}
float gullShadow() {
  vec3 q = vGullShadow;
  if (q.x < 0.002 || q.x > 0.998 || q.y < 0.002 || q.y > 0.998 || q.z > 1.0) return 1.0;
  float o = 1.1 / 1024.0;
  return 0.2 * (texture(uGullShadow, q) + texture(uGullShadow, q + vec3(o, 0.4 * o, 0.0)) + texture(uGullShadow, q + vec3(-0.4 * o, o, 0.0)) + texture(uGullShadow, q + vec3(-o, -0.4 * o, 0.0)) + texture(uGullShadow, q + vec3(0.4 * o, -o, 0.0)));
}
`;

// The sun loop gains two things: the gull's own crisp moving shadow, and light glowing through thin things.
const SUN_LOOP = THREE.ShaderChunk.lights_fragment_begin.replace(
  /getDirectionalLightInfo\( directionalLight, directLight \);([\s\S]*?)RE_Direct\( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight \);/,
  `getDirectionalLightInfo( directionalLight, directLight );
   vec3 openSun = directLight.color;
   $1
   directLight.color *= gullShadow() * folkShadow();
   RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
   reflectedLight.directDiffuse += openSun * BRDF_Lambert( material.diffuseColor ) * saturate( -dot( geometryNormal, directLight.direction ) + 0.15 ) * vMat.w * vec3(1.0, 0.86, 0.66);`,
);
if (SUN_LOOP === THREE.ShaderChunk.lights_fragment_begin) console.warn('Sun loop patch did not apply');

const SEE_THROUGH = /* glsl */ `
  { vec3 f = -vViewPosition; float gd = -uGullView.z, fd = -f.z;
    if (fd < gd - 0.35 && vWPos.y > uGullFeet) {
      vec2 off = f.xy / fd - uGullView.xy / gd;
      float hide = smoothstep(0.62, 0.34, length(off * vec2(1.0, 0.8))) * smoothstep(0.35, 0.7, gd - fd);
      hide = max(hide, smoothstep(1.1, 0.6, fd));
      float d = fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715))));
      if (d < hide * 1.01) discard;
    } }`;

export interface SurfaceOptions {
  name: string;
  side?: THREE.Side;
  vertex?: string; // runs after begin_vertex: may edit `transformed`
  vertexPars?: string;
  fragmentPars?: string;
  /** may edit diffuseColor, and set `rough` */
  color?: string;
  normal?: string;
  emissive?: string;
  uniforms?: Record<string, THREE.IUniform>;
  transparent?: boolean;
  /** dissolve when standing between the camera and the gull */
  seeThrough?: boolean;
}

export function surface(o: SurfaceOptions): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, side: o.side ?? THREE.FrontSide, transparent: o.transparent ?? false });
  m.name = o.name;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shared, o.uniforms);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\n' + VERT_PARS + (o.vertexPars ?? ''))
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n vMat = mat; vUvD = uv;\n ${o.vertex ?? ''}`)
      .replace('#include <fog_vertex>', `#include <fog_vertex>
        vec4 wp = vec4( transformed, 1.0 );
        #ifdef USE_INSTANCING
          wp = instanceMatrix * wp;
        #endif
        wp = modelMatrix * wp; vWPos = wp.xyz;
        vGullShadow = ( uGullShadowMatrix * vec4( wp.xyz + inverseTransformDirection( transformedNormal, viewMatrix ) * 0.012, 1.0 ) ).xyz;
        vFolkShadow = ( uFolkShadowMatrix * vec4( wp.xyz + inverseTransformDirection( transformedNormal, viewMatrix ) * 0.03, 1.0 ) ).xyz;`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\n' + FRAG_PARS + (o.fragmentPars ?? ''))
      .replace('#include <color_fragment>', `#include <color_fragment>\n ${o.seeThrough ? SEE_THROUGH : ''}\n float rough = vMat.x;\n ${o.color ?? ''}`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = rough;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n ${o.normal ?? ''}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n ${o.emissive ?? ''}`)
      .replace('#include <lights_fragment_begin>', SUN_LOOP);
  };
  m.customProgramCacheKey = () => o.name;
  return m;
}
