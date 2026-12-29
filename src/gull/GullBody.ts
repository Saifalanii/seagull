import * as THREE from 'three';
import { support, ceiling, pushOut, inBounds, waterDepth } from '../world/physics.ts';

export interface GullInput { x: number; y: number; fly: boolean; /** request to come down now */ land: boolean }
export type Mode = 'ground' | 'crouch' | 'air' | 'float';
export type GullEvent = 'takeoff' | 'land' | 'splash' | 'edge';
export const GULL_SCALE = 0.66;
const damp = (a: number, b: number, k: number, dt: number) => b + (a - b) * Math.exp(-k * dt);
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** Movement only: where the gull is and how fast it is going. Runs at a fixed step. */
export class GullBody {
  pos = new THREE.Vector3(0.4, 1, 1.2);
  prev = new THREE.Vector3();
  yaw = Math.PI; prevYaw = Math.PI;
  speed = 0; vy = 0; yawRate = 0; accel = 0;
  mode: Mode = 'ground';
  modeTime = 0; airTime = 0; clearance = 0;
  flapping = false; braking = 0; skid = 0;
  impact = 0;
  /** committed to coming down; cancelled by flapping */
  landing = false; dive = 0;
  /** 0 empty to 1 stuffed: a full belly is slow to run, climb and cruise */
  load = 0;
  /** 1 just after being hit, easing to 0 */
  tumble = 0;
  private edged = false;
  onEvent: (e: GullEvent, strength: number) => void = () => {};
  private flyWas = false; private flyBuffer = 0; private drift = new THREE.Vector2();

  constructor() { this.pos.y = support(this.pos.x, this.pos.z, 5); this.prev.copy(this.pos); }

  reset() { this.pos.set(0.4, 0, 1.2); this.pos.y = support(0.4, 1.2, 5); this.prev.copy(this.pos); this.yaw = this.prevYaw = Math.PI; this.speed = this.vy = this.yawRate = this.tumble = this.load = 0; this.drift.set(0, 0); this.set('ground'); }
  private set(m: Mode) { this.mode = m; this.modeTime = 0; this.landing = false; }

  /** Knocked by something thrown. */
  hit(dx: number, dz: number) { this.tumble = 1; this.landing = false; const l = Math.hypot(dx, dz) || 1; this.drift.set((dx / l) * 3.4, (dz / l) * 3.4); this.speed *= 0.35; if (this.mode === 'air') this.vy = Math.min(this.vy, -1.6); }

  step(dt: number, inp: GullInput, camYaw: number) {
    this.prev.copy(this.pos); this.prevYaw = this.yaw; this.modeTime += dt;
    const mag = Math.min(1, Math.hypot(inp.x, inp.y)), steering = mag > 0.08;
    const want = Math.atan2(inp.x, inp.y) * -1 + camYaw; // stick up = away from the camera
    this.flyBuffer = inp.fly && !this.flyWas ? 0.18 : Math.max(0, this.flyBuffer - dt); this.flyWas = inp.fly;
    const v0 = this.speed; this.tumble = Math.max(0, this.tumble - dt / 0.75); if (this.tumble > 0.45) inp = { x: 0, y: 0, fly: false, land: false };
    if (this.drift.lengthSq() > 1e-4) { this.pos.x += this.drift.x * dt; this.pos.z += this.drift.y * dt; this.drift.multiplyScalar(Math.exp(-4 * dt)); }

    if (this.mode === 'air') this.air(dt, inp);
    else this.dive = damp(this.dive, 0, 8, dt);
    if (this.mode === 'air') { /* handled above */ }
    else {
      const floating = this.mode === 'float';
      const top = floating ? 1.3 * mag : mag < 0.62 ? (mag / 0.62) * 1.25 : 1.25 + ((mag - 0.62) / 0.38) * (3.35 - 1.25 * this.load);
      const diff = steering ? wrap(want - this.yaw) : 0;
      this.skid = damp(this.skid, this.speed > 2.4 && Math.abs(diff) > 1.7 ? 1 : 0, 14, dt);
      const goal = steering && this.mode !== 'crouch' ? top * Math.max(0.12, Math.cos(Math.min(Math.abs(diff), 1.5))) : 0;
      this.speed = damp(this.speed, goal, floating ? 2.5 : goal > this.speed ? 5.5 : 8.5, dt);
      const rate = Math.max(-1, Math.min(1, diff * 2.2)) * (floating ? 2.6 : 7.5 - Math.min(this.speed, 4.6) * 0.65);
      this.yawRate = damp(this.yawRate, steering ? rate : 0, 16, dt);
      this.yaw += this.yawRate * dt;
      this.pos.x += Math.sin(this.yaw) * this.speed * dt; this.pos.z += Math.cos(this.yaw) * this.speed * dt;
      this.clearance = 0; this.airTime = 0; this.flapping = false; this.braking = damp(this.braking, 0, 6, dt);
      const g = support(this.pos.x, this.pos.z, this.pos.y + 0.25), depth = waterDepth(this.pos.x, this.pos.z);
      if (floating) {
        this.pos.y = damp(this.pos.y, -0.14, 9, dt);
        if (depth < 0.12) this.set('ground');
      } else if (this.pos.y - g > 0.35) { this.set('air'); this.vy = 0.4; this.speed = Math.max(this.speed, 2.2); }
      else { this.pos.y = damp(this.pos.y, g, g > this.pos.y ? 28 : 16, dt); if (depth > 0.17 && g < 0) this.set('float'); }
      if (this.flyBuffer > 0 && (this.mode as Mode) !== 'crouch' && (this.mode as Mode) !== 'air') { this.flyBuffer = 0; this.set('crouch'); }
      if (this.mode === 'crouch' && this.modeTime > 0.13) { this.set('air'); this.vy = 4.1; this.speed = Math.max(this.speed, 3.2); this.onEvent('takeoff', 1); }
    }
    // hard stop, just past where the wind has already turned you round
    const e = inBounds(this.pos.x, this.pos.z);
    if (e > 1) { const k = (e - 1) * 30 * dt * 3, l = Math.hypot(this.pos.x, this.pos.z + 3); this.pos.x -= (this.pos.x / l) * k; this.pos.z -= ((this.pos.z + 3) / l) * k; }
    pushOut(this.pos, 0.2);
    this.accel = damp(this.accel, (this.speed - v0) / dt, 10, dt);
  }

  private air(dt: number, inp: GullInput) {
    this.airTime += dt;
    if (inp.land) this.landing = true; if (inp.fly && this.airTime > 0.2) this.landing = false;
    const g = Math.max(support(this.pos.x, this.pos.z, this.pos.y), 0), h = this.pos.y - g; this.clearance = h;
    // pulling back asks to slow and sink; the land button commits to it
    const pull = Math.max(0, Math.min(1, (-inp.y - 0.35) / 0.5)), push = Math.max(0, inp.y);
    this.flapping = inp.fly || this.airTime < 0.55;
    const down = this.landing ? 1 : this.flapping ? 0 : pull;
    this.dive = damp(this.dive, down * Math.min(1, Math.max(0, (h - 1.2) / 1.5)), 6, dt);
    const landing = !this.flapping && h < 1.5 && this.vy <= 0.3;
    this.braking = damp(this.braking, landing ? 1 : 0, landing ? 7 : 9, dt);
    const cruise = landing ? 2.3 : (4.6 + push * 3.4) * (1 - 0.24 * this.load) - down * 1.4;
    this.speed = damp(this.speed, cruise, landing ? 2.6 : 1.7, dt);
    // left and right on the stick bank the gull. Straight up, or no thumb at all, always flies dead straight.
    const x = Math.abs(inp.x) < 0.2 ? 0 : (Math.sign(inp.x) * (Math.abs(inp.x) - 0.2)) / 0.8;
    let rate = -x * (0.55 + 0.45 * Math.abs(x)) * (2.6 - Math.min(this.speed, 8) * 0.07);
    // only at the far rim, and only when heading out: a wind that swings you back
    const e = inBounds(this.pos.x, this.pos.z), home = wrap(Math.atan2(-this.pos.x, -3 - this.pos.z) - this.yaw), k = Math.max(0, Math.min(1, (e - 0.88) / 0.1));
    if (k > 0 && Math.abs(home) > 1.2) { rate = rate * (1 - k) + (home < 0 ? -1 : 1) * 2.4 * k; if (!this.edged) { this.edged = true; this.onEvent('edge', 1); } } else if (e < 0.8) this.edged = false;
    this.yawRate = damp(this.yawRate, rate, 5.5, dt); this.yaw += this.yawRate * dt;
    let up: number;
    if (this.flapping) up = this.airTime < 0.55 ? 3.4 : 3.1 - 1.3 * this.load; else up = landing ? -1.25 : -1.15 - Math.abs(this.yawRate) * 0.35 - down * Math.min(4.6, Math.max(0, h - 0.8) * 1.4);
    if (this.pos.y > 11) up = Math.min(up, (12.5 - this.pos.y) * 2);
    this.vy = damp(this.vy, up, this.flapping ? 4.2 : 2.4 + down * 3.5, dt);
    this.pos.x += Math.sin(this.yaw) * this.speed * dt; this.pos.z += Math.cos(this.yaw) * this.speed * dt; this.pos.y += this.vy * dt;
    const c = ceiling(this.pos.x, this.pos.z, this.prev.y + 0.8) - 0.85;
    if (this.pos.y > c && this.prev.y <= c + 0.3) { this.pos.y = c; this.vy = Math.min(this.vy, 0); }
    const ng = support(this.pos.x, this.pos.z, Math.max(this.pos.y, this.prev.y)), water = waterDepth(this.pos.x, this.pos.z) > 0.17 && ng < 0, floor = water ? -0.1 : ng;
    if (this.pos.y <= floor + 0.02 && this.airTime > 0.25 && this.vy < 0.5) {
      this.impact = Math.min(1, -this.vy / 3 + 0.35); this.pos.y = Math.max(this.pos.y, floor - 0.25);
      this.set(water ? 'float' : 'ground'); this.speed *= 0.75; this.vy = 0; this.onEvent(water ? 'splash' : 'land', this.impact);
    } else if (this.pos.y < floor) this.pos.y = damp(this.pos.y, floor, 25, dt);
  }
}
