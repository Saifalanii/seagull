// The rules: steal, fly it home, gather a gang, carry off the cooler. Knows nothing about the page it runs on.
import * as THREE from 'three';
import { HumanRig } from '../people/HumanRig.ts';
import { Person } from '../people/Person.ts';
import { CAST, type Cast } from '../people/rig.ts';
import { GullBody } from '../gull/GullBody.ts';
import { ground, NEST, COOLER } from '../world/layout.ts';
import { support, waterDepth, coolerDisc } from '../world/physics.ts';
import { cl, sm, type Act } from '../people/poses.ts';

export const ROUND = 180, FULL = 3, CARRY = 3, GANG = 5, HEAVE = 5;
const BONUS = [1, 1.25, 1.5];
/** follow: with you. swarm: on the lifeguard. scatter: gone off to calm down. haul: on the ropes. */
export interface Mate { state: 'follow' | 'swarm' | 'scatter' | 'haul'; t: number; back: number; /** the present that won it over; it wears it */ gift?: Kind }
const FOOD = ['chips', 'icecream', 'hotdog', 'donut', 'melon'] as const, VALUE: Record<string, number> = { sunglasses: 100, wallet: 150, phone: 200, camera: 250 };
type Kind = (typeof FOOD)[number] | 'sunglasses' | 'wallet' | 'phone' | 'camera';
const isFood = (k: string) => !(k in VALUE);
interface Spot { x: number; z: number; pick: Kind[]; owner?: Cast; held?: boolean; heat: number; wait: number; n: number }
interface Item { kind: Kind; spot: Spot | null; pos: THREE.Vector3; vel: THREE.Vector3; loose: boolean; life: number; mesh: THREE.Mesh; bob: number; grace: number }
interface Shot { kind: 'flipflop' | 'ball' | 'ring'; pos: THREE.Vector3; vel: THREE.Vector3; mesh: THREE.Mesh; live: boolean; life: number; spin: THREE.Vector3 }
interface Folk { who: Cast; p: Person; home: { x: number; z: number; yaw: number; act: Act }; sus: number; swat: number; mood: 'calm' | 'watch' | 'cross' | 'panic' | 'wipe' | 'down' | 'back'; t: number; run: { x: number; z: number } }
export type GuardState = 'patrol' | 'chase' | 'throw' | 'grab' | 'slip' | 'whistle' | 'fist' | 'dazed' | 'swarmed';
/** One lifeguard: where they are, what mood they are in and how long until the next throw. */
export interface Watch { p: Person; home: { x: number; z: number }; state: GuardState; t: number; released: boolean; cool: number; sees: number; wary: number; goal: { x: number; z: number }; goalT: number }
export type GameEvent = { type: 'eat' | 'steal' | 'full' | 'splat' | 'chain' | 'hit' | 'miss' | 'anger' | 'drop' | 'empty' | 'end' | 'needair' | 'windup' | 'burst' | 'duck' | 'bank' | 'join' | 'ready' | 'call' | 'nogang' | 'heave' | 'slipback' | 'win' | 'noticed' | 'hands' | 'return' | 'feast' | 'swat'; at?: THREE.Vector3; text?: string; n?: number };

const SPOTS: Omit<Spot, 'heat' | 'wait' | 'n'>[] = [
  { x: -4.05, z: -1.55, pick: ['icecream', 'donut'], owner: 'rosa', held: true }, { x: -3.75, z: -2.6, pick: ['wallet', 'sunglasses'], owner: 'rosa' }, { x: -6.3, z: -1.75, pick: ['donut', 'hotdog'] },
  { x: 4.2, z: -1.75, pick: ['phone', 'sunglasses'] }, { x: 0.4, z: -3.2, pick: ['chips', 'hotdog'] },
  { x: 11.0, z: -0.25, pick: ['melon', 'chips'] }, { x: 13.2, z: -0.6, pick: ['hotdog', 'icecream'] }, { x: 17.0, z: 2.2, pick: ['sunglasses', 'phone'], owner: 'finn' },
  { x: -14.6, z: 8.5, pick: ['chips', 'melon'], owner: 'bruno' }, { x: -14.9, z: 9.9, pick: ['camera', 'wallet'], owner: 'bruno' },
  { x: 0.95, z: 11.7, pick: ['hotdog', 'chips'], owner: 'maya', held: true }, { x: -0.6, z: 11.4, pick: ['phone', 'camera'], owner: 'maya' },
  { x: 21.4, z: 8.3, pick: ['donut', 'melon'] }, { x: 23.2, z: 8.4, pick: ['camera', 'wallet'] }, { x: -18.4, z: 7.0, pick: ['melon', 'donut'] },
  { x: -33.4, z: 0.7, pick: ['camera', 'sunglasses'], owner: 'otto' }, { x: -33.8, z: 2.2, pick: ['hotdog', 'chips'], owner: 'otto', held: true }, { x: -30.6, z: -3.0, pick: ['icecream', 'donut'] },
  { x: 35.5, z: 1.8, pick: ['wallet', 'phone'], owner: 'lena' }, { x: 36.2, z: 3.4, pick: ['icecream', 'melon'], owner: 'lena', held: true }, { x: 29.6, z: -1.6, pick: ['chips', 'hotdog'] },
];
const HOMES: Record<Exclude<Cast, 'guard' | 'nico'>, { x: number; z: number; yaw: number; act: Act }> = { rosa: { x: -4.5, z: -2.0, yaw: 3.5, act: 'sit' }, bruno: { x: -15.5, z: 8.8, yaw: 2.64, act: 'lie' }, maya: { x: 0.2, z: 12.2, yaw: 2.95, act: 'sit' }, finn: { x: 17.5, z: 1.7, yaw: 3.6, act: 'hips' }, otto: { x: -34.3, z: 1.4, yaw: 2.84, act: 'sit' }, lena: { x: 36.4, z: 2.6, yaw: 3.44, act: 'sit' } };
/** one keeps the west half of the beach, the other the east */
const POSTS: [Cast, { x: number; z: number }, number][] = [['guard', { x: -16.9, z: -5.2 }, 1.4], ['nico', { x: 24.6, z: -3.4 }, -1.4]], HALF = 5, G = 9.5, rnd = (a: number, b: number) => a + Math.random() * (b - a), dist = (a: { x: number; z: number }, x: number, z: number) => Math.hypot(a.x - x, a.z - z);
const a = new THREE.Vector3(), b = new THREE.Vector3();

export class Game {
  phase: 'title' | 'play' | 'over' = 'title'; time = ROUND; score = 0; belly = 0; anger = 1; bag: Kind[] = [];
  tally = { food: 0, loot: 0, splats: 0, hits: 0 }; won = false; overT = 0;
  readonly mates: Mate[] = []; readonly hoard: Kind[] = []; readonly cooler = { pos: new THREE.Vector3(COOLER.x, ground(COOLER.x, COOLER.z), COOLER.z), yaw: 0.35, tilt: 0, k: 0, lifting: false, mesh: null as unknown as THREE.Mesh }; private swarmFor = 0; /** the one your gang is on */ mobbed!: Person; private handsT = 0;
  get ready() { let n = 0; for (const m of this.mates) if (m.state === 'follow' || m.state === 'haul') n++; return n; }
  /** what to do next, for the pointer and the line of text at the top */
  get aimFor(): 'steal' | 'nest' | 'cooler' | 'wait' | 'heave' { return this.cooler.lifting ? 'heave' : this.ready >= GANG ? 'cooler' : this.bag.length && (this.lesson || this.bag.length >= CARRY || this.bag.length + this.mates.length >= GANG || dist(this.body.pos, NEST.x, NEST.z) < 12) ? 'nest' : this.mates.length >= GANG ? 'wait' : 'steal'; }
  readonly items: Item[] = []; readonly shots: Shot[] = []; readonly folk: Folk[] = []; readonly watch: Watch[] = [];
  /** the lifeguard on the nest's side, who eats the cooler if you lose */
  get guard() { return this.watch[0].p; } get guardState() { return this.watch[0].state; }
  /** seconds until the last of them loses sight of you */
  get sees() { return Math.max(...this.watch.map((w) => w.sees)); } set sees(v: number) { for (const w of this.watch) w.sees = v; }
  private set cool(v: number) { for (const w of this.watch) w.cool = v; }
  private closest(x: number, z: number) { return this.watch.reduce((a, b) => (dist(b.p.pos, x, z) < dist(a.p.pos, x, z) ? b : a)); }
  /** someone saw what you did: only lifeguards within earshot come */
  private alert(t: number) { for (const w of this.watch) if (this.anger === 3 || dist(w.p.pos, this.body.pos.x, this.body.pos.z) < 24) w.sees = Math.max(w.sees, t); }
  /** predicted landing of a dropping released now; lit when it would hit */
  readonly aim = { show: false, on: false, x: 0, y: 0, z: 0, hot: false };
  readonly splats: { x: number; y: number; z: number; yaw: number; s: number; t: number }[] = []; drops: { pos: THREE.Vector3; vel: THREE.Vector3; mesh: THREE.Mesh; target: Person | null }[] = [];
  onEvent: (e: GameEvent) => void = () => {};
  readonly group = new THREE.Group(); readonly beak = new THREE.Mesh();
  private rage = 0; private spots: Spot[]; private safe = 0; private fullT = 0; private quiet = 0; private beakT = 0; private clock = 0; private lastPos = new THREE.Vector3(); private gv = new THREE.Vector3(); private paddles: THREE.Mesh[] = [];
  readonly body: GullBody; private readonly geo: Record<string, THREE.BufferGeometry>; private readonly mat: THREE.Material; private readonly people: Record<Cast, HumanRig>;
  constructor(body: GullBody, people: Record<Cast, HumanRig>, geo: Record<string, THREE.BufferGeometry>, mat: THREE.Material) {
    this.body = body; this.people = people; this.geo = geo; this.mat = mat;
    for (const c of CAST) this.group.add(people[c].mesh);
    for (const [who, home, yaw] of POSTS) this.watch.push({ p: new Person(people[who], home.x, home.z, yaw, 1 + this.watch.length * 3), home, state: 'patrol', t: 0, released: false, cool: 2, sees: 0, wary: 0, goal: { ...home }, goalT: 0 });
    (Object.keys(HOMES) as (keyof typeof HOMES)[]).forEach((who, i) => { const h = HOMES[who], p = new Person(people[who], h.x, h.z, h.yaw, i * 2.3); p.do(h.act); this.folk.push({ who, p, home: h, mood: 'calm', sus: 0, swat: 0, t: 0, run: { x: 0, z: 0 } }); const m = this.mesh('flipflop'); m.visible = false; this.paddles.push(m); });
    this.cooler.mesh = this.mesh('bigcooler'); this.cooler.pos.set(2.7, ground(2.7, 3.5), 3.5); this.cooler.yaw = 2.6; this.placeCooler(); // stands behind the bandit on the title screen
    this.beak.material = mat; this.beak.visible = false; this.beak.layers.enable(1); this.group.add(this.beak);
    this.spots = SPOTS.map((s) => ({ ...s, heat: 0, wait: 0, n: 0 })); for (const s of this.spots) this.stock(s);
    this.lunch.geometry = geo.hotdog; this.lunch.material = mat; this.lunch.visible = false; this.group.add(this.lunch); this.lastPos.copy(body.pos);
  }
  private mesh(kind: string, layer = 2) { const m = new THREE.Mesh(this.geo[kind], this.mat); m.layers.enable(layer); this.group.add(m); return m; }
  private stock(s: Spot) { const kind = s.pick[s.n++ % s.pick.length], y = ground(s.x, s.z); this.items.push({ kind, spot: s, pos: new THREE.Vector3(s.x, y + 0.02, s.z), vel: new THREE.Vector3(), loose: false, life: 1e9, mesh: this.mesh(kind), bob: Math.random() * 6, grace: 0 }); }
  private loose(kind: Kind, from: THREE.Vector3, vx: number, vy: number, vz: number, life: number) { this.items.push({ kind, spot: null, pos: from.clone(), vel: new THREE.Vector3(vx, vy, vz), loose: true, life, mesh: this.mesh(kind), bob: 0, grace: 0.7 }); }

  /** first delivery ever: the clock waits and nobody bothers you */
  lesson = false;
  /** nearest belonging to steal, for the pointer */
  get mark(): THREE.Vector3 | null { let best = 1e9, p: THREE.Vector3 | null = null; for (const it of this.items) { if (isFood(it.kind)) continue; const d = dist(this.body.pos, it.pos.x, it.pos.z); if (d < best) { best = d; p = it.pos; } } return p; }
  /** each heist you pull off makes the next day shorter and the lifeguard quicker */
  day = 1; get pace() { return 1 + Math.min(5, this.day - 1) * 0.06; }
  start(day = 1) {
    this.day = day; this.feast = 0; this.phase = 'play'; this.time = ROUND - Math.min(5, day - 1) * 10; this.score = 0; this.belly = 0; this.anger = 1; this.rage = 0; this.bag.length = 0; this.cool = 3; this.sees = 0; this.quiet = 0; this.tally = { food: 0, loot: 0, splats: 0, hits: 0 }; this.safe = 0; this.beakT = 0; this.won = false; this.overT = 0; this.mates.length = 0; this.hoard.length = 0; const c = this.cooler; c.k = c.tilt = 0; c.lifting = false; c.pos.set(COOLER.x, ground(COOLER.x, COOLER.z), COOLER.z); c.yaw = 0.35; coolerDisc.r = COOLER.r; this.placeCooler(); this.beak.visible = false; this.lunch.visible = false;
    for (const i of this.items.splice(0)) this.group.remove(i.mesh); for (const s of this.shots.splice(0)) this.group.remove(s.mesh); for (const d of this.drops.splice(0)) this.group.remove(d.mesh); this.splats.length = 0;
    for (const s of this.spots) { s.heat = 0; s.wait = 0; s.n = Math.floor(Math.random() * 2); this.stock(s); }
    for (const w of this.watch) { w.p.lift = 0; w.p.pos.set(w.home.x, ground(w.home.x, w.home.z), w.home.z); w.p.splat = w.p.speed = 0; w.wary = w.goalT = 0; this.set(w, 'patrol'); w.p.do('stand'); }
    for (const f of this.folk) { f.p.pos.set(f.home.x, ground(f.home.x, f.home.z), f.home.z); f.p.yaw = f.home.yaw; f.p.splat = 0; f.mood = 'calm'; f.sus = 0; f.p.speed = 0; f.p.do(f.home.act); }
  }
  private readonly lunch = new THREE.Mesh();
  private placeCooler() { const c = this.cooler; c.mesh.position.copy(c.pos); c.mesh.rotation.set(c.tilt, c.yaw, c.tilt * 0.6); c.mesh.updateMatrixWorld(); }
  private set(w: Watch, s: GuardState) { w.state = s; w.t = 0; w.released = false; }
  /** 0 to 1: how close he is to the next mood */
  get hot() { return cl(this.rage); }

  /** The call button: everyone who is with you mobs the nearest lifeguard, then needs time to regroup. */
  call() {
    if (this.phase !== 'play' || this.cooler.lifting) return; const n = this.ready; if (!n) { this.onEvent({ type: 'nogang', n: this.mates.length }); return; } const w = this.closest(this.body.pos.x, this.body.pos.z); if (w.state === 'slip' || w.state === 'swarmed') return; this.mobbed = w.p;
    let i = 0; for (const m of this.mates) if (m.state === 'follow') { m.state = 'swarm'; m.t = 0; m.back = 9 + i++ * 2; } this.swarmFor = 3 + n * 0.8; this.set(w, 'swarmed'); w.p.redo('panic', 0.15); this.onEvent({ type: 'call', n, at: this.body.pos });
  }
  /** Loot only counts once it is in the nest, and the nest is only reachable by air. */
  private bank() {
    const B = this.body, n = this.bag.length; if (!n || B.pos.y < NEST.y - 0.25 || dist(B.pos, NEST.x, NEST.z) > 1.7) return; let v = 0; const gifts = this.bag.slice(); for (const k of gifts) v += VALUE[k]; v = Math.round(v * BONUS[n - 1]); this.bag.length = 0; this.score += v; this.tally.loot += n; this.beakT = 0; if (this.lesson) { this.lesson = false; this.cool = 4; } a.set(NEST.x, NEST.y + 0.4, NEST.z); this.onEvent({ type: 'bank', at: a, n: v, text: String(n) });
    for (let i = 0; i < n && this.mates.length < GANG; i++) { this.mates.push({ state: 'follow', t: 0, back: 0, gift: gifts.shift() }); this.onEvent({ type: 'join', at: a, n: this.mates.length }); } this.hoard.push(...gifts); if (this.mates.length === GANG && this.ready === GANG) this.onEvent({ type: 'ready' });
  }
  private gang(dt: number) {
    for (const m of this.mates) { m.t += dt; if (m.state === 'swarm' && !this.watch.some((w) => w.state === 'swarmed')) { m.state = 'scatter'; m.t = 0; } if (m.state === 'scatter' && m.t > m.back) { m.state = 'follow'; m.t = 0; this.onEvent({ type: 'return' }); if (this.ready === GANG) this.onEvent({ type: 'ready' }); } }
    const c = this.cooler, near = dist(this.body.pos, c.pos.x, c.pos.z) < (c.lifting ? 4.2 : 2.3);
    if (!c.lifting && near && this.ready >= GANG && this.body.tumble < 0.1) { c.lifting = true; for (const m of this.mates) { m.state = 'haul'; m.t = 0; } this.sees = 9; this.onEvent({ type: 'heave', at: c.pos }); }
    if (c.lifting) { c.k += near && this.body.tumble < 0.3 ? dt / HEAVE : -dt * 0.06; this.sees = Math.max(this.sees, 2); if (c.k >= 1) { this.win(); return; } if (c.k <= 0 && !near) { c.lifting = false; for (const m of this.mates) m.state = 'follow'; } c.k = Math.max(0, c.k); }
    const s = Math.sin(this.clock * 17) * (c.lifting ? 1 : 0); c.tilt += ((c.lifting ? s * 0.05 * (0.4 + c.k) : 0) - c.tilt) * Math.min(1, dt * 14); c.pos.y = ground(COOLER.x, COOLER.z) + (c.lifting ? Math.max(0, c.k - 0.25) * 0.55 + Math.abs(s) * 0.04 : 0); this.placeCooler();
  }
  private win() { this.won = true; this.phase = 'over'; this.overT = 0; this.aim.on = this.aim.show = false; this.bag.length = 0; const v = 1000 + Math.ceil(this.time) * 10; this.score += v; coolerDisc.r = 0; this.feast = 0; this.body.launch(); this.body.pilot = NEST.y + 4.4; this.onEvent({ type: 'win', at: this.cooler.pos, n: v }); this.onEvent({ type: 'end' }); }
  /** seconds since the cooler got home and lunch began to rain on the chicks */ feast = 0;
  /** After the whistle: either the gang carries lunch home to the chicks, or he sits down and eats it. */
  private aftermath(dt: number) {
    this.overT += dt; const c = this.cooler, B = this.body;
    if (this.won) { if (this.feast > 0 || dist(B.pos, NEST.x, NEST.z) < 0.9) { if (!this.feast) this.onEvent({ type: 'feast', at: B.pos }); this.feast += dt; } const home = this.feast > 0; const k = Math.min(1, dt * (0.8 + this.overT * 2.5)), ty = Math.max(B.pos.y - 2.5, ground(c.pos.x, c.pos.z) + 0.3); c.pos.x += (B.pos.x - c.pos.x) * k; c.pos.z += (B.pos.z - c.pos.z) * k; c.pos.y += (ty - c.pos.y) * Math.min(1, dt * 2.2); if (home) { c.tilt += (0.95 + Math.sin(this.clock * 9) * 0.07 - c.tilt) * Math.min(1, dt * 3); } else { c.tilt = Math.sin(this.clock * 2.2) * 0.08; c.yaw += dt * 0.25; } this.placeCooler(); for (const w of this.watch) if (w.state !== 'slip') { const g = w.p; g.lift = 0; if (this.overT < 3 && dist(g.pos, c.pos.x, c.pos.z) > 2) { g.goTo(c.pos.x, c.pos.z, 3.6, dt); g.do('run'); } else { g.stop(dt); g.face(c.pos.x, c.pos.z, dt); g.do('fist', 0.3); } g.gaze = c.pos; } return; }
    const g = this.guard, pal = this.watch[1]; if (g.lift === 0 && this.overT > 0.5 && pal) { const y = c.yaw - 0.5; this.set(pal, 'patrol'); pal.p.pos.set(c.pos.x + Math.sin(y) * 1.7, c.pos.y, c.pos.z + Math.cos(y) * 1.7); pal.p.yaw = c.yaw + 0.3; pal.p.speed = pal.p.splat = 0; pal.p.gaze = null; pal.p.redo('hips', 0.01); }
    if (g.lift === 0 && this.overT > 0.5) { g.lift = COOLER.h; g.pos.set(c.pos.x + Math.sin(c.yaw) * 0.05, c.pos.y + COOLER.h, c.pos.z + Math.cos(c.yaw) * 0.05); g.yaw = c.yaw; g.speed = 0; g.splat = 0; g.redo('perch', 0.01); this.set(this.watch[0], 'patrol'); this.lunch.visible = true; } if (g.lift > 0) { g.gaze = null; g.hand(this.lunch.position, 'R'); this.lunch.rotation.set(0.3, g.yaw + 1.2, 0); this.lunch.scale.setScalar(1.3); }
  }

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
  *everyone() { for (const w of this.watch) yield w.p; for (const f of this.folk) yield f.p; }

  update(dt: number) {
    this.clock += dt; const B = this.body, play = this.phase === 'play'; this.gv.copy(B.pos).sub(this.lastPos).divideScalar(Math.max(dt, 1e-4)); this.lastPos.copy(B.pos); if (this.gv.lengthSq() > 200) this.gv.set(0, 0, 0);
    if (play) { if (this.lesson) { this.cool = 99; this.sees = 0; this.rage = 0; } else this.time -= dt; if (this.time <= 0) { this.time = 0; this.phase = 'over'; this.aim.on = this.aim.show = false; this.onEvent({ type: 'end' }); } }
    this.safe -= dt; this.fullT -= dt; this.quiet -= dt; this.beakT -= dt; B.load = play ? Math.min(1, (this.belly + this.bag.length) * 0.2) : 0; this.handsT -= dt; B.lure = null; if (play && B.landing) { let best = 2.6; for (const it of this.items) { if (it.grace > 0 || (isFood(it.kind) ? this.belly >= FULL : this.bag.length >= CARRY)) continue; const d = dist(B.pos, it.pos.x, it.pos.z); if (d < best) { best = d; B.lure = it.pos; } } }
    if (this.phase === 'play') { this.takeAim(); this.grab(); this.bank(); this.gang(dt); } else if (this.phase === 'over') this.aftermath(dt); this.stocks(dt); this.moveItems(dt); this.temper(dt); for (const w of this.watch) this.guardThink(w, dt); this.apart(dt); for (const f of this.folk) this.folkThink(f, dt); for (const p of this.everyone()) p.update(dt); this.holdings(); this.moveShots(dt); this.moveDrops(dt);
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
      if (!isFood(it.kind) && this.bag.length >= CARRY) { if (this.handsT <= 0) { this.handsT = 3; this.onEvent({ type: 'hands', at: it.pos }); } continue; }
      this.items.splice(i, 1); this.group.remove(it.mesh); const s = it.spot, fresh = !!s; if (s) { s.heat += 1; s.wait = isFood(it.kind) ? 15 : 18; }
      this.beak.geometry = this.geo[it.kind]; this.beakT = isFood(it.kind) ? 0.45 : 2.4;
      if (isFood(it.kind)) { this.belly++; this.tally.food++; this.score += 10; this.onEvent({ type: 'eat', at: it.pos, n: 10 }); } else { this.bag.push(it.kind); this.onEvent({ type: 'steal', at: it.pos, n: this.bag.length, text: it.kind }); }
      if (fresh && !this.lesson) { this.anger3(isFood(it.kind) ? 0.08 : 0.13); this.alert(7); this.quiet = 0; for (const f of this.folk) if ((f.mood === 'calm' || f.mood === 'back' || f.mood === 'watch') && (f.who === s!.owner || dist(f.p.pos, it.pos.x, it.pos.z) < 2.6)) { f.mood = 'cross'; f.t = 0; f.p.do('gasp', 0.28); } }
    }
  }
  private anger3(k: number) { this.rage += k; }
  /** Hit by something, or swiped: no game over, but you drop everything you carry. */
  private hurt(dx: number, dz: number) {
    const B = this.body; if (this.safe > 0 || this.phase !== 'play') return; this.safe = 2.4; this.tally.hits++; B.hit(dx, dz); a.copy(B.pos).setY(B.pos.y + 0.4); let n = 0;
    if (this.cooler.lifting) this.cooler.k = Math.max(0, this.cooler.k - 0.15);
    while (this.bag.length) { const kind = this.bag.pop()!; n++; const q = Math.random() * 6.28; this.loose(kind, a, Math.cos(q) * 1.8, 2.6, Math.sin(q) * 1.8, 11); }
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
  private holdings() { for (const it of this.items) { const f = this.owner(it.spot); if (!f) continue; if (f.mood === 'panic' || f.mood === 'down') { it.spot!.wait = 14; it.spot = null; it.loose = true; it.life = 12; it.vel.set(rnd(-1.5, 1.5), 2.5, rnd(-1.5, 1.5)); continue; } f.p.hand(it.pos, f.mood === 'watch' ? 'L' : 'R'); it.mesh.position.copy(it.pos); it.mesh.scale.setScalar(1.05); it.mesh.rotation.set(0.2, f.p.yaw, 0); } }

  // ---------- the lifeguards ----------
  /** Their mood is shared: whoever is nearest blows the whistle, and both hear it. */
  private temper(dt: number) {
    if (this.phase !== 'play') return; this.rage += dt * 0.005 * this.day; const want = this.time < 30 || this.cooler.lifting ? 3 : this.rage >= 0.62 ? 2 : 1; if (want <= this.anger) return;
    const w = this.closest(this.body.pos.x, this.body.pos.z); if (['slip', 'throw', 'dazed', 'swarmed'].includes(w.state)) return;
    this.anger = want; this.set(w, 'whistle'); w.p.redo('whistle'); if (want === 3) this.sees = 9; else this.alert(9); this.onEvent({ type: 'anger', n: want, at: w.p.pos });
  }
  /** Two people never stand in the same spot. */
  private apart(dt: number) { const [m, n] = this.watch; if (!n) return; const p = m.p.pos, q = n.p.pos, d = dist(p, q.x, q.z); if (d > 1.1 || d < 1e-3) return; const k = Math.min(1.1 - d, dt * 1.5) / 2 / d, x = (p.x - q.x) * k, z = (p.z - q.z) * k; if (!m.p.lift) { p.x += x; p.z += z; } q.x -= x; q.z -= z; }
  private guardThink(w: Watch, dt: number) {
    const g = w.p, B = this.body, d = dist(g.pos, B.pos.x, B.pos.z), h = B.pos.y - g.pos.y; w.t += dt; w.cool -= dt; w.wary -= dt; w.sees = Math.max(0, w.sees - dt);
    if (this.phase === 'over' && (this.won || this.guard.lift > 0) && w.state !== 'slip') return; if (this.phase !== 'play') { if (w.state !== 'slip') { g.stop(dt); g.do(this.phase === 'over' ? 'fist' : 'hips', 0.4); g.gaze = B.pos; if (this.phase === 'over') g.face(B.pos.x, B.pos.z, dt); } else if (w.t > 4) this.set(w, 'patrol'); return; }
    const L = this.anger - 1, speed = [1.75, 3.05, 4.1][L] * this.pace, gap = [3.4, 2.4, 1.6][L] / this.pace; if (L === 2) w.sees = 9; if (d < [6, 8, 200][L]) w.sees = Math.max(w.sees, 2.5);
    g.gaze = w.sees > 0 || d < 9 ? B.pos : null;
    switch (w.state) {
      case 'whistle': g.stop(dt); g.face(B.pos.x, B.pos.z, dt); if (w.t > 1.05) this.set(w, 'chase'); break;
      case 'slip': g.speed = 0; if (w.t > 4) { this.set(w, 'chase'); w.sees = 8; w.cool = 1; w.wary = 4.5; } break;
      case 'swarmed': { g.do('panic', 0.15); const q = w.t * 2.3; g.goTo(g.pos.x + Math.sin(q) * 2, g.pos.z + Math.cos(q) * 2, 1.1, dt); if (w.t > this.swarmFor) { this.set(w, 'chase'); w.cool = 1.2; } break; }
      case 'dazed': g.speed = 0; if (w.t > 1.5) this.set(w, 'chase'); break;
      case 'fist': g.stop(dt); g.face(B.pos.x, B.pos.z, dt); if (w.t > 1.5) this.set(w, 'chase'); break;
      case 'grab': g.stop(dt); if (!w.released && w.t > 0.24) { w.released = true; if (d < 1.25 && h < 1.3) this.hurt(B.pos.x - g.pos.x, B.pos.z - g.pos.z); } if (w.t > 0.85) { this.set(w, 'chase'); w.cool = Math.max(w.cool, 0.7); } break;
      case 'throw': g.stop(dt); if (w.t < 0.55) g.face(B.pos.x, B.pos.z, dt, 8); if (!w.released && w.t > 0.62) { w.released = true; this.throwAt(w, L); } if (w.t > 1.25) { this.set(w, 'chase'); w.cool = gap * rnd(0.85, 1.25); } break;
      case 'patrol': case 'chase': {
        if (this.lesson) { if (dist(g.pos, w.home.x, w.home.z) > 0.6) { g.goTo(w.home.x, w.home.z, speed, dt); g.do('walk'); } else { g.stop(dt); g.do('search', 0.3); } break; }
        if (w.sees <= 0) { // wander, but keep drifting back to whatever you rob most
          w.goalT -= dt; if (w.goalT <= 0 || dist(g.pos, w.goal.x, w.goal.z) < 1.2) { if (w.goalT <= 0) { let best = -1; for (const s of this.spots) { const k = s.heat * 1.4 + Math.random() - dist(g.pos, s.x, s.z) * 0.02 - ((s.x > HALF) === (w === this.watch[1]) || this.watch.length < 2 ? 0 : 3); if (k > best) { best = k; w.goal = { x: s.x + rnd(-0.8, 0.8), z: s.z + 1.1 }; } } w.goalT = rnd(6, 10); } g.stop(dt); g.do('search', 0.3); } else { g.goTo(w.goal.x, w.goal.z, speed * 0.85, dt); g.do(speed > 2.4 ? 'run' : 'walk'); }
          break;
        }
        const grounded = h < 0.9; if (grounded && d < 1.35 && w.cool < 1.2) { this.set(w, 'grab'); g.redo('grab'); break; }
        if (w.cool <= 0 && d < 13 && d > 1.8) { if (h > 7.2) { this.set(w, 'fist'); g.redo('fist', 0.2); w.cool = 2; } else { this.set(w, 'throw'); g.redo('throw', 0.12); this.onEvent({ type: 'windup', at: g.pos }); for (const o of this.watch) if (o !== w) o.cool = Math.max(o.cool, 0.9); /* never two at once */ } break; }
        const stand = grounded ? 0.7 : 4.2; if (!grounded && d < 2.6 && w.cool < 0.8) { const q = d > 0.3 ? Math.atan2(g.pos.x - B.pos.x, g.pos.z - B.pos.z) : g.yaw; g.goTo(g.pos.x + Math.sin(q) * 3, g.pos.z + Math.cos(q) * 3, speed, dt); g.do(g.speed > 2.3 ? 'run' : 'walk'); /* right overhead: step out for a clear throw */ } else if (d > stand) { g.goTo(B.pos.x, B.pos.z, speed, dt, 0.4); g.do(g.speed > 2.3 ? 'run' : 'walk'); } else { g.stop(dt); g.face(B.pos.x, B.pos.z, dt); g.do('fist', 0.25); }
      }
    }
    // someone in his way sends both of them sprawling
    if (g.speed > 0.8 && w.state !== 'slip') for (const f of this.folk) if (f.mood === 'panic' && f.t > 0.5 && dist(f.p.pos, g.pos.x, g.pos.z) < 0.75) { this.set(w, 'dazed'); g.redo('gasp', 0.08); g.speed = 0; f.mood = 'down'; f.t = 0; f.p.speed = 0; f.p.redo('slip', 0.08); this.score += 40; this.onEvent({ type: 'chain', at: f.p.pos, n: 40 }); }
  }
  private throwAt(w: Watch, L: number) {
    const g = w.p, B = this.body, kind = L === 2 && Math.random() < 0.45 ? 'ring' : Math.random() < 0.6 ? 'flipflop' : 'ball', from = a.set(g.pos.x + Math.sin(g.yaw) * 0.45, g.pos.y + 1.75, g.pos.z + Math.cos(g.yaw) * 0.45), v = { flipflop: 10.5, ball: 8.2, ring: 9 }[kind];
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
    const w = this.watch.find((q) => q.p === p); if (w && w.wary > 0 && w.state !== 'slip') { p.head(a); this.set(w, 'dazed'); w.t = 0.9; p.redo('duck', 0.08); this.onEvent({ type: 'duck', at: a }); return; }
    if (w && w.state === 'slip') { p.head(a); this.onEvent({ type: 'burst', at: a }); return; }
    p.splat = 1; this.tally.splats++; p.head(a);
    if (w) { p.splatHold = 2.9; this.set(w, 'slip'); p.redo('slip', 0.08); this.rage += 0.16; this.score += 50; this.onEvent({ type: 'splat', at: a, n: 50, text: 'guard' }); return; }
    const f = this.folk.find((q) => q.p === p)!; p.splatHold = 6; this.score += 25; this.onEvent({ type: 'splat', at: a, n: 25, text: f.who }); if (f.mood === 'panic' || f.mood === 'down') return;
    f.mood = 'panic'; f.t = 0; p.do('gasp', 0.25); for (let k = 0; k < 2; k++) this.loose('chips', b.copy(p.pos).setY(p.pos.y + 0.8), rnd(-2.2, 2.2), rnd(2, 3.2), rnd(-2.2, 2.2), 12);
  }

  // ---------- everyone else ----------
  private folkThink(f: Folk, dt: number) {
    const p = f.p, B = this.body, g = this.closest(p.pos.x, p.pos.z).p, i = this.folk.indexOf(f), paddle = this.paddles[i]; f.t += dt; if ((paddle.visible = f.mood === 'watch' && this.phase === 'play')) { p.hand(paddle.position, 'R'); paddle.rotation.set(-1.2, p.yaw, 0.3); paddle.scale.setScalar(1.25); } p.gaze = f.mood === 'cross' || dist(p.pos, B.pos.x, B.pos.z) < 5 ? B.pos : null;
    switch (f.mood) {
      case 'calm': { p.stop(dt); // come close and they shoo you off: quickly from the front, slowly from behind or when dozing
        const d = dist(p.pos, B.pos.x, B.pos.z), h = B.pos.y - p.pos.y, e = Math.atan2(B.pos.x - p.pos.x, B.pos.z - p.pos.z) - p.yaw, front = Math.abs(Math.atan2(Math.sin(e), Math.cos(e))) < 1.3, on = this.phase === 'play' && !this.lesson && B.tumble <= 0;
        const k = !on ? 0 : f.home.act === 'lie' ? (d < 1.4 && h < 0.9 ? 0.4 : 0) : d < 2.1 && h < 1.6 ? (front ? 2.4 : 0.25) : front && d < 3.6 && h < 0.9 ? 0.9 : 0; f.sus = Math.max(0, f.sus + (k ? dt * k : -dt * 0.7)); if (f.sus > 0.8) { f.mood = 'watch'; f.t = f.sus = 0; f.swat = 0; p.do('gasp', 0.2); p.head(a); this.onEvent({ type: 'noticed', at: a, text: f.who }); } break; }
      case 'watch': { const d = dist(p.pos, B.pos.x, B.pos.z), h = B.pos.y - p.pos.y, from = dist(p.pos, f.home.x, f.home.z);
        if (f.swat > 0) { p.stop(dt); if (f.swat > 0.75) p.face(B.pos.x, B.pos.z, dt, 9); f.swat -= dt; if (f.swat <= 0.72 && f.swat + dt > 0.72 && d < 1.65 && h < 1.75) this.hurt(B.pos.x - p.pos.x, B.pos.z - p.pos.z); }
        else if (f.t > 0.4 && d < 1.7 && h < 1.7 && this.phase === 'play') { p.stop(dt); f.swat = 1.1; p.redo('swat', 0.08); this.onEvent({ type: 'swat', at: p.pos }); }
        else if (f.t > 0.4 && d < 3.4 && h < 1.7 && from < 2.2 && this.phase === 'play') { p.goTo(B.pos.x, B.pos.z, 2, dt, 0.8); p.do('walk'); } else { p.stop(dt); p.face(B.pos.x, B.pos.z, dt); if (f.t > 0.4) p.do('hips', 0.25); }
        f.sus = d > 4 || h > 2 || this.phase !== 'play' ? f.sus + dt : 0; if (f.sus > 1.2 && f.swat <= 0) { f.mood = 'back'; f.t = f.sus = 0; } break; }
      case 'cross': { p.stop(dt); const d = dist(p.pos, B.pos.x, B.pos.z); if (f.t > 0.55) { if (d < 2.6 && B.pos.y - p.pos.y < 1.7) { f.mood = 'watch'; f.t = 0.3; f.sus = f.swat = 0; break; } p.do('fist', 0.25); p.face(B.pos.x, B.pos.z, dt); } if (f.t > 3.2) { f.mood = 'back'; f.t = 0; } break; }
      case 'panic': // run straight through the lifeguard's day
        if (f.t < 0.45) break; p.do('panic', 0.2); if (f.t < 6) { const near = dist(p.pos, g.pos.x, g.pos.z), w = f.t * 1.5 + p.seed; p.goTo((near < 11 ? g.pos.x + Math.sin(g.yaw) * g.speed * 0.5 : f.home.x) + Math.cos(w) * (near < 11 ? 0.6 : 3.5), (near < 11 ? g.pos.z + Math.cos(g.yaw) * g.speed * 0.5 : f.home.z) + Math.sin(w) * (near < 11 ? 0.6 : 3.5), 3.6, dt); } else { f.mood = 'wipe'; f.t = 0; } break;
      case 'down': p.speed = 0; if (f.t > 4) { f.mood = 'back'; f.t = 0; p.splat = 0; } break;
      case 'wipe': p.stop(dt); p.do('wipe', 0.25); if (f.t > 1.6) { p.splat = 0; f.mood = 'back'; f.t = 0; } break;
      case 'back': { const d0 = dist(p.pos, f.home.x, f.home.z), d = p.goTo(f.home.x, f.home.z, d0 > 5 ? 2.2 : 1.5, dt, 0.35); if (d > 0.35 && f.t < 30) p.do('walk', 0.25); else { const k = Math.min(1, dt * 5, (1.8 * dt) / Math.max(d, 1e-3)); p.pos.x += (f.home.x - p.pos.x) * k; p.pos.z += (f.home.z - p.pos.z) * k; p.speed = 0; const e = Math.atan2(Math.sin(f.home.yaw - p.yaw), Math.cos(f.home.yaw - p.yaw)); p.yaw += e * Math.min(1, dt * 6); if (Math.abs(e) < 0.08) { p.do(f.home.act, 0.7); f.mood = 'calm'; } else p.do('stand', 0.2); } }
    }
  }
  get beakShown() { return this.beakT > 0; }
}
