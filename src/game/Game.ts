// The rules: steal, fly it home, gather a gang, carry off the cooler. Knows nothing about the page it runs on.
import * as THREE from 'three';
import { HumanRig } from '../people/HumanRig.ts';
import { Person } from '../people/Person.ts';
import { CAST, type Cast } from '../people/rig.ts';
import { GullBody } from '../gull/GullBody.ts';
import { ground, shoreZ, NEST, COOLER, CAGE } from '../world/layout.ts';
import { support, waterDepth, coolerDisc, moveCooler, pushOut, setFires, shade } from '../world/physics.ts';
import { LUNCHES, type Lunch } from './lunches.ts';
import { cl, sm, type Act } from '../people/poses.ts';

/** snacks you can hold, gulls in a gang, seconds to lift the cooler, times you may be hit, seconds to pull a present loose */
export const FULL = 3, GANG = 5, HEAVE = 5, LIVES = 3, TUG = 1.8, BREAK = 2.4, BROOD = 7;
/** follow: with you. swarm: on the lifeguard. scatter: gone off to calm down. haul: on the ropes. held: in a lifeguard's hands. caged: locked up. rescue: breaking you out. */
export interface Mate { state: 'follow' | 'swarm' | 'scatter' | 'haul' | 'held' | 'caged' | 'rescue'; t: number; back: number; /** the present that won it over; it wears it */ gift?: Kind }
const FOOD = ['chips', 'icecream', 'hotdog', 'donut', 'melon'] as const, LOOT = ['sunglasses', 'wallet', 'phone', 'camera', 'hat', 'radio'] as const;
export type Loot = (typeof LOOT)[number]; type Kind = (typeof FOOD)[number] | Loot;
export const isLoot = (k: string): k is Loot => (LOOT as readonly string[]).includes(k); const isFood = (k: string) => !isLoot(k);
interface Spot { x: number; z: number; pick: Kind[]; owner?: Cast; held?: boolean; heat: number; wait: number; n: number }
interface Item { kind: Kind; spot: Spot | null; pos: THREE.Vector3; vel: THREE.Vector3; loose: boolean; life: number; mesh: THREE.Mesh; bob: number; grace: number; /** shaken while you pull at it */ pull: number; /** its angry owner took it along */ by?: Folk; /** in a lifeguard's hand */ g?: Watch; /** rolling along on the wind, this way */ wind?: number }
interface Shot { kind: 'flipflop' | 'ball' | 'ring'; pos: THREE.Vector3; vel: THREE.Vector3; mesh: THREE.Mesh; live: boolean; life: number; spin: THREE.Vector3 }
interface Folk { who: Cast; p: Person; home: { x: number; z: number; yaw: number; act: Act }; sus: number; swat: number; /** wash: off to the sea to rinse. fetch: off to get a new snack. lost: looking about. flee: running from gulls. swim: gone for a dip. scold: telling a lifeguard off. */ mood: 'calm' | 'watch' | 'cross' | 'wipe' | 'down' | 'back' | 'wash' | 'fetch' | 'lost' | 'flee' | 'swim' | 'scold' | 'hunt'; /** droppings taken today, fading; and how red they are */ /** who she is telling off */ by?: Watch; mad: number; madT: number; red: number; /** seconds until the next swim */ next: number; wet: number; t: number; run: { x: number; z: number } }
export type GuardState = 'patrol' | 'chase' | 'throw' | 'grab' | 'slip' | 'whistle' | 'fist' | 'dazed' | 'swarmed' | 'carry';
/** One lifeguard: where they are, what mood they are in and how long until the next throw. */
export interface Watch { p: Person; home: { x: number; z: number }; state: GuardState; t: number; released: boolean; cool: number; sees: number; wary: number; goal: { x: number; z: number }; goalT: number; /** seconds of running because somebody called */ rush: number; /** Lena, on the way to her */ to: Folk | null; /** seconds of being chased off by her */ told: number; /** presents taken into safe keeping, and seconds until the next one comes out */ pack: Loot[]; hold: number }
export type GameEvent = { type: 'eat' | 'steal' | 'full' | 'splat' | 'chain' | 'hit' | 'miss' | 'anger' | 'drop' | 'empty' | 'end' | 'needair' | 'windup' | 'burst' | 'duck' | 'bank' | 'join' | 'ready' | 'call' | 'nogang' | 'heave' | 'slipback' | 'win' | 'noticed' | 'hands' | 'return' | 'feast' | 'swat' | 'away' | 'tug' | 'zzz' | 'splash' | 'nabbed' | 'jailed' | 'locked' | 'freed' | 'shout' | 'hunt' | 'gust' | 'dropped'; at?: THREE.Vector3; text?: string; n?: number };

/** moods in which Lena can be run into */
const UPSET = ['calm', 'watch', 'cross', 'back', 'wipe'];
/** snacks lie about; presents belong to people and are laid out anew every day */
const SPOTS: Omit<Spot, 'heat' | 'wait' | 'n'>[] = ([[-7.4, -1.4, 'donut', 'hotdog'], [0.4, -3.2, 'chips', 'hotdog'], [11, -0.25, 'melon', 'chips'], [13.2, -0.6, 'hotdog', 'icecream'], [5.4, 7.4, 'donut', 'chips'], [24.6, 8, 'donut', 'melon'], [-18.4, 7, 'melon', 'donut'], [-10.6, 4.2, 'chips', 'icecream'], [-32, 2.8, 'hotdog', 'chips'], [-30.6, -3, 'icecream', 'donut'], [34.6, 4, 'icecream', 'melon'], [29.6, -1.6, 'chips', 'hotdog']] as [number, number, Kind, Kind][]).map(([x, z, a, b]) => ({ x, z, pick: [a, b] }));
/** places to sit, each with a patch of sand for a belonging beside it */
const SEATS = [{ x: -4.5, z: -2.0, yaw: 3.5, px: -3.6, pz: -2.7 }, { x: -15.5, z: 8.8, yaw: 2.64, px: -14.6, pz: 9.9 }, { x: 0.2, z: 12.2, yaw: 2.95, px: -0.9, pz: 11.6 }, { x: 17.5, z: 1.7, yaw: 3.6, px: 16.6, pz: 2.5 }, { x: -34.3, z: 1.4, yaw: 2.84, px: -33.2, pz: 0.7 }, { x: 36.4, z: 2.6, yaw: 3.44, px: 35.3, pz: 2.0 }, { x: 22, z: 9.4, yaw: 3.64, px: 21, pz: 8.6 }], SEATED = { rosa: 'sit', bruno: 'lie', maya: 'sit', finn: 'hips', otto: 'sit', lena: 'sit' } as const;
type Bather = keyof typeof SEATED; const BATHERS = Object.keys(SEATED) as Bather[];
/** the present nobody minds, on the first day */
const GIFT = { x: 4.2, z: -1.75 };
const mix = <T>(l: readonly T[]) => { const o = l.slice(); for (let i = o.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [o[i], o[j]] = [o[j], o[i]]; } return o; };
/** one keeps the west half of the beach, the other the east */
const POSTS: [Cast, { x: number; z: number }, number][] = [['guard', { x: -16.9, z: -5.2 }, 1.4], ['nico', { x: 24.6, z: -3.4 }, -1.4]], HALF = 5, G = 9.5, rnd = (a: number, b: number) => a + Math.random() * (b - a), dist = (a: { x: number; z: number }, x: number, z: number) => Math.hypot(a.x - x, a.z - z);
const a = new THREE.Vector3(), b = new THREE.Vector3();

export class Game {
  phase: 'title' | 'play' | 'over' = 'title'; /** seconds played today */ time = 0; lives = LIVES; belly = 0; anger = 1; bag: Kind[] = [];
  tally = { food: 0, loot: 0, splats: 0, hits: 0 }; won = false; overT = 0;
  /** the five presents today's gulls ask for */ wants: Loot[] = []; /** what you are pulling at, 0 to 1 */ readonly tug = { it: null as Item | null, k: 0, beat: 0, cage: false };
  /** you, locked up: seconds since the last feather went (-1 when free), and since the gang came for you */ readonly jail = { t: -1, in: false, out: 0, used: false }; /** has a gull in hand */ carrier: Watch | null = null; private calls = 0; private cage = { box: null as unknown as THREE.Mesh, door: null as unknown as THREE.Mesh, open: 1 };
  /** one of yours behind bars */ get caged() { return this.mates.find((m) => m.state === 'caged'); }
  readonly mates: Mate[] = []; readonly cooler = { pos: new THREE.Vector3(COOLER.x, ground(COOLER.x, COOLER.z), COOLER.z), yaw: 0.35, tilt: 0, k: 0, lifting: false, mesh: null as unknown as THREE.Mesh }; private swarmFor = 0; /** the one your gang is on */ mobbed!: Person; private handsT = 0;
  get ready() { let n = 0; for (const m of this.mates) if (m.state === 'follow' || m.state === 'haul') n++; return n; }
  /** what to do next, for the pointer and the line of text at the top */
  get aimFor(): 'steal' | 'nest' | 'cooler' | 'wait' | 'heave' | 'free' | 'jail' { return this.jail.in ? 'jail' : this.cooler.lifting ? 'heave' : this.ready >= GANG ? 'cooler' : this.bag.length ? 'nest' : this.caged && (this.mates.length >= GANG || dist(this.body.pos, CAGE.x, CAGE.z) < 9) ? 'free' : this.mates.length >= GANG ? 'wait' : 'steal'; }
  readonly items: Item[] = []; readonly shots: Shot[] = []; readonly folk: Folk[] = []; readonly watch: Watch[] = [];
  /** the lifeguard on the nest's side, who eats the cooler if you lose */
  get guard() { return this.watch[0].p; } get guardState() { return this.watch[0].state; }
  /** seconds until the last of them loses sight of you */
  get sees() { return Math.max(...this.watch.map((w) => w.sees)); } set sees(v: number) { for (const w of this.watch) w.sees = v; }
  private set cool(v: number) { for (const w of this.watch) w.cool = v; }
  closest(x: number, z: number) { return this.watch.reduce((a, b) => (dist(b.p.pos, x, z) < dist(a.p.pos, x, z) ? b : a)); }
  /** someone saw what you did: only lifeguards within earshot come */
  private alert(t: number) { for (const w of this.watch) if (this.lunchNow.id === 'night' && this.anger < 3) { if (dist(w.p.pos, this.body.pos.x, this.body.pos.z) < 22) { w.goal = { x: this.body.pos.x, z: this.body.pos.z }; w.goalT = 9; } /* they heard something and come to shine a light on it */ } else if (this.anger === 3 || dist(w.p.pos, this.body.pos.x, this.body.pos.z) < 16) w.sees = Math.max(w.sees, t); }
  /** predicted landing of a dropping released now; lit when it would hit */
  readonly aim = { show: false, on: false, x: 0, y: 0, z: 0, hot: false };
  readonly splats: { x: number; y: number; z: number; yaw: number; s: number; t: number }[] = []; drops: { pos: THREE.Vector3; vel: THREE.Vector3; mesh: THREE.Mesh; target: Person | null }[] = [];
  onEvent: (e: GameEvent) => void = () => {};
  readonly group = new THREE.Group(); readonly beak = new THREE.Mesh();
  private rage = 0; private spots: Spot[] = []; private safe = 0; private fullT = 0; private quiet = 0; private beakT = 0; private clock = 0; private lastPos = new THREE.Vector3(); private gv = new THREE.Vector3(); private paddles: THREE.Mesh[] = [];
  readonly body: GullBody; private readonly geo: Record<string, THREE.BufferGeometry>; private readonly mat: THREE.Material; private readonly people: Record<Cast, HumanRig>;
  constructor(body: GullBody, people: Record<Cast, HumanRig>, geo: Record<string, THREE.BufferGeometry>, mat: THREE.Material) {
    this.body = body; this.people = people; this.geo = geo; this.mat = mat;
    for (const c of CAST) this.group.add(people[c].mesh);
    for (const [who, home, yaw] of POSTS) this.watch.push({ p: new Person(people[who], home.x, home.z, yaw, 1 + this.watch.length * 3), home, state: 'patrol', t: 0, released: false, cool: 2, sees: 0, wary: 0, goal: { ...home }, goalT: 0, rush: 0, to: null, told: 0, pack: [], hold: 0 });
    BATHERS.forEach((who, i) => { const q = SEATS[i], p = new Person(people[who], q.x, q.z, q.yaw, i * 2.3); p.do(SEATED[who]); this.folk.push({ who, p, home: { ...q, act: SEATED[who] }, mood: 'calm', sus: 0, swat: 0, t: 0, run: { x: 0, z: 0 }, next: 15, wet: 0, mad: 0, madT: 0, red: 0 }); const m = this.mesh('flipflop'); m.visible = false; this.paddles.push(m); });
    this.cooler.mesh = this.mesh('bigcooler'); this.cooler.pos.set(2.7, ground(2.7, 3.5), 3.5); this.cooler.yaw = 2.6; this.placeCooler(); // stands behind the bandit on the title screen
    this.cage.box = this.mesh('cage'); this.cage.door = this.mesh('cagedoor'); this.cage.box.position.set(CAGE.x, ground(CAGE.x, CAGE.z), CAGE.z); this.cage.box.add(this.cage.door); this.cage.door.position.set(-0.5, 0, 0.5);
    this.beak.material = mat; this.beak.visible = false; this.beak.layers.enable(1); this.group.add(this.beak);
    this.deal();
    this.lunch.geometry = geo.hotdog; this.lunch.material = mat; this.lunch.visible = false; this.group.add(this.lunch); this.lastPos.copy(body.pos);
  }
  private mesh(kind: string, layer = 2) { const m = new THREE.Mesh(this.geo[kind], this.mat); m.layers.enable(layer); this.group.add(m); return m; }
  private stock(s: Spot) { const kind = s.pick[s.n++ % s.pick.length], y = ground(s.x, s.z); this.items.push({ kind, spot: s, pos: new THREE.Vector3(s.x, y + 0.02, s.z), vel: new THREE.Vector3(), loose: false, life: 1e9, mesh: this.mesh(kind), bob: Math.random() * 6, grace: 0, pull: 0 }); }
  private loose(kind: Kind, from: THREE.Vector3, vx: number, vy: number, vz: number, life: number) { this.items.push({ kind, spot: null, pos: from.clone(), vel: new THREE.Vector3(vx, vy, vz), loose: true, life, mesh: this.mesh(kind), bob: 0, grace: 0.7, pull: 0 }); }

  /** first delivery ever: nobody bothers you */
  lesson = false; private aimAt: Item | null = null;
  person(who?: Cast) { return this.folk.find((f) => f.who === who); }
  /** Can it be pulled loose? Yes when its owner is asleep, flat on the sand or somewhere else. */
  free(it: Item) { if (it.by || it.g) return false; const f = it.spot && this.person(it.spot.owner); return !f || (f.mood === 'calm' && f.home.act === 'lie') || f.mood === 'down' || f.mood === 'scold' || dist(f.p.pos, it.spot!.x, it.spot!.z) > 3.2; }
  /** the present to go for: dropped ones first, then the nearest, without changing its mind all the time */
  get target(): Item | null {
    let best = 1e9, p: Item | null = null; for (const it of this.items) { if (isFood(it.kind)) continue; const shy = it.spot?.owner === 'maya' && !this.ready; const d = dist(this.body.pos, it.pos.x, it.pos.z) + (shy ? 500 : 0) - (it.loose ? 300 : 0) - (it === this.aimAt ? 9 : 0) - (it.spot?.owner && this.person(it.spot.owner)!.home.act !== 'lie' && this.free(it) ? 14 : 0); /* somebody just left: go now */ if (d < best) { best = d; p = it; } } return (this.aimAt = p);
  }
  /** where the pointer goes: the present, or a snack first when its owner needs a dropping */
  get mark(): { pos: THREE.Vector3; name: string } | null {
    const t = this.target; if (!t) return null; const f = this.person(t.spot?.owner), go = f && !this.free(t), asleep = f?.home.act === 'lie';
    if (((go && f.who === 'otto' && !asleep) || (t.g && !this.ready)) && this.belly < 1 && !this.drops.length) { let best = 1e9, s: Item | null = null; for (const it of this.items) { if (!isFood(it.kind) || it.spot?.held) continue; const d = dist(this.body.pos, it.pos.x, it.pos.z); if (d < best) { best = d; s = it; } } if (s) return { pos: s.pos, name: 'Snack' }; }
    if (t.g) return { pos: t.pos, name: 'Lifeguard' }; if (t.wind) return { pos: t.pos, name: 'Catch it' };
    if (go && f.who === 'rosa') { const s = this.items.find((q) => q.spot?.held); if (s) return { pos: s.pos, name: 'Her snack' }; }
    return { pos: t.pos, name: go ? f.who[0].toUpperCase() + f.who.slice(1) : 'Grab it' };
  }
  /** coolers these chicks have had: after the seventh they fly, and new eggs hatch */
  get meals() { return (this.day - 1) % BROOD; } get fledging() { return this.won && this.meals === BROOD - 1; }
  /** every day the lifeguards are a little quicker */
  day = 1; get pace() { return 1 + Math.min(5, this.day - 1) * 0.06; }
  /** Shuffle the beach: who sits where, who has what, and which presents the gulls ask for. */
  private deal() {
    const seats = mix(SEATS), loot = mix(LOOT), L = this.lunchNow; this.wants = loot.slice(0, GANG); this.aimAt = null;
    const named = L.from.filter((q): q is Bather => BATHERS.includes(q as Bather)), rest = mix(BATHERS.filter((q) => !named.includes(q)));
    for (const [i, f] of this.folk.entries()) f.home = { ...seats[i], act: L.id === 'siesta' ? 'lie' : L.id === 'storm' ? 'brace' : L.id === 'night' && f.who !== 'bruno' ? 'warm' : SEATED[f.who as Bather] };
    // after dark everyone sits by a small fire, on the side where the present is not
    this.fires = L.id !== 'night' ? [] : this.folk.map((f, i) => { const q = seats[i], w = Math.atan2(q.px - q.x, q.pz - q.z) - q.yaw, a = q.yaw - Math.sign(Math.sin(w)) * 0.35; return { x: q.x + Math.sin(a) * 1.5, z: q.z + Math.cos(a) * 1.5 }; }); setFires(this.fires); shade.open = !['night', 'storm', 'mist'].includes(L.id);
    this.spots = SPOTS.filter((s) => dist(COOLER, s.x, s.z) > 1.6).map((s) => ({ ...s, heat: 0, wait: 0, n: Math.floor(Math.random() * 2) })); const rosa = this.person('rosa')!; if (L.id !== 'siesta') this.spots.push({ x: rosa.home.x, z: rosa.home.z, pick: ['icecream', 'donut'], owner: 'rosa', held: true, heat: 0, wait: 0, n: 0 });
    for (const w of this.watch) w.pack = []; this.kept = {}; this.windT = 14; this.windDir = 1; let turn = 0;
    this.wants.forEach((k, i) => {
      const from = L.from[i]; if (from === 'guard') { this.kept[k] = 'guard'; this.watch[turn++ % this.watch.length].pack.push(k); return; }
      if (from === 'wind') { this.kept[k] = 'wind'; this.blow(k, -30 + i * 14 + rnd(-3, 3), rnd(0, 9)); return; }
      const who = from === 'gift' ? undefined : from === 'easy' ? rest.splice(rest.findIndex((q) => q !== 'maya' && q !== 'lena'), 1)[0] : from === 'any' ? rest.shift() : (from as Bather), f = this.person(who), q = f && seats[this.folk.indexOf(f)];
      this.spots.push({ x: q ? q.px : GIFT.x, z: q ? q.pz : GIFT.z, pick: [k], owner: f?.who, heat: 0, wait: 0, n: 0 });
    }); for (const s of this.spots) this.stock(s);
  }
  /** campfires */ fires: { x: number; z: number }[] = [];
  /** what makes this lunch different */ lunchNow: Lunch = LUNCHES[0];
  /** where a present goes back to when nobody picks it up */ private kept: Partial<Record<Kind, 'guard' | 'wind'>> = {}; private windT = 14; /** which way it blows */ windDir = 1;
  private blow(kind: Loot, x: number, z: number) { this.loose(kind, a.set(x, ground(x, z) + 0.5, z), 0, 0, 0, 1e9); const it = this.items[this.items.length - 1]; it.wind = rnd(0.85, 1.15); it.grace = 0; }
  /** Knock a lifeguard down and he lets go of what he is holding. */
  private letGo(w: Watch) { for (const it of this.items) if (it.g === w) { it.g = undefined; it.loose = true; it.life = 18; it.grace = 0.5; w.hold = 9; w.pack.splice(w.pack.indexOf(it.kind as Loot), 1); const q = Math.random() * 6.28; it.vel.set(Math.cos(q) * 1.7, 2.8, Math.sin(q) * 1.7); this.onEvent({ type: 'dropped', at: it.pos }); } }
  start(day = 1, lunch?: Lunch) {
    this.day = day; this.lunchNow = lunch ?? LUNCHES[this.meals]; moveCooler(this.lunchNow.cooler[0], this.lunchNow.cooler[1]); this.feast = 0; this.phase = 'play'; this.time = 0; this.lives = LIVES; this.belly = 0; this.anger = 1; this.rage = 0; this.bag.length = 0; this.cool = 3; this.sees = 0; this.quiet = 0; this.tally = { food: 0, loot: 0, splats: 0, hits: 0 }; this.safe = 0; this.beakT = 0; this.tug.it = null; this.tug.k = 0; this.mobT = 0; this.calls = 0; this.carrier = null; Object.assign(this.jail, { t: -1, in: false, out: 0, used: false }); this.body.held = null; this.won = false; this.overT = 0; this.mates.length = 0; const c = this.cooler; c.k = c.tilt = 0; c.lifting = false; c.pos.set(COOLER.x, ground(COOLER.x, COOLER.z), COOLER.z); c.yaw = this.lunchNow.cooler[2]; coolerDisc.r = COOLER.r; this.placeCooler(); this.beak.visible = false; this.lunch.visible = false;
    for (const i of this.items.splice(0)) this.group.remove(i.mesh); for (const s of this.shots.splice(0)) this.group.remove(s.mesh); for (const d of this.drops.splice(0)) this.group.remove(d.mesh); this.splats.length = 0; this.deal();
    for (const w of this.watch) { w.p.lift = 0; w.p.pos.set(w.home.x, ground(w.home.x, w.home.z), w.home.z); w.p.splat = w.p.speed = 0; w.wary = w.goalT = w.rush = w.told = 0; w.to = null; w.hold = 0; this.set(w, 'patrol'); w.p.do('stand'); }
    for (const f of this.folk) { f.p.pos.set(f.home.x, ground(f.home.x, f.home.z), f.home.z); f.p.yaw = f.home.yaw; f.p.splat = 0; f.p.wade = false; f.mood = 'calm'; f.sus = f.swat = f.mad = f.red = 0; f.next = rnd(12, 20); f.p.speed = 0; f.p.do(f.home.act); }
  }
  private readonly lunch = new THREE.Mesh();
  private placeCooler() { const c = this.cooler; c.mesh.position.copy(c.pos); c.mesh.rotation.set(c.tilt, c.yaw, c.tilt * 0.6); c.mesh.updateMatrixWorld(); }
  private set(w: Watch, s: GuardState) { if (w === this.carrier && s !== 'carry') { this.carrier = null; for (const m of this.mates) if (m.state === 'held') { m.state = 'scatter'; m.t = 0; m.back = 3; this.onEvent({ type: 'freed', at: w.p.pos, text: 'dropped' }); } } if (s === 'slip' || s === 'swarmed') this.letGo(w); w.state = s; w.t = 0; w.released = false; }
  /** 0 to 1: how close he is to the next mood */
  get hot() { return cl(this.rage); }

  /** The call button: everyone who is with you mobs the nearest lifeguard, or Maya if she is close, then needs time to regroup. */
  call() {
    if (this.jail.in) { if (!this.jail.out) { this.jail.out = 0.01; for (const q of this.mates) if (q.state !== 'caged' && q.state !== 'held') { q.state = 'rescue'; q.t = 0; } this.onEvent({ type: 'call', n: 3, at: this.body.pos, text: 'me' }); } return; }
    if (this.phase !== 'play' || this.cooler.lifting || this.jail.t >= 0) return; const n = this.ready, B = this.body.pos; if (!n) { this.onEvent({ type: 'nogang', n: this.mates.length }); return; } if (this.mobT > 0) return;
    const w = this.closest(B.x, B.z), m = this.person('maya')!, shy = ['calm', 'watch', 'cross', 'back', 'wipe'].includes(m.mood) && dist(m.p.pos, B.x, B.z) < 13 && !(w.sees > 0 && dist(w.p.pos, B.x, B.z) < 6); if (!shy && w.state === 'slip') return;
    let i = 0; for (const q of this.mates) if (q.state === 'follow') { q.state = 'swarm'; q.t = 0; q.back = 7 + i++ * 1.5; }
    if (shy) { this.mobbed = m.p; this.mobT = 7; m.mood = 'flee'; m.t = m.swat = 0; const s = m.home.x > 0 ? -1 : 1; m.run = { x: m.home.x + s * 20, z: cl(m.home.z + 3, -4, 14) }; m.p.do('gasp', 0.15); this.onEvent({ type: 'away', at: m.p.pos, text: 'maya' }); }
    else { this.mobbed = w.p; this.calls++; this.mobT = this.swarmFor = 3 + n * 0.8; this.set(w, 'swarmed'); w.p.redo('panic', 0.15); } this.onEvent({ type: 'call', n, at: B, text: shy ? 'maya' : 'guard' });
  }
  private mobT = 0;
  /** A present only counts once it is in the nest, and the nest is only reachable by air. */
  private bank() {
    const B = this.body, gift = this.bag[0]; if (!gift || B.pos.y < NEST.y - 0.25 || dist(B.pos, NEST.x, NEST.z) > 1.7) return; this.bag.length = 0; this.tally.loot++; this.beakT = 0; if (this.lesson) { this.lesson = false; this.cool = 4; } a.set(NEST.x, NEST.y + 0.4, NEST.z); this.lives = Math.min(LIVES, this.lives + 1); this.onEvent({ type: 'bank', at: a, n: 1 });
    if (this.mates.length < GANG) { this.mates.push({ state: 'follow', t: 0, back: 0, gift }); this.onEvent({ type: 'join', at: a, n: this.mates.length }); } if (this.ready === GANG) this.onEvent({ type: 'ready' });
  }
  private gang(dt: number) {
    this.mobT -= dt; for (const m of this.mates) { m.t += dt; if (m.state === 'swarm' && this.mobT <= 0) { m.state = 'scatter'; m.t = 0; } if (m.state === 'scatter' && m.t > m.back) { m.state = 'follow'; m.t = 0; this.onEvent({ type: 'return' }); if (this.ready === GANG) this.onEvent({ type: 'ready' }); } }
    const c = this.cooler, near = dist(this.body.pos, c.pos.x, c.pos.z) < (c.lifting ? 4.2 : 2.3);
    if (!c.lifting && near && this.ready >= GANG && this.body.tumble < 0.1) { c.lifting = true; for (const m of this.mates) { m.state = 'haul'; m.t = 0; } this.sees = 9; this.onEvent({ type: 'heave', at: c.pos }); }
    if (c.lifting) { c.k += near && this.body.tumble < 0.3 ? dt / HEAVE : -dt * 0.06; this.sees = Math.max(this.sees, 2); if (c.k >= 1) { this.win(); return; } if (c.k <= 0 && !near) { c.lifting = false; for (const m of this.mates) m.state = 'follow'; } c.k = Math.max(0, c.k); }
    const s = Math.sin(this.clock * 17) * (c.lifting ? 1 : 0); c.tilt += ((c.lifting ? s * 0.05 * (0.4 + c.k) : 0) - c.tilt) * Math.min(1, dt * 14); c.pos.y = ground(COOLER.x, COOLER.z) + (c.lifting ? Math.max(0, c.k - 0.25) * 0.55 + Math.abs(s) * 0.04 : 0); this.placeCooler();
  }
  private win() { this.won = true; this.phase = 'over'; this.overT = 0; this.aim.on = this.aim.show = false; this.bag.length = 0; coolerDisc.r = 0; this.feast = 0; this.body.launch(); this.body.pilot = NEST.y + 4.4; this.onEvent({ type: 'win', at: this.cooler.pos }); this.onEvent({ type: 'end' }); }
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
    if (play) { this.time += dt; if (this.lesson) { this.cool = 99; this.sees = 0; this.rage = 0; } }
    this.safe -= dt; this.fullT -= dt; this.quiet -= dt; this.beakT -= dt; B.load = play ? Math.min(1, this.belly * 0.2 + this.bag.length * 0.25) : 0; this.handsT -= dt; B.lure = null; if (play && B.landing) { let best = 2.6; for (const it of this.items) { if (it.grace > 0 || (isFood(it.kind) ? this.belly >= FULL : this.bag.length || !this.free(it))) continue; const d = dist(B.pos, it.pos.x, it.pos.z); if (d < best) { best = d; B.lure = it.pos; } } }
    if (this.phase === 'play') { this.takeAim(); if (this.jail.t < 0) { this.grab(); this.pull(dt); this.bank(); } else this.locked(dt); this.gang(dt); } else if (this.phase === 'over') this.aftermath(dt); this.stocks(dt); this.moveItems(dt); this.temper(dt); for (const w of this.watch) this.guardThink(w, dt); this.apart(dt); for (const f of this.folk) this.folkThink(f, dt); for (const p of this.everyone()) p.update(dt); this.holdings(dt); this.moveShots(dt); this.moveDrops(dt); if (this.beakT <= 0 && this.bag.length) this.beak.geometry = this.geo[this.bag[0]];
    { const c = this.cage, shut = this.jail.in || !!this.caged, shake = this.tug.cage || this.jail.out > 1.2; c.open += ((shut ? 0 : 1) - c.open) * Math.min(1, dt * 9); c.door.rotation.y = -c.open * 1.9 + (shake ? Math.sin(this.clock * 34) * 0.06 : 0); c.box.rotation.z = shake ? Math.sin(this.clock * 27) * 0.02 : 0; }
    if (this.lunchNow.id === 'storm' || this.lunchNow.id === 'feast') { if ((this.windT -= dt) < 0) { this.windT = rnd(13, 19); this.windDir *= -1; this.onEvent({ type: 'gust' }); } }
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
      const it = this.items[i]; if (it.g || (it.wind && this.clock < 6 && B.speed < 0.5)) continue; const hers = !!it.spot?.held; /* a snack in the hand is easy to snatch, even on a full belly */ if (it.grace > 0 || B.tumble > 0.2 || Math.hypot(it.pos.x - bx, it.pos.z - bz) > (hers || it.wind ? 1.4 : reach)) continue; const dy = it.pos.y - B.pos.y; if (dy > (hers ? 1.6 : 1.0) || dy < (hers ? -2.6 : -0.75)) continue;
      if (isFood(it.kind) && !hers && this.belly >= FULL) { if (this.fullT <= 0) { this.fullT = 2.5; this.onEvent({ type: 'full', at: it.pos }); } continue; }
      if (!isFood(it.kind) && !it.loose) continue; // those need pulling
      if (!isFood(it.kind) && this.bag.length) { this.full2(it); continue; }
      const s = it.spot; this.take(it); if (isFood(it.kind)) { this.beak.geometry = this.geo[it.kind]; this.beakT = 0.45; this.belly = Math.min(FULL, this.belly + 1); this.tally.food++; this.onEvent({ type: 'eat', at: it.pos }); }
      if (!s || this.lesson) continue; s.heat += 0.5; s.wait = 15; const f = s.held && this.person(s.owner);
      if (f) { if (['calm', 'watch', 'cross', 'back'].includes(f.mood)) { f.mood = 'fetch'; f.t = f.sus = f.swat = 0; f.p.do('gasp', 0.2); { const q = f.home, r = Math.hypot(COOLER.x - q.x, COOLER.z - q.z), k = Math.min(13, r - 1.8) / r; f.run = r > 9 ? { x: q.x + (COOLER.x - q.x) * k, z: q.z + (COOLER.z - q.z) * k } : { x: q.x + (q.x > COOLER.x ? 12 : -12), z: 5 }; } this.onEvent({ type: 'away', at: f.p.pos, text: f.who }); } }
      else for (const q of this.folk) if (q.mood === 'calm' && q.home.act !== 'lie' && dist(q.p.pos, it.pos.x, it.pos.z) < 2.6) { q.mood = 'cross'; q.t = 0; q.p.do('gasp', 0.28); }
    }
  }
  private full2(it: Item) { if (this.handsT <= 0) { this.handsT = 3; this.onEvent({ type: 'hands', at: it.pos }); } }
  private take(it: Item) { this.items.splice(this.items.indexOf(it), 1); this.group.remove(it.mesh); if (isLoot(it.kind)) { this.bag.push(it.kind); this.onEvent({ type: 'steal', at: it.pos, text: it.kind }); } }
  /** Stand by a present whose owner is away and tug until it comes loose. */
  private pull(dt: number) {
    const B = this.body, T = this.tug, mate = this.caged; T.cage = false;
    if (mate && B.mode === 'ground' && B.tumble < 0.2 && dist(B.pos, CAGE.x, CAGE.z) < 1.4) { // rattle the door until it gives
      if (T.it) { T.it = null; T.k = 0; } T.cage = true; T.k += dt / BREAK; T.beat -= dt; if (T.beat <= 0) { T.beat = 0.45; this.onEvent({ type: 'tug', at: this.cage.box.position }); } if (T.k < 1) return; T.k = 0; T.cage = false; mate.state = 'follow'; mate.t = 0; this.anger3(0.1); this.alert(6); this.onEvent({ type: 'freed', at: this.cage.box.position, text: 'gull' }); if (this.ready === GANG) this.onEvent({ type: 'ready' }); return;
    }
    let near: Item | null = null, best = 1; if (B.mode === 'ground' && B.tumble < 0.2) for (const it of this.items) { if (isFood(it.kind) || it.loose) continue; const d = dist(B.pos, it.pos.x, it.pos.z); if (d < best) { best = d; near = it; } }
    if (near && this.bag.length) { this.full2(near); near = null; } if (near && !this.free(near)) near = null; for (const it of this.items) it.pull = 0;
    if (!near) { T.k = Math.max(0, T.k - dt); if (!T.k) T.it = null; return; } if (near !== T.it) { T.it = near; T.k = 0; T.beat = 0; } T.k += dt / TUG; near.pull = 1; T.beat -= dt; if (T.beat <= 0) { T.beat = 0.45; this.onEvent({ type: 'tug', at: near.pos }); } if (T.k < 1) return;
    const s = near.spot!; T.it = null; T.k = 0; this.take(near); s.heat += 1; if (this.lesson) return; this.anger3(0.12); this.alert(6); const f = this.person(s.owner); if (f && f.mood === 'calm') { f.mood = 'cross'; f.t = -0.7; f.p.do('gasp', 0.3); }
  }
  /** Out of feathers: into the cage, until your gang breaks the door open. Works once a day. */
  private locked(dt: number) {
    const J = this.jail, B = this.body; J.t += dt; this.safe = 1; if (!J.in) { if (J.t < 0.9) return; J.in = true; B.held = new THREE.Vector3(CAGE.x + (this.caged ? 0.2 : 0), ground(CAGE.x, CAGE.z) + 0.06, CAGE.z); B.pos.copy(B.held); B.prev.copy(B.held); B.yaw = B.prevYaw = Math.PI; this.lastPos.copy(B.pos); for (const w of this.watch) { if (w !== this.carrier && w.state !== 'slip') this.set(w, 'patrol'); w.cool = 5; } this.onEvent({ type: 'locked', at: B.pos }); return; }
    if (!J.out) return; const was = J.out; J.out += dt; if (J.out > 1.2 && Math.floor(J.out / 0.45) !== Math.floor(was / 0.45)) this.onEvent({ type: 'tug', at: this.cage.box.position, text: 'gang' }); if (J.out < 4.4) return;
    J.t = -1; J.in = false; J.out = 0; J.used = true; B.held = null; B.pos.z = CAGE.z + 0.95; B.pos.y = ground(B.pos.x, B.pos.z); B.prev.copy(B.pos); this.lastPos.copy(B.pos); B.launch(); this.lives = 1; this.safe = 3.5; for (const m of this.mates) if (m.state === 'rescue' || m.state === 'caged') { m.state = 'follow'; m.t = 0; } this.onEvent({ type: 'freed', at: B.pos, text: 'me' }); if (this.ready === GANG) this.onEvent({ type: 'ready' });
  }
  /** Somebody shouts for a lifeguard: the nearest one comes running. */
  private shout(f: Folk) {
    if (f.who === 'lena') { // he runs to her and cannot stop in time
      if (this.watch.some((q) => q.to)) return; const near = (l: Watch[]) => l.reduce<Watch | null>((m, q) => (!m || dist(q.p.pos, f.p.pos.x, f.p.pos.z) < dist(m.p.pos, f.p.pos.x, f.p.pos.z) ? q : m), null), w = near(this.watch.filter((q) => !['carry', 'slip', 'swarmed'].includes(q.state))) ?? near(this.watch.filter((q) => q.state !== 'carry')); if (!w) return;
      w.to = f; w.rush = 30; this.onEvent({ type: 'shout', at: f.p.head(a), text: f.who }); return;
    }
    const w = this.closest(f.p.pos.x, f.p.pos.z); if (w.state === 'carry') return; w.sees = 14; w.rush = 14; w.cool = Math.max(w.cool, 2.6); this.onEvent({ type: 'shout', at: f.p.head(a), text: f.who }); }
  private anger3(k: number) { this.rage += k; }
  /** Hit by something, or swiped: no game over, but you drop everything you carry. */
  private hurt(dx: number, dz: number) {
    const B = this.body; if (this.safe > 0 || this.phase !== 'play') return; this.safe = 2.4; this.tally.hits++; this.tug.k = 0; B.hit(dx, dz); a.copy(B.pos).setY(B.pos.y + 0.4); let n = 0;
    if (this.cooler.lifting) this.cooler.k = Math.max(0, this.cooler.k - 0.15); else this.lives--; // your gang shields you while they lift
    while (this.bag.length) { const kind = this.bag.pop()!; n++; const q = Math.random() * 6.28; this.loose(kind, a, Math.cos(q) * 1.8, 2.6, Math.sin(q) * 1.8, 14); }
    this.onEvent({ type: 'hit', at: a, n }); this.beakT = 0; if (this.lives <= 0 && !this.jail.used && this.mates.some((m) => m.state !== 'caged' && m.state !== 'held')) { this.jail.t = 0; this.jail.out = 0; this.aim.on = this.aim.show = false; } else if (this.lives <= 0) { this.phase = 'over'; this.overT = 0; this.aim.on = this.aim.show = false; this.onEvent({ type: 'end' }); }
  }
  private stocks(dt: number) { for (const s of this.spots) { s.heat = Math.max(0, s.heat - dt * 0.012); if (s.held && this.person(s.owner)!.mood === 'calm') s.wait = Math.min(s.wait, 0.5); if (s.wait > 0 && this.phase === 'play' && (s.wait -= dt) <= 0) { if (s.held ? this.person(s.owner)!.mood !== 'calm' : isFood(s.pick[0]) && dist(this.body.pos, s.x, s.z) < 3) s.wait = 1; else this.stock(s); } } }
  private moveItems(dt: number) {
    for (let i = this.items.length - 1; i >= 0; i--) { const it = this.items[i], m = it.mesh; it.grace -= dt; it.bob += dt; it.life -= dt;
      if (it.wind) { // tumbling along the sand in hops
        const gust = 0.75 + 0.45 * Math.sin(this.clock * 1.3 + it.wind * 20), v = 3.3 * it.wind * gust * this.windDir * (this.phase === 'play' ? 1 : 0.4), k = Math.min(1, dt * 2); it.vel.x += (v - it.vel.x) * k; it.vel.z += ((5 + 4.5 * Math.sin(it.wind * 40 + this.clock * 0.23) - it.pos.z) * 0.35 - it.vel.z) * k; it.vel.y -= 5 * dt; it.pos.addScaledVector(it.vel, dt); if (Math.abs(it.pos.x) > 36) it.pos.x -= Math.sign(it.pos.x) * Math.min(dt * 4, Math.abs(it.pos.x) - 36); pushOut(it.pos, 0.25);
        const g = ground(it.pos.x, it.pos.z) + 0.1; if (it.pos.y < g) { it.pos.y = g; it.vel.y = 0.9 + Math.abs(Math.sin(it.bob * 3)) * 0.9; }
      } else if (it.loose) { it.vel.y -= G * dt; it.pos.addScaledVector(it.vel, dt); const g = Math.max(ground(it.pos.x, it.pos.z), -0.05) + 0.02; if (it.pos.y < g) { it.pos.y = g; it.vel.y = Math.abs(it.vel.y) * 0.35; it.vel.x *= 0.5; it.vel.z *= 0.5; if (it.vel.y < 0.5) it.vel.set(0, 0, 0); } }
      const near = dist(this.body.pos, it.pos.x, it.pos.z) < 3.5 && this.phase === 'play' ? 1 : 0; m.position.copy(it.pos); m.position.y += near * Math.abs(Math.sin(it.bob * 4)) * 0.05; m.rotation.set(it.kind === 'sunglasses' ? 0 : 0.12, it.bob * 0 + i * 1.7, 0); m.scale.setScalar(1.25 * sm(0, 0.6, it.life) * (it.life < 3 && Math.sin(it.life * 18) > 0.3 ? 0.8 : 1)); if (it.wind) m.rotation.set(it.bob * 2.2, i * 1.7, it.bob * -4.2 * this.windDir); if (it.pull) { const w = it.bob * 26, d = Math.max(0.1, dist(this.body.pos, it.pos.x, it.pos.z)), k = 0.05 * Math.max(0, Math.sin(it.bob * 7)); m.rotation.z += Math.sin(w) * 0.12; m.position.x += ((this.body.pos.x - it.pos.x) / d) * k; m.position.z += ((this.body.pos.z - it.pos.z) / d) * k; m.position.y += k * 0.6; } if (it.life <= 0) { if (isLoot(it.kind)) { const home = this.kept[it.kind]; if (home === 'wind') this.blow(it.kind, it.pos.x, it.pos.z); else if (home) { const w = this.closest(it.pos.x, it.pos.z); w.pack.push(it.kind); w.hold = 0.5; } const s = home ? undefined : this.spots.find((q) => q.pick[0] === it.kind); if (s) s.wait = 0.1; } /* back to its owner */ this.items.splice(i, 1); this.group.remove(m); } }
  }
  private owner(s: Spot | null) { return s?.held ? this.folk.find((f) => f.who === s.owner) : undefined; }
  /** Snacks in people's hands move with the hand. */
  private holdings(dt: number) {
    for (const w of this.watch) if (w.pack.length && (w.hold -= dt) <= 0 && w.state !== 'slip' && w.state !== 'swarmed' && w.state !== 'carry' && !this.items.some((q) => q.g === w)) this.items.push({ kind: w.pack[0], spot: null, pos: new THREE.Vector3(), vel: new THREE.Vector3(), loose: false, life: 1e9, mesh: this.mesh(w.pack[0]), bob: 0, grace: 0, pull: 0, g: w });
    for (const it of this.items) { if (it.g) { it.g.p.hand(it.pos, 'L'); it.mesh.position.copy(it.pos); it.mesh.scale.setScalar(1.35); it.mesh.rotation.set(0.3, it.g.p.yaw, 0.2); continue; } if (it.by) { it.by.p.hand(it.pos, 'L'); it.mesh.position.copy(it.pos); it.mesh.rotation.set(0.3, it.by.p.yaw, 0.2); continue; } const f = this.owner(it.spot); if (!f) continue; if (!['calm', 'watch', 'cross', 'wipe', 'back'].includes(f.mood)) { it.spot!.wait = 14; it.spot = null; it.loose = true; it.life = 12; it.vel.set(rnd(-1.5, 1.5), 2.5, rnd(-1.5, 1.5)); continue; } f.p.hand(it.pos, f.mood === 'watch' ? 'L' : 'R'); it.mesh.position.copy(it.pos); it.mesh.scale.setScalar(1.05); it.mesh.rotation.set(0.2, f.p.yaw, 0); }
  }

  // ---------- the lifeguards ----------
  /** Their mood is shared: whoever is nearest blows the whistle, and both hear it. */
  private temper(dt: number) {
    if (this.phase !== 'play') return; this.rage = Math.max(0, this.rage - dt * 0.008); const want = this.cooler.lifting ? 3 : this.rage >= 0.5 ? 2 : 1; if (want < this.anger && (this.anger === 3 || this.rage < 0.25)) { this.anger = want; this.onEvent({ type: 'anger', n: want }); } /* they calm down if you let them */ if (want <= this.anger) return;
    const w = this.closest(this.body.pos.x, this.body.pos.z); if (['slip', 'throw', 'dazed', 'swarmed', 'carry'].includes(w.state)) return;
    this.anger = want; this.set(w, 'whistle'); w.p.redo('whistle'); if (want === 3) this.sees = 9; else this.alert(9); this.onEvent({ type: 'anger', n: want, at: w.p.pos });
  }
  /** Two people never stand in the same spot. */
  private apart(dt: number) { const [m, n] = this.watch; if (!n) return; const p = m.p.pos, q = n.p.pos, d = dist(p, q.x, q.z); if (d > 1.1 || d < 1e-3) return; const k = Math.min(1.1 - d, dt * 1.5) / 2 / d, x = (p.x - q.x) * k, z = (p.z - q.z) * k; if (!m.p.lift) { p.x += x; p.z += z; } q.x -= x; q.z -= z; }
  /** After dark they see what their torch shows, and nothing else. */
  inBeam(w: Watch) { const g = w.p, B = this.body.pos, d = dist(g.pos, B.x, B.z), e = Math.atan2(B.x - g.pos.x, B.z - g.pos.z) - g.yaw; return d < 9 && B.y - g.pos.y < 4.5 && (d < 0.9 || Math.abs(Math.atan2(Math.sin(e), Math.cos(e))) < 0.46); }
  private guardThink(w: Watch, dt: number) {
    const g = w.p, B = this.body, d = dist(g.pos, B.pos.x, B.pos.z), h = B.pos.y - g.pos.y; w.t += dt; w.cool -= dt; w.wary -= dt; w.sees = Math.max(0, w.sees - dt);
    if (this.phase === 'over' && (this.won || this.guard.lift > 0) && w.state !== 'slip') return; if (this.phase !== 'play') { if (w.state !== 'slip') { g.stop(dt); g.do(this.phase === 'over' ? 'fist' : 'hips', 0.4); g.gaze = B.pos; if (this.phase === 'over') g.face(B.pos.x, B.pos.z, dt); } else if (w.t > 4) this.set(w, 'patrol'); return; }
    const L = this.anger - 1, speed = Math.max([1.75, 3.05, 4.1][L], (w.rush -= dt) > 0 ? 3.6 : 0) * this.pace, gap = [4.4, 2.9, 1.6][L] / this.pace; if (L === 2) w.sees = 9; const busy = this.bag.length > 0 || this.tug.k > 0; /* just flying about is no crime, unless you get in their face */ const id = this.lunchNow.id, haze = id === 'mist' ? 0.55 : 1; if (id === 'mist' && d > 9 && L < 2) w.sees = Math.max(0, w.sees - dt * 3); if (id === 'night' && L < 2 ? this.inBeam(w) : d < [(busy ? 8 : h < 4 ? 4 : 0) * haze, (busy || h < 4 ? 9 : 0) * haze, 200][L]) { if (w.sees <= 0) w.cool = Math.max(w.cool, 2.6); w.sees = Math.max(w.sees, 2.5); }
    if (this.jail.in) w.sees = 0; // you are where they want you
    if (w.to && (w.rush <= 0 || !UPSET.includes(w.to.mood))) w.to = null; w.told -= dt; if (w.told > 0) w.sees = 0;
    g.gaze = w.to ? w.to.p.pos : w.told > 0 ? null : w.sees > 0 || d < 9 ? B.pos : null;
    switch (w.state) {
      case 'whistle': g.stop(dt); g.face(B.pos.x, B.pos.z, dt); if (w.t > 1.05) this.set(w, 'chase'); break;
      case 'slip': g.speed = 0; if (w.told > 0) { if (w.t > 2.4) this.set(w, 'patrol'); } else if (w.t > 4) { this.set(w, 'chase'); w.sees = 8; w.cool = 1; w.wary = 4.5; } break;
      case 'swarmed': { g.do('panic', 0.15); const q = w.t * 2.3; g.goTo(g.pos.x + Math.sin(q) * 2, g.pos.z + Math.cos(q) * 2, 1.1, dt); if (w.t > this.swarmFor) { const got = this.calls > 1 && !this.carrier && !this.caged && this.jail.t < 0 && Math.random() < 0.45 ? this.mates.find((m) => m.state === 'scatter' || m.state === 'swarm') : null; if (got) { got.state = 'held'; got.t = 0; this.set(w, 'carry'); this.carrier = w; g.redo('grab', 0.1); this.onEvent({ type: 'nabbed', at: g.pos }); } else { this.set(w, 'chase'); w.cool = 1.2; } } break; }
      case 'carry': { // off to the cage; make them drop it on the way
        if (w.t < 0.5) { g.stop(dt); break; } g.gaze = null; g.do('carry', 0.25); if (g.goTo(CAGE.x, CAGE.z + 1.1, 2.3, dt, 0.35) > 0.45 && w.t < 45) break;
        this.carrier = null; for (const m of this.mates) if (m.state === 'held') { m.state = 'caged'; m.t = 0; } this.set(w, 'chase'); w.cool = 2; g.redo('hips', 0.2); this.onEvent({ type: 'jailed', at: this.cage.box.position }); break; }
      case 'dazed': g.speed = 0; if (w.t > 1.5) this.set(w, 'chase'); break;
      case 'fist': g.stop(dt); g.face(B.pos.x, B.pos.z, dt); if (w.t > 1.5) this.set(w, 'chase'); break;
      case 'grab': g.stop(dt); if (!w.released && w.t > 0.24) { w.released = true; if (d < 1.25 && h < 1.3) this.hurt(B.pos.x - g.pos.x, B.pos.z - g.pos.z); } if (w.t > 0.85) { this.set(w, 'chase'); w.cool = Math.max(w.cool, 0.7); } break;
      case 'throw': g.stop(dt); if (w.t < 0.55) g.face(B.pos.x, B.pos.z, dt, 8); if (!w.released && w.t > 0.62) { w.released = true; this.throwAt(w, L); } if (w.t > 1.25) { this.set(w, 'chase'); w.cool = gap * rnd(0.85, 1.25); } break;
      case 'patrol': case 'chase': {
        if (this.lesson) { if (dist(g.pos, w.home.x, w.home.z) > 0.6) { g.goTo(w.home.x, w.home.z, speed, dt); g.do('walk'); } else { g.stop(dt); g.do('search', 0.3); } break; }
        if (w.to) { g.goTo(w.to.p.pos.x, w.to.p.pos.z, 5, dt, 0.2); g.do('run'); break; }
        if (w.told > 0) { if (dist(g.pos, w.goal.x, w.goal.z) > 1) { g.goTo(w.goal.x, w.goal.z, 2, dt); g.do('walk'); } else { g.stop(dt); g.do('panic', 0.3); } break; }
        if (w.sees <= 0) { // wander, but keep drifting back to whatever you rob most
          w.goalT -= dt; if (w.goalT <= 0 || dist(g.pos, w.goal.x, w.goal.z) < 1.2) { if (w.goalT <= 0) { let best = -1; for (const s of this.spots) { const k = s.heat * 1.4 + Math.random() - dist(g.pos, s.x, s.z) * 0.02 - ((s.x > HALF) === (w === this.watch[1]) || this.watch.length < 2 ? 0 : 3); if (k > best) { best = k; w.goal = { x: s.x + rnd(-0.8, 0.8), z: s.z + 1.1 }; } } w.goalT = rnd(6, 10); } g.stop(dt); g.do('search', 0.3); } else { g.goTo(w.goal.x, w.goal.z, speed * 0.85, dt); g.do(speed > 2.4 ? 'run' : 'walk'); }
          break;
        }
        const grounded = h < 0.9; if (grounded && d < 1.35 && w.cool < 1.2) { this.set(w, 'grab'); g.redo('grab'); break; }
        if (w.cool <= 0 && d < 13 * haze && d > 1.8) { if (h > 7.2) { this.set(w, 'fist'); g.redo('fist', 0.2); w.cool = 2; } else { this.set(w, 'throw'); g.redo('throw', 0.12); this.onEvent({ type: 'windup', at: g.pos }); for (const o of this.watch) if (o !== w) o.cool = Math.max(o.cool, 0.9); /* never two at once */ } break; }
        const stand = grounded ? 0.7 : 4.2; if (!grounded && d < 2.6 && w.cool < 0.8) { const q = d > 0.3 ? Math.atan2(g.pos.x - B.pos.x, g.pos.z - B.pos.z) : g.yaw; g.goTo(g.pos.x + Math.sin(q) * 3, g.pos.z + Math.cos(q) * 3, speed, dt); g.do(g.speed > 2.3 ? 'run' : 'walk'); /* right overhead: step out for a clear throw */ } else if (d > stand) { g.goTo(B.pos.x, B.pos.z, speed, dt, 0.4); g.do(g.speed > 2.3 ? 'run' : 'walk'); } else { g.stop(dt); g.face(B.pos.x, B.pos.z, dt); g.do('fist', 0.25); }
      }
    }
    // Lena will not move for anyone: run into her and both of you go down
    if (g.speed > 0.8 && (w.sees > 0 || w.to) && (w.state === 'chase' || w.state === 'patrol' || w.state === 'carry')) for (const f of this.folk) if (f.who === 'lena' && f.home.act !== 'lie' && UPSET.includes(f.mood) && dist(f.p.pos, g.pos.x, g.pos.z) < 0.95) { // then she marches him off, well away from her things
      { const q = f.home, r = dist(w.home as THREE.Vector3, q.x, q.z), s = r > 9 ? 13 / r : 0; w.goal = s ? { x: q.x + (w.home.x - q.x) * s, z: q.z + (w.home.z - q.z) * s } : { x: q.x + (q.x > 0 ? -13 : 13), z: 5 }; w.goalT = 6; w.to = null; w.rush = 0; w.told = 13; f.by = w; }
      this.set(w, 'slip'); g.redo('slip', 0.08); g.speed = 0; f.mood = 'down'; f.t = f.swat = 0; f.p.speed = 0; f.p.redo('slip', 0.08); this.onEvent({ type: 'chain', at: f.p.pos }); this.onEvent({ type: 'away', at: f.p.pos, text: f.who }); }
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
      for (const p of this.everyone()) { const low = p.act === 'lie' ? 0.55 : p.act === 'sit' || p.act === 'warm' || p.act === 'slip' ? 1.15 : 1.9, r = p.act === 'lie' ? 0.85 : 0.52; if (!done && d.pos.y < p.pos.y + low && d.pos.y > p.pos.y - 0.2 && dist(d.pos, p.pos.x, p.pos.z) < (p === d.target ? r + 0.3 : r)) { done = true; this.splatOn(p); } }
      const g = Math.max(d.target ? ground(d.pos.x, d.pos.z) /* an umbrella never spoils a good shot */ : support(d.pos.x, d.pos.z, d.pos.y + 0.4), 0); if (!done && d.pos.y < g + 0.03) { done = true; if (waterDepth(d.pos.x, d.pos.z) < 0) { this.splats.push({ x: d.pos.x, y: g, z: d.pos.z, yaw: Math.random() * 6.28, s: rnd(0.55, 0.8), t: 0 }); if (this.splats.length > 14) this.splats.shift(); } this.onEvent({ type: 'burst', at: d.pos }); }
      if (done) { this.group.remove(d.mesh); this.drops.splice(i, 1); } }
  }
  private splatOn(p: Person) {
    // once bitten: for a few seconds after getting up he covers his head, so he cannot be pinned down for good
    const w = this.watch.find((q) => q.p === p); if (w && w.wary > 0 && w.state !== 'slip') { p.head(a); this.set(w, 'dazed'); w.t = 0.9; p.redo('duck', 0.08); this.onEvent({ type: 'duck', at: a }); return; }
    if (w && w.state === 'slip') { p.head(a); this.onEvent({ type: 'burst', at: a }); return; }
    p.splat = 1; this.tally.splats++; p.head(a);
    if (w) { p.splatHold = 2.9; this.set(w, 'slip'); p.redo('slip', 0.08); this.rage += 0.16; this.onEvent({ type: 'splat', at: a, text: 'guard' }); return; }
    const f = this.folk.find((q) => q.p === p)!; p.splatHold = 1.2; this.onEvent({ type: 'splat', at: a, text: f.who }); if (['down', 'wash', 'scold', 'flee', 'swim', 'hunt', 'fetch'].includes(f.mood)) return;
    // Otto cannot stand it and runs for the sea; the others just wipe it off
    f.t = f.swat = f.sus = 0; if (f.who === 'otto') { p.splatHold = 99; f.mood = 'wash'; f.wet = 0; p.do('gasp', 0.2); this.onEvent({ type: 'away', at: a, text: f.who }); } else { f.mad = Math.min(3, f.mad + 1); f.madT = 40; f.mood = 'wipe'; p.do('wipe', 0.2); }
  }

  // ---------- everyone else ----------
  private folkThink(f: Folk, dt: number) {
    const p = f.p, B = this.body, g = this.closest(p.pos.x, p.pos.z).p, i = this.folk.indexOf(f), paddle = this.paddles[i]; f.t += dt; if (f.mad && f.mood === 'calm' && (f.madT -= dt) < 0) { f.mad--; f.madT = 40; } { const want = f.mood === 'hunt' ? 0.8 : f.mad >= 2 ? 0.5 : f.mad ? 0.2 : 0; f.red += (want - f.red) * Math.min(1, dt * 2.5); } if ((paddle.visible = (f.mood === 'watch' || f.mood === 'hunt') && this.phase === 'play')) { p.hand(paddle.position, 'R'); paddle.rotation.set(-1.2, p.yaw, 0.3); paddle.scale.setScalar(1.25); } p.gaze = f.mood === 'cross' || dist(p.pos, B.pos.x, B.pos.z) < 5 ? B.pos : null;
    switch (f.mood) {
      case 'calm': { p.stop(dt); if (f.who === 'finn' && f.home.act !== 'lie' && f.home.act !== 'brace' && !this.lesson && this.phase === 'play' && (f.next -= dt) < 0) { f.mood = 'swim'; f.t = f.wet = f.sus = 0; this.onEvent({ type: 'away', at: p.head(a), text: f.who }); break; } // come close and they shoo you off: quickly from the front, slowly from behind or when dozing
        const d = dist(p.pos, B.pos.x, B.pos.z), h = B.pos.y - p.pos.y, e = Math.atan2(B.pos.x - p.pos.x, B.pos.z - p.pos.z) - p.yaw, front = Math.abs(Math.atan2(Math.sin(e), Math.cos(e))) < 1.3, on = this.phase === 'play' && !this.lesson && B.tumble <= 0;
        const k = !on ? 0 : f.home.act !== 'lie' && f.who === 'lena' ? (d < 3.2 && h < 3 ? 1.8 /* touchy */ : 0)  : f.home.act !== 'lie' && f.who === 'rosa' ? 0 /* only has eyes for her snack */ : f.home.act === 'lie' ? /* dozing: only noise wakes him */ (d < 3.4 && h < 1.7 ? (B.mode === 'air' ? 0.45 : B.speed > 1.75 ? 1.5 : d < 0.6 ? 0.5 : 0) : 0) : d < 2.1 && h < 1.6 ? (front ? 2.4 : 0.25) : front && d < 3.6 && h < 0.9 ? 0.9 : 0; f.sus = Math.max(0, f.sus + (k ? dt * k : -dt * 0.7)); if (f.home.act === 'lie' && f.t > 2.2 && d < 12 && !f.sus && on) { f.t = 0; this.onEvent({ type: 'zzz', at: p.head(a) }); } if (f.sus > 0.8) { f.mood = 'watch'; f.t = f.sus = 0; f.swat = 0; p.do('gasp', 0.2); p.head(a); this.onEvent({ type: 'noticed', at: a, text: f.who }); if (f.who === 'lena') this.shout(f); } break; }
      case 'watch': { const d = dist(p.pos, B.pos.x, B.pos.z), h = B.pos.y - p.pos.y, from = dist(p.pos, f.home.x, f.home.z);
        if (this.swat(f, d, h, dt)) { /* busy */ }
        else if (f.t > 0.4 && d < 3.4 && h < 1.7 && from < 2.2 && this.phase === 'play') { p.goTo(B.pos.x, B.pos.z, 2, dt, 0.8); p.do('walk'); } else { p.stop(dt); p.face(B.pos.x, B.pos.z, dt); if (f.t > 0.4) p.do('hips', 0.25); }
        f.sus = d > 4 || h > 2 || this.phase !== 'play' ? f.sus + dt : 0; if (f.sus > 1.2 && f.swat <= 0) { f.mood = 'back'; f.t = f.sus = 0; } break; }
      case 'cross': { p.stop(dt); const d = dist(p.pos, B.pos.x, B.pos.z); if (f.t > 0.55) { if (d < 2.6 && B.pos.y - p.pos.y < 1.7) { f.mood = 'watch'; f.t = 0.3; f.sus = f.swat = 0; break; } p.do('fist', 0.25); p.face(B.pos.x, B.pos.z, dt); } if (f.t > 3.2) { f.mood = 'back'; f.t = 0; } break; }
      case 'fetch': // no snack, no peace: Rosa stamps her foot and goes for a new one
        if (f.t < 0.35) { p.stop(dt); break; } if (f.t < 1) { p.stop(dt); p.face(B.pos.x, B.pos.z, dt); p.do('fist', 0.2); break; } p.gaze = null; if (f.t < 13 && p.goTo(f.run.x, f.run.z, 3.4, dt, 0.5) > 0.6) p.do('run', 0.25); else { p.stop(dt); p.do('search', 0.3); } if (f.t > 13) { f.mood = 'back'; f.t = 0; } break;
      case 'lost': p.stop(dt); p.do('search', 0.3); p.gaze = null; if (f.t > 7.5) { f.mood = 'back'; f.t = 0; } break;
      case 'flee': if (f.t < 0.35) break; p.do('panic', 0.2); if (f.t > 7 || p.goTo(f.run.x, f.run.z, 3.5, dt, 0.6) < 0.7) { p.stop(dt); if (f.t > 7) { f.mood = 'lost'; f.t = 2; } } break;
      case 'wash': case 'swim': { // down to the sea, a good splash, and home again
        const run = f.mood === 'wash'; if (f.t < 0.5 && run) break; const x = cl(p.pos.x * 0.96, -34, 34), z = shoreZ(x) - 6; p.wade = true; p.gaze = null;
        if (!f.wet) { p.do(run ? 'panic' : p.speed > 2 ? 'run' : 'walk', 0.2); if (p.goTo(x, z, run ? 3.6 : 2.5, dt, 0.5) < 0.6 || f.t > 22) { f.wet = 0.01; this.onEvent({ type: 'splash', at: p.pos }); } }
        else { const was = f.wet; f.wet += dt; p.stop(dt); p.do(run ? 'wipe' : 'stand', 0.3); if (Math.floor(f.wet / 1.3) !== Math.floor(was / 1.3)) this.onEvent({ type: 'splash', at: p.pos }); if (f.wet > 2) p.splat = p.splatHold = 0; if (f.wet > (run ? 6 : 8)) { f.mood = 'back'; f.t = 0; f.next = rnd(24, 34); } } break; }
      case 'scold': { const q = f.by?.p.pos ?? g.pos, d = p.goTo(q.x, q.z, 2.2, dt, 1.1); p.do(d > 1.5 ? 'walk' : 'fist', 0.25); if (d < 1.5) p.face(q.x, q.z, dt); p.gaze = q; if (f.t > 9.5) { f.mood = 'back'; f.t = 0; } break; }
      case 'down': p.speed = 0; if (f.t > 2.6) { f.mood = 'scold'; f.t = 0; p.splat = 0; } break;
      case 'wipe': p.stop(dt); p.do('wipe', 0.25); if (f.t > 1.6) { p.splat = 0; f.mood = 'cross'; f.t = 0;
        if (f.who === 'lena' && f.mad < 3) this.shout(f); else if (f.mad === 2) { this.anger3(0.12); this.shout(f); }
        else if (f.mad >= 3) { f.mood = 'hunt'; f.sus = f.swat = 0; p.do('grab', 0.15); this.onEvent({ type: 'hunt', at: p.head(a), text: f.who }); } } break;
      case 'hunt': { // that was one too many: they take their present along and come after you
        const d = dist(p.pos, B.pos.x, B.pos.z), h = B.pos.y - p.pos.y; if (f.t < 0.6) { p.stop(dt); break; } const mine = this.items.find((q) => isLoot(q.kind) && q.spot?.owner === f.who); if (mine && !mine.by && dist(p.pos, mine.pos.x, mine.pos.z) < 3) mine.by = f;
        if (!this.swat(f, d, h, dt)) { if (d > 0.9) { p.goTo(B.pos.x, B.pos.z, 3.1, dt, 0.8); p.do(p.speed > 1.8 ? 'run' : 'walk', 0.2); } else { p.stop(dt); p.face(B.pos.x, B.pos.z, dt); p.do('fist', 0.25); } }
        if (f.swat <= 0 && (f.t > 13 || this.phase !== 'play' || this.jail.t >= 0 || dist(p.pos, f.home.x, f.home.z) > 20)) { f.mood = 'back'; f.t = 0; f.mad = 1; } break; }
      case 'back': { if (p.pos.y > 0) p.wade = false; { const q = B.pos, d = dist(p.pos, q.x, q.z); if (d < 3.4 && q.y - p.pos.y < 1.2 && this.phase === 'play' && !this.lesson && f.home.act !== 'lie' && B.tumble <= 0 && dist(p.pos, f.home.x, f.home.z) < 3) { f.mood = 'watch'; f.t = f.sus = f.swat = 0; this.onEvent({ type: 'noticed', at: p.head(a), text: f.who }); break; } } const d0 = dist(p.pos, f.home.x, f.home.z), d = p.goTo(f.home.x, f.home.z, d0 > 5 ? 2.2 : 1.5, dt, 0.35); if (d > 0.35 && f.t < 30) p.do('walk', 0.25); else { const k = Math.min(1, dt * 5, (1.8 * dt) / Math.max(d, 1e-3)); p.pos.x += (f.home.x - p.pos.x) * k; p.pos.z += (f.home.z - p.pos.z) * k; p.speed = 0; const e = Math.atan2(Math.sin(f.home.yaw - p.yaw), Math.cos(f.home.yaw - p.yaw)); p.yaw += e * Math.min(1, dt * 6); if (Math.abs(e) < 0.08) { p.do(f.home.act, 0.7); f.mood = 'calm'; for (const q of this.items) if (q.by === f) { q.by = undefined; q.pos.set(q.spot!.x, ground(q.spot!.x, q.spot!.z) + 0.02, q.spot!.z); } } else p.do('stand', 0.2); } }
    }
  }
  /** A warning, then a flip-flop. Returns true while the arm is busy. */
  private swat(f: Folk, d: number, h: number, dt: number) {
    const p = f.p, B = this.body; if (f.swat > 0) { p.stop(dt); if (f.swat > 0.75) p.face(B.pos.x, B.pos.z, dt, 9); f.swat -= dt; if (f.swat <= 0.72 && f.swat + dt > 0.72 && d < 1.65 && h < 1.75) this.hurt(B.pos.x - p.pos.x, B.pos.z - p.pos.z); return true; }
    if (f.t > 0.4 && d < 1.7 && h < 1.7 && this.phase === 'play' && B.tumble <= 0) { p.stop(dt); f.swat = 1.1; p.redo('swat', 0.08); this.onEvent({ type: 'swat', at: p.pos }); return true; } return false;
  }
  get beakShown() { return this.beakT > 0 || (this.phase === 'play' && this.bag.length > 0); }
}
