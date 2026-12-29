// Things to steal, things to be hit by. Drawn a little larger than life so they read from the air.
import { Mesh, simplify, type V3, clamp, lerp, smooth, smin, smax, ellipsoid, cone, sphere, box, sculpt, sheet, tube, curve, hex, mix3, mul, norm, noise, rng } from './core.ts';
type M4 = [number, number, number, number];
const CORAL = hex('#FF6B57'), CREAM = hex('#FFF6E4'), BUTTER = hex('#FFD166'), TEAL = hex('#1FA59A'), INK = hex('#23262E'), TAU = Math.PI * 2;
const sh = (c: V3, ao: number) => mul(c, lerp(0.5, 1, ao));
const lathe = (o: [number, number][], seg: number, c: (v: number, a: number) => V3, m: M4) => sheet(seg, o.length - 1, (u, v) => { const q = o[Math.round(v * (o.length - 1))], a = u * TAU; return { p: [Math.cos(a) * q[0], q[1], Math.sin(a) * q[0]], c: c(v, a), uv: [u, v], m }; });

function chips(): Mesh {
  const m = new Mesh(), r = rng(3), N = 12;
  for (let k = 0; k < N; k++) m.add(sheet(2, 6, (u, v) => { const a = ((k + u) / N) * TAU, q = 0.012 + v * 0.088, y = 0.01 + v * 0.2 + 0.035 * smooth(0.6, 1, v) * Math.max(0, Math.sin(a)); return { p: [Math.cos(a) * q, y, Math.sin(a) * q], c: k % 2 ? CORAL : CREAM, m: [0.8, 0, 0, 0.3] }; }));
  for (let k = 0; k < 22; k++) { const a = r() * TAU, q = Math.sqrt(r()) * 0.068, x = Math.cos(a) * q, z = Math.sin(a) * q, h = 0.24 + r() * 0.09, lx = x * 1.5 + (r() - 0.5) * 0.05, lz = z * 1.5 + (r() - 0.5) * 0.05, c = mix3(hex('#FFD873'), hex('#EFA62F'), r()); m.add(tube([[x * 0.8, 0.12, z * 0.8], [(x + lx) / 2, 0.2, (z + lz) / 2], [lx, h, lz]], () => 0.0125, 4, (t) => ({ c: t > 0.95 ? mul(c, 0.8) : c, m: [0.65, 0, 0, 0.2] }), [0, 0, 1])); }
  return m;
}
function icecream(): Mesh {
  const m = new Mesh(); m.add(lathe([[0.004, 0], [0.018, 0.04], [0.034, 0.08], [0.052, 0.12], [0.064, 0.155], [0.07, 0.158], [0.07, 0.178], [0.05, 0.178]], 20, (v, a) => mul(hex('#E2A25A'), 0.82 + 0.22 * (Math.sin(a * 8 + v * 18) * Math.sin(a * 8 - v * 18) > -0.2 ? 1 : 0)), [0.8, 0, 0, 0.1]));
  m.add(sculpt((x, y, z) => { const a = Math.atan2(z, x), t = clamp((y - 0.17) / 0.17), R = lerp(0.075, 0.006, Math.pow(t, 0.85)); return smin((Math.hypot(x, z) - R - 0.009 * Math.sin(a * 1 - y * 95)) * 0.75, sphere([x, y, z], [0, 0.205, 0], 0.07), 0.02) + (y < 0.165 ? 0.165 - y : 0); }, [-0.1, 0.15, -0.1], [0.1, 0.36, 0.1], 0.012, (p, n, ao) => ({ c: sh(mix3(hex('#FFF7E8'), hex('#FF9DB4'), smooth(0.2, 0.31, p[1] + noise(p[0] * 20, 1, p[2] * 20) * 0.02) * 0.8), ao), m: [0.4, 0, 0, 0.4] }), 0.03));
  m.add(sculpt((x, y, z) => cone([x, y, z], [0.03, 0.25, 0.01], [0.075, 0.36, 0.03], 0.012, 0.012), [0.0, 0.22, -0.02], [0.1, 0.39, 0.06], 0.009, () => ({ c: hex('#6B3A22'), m: [0.6, 0, 0, 0] }))); return m;
}
function hotdog(): Mesh {
  const m = new Mesh(); m.add(sculpt((x, y, z) => { const b = (s: number) => ellipsoid([x, y, z], [s * 0.035, 0.045, 0], [0.043, 0.045, 0.15]); return smax(smin(b(1), b(-1), 0.02), -cone([x, y, z], [0, 0.095, -0.2], [0, 0.095, 0.2], 0.033, 0.033), 0.008); }, [-0.1, -0.01, -0.17], [0.1, 0.11, 0.17], 0.014, (p, n, ao) => ({ c: sh(mix3(hex('#F7D49A'), hex('#D98E45'), smooth(0.1, 0.9, Math.abs(n[0]) + n[1] * 0.3)), ao), m: [0.7, 0, 0, 0.2] }), 0.03));
  m.add(sculpt((x, y, z) => cone([x, y - z * z * 0.5, z], [0, 0.082, -0.155], [0, 0.082, 0.155], 0.027, 0.027), [-0.05, 0.03, -0.2], [0.05, 0.14, 0.2], 0.012, (p, n, ao) => ({ c: sh(hex('#C4502F'), ao), m: [0.3, 0, 0, 0.1] })));
  m.add(tube(Array.from({ length: 30 }, (_, k) => { const z = (k / 29 - 0.5) * 0.28; return [Math.sin(k * 1.25) * 0.014, 0.11 + z * z * 0.5, z] as V3; }), () => 0.006, 6, () => ({ c: hex('#FFC72E'), m: [0.35, 0, 0, 0.2] }), [0, 1, 0])); return m;
}
function donut(): Mesh {
  const r = rng(8), sp = Array.from({ length: 34 }, () => { const a = r() * TAU, q = 0.075 + (r() - 0.5) * 0.05; return [Math.cos(a) * q, Math.sin(a) * q, r() * 3, Math.floor(r() * 4)]; }), m = new Mesh();
  const tor = (x: number, y: number, z: number, R: number) => Math.hypot(Math.hypot(x, z) - 0.075, (y - 0.04) * 1.12) - R;
  m.add(sculpt((x, y, z) => tor(x, y, z, 0.042), [-0.13, -0.01, -0.13], [0.13, 0.09, 0.13], 0.014, (p, n, ao) => ({ c: sh(hex('#E0A052'), ao), m: [0.7, 0, 0, 0.1] }), 0.03));
  m.add(sculpt((x, y, z) => smax(tor(x, y, z, 0.0465), 0.046 + 0.008 * Math.sin(Math.atan2(z, x) * 7) - y, 0.006), [-0.13, 0.03, -0.13], [0.13, 0.095, 0.13], 0.011, (p, n, ao) => ({ c: sh(hex('#FF8FB0'), ao), m: [0.25, 0, 0, 0.3] }), 0.03));
  for (const [x, z, a, k] of sp) { const h = 0.04 + Math.sqrt(Math.max(0, 0.0465 ** 2 - (Math.hypot(x, z) - 0.075) ** 2)) / 1.12, dx = Math.cos(a) * 0.008, dz = Math.sin(a) * 0.008; m.add(tube([[x - dx, h, z - dz], [x + dx, h, z + dz]], () => 0.0032, 5, () => ({ c: [CREAM, TEAL, BUTTER, CORAL][k], m: [0.4, 0, 0, 0] }), [0, 1, 0])); } return m;
}
function melon(): Mesh {
  const m = sculpt((x, y, z) => { const q = Math.hypot(x, y - 0.17); return smax(smax(q - 0.165, Math.abs(z) - 0.028, 0.008), y - 0.17, 0.008); }, [-0.19, -0.01, -0.05], [0.19, 0.19, 0.05], 0.0115, (p, n, ao) => { const q = Math.hypot(p[0], p[1] - 0.17); return { c: sh(q > 0.155 ? hex('#2E7D43') : q > 0.138 ? hex('#EAF3C8') : hex('#F2473F'), ao), m: [0.35, 0, 0, 0.3] }; }, 0.03);
  for (const s of [1, -1]) for (let k = 0; k < 7; k++) { const a = Math.PI * (1.12 + 0.125 * k), q = k % 2 ? 0.1 : 0.068; m.add(sculpt((x, y, z) => ellipsoid([x, y, z], [Math.cos(a) * q, 0.17 + Math.sin(a) * q, s * 0.0275], [0.006, 0.0095, 0.004]), [Math.cos(a) * q - 0.012, 0.155 + Math.sin(a) * q, s * 0.0275 - 0.008], [Math.cos(a) * q + 0.012, 0.185 + Math.sin(a) * q, s * 0.0275 + 0.008], 0.006, () => ({ c: INK, m: [0.4, 0, 0, 0] }))); }
  return m;
}
function sunglasses(): Mesh {
  const m = new Mesh(); for (const s of [1, -1]) {
    m.add(tube(Array.from({ length: 25 }, (_, k) => { const a = (k / 24) * TAU, e = 0.75; const cx = Math.cos(a), sy = Math.sin(a); return [s * 0.062 + Math.sign(cx) * Math.pow(Math.abs(cx), e) * 0.05, 0.05 + Math.sign(sy) * Math.pow(Math.abs(sy), e) * 0.04, 0.0] as V3; }), () => 0.0095, 7, () => ({ c: CORAL, m: [0.25, 0, 0, 0] }), [0, 0, 1], false));
    m.add(sculpt((x, y, z) => ellipsoid([x, y, z], [s * 0.062, 0.05, 0], [0.05, 0.04, 0.007]), [s * 0.062 - 0.06, 0, -0.015], [s * 0.062 + 0.06, 0.1, 0.015], 0.01, (p) => ({ c: mix3(hex('#1B2B3F'), hex('#3E7C9A'), smooth(0.03, 0.09, p[1])), m: [0.06, 0, 0, 0] })));
    m.add(tube(curve([[s * 0.112, 0.062, -0.004], [s * 0.116, 0.062, -0.08], [s * 0.112, 0.045, -0.15]], 10), () => 0.0075, 6, () => ({ c: CORAL, m: [0.25, 0, 0, 0] }), [0, 1, 0])); }
  m.add(tube(curve([[-0.016, 0.062, 0], [0, 0.07, 0.004], [0.016, 0.062, 0]], 6), () => 0.008, 6, () => ({ c: CORAL, m: [0.25, 0, 0, 0] }), [0, 1, 0])); return m;
}
function phone(): Mesh {
  const m = sculpt((x, y, z) => smin(box([x, y, z], [0, 0.016, 0], [0.062, 0.014, 0.12], 0.012), box([x, y, z], [0.032, 0.0, -0.085], [0.02, 0.008, 0.02], 0.006), 0.004), [-0.08, -0.02, -0.14], [0.08, 0.05, 0.14], 0.0125, (p, n, ao) => ({ c: sh(TEAL, ao), m: [0.35, 0, 0, 0] }), 0.03);
  m.add(sheet(6, 10, (u, v) => { const x = (u - 0.5) * 0.106, z = (v - 0.5) * 0.222; return { p: [x, 0.0312, z], c: v < 0.12 ? hex('#26324C') : mix3(hex('#FF9D6E'), hex('#3B64B8'), smooth(0.1, 0.95, v)), m: [0.08, 0, 0, 0.2] }; })); for (let i = 0; i < 12; i++) { const x = ((i % 3) - 1) * 0.03, z = (Math.floor(i / 3) - 1.2) * 0.036; m.add(sheet(1, 1, (u, v) => ({ p: [x + (u - 0.5) * 0.02, 0.0322, z + (v - 0.5) * 0.02], c: [CREAM, BUTTER, CORAL, TEAL][(i * 7) % 4], m: [0.1, 0, 0, 0.3] }))); } return m;
}
function camera(): Mesh {
  const m = sculpt((x, y, z) => smin(box([x, y, z], [0, 0.065, 0], [0.105, 0.062, 0.036], 0.016), box([x, y, z], [0.0, 0.135, 0], [0.036, 0.02, 0.026], 0.012), 0.012), [-0.13, -0.01, -0.06], [0.13, 0.17, 0.06], 0.0135, (p, n, ao) => ({ c: sh(p[1] > 0.1 ? CREAM : hex('#7A4A34'), ao), m: [0.5, 0, 0, 0] }), 0.03);
  const L = new Mesh(); L.add(lathe([[0.05, 0], [0.052, 0.045], [0.046, 0.055], [0.04, 0.052], [0.034, 0.03], [0.001, 0.036]], 22, (v) => (v < 0.45 ? INK : v < 0.7 ? hex('#C9CED6') : hex('#27406B')), [0.12, 0, 0, 0])); m.place(L, [0.01, 0.065, 0.03], 0, 1, -Math.PI / 2 + Math.PI);
  m.add(sculpt((x, y, z) => sphere([x, y, z], [0.075, 0.137, 0], 0.016), [0.05, 0.11, -0.025], [0.1, 0.16, 0.025], 0.01, () => ({ c: CORAL, m: [0.3, 0, 0, 0] }))); return m.agree();
}
function wallet(): Mesh {
  const m = sculpt((x, y, z) => smin(box([x, y, z], [0, 0.017, 0], [0.095, 0.015, 0.065], 0.012), box([x, y, z], [0, 0.037, 0.003], [0.093, 0.012, 0.063], 0.01), 0.003), [-0.12, -0.01, -0.09], [0.12, 0.07, 0.09], 0.0135, (p, n, ao) => ({ c: sh(hex('#8A4B2F'), ao), m: [0.55, 0, 0, 0] }), 0.03);
  for (let k = 0; k < 3; k++) m.add(sheet(8, 2, (u, v) => ({ p: [(u - 0.5) * 0.165 + k * 0.004, 0.028 + k * 0.003 + 0.006 * Math.sin(u * 8 + k), -0.055 - v * (0.03 + k * 0.012)], c: mix3(hex('#7FB58A'), hex('#CFE6C2'), k / 3 + 0.15 * v), m: [0.85, 0, 0, 0.3] }))); return m;
}
function flipflop(): Mesh {
  const m = sculpt((x, y, z) => smax(Math.hypot(x - 0.012 * Math.sin(z * 12), z - clamp(z, -0.1, 0.09)) - (0.05 + 0.016 * smooth(-0.05, 0.1, z)), Math.abs(y - 0.016) - 0.015, 0.012), [-0.09, -0.01, -0.18], [0.09, 0.045, 0.18], 0.0145, (p, n) => ({ c: n[1] > 0.6 ? BUTTER : TEAL, m: [0.7, 0, 0, 0] }), 0.03);
  for (const q of [-1, 1]) m.add(tube(curve([[0, 0.03, 0.088], [q * 0.026, 0.075, 0.035], [q * 0.056, 0.024, -0.035]], 10), () => 0.0095, 6, () => ({ c: CORAL, m: [0.5, 0, 0, 0] }), [0, 1, 0])); return m;
}
function ball(): Mesh { const m = new Mesh(), cs = [CORAL, CREAM, TEAL, CREAM, BUTTER, CREAM]; for (let k = 0; k < 6; k++) m.add(sheet(4, 12, (s, t) => { const a = ((k + s) / 6) * TAU, b = 0.001 + t * (Math.PI - 0.002), d: V3 = [Math.sin(b) * Math.cos(a), Math.cos(b), Math.sin(b) * Math.sin(a)]; return { p: mul(d, 0.19), n: d, c: cs[k], m: [0.28, 0, 0, 0.3] }; }, true)); return m; }
function ring(): Mesh { return tube(Array.from({ length: 33 }, (_, k) => [Math.cos((k / 32) * TAU) * 0.24, 0, Math.sin((k / 32) * TAU) * 0.24] as V3), () => 0.07, 12, (t) => ({ c: Math.floor(t * 8 + 0.5) % 2 ? CORAL : CREAM, m: [0.4, 0, 0, 0] }), [0, 1, 0], false); }
function dropping(): Mesh { return sculpt((x, y, z) => smin(sphere([x, y, z], [0, 0, 0], 0.062), cone([x, y, z], [0, 0.02, 0], [0.01, 0.15, 0], 0.05, 0.006), 0.03), [-0.09, -0.09, -0.09], [0.09, 0.18, 0.09], 0.017, (p, n) => ({ c: mix3(hex('#FFFDF2'), hex('#C5CB9E'), smooth(0.4, -0.9, n[1])), m: [0.2, 0, 0, 0.3] })); }
function splat(): Mesh { const r = rng(5), arms = Array.from({ length: 11 }, (_, k) => [(k / 11) * TAU + r() * 0.3, 0.2 + r() * 0.2, 0.03 + r() * 0.028]);
  return sculpt((x, y, z) => { let d = ellipsoid([x, y, z], [0, 0, 0], [0.21, 0.035, 0.19]); for (const [a, l, q] of arms) { d = smin(d, ellipsoid([x, y, z], [Math.cos(a) * l, 0, Math.sin(a) * l], [q * 1.3, 0.024, q * 1.3]), 0.05); } return d; }, [-0.5, 0, -0.5], [0.5, 0.06, 0.5], 0.019, (p, n) => ({ c: mix3(hex('#FFFDF4'), hex('#B9C08F'), smooth(0.14, 0.05, Math.hypot(p[0] - 0.03, p[2] + 0.02)) * 0.55), m: [0.2, 0, 0, 0.2] }), 0.03); }

/** Woven from driftwood sticks, saddled over the ridge of the tower roof. */
function nest(): Mesh {
  const m = new Mesh(), r = rng(21);
  m.add(sculpt((x, y, z) => { const q = Math.hypot(x, z); return smax(smin(Math.hypot(q - 0.56, (y - 0.1) * 0.8) - 0.115, ellipsoid([x, y, z], [0, -0.02, 0], [0.56, 0.12, 0.56]), 0.1) + 0.012 * noise(x * 9, y * 30, z * 9), -y - 0.22, 0.02); }, [-0.85, -0.25, -0.85], [0.85, 0.36, 0.85], 0.05, (p, n, ao) => ({ c: sh(mix3(hex('#6B4E31'), hex('#94703F'), 0.5 + 0.5 * noise(p[0] * 9, p[1] * 25, p[2] * 9)), ao), m: [0.95, 0, 0, 0] })));
  for (let k = 0; k < 230; k++) { const a = r() * TAU, span = 0.5 + r() * 0.7, v = r() * TAU, R = 0.55 + Math.cos(v) * 0.145, y = 0.1 + Math.sin(v) * 0.17, tilt = (r() - 0.5) * 0.2, c = mix3(hex('#8A6338'), hex('#E8CD9C'), r()), q = 0.013 + r() * 0.012; m.add(tube([0, 1, 2, 3].map((i) => { const t = i / 3 - 0.5, e = R + (Math.abs(t) > 0.4 ? 0.07 * r() : 0); return [Math.cos(a + t * span) * e, y + t * tilt + 0.02 * r(), Math.sin(a + t * span) * e] as V3; }), (t) => q * (1 - 0.5 * t), 4, () => ({ c, m: [0.9, 0, 0, 0] }), [0, 1, 0])); }
  for (let k = 0; k < 10; k++) { const a = r() * TAU, q = r() * 0.3; m.add(tube([[Math.cos(a) * q, 0.09, Math.sin(a) * q], [Math.cos(a + 0.5) * (q + 0.16), 0.13, Math.sin(a + 0.5) * (q + 0.16)]], (t) => 0.02 * (1 - t * 0.7), 5, () => ({ c: CREAM, m: [0.8, 0, 0, 0.3] }), [0, 1, 0])); }
  return m;
}
/** All fluff, eyes and appetite. */
function chick(): Mesh {
  const fluff = (x: number, y: number, z: number) => 0.0035 * noise(x * 42, y * 42, z * 42), m = new Mesh();
  m.add(sculpt((x, y, z) => { let d = smin(ellipsoid([x, y, z], [0, 0.13, -0.02], [0.115, 0.125, 0.135]), sphere([x, y, z], [0, 0.29, 0.045], 0.088), 0.05); for (const s of [1, -1]) d = smin(d, ellipsoid([x, y, z], [s * 0.11, 0.16, -0.03], [0.03, 0.045, 0.075]), 0.03); return d + fluff(x, y, z); }, [-0.18, -0.01, -0.2], [0.18, 0.4, 0.17], 0.011, (p, n, ao) => { const spot = smooth(0.16, 0.3, noise(p[0] * 17, p[1] * 17, p[2] * 17)) * smooth(0.1, 0.0, p[2]); return { c: sh(mix3(mix3(hex('#E9DFC9'), hex('#CDBFA5'), smooth(0.5, -0.6, n[1])), hex('#6E6352'), spot), ao), m: [0.95, 0, 0, 0.6] }; }));
  for (const s of [1, -1]) { m.add(sculpt((x, y, z) => sphere([x, y, z], [s * 0.052, 0.31, 0.107], 0.026), [s * 0.052 - 0.035, 0.275, 0.07], [s * 0.052 + 0.035, 0.345, 0.14], 0.011, () => ({ c: hex('#14161C'), m: [0.08, 0, 0, 0] }))); m.add(sculpt((x, y, z) => sphere([x, y, z], [s * 0.052 + 0.008, 0.32, 0.129], 0.0085), [s * 0.052 - 0.006, 0.306, 0.115], [s * 0.052 + 0.022, 0.334, 0.143], 0.006, () => ({ c: hex('#FFFFFF'), m: [0.2, 0, 0, 0] }))); }
  // beak wide open, permanently
  for (const [dy, ty] of [[0.012, 0.075], [-0.012, -0.05]]) m.add(sculpt((x, y, z) => smax(cone([x, y, z], [0, 0.282 + dy, 0.115], [0, 0.282 + ty, 0.215], 0.034, 0.008), (dy > 0 ? 1 : -1) * (0.282 + dy * 0.2 + (z - 0.115) * (dy > 0 ? 0.45 : -0.3) - y), 0.006), [-0.05, 0.2, 0.07], [0.05, 0.39, 0.24], 0.011, (p, n) => ({ c: (dy > 0 ? n[1] < -0.3 : n[1] > 0.3) ? hex('#E8604F') : mix3(hex('#4B4540'), hex('#F0A79A'), smooth(0.17, 0.2, p[2])), m: [0.45, 0, 0, 0.2] })));
  return m;
}
/** The prize: a picnic cooler nobody could lift alone, packed until the lid gave up. */
function bigcooler(): Mesh {
  const m = new Mesh(), W = 0.72, D = 0.44, H = 0.3;
  m.add(sculpt((x, y, z) => { const k = 1 - 0.07 * (0.62 - y); return smin(box([x / k, y, z / k], [0, 0.34, 0], [W, H, D], 0.09), box([x, y, z], [0, 0.06, 0], [W * 0.92, 0.05, D * 0.92], 0.04), 0.03); }, [-0.85, -0.03, -0.6], [0.85, 0.72, 0.6], 0.045, (p, n, ao) => ({ c: sh(mix3(hex('#C9452F'), CORAL, smooth(0.04, 0.2, p[1])), ao), m: [0.32, 0, 0, 0.1] })));
  m.add(sculpt((x, y, z) => { const k = 1 - 0.07 * (0.62 - y); return smax(box([x / k, y, z / k], [0, 0.34, 0], [W + 0.014, H, D + 0.014], 0.09), Math.abs(y - 0.33) - 0.075, 0.012); }, [-0.85, 0.22, -0.6], [0.85, 0.44, 0.6], 0.04, (p, n, ao) => ({ c: sh(CREAM, lerp(ao, 1, 0.6)), m: [0.32, 0, 0, 0.1] })));
  // lid, pushed up at the front by the food
  const lid = new Mesh(); lid.add(sculpt((x, y, z) => smax(box([x, y, z], [0, 0.07, 0], [W + 0.05, 0.075, D + 0.05], 0.06), -box([x, y, z], [0, 0.17, 0], [W - 0.12, 0.04, D - 0.12], 0.05), 0.02), [-0.9, -0.05, -0.6], [0.9, 0.2, 0.6], 0.042, (p, n, ao) => ({ c: sh(CREAM, ao), m: [0.35, 0, 0, 0.1] })));
  const c = Math.cos(-0.26), s = Math.sin(-0.26); lid.v = lid.v.map((v) => { const y = v.p[1], z = v.p[2] + D; return { ...v, p: [v.p[0], 0.65 + y * c - z * s, -D + y * s + z * c] as V3, n: [v.n[0], v.n[1] * c - v.n[2] * s, v.n[1] * s + v.n[2] * c] as V3 }; }); m.add(lid);
  // what is inside
  m.add(sculpt((x, y, z) => ellipsoid([x, y, z], [0, 0.63, 0.02], [0.6, 0.1, 0.38]) + 0.04 * noise(x * 11, y * 9, z * 11), [-0.68, 0.5, -0.45], [0.68, 0.8, 0.45], 0.05, (p, n, ao) => ({ c: sh(mix3(hex('#4F9A4A'), hex('#A9D36A'), 0.5 + 0.5 * noise(p[0] * 13, p[1] * 13, p[2] * 13)), ao), m: [0.7, 0, 0, 0.5] })));
  m.add(sculpt((x, y, z) => cone([x, y, z], [-0.42, 0.7, 0.18], [-0.12, 0.86, 0.68], 0.075, 0.06), [-0.55, 0.58, 0.05], [0, 0.98, 0.8], 0.032, (p, n, ao) => ({ c: sh(mix3(hex('#D99A4E'), hex('#F5D79B'), smooth(0.35, 0.8, Math.sin((p[2] + p[0]) * 44))), ao), m: [0.8, 0, 0, 0.1] })));
  let from: V3 = [0.1, 0.72, 0.4]; for (let k = 0; k < 5; k++) { const to: V3 = [0.1 + k * 0.055 + 0.05, [0.75, 0.66, 0.52, 0.38, 0.26][k], [0.54, 0.6, 0.6, 0.585, 0.6][k]], f = from, t = to; m.add(sculpt((x, y, z) => cone([x, y, z], [lerp(f[0], t[0], 0.12), lerp(f[1], t[1], 0.12), lerp(f[2], t[2], 0.12)], [lerp(f[0], t[0], 0.88), lerp(f[1], t[1], 0.88), lerp(f[2], t[2], 0.88)], 0.042, 0.042), [Math.min(f[0], t[0]) - 0.06, Math.min(f[1], t[1]) - 0.06, Math.min(f[2], t[2]) - 0.06], [Math.max(f[0], t[0]) + 0.06, Math.max(f[1], t[1]) + 0.06, Math.max(f[2], t[2]) + 0.06], 0.021, (_p, _n, ao) => ({ c: sh(hex('#7E2F1E'), ao), m: [0.3, 0, 0, 0.1] }))); from = to; }
  const w = melon(); m.place(w, [0.43, 0.62, 0.42], 0.35, 1.25);
  // rope handles and a brass latch
  for (const q of [1, -1]) m.add(tube(curve([[q * 0.74, 0.47, -0.2], [q * 0.86, 0.38, -0.12], [q * 0.88, 0.35, 0], [q * 0.86, 0.38, 0.12], [q * 0.74, 0.47, 0.2]], 14), () => 0.026, 7, (t) => ({ c: mix3(hex('#C9A265'), hex('#EBD3A0'), 0.5 + 0.5 * Math.sin(t * 70)), m: [0.9, 0, 0, 0] }), [0, 1, 0]));
  m.add(sculpt((x, y, z) => box([x, y, z], [-0.02, 0.52, 0.44], [0.07, 0.085, 0.02], 0.015), [-0.12, 0.4, 0.38], [0.08, 0.64, 0.5], 0.026, () => ({ c: TEAL, m: [0.3, 0, 0, 0] })));
  return m;
}

/** a straw sun hat with a coral band */
function hat(): Mesh {
  return lathe([[0.001, 0.093], [0.07, 0.08], [0.086, 0.05], [0.092, 0.004], [0.13, -0.001], [0.17, -0.011], [0.198, -0.024], [0.2, -0.018], [0.17, -0.004], [0.13, 0.006], [0.096, 0.014], [0.094, 0.026], [0.09, 0.055], [0.075, 0.086], [0.045, 0.099], [0.001, 0.1]], 30, (v, q) => { const k = 15 - v * 15; return k > 3.5 && k < 5.4 ? CORAL : mul(mix3(hex('#E9C57C'), hex('#F8E3AE'), 0.5 + 0.5 * Math.sin(q * 30 + k * 2.2)), k > 9 ? 0.72 : 1); }, [0.9, 0, 0, 0.15]);
}
/** a little teal transistor radio */
function radio(): Mesh {
  const m = sculpt((x, y, z) => box([x, y, z], [0, 0.075, 0], [0.12, 0.07, 0.036], 0.022), [-0.14, -0.01, -0.055], [0.14, 0.165, 0.055], 0.0135, (p, n, ao) => ({ c: sh(TEAL, ao), m: [0.35, 0, 0, 0] }), 0.03), S = new Mesh();
  S.add(lathe([[0.052, 0], [0.052, 0.01], [0.044, 0.013], [0.036, 0.007], [0.001, 0.007]], 22, (v) => (v < 0.6 ? CREAM : INK), [0.5, 0, 0, 0])); m.place(S, [-0.05, 0.075, 0.036], 0, 1, Math.PI / 2);
  m.add(sculpt((x, y, z) => box([x, y, z], [0.058, 0.105, 0.037], [0.04, 0.016, 0.005], 0.004), [0.01, 0.08, 0.026], [0.105, 0.13, 0.048], 0.007, () => ({ c: BUTTER, m: [0.3, 0, 0, 0.2] })));
  for (const x of [0.036, 0.08]) m.add(sculpt((a, b, c) => sphere([a, b, c], [x, 0.05, 0.036], 0.014), [x - 0.02, 0.03, 0.015], [x + 0.02, 0.07, 0.056], 0.008, () => ({ c: CORAL, m: [0.3, 0, 0, 0] })));
  m.add(tube(curve([[-0.09, 0.14, 0], [-0.085, 0.185, 0], [0, 0.2, 0], [0.085, 0.185, 0], [0.09, 0.14, 0]], 14), () => 0.008, 6, () => ({ c: CREAM, m: [0.4, 0, 0, 0] }), [0, 0, 1])); m.add(tube([[0.1, 0.14, -0.02], [0.17, 0.31, -0.03]], () => 0.004, 5, () => ({ c: hex('#C9CED6'), m: [0.2, 0, 0, 0] }), [0, 0, 1])); return m;
}

/** Driftwood posts and slats: the lifeguards' lock-up, open at the front. The door is its own piece, hinged at its left edge. */
const WOOD = (s: number) => (t: number) => ({ c: mix3(hex('#8A6A48'), hex('#C9A77A'), 0.5 + 0.35 * noise(t * 9, s * 3.1, 2) + 0.15 * Math.sin(t * 60 + s)), m: [0.9, 0, 0, 0] as M4 });
const pole = (m: Mesh, p: V3, q: V3, r: number, s: number) => m.add(tube([p, [(p[0] + q[0]) / 2 + 0.006 * Math.sin(s), (p[1] + q[1]) / 2, (p[2] + q[2]) / 2 + 0.006 * Math.cos(s)], q], () => r, 7, WOOD(s), Math.abs(q[1] - p[1]) > 0.5 ? [0, 0, 1] : [0, 1, 0]));
function cage(): Mesh {
  const m = new Mesh(), W = 0.5, H = 1.05; let s = 0;
  for (const x of [-W, W]) for (const z of [-W, W]) pole(m, [x, -0.15, z], [x, H + 0.06, z], 0.042, s++);
  for (const y of [0.05, H]) { for (const z of [-W, W]) if (y > 1 || z < 0) pole(m, [-W - 0.05, y, z], [W + 0.05, y, z], 0.032, s++); for (const x of [-W, W]) pole(m, [x, y, -W - 0.05], [x, y, W + 0.05], 0.032, s++); }
  for (let k = 1; k < 6; k++) { const u = -W + (k / 6) * 2 * W; pole(m, [u, 0, -W], [u, H, -W], 0.019, s++); for (const x of [-W, W]) pole(m, [x, 0, u], [x, H, u], 0.019, s++); pole(m, [u, H + 0.012, -W], [u, H + 0.012, W], 0.019, s++); }
  m.add(sculpt((x, y, z) => box([x, y, z], [0, H + 0.13, W + 0.05], [0.27, 0.085, 0.012], 0.012), [-0.31, H + 0.02, W + 0.01], [0.31, H + 0.24, W + 0.09], 0.02, (p, _n, ao) => ({ c: sh(Math.abs(p[1] - H - 0.13) > 0.06 || Math.abs(p[0]) > 0.24 ? CREAM : CORAL, ao), m: [0.7, 0, 0, 0] })));
  for (const [a, b] of [[-0.12, 0.05], [0, -0.05], [0.12, 0.05]]) m.add(sculpt((x, y, z) => ellipsoid([x, y, z], [a, H + 0.13 + b * 0.3, W + 0.065], [0.035, 0.03, 0.008]), [a - 0.05, H + 0.07, W + 0.04], [a + 0.05, H + 0.19, W + 0.085], 0.012, () => ({ c: CREAM, m: [0.7, 0, 0, 0] })));
  return m;
}
function cagedoor(): Mesh {
  const m = new Mesh(), W = 0.96, H = 0.98; let s = 40; for (const y of [0.08, H]) pole(m, [0.02, y, 0], [W, y, 0], 0.028, s++); for (let k = 0; k < 7; k++) { const x = 0.05 + (k / 6) * (W - 0.09); pole(m, [x, 0.06, 0], [x, H + 0.02, 0], k % 6 ? 0.019 : 0.03, s++); }
  m.add(sculpt((x, y, z) => box([x, y, z], [W - 0.06, 0.52, 0.045], [0.05, 0.06, 0.018], 0.014), [W - 0.14, 0.43, 0.01], [W + 0.02, 0.61, 0.09], 0.014, () => ({ c: BUTTER, m: [0.25, 0, 0, 0] }))); return m;
}

/** Rosa's straw sun hat, full size: the very same one sits on her head, in your beak and on yours */
function sunhat(): Mesh {
  const prof: [number, number][] = [[0.001, 0.142], [0.05, 0.14], [0.095, 0.122], [0.124, 0.075], [0.132, 0.03], [0.136, 0.018], [0.137, -0.002], [0.152, -0.012], [0.19, -0.02], [0.235, -0.028], [0.275, -0.04], [0.283, -0.046], [0.276, -0.05]], K = 1.32;
  return sheet(44, 12, (u, v) => { const a = u * TAU, q = prof[Math.round(v * 12)], wv = smooth(0.14, 0.28, q[0]) * 0.016 * Math.sin(a * 3 + 1); return { p: [Math.cos(a) * q[0] * K, (q[1] + wv + Math.sin(a) * 0.05 * q[0] / 0.2) * K, Math.sin(a) * q[0] * 1.06 * K], c: v > 0.3 && v < 0.55 ? CORAL : mul(hex('#E9C987'), 0.9 + 0.12 * Math.sin(q[0] * 260)), uv: [u * 3, v], m: [0.9, 0.75, 0, 0.35] as M4 }; }).flip();
}
/** chunky wooden beads and one big scallop shell; the origin is the breastbone */
function necklace(): Mesh {
  const m = new Mesh(), loop = curve([[0.058, 0.262, -0.052], [0.098, 0.216, 0.02], [0.082, 0.135, 0.125], [0.0, 0.055, 0.168], [-0.082, 0.135, 0.125], [-0.098, 0.216, 0.02], [-0.058, 0.262, -0.052], [0, 0.272, -0.07], [0.058, 0.262, -0.052]], 66), at: V3[] = []; let run = 0, last = loop[0];
  m.add(tube(loop, () => 0.004, 5, () => ({ c: mul(CREAM, 0.7), m: [0.8, 0, 0, 0] as M4 }), [0, 1, 0.3], false));
  for (const p of loop) { run += Math.hypot(p[0] - last[0], p[1] - last[1], p[2] - last[2]); last = p; if (run > 0.036) { run = 0; at.push(p); } }
  at.forEach((p, i) => { const r = 0.0165 + (p[2] > 0.08 ? 0.004 : 0), c = [TEAL, CREAM, CORAL, CREAM][i % 4]; if (Math.hypot(p[0], p[1] - 0.055) < 0.03) return; m.add(sheet(9, 6, (u, v) => { const a = u * TAU, b = v * Math.PI; return { p: [p[0] + Math.sin(b) * Math.cos(a) * r, p[1] + Math.cos(b) * r, p[2] + Math.sin(b) * Math.sin(a) * r], c: mul(c, 0.8 + 0.2 * Math.cos(b)), m: [0.3, 0, 0, 0] as M4 }; }).flip()); });
  // the shell: ribs fanning out from the hinge, a little domed
  for (const side of [1, -1]) m.add(sheet(34, 9, (u, v) => { const a = (u - 0.5) * 2.5, rib = Math.abs(Math.sin(u * Math.PI * 7)), r = v * (0.074 + 0.007 * rib), dome = side > 0 ? 0.024 * Math.sin(Math.min(1, v * 1.05) * Math.PI * 0.86) + 0.004 * rib * v : 0; return { p: [Math.sin(a) * r, 0.05 - Math.cos(a) * r, 0.178 + dome], c: mix3(mix3(hex('#FF8F78'), hex('#FFE3CC'), rib), hex('#FFF3E4'), v * 0.35), m: [0.35, 0, 0, 0.1] as M4 }; }));
  return m;
}
/** a stuffed canvas beach bag: rope handles, a rolled towel and a sun lotion bottle sticking out */
function beachbag(): Mesh {
  const m = new Mesh(), W = 0.2, D0 = 0.115, H = 0.29, bul = (v: number) => 1 + 0.12 * Math.sin(v * Math.PI) + 0.06 * v;
  const wall = (k: number) => (u: number, v: number) => { const a = u * TAU, c = Math.cos(a), s = Math.sin(a), e = 0.62, q = bul(v) * k, dent = 0.007 * Math.sin(a * 5 + v * 7) * v; return { p: [Math.sign(c) * Math.pow(Math.abs(c), e) * (W * q + dent), 0.012 + v * H + 0.012 * v * Math.cos(a * 2), Math.sign(s) * Math.pow(Math.abs(s), e) * (D0 * q + dent)] as V3, c: v < 0.17 ? CORAL : Math.floor(u * 22 + 0.25) % 2 ? mul(TEAL, 0.95) : CREAM, uv: [u * 3, v] as [number, number], m: [0.92, 0.2, 0, 0.4] as M4 }; };
  m.add(sheet(88, 14, wall(1)).flip()); m.add(sheet(44, 6, (u, v) => { const q = wall(0.95)(u, 0.45 + v * 0.55); return { ...q, c: mul(q.c, 0.45) }; }));
  m.add(sheet(44, 3, (u, v) => { const q = wall(1)(u, 0), k = 1 - v; return { ...q, p: [q.p[0] * k, 0.012 - 0.008 * v, q.p[2] * k] as V3, c: mul(CORAL, 0.7) }; }));
  for (const z of [1, -1]) m.add(tube(curve([[-0.1, 0.225, z * 0.137], [-0.1, 0.33, z * 0.125], [-0.075, 0.44, z * 0.07], [0, 0.475, z * 0.05], [0.075, 0.44, z * 0.07], [0.1, 0.33, z * 0.125], [0.1, 0.225, z * 0.137]], 26), () => 0.0115, 7, (t) => ({ c: mul(hex('#D9B277'), 0.85 + 0.2 * Math.sin(t * 90)), m: [0.9, 0, 0, 0.2] as M4 }), [0, 0, 1]));
  m.add(tube([[-0.13, 0.27, 0.02], [0.02, 0.325, 0.02], [0.13, 0.33, 0.02]], () => 0.06, 18, (t) => ({ c: Math.floor(t * 9) % 3 ? BUTTER : CREAM, m: [0.95, 0.3, 0, 0.3] as M4 }), [0, 1, 0]));
  m.add(lathe([[0.001, 0.4], [0.017, 0.4], [0.02, 0.375], [0.021, 0.355], [0.032, 0.345], [0.034, 0.3], [0.034, 0.22]], 16, (v) => (v < 0.45 ? CORAL : hex('#FFFDF4')), [0.3, 0, 0, 0]));
  return m;
}
const raw: Record<string, () => Mesh> = { sunhat, necklace, beachbag, chips, icecream, hotdog, donut, melon, sunglasses, phone, camera, wallet, hat, radio, flipflop, ball, ring, dropping, splat, nest, chick, bigcooler, cage, cagedoor };
const BUDGET: Record<string, number> = { icecream: 800, hotdog: 1000, donut: 1500, melon: 900, sunglasses: 900, phone: 600, camera: 800, wallet: 500, hat: 700, radio: 900, flipflop: 500, dropping: 260, splat: 420, chick: 1500, nest: 4400, bigcooler: 3600 };
export const ITEMS: Record<string, () => Mesh> = Object.fromEntries(Object.entries(raw).map(([n, f]) => [n, () => (BUDGET[n] ? simplify(f(), BUDGET[n]) : f())]));
