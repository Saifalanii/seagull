import * as THREE from 'three';
import { ground, NEST, CAGE } from '../world/layout.ts';
import { shared } from '../core/materials.ts';
import { isLoot, type Game } from './Game.ts';
import { sm } from '../people/poses.ts';
const N = 40;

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
          else { float h = i.x - 2.0, in1 = max(ring(r, 0.78, 0.075, a), 1.0 - smoothstep(0.13 - a, 0.13 + a, r)), out1 = max(ring(r, 0.78, 0.17, a), 1.0 - smoothstep(0.22 - a, 0.22 + a, r)); c = mix(mix(vec3(0.02, 0.05, 0.12), vec3(0.25, 0.0, 0.0), h), mix(vec3(1.0), vec3(1.0, 0.10, 0.04), h), in1); k = max(max(in1, out1 * 0.85), mix(0.1, 0.35, h) * (1.0 - smoothstep(0.8, 0.84, r))); }
          k *= i.y; if (k < 0.01) discard; gl_FragColor = vec4(c, min(k, 1.0));
          #include <colorspace_fragment>
        }` }), N); this.rings.frustumCulled = false; this.rings.renderOrder = 3; scene.add(this.rings);
    this.line = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 6, 1, true), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { col: this.lineCol }, vertexShader: 'varying float y; void main(){ y = uv.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'varying float y; uniform vec4 col; void main(){ if (fract(y * 9.0) > 0.55) discard; gl_FragColor = vec4(col.rgb, col.a);\n#include <colorspace_fragment>\n}' })); this.line.frustumCulled = false; this.line.renderOrder = 4; scene.add(this.line);
    this.beam = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 32, 1, true).translate(0, 0.5, 0), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uTime: shared.uTime },
      vertexShader: 'varying float y; varying vec3 n, e; void main(){ y = uv.y; vec4 p = modelViewMatrix * vec4(position, 1.0); n = normalMatrix * vec3(position.x, 0.0, position.z); e = -p.xyz; gl_Position = projectionMatrix * p; }',
      fragmentShader: `varying float y; varying vec3 n, e; uniform float uTime;
        void main(){ float f = clamp(dot(normalize(n), normalize(e)), 0.0, 1.0), a = pow(1.0 - y, 1.3) * f * f * (0.78 + 0.14 * sin(uTime * 4.0)); gl_FragColor = vec4(mix(vec3(1.0, 0.42, 0.0), vec3(1.0, 0.66, 0.05), f), a);
          #include <colorspace_fragment>
        }` })); this.beam.frustumCulled = false; this.beam.renderOrder = 12; /* after the sea */ scene.add(this.beam);
    this.mess = new THREE.InstancedMesh(splat, mat, 16); this.mess.frustumCulled = false; this.mess.receiveShadow = true; scene.add(this.mess);
  }
  /** column of light over the place to go next */
  private beam: THREE.Mesh; private line: THREE.Mesh; private lineCol = { value: new THREE.Vector4() }; private dir = new THREE.Vector3();
  private put(im: THREE.InstancedMesh, i: number, x: number, y: number, z: number, s: number, yaw = 0, sy = s) { const e = 0.3; this.n.set(ground(x - e, z) - ground(x + e, z), 2 * e, ground(x, z - e) - ground(x, z + e)).normalize(); const D = this.D; D.position.set(x, y, z); D.quaternion.setFromUnitVectors(this.up, this.n); D.rotateY(yaw); D.scale.set(s, sy, s); D.updateMatrix(); im.setMatrixAt(i, D.matrix); }
  update(g: Game, dt: number, gull: THREE.Vector3, show = '') {
    let n = 0; const play = g.phase === 'play';
    if (play) for (const it of g.items) { if (n >= N - 1 || it.pos.y > ground(it.pos.x, it.pos.z) + 0.5) continue; const full = isLoot(it.kind) ? g.bag.length > 0 || !g.free(it) /* bright once its owner is out of the way */ : g.belly >= 3; this.put(this.rings, n, it.pos.x, it.pos.y + 0.02, it.pos.z, 0.42); this.info.setXY(n, isLoot(it.kind) ? 1 : 0, full ? 0.25 : 1); n++; }
    if (play && g.aimFor === 'cooler') { const c = g.cooler.pos; this.put(this.rings, n, c.x, c.y + 0.06, c.z, 2.6); this.info.setXY(n, 0, 1); n++; }
    const go = !play ? '' : show ? show : g.bag.length ? 'nest' : g.aimFor === 'cooler' ? 'cooler' : g.aimFor === 'steal' ? 'steal' : g.aimFor === 'free' ? 'cage' : '', m = go === 'steal' ? g.mark?.pos : null, B = this.beam; B.visible = (go === 'cage' && Math.hypot(gull.x - CAGE.x, gull.z - CAGE.z) > 4) || go === 'nest' || go === 'cooler' || !!m; if (go === 'cage') { B.position.set(CAGE.x, ground(CAGE.x, CAGE.z), CAGE.z); B.scale.set(0.85, 5, 0.85); } else if (go === 'nest') { B.position.set(NEST.x, NEST.y + 0.1, NEST.z); B.scale.set(1.05, 8, 1.05); } else if (go === 'cooler') { B.position.copy(g.cooler.pos); B.scale.set(1.2, 9, 1.2); } else if (m) { B.position.copy(m); B.scale.set(0.42, 3.2, 0.42); }
    this.hot += ((g.aim.hot ? 1 : 0) - this.hot) * Math.min(1, dt * 14); const A = g.aim, on = A.on || A.show; if (on) { this.put(this.rings, n, A.x, A.y + 0.05, A.z, A.on ? 0.72 + 0.14 * this.hot : 0.4, 0); this.info.setXY(n, 2 + this.hot, A.on ? 1 : 0.4); n++; }
    this.line.visible = on; if (on) { const L = this.line, d = this.dir.set(A.x - gull.x, A.y - gull.y, A.z - gull.z), l = d.length(); L.position.copy(gull).addScaledVector(d, 0.5); L.quaternion.setFromUnitVectors(this.up, d.divideScalar(-l)); L.scale.set(0.022, l, 0.022); this.lineCol.value.set(1, 1 - 0.9 * this.hot, 1 - 0.95 * this.hot, A.on ? 0.9 : 0.35); }
    this.rings.count = n; this.rings.instanceMatrix.needsUpdate = this.info.needsUpdate = true;
    this.n2 = 0; for (const s of g.splats) { const k = s.s * sm(0, 0.09, s.t) * (1 + 0.12 * Math.max(0, 1 - s.t * 6)) * (1 - sm(18, 22, s.t)); this.put(this.mess, this.n2++, s.x, s.y + 0.005, s.z, Math.max(k, 0.001), s.yaw, Math.max(k, 0.001) * 0.7); } this.mess.count = this.n2; this.mess.instanceMatrix.needsUpdate = true;
  }
}
