// Flight feel checks: node tools/flight.ts
import { GullBody } from '../src/gull/GullBody.ts';
const H = 1 / 120, fly = (setup: (b: GullBody) => void, inp: { x: number; y: number; fly: boolean; land: boolean }, until: (b: GullBody, t: number) => boolean) => { const b = new GullBody(); b.mode = 'air'; b.airTime = 2; b.speed = 5; setup(b); let t = 0, edge = false; b.onEvent = (e) => (edge ||= e === 'edge'); while (!until(b, t) && t < 40) { b.step(H, inp, 0); t += H; } return { t: +t.toFixed(2), turned: +b.yaw.toFixed(3), y: +b.pos.y.toFixed(2), mode: b.mode, impact: +b.impact.toFixed(2), edge }; };
const at = (x: number, y: number, z: number, yaw: number) => (b: GullBody) => { b.pos.set(x, y, z); b.yaw = yaw; };
const N = { x: 0, y: 0, fly: false, land: false };
let worst = 0; for (let x = -24; x <= 24; x += 4) for (let y = 5; y <= 11; y += 2) { const r = fly(at(x, y, 22, Math.PI), { ...N, y: 1, x: 0.15, fly: true }, (b) => b.pos.z < -22); worst = Math.max(worst, Math.abs(r.turned - Math.PI), r.edge ? 9 : 0); }
console.log('straight across the whole map, thumb slightly off centre: worst turn', worst.toFixed(4));
for (const h of [3, 6, 11]) console.log(`from ${h} m: land button`, fly(at(0, h, 4, 3), { ...N, land: true }, (b) => b.mode !== 'air'), 'stick back', fly(at(0, h, 4, 3), { ...N, y: -1 }, (b) => b.mode !== 'air').t, 's, glide', fly(at(0, h, 4, 3), N, (b) => b.mode !== 'air').t, 's');
console.log('rim', fly(at(0, 9, -30, Math.PI), { ...N, y: 1, fly: true }, (_b, t) => t > 6));
