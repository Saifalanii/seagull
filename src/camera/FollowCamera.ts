import * as THREE from 'three';
import type { GullBody } from '../gull/GullBody.ts';
import { clearDistance } from '../world/physics.ts';
import { ground } from '../world/layout.ts';

const damp = (a: number, b: number, k: number, dt: number) => b + (a - b) * Math.exp(-k * dt);
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** Portrait third-person camera: gives you control when you ask for it, and drifts back when you don't. */
export class FollowCamera {
  /** 1 while there is something to drop: lifts the gull and tips the view so the target circle is in sight */
  aiming = 0; private aim = 0;
  yaw = Math.PI; pitch = 0.2; private idle = 9; private dist = 2.9; private look = new THREE.Vector3(); private roll = 0; private fov = 52; private clear = 1; private ahead = new THREE.Vector3(); private first = true; private kick = 0;
  readonly cam: THREE.PerspectiveCamera;
  constructor(cam: THREE.PerspectiveCamera) { this.cam = cam; }
  drag(dx: number, dy: number, s: number) { this.yaw -= dx * 0.0062 * s; this.pitch = Math.min(1.05, Math.max(-0.22, this.pitch + dy * 0.0042 * s)); this.idle = 0; }
  reset(b: GullBody) { this.yaw = b.yaw; this.pitch = 0.2; this.first = true; this.idle = 9; }
  bump(k: number) { this.kick += k; }
  update(dt: number, b: GullBody, pos: THREE.Vector3, yaw: number) {
    const air = b.mode === 'air', v = b.speed, c = this.cam; this.idle += dt;
    if (this.idle > 1.1 && v > 0.4) { const d = wrap(yaw - this.yaw), k = (air ? 1.7 : 0.35 + 0.28 * v) * Math.min(1, (this.idle - 1.1) * 1.2) * (Math.abs(d) > 2.5 ? 0.25 : 1); this.yaw += d * (1 - Math.exp(-k * dt)); this.pitch = damp(this.pitch, air ? 0.25 - b.vy * 0.025 + 0.2 * this.aim : 0.2, 0.9, dt); }
    const wantD = air ? 3.5 + v * 0.13 + this.aim * 0.7 : 2.9 + v * 0.16, wantF = 52 + (air ? 7 : 0) + Math.max(0, v - 2) * 1.1;
    this.dist = damp(this.dist, wantD, 2.2, dt); this.fov = damp(this.fov, wantF, 2.5, dt); this.kick = damp(this.kick, 0, 9, dt);
    const la = air ? 0.16 : 0.11; this.ahead.x = damp(this.ahead.x, Math.sin(yaw) * v * la, 2.6, dt); this.ahead.z = damp(this.ahead.z, Math.cos(yaw) * v * la, 2.6, dt);
    this.aim = damp(this.aim, air ? this.aiming : 0, 2.6, dt); const down = this.aim * Math.min(1.45, Math.max(0, pos.y - ground(pos.x, pos.z) - 0.6) * 0.45);
    const tx = pos.x + this.ahead.x, tz = pos.z + this.ahead.z, ty = pos.y + (air ? 0.55 : 0.66) - down;
    if (this.first) { this.look.set(tx, ty, tz); this.first = false; }
    this.look.x = damp(this.look.x, tx, 14, dt); this.look.z = damp(this.look.z, tz, 14, dt); this.look.y = damp(this.look.y, ty, air ? 7 : 6, dt);
    const cp = Math.cos(this.pitch), ox = -Math.sin(this.yaw) * cp, oy = Math.sin(this.pitch), oz = -Math.cos(this.yaw) * cp, L = this.look, D = this.dist;
    const free = clearDistance(L.x, L.y, L.z, L.x + ox * D, L.y + oy * D, L.z + oz * D); this.clear = damp(this.clear, free, free < this.clear ? 16 : 2.4, dt);
    const d = D * this.clear; c.position.set(L.x + ox * d, L.y + oy * d - this.kick * 0.1, L.z + oz * d); c.position.y = Math.max(c.position.y, ground(c.position.x, c.position.z) + 0.22, 0.3);
    this.roll = damp(this.roll, air ? -b.yawRate * 0.05 : 0, 4, dt);
    // aim a little above the gull so it sits just under the middle of a tall screen
    c.up.set(0, 1, 0); c.lookAt(L.x, L.y - 0.02 * (d / 2.6), L.z); c.rotateZ(this.roll);
    if (Math.abs(c.fov - this.fov) > 0.02) { c.fov = this.fov; c.updateProjectionMatrix(); }
  }
}
