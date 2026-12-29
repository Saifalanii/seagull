// Plays ten simulated minutes with random thumbs and checks the gull never breaks: node tools/soak.ts
import * as THREE from 'three';
import { readFileSync } from 'node:fs';
import { GullBody, GULL_SCALE } from '../src/gull/GullBody.ts';
import { GullAnimator } from '../src/gull/GullAnimator.ts';
import { GullRig, CHANNELS } from '../src/gull/GullRig.ts';
import { JI } from '../src/gull/rig.ts';
import { ground, ROCKS } from '../src/world/layout.ts';
import { setRocks, support } from '../src/world/physics.ts';
import { rng } from './forge/core.ts';
const buf = readFileSync(new URL('../public/assets/gull.bin', import.meta.url)), meta = JSON.parse(buf.subarray(4, 4 + buf.readUInt32LE(0)).toString()).meta;
{ const b = readFileSync(new URL('../public/assets/beach.bin', import.meta.url)); setRocks(JSON.parse(b.subarray(4, 4 + b.readUInt32LE(0)).toString()).meta.rocks); }
const r = rng(+(process.argv[2] ?? 1)); Math.random = r;
const rig = new GullRig(new THREE.BufferGeometry(), meta.fold), body = new GullBody(), anim = new GullAnimator(rig, body), inp = { x: 0, y: 0, fly: false, land: false }, modes: Record<string, number> = {};
let cam = 0, next = 0, slips = 0, planted = 0, worst = 0, sunk = 0, far = 0, bad = 0, inRock = 0, jump = 0; const prev = { L: new THREE.Vector3(), R: new THREE.Vector3() }, v = new THREE.Vector3(), last = new THREE.Vector3().copy(body.pos), legs = (anim as any).legs;
for (let f = 0; f < 36000; f++) {
  if (f >= next) { next = f + 20 + r() * 150; const a = r() * 6.28, m = r() < 0.25 ? 0 : 0.2 + r() * 0.8; inp.x = Math.sin(a) * m; inp.y = Math.cos(a) * m; inp.fly = r() < 0.28; inp.land = r() < 0.1; cam += (r() - 0.5) * 2; }
  if (f % 1500 === 0) { body.reset(); body.pos.set((r() - 0.5) * 30, 0, r() * 16 - 3); body.pos.y = Math.max(0, support(body.pos.x, body.pos.z, 99)); body.prev.copy(body.pos); last.copy(body.pos); legs.forEach((L: any) => (L.was = false)); } // back to the sand, or random thumbs end up at sea
  body.step(1 / 120, inp, cam); body.step(1 / 120, inp, cam); modes[body.mode] = (modes[body.mode] ?? 0) + 1;
  rig.mesh.scale.setScalar(GULL_SCALE); rig.mesh.position.copy(body.pos); rig.mesh.rotation.y = body.yaw; rig.mesh.updateMatrixWorld(); anim.update(1 / 60, body.pos, body.yaw);
  for (const c of CHANNELS) if (!Number.isFinite(rig.pose[c])) bad++;
  if (body.mode === 'ground') { legs.forEach((L: any, i: number) => { const k = i ? 'R' : 'L'; v.setFromMatrixPosition(rig.joints[JI['foot' + k]]).applyMatrix4(rig.mesh.matrixWorld); if (L.planted && L.step >= 1 && L.lift < 0.004 && L.was) { planted++; const d = Math.hypot(v.x - prev[k].x, v.z - prev[k].z) * 60; worst = Math.max(worst, d); if (d > 0.25) slips++; } L.was = L.planted && L.lift < 0.004; prev[k].copy(v); }); } else legs.forEach((L: any) => (L.was = false));
  if (body.pos.y < Math.max(ground(body.pos.x, body.pos.z), -0.25) - 0.12) sunk++; far = Math.max(far, Math.hypot(body.pos.x, body.pos.z + 3)); jump = Math.max(jump, last.distanceTo(body.pos)); last.copy(body.pos);
  if (support(body.pos.x, body.pos.z, 99) > body.pos.y + 0.5 && ROCKS.some(([x, z, s]) => Math.hypot(body.pos.x - x, body.pos.z - z) < Math.min(s[0], s[2]) * 0.6)) inRock++;
}
console.log({ modes, bad, sunk, inRock, farthest: +far.toFixed(1), biggestFrameMove: +jump.toFixed(2), plantedSamples: planted, slipPercent: +((100 * slips) / planted).toFixed(2), worstSlip: +worst.toFixed(2) });
