// The rules: steal, stuff yourself, aim, dodge. Knows nothing about the page it runs on.
import * as THREE from 'three';
import { HumanRig } from '../people/HumanRig.ts';
import { Person } from '../people/Person.ts';
import { CAST, type Cast } from '../people/rig.ts';
import { GullBody } from '../gull/GullBody.ts';
import { ground } from '../world/layout.ts';
import { support, waterDepth } from '../world/physics.ts';
import { cl, sm, type Act } from '../people/poses.ts';

export const ROUND = 120, FULL = 3;
const FOOD = ['chips', 'icecream', 'hotdog', 'donut', 'melon'] as const, VALUE: Record<string, number> = { sunglasses: 100, wallet: 150, phone: 200, camera: 250 };
type Kind = (typeof FOOD)[number] | 'sunglasses' | 'wallet' | 'phone' | 'camera';
const isFood = (k: string) => !(k in VALUE);
interface Spot { x: number; z: number; pick: Kind[]; owner?: Cast; held?: boolean; heat: number; wait: number; n: number }
interface Item { kind: Kind; spot: Spot | null; pos: THREE.Vector3; vel: THREE.Vector3; loose: boolean; life: number; mesh: THREE.Mesh; bob: number; grace: number }
interface Shot { kind: 'flipflop' | 'ball' | 'ring'; pos: THREE.Vector3; vel: THREE.Vector3; mesh: THREE.Mesh; live: boolean; life: number; spin: THREE.Vector3 }
interface Folk { who: Cast; p: Person; home: { x: number; z: number; yaw: number; act: Act }; mood: 'calm' | 'cross' | 'panic' | 'wipe' | 'down' | 'back'; t: number; run: { x: number; z: number } }
export type GuardState = 'patrol' | 'chase' | 'throw' | 'grab' | 'slip' | 'whistle' | 'fist' | 'dazed';
export type GameEvent = { type: 'eat' | 'steal' | 'full' | 'splat' | 'chain' | 'hit' | 'miss' | 'anger' | 'drop' | 'empty' | 'end' | 'needair' | 'windup' | 'burst' | 'duck'; at?: THREE.Vector3; text?: string; n?: number };

const SPOTS: Omit<Spot, 'heat' | 'wait' | 'n'>[] = [
  { x: -4.05, z: -1.55, pick: ['icecream', 'donut'], owner: 'rosa', held: true }, { x: -3.75, z: -2.6, pick: ['wallet', 'sunglasses'], owner: 'rosa' }, { x: -6.3, z: -1.75, pick: ['donut', 'hotdog'] },
  { x: 5.0, z: -1.25, pick: ['melon', 'chips'] }, { x: 4.2, z: -1.75, pick: ['phone', 'sunglasses'] }, { x: 7.2, z: -1.6, pick: ['hotdog', 'icecream'] },
  { x: -8.6, z: 5.0, pick: ['chips', 'melon'], owner: 'bruno' }, { x: -8.9, z: 6.4, pick: ['camera', 'wallet'], owner: 'bruno' },
  { x: 0.95, z: 7.2, pick: ['hotdog', 'chips'], owner: 'maya', held: true }, { x: -0.6, z: 6.9, pick: ['phone', 'camera'], owner: 'maya' },
  { x: 10.4, z: 3.3, pick: ['donut', 'melon'] }, { x: 8.0, z: 2.0, pick: ['sunglasses', 'phone'], owner: 'finn' }, { x: 12.2, z: 3.4, pick: ['camera', 'wallet'] }, { x: 0.4, z: -3.2, pick: ['chips', 'hotdog'] }, { x: -12.6, z: 3.6, pick: ['melon', 'donut'] },
];
const HOMES: Record<Exclude<Cast, 'guard'>, { x: number; z: number; yaw: number; act: Act }> = { rosa: { x: -4.5, z: -2.0, yaw: 3.5, act: 'sit' }, bruno: { x: -9.5, z: 5.3, yaw: 2.64, act: 'lie' }, maya: { x: 0.2, z: 7.7, yaw: 2.95, act: 'sit' }, finn: { x: 8.5, z: 1.5, yaw: 3.6, act: 'hips' } };
const GUARD_HOME = { x: -9.4, z: -4.4 }, G = 9.5, rnd = (a: number, b: number) => a + Math.random() * (b - a), dist = (a: { x: number; z: number }, x: number, z: number) => Math.hypot(a.x - x, a.z - z);
const a = new THREE.Vector3(), b = new THREE.Vector3();

export class Game {
  phase: 'title' | 'play' | 'over' = 'title'; time = ROUND; score = 0; belly = 0; anger = 1; bag: Kind[] = [];
  tally = { food: 0, loot: 0, splats: 0, hits: 0 };
  readonly items: Item[] = []; readonly shots: Shot[] = []; readonly folk: Folk[] = []; readonly guard: Person; guardState: GuardState = 'patrol';
  /** predicted landing of a dropping released now; lit when it would hit */
  readonly aim = { show: false, on: false, x: 0, y: 0, z: 0, hot: false };
  readonly splats: { x: number; y: number; z: number; yaw: number; s: number; t: number }[] = []; drops: { pos: THREE.Vector3; vel: THREE.Vector3; mesh: THREE.Mesh; target: Person | null }[] = [];
  onEvent: (e: GameEvent) => void = () => {};
  readonly group = new THREE.Group(); readonly beak = new THREE.Mesh();
  private rage = 0; private cool = 2; private sees = 0; private stateT = 0; private goal = { x: GUARD_HOME.x, z: GUARD_HOME.z }; private goalT = 0; private released = false; private spots: Spot[]; private safe = 0; private fullT = 0; private quiet = 0; private beakT = 0; private clock = 0; private lastPos = new THREE.Vector3(); private gv = new THREE.Vector3(); private wary = 0;
  private readonly body: GullBody; private readonly geo: Record<string, THREE.BufferGeometry>; private readonly mat: THREE.Material; private readonly people: Record<Cast, HumanRig>;
  constructor(body: GullBody, people: Record<Cast, HumanRig>, geo: Record<string, THREE.BufferGeometry>, mat: THREE.Material) {
    this.body = body; this.people = people; this.geo = geo; this.mat = mat;
    for (const c of CAST) this.group.add(people[c].mesh);
    this.guard = new Person(people.guard, GUARD_HOME.x, GUARD_HOME.z, 1.4, 1);
    (Object.keys(HOMES) as (keyof typeof HOMES)[]).forEach((who, i) => { const h = HOMES[who], p = new Person(people[who], h.x, h.z, h.yaw, i * 2.3); p.do(h.act); this.folk.push({ who, p, home: h, mood: 'calm', t: 0, run: { x: 0, z: 0 } }); });
    this.beak.material = mat; this.beak.visible = false; this.beak.layers.enable(1); this.group.add(this.beak);
    this.spots = SPOTS.map((s) => ({ ...s, heat: 0, wait: 0, n: 0 })); for (const s of this.spots) this.stock(s);
    this.lastPos.copy(body.pos);
  }
  private mesh(kind: string, layer = 2) { const m = new THREE.Mesh(this.geo[kind], this.mat); m.layers.enable(layer); this.group.add(m); return m; }
  private stock(s: Spot) { const kind = s.pick[s.n++ % s.pick.length], y = ground(s.x, s.z); this.items.push({ kind, spot: s, pos: new THREE.Vector3(s.x, y + 0.02, s.z), vel: new THREE.Vector3(), loose: false, life: 1e9, mesh: this.mesh(kind), bob: Math.random() * 6, grace: 0 }); }
  private loose(kind: Kind, from: THREE.Vector3, vx: number, vy: number, vz: number, life: number) { this.items.push({ kind, spot: null, pos: from.clone(), vel: new THREE.Vector3(vx, vy, vz), loose: true, life, mesh: this.mesh(kind), bob: 0, grace: 0.7 }); }

  start() {
    this.phase = 'play'; this.time = ROUND; this.score = 0; this.belly = 0; this.anger = 1; this.rage = 0; this.bag.length = 0; this.cool = 3; this.wary = 0; this.sees = 0; this.quiet = 0; this.tally = { food: 0, loot: 0, splats: 0, hits: 0 }; this.safe = 0; this.beakT = 0;
    for (const i of this.items.splice(0)) this.group.remove(i.mesh); for (const s of this.shots.splice(0)) this.group.remove(s.mesh); for (const d of this.drops.splice(0)) this.group.remove(d.mesh); this.splats.length = 0;
    for (const s of this.spots) { s.heat = 0; s.wait = 0; s.n = Math.floor(Math.random() * 2); this.stock(s); }
    const g = this.guard; g.pos.set(GUARD_HOME.x, ground(GUARD_HOME.x, GUARD_HOME.z), GUARD_HOME.z); g.splat = 0; this.set('patrol'); this.goalT = 0; g.do('stand');
    for (const f of this.folk) { f.p.pos.set(f.home.x, ground(f.home.x, f.home.z), f.home.z); f.p.yaw = f.home.yaw; f.p.splat = 0; f.mood = 'calm'; f.p.speed = 0; f.p.do(f.home.act); }
  }
  private set(s: GuardState) { this.guardState = s; this.stateT = 0; this.released = false; }
  /** 0 to 1: how close he is to the next mood */
  get hot() { return cl(this.rage); }

  /** The poop button. */
  poop() {
    if (this.phase !== 'play') return; if (this.belly < 1) { this.onEvent({ type: 'empty' }); return; }
    if (!this.aim.on) { this.onEvent({ type: 'needair' }); return; }
    this.belly--; const p = this.body.pos, m = this.mesh('dropping'), vel = this.muzzle(new THREE.Vector3()), t = this.fall();
    // a little kindness: nudge near misses onto the target
    let target: Person | null = null, best = 1.15; for (const q of this.everyone()) { const lead = Math.min(t, 0.8), x = q.pos.x + Math.sin(q.yaw) * q.speed * lead, z = q.pos.z + Math.cos(q.yaw) * q.speed * lead, d = Math.hypot(x - this.aim.x, z - this.aim.z); if (d < best) { best = d; target = q; vel.x += (x - this.aim.x) / t; vel.z += (z - this.aim.z) / t; } }
    this.drops.push({ pos: p.clone().setY(p.y + 0.25), vel, mesh: m, target });
  }
  private muzzle(o: THREE.Vector3) { const s = this.body; return o.set(Math.sin(s.yaw) * s.speed * 0.6, -1.5, Math.cos(s.yaw) * s.speed * 0.6); }
  private fall() { const h = Math.max(0.1, this.body.pos.y + 0.25 - ground(this.body.pos.x, this.body.pos.z)); return (-1.5 + Math.sqrt(2.25 + 2 * 14 * h)) / 14; }
  *everyone() { yield this.guard; for (const f of this.folk) yield f.p; }

  update(dt: number) {
    this.clock += dt; const B = this.body, play = this.phase === 'play'; this.gv.copy(B.pos).sub(this.lastPos).divideScalar(Math.max(dt, 1e-4)); this.lastPos.copy(B.pos); if (this.gv.lengthSq() > 200) this.gv.set(0, 0, 0);
    if (play) { this.time -= dt; if (this.time <= 0) { this.time = 0; this.phase = 'over'; this.aim.on = this.aim.show = false; this.onEvent({ type: 'end' }); } }
    this.safe -= dt; this.fullT -= dt; this.quiet -= dt; this.beakT -= dt; B.load = play ? this.belly / FULL : 0;
    if (this.phase === 'play') { this.takeAim(); this.grab(); } this.stocks(dt); this.moveItems(dt); this.guardThink(dt); for (const f of this.folk) this.folkThink(f, dt); for (const p of this.everyone()) p.update(dt); this.holdings(); this.moveShots(dt); this.moveDrops(dt);
    for (const s of this.splats) s.t += dt; if (this.splats.length && this.splats[0].t > 22) this.splats.shift();
  }

  // ---------- the bandit ----------
  private takeAim() {
    const B = this.body, h = B.pos.y - ground(B.pos.x, B.pos.z), A = this.aim; A.show = B.mode === 'air' && h > 0.7; A.on = this.belly >= 1 && h > 0.7; if (!A.on && !A.show) return;
    const v = this.muzzle(a), t = this.fall(); A.x = B.pos.x + v.x * t; A.z = B.pos.z + v.z * t; A.y = Math.max(ground(A.x, A.z), 0); A.hot = false; if (A.on) for (const p of this.everyone()) if (dist(p.pos, A.x, A.z) < 1.15 + p.speed * 0.12) A.hot = true;
  }
  private grab() {
    const B = this.body, bx = B.pos.x + Math.sin(B.yaw) * 0.25, bz = B.pos.z + Math.cos(B.yaw) * 0.25, reach = B.mode === 'air' ? 0.95 : 0.75;
    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i]; if (it.grace > 0 || B.tumble > 0.2 || Math.hypot(it.pos.x - bx, it.pos.z - bz) > reach) continue; const dy = it.pos.y - B.pos.y; if (dy > 1.0 || dy < -0.75) continue;
      if (isFood(it.kind) && this.belly >= FULL) { if (this.fullT <= 0) { this.fullT = 2.5; this.onEvent({ type: 'full', at: it.pos }); } continue; }
      this.items.splice(i, 1); this.group.remove(it.mesh); const s = it.spot, fresh = !!s; if (s) { s.heat += 1; s.wait = isFood(it.kind) ? 15 : 18; }
      this.beak.geometry = this.geo[it.kind]; this.beakT = isFood(it.kind) ? 0.45 : 2.4;
      if (isFood(it.kind)) { this.belly++; this.tally.food++; this.score += 10; this.onEvent({ type: 'eat', at: it.pos, n: 10 }); } else { this.bag.push(it.kind); if (fresh) this.tally.loot++; this.score += VALUE[it.kind]; this.onEvent({ type: 'steal', at: it.pos, n: VALUE[it.kind], text: it.kind }); }
      if (fresh) { this.anger3(isFood(it.kind) ? 0.09 : 0.15); this.sees = Math.max(this.sees, 7); this.quiet = 0; for (const f of this.folk) if ((f.mood === 'calm' || f.mood === 'back') && (f.who === s!.owner || dist(f.p.pos, it.pos.x, it.pos.z) < 2.6)) { f.mood = 'cross'; f.t = 0; f.p.do('gasp', 0.28); } }
    }
  }
  private anger3(k: number) { this.rage += k; }
  /** Hit by something, or swiped: no game over, but you spill some of the haul. */
  private hurt(dx: number, dz: number) {
    const B = this.body; if (this.safe > 0 || this.phase !== 'play') return; this.safe = 2.4; this.tally.hits++; B.hit(dx, dz); a.copy(B.pos).setY(B.pos.y + 0.4); let n = 0;
    for (let k = 0; k < 2 && this.bag.length; k++) { const kind = this.bag.pop()!; this.score -= VALUE[kind]; n += VALUE[kind]; const q = Math.random() * 6.28; this.loose(kind, a, Math.cos(q) * 1.8, 2.6, Math.sin(q) * 1.8, 11); }
    this.onEvent({ type: 'hit', at: a, n }); this.beakT = 0;
  }
  private stocks(dt: number) { for (const s of this.spots) { s.heat = Math.max(0, s.heat - dt * 0.012); if (s.wait > 0 && this.phase === 'play' && (s.wait -= dt) <= 0) { if (dist(this.body.pos, s.x, s.z) < 3) s.wait = 1; else this.stock(s); } } }
  private moveItems(dt: number) {
    for (let i = this.items.length - 1; i >= 0; i--) { const it = this.items[i], m = it.mesh; it.grace -= dt; it.bob += dt; it.life -= dt;
      if (it.loose) { it.vel.y -= G * dt; it.pos.addScaledVector(it.vel, dt); const g = Math.max(ground(it.pos.x, it.pos.z), -0.05) + 0.02; if (it.pos.y < g) { it.pos.y = g; it.vel.y = Math.abs(it.vel.y) * 0.35; it.vel.x *= 0.5; it.vel.z *= 0.5; if (it.vel.y < 0.5) it.vel.set(0, 0, 0); } }
      const near = dist(this.body.pos, it.pos.x, it.pos.z) < 3.5 && this.phase === 'play' ? 1 : 0; m.position.copy(it.pos); m.position.y += near * Math.abs(Math.sin(it.bob * 4)) * 0.05; m.rotation.set(it.kind === 'sunglasses' ? 0 : 0.12, it.bob * 0 + i * 1.7, 0); m.scale.setScalar(1.25 * sm(0, 0.6, it.life) * (it.life < 3 && Math.sin(it.life * 18) > 0.3 ? 0.8 : 1)); if (it.life <= 0) { this.items.splice(i, 1); this.group.remove(m); } }
  }
  private owner(s: Spot | null) { return s?.held ? this.folk.find((f) => f.who === s.owner) : undefined; }
  /** Snacks in people's hands move with the hand. */
  private holdings() { for (const it of this.items) { const f = this.owner(it.spot); if (!f) continue; if (f.mood !== 'calm') { if (f.mood === 'panic' || f.mood === 'down') { it.spot!.wait = 14; it.spot = null; it.loose = true; it.life = 12; it.vel.set(rnd(-1.5, 1.5), 2.5, rnd(-1.5, 1.5)); } continue; } f.p.hand(it.pos, 'R'); it.mesh.position.copy(it.pos); it.mesh.scale.setScalar(1.05); it.mesh.rotation.set(0.2, f.p.yaw, 0); } }

  // ---------- the lifeguard ----------
  private guardThink(dt: number) {
    const g = this.guard, B = this.body, d = dist(g.pos, B.pos.x, B.pos.z), h = B.pos.y - g.pos.y; this.stateT += dt; this.cool -= dt; this.wary -= dt; this.sees = Math.max(0, this.sees - dt);
    if (this.phase !== 'play') { if (this.guardState !== 'slip') { g.stop(dt); g.do(this.phase === 'over' ? 'fist' : 'hips', 0.4); g.gaze = B.pos; if (this.phase === 'over') g.face(B.pos.x, B.pos.z, dt); } else if (this.stateT > 4) this.set('patrol'); return; }
    this.rage += dt * 0.006; const last = this.time < 30, want = last ? 3 : this.rage >= 0.62 ? 2 : 1;
    if (want > this.anger && this.guardState !== 'slip' && this.guardState !== 'throw' && this.guardState !== 'dazed') { this.anger = want; this.set('whistle'); g.redo('whistle'); this.sees = 9; this.onEvent({ type: 'anger', n: want }); }
    const L = this.anger - 1, speed = [1.75, 3.05, 4.1][L], gap = [3.4, 2.3, 1.35][L]; if (L === 2) this.sees = 9; if (d < [5, 7, 40][L]) this.sees = Math.max(this.sees, 2.5);
    g.gaze = this.sees > 0 || d < 9 ? B.pos : null;
    switch (this.guardState) {
      case 'whistle': g.stop(dt); g.face(B.pos.x, B.pos.z, dt); if (this.stateT > 1.05) this.set('chase'); break;
      case 'slip': g.speed = 0; if (this.stateT > 4) { this.set('chase'); this.sees = 8; this.cool = 1; this.wary = 4.5; } break;
      case 'dazed': g.speed = 0; if (this.stateT > 1.5) this.set('chase'); break;
      case 'fist': g.stop(dt); g.face(B.pos.x, B.pos.z, dt); if (this.stateT > 1.5) this.set('chase'); break;
      case 'grab': g.stop(dt); if (!this.released && this.stateT > 0.24) { this.released = true; if (d < 1.25 && h < 1.3) this.hurt(B.pos.x - g.pos.x, B.pos.z - g.pos.z); } if (this.stateT > 0.85) { this.set('chase'); this.cool = Math.max(this.cool, 0.7); } break;
      case 'throw': g.stop(dt); if (this.stateT < 0.55) g.face(B.pos.x, B.pos.z, dt, 8); if (!this.released && this.stateT > 0.62) { this.released = true; this.throwAt(L); } if (this.stateT > 1.25) { this.set('chase'); this.cool = gap * rnd(0.85, 1.25); } break;
      case 'patrol': case 'chase': {
        if (this.sees <= 0) { // wander, but keep drifting back to whatever you rob most
          this.goalT -= dt; if (this.goalT <= 0 || dist(g.pos, this.goal.x, this.goal.z) < 1.2) { if (this.goalT <= 0) { let best = -1; for (const s of this.spots) { const k = s.heat * 1.4 + Math.random() - dist(g.pos, s.x, s.z) * 0.02; if (k > best) { best = k; this.goal = { x: s.x + rnd(-0.8, 0.8), z: s.z + 1.1 }; } } this.goalT = rnd(6, 10); } g.stop(dt); g.do('search', 0.3); } else { g.goTo(this.goal.x, this.goal.z, speed * 0.85, dt); g.do(speed > 2.4 ? 'run' : 'walk'); }
          break;
        }
        const grounded = h < 0.9; if (grounded && d < 1.35 && this.cool < 1.2) { this.set('grab'); g.redo('grab'); break; }
        if (this.cool <= 0 && d < 13 && d > 1.8) { if (h > 7.2) { this.set('fist'); g.redo('fist', 0.2); this.cool = 2; } else { this.set('throw'); g.redo('throw', 0.12); this.onEvent({ type: 'windup', at: g.pos }); } break; }
        const stand = grounded ? 0.7 : 4.2; if (d > stand) { g.goTo(B.pos.x, B.pos.z, speed, dt, 0.4); g.do(g.speed > 2.3 ? 'run' : 'walk'); } else { g.stop(dt); g.face(B.pos.x, B.pos.z, dt); g.do('fist', 0.25); }
      }
    }
    // someone in his way sends both of them sprawling
    if (g.speed > 0.8 && this.guardState !== 'slip') for (const f of this.folk) if (f.mood === 'panic' && f.t > 0.5 && dist(f.p.pos, g.pos.x, g.pos.z) < 0.75) { this.set('dazed'); g.redo('gasp', 0.08); g.speed = 0; f.mood = 'down'; f.t = 0; f.p.speed = 0; f.p.redo('slip', 0.08); this.score += 40; this.onEvent({ type: 'chain', at: f.p.pos, n: 40 }); }
  }
  private throwAt(L: number) {
    const g = this.guard, B = this.body, kind = L === 2 && Math.random() < 0.45 ? 'ring' : Math.random() < 0.6 ? 'flipflop' : 'ball', from = a.set(g.pos.x + Math.sin(g.yaw) * 0.45, g.pos.y + 1.75, g.pos.z + Math.cos(g.yaw) * 0.45), v = { flipflop: 10.5, ball: 8.2, ring: 9 }[kind];
    b.copy(B.pos); b.y += 0.35; const t0 = from.distanceTo(b) / v, lead = [0.45, 0.7, 0.9][L], miss = [0.75, 0.5, 0.35][L]; b.x += this.gv.x * t0 * lead + rnd(-miss, miss); b.z += this.gv.z * t0 * lead + rnd(-miss, miss); b.y = Math.max(ground(b.x, b.z) + 0.25, b.y + this.gv.y * t0 * lead * 0.6);
    const t = Math.max(0.25, from.distanceTo(b) / v); this.shots.push({ kind, pos: from.clone(), vel: new THREE.Vector3((b.x - from.x) / t, (b.y - from.y) / t + 0.5 * G * t, (b.z - from.z) / t), mesh: this.mesh(kind), live: true, life: 4, spin: new THREE.Vector3(kind === 'ring' ? 2 : 11, kind === 'ring' ? 9 : 3, 4) });
  }
  private moveShots(dt: number) {
    for (let i = this.shots.length - 1; i >= 0; i--) { const s = this.shots[i], B = this.body; s.life -= dt; if (s.vel.lengthSq() > 0.01) { s.vel.y -= G * dt; s.pos.addScaledVector(s.vel, dt); s.mesh.rotation.x += s.spin.x * dt; s.mesh.rotation.y += s.spin.y * dt; s.mesh.rotation.z += s.spin.z * dt * 0.3; }
      const r = s.kind === 'flipflop' ? 0.04 : s.kind === 'ball' ? 0.19 : 0.07, g = Math.max(ground(s.pos.x, s.pos.z), -0.02) + r;
      if (s.live) { const dx = B.pos.x - s.pos.x, dy = B.pos.y + 0.36 - s.pos.y, dz = B.pos.z - s.pos.z; if (Math.hypot(dx, dy, dz) < (s.kind === 'ring' ? 0.55 : 0.46)) { s.live = false; this.hurt(s.vel.x, s.vel.z); s.vel.multiplyScalar(-0.25); s.vel.y = 2; } }
      if (s.pos.y < g) { if (s.live) { s.live = false; if (dist(B.pos, s.pos.x, s.pos.z) < 2.2) this.onEvent({ type: 'miss', at: s.pos }); } s.pos.y = g; s.vel.y = Math.abs(s.vel.y) * (s.kind === 'ball' ? 0.62 : 0.2); s.vel.x *= 0.6; s.vel.z *= 0.6; s.spin.multiplyScalar(0.5); if (s.vel.y < 0.6) { s.vel.set(0, 0, 0); if (s.kind !== 'ball') { s.mesh.rotation.x = 0; s.mesh.rotation.z = 0; } } }
      s.mesh.position.copy(s.pos); s.mesh.scale.setScalar(1.15 * sm(0, 0.5, s.life)); if (s.life <= 0) { this.group.remove(s.mesh); this.shots.splice(i, 1); } }
  }

  // ---------- droppings ----------
  private moveDrops(dt: number) {
    for (let i = this.drops.length - 1; i >= 0; i--) { const d = this.drops[i]; d.vel.y -= 14 * dt; d.pos.addScaledVector(d.vel, dt); d.mesh.position.copy(d.pos); d.mesh.scale.setScalar(1.5); let done = false;
      for (const p of this.everyone()) { const low = p.act === 'lie' ? 0.55 : p.act === 'sit' || p.act === 'slip' ? 1.15 : 1.9, r = p.act === 'lie' ? 0.85 : 0.52; if (!done && d.pos.y < p.pos.y + low && d.pos.y > p.pos.y - 0.2 && dist(d.pos, p.pos.x, p.pos.z) < (p === d.target ? r + 0.3 : r)) { done = true; this.splatOn(p); } }
      const g = Math.max(support(d.pos.x, d.pos.z, d.pos.y + 0.4), 0); if (!done && d.pos.y < g + 0.03) { done = true; if (waterDepth(d.pos.x, d.pos.z) < 0) { this.splats.push({ x: d.pos.x, y: g, z: d.pos.z, yaw: Math.random() * 6.28, s: rnd(0.55, 0.8), t: 0 }); if (this.splats.length > 14) this.splats.shift(); } this.onEvent({ type: 'burst', at: d.pos }); }
      if (done) { this.group.remove(d.mesh); this.drops.splice(i, 1); } }
  }
  private splatOn(p: Person) {
    // once bitten: for a few seconds after getting up he covers his head, so he cannot be pinned down for good
    if (p === this.guard && this.wary > 0 && this.guardState !== 'slip') { p.head(a); this.set('dazed'); this.stateT = 0.9; p.redo('duck', 0.08); this.onEvent({ type: 'duck', at: a }); return; }
    if (p === this.guard && this.guardState === 'slip') { p.head(a); this.onEvent({ type: 'burst', at: a }); return; }
    p.splat = 1; this.tally.splats++; p.head(a);
    if (p === this.guard) { p.splatHold = 2.9; if (this.guardState !== 'slip') { this.set('slip'); p.redo('slip', 0.08); } this.rage += 0.16; this.score += 50; this.onEvent({ type: 'splat', at: a, n: 50, text: 'guard' }); return; }
    const f = this.folk.find((q) => q.p === p)!; p.splatHold = 6; this.score += 25; this.onEvent({ type: 'splat', at: a, n: 25, text: f.who }); if (f.mood === 'panic' || f.mood === 'down') return;
    f.mood = 'panic'; f.t = 0; p.do('gasp', 0.25); for (let k = 0; k < 2; k++) this.loose('chips', b.copy(p.pos).setY(p.pos.y + 0.8), rnd(-2.2, 2.2), rnd(2, 3.2), rnd(-2.2, 2.2), 12);
  }

  // ---------- everyone else ----------
  private folkThink(f: Folk, dt: number) {
    const p = f.p, B = this.body, g = this.guard; f.t += dt; p.gaze = f.mood === 'cross' || dist(p.pos, B.pos.x, B.pos.z) < 5 ? B.pos : null;
    switch (f.mood) {
      case 'calm': p.stop(dt); break;
      case 'cross': p.stop(dt); if (f.t > 0.55) { p.do('fist', 0.25); p.face(B.pos.x, B.pos.z, dt); } if (f.t > 3.2) { f.mood = 'back'; f.t = 0; } break;
      case 'panic': // run straight through the lifeguard's day
        if (f.t < 0.45) break; p.do('panic', 0.2); if (f.t < 6) { const near = dist(p.pos, g.pos.x, g.pos.z), w = f.t * 1.5 + p.seed; p.goTo((near < 11 ? g.pos.x + Math.sin(g.yaw) * g.speed * 0.5 : f.home.x) + Math.cos(w) * (near < 11 ? 0.6 : 3.5), (near < 11 ? g.pos.z + Math.cos(g.yaw) * g.speed * 0.5 : f.home.z) + Math.sin(w) * (near < 11 ? 0.6 : 3.5), 3.6, dt); } else { f.mood = 'wipe'; f.t = 0; } break;
      case 'down': p.speed = 0; if (f.t > 4) { f.mood = 'back'; f.t = 0; p.splat = 0; } break;
      case 'wipe': p.stop(dt); p.do('wipe', 0.25); if (f.t > 1.6) { p.splat = 0; f.mood = 'back'; f.t = 0; } break;
      case 'back': { const d0 = dist(p.pos, f.home.x, f.home.z), d = p.goTo(f.home.x, f.home.z, d0 > 5 ? 2.2 : 1.5, dt, 0.35); if (d > 0.35 && f.t < 30) p.do('walk', 0.25); else { const k = Math.min(1, dt * 5, (1.8 * dt) / Math.max(d, 1e-3)); p.pos.x += (f.home.x - p.pos.x) * k; p.pos.z += (f.home.z - p.pos.z) * k; p.speed = 0; const e = Math.atan2(Math.sin(f.home.yaw - p.yaw), Math.cos(f.home.yaw - p.yaw)); p.yaw += e * Math.min(1, dt * 6); if (Math.abs(e) < 0.08) { p.do(f.home.act, 0.7); f.mood = 'calm'; } else p.do('stand', 0.2); } }
    }
  }
  get beakShown() { return this.beakT > 0; }
}
