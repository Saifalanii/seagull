import * as THREE from 'three';
import type { Baked } from '../core/assets.ts';
import { surface, shared, SUN_DIR, SUN_COLOR, FOG_COLOR } from '../core/materials.ts';
import type { Stage } from '../core/Stage.ts';
import { Fires } from './Fires.ts';
import { SKY, setSky, type Look } from './looks.ts';
import { ground, PROPS, PALMS, SPAN } from './layout.ts';

const WIND = /* glsl */ `
  #ifdef USE_INSTANCING
    vec3 wo = (instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
  #else
    vec3 wo = transformed * 0.35;
  #endif
  float gust = 0.6 + 0.4 * sin(uTime * 0.7 + wo.x * 0.12 + wo.z * 0.08);
  float ph = uTime * 2.3 + wo.x * 0.5 + wo.z * 0.35;
  transformed += mat.z * gust * uGust * vec3( sin(ph + position.y * 1.4) * 0.16 + 0.05, sin(ph * 1.7 + position.x * 5.0 + position.z * 3.0) * 0.06, cos(ph * 0.8 + position.x * 2.0) * 0.1 );
`;
/** Fabric weave, wood grain and wicker, chosen per vertex by the generator. */
const DETAIL = /* glsl */ `
  float kind = floor(vMat.y * 4.0 + 0.5);
  if (kind > 0.5) {
    float px = fwidth(vUvD.x) + fwidth(vUvD.y);
    if (kind < 1.5) { vec2 t = vUvD * 700.0; float f = clamp(1.0 - px * 420.0, 0.0, 1.0); diffuseColor.rgb *= 1.0 + f * 0.09 * (sin(t.x) * sin(t.y)); diffuseColor.rgb *= 0.95 + 0.1 * texture2D(uNoise, vUvD * 1.4).r; }
    else if (kind < 2.5) { float g = texture2D(uNoise, vec2(vUvD.x * 3.2, vUvD.y * 0.22)).g, h = texture2D(uNoise, vec2(vUvD.x * 9.0, vUvD.y * 0.5)).r; diffuseColor.rgb *= 0.7 + 0.42 * g + 0.2 * h; rough = clamp(rough + (0.5 - g) * 0.3, 0.2, 1.0); }
    else { diffuseColor.rgb *= 0.9 + 0.2 * texture2D(uNoise, vUvD * vec2(1.0, 4.0)).g; }
  }
`;

/** Closes the umbrellas: every point of the cloth slides in against its pole. */
const FOLD = /* glsl */ `
  if (uFold > 0.5) for (int i = 0; i < 7; i++) { vec2 fd = position.xz - uShade[i].xy; float fr = length(fd), fh = position.y - uShade[i].z;
    if (fr < 1.6 && fr > 0.06 && fh > 1.6) { float k = min(fr / 1.42, 1.0), under = fh - (2.5 - 0.5 * pow(fr / 1.32, 1.7)), ang = atan(fd.y, fd.x), w = (0.045 + 0.1 * sin(k * 2.5)) * (0.78 + 0.22 * cos(ang * 8.0));
      transformed = vec3(uShade[i].x + fd.x / fr * w, uShade[i].z + 2.5 - fr * 0.92 + under, uShade[i].y + fd.y / fr * w); FOLDED } }
`;
const SHADES = PROPS.filter((p) => p.kind === 'umbrella').map((p) => new THREE.Vector3(p.at[0], p.at[1], ground(...p.at))), FOLD_U = { uFold: { value: 0 }, uShade: { value: SHADES } }, FOLD_P = 'uniform float uFold; uniform vec3 uShade[7];\n';
const SKY_GLSL = /* glsl */ `
uniform vec3 uLow, uMid, uTop, uGlow, uHalo; uniform float uGlowK;
vec3 skyColor(vec3 d, vec3 sun) {
  float h = max(d.y, 0.0), s = max(dot(d, sun), 0.0);
  vec3 c = mix(uLow, uMid, smoothstep(0.0, 0.32, h));
  c = mix(c, uTop, smoothstep(0.2, 0.95, h));
  c = mix(c, uGlow, clamp(exp(-h * 9.0) * (0.35 + 0.5 * pow(s, 3.0)) * uGlowK, 0.0, 1.0));
  return c + uHalo * (pow(s, 7.0) * 0.16 + pow(s, 60.0) * 0.32);
}`;

export class World {
  readonly group = new THREE.Group();
  private water!: THREE.ShaderMaterial;
  private clouds!: THREE.Mesh; private boat!: THREE.Mesh; private buoys!: THREE.Mesh;
  readonly sky: THREE.Mesh; look!: (k: Look) => void; private now: Look | '' = ''; private fit!: () => void; private rain!: THREE.Mesh; readonly fires = new Fires(); /** one per lifeguard, after dark */ torches: THREE.Mesh[] = []; /** which way the wind blows, -1 to 1 */ readonly slant = { value: 1 };

  constructor(stage: Stage, baked: Baked, tex: { sand: THREE.Texture; water: THREE.Texture; ground: THREE.Texture }) {
    const { scene, sun, renderer } = stage, G = baked.geometry, add = (o: THREE.Object3D) => (this.group.add(o), o);
    scene.fog = new THREE.Fog(FOG_COLOR, 40, 420); scene.add(this.group);

    const skyMat = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: SKY,
      vertexShader: 'varying vec3 d; void main(){ d = position; vec4 p = projectionMatrix * mat4(mat3(modelViewMatrix)) * vec4(position, 1.0); gl_Position = p.xyww; }',
      fragmentShader: `varying vec3 d; uniform vec3 sun, uDisc; uniform float uStars; ${SKY_GLSL}
        void main(){ vec3 n = normalize(d); vec3 c = skyColor(n, sun); float s = dot(n, sun); c += uDisc * smoothstep(0.9988, 0.9993, s); if (uStars > 0.5 && n.y > 0.02) { vec3 q = n * 90.0, f = fract(q) - 0.5, k = floor(q); float h = fract(sin(dot(k, vec3(12.99, 78.23, 37.72))) * 43758.5); c += vec3(0.85, 0.92, 1.0) * step(0.965, h) * smoothstep(0.22, 0.0, length(f)) * smoothstep(0.02, 0.25, n.y); } gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        }` });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 24), skyMat); this.sky.frustumCulled = false; this.sky.renderOrder = 5; add(this.sky);

    // image-based light: our own sky above, warm sand bounce below
    const envScene = new THREE.Scene(), envMat = new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: SKY, vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec3 d; uniform vec3 sun, uBounce; ${SKY_GLSL} void main(){ vec3 n = normalize(d); vec3 c = skyColor(n, sun) * vec3(1.16, 1.0, 0.98); c = mix(uBounce, c, smoothstep(-0.12, 0.06, n.y)); gl_FragColor = vec4(c, 1.0); }` });
    envScene.add(new THREE.Mesh(new THREE.SphereGeometry(5, 32, 20), envMat));
    const pm = new THREE.PMREMGenerator(renderer); let env: THREE.WebGLRenderTarget | null = null;
    /** Another time of day: new sky, light, reflections and shadows, on the same beach. */
    this.look = (k) => {
      if (this.now === k) return; this.now = k; FOLD_U.uFold.value = k === 'night' || k === 'storm' || k === 'mist' ? 1 : 0; const l = setSky(k), old = env; env = pm.fromScene(envScene, 0.03); scene.environment = env.texture; old?.dispose(); scene.environmentIntensity = l.env;
      const fog = scene.fog as THREE.Fog; fog.color.copy(FOG_COLOR); fog.near = l.near; fog.far = l.far; sun.color.copy(SUN_COLOR); sun.intensity = l.power; if (this.clouds) this.clouds.visible = !l.mist; this.rain.visible = !!l.rain; this.fit(); renderer.shadowMap.needsUpdate = true;
    };

    const uSand = { value: tex.sand }, uGround = { value: tex.ground };
    const sand = surface({ name: 'sand', uniforms: { uSand, uGround },
      fragmentPars: 'uniform sampler2D uSand; uniform sampler2D uGround; float wet = 0.0; vec4 s1; vec4 s2;',
      color: `
        vec2 q = vWPos.xz;
        s1 = texture2D(uSand, q * 0.31); s2 = texture2D(uSand, q.yx * 0.083 + 0.37);
        float ao = texture2D(uGround, q / ${SPAN}.0 + 0.5).r;
        float edge = vWPos.y + (texture2D(uNoise, q * 0.07).r - 0.5) * 0.22;
        wet = smoothstep(0.27, 0.12, edge);
        float grain = s1.a - 0.5; float near = clamp(1.0 - length(vViewPosition) * 0.09, 0.0, 1.0);
        diffuseColor.rgb *= 0.86 + 0.26 * smoothstep(0.25, 0.75, s1.b * 0.6 + s2.b * 0.4) + grain * 0.1 * near;
        diffuseColor.rgb *= mix(vec3(0.62, 0.52, 0.52), vec3(1.0), ao);
        // a faint tide line of darker, coarser sand
        diffuseColor.rgb *= 1.0 - 0.16 * smoothstep(0.05, 0.0, abs(edge - 0.36)) * smoothstep(0.35, 0.65, texture2D(uNoise, q * 0.6).g);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.60, 0.53, 0.47), wet);
        rough = mix(0.96, 0.3, wet * wet);`,
      normal: `
        vec2 bump = (s1.xy - 0.5) * 1.5 * (0.35 + 0.65 * near) + (s2.xy - 0.5) * 1.0;
        bump *= 1.0 - 0.85 * wet;
        normal = normalize(normal + mat3(viewMatrix) * vec3(bump.x, 0.0, bump.y));` });
    for (const n in G) if (n.startsWith('land')) { const land = new THREE.Mesh(G[n], sand); land.receiveShadow = true; add(land); }

    const props = surface({ name: 'props', seeThrough: true, side: THREE.DoubleSide, uniforms: FOLD_U, vertexPars: FOLD_P, vertex: WIND + FOLD.replace('FOLDED', 'vNormal = normalize(normalMatrix * vec3(fd.x / fr, 0.25, fd.y / fr));'), color: DETAIL });
    const solid = surface({ name: 'solid', seeThrough: true, vertex: WIND, color: DETAIL });
    const dark = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide }); dark.onBeforeCompile = (s) => { Object.assign(s.uniforms, FOLD_U); s.vertexShader = FOLD_P + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + FOLD.replace('FOLDED', '')); };
    for (const n in G) if (n.startsWith('camp')) { const m = new THREE.Mesh(G[n], props); m.customDepthMaterial = dark; m.castShadow = m.receiveShadow = true; add(m); }
    for (const n of ['rocks', 'scatter']) { const m = new THREE.Mesh(G[n], n === 'scatter' ? props : solid); m.castShadow = m.receiveShadow = true; add(m); }
    this.buoys = add(new THREE.Mesh(G.buoys, solid)) as THREE.Mesh;
    this.boat = add(new THREE.Mesh(G.sailboat, props)) as THREE.Mesh; this.boat.position.set(-60, 0, -120); this.boat.rotation.y = 1.2; this.boat.scale.setScalar(1.6);
    add(new THREE.Mesh(G.islands, surface({ name: 'far', color: 'rough = 1.0;' })));

    const foliage = surface({ name: 'foliage', seeThrough: true, side: THREE.DoubleSide, vertex: WIND });
    const D = new THREE.Object3D(), trunk = surface({ name: 'trunk', seeThrough: true, color: DETAIL });
    for (const p of PALMS) for (const [g, m] of [[G.palmTrunk, trunk], [G.palmLeaves, foliage]] as const) { const o = new THREE.Mesh(g, m); o.position.set(p.at[0], ground(...p.at), p.at[1]); o.rotation.y = p.yaw; o.scale.setScalar(p.s); o.castShadow = true; o.receiveShadow = true; add(o); }
    // plants are batched in strips so whole strips can be skipped when out of view
    const strips = (list: number[][], g: THREE.BufferGeometry, cast: boolean) => { const bins = new Map<number, number[][]>(); for (const q of list) { const k = Math.floor((q[0] + 40) / 16); bins.set(k, [...(bins.get(k) ?? []), q]); } for (const b of bins.values()) { const im = new THREE.InstancedMesh(g, foliage, b.length); b.forEach((q, i) => { D.position.set(q[0], q[1], q[2]); D.rotation.set(0, q[3], 0); D.scale.setScalar(q[4]); D.updateMatrix(); im.setMatrixAt(i, D.matrix); }); im.computeBoundingSphere(); im.castShadow = cast; im.receiveShadow = true; add(im); } };
    strips(baked.meta.grass, G.grass, true); strips(baked.meta.shrubs, G.shrub, true);

    const cloud = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }); cloud.onBeforeCompile = (s) => { Object.assign(s.uniforms, { sun: SKY.sun, uCloud: SKY.uCloud });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vN; varying vec3 vP;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vN = normal; vP = position;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vN; varying vec3 vP; uniform vec3 sun, uCloud;').replace('#include <color_fragment>', `#include <color_fragment>
        float l = dot(normalize(vN), sun) * 0.5 + 0.5; diffuseColor.rgb *= mix(vec3(0.74, 0.83, 0.95), vec3(1.16, 1.08, 0.96), smoothstep(0.25, 0.85, l));
        diffuseColor.rgb = mix(vec3(0.86, 0.9, 0.87), diffuseColor.rgb, smoothstep(10.0, 75.0, vP.y)) * uCloud;`); };
    this.clouds = add(new THREE.Mesh(G.clouds, cloud)) as THREE.Mesh;

    this.water = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: false,
      uniforms: { ...shared, ...SKY, uWater: { value: tex.water }, sunCol: { value: SUN_COLOR }, fogCol: { value: FOG_COLOR } },
      vertexShader: /* glsl */ `
        attribute vec4 color2; varying vec3 w; varying float bed; varying float lift; uniform float uTime; uniform mat4 uGullShadowMatrix; varying vec3 gs;
        void main() {
          bed = (0.5 - color.x) * 10.0; vec3 p = position; float off = smoothstep(0.1, -2.5, bed);
          float swell = sin(p.z * 0.42 + uTime * 0.95 + sin(p.x * 0.11) * 1.6) * 0.085 + sin(p.x * 0.33 + p.z * 0.21 - uTime * 0.7) * 0.05;
          // the wash that slides up the sand and drains back
          float wash = 0.045 + 0.062 * sin(uTime * 0.62 + sin(p.x * 0.16) * 1.4 + p.x * 0.05) + 0.018 * sin(uTime * 1.3 + p.x * 0.3);
          float fade = 1.0 - smoothstep(60.0, 160.0, length(p.xz));
          lift = mix(wash, swell, off) * fade; p.y = lift; w = p; gs = (uGullShadowMatrix * vec4(p, 1.0)).xyz;
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        precision highp float; varying vec3 w; varying float bed; varying float lift; varying vec3 gs; uniform float uTime; uniform sampler2D uWater; uniform sampler2D uNoise; uniform vec3 sun; uniform vec3 sunCol; uniform vec3 fogCol, uSea, uFarSea, uFarSun; uniform vec2 uMist; uniform highp sampler2DShadow uGullShadow;
        ${SKY_GLSL}
        void main() {
          float depth = lift - bed; if (depth <= 0.0) discard;
          vec3 toCam = cameraPosition - w; float dist = length(toCam); vec3 V = toCam / dist;
          vec4 a = texture2D(uWater, w.xz * 0.105 + vec2(0.012, 0.021) * uTime), b = texture2D(uWater, w.zx * 0.043 - vec2(0.013, 0.008) * uTime), c = texture2D(uWater, w.xz * 0.012 + vec2(0.002, 0.004) * uTime);
          float far = smoothstep(20.0, 140.0, dist), calm = smoothstep(0.0, 0.5, depth);
          vec2 n2 = ((a.xy - 0.5) * (1.0 - far) * 0.55 + (b.xy - 0.5) * 0.6 * (1.0 - 0.6 * far) + (c.xy - 0.5) * 0.5) * (0.35 + 0.65 * calm);
          vec3 N = normalize(vec3(n2.x, 1.0, n2.y));
          vec3 shallow = vec3(0.36, 0.83, 0.76), mid = vec3(0.075, 0.54, 0.60), deep = vec3(0.022, 0.235, 0.40);
          vec3 col = mix(shallow, mid, smoothstep(0.1, 1.3, depth)); col = mix(col, deep, smoothstep(1.0, 4.6, depth));
          col *= 0.86 + 0.32 * smoothstep(0.35, 0.8, b.w / 0.6 * 0.5 + 0.25);
          float caust = smoothstep(0.55, 0.95, a.z) * smoothstep(0.06, 0.4, depth) * smoothstep(1.8, 0.4, depth); col += vec3(0.35, 0.4, 0.3) * caust * 0.22;
          col *= uSea; float F = 0.03 + 0.8 * pow(1.0 - max(dot(N, V), 0.0), 5.0); vec3 R = reflect(-V, N); R.y = abs(R.y);
          col = mix(col, skyColor(R, sun), clamp(F, 0.0, 0.72));
          float sh = (gs.x > 0.0 && gs.x < 1.0 && gs.y > 0.0 && gs.y < 1.0) ? texture(uGullShadow, gs) : 1.0; col *= 0.62 + 0.38 * sh;
          vec3 H = normalize(V + sun); float sp = pow(max(dot(N, H), 0.0), 420.0) * 5.0 + pow(max(dot(N, H), 0.0), 60.0) * 0.12; col += sunCol * sp * calm * sh;
          // foam: a bright lip at the edge, lace trailing behind it, and rolling lines further out
          float n = texture2D(uNoise, w.xz * 0.35 + uTime * 0.01).r; float lace = a.z * 0.55 + texture2D(uWater, w.xz * 0.23 - uTime * 0.012).z * 0.6;
          float lip = smoothstep(0.034 + 0.03 * n, 0.0, depth);
          float trail = smoothstep(0.24, 0.02, depth) * smoothstep(0.42, 0.8, lace);
          float roll = 0.0; float ph = -bed * 3.1 + uTime * 0.62 + sin(w.x * 0.16) * 1.4 + w.x * 0.05; float band = smoothstep(0.8, 1.0, sin(ph)) * smoothstep(0.1, 0.3, depth) * smoothstep(1.7, 0.6, depth); roll = band * smoothstep(0.3, 0.75, lace + (n - 0.5) * 0.8);
          float crest = smoothstep(0.09, 0.13, lift) * smoothstep(0.75, 1.05, lace) * smoothstep(1.2, 2.0, depth) * (1.0 - far) * 0.3;
          float foam = clamp(lip + trail * 0.85 + roll * 0.95 + crest, 0.0, 1.0);
          col = mix(col, vec3(0.98, 0.97, 0.93) * min(uSea * 1.25 + 0.06, vec3(1.0)) * (0.72 + 0.28 * sh), foam);
          float alpha = mix(0.16, 0.93, 1.0 - exp(-depth * 2.6)); alpha = max(alpha, foam * 0.96); alpha = max(alpha, clamp(F, 0.0, 0.6)); alpha *= smoothstep(0.0, 0.006, depth);
          col = mix(col, mix(uFarSea, uFarSun, pow(max(dot(-V, normalize(vec3(sun.x, 0.0, sun.z))), 0.0), 3.0)), smoothstep(90.0, 640.0, dist) * 0.85);
          float haze = smoothstep(uMist.x, uMist.y, dist); col = mix(col, fogCol, haze); alpha = max(alpha, haze);
          gl_FragColor = vec4(col, alpha);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`.replace('uniform sampler2D uNoise;', 'uniform sampler2D uNoise;'), vertexColors: true });
    this.water.vertexShader = this.water.vertexShader.replace('attribute vec4 color2; ', '');
    const sea = new THREE.Mesh(G.water, this.water); sea.frustumCulled = false; sea.renderOrder = 10; add(sea);

    // The sun never moves, so the beach's shadows are drawn once at full quality and then reused.
    sun.castShadow = true; const sc = sun.shadow.camera; sun.shadow.mapSize.set(3072, 1536); this.fit = () => { // fitted round everything that stands on the beach
      const m = new THREE.Matrix4().lookAt(SUN_DIR, new THREE.Vector3(), new THREE.Vector3(0, 1, 0)).invert(), box = new THREE.Box3(); for (const x of [-48, 48]) for (const y of [0, 5]) for (const z of [-15, 23]) box.expandByPoint(new THREE.Vector3(x, y, z).applyMatrix4(m));
      const c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3()), at = c.clone().applyMatrix4(m.invert()); sun.target.position.copy(at); sun.position.copy(at).addScaledVector(SUN_DIR, 80); sc.left = -s.x / 2; sc.right = s.x / 2; sc.top = s.y / 2; sc.bottom = -s.y / 2; sc.near = 5; sc.far = 190; sc.updateProjectionMatrix(); }; sun.shadow.normalBias = 0.09; sun.shadow.bias = -0.0008; sun.shadow.radius = 1.4;
    renderer.shadowMap.autoUpdate = false;
    // slanting rain that travels with the camera
    const N = 420, seed = new Float32Array(N * 3).map(() => Math.random()), rg = new THREE.InstancedBufferGeometry(); rg.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0]), 3)); rg.setIndex([0, 1, 2, 0, 2, 3]); rg.setAttribute('seed', new THREE.InstancedBufferAttribute(seed, 3)); rg.instanceCount = N;
    this.rain = new THREE.Mesh(rg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uTime: shared.uTime, uSlant: this.slant },
      vertexShader: `attribute vec3 seed; uniform float uTime, uSlant; varying float a; void main(){ vec3 box = vec3(22.0, 11.0, 22.0), c = seed * box + vec3(uSlant * 7.0, -13.0, 0.6) * uTime; c = mod(c - cameraPosition + box * 0.5, box) - box * 0.5 + cameraPosition; vec3 dir = normalize(vec3(uSlant * 7.0, -13.0, 0.6)); vec4 p = viewMatrix * vec4(c + dir * position.y * 0.55, 1.0); p.x += position.x * 0.006; a = smoothstep(11.0, 5.0, -p.z) * smoothstep(0.6, 2.0, -p.z); gl_Position = projectionMatrix * p; }`,
      fragmentShader: 'varying float a; void main(){ gl_FragColor = vec4(0.82, 0.89, 0.95, a * 0.42); }' })); this.rain.frustumCulled = false; this.rain.renderOrder = 15; add(this.rain); // what comes out of a torch: a soft cone of light in the air, and a bright spot where it starts
    const cg = new THREE.ConeGeometry(1.45, 7, 28, 1, true).translate(0, -3.5, 0).rotateX(-Math.PI / 2 + 0.17), cm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      vertexShader: 'varying float y; varying vec3 n, e; void main(){ y = uv.y; vec4 p = modelViewMatrix * vec4(position, 1.0); n = normalMatrix * normal; e = -p.xyz; gl_Position = projectionMatrix * p; }',
      fragmentShader: 'varying float y; varying vec3 n, e; void main(){ float f = abs(dot(normalize(n), normalize(e))); gl_FragColor = vec4(1.0, 0.86, 0.58, pow(y, 1.6) * f * f * 0.34 * smoothstep(0.3, 1.5, length(e))); }' }), bg = new THREE.SphereGeometry(0.07, 10, 8), bm = new THREE.MeshBasicMaterial({ color: '#FFF3CF', fog: false });
    this.torches = [0, 1].map(() => { const m = new THREE.Mesh(cg, cm); m.add(new THREE.Mesh(bg, bm)); m.renderOrder = 14; m.visible = false; add(m); return m; }); add(this.fires.group); this.look('morning');
  }

  update(t: number, camera: THREE.Camera) {
    shared.uTime.value = t;
    this.clouds.rotation.y = t * 0.0011; this.clouds.position.x = camera.position.x; this.clouds.position.z = camera.position.z;
    this.boat.position.x = -90 + ((t * 0.9) % 190); this.boat.position.y = Math.sin(t * 0.8) * 0.12; this.boat.rotation.z = Math.sin(t * 0.7) * 0.05 + 0.06; this.boat.rotation.y = Math.PI / 2;
    this.buoys.position.y = Math.sin(t * 1.1) * 0.05;
  }
}
