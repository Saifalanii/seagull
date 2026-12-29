import * as THREE from 'three';
import { view } from '../core/view.ts';
import { ground, NEST, COOLER } from '../world/layout.ts';
import { GANG, type Game, type GameEvent } from './Game.ts';
const $ = <T extends HTMLElement>(s: string) => document.querySelector<T>(s)!;
const MOODS = ['Practice: no rush', 'Lifeguards strolling', 'Lifeguards running', 'Lifeguards furious'];
const again = (el: HTMLElement | SVGElement, c: string) => { el.classList.remove(c); void (el as HTMLElement).getBoundingClientRect(); el.classList.add(c); };
/** Everything drawn as page elements: the gang, what to do next, the clock, warnings and the end card. */
export class Hud {
  private v = new THREE.Vector3(); private pops: { el: HTMLElement; at: THREE.Vector3; t: number; big: boolean }[] = []; private shown = { clock: '', belly: -1, mood: -1, crew: '', todo: '' }; private warnT = [0, 0]; /** replaces the line at the top during the intro */ caption = ''; /** shows what the chicks are dreaming of */ dream = false;
  private clock = $('#clock'); private poop = $('#poop'); private call = $('#call'); private threats = [$('#threat'), $('#threat').cloneNode(true) as HTMLElement]; private guide = $('#guide'); private guideText = $('#guide b'); private mood = $('#mood'); private flash = $('#flash'); private crew = $('#crew'); private todo = $('#todo'); private heave = $('#heave'); private bar = $('#heave div'); say: (t: string) => void = () => {};
  private readonly game: Game; private readonly camera: THREE.PerspectiveCamera;
  constructor(game: Game, camera: THREE.PerspectiveCamera) { this.game = game; this.camera = camera; this.threats[0].after(this.threats[1]); }
  pop(text: string, at: THREE.Vector3, cls = '') { const el = document.createElement('div'); el.className = 'pop ' + cls; el.textContent = text; $('#pops').append(el); this.pops.push({ el, at: at.clone().setY(at.y + 0.5), t: 0, big: cls.includes('big') }); if (this.pops.length > 8) this.pops.shift()!.el.remove(); }
  event(e: GameEvent) {
    const p = this.pop.bind(this), name = (s: string) => s[0].toUpperCase() + s.slice(1);
    switch (e.type) {
      case 'eat': p('Yum!', e.at!, 'food'); break; case 'full': p('Belly full!', e.at!, 'bad'); break;
      case 'steal': p(`${name(e.text!)}!`, e.at!, 'loot'); break; case 'hands': p('Full! To the nest', e.at!, 'bad'); break;
      case 'bank': p(`${e.text === '1' ? 'Nest' : 'Nest ×' + e.text} +${e.n}`, e.at!, 'loot big'); break; case 'win': p(`Heist! +${e.n}`, e.at!, 'loot big'); break;
      case 'splat': p(e.text === 'guard' ? 'Bullseye!' : 'Splat!', e.at!, ''); break; case 'chain': p('Pile-up!', e.at!, ''); break; case 'duck': p('He ducked!', e.at!, 'bad'); break; case 'miss': p('Missed!', e.at!, 'food'); break; case 'noticed': p('Hey, you!', e.at!, 'bad'); break;
      case 'hit': p(e.n ? 'Dropped it all!' : 'Ouch!', e.at!, 'bad'); again(this.flash, 'go'); break;
      case 'join': if (e.n! < GANG) this.say(e.n === 1 ? `It loves the present and joins you! ${GANG - 1} more to go.` : `${e.n} gulls with you. ${GANG - e.n!} more to go.`); break;
      case 'feast': p('Lunch!', e.at!, 'loot big'); break;
      case 'call': p('Get him!', e.at!, 'loot big'); break; case 'ready': this.say('Your gang is complete. Go for the cooler!'); break; case 'heave': this.say('Stay close while they lift!'); break;
      case 'empty': this.say('Your belly is empty. Eat a snack first.'); again(this.poop, 'no'); break; case 'needair': this.say('Take off first, then aim with the circle.'); again(this.poop, 'no'); break;
      case 'nogang': this.say(e.n ? 'Your gang is still regrouping.' : 'No gang yet. Bring presents to your nest.'); again(this.call, 'no'); break;
      case 'anger': if (!this.game.cooler.lifting) this.say(e.n === 3 ? 'Both lifeguards are furious!' : 'The lifeguards are running now!'); break; case 'windup': this.warnT[Math.max(0, this.game.watch.findIndex((w) => w.p.pos === e.at))] = 0.75; break;
    }
  }
  /** Puts a marker over a spot, or at the edge of the screen pointing to it. */
  private px = 0; private py = 0;
  private at(v: THREE.Vector3): [number, number] { v.project(this.camera); return [(v.x * 0.5 + 0.5) * view.w, (-v.y * 0.5 + 0.5) * view.h]; }
  private point(el: HTMLElement, x: number, y: number, z: number, topMin: number, lift: number): boolean {
    const W = view.w, H = view.h, v = this.v.set(x, y, z).applyMatrix4(this.camera.matrixWorldInverse), front = v.z < -0.2, vx = v.x, vy = v.y; v.applyMatrix4(this.camera.projectionMatrix); const inside = front && Math.abs(v.x) < 0.94 && Math.abs(v.y) < 0.9; let sx: number, sy: number, a = 0;
    if (inside) { sx = (v.x * 0.5 + 0.5) * W; sy = Math.max(topMin, (-v.y * 0.5 + 0.5) * H - lift); a = Math.PI; } else { a = Math.atan2(vx, front ? vy : -Math.abs(vy) - 0.6); const k = Math.min((W * 0.36) / Math.abs(Math.sin(a) || 1e-3), (H * 0.27) / Math.abs(Math.cos(a) || 1e-3)); sx = W / 2 + Math.sin(a) * k; sy = H * 0.47 - Math.cos(a) * k; }
    this.px = sx; this.py = sy; el.style.transform = `translate(${sx.toFixed(1)}px,${sy.toFixed(1)}px)`; el.style.setProperty('--a', a.toFixed(2) + 'rad'); el.classList.toggle('over', inside); return inside;
  }
  update(dt: number) {
    const g = this.game, s = this.shown, play = g.phase === 'play'; document.body.dataset.phase = g.phase;
    const t = Math.ceil(g.time), c = `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; if (c !== s.clock) { s.clock = c; this.clock.textContent = c; this.clock.classList.toggle('late', t <= 30); }
    if (s.belly !== g.belly) { s.belly = g.belly; this.poop.dataset.n = String(g.belly); } this.poop.classList.toggle('hot', g.aim.on && g.aim.hot); this.poop.classList.toggle('ready', g.aim.on); this.call.classList.toggle('ready', g.ready > 0 && !g.cooler.lifting);
    const mood = g.lesson ? 0 : g.anger; if (s.mood !== mood) { s.mood = mood; this.mood.textContent = MOODS[mood]; this.mood.dataset.n = String(mood || 1); this.clock.hidden = !mood; }
    let crew = ''; for (let i = 0; i < GANG; i++) { const m = g.mates[i]; crew += !m ? '-' : m.state === 'follow' || m.state === 'haul' ? 'i' : 'a'; }
    if (crew !== s.crew) { [...this.crew.children].forEach((el, i) => { el.classList.toggle('in', crew[i] === 'i'); el.classList.toggle('away', crew[i] === 'a'); if (crew[i] === 'i' && s.crew[i] !== 'i') again(el as SVGElement, 'new'); }); this.crew.classList.toggle('full', crew === 'iiiii'); s.crew = crew; }
    const need = GANG - g.mates.length, aim = g.aimFor, n = g.bag.length, gulls = `${need} more gull${need === 1 ? '' : 's'}`, up = g.body.mode === 'air', todo = !play ? '' : this.caption ? this.caption : g.lesson ? (n ? (up ? g.body.pos.y > NEST.y ? 'High enough! Now follow the Nest arrow' : 'Hold Up until you are as high as the nest' : 'A present! Now hold Fly to go up') : 'Left thumb: walk to the gold light and grab a present') : aim === 'steal' ? (n ? `Bring it to your nest, or steal more (${n} of 3)` : `Steal a present: ${gulls} to win over`) : aim === 'nest' ? (up ? (g.body.pos.y > NEST.y - 0.25 ? 'Fly over your nest' : 'Hold Up: your nest is higher') : 'Hold Fly and bring it to your nest') : aim === 'cooler' ? 'Five gulls! Go and get the cooler' : aim === 'heave' ? 'Heave! Stay close' : 'Wait for your gang to return';
    if (todo !== s.todo) { s.todo = todo; this.todo.textContent = todo; this.todo.classList.toggle('go', aim === 'cooler' || aim === 'heave'); } this.heave.classList.toggle('on', g.cooler.lifting); this.bar.style.transform = `scaleX(${g.cooler.k.toFixed(3)})`;
    const nest = n > 0 && (aim === 'nest' || aim === 'steal'), cool = aim === 'cooler', it = !nest && !cool && aim === 'steal' ? g.mark : null, on2 = play && !this.caption && (nest || cool || !!it); this.guide.classList.toggle('on', on2); if (on2) { const w = nest ? 'Nest' : cool ? 'Cooler' : 'Steal'; if (this.guideText.textContent !== w) this.guideText.textContent = w; if (nest) this.point(this.guide, NEST.x, NEST.y + 0.7, NEST.z, 78, 22); else if (cool) this.point(this.guide, COOLER.x, ground(COOLER.x, COOLER.z) + 1.1, COOLER.z, 78, 22); else this.point(this.guide, it!.x, it!.y + 0.35, it!.z, 78, 22);
      // the column of light is enough once the gull is in front of it; never cover the gull
      const [gx, gy] = this.at(this.v.copy(g.body.pos).setY(g.body.pos.y + 0.3)), dx = this.px - gx, dy = this.py - gy; this.guide.classList.toggle('on', Math.abs(dx) > 62 || dy > 40 || dy < -58); }
    const D = $('#dream'); D.classList.toggle('on', this.dream); if (this.dream) this.point(D, NEST.x + 0.2, NEST.y + 0.45, NEST.z, 60, 8);
    g.watch.forEach((w, i) => { const el = this.threats[i], P = w.p.pos, warn = (this.warnT[i] -= dt) > 0, inside = this.point(el, P.x, P.y + 2.05, P.z, 70, 22), near = Math.hypot(P.x - g.body.pos.x, P.z - g.body.pos.z) < 22; el.classList.toggle('on', play && w.sees > 0 && !['patrol', 'slip', 'dazed', 'swarmed'].includes(w.state) && (inside ? warn : near)); el.classList.toggle('now', warn); });
    const W = view.w, H = view.h; for (let i = this.pops.length - 1; i >= 0; i--) { const q = this.pops[i], life = q.big ? 1.8 : 1.15; q.t += dt; if (q.t > life) { q.el.remove(); this.pops.splice(i, 1); continue; } const w = this.v.copy(q.at); w.y += q.t * 0.55; w.project(this.camera); q.el.style.opacity = w.z > 1 ? '0' : String(Math.min(1, (life - q.t) * 3)); q.el.style.transform = `translate(${Math.min(W - 90, Math.max(90, (w.x * 0.5 + 0.5) * W)).toFixed(1)}px,${Math.min(H - 40, Math.max(70, (-w.y * 0.5 + 0.5) * H)).toFixed(1)}px) translate(-50%,-50%) scale(${(q.t < 0.12 ? 0.6 + q.t * 5 : Math.max(1, 1.2 - (q.t - 0.12) * 2)).toFixed(2)})`; }
  }
  over(best: number, record: boolean) { const g = this.game, t = g.tally, n = g.mates.length; $('#final').textContent = String(g.score); $('#record').textContent = record && g.score ? 'New best!' : `Best ${best}`; $('#rank').textContent = g.won ? `Day ${g.day}: your chicks are full!` : n === GANG ? 'So close! Your chicks are still hungry.' : `Your chicks are still hungry. ${GANG - n} more gull${GANG - n === 1 ? '' : 's'} needed.`; const row = (a: string, b: string | number) => `<div><span>${a}</span><b>${b}</b></div>`; $('#tally').innerHTML = (g.won ? row('Time to spare', this.shown.clock) : row('Gang', `${n} of ${GANG}`)) + row('Presents delivered', t.loot) + row('Direct hits', t.splats) + row('Times you were hit', t.hits); }
}
