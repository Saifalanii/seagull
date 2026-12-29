import * as THREE from 'three';
import { GullRig, Pose, CHANNELS } from './GullRig.ts';
import { GullBody, GULL_SCALE } from './GullBody.ts';
import { support } from '../world/physics.ts';

const TAU = Math.PI * 2;
const cl = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const sm = (a: number, b: number, x: number) => { const t = cl((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const damp = (a: number, b: number, k: number, dt: number) => b + (a - b) * Math.exp(-k * dt);
/** Hand-placed keys around a loop, joined with a smooth curve. Phase is 0..1. */
function loop(keys: number[], phase: number) {
  const n = keys.length, x = (((phase % 1) + 1) % 1) * n, i = Math.floor(x), t = x - i, k = (j: number) => keys[(i + j + n) % n];
  const a = k(-1), b = k(0), c = k(1), d = k(2);
  return 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
}
class Spring { x = 0; v = 0; k: number; c: number; constructor(k: number, c: number) { this.k = k; this.c = c; }
  to(target: number, dt: number) { for (let i = 0; i < 2; i++) { const h = dt / 2; this.v += (-this.k * (this.x - target) - this.c * this.v) * h; this.x += this.v * h; } return this.x; } }

interface Leg { side: 1 | -1; world: THREE.Vector3; from: THREE.Vector3; planted: boolean; step: number; off: THREE.Vector3; lift: number; pitch: number; toe: number }
type Gag = 'look' | 'tilt' | 'ruffle' | 'suspicious' | 'squawk' | 'stretch' | 'peck';
const GAG_LEN: Record<Gag, number> = { look: 2.4, tilt: 1.9, ruffle: 1.15, suspicious: 2.6, squawk: 1.5, stretch: 2.2, peck: 1.3 };

/** Authored motion, blended by what the body is doing, with live reactions layered on top. */
export class GullAnimator {
  private w = { idle: 1, walk: 0, run: 0, flap: 0, glide: 0, brake: 0, crouch: 0, float: 0 };
  private poses = { idle: new Pose(), walk: new Pose(), run: new Pose(), flap: new Pose(), glide: new Pose(), brake: new Pose(), crouch: new Pose(), float: new Pose() };
  private gait = 0; private beat = 0; private time = 0;
  private blink = 2; private blinkT = -1;
  private gag: Gag | null = null; private gagT = 0; private gagWait = 1.6; private gagSide = 1; private lastGag: Gag | null = null;
  private land = new Spring(210, 15); private tailY = new Spring(90, 9); private tailP = new Spring(110, 9); private headLag = new Spring(120, 14); private lean = new Spring(70, 12); private bank = new Spring(60, 12);
  private fold = 1; private openHold = 0;
  private legs: Leg[] = [1, -1].map((s) => ({ side: s as 1 | -1, world: new THREE.Vector3(), from: new THREE.Vector3(), planted: false, step: 1, off: new THREE.Vector3(), lift: 0, pitch: 0, toe: 0 }));
  private full = 0; private gulpT = 9; /** how far the beak is held open round something */ beakOpen = 0;
  /** something worth looking at */ glance: THREE.Vector3 | null = null; private gk = 0; private gy = 0;
  gulp() { this.gulpT = 0; }
  private slope = 0; private climb = 0;
  onStep: (at: THREE.Vector3, side: number, speed: number) => void = () => {};
  onFlap: () => void = () => {};
  readonly rig: GullRig; readonly body: GullBody;
  constructor(rig: GullRig, body: GullBody) { this.rig = rig; this.body = body; }

  /** Test hook: play a particular idle beat now. */
  play(g: Gag) { this.gag = g; this.gagT = 0; }

  update(dt: number, at: THREE.Vector3, yaw: number) {
    const b = this.body, W = this.w, P = this.poses; this.time += dt;
    const v = b.speed, onFoot = b.mode === 'ground';
    const goal = { idle: 0, walk: 0, run: 0, flap: 0, glide: 0, brake: 0, crouch: 0, float: 0 };
    if (b.mode === 'float') goal.float = 1; else if (b.mode === 'crouch') goal.crouch = 1;
    else if (onFoot) { const mv = sm(0.08, 0.55, v), r = sm(1.5, 2.9, v); goal.idle = 1 - mv; goal.walk = mv * (1 - r); goal.run = mv * r; }
    else { goal.brake = b.braking; const f = b.flapping ? 1 : 0; goal.flap = (1 - b.braking) * f; goal.glide = (1 - b.braking) * (1 - f); }
    const rate = b.mode === 'crouch' ? 22 : b.mode === 'air' ? (b.airTime < 0.3 ? 16 : 6.5) : 11;
    let sum = 0; for (const k in W) { const key = k as keyof typeof W; W[key] = damp(W[key], goal[key], rate, dt); sum += W[key]; }

    // phases advance with real distance and effort
    const vm = v / GULL_SCALE, stride = 0.42 + 0.36 * sm(0.3, 2, v) + 0.95 * sm(1.6, 4.4, v);
    this.gait += (vm / stride) * dt * (onFoot ? 1 : 0);
    const beatRate = b.mode === 'air' ? (b.braking > 0.4 ? 3.9 : b.airTime < 0.6 ? 4.1 : 2.75) : 2.5, pb = this.beat;
    if (W.flap + W.brake > 0.02) this.beat += beatRate * dt; if (Math.floor(this.beat) !== Math.floor(pb) && W.flap > 0.5) this.onFlap();

    this.idle(P.idle); this.walk(P.walk); this.run(P.run); this.flap(P.flap); this.glide(P.glide); this.brake(P.brake); this.crouch(P.crouch); this.float(P.float);
    const out = this.rig.pose as any;
    for (const c of CHANNELS) { let s = 0; for (const k in W) s += (P as any)[k][c] * (W as any)[k]; out[c] = s / sum; }
    const p = this.rig.pose;

    // wings open fast and close with a settle
    if (b.mode === 'air' || (b.mode === 'crouch' && b.modeTime > 0.05)) { this.openHold = 0.12; } else this.openHold -= dt;
    const wantFold = this.openHold > 0 ? 0 : 1;
    this.fold = damp(this.fold, wantFold, wantFold ? 7.5 : 15, dt);
    const skidOpen = b.skid * 0.4 + Math.max(0, this.land.x) * 1.2;
    p.foldL = p.foldR = cl(Math.min(p.foldL, this.fold < 0.004 ? 0 : this.fold > 0.996 ? 1 : this.fold, 1 - skidOpen));

    // reactions
    const air = b.mode === 'air' ? 1 : 0;
    const lean = this.lean.to(cl(b.accel * 0.02, -0.3, 0.25), dt), bank = this.bank.to(-b.yawRate * (air ? 0.36 : 0.05 * Math.min(v, 4)), dt);
    p.pitch += air ? 0 : -lean; p.roll += bank;
    this.climb = damp(this.climb, air ? cl(b.vy * 0.075, -0.3, 0.42) : 0, 6, dt); p.pitch += this.climb * (1 - b.braking); p.head -= this.climb * 0.6; p.neck1 -= this.climb * 0.2;
    p.headRoll -= bank * 0.75; p.headYaw += this.headLag.to(cl(b.yawRate * 0.16, -0.6, 0.6), dt);
    p.tailYaw += this.tailY.to(-b.yawRate * 0.09, dt); p.tailRoll += -bank * 0.35; p.tail += this.tailP.to(-lean * 0.7 - this.climb * 0.5, dt);
    if (air) { const t = b.yawRate * 0.09; p.flapL += t * 0.6; p.flapR -= t * 0.6; p.sweepL += Math.max(0, t) * 0.8; p.sweepR += Math.max(0, -t) * 0.8; p.twistL -= t * 0.5; p.twistR += t * 0.5; }
    const dv = air * b.dive * (1 - b.braking); if (dv > 0.01) { p.pitch -= dv * 0.32; p.head += dv * 0.22; p.sweepL += dv * 0.75; p.sweepR += dv * 0.75; p.flapL += dv * 0.22; p.flapR += dv * 0.22; p.tailSpread -= dv * 0.15; p.brow += dv * 0.3; }
    { const t = this.glance, w = t ? Math.atan2(t.x - at.x, t.z - at.z) - yaw : 0; this.gk = damp(this.gk, t ? 1 : 0, 6, dt); if (t) this.gy = cl(Math.atan2(Math.sin(w), Math.cos(w)), -1.3, 1.3); if (this.gk > 0.01) { p.headYaw += (this.gy - p.headYaw) * this.gk; p.head += 0.12 * this.gk; } }
    if (b.impact > 0) { this.land.v += 3.6 * b.impact; b.impact = 0; }
    const sq = this.land.to(0, dt); p.bodyY -= sq * 0.75; p.squash += sq * 0.35; p.neck1 -= sq * 0.9; p.head += sq * 0.7; p.tail += sq * 0.8; p.flapL += sq; p.flapR += sq;
    p.pitch -= b.skid * -0.3; p.bodyY -= b.skid * 0.05; p.tailSpread += b.skid * 0.5;

    // stuffed: rounder, lower, and a proper waddle
    this.full = damp(this.full, b.load, 4, dt); if (this.full > 0.01) { p.squash += this.full * 0.07; if (!air) { p.bodyY -= this.full * 0.03; p.roll += Math.sin(this.gait * TAU + 0.5) * 0.07 * this.full * (W.walk + W.run); } }
    if (b.tumble > 0) { const u = 1 - b.tumble, e = Math.sin(Math.PI * Math.min(1, u * 1.15)), q = Math.sin(this.time * 34) * e; p.roll += (air ? TAU * sm(0, 0.8, u) : 0) + q * 0.25; p.pitch -= e * 0.35; p.foldL *= 1 - e; p.foldR *= 1 - e; p.flapL += e * 0.7 + q * 0.4; p.flapR += e * 0.7 - q * 0.4; p.ruffle += e * 3; p.jaw += e * 0.6; p.lidU -= e * 0.4; p.brow -= e * 0.6; p.headYaw += q * 0.4; }
    if (this.gulpT < 0.5) { this.gulpT += dt; const u = this.gulpT / 0.5, e = Math.sin(Math.PI * Math.min(1, u)); p.head += e * 0.45; p.neck1 += Math.sin(u * 9) * 0.12 * (1 - u); p.jaw += Math.max(0, Math.sin(u * 14)) * 0.3 * (1 - u); }
    this.gags(dt, p); this.eyes(dt, p); p.jaw = Math.max(p.jaw, this.beakOpen);
    this.feet(dt, p, at, yaw);
    this.rig.apply();
  }

  // ---------- authored poses ----------
  private idle(p: Pose) {
    const t = this.time, br = Math.sin(t * 1.9);
    Object.assign(p, REST); p.bodyY = br * 0.006 - 0.004; p.squash = -br * 0.008; p.chest = br * 0.018; p.neck1 = -br * 0.02; p.head = Math.sin(t * 1.9 - 0.6) * 0.012;
    p.roll = Math.sin(t * 0.7) * 0.022; p.bodyX = Math.sin(t * 0.7) * 0.012; p.tail = Math.sin(t * 1.9 - 1) * 0.02; p.headYaw = Math.sin(t * 0.43) * 0.05;
  }
  private walk(p: Pose) {
    const g = this.gait, s = Math.sin(g * TAU + 0.5);
    Object.assign(p, REST); p.bodyY = -0.022 + loop([-0.012, 0.004, 0.017, 0.006, -0.012, 0.004, 0.017, 0.006], g + 0.04);
    p.roll = s * 0.085; p.bodyX = -s * 0.02; p.yaw = Math.cos(g * TAU) * 0.06; p.pitch = -0.03;
    // neck thrusts then holds, so the head travels in little steps
    const th = loop([-0.10, 0.02, 0.13, 0.05, -0.10, 0.02, 0.13, 0.05], g + 0.1);
    p.neck1 = -0.1 - th; p.neck2 = -0.04 - th * 0.4; p.head = 0.13 + th * 1.25; p.headRoll = -s * 0.075; p.headYaw = -p.yaw;
    p.tail = Math.sin(g * TAU * 2 + 1) * 0.045; p.tailYaw = -s * 0.1; p.brow = 0.25;
  }
  private run(p: Pose) {
    const g = this.gait, s = Math.sin(g * TAU + 0.5);
    Object.assign(p, REST); p.bodyY = -0.035 + loop([-0.03, 0.012, 0.036, 0.008, -0.03, 0.012, 0.036, 0.008], g + 0.12);
    p.pitch = -0.2 + Math.sin(g * TAU * 2) * 0.035; p.roll = s * 0.1; p.yaw = Math.cos(g * TAU) * 0.09;
    p.neck1 = -0.34 + Math.sin(g * TAU * 2 + 0.8) * 0.05; p.neck2 = -0.2; p.head = 0.68 - Math.sin(g * TAU * 2 + 0.4) * 0.05; p.headRoll = -s * 0.09; p.headYaw = -p.yaw;
    p.tail = -0.14 + Math.sin(g * TAU * 2 + 1.2) * 0.08; p.tailSpread = 0.24; p.brow = 0.55; p.lidU = 0.3; p.jaw = 0.07;
    p.foldL = 0.93 + Math.sin(g * TAU * 2) * 0.03; p.foldR = p.foldL; p.flapL = p.flapR = 0.2; p.ruffle = 0.5;
  }
  private airborne(p: Pose) { Object.assign(p, REST); p.foldL = p.foldR = 0; p.neck1 = -0.58; p.neck2 = -0.5; p.head = 1.02; p.tuckL = p.tuckR = 1; p.tailSpread = 0.34; p.brow = 0.3; p.pitch = -0.05; }
  private flap(p: Pose) {
    this.airborne(p); const h = this.beat;
    // powerful downstroke, quick folded recovery; elbow and wrist trail the shoulder
    const sh = loop([0.82, 0.62, 0.12, -0.36, -0.5, -0.22, 0.28, 0.7], h), el = loop([0.0, 0.1, 0.1, 0.04, -0.18, -0.42, -0.4, -0.16], h), wr = loop([-0.12, 0.12, 0.16, 0.08, -0.22, -0.62, -0.66, -0.36], h);
    const sw = loop([0.12, -0.08, -0.14, -0.06, 0.2, 0.5, 0.48, 0.26], h), tw = loop([0.05, 0.2, 0.24, 0.12, -0.1, -0.24, -0.2, -0.06], h), fx = loop([0.0, 0.3, 0.42, 0.3, 0.02, -0.26, -0.26, -0.1], h);
    p.flapL = p.flapR = sh; p.elbowL = p.elbowR = el; p.wristL = p.wristR = wr; p.sweepL = p.sweepR = sw; p.twistL = p.twistR = tw; p.flexL = p.flexR = fx;
    p.bodyY = loop([-0.045, -0.02, 0.03, 0.06, 0.05, 0.01, -0.03, -0.05], h); p.pitch = 0.06 + loop([0.05, 0.0, -0.04, -0.03, 0.02, 0.05, 0.05, 0.06], h);
    p.neck1 -= p.bodyY * 0.9; p.head -= loop([0.05, 0.0, -0.04, -0.03, 0.02, 0.05, 0.05, 0.06], h); p.tail = loop([-0.04, 0.05, 0.1, 0.06, -0.02, -0.08, -0.08, -0.06], h); p.brow = 0.5;
  }
  private glide(p: Pose) {
    this.airborne(p); const t = this.time, a = Math.sin(t * 1.3) * 0.03 + Math.sin(t * 2.9) * 0.012, d = Math.sin(t * 1.7 + 2) * 0.02;
    p.flapL = 0.15 + a + d; p.flapR = 0.15 + a - d; p.elbowL = p.elbowR = -0.05 + a * 0.4; p.wristL = -0.2 - a; p.wristR = -0.2 - a; p.sweepL = p.sweepR = 0.12;
    p.flexL = 0.14 + Math.sin(t * 11) * 0.02 + a; p.flexR = 0.14 + Math.sin(t * 11.7 + 1) * 0.02 + a; p.roll = d; p.bodyY = Math.sin(t * 1.3 + 0.5) * 0.02; p.headYaw = Math.sin(t * 0.6) * 0.12; p.tail = Math.sin(t * 1.3) * 0.04;
  }
  private brake(p: Pose) {
    this.airborne(p); const h = this.beat, s = Math.sin(h * TAU);
    p.pitch = 0.62; p.neck1 = -0.5; p.neck2 = -0.45; p.head = 0.35; p.tail = 0.55; p.tailSpread = 0.95;
    p.flapL = p.flapR = 0.42 + s * 0.4; p.elbowL = p.elbowR = Math.sin(h * TAU - 0.9) * 0.2; p.wristL = p.wristR = Math.sin(h * TAU - 1.5) * 0.32; p.twistL = p.twistR = -0.35; p.sweepL = p.sweepR = -0.1 + Math.sin(h * TAU - 1.2) * 0.14;
    p.flexL = p.flexR = 0.12 - Math.cos(h * TAU) * 0.26; p.tuckL = p.tuckR = 0; p.footLz = p.footRz = 0.17; p.footLy = p.footRy = 0.1; p.footLp = p.footRp = 0.55; p.toeL = p.toeR = 0.25; p.lidU = 0.75; p.lidD = 0.7; p.brow = -0.15;
  }
  private crouch(p: Pose) { Object.assign(p, REST); p.bodyY = -0.13; p.pitch = 0.04; p.neck1 = -0.3; p.neck2 = -0.1; p.head = 0.5; p.squash = 0.05; p.foldL = p.foldR = 0.35; p.flapL = p.flapR = 0.95; p.tail = -0.15; p.tailSpread = 0.5; p.brow = 0.5; p.lidU = 0.6; }
  private float(p: Pose) {
    const t = this.time; Object.assign(p, REST); p.bodyY = -0.12 + Math.sin(t * 1.5) * 0.02; p.pitch = Math.sin(t * 1.5 - 0.8) * 0.05; p.roll = Math.sin(t * 1.1) * 0.05; p.head = -p.pitch; p.headRoll = -p.roll; p.tail = -0.12;
    const k = this.time * 1.1 * TAU, a = cl(this.body.speed); p.footLz = -0.05 + Math.sin(k) * 0.1 * a; p.footRz = -0.05 - Math.sin(k) * 0.1 * a; p.footLy = p.footRy = 0.05; p.footLp = p.footRp = -0.4;
  }

  // ---------- personality ----------
  private gags(dt: number, p: Pose) {
    const calm = this.w.idle > 0.9 || this.w.float > 0.9;
    if (!this.gag) { this.gagWait -= calm ? dt : 0; if (this.gagWait < 0) { const all: Gag[] = this.w.float > 0.9 ? ['look', 'ruffle', 'tilt', 'suspicious'] : ['look', 'suspicious', 'tilt', 'ruffle', 'squawk', 'stretch', 'peck'], pool = all.filter((x) => x !== this.lastGag); this.gag = pool[Math.floor(Math.random() * pool.length)]; this.gagSide = Math.random() < 0.5 ? -1 : 1; this.gagT = 0; } return; }
    const g = this.gag, u = (this.gagT += dt) / GAG_LEN[g], k = calm ? 1 : 0;
    if (u >= 1 || !k) { this.lastGag = g; this.gag = null; this.gagWait = 1.4 + Math.random() * 2.6; return; }
    const env = sm(0, 0.14, u) * (1 - sm(0.84, 1, u)), s = this.gagSide;
    switch (g) {
      case 'look': { const a = s * (sm(0, 0.1, u) - 2 * sm(0.42, 0.52, u) + sm(0.88, 1, u)); p.headYaw += a * 0.85; p.neckYaw += a * 0.35; p.gazeX += a * 0.18; p.neck2 += env * 0.08; break; }
      case 'tilt': { p.headRoll += s * env * 0.55; p.headYaw += s * env * 0.25; p.lidU += env * 0.3; p.lidD += env * 0.1; p.brow -= env * 0.45; break; }
      case 'suspicious': { p.headYaw += s * env * 0.62; p.gazeX += -s * env * 0.3 * sm(0.3, 0.4, u); p.lidU -= env * 0.2; p.lidD -= env * 0.2; p.brow += env * 0.5; p.neck1 -= env * 0.25; p.head += env * 0.25; p.headRoll -= s * env * 0.12; break; }
      case 'ruffle': { const e = Math.sin(Math.PI * cl(u)), q = Math.sin(this.gagT * 46) * e; p.ruffle += e * 2.2; p.roll += q * 0.07; p.headRoll -= q * 0.22; p.squash -= e * 0.05; p.tailYaw += q * 0.3; p.tailSpread += e * 0.3; p.foldL -= e * 0.07; p.foldR -= e * 0.07; p.lidU -= e * 0.35; p.lidD -= e * 0.3; p.neck1 += e * 0.1; break; }
      case 'squawk': { const wind = sm(0, 0.18, u) * (1 - sm(0.2, 0.34, u)), cry = sm(0.24, 0.34, u) * (1 - sm(0.8, 0.95, u)), y = Math.sin(this.gagT * 30) * cry; p.neck1 += -wind * 0.35 + cry * 0.12; p.head += -wind * 0.25 + cry * 0.5; p.neck2 += cry * 0.1; p.jaw += cry * (0.62 + y * 0.08); p.chest += cry * 0.08; p.foldL -= cry * 0.1; p.foldR -= cry * 0.1; p.lidU -= cry * 0.18; p.brow += cry * 0.5; p.bodyY += cry * 0.015; break; }
      case 'stretch': { const L = s > 0; if (L) { p.foldL *= 1 - env; p.flapL += env * 0.35; p.twistL -= env * 0.2; } else { p.foldR *= 1 - env; p.flapR += env * 0.35; p.twistR -= env * 0.2; } p.roll += -s * env * 0.12; p.headYaw += -s * env * 0.3; p.lidU -= env * 0.2; p.tailSpread += env * 0.5; p.tailYaw += s * env * 0.2; break; }
      case 'peck': { const d = sm(0, 0.22, u) * (1 - sm(0.62, 0.85, u)), j = Math.max(0, Math.sin((u - 0.25) * 34)) * sm(0.24, 0.27, u) * (1 - sm(0.55, 0.6, u)); p.pitch -= d * 0.72; p.neck1 -= d * 0.62 + j * 0.1; p.neck2 -= d * 0.3; p.head += d * 0.42 - j * 0.1; p.bodyY -= d * 0.08; p.tail -= d * 0.25; p.jaw += j * 0.3; p.gazeY -= d * 0.1; break; }
    }
  }
  private eyes(dt: number, p: Pose) {
    this.blink -= dt; if (this.blink < 0) { this.blink = Math.random() < 0.2 ? 0.22 : 1.6 + Math.random() * 3; this.blinkT = 0; }
    if (this.blinkT >= 0) { this.blinkT += dt; const u = this.blinkT / 0.17, c = u < 0.35 ? u / 0.35 : Math.max(0, 1 - (u - 0.35) / 0.65); p.lidU = p.lidU * (1 - c) - 0.32 * c; p.lidD = p.lidD * (1 - c) + 0.32 * c; p.brow += c * 0.15; if (u > 1) this.blinkT = -1; }
  }

  // ---------- feet: planted in the world, so they never slide ----------
  private feet(dt: number, p: Pose, at: THREE.Vector3, yaw: number) {
    const b = this.body, mv = this.w.walk + this.w.run, ground = b.mode === 'ground' || b.mode === 'crouch', c = Math.cos(yaw), s = Math.sin(yaw), S = GULL_SCALE;
    const toModel = (w: THREE.Vector3, o: THREE.Vector3) => { const x = (w.x - at.x) / S, z = (w.z - at.z) / S; return o.set(x * c - z * s, (w.y - at.y) / S, x * s + z * c); };
    const toWorld = (m: THREE.Vector3, o: THREE.Vector3) => { o.set(at.x + (m.x * c + m.z * s) * S, 0, at.z + (-m.x * s + m.z * c) * S); o.y = support(o.x, o.z, at.y + 0.2); if (Math.abs(o.y - at.y) > 0.25) o.y = at.y; return o; };
    const duty = 0.62 - 0.28 * sm(1.4, 3.6, b.speed), vm = b.speed / S, stride = 0.42 + 0.36 * sm(0.3, 2, b.speed) + 0.95 * sm(1.6, 4.4, b.speed), reach = Math.min(0.24, (stride * duty) / 2), spread = 0.1 - 0.035 * this.w.run;
    for (const L of this.legs) {
      const other = this.legs[L.side > 0 ? 1 : 0], K = L.side > 0 ? 'L' : 'R', a = p as any;
      const home = tmpA.set(L.side * spread, 0, 0.02);
      if (!ground) { L.planted = false; L.step = 1; L.off.set(a[`foot${K}x`], a[`foot${K}y`], a[`foot${K}z`]); L.world.set(0, -99, 0); continue; }
      if (L.world.y < -50) { L.world.copy(toWorld(home, tmpB)); L.planted = true; }
      let lift = 0, pitch = 0, toe = 0; const m = tmpC;
      if (mv > 0.35 && vm > 0.25) {
        const ph = (((this.gait + (L.side > 0 ? 0 : 0.5)) % 1) + 1) % 1; L.step = 1;
        if (ph < duty) {
          if (!L.planted) { L.planted = true; toWorld(tmpB.copy(L.from.copy(home).setZ(home.z + reach)), L.world); this.onStep(L.world, L.side, b.speed); }
          toModel(L.world, m); const u = ph / duty; pitch = -sm(0.62, 1, u) * 0.55; lift = sm(0.68, 1, u) * 0.035; toe = -pitch * 0.9; pitch *= 1;
        } else {
          if (L.planted) { L.planted = false; toModel(L.world, L.from); }
          const u = (ph - duty) / (1 - duty), e = sm(0, 1, u) * 0.7 + u * 0.3; m.copy(L.from).lerp(tmpB.copy(home).setZ(home.z + reach), e);
          const hi = 0.1 + 0.09 * this.w.run; lift = Math.sin(Math.PI * Math.min(1, u * 1.04)) * hi + (1 - u) * 0.035; pitch = loop([-0.6, -1.0, -0.5, 0.25, 0.38, 0.1], u * 0.83); toe = -sm(0.1, 0.35, u) * (1 - sm(0.55, 0.85, u)) * 0.7;
          m.y = lerp(L.from.y, (toWorld(m, tmpD).y - at.y) / S, e);
        }
      } else {
        // standing: shuffle one foot at a time back under the hips
        toModel(L.world, m); const d = Math.hypot(m.x - home.x, m.z - home.z);
        if (L.step >= 1 && d > 0.05 && other.step >= 1) { L.step = 0; L.from.copy(m); }
        L.planted = true;
        if (L.step < 1) { L.step = Math.min(1, L.step + dt / 0.15); const e = sm(0, 1, L.step); m.copy(L.from).lerp(home, e); toWorld(m, L.world); m.y = (L.world.y - at.y) / S; lift = Math.sin(Math.PI * L.step) * 0.06; pitch = -Math.sin(Math.PI * L.step) * 0.4; }
      }
      const k = 1 - Math.exp(-40 * dt);
      L.lift += (lift - L.lift) * k; L.pitch += (pitch - L.pitch) * k; L.toe += (toe - L.toe) * k;
      a[`foot${K}x`] = m.x - L.side * 0.1; a[`foot${K}y`] = m.y + L.lift + Math.max(0, -L.pitch) * 0.03; a[`foot${K}z`] = m.z - 0.02; a[`foot${K}p`] = L.pitch; a[`toe${K}`] = L.toe; a[`tuck${K}`] = 0;
    }
    if (ground) { const h = 0.18, f = support(at.x + s * h, at.z + c * h, at.y + 0.2), r = support(at.x - s * h, at.z - c * h, at.y + 0.2); this.slope = damp(this.slope, Math.abs(f - r) < 0.3 ? Math.atan2(f - r, h * 2) : 0, 8, dt); } else this.slope = damp(this.slope, 0, 8, dt);
    p.pitch += this.slope * 0.45; p.head -= this.slope * 0.3;
  }
}
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const REST = new Pose(), tmpA = new THREE.Vector3(), tmpB = new THREE.Vector3(), tmpC = new THREE.Vector3(), tmpD = new THREE.Vector3();
