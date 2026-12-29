import { mkdirSync, writeFileSync } from 'node:fs';
import { Pack } from './core.ts';
import { buildGull } from './gull.ts';
import { buildBeach } from './beach.ts';
import { sandTexture, waterTexture, noiseTexture, groundShade } from './textures.ts';
const out = new URL('../../public/assets/', import.meta.url); mkdirSync(out, { recursive: true });
const save = (name: string, b: Buffer) => { writeFileSync(new URL(name, out), b); console.log(`  -> ${name} ${(b.length / 1024).toFixed(0)} KB`); };
const only = process.argv[2], t0 = Date.now(); console.log('Forging…');
if (!only || only === 'gull') { const p = new Pack(), g = buildGull(); p.mesh('gull', g.mesh, true); p.head.meta.fold = g.fold; save('gull.bin', p.build()); }
if (!only || only === 'beach') { const p = new Pack(), b = buildBeach(); for (const [n, m] of Object.entries(b.meshes)) p.mesh(n, m); p.head.meta = b.meta; save('beach.bin', p.build()); save('ground.png', groundShade(1024, 72, b.blobs)); }
if (!only || only === 'textures') { save('sand.png', sandTexture()); save('water.png', waterTexture()); save('noise.png', noiseTexture()); }
console.log(`Done in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
