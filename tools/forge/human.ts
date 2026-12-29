// People: a sculpted body, a finer head, hands and feet, and clothes that are real garments over the skin.
import { Mesh, type V3, type Sdf, type Vert, clamp, lerp, smooth, smin, smax, ellipsoid, cone, sphere, box, sculpt, sheet, tube, curve, simplify, bury, hex, mix3, mul, add, sub, mad, norm, cross, dot, len, fbm, noise } from './core.ts';
import { HJOINTS, HI, ARM_DROP, bigHead, type Cast } from '../../src/people/rig.ts';

interface Look {
  skin: string; blush: string; hair: string; belly: number; chest: number; hips: number; limb: number; bust: number; jaw: number; nose: number; iris: string;
  top: 'tank' | 'suit' | 'crop' | null; topA: string; bottom: 'shorts' | 'none'; botA: string; hem: number;
  hairStyle: 'cap' | 'bun' | 'bald' | 'pony' | 'surfer'; beard?: 'moustache' | 'full'; sunburn?: boolean; zinc?: boolean; hat?: boolean; whistle?: boolean;
}
const LOOKS: Record<Cast, Look> = {
  guard: { skin: '#D99468', blush: '#C8694A', hair: '#5A3A22', belly: 0.25, chest: 1.24, hips: 0.98, limb: 1.14, bust: 0, jaw: 1.18, nose: 1.15, iris: '#4F7A8C', top: 'tank', topA: '#FFD166', bottom: 'shorts', botA: '#E8432F', hem: 0.62, hairStyle: 'cap', beard: 'moustache', zinc: true, whistle: true },
  nico: { skin: '#7A4A30', blush: '#74382A', hair: '#1E1614', belly: 0.05, chest: 0.98, hips: 1.06, limb: 1.0, bust: 0.8, jaw: 0.94, nose: 0.9, iris: '#4A2E1C', top: 'tank', topA: '#FFD166', bottom: 'shorts', botA: '#E8432F', hem: 0.7, hairStyle: 'pony', zinc: true, whistle: true },
  rosa: { skin: '#8A5636', blush: '#7E3E2C', hair: '#241A18', belly: 0.35, chest: 1.0, hips: 1.2, limb: 1.06, bust: 1, jaw: 0.95, nose: 0.95, iris: '#4A2E1C', top: 'suit', topA: '#1FA59A', bottom: 'none', botA: '#1FA59A', hem: 0.8, hairStyle: 'bun', hat: true },
  bruno: { skin: '#F0B492', blush: '#E0705A', hair: '#A8A29A', belly: 1, chest: 1.12, hips: 1.1, limb: 1.05, bust: 0, jaw: 1.1, nose: 1.3, iris: '#5B7F57', top: null, topA: '#fff', bottom: 'shorts', botA: '#2C4A6E', hem: 0.6, hairStyle: 'bald', beard: 'full', sunburn: true },
  maya: { skin: '#EDBE98', blush: '#DD8468', hair: '#B5502A', belly: 0.05, chest: 0.9, hips: 1.04, limb: 0.92, bust: 0.7, jaw: 0.88, nose: 0.8, iris: '#4C8A5A', top: 'crop', topA: '#FF6B57', bottom: 'shorts', botA: '#2C4A6E', hem: 0.7, hairStyle: 'pony' },
  otto: { skin: '#E9A984', blush: '#D86A52', hair: '#7A4524', belly: 0.8, chest: 1.18, hips: 1.05, limb: 1.12, bust: 0, jaw: 1.15, nose: 1.25, iris: '#4F7A8C', top: null, topA: '#fff', bottom: 'shorts', botA: '#1FA59A', hem: 0.62, hairStyle: 'bald', beard: 'moustache' },
  lena: { skin: '#F2C3A0', blush: '#E08A6E', hair: '#E3B04B', belly: 0.2, chest: 0.96, hips: 1.1, limb: 0.98, bust: 0.85, jaw: 0.92, nose: 0.85, iris: '#3F7F9A', top: 'suit', topA: '#D9483B', bottom: 'none', botA: '#D9483B', hem: 0.8, hairStyle: 'bun' },
  finn: { skin: '#5F3B28', blush: '#5A2A20', hair: '#D9A24A', belly: 0, chest: 1.06, hips: 0.92, limb: 1.0, bust: 0, jaw: 1.02, nose: 1.0, iris: '#3A2416', top: null, topA: '#fff', bottom: 'shorts', botA: '#FF6B57', hem: 0.54, hairStyle: 'surfer' },
};
type M4 = [number, number, number, number];
const SKIN: M4 = [0.62, 1, 0, 0.3], HAIR: M4 = [0.6, 1, 0, 0.2];
const at = (n: string) => HJOINTS[HI[n]].at, ab = (p: V3): V3 => [Math.abs(p[0]), p[1], p[2]];
const D: V3 = [Math.cos(ARM_DROP), -Math.sin(ARM_DROP), 0], UP: V3 = [Math.sin(ARM_DROP), Math.cos(ARM_DROP), 0];

export function buildHuman(who: Cast): Mesh {
  const L = LOOKS[who], g = new Mesh(), covers: Sdf[] = [], budget = who === 'guard' ? 1.15 : 1, skin = hex(L.skin), blush = hex(L.blush), hair = hex(L.hair);
  const rigid = (n: string) => ({ j: [HI[n]], w: [1] });

  const lite = (n: number, m: Mesh, c = 0.02) => simplify(m, Math.round(n * budget), c);
  // ---- body masses ----
  const torso = (p: V3) => {
    const q = ab(p);
    let d = ellipsoid(p, [0, 1.225, -0.006], [0.17 * L.chest, 0.165, 0.112 * (0.6 + 0.4 * L.chest)]);
    d = smin(d, ellipsoid(p, [0, 1.04, 0], [0.142 + 0.03 * L.belly + 0.015 * (L.hips - 1), 0.17, 0.102]), 0.09);
    d = smin(d, ellipsoid(p, [0, 0.885, -0.005], [0.158 * L.hips, 0.105, 0.115 * (0.5 + 0.5 * L.hips)]), 0.07);
    if (L.belly > 0.1) d = smin(d, ellipsoid(p, [0, 1.0, 0.055 + 0.03 * L.belly], [0.1 + 0.075 * L.belly, 0.1 + 0.05 * L.belly, 0.05 + 0.095 * L.belly]), 0.08);
    if (L.bust) d = smin(d, ellipsoid(q, [0.068, 1.215, 0.085], [0.062, 0.062, 0.055 * (0.6 + 0.5 * L.bust)]), 0.04);
    else d = smin(d, ellipsoid(q, [0.075 * L.chest, 1.255, 0.075], [0.075, 0.052, 0.042]), 0.035);
    d = smin(d, ellipsoid(q, [0.075, 0.855, -0.075], [0.085 * L.hips, 0.085, 0.065]), 0.045); // seat
    d = smin(d, cone(q, [0.02, 1.4, -0.03], [0.15 * L.chest, 1.352, -0.015], 0.045, 0.045), 0.05);
    return smin(d, cone(p, [0, 1.34, -0.02], [0, 1.52, 0.0], 0.056 * (0.7 + 0.3 * L.jaw), 0.052), 0.045);
  };
  const A = at('armL'), E = at('foreL'), W = at('handL'), H = at('legL'), K = at('shinL'), F = at('footL'), k = L.limb;
  const arm = (p: V3) => { const q = ab(p);
    let d = smin(sphere(q, A, 0.062 * k), cone(q, A, E, 0.054 * k, 0.041 * k), 0.03);
    d = smin(d, ellipsoid(q, mad(add(A, mul(D, 0.12)), [0, 0, 1], 0.012), [0.075, 0.075, 0.05 * k]), 0.05);
    return smin(d, smin(cone(q, E, mad(E, D, 0.09), 0.04 * k, 0.045 * k), cone(q, mad(E, D, 0.08), W, 0.044 * k, 0.029 * k), 0.02), 0.02); };
  const leg = (p: V3) => { const q = ab(p);
    let d = cone(q, H, K, 0.086 * k * (0.5 + 0.5 * L.hips), 0.053 * k);
    d = smin(d, sphere(q, mad(K, [0, 0, 1], 0.012), 0.05 * k), 0.03);
    d = smin(d, cone(q, K, F, 0.05 * k, 0.034 * k), 0.02);
    return smin(d, ellipsoid(q, [K[0], K[1] - 0.11, K[2] - 0.028], [0.046 * k, 0.095, 0.045 * k]), 0.035); };
  const body: Sdf = (x, y, z) => { const p: V3 = [x, y, z]; return smin(smin(torso(p), arm(p), 0.05), leg(p), 0.035); };

  const wt = (p: V3) => {
    const S = p[0] >= 0 ? 'L' : 'R', q = ab(p), out: [number, number][] = [], w = (n: string, d: number, s: number) => out.push([HI[n], Math.exp(-Math.max(d, 0) / s)]);
    const line = (a: V3, b: V3) => cone(q, a, b, 0, 0);
    w('hips', ellipsoid(p, [0, 0.88, 0], [0.17, 0.07, 0.13]), 0.03); w('spine', ellipsoid(p, [0, 1.04, 0.02], [0.17, 0.06, 0.16]), 0.03); w('chest', ellipsoid(p, [0, 1.25, 0], [0.16, 0.1, 0.13]), 0.03);
    w('neck', line([0, 1.41, -0.01], [0, 1.46, 0]) - 0.05, 0.022); w('head', Math.max(0, 1.5 - p[1]) * 1.4, 0.022);
    if (q[0] > 0.13 && p[1] > 0.76) { w('arm' + S, Math.max(line(mad(A, D, 0.05), mad(E, D, -0.05)) - 0.05, (0.2 - q[0]) * 0.8), 0.024); w('fore' + S, line(mad(E, D, 0.05), mad(W, D, -0.03)) - 0.045, 0.02); w('hand' + S, dot(sub(W, q), D), 0.012); }
    w('leg' + S, line([H[0], 0.7, 0], [K[0], K[1] + 0.06, 0]) - 0.075, 0.03); w('shin' + S, line([K[0], K[1] - 0.06, 0], [F[0], F[1] + 0.05, F[2]]) - 0.05, 0.022); w('foot' + S, Math.max(0, p[1] - 0.05), 0.016);
    const s = out.sort((a, b) => b[1] - a[1]).slice(0, 4), t = s.reduce((a, b) => a + b[1], 0); return { j: s.map((x) => x[0]), w: s.map((x) => x[1] / t) };
  };
  const flesh = (p: V3, n: V3, ao: number) => {
    let c = mix3(skin, blush, 0.12 + 0.1 * fbm(p[0] * 9, p[1] * 9, p[2] * 9));
    const kn = Math.min(len(sub(ab(p), mad(K, [0, 0, 1], 0.05))), len(sub(ab(p), E))); c = mix3(c, blush, 0.35 * smooth(0.075, 0.03, kn));
    if (L.sunburn) { const burn = smooth(1.12, 1.2, p[1]) * smooth(0.0, 0.5, n[1] + 0.45) + smooth(0.6, 0.95, n[2]) * smooth(0.88, 1.0, p[1]) * 0.6; c = mix3(c, hex('#E8634C'), clamp(burn) * 0.55); }
    if (p[1] > 1.2 && p[1] < 1.27 && !L.top && !L.bust) c = mix3(c, mul(blush, 0.75), smooth(0.017, 0.011, Math.hypot(Math.abs(p[0]) - 0.082 * L.chest, p[1] - 1.235)) * (p[2] > 0 ? 1 : 0));
    if (p[2] > 0.05) c = mix3(c, mul(blush, 0.5), smooth(0.014, 0.004, Math.hypot(p[0], p[1] - 0.975)) * (L.top === 'suit' ? 0 : 1));
    const sh = 1 - ao; return mul(c, 1 - 0.0) .map((v, i) => v * lerp(1, [0.62, 0.42, 0.4][i], sh)) as V3;
  };
  const bodyMesh = (sculpt(body, [-0.66, 0.06, -0.2], [0.66, 1.47, 0.3], 0.0165, (p, n, ao) => ({ c: flesh(p, n, ao), m: SKIN, ...wt(p) }), 0.12));

  // ---- hands and feet ----
  for (const s of [1, -1]) {
    const S = s > 0 ? 'L' : 'R', m = (p: V3): V3 => [p[0] * s, p[1], p[2]];
    const hp = (a: number, u: number, z: number): V3 => add(mad(W, D, a), add(mul(UP, u), [0, 0, z]));
    const hand: Sdf = (x, y, z) => { const G = 1.2, r0 = m([x, y, z]), p = add(W, mul(sub(r0, W), 1 / G)); const l = sub(p, W), a = dot(l, D), u = dot(l, UP);
      let d = cone(p, mad(W, D, -0.045), hp(0.01, 0, 0), 0.031 * k, 0.03 * k);
      d = smin(d, box([a, u, z], [0.052, 0, 0], [0.044, 0.017, 0.042], 0.016), 0.022);
      for (let f = 0; f < 4; f++) { const zz = 0.032 - f * 0.0215, ln = [0.062, 0.07, 0.066, 0.05][f]; d = smin(d, smin(cone(p, hp(0.088, 0, zz), hp(0.088 + ln * 0.55, -0.006, zz * 1.06), 0.0125, 0.0118), cone(p, hp(0.088 + ln * 0.55, -0.006, zz * 1.06), hp(0.088 + ln, -0.022, zz * 1.06), 0.0118, 0.0098), 0.004), 0.007); }
      return smin(d, smin(cone(p, hp(0.022, -0.004, 0.034), hp(0.05, -0.012, 0.066), 0.0155, 0.0138), cone(p, hp(0.05, -0.012, 0.066), hp(0.086, -0.016, 0.076), 0.0135, 0.0105), 0.005), 0.012) * G; };
    const c = hp(0.05, 0, 0.01), b = 0.16; g.add(lite(480, sculpt(hand, [c[0] * s - b, c[1] - b, -0.09], [c[0] * s + b, c[1] + b, 0.125], 0.0105, (p, n, ao) => ({ c: flesh(p, n, lerp(ao, 1, 0.3)), m: SKIN, ...wt(p) }), 0.03)));
    const foot: Sdf = (x, y, z) => { const p = m([x, y, z]), q: V3 = [p[0] - F[0], p[1], p[2]];
      let d = cone(q, [0, 0.13, -0.018], [0, 0.06, -0.022], 0.035 * k, 0.04 * k); d = smin(d, ellipsoid(q, [0, 0.034, -0.035], [0.037, 0.036, 0.045]), 0.02);
      d = smin(d, cone(q, [0, 0.062, 0.0], [0.004, 0.032, 0.1], 0.036, 0.029), 0.025); d = smin(d, ellipsoid(q, [0.004, 0.026, 0.1], [0.05, 0.026, 0.05]), 0.02);
      for (let t = 0; t < 5; t++) { const xx = -0.033 + t * 0.0182, L0 = [0.164, 0.16, 0.152, 0.143, 0.132][t], r = t ? 0.0112 : 0.0165; d = smin(d, cone(q, [xx * 0.9, 0.022, 0.12], [xx, 0.014, L0], r, r * 0.95), 0.007); }
      return smax(d, 0.002 - y, 0.006); };
    g.add(lite(280, sculpt(foot, [F[0] * s - 0.075, -0.012, -0.095], [F[0] * s + 0.075, 0.15, 0.19], 0.0105, (p, n, ao) => ({ c: flesh(p, n, lerp(ao, 1, 0.3)), m: SKIN, ...wt(p) }), 0.03)));
  }

  // ---- head ----
  const skull = (p: V3) => smin(ellipsoid(p, [0, 1.655, -0.008], [0.118, 0.122, 0.135]), ellipsoid(p, [0, 1.575, 0.035], [0.088 * L.jaw, 0.085, 0.092]), 0.07);
  const eye0: V3 = [0.047, 1.632, 0.108], eyeR = 0.034;
  const face: Sdf = (x, y, z) => { const p: V3 = [x, y, z], q = ab(p);
    let d = skull(p); d = smin(d, ellipsoid(p, [0, 1.515, 0.088], [0.036 * L.jaw, 0.026, 0.03]), 0.035);
    d = smin(d, ellipsoid(q, [0.058, 1.578, 0.088], [0.034, 0.03, 0.034]), 0.03);
    d = smin(d, cone(q, [0.014, 1.672, 0.126], [0.075, 1.676, 0.098], 0.011, 0.009), 0.02);
    d = smax(d, -sphere(q, add(eye0, [0.002, 0, 0.012]), eyeR * 0.98), 0.012);
    const n = L.nose; d = smin(d, cone(p, [0, 1.648, 0.13], [0, 1.6, 0.15 + 0.012 * n], 0.011, 0.0165 * n), 0.014); d = smin(d, sphere(q, [0.014 * n, 1.594, 0.145], 0.0105 * n), 0.008);
    d = smin(d, smax(ellipsoid(q, [0.121, 1.622, -0.008], [0.013, 0.034, 0.024]), -ellipsoid(q, [0.133, 1.624, -0.002], [0.007, 0.021, 0.013]), 0.006), 0.01);
    d = smin(d, cone(q, [0, 1.553, 0.128], [0.028, 1.556, 0.116], 0.0075, 0.004), 0.007); d = smin(d, cone(q, [0, 1.542, 0.124], [0.022, 1.546, 0.115], 0.0075, 0.004), 0.007);
    d = smax(d, -cone(q, [0, 1.5475, 0.137], [0.036, 1.5565, 0.12], 0.0034, 0.0022), 0.003);
    return smin(d, cone(p, [0, 1.42, -0.012], [0, 1.52, 0.0], 0.05, 0.053), 0.035); };
  const facePaint = (p: V3, n: V3, ao: number) => { const q = ab(p); let c = flesh(p, n, lerp(ao, 1, 0.25));
    c = mix3(c, blush, 0.5 * smooth(0.05, 0.015, len(sub(q, [0.066, 1.585, 0.105])))); c = mix3(c, blush, 0.3 * smooth(0.035, 0.012, len(sub(p, [0, 1.6, 0.165]))));
    const lip = 1.5475 + q[0] * q[0] * 7; if (p[2] > 0.09) { c = mix3(c, mul(blush, 0.8), 0.75 * smooth(0.013, 0.009, Math.abs(p[1] - lip)) * smooth(0.034, 0.026, q[0])); c = mix3(c, mul(blush, 0.22), smooth(0.0058, 0.0025, Math.abs(p[1] - lip)) * smooth(0.042, 0.036, q[0])); }
    if (L.zinc) c = mix3(c, hex('#FDFDF6'), smooth(0.03, 0.024, Math.hypot(p[0] * 0.75, (p[1] - 1.607) * 0.72, p[2] - 0.16)));
    return { c, m: SKIN, ...(p[1] < 1.49 ? wt(p) : rigid('head')) }; };
  const faceMesh = (sculpt(face, [-0.15, 1.42, -0.16], [0.15, 1.79, 0.2], 0.0088, facePaint, 0.03));
  for (const s of [1, -1]) {
    const S = s > 0 ? 'L' : 'R', o: V3 = [eye0[0] * s, eye0[1], eye0[2]], N = 20, cy = Math.cos(0.02 * s), sy = Math.sin(-0.02 * s), T = (q: V3): V3 => [q[0] * cy + q[2] * sy, q[1], -q[0] * sy + q[2] * cy];
    const rings: [number, V3][] = [[0, hex('#0C0A0A')], [0.3, hex('#0C0A0A')], [0.32, mix3(hex(L.iris), [1, 0.9, 0.7], 0.3)], [0.56, hex(L.iris)], [0.61, mul(hex(L.iris), 0.3)], [0.66, hex('#F8F4EC')], [1.2, hex('#EFE6DC')], [2.0, hex('#D9C9BD')]], eye = new Mesh();
    for (const [a, c] of rings) for (let q = 0; q <= N; q++) { const b = (q / N) * Math.PI * 2, d = T([Math.sin(a) * Math.cos(b), Math.sin(a) * Math.sin(b), Math.cos(a)]); eye.vert({ p: mad(o, d, eyeR), n: d, c, m: [0.1, 0, 0, 0], ...rigid('eye' + S) }); }
    for (let r = 0; r < rings.length - 1; r++) for (let q = 0; q < N; q++) { const a = r * (N + 1) + q; eye.quad(a, a + N + 1, a + N + 2, a + 1); } g.add(eye);
    g.add(sheet(18, 7, (u, v) => { const lon = u * Math.PI * 2, lat = v < 0.85 ? (v / 0.85) * Math.PI * 0.5 : Math.PI * 0.5, rr = v < 0.85 ? 1.09 : lerp(1.09, 0.98, (v - 0.85) / 0.15), d: V3 = [Math.sin(lat) * Math.cos(lon), Math.cos(lat), Math.sin(lat) * Math.sin(lon)]; return { p: mad(o, d, eyeR * rr), c: v > 0.8 ? mul(mix3(skin, hair, 0.35), 0.6) : mix3(skin, blush, 0.25), m: SKIN, ...rigid('lid' + S) }; }));
    const browC = who === 'finn' ? hex('#2A1A12') : L.hairStyle === 'bald' ? hex('#8E867C') : hair, th = L.bust ? 0.0062 : 0.0098;
    g.add(lite(110, sculpt((x, y, z) => { const p: V3 = [x * s, y, z]; return smin(cone(p, [0.018, 1.679, 0.143], [0.047, 1.69, 0.138], th, th), cone(p, [0.047, 1.69, 0.138], [0.082, 1.677, 0.112], th, th * 0.35), 0.006); }, [s > 0 ? 0 : -0.1, 1.65, 0.09], [s > 0 ? 0.1 : 0, 1.715, 0.17], 0.0075, () => ({ c: browC, m: HAIR, ...rigid('brow' + S) }), 0.02)));
  }
  // a mouth for shouting: hidden inside the face until it is scaled up
  g.add(lite(160, sculpt((x, y, z) => ellipsoid([x, y, z], [0, 1.545, 0.119], [0.04, 0.036, 0.021]), [-0.055, 1.49, 0.085], [0.055, 1.6, 0.15], 0.0095, (p) => ({ c: p[1] > 1.561 ? hex('#FFF8EC') : p[1] < 1.531 ? hex('#D9605A') : hex('#4A1518'), m: [0.5, 0, 0, 0], ...rigid('mouth') }), 0.03)));

  // ---- hair, hats, whiskers ----
  const lock = (p: V3, f: number) => 0.0035 * Math.sin((Math.atan2(p[0], -p[2] + 0.02) * f) + p[1] * 26);
  const hairPaint = (p: V3, n: V3, ao: number) => ({ c: mul(mix3(hair, mix3(hair, [1, 0.85, 0.6], 0.3), 0.5 + 0.5 * Math.sin(Math.atan2(p[0], -p[2]) * 22 + p[1] * 40)), lerp(0.5, 1, ao)), m: HAIR, uv: [Math.atan2(p[0], -p[2]) * 0.1, p[1] * 0.4] as [number, number], ...rigid('head') });
  const faceCut = (p: V3, top: number, side: number) => Math.max(p[1] < top ? 1 : top - p[1], 0) * 0 + smax(p[2] - side, -(p[1] - top), 0.02);
  const hs = L.hairStyle, H1 = 0.0115;
  if (hs === 'surfer') {
    const N = 58, tw: V3[] = []; for (let k = 0; k < N; k++) { const y = 1 - (k / N) * 1.25, a = k * 2.39996, q = Math.sqrt(1 - y * y), d: V3 = [Math.cos(a) * q, y, Math.sin(a) * q]; if (d[2] > 0.45 && d[1] < 0.55) continue; if (Math.abs(d[0]) > 0.7 && d[1] < 0.05 && d[2] > -0.1) continue; tw.push(d); }
    const base: Sdf = (x, y, z) => { const p: V3 = [x, y, z]; let d = smax(ellipsoid(p, [0, 1.658, -0.012], [0.126, 0.128, 0.142]), -ellipsoid(p, [0, 1.575, 0.16], [0.112, 0.13, 0.15]), 0.01); d = smax(d, 1.6 - y, 0.02); for (const [k, q] of tw.entries()) { const a: V3 = [q[0] * 0.118, 1.658 + q[1] * 0.12, q[2] * 0.134 - 0.012], L0 = 0.052 + 0.016 * Math.sin(k * 7.3), b: V3 = [a[0] + q[0] * L0 + 0.012 * Math.sin(k * 3), a[1] + q[1] * L0 - 0.01, a[2] + q[2] * L0]; if (Math.abs(p[0] - a[0]) + Math.abs(p[1] - a[1]) + Math.abs(p[2] - a[2]) < 0.24) d = smin(d, cone(p, a, b, 0.029, 0.017), 0.008); } return d; };
    covers.push((x, y, z) => ellipsoid([x, y, z], [0, 1.658, -0.012], [0.122, 0.124, 0.138]) + (z > 0.05 || y < 1.62 ? 1 : 0)); g.add(lite(2000, sculpt(base, [-0.22, 1.56, -0.24], [0.22, 1.88, 0.2], 0.0105, (p, n, ao) => { const out = len(sub(p, [0, 1.658, -0.012])); return { c: mul(mix3(hex('#3A2417'), hair, smooth(0.135, 0.185, out)), lerp(0.4, 1, ao)), m: HAIR, ...rigid('head') }; }, 0.035), 0.05));
  } else if (hs !== 'bald') {
    const f: Sdf = (x, y, z) => { const p: V3 = [x, y, z], q = ab(p); let d = skull(p) - 0.019 - lock(p, 16);
      d = smax(d, -ellipsoid(p, [hs === 'pony' ? 0.02 : 0, 1.575, 0.16], [0.112, hs === 'cap' ? 0.135 : 0.132, 0.15]), 0.012); d = smax(d, (hs === 'cap' ? 1.6 : 1.56) - y - smooth(0.02, -0.08, z) * 0.06, 0.02);
      if (hs === 'bun') d = smin(d, sphere(p, [0, 1.6, -0.165], 0.054) - lock(p, 12), 0.02);
      if (hs === 'pony') { d = smin(d, cone(p, [0, 1.7, -0.13], [0, 1.66, -0.19], 0.03, 0.045), 0.02); d = smin(d, smin(cone(p, [0, 1.66, -0.19], [0, 1.5, -0.205], 0.046, 0.04), cone(p, [0, 1.5, -0.205], [0.01, 1.36, -0.17], 0.04, 0.008), 0.03) - lock(p, 9), 0.015); d = smin(d, cone(q, [0.02, 1.765, 0.1], [0.108, 1.68, 0.075], 0.022, 0.014), 0.02); }
      return d; };
    covers.push(f); g.add(lite(1150, sculpt(f, [-0.19, 1.34, -0.27], [0.19, 1.83, 0.17], H1, hairPaint, 0.04)));
  }
  if (hs === 'cap') {
    const C = hex('#E8432F'), cap: Sdf = (x, y, z) => { const p: V3 = [x, y, z]; let d = smax(ellipsoid(p, [0, 1.672, -0.008], [0.147, 0.142, 0.162]), 1.698 - y + z * 0.05, 0.012); const vis = smax(smax(Math.abs(y - 1.704 + (z - 0.1) * 0.22 + x * x * 1.6) - 0.0055, Math.hypot(x / 0.105, (z - 0.1) / 0.15) * 0.12 - 0.12, 0.006), 0.07 - z, 0.01); d = smin(d, vis, 0.012); return smin(d, sphere(p, [0, 1.814, -0.008], 0.012), 0.008); };
    covers.push(cap); g.add(lite(700, sculpt(cap, [-0.17, 1.65, -0.19], [0.17, 1.84, 0.28], 0.0092, (p, n, ao) => ({ c: mul(C, lerp(0.6, 1, ao)), m: [0.9, ao, 6 / 8, 0.2] as M4, uv: [p[2] > 0 ? p[0] : 1, p[1] - 1.757] as [number, number], ...rigid('head') }), 0.03)));
  }
  if (L.hat) g.add(sheet(40, 12, (u, v) => { const a = u * Math.PI * 2, prof: [number, number][] = [[0.001, 0.142], [0.05, 0.14], [0.095, 0.122], [0.124, 0.075], [0.132, 0.03], [0.136, 0.018], [0.137, -0.002], [0.152, -0.012], [0.19, -0.02], [0.235, -0.028], [0.275, -0.04], [0.283, -0.046], [0.276, -0.05]], q = prof[Math.round(v * 12)], wv = smooth(0.14, 0.28, q[0]) * 0.016 * Math.sin(a * 3 + 1); return { p: [Math.cos(a) * q[0], 1.748 + q[1] + wv + Math.sin(a) * 0.05 * q[0] / 0.2, Math.sin(a) * q[0] * 1.06 - 0.01], c: v > 0.3 && v < 0.55 ? hex('#FF6B57') : mul(hex('#E9C987'), 0.9 + 0.12 * Math.sin(q[0] * 260)), uv: [u * 3, v], m: [0.9, 0.75, 0, 0.35], ...rigid('head') }; }).flip());
  if (L.beard) {
    const full = L.beard === 'full', wh = full ? hex('#C9C2B6') : hair, b: Sdf = (x, y, z) => { const p: V3 = [x, y, z], q = ab(p); let d = smin(cone(q, [0.006, 1.572, 0.153], [0.034, 1.566, 0.14], 0.0125, 0.0105), cone(q, [0.034, 1.566, 0.14], [0.06, 1.55, 0.118], 0.0105, 0.003), 0.008);
      if (full) { let e = skull(p) - 0.018; e = smin(e, ellipsoid(p, [0, 1.497, 0.092], [0.062, 0.05, 0.045]), 0.03); e = smax(e, y - 1.545 - smooth(0.05, 0.1, q[0]) * 0.055, 0.015); e = smax(e, 1.44 - y, 0.01); e = smax(e, 0.015 - z, 0.02); e = smax(e, -ellipsoid(p, [0, 1.549, 0.14], [0.03, 0.012, 0.04]), 0.01); d = smin(d, e, 0.008); } return d - 0.0014 * Math.sin(x * 330 + y * 60); };
    g.add(lite(full ? 1100 : 380, sculpt(b, [-0.13, 1.43, 0.0], [0.13, 1.61, 0.19], full ? 0.0125 : 0.0085, (p, n, ao) => ({ c: mul(mix3(wh, mul(wh, 0.72), 0.5 + 0.5 * Math.sin(p[0] * 240 + p[1] * 70)), lerp(0.6, 1, ao)), m: HAIR, ...rigid('head') }), 0.03)));
  }

  // ---- clothes ----
  if (L.bottom === 'shorts') {
    const a = hex(L.botA), hem = L.hem, sh: Sdf = (x, y, z) => { const p: V3 = [x, y, z], fl = 0.013 + 0.03 * smooth(0.82, hem, y); let d = smin(torso(p) - 0.013, leg(p) - fl, 0.03); const wv = 0.003 * Math.sin(Math.atan2(z, Math.abs(x) - 0.1) * 5) * smooth(0.8, hem, y); d -= wv; return smax(smax(d, hem - y, 0.012), y - (0.955 - 0.03 * L.belly * smooth(0, 0.15, z)), 0.012); };
    covers.push(sh); g.add(lite(1500, sculpt(sh, [-0.3, hem - 0.03, -0.22], [0.3, 1.0, 0.26], 0.0125, (p, n, ao) => ({ c: mul(a, lerp(0.5, 1, ao)), m: [0.9, ao, (who === 'bruno' ? 5 : 4) / 8, 0.25] as M4, uv: [who === 'bruno' ? p[0] + p[2] * 0.8 : p[2], p[1] - hem] as [number, number], ...wt(p) }), 0.08), 0.3));
  }
  if (L.top) {
    const a = hex(L.topA), T = L.top, low = T === 'suit' ? 0.78 : T === 'crop' ? 1.08 : 0.9;
    const f: Sdf = (x, y, z) => { const p: V3 = [x, y, z], q = ab(p); let base = smin(torso(p), arm(p), 0.05); if (T === 'suit') base = smin(base, leg(p), 0.035); let d = base - (T === 'tank' ? 0.016 + 0.006 * smooth(1.0, 0.9, y) : 0.0125);
      d = smax(d, low - y, 0.006); if (T === 'suit') d = smax(d, -(cone(q, [0.21, 0.79, 0.05], [0.07, 0.72, 0.05], 0.085, 0.07)), 0.012);
      d = smax(d, -ellipsoid(p, [0, 1.45, T === 'tank' ? 0.07 : 0.06], [T === 'tank' ? 0.075 : 0.085, T === 'tank' ? 0.115 : 0.15, 0.16]), 0.005); d = smax(d, -ellipsoid(p, [0, 1.46, -0.12], [0.085, T === 'tank' ? 0.09 : 0.17, 0.12]), 0.005);
      d = smax(d, -ellipsoid(q, [0.225 * (0.55 + 0.45 * L.chest), 1.325, -0.005], [0.082, T === 'tank' ? 0.1 : 0.115, 0.2]), 0.005); return smax(d, q[0] - 0.175 * (0.5 + 0.5 * L.chest) - 0.25 * smooth(1.26, 1.1, y), 0.005); };
    covers.push(f); g.add(lite(1400, sculpt(f, [-0.28, low - 0.03, -0.2], [0.28, 1.45, 0.24], 0.0115, (p, n, ao) => ({ c: mul(a, lerp(0.5, 1, ao)), m: [0.9, ao, (T === 'tank' ? 1 : T === 'suit' ? 2 : 3) / 8, 0.25] as M4, uv: [p[2], p[1]] as [number, number], ...wt(p) }), 0.08), 0.3));
  }
  if (L.whistle) {
    const neckRing = curve([[0.055, 1.42, -0.045], [0.085, 1.385, 0.03], [0.05, 1.3, 0.118], [0.0, 1.235, 0.145], [-0.05, 1.3, 0.118], [-0.085, 1.385, 0.03], [-0.055, 1.42, -0.045], [0.055, 1.42, -0.045]], 40);
    g.add(tube(neckRing, () => 0.0045, 6, () => ({ c: hex('#FFF6E4'), m: [0.7, 0, 0, 0], ...rigid('chest') }), [0, 1, 0.3], false));
    g.add(sculpt((x, y, z) => { const p: V3 = [x, y, z]; z -= 0.014; p[2] = z; return smin(Math.max(Math.hypot(y - 1.208, z - 0.158) - 0.019, Math.abs(x) - 0.011), box(p, [0, 1.222, 0.178], [0.0095, 0.008, 0.021], 0.004), 0.004); }, [-0.025, 1.175, 0.125], [0.025, 1.245, 0.21], 0.0075, () => ({ c: hex('#FFB52E'), m: [0.25, 0, 0, 0], ...rigid('chest') }), 0.02));
  }
  // a direct hit, waiting to happen
  const drips: [number, number, number, number][] = [[0, 0.17, 0.07, 0.05], [0.05, 0.155, 0.1, 0.035], [-0.055, 0.15, 0.09, 0.04], [0.035, 0.08, 0.158, 0.02], [-0.03, 0.035, 0.168, 0.018], [0.075, 0.09, 0.13, 0.017], [-0.09, 0.09, 0.09, 0.022]];
  g.add(lite(260, sculpt((x, y, z) => { let d = 9; for (const [a, b, c, r] of drips) d = smin(d, ellipsoid([x, y, z], [a, 1.49 + b + (hs === 'cap' || L.hat ? 0.05 * smooth(0.12, 0.17, b) + 0.02 : 0.02), c + (hs !== 'bald' && b > 0.1 ? 0.035 : 0)], [r * 1.45, r * 1.5, r * 0.95]), 0.04); return d; }, [-0.14, 1.48, -0.0], [0.13, 1.79, 0.22], 0.0145, (p, n, ao) => ({ c: mul(mix3(hex('#FFFDF2'), hex('#C9CDA6'), smooth(0.2, -0.8, n[1]) * 0.7 + 0.3 * smooth(0.2, 0.6, noise(p[0] * 60, p[1] * 60, p[2] * 60))), lerp(0.75, 1, ao)), m: [0.25, 0, 0, 0.3], ...rigid('splat') }), 0.03)));
  const hid: Sdf = (x, y, z) => { let d = 9; for (const c of covers) d = Math.min(d, c(x, y, z)); return d; };
  g.add(lite(2300, bury(bodyMesh, hid, 0.005))); g.add(lite(1900, bury(faceMesh, hid, 0.005)));
  for (const v of g.v) if (v.p[1] > 1.41 && Math.abs(v.p[0]) < 0.3) v.p = bigHead(v.p);
  return g;
}
