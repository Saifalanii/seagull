import * as THREE from 'three';
import type { Game, GameEvent } from '../game/Game.ts';
import { shoreZ } from '../world/layout.ts';

const LOUD = 1.35, rnd = (a: number, b: number) => a + Math.random() * (b - a);
interface Opt { at?: THREE.Vector3 | null; vol?: number; rate?: number; wait?: number; /** seconds before the same cue may play again */ gap?: number; pan?: number; key?: string }

/** Everything you hear. One short clip per event, placed left or right of the camera and quieter with distance.
 *  Phones allow sound only after a tap, so nothing plays before the first one. */
export class Sound {
  /** what has been played, for the checks */ readonly played: Record<string, number> = {}; ready = false;
  private ctx: AudioContext | null = null; private out!: GainNode; private tail!: AudioNode; private sea!: GainNode; private bank: Record<string, AudioBuffer[]> = {}; private lastOf: Record<string, number> = {}; private pick: Record<string, number> = {};
  private on = true; private v = new THREE.Vector3(); private waveT = 3; private seaT = 0; private cryT = 6; private creakT = 0; private shots = 0; private slipping = false; private camera: THREE.Camera;
  constructor(camera: THREE.Camera) { this.camera = camera; }

  async load(url: string) {
    const AC = window.AudioContext ?? (window as any).webkitAudioContext; if (!AC) return;
    const ctx: AudioContext = (this.ctx = new AC()), comp = ctx.createDynamicsCompressor(); comp.threshold.value = -12; comp.ratio.value = 8; comp.attack.value = 0.003; comp.release.value = 0.18;
    this.out = ctx.createGain(); this.out.gain.value = this.on ? LOUD : 0; this.out.connect(comp).connect(ctx.destination); this.tail = comp; this.sea = ctx.createGain(); this.sea.gain.value = 0; this.sea.connect(this.out);
    const wake = () => { if (this.on && !document.hidden && ctx.state !== 'running') ctx.resume().catch(() => {}); };
    for (const e of ['touchend', 'pointerup', 'click', 'keydown']) window.addEventListener(e, wake, { capture: true, passive: true });
    document.addEventListener('visibilitychange', () => { if (document.hidden) ctx.suspend().catch(() => {}); else wake(); });
    const res = await fetch(url); if (!res.ok) throw new Error(`Could not load ${url} (${res.status})`);
    const buf = await res.arrayBuffer(), hl = new DataView(buf).getUint32(0, true), list: [string, number, number][] = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, hl)));
    const all = await Promise.all(list.map(([, at, n]) => new Promise<AudioBuffer | null>((ok) => ctx.decodeAudioData(buf.slice(4 + hl + at, 4 + hl + at + n), ok, () => ok(null)))));
    list.forEach(([k], i) => { if (all[i]) (this.bank[k] ??= []).push(all[i]!); }); this.ready = true;
  }
  enable(on: boolean) { this.on = on; if (!this.ctx) return; this.out.gain.setTargetAtTime(on ? LOUD : 0, this.ctx.currentTime, 0.03); if (on) this.ctx.resume().catch(() => {}); }
  /** for the checks */ get context() { return this.ctx; } get master() { return this.out; } get end() { return this.tail; }

  play(cue: string, o: Opt = {}) {
    const c = this.ctx, set = this.bank[cue]; if (!c || !set || !this.on || c.state !== 'running') return; const now = c.currentTime, key = o.key ?? cue; if (now - (this.lastOf[key] ?? -9) < (o.gap ?? 0.05)) return; this.lastOf[key] = now;
    let vol = o.vol ?? 1, pan = o.pan ?? 0; if (o.at) { const p = this.v.copy(o.at).applyMatrix4(this.camera.matrixWorldInverse), d = p.length(); vol *= Math.min(1, 9 / (d + 2)); pan = Math.max(-0.75, Math.min(0.75, p.x / (Math.abs(p.z) + 4))); } if (vol < 0.01) return;
    // never the same take twice in a row
    let i = Math.floor(Math.random() * set.length); if (set.length > 1 && i === this.pick[cue]) i = (i + 1) % set.length; this.pick[cue] = i;
    const s = c.createBufferSource(), g = c.createGain(); s.buffer = set[i]; s.playbackRate.value = (o.rate ?? 1) * rnd(0.95, 1.05); g.gain.value = vol; s.connect(g); let end: AudioNode = g; if (pan && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = pan; g.connect(p); end = p; } end.connect(this.out); s.start(now + (o.wait ?? 0)); this.played[cue] = (this.played[cue] ?? 0) + 1;
  }
  private gulls(n: number, vol: number, wait = 0) { for (let i = 0; i < n; i++) this.play('gull', { vol: vol * rnd(0.6, 1), rate: rnd(0.88, 1.15), wait: wait + i * rnd(0.12, 0.26), pan: rnd(-0.7, 0.7), gap: 0 }); }

  event(e: GameEvent, g: Game) {
    const at = e.at;
    switch (e.type) {
      case 'eat': this.play('eat', { vol: 0.85 }); break;
      case 'full': this.play('burp', { vol: 0.6, rate: 1.35, wait: 0.35, gap: 1 }); break;
      case 'steal': this.play('cloth', { vol: 0.7 }); this.play('gull', { vol: 0.28, rate: 1.2, wait: 0.12 }); break;
      case 'bank': this.play('soft', { vol: 0.5 }); for (let i = 0; i < 3; i++) this.play('gull', { vol: 0.2, rate: 2 + i * 0.12, wait: 0.12 + i * 0.13, gap: 0 }); break; // the chicks
      case 'tug': this.play('cloth', { vol: 0.5, rate: 1.25, key: 'tug' }); this.play('creak', { vol: 0.3, rate: 1.7, key: 'tug2' }); break;
      case 'gust': this.play('whoosh', { vol: 0.5, rate: 0.45, key: 'gust' }); break; case 'dropped': this.play('soft', { at, vol: 0.8 }); this.play('gull', { vol: 0.3, rate: 1.2, wait: 0.1 }); break;
      case 'nabbed': this.play('gull', { at, vol: 0.9, rate: 1.35, gap: 0 }); this.play('laugh', { at, vol: 0.5, wait: 0.4 }); break;
      case 'jailed': case 'locked': this.play('thud', { vol: 0.7, rate: 1.3 }); this.play('creak', { vol: 0.6, rate: 1.3 }); this.play('gull', { vol: 0.5, rate: 0.85, wait: 0.5, gap: 0 }); break;
      case 'freed': this.play('creak', { vol: 0.6, rate: 1.6 }); this.play('cackle', { vol: 0.55, wait: 0.2 }); break;
      case 'shout': this.play('gasp', { at, vol: 1, rate: 0.8 }); this.play('whistle', { at, vol: 0.5, wait: 0.5, gap: 1 }); break; case 'hunt': this.play('gasp', { at, vol: 1, rate: 0.7 }); this.play('soft', { at, vol: 0.6 }); break;
      case 'away': this.play('gasp', { at, vol: 1, rate: 1.1, gap: 0.3 }); break;
      case 'splash': this.play('splash', { at, vol: 0.8 }); break;
      case 'zzz': this.play('soft', { at, vol: 0.25, rate: 0.5 }); break;
      case 'join': this.gulls(1, 0.8, 0.7); break;
      case 'ready': this.gulls(4, 0.4, 1.1); break;
      case 'return': this.play('gull', { vol: 0.25, pan: rnd(-0.6, 0.6), gap: 0.5 }); break;
      case 'call': this.play('cackle', { vol: 0.75 }); this.gulls(Math.min(3, e.n ?? 1), 0.4, 0.45); break;
      case 'heave': this.gulls(2, 0.4); this.creakT = 0; break;
      case 'anger': if (e.n! > 1) this.play('whistle', { at, vol: 0.75, wait: 0.25, gap: 1 }); break;
      case 'windup': this.play('cloth', { at, vol: 0.9, rate: 0.85, key: 'arm' }); break;
      case 'swat': this.play('whoosh', { at, vol: 0.7, rate: 1.25, wait: 0.22, key: 'swat' }); break;
      case 'noticed': this.play('gasp', { at, vol: 0.9, gap: 0.4 }); break;
      case 'hit': this.play('slap', { vol: 0.75 }); this.play('gull', { vol: 0.6, rate: 1.3, wait: 0.05, gap: 0 }); break;
      case 'miss': this.play('soft', { at, vol: 0.6 }); break;
      case 'splat': this.play('squish', { at, vol: 1 }); break;
      case 'burst': case 'duck': this.play('squish', { at, vol: 0.6, rate: 1.1 }); break;
      case 'chain': this.play('thud', { at, vol: 1, gap: 0.2 }); break;
      case 'win': this.play('cackle', { vol: 0.7 }); this.gulls(5, 0.5, 0.3); this.play('whoosh', { vol: 0.5, rate: 0.7 }); break;
      case 'feast': if (g.fledging) { this.gulls(6, 0.45, 5.6); this.play('flap', { vol: 0.5, wait: 5.4 }); } this.peep(14); for (let i = 0; i < 9; i++) { this.play('soft', { vol: 0.35, rate: 1.4, wait: 1.3 + i * 0.28, gap: 0 }); if (i % 2) this.play('eat', { vol: 0.5, rate: 1.2, wait: 1.6 + i * 0.35, gap: 0 }); } this.play('burp', { vol: 0.45, rate: 1.9, wait: 5.2 }); break;
      case 'end': if (!g.won) { this.play('whistle', { vol: 0.4 }); this.play('laugh', { vol: 0.6, rate: 0.95, wait: 1.5 }); this.play('eat', { vol: 0.5, wait: 3.4, rate: 0.9 }); } break;
      case 'empty': case 'needair': case 'nogang': case 'hands': this.play('tap', { vol: 0.35, rate: 0.6, gap: 0.3 }); break;
    }
  }
  /** the chicks */ peep(n = 7) { for (let i = 0; i < n; i++) this.play('gull', { vol: 0.24, rate: 2 + Math.random() * 0.35, wait: i * 0.3 + Math.random() * 0.12, gap: 0 }); }
  takeoff() { this.play('flap', { vol: 0.7, rate: 0.9 }); }
  /** wing beats: only the first few of a climb, fading out. Hovering and cruising are silent. */
  flap(climb: number) { if (climb > 0.05) this.play('flap', { vol: 0.2 * climb, rate: 1.05, key: 'beat', gap: 0.18 }); }
  step(speed: number, wet: boolean) { if (wet) this.play('splash', { vol: 0.14, rate: 1.5, key: 'wade', gap: 0.15 }); else this.play('step', { vol: 0.13 + Math.min(0.14, speed * 0.03), rate: 1.35, gap: 0.09 }); }
  land(k: number, water: boolean) { if (water) this.play('splash', { vol: 0.6 }); else this.play('soft', { vol: 0.4 + k * 0.5, rate: 1.1 }); }
  tap() { this.play('tap', { vol: 0.4 }); }

  /** The sea, far-off gulls, and sounds that follow what the game is doing. */
  update(dt: number, g: Game) {
    const c = this.ctx; if (!c || !this.ready || c.state !== 'running') return; const p = this.v.setFromMatrixPosition(this.camera.matrixWorld), far = Math.max(0, p.z - shoreZ(p.x)); this.sea.gain.setTargetAtTime((0.3 + 0.45 / (1 + far * 0.12)) * (g.lunchNow.id === 'storm' ? 1.7 : g.lunchNow.id === 'night' ? 0.8 : 1), c.currentTime, 0.4);
    // the bed: one long beach recording, each pass fading into the next so there is no seam
    this.seaT -= dt; if (this.seaT <= 0 && this.bank.sea) { const b = this.bank.sea[0], t = c.currentTime, s = c.createBufferSource(), e = c.createGain(), from = this.played.sea ? 0 : rnd(0, 20), len = b.duration - from; s.buffer = b; e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(1.1, t + 3); e.gain.setValueAtTime(1.1, t + len - 3); e.gain.linearRampToValueAtTime(0, t + len); s.connect(e).connect(this.sea); s.start(t, from); this.seaT = len - 3; this.played.sea = (this.played.sea ?? 0) + 1; }
    // now and then a bigger wave rolls in over it, somewhere along the shore
    this.waveT -= dt; if (this.waveT <= 0 && this.bank.wave) { const b = this.bank.wave[Math.floor(Math.random() * this.bank.wave.length)], rate = rnd(0.5, 0.78), len = b.duration / rate, t = c.currentTime, s = c.createBufferSource(), e = c.createGain(), vol = rnd(0.3, 0.7); s.buffer = b; s.playbackRate.value = rate; e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(vol, t + len * 0.35); e.gain.setValueAtTime(vol, t + len * 0.5); e.gain.linearRampToValueAtTime(0, t + len); s.connect(e); let end: AudioNode = e; if (c.createStereoPanner) { const q = c.createStereoPanner(); q.pan.value = rnd(-0.6, 0.6); e.connect(q); end = q; } end.connect(this.sea); s.start(t); this.waveT = len * rnd(0.7, 1.5); this.played.wave = (this.played.wave ?? 0) + 1; }
    this.cryT -= dt; if (this.cryT <= 0) { this.cryT = rnd(9, 20); this.play('gull', { vol: rnd(0.05, 0.1), rate: rnd(0.85, 1), pan: rnd(-0.7, 0.7), key: 'far' }); }
    if (g.shots.length > this.shots) this.play('whoosh', { at: g.shots[g.shots.length - 1].pos, vol: 0.8 }); this.shots = g.shots.length;
    const down = g.watch.find((w) => w.state === 'slip'), slip = !!down; if (down && !this.slipping) this.play('thud', { at: down.p.pos, vol: 1, wait: 0.45, gap: 0.2 }); this.slipping = slip;
    if (g.cooler.lifting && g.phase === 'play') { this.creakT -= dt; if (this.creakT <= 0) { this.creakT = rnd(0.5, 0.9); this.play('creak', { at: g.cooler.pos, vol: 0.8, rate: 0.85 + g.cooler.k * 0.35 }); } }
  }
}
