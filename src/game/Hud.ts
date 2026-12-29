import * as THREE from 'three';
import type { Game, GameEvent } from './Game.ts';
const $ = <T extends HTMLElement>(s: string) => document.querySelector<T>(s)!;
const MOODS = ['', 'Lifeguard: strolling', 'Lifeguard: running', 'Lifeguard: furious'];
/** Everything drawn as page elements: score, clock, belly, warnings and the two cards. */
export class Hud {
  private v = new THREE.Vector3(); private pops: { el: HTMLElement; at: THREE.Vector3; t: number }[] = []; private shown = { score: 0, clock: '', belly: -1, mood: 0 }; private seen = 0; private warnT = 0;
  private score = $('#score'); private clock = $('#clock'); private poop = $('#poop'); private threat = $('#threat'); private mood = $('#mood'); private flash = $('#flash'); say: (t: string) => void = () => {};
  private readonly game: Game; private readonly camera: THREE.PerspectiveCamera;
  constructor(game: Game, camera: THREE.PerspectiveCamera) { this.game = game; this.camera = camera; }
  pop(text: string, at: THREE.Vector3, cls = '') { const el = document.createElement('div'); el.className = 'pop ' + cls; el.textContent = text; $('#pops').append(el); this.pops.push({ el, at: at.clone().setY(at.y + 0.5), t: 0 }); if (this.pops.length > 8) this.pops.shift()!.el.remove(); }
  event(e: GameEvent) {
    const p = this.pop.bind(this);
    if (e.type === 'eat') p('Yum +' + e.n, e.at!, 'food'); if (e.type === 'steal') p(`${e.text![0].toUpperCase() + e.text!.slice(1)} +${e.n}`, e.at!, 'loot'); if (e.type === 'full') p('Full!', e.at!, 'bad');
    if (e.type === 'splat') p(e.text === 'guard' ? 'Bullseye! +' + e.n : 'Splat! +' + e.n, e.at!, 'splat'); if (e.type === 'chain') p('Pile-up! +' + e.n, e.at!, 'splat'); if (e.type === 'hit') { p(e.n ? 'Dropped −' + e.n : 'Ouch!', e.at!, 'bad'); this.flash.classList.remove('go'); void this.flash.offsetWidth; this.flash.classList.add('go'); } if (e.type === 'duck') p('He ducked!', e.at!, 'bad'); if (e.type === 'miss') p('Missed!', e.at!, 'food');
    if (e.type === 'empty') { this.say('Your belly is empty. Eat some food first.'); this.shake(); } if (e.type === 'needair') { this.say('Take off first, then aim with the circle.'); this.shake(); }
    if (e.type === 'anger') this.say(e.n === 3 ? 'He has had enough. Survive the chase!' : 'The lifeguard is running now!'); if (e.type === 'windup') this.warnT = 0.75;
  }
  private shake() { this.poop.classList.remove('no'); void this.poop.offsetWidth; this.poop.classList.add('no'); }
  update(dt: number) {
    const g = this.game, s = this.shown; document.body.dataset.phase = g.phase;
    if (s.score !== g.score) { const d = g.score - s.score; s.score = Math.abs(d) < 6 ? g.score : Math.round(s.score + d * Math.min(1, dt * 12)); this.score.textContent = String(s.score); }
    const t = Math.ceil(g.time), c = `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; if (c !== s.clock) { s.clock = c; this.clock.textContent = c; this.clock.classList.toggle('late', t <= 30); }
    if (s.belly !== g.belly) { s.belly = g.belly; this.poop.dataset.n = String(g.belly); $('#bellytext').textContent = g.belly === 0 ? 'Empty' : g.belly === 3 ? 'Stuffed' : g.belly + ' of 3'; } this.poop.classList.toggle('hot', g.aim.on && g.aim.hot); this.poop.classList.toggle('ready', g.aim.on);
    if (s.mood !== g.anger) { s.mood = g.anger; this.mood.textContent = MOODS[g.anger]; this.mood.dataset.n = String(g.anger); }
    // an arrow at the screen edge when he is out of view and after you
    this.warnT -= dt; const W = innerWidth, H = innerHeight, P = g.guard.pos, v = this.v.set(P.x, P.y + 2.05, P.z).applyMatrix4(this.camera.matrixWorldInverse), front = v.z < -0.2; const vx = v.x, vy = v.y; v.applyMatrix4(this.camera.projectionMatrix); const inside = front && Math.abs(v.x) < 0.98 && Math.abs(v.y) < 0.95, on = g.phase === 'play' && !['patrol', 'slip', 'dazed'].includes(g.guardState) && (!inside || this.warnT > 0);
    this.threat.classList.toggle('on', on); this.threat.classList.toggle('now', this.warnT > 0); this.threat.classList.toggle('over', inside);
    if (on) { let x: number, y: number, a = 0; if (inside) { x = (v.x * 0.5 + 0.5) * W; y = Math.max(120, (-v.y * 0.5 + 0.5) * H - 34); } else { a = Math.atan2(vx, front ? vy : -Math.abs(vy) - 0.6); const k = Math.min((W / 2 - 38) / Math.abs(Math.sin(a) || 1e-3), (H * 0.27) / Math.abs(Math.cos(a) || 1e-3)); x = W / 2 + Math.sin(a) * k; y = H * 0.44 - Math.cos(a) * k; } this.threat.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`; this.threat.style.setProperty('--a', a.toFixed(2) + 'rad'); }
    for (let i = this.pops.length - 1; i >= 0; i--) { const q = this.pops[i]; q.t += dt; if (q.t > 1.15) { q.el.remove(); this.pops.splice(i, 1); continue; } const w = this.v.copy(q.at); w.y += q.t * 0.55; w.project(this.camera); const behind = w.z > 1; q.el.style.opacity = behind ? '0' : String(Math.min(1, (1.15 - q.t) * 3)); q.el.style.transform = `translate(${Math.min(W - 84, Math.max(84, (w.x * 0.5 + 0.5) * W)).toFixed(1)}px,${((-cl(w.y) * 0.5 + 0.5) * H).toFixed(1)}px) translate(-50%,-50%) scale(${(q.t < 0.12 ? 0.6 + q.t * 5 : Math.max(1, 1.2 - (q.t - 0.12) * 2)).toFixed(2)})`; }
  }
  over(best: number, record: boolean) { const g = this.game, t = g.tally; $('#final').textContent = String(g.score); $('#record').textContent = record ? 'New best!' : `Best ${best}`; $('#rank').textContent = g.score >= 2200 ? 'Legend of the cove' : g.score >= 1300 ? 'Master thief' : g.score >= 600 ? 'Beach bandit' : 'Chip chaser'; const row = (a: string, b: string | number) => `<div><span>${a}</span><b>${b}</b></div>`; $('#tally').innerHTML = row('Belongings taken', t.loot) + row('Snacks eaten', t.food) + row('Direct hits', t.splats) + row('Times you were hit', t.hits); }
}
const cl = (x: number) => Math.min(0.86, Math.max(-0.86, x));
