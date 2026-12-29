// Contact sheets of the gull for visual review: node tools/shots.mjs <out.png> <json views> [w] [h]
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url); let pw; try { pw = require('playwright'); } catch { pw = createRequire('/')(process.env.PW ?? 'playwright'); }
const [out, json, w = 480, h = 480] = process.argv.slice(2), views = JSON.parse(json);
const b = await pw.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: +w, height: +h } });
p.on('console', (m) => /error|warn/i.test(m.type()) && !/GPU stall/.test(m.text()) && console.log(m.text().slice(0, 1500))); p.on('pageerror', (e) => console.log('PAGE', e.message));
await p.goto('http://localhost:5173/viewer.html'); await p.waitForFunction('window.ready', null, { timeout: 60000 });
const shots = [];
for (const v of views) { shots.push(await p.evaluate((v) => { (v.item || v.mate ? window.view3 : v.who || v.items ? window.view2 : window.view)(v); return document.querySelector('canvas').toDataURL('image/jpeg', 0.92); }, v)); }
const cols = Math.min(+(process.env.COLS ?? 3), views.length), rows = Math.ceil(views.length / cols);
const s = await b.newPage({ viewport: { width: cols * w, height: rows * h } });
await s.setContent(`<style>body{margin:0;display:grid;grid-template-columns:repeat(${cols},${w}px)}img{display:block}</style>` + shots.map((x) => `<img src="${x}">`).join('')); await s.screenshot({ path: out }); await b.close();
