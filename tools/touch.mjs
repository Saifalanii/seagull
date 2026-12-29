// End-to-end check of the built game with real touch events: node tools/touch.mjs <outdir>
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const out = process.argv[2] ?? '.', url = process.env.URL ?? 'http://localhost:4173/';
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
// small canvas: software rendering is slow, and this checks behaviour, not pixels
const c = await b.newContext({ viewport: { width: 195, height: 422 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 }), p = await c.newPage(), errors = [];
p.on('pageerror', (e) => errors.push(e.message)); p.on('console', (m) => m.type() === 'error' && errors.push(m.text())); p.on('response', (r) => r.status() >= 400 && errors.push(r.status() + ' ' + r.url()));
await p.goto(url + '?probe'); await p.waitForSelector('body.ready', { timeout: 40000 });
await p.tap('#play'); await p.waitForFunction(() => window.probe.game.phase === 'play');
const cdp = await c.newCDPSession(p), touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id]) => ({ x, y, id })) });
const st = () => p.evaluate(() => { const g = window.probe; return { mode: g.body.mode, x: +g.body.pos.x.toFixed(2), y: +g.body.pos.y.toFixed(2), z: +g.body.pos.z.toFixed(2), v: +g.body.speed.toFixed(2), cam: +g.cam.yaw.toFixed(2), yaw: +g.body.yaw.toFixed(3) }; });
const until = async (f, ms = 9000) => { const t = Date.now(); while (Date.now() - t < ms) { const s = await st(); if (f(s)) return s; await p.waitForTimeout(80); } return null; };
const res = {}, ok = (n, v) => { res[n] = v ? 'ok' : 'FAIL'; }; const s0 = await st();
await touch('touchStart', [[60, 300, 1]]); await touch('touchMove', [[60, 288, 1]]); ok('light push walks', await until((s) => s.v > 0.4 && s.v < 1.7 && Math.hypot(s.x - s0.x, s.z - s0.z) > 0.3));
await touch('touchMove', [[60, 215, 1]]); ok('full push runs', await until((s) => s.v > 3));
const fly = await p.locator('#fly').boundingBox(), fx = fly.x + fly.width / 2, fy = fly.y + fly.height / 2;
await touch('touchStart', [[60, 215, 1], [fx, fy, 2]]); ok('second thumb takes off while running', await until((s) => s.mode === 'air')); ok('one tap climbs to cruising height', await until((s) => s.y > 2.8));
await p.screenshot({ path: out + '/touch.png' });
const pb = await p.locator('#poop').boundingBox(); await p.evaluate(() => { window.probe.game.belly = 2; }); await p.waitForFunction(() => window.probe.game.aim.on); await touch('touchEnd', []); await touch('touchStart', [[pb.x + pb.width / 2, pb.y + pb.height / 2, 7]]); ok('drop button drops one', await p.evaluate(() => window.probe.game.belly === 1)); await touch('touchEnd', []); ok('let go and it hovers', await until((s) => s.mode === 'air' && s.v < 0.1)); await touch('touchStart', [[60, 300, 8]]); const h0 = await st(); await touch('touchMove', [[60, 262, 8]]); ok('stick flies it', await until((s) => s.mode === 'air' && s.v > 3 && Math.hypot(s.x - h0.x, s.z - h0.z) > 1)); await touch('touchEnd', []);
await touch('touchStart', [[fx, fy, 5]]); await touch('touchEnd', []); ok('land button lands', await until((s) => s.mode !== 'air', 12000)); ok('stops when released', await until((s) => s.v < 0.1));
const a = await st(); await touch('touchStart', [[150, 150, 3]]); for (let i = 1; i < 7; i++) await touch('touchMove', [[150 - i * 10, 150, 3]]); await touch('touchEnd', []); const z = await st(); ok('drag looks around', Math.abs(z.cam - a.cam) > 0.2);
await p.tap('#gear'); await p.selectOption('#quality', 'low'); await p.check('#showfps'); await p.tap('#close'); await p.reload(); await p.waitForSelector('body.ready'); ok('settings and hints survive a reload', await p.evaluate(() => { const s = JSON.parse(localStorage['beach-bandit']); return s.quality === 'low' && s.fps && s.seen.move && s.seen.fly && s.seen.look && !document.querySelector('#fps').hidden && !['move', 'fly', 'land', 'look'].includes(document.querySelector('#hints').dataset.show); }));
await p.setViewportSize({ width: 422, height: 195 }); ok('landscape asks to rotate', await p.evaluate(() => getComputedStyle(document.querySelector('#turn')).display === 'grid'));
ok('no errors', !errors.length); console.log(res, errors); await b.close(); process.exit(Object.values(res).includes('FAIL') ? 1 : 0);
