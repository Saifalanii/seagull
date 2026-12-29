import * as THREE from 'three';
import { ground } from '../world/layout.ts';
import { shared } from '../core/materials.ts';
import type { Game } from './Game.ts';
import { sm } from '../people/poses.ts';
const N = 40, isLoot = (k: string) => ['sunglasses', 'wallet', 'phone', 'camera'].includes(k);

/** Marks drawn on the sand: rings under things to take, the aiming target, and the mess. */
export class Marks {
  private rings: THREE.InstancedMesh; private info: THREE.InstancedBufferAttribute; private mess: THREE.InstancedMesh; private D = new THREE.Object3D(); private n = new THREE.Vector3(); private up = new THREE.Vector3(0, 1, 0); private n2 = 0; private hot = 0;
  constructor(scene: THREE.Scene, splat: THREE.BufferGeometry, mat: THREE.Material) {
    const g = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2); this.info = new THREE.InstancedBufferAttribute(new Float32Array(N * 2), 2); g.setAttribute('info', this.info);
    this.rings = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, uniforms: { uTime: shared.uTime },
      vertexShader: 'attribute vec2 info; varying vec2 u, i; void main(){ u = uv * 2.0 - 1.0; i = info; gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec2 u, i; uniform float uTime; float ring(float r, float c, float w, float a){ return 1.0 - smoothstep(w - a, w + a, abs(r - c)); }
        void main(){ float r = length(u), a = fwidth(r) + 0.004, t = atan(u.y, u.x), k; vec3 c;
          if (i.x < 1.5) { float p = 0.5 + 0.5 * sin(uTime * 3.2); c = i.x < 0.5 ? vec3(1.0, 0.62, 0.12) : vec3(0.10, 0.62, 0.58); k = ring(r, 0.74 + 0.08 * p, 0.075, a) * (0.95 - 0.25 * p) + (1.0 - smoothstep(0.1, 0.75, r)) * 0.16; }
          else { c = mix(vec3(1.0, 0.96, 0.86), vec3(1.0, 0.12, 0.05), i.x - 2.0); float d = step(0.0, sin(t * 6.0 + uTime * 2.0)); k = ring(r, 0.84, 0.07, a) * mix(d, 1.0, i.x - 2.0) + ring(r, 0.42, 0.05, a) * (i.x - 2.0) + (1.0 - smoothstep(0.1 - a, 0.1 + a, r)) + 0.14 * (1.0 - smoothstep(0.8, 0.84, r)); }
          k *= i.y; if (k < 0.01) discard; gl_FragColor = vec4(c, min(k, 1.0));
          #include <colorspace_fragment>
        }` }), N); this.rings.frustumCulled = false; this.rings.renderOrder = 3; scene.add(this.rings);
    this.mess = new THREE.InstancedMesh(splat, mat, 16); this.mess.frustumCulled = false; this.mess.receiveShadow = true; scene.add(this.mess);
  }
  private put(im: THREE.InstancedMesh, i: number, x: number, y: number, z: number, s: number, yaw = 0, sy = s) { const e = 0.3; this.n.set(ground(x - e, z) - ground(x + e, z), 2 * e, ground(x, z - e) - ground(x, z + e)).normalize(); const D = this.D; D.position.set(x, y, z); D.quaternion.setFromUnitVectors(this.up, this.n); D.rotateY(yaw); D.scale.set(s, sy, s); D.updateMatrix(); im.setMatrixAt(i, D.matrix); }
  update(g: Game, dt: number) {
    let n = 0; const play = g.phase === 'play';
    if (play) for (const it of g.items) { if (n >= N - 1 || it.pos.y > ground(it.pos.x, it.pos.z) + 0.5) continue; const full = !isLoot(it.kind) && g.belly >= 3; this.put(this.rings, n, it.pos.x, it.pos.y + 0.02, it.pos.z, 0.42); this.info.setXY(n, isLoot(it.kind) ? 1 : 0, full ? 0.25 : 1); n++; }
    this.hot += ((g.aim.hot ? 1 : 0) - this.hot) * Math.min(1, dt * 14); if (g.aim.on) { this.put(this.rings, n, g.aim.x, g.aim.y + 0.05, g.aim.z, 0.62 + 0.1 * this.hot, 0); this.info.setXY(n, 2 + this.hot, 0.95); n++; }
    this.rings.count = n; this.rings.instanceMatrix.needsUpdate = this.info.needsUpdate = true;
    this.n2 = 0; for (const s of g.splats) { const k = s.s * sm(0, 0.09, s.t) * (1 + 0.12 * Math.max(0, 1 - s.t * 6)) * (1 - sm(18, 22, s.t)); this.put(this.mess, this.n2++, s.x, s.y + 0.005, s.z, Math.max(k, 0.001), s.yaw, Math.max(k, 0.001) * 0.7); } this.mess.count = this.n2; this.mess.instanceMatrix.needsUpdate = true;
  }
}
