import { ground, PROPS, PALMS, ROCKS, WORLD_R, WIDE, WALK_X, WALK_Z, SEA, NEST, COOLER, CAGE } from './layout.ts';

export const CANOPY_R = 1.32, CANOPY_TOP = 2.5;
interface Disc { x: number; z: number; r: number; top: number }
/** Something with a top to stand on. `y` gives its surface height above its base, or -Infinity beside it. */
interface Perch { x: number; z: number; r: number; y: (dx: number, dz: number) => number; base: number; thick: number; cloth?: boolean }

/** umbrellas are folded in bad weather and after dark: nothing to stand on or under */
export const shade = { open: true };
const discs: Disc[] = [], perches: Perch[] = [];
for (const p of PROPS) {
  const g = ground(...p.at), [x, z] = p.at, disc = (r: number, top: number, ax = x, az = z) => discs.push({ x: ax, z: az, r, top: g + top });
  if (p.kind === 'umbrella') { disc(0.06, 2); perches.push({ x, z, r: CANOPY_R, y: (a, b) => CANOPY_TOP - 0.5 * Math.pow(Math.hypot(a, b) / CANOPY_R, 1.7), base: g, thick: 0.35, cloth: true }); }
  else if (p.kind === 'tower') {
    const c = Math.cos(p.yaw), s = Math.sin(p.yaw), local = (a: number, b: number): [number, number] => [a * c - b * s, a * s + b * c];
    disc(1.25, 1.55); disc(0.85, 3, x - 0.35 * s, z - 0.35 * c);
    perches.push({ x, z, r: 1.8, y: (a, b) => { const [u, v] = local(a, b); return Math.max(Math.abs(u), Math.abs(v)) < 1.3 ? 1.72 : -Infinity; }, base: g, thick: 0.45 });
    perches.push({ x, z, r: 1.9, y: (a, b) => { const [u, v] = local(a, b); return Math.abs(u) < 1.1 && Math.abs(v + 0.33) < 1.12 ? 3.68 - Math.abs(u) * 0.48 : -Infinity; }, base: g, thick: 0.4 });
  }
  else if (p.kind === 'cooler') { disc(0.4, 0.42); perches.push({ x, z, r: 0.36, y: () => 0.505, base: g, thick: 0.4 }); }
  else if (p.r) disc(p.r, p.h ?? 1);
}
for (const p of PALMS) discs.push({ x: p.at[0], z: p.at[1], r: 0.22 * p.s, top: ground(...p.at) + 2.2 * p.s });

perches.push({ x: NEST.x, z: NEST.z, r: 0.72, y: () => NEST.y + 0.2, base: 0, thick: 0.6 });
/** the cooler can be carried off, so it gets its own entry */
export const coolerDisc: Disc = { x: COOLER.x, z: COOLER.z, r: COOLER.r, top: ground(COOLER.x, COOLER.z) + COOLER.h }; discs.push(coolerDisc);
/** the cooler stands somewhere else at every lunch */
export function moveCooler(x: number, z: number) { COOLER.x = coolerDisc.x = x; COOLER.z = coolerDisc.z = z; coolerDisc.top = ground(x, z) + COOLER.h; }
/** room to stand: distance to the nearest solid thing */
export const roomAt = (x: number, z: number) => Math.min(...discs.map((d) => (d === coolerDisc ? 99 : Math.hypot(d.x - x, d.z - z) - d.r)));

const fires: Disc[] = Array.from({ length: 6 }, () => ({ x: 999, z: 999, r: 0.36, top: 0 })); discs.push(...fires);
export function setFires(at: { x: number; z: number }[]) { fires.forEach((f, i) => { const q = at[i]; f.x = q?.x ?? 999; f.z = q?.z ?? 999; f.top = q ? ground(q.x, q.z) + 0.7 : 0; }); }
discs.push({ x: CAGE.x, z: CAGE.z, r: CAGE.r, top: ground(CAGE.x, CAGE.z) + CAGE.h });
let rockCell = 0.3, rockH: Record<string, number> = {};
export function setRocks(m: { cell: number; h: Record<string, number> }) { rockCell = m.cell; rockH = m.h; }
function rockTop(x: number, z: number): number {
  const u = x / rockCell, v = z / rockCell, i = Math.floor(u), j = Math.floor(v), f = u - i, k = v - j, h = (a: number, b: number) => rockH[a + ',' + b];
  const a = h(i, j), b = h(i + 1, j), c = h(i, j + 1), d = h(i + 1, j + 1);
  if (a === undefined || b === undefined || c === undefined || d === undefined) return -Infinity;
  return (a * (1 - f) + b * f) * (1 - k) + (c * (1 - f) + d * f) * k;
}

/** Highest thing the gull could stand on at (x,z) when its feet are at height y. */
export function support(x: number, z: number, y: number): number {
  let best = ground(x, z);
  for (const p of perches) { if (p.cloth && !shade.open) continue; const dx = x - p.x, dz = z - p.z; if (dx * dx + dz * dz > p.r * p.r) continue; const top = p.base + p.y(dx, dz); if (y > top - p.thick && top > best) best = top; }
  const r = rockTop(x, z); if (r > best && y > r - 0.5) best = r;
  return best;
}
/** Underside of anything directly overhead. */
export function ceiling(x: number, z: number, y: number): number {
  let c = Infinity;
  for (const p of perches) { if (p.cloth && !shade.open) continue; const dx = x - p.x, dz = z - p.z; if (dx * dx + dz * dz > p.r * p.r) continue; const top = p.base + p.y(dx, dz); if (y <= top - p.thick) c = Math.min(c, top - p.thick); }
  return c;
}
/** Eases the gull out of solid things, never faster than a few centimetres a step. */
export function pushOut(pos: { x: number; y: number; z: number }, radius: number) {
  const away = (x: number, z: number, need: number) => { const dx = pos.x - x, dz = pos.z - z, l = Math.hypot(dx, dz) || 1, k = Math.min(need, 0.08); pos.x += (dx / l) * k; pos.z += (dz / l) * k; };
  for (const d of discs) { if (pos.y > d.top - 0.05) continue; const l = Math.hypot(pos.x - d.x, pos.z - d.z), m = d.r + radius; if (l < m) away(d.x, d.z, m - l); }
  if (rockTop(pos.x, pos.z) > pos.y + 0.45) { let b = ROCKS[0], bd = Infinity; for (const r of ROCKS) { const d = Math.hypot(pos.x - r[0], pos.z - r[1]) / (r[2][0] + r[2][2]); if (d < bd) { bd = d; b = r; } } away(b[0], b[1], 0.08); }
}
export const inBounds = (x: number, z: number) => Math.hypot(x / WIDE, z + 3) / WORLD_R;
export const waterDepth = (x: number, z: number) => SEA - ground(x, z);
/** How far a ray from a to b can go before the ground gets in the way. Props dissolve instead. */
export function clearDistance(ax: number, ay: number, az: number, bx: number, by: number, bz: number): number {
  const n = 14;
  for (let i = 2; i <= n; i++) { const t = i / n, x = ax + (bx - ax) * t, z = az + (bz - az) * t; if (ay + (by - ay) * t < ground(x, z) + 0.2) return Math.max(0.25, (i - 1) / n); }
  return 1;
}

/** Steering for people on foot: bends a heading round poles, chairs and boats, and keeps them on dry sand. */
export function walkAround(pos: { x: number; y: number; z: number }, dir: { x: number; z: number }, wade = false) {
  for (const d of discs) { if (pos.y > d.top - 0.1) continue; const dx = d.x - pos.x, dz = d.z - pos.z, ahead = dx * dir.x + dz * dir.z, side = dx * dir.z - dz * dir.x, need = d.r + 0.45; if (ahead < -0.2 || ahead > need + 1.3 || Math.abs(side) > need) continue; const k = (1 - Math.abs(side) / need) * 1.8, s = side > 0 ? -1 : 1; dir.x += dir.z * s * k; dir.z -= dir.x * s * k; }
  for (const r of ROCKS) { const dx = pos.x - r[0], dz = pos.z - r[1], l = Math.hypot(dx, dz), need = Math.max(r[2][0], r[2][2]) + 0.8; if (l < need) { dir.x += (dx / l) * 2 * (1 - l / need) * 2; dir.z += (dz / l) * 2 * (1 - l / need) * 2; } }
  const wet = waterDepth(pos.x, pos.z); if (wet > 0.1 && !wade) dir.z += (wet - 0.1) * 6;
  if (Math.abs(pos.x) > WALK_X) dir.x -= Math.sign(pos.x) * (Math.abs(pos.x) - WALK_X); if (pos.z > WALK_Z) dir.z -= pos.z - WALK_Z;
  const l = Math.hypot(dir.x, dir.z) || 1; dir.x /= l; dir.z /= l;
}
