// Packs sounds/<cue>-<n>.mp3 into one file for the game: length, JSON list, then the clips.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
export function packSounds(out: URL) {
  const dir = new URL('../../sounds/', import.meta.url), files = readdirSync(dir).filter((f) => f.endsWith('.mp3')).sort(), data = files.map((f) => readFileSync(new URL(f, dir))); let at = 0;
  const list = files.map((f, i) => { const e = [f.replace(/-\d+\.mp3$/, ''), at, data[i].length]; at += data[i].length; return e; }), head = Buffer.from(JSON.stringify(list)), len = Buffer.alloc(4); len.writeUInt32LE(head.length);
  writeFileSync(new URL('sounds.bin', out), Buffer.concat([len, head, ...data])); console.log(`  -> sounds.bin ${Math.round(at / 1024)} KB, ${files.length} clips`);
}
