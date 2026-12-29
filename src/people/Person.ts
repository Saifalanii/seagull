import * as THREE from 'three';
import { HumanRig, HPose, HCHANNELS } from './HumanRig.ts';
import { strike, strideOf, sm, cl, type Act } from './poses.ts';
import { ground } from '../world/layout.ts';
import { walkAround, pushOut } from '../world/physics.ts';
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)), damp = (a: number, b: number, k: number, dt: number) => b + (a - b) * Math.exp(-k * dt);
const v = new THREE.Vector3(), dir = { x: 0, z: 0 };

/** Someone on the beach: a body that can walk, act, look at things and get messy. */
export class Person {
  readonly pos: THREE.Vector3; yaw: number; speed = 0; act: Act = 'stand'; actT = 0; gait = Math.random(); seed: number;
  /** what their eyes follow */ gaze: THREE.Vector3 | null = null;
  splat = 0; splatHold = 0; /** height above the sand, when sitting on something */ lift = 0; /** may go into the sea */ wade = false; readonly rig: HumanRig;
  private from = new HPose(); private blend = 1; private blendFor = 0.2; private blink = 1; private look = { y: 0, p: 0 };
  constructor(rig: HumanRig, x: number, z: number, yaw: number, seed: number) { this.rig = rig; this.pos = new THREE.Vector3(x, ground(x, z), z); this.yaw = yaw; this.seed = seed; }
  do(a: Act, blend = 0.2) { if (this.act === a) return; Object.assign(this.from, this.rig.pose); this.blend = 0; this.blendFor = blend; this.act = a; this.actT = 0; }
  redo(a: Act, blend = 0.12) { this.act = 'stand'; this.do(a, blend); }
  /** Walk towards a point; returns the distance left. */
  goTo(x: number, z: number, speed: number, dt: number, near = 0.15): number {
    const dx = x - this.pos.x, dz = z - this.pos.z, l = Math.hypot(dx, dz); if (l < near) { this.speed = damp(this.speed, 0, 9, dt); return l; }
    dir.x = dx / l; dir.z = dz / l; walkAround(this.pos, dir, this.wade); const want = Math.atan2(dir.x, dir.z), d = wrap(want - this.yaw);
    this.yaw += cl(d * 7, -5.5, 5.5) * dt; this.speed = damp(this.speed, speed * cl(Math.cos(d), 0.15, 1) * Math.min(1, 0.35 + l / 1.2), 5, dt);
    this.pos.x += Math.sin(this.yaw) * this.speed * dt; this.pos.z += Math.cos(this.yaw) * this.speed * dt; pushOut(this.pos, 0.28); return l;
  }
  face(x: number, z: number, dt: number, k = 6) { const d = wrap(Math.atan2(x - this.pos.x, z - this.pos.z) - this.yaw); this.yaw += cl(d * k, -k, k) * dt; return Math.abs(d); }
  stop(dt: number) { this.speed = damp(this.speed, 0, 10, dt); }
  hand(out: THREE.Vector3, side: 'L' | 'R' = 'R') { return this.rig.bone('hand' + side).localToWorld(out.set(side === 'L' ? 0.09 : -0.09, -0.09, 0.03)); }
  head(out: THREE.Vector3) { return out.set(0, 0.2, 0).applyMatrix4(this.rig.bone('head').matrixWorld); }

  update(dt: number) {
    this.actT += dt; this.gait += (this.speed / strideOf(this.speed)) * dt; const p = this.rig.pose; strike(p, this.act, this.actT, this.gait, this.speed, this.seed);
    // eyes and head follow whatever matters
    let ly = 0, lp = 0; const free = !['slip', 'wipe', 'lie', 'panic', 'duck'].includes(this.act);
    if (this.gaze && free) { v.copy(this.gaze).sub(this.pos); const a = wrap(Math.atan2(v.x, v.z) - this.yaw - p.yaw - p.twist); if (Math.abs(a) < 2.1) { ly = cl(a, -1.15, 1.15); lp = cl(-Math.atan2(v.y - 1.6 - p.y, Math.hypot(v.x, v.z)) - p.pitch - p.spine, -0.75, 0.6); } }
    const on = this.gaze && free ? 1 : 0; this.look.y = damp(this.look.y, ly, 8, dt); this.look.p = damp(this.look.p, lp, 8, dt); if (on) { p.headYaw = p.headYaw * 0.15 + this.look.y * 0.8; p.head = p.head * 0.3 + this.look.p * 0.8; p.gazeX = this.look.y * 0.35; p.gazeY = -this.look.p * 0.3; }
    this.blink -= dt; if (this.blink < 0) this.blink = 1.4 + Math.random() * 3.2; if (this.blink < 0.14) p.lid = Math.max(p.lid, 0.35 * Math.sin((this.blink / 0.14) * Math.PI) * 1.4 - 0.15);
    if (this.blend < 1) { this.blend = Math.min(1, this.blend + dt / this.blendFor); const k = sm(0, 1, this.blend); for (const c of HCHANNELS) p[c] = this.from[c] + (p[c] - this.from[c]) * k; }
    if (this.splatHold > 0) this.splatHold -= dt; else this.splat = Math.max(0, this.splat - dt / 0.8); this.rig.splat = damp(this.rig.splat, this.splat, 22, dt);
    this.pos.y = damp(this.pos.y, ground(this.pos.x, this.pos.z) + this.lift, 14, dt);
    this.rig.apply(); const m = this.rig.mesh; m.position.copy(this.pos); m.rotation.y = this.yaw; m.updateMatrixWorld(true);
  }
}
