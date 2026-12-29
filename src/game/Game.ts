import * as THREE from 'three';
import type { GullBody } from '../gull/GullBody.ts';
import { Person } from '../people/Person.ts';
import { HumanRig } from '../people/HumanRig.ts';
import { CAST, type Cast } from '../people/rig.ts';
import { cl, sm, type Act } from '../people/poses.ts';
import { ground, shoreZ, NEST, COOLER, CAGE, PROPS } from '../world/layout.ts';
import { support, waterDepth, setFires, shade } from '../world/physics.ts';
import type { Look } from '../world/looks.ts';

/*  You rob one person at a time. Everything they own can be taken in any order and in many ways, because people follow
    a few plain rules and nothing here is a scripted solution:
      they look at noise · they chase whoever took their food · they wipe their face when hit · they run from a flock
      they doze off when it stays quiet · they shout for a lifeguard, who may run right into them · they learn.          */

/** belly slots, feathers, seconds to drag something along the sand */
export const FULL = 3, LIVES = 3, TUG = 1.7;
export const PIECES = ['beachbag', 'necklace', 'sunhat'] as const; export type Piece = (typeof PIECES)[number];
interface Target { who: Cast; name: string; pieces: Piece[]; /** where they settle after each theft */ seats: number[]; /** the light, one per theft and one for afterwards */ looks: Look[] }
/** who to rob, in order. Rosa is the first; the rest of the beach is waiting for its turn. */
export const TARGETS: Target[] = [{ who: 'rosa', name: 'Rosa', pieces: ['beachbag', 'necklace', 'sunhat'], seats: [0, 3, 2], looks: ['morning', 'feast', 'lost', 'night'] }];
/** what you did to get something. Nobody falls for the same thing twice in a row. */
export type Way = 'splat' | 'sleep' | 'gang' | 'crash' | 'snack' | 'noise' | 'sneak';
export interface Mate { state: 'follow' | 'swarm' | 'scatter' | 'rescue'; t: number; back: number }
const FOOD = ['chips', 'icecream', 'hotdog', 'donut', 'melon'] as const; type Food = (typeof FOOD)[number]; type Kind = Food | Piece;
export const isPiece = (k: string): k is Piece => (PIECES as readonly string[]).includes(k); const isFood = (k: string) => !isPiece(k);
interface Spot { x: number; z: number; pick: Food[]; owner?: Cast; wait: number; n: number }
/** on: which bone of its owner it hangs on. hand: held, or standing on the sand (null) */
interface Item { kind: Kind; spot: Spot | null; pos: THREE.Vector3; vel: THREE.Vector3; loose: boolean; life: number; mesh: THREE.Mesh; bob: number; grace: number; pull: number; owner?: Folk; on?: 'head' | 'chest' | 'hand'; /** how it came loose */ way?: Way }
interface Shot { kind: 'flipflop' | 'ball' | 'ring'; pos: THREE.Vector3; vel: THREE.Vector3; mesh: THREE.Mesh; live: boolean; life: number; spin: THREE.Vector3 }
type Mood = 'calm' | 'watch' | 'cross' | 'wipe' | 'down' | 'back' | 'wash' | 'flee' | 'swim' | 'yawn' | 'sleep' | 'cower' | 'curious' | 'chase' | 'puff' | 'shield' | 'leave' | 'gone';
interface Folk { who: Cast; p: Person; home: { x: number; z: number; yaw: number; act: Act }; mood: Mood; sus: number; swat: number; t: number; run: { x: number; z: number }; /** seconds until the next swim */ next: number; wet: number; /** how annoyed: 2 brings a lifeguard */ mad: number; madT: number; red: number; /** seconds of peace */ quiet: number; /** which way they are looking, from straight ahead */ look: number; /** how long this chase lasts */ stay: number; way: Way }
export type GuardState = 'patrol' | 'chase' | 'throw' | 'grab' | 'slip' | 'whistle' | 'fist' | 'dazed' | 'swarmed';
export interface Watch { p: Person; home: { x: number; z: number }; state: GuardState; t: number; released: boolean; cool: number; sees: number; wary: number; goal: { x: number; z: number }; goalT: number; /** seconds of running because somebody called */ rush: number }
export type GameEvent = { type: 'eat' | 'steal' | 'full' | 'splat' | 'chain' | 'hit' | 'miss' | 'anger' | 'empty' | 'needair' | 'windup' | 'burst' | 'duck' | 'bank' | 'call' | 'nogang' | 'noticed' | 'return' | 'swat' | 'away' | 'tug' | 'zzz' | 'yawn' | 'puff' | 'splash' | 'locked' | 'freed' | 'shout' | 'dropped' | 'again' | 'curious' | 'done' | 'hidden'; at?: THREE.Vector3; text?: string; n?: number };

const SPOTS: Omit<Spot, 'wait' | 'n'>[] = ([[-7.4, -1.4, 'donut', 'hotdog'], [0.4, -3.2, 'chips', 'hotdog'], [11, -0.25, 'melon', 'chips'], [13.2, -0.6, 'hotdog', 'icecream'], [5.4, 7.4, 'donut', 'chips'], [24.6, 8, 'donut', 'melon'], [-18.4, 7, 'melon', 'donut'], [-10.6, 4.2, 'chips', 'icecream'], [-32, 2.8, 'hotdog', 'chips'], [-30.6, -3, 'icecream', 'donut'], [34.6, 4, 'icecream', 'melon'], [29.6, -1.6, 'chips', 'hotdog']] as [number, number, Food, Food][]).map(([x, z, a, b]) => ({ x, z, pick: [a, b] }));
/** places to sit, each with a patch of sand for a belonging beside it */
const SEATS = [{ x: -4.5, z: -2.0, yaw: 3.5, px: -3.6, pz: -2.7 }, { x: -15.5, z: 8.8, yaw: 2.64, px: -14.6, pz: 9.9 }, { x: 0.2, z: 12.2, yaw: 2.95, px: -0.9, pz: 11.6 }, { x: 17.5, z: 1.7, yaw: 3.6, px: 16.6, pz: 2.5 }, { x: -34.3, z: 1.4, yaw: 2.84, px: -33.2, pz: 0.7 }, { x: 36.4, z: 2.6, yaw: 3.44, px: 35.3, pz: 2.0 }, { x: 22, z: 9.4, yaw: 3.64, px: 21, pz: 8.6 }], SEATED = { rosa: 'sit', bruno: 'lie', maya: 'sit', finn: 'hips', otto: 'sit', lena: 'sit' } as const;
type Bather = keyof typeof SEATED; const BATHERS = Object.keys(SEATED) as Bather[];
const SHADES = PROPS.filter((p) => p.kind === 'umbrella').map((p) => p.at);
const mix = <T>(l: readonly T[]) => { const o = l.slice(); for (let i = o.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [o[i], o[j]] = [o[j], o[i]]; } return o; };
/** one keeps the west half of the beach, the other the east */
const POSTS: [Cast, { x: number; z: number }, number][] = [['guard', { x: -16.9, z: -5.2 }, 1.4], ['nico', { x: 24.6, z: -3.4 }, -1.4]], HALF = 5, G = 9.5, rnd = (a: number, b: number) => a + Math.random() * (b - a), dist = (a: { x: number; z: number }, x: number, z: number) => Math.hypot(a.x - x, a.z - z);
const a = new THREE.Vector3(), b = new THREE.Vector3();

/** angle folded into -PI..PI */ const wrap = (x: number) => Math.atan2(Math.sin(x), Math.cos(x));
/** moods in which someone cannot defend themselves */
const HELPLESS: Mood[] = ['wipe', 'sleep', 'cower', 'down', 'puff'], WAY: Partial<Record<Mood, Way>> = { wipe: 'splat', sleep: 'sleep', cower: 'gang', flee: 'gang', down: 'crash', puff: 'snack', chase: 'snack', curious: 'noise' };
/** where each thing hangs on its owner: bone, place on it, turn */
const WORN: Record<Piece, { on: 'head' | 'chest' | null; at: [number, number, number] }> = { sunhat: { on: 'head', at: [0, 0.342, -0.013] }, necklace: { on: 'chest', at: [0, 0, 0] }, beachbag: { on: null, at: [0, 0, 0] } };

export class Game {
  phase: 'title' | 'play' | 'nest' = 'title'; time = 0; lives = LIVES; belly = 0; anger = 1; /** in your beak */ bag: Piece[] = [];
  tally = { food: 0, splats: 0, hits: 0 };
  /** everything you have ever brought home, and what you are wearing: kept for good */ own: Piece[] = []; wear: Piece[] = []; /** the trick that worked last */ learned: Way | '' = '';
  /** what you are pulling at, 0 to 1 */ readonly tug = { it: null as Item | null, k: 0, beat: 0 };
  /** locked up: seconds since the last feather went (-1 when free), and since your gang came */ readonly jail = { t: -1, in: false, out: 0 }; private cage = { box: null as unknown as THREE.Mesh, door: null as unknown as THREE.Mesh, open: 1 };
  readonly mates: Mate[] = [0, 1, 2].map(() => ({ state: 'follow', t: 0, back: 0 })); readonly cooler = { pos: new THREE.Vector3(COOLER.x, ground(COOLER.x, COOLER.z), COOLER.z), mesh: null as unknown as THREE.Mesh }; private swarmFor = 0; /** the one your gang is on */ mobbed!: Person; private mobT = 0;
  get ready() { let n = 0; for (const m of this.mates) if (m.state === 'follow') n++; return n; }
  readonly items: Item[] = []; readonly shots: Shot[] = []; readonly folk: Folk[] = []; readonly watch: Watch[] = []; /** campfires */ fires: { x: number; z: number }[] = []; look: Look = 'morning';
  get guard() { return this.watch[0].p; } get guardState() { return this.watch[0].state; }
  /** seconds until the last of them loses sight of you */
  get sees() { return Math.max(...this.watch.map((w) => w.sees)); } set sees(v: number) { for (const w of this.watch) w.sees = v; }
  private set cool(v: number) { for (const w of this.watch) w.cool = v; }
  closest(x: number, z: number) { return this.watch.reduce((a, b) => (dist(b.p.pos, x, z) < dist(a.p.pos, x, z) ? b : a)); }
  /** someone saw what you did: only lifeguards within earshot come */
  private alert(t: number) { if (this.hidden) return; for (const w of this.watch) if (this.look === 'night' && this.anger < 3) { if (dist(w.p.pos, this.body.pos.x, this.body.pos.z) < 22) { w.goal = { x: this.body.pos.x, z: this.body.pos.z }; w.goalT = 9; } } else if (this.anger === 3 || dist(w.p.pos, this.body.pos.x, this.body.pos.z) < 16) w.sees = Math.max(w.sees, t); }

  // ---------- who to rob ----------
  readonly target = TARGETS[0]; get done() { return this.target.pieces.every((k) => this.own.includes(k)); }
  /** how many of their things are gone */ get stage() { return this.target.pieces.filter((k) => this.own.includes(k)).length; }
  get mark() { return this.person(this.target.who)!; } person(who?: Cast) { return this.folk.find((f) => f.who === who); }
  /** seconds since you were last anywhere near them */ astray = 0;
  /** Sitting still under the sun hat: just another hat on the beach. */ hidden = false; private still = 0;

  /** predicted landing of a dropping released now; lit when it would hit */
  readonly aim = { show: false, on: false, x: 0, y: 0, z: 0, hot: false };
  readonly splats: { x: number; y: number; z: number; yaw: number; s: number; t: number }[] = []; drops: { pos: THREE.Vector3; vel: THREE.Vector3; mesh: THREE.Mesh; target: Person | null }[] = [];
  onEvent: (e: GameEvent) => void = () => {};
  readonly group = new THREE.Group(); readonly beak = new THREE.Mesh();
  private rage = 0; private spots: Spot[] = []; private safe = 0; private fullT = 0; private beakT = 0; private clock = 0; private healT = 0; private lastPos = new THREE.Vector3(); private gv = new THREE.Vector3(); private paddles: THREE.Mesh[] = [];
  readonly body: GullBody; private readonly geo: Record<string, THREE.BufferGeometry>; private readonly mat: THREE.Material; private readonly people: Record<Cast, HumanRig>;
  constructor(body: GullBody, people: Record<Cast, HumanRig>, geo: Record<string, THREE.BufferGeometry>, mat: THREE.Material) {
    this.body = body; this.people = people; this.geo = geo; this.mat = mat;
    for (const c of CAST) this.group.add(people[c].mesh);
    for (const [who, home, yaw] of POSTS) this.watch.push({ p: new Person(people[who], home.x, home.z, yaw, 1 + this.watch.length * 3), home, state: 'patrol', t: 0, released: false, cool: 2, sees: 0, wary: 0, goal: { ...home }, goalT: 0, rush: 0 });
    BATHERS.forEach((who, i) => { const q = SEATS[i], p = new Person(people[who], q.x, q.z, q.yaw, i * 2.3); p.do(SEATED[who]); this.folk.push({ who, p, home: { ...q, act: SEATED[who] }, mood: 'calm', sus: 0, swat: 0, t: 0, run: { x: 0, z: 0 }, next: 15, wet: 0, mad: 0, madT: 0, red: 0, quiet: 0, look: 0, stay: 0, way: 'sneak' }); const m = this.mesh('flipflop'); m.visible = false; this.paddles.push(m); });
    const c = this.cooler; c.mesh = this.mesh('bigcooler'); c.mesh.position.copy(c.pos); c.mesh.rotation.y = 0.35; c.mesh.updateMatrixWorld();
    this.cage.box = this.mesh('cage'); this.cage.door = this.mesh('cagedoor'); this.cage.box.position.set(CAGE.x, ground(CAGE.x, CAGE.z), CAGE.z); this.cage.box.add(this.cage.door); this.cage.door.position.set(-0.5, 0, 0.5);
    this.beak.material = mat; this.beak.visible = false; this.beak.layers.enable(1); this.group.add(this.beak); this.lastPos.copy(body.pos); this.settle();
  }
  private mesh(kind: string, layer = 2) { const m = new THREE.Mesh(this.geo[kind], this.mat); m.layers.enable(layer); this.group.add(m); return m; }
  private item(kind: Kind, x: number, y: number, z: number): Item { const it: Item = { kind, spot: null, pos: new THREE.Vector3(x, y, z), vel: new THREE.Vector3(), loose: false, life: 1e9, mesh: this.mesh(kind), bob: Math.random() * 6, grace: 0, pull: 0 }; this.items.push(it); return it; }
  private stock(s: Spot) { const it = this.item(s.pick[s.n++ % s.pick.length], s.x, ground(s.x, s.z) + 0.02, s.z); it.spot = s; if (s.owner) { it.owner = this.person(s.owner); it.on = 'hand'; } }
  /** knocked off or dropped: it flies up and lies about for a while */
  private fling(it: Item, way: Way, life: number, vx = rnd(-1.6, 1.6), vz = rnd(-1.6, 1.6)) { it.on = undefined; it.loose = true; it.life = life; it.grace = 0.45; it.way = way; it.vel.set(vx, 3, vz); this.onEvent({ type: 'dropped', at: it.pos, text: it.kind }); }

  /** A new outing: everyone sits down somewhere, and the person you are robbing has whatever you left them. */
  settle(fresh = false) {
    const T = this.target, n = Math.min(this.stage, T.seats.length - 1), seat = SEATS[T.seats[n]], mine = { ...seat }, others = mix(SEATS.filter((s) => s !== seat)); if (n >= 2) { const u = SHADES.reduce((a, b) => (Math.hypot(b[0] - seat.x, b[1] - seat.z) < Math.hypot(a[0] - seat.x, a[1] - seat.z) ? b : a)), l = Math.hypot(seat.x - u[0], seat.z - u[1]) || 1; mine.x += ((seat.x - u[0]) / l) * 0.8; mine.z += ((seat.z - u[1]) / l) * 0.8; } /* on her feet: out from under the umbrella, hat and all */ this.look = this.done && !fresh ? T.looks[0] : T.looks[this.stage]; const L = this.look;
    for (const i of this.items.splice(0)) this.group.remove(i.mesh); for (const s of this.shots.splice(0)) this.group.remove(s.mesh); for (const d of this.drops.splice(0)) this.group.remove(d.mesh); this.splats.length = 0;
    this.anger = 1; this.rage = 0; this.cool = 3; this.sees = 0; this.mobT = this.beakT = this.astray = this.still = 0; this.hidden = false; this.tug.it = null; this.tug.k = 0; for (const m of this.mates) { m.state = 'follow'; m.t = 0; }
    for (const f of this.folk) { const me = f.who === T.who; f.home = { ...(me ? mine : others.pop()!), act: L === 'night' && f.who !== 'bruno' ? 'warm' : me && !this.done ? this.poise : SEATED[f.who as Bather] }; Object.assign(f, { mood: 'calm', sus: 0, swat: 0, mad: 0, red: 0, quiet: 0, look: 0, t: 0, wet: 0, next: rnd(12, 20) }); const p = f.p; p.pos.set(f.home.x, ground(f.home.x, f.home.z), f.home.z); p.yaw = f.home.yaw; p.splat = p.splatHold = p.speed = 0; p.wade = false; p.rig.mesh.visible = true; p.do(f.home.act); if (me && this.done) { if (fresh) { f.mood = 'leave'; p.do('fist'); f.run = { x: f.home.x + 9, z: 18 }; } else { f.mood = 'gone'; p.rig.mesh.visible = false; p.pos.set(80, 0, 80); } } }
    this.fires = L !== 'night' ? [] : this.folk.filter((f) => f !== this.mark || !this.done).map((f) => { const q = f.home, a = q.yaw + 0.35; return { x: q.x + Math.sin(a) * 1.5, z: q.z + Math.cos(a) * 1.5 }; }); setFires(this.fires); shade.open = L !== 'night';
    for (const w of this.watch) { w.p.lift = 0; w.p.pos.set(w.home.x, ground(w.home.x, w.home.z), w.home.z); w.p.splat = w.p.speed = 0; w.wary = w.goalT = w.rush = 0; this.set(w, 'patrol'); w.p.do('stand'); }
    this.spots = SPOTS.map((s) => ({ ...s, wait: 0, n: Math.floor(Math.random() * 2) })); if (this.stage < 2) /* later on she has no hand free for ice cream */ this.spots.push({ x: mine.x, z: mine.z, pick: ['icecream', 'donut'], owner: T.who, wait: 0, n: 0 }); for (const s of this.spots) this.stock(s);
    if (!this.done) for (const k of T.pieces) if (!this.own.includes(k)) { const q = SEATS[T.seats[n]], it = this.item(k, q.px, ground(q.px, q.pz) + 0.02, q.pz); it.owner = this.mark; it.on = WORN[k].on ?? undefined; }
    for (const p of this.everyone()) p.update(0.001); this.holdings();
  }
  /** how the mark sits: relaxed, then looking about, then up on their feet with a hand on what is left */
  get poise(): Act { return ['sit', 'wary', this.own.includes('sunhat') ? 'hips' : 'holdhat'][Math.min(2, this.stage)] as Act; }
  /** First take-off of a visit, and every take-off from the nest. */
  start(own: Piece[] = this.own, wear: Piece[] = this.wear) { this.own = own.slice(); this.wear = wear.slice(); this.phase = 'play'; this.lives = LIVES; this.belly = 0; this.bag.length = 0; this.safe = 2; Object.assign(this.jail, { t: -1, in: false, out: 0 }); this.beak.visible = false; this.settle(); }
  private set(w: Watch, s: GuardState) { w.state = s; w.t = 0; w.released = false; }

  /** The call button: your gang rushes whoever is close, people first, then needs time to regroup. */
  call() {
    const J = this.jail, B = this.body; if (J.in) { if (!J.out) this.rescue(); return; }
    if (this.phase !== 'play' || J.t >= 0) return; if (this.ready < this.mates.length) { this.onEvent({ type: 'nogang' }); return; }
    const w = this.closest(B.pos.x, B.pos.z), wd = dist(w.p.pos, B.pos.x, B.pos.z); let f: Folk | null = null, best = 11; for (const q of this.folk) { if (['gone', 'leave', 'wash', 'swim', 'flee', 'down'].includes(q.mood)) continue; const d = dist(q.p.pos, B.pos.x, B.pos.z) - (q === this.mark && !this.done ? 4 : 0); if (d < best) { best = d; f = q; } } if (w.sees > 0 && wd < 5 && wd < best + 4) f = null;
    this.onEvent({ type: 'call', n: this.ready, at: B.pos, text: f ? f.who : 'guard' }); if (!f && (w.state === 'slip' || wd > 26)) { for (const q of this.mates) { q.state = 'scatter'; q.t = 0; q.back = 5; } return; }
    this.mates.forEach((q, i) => { q.state = 'swarm'; q.t = 0; q.back = 7 + i * 1.2; });
    if (!f) { this.mobbed = w.p; this.mobT = this.swarmFor = 5; this.set(w, 'swarmed'); w.p.redo('panic', 0.15); return; }
    this.mobbed = f.p; if (this.wise(f, 'gang')) { this.mobT = 1.6; this.turn(f, 'cross'); f.p.redo('swat', 0.1); return; }
    this.mobT = 7.5; const a0 = Math.atan2(f.p.pos.x - B.pos.x, f.p.pos.z - B.pos.z); f.run = { x: cl(f.p.pos.x + Math.sin(a0) * 11, -38, 38), z: cl(f.p.pos.z + Math.cos(a0) * 11, -4, 15) }; if (dist(f.p.pos, f.run.x, f.run.z) < 6) f.run.x += f.p.pos.x > 0 ? -12 : 12; this.turn(f, 'flee'); f.p.do('gasp', 0.15); this.onEvent({ type: 'away', at: f.p.pos, text: f.who });
  }
  /** They remember what worked last time, and it does not work again. */
  private wise(f: Folk, way: Way) { if (f !== this.mark || this.done || this.learned !== way) return false; this.onEvent({ type: 'again', at: f.p.head(a), text: way }); return true; }
  private turn(f: Folk, m: Mood) { f.mood = m; f.t = f.sus = f.swat = f.quiet = 0; f.p.speed *= m === 'chase' ? 1 : 0.5; }
  /** Straight into the nest: it is yours for good. */
  private bank() {
    const B = this.body, k = this.bag[0]; if (!k || B.pos.y < NEST.y - 0.25 || dist(B.pos, NEST.x, NEST.z) > 1.7) return; this.bag.length = 0; this.beakT = 0; this.lives = LIVES; if (!this.own.includes(k)) this.own.push(k); if (!this.wear.includes(k)) this.wear.push(k); this.learned = this.how; a.set(NEST.x, NEST.y + 0.4, NEST.z); this.stuck = 0; this.settle(true); this.roost(); this.onEvent({ type: 'bank', at: a, text: k, n: this.stage }); if (this.done) this.onEvent({ type: 'done', at: a });
  }
  private how: Way = 'sneak'; private eyes = new THREE.Vector3();
  /** close enough to the nest to go in and dress up */ get atNest() { return this.phase === 'play' && this.jail.t < 0 && !this.bag.length && this.own.length > 0 && this.out > 3 && this.body.mode === 'ground' && this.body.pos.y > NEST.y - 0.25 && dist(this.body.pos, NEST.x, NEST.z) < 1.7; }
  /** Stand in the nest; the beach waits. */
  roost() { const B = this.body; this.phase = 'nest'; this.aim.on = this.aim.show = false; B.held = new THREE.Vector3(NEST.x, support(NEST.x, NEST.z, NEST.y + 1), NEST.z); B.pos.copy(B.held); B.prev.copy(B.held); B.yaw = B.prevYaw = 2.75; this.lastPos.copy(B.pos); }
  leave() { const B = this.body, to = this.done ? { x: 0, z: 4 } : this.mark.home; B.held = null; this.phase = 'play'; this.lives = LIVES; B.yaw = B.prevYaw = Math.atan2(to.x - B.pos.x, to.z - B.pos.z); B.launch(); this.safe = 3; this.out = 0; }
  /** seconds since leaving the nest */ private out = 9;
  /** Seconds without getting anywhere. After a good while the bandit starts glancing at something worth a thought. */ stuck = 0; private gl = new THREE.Vector3();
  get glance(): THREE.Vector3 | null { if (this.phase !== 'play' || this.done || this.bag.length || this.stuck < 75 || this.stuck % 8 > 2.2) return null; const B = this.body.pos, f = this.mark; if (Math.floor(this.stuck / 8) % 2 && !this.belly) { let best = 14, at: THREE.Vector3 | null = null; for (const i of this.items) if (isFood(i.kind) && !i.on && dist(B, i.pos.x, i.pos.z) < best) { best = dist(B, i.pos.x, i.pos.z); at = i.pos; } if (at) return at; } return this.gl.copy(f.p.pos).setY(f.p.pos.y + 1); }
  get snacking() { return this.beakT > 0; }

  private gang(dt: number) { this.mobT -= dt; for (const m of this.mates) { m.t += dt; if (m.state === 'swarm' && this.mobT <= 0) { m.state = 'scatter'; m.t = 0; } if (m.state === 'scatter' && m.t > m.back) { m.state = 'follow'; m.t = 0; this.onEvent({ type: 'return' }); } } }

  /** The poop button. */
  poop() {
    if (this.phase !== 'play' || this.jail.t >= 0) return; if (this.belly < 1) { this.onEvent({ type: 'empty' }); return; }
    if (!this.aim.on) { this.onEvent({ type: 'needair' }); return; }
    this.belly--; const p = this.body.pos, m = this.mesh('dropping'), vel = this.muzzle(new THREE.Vector3()), t = this.fall();
    // a little kindness: nudge near misses onto the target
    let target: Person | null = null, best = 1.15; for (const q of this.everyone()) { const lead = Math.min(t, 0.8), x = q.pos.x + Math.sin(q.yaw) * q.speed * lead, z = q.pos.z + Math.cos(q.yaw) * q.speed * lead, d = Math.hypot(x - this.aim.x, z - this.aim.z); if (d < best) { best = d; target = q; vel.x += (x - this.aim.x) / t; vel.z += (z - this.aim.z) / t; } }
    this.drops.push({ pos: p.clone().setY(p.y + 0.25), vel, mesh: m, target });
  }
  private muzzle(o: THREE.Vector3) { const s = this.body; return o.set(Math.sin(s.yaw) * s.speed * 0.6, -1.5, Math.cos(s.yaw) * s.speed * 0.6); }
  private fall() { const h = Math.max(0.1, this.body.pos.y + 0.25 - ground(this.body.pos.x, this.body.pos.z)); return (-1.5 + Math.sqrt(2.25 + 2 * 14 * h)) / 14; }
  *everyone() { for (const w of this.watch) yield w.p; for (const f of this.folk) if (f.mood !== 'gone') yield f.p; }

  update(dt: number) {
    this.clock += dt; const B = this.body, play = this.phase === 'play'; this.gv.copy(B.pos).sub(this.lastPos).divideScalar(Math.max(dt, 1e-4)); this.lastPos.copy(B.pos); if (this.gv.lengthSq() > 200) this.gv.set(0, 0, 0);
    this.safe -= dt; this.fullT -= dt; this.beakT -= dt; B.load = play ? Math.min(1, this.belly * 0.12 + this.bag.length * 0.25) : 0; B.lure = null;
    if (play) { this.time += dt; this.out += dt; this.stuck += dt; if (this.lives < LIVES && (this.healT += dt) > 22) { this.healT = 0; this.lives++; } this.astray = this.done || this.bag.length || dist(B.pos, this.mark.p.pos.x, this.mark.p.pos.z) < 14 ? 0 : this.astray + dt;
      this.still = (B.mode === 'ground' || B.mode === 'crouch') && B.speed < 0.12 && !this.tug.k && !this.bag.length && this.jail.t < 0 ? this.still + dt : 0; const hid = this.wear.includes('sunhat') && this.still > 0.7; if (hid && !this.hidden) this.onEvent({ type: 'hidden', at: B.pos }); this.hidden = hid; if (hid) this.sees = 0;
      if (B.landing) { let best = 2.6; for (const it of this.items) { if (it.grace > 0 || (it.on && !(it.owner && HELPLESS.includes(it.owner.mood))) || (isFood(it.kind) ? this.belly >= FULL || it.on === 'hand' : this.bag.length)) continue; const d = dist(B.pos, it.pos.x, it.pos.z); if (d < best) { best = d; B.lure = it.pos; } } }
      this.takeAim(); if (this.jail.t < 0) { this.grab(); this.pull(dt); this.bank(); } else this.locked(dt); }
    if (this.phase !== 'nest') this.gang(dt); this.stocks(dt); this.moveItems(dt); this.temper(dt); for (const w of this.watch) this.guardThink(w, dt); this.apart(dt); for (const f of this.folk) if (f === this.mark && !this.done) this.markThink(f, dt); else this.folkThink(f, dt); for (const p of this.everyone()) p.update(dt); this.holdings(); this.moveShots(dt); this.moveDrops(dt); if (this.beakT <= 0 && this.bag.length) this.beak.geometry = this.geo[this.bag[0]];
    { const c = this.cage, shake = this.jail.out > 1.2; c.open += ((this.jail.in ? 0 : 1) - c.open) * Math.min(1, dt * 9); c.door.rotation.y = -c.open * 1.9 + (shake ? Math.sin(this.clock * 34) * 0.06 : 0); c.box.rotation.z = shake ? Math.sin(this.clock * 27) * 0.02 : 0; }
    for (const s of this.splats) s.t += dt; if (this.splats.length && this.splats[0].t > 22) this.splats.shift();
  }

  // ---------- the bandit ----------
  private takeAim() {
    const B = this.body, h = B.pos.y - ground(B.pos.x, B.pos.z), A = this.aim; A.show = B.mode === 'air' && h > 0.7; A.on = this.belly >= 1 && h > 0.7; if (!A.on && !A.show) return;
    const v = this.muzzle(a), t = this.fall(); A.x = B.pos.x + v.x * t; A.z = B.pos.z + v.z * t; A.y = Math.max(ground(A.x, A.z), 0); A.hot = false; if (A.on) for (const p of this.everyone()) if (dist(p.pos, A.x, A.z) < 1.15 + p.speed * 0.12) A.hot = true;
  }
  /** Snacks and loose things are picked up in passing. */
  private grab() {
    const B = this.body, bx = B.pos.x + Math.sin(B.yaw) * 0.25, bz = B.pos.z + Math.cos(B.yaw) * 0.25, reach = B.mode === 'air' ? 0.95 : 0.75;
    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i], hers = it.on === 'hand' && isFood(it.kind); if (!it.loose && isPiece(it.kind)) continue; if (hers && !it.mesh.visible) continue; if (it.grace > 0 || B.tumble > 0.2 || Math.hypot(it.pos.x - bx, it.pos.z - bz) > (hers ? 0.62 : it.loose ? 1.15 : reach)) continue; const dy = it.pos.y - B.pos.y; if (dy > (hers ? 1.1 : 1.0) || dy < (hers ? -0.7 : it.loose ? -1.1 : -0.75)) continue;
      if (isPiece(it.kind)) { if (this.bag.length) continue; this.take(it, it.way ?? 'sneak'); continue; }
      if (!hers && this.belly >= FULL) { if (this.fullT <= 0) { this.fullT = 2.5; this.onEvent({ type: 'full', at: it.pos }); } continue; }
      this.remove(it); this.beak.geometry = this.geo[it.kind]; this.beakT = 0.45; this.belly = Math.min(FULL, this.belly + 1); this.tally.food++; this.onEvent({ type: 'eat', at: it.pos }); if (it.spot) it.spot.wait = 15;
      if (hers) { const f = it.owner!; it.spot!.wait = 24; f.mad++; if (this.wise(f, 'snack')) { this.turn(f, 'cross'); f.p.do('fist', 0.15); } else { this.turn(f, 'chase'); f.way = 'snack'; f.stay = 6; f.p.do('gasp', 0.12); this.onEvent({ type: 'away', at: f.p.pos, text: f.who }); } }
      else for (const q of this.folk) if (q !== this.mark && q.mood === 'calm' && q.home.act !== 'lie' && dist(q.p.pos, it.pos.x, it.pos.z) < 2.6) { this.turn(q, 'cross'); q.p.do('gasp', 0.28); }
    }
  }
  private remove(it: Item) { const i = this.items.indexOf(it); if (i >= 0) this.items.splice(i, 1); this.group.remove(it.mesh); }
  private take(it: Item, way: Way) { this.remove(it); this.bag.push(it.kind as Piece); this.how = way; this.stuck = 0; this.tug.it = null; this.tug.k = 0; this.beakT = 0; this.onEvent({ type: 'steal', at: it.pos, text: it.kind, n: ['splat', 'sleep', 'gang', 'crash', 'snack', 'noise', 'sneak'].indexOf(way) }); this.rage += 0.1; }
  /** Hold on to something and it comes: quickly from someone who cannot fight back, slowly from someone who can. */
  private pull(dt: number) {
    const B = this.body, T = this.tug; let near: Item | null = null, best = 9; for (const it of this.items) { it.pull = 0; if (isFood(it.kind) || it.loose || this.bag.length || B.tumble > 0.2) continue;
      const d = dist(B.pos, it.pos.x, it.pos.z), dy = it.pos.y - B.pos.y; if (it.on ? d < 1.05 && dy > -0.85 && dy < 1.15 : B.mode === 'ground' && d < 1.0) if (d < best) { best = d; near = it; } }
    if (!near) { T.k = Math.max(0, T.k - dt * 0.7); if (!T.k) T.it = null; return; } if (near !== T.it) { T.it = near; T.k = 0; T.beat = 0; }
    const f = near.owner!, free = HELPLESS.includes(f.mood), holds = near.on === 'head' && this.poise === 'holdhat', secs = !near.on ? TUG : free ? 0.75 : holds ? 2.4 : f.mood === 'flee' ? 0.8 : 2.1; if (near.on && !free && ['calm', 'back', 'curious'].includes(f.mood)) f.sus += dt * 1.6; // nobody misses a tug at their own head
    T.k += dt / secs; near.pull = 1; if (near.on && B.mode === 'air') { const y = near.pos.y - 0.2; const k = Math.min(1, dt * 3.5); B.pos.x += (near.pos.x - Math.sin(B.yaw) * 0.3 - B.pos.x) * k; B.pos.z += (near.pos.z - Math.cos(B.yaw) * 0.3 - B.pos.z) * k; B.alt += (y - B.alt) * k; }
    T.beat -= dt; if (T.beat <= 0) { T.beat = 0.4; this.onEvent({ type: 'tug', at: near.pos }); } if (T.k < 1) return;
    const way = WAY[f.mood] ?? (f.way === 'snack' && f.mood === 'chase' ? 'snack' : 'sneak'); this.take(near, way); this.alert(7); f.mad++; f.way = 'sneak'; if (f.mood === 'down' || f.mood === 'flee') return; if (near.on || dist(f.p.pos, near.pos.x, near.pos.z) < 5) { this.turn(f, 'chase'); f.stay = 7; f.p.splatHold = 0.3; f.p.do('gasp', 0.12); }
  }
  /** Out of feathers: into the cage until your gang lifts the door. You lost what you carried, and nothing else. */
  private locked(dt: number) {
    const J = this.jail, B = this.body; J.t += dt; this.safe = 1; if (!J.in) { if (J.t < 0.9) return; J.in = true; B.held = new THREE.Vector3(CAGE.x, ground(CAGE.x, CAGE.z) + 0.06, CAGE.z); B.pos.copy(B.held); B.prev.copy(B.held); B.yaw = B.prevYaw = Math.PI; this.lastPos.copy(B.pos); for (const w of this.watch) { if (w.state !== 'slip') this.set(w, 'patrol'); w.cool = 5; } this.onEvent({ type: 'locked', at: B.pos }); return; }
    if (!J.out) { if (J.t > 7) this.rescue(); return; } const was = J.out; J.out += dt; if (J.out > 1.2 && Math.floor(J.out / 0.45) !== Math.floor(was / 0.45)) this.onEvent({ type: 'tug', at: this.cage.box.position, text: 'gang' }); if (J.out < 3) return;
    J.t = -1; J.in = false; J.out = 0; B.held = null; B.pos.z = CAGE.z + 0.95; B.pos.y = ground(B.pos.x, B.pos.z); B.prev.copy(B.pos); this.lastPos.copy(B.pos); B.launch(); this.lives = LIVES; this.safe = 3.5; this.anger = 1; this.rage = 0; this.sees = 0; for (const m of this.mates) { m.state = 'follow'; m.t = 0; } this.onEvent({ type: 'freed', at: B.pos });
  }
  private rescue() { this.jail.out = 0.01; for (const q of this.mates) { q.state = 'rescue'; q.t = 0; } this.onEvent({ type: 'call', n: 3, at: this.body.pos, text: 'me' }); }
  /** The nearest lifeguard comes running for you. They look at you, not at where they are going. */
  private shout(f: Folk) { const w = this.closest(f.p.pos.x, f.p.pos.z); w.sees = 14; w.rush = 14; w.cool = Math.max(w.cool, 2.6); f.mad = 0; this.onEvent({ type: 'shout', at: f.p.head(a), text: f.who }); }
  private hurt(dx: number, dz: number) {
    const B = this.body; if (this.safe > 0 || this.phase !== 'play') return; this.safe = 1.8; this.healT = 0; this.tally.hits++; this.tug.k *= 0.15; B.hit(dx, dz); a.copy(B.pos).setY(B.pos.y + 0.4); this.lives--; const k = this.bag.pop(); if (k) { const it = this.item(k, a.x, a.y, a.z); it.owner = this.mark; this.fling(it, this.how, 14); }
    this.onEvent({ type: 'hit', at: a, n: k ? 1 : 0 }); this.beakT = 0; if (this.lives <= 0) { this.jail.t = 0; this.jail.out = 0; this.aim.on = this.aim.show = false; }
  }
  private stocks(dt: number) { for (const s of this.spots) if (s.wait > 0 && this.phase === 'play' && (s.wait -= dt) <= 0) { if (s.owner ? this.person(s.owner)!.mood !== 'calm' : dist(this.body.pos, s.x, s.z) < 3) s.wait = 1; else this.stock(s); } }
  private moveItems(dt: number) {
    for (let i = this.items.length - 1; i >= 0; i--) { const it = this.items[i], m = it.mesh; it.grace -= dt; it.bob += dt; it.life -= dt; if (it.on) continue;
      if (it.loose) { it.vel.y -= G * dt; it.pos.addScaledVector(it.vel, dt); const g = Math.max(ground(it.pos.x, it.pos.z), -0.05) + 0.02; if (it.pos.y < g) { it.pos.y = g; it.vel.y = Math.abs(it.vel.y) * 0.35; it.vel.x *= 0.5; it.vel.z *= 0.5; if (it.vel.y < 0.5) it.vel.set(0, 0, 0); } }
      const near = dist(this.body.pos, it.pos.x, it.pos.z) < 3.5 && this.phase === 'play' ? 1 : 0, big = isPiece(it.kind), blink = it.loose && it.life < 3 && Math.sin(it.life * 18) > 0.3 ? 0.8 : 1; m.position.copy(it.pos); if (!big || it.loose) m.position.y += near * Math.abs(Math.sin(it.bob * 4)) * 0.05; if (it.kind === 'sunhat') m.position.y += 0.07; m.rotation.set(it.kind === 'necklace' ? -1.45 : 0.06, i * 1.7, 0); if (it.owner && it.kind === 'beachbag') m.rotation.y = it.owner.home.yaw + 0.5; m.scale.setScalar((big ? 1 : 1.25) * blink * sm(0, 0.4, it.life));
      if (it.pull) { const w = it.bob * 26, d = Math.max(0.1, dist(this.body.pos, it.pos.x, it.pos.z)), k = 0.07 * Math.max(0, Math.sin(it.bob * 7)); m.rotation.z += Math.sin(w) * 0.12; m.position.x += ((this.body.pos.x - it.pos.x) / d) * k; m.position.z += ((this.body.pos.z - it.pos.z) / d) * k; m.position.y += k * 0.6; }
      if (it.life <= 0) { // nobody picked it up: back to its owner
        const f = it.owner; if (!f || isFood(it.kind)) { this.remove(it); continue; } it.loose = false; it.life = 1e9; it.way = undefined; it.on = WORN[it.kind as Piece].on ?? undefined; m.scale.setScalar(1); if (!it.on) { const q = SEATS[this.target.seats[Math.min(this.stage, this.target.seats.length - 1)]]; it.pos.set(q.px, ground(q.px, q.pz) + 0.02, q.pz); } } }
  }
  /** What people wear and hold moves with them. */
  private holdings() {
    for (const it of this.items) { const f = it.owner; if (!f || !it.on) continue; const p = f.p, m = it.mesh;
      if (it.on === 'hand') { p.hand(it.pos, 'R'); m.visible = ['calm', 'yawn', 'back'].includes(f.mood) && p.rig.mesh.visible; m.position.copy(it.pos); m.scale.setScalar(1.05); m.rotation.set(0.2, p.yaw, 0); continue; }
      const w = WORN[it.kind as Piece], bone = p.rig.bone(it.on); m.visible = p.rig.mesh.visible; m.position.set(...w.at).applyMatrix4(bone.matrixWorld); bone.getWorldQuaternion(m.quaternion); m.scale.setScalar(1); it.pos.copy(m.position); if (it.on === 'chest') it.pos.y += 0.12; if (it.pull) { m.position.x += Math.sin(it.bob * 30) * 0.018; m.position.y += 0.03 + Math.abs(Math.sin(it.bob * 14)) * 0.05; m.rotateZ(Math.sin(it.bob * 26) * 0.12); } }
  }

  // ---------- the lifeguards ----------
  /** Their mood is shared: whoever is nearest blows the whistle, and both hear it. */
  private temper(dt: number) {
    if (this.phase !== 'play') return; this.rage = Math.max(0, this.rage - dt * 0.011); const want = this.rage >= 0.95 ? 3 : this.rage >= 0.45 ? 2 : 1; if (want < this.anger && this.rage < (want === 2 ? 0.7 : 0.2)) { this.anger = want; this.onEvent({ type: 'anger', n: want }); } /* they calm down if you let them */ if (want <= this.anger) return;
    const w = this.closest(this.body.pos.x, this.body.pos.z); if (['slip', 'throw', 'dazed', 'swarmed'].includes(w.state)) return;
    this.anger = want; this.set(w, 'whistle'); w.p.redo('whistle'); if (want === 3) this.sees = 9; else this.alert(9); this.onEvent({ type: 'anger', n: want, at: w.p.pos });
  }
  /** Two people never stand in the same spot. */
  private apart(dt: number) { const [m, n] = this.watch; if (!n) return; const p = m.p.pos, q = n.p.pos, d = dist(p, q.x, q.z); if (d > 1.1 || d < 1e-3) return; const k = Math.min(1.1 - d, dt * 1.5) / 2 / d, x = (p.x - q.x) * k, z = (p.z - q.z) * k; if (!m.p.lift) { p.x += x; p.z += z; } q.x -= x; q.z -= z; }
  /** After dark they see what their torch shows, and nothing else. */
  inBeam(w: Watch) { const g = w.p, B = this.body.pos, d = dist(g.pos, B.x, B.z), e = Math.atan2(B.x - g.pos.x, B.z - g.pos.z) - g.yaw; return d < 9 && B.y - g.pos.y < 4.5 && (d < 0.9 || Math.abs(Math.atan2(Math.sin(e), Math.cos(e))) < 0.46); }
  private guardThink(w: Watch, dt: number) {
    const g = w.p, B = this.body, d = dist(g.pos, B.pos.x, B.pos.z), h = B.pos.y - g.pos.y; w.t += dt; w.cool -= dt; w.wary -= dt; w.sees = Math.max(0, w.sees - dt);
    if (this.phase !== 'play') { if (w.state !== 'slip') { g.stop(dt); g.do('hips', 0.4); g.gaze = B.pos; } else if (w.t > 4) this.set(w, 'patrol'); return; }
    const L = this.anger - 1, speed = Math.max([1.75, 3.05, 4.1][L], (w.rush -= dt) > 0 ? 3.6 : 0) , gap = [4.4, 2.9, 1.9][L]; if (L === 2 && !this.hidden) w.sees = Math.max(w.sees, 3); const busy = this.bag.length > 0 || this.tug.k > 0; /* just flying about is no crime, unless you get in their face */ const id = this.look, haze = id === 'mist' ? 0.55 : 1; if (id === 'mist' && d > 9 && L < 2) w.sees = Math.max(0, w.sees - dt * 3); if (this.hidden) w.sees = 0; else if (id === 'night' && L < 2 ? this.inBeam(w) : d < [(busy ? 8 : h < 4 ? 4 : 0) * haze, (busy || h < 4 ? 9 : 0) * haze, 200][L]) { if (w.sees <= 0) w.cool = Math.max(w.cool, 2.6); w.sees = Math.max(w.sees, 2.5); }
    if (this.jail.in) w.sees = 0; // you are where they want you
    g.gaze = w.sees > 0 || (d < 9 && !this.hidden) ? B.pos : null;
    switch (w.state) {
      case 'whistle': g.stop(dt); g.face(B.pos.x, B.pos.z, dt); if (w.t > 1.05) this.set(w, 'chase'); break;
      case 'slip': g.speed = 0; if (w.t > 4) { this.set(w, 'chase'); w.sees = 8; w.cool = 1; w.wary = 4.5; } break;
      case 'swarmed': { g.do('panic', 0.15); const q = w.t * 2.3; g.goTo(g.pos.x + Math.sin(q) * 2, g.pos.z + Math.cos(q) * 2, 1.1, dt); if (w.t > this.swarmFor) { this.set(w, 'chase'); w.cool = 1.2; } break; }
      case 'dazed': g.speed = 0; if (w.t > 1.5) this.set(w, 'chase'); break;
      case 'fist': g.stop(dt); g.face(B.pos.x, B.pos.z, dt); if (w.t > 1.5) this.set(w, 'chase'); break;
      case 'grab': g.stop(dt); if (!w.released && w.t > 0.24) { w.released = true; if (d < 1.25 && h < 1.3) this.hurt(B.pos.x - g.pos.x, B.pos.z - g.pos.z); } if (w.t > 0.85) { this.set(w, 'chase'); w.cool = Math.max(w.cool, 0.7); } break;
      case 'throw': g.stop(dt); if (w.t < 0.55) g.face(B.pos.x, B.pos.z, dt, 8); if (!w.released && w.t > 0.62) { w.released = true; this.throwAt(w, L); } if (w.t > 1.25) { this.set(w, 'chase'); w.cool = gap * rnd(0.85, 1.25); } break;
      case 'patrol': case 'chase': {
        if (w.sees <= 0) { // wander, but keep drifting back to whatever you rob most
          w.goalT -= dt; if (w.goalT <= 0 || dist(g.pos, w.goal.x, w.goal.z) < 1.2) { if (w.goalT <= 0) { let best = -1; for (const s of this.spots) { const k = Math.random() - dist(g.pos, s.x, s.z) * 0.02 - ((s.x > HALF) === (w === this.watch[1]) || this.watch.length < 2 ? 0 : 3); if (k > best) { best = k; w.goal = { x: s.x + rnd(-0.8, 0.8), z: s.z + 1.1 }; } } /* the more she has lost, the more they look after her */ if (!this.done && w === this.closest(this.mark.home.x, this.mark.home.z) && Math.random() < this.stage * 0.42) { const q = rnd(0, 6.28), r = rnd(3.5, 7); w.goal = { x: this.mark.home.x + Math.cos(q) * r, z: Math.max(-6, this.mark.home.z + Math.sin(q) * r) }; } w.goalT = rnd(6, 10); } g.stop(dt); g.do('search', 0.3); } else { g.goTo(w.goal.x, w.goal.z, speed * 0.85, dt); g.do(speed > 2.4 ? 'run' : 'walk'); }
          break;
        }
        const grounded = h < 0.9; if (grounded && d < 1.35 && w.cool < 1.2) { this.set(w, 'grab'); g.redo('grab'); break; }
        if (w.cool <= 0 && d < 13 * haze && d > 1.8 && (w.rush <= 0 || d < 4)) { if (h > 7.2) { this.set(w, 'fist'); g.redo('fist', 0.2); w.cool = 2; } else { this.set(w, 'throw'); g.redo('throw', 0.12); this.onEvent({ type: 'windup', at: g.pos }); for (const o of this.watch) if (o !== w) o.cool = Math.max(o.cool, 0.9); /* never two at once */ } break; }
        const stand = grounded ? 0.7 : 4.2; if (!grounded && d < 2.6 && w.cool < 0.8) { const q = d > 0.3 ? Math.atan2(g.pos.x - B.pos.x, g.pos.z - B.pos.z) : g.yaw; g.goTo(g.pos.x + Math.sin(q) * 3, g.pos.z + Math.cos(q) * 3, speed, dt); g.do(g.speed > 2.3 ? 'run' : 'walk'); /* right overhead: step out for a clear throw */ } else if (d > stand) { g.goTo(B.pos.x, B.pos.z, speed, dt, 0.4); g.do(g.speed > 2.3 ? 'run' : 'walk'); } else { g.stop(dt); g.face(B.pos.x, B.pos.z, dt); g.do('fist', 0.25); }
      }
    }
    // in a hurry they only have eyes for you, and whoever stands in the way goes down with them
    if (g.speed > 1.9 && w.sees > 0 && (w.state === 'chase' || w.state === 'patrol')) for (const f of this.folk) if (['calm', 'watch', 'cross', 'back', 'wipe', 'yawn', 'sleep', 'puff', 'chase', 'shield'].includes(f.mood) && f.home.act !== 'lie' && dist(f.p.pos, g.pos.x, g.pos.z) < 1.0) {
      if (this.wise(f, 'crash')) { f.p.pos.x += Math.cos(g.yaw) * 0.9; f.p.pos.z -= Math.sin(g.yaw) * 0.9; this.turn(f, 'cross'); continue; }
      this.set(w, 'slip'); g.redo('slip', 0.08); g.speed = 0; this.turn(f, 'down'); f.p.speed = 0; f.p.redo('slip', 0.08); this.onEvent({ type: 'chain', at: f.p.pos }); for (const it of this.items) if (it.owner === f && it.on && it.on !== 'hand') this.fling(it, 'crash', 12); }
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
      for (const p of this.everyone()) { const low = p.act === 'lie' ? 0.55 : ['sit', 'warm', 'wary', 'doze', 'yawn', 'cower'].includes(p.act) || p.act === 'slip' ? 1.15 : 1.9, r = p.act === 'lie' ? 0.85 : 0.52; if (!done && d.pos.y < p.pos.y + low && d.pos.y > p.pos.y - 0.2 && dist(d.pos, p.pos.x, p.pos.z) < (p === d.target ? r + 0.3 : r)) { done = true; this.splatOn(p); } }
      const g = Math.max(d.target ? ground(d.pos.x, d.pos.z) /* an umbrella never spoils a good shot */ : support(d.pos.x, d.pos.z, d.pos.y + 0.4), 0); if (!done && d.pos.y < g + 0.03) { done = true; if (waterDepth(d.pos.x, d.pos.z) < 0) { this.splats.push({ x: d.pos.x, y: g, z: d.pos.z, yaw: Math.random() * 6.28, s: rnd(0.55, 0.8), t: 0 }); if (this.splats.length > 14) this.splats.shift(); } this.onEvent({ type: 'burst', at: d.pos }); this.noise(d.pos.x, d.pos.z); }
      if (done) { this.group.remove(d.mesh); this.drops.splice(i, 1); } }
  }
  private splatOn(p: Person) {
    // once bitten: for a few seconds after getting up he covers his head, so he cannot be pinned down for good
    const w = this.watch.find((q) => q.p === p); if (w && w.wary > 0 && w.state !== 'slip') { p.head(a); this.set(w, 'dazed'); w.t = 0.9; p.redo('duck', 0.08); this.onEvent({ type: 'duck', at: a }); return; }
    if (w && w.state === 'slip') { p.head(a); this.onEvent({ type: 'burst', at: a }); return; }
    const f = this.folk.find((q) => q.p === p); if (f && this.wise(f, 'splat')) { this.turn(f, 'shield'); p.redo('duck', 0.08); this.onEvent({ type: 'burst', at: p.head(a) }); return; }
    p.splat = 1; this.tally.splats++; p.head(a);
    if (w) { p.splatHold = 2.9; this.set(w, 'slip'); p.redo('slip', 0.08); this.rage += 0.16; this.onEvent({ type: 'splat', at: a, text: 'guard' }); return; }
    if (!f) return; p.splatHold = 1.8; this.onEvent({ type: 'splat', at: a, text: f.who }); if (['down', 'wash', 'flee', 'swim', 'leave'].includes(f.mood)) return; f.mad++; f.madT = 30;
    // Otto cannot stand it and runs for the sea; the others wipe it off
    if (f.who === 'otto') { p.splatHold = 99; this.turn(f, 'wash'); p.do('gasp', 0.2); this.onEvent({ type: 'away', at: a, text: f.who }); } else { this.turn(f, 'wipe'); p.do('wipe', 0.2); }
  }
  /** Something goes splat nearby: people want to know what that was. */
  private noise(x: number, z: number) {
    const f = this.mark; if (this.done || !['calm', 'back', 'yawn', 'sleep'].includes(f.mood)) return; const d = dist(f.p.pos, x, z); if (d > 9 || d < 0.8) return; if (f.mood === 'sleep') { this.turn(f, 'cross'); this.onEvent({ type: 'noticed', at: f.p.head(a), text: f.who }); return; } if (this.wise(f, 'noise')) { f.quiet = 0; return; }
    this.turn(f, 'curious'); f.run = { x, z }; f.p.do('search', 0.3); this.onEvent({ type: 'curious', at: f.p.head(a), text: f.who });
  }

  // ---------- the person you are robbing ----------
  private markThink(f: Folk, dt: number) {
    const p = f.p, B = this.body.pos, G0 = this.body, n = this.stage, play = this.phase === 'play' && this.jail.t < 0, d = dist(p.pos, B.x, B.z), h = B.y - p.pos.y, from = dist(p.pos, f.home.x, f.home.z), seen = play && !this.hidden && G0.tumble <= 0; f.t += dt; if (f.mad && (f.madT -= dt) < 0) { f.mad = Math.max(0, f.mad - 1); f.madT = 30; }
    { const want = f.mood === 'chase' ? 0.8 : f.mad ? 0.35 : 0; f.red += (want - f.red) * Math.min(1, dt * 2.5); } const paddle = this.paddles[this.folk.indexOf(f)]; if ((paddle.visible = play && (f.mood === 'watch' || f.mood === 'chase'))) { p.hand(paddle.position, 'R'); paddle.rotation.set(-1.2, p.yaw, 0.3); paddle.scale.setScalar(1.25); }
    p.gaze = seen && (f.mood === 'cross' || (d < 5 && ['watch', 'chase'].includes(f.mood))) ? B : null; const rest = this.poise, puts = (m: Mood, act?: Act, blend = 0.25) => { this.turn(f, m); if (act) p.do(act, blend); };
    switch (f.mood) {
      case 'calm': {
        p.stop(dt); p.do(rest, 0.4); if (rest !== 'sit') p.gaze = this.eyes.set(p.pos.x + Math.sin(p.yaw + f.look) * 6, p.pos.y + 1.2, p.pos.z + Math.cos(p.yaw + f.look) * 6); f.look = rest === 'sit' ? 0 : Math.sin(this.clock * 0.8) * (rest === 'wary' ? 1.05 : 0.3); if (n >= 2) { const y = f.home.yaw + Math.sin(this.clock * 0.42) * 1.5; p.yaw += cl(wrap(y - p.yaw) * 2, -0.9, 0.9) * dt; }
        const e = Math.abs(wrap(Math.atan2(B.x - p.pos.x, B.z - p.pos.z) - p.yaw - f.look)), quick = [0.75, 1, 1.25][Math.min(2, n)] * (this.learned === 'sneak' ? 1.5 : 1), loud = this.body.mode === 'air' ? h > 0.4 : this.body.speed > 1.8;
        const k = !seen ? 0 : e < 1.05 && d < 4.4 && h < 2.4 ? 1.7 : d < 3 && h < 2.2 && loud ? 0.55 : d < 1.3 && h < 1.6 ? 0.3 : 0; f.sus = Math.max(0, f.sus + (k ? k * quick : -0.5) * dt); if (f.sus > 1) { f.mad++; f.madT = 30; puts('watch', 'gasp', 0.2); this.onEvent({ type: 'noticed', at: p.head(a), text: f.who }); if (f.mad >= 2) this.shout(f); break; }
        f.quiet = !play ? f.quiet : d > 6.5 || this.hidden ? f.quiet + dt : Math.max(0, f.quiet - dt * 0.6); if (f.quiet > [9, 12, 15][Math.min(2, n)]) { puts('yawn', 'yawn', 0.4); this.onEvent({ type: 'yawn', at: p.head(a) }); } break; }
      case 'yawn': p.stop(dt); if (f.t > 2.4) { if (this.wise(f, 'sleep')) puts('calm', rest); else { puts('sleep', 'doze', 1); } } break;
      case 'sleep': { p.stop(dt); const k = !seen ? 0 : d < 3.4 && h < 2 ? (this.body.mode === 'air' ? 0.3 : this.body.speed > 1.8 ? 1.2 : 0) : 0; f.sus = Math.max(0, f.sus + (k ? k * dt : -0.3 * dt)); if (Math.floor(f.t / 2.2) !== Math.floor((f.t - dt) / 2.2) && d < 30) this.onEvent({ type: 'zzz', at: p.head(a) }); if (f.sus > 1) { puts('watch', 'gasp', 0.15); this.onEvent({ type: 'noticed', at: p.head(a), text: f.who }); } else if (f.t > 26) puts('calm', rest, 0.6); break; }
      case 'watch':
        if (!this.swat(f, d, h, dt)) { if (f.t > 0.4 && seen && d < 3.6 && h < 1.9 && from < 2.4) { p.goTo(B.x, B.z, 2.1, dt, 0.8); p.do('walk'); } else { p.stop(dt); if (seen) p.face(B.x, B.z, dt); if (f.t > 0.4) p.do(rest === 'holdhat' ? 'holdhat' : 'hips', 0.25); } }
        f.sus = !seen || d > 4.2 || h > 2.6 ? f.sus + dt : 0; if (f.sus > 1.4 && f.swat <= 0) puts('back'); break;
      case 'cross': p.stop(dt); if (f.t > 0.4) { p.do('fist', 0.25); if (seen) p.face(B.x, B.z, dt); } if (f.t > 0.8 && seen && d < 2.8 && h < 1.8) puts('watch'); else if (f.t > 2.8) { if (f.mad >= 2) this.shout(f); puts('back'); } break;
      case 'shield': p.stop(dt); p.do('duck', 0.1); if (f.t > 1.1) puts('watch'); break;
      case 'wipe': p.stop(dt); p.do('wipe', 0.2); if (f.t > 2.8 - n * 0.4) { p.splat = 0; puts('cross'); } break;
      case 'curious': { p.gaze = null; if (f.t < 0.5) { p.stop(dt); p.face(f.run.x, f.run.z, dt); break; } const q = p.goTo(f.run.x, f.run.z, 1.7, dt, 0.7); p.do(q > 0.75 ? 'walk' : 'search', 0.3); const e = Math.abs(wrap(Math.atan2(B.x - p.pos.x, B.z - p.pos.z) - p.yaw)); f.sus = Math.max(0, f.sus + (seen && ((e < 0.9 && d < 3.6 && h < 2) || (d < 1.2 && h < 1.5)) ? 1.3 : -0.5) * dt); if (f.sus > 1) { puts('watch', 'gasp', 0.2); this.onEvent({ type: 'noticed', at: p.head(a), text: f.who }); } else if (f.t > 8) puts('back'); break; }
      case 'flee': if (f.t < 0.3) break; p.do('panic', 0.2); if (f.t > 0.8 && f.t - dt <= 0.8) for (const it of this.items) if (it.owner === f && it.on === 'head') this.fling(it, 'gang', 16); if (p.goTo(f.run.x, f.run.z, 3.7, dt, 0.6) < 0.8 || f.t > 4) puts('cower', 'cower', 0.2); break;
      case 'cower': p.stop(dt); p.do('cower', 0.2); if (f.t > 4.2 && this.mobT <= 0.2) { puts('cross'); f.mad++; } break;
      case 'down': p.speed = 0; if (f.t > 3.4) puts('cross'); break;
      case 'chase': { // out for blood, until they run out of breath
        if (f.t < 0.45) { p.stop(dt); break; } if (!play) { puts('back'); break; } if (this.hidden || dist(B as THREE.Vector3, f.home.x, f.home.z) > 24 || h > 7) f.stay -= dt * 1.5; if (!this.swat(f, d, h, dt)) { if (d > 0.9) { p.goTo(B.x, B.z, 3 + n * 0.25, dt, 0.8); p.do(p.speed > 1.8 ? 'run' : 'walk', 0.2); } else { p.stop(dt); p.face(B.x, B.z, dt); p.do('fist', 0.25); } }
        if (f.t > f.stay && f.swat <= 0) { const w = f.way; puts('puff', 'puff', 0.25); f.way = w; this.onEvent({ type: 'puff', at: p.head(a), text: f.who }); } break; }
      case 'puff': p.stop(dt); p.do('puff', 0.25); if (f.t > 3.8) { if (f.mad >= 2) this.shout(f); puts('back'); } break;
      default: // back to their seat, on the lookout
        if (seen && d < 3 && h < 1.4 && f.t > 1) { puts('watch', 'gasp', 0.2); this.onEvent({ type: 'noticed', at: p.head(a), text: f.who }); break; } this.goHome(f, dt, rest);
    }
  }
  private goHome(f: Folk, dt: number, act: Act) { const p = f.p, far = dist(p.pos, f.home.x, f.home.z), d = p.goTo(f.home.x, f.home.z, far > 5 ? 2.3 : 1.5, dt, 0.35); if (d > 0.35 && f.t < 30) { p.do('walk', 0.25); return; } const k = Math.min(1, dt * 5, (1.8 * dt) / Math.max(d, 1e-3)); p.pos.x += (f.home.x - p.pos.x) * k; p.pos.z += (f.home.z - p.pos.z) * k; p.speed = 0; const e = wrap(f.home.yaw - p.yaw); p.yaw += e * Math.min(1, dt * 6); if (Math.abs(e) < 0.08) { p.do(act, 0.7); this.turn(f, 'calm'); } else p.do('stand', 0.2); }

  // ---------- everyone else ----------
  private folkThink(f: Folk, dt: number) {
    const p = f.p, B = this.body, paddle = this.paddles[this.folk.indexOf(f)], act = f.home.act, play = this.phase === 'play' && this.jail.t < 0, on = play && !this.hidden && B.tumble <= 0, d = dist(p.pos, B.pos.x, B.pos.z), h = B.pos.y - p.pos.y; f.t += dt; f.red += (0 - f.red) * dt; if ((paddle.visible = f.mood === 'watch' && play)) { p.hand(paddle.position, 'R'); paddle.rotation.set(-1.2, p.yaw, 0.3); paddle.scale.setScalar(1.25); } p.gaze = on && (f.mood === 'cross' || d < 5) ? B.pos : null;
    switch (f.mood) {
      case 'gone': return;
      case 'leave': if (f.t < 1.6) { p.stop(dt); p.do('fist'); break; } p.gaze = null; p.goTo(f.run.x, f.run.z, 2.4, dt, 0.5); p.do('walk', 0.3); if (f.t > 9) { f.mood = 'gone'; p.rig.mesh.visible = false; p.pos.set(80, 0, 80); } break;
      case 'calm': { p.stop(dt); if (f.who === 'finn' && act !== 'lie' && act !== 'brace' && play && (f.next -= dt) < 0) { this.turn(f, 'swim'); f.wet = 0; break; }
        const e = Math.abs(wrap(Math.atan2(B.pos.x - p.pos.x, B.pos.z - p.pos.z) - p.yaw)), front = e < 1.3, k = !on ? 0 : act === 'lie' ? (d < 3.4 && h < 1.7 ? (B.mode === 'air' ? 0.45 : B.speed > 1.75 ? 1.5 : d < 0.6 ? 0.5 : 0) : 0) : d < 2.1 && h < 1.6 ? (front ? 1.6 : 0.25) : front && d < 3 && h < 0.9 ? 0.6 : 0; f.sus = Math.max(0, f.sus + (k ? dt * k : -dt * 0.7)); if (act === 'lie' && f.t > 2.2 && d < 12 && !f.sus && on) { f.t = 0; this.onEvent({ type: 'zzz', at: p.head(a) }); } if (f.sus > 0.8) { this.turn(f, 'watch'); p.do('gasp', 0.2); this.onEvent({ type: 'noticed', at: p.head(a), text: f.who }); } break; }
      case 'watch': { const from = dist(p.pos, f.home.x, f.home.z); if (!this.swat(f, d, h, dt)) { if (f.t > 0.4 && d < 3 && h < 1.7 && from < 1.8 && on) { p.goTo(B.pos.x, B.pos.z, 1.8, dt, 0.8); p.do('walk'); } else { p.stop(dt); p.face(B.pos.x, B.pos.z, dt); if (f.t > 0.4) p.do('hips', 0.25); } } f.sus = d > 3.6 || h > 2 || !on ? f.sus + dt : 0; if (f.sus > 1.2 && f.swat <= 0) this.turn(f, 'back'); break; }
      case 'cross': p.stop(dt); if (f.t > 0.55) { if (d < 2.4 && h < 1.7 && on) { this.turn(f, 'watch'); break; } p.do('fist', 0.25); p.face(B.pos.x, B.pos.z, dt); } if (f.t > 3.2) this.turn(f, 'back'); break;
      case 'flee': if (f.t < 0.35) break; p.do('panic', 0.2); if (f.t > 6 || p.goTo(f.run.x, f.run.z, 3.5, dt, 0.6) < 0.7) this.turn(f, 'cower'); break;
      case 'cower': p.stop(dt); p.do('cower', 0.2); if (f.t > 4) this.turn(f, 'back'); break;
      case 'wash': case 'swim': { // down to the sea, a good splash, and home again
        const run = f.mood === 'wash'; if (f.t < 0.5 && run) break; const x = cl(p.pos.x * 0.96, -34, 34), z = shoreZ(x) - 6; p.wade = true; p.gaze = null;
        if (!f.wet) { p.do(run ? 'panic' : p.speed > 2 ? 'run' : 'walk', 0.2); if (p.goTo(x, z, run ? 3.6 : 2.5, dt, 0.5) < 0.6 || f.t > 22) { f.wet = 0.01; this.onEvent({ type: 'splash', at: p.pos }); } }
        else { const was = f.wet; f.wet += dt; p.stop(dt); p.do(run ? 'wipe' : 'stand', 0.3); if (Math.floor(f.wet / 1.3) !== Math.floor(was / 1.3)) this.onEvent({ type: 'splash', at: p.pos }); if (f.wet > 2) p.splat = p.splatHold = 0; if (f.wet > (run ? 6 : 8)) { this.turn(f, 'back'); f.wet = 0; f.next = rnd(24, 34); } } break; }
      case 'down': p.speed = 0; if (f.t > 3.4) this.turn(f, 'cross'); break;
      case 'wipe': p.stop(dt); p.do('wipe', 0.25); if (f.t > 1.8) { p.splat = 0; this.turn(f, 'cross'); if (f.mad >= 3) this.shout(f); } break;
      default: if (p.pos.y > 0) p.wade = false; this.goHome(f, dt, act);
    }
  }
  /** A warning, then a flip-flop. Returns true while the arm is busy. */
  private swat(f: Folk, d: number, h: number, dt: number) {
    const p = f.p, B = this.body; if (f.swat > 0) { p.stop(dt); if (f.swat > 1.0) p.face(B.pos.x, B.pos.z, dt, 9); f.swat -= dt; if (f.swat <= 0.97 && f.swat + dt > 0.97 && d < 1.65 && h < 1.85) this.hurt(B.pos.x - p.pos.x, B.pos.z - p.pos.z); return true; }
    if (f.t > 0.4 && d < 1.7 && h < 1.8 && this.phase === 'play' && !this.hidden && B.tumble <= 0) { p.stop(dt); f.swat = 1.35; p.redo('swat', 0.08); this.onEvent({ type: 'swat', at: p.pos }); return true; } return false;
  }
  get beakShown() { return this.beakT > 0 || (this.phase === 'play' && this.bag.length > 0); }
}
