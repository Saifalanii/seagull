import * as THREE from 'three';
import { ground, NEST } from '../world/layout.ts';
import { support, ceiling, pushOut, inBounds, waterDepth } from '../world/physics.ts';

export interface GullInput { x: number; y: number; /** held: take off, then climb */ fly: boolean; /** held: sink, then land */ land: boolean }
export type Mode = 'ground' | 'crouch' | 'air' | 'float';
export type GullEvent = 'takeoff' | 'land' | 'splash' | 'edge';
/** a tap on Fly hops this high; the most you can climb above the sand */
export const HOP = 1.9, TOP = 8.5;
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
  /** on the way down */
  landing = false; dive = 0;
  /** 0 empty to 1 stuffed: a full belly is slow to run, climb and cruise */
  load = 0;
  /** 1 just after being hit, easing to 0 */
  tumble = 0;
  /** something worth landing on: coming down drifts towards it */
  lure: { x: number; z: number } | null = null;
  /** the height being held */
  alt = 0;
  /** flying home by itself at this height, after the win */
  pilot: number | null = null;
  /** locked up: stays exactly here */
  held: THREE.Vector3 | null = null;
  private edged = false;
  onEvent: (e: GullEvent, strength: number) => void = () => {};
  private flyWas = false; private flyBuffer = 0; private falling = false; private hop = 0; private drift = new THREE.Vector2();

  constructor() { this.pos.y = support(this.pos.x, this.pos.z, 5); this.prev.copy(this.pos); }

  reset(x = 0.4, z = 1.2, yaw = Math.PI) { this.pos.set(x, support(x, z, 5), z); this.prev.copy(this.pos); this.yaw = this.prevYaw = yaw; this.speed = this.vy = this.yawRate = this.tumble = this.load = 0; this.pilot = this.lure = this.held = null; this.drift.set(0, 0); this.set('ground'); }
  private set(m: Mode) { this.mode = m; this.modeTime = 0; this.landing = this.falling = false; this.alt = this.hop = this.pos.y + HOP; }

  launch() { if (this.mode !== 'air') { this.set('air'); this.vy = 3.5; } this.landing = this.falling = false; }
  /** Knocked by something thrown. */
  hit(dx: number, dz: number) { this.tumble = 1; this.landing = this.falling = false; this.alt = this.pos.y - 0.5; const l = Math.hypot(dx, dz) || 1; this.drift.set((dx / l) * 3.4, (dz / l) * 3.4); this.speed *= 0.35; if (this.mode === 'air') this.vy = Math.min(this.vy, -1.6); }

  step(dt: number, inp: GullInput, camYaw: number) {
    this.prev.copy(this.pos); this.prevYaw = this.yaw; this.modeTime += dt;
    if (this.held) { if (this.mode !== 'ground') this.set('ground'); this.pos.copy(this.held); this.speed = this.vy = this.yawRate = this.tumble = 0; this.flapping = false; this.flyWas = true; this.drift.set(0, 0); this.dive = damp(this.dive, 0, 8, dt); this.braking = damp(this.braking, 0, 6, dt); return; }
    const mag = Math.min(1, Math.hypot(inp.x, inp.y)), steering = mag > 0.05;
    // stick up = away from the camera; a thumb slightly off centre still means straight ahead
    const lean = Math.atan2(inp.x, inp.y), CONE = 0.24, want = camYaw - (Math.sign(lean) * Math.max(0, Math.abs(lean) - CONE) * Math.PI) / (Math.PI - CONE);
    this.flyBuffer = inp.fly && !this.flyWas ? 0.18 : Math.max(0, this.flyBuffer - dt); this.flyWas = inp.fly;
    const v0 = this.speed; this.tumble = Math.max(0, this.tumble - dt / 0.75); if (this.tumble > 0.45) inp = { x: 0, y: 0, fly: false, land: false };
    if (this.drift.lengthSq() > 1e-4) { this.pos.x += this.drift.x * dt; this.pos.z += this.drift.y * dt; this.drift.multiplyScalar(Math.exp(-4 * dt)); }

    if (this.mode === 'air') this.air(dt, inp, mag, want);
    else this.dive = damp(this.dive, 0, 8, dt);
    if (this.mode === 'air') { /* handled above */ }
    else {
      const floating = this.mode === 'float';
      const top = floating ? 2.4 * mag : mag < 0.4 ? (mag / 0.4) * 1.5 : 1.5 + Math.min(1, (mag - 0.4) / 0.45) * (3.5 - 1.3 * this.load);
      const diff = steering ? wrap(want - this.yaw) : 0;
      this.skid = damp(this.skid, this.speed > 2.4 && Math.abs(diff) > 1.7 ? 1 : 0, 14, dt);
      const goal = steering && this.mode !== 'crouch' ? top * Math.max(0.12, Math.cos(Math.min(Math.abs(diff), 1.5))) : 0;
      this.speed = damp(this.speed, goal, floating ? 4.5 : goal > this.speed ? 9 : 10, dt);
      const rate = Math.max(-1, Math.min(1, diff * 2.2)) * (floating ? 3.4 : 9 - Math.min(this.speed, 4.6) * 0.65);
      this.yawRate = damp(this.yawRate, steering ? rate : 0, 16, dt);
      this.yaw += this.yawRate * dt;
      this.pos.x += Math.sin(this.yaw) * this.speed * dt; this.pos.z += Math.cos(this.yaw) * this.speed * dt;
      this.clearance = 0; this.airTime = 0; this.flapping = false; this.braking = damp(this.braking, 0, 6, dt);
      const g = support(this.pos.x, this.pos.z, this.pos.y + 0.25), depth = waterDepth(this.pos.x, this.pos.z);
      if (floating) {
        this.pos.y = damp(this.pos.y, -0.14, 9, dt);
        if (depth < 0.12) this.set('ground');
      } else if (this.pos.y - g > 0.35) { this.set('air'); this.falling = true; this.vy = 0; }
      else { this.pos.y = damp(this.pos.y, g, g > this.pos.y ? 28 : 16, dt); if (depth > 0.17 && g < 0) this.set('float'); }
      if (this.flyBuffer > 0 && (this.mode as Mode) !== 'crouch' && (this.mode as Mode) !== 'air') { this.flyBuffer = 0; this.set('crouch'); }
      if (this.mode === 'crouch' && this.modeTime > 0.13) { this.set('air'); this.vy = 4.1; this.onEvent('takeoff', 1); }
    }
    // hard stop, just past where the wind has already turned you round
    const e = inBounds(this.pos.x, this.pos.z);
    if (e > 1) { const k = (e - 1) * 30 * dt * 3, l = Math.hypot(this.pos.x, this.pos.z + 3); this.pos.x -= (this.pos.x / l) * k; this.pos.z -= ((this.pos.z + 3) / l) * k; }
    pushOut(this.pos, 0.2);
    this.accel = damp(this.accel, (this.speed - v0) / dt, 10, dt);
  }

  /** Flying works like walking: the gull goes where the stick points and hovers when it is let go. Hold Up to climb, Down to sink; let go and it keeps that height. */
  private air(dt: number, inp: GullInput, mag: number, want: number) {
    this.airTime += dt; if (inp.fly) this.falling = false; this.landing = !inp.fly && (inp.land || this.falling);
    const x = this.pos.x, z = this.pos.z, floor0 = Math.max(support(x, z, this.pos.y), 0), h = this.pos.y - floor0; this.clearance = h; if (this.landing && h < 0.9) this.falling = true; // that low, coming down means landing
    const steering = mag > 0.05, near = this.landing && h < 1.5; this.braking = damp(this.braking, near && this.vy <= 0.3 ? 1 : 0, 8, dt); this.dive = damp(this.dive, this.landing && h > 2 ? 0.6 : 0, 6, dt);
    // out at the far rim the wind takes over and turns you round
    const e = inBounds(x, z), home = Math.atan2(-x, -3 - z); if (e > 0.92 && steering && Math.abs(wrap(home - want)) > 1.3) { want = home; if (!this.edged) { this.edged = true; this.onEvent('edge', 1); } } else if (e < 0.85) this.edged = false;
    if (this.landing && this.lure) { const lx = this.lure.x - Math.sin(this.yaw) * 0.25 - x, lz = this.lure.z - Math.cos(this.yaw) * 0.25 - z, l = Math.hypot(lx, lz); if (l > 0.05) { const k = Math.min(l * 3.5, 2.8) * dt; this.pos.x += (lx / l) * k; this.pos.z += (lz / l) * k; } }
    const diff = steering ? wrap(want - this.yaw) : 0, top = Math.min(1, mag * 1.15) * 7 * (1 - 0.34 * this.load) * (near ? 0.45 : 1);
    this.speed = damp(this.speed, steering ? top * Math.max(0.15, Math.cos(Math.min(Math.abs(diff), 1.5))) : 0, steering ? 4.5 : 5.5, dt);
    this.yawRate = damp(this.yawRate, Math.max(-1, Math.min(1, diff * 1.8)) * 4.6, 12, dt); this.yaw += this.yawRate * dt;
    const cap = this.pilot ?? Math.max(ground(x, z), 0) + TOP, climb = 3.6 - 1.9 * this.load; if (this.pilot !== null) this.alt = this.pilot;
    if (inp.fly || this.landing) { this.alt = this.pos.y + this.vy * 0.12; if (inp.fly && this.airTime < 0.8) this.alt = Math.max(this.alt, this.hop); } this.alt = Math.min(this.alt, cap);
    const clear = Math.max(this.alt, floor0 + 0.9), hold = Math.max(-2.5, Math.min(climb, (clear - this.pos.y) * 2.4)), up = this.landing ? (near ? -1.6 : -3.8) : inp.fly ? Math.min(climb, (cap - this.pos.y) * 2.4) : hold;
    this.vy = damp(this.vy, up, 6, dt); this.flapping = !this.landing && (this.vy > 0.5 || this.speed < 5 || (this.airTime % 3.2) < 1.5);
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
