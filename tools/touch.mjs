// End-to-end check of the built game with real touch events: node tools/touch.mjs <outdir> [upright]
// "upright" holds the phone in portrait, where the page draws itself turned a quarter.
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const out = process.argv[2] ?? '.', upright = process.argv[3] === 'upright', url = process.env.URL ?? 'http://localhost:4173/', W = 667, H = 375;
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const c = await b.newContext({ viewport: upright ? { width: H, height: W } : { width: W, height: H }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 }), p = await c.newPage(), errors = [];
p.on('pageerror', (e) => errors.push(e.message)); p.on('console', (m) => m.type() === 'error' && errors.push(m.text())); p.on('response', (r) => r.status() >= 400 && errors.push(r.status() + ' ' + r.url()));
await p.goto(url + '?probe'); await p.waitForSelector('body.ready', { timeout: 40000 });
// software drawing is slow, and this checks behaviour, not pixels
await p.evaluate(() => { window.probe.renderer.setPixelRatio(0.35); });
const res = {}, ok = (n, v) => { res[n] = v ? 'ok' : 'FAIL'; }; await p.tap('#play'); ok('start button', await p.waitForFunction(() => window.probe.game.phase === 'play', null, { timeout: 5000 }).then(() => true, () => false));
const cdp = await c.newCDPSession(p), flip = ([x, y, id]) => (upright ? { x: H - y, y: x, id } : { x, y, id }), touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(flip) });
/** middle of an element in game coordinates */
const mid = async (s) => { const r = await p.locator(s).boundingBox(), x = r.x + r.width / 2, y = r.y + r.height / 2; return upright ? [y, H - x] : [x, y]; };
const st = () => p.evaluate(() => { const g = window.probe; return { mode: g.body.mode, x: g.body.pos.x, y: g.body.pos.y, z: g.body.pos.z, v: g.body.speed, cam: g.cam.yaw }; });
const until = async (f, ms = 9000) => { const t = Date.now(); while (Date.now() - t < ms) { const s = await st(); if (f(s)) return s; await p.waitForTimeout(60); } return null; };
await p.evaluate(() => { const g = window.probe.game; g.guard.pos.set(20, 0, 9); g.time = 140; g.items.length = 0; });
const inside = await p.evaluate(() => ['#fly', '#poop', '#call', '#crew', '#clock', '#mood', '#gear', '#todo'].every((s) => { const r = document.querySelector(s).getBoundingClientRect(); return r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight; })), clear = await p.evaluate(() => { const r = ['#fly', '#poop', '#call', '#crew', '#clock', '#mood', '#gear', '#todo'].map((s) => document.querySelector(s).getBoundingClientRect()); return r.every((a, i) => r.every((b, j) => i >= j || a.right <= b.left + 1 || b.right <= a.left + 1 || a.bottom <= b.top + 1 || b.bottom <= a.top + 1)); }); ok('every control on screen, none overlapping', inside && clear);
const s0 = await st(); await touch('touchStart', [[90, 280, 1]]); await touch('touchMove', [[90, 266, 1]]); ok('light push walks', await until((s) => s.v > 0.4 && s.v < 1.8 && s.z < s0.z - 0.3)); await touch('touchMove', [[90, 200, 1]]); ok('full push runs', await until((s) => s.v > 3));
const [fx, fy] = await mid('#fly'); await touch('touchStart', [[90, 200, 1], [fx, fy, 2]]); ok('second thumb takes off while running', await until((s) => s.mode === 'air')); ok('one tap climbs to cruising height', await until((s) => s.y > 2.8)); await touch('touchEnd', []); ok('let go and it hovers', await until((s) => s.mode === 'air' && s.v < 0.1));
await p.evaluate(() => { const g = window.probe; g.game.belly = 2; g.body.pos.set(0, 3.6, 3); }); await p.waitForFunction(() => window.probe.game.aim.on); await touch('touchStart', [[...(await mid('#poop')), 7]]); ok('drop button drops one', await p.evaluate(() => window.probe.game.belly === 1)); await touch('touchEnd', []);
await p.evaluate(() => { window.probe.game.mates.push({ state: 'follow', t: 0, back: 0 }); }); await touch('touchStart', [[...(await mid('#call')), 8]]); ok('call button sends the gang', await p.evaluate(() => window.probe.game.guardState === 'swarmed')); await touch('touchEnd', []);
const h0 = await st(); await touch('touchStart', [[90, 280, 9]]); await touch('touchMove', [[138, 280, 9]]); ok('stick right flies right', await until((s) => s.mode === 'air' && s.x > h0.x + 1 || s.x < h0.x - 1).then((s) => s && Math.sign(s.x - h0.x) === -Math.sign(Math.cos(h0.cam)) * -1 * -1)); await touch('touchEnd', []);
await p.screenshot({ path: out + (upright ? '/touch-upright.png' : '/touch.png') });
await touch('touchStart', [[fx, fy, 5]]); await touch('touchEnd', []); ok('land button lands', await until((s) => s.mode !== 'air', 12000)); ok('stops when released', await until((s) => s.v < 0.1));
const a = await st(); await touch('touchStart', [[420, 150, 3]]); for (let i = 1; i < 7; i++) await touch('touchMove', [[420 - i * 12, 150, 3]]); await touch('touchEnd', []); const z = await st(); ok('drag looks around', Math.abs(z.cam - a.cam) > 0.2);
await p.tap('#gear'); await p.tap('#quality [data-v=low]'); await p.tap('#showfps [data-v="1"]'); await p.tap('#close'); await p.reload(); await p.waitForSelector('body.ready'); ok('settings and tips survive a reload', await p.evaluate(() => { const s = JSON.parse(localStorage['beach-bandit']); return s.quality === 'low' && s.fps && s.seen.move && s.seen.fly && s.seen.call && s.seen.look && !document.querySelector('#fps').hidden; }));
ok('no errors', !errors.length); console.log(res, errors); await b.close(); process.exit(Object.values(res).includes('FAIL') ? 1 : 0);
