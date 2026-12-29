import { view } from '../core/view.ts';
import type { GullInput } from '../gull/GullBody.ts';

/** Floating stick on the left; up, down, drop and look-drag on the right. Keyboard and mouse work too. */
export class Controls {
  readonly state: GullInput = { x: 0, y: 0, fly: false, land: false };
  onLook: (dx: number, dy: number) => void = () => {}; onFirst: (what: 'move' | 'fly' | 'land' | 'look' | 'aim') => void = () => {}; onPoop: () => void = () => {}; onCall: () => void = () => {};
  private stick: { id: number; x: number; y: number } | null = null; private lookId = -1; private lx = 0; private ly = 0; private flyId = -1;  private keys = new Set<string>();
  private base: HTMLElement; private knob: HTMLElement; private fly: HTMLElement; private down: HTMLElement;
  constructor(root: HTMLElement) {
    this.base = root.querySelector('#stick')!; this.knob = root.querySelector('#knob')!; this.fly = root.querySelector('#fly')!; this.down = root.querySelector('#down')!;
    const pad = root.querySelector<HTMLElement>('#pad')!, R = 44;
    // Up and Down share one thumb: slide from one to the other without letting go
    const lift = (dir: number) => { this.state.fly = dir > 0; this.state.land = dir < 0; this.fly.classList.toggle('on', dir > 0); this.down.classList.toggle('on', dir < 0); };
    for (const [b, dir] of [[this.fly, 1], [this.down, -1]] as const) {
      b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); if (this.flyId >= 0) return; this.flyId = e.pointerId; try { b.setPointerCapture(e.pointerId); } catch {} lift(dir); this.onFirst(dir > 0 ? 'fly' : 'land'); });
      b.addEventListener('pointermove', (e) => { if (e.pointerId !== this.flyId) return; const r = this.fly.getBoundingClientRect(), q = this.down.getBoundingClientRect(), mid = (view.at(r.x + r.width / 2, r.y + r.height / 2)[1] + view.at(q.x + q.width / 2, q.y + q.height / 2)[1]) / 2, y = view.at(e.clientX, e.clientY)[1]; if (Math.abs(y - mid) > 8) lift(y < mid ? 1 : -1); });
      for (const t of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) b.addEventListener(t, (e) => { if (e.pointerId === this.flyId) { this.flyId = -1; lift(0); } });
    }
    const button = (id: string, act: () => void) => { const b = root.querySelector<HTMLElement>(id)!; b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); b.classList.add('on'); act(); }); for (const t of ['pointerup', 'pointercancel', 'pointerleave'] as const) b.addEventListener(t, () => b.classList.remove('on')); };
    button('#poop', () => this.onPoop()); button('#call', () => this.onCall());
    addEventListener('keydown', (e) => { if (e.repeat) return; if (e.code === 'KeyQ') this.onPoop(); if (e.code === 'KeyE') this.onCall(); });
    // a thumb resting on the button can still nudge the view
    pad.addEventListener('pointerdown', (e) => { e.preventDefault(); try { pad.setPointerCapture(e.pointerId); } catch {}
      const [ex, ey] = view.at(e.clientX, e.clientY), left = ex < view.w * 0.45 && ey > view.h * 0.18 && e.pointerType !== 'mouse';
      if (left && !this.stick) { const x = Math.max(R + 12, ex), y = Math.min(view.h - R - 14, ey); this.stick = { id: e.pointerId, x, y }; this.base.style.transform = `translate(${x}px,${y}px)`; this.base.classList.add('on'); this.move(ex, ey, R); }
      else if (this.lookId < 0) { this.lookId = e.pointerId; this.lx = ex; this.ly = ey; } });
    pad.addEventListener('pointermove', (e) => { const [ex, ey] = view.at(e.clientX, e.clientY); if (this.stick?.id === e.pointerId) this.move(ex, ey, R); else if (e.pointerId === this.lookId) { this.onLook(ex - this.lx, ey - this.ly); this.lx = ex; this.ly = ey; this.onFirst('look'); } });
    const up = (e: PointerEvent) => { if (this.stick?.id === e.pointerId) { this.stick = null; this.state.x = this.state.y = 0; this.base.classList.remove('on', 'run'); this.knob.style.transform = ''; this.base.style.transform = ''; } if (e.pointerId === this.lookId) this.lookId = -1; };
    for (const t of ['pointerup', 'pointercancel'] as const) pad.addEventListener(t, up);
    addEventListener('keydown', (e) => { this.keys.add(e.code); if (e.code === 'Space') { e.preventDefault(); lift(1); } if (e.code === 'KeyC') lift(-1); this.fromKeys(); });
    addEventListener('keyup', (e) => { this.keys.delete(e.code); if (e.code === 'Space' || e.code === 'KeyC') lift(0); this.fromKeys(); });
    addEventListener('blur', () => { this.keys.clear(); this.state.x = this.state.y = 0; lift(0); this.stick = null; this.lookId = this.flyId = -1; this.base.classList.remove('on', 'run'); });
    // keep Safari from zooming, selecting or bouncing the page
    for (const t of ['gesturestart', 'gesturechange', 'contextmenu', 'dblclick', 'selectstart']) document.addEventListener(t, (e) => e.preventDefault(), { passive: false });
    document.addEventListener('touchmove', (e) => { if (!(e.target as HTMLElement).closest('.sheet')) e.preventDefault(); }, { passive: false });
  }
  private fromKeys() { if (this.stick) return; const k = (a: string, b: string) => (this.keys.has(a) || this.keys.has(b) ? 1 : 0); const x = k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft'), y = k('KeyW', 'ArrowUp') - k('KeyS', 'ArrowDown'), m = Math.hypot(x, y) || 1, s = this.keys.has('ShiftLeft') ? 0.5 : 1; this.state.x = (x / m) * s; this.state.y = (y / m) * s; if (x || y) this.onFirst('move'); }
  private move(px: number, py: number, R: number) {
    const s = this.stick!; let dx = px - s.x, dy = py - s.y; const l = Math.hypot(dx, dy);
    if (l > R * 1.5) { s.x += (dx / l) * (l - R * 1.5); s.y += (dy / l) * (l - R * 1.5); this.base.style.transform = `translate(${s.x}px,${s.y}px)`; dx = px - s.x; dy = py - s.y; }
    const q = Math.hypot(dx, dy) || 1, m = Math.min(1, q / R), out = m < 0.1 ? 0 : (m - 0.1) / 0.9; this.state.x = (dx / q) * out; this.state.y = (-dy / q) * out; this.knob.style.transform = `translate(${(dx / q) * m * R}px,${(dy / q) * m * R}px)`; this.base.classList.toggle('run', out > 0.8); if (out > 0) this.onFirst('move');
  }
}
