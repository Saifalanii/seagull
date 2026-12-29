import * as THREE from 'three';
import { shared } from '../core/materials.ts';

interface Bit { life: number; max: number; p: THREE.Vector3; v: THREE.Vector3; size: number; grow: number; kind: number; spin: number }
const VS = `attribute vec4 info; attribute vec3 at; varying vec2 u; varying vec4 i; uniform float uTime;
void main(){ u = uv; i = info; vec4 mv = viewMatrix * vec4(at, 1.0); float c = cos(info.w), s = sin(info.w); vec2 q = position.xy * info.x; mv.xy += mat2(c, s, -s, c) * (info.z > 1.5 && info.z < 2.5 ? q * vec2(0.35 + 0.65 * abs(cos(info.w * 1.7)), 1.0) : q); gl_Position = projectionMatrix * mv; }`;
const FS = `varying vec2 u; varying vec4 i; uniform sampler2D uNoise;
void main(){ vec2 p = u * 2.0 - 1.0; float r = length(p); vec3 c; float a;
 if (i.z < 0.5) { float n = texture2D(uNoise, u * 0.4 + i.w).r; a = smoothstep(0.95, 0.2, r + (n - 0.5) * 0.8) * smoothstep(1.0, 0.7, r) * 0.6 * i.y; c = mix(vec3(0.80, 0.62, 0.40), vec3(1.0, 0.86, 0.64), u.y); }
 else if (i.z < 1.5) { a = smoothstep(1.0, 0.7, r) * i.y * 0.9; c = mix(vec3(0.62, 0.87, 0.9), vec3(1.0), smoothstep(-0.4, 0.6, p.y - p.x)); }
 else if (i.z > 2.5) { a = smoothstep(1.0, 0.8, r) * min(1.0, i.y * 3.0); c = mix(vec3(0.72, 0.75, 0.58), vec3(1.0, 0.99, 0.94), smoothstep(-0.5, 0.4, p.y - p.x)); }
 else { float w = 0.42 * sqrt(max(0.0, 1.0 - p.y * p.y)) * (0.6 + 0.4 * smoothstep(1.0, -0.3, p.y)); float x = p.x - p.y * p.y * 0.2; a = smoothstep(w, w - 0.06, abs(x)) * min(1.0, i.y * 3.0); c = mix(vec3(0.82, 0.85, 0.9), vec3(1.0, 0.98, 0.93), smoothstep(0.02, 0.1, abs(x))); }
 if (a < 0.01) discard; gl_FragColor = vec4(c, a);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}`;

/** One pooled draw call for sand puffs, spray and stray feathers; another for footprints. */
export class Effects {
  private bits: Bit[] = []; private N = 90; private geo = new THREE.InstancedBufferGeometry();
  private at = new THREE.InstancedBufferAttribute(new Float32Array(90 * 3), 3); private info = new THREE.InstancedBufferAttribute(new Float32Array(90 * 4), 4);
  private prints: THREE.InstancedMesh; private pn = 0; private age: THREE.InstancedBufferAttribute; private D = new THREE.Object3D();
  constructor(scene: THREE.Scene) {
    const q = new THREE.PlaneGeometry(2, 2); this.geo.index = q.index; this.geo.attributes = { ...q.attributes, at: this.at, info: this.info } as any;
    const m = new THREE.Mesh(this.geo, new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, transparent: true, depthWrite: false, uniforms: { uNoise: shared.uNoise, uTime: shared.uTime } })); m.frustumCulled = false; m.renderOrder = 20; scene.add(m); this.geo.instanceCount = 0;
    const g = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2); this.age = new THREE.InstancedBufferAttribute(new Float32Array(64).fill(-99), 1); g.setAttribute('born', this.age);
    this.prints = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, uniforms: { uTime: shared.uTime },
      vertexShader: 'attribute float born; varying vec2 u; varying float a; uniform float uTime; void main(){ u = uv * 2.0 - 1.0; a = 1.0 - smoothstep(9.0, 16.0, uTime - born); gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec2 u; varying float a; float seg(vec2 p, vec2 b, float r){ float h = clamp(dot(p, b) / dot(b, b), 0.0, 1.0); return length(p - b * h) - r * (1.2 - 0.5 * h); }
        void main(){ vec2 p = vec2(u.x, -u.y) + vec2(0.0, 0.62); float d = min(seg(p, vec2(0.0, 1.3), 0.11), min(seg(p, vec2(-0.62, 1.08), 0.1), seg(p, vec2(0.66, 1.05), 0.1))); float g = atan(p.x, p.y), r = length(p); float web = max(abs(g) - 0.54, r - 1.0 - 0.12 * cos(g * 11.0));
        float k = smoothstep(0.05, -0.07, d) * 0.5 + smoothstep(0.05, -0.1, web) * 0.2; k *= a; if (k < 0.01) discard; gl_FragColor = vec4(vec3(0.30, 0.19, 0.13), k);
        #include <colorspace_fragment>
        }` }), 64);
    this.D.scale.setScalar(0); this.D.updateMatrix(); for (let i = 0; i < 64; i++) this.prints.setMatrixAt(i, this.D.matrix);
    this.prints.frustumCulled = false; this.prints.renderOrder = 2; scene.add(this.prints);
  }
  private emit(kind: number, p: THREE.Vector3, v: [number, number, number], size: number, grow: number, max: number) { if (this.bits.length >= this.N) this.bits.shift(); this.bits.push({ kind, p: p.clone(), v: new THREE.Vector3(...v), size, grow, max, life: 0, spin: Math.random() * 6 }); }
  puff(p: THREE.Vector3, n: number, power: number) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, r = 0.3 + Math.random() * 0.7; this.emit(0, p, [Math.cos(a) * r * power, 0.25 + Math.random() * 0.5 * power, Math.sin(a) * r * power], 0.05 + Math.random() * 0.06, 0.28 * (0.5 + power * 0.5), 0.45 + Math.random() * 0.3); } }
  splash(p: THREE.Vector3, n: number) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, r = 0.5 + Math.random(); this.emit(1, p, [Math.cos(a) * r, 1.6 + Math.random() * 1.8, Math.sin(a) * r], 0.02 + Math.random() * 0.03, -0.02, 0.6 + Math.random() * 0.3); } }
  goo(p: THREE.Vector3, n: number) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, r = 0.4 + Math.random() * 1.3; this.emit(3, p, [Math.cos(a) * r, 0.8 + Math.random() * 1.9, Math.sin(a) * r], 0.025 + Math.random() * 0.045, -0.015, 0.5 + Math.random() * 0.3); } }
  feathers(p: THREE.Vector3, n: number) { for (let i = 0; i < n; i++) this.emit(2, p, [(Math.random() - 0.5) * 1.6, 0.7 + Math.random(), (Math.random() - 0.5) * 1.6], 0.055 + Math.random() * 0.03, 0, 2.6 + Math.random()); }
  print(p: THREE.Vector3, yaw: number) { const D = this.D; D.position.copy(p); D.position.y += 0.006; D.rotation.set(0, yaw + Math.PI, 0); D.scale.setScalar(0.125); D.updateMatrix(); this.prints.setMatrixAt(this.pn, D.matrix); this.prints.instanceMatrix.needsUpdate = true; this.age.setX(this.pn, shared.uTime.value); this.age.needsUpdate = true; this.pn = (this.pn + 1) % 64; }
  update(dt: number) {
    let n = 0; this.bits = this.bits.filter((b) => (b.life += dt) < b.max);
    for (const b of this.bits) { const u = b.life / b.max; if (b.kind === 1 || b.kind === 3) b.v.y -= 8 * dt; else if (b.kind === 0) b.v.multiplyScalar(Math.exp(-3.5 * dt)); else { b.v.multiplyScalar(Math.exp(-2.2 * dt)); b.v.y = Math.max(b.v.y - 1.6 * dt, -0.45); b.v.x += Math.sin(b.life * 4 + b.spin) * 0.03; b.spin += Math.cos(b.life * 4) * dt * 2.2; }
      b.p.addScaledVector(b.v, dt); this.at.setXYZ(n, b.p.x, b.p.y, b.p.z); this.info.setXYZW(n, b.size + b.grow * Math.sqrt(u), 1 - u, b.kind, b.spin); n++; }
    this.geo.instanceCount = n; this.at.needsUpdate = this.info.needsUpdate = true;
  }
}
