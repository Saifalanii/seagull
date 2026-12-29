// One skeleton for everyone on the beach. Metres, facing +Z, arms held out in the modelling pose.
export type V3 = [number, number, number];
export interface HJoint { name: string; parent: number; at: V3 }
/** Cartoon proportions: everything above the collar grows. Applied to joints and sculpture alike. */
export const bigHead = (p: V3): V3 => { const t = Math.min(1, Math.max(0, (p[1] - 1.42) / 0.09)), k = 1 + 0.32 * t * t * (3 - 2 * t); return [p[0] * k, 1.46 + (p[1] - 1.46) * (p[1] > 1.46 ? k : 1), p[2] * k]; };
const J: HJoint[] = [], joint = (name: string, parent: string | null, at: V3) => { J.push({ name, parent: parent ? J.findIndex((j) => j.name === parent) : -1, at: at[1] > 1.41 ? bigHead(at) : at }); };
/** Arms are modelled this far below horizontal. */
export const ARM_DROP = 0.7;
export const LIMB = { upper: 0.265, fore: 0.24, thigh: 0.375, shin: 0.385 };
joint('hips', null, [0, 0.86, 0]);
joint('spine', 'hips', [0, 1.0, 0]);
joint('chest', 'spine', [0, 1.17, 0]);
joint('neck', 'chest', [0, 1.4, -0.012]);
joint('head', 'neck', [0, 1.49, 0]);
joint('mouth', 'head', [0, 1.553, 0.147]);
joint('splat', 'head', [0, 1.64, 0.06]);
for (const [s, x] of [['L', 1], ['R', -1]] as const) {
  const c = Math.cos(ARM_DROP), d = Math.sin(ARM_DROP), a: V3 = [0.185 * x, 1.335, -0.005], e: V3 = [a[0] + c * LIMB.upper * x, a[1] - d * LIMB.upper, a[2]], w: V3 = [e[0] + c * LIMB.fore * x, e[1] - d * LIMB.fore, e[2]];
  joint('eye' + s, 'head', [0.047 * x, 1.632, 0.108]); joint('lid' + s, 'head', [0.047 * x, 1.632, 0.108]); joint('brow' + s, 'head', [0.047 * x, 1.682, 0.135]);
  joint('arm' + s, 'chest', a); joint('fore' + s, 'arm' + s, e); joint('hand' + s, 'fore' + s, w);
  joint('leg' + s, 'hips', [0.095 * x, 0.835, 0]); joint('shin' + s, 'leg' + s, [0.105 * x, 0.46, 0.005]); joint('foot' + s, 'shin' + s, [0.11 * x, 0.076, -0.02]);
}
export const HJOINTS = J;
export const HI: Record<string, number> = Object.fromEntries(J.map((j, i) => [j.name, i]));
export const CAST = ['guard', 'nico', 'rosa', 'bruno', 'maya', 'finn', 'otto', 'lena'] as const;
export type Cast = (typeof CAST)[number];
