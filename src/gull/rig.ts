// Shared rig description: used by the model generator (tools/forge) and by the runtime animator.
export type V3 = [number, number, number];

export interface Joint { name: string; parent: number; at: V3 }
const J: Joint[] = [];
const joint = (name: string, parent: string | null, at: V3) => { J.push({ name, parent: parent ? J.findIndex((j) => j.name === parent) : -1, at }); };

joint('root', null, [0, 0, 0]);
joint('body', 'root', [0, 0.54, -0.05]);
joint('chest', 'body', [0, 0.6, 0.08]);
joint('neck1', 'chest', [0, 0.7, 0.19]);
joint('neck2', 'neck1', [0, 0.84, 0.23]);
joint('head', 'neck2', [0, 0.95, 0.25]);
joint('jaw', 'head', [0, 0.985, 0.42]);
joint('tail', 'body', [0, 0.58, -0.42]);
for (const [s, x] of [['L', 1], ['R', -1]] as const) {
  joint('eye' + s, 'head', [0.094 * x, 1.062, 0.372]);
  joint('lidU' + s, 'head', [0.094 * x, 1.062, 0.372]);
  joint('lidD' + s, 'head', [0.094 * x, 1.062, 0.372]);
  joint('brow' + s, 'head', [0.09 * x, 1.12, 0.38]);
  joint('thigh' + s, 'body', [0.1 * x, 0.42, 0.03]);
  joint('shank' + s, 'thigh' + s, [0.1 * x, 0.235, -0.055]);
  joint('foot' + s, 'shank' + s, [0.1 * x, 0.035, 0.02]);
  joint('toes' + s, 'foot' + s, [0.1 * x, 0.012, 0.085]);
  joint('arm' + s, 'chest', [0.13 * x, 0.68, 0.12]);
  joint('fore' + s, 'arm' + s, [0.37 * x, 0.68, 0.12]);
  joint('hand' + s, 'fore' + s, [0.67 * x, 0.68, 0.12]);
}
export const JOINTS = J;
export const JI: Record<string, number> = Object.fromEntries(J.map((j, i) => [j.name, i]));

/** Outward yaw of the eyes away from straight ahead. */
export const EYE_YAW = 0.72;
export const EYE_R = 0.066;

export const ARM = { upper: 0.24, fore: 0.3, hand: 0.24 };

export type Row = 'primary' | 'secondary' | 'tertial' | 'greater' | 'median' | 'lesser';
export interface Feather {
  row: Row;
  /** position along the arm: 0..1 upper arm, 1..2 forearm, 2..3 hand */
  t: number;
  /** chordwise root offset behind the leading edge, and height above the arm */
  back: number; lift: number;
  /** angle from "straight out along the wing" (0) to "straight back" (90), degrees */
  angle: number;
  len: number; width: number;
  /** shingle tilt about the feather's own axis */
  roll: number;
  bones: 1 | 2;
  /** folded: root and tip as (z along the body, angle round it in degrees), and layer height */
  fold: { z0: number; a0: number; z1: number; a1: number; h: number };
  k: number; // 0..1 position inside its row, inner to outer
}
export const FEATHERS: Feather[] = [];
const L = (a: number, b: number, t: number) => a + (b - a) * t;
const NP = 9, NS = 10, NT = 4, NG = 15, NM = 14, NL = 13;
for (let i = 0; i < NP; i++) { const k = i / (NP - 1);
  FEATHERS.push({ row: 'primary', t: 2.05 + k * 0.93, back: 0.02, lift: -0.004 - k * 0.004, angle: L(76, 9, Math.pow(k, 0.9)), len: L(0.37, 0.56, Math.sin(k * 1.9) / Math.sin(1.9)), width: L(0.105, 0.078, k), roll: 6, bones: 2, k,
    fold: { z0: L(-0.06, -0.12, k), a0: L(6, 34, k), z1: L(-0.52, -0.84, k), a1: L(24, 74, k), h: 0.012 + k * 0.0014 } }); }
for (let i = 0; i < NS; i++) { const k = i / (NS - 1);
  FEATHERS.push({ row: 'secondary', t: L(0.95, 1.98, k), back: 0.025, lift: 0, angle: L(97, 79, k), len: L(0.31, 0.36, k), width: 0.105, roll: 6, bones: 2, k,
    fold: { z0: L(-0.09, -0.02, k), a0: L(44, -16, k), z1: L(-0.54, -0.42, k), a1: L(52, 0, k), h: L(0.034, 0.024, k) } }); }
for (let i = 0; i < NT; i++) { const k = i / (NT - 1);
  FEATHERS.push({ row: 'tertial', t: L(0.12, 0.85, k), back: 0.02, lift: 0.003, angle: L(104, 98, k), len: L(0.27, 0.31, k), width: 0.125, roll: 6, bones: 2, k,
    fold: { z0: L(-0.06, -0.09, k), a0: L(58, 46, k), z1: L(-0.47, -0.55, k), a1: L(60, 54, k), h: L(0.033, 0.036, k) } }); }
for (let i = 0; i < NG; i++) { const k = i / (NG - 1);
  FEATHERS.push({ row: 'greater', t: L(0.05, 2.85, k), back: 0.0, lift: 0.014, angle: L(100, 34, Math.pow(k, 2.4)), len: L(0.25, 0.22, k), width: 0.1, roll: 7, bones: 1, k,
    fold: { z0: L(-0.03, 0.06, k), a0: L(60, -20, k), z1: L(-0.29, -0.15, k), a1: L(60, -10, k), h: 0.047 } }); }
for (let i = 0; i < NM; i++) { const k = i / (NM - 1);
  FEATHERS.push({ row: 'median', t: L(0.04, 2.8, k), back: -0.02, lift: 0.021, angle: L(98, 38, Math.pow(k, 2.4)), len: 0.17, width: 0.096, roll: 7, bones: 1, k,
    fold: { z0: L(0.05, 0.13, k), a0: L(60, -18, k), z1: L(-0.13, -0.03, k), a1: L(60, -16, k), h: 0.053 } }); }
for (let i = 0; i < NL; i++) { const k = i / (NL - 1);
  FEATHERS.push({ row: 'lesser', t: L(0.03, 2.72, k), back: -0.042, lift: 0.02, angle: L(96, 42, Math.pow(k, 2.4)), len: 0.13, width: 0.092, roll: 7, bones: 1, k,
    fold: { z0: L(0.12, 0.2, k), a0: L(60, -8, k), z1: L(-0.01, 0.06, k), a1: L(60, -14, k), h: 0.054 } }); }

export const TAIL_FEATHERS = 9;
export const TAIL_LEN = 0.3;

/** Bone order: joints, tail feathers, then for each side every feather's bone(s). */
export const TAIL_BASE = JOINTS.length;
export const WING_BASE = TAIL_BASE + TAIL_FEATHERS;
export const BONES_PER_WING = FEATHERS.reduce((a, f) => a + f.bones, 0);
export const BONE_COUNT = WING_BASE + BONES_PER_WING * 2;
