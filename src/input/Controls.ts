import type { GullInput } from '../gull/GullBody.ts';

/** Floating stick on the left, fly button and look-drag on the right. Keyboard and mouse work too. */
export class Controls {
  readonly state: GullInput = { x: 0, y: 0, fly: false, land: false };
  onLook: (dx: number, dy: number) => void = () => {}; onFirst: (what: 'move' | 'fly' | 'land' | 'look' | 'aim') => void = () => {}; onPoop: () => void = () => {};
  private stick: { id: number; x: number; y: number } | null = null; private lookId = -1; private lx = 0; private ly = 0; private flyId = -1; private keys = new Set<string>();
  private base: HTMLElement; private knob: HTMLElement; private fly: HTMLElement;
  constructor(root: HTMLElement) {
    this.base = root.querySelector('#stick')!; this.knob = root.querySelector('#knob')!; this.fly = root.querySelector('#fly')!;
    const pad = root.querySelector<HTMLElement>('#pad')!, R = 54;
    this.fly.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); if (this.flyId >= 0) return; this.flyId = e.pointerId; this.fly.setPointerCapture(e.pointerId); this.state.fly = true; this.fly.classList.add('on'); this.onFirst('fly'); });
    const land = root.querySelector<HTMLElement>('#land')!, landUp = () => { this.state.land = false; land.classList.remove('on'); };
    land.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); land.setPointerCapture(e.pointerId); this.state.land = true; land.classList.add('on'); this.onFirst('land'); });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) land.addEventListener(t, landUp);
    addEventListener('keydown', (e) => { if (e.code === 'KeyE') { this.state.land = true; this.onFirst('land'); } }); addEventListener('keyup', (e) => { if (e.code === 'KeyE') landUp(); }); addEventListener('blur', landUp);
    const poop = root.querySelector<HTMLElement>('#poop')!; poop.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); poop.classList.add('on'); this.onPoop(); }); for (const t of ['pointerup', 'pointercancel', 'pointerleave'] as const) poop.addEventListener(t, () => poop.classList.remove('on'));
    addEventListener('keydown', (e) => { if (e.code === 'KeyQ' && !e.repeat) this.onPoop(); });
    const flyUp = (e: PointerEvent) => { if (e.pointerId === this.flyId) { this.flyId = -1; this.state.fly = false; this.fly.classList.remove('on'); } };
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) this.fly.addEventListener(t, flyUp);
    // a thumb resting on the button can still nudge the view
    pad.addEventListener('pointerdown', (e) => { e.preventDefault(); try { pad.setPointerCapture(e.pointerId); } catch {}
      const left = e.clientX < innerWidth * 0.52 && e.clientY > innerHeight * 0.38 && e.pointerType !== 'mouse';
      if (left && !this.stick) { const x = Math.max(R + 12, e.clientX), y = Math.min(innerHeight - R - 14, e.clientY); this.stick = { id: e.pointerId, x, y }; this.base.style.transform = `translate(${x}px,${y}px)`; this.base.classList.add('on'); this.move(e.clientX, e.clientY, R); }
      else if (this.lookId < 0) { this.lookId = e.pointerId; this.lx = e.clientX; this.ly = e.clientY; } });
    pad.addEventListener('pointermove', (e) => { if (this.stick?.id === e.pointerId) this.move(e.clientX, e.clientY, R); else if (e.pointerId === this.lookId) { this.onLook(e.clientX - this.lx, e.clientY - this.ly); this.lx = e.clientX; this.ly = e.clientY; this.onFirst('look'); } });
    const up = (e: PointerEvent) => { if (this.stick?.id === e.pointerId) { this.stick = null; this.state.x = this.state.y = 0; this.base.classList.remove('on', 'run'); this.knob.style.transform = ''; this.base.style.transform = ''; } if (e.pointerId === this.lookId) this.lookId = -1; };
    for (const t of ['pointerup', 'pointercancel'] as const) pad.addEventListener(t, up);
    addEventListener('keydown', (e) => { this.keys.add(e.code); if (e.code === 'Space') { e.preventDefault(); this.state.fly = true; this.fly.classList.add('on'); } this.fromKeys(); });
    addEventListener('keyup', (e) => { this.keys.delete(e.code); if (e.code === 'Space') { this.state.fly = false; this.fly.classList.remove('on'); } this.fromKeys(); });
    addEventListener('blur', () => { this.keys.clear(); this.state.x = this.state.y = 0; this.state.fly = false; this.stick = null; this.lookId = this.flyId = -1; this.base.classList.remove('on', 'run'); this.fly.classList.remove('on'); });
    // keep Safari from zooming, selecting or bouncing the page
    for (const t of ['gesturestart', 'gesturechange', 'contextmenu', 'dblclick', 'selectstart']) document.addEventListener(t, (e) => e.preventDefault(), { passive: false });
    document.addEventListener('touchmove', (e) => { if (!(e.target as HTMLElement).closest('.sheet')) e.preventDefault(); }, { passive: false });
  }
  private fromKeys() { if (this.stick) return; const k = (a: string, b: string) => (this.keys.has(a) || this.keys.has(b) ? 1 : 0); const x = k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft'), y = k('KeyW', 'ArrowUp') - k('KeyS', 'ArrowDown'), m = Math.hypot(x, y) || 1, s = this.keys.has('ShiftLeft') ? 0.5 : 1; this.state.x = (x / m) * s; this.state.y = (y / m) * s; if (x || y) this.onFirst('move'); }
  private move(px: number, py: number, R: number) {
    const s = this.stick!; let dx = px - s.x, dy = py - s.y; const l = Math.hypot(dx, dy);
    if (l > R * 1.5) { s.x += (dx / l) * (l - R * 1.5); s.y += (dy / l) * (l - R * 1.5); this.base.style.transform = `translate(${s.x}px,${s.y}px)`; dx = px - s.x; dy = py - s.y; }
    const q = Math.hypot(dx, dy) || 1, m = Math.min(1, q / R), out = m < 0.12 ? 0 : (m - 0.12) / 0.88; this.state.x = (dx / q) * out; this.state.y = (-dy / q) * out; this.knob.style.transform = `translate(${(dx / q) * m * R}px,${(dy / q) * m * R}px)`; this.base.classList.toggle('run', out > 0.62); if (out > 0) this.onFirst('move');
  }
}
