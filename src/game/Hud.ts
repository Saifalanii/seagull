import * as THREE from 'three';
import { view } from '../core/view.ts';
import { ground, NEST, COOLER } from '../world/layout.ts';
import { GANG, LIVES, type Game, type GameEvent } from './Game.ts';
const $ = <T extends HTMLElement>(s: string) => document.querySelector<T>(s)!;
const MOODS = ['Practice: no rush', 'Lifeguards strolling', 'Lifeguards running', 'Lifeguards furious'];
const THE: Record<string, string> = { sunglasses: 'the sunglasses', wallet: 'the wallet', phone: 'the phone', camera: 'the camera', hat: 'the sun hat', radio: 'the radio' }, NAME: Record<string, string> = { hat: 'Sun hat' };
/** when someone leaves their things alone */
const AWAY: Record<string, string> = { otto: 'Yuck! Otto runs to the sea to wash.', rosa: 'Rosa wants her snack back! Lead her away.', maya: 'Maya runs from your gang!', finn: 'Finn is off for a swim.', lena: 'Crash! They are both down.' };
const again = (el: HTMLElement | SVGElement, c: string) => { el.classList.remove(c); void (el as HTMLElement).getBoundingClientRect(); el.classList.add(c); };
/** Everything drawn as page elements: the gang, what to do next, the clock, warnings and the end card. */
export class Hud {
  private v = new THREE.Vector3(); private pops: { el: HTMLElement; at: THREE.Vector3; t: number; big: boolean }[] = []; private shown = { lives: -1, belly: -1, mood: -1, crew: '', todo: '' }; private warnT = [0, 0]; /** replaces the line at the top during the intro */ caption = ''; /** shows what the chicks are dreaming of */ dream = false;
  private lives = $('#lives'); private poop = $('#poop'); private call = $('#call'); private threats = [$('#threat'), $('#threat').cloneNode(true) as HTMLElement]; private guide = $('#guide'); private guideText = $('#guide b'); private mood = $('#mood'); private flash = $('#flash'); private crew = $('#crew'); private todo = $('#todo'); private heave = $('#heave'); private bar = $('#heave div'); say: (t: string) => void = () => {};
  private readonly game: Game; private readonly camera: THREE.PerspectiveCamera;
  constructor(game: Game, camera: THREE.PerspectiveCamera) { this.game = game; this.camera = camera; this.threats[0].after(this.threats[1]); }
  pop(text: string, at: THREE.Vector3, cls = '') { const el = document.createElement('div'); el.className = 'pop ' + cls; el.textContent = text; $('#pops').append(el); this.pops.push({ el, at: at.clone().setY(at.y + 0.5), t: 0, big: cls.includes('big') }); if (this.pops.length > 8) this.pops.shift()!.el.remove(); }
  event(e: GameEvent) {
    const p = this.pop.bind(this), name = (s: string) => s[0].toUpperCase() + s.slice(1);
    switch (e.type) {
      case 'eat': p('Yum!', e.at!, 'food'); break; case 'full': p('Belly full!', e.at!, 'bad'); break;
      case 'steal': p(`${NAME[e.text!] ?? name(e.text!)}!`, e.at!, 'loot'); break; case 'hands': p('One at a time!', e.at!, 'bad'); break;
      case 'away': this.say(AWAY[e.text!]); break; case 'zzz': p('Zzz', e.at!, 'food'); break; case 'win': p('Heist!', e.at!, 'loot big'); break;
      case 'splat': p(e.text === 'guard' ? 'Bullseye!' : 'Splat!', e.at!, ''); break; case 'chain': p('Pile-up!', e.at!, ''); break; case 'duck': p('He ducked!', e.at!, 'bad'); break; case 'miss': p('Missed!', e.at!, 'food'); break; case 'noticed': p('Hey, you!', e.at!, 'bad'); break;
      case 'hit': p(e.n ? 'Dropped it!' : 'Ouch!', e.at!, 'bad'); again(this.flash, 'go'); break;
      case 'join': if (e.n! < GANG) this.say(e.n === 1 ? `It loves the present and joins you! ${GANG - 1} more to go.` : `${e.n} gulls with you. ${GANG - e.n!} more to go.`); break;
      case 'feast': p('Lunch!', e.at!, 'loot big'); break;
      case 'call': p(e.text === 'maya' ? 'Boo!' : 'Get him!', e.at!, 'loot big'); break; case 'ready': this.say('Your gang is complete. Go for the cooler!'); break; case 'heave': this.say('Stay close while they lift!'); break;
      case 'empty': this.say('Your belly is empty. Eat a snack first.'); again(this.poop, 'no'); break; case 'needair': this.say('Take off first, then aim with the circle.'); again(this.poop, 'no'); break;
      case 'nogang': this.say(e.n ? 'Your gang is still regrouping.' : 'No gang yet. Bring presents to your nest.'); again(this.call, 'no'); break;
      case 'anger': if (!this.game.cooler.lifting) this.say(e.n === 3 ? 'Both lifeguards are furious!' : e.n === 2 ? 'The lifeguards are running now!' : 'The lifeguards have calmed down.'); break; case 'windup': this.warnT[Math.max(0, this.game.watch.findIndex((w) => w.p.pos === e.at))] = 0.75; break;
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
    if (s.lives !== g.lives) { if (s.lives >= 0) again(this.lives, 'no'); s.lives = g.lives; [...this.lives.children].forEach((el, i) => el.classList.toggle('in', i < g.lives)); this.lives.setAttribute('aria-label', `${g.lives} of ${LIVES} feathers left`); }
    if (s.belly !== g.belly) { s.belly = g.belly; this.poop.dataset.n = String(g.belly); } this.poop.classList.toggle('hot', g.aim.on && g.aim.hot); this.poop.classList.toggle('ready', g.aim.on); this.call.classList.toggle('ready', g.ready > 0 && !g.cooler.lifting);
    const mood = g.lesson ? 0 : g.anger; if (s.mood !== mood) { s.mood = mood; this.mood.textContent = MOODS[mood]; this.mood.dataset.n = String(mood || 1); }
    let crew = ''; for (const w of g.wants) { const m = g.mates.find((q) => q.gift === w); crew += m ? (m.state === 'follow' || m.state === 'haul' ? 'i' : 'a') : g.bag[0] === w ? 'c' : '-'; } crew += g.wants.join();
    if (crew !== s.crew) { [...this.crew.children].forEach((el, i) => { const c = crew[i]; el.className = c === 'i' ? 'in' : c === 'a' ? 'away' : c === 'c' ? 'carry' : ''; el.querySelector('use')!.setAttribute('href', c === 'i' || c === 'a' ? '#gull' : '#i-' + g.wants[i]); if (c !== s.crew[i] && (c === 'i' || c === 'c')) again(el as HTMLElement, 'new'); }); this.crew.classList.toggle('full', crew.startsWith('iiiii')); s.crew = crew; }
    const aim = g.aimFor, n = g.bag.length, up = g.body.mode === 'air', high = g.body.pos.y > NEST.y - 0.25, todo = !play ? '' : this.caption ? this.caption : g.lesson ? (n ? (up ? high ? 'High enough! Now follow the Nest arrow' : 'Hold Up until you are as high as the nest' : 'A present! Now hold Fly to go up') : g.tug.k > 0 ? 'Pull! Stay still' : 'Walk to the gold light and pull the present loose') : aim === 'steal' ? this.clue() : aim === 'nest' ? (up ? (high ? 'Fly over your nest' : 'Hold Up: your nest is higher') : 'Hold Fly and bring it to your nest') : aim === 'cooler' ? 'Five gulls! Go and get the cooler' : aim === 'heave' ? 'Heave! Stay close' : 'Wait for your gang to return';
    if (todo !== s.todo) { s.todo = todo; this.todo.textContent = todo; this.todo.classList.toggle('go', aim === 'cooler' || aim === 'heave' || (aim === 'steal' && !!g.target && g.free(g.target))); } const pull = !g.cooler.lifting && g.tug.k > 0; this.heave.classList.toggle('on', play && (g.cooler.lifting || pull)); this.bar.style.transform = `scaleX(${(pull ? g.tug.k : g.cooler.k).toFixed(3)})`;
    const nest = n > 0 && (aim === 'nest' || aim === 'steal'), cool = aim === 'cooler', it = !nest && !cool && aim === 'steal' ? g.mark : null, on2 = play && !this.caption && (nest || cool || !!it); this.guide.classList.toggle('on', on2); if (on2) { const w = nest ? 'Nest' : cool ? 'Cooler' : it!.name; if (this.guideText.textContent !== w) this.guideText.textContent = w; if (nest) this.point(this.guide, NEST.x, NEST.y + 0.7, NEST.z, 78, 22); else if (cool) this.point(this.guide, COOLER.x, ground(COOLER.x, COOLER.z) + 1.1, COOLER.z, 78, 22); else this.point(this.guide, it!.pos.x, it!.pos.y + 0.35, it!.pos.z, 78, 22);
      // the column of light is enough once the gull is in front of it; never cover the gull
      const [gx, gy] = this.at(this.v.copy(g.body.pos).setY(g.body.pos.y + 0.3)), dx = this.px - gx, dy = this.py - gy; this.guide.classList.toggle('on', Math.abs(dx) > 62 || dy > 40 || dy < -58); }
    const D = $('#dream'); D.classList.toggle('on', this.dream); if (this.dream) this.point(D, NEST.x + 0.2, NEST.y + 0.45, NEST.z, 60, 8);
    g.watch.forEach((w, i) => { const el = this.threats[i], P = w.p.pos, warn = (this.warnT[i] -= dt) > 0, inside = this.point(el, P.x, P.y + 2.05, P.z, 70, 22), near = Math.hypot(P.x - g.body.pos.x, P.z - g.body.pos.z) < 22; el.classList.toggle('on', play && w.sees > 0 && !['patrol', 'slip', 'dazed', 'swarmed'].includes(w.state) && (inside ? warn : near)); el.classList.toggle('now', warn); });
    const W = view.w, H = view.h; for (let i = this.pops.length - 1; i >= 0; i--) { const q = this.pops[i], life = q.big ? 1.8 : 1.15; q.t += dt; if (q.t > life) { q.el.remove(); this.pops.splice(i, 1); continue; } const w = this.v.copy(q.at); w.y += q.t * 0.55; w.project(this.camera); q.el.style.opacity = w.z > 1 ? '0' : String(Math.min(1, (life - q.t) * 3)); q.el.style.transform = `translate(${Math.min(W - 90, Math.max(90, (w.x * 0.5 + 0.5) * W)).toFixed(1)}px,${Math.min(H - 40, Math.max(70, (-w.y * 0.5 + 0.5) * H)).toFixed(1)}px) translate(-50%,-50%) scale(${(q.t < 0.12 ? 0.6 + q.t * 5 : Math.max(1, 1.2 - (q.t - 0.12) * 2)).toFixed(2)})`; }
  }
  /** What stands between you and the next present, in one line. */
  private clue(): string {
    const g = this.game, it = g.target; if (!it) return 'Your present is on its way back to its owner'; const the = THE[it.kind], f = g.person(it.spot?.owner), who = f ? f.who[0].toUpperCase() + f.who.slice(1) : ''; if (g.tug.k > 0) return 'Pull! Stay still';
    if (it.loose) return `Pick up ${the} again, quick!`; if (!f) return `Nobody is watching ${the}. Land and pull it loose`; if (f.who === 'bruno' && f.mood === 'calm') return `Bruno sleeps next to ${the}. Land and tiptoe`; if (f.who === 'rosa' && f.mood === 'chase') return g.free(it) ? `Shake Rosa off, then come back for ${the}` : 'Rosa is after you! Lead her away'; if (g.free(it)) return `Quick! Land and pull at ${the}`;
    switch (f.who) {
      case 'otto': return `Otto has ${the}. ` + (f.mood === 'wash' ? 'There he goes!' : g.belly ? 'Drop one on his head' : 'Eat a snack, then drop one on him'); case 'rosa': return `Rosa has ${the}. Snatch her snack!`;
      case 'maya': return `Maya has ${the}. ` + (f.mood === 'flee' ? 'There she goes!' : 'She fears gulls: tap Call near her'); case 'finn': return `Finn has ${the}. ` + (f.mood === 'swim' ? 'There he goes!' : 'Wait for his swim');
      case 'lena': return `Lena has ${the}. Lure a lifeguard into her`; default: return `${who} woke up! Back off until he dozes off`;
    }
  }
  over() { const g = this.game, t = g.tally, n = g.mates.length, left = GANG - n; $('#final').textContent = `Day ${g.day}`; $('#record').textContent = g.won ? 'The cooler is yours' : 'You lost all three feathers'; $('#rank').textContent = g.won ? 'Your chicks are full!' : !left ? 'So close! Your chicks are still hungry.' : `Your chicks are still hungry. ${left} more gull${left === 1 ? '' : 's'} needed.`; const row = (a: string, b: string | number) => `<div><span>${a}</span><b>${b}</b></div>`; $('#tally').innerHTML = row('Gang', `${n} of ${GANG}`) + row('Snacks eaten', t.food) + row('Direct hits', t.splats) + row('Times you were hit', t.hits); }
}
