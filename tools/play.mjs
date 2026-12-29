// Scripted playthroughs in a real browser: node tools/play.mjs <out.png> '<steps json>' [cols] [w] [h]
// step: { js?: string (runs with g = game), run?: seconds, shot?: bool, label?: string }
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const [out, json, cols = 4, w = 390, h = 844] = process.argv.slice(2), steps = JSON.parse(json);
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: +w, height: +h } }); const log = [];
p.on('console', (m) => /error|warn/i.test(m.type()) && !/GPU stall|will no longer/.test(m.text()) && log.push(m.text().slice(0, 1800))); p.on('pageerror', (e) => log.push('PAGE ' + e.stack));
await p.goto((process.env.URL ?? 'http://localhost:5173/') + '?test'); await p.waitForFunction('window.game?.ready', null, { timeout: 120000 }).catch(() => { console.log(log.join('\n')); process.exit(1); });
await p.addStyleTag({ content: '#load{display:none!important}' + (process.env.NOUI ? '#stick,#fly,#gear,#hints{display:none!important}' : '') });
const shots = [];
for (const s of steps) { const r = await p.evaluate(({ js, run }) => { const g = window.game; const x = js ? new Function('g', js)(g) : 0; if (run) g.run(run); else if (!js) g.draw(); return x; }, s); if (r) console.log(s.label ?? '', JSON.stringify(r)); if (s.shot !== false) shots.push((await p.screenshot({ type: 'jpeg', quality: 90, timeout: 120000 })).toString('base64')); }
if (log.length) console.log([...new Set(log)].join('\n'));
const s = await b.newPage({ viewport: { width: Math.min(cols, shots.length) * w, height: Math.ceil(shots.length / cols) * h } }); await s.setContent(`<style>body{margin:0;display:grid;grid-template-columns:repeat(${Math.min(cols, shots.length)},${w}px)}img{display:block}</style>` + shots.map((x) => `<img src="data:image/jpeg;base64,${x}">`).join('')); await s.screenshot({ path: out, timeout: 120000 }); await b.close();
