// The cove's shape and where things stand. Shared by the model generator and the running game.
export type V2 = [number, number];
export const SEA = 0;
export const WORLD_R = 43;

const cl = (x: number) => Math.min(1, Math.max(0, x));
const sm = (a: number, b: number, x: number) => { const t = cl((x - a) / (b - a)); return t * t * (3 - 2 * t); };
function h2(x: number, z: number) { let n = Math.imul(x | 0, 374761393) ^ Math.imul(z | 0, 668265263); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; }
export function vnoise(x: number, z: number) {
  const xi = Math.floor(x), zi = Math.floor(z), f = (t: number) => t * t * (3 - 2 * t), u = f(x - xi), v = f(z - zi);
  const a = h2(xi, zi), b = h2(xi + 1, zi), c = h2(xi, zi + 1), d = h2(xi + 1, zi + 1);
  return (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) * 2 - 1;
}
/** z of the waterline: the bay curves, sea towards -Z */
export const shoreZ = (x: number) => -11 - 0.0065 * x * x + Math.sin(x * 0.17) * 0.8 + Math.sin(x * 0.41 + 1) * 0.25;

/** Ground height in metres; the sea surface is y = 0. */
export function ground(x: number, z: number): number {
  const d = z - shoreZ(x); // distance inland
  let y = d < 0 ? d * 0.085 - 0.02 * d * d * sm(0, -12, d) * 0.4 : 0.075 * d - 0.0009 * d * d * sm(0, 10, d);
  y += sm(2, 8, d) * (vnoise(x * 0.22, z * 0.22) * 0.16 + vnoise(x * 0.75 + 9, z * 0.75) * 0.045);
  // dunes behind, headlands at the sides
  const back = sm(14, 25, z + vnoise(x * 0.12, 3) * 3);
  y += back * (2.0 + 1.1 * vnoise(x * 0.13 + 4, z * 0.13) + 0.35 * vnoise(x * 0.5, z * 0.5));
  y += sm(27, 42, Math.abs(x)) * (z > -18 ? 1 : 1 - sm(-18, -34, z)) * (3.4 + 1.4 * vnoise(x * 0.12, z * 0.12 + 8));
  // past the dunes the land falls away to open sea
  y -= sm(36, 46, z) * 8 + sm(48, 62, Math.abs(x)) * 8;
  return Math.max(y, -5);
}

export interface Prop { kind: string; at: V2; yaw: number; s?: number; v?: number; r?: number /* collision radius */; ao?: number; h?: number }
export const PROPS: Prop[] = [
  // left family camp
  { kind: 'umbrella', at: [-5.6, -1.2], yaw: 0.4, v: 0, r: 0.12, ao: 0.35, h: 2.5 },
  { kind: 'towel', at: [-4.5, -2.2], yaw: 0.35, v: 0 },
  { kind: 'towel', at: [-6.6, -2.7], yaw: 0.1, v: 1 },
  { kind: 'cooler', at: [-5.1, -0.1], yaw: -0.5, r: 0.45, ao: 0.55, h: 0.5 },
  { kind: 'bucket', at: [-3.2, -3.9], yaw: 0.5, v: 0, r: 0.18, ao: 0.25, h: 0.3 },
  { kind: 'castle', at: [-2.5, -4.6], yaw: 0.4, r: 0.6, ao: 0.8, h: 0.6 },
  { kind: 'ball', at: [-3.9, 1.2], yaw: 0.7, r: 0.26, ao: 0.3, h: 0.5 },
  // right loungers
  { kind: 'umbrella', at: [5.4, 0.8], yaw: 1.1, v: 1, r: 0.12, ao: 0.35, h: 2.5 },
  { kind: 'chair', at: [4.3, -0.4], yaw: 2.9, v: 0, r: 0.5, ao: 0.6, h: 0.8 },
  { kind: 'chair', at: [6.4, -0.6], yaw: 3.35, v: 1, r: 0.5, ao: 0.6, h: 0.8 },
  { kind: 'basket', at: [5.4, -0.5], yaw: 0.3, r: 0.32, ao: 0.4, h: 0.4 },
  { kind: 'flipflops', at: [3.4, -1.4], yaw: 2.6 },
  // back row
  { kind: 'umbrella', at: [-10.5, 6.2], yaw: 2.0, v: 2, r: 0.12, ao: 0.35, h: 2.5 },
  { kind: 'towel', at: [-9.5, 5.3], yaw: -0.5, v: 2 },
  { kind: 'chair', at: [-11.5, 4.9], yaw: 2.7, v: 2, r: 0.5, ao: 0.6, h: 0.8 },
  { kind: 'umbrella', at: [12.0, 5.4], yaw: 0.2, v: 3, r: 0.12, ao: 0.35, h: 2.5 },
  { kind: 'towel', at: [11.0, 4.4], yaw: 0.5, v: 3 },
  { kind: 'towel', at: [12.9, 4.0], yaw: 0.2, v: 0 },
  { kind: 'cooler', at: [13.4, 5.7], yaw: 0.9, r: 0.45, ao: 0.55, h: 0.5 },
  { kind: 'umbrella', at: [1.2, 8.6], yaw: 0.9, v: 1, r: 0.12, ao: 0.35, h: 2.5 },
  { kind: 'towel', at: [0.2, 7.6], yaw: -0.2, v: 1 },
  { kind: 'bucket', at: [2.3, 7.4], yaw: 2.2, v: 1, r: 0.18, ao: 0.25, h: 0.3 },
  // landmarks
  { kind: 'tower', at: [-13.5, -3.6], yaw: 0.5, r: 1.6, ao: 1.7, h: 2.4 },
  { kind: 'board', at: [9.2, 3.2], yaw: 0.35, v: 0, r: 0.22, ao: 0.4, h: 2.2 },
  { kind: 'board', at: [9.95, 3.45], yaw: 0.6, v: 1, r: 0.22, ao: 0.4, h: 2.2 },
  { kind: 'boat', at: [15.5, -3.4], yaw: -0.7, r: 1.5, ao: 1.7, h: 0.9 },
  { kind: 'driftwood', at: [8.3, -5.6], yaw: 0.5, r: 0.4, ao: 0.6, h: 0.35 },
  { kind: 'driftwood', at: [-17, 4.2], yaw: 2.1, r: 0.4, ao: 0.6, h: 0.35 },
];
export interface Palm { at: V2; yaw: number; s: number }
export const PALMS: Palm[] = [
  { at: [-15.5, 12.5], yaw: 0.6, s: 1.0 }, { at: [-17.6, 14.2], yaw: 2.4, s: 1.18 }, { at: [-6.5, 16.0], yaw: 4.2, s: 0.92 },
  { at: [7.5, 15.6], yaw: 1.2, s: 1.1 }, { at: [9.4, 17.2], yaw: 5.4, s: 0.9 }, { at: [18.4, 11.5], yaw: 3.0, s: 1.15 }, { at: [21.5, 6.5], yaw: 3.7, s: 0.95 }, { at: [-22.5, 5.5], yaw: 0.2, s: 1.05 },
];
/** x, z and half-size of the boulders on the headlands */
export const ROCKS: [number, number, [number, number, number]][] = [[-24, -11, [2.6, 2.2, 2]], [-27.5, -14, [3.4, 3.4, 2.8]], [-22, -15.5, [1.5, 1.1, 1.3]], [-29.5, -8, [3, 3, 2.6]], [25, -10.5, [2.8, 2.5, 2.3]], [28.5, -14, [3.6, 3.8, 3]], [22.6, -14.4, [1.3, 1.0, 1.5]], [30.5, -7, [3, 2.8, 3]], [-20.2, -9.7, [0.8, 0.6, 0.7]], [21, -9.4, [0.7, 0.55, 0.8]], [-32, 1, [2.4, 2.2, 2.6]], [32, 2, [2.6, 2.4, 2.2]]];

/** the bandit's nest, on the roof of the lifeguard's own tower */
export const NEST = { x: -13.66, z: -3.89, y: ground(-13.5, -3.6) + 3.62 };
/** where the big picnic cooler stands */
export const COOLER = { x: 2.1, z: -4.3, r: 0.85, h: 1.0 };
