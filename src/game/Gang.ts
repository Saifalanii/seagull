// Your gang and the nest: pictures only, the rules live in Game.ts.
import * as THREE from 'three';
import { GullRig } from '../gull/GullRig.ts';
import { GullBody } from '../gull/GullBody.ts';
import { GullAnimator } from '../gull/GullAnimator.ts';
import { ground, NEST, CAGE } from '../world/layout.ts';
import { support } from '../world/physics.ts';
import { type Game, type Mate } from './Game.ts';
const damp = (a: number, b: number, k: number, dt: number) => b + (a - b) * Math.exp(-k * dt), wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** places beside and behind you: x to the side, y up, z forward. Never between you and the camera. */
const FLY = [[-1.9, 0.15, -0.3], [1.9, 0.25, -0.4], [-3.3, 0.5, -0.9], [3.3, 0.4, -1.0], [-4.6, 0.8, -0.2]], WALK = [[-1.2, 0.5], [1.25, 0.4], [-2.1, -0.1], [2.2, 0.0], [-1.9, 1.5]];
const a = new THREE.Vector3(), b = new THREE.Vector3();
interface Bird { rig: GullRig; body: GullBody; anim: GullAnimator; vel: THREE.Vector3; on: boolean; size: number; skip: number }

export class Gang {
  private birds: Bird[] = []; private time = 0; private frame = 0;
  private readonly game: Game;
  constructor(scene: THREE.Scene, game: Game, mate: THREE.BufferGeometry, fold: any, geo: Record<string, THREE.BufferGeometry>, mat: THREE.Material) {
    this.game = game;
    for (let i = 0; i < game.mates.length; i++) { const rig = new GullRig(mate, fold), body = new GullBody(), size = 0.55 + [0.02, -0.02, 0.04, 0, -0.03][i]; rig.mesh.layers.disable(1); rig.mesh.layers.enable(2); rig.mesh.receiveShadow = true; rig.mesh.scale.setScalar(size); rig.mesh.visible = false; scene.add(rig.mesh); this.birds.push({ rig, body, anim: new GullAnimator(rig, body), vel: new THREE.Vector3(), on: false, size, skip: i & 1 }); }
    const add = (g: THREE.BufferGeometry) => { const m = new THREE.Mesh(g, mat); m.layers.enable(2); m.receiveShadow = true; scene.add(m); return m; };
    const nest = add(geo.nest); nest.position.set(NEST.x, NEST.y, NEST.z); nest.rotation.y = 0.5;
  }
  private target(m: Mate, i: number, me: THREE.Vector3, yaw: number, foot: boolean, out: THREE.Vector3) {
    const g = this.game, s = Math.sin(yaw), c = Math.cos(yaw), t = this.time; let ground0 = false;
    if (m.state === 'swarm') { const w = t * (3.4 + i * 0.35) + i * 1.26, r = 1.05 + 0.3 * Math.sin(t * 2 + i); out.set(g.mobbed.pos.x + Math.cos(w) * r, g.mobbed.pos.y + 1.55 + 0.45 * Math.sin(t * 3.1 + i * 2), g.mobbed.pos.z + Math.sin(w) * r); }
    else if (m.state === 'rescue') { const w = t * 1.7 + i * 1.26; out.set(CAGE.x + Math.cos(w) * 1.0, ground(CAGE.x, CAGE.z) + 0.75 + 0.2 * Math.sin(t * 5 + i * 2), CAGE.z + Math.sin(w) * 1.0); }
    else if (m.state === 'scatter') { const w = i * 1.3 + 0.6; out.set(Math.cos(w) * 26, 11 + i, Math.sin(w) * 20 - 6); if (m.t > m.back - 2.5) out.copy(me).add(b.set(0, 4, 0)); }
    else if (foot) { const q = WALK[i]; out.set(me.x + -c * q[0] + s * q[1], 0, me.z + s * q[0] + c * q[1]); out.y = support(out.x, out.z, me.y + 0.8); ground0 = out.y > -0.1; }
    else { const q = FLY[i], h = Math.sin(t * 1.1 + i * 1.9) * 0.14; out.set(me.x - c * q[0] + s * q[2], me.y + q[1] + h, me.z + s * q[0] + c * q[2]); }
    if (!ground0) out.y = Math.max(out.y, ground(out.x, out.z) + 0.7, 0.7); return ground0;
  }
  update(dt: number, me: THREE.Vector3, yaw: number) {
    this.time += dt; this.frame++; const g = this.game, foot = g.body.mode !== 'air';
    this.birds.forEach((B, i) => {
      const m = g.mates[i], r = B.rig.mesh, q = B.body; if (!m) { B.on = r.visible = false; return; }
      const floor = this.target(m, i, me, yaw, foot, a); if (!B.on) { B.on = r.visible = true; q.pos.set(NEST.x + (i - 2) * 1.5, NEST.y + 3.5 + i * 0.6, NEST.z - 9); q.mode = 'air'; q.airTime = 1; B.vel.set(0, 0, 4); }
      const far = b.copy(a).sub(q.pos).length(), top = m.state === 'follow' && far < 5 ? 8.5 : 12.5; b.multiplyScalar(m.state === 'swarm' ? 6 : 3.6); if (m.state === 'follow' && far < 6) b.addScaledVector(this.lead(g), 0.85); if (b.length() > top) b.setLength(top);
      const k = 1 - Math.exp(-(q.mode === 'ground' ? 9 : 5.5) * dt); B.vel.lerp(b, k); if (floor && far < 0.12) B.vel.multiplyScalar(Math.exp(-14 * dt));
      q.prev.copy(q.pos); q.pos.addScaledVector(B.vel, dt); const h = Math.hypot(B.vel.x, B.vel.z), y0 = support(q.pos.x, q.pos.z, q.pos.y + 0.3), wet = y0 < -0.05;
      if (q.mode === 'ground') { q.pos.y = damp(q.pos.y, y0, 16, dt); if (!floor || wet || a.y - y0 > 0.6 || far > 4) { q.mode = 'air'; q.airTime = 0; B.vel.y = 2.6; } } else { q.airTime += dt; q.pos.y = Math.max(q.pos.y, y0 + 0.02); if (floor && !wet && q.pos.y < y0 + 0.14 && q.airTime > 0.5) { q.mode = 'ground'; q.impact = 0.5; q.pos.y = y0; } }
      q.speed = q.mode === 'ground' ? Math.min(h, 5) : h; q.vy = B.vel.y; const want = h > 0.7 ? Math.atan2(B.vel.x, B.vel.z) : yaw + (q.mode === 'ground' ? Math.sin(i * 2.7) * 0.6 : 0), d = wrap(want - q.yaw); q.yawRate = damp(q.yawRate, Math.max(-5, Math.min(5, d * 5)), 10, dt); q.yaw += q.yawRate * dt; q.accel = 0; q.braking = damp(q.braking, floor && q.mode === 'air' && far < 1.6 ? 1 : 0, 8, dt);
      q.flapping = m.state !== 'follow' || q.vy > 0.4 || h < 4.5 || (this.time * 0.7 + i * 0.37) % 2 < 1;
      r.position.copy(q.pos); r.rotation.y = q.yaw; r.updateMatrixWorld();
      // half of them move their feathers on odd frames, half on even: cheaper, and too quick to notice
      B.skip += dt; if ((this.frame + i) % 2 === 0 || dt > 0.03) { B.anim.update(Math.min(B.skip, 0.05), q.pos, q.yaw); B.skip = 0; }
    });
  }
  private lv = new THREE.Vector3(); private lead(g: Game) { return this.lv.set(Math.sin(g.body.yaw) * g.body.speed, 0, Math.cos(g.body.yaw) * g.body.speed); }
  stats() { return this.birds.map((q) => ({ on: q.on, mode: q.body.mode, x: q.body.pos.x, y: q.body.pos.y, z: q.body.pos.z, rel: q.body.pos.distanceTo(this.game.body.pos) })); }
}
