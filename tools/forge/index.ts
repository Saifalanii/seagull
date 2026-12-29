import { mkdirSync, writeFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { Pack, simplify } from './core.ts';
import { buildGull } from './gull.ts';
import { buildBeach } from './beach.ts';
import { buildHuman } from './human.ts';
import { ITEMS } from './items.ts';
import { SPAN } from '../../src/world/layout.ts';
import { CAST } from '../../src/people/rig.ts';
import { packSounds } from './sounds.ts';
import { sandTexture, waterTexture, noiseTexture, groundShade } from './textures.ts';
const out = new URL('../../public/assets/', import.meta.url); mkdirSync(out, { recursive: true });
const save = (name: string, b: Buffer) => { writeFileSync(new URL(name, out), b); console.log(`  -> ${name} ${(b.length / 1024).toFixed(0)} KB`); };
const only = process.argv[2], t0 = Date.now(); console.log('Forging…');
// each part is independent, so a full build runs them side by side
const PARTS = ['gull', 'beach', 'items', 'textures', 'sounds', ...CAST], group = only === 'people' ? [...CAST] : only ? null : PARTS;
if (group) { let bad = 0; const run = async () => { for (let n = group.shift(); n; n = group.shift()) await new Promise<void>((ok) => spawn(process.execPath, [process.argv[1], n!], { stdio: 'inherit' }).on('exit', (c) => { bad ||= c ?? 1; ok(); })); }; await Promise.all(Array.from({ length: Math.max(1, availableParallelism() - 1) }, run)); if (!bad) console.log(`Forged everything in ${((Date.now() - t0) / 1000).toFixed(1)}s`); process.exit(bad); }
if (only === 'gull') { const p = new Pack(), g = buildGull(); p.mesh('gull', g.mesh, true); p.mesh('shade', simplify(g.mesh, 11000, 0), true); p.mesh('mate', buildGull(true).mesh, true); p.head.meta.fold = g.fold; save('gull.bin', p.build()); }
if (only === 'beach') { const p = new Pack(), b = buildBeach(); for (const [n, m] of Object.entries(b.meshes)) p.mesh(n, m); p.head.meta = b.meta; save('beach.bin', p.build()); save('ground.png', groundShade(2048, SPAN, b.blobs)); }
for (const c of CAST) if (only === c) { const p = new Pack(); const h = buildHuman(c); p.mesh(c, h, true); p.mesh('shade', simplify(h, 2600, 0), true); save(`${c}.bin`, p.build()); }
if (only === 'items') { const p = new Pack(); for (const [n, f] of Object.entries(ITEMS)) p.mesh(n, f()); save('items.bin', p.build()); }
if (only === 'textures') { save('sand.png', sandTexture()); save('water.png', waterTexture()); save('noise.png', noiseTexture()); }
if (only === 'sounds') packSounds(out);
console.log(`Done in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
