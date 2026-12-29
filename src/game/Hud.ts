import * as THREE from 'three';
import { view } from '../core/view.ts';
import { NEST } from '../world/layout.ts';
import { LIVES, type Game, type GameEvent, type Piece } from './Game.ts';
const $ = <T extends HTMLElement>(s: string) => document.querySelector<T>(s)!;
const MOODS = ['', 'Lifeguards strolling', 'Lifeguards running', 'Lifeguards furious'];
export const NAME: Record<Piece, string> = { beachbag: 'Beach bag', necklace: 'Necklace', sunhat: 'Sun hat' }, icon = (k: string) => `<svg viewBox="0 0 24 24" aria-hidden="true"><use href="#i-${k}"/></svg>`;
const again = (el: HTMLElement | SVGElement, c: string) => { el.classList.remove(c); void (el as HTMLElement).getBoundingClientRect(); el.classList.add(c); };
/** Everything drawn as page elements: what is left to take, warnings, and where to go. */
export class Hud {
  private v = new THREE.Vector3(); private pops: { el: HTMLElement; at: THREE.Vector3; t: number; big: boolean }[] = []; private shown = { lives: -1, belly: -1, mood: -1, crew: '', todo: '' }; private warnT = [0, 0]; /** replaces the line at the top during the intro */ caption = '';
  private lives = $('#lives'); private poop = $('#poop'); private call = $('#call'); private threats = [$('#threat'), $('#threat').cloneNode(true) as HTMLElement]; private guide = $('#guide'); private guideText = $('#guide b'); private mood = $('#mood'); private flash = $('#flash'); private crew = $('#crew'); private todo = $('#todo'); private heave = $('#heave'); private bar = $('#heave div'); say: (t: string) => void = () => {};
  private readonly game: Game; private readonly camera: THREE.PerspectiveCamera;
  constructor(game: Game, camera: THREE.PerspectiveCamera) { this.game = game; this.camera = camera; this.threats[0].after(this.threats[1]); }
  pop(text: string, at: THREE.Vector3, cls = '') { const el = document.createElement('div'); el.className = 'pop ' + cls; el.textContent = text; $('#pops').append(el); this.pops.push({ el, at: at.clone().setY(at.y + 0.5), t: 0, big: cls.includes('big') }); if (this.pops.length > 8) this.pops.shift()!.el.remove(); }
  event(e: GameEvent) {
    const p = this.pop.bind(this);
    switch (e.type) {
      case 'eat': p('Yum!', e.at!, 'food'); break; case 'full': p('Belly full!', e.at!, 'bad'); break;
      case 'steal': p(`${NAME[e.text as Piece]}!`, e.at!, 'loot big'); break; case 'dropped': p(NAME[e.text as Piece] ? 'It fell off!' : 'Dropped it!', e.at!, 'loot'); break;
      case 'locked': this.say('Caught! Tap Call and your gang will get you out.'); again($('#fade'), 'go'); break; case 'freed': p('Free!', e.at!, 'loot big'); break;
      case 'shout': p('Lifeguard!', e.at!, 'bad big'); break; case 'zzz': p('Zzz', e.at!, 'food'); break; case 'yawn': p('Yaaawn', e.at!, 'food'); break; case 'curious': p('Huh?', e.at!, ''); break; case 'again': p('Not again!', e.at!, 'bad big'); break; case 'puff': p('Phew...', e.at!, 'food'); break; case 'hidden': p('Hidden', e.at!, 'loot'); break;
      case 'splat': p(e.text === 'guard' ? 'Bullseye!' : 'Splat!', e.at!, ''); break; case 'chain': p('Pile-up!', e.at!, ''); break; case 'duck': p('Ducked!', e.at!, 'bad'); break; case 'miss': p('Missed!', e.at!, 'food'); break; case 'noticed': p('Hey, you!', e.at!, 'bad'); break;
      case 'hit': p(e.n ? 'Dropped it!' : 'Ouch!', e.at!, 'bad'); again(this.flash, 'go'); break;
      case 'call': p(e.text === 'me' ? 'Help!' : 'Get them!', e.at!, 'loot big'); break;
      case 'empty': this.say('Your belly is empty. Eat a snack first.'); again(this.poop, 'no'); break; case 'needair': this.say('Take off first, then aim with the circle.'); again(this.poop, 'no'); break;
      case 'nogang': this.say('Your gang is still regrouping.'); again(this.call, 'no'); break;
      case 'anger': this.say(e.n === 3 ? 'Both lifeguards are furious!' : e.n === 2 ? 'The lifeguards are running now!' : 'The lifeguards have calmed down.'); break; case 'windup': this.warnT[Math.max(0, this.game.watch.findIndex((w) => w.p.pos === e.at))] = 0.75; break;
    }
  }
  /** Puts a marker over a spot, or at the edge of the screen pointing to it. */
  private guideIs = ''; private px = 0; private py = 0;
  private at(v: THREE.Vector3): [number, number] { v.project(this.camera); return [(v.x * 0.5 + 0.5) * view.w, (-v.y * 0.5 + 0.5) * view.h]; }
  private point(el: HTMLElement, x: number, y: number, z: number, topMin: number, lift: number): boolean {
    const W = view.w, H = view.h, v = this.v.set(x, y, z).applyMatrix4(this.camera.matrixWorldInverse), front = v.z < -0.2, vx = v.x, vy = v.y; v.applyMatrix4(this.camera.projectionMatrix); const inside = front && Math.abs(v.x) < 0.94 && Math.abs(v.y) < 0.9; let sx: number, sy: number, a = 0;
    if (inside) { sx = (v.x * 0.5 + 0.5) * W; sy = Math.max(topMin, (-v.y * 0.5 + 0.5) * H - lift); a = Math.PI; } else { a = Math.atan2(vx, front ? vy : -Math.abs(vy) - 0.6); const k = Math.min((W * 0.36) / Math.abs(Math.sin(a) || 1e-3), (H * 0.27) / Math.abs(Math.cos(a) || 1e-3)); sx = W / 2 + Math.sin(a) * k; sy = H * 0.47 - Math.cos(a) * k; }
    this.px = sx; this.py = sy; el.style.transform = `translate(${sx.toFixed(1)}px,${sy.toFixed(1)}px)`; el.style.setProperty('--a', a.toFixed(2) + 'rad'); el.classList.toggle('over', inside); return inside;
  }
  update(dt: number) {
    const g = this.game, s = this.shown, play = g.phase === 'play'; document.body.dataset.phase = g.phase;
    if (s.lives !== g.lives) { if (s.lives >= 0) again(this.lives, 'no'); s.lives = g.lives; [...this.lives.children].forEach((el, i) => el.classList.toggle('in', i < g.lives)); this.lives.setAttribute('aria-label', `${g.lives} of ${LIVES} feathers left`); }
    if (s.belly !== g.belly) { s.belly = g.belly; this.poop.dataset.n = String(g.belly); } this.poop.classList.toggle('hot', g.aim.on && g.aim.hot); this.poop.classList.toggle('ready', g.aim.on); this.call.classList.toggle('ready', g.ready === g.mates.length || (g.jail.in && !g.jail.out)); this.call.classList.toggle('help', g.jail.in && !g.jail.out);
    const mood = g.anger; if (s.mood !== mood) { s.mood = mood; this.mood.textContent = MOODS[mood]; this.mood.dataset.n = String(mood); this.mood.hidden = mood < 2; }
    const T = g.target.pieces; let crew = ''; for (const k of T) crew += g.own.includes(k) ? 'i' : g.bag[0] === k ? 'c' : '-';
    if (crew !== s.crew) { if (!this.crew.children.length) this.crew.innerHTML = T.map((k) => `<i role="img" aria-label="${NAME[k]}">${icon(k)}</i>`).join(''); [...this.crew.children].forEach((el, i) => { const c = crew[i]; el.className = c === 'i' ? 'in' : c === 'c' ? 'carry' : ''; if (s.crew && c !== s.crew[i] && c !== '-') again(el as HTMLElement, 'new'); }); s.crew = crew; }
    const todo = this.caption; if (todo !== s.todo) { s.todo = todo; this.todo.textContent = todo; } this.heave.classList.toggle('on', play && g.tug.k > 0.02); this.bar.style.transform = `scaleX(${g.tug.k.toFixed(3)})`;
    // where, never how: home when your beak is full, and the next one to rob when you have lost them
    const nest = g.bag.length > 0, lost = !nest && !g.done && g.astray > 4 && g.jail.t < 0, on2 = play && !this.caption && (nest || lost); this.guide.classList.toggle('on', on2); if (on2) { const want = nest ? 'nest' : T.find((k) => !g.own.includes(k))!; if (this.guideIs !== want) { this.guideIs = want; this.guideText.innerHTML = nest ? 'Nest' : icon(want); } if (nest) this.point(this.guide, NEST.x, NEST.y + 0.7, NEST.z, 78, 22); else { const q = g.mark.p.pos; this.point(this.guide, q.x, q.y + 1.9, q.z, 78, 22); }
      const [gx, gy] = this.at(this.v.copy(g.body.pos).setY(g.body.pos.y + 0.3)), dx = this.px - gx, dy = this.py - gy; this.guide.classList.toggle('on', Math.abs(dx) > 62 || dy > 40 || dy < -58); }
    g.watch.forEach((w, i) => { const el = this.threats[i], P = w.p.pos, warn = (this.warnT[i] -= dt) > 0, inside = this.point(el, P.x, P.y + 2.05, P.z, 70, 22), near = Math.hypot(P.x - g.body.pos.x, P.z - g.body.pos.z) < 22; el.classList.toggle('on', play && w.sees > 0 && !['patrol', 'slip', 'dazed', 'swarmed'].includes(w.state) && (inside ? warn : near)); el.classList.toggle('now', warn); });
    const W = view.w, H = view.h; for (let i = this.pops.length - 1; i >= 0; i--) { const q = this.pops[i], life = q.big ? 1.8 : 1.15; q.t += dt; if (q.t > life) { q.el.remove(); this.pops.splice(i, 1); continue; } const w = this.v.copy(q.at); w.y += q.t * 0.55; w.project(this.camera); q.el.style.opacity = w.z > 1 ? '0' : String(Math.min(1, (life - q.t) * 3)); q.el.style.transform = `translate(${Math.min(W - 90, Math.max(90, (w.x * 0.5 + 0.5) * W)).toFixed(1)}px,${Math.min(H - 40, Math.max(70, (-w.y * 0.5 + 0.5) * H)).toFixed(1)}px) translate(-50%,-50%) scale(${(q.t < 0.12 ? 0.6 + q.t * 5 : Math.max(1, 1.2 - (q.t - 0.12) * 2)).toFixed(2)})`; }
  }
}
