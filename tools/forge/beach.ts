// Everything standing on the beach. Units are metres; +Y up.
import { Mesh, simplify, type V3, type Vert, type Sdf, clamp, lerp, smooth, smin, smax, box, cone, sphere, ellipsoid, sculpt, sheet, tube, curve, hex, mix3, mul, add, mad, sub, norm, cross, len, fbm, noise, rng } from './core.ts';
import { ground, shoreZ, PROPS, PALMS, ROCKS } from '../../src/world/layout.ts';

type Mat = [number, number, number, number];
const CLOTH: Mat = [0.92, 0.25, 0, 0.5], WOOD: Mat = [0.8, 0.5, 0, 0], PLAIN: Mat = [0.45, 0, 0, 0], STRAW: Mat = [0.85, 0.75, 0, 0.1];
const CORAL = hex('#FF6B57'), TEAL = hex('#1FA59A'), BUTTER = hex('#FFD166'), CREAM = hex('#FFF6E4'), NAVY = hex('#2C4A6E'), WOODC = hex('#C08A55'), WOODD = hex('#8A5C38'), BLEACH = hex('#D8C3A5'), PAINT = hex('#F4F1E6'), SAND = hex('#E9C88F');
const SETS: [V3, V3][] = [[CORAL, CREAM], [TEAL, CREAM], [BUTTER, CREAM], [NAVY, CREAM]];
const TAU = Math.PI * 2;
const shade = (c: V3, ao: number): V3 => mul(c, lerp(0.42, 1, ao));

/** Sawn timber: flat faces, bevelled edges, optional roll about its length. */
function beam(a: V3, b: V3, w: number, h: number, c: V3, m: Mat = WOOD, roll = 0): Mesh {
  const M = new Mesh(), d = sub(b, a), L = len(d), T = norm(d), up: V3 = Math.abs(T[1]) > 0.9 ? [0, 0, 1] : [0, 1, 0];
  const X0 = norm(cross(up, T)), Y0 = cross(T, X0), X = add(mul(X0, Math.cos(roll)), mul(Y0, Math.sin(roll))), Y = cross(T, X), e = Math.min(w, h) * 0.16, x = w / 2, y = h / 2;
  const P: [number, number][] = [[x, -y + e], [x, y - e], [x - e, y], [-x + e, y], [-x, y - e], [-x, -y + e], [-x + e, -y], [x - e, -y]], F: V3[] = [X, Y, mul(X, -1), mul(Y, -1)];
  const j = noise(a[0] * 7, a[1] * 7, a[2] * 7), col = mul(c, 1 + j * 0.12), at = (k: number, t: number, s = 1) => add(add(mad(a, d, t), mul(X, P[k][0] * s)), mul(Y, P[k][1] * s));
  // face f runs between points 2f and 2f+1 and owns a flat normal; bevels reuse those vertices, so edges catch the light
  const id: number[][] = [0, 1].map((t) => P.map((_, k) => M.vert({ p: at(k, t), n: F[k >> 1], c: col, m, uv: [(k % 2) * (k % 4 < 2 ? h : w) + k * 0.7 + j * 9, t * L] })));
  for (let k = 0; k < 8; k++) { const q = (k + 1) % 8; M.quad(id[0][k], id[0][q], id[1][q], id[1][k]); }
  for (const t of [0, 1]) { const n = mul(T, t ? 1 : -1), r = P.map((q, k) => M.vert({ p: at(k, t), n, c: mul(col, 0.82), m, uv: [q[0], q[1]] })); for (let k = 1; k < 7; k++) M.i.push(r[0], r[k], r[k + 1]); }
  return M.agree();
}
const rod = (pts: V3[], r: number, c: V3, m: Mat, seg = 8, n = 10) => tube(curve(pts, n), () => r, seg, () => ({ c, m }), Math.abs(norm(sub(pts[1], pts[0]))[1]) > 0.9 ? [0, 0, 1] : [0, 1, 0]);
/** Turned shape from a (radius, height) outline. */
function lathe(o: [number, number][], seg: number, paint: (t: number, a: number) => { c: V3; m: Mat }, wob = (_t: number, _a: number) => 0): Mesh {
  const m = sheet(seg, o.length - 1, (u, v) => { const k = Math.round(v * (o.length - 1)), a = u * TAU, r = Math.max(1e-4, o[k][0] + wob(v, a)); return { p: [Math.cos(a) * r, o[k][1], Math.sin(a) * r], uv: [u * 4, o[k][1] * 4], ...paint(v, a) }; });
  for (let j = 0; j < o.length; j++) { const a = m.v[j * (seg + 1)], b = m.v[j * (seg + 1) + seg]; a.n = b.n = norm(add(a.n, b.n)); }
  return m;
}

function umbrella(v: number): Mesh {
  const m = new Mesh(), [A, B] = SETS[v], R = 1.32, y = (r: number) => 2.5 - 0.5 * Math.pow(r / R, 1.7), N = 8;
  for (let k = 0; k < N; k++) {
    const c = k % 2 ? B : A, a0 = (k / N) * TAU, da = TAU / N;
    const at = (s: number, t: number): V3 => {
      const a = a0 + s * da, bow = 4 * s * (1 - s), chord = Math.cos(da / 2) / Math.cos((s - 0.5) * da), r = t * R * lerp(1, chord, 0.75 * t);
      return [Math.cos(a) * r, y(t * R) - bow * 0.055 * t * t - 0.004, Math.sin(a) * r];
    };
    m.add(sheet(6, 8, (s, t) => ({ p: at(s, t), c: mul(c, lerp(0.86, 1, smooth(0, 0.25, t)) * (1 - 0.12 * smooth(0.9, 1, Math.abs(s * 2 - 1)))), uv: [s * t * 1.0, t * 1.3], m: [0.88, 0.25, 0.05 * t, 0.85] })).flip());
    // scalloped valance
    m.add(sheet(10, 3, (s, t) => { const e = at(s, 1), out = norm([e[0], 0, e[2]]), scal = 0.09 + 0.07 * Math.sqrt(Math.sin(clamp(((s * 2) % 1) || (s === 1 ? 0 : s * 2 % 1)) * Math.PI) + 0.0001); return { p: [e[0] + out[0] * 0.012 * t, e[1] - t * scal, e[2] + out[2] * 0.012 * t], c: t > 0.7 ? mix3(c, k % 2 ? A : B, 0.9) : mul(c, 0.94), uv: [s, t * 0.16], m: [0.9, 0.25, 0.25 * t + 0.05, 0.8] }; }).flip());
    const rib = Array.from({ length: 6 }, (_, q) => { const p = at(0, 0.06 + (q / 5) * 0.93); return [p[0], p[1] - 0.014, p[2]] as V3; });
    m.add(rod(rib, 0.008, CREAM, PLAIN, 5, 7));
    const e = at(0, 0.5); m.add(rod([[0.02 * Math.cos(a0), 1.93, 0.02 * Math.sin(a0)], [e[0], e[1] - 0.02, e[2]]], 0.006, CREAM, PLAIN, 5, 3));
  }
  m.add(rod([[0, -0.3, 0], [0, 1.2, 0], [0, 2.49, 0]], 0.026, mix3(WOODC, CREAM, 0.45), WOOD, 10, 6));
  m.add(lathe([[0.001, 2.62], [0.022, 2.605], [0.03, 2.58], [0.02, 2.555], [0.022, 2.54], [0.05, 2.515], [0.055, 2.49]], 12, () => ({ c: A, m: PLAIN })));
  m.add(lathe([[0.03, 1.87], [0.045, 1.88], [0.045, 1.95], [0.03, 1.96]], 12, () => ({ c: CREAM, m: PLAIN })));
  // little heap of sand at the foot
  m.add(sheet(16, 5, (u, t) => { const a = u * TAU, r = 0.02 + t * 0.34; return { p: [Math.cos(a) * r, 0.11 * (1 - smooth(0, 1, t)) - 0.02 + 0.015 * noise(a * 2, t * 4, 1), Math.sin(a) * r], c: SAND, m: [0.97, 0, 0, 0] }; }).flip());
  return m;
}

function towel(v: number, seed: number): Mesh {
  const m = new Mesh(), W = 0.86, L = 1.75, [A, B] = SETS[v];
  const bands: [number, V3][] = v === 1 ? [[0.08, B], [0.12, A], [0.16, B], [0.84, A], [0.88, B], [0.92, A], [1, B]] : v === 2 ? Array.from({ length: 9 }, (_, k) => [(k + 1) / 9, k % 2 ? B : A] as [number, V3]) : [[0.06, B], [0.14, A], [0.18, B], [0.42, A], [0.5, B], [0.54, BUTTER], [0.62, B], [0.82, A], [0.86, B], [0.94, A], [1, B]];
  const h = (s: number, t: number): V3 => {
    const x = (s - 0.5) * W, z = (t - 0.5) * L, n = noise(x * 3 + seed * 9, z * 2.6, seed), e = Math.max(Math.abs(s - 0.5), Math.abs(t - 0.5)) * 2;
    const ridge = Math.exp(-(((x + z * 0.5 + seed * 0.13 - 0.3) / 0.045) ** 2)) * 0.03 * smooth(0.1, 0.9, s) + Math.exp(-(((x * 0.8 - z + 0.4) / 0.05) ** 2)) * 0.026;
    const flip = smooth(0.72, 1, (s + t) / 2 + 0.04 * seed) * 0.09;
    return [x + n * 0.022 - flip * 0.7, 0.028 + Math.max(0, n) * 0.022 + ridge + flip - 0.012 * smooth(0.9, 1, e), z + noise(x * 2, z * 2, seed + 4) * 0.03 - flip * 0.7];
  };
  let a = 0;
  for (const [b, c] of bands) { const t0 = a, n = Math.max(1, Math.round((b - t0) * 26)); m.add(sheet(16, n, (s, q) => { const t = lerp(t0, b, q); return { p: h(s, t), c: mul(c, 0.95 + 0.05 * noise(s * 9, t * 14, 2)), uv: [s * W, t * L], m: CLOTH }; })); a = b; }
  for (const t of [0, 1]) for (let k = 0; k < 22; k++) { const s = (k + 0.5) / 22, p = h(s, t), d = t ? 1 : -1, w = 0.008, j = noise(k, t, seed) * 0.02;
    const q = m.v.length; for (const [x, z, y] of [[-w, 0, 0], [w, 0, 0], [w * 0.7 + j, 0.06, -0.016], [-w * 0.7 + j, 0.06, -0.016]] as V3[]) m.vert({ p: [p[0] + x, p[1] + y, p[2] + z * d], n: [0, 1, 0], c: CREAM, m: CLOTH }); d > 0 ? m.i.push(q, q + 2, q + 1, q, q + 3, q + 2) : m.i.push(q, q + 1, q + 2, q, q + 2, q + 3); }
  return m;
}

function chair(v: number): Mesh {
  const m = new Mesh(), W = 0.3, [A, B] = SETS[v === 2 ? 0 : v + 1];
  for (const s of [-1, 1]) {
    m.add(beam([s * W, 0.03, 0.62], [s * W, 0.98, -0.5], 0.045, 0.035, WOODC)); // back rail
    m.add(beam([s * (W - 0.05), 0.02, -0.42], [s * (W - 0.05), 0.42, 0.6], 0.045, 0.035, mul(WOODC, 0.92)));
    m.add(beam([s * (W + 0.04), 0.03, -0.62], [s * (W + 0.04), 0.7, -0.17], 0.04, 0.03, mul(WOODC, 0.86)));
    m.add(beam([s * (W + 0.045), 0.52, 0.12], [s * (W + 0.045), 0.56, -0.36], 0.07, 0.025, WOODC));
    m.add(beam([s * (W + 0.045), 0.3, 0.32], [s * (W + 0.045), 0.52, 0.06], 0.035, 0.03, mul(WOODC, 0.9)));
  }
  m.add(beam([-W - 0.02, 0.96, -0.48], [W + 0.02, 0.96, -0.48], 0.04, 0.04, WOODC)); m.add(beam([-W, 0.4, 0.57], [W, 0.4, 0.57], 0.04, 0.04, WOODC));
  m.add(beam([-W - 0.02, 0.05, 0.58], [W + 0.02, 0.05, 0.58], 0.035, 0.035, WOODC)); m.add(beam([-W - 0.05, 0.05, -0.6], [W + 0.05, 0.05, -0.6], 0.035, 0.035, WOODC));
  const sling = curve([[0, 0.985, -0.485], [0, 0.74, -0.3], [0, 0.42, -0.06], [0, 0.25, 0.16], [0, 0.28, 0.4], [0, 0.425, 0.575]], 21), N = 7;
  for (let k = 0; k < N; k++) m.add(sheet(2, 20, (s, t) => { const x = ((k + s) / N - 0.5) * (W * 2 - 0.09), p = sling[Math.round(t * 20)], bow = 1 - (x / W) ** 2; return { p: [x, p[1] - bow * 0.035 * Math.sin(t * Math.PI), p[2]], c: mul(k % 2 ? B : A, lerp(0.8, 1, Math.abs(t - 0.55) * 2)), uv: [x, t * 1.4], m: [0.92, 0.25, 0.02, 0.6] }; }));
  return m;
}

function cooler(): Mesh {
  const m = new Mesh();
  m.add(sculpt((x, y, z) => smax(box([x * (1 + (0.4 - y) * 0.08), y, z * (1 + (0.4 - y) * 0.08)], [0, 0.19, 0], [0.34, 0.2, 0.22], 0.05), -box([x, y, Math.abs(z)], [0, 0.2, 0.235], [0.22, 0.08, 0.02], 0.015), 0.012), [-0.42, -0.06, -0.3], [0.42, 0.42, 0.3], 0.036, (p, n, ao) => ({ c: shade(CORAL, ao), m: [0.4, 0, 0, 0] }), 0.1));
  m.add(sculpt((x, y, z) => smax(box([x, y, z], [0, 0.445, 0], [0.365, 0.06, 0.245], 0.04), -box([x, y, z], [0, 0.51, 0], [0.25, 0.015, 0.14], 0.012), 0.014), [-0.42, 0.34, -0.3], [0.42, 0.54, 0.3], 0.034, (p, n, ao) => ({ c: shade(CREAM, ao), m: [0.4, 0, 0, 0] }), 0.08));
  for (const s of [-1, 1]) m.add(rod([[s * 0.36, 0.36, -0.13], [s * 0.41, 0.3, -0.12], [s * 0.42, 0.29, 0], [s * 0.41, 0.3, 0.12], [s * 0.36, 0.36, 0.13]], 0.016, CREAM, PLAIN, 7, 12));
  m.add(sculpt((x, y, z) => box([x, y, z], [0, 0.38, 0.25], [0.05, 0.035, 0.012], 0.01), [-0.08, 0.32, 0.22], [0.08, 0.44, 0.28], 0.014, () => ({ c: hex('#D9D3C6'), m: [0.35, 0, 0, 0] })));
  return m;
}
function bucket(v: number): Mesh {
  const m = new Mesh(), c = v ? CORAL : TEAL;
  m.add(lathe([[0.001, 0.015], [0.1, 0.015], [0.108, 0.03], [0.14, 0.24], [0.152, 0.245], [0.152, 0.265], [0.138, 0.265], [0.128, 0.24], [0.1, 0.06]], 24, (t) => ({ c: t > 0.4 && t < 0.8 ? mul(c, 1.08) : t > 0.8 ? mul(c, 0.55) : c, m: [0.32, 0, 0, 0.25] })));
  m.add(sheet(16, 4, (u, t) => { const a = u * TAU, r = t * 0.128; return { p: [Math.cos(a) * r, 0.225 + 0.05 * (1 - t * t) + 0.012 * noise(a, t * 5, 3), Math.sin(a) * r], c: SAND, m: [0.97, 0, 0, 0] }; }).flip());
  m.add(rod([[-0.148, 0.25, 0], [-0.16, 0.18, 0.1], [0, 0.12, 0.19], [0.16, 0.18, 0.1], [0.148, 0.25, 0]], 0.0075, CREAM, PLAIN, 6, 14));
  // spade stuck in the sand beside it
  const S = new Mesh(); S.add(rod([[0, 0.12, 0], [0, 0.36, 0]], 0.013, BUTTER, PLAIN, 8, 4)); S.add(rod([[-0.045, 0.37, 0], [0.045, 0.37, 0]], 0.015, BUTTER, PLAIN, 8, 4));
  S.add(sculpt((x, y, z) => { const w = 0.055 * Math.sqrt(clamp((y + 0.08) / 0.1)) + 0.003; return smax(Math.abs(x) - w, Math.max(Math.abs(z - 0.012 + x * x * 5) - 0.008, y - 0.13, -0.09 - y), 0.012); }, [-0.08, -0.1, -0.04], [0.08, 0.16, 0.04], 0.012, (p, n, ao) => ({ c: shade(BUTTER, ao), m: [0.32, 0, 0, 0.2] })));
  return m.place(S, [0.27, 0, 0.1], 0.8, 1, 0.25, 0.12);
}
function castle(): Mesh {
  const tw = (p: V3, c: V3, r: number, h: number) => { const x = p[0] - c[0], z = p[2] - c[2], q = Math.hypot(x, z), rr = r * lerp(1.18, 0.95, clamp(p[1] / h)); let d = Math.max(q - rr, p[1] - h); const a = Math.atan2(z, x); d = smax(d, -Math.max(h - 0.05 - p[1], Math.abs(((a / TAU) * 6 + 60) % 1 - 0.5) * r - r * 0.22, r * 0.5 - q), 0.01); return smax(d, -Math.max(q - r * 0.62, h - 0.035 - p[1]), 0.012); };
  const f: Sdf = (x, y, z) => { const p: V3 = [x, y, z];
    let d = ellipsoid(p, [0, -0.06, 0], [0.72, 0.17, 0.62]);
    for (const [a, r, h] of [[0.3, 0.11, 0.36], [1.9, 0.12, 0.4], [3.5, 0.11, 0.34], [4.9, 0.12, 0.38]]) d = smin(d, tw(p, [Math.cos(a) * 0.36, 0, Math.sin(a) * 0.32], r, h), 0.03);
    d = smin(d, tw(p, [0, 0, 0], 0.16, 0.58), 0.03);
    const wall = Math.max(Math.abs(Math.hypot(x / 0.36, z / 0.32) - 1) * 0.32 - 0.035, y - 0.2); d = smin(d, wall, 0.02);
    d = smax(d, -box(p, [0, 0.05, 0.33], [0.05, 0.1, 0.12], 0.04), 0.012);
    return d - 0.005 * noise(x * 40, y * 40, z * 40); };
  const m = sculpt(f, [-0.8, -0.03, -0.7], [0.8, 0.62, 0.7], 0.026, (p, n, ao) => ({ c: mul(shade(mix3(hex('#DDB478'), hex('#C99C62'), smooth(0.2, 0, p[1])), ao), 1 + 0.06 * noise(p[0] * 30, p[1] * 30, p[2] * 30)), m: [0.97, 0, 0, 0] }), 0.14, 3);
  m.add(rod([[0, 0.5, 0], [0, 0.86, 0]], 0.006, WOODD, PLAIN, 5, 3));
  m.add(sheet(6, 3, (u, t) => ({ p: [u * 0.19, 0.85 - t * 0.11 * (1 - u) - u * 0.055, Math.sin(u * 5) * 0.015 * u], c: CORAL, uv: [u, t], m: [0.9, 0.25, 0.35 * u, 0.7] })));
  for (const [a, k] of [[0.9, 0], [2.6, 1], [4.2, 2]]) m.place(shell(k), [Math.cos(a) * 0.52, 0.055, Math.sin(a) * 0.46], a * 3, 1.1);
  return m;
}
function ball(): Mesh {
  const m = new Mesh(), R = 0.26, cs = [CORAL, CREAM, TEAL, CREAM, BUTTER, CREAM];
  for (let k = 0; k < 6; k++) m.add(sheet(5, 14, (s, t) => { const a = ((k + s) / 6) * TAU, b = 0.12 + t * (Math.PI - 0.24), d: V3 = [Math.sin(b) * Math.cos(a), Math.cos(b), Math.sin(b) * Math.sin(a)]; return { p: mul(d, R * (1 - 0.006 * smooth(0.85, 1, Math.abs(s * 2 - 1)))), n: d, c: cs[k], m: [0.28, 0, 0, 0.3] }; }, true));
  for (const s of [1, -1]) m.add(sheet(16, 2, (u, t) => { const a = u * TAU, b = t * 0.125, d: V3 = [Math.sin(b) * Math.cos(a) , s * Math.cos(b), Math.sin(b) * Math.sin(a) * s]; return { p: mul(d, R * 1.004), n: d, c: CREAM, m: [0.28, 0, 0, 0.2] }; }, true));
  const o = new Mesh(); return o.place(m, [0, R - 0.03, 0], 0.4, 1, 0.5, 0.4);
}
function basket(): Mesh {
  const m = new Mesh(), W = hex('#C9924F');
  const O = (s: number) => [[0.001, 0.02], [0.18, 0.02], ...Array.from({ length: 13 }, (_, k) => [0.2 + k * 0.0045 + 0.008 * (k % 2), 0.03 + k * 0.018]), [0.275, 0.268], [0.275, 0.285], [0.24, 0.285], [0.235, 0.2]].map(([r, y]) => [r * s, y] as [number, number]);
  const b = lathe(O(1), 36, (t, a) => ({ c: mul(W, 0.72 + 0.34 * (Math.sin(a * 18 + Math.round(t * 17) * Math.PI) > 0 ? 1 : 0.35)), m: STRAW }), (t, a) => 0.007 * Math.sin(a * 18 + Math.round(t * 17) * Math.PI) * (t > 0.1 && t < 0.8 ? 1 : 0));
  b.v.forEach((v) => (v.p = [v.p[0] * 1.25, v.p[1], v.p[2] * 0.9])); m.add(b);
  m.add(rod([[0, 0.25, -0.245], [0, 0.46, -0.17], [0, 0.53, 0], [0, 0.46, 0.17], [0, 0.25, 0.245]], 0.014, W, STRAW, 8, 18));
  // gingham cloth spilling over the side
  const G = 12; for (let i = 0; i < G; i++) for (let j = 0; j < G; j++) m.add(sheet(1, 1, (u, v) => { const s = (i + u) / G - 0.5, t = (j + v) / G - 0.5, x = s * 0.72, z = t * 0.56, r = Math.hypot(x / 0.33, z / 0.24), over = Math.max(0, r - 0.92); return { p: [x * (1 - over * 0.42), 0.31 + 0.02 * noise(x * 14, z * 14, 2) - over * 0.23, z * (1 - over * 0.42)], c: (i + j) % 2 ? mix3(CORAL, CREAM, 0.45) : i % 2 ? CREAM : CORAL, uv: [x, z], m: CLOTH }; }));
  // a baguette nobody is guarding
  const bread = sculpt((x, y, z) => { const p: V3 = [x, y - z * z * 0.25, z]; return ellipsoid(p, [0, 0, 0], [0.045, 0.04, 0.26]) - 0.006 * Math.max(0, Math.sin(z * 55 + x * 24)) * smooth(-0.01, 0.03, y); }, [-0.07, -0.07, -0.29], [0.07, 0.09, 0.29], 0.015, (p, n, ao) => ({ c: mix3(hex('#D8903E'), hex('#FBDFA6'), smooth(0.2, 0.9, Math.sin(p[2] * 55 + p[0] * 24)) * smooth(0, 0.03, p[1])), m: [0.7, 0, 0, 0.1] }));
  m.place(bread, [0.06, 0.37, 0], 1.1, 1.1, -0.35);
  m.add(sculpt((x, y, z) => Math.hypot(x + 0.13, (y - 0.345) * 1.08, z - 0.05) - 0.062 + 0.02 * Math.exp(-(((x + 0.13) ** 2 + (z - 0.05) ** 2) / 0.0004)) * (y > 0.345 ? 1 : 0), [-0.21, 0.26, -0.03], [-0.05, 0.43, 0.13], 0.015, (p, n, ao) => ({ c: mix3(hex('#D93A2B'), hex('#F2B035'), smooth(0.2, 0.9, n[0] * 0.6 + 0.2)), m: [0.3, 0, 0, 0.1] })));
  return m;
}
function flipflops(): Mesh {
  const m = new Mesh();
  for (const s of [-1, 1]) {
    const one = new Mesh(), w = (z: number) => 0.045 + 0.014 * smooth(-0.05, 0.08, z);
    one.add(sculpt((x, y, z) => { const zz = clamp(z, -0.09, 0.08), d2 = Math.hypot(x - 0.008 * s * Math.sin(z * 14), z - zz) - w(z); return smax(d2, Math.abs(y - 0.014) - 0.013, 0.012); }, [-0.09, -0.01, -0.17], [0.09, 0.05, 0.17], 0.014, (p, n) => ({ c: n[1] > 0.6 ? BUTTER : TEAL, m: [0.75, 0, 0, 0] })));
    for (const q of [-1, 1]) one.add(rod([[0, 0.028, 0.075], [q * 0.022, 0.06, 0.035], [q * 0.05, 0.024, -0.03]], 0.0075, CORAL, PLAIN, 6, 8));
    m.place(one, [s * 0.085, 0.01, s * 0.05], s * 0.25);
  }
  return m;
}
function board(v: number): Mesh {
  const m = new Mesh(), H = 2.3, W = 0.29, [A, B] = v ? [TEAL, BUTTER] : [CORAL, CREAM], half = (t: number) => W * Math.pow(Math.sin(Math.PI * Math.pow(clamp(t, 0.004, 0.996), 0.9)), 0.62);
  const rock = (t: number) => 0.16 * (t - 0.35) ** 2, cols: [number, number, V3][] = v ? [[-1, -0.35, A], [-0.35, -0.1, B], [-0.1, 0.1, CREAM], [0.1, 0.35, B], [0.35, 1, A]] : [[-1, -0.55, B], [-0.55, -0.35, A], [-0.35, 0.35, B], [0.35, 0.55, A], [0.55, 1, B]];
  for (const f of [1, -1]) for (const [a, b, c] of cols) m.add(sheet(4, 26, (u, t) => { const s = lerp(a, b, f > 0 ? u : 1 - u), x = s * half(t), th = 0.036 * Math.sqrt(Math.max(0, 1 - s ** 4)); return { p: [x, t * H - 0.35, rock(t) + f * th], c, m: [0.2, 0, 0, 0] }; }));
  m.add(sheet(6, 6, (u, t) => ({ p: [0.004 * (1 - t), 1.55 + 0 * u + (-1.55 + 0.0 + 0.22 - u * 0.16 + t * -0.0), -0.036 - t * 0.14 * (1 - u * 0.75)], c: NAVY, m: [0.3, 0, 0, 0] })));
  const o = new Mesh(); o.place(m, [0, 0, 0], 0, 1, -0.16, 0.05);
  o.add(sheet(16, 4, (u, t) => { const a = u * TAU, r = 0.03 + t * 0.4; return { p: [Math.cos(a) * r, 0.1 * (1 - smooth(0, 1, t)) - 0.02, Math.sin(a) * r * 0.7], c: SAND, m: [0.97, 0, 0, 0] }; }).flip());
  return o;
}
function tower(): Mesh {
  const m = new Mesh(), D = 1.72, S = 1.15;
  for (const x of [-1, 1]) for (const z of [-1, 1]) m.add(beam([x * (S + 0.22), -0.4, z * (S + 0.22)], [x * (S - 0.08), D - 0.1, z * (S - 0.08)], 0.15, 0.15, BLEACH));
  for (const x of [-1, 1]) { m.add(beam([x * (S + 0.13), 0.3, -S - 0.1], [x * S, D - 0.35, S], 0.045, 0.1, mul(BLEACH, 0.88))); m.add(beam([x * (S + 0.1), 0.3, S + 0.1], [x * S, D - 0.35, -S], 0.045, 0.1, mul(BLEACH, 0.94))); }
  m.add(beam([-S - 0.05, D - 0.13, -S + 0.02], [S + 0.05, D - 0.13, -S + 0.02], 0.09, 0.14, BLEACH)); m.add(beam([-S - 0.05, D - 0.13, S - 0.02], [S + 0.05, D - 0.13, S - 0.02], 0.09, 0.14, BLEACH));
  for (let k = 0; k < 13; k++) { const x = (k / 12 - 0.5) * 2.5; m.add(beam([x, D - 0.03, -1.3], [x, D - 0.03, 1.3], 0.18, 0.055, mul(mix3(BLEACH, WOODC, 0.25), 0.94 + 0.1 * noise(k * 3.3, 1, 1)))); }
  // cabin of lapped boards
  const C = 0.78, cz = -0.35, H = 1.35;
  const wall = (a: V3, b: V3, skip?: (y: number) => [number, number] | null) => { for (let k = 0; k < 9; k++) { const y = D + 0.08 + k * 0.15, g = skip?.(y); const seg = (s: number, e: number) => m.add(beam(mix3(add(a, [0, y, 0]), add(b, [0, y, 0]), s), mix3(add(a, [0, y, 0]), add(b, [0, y, 0]), e), 0.035, 0.158, k > 6 ? CORAL : mul(PAINT, 0.95 + 0.05 * (k % 2)), [0.62, 0.5, 0, 0])); if (g) { seg(0, g[0]); seg(g[1], 1); } else seg(0, 1); } };
  const win = (y: number): [number, number] | null => (y > D + 0.45 && y < D + 1.0 ? [0.25, 0.75] : null);
  wall([-C, 0, cz - C], [C, 0, cz - C], win); wall([-C, 0, cz + C], [C, 0, cz + C], (y) => (y < D + 1.15 ? [0.32, 0.72] : null)); wall([-C, 0, cz - C], [-C, 0, cz + C], win); wall([C, 0, cz - C], [C, 0, cz + C], win);
  m.add(sculpt((x, y, z) => box([x, y, z], [0, D + 0.65, cz], [C - 0.06, 0.62, C - 0.06], 0.02), [-0.85, D, cz - 0.85], [0.85, D + 1.4, cz + 0.85], 0.2, () => ({ c: hex('#39505C'), m: [0.35, 0, 0, 0] }), 0.3, 1));
  for (const x of [-1, 1]) for (const z of [-1, 1]) m.add(beam([x * C, D, cz + z * C], [x * C, D + H + 0.05, cz + z * C], 0.09, 0.09, CORAL, [0.62, 0.5, 0, 0]));
  for (const z of [cz - C - 0.03]) { m.add(beam([-0.45, D + 0.42, z], [0.45, D + 0.42, z], 0.07, 0.06, CORAL, [0.62, 0.5, 0, 0])); m.add(beam([-0.45, D + 1.02, z], [0.45, D + 1.02, z], 0.07, 0.06, CORAL, [0.62, 0.5, 0, 0])); }
  for (const x of [-C - 0.03, C + 0.03]) for (const y of [0.42, 1.02]) m.add(beam([x, D + y, cz - 0.45], [x, D + y, cz + 0.45], 0.07, 0.06, CORAL, [0.62, 0.5, 0, 0]));
  // roof of overlapping planks
  for (const s of [-1, 1]) for (let k = 0; k < 6; k++) { const q = (k + 0.5) / 6, x = s * q * 1.1, y = D + H + 0.56 - q * 0.53; m.add(beam([x, y, cz - 1.08], [x, y, cz + 1.12], 0.25, 0.035, mul(k % 2 ? TEAL : mix3(TEAL, CREAM, 0.14), 0.95), [0.7, 0.5, 0, 0], -s * 0.36)); }
  for (const z of [cz - C, cz + C]) m.add(sheet(8, 2, (u, t) => { const x = (u - 0.5) * 2 * C; return { p: [x, D + H + t * 0.44 * (1 - Math.abs(u * 2 - 1)), z + (z > cz ? 0.01 : -0.01)], c: PAINT, uv: [x, t], m: [0.62, 0.5, 0, 0] }; }));
  m.add(beam([0, D + H + 0.56, cz - 1.12], [0, D + H + 0.56, cz + 1.16], 0.1, 0.07, CREAM, [0.6, 0.5, 0, 0]));
  // rails, ramp, flag, ring
  for (const x of [-1, 1]) { for (const z of [0.35, 1.2]) m.add(beam([x * 1.2, D, z], [x * 1.2, D + 0.72, z], 0.06, 0.06, PAINT, [0.62, 0.5, 0, 0])); m.add(beam([x * 1.2, D + 0.72, -1.2], [x * 1.2, D + 0.72, 1.25], 0.08, 0.05, PAINT, [0.62, 0.5, 0, 0])); m.add(beam([x * 1.2, D + 0.4, -1.2], [x * 1.2, D + 0.4, 1.25], 0.035, 0.06, PAINT, [0.62, 0.5, 0, 0])); m.add(beam([x * 0.36, -0.1, 3.1], [x * 0.36, D - 0.02, 1.25], 0.05, 0.12, BLEACH)); }
  for (let k = 0; k < 9; k++) { const t = (k + 0.6) / 9.4; m.add(beam([-0.42, lerp(-0.06, D, t), lerp(3.1, 1.3, t)], [0.42, lerp(-0.06, D, t), lerp(3.1, 1.3, t)], 0.045, 0.13, mul(BLEACH, 1.02))); }
  m.add(rod([[1.2, D, -1.22], [1.2, D + 2.7, -1.22]], 0.028, PAINT, PLAIN, 8, 4)); m.add(sculpt((x, y, z) => sphere([x, y, z], [1.2, D + 2.74, -1.22], 0.055), [1.1, D + 2.65, -1.32], [1.3, D + 2.85, -1.12], 0.03, () => ({ c: BUTTER, m: PLAIN })));
  for (const [t0, t1, c] of [[0, 0.5, BUTTER], [0.5, 1, CORAL]] as [number, number, V3][]) m.add(sheet(12, 3, (u, t) => ({ p: [1.23 + u * 0.95, D + 2.62 - lerp(t0, t1, t) * 0.55 - u * 0.04, -1.22 + Math.sin(u * 6) * 0.05 * u], c, uv: [u, t], m: [0.9, 0.25, 0.75 * u, 0.7] })));
  const R = new Mesh(), rp = Array.from({ length: 33 }, (_, k) => [Math.cos((k / 32) * TAU) * 0.24, Math.sin((k / 32) * TAU) * 0.24, 0] as V3);
  R.add(tube(rp, () => 0.065, 10, (t) => ({ c: Math.floor(t * 8 + 0.5) % 2 ? CORAL : CREAM, m: [0.4, 0, 0, 0] }), [0, 0, 1], false)); m.place(R, [-1.24, D + 0.45, 0.55], Math.PI / 2);
  return m;
}
function boat(): Mesh {
  const m = new Mesh(), L = 1.75;
  const hull = (s: number, t: number, off: number): V3 => { // s: keel -1..1 gunwale, t: stern to bow
    const z = lerp(-L, L, t), w = (0.68 - off) * Math.pow(Math.max(0, 1 - Math.pow(Math.max(0, (t - 0.32) / 0.68), 2.3)), 0.7) * lerp(0.84, 1, smooth(0, 0.3, t)), k = Math.abs(s);
    const top = 0.56 + 0.26 * smooth(0.5, 1, t) + 0.05 * smooth(0.3, 0, t), kl = 0.42 * smooth(0.8, 1, t) ** 2;
    return [Math.sign(s) * w * Math.pow(k, 0.62), lerp(kl + off * 0.6, top, Math.pow(k, 1.7)), z + 0.12 * smooth(0.6, 1, t) * k];
  };
  const P = 5; for (const s of [-1, 1]) for (let q = 0; q < P; q++) m.add(sheet(3, 26, (u, t) => { const k = lerp(q / P, (q + 1.12) / P, s > 0 ? u : 1 - u), p = hull(s * Math.min(k, 1), t, 0), lip = (k * P - q) * 0.016; return { p: [p[0] + s * lip, p[1], p[2]], c: q === P - 1 ? CREAM : q === P - 2 ? CORAL : mix3(TEAL, CREAM, 0.08), uv: [k, t * 3.4], m: [0.55, 0.5, 0, 0] }; }));
  m.add(sheet(16, 26, (u, t) => { const s = lerp(1, -1, u), p = hull(Math.abs(s) < 0.02 ? 0.02 : s, t, 0.045); return { p, c: mul(WOODC, lerp(0.5, 0.95, Math.abs(s))), uv: [u * 2, t * 3.4], m: WOOD }; }));
  for (const s of [-1, 1]) m.add(tube(Array.from({ length: 20 }, (_, k) => { const p = hull(s, k / 19, 0); return [p[0], p[1] + 0.012, p[2]] as V3; }), () => 0.032, 8, () => ({ c: WOODC, m: WOOD }), [0, 1, 0]));
  m.add(sheet(10, 5, (u, t) => { const p = hull(lerp(-1, 1, u), 0, 0); return { p: [p[0], lerp(p[1], 0.6, t), -L - 0.01], c: CORAL, uv: [u, t], m: [0.55, 0.5, 0, 0] }; }));
  for (const z of [-1.0, 0, 0.85]) { const w = Math.abs(hull(0.7, (z + L) / (2 * L), 0.05)[0]) + 0.03; m.add(beam([-w, 0.4, z], [w, 0.4, z], 0.22, 0.04, WOODC)); }
  for (const s of [-1, 1]) { m.add(rod([[s * 0.2, 0.46, -1.35], [s * 0.26, 0.47, 1.0]], 0.022, mix3(WOODC, CREAM, 0.4), WOOD, 8, 4)); m.add(sculpt((x, y, z) => ellipsoid([x, y, z], [s * 0.27, 0.47, 1.18], [0.075, 0.016, 0.26]), [s * 0.27 - 0.1, 0.42, 0.88], [s * 0.27 + 0.1, 0.52, 1.48], 0.028, () => ({ c: CREAM, m: PLAIN }))); }
  const o = new Mesh(); o.place(m, [0, -0.05, 0], 0, 1, 0.02, 0.16); return o;
}
function driftwood(seed: number): Mesh {
  const m = new Mesh(), c = hex('#BFAE98');
  const limb = (pts: V3[], r0: number, r1: number) => m.add(tube(curve(pts, 16), (t, a) => lerp(r0, r1, t) * (1 + 0.18 * noise(Math.cos(a) * 1.6 + seed, Math.sin(a) * 1.6, t * 5) + 0.07 * Math.sin(a * 7 + t * 5)) * (t === 1 ? 0.5 : 1), 14, (t, a) => ({ c: mul(c, 0.8 + 0.3 * noise(a * 3, t * 3, seed) + (Math.sin(a) > 0 ? 0.12 : -0.1)), m: [0.93, 0.5, 0, 0], uv: [a * 0.12, t * 2] }), [0, 1, 0]));
  limb([[-1.1, 0.1, 0.1], [-0.4, 0.13, -0.06], [0.4, 0.17, 0.05], [1.0, 0.34, -0.1], [1.35, 0.52, -0.05]], 0.17, 0.045);
  limb([[-0.1, 0.16, 0], [0.12, 0.34, 0.28], [0.22, 0.58, 0.42]], 0.075, 0.022); limb([[0.5, 0.2, 0], [0.75, 0.2, -0.32], [1.1, 0.13, -0.5]], 0.065, 0.02); return m;
}
function shell(k: number): Mesh {
  const cs = [hex('#FFC9B5'), hex('#FFF0DC'), hex('#E8A08C')];
  return sheet(18, 6, (u, t) => { const a = (u - 0.5) * 2.5, r = t * 0.055, rib = 0.5 + 0.5 * Math.cos(a * 13); return { p: [Math.sin(a) * r, 0.02 * Math.sin(Math.min(1, t * 1.02) * Math.PI * 0.95 + 0.1) + rib * 0.004 * t, Math.cos(a) * r], c: mix3(mul(cs[k], 0.75), cs[k], rib * t + 0.2 * Math.sin(t * 18)), m: [0.45, 0, 0, 0.2] }; });
}
function starfish(): Mesh {
  return sculpt((x, y, z) => { const a = Math.atan2(z, x), r = Math.hypot(x, z), q = ((a / TAU) * 5 + 10.5) % 1 - 0.5, A = (q * TAU) / 5; return cone([Math.sin(A) * r, y, Math.cos(A) * r], [0, 0.008, 0], [0, 0.005, 0.11], 0.026, 0.009) - 0.0012 * Math.sin(r * 260); }, [-0.14, -0.005, -0.14], [0.14, 0.05, 0.14], 0.0115, (p, n, ao) => ({ c: mix3(hex('#E8553D'), hex('#FFA36E'), smooth(0.3, 1, n[1])), m: [0.85, 0, 0, 0.1] }), 0.03);
}
function rock(seed: number, r: V3): Mesh {
  return sculpt((x, y, z) => { const d = ellipsoid([x, y, z], [0, 0, 0], r), k = Math.min(...r); let q = d + k * 0.42 * fbm(x / k * 0.9 + seed * 7, y / k * 0.9, z / k * 0.9, 4) + k * 0.05 * Math.sin((y + x * 0.25 + 0.3 * noise(x / k + seed, y / k, z / k) * k) / k * 11); for (let i = 0; i < 8; i++) { const n = norm([noise(seed, i, 1), noise(seed, i, 2) * 0.8 + 0.2, noise(seed, i, 3)]); q = smax(q, x * n[0] + y * n[1] + z * n[2] - k * 0.8, k * 0.09); } return q; },
    [-r[0] * 1.25, -r[1] * 0.45, -r[2] * 1.25], [r[0] * 1.25, r[1] * 1.3, r[2] * 1.25], Math.max(...r) / 8, (p, n, ao) => { const wet = smooth(0.35, 0.05, p[1] / r[1]); let c = mix3(hex('#A99683'), hex('#D5C2A6'), smooth(-0.1, 0.8, n[1]) * 0.8 + 0.3 * noise(p[0] * 2, p[1] * 7, p[2] * 2)); c = mix3(c, hex('#6E6A5C'), wet * 0.55); return { c: shade(mul(c, 1.12), ao), m: [0.95, 0.75, 0, 0], uv: [p[0] * 0.5 + p[2] * 0.4, p[1] * 0.35] }; }, Math.min(...r) * 0.5, 2);
}

/** Palm frond: an arched spine with folded, drooping leaflets. */
function palm(): { trunk: Mesh; leaves: Mesh } {
  const trunk = new Mesh(), leaves = new Mesh(), path = curve([[0, -0.4, 0], [0.18, 1.2, 0], [0.62, 2.9, 0.06], [1.35, 4.5, 0.1], [2.0, 5.4, 0.1]], 44), top = path[43];
  trunk.add(tube(path, (t, a) => { const ring = (t * 24) % 1; return lerp(0.2, 0.105, Math.pow(t, 0.6)) * (1 + 0.14 * (1 - ring) + 0.02 * Math.sin(a * 5)) + 0.13 * Math.exp(-t * 16); }, 14, (t, a) => { const ring = (t * 24) % 1; return { c: mul(mix3(hex('#8F6F4E'), hex('#C6A67E'), ring * 0.8 + 0.2 * noise(a * 2, t * 30, 1)), lerp(0.7, 1, smooth(0, 0.1, t)) * (1 - 0.45 * smooth(0.93, 1, t))), m: [0.92, 0.5, 0, 0], uv: [a * 0.2, t * 5] }; }, [0, 0, 1]));
  for (let k = 0; k < 5; k++) { const a = k * 1.3 + 0.4; trunk.add(sculpt((x, y, z) => ellipsoid([x, y, z], [top[0] + Math.cos(a) * 0.17, top[1] - 0.12, top[2] + Math.sin(a) * 0.17], [0.105, 0.125, 0.105]), [top[0] + Math.cos(a) * 0.17 - 0.14, top[1] - 0.28, top[2] + Math.sin(a) * 0.17 - 0.14], [top[0] + Math.cos(a) * 0.17 + 0.14, top[1] + 0.04, top[2] + Math.sin(a) * 0.17 + 0.14], 0.05, (p, n) => ({ c: mix3(hex('#5E7A34'), hex('#A9A04A'), smooth(-0.3, 0.8, n[1])), m: [0.6, 0, 0, 0] }))); }
  const r = rng(4), G0 = hex('#2F7A45'), G1 = hex('#7DB648'), G2 = hex('#C9C25A');
  for (let f = 0; f < 13; f++) {
    const inner = f >= 8, A = inner ? ((f - 8) / 5) * TAU + 0.35 : (f / 8) * TAU + (r() - 0.5) * 0.25, L = (inner ? 1.75 : 2.35) * (0.92 + r() * 0.16), rise = inner ? 1.15 : 0.45 + r() * 0.25, droop = inner ? 1.3 : 1.75 + r() * 0.4;
    const pt = (t: number): V3 => { const h = L * (t - 0.1 * t * t * t), y = rise * t * L * 0.55 - droop * t * t * L * 0.42; return [top[0] + Math.cos(A) * h, top[1] + y, top[2] + Math.sin(A) * h]; };
    const spine = Array.from({ length: 12 }, (_, k) => pt(k / 11));
    leaves.add(tube(spine, (t) => 0.024 * (1 - t * 0.85), 5, (t) => ({ c: mix3(hex('#A8A24E'), G1, t), m: [0.7, 0, 0.35 * t * t, 0.2] }), [0, 1, 0], false));
    const n = 21; for (let q = 0; q < n; q++) for (const s of [-1, 1]) {
      const t = 0.12 + (q / (n - 1)) * 0.87, p = pt(t), T = norm(sub(pt(Math.min(1, t + 0.02)), pt(t - 0.02))), side = mul(norm(cross(T, [0, 1, 0])), s), up = norm(cross(side, mul(T, s)));
      const ll = 0.62 * Math.sin(Math.PI * Math.pow(0.08 + t * 0.86, 0.75)) * (0.9 + r() * 0.2) + 0.08, dir = norm(add(mul(side, 1), add(mul(T, 0.55 + t * 0.7), mul(up, 0.28)))), w = 0.034 + 0.016 * Math.sin(t * 3), c0 = mix3(G0, G1, 0.25 + 0.6 * r()), c1 = mix3(c0, G2, 0.25 + 0.4 * t), W = norm(cross(dir, up));
      const b = leaves.v.length, wind = (e: number) => 0.35 * t * t + e * 0.22;
      const P = (e: number): V3 => add(add(p, mul(dir, ll * e)), [0, -0.5 * e * e * ll * (0.55 + 0.5 * t), 0]);
      const add2 = (e: number, ww: number, c: V3) => { const o = P(e); for (const z of [-1, 0, 1]) leaves.vert({ p: add(mad(o, W, z * ww), mul(up, z ? 0 : -ww * 0.45)), n: norm(add(mul(up, 1), mul(W, z * 0.55))), c: mul(c, z ? 1 : 0.8), m: [0.55, 0, clamp(wind(e)), 0.75] }); };
      add2(0, w * 0.45, mul(c0, 0.6)); add2(0.4, w, c0); add2(0.75, w * 0.7, mix3(c0, c1, 0.6)); const tip = leaves.vert({ p: P(1), n: up, c: c1, m: [0.55, 0, clamp(wind(1)), 0.75] });
      for (let j = 0; j < 2; j++) for (let z = 0; z < 2; z++) leaves.quad(b + j * 3 + z, b + j * 3 + z + 1, b + j * 3 + z + 4, b + j * 3 + z + 3);
      leaves.i.push(b + 6, b + 7, tip, b + 7, b + 8, tip);
    }
  }
  return { trunk, leaves };
}
function grassTuft(): Mesh {
  const m = new Mesh(), r = rng(9), A = hex('#5B8A3C'), B = hex('#C9CF7A');
  for (let k = 0; k < 17; k++) { const a = r() * TAU, h = 0.42 + r() * 0.42, lean = 0.15 + r() * 0.42, w = 0.013 + r() * 0.007, rr = r() * 0.09, px = -Math.sin(a), pz = Math.cos(a), g = 0.85 + r() * 0.25, b = m.v.length;
    for (const t of [0, 0.4, 0.75, 1]) { const o: V3 = [Math.cos(a) * (rr + lean * t * t * h * 1.1), h * (t - 0.2 * t * t * lean), Math.sin(a) * (rr + lean * t * t * h * 1.1)], ww = w * (1 - t * 0.8), c = mul(mix3(mul(A, 0.7), B, t), g); if (t < 1) for (const s of [-1, 1]) m.vert({ p: [o[0] + px * s * ww, o[1], o[2] + pz * s * ww], n: norm([Math.cos(a) * 0.35 + px * s * 0.3, 1, Math.sin(a) * 0.35 + pz * s * 0.3]), c, m: [0.7, 0, t * t * 0.8, 0.7] }); else m.vert({ p: o, n: [0, 1, 0], c, m: [0.7, 0, 0.8, 0.7] }); }
    m.quad(b, b + 1, b + 3, b + 2); m.quad(b + 2, b + 3, b + 5, b + 4); m.i.push(b + 4, b + 5, b + 6); }
  return m;
}
function shrub(): Mesh { // beach rose: rounded leaves in a dome, with coral blooms
  const m = new Mesh(), r = rng(17);
  const leaf = (o: V3, n: V3, s: number, c: V3, w: number) => { const T = norm(cross(n, [r() - 0.5, r() * 0.4, r() - 0.5])), B = cross(n, T), b = m.v.length; const pts: [number, number, number][] = [[-1, 0, 0.1], [-0.3, 0.55, 0.06], [-0.3, -0.55, 0.06], [0.4, 0.5, 0], [0.4, -0.5, 0], [1.05, 0, -0.18], [0, 0, -0.1]]; for (const [x, y, z] of pts) m.vert({ p: add(o, add(mul(T, x * s), add(mul(B, y * s), mul(n, z * s)))), n: norm(add(n, mul(B, y * 0.4))), c: mul(c, y ? 1 : 0.86), m: [0.5, 0, w, 0.6] }); m.i.push(b, b + 6, b + 1, b, b + 2, b + 6, b + 1, b + 6, b + 3, b + 6, b + 2, b + 4, b + 3, b + 6, b + 5, b + 6, b + 4, b + 5); };
  for (let k = 0; k < 170; k++) { const a = r() * TAU, e = Math.asin(Math.pow(r(), 0.7) * 0.98), d: V3 = [Math.cos(e) * Math.cos(a), Math.sin(e), Math.cos(e) * Math.sin(a)], q = 0.75 + r() * 0.3 + 0.12 * Math.sin(a * 3), o: V3 = [d[0] * 0.62 * q, d[1] * 0.46 * q + 0.02, d[2] * 0.62 * q]; leaf(o, norm([d[0] + (r() - 0.5) * 0.7, d[1] + 0.35, d[2] + (r() - 0.5) * 0.7]), 0.075 + r() * 0.035, mul(mix3(hex('#2F6F42'), hex('#86B24E'), smooth(0.1, 1, d[1] * 0.7 + r() * 0.4)), lerp(0.55, 1, smooth(0.6, 1, q))), 0.1 * d[1]); }
  for (let k = 0; k < 9; k++) { const a = r() * TAU, e = 0.35 + r() * 0.9, d: V3 = [Math.cos(e) * Math.cos(a), Math.sin(e), Math.cos(e) * Math.sin(a)], o: V3 = [d[0] * 0.66, d[1] * 0.5 + 0.02, d[2] * 0.66]; const X = norm(cross(d, [0.3, 1, 0.2])), Y = cross(d, X); for (let q = 0; q < 5; q++) { const b = (q / 5) * TAU, dir = add(mul(X, Math.cos(b)), mul(Y, Math.sin(b))); const v = m.v.length, sd = cross(d, dir); for (const [t, w, h] of [[0, 0.006, 0], [0.036, 0.026, 0.016], [0.066, 0.02, 0.012]]) for (const s of [-1, 1]) m.vert({ p: add(o, add(mul(dir, t), add(mul(sd, s * w), mul(d, h)))), n: norm(add(d, mul(dir, 0.3))), c: mix3(hex('#E8437A'), hex('#FF9DB4'), t / 0.066), m: [0.7, 0, 0.08, 0.6] }); m.quad(v, v + 1, v + 3, v + 2); m.quad(v + 2, v + 3, v + 5, v + 4); } leaf(add(o, mul(d, 0.012)), d, 0.016, BUTTER, 0.08); }
  return m;
}
function cloud(seed: number): Mesh {
  const r = rng(seed * 31 + 5), puffs: [V3, number][] = [], n = 9 + Math.floor(r() * 5);
  for (let k = 0; k < n; k++) { const x = (k / (n - 1) - 0.5) * 2, h = Math.sqrt(1 - x * x * 0.85); puffs.push([[x * 1.55 + (r() - 0.5) * 0.2, 0.12 + r() * 0.42 * h, (r() - 0.5) * 0.6], (0.26 + r() * 0.3) * (0.45 + h * 0.75)]); }
  const f: Sdf = (x, y, z) => { let d = 9; for (const [c, q] of puffs) d = smin(d, sphere([x, y, z], c, q), 0.13); d += 0.07 * fbm(x * 3.2 + seed, y * 3.2, z * 3.2, 3); return smax(d, -0.02 - y - 0.05 * noise(x * 2, z * 2, seed), 0.16); };
  return sculpt(f, [-2.3, -0.3, -1.2], [2.3, 1.5, 1.2], 0.15, (p, nn, ao) => ({ c: mix3(hex('#A9C3DB'), hex('#FFFDF6'), clamp(smooth(-0.15, 0.75, p[1]) * 0.6 + smooth(-0.6, 0.7, nn[1]) * 0.45) * lerp(0.75, 1, ao)), m: [1, 0, 0, 0.5] }), 0.3, 2);
}
function sailboat(): Mesh {
  const m = new Mesh();
  m.add(sculpt((x, y, z) => { const t = clamp((z + 2.4) / 4.8), w = 0.75 * Math.sqrt(Math.max(0.0001, 1 - Math.pow(Math.max(0, (t - 0.35) / 0.65), 2.4))) * smooth(-0.8, 0.55, y); return smax(Math.max(Math.abs(x) - w, Math.abs(z) - 2.4), Math.abs(y - 0.1) - 0.45, 0.1); }, [-1, -0.45, -2.6], [1, 0.7, 2.6], 0.17, (p) => ({ c: p[1] > 0.3 ? CREAM : CORAL, m: PLAIN }), 0.4, 2));
  m.add(rod([[0, 0.5, 0.3], [0, 6, 0.3]], 0.05, WOODC, PLAIN, 6, 3));
  for (const [z0, z1, h, c] of [[0.15, -2.2, 5.6, CREAM], [0.5, 2.3, 4.4, BUTTER]] as [number, number, number, V3][]) m.add(sheet(6, 10, (u, t) => { const z = lerp(z0, lerp(z1, z0, t), u); return { p: [0.45 * Math.sin(u * Math.PI) * (1 - t * 0.7), 0.85 + t * (h - 0.85), z], c, m: [0.9, 0, 0, 0.7] }; }));
  return m;
}
function island(seed: number): Mesh {
  return sculpt((x, y, z) => { let d = ellipsoid([x, y, z], [0, -0.1, 0], [2.2, 0.62, 0.8]); d = smin(d, ellipsoid([x, y, z], [0.7, 0, 0], [0.8, 0.95, 0.6]), 0.4); return d + 0.16 * fbm(x * 2 + seed, y * 2, z * 2, 4); }, [-2.6, -0.1, -1.2], [2.6, 1.2, 1.2], 0.13, (p, n, ao) => ({ c: mix3(hex('#C9B79A'), hex('#7FA98A'), smooth(0.45, 0.8, n[1]) * smooth(0.1, 0.2, p[1])), m: [1, 0, 0, 0] }), 0.3, 2);
}

function terrain(): { land: Record<string, Mesh>; water: Mesh } {
  const NX = 200, NZ = 122, X = (u: number) => { const s = u * 2 - 1; return Math.sign(s) * (Math.abs(s) * 52 + Math.pow(Math.abs(s), 4) * 34); };
  const Z = (v: number) => (v < 0.12 ? lerp(-48, -24, v / 0.12) : v < 0.52 ? lerp(-24, -4, (v - 0.12) / 0.4) : lerp(-4, 52, Math.pow((v - 0.52) / 0.48, 1.25)));
  const land = new Mesh(), water = new Mesh(), id = new Int32Array((NX + 1) * (NZ + 1)).fill(-1);
  for (let j = 0; j <= NZ; j++) for (let i = 0; i <= NX; i++) {
    const x = X(i / NX), z = Z(j / NZ), y = ground(x, z), e = 0.25, n = norm([ground(x - e, z) - ground(x + e, z), 2 * e, ground(x, z - e) - ground(x, z + e)]);
    const green = smooth(1.7, 3.0, y) * smooth(-0.25, 0.35, fbm(x * 0.16, 2, z * 0.16, 3) + 0.12), tone = 0.5 + 0.5 * fbm(x * 0.1, 7, z * 0.1, 3);
    land.vert({ p: [x, y, z], n, c: mix3(mix3(hex('#F6CF9C'), hex('#FFE2BA'), tone), hex('#A9B56A'), green * 0.55), uv: [x, z], m: [0.97, 0, 0, 0] });
  }
  const q = (i: number, j: number) => j * (NX + 1) + i;
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) land.quad(q(i, j), q(i, j + 1), q(i + 1, j + 1), q(i + 1, j));
  // the sea reuses the land's own grid near the shore, so the waterline is exact
  const w = (k: number) => { if (id[k] < 0) { const v = land.v[k]; id[k] = water.vert({ p: [v.p[0], 0, v.p[2]], n: [0, 1, 0], c: [clamp(0.5 - v.p[1] / 10), 0, 0], uv: [v.p[0], v.p[2]], m: [0, 0, 0, 0] }); } return id[k]; };
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { const c = [q(i, j), q(i, j + 1), q(i + 1, j + 1), q(i + 1, j)]; if (c.some((k) => land.v[k].p[1] < 0.35)) water.quad(w(c[0]), w(c[1]), w(c[2]), w(c[3])); }
  // out to the horizon
  const ring = 40, far = [0, 1, 2, 3, 4, 5].map((k) => 48 * Math.pow(1.72, k)); const deep = (x: number, z: number) => water.vert({ p: [x, 0, z], n: [0, 1, 0], c: [1, 0, 0], uv: [x, z], m: [0, 0, 0, 0] });
  for (let k = 0; k < 5; k++) { const base = water.v.length; for (let j = 0; j < 2; j++) for (let i = 0; i <= ring; i++) { deep((i / ring - 0.5) * 1400, -far[k + j]); } for (let i = 0; i < ring; i++) water.quad(base + ring + 1 + i, base + i, base + i + 1, base + ring + 2 + i); }
  for (const s of [-1, 1]) { const b = water.v.length; for (const z of [-48, 700]) for (const x of [86, 700]) deep(s * x, z); s > 0 ? water.quad(b, b + 2, b + 3, b + 1) : water.quad(b, b + 1, b + 3, b + 2); }
  { const b = water.v.length; for (const z of [52, 700]) for (const x of [-86, 86]) deep(x, z); water.quad(b, b + 2, b + 3, b + 1); }
  // four strips, so the ones out of view are skipped
  const strips: Record<string, Mesh> = {}, C = NX / 4;
  for (let k = 0; k < 4; k++) { const m = (strips['land' + k] = new Mesh()); for (let j = 0; j <= NZ; j++) for (let i = 0; i <= C; i++) m.vert(land.v[q(k * C + i, j)]); for (let j = 0; j < NZ; j++) for (let i = 0; i < C; i++) { const a = j * (C + 1) + i; m.quad(a, a + C + 1, a + C + 2, a + 1); } }
  return { land: strips, water };
}

/** Highest surface of a mesh on a coarse grid, so the gull can stand on the real shape. */
function heightGrid(m: Mesh, cell = 0.3) {
  const h: Record<string, number> = {};
  for (let k = 0; k < m.i.length; k += 3) {
    const [a, b, c] = [m.v[m.i[k]].p, m.v[m.i[k + 1]].p, m.v[m.i[k + 2]].p], D = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2]); if (Math.abs(D) < 1e-7) continue;
    for (let i = Math.ceil(Math.min(a[0], b[0], c[0]) / cell); i * cell <= Math.max(a[0], b[0], c[0]); i++) for (let j = Math.ceil(Math.min(a[2], b[2], c[2]) / cell); j * cell <= Math.max(a[2], b[2], c[2]); j++) {
      const x = i * cell, z = j * cell, u = ((b[2] - c[2]) * (x - c[0]) + (c[0] - b[0]) * (z - c[2])) / D, v = ((c[2] - a[2]) * (x - c[0]) + (a[0] - c[0]) * (z - c[2])) / D, w = 1 - u - v;
      if (u < -1e-4 || v < -1e-4 || w < -1e-4) continue; const y = u * a[1] + v * b[1] + w * c[1], key = i + ',' + j; if (h[key] === undefined || y > h[key]) h[key] = +y.toFixed(2);
    }
  }
  return { cell, h };
}

export function buildBeach() {
  const make: Record<string, (v: number, k: number) => Mesh> = { umbrella: (v) => umbrella(v), towel, chair: (v) => chair(v), cooler, bucket: (v) => bucket(v), castle, ball, basket, flipflops, board: (v) => board(v), tower, boat, driftwood: (_v, k) => driftwood(k) };
  const camps: Record<string, Mesh> = {}, rocks = new Mesh(), scatter = new Mesh(), sky = new Mesh(), blobs: { x: number; z: number; r: number; k: number }[] = [];
  PROPS.forEach((p, k) => {
    const full = make[p.kind](p.v ?? 0, k), m = p.kind === 'towel' ? full : simplify(full, Math.round((full.i.length / 3) * 0.48), 0.2), g = ground(...p.at), t = new Mesh(); t.place(m, [p.at[0], 0, p.at[1]], p.yaw, p.s ?? 1);
    const drape = p.kind === 'towel' || p.kind === 'flipflops' || p.kind === 'driftwood';
    t.v = t.v.map((v) => ({ ...v, p: [v.p[0], v.p[1] + (drape ? ground(v.p[0], v.p[2]) : g), v.p[2]] })); (camps['camp' + Math.floor((p.at[0] + 48) / 13)] ??= new Mesh()).add(t);
    if (p.ao) blobs.push({ x: p.at[0], z: p.at[1], r: p.ao, k: 0.42 }); if (p.kind === 'towel') blobs.push({ x: p.at[0], z: p.at[1], r: 0.95, k: 0.16 });
  });
  for (const p of PALMS) blobs.push({ x: p.at[0], z: p.at[1], r: 0.6, k: 0.45 });
  const r = rng(77);
  // rocks frame the headlands
  ROCKS.forEach(([x, z, s], k) => { rocks.place(rock(k + 1, s), [x, ground(x, z) + s[1] * 0.12, z], r() * 6); blobs.push({ x, z, r: Math.max(s[0], s[2]) * 1.0, k: 0.35 }); });
  // tideline treasures
  for (let k = 0; k < 130; k++) { const x = (r() - 0.5) * 84, z = shoreZ(x) + 1.9 + r() * r() * 5, m = k % 9 === 0 ? starfish() : k % 3 === 0 ? sculpt((a, b, c) => ellipsoid([a, b, c], [0, 0, 0], [0.05, 0.026, 0.038]), [-0.07, -0.05, -0.06], [0.07, 0.05, 0.06], 0.024, () => ({ c: mix3(hex('#B8AFA3'), hex('#8D949B'), r()), m: [0.5, 0, 0, 0] })) : shell(k % 3 === 1 ? 0 : (k >> 2) % 3); scatter.place(m, [x, ground(x, z) + 0.002, z], r() * 6, 0.8 + r() * 0.7, (r() - 0.5) * 0.3); }
  // dune fence: weathered posts and sagging rope
  const posts: V3[] = []; for (let k = 0; k < 33; k++) { const x = -42 + k * 2.6, z = 17.9 + Math.sin(x * 0.21) * 1.2 + (r() - 0.5) * 0.3; if (Math.abs(x - 3) < 2) { posts.push([NaN, 0, 0]); continue; } const g = ground(x, z), h = 0.82 + r() * 0.14, l = (r() - 0.5) * 0.12; scatter.add(beam([x, g - 0.3, z], [x + l, g + h, z + l * 0.5], 0.085, 0.085, mul(BLEACH, 0.9 + r() * 0.15))); posts.push([x + l * 0.8, g + h - 0.12, z + l * 0.4]); }
  for (let k = 0; k < posts.length - 1; k++) { const a = posts[k], b = posts[k + 1]; if (isNaN(a[0]) || isNaN(b[0])) continue; for (const dy of [0, -0.34]) scatter.add(rod([add(a, [0, dy, 0.05]), add(mix3(a, b, 0.5), [0, dy - 0.16, 0.05]), add(b, [0, dy, 0.05])], 0.015, hex('#CDB48A'), STRAW, 5, 8)); }
  // swim-line buoys
  const buoys = new Mesh(); for (let k = 0; k < 21; k++) { const x = -39 + k * 3.9, z = -22.5 - 1.5 * Math.cos(k * 0.6); buoys.add(sculpt((a, b, c) => ellipsoid([a, b, c], [x, 0.05, z], [0.2, 0.17, 0.2]), [x - 0.27, -0.2, z - 0.27], [x + 0.27, 0.28, z + 0.27], 0.09, () => ({ c: k % 2 ? CREAM : CORAL, m: PLAIN }))); }
  for (let k = 0; k < 6; k++) { const a = -2.45 + k * 0.62 + (r() - 0.5) * 0.2, d = 230 + r() * 60; sky.place(cloud(k), [Math.sin(a + 1.0) * d, 46 + r() * 46, -Math.cos(a + 1.0) * d], -(a + 1.0), 17 + r() * 13); }
  const isl = new Mesh(); isl.place(island(1), [-120, -1, -235], 0.35, 24).place(island(5), [95, -1, -290], -0.2, 30);
  // plant positions, kept off the paths
  const grass: number[][] = [], shrubs: number[][] = [];
  for (let k = 0; k < 14000 && grass.length < 900; k++) { const x = (r() - 0.5) * 112, z = 11 + r() * 30, y = ground(x, z), clump = fbm(x * 0.28, 5, z * 0.28, 2); if (y < 1.45 || clump < -0.02 - smooth(1.5, 3, y) * 0.2) continue; if (Math.abs(x - 3) < 1.5 && z < 23) continue; if (PROPS.some((p) => Math.hypot(p.at[0] - x, p.at[1] - z) < 1.7)) continue; grass.push([x, y - 0.03, z, r() * 6.28, 0.8 + r() * 0.75]); }
  for (let k = 0; k < 6000 && shrubs.length < 52; k++) { const x = (r() - 0.5) * 100, z = 16 + r() * 16, y = ground(x, z); if (y < 1.6 || (Math.abs(x - 3) < 2 && z < 23) || shrubs.some((s) => Math.hypot(s[0] - x, s[2] - z) < 1.6)) continue; shrubs.push([x, y - 0.06, z, r() * 6.28, 0.8 + r() * 0.9]); blobs.push({ x, z, r: 0.75, k: 0.4 }); }
  const P = palm(), T = terrain();
  const round = (a: number[][]) => a.map((q) => q.map((n) => +n.toFixed(3)));
  const lean = (m: Mesh, k: number) => simplify(m, Math.round((m.i.length / 3) * k), 0.1);
  return { meshes: { ...T.land, water: T.water, ...camps, rocks: lean(rocks, 0.5), scatter: lean(scatter, 0.4), buoys, clouds: lean(sky, 0.42), islands: isl, sailboat: sailboat(), palmTrunk: lean(P.trunk, 0.5), palmLeaves: P.leaves, grass: grassTuft(), shrub: shrub() }, blobs, meta: { rocks: heightGrid(rocks), grass: round(grass), shrubs: round(shrubs) } };
}
