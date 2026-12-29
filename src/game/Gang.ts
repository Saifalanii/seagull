// The gang, the nest and what gets carried: pictures only, the rules live in Game.ts.
import * as THREE from 'three';
import { GullRig } from '../gull/GullRig.ts';
import { GullBody } from '../gull/GullBody.ts';
import { GullAnimator } from '../gull/GullAnimator.ts';
import { ground, NEST, CAGE } from '../world/layout.ts';
import { support } from '../world/physics.ts';
import { BROOD, type Game, type Mate } from './Game.ts';
const damp = (a: number, b: number, k: number, dt: number) => b + (a - b) * Math.exp(-k * dt), wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** places beside and behind you: x to the side, y up, z forward. Never between you and the camera. */
const FLY = [[-1.9, 0.15, -0.3], [1.9, 0.25, -0.4], [-3.3, 0.5, -0.9], [3.3, 0.4, -1.0], [-4.6, 0.8, -0.2]], WALK = [[-1.2, 0.5], [1.25, 0.4], [-2.1, -0.1], [2.2, 0.0], [-1.9, 1.5]], ROPE = [[-0.6, -0.35], [0.6, -0.35], [-0.6, 0.35], [0.6, 0.35], [0, 0.4]];
const FOOD = ['hotdog', 'donut', 'melon', 'chips', 'icecream'];
/** how a gull wears each present: joint, place, turn, size */
const WEAR: Record<string, [string, number[], number[], number]> = { sunglasses: ['head', [0, 0.072, 0.165], [0, 0, 0], 1.5], camera: ['chest', [0, 0.02, 0.3], [0, 0, 0], 1.5], phone: ['head', [0, -0.03, 0.34], [0, 1.57, 0], 1.3], wallet: ['head', [0, -0.03, 0.33], [0, 1.57, 0], 1.3], hat: ['head', [0, 0.205, 0.0], [-0.16, 0, 0], 1.3], radio: ['chest', [0, -0.08, 0.3], [0, 0, 0], 1.25] }, wm = new THREE.Matrix4(), wq = new THREE.Quaternion(), we = new THREE.Euler(), ws = new THREE.Vector3();
const a = new THREE.Vector3(), b = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
interface Bird { rig: GullRig; body: GullBody; anim: GullAnimator; vel: THREE.Vector3; on: boolean; size: number; skip: number }

export class Gang {
  private birds: Bird[] = []; private chicks: THREE.Mesh[] = []; private young: { rig: GullRig; body: GullBody; anim: GullAnimator }[] = []; private gifts: THREE.Mesh[] = []; private rain: { m: THREE.Mesh; v: THREE.Vector3; t: number; down: boolean }[] = []; private rainT = 0; private ropes: THREE.InstancedMesh; private time = 0; private D = new THREE.Object3D(); private cheer = 0; private frame = 0;
  private readonly game: Game; private readonly geo: Record<string, THREE.BufferGeometry>;
  constructor(scene: THREE.Scene, game: Game, mate: THREE.BufferGeometry, fold: any, geo: Record<string, THREE.BufferGeometry>, mat: THREE.Material) {
    this.game = game; this.geo = geo;
    for (let i = 0; i < 5; i++) { const rig = new GullRig(mate, fold), body = new GullBody(), size = 0.55 + [0.02, -0.02, 0.04, 0, -0.03][i]; rig.mesh.layers.disable(1); rig.mesh.layers.enable(2); rig.mesh.receiveShadow = true; rig.mesh.scale.setScalar(size); rig.mesh.visible = false; scene.add(rig.mesh); this.birds.push({ rig, body, anim: new GullAnimator(rig, body), vel: new THREE.Vector3(), on: false, size, skip: i & 1 }); }
    // the chicks once they have grown up: brown young gulls, seen on their first flight
    for (let i = 0; i < 3; i++) { const rig = new GullRig(mate, fold), body = new GullBody(); (rig.mesh.material as THREE.MeshStandardMaterial).color.set('#c9b08e'); rig.mesh.layers.disable(1); rig.mesh.layers.enable(2); rig.mesh.receiveShadow = true; rig.mesh.scale.setScalar(0.46); rig.mesh.visible = false; scene.add(rig.mesh); this.young.push({ rig, body, anim: new GullAnimator(rig, body) }); }
    const add = (g: THREE.BufferGeometry | undefined) => { const m = new THREE.Mesh(g ?? geo.wallet, mat); m.layers.enable(2); m.receiveShadow = true; scene.add(m); return m; };
    const nest = add(geo.nest); nest.position.set(NEST.x, NEST.y, NEST.z); nest.rotation.y = 0.5;
    for (let i = 0; i < 3; i++) this.chicks.push(add(geo.chick));
    for (let i = 0; i < FLY.length; i++) { const m = add(undefined); m.visible = m.matrixAutoUpdate = false; this.gifts.push(m); } for (let i = 0; i < 16; i++) { const m = add(geo[FOOD[i % FOOD.length]]); m.visible = false; this.rain.push({ m, v: new THREE.Vector3(), t: 0, down: false }); }
    this.ropes = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.014, 0.014, 1, 5), new THREE.MeshBasicMaterial({ color: '#d9bd86' }), 6); this.ropes.frustumCulled = false; this.ropes.count = 0; scene.add(this.ropes);
  }
  /** Chicks jump about when something lands in the nest. */
  fed() { this.cheer = 1; }
  private target(m: Mate, i: number, me: THREE.Vector3, yaw: number, foot: boolean, out: THREE.Vector3) {
    const g = this.game, s = Math.sin(yaw), c = Math.cos(yaw), t = this.time; let ground0 = false;
    if (m.state === 'swarm') { const w = t * (3.4 + i * 0.35) + i * 1.26, r = 1.05 + 0.3 * Math.sin(t * 2 + i); out.set(g.mobbed.pos.x + Math.cos(w) * r, g.mobbed.pos.y + 1.55 + 0.45 * Math.sin(t * 3.1 + i * 2), g.mobbed.pos.z + Math.sin(w) * r); }
    else if (m.state === 'held' && g.carrier) { const p = g.carrier.p; out.set(p.pos.x + Math.sin(p.yaw) * 0.52, p.pos.y + 1.0 + 0.04 * Math.sin(t * 19), p.pos.z + Math.cos(p.yaw) * 0.52); return false; }
    else if (m.state === 'caged') { out.set(CAGE.x - (g.jail.in ? 0.24 : 0), ground(CAGE.x, CAGE.z), CAGE.z); return true; }
    else if (m.state === 'rescue') { const w = t * 1.7 + i * 1.26; out.set(CAGE.x + Math.cos(w) * 1.0, ground(CAGE.x, CAGE.z) + 0.75 + 0.2 * Math.sin(t * 5 + i * 2), CAGE.z + Math.sin(w) * 1.0); }
    else if (m.state === 'scatter') { const w = i * 1.3 + 0.6; out.set(Math.cos(w) * 26, 11 + i, Math.sin(w) * 20 - 6); if (m.t > m.back - 2.5) out.copy(me).add(b.set(0, 4, 0)); }
    else if (m.state === 'haul') { const k = g.cooler, q = ROPE[i], cy = Math.cos(k.yaw), sy = Math.sin(k.yaw), wide = g.won ? 1.9 : 1.5; out.set(k.pos.x + (q[0] * cy + q[1] * sy) * wide, k.pos.y + 2.15 + 0.12 * Math.sin(t * 5 + i * 2) + (g.won ? 0.2 : 0), k.pos.z + (-q[0] * sy + q[1] * cy) * wide); }
    else if (foot) { const q = WALK[i]; out.set(me.x + -c * q[0] + s * q[1], 0, me.z + s * q[0] + c * q[1]); out.y = support(out.x, out.z, me.y + 0.8); ground0 = out.y > -0.1; }
    else { const q = FLY[i], h = Math.sin(t * 1.1 + i * 1.9) * 0.14; out.set(me.x - c * q[0] + s * q[2], me.y + q[1] + h, me.z + s * q[0] + c * q[2]); }
    if (!ground0) out.y = Math.max(out.y, ground(out.x, out.z) + 0.7, 0.7); return ground0;
  }
  update(dt: number, me: THREE.Vector3, yaw: number, player: GullRig) {
    this.time += dt; this.frame++; const g = this.game, foot = g.body.mode !== 'air';
    this.birds.forEach((B, i) => {
      const m = g.mates[i], r = B.rig.mesh, q = B.body; if (!m) { B.on = r.visible = false; return; }
      const floor = this.target(m, i, me, yaw, foot, a); if (!B.on) { B.on = r.visible = true; q.pos.set(NEST.x + (i - 2) * 1.5, NEST.y + 3.5 + i * 0.6, NEST.z - 9); q.mode = 'air'; q.airTime = 1; B.vel.set(0, 0, 4); }
      const far = b.copy(a).sub(q.pos).length(), top = m.state === 'follow' && far < 5 ? 8.5 : 12.5; b.multiplyScalar(m.state === 'held' ? 12 : m.state === 'swarm' ? 6 : 3.6); if (m.state === 'follow' && far < 6) b.addScaledVector(this.lead(g), 0.85); if (b.length() > top) b.setLength(top);
      const k = 1 - Math.exp(-(q.mode === 'ground' ? 9 : 5.5) * dt); B.vel.lerp(b, k); if (floor && far < 0.12) B.vel.multiplyScalar(Math.exp(-14 * dt));
      q.prev.copy(q.pos); q.pos.addScaledVector(B.vel, dt); const h = Math.hypot(B.vel.x, B.vel.z), y0 = support(q.pos.x, q.pos.z, q.pos.y + 0.3), wet = y0 < -0.05;
      if (q.mode === 'ground') { q.pos.y = damp(q.pos.y, y0, 16, dt); if (!floor || wet || a.y - y0 > 0.6 || far > 4) { q.mode = 'air'; q.airTime = 0; B.vel.y = 2.6; } } else { q.airTime += dt; q.pos.y = Math.max(q.pos.y, y0 + 0.02); if (floor && !wet && q.pos.y < y0 + 0.14 && q.airTime > 0.5) { q.mode = 'ground'; q.impact = 0.5; q.pos.y = y0; } }
      q.speed = q.mode === 'ground' ? Math.min(h, 5) : h; q.vy = B.vel.y; const want = h > 0.7 && m.state !== 'haul' ? Math.atan2(B.vel.x, B.vel.z) : m.state === 'haul' && !g.won ? Math.atan2(g.cooler.pos.x - q.pos.x, g.cooler.pos.z - q.pos.z) + Math.PI : yaw + (q.mode === 'ground' ? Math.sin(i * 2.7) * 0.6 : 0), d = wrap(want - q.yaw); q.yawRate = damp(q.yawRate, Math.max(-5, Math.min(5, d * 5)), 10, dt); q.yaw += q.yawRate * dt; q.accel = 0; q.braking = damp(q.braking, floor && q.mode === 'air' && far < 1.6 ? 1 : 0, 8, dt);
      q.flapping = m.state !== 'follow' || q.vy > 0.4 || h < 4.5 || (this.time * 0.7 + i * 0.37) % 2 < 1;
      r.position.copy(q.pos); r.rotation.y = q.yaw; r.updateMatrixWorld();
      // half of them move their feathers on odd frames, half on even: cheaper, and too quick to notice
      B.skip += dt; if ((this.frame + i) % 2 === 0 || dt > 0.03) { B.anim.update(Math.min(B.skip, 0.05), q.pos, q.yaw); B.skip = 0; }
    });
    // each gull wears the present that won it over
    this.gifts.forEach((q, i) => { const k = g.mates[i]?.gift, w = k && WEAR[k]; q.visible = !!w && this.birds[i].on; if (!w) return; q.geometry = this.geo[k!]; q.matrix.copy(this.birds[i].rig.jointMatrix(w[0])).multiply(wm.compose(a.fromArray(w[1]), wq.setFromEuler(we.set(w[2][0], w[2][1], w[2][2])), ws.setScalar(w[3]))); q.matrixWorldNeedsUpdate = true; });
    // home at last: lunch rains out of the cooler onto the chicks
    this.rainT -= dt; for (const r of this.rain) { if (!g.won) { r.m.visible = r.down = false; continue; } if (!r.m.visible) { if (g.feast > 0.7 && this.rainT <= 0) { this.rainT = 0.14; r.m.visible = true; r.down = false; r.m.position.copy(g.cooler.pos).add(a.set((Math.random() - 0.5) * 0.5, 0.35, 0.3)); const w = Math.random() * 6.28, d = 0.5 + Math.random() * 0.6, T = 0.62; r.v.set((NEST.x + Math.cos(w) * d - r.m.position.x) / T, (NEST.y + 0.2 - r.m.position.y) / T + 4.9 * T, (NEST.z + Math.sin(w) * d - r.m.position.z) / T); r.m.rotation.set(w, w * 2, 0); r.m.scale.setScalar(1.35); } continue; } if (r.down) continue; r.v.y -= 9.8 * dt; r.m.position.addScaledVector(r.v, dt); r.m.rotation.x += dt * 7; const y = NEST.y + 0.12 - Math.max(0, Math.hypot(r.m.position.x - NEST.x, r.m.position.z - NEST.z) - 0.7) * 0.5; if (r.m.position.y < y) { r.m.position.y = y; r.down = true; } }
    if (g.won && g.feast > 0.9) this.cheer = 1; this.cheer = Math.max(0, this.cheer - dt / 2.2); const fed = g.won ? Math.min(1, g.feast / 4) : 0, grown = 0.82 + ((g.meals + fed) / BROOD) * 0.75, fat = 1 + fed * 0.2, off = g.fledging && g.feast > 5.2;
    this.young.forEach((q, i) => { const r = q.rig.mesh, B = q.body; r.visible = off; if (!off) return; const t = g.feast - 5.2 - i * 0.7, up1 = Math.max(0, Math.min(1, t / 3)), e = up1 * up1 * (3 - 2 * up1), w = i * 2.09 + 0.5 + Math.max(0, t) * 1.15, R = 0.23 + e * (1.7 + i * 0.35), dip = t > 0 && t < 1.4 ? Math.sin((t / 1.4) * Math.PI) * 0.12 : 0;
      B.mode = t > 0 ? 'air' : 'ground'; B.airTime = Math.max(0, t); B.prev.copy(B.pos); B.pos.set(NEST.x + Math.cos(w) * R, NEST.y + 0.12 + e * (1.5 + i * 0.4) - dip + e * Math.sin(this.time * 2.2 + i * 2) * 0.12, NEST.z + Math.sin(w) * R); B.yaw = -w; B.speed = t > 0 ? 0.6 + e * 3 : 0; B.vy = t > 0 && t < 3 ? 1.6 : 0; B.flapping = true; r.position.copy(B.pos); r.rotation.y = B.yaw; r.updateMatrixWorld(); q.anim.update(Math.min(dt, 0.05), B.pos, B.yaw); });
    this.chicks.forEach((c, i) => { c.visible = !off; const w = i * 2.09 + 0.5, t = this.time * (this.cheer ? 13 : 4.2) + i * 2.1, hop = Math.max(0, Math.sin(t)) * (0.02 + this.cheer * 0.12); c.position.set(NEST.x + Math.cos(w) * 0.25 * Math.max(1, grown), NEST.y + 0.07 + hop, NEST.z + Math.sin(w) * 0.25 * Math.max(1, grown)); const face = Math.atan2(me.x - c.position.x, me.z - c.position.z); c.rotation.set(-0.25 + Math.sin(t * 0.5) * 0.08, face + Math.sin(this.time * 1.3 + i) * 0.25, Math.sin(t * 0.5 + 1) * 0.08); c.scale.set(1.1 * fat * grown, 1.1 * grown * (1 - hop * 0.3), 1.1 * fat * grown); });
    const haul = g.mates.length && g.mates[0].state === 'haul'; let k = 0; if (haul) for (let i = 0; i < 6; i++) { const q = i < 5 ? this.birds[i].body.pos : me, s = i % 2 ? 1 : -1, c = g.cooler; a.set(s * 0.86, 0.38, i < 2 ? -0.12 : i < 4 ? 0.12 : 0).applyMatrix4(c.mesh.matrixWorld); if (i === 5 && !g.won) break; b.copy(q).setY(q.y + 0.12).sub(a); const l = b.length(); this.D.position.copy(a).addScaledVector(b, 0.5); this.D.quaternion.setFromUnitVectors(up, b.divideScalar(l)); this.D.scale.set(1, l, 1); this.D.updateMatrix(); this.ropes.setMatrixAt(k++, this.D.matrix); }
    this.ropes.count = k; this.ropes.instanceMatrix.needsUpdate = true;
  }
  private lv = new THREE.Vector3(); private lead(g: Game) { return this.lv.set(Math.sin(g.body.yaw) * g.body.speed, 0, Math.cos(g.body.yaw) * g.body.speed); }
  stats() { return this.birds.map((q) => ({ on: q.on, mode: q.body.mode, x: q.body.pos.x, y: q.body.pos.y, z: q.body.pos.z, rel: q.body.pos.distanceTo(this.game.body.pos) })); }
}
