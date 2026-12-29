import * as THREE from 'three';
import { shared, surface } from '../core/materials.ts';
import { ground } from './layout.ts';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** Campfires for the night, and a blanket for whoever sleeps beside one. */
const N = 6;
function tint(g: THREE.BufferGeometry, f: (x: number, y: number, z: number) => [number, number, number], rough = 0.95) {
  const p = g.attributes.position, c = new Float32Array(p.count * 3), m = new Float32Array(p.count * 4); for (let i = 0; i < p.count; i++) { c.set(f(p.getX(i), p.getY(i), p.getZ(i)), i * 3); m.set([rough, 0, 0, 1], i * 4); }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.setAttribute('mat', new THREE.BufferAttribute(m, 4)); return g;
}
/** five charred logs leaning together inside a ring of uneven stones */
function hearth() {
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 5; i++) { const g = new THREE.CylinderGeometry(0.032, 0.042, 0.46, 9, 6), p = g.attributes.position; for (let k = 0; k < p.count; k++) { const w = 1 + 0.16 * Math.sin(p.getY(k) * 23 + i * 2 + Math.atan2(p.getZ(k), p.getX(k)) * 3); p.setX(k, p.getX(k) * w + 0.02 * Math.sin(p.getY(k) * 7 + i)); p.setZ(k, p.getZ(k) * w); } tint(g, (_x, y) => { const b = Math.min(1, Math.max(0, (0.1 - y) / 0.25)); return [0.03 + 0.2 * b, 0.02 + 0.11 * b, 0.015 + 0.05 * b]; }); g.rotateZ(0.95 + (i % 2) * 0.12).translate(0.15, 0.11, 0).rotateY(i * 1.257 + 0.3); parts.push(g); }
  for (let i = 0; i < 9; i++) { const g = new THREE.IcosahedronGeometry(0.075 + 0.02 * Math.sin(i * 5.3), 3), p = g.attributes.position; for (let k = 0; k < p.count; k++) { const x = p.getX(k), y = p.getY(k), z = p.getZ(k), w = 1 + 0.12 * Math.sin(x * 40 + i) + 0.1 * Math.sin(z * 34 + y * 28 + i * 3); p.setXYZ(k, x * w * 1.15, y * w * 0.75, z * w); } const s = 0.2 + 0.07 * Math.sin(i * 3.1); tint(g, (_x, y) => [s * (1 + y * 3), s * 0.95 * (1 + y * 3), s * 0.9 * (1 + y * 3)]); g.rotateY(i * 2.1).translate(0.33 * Math.cos(i * 0.698), 0.035, 0.33 * Math.sin(i * 0.698)); parts.push(g); }
  const out = mergeGeometries(parts.map((g) => { const q = g.index ? g.toNonIndexed() : g; q.computeVertexNormals(); return q; }))!; return out;
}
/** wool draped over someone on their back: high at the knees and feet, soft at the edges */
function blanket() {
  const g = new THREE.PlaneGeometry(1.0, 1.25, 30, 40).rotateX(-Math.PI / 2), p = g.attributes.position, h = (x: number, z: number) => { const body = 0.27 * Math.exp(-Math.pow(x / 0.26, 4)), knee = 0.3 * Math.exp(-Math.pow((x + 0.1) / 0.15, 2) - Math.pow((z - 0.02) / 0.24, 2)), feet = 0.06 * Math.exp(-Math.pow(x / 0.2, 2) - Math.pow((z - 0.48) / 0.1, 2)), fold = 0.012 * Math.sin(x * 26 + z * 9) * Math.sin(z * 11 + 1); return 0.03 + (body + knee + feet) * (1 - 0.55 * THREE.MathUtils.smoothstep(z, 0.35, 0.62)) + fold; };
  for (let i = 0; i < p.count; i++) p.setY(i, h(p.getX(i), p.getZ(i))); g.computeVertexNormals();
  return tint(g, (x, _y, z) => { const a = Math.abs(((z + 5) * 4.2) % 1 - 0.5) < 0.13, b = Math.abs(((x + 5) * 4.2) % 1 - 0.5) < 0.13, k = (a ? 0.55 : 1) * (b ? 0.6 : 1); return a && b ? [0.75, 0.5, 0.2] : [0.5 * k, 0.07 * k, 0.05 * k]; });
}
export class Fires {
  readonly group = new THREE.Group(); private logs: THREE.InstancedMesh; private flames: THREE.InstancedMesh; readonly blanket: THREE.Mesh; private D = new THREE.Object3D(); private spots: { x: number; z: number }[] = [];
  constructor() {
    const mat = surface({ name: 'hearth', side: THREE.DoubleSide }); this.logs = new THREE.InstancedMesh(hearth(), mat, N); this.logs.receiveShadow = true;
    this.blanket = new THREE.Mesh(blanket(), mat); this.blanket.receiveShadow = true;
    // flames always turn to the camera; tongues of fire and a few sparks are drawn in the shader
    const q = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0); this.flames = new THREE.InstancedMesh(q, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uTime: shared.uTime, uNoise: shared.uNoise },
      vertexShader: 'varying vec2 u; varying float s; void main(){ u = uv; vec4 c = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0); s = c.x * 0.37 + c.z * 0.71; vec3 side = normalize(vec3(viewMatrix[0][0], 0.0, viewMatrix[2][0])); gl_Position = projectionMatrix * viewMatrix * vec4(c.xyz + side * position.x * 1.0 + vec3(0.0, position.y * 1.35, 0.0), 1.0); }',
      fragmentShader: `varying vec2 u; varying float s; uniform float uTime; uniform sampler2D uNoise;
        void main(){ vec2 p = vec2(u.x * 2.0 - 1.0, u.y); float t = uTime + s * 9.0, n = texture2D(uNoise, vec2(p.x * 0.22 + s, p.y * 0.2 - t * 0.42)).r - 0.5, m = texture2D(uNoise, vec2(p.x * 0.5 - s, p.y * 0.45 - t * 0.8)).r - 0.5;
          float x = p.x + (n * 0.75 + m * 0.35) * p.y * 1.3, y = p.y / (0.62 + 0.1 * sin(t * 5.0) + 0.05 * sin(t * 11.3)), w = 0.36 * sqrt(clamp(y * 6.0 + 0.25, 0.0, 1.0)) * pow(clamp(1.0 - y, 0.0, 1.0), 0.75), d = w - abs(x) + m * 0.1 * y;
          float a = smoothstep(0.0, 0.07, d) * smoothstep(0.0, 0.06, u.y), core = smoothstep(0.03, 0.24, d) * (1.0 - y * 0.75);
          vec3 c = mix(vec3(1.0, 0.2, 0.02), vec3(1.0, 0.58, 0.07), smoothstep(0.0, 0.12, d)); c = mix(c, vec3(1.0, 0.93, 0.56), core);
          float sp = 0.0; for (int i = 0; i < 4; i++) { float f = float(i), k = fract(t * 0.42 + f * 0.27); vec2 q = vec2(sin(f * 7.3 + t * 1.6) * 0.28 * k + sin(f * 3.1) * 0.12, 0.25 + k * 0.72); sp += smoothstep(0.016, 0.006, length((p - q) * vec2(0.5, 1.35))) * (1.0 - k); }
          float glow = exp(-dot(vec2(p.x, p.y - 0.25) * vec2(2.6, 3.0), vec2(p.x, p.y - 0.25) * vec2(2.6, 3.0))) * 0.24 * smoothstep(1.0, 0.7, abs(p.x)) * smoothstep(0.0, 0.1, u.y);
          c = mix(vec3(1.0, 0.45, 0.12), c, a); c = mix(c, vec3(1.0, 0.7, 0.25), min(1.0, sp)); a = max(max(a * 0.95, glow), min(1.0, sp)); if (a < 0.01) discard; gl_FragColor = vec4(c, a);
          #include <colorspace_fragment>
        }` }), N);
    for (const m of [this.logs, this.flames]) m.frustumCulled = false; this.flames.renderOrder = 13; this.group.add(this.logs, this.flames, this.blanket); this.group.visible = false;
  }
  set(at: { x: number; z: number }[]) { this.spots = at.slice(0, N); this.group.visible = at.length > 0; const D = this.D; this.spots.forEach((f, i) => { D.position.set(f.x, ground(f.x, f.z), f.z); D.rotation.y = i * 1.3; D.updateMatrix(); this.logs.setMatrixAt(i, D.matrix); this.flames.setMatrixAt(i, D.matrix); }); this.logs.count = this.flames.count = this.spots.length; this.logs.instanceMatrix.needsUpdate = this.flames.instanceMatrix.needsUpdate = true; }
  /** the light flickers with the flames */
  update(time: number) { for (let i = 0; i < N; i++) { const f = this.spots[i], u = shared.uFire.value[i]; if (f) u.set(f.x, ground(f.x, f.z) + 0.45, f.z, 0.9 + 0.12 * Math.sin(time * 9 + i * 2) + 0.08 * Math.sin(time * 23 + i)); else u.w = 0; } }
}
