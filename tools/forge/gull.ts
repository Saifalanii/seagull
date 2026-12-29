// The seagull: one continuous sculpted body plus individually shaped feathers.
import { simplify, Mesh, type V3, type Vert, clamp, lerp, smooth, smin, smax, ellipsoid, cone, sphere, sculpt, sheet, hex, mix3, norm, add, sub, mul, mad, cross, dot, len, gradient, occlusion, fbm, rng, type Sdf } from './core.ts';
import { JOINTS, JI, FEATHERS, TAIL_BASE, TAIL_FEATHERS, TAIL_LEN, WING_BASE, BONES_PER_WING, EYE_YAW, EYE_R, type Feather } from '../../src/gull/rig.ts';

const WHITE = hex('#FFF9EE'), SHADE = hex('#D3D6DC'), GREY = hex('#8C9BAD'), GREY_L = hex('#B4C0CC'), GREY_D = hex('#64748A'), INK = hex('#23262E'), INK_L = hex('#474B57');
const BEAK = hex('#F9A621'), BEAK_L = hex('#FFC44A'), RED = hex('#E2382B'), MOUTH = hex('#C4453F'), LEG = hex('#F5962A'), LEG_D = hex('#D06F1B');

const bodyCore = (p: V3) => {
  let d = ellipsoid(p, [0, 0.565, -0.07], [0.205, 0.195, 0.35], 0.24);
  d = smin(d, ellipsoid(p, [0, 0.6, 0.12], [0.195, 0.205, 0.175]), 0.12);
  d = smin(d, ellipsoid(p, [0, 0.475, -0.08], [0.165, 0.13, 0.2]), 0.1);
  return smin(d, cone(p, [0, 0.545, -0.28], [0, 0.578, -0.47], 0.115, 0.055), 0.12);
};
const neck = (p: V3) => cone(p, [0, 0.7, 0.18], [0, 0.95, 0.245], 0.145, 0.122);
const head = (p: V3) => {
  let d = ellipsoid(p, [0, 1.045, 0.275], [0.15, 0.142, 0.178], -0.08);
  d = smin(d, ellipsoid([Math.abs(p[0]), p[1], p[2]], [0.058, 0.985, 0.34], [0.088, 0.08, 0.1]), 0.07);
  d = smin(d, cone([Math.abs(p[0]), p[1], p[2]], [0.03, 1.118, 0.425], [0.13, 1.142, 0.33], 0.026, 0.024), 0.045);
  d = smin(d, cone([p[0] / 0.86, p[1], p[2]], [0, 0.998, 0.36], [0, 1.0, 0.56], 0.1, 0.028), 0.05);
  return smax(d, -sphere([Math.abs(p[0]), p[1], p[2]], [0.112, 1.062, 0.392], EYE_R * 0.96), 0.02);
};
const thigh = (p: V3) => { const q: V3 = [Math.abs(p[0]), p[1], p[2]];
  return smin(ellipsoid(q, [0.095, 0.41, 0.01], [0.078, 0.105, 0.098], 0.2), cone(q, [0.1, 0.38, 0.0], [0.1, 0.285, -0.035], 0.055, 0.026), 0.06); };
const body: Sdf = (x, y, z) => { const p: V3 = [x, y, z]; return smin(smin(smin(bodyCore(p), neck(p), 0.13), head(p), 0.07), thigh(p), 0.05); };

/** Skin weights fall off with distance from each sculpted part, so bends stay soft. */
function bodySkin(p: V3) {
  const side = p[0] >= 0 ? 'L' : 'R', out: [number, number][] = [];
  const w = (j: string, d: number, s: number) => out.push([JI[j], Math.exp(-Math.max(d, 0) / s)]);
  const seg = (a: V3, b: V3) => cone(p, a, b, 0, 0);
  w('head', Math.max(0, 0.985 - p[1]) * 1.6 + Math.max(0, seg([0, 1.0, 0.25], [0, 1.05, 0.3]) - 0.17), 0.022);
  w('neck2', seg([0, 0.84, 0.23], [0, 0.93, 0.25]) - 0.1, 0.035);
  w('neck1', seg([0, 0.71, 0.18], [0, 0.82, 0.22]) - 0.11, 0.035);
  w('chest', ellipsoid(p, [0, 0.6, 0.12], [0.2, 0.17, 0.16]), 0.04);
  w('body', ellipsoid(p, [0, 0.54, -0.12], [0.2, 0.2, 0.2]), 0.045);
  w('tail', Math.max(0, p[2] + 0.42), 0.035);
  w('thigh' + side, thigh(p) + smooth(0.36, 0.48, p[1]) * 0.12, 0.02);
  return norm4(out);
}
const norm4 = (o: [number, number][]) => { const s = o.sort((a, b) => b[1] - a[1]).slice(0, 4), t = s.reduce((a, b) => a + b[1], 0); return { j: s.map((x) => x[0]), w: s.map((x) => x[1] / t) }; };
const rigid = (n: string | number) => ({ j: [typeof n === 'string' ? JI[n] : n], w: [1] });

function paintBody(p: V3, n: V3, ao: number) {
  let c = mix3(WHITE, SHADE, clamp(0.3 * smooth(0.2, -0.9, n[1]) + 0.1 * fbm(p[0] * 14, p[1] * 14, p[2] * 9)));
  // grey saddle between the wings, feathered into white
  const saddle = smooth(0.6, 0.66, p[1] + fbm(p[0] * 30, 0, p[2] * 30) * 0.03) * smooth(0.1, 0.05, p[2]) * smooth(-0.5, -0.42, p[2]);
  c = mix3(c, GREY, saddle);
  // soft smoky shadow round the eye gives the gull its scowl
  const e = Math.hypot(Math.abs(p[0]) - 0.112, p[1] - 1.062, p[2] - 0.392);
  c = mix3(c, hex('#8D8F9C'), 0.75 * smooth(0.092, 0.064, e));
  return { c: mul(mix3(mul(c, 1), [c[0] * 0.42, c[1] * 0.46, c[2] * 0.6], 1 - ao), 1), m: [0.92, 0.2, 0, 0.5] as [number, number, number, number], ...bodySkin(p) };
}

// ---- feathers ----
/** A single curved vane with a raised shaft. Local space: +Z along the feather, +Y its top face. */
function feather(L: number, W: number, nu: number, nv: number, o: { point: number; camber: number; droop: number; asym: number; color: (t: number, s: number) => V3; rough?: number; skin: (t: number) => { j: number[]; w: number[] } }): Mesh {
  const m = sheet(nu, nv, (u, v) => {
    const t = 1 - Math.pow(1 - v, 1.55), s = u * 2 - 1;
    const tc = 1 - o.point;
    const round = t < tc ? 1 : Math.sqrt(Math.max(0, 1 - ((t - tc) / o.point) ** 2));
    const w = W * 0.5 * (0.42 + 0.58 * smooth(0, 0.32, t)) * round;
    const x = s * w * (s > 0 ? 1 + o.asym : 1 - o.asym);
    const y = -o.camber * W * s * s * (0.5 + 0.5 * t) - o.droop * L * t * t + 0.0035 * Math.exp(-s * s * 40) * (1 - t);
    // underside darkening at the root is painted in: this is where the row above sits
    return { p: [x, y, t * L], c: o.color(t, s), uv: [s * w * 40, t * L * 40], m: [o.rough ?? 0.82, 0.4, 0, 0.55], ...o.skin(t) };
  });
  // sheet() winds for +Y up when u runs along +X and v along +Z
  return m;
}
const rootShade = (c: V3, t: number, a: number, b: number, k = 0.5): V3 => mul(c, lerp(1 - k, 1, smooth(a, b, t)));

function featherLook(f: Feather): (t: number, s: number) => V3 {
  const edge = (t: number, s: number) => Math.max(smooth(0.84, 0.97, t), smooth(0.72, 0.98, Math.abs(s)) * 0.5 * smooth(0.3, 0.7, t));
  switch (f.row) {
    case 'primary': return (t, s) => {
      const start = lerp(0.62, 0.3, f.k), dark = smooth(start, start + 0.16, t + Math.abs(s) * 0.06);
      let c = mix3(GREY, mix3(INK, INK_L, clamp(0.25 + s * 0.35)), dark);
      const tip = smooth(0.915, 0.945, t - Math.abs(s) * 0.02); // white tip spots
      const mirror = f.k > 0.74 ? smooth(0.05, 0.04, Math.hypot((t - 0.8) * 0.9, s * 0.05)) : 0;
      c = mix3(c, WHITE, Math.max(tip, mirror));
      return rootShade(c, t, 0.05, 0.4, 0.35);
    };
    case 'secondary': return (t, s) => rootShade(mix3(mix3(GREY, GREY_L, 0.25 * Math.abs(s)), WHITE, smooth(0.8, 0.86, t + s * 0.015)), t, 0.3, 0.7, 0.28);
    case 'tertial': return (t, s) => rootShade(mix3(mix3(GREY, GREY_D, 0.25), WHITE, smooth(0.84, 0.9, t)), t, 0.2, 0.7, 0.3);
    default: { const base = mix3(GREY, f.row === 'lesser' ? GREY_L : GREY, 0.3);
      if (f.row === 'lesser') return (t, s) => mix3(mix3(WHITE, SHADE, 0.35), mix3(base, GREY_L, edge(t, s) * 0.42), smooth(0.22, 0.6, t + 0.08 * Math.sin(s * 5 + f.k * 40)));
      return (t, s) => rootShade(mix3(base, GREY_L, edge(t, s) * 0.42), t, 0.2, 0.8, 0.2); }
  }
}

/** `lite` is the gang's gull: same bird, no loose body feathers, each part thinned on its own so none falls apart. */
export function buildGull(lite = false) {
  const g = new Mesh(), part = (m: Mesh, keep: number) => g.add(lite ? simplify(m, keep, 0.05) : m);

  // body
  part(sculpt(body, [-0.3, 0.2, -0.6], [0.3, 1.25, 0.55], 0.0225, paintBody, 0.11), 2600);
  const bodyVerts = g.v.length;

  // contour feathers laid on the sculpt, following the lie of the plumage
  const rand = rng(11), taken: V3[] = [];
  for (let tries = 0; tries < (lite ? 0 : 9000); tries++) {
    const v = g.v[Math.floor(rand() * bodyVerts)], p = v.p;
    const face = p[1] > 0.93 && p[2] > 0.3 - (p[1] - 0.93) * 0.1, onHead = p[1] > 0.93;
    if (face || p[1] < 0.36 || (v.n[1] < -0.75)) continue;
    const under = Math.abs(p[0]) > 0.13 && p[2] < 0.1 && p[1] < 0.72; // hidden beneath the wing
    if (under && rand() < 0.7) continue;
    const space = onHead ? 0.062 : 0.073;
    if (taken.some((q) => len(sub(p, q)) < space)) continue;
    taken.push(p);
    const f = smooth(0.6, 0.82, p[1]) * smooth(0.0, 0.14, p[2]);
    let flow: V3 = mix3([0, -0.25, -1], [0, -1, -0.12], f);
    if (p[2] > 0.18 && p[1] < 0.7) flow = [p[0] * 1.2, -0.75, -0.35];
    if (onHead) flow = [0, -0.55 * smooth(0.3, 0.1, p[2]) - 0.1, -1];
    flow = norm(mad(flow, v.n, -dot(flow, v.n)));
    const X = norm(cross(v.n, flow)), L = (onHead ? 0.075 : 0.112) * (0.85 + rand() * 0.35), W = L * 0.86, lift = (onHead ? 0.007 : 0.011) * (0.7 + rand() * 0.7);
    const yaw = (rand() - 0.5) * 0.5, base = v.c;
    g.add(sheet(4, 4, (u, w) => {
      const s = u * 2 - 1, t = w, r = t < 0.45 ? 0.55 + 0.45 * smooth(0, 0.45, t) : Math.sqrt(Math.max(0, 1 - ((t - 0.45) / 0.55) ** 2));
      let q = add(mad(p, X, s * W * 0.5 * r + yaw * t * L), mul(flow, (t - 0.35) * L));
      for (let k = 0; k < 4; k++) q = mad(q, gradient(body, q), -body(q[0], q[1], q[2]));
      const n = gradient(body, q, 0.012), up = -0.004 + t * lift * (1 - s * s * 0.45);
      const pt = paintBody(q, n, occlusion(body, q, n, 0.11));
      const c = mul(mix3(base, pt.c, 0.75), lerp(0.86, 1.03, smooth(0.15, 0.95, t)));
      return { p: mad(q, n, up), n: norm(mad(n, flow, 0.2 * t - 0.03)), c, uv: [s * W * 20, t * L * 40], m: [0.92, 0.35, 0, 0.5], j: pt.j, w: pt.w };
    }, true));
  }

  // rakish crown tuft
  for (let k = 0; k < 5; k++) {
    const x = (k - 2) * 0.016, L = 0.1 - Math.abs(k - 2) * 0.014;
    g.add(sheet(2, 6, (u, v) => {
      const s = u * 2 - 1, w = 0.017 * Math.sqrt(Math.max(0, 1 - Math.pow(v, 2.2))), a = 0.5 + v * 1.5;
      return { p: [x + s * w + x * v * 1.6, 1.165 + Math.sin(a) * L * v * 0.62 + (1 - s * s) * 0.004, 0.235 - L * v * 0.95], c: mix3(SHADE, WHITE, smooth(0, 0.5, v)), m: [0.9, 0.3, 0, 0.5], ...rigid('head') };
    }));
  }

  // beak
  const squash = 0.8;
  const mouthY = (z: number) => 0.99 - 0.9 * Math.max(0, z - 0.45) ** 2 - smooth(0.655, 0.685, z) * 0.12;
  const upper: Sdf = (x, y, z) => { const p: V3 = [x / squash, y, z];
    let d = smin(cone(p, [0, 1.008, 0.4], [0, 1.012, 0.55], 0.056, 0.05), cone(p, [0, 1.012, 0.55], [0, 0.985, 0.672], 0.05, 0.031), 0.03);
    d = smin(d, cone(p, [0, 0.98, 0.678], [0, 0.928, 0.69], 0.026, 0.009), 0.025);
    d = smax(d, mouthY(z) - y, 0.01);
    return smax(d, -cone([Math.abs(x), y, z], [0.044, 1.02, 0.505], [0.041, 1.015, 0.55], 0.006, 0.004), 0.005); };
  const lower: Sdf = (x, y, z) => { const p: V3 = [x / squash, y, z];
    let d = smin(cone(p, [0, 0.984, 0.4], [0, 0.968, 0.55], 0.05, 0.038), cone(p, [0, 0.968, 0.55], [0, 0.955, 0.645], 0.036, 0.015), 0.03);
    d = smin(d, sphere(p, [0, 0.947, 0.59], 0.026), 0.03);
    return smax(d, y - mouthY(Math.min(z, 0.65)) + 0.004, 0.008); };
  const beakPaint = (up: boolean) => (p: V3, n: V3, ao: number) => {
    let c = mix3(BEAK, BEAK_L, smooth(0.52, 0.68, p[2]) * 0.8 + smooth(0.2, 1, n[1]) * 0.25);
    c = mix3(c, hex('#D97A1E'), smooth(0.5, 0.43, p[2]) * 0.55);
    if (!up) c = mix3(c, RED, smooth(0.026, 0.02, Math.hypot(p[1] - 0.942, (p[2] - 0.592) * 0.9)) );
    const inset = lerp(0.034, 0.014, smooth(0.5, 0.64, p[2])) - Math.abs(p[0]);
    if (up ? n[1] < -0.8 && p[2] < 0.65 : n[1] > 0.8) c = mix3(c, MOUTH, smooth(-0.002, 0.004, inset));
    return { c: mul(c, lerp(0.5, 1, ao)), m: [0.36, 0, 0, 0.15] as any, ...rigid(up ? 'head' : 'jaw') };
  };
  part(sculpt(upper, [-0.09, 0.9, 0.39], [0.09, 1.1, 0.72], 0.0075, beakPaint(true), 0.03), 300);
  part(sculpt(lower, [-0.08, 0.89, 0.39], [0.08, 1.02, 0.7], 0.0078, beakPaint(false), 0.03), 200);
  // tongue
  part(sculpt((x, y, z) => ellipsoid([x, y, z], [0, 0.976, 0.52], [0.026, 0.009, 0.075]), [-0.05, 0.94, 0.42], [0.05, 1.0, 0.62], 0.009, () => ({ c: hex('#F08A84'), m: [0.4, 0, 0, 0.2], ...rigid('jaw') })), 40);

  for (const [S, sx] of [['L', 1], ['R', -1]] as const) {
    const at = JOINTS[JI['eye' + S]].at, cy = Math.cos(EYE_YAW * sx), sy = Math.sin(EYE_YAW * sx);
    const place = (q: V3): V3 => [at[0] + q[0] * cy + q[2] * sy, at[1] + q[1], at[2] - q[0] * sy + q[2] * cy];
    const turn = (q: V3): V3 => [q[0] * cy + q[2] * sy, q[1], -q[0] * sy + q[2] * cy];
    // eyeball: crisp iris and pupil are modelled as rings around the gaze axis
    const rings: [number, V3][] = [[0, hex('#0C0B10')], [0.2, hex('#0C0B10')], [0.335, hex('#0C0B10')], [0.34, hex('#E9A92E')], [0.46, hex('#FFD45C')], [0.62, hex('#FFE48A')], [0.66, hex('#4A3520')], [0.72, hex('#4A3520')], [0.725, hex('#F3EEE4')], [1.0, hex('#E8E2D8')], [1.5, hex('#CFC8C0')], [2.3, hex('#CFC8C0')]];
    const eye = new Mesh(), N = lite ? 12 : 28;
    for (const [a, c] of rings) for (let k = 0; k <= N; k++) { const b = (k / N) * Math.PI * 2, d: V3 = [Math.sin(a) * Math.cos(b), Math.sin(a) * Math.sin(b), Math.cos(a)];
      eye.vert({ p: place(mul(d, EYE_R)), n: turn(d), c, m: [0.07, 0, 0, 0], ...rigid('eye' + S) }); }
    for (let r = 0; r < rings.length - 1; r++) for (let k = 0; k < N; k++) { const a = r * (N + 1) + k; eye.quad(a, a + N + 1, a + N + 2, a + 1); }
    g.add(eye);
    // painted catchlight stays put while the eye moves: keeps the gaze alive in shade
    const hl = new Mesh(), hd = norm([sx * -0.18 + 0.1, 0.3, 0.92]), hx = norm(cross([0, 1, 0], hd)), hy = cross(hd, hx);
    const cc = hl.vert({ p: place(mul(hd, EYE_R * 1.012)), n: turn(hd), c: [1, 1, 1], m: [0.3, 1, 0, 1], ...rigid('head') });
    for (let k = 0; k <= 12; k++) { const b = (k / 12) * Math.PI * 2, d = norm(add(hd, add(mul(hx, Math.cos(b) * 0.13), mul(hy, Math.sin(b) * 0.16)))); hl.vert({ p: place(mul(d, EYE_R * 1.012)), n: turn(d), c: [1, 1, 1], m: [0.3, 1, 0, 1], ...rigid('head') }); if (k) hl.i.push(cc, cc + k, cc + k + 1); }
    g.add(hl);
    // lids: half shells hinged on the eye axis, with the coral orbital ring on the rim
    for (const up of [1, -1]) {
      const lid = sheet(lite ? 10 : 20, lite ? 7 : 8, (u, v) => {
        const lon = u * Math.PI * 2, lat = v < 0.86 ? (v / 0.86) * Math.PI * 0.5 : Math.PI * 0.5, rr = v < 0.86 ? 1.085 : lerp(1.085, 0.985, (v - 0.86) / 0.14);
        const d: V3 = [Math.sin(lat) * Math.cos(lon), Math.cos(lat) * up, Math.sin(lat) * Math.sin(lon) * up];
        const rim = v > 0.7 ? 1 : 0;
        return { p: place(mul(d, EYE_R * rr)), c: rim ? hex('#E8662F') : mix3(hex('#C9CBD3'), WHITE, 0.45), m: [rim ? 0.5 : 0.85, 0, 0, 0.3], ...rigid((up > 0 ? 'lidU' : 'lidD') + S) };
      });
      g.add(lid);
    }
    // brow: a tapered ridge of feathers that can lift and scowl
    const br: Sdf = (x, y, z) => { const p: V3 = [x * sx, y, z]; return smin(cone(p, [0.036, 1.116, 0.44], [0.1, 1.137, 0.408], 0.0135, 0.017), cone(p, [0.1, 1.137, 0.408], [0.155, 1.136, 0.325], 0.017, 0.006), 0.012); };
    part(sculpt(br, sx > 0 ? [0, 1.08, 0.28] : [-0.19, 1.08, 0.28], sx > 0 ? [0.19, 1.18, 0.48] : [0, 1.18, 0.48], 0.0095, (p, n, ao) => ({ c: mul(mix3(SHADE, WHITE, smooth(-0.4, 0.5, n[1])), lerp(0.6, 1, ao)), m: [0.92, 0.2, 0, 0.5], ...rigid('brow' + S) }), 0.03), 70);

    // legs
    const shank: Sdf = (x, y, z) => { const p: V3 = [x * sx, y, z];
      let d = cone(p, [0.1, 0.31, -0.02], [0.1, 0.235, -0.055], 0.018, 0.0165);
      d = smin(d, sphere(p, [0.1, 0.235, -0.057], 0.0245), 0.012);
      d = smin(d, cone(p, [0.1, 0.235, -0.055], [0.1, 0.04, 0.018], 0.0165, 0.0145), 0.012);
      return smin(d, sphere(p, [0.1, 0.036, 0.018], 0.021), 0.014) - 0.0008 * Math.sin(y * 260) * smooth(0.0, 0.03, z + 0.05); };
    const legPaint = (p: V3, n: V3, ao: number) => ({ c: mul(mix3(LEG, LEG_D, clamp(smooth(0.03, 0.0, Math.abs(p[1] - 0.235)) * 0.45 + 0.35 * smooth(0.2, -0.8, n[1]))), lerp(0.55, 1, ao)), m: [0.5, 0, 0, 0.25] as any });
    const x0 = sx > 0 ? 0.05 : -0.15, x1 = x0 + 0.1;
    part(sculpt(shank, [x0, 0.0, -0.11], [x1, 0.33, 0.07], 0.0088, (p, n, ao) => { const k = smooth(0.225, 0.25, p[1] + (p[2] + 0.055) * 0.3); return { ...legPaint(p, n, ao), j: [JI['thigh' + S], JI['shank' + S]], w: [k, 1 - k] }; }, 0.04), 130);
    const toes: [number, number][] = [[-0.52, 0.128], [0.0, 0.15], [0.55, 0.126]];
    const foot: Sdf = (x, y, z) => {
      const p: V3 = [x * sx - 0.1, y, z - 0.02]; let d = sphere(p, [0, 0.022, 0.0], 0.022);
      const a = Math.atan2(p[0], p[2]), r = Math.hypot(p[0], p[2]);
      for (const [ang, L] of toes) {
        const e: V3 = [Math.sin(ang) * L, 0.0115, Math.cos(ang) * L], m1 = mul(e, 0.52); m1[1] = 0.017;
        d = smin(d, smin(cone(p, [0, 0.02, 0], m1, 0.0145, 0.0135), cone(p, m1, e, 0.0135, 0.0105), 0.008), 0.01);
        d = smin(d, cone(p, e, [e[0] * 1.16, 0.006, e[2] * 1.16], 0.008, 0.002), 0.004);
      }
      const near = Math.min(...toes.map(([ang]) => Math.abs(a - ang))), rim = 0.118 - 0.024 * Math.cos(near * 6.0 - 1.6);
      const web = Math.max(Math.abs(p[1] - 0.0105) - 0.0052, r - rim, Math.abs(a - 0.015) - 0.55);
      d = smin(d, web, 0.008);
      return smin(d, cone(p, [0, 0.026, 0], [-0.012, 0.012, -0.045], 0.011, 0.005), 0.01);
    };
    part(sculpt(foot, [x0 - 0.05, -0.012, -0.055], [x1 + 0.05, 0.05, 0.215], 0.0092, (p, n, ao) => {
      const q: V3 = [p[0] * sx - 0.1, p[1], p[2] - 0.02], r = Math.hypot(q[0], q[2]), a = Math.atan2(q[0], q[2]);
      const claw = toes.some(([ang, L]) => Math.abs(a - ang) < 0.12 && r > L * 1.03);
      const web = Math.min(...toes.map(([ang]) => Math.abs(a - ang))) * r > 0.017;
      const k = smooth(0.055, 0.1, p[2]), base = legPaint(p, n, ao);
      return { ...base, c: claw ? hex('#3A2C28') : web ? mix3(base.c, hex('#FFB65A'), 0.45) : base.c, j: [JI['foot' + S], JI['toes' + S]], w: [1 - k, k] };
    }, 0.03), 300);

    // wing arm: a slim aerofoil under the coverts
    const arm: Sdf = (x, y, z) => { const p: V3 = [x * sx, y, z], k = clamp((p[0] - 0.13) / 0.78); const r = lerp(0.052, 0.018, Math.pow(k, 0.8));
      const q: V3 = [p[0], 0.68 + (p[1] - 0.68) * 2.0, 0.12 + (p[2] - 0.115) * 0.85]; return cone(q, [0.1, 0.68, 0.12], [0.9, 0.68, 0.12], r, r) * 0.6; };
    part(sculpt(arm, sx > 0 ? [0.04, 0.62, 0.02] : [-0.95, 0.62, 0.02], sx > 0 ? [0.95, 0.74, 0.21] : [-0.04, 0.74, 0.21], 0.018, (p, n) => {
      const x = p[0] * sx, a = smooth(0.32, 0.42, x), b = smooth(0.62, 0.72, x), c = smooth(0.16, 0.1, x);
      return { c: mix3(WHITE, GREY_L, smooth(-0.3, 0.25, n[1])), m: [0.9, 0.3, 0, 0.5], j: [JI.chest, JI['arm' + S], JI['fore' + S], JI['hand' + S]], w: [c, (1 - c) * (1 - a), a * (1 - b), b] };
    }), 90);

    // flight feathers and coverts, each on its own bone(s)
    let bone = WING_BASE + (sx > 0 ? 0 : BONES_PER_WING);
    for (const f of FEATHERS) {
      const b = bone, long = f.bones === 2; bone += f.bones;
      const m = feather(f.len, f.width, lite ? 2 : 4, lite ? (long ? 5 : 3) : long ? 9 : 6, {
        point: f.row === 'primary' ? lerp(0.3, 0.46, f.k) : long ? 0.22 : 0.42, camber: 0.09, droop: long ? 0.035 : 0.05, asym: f.row === 'primary' ? -0.22 : 0, color: featherLook(f),
        skin: (t) => { const k = smooth(0.25, 0.75, t); return long ? { j: [b, b + 1], w: [1 - k, k] } : rigid(b); },
      });
      sx > 0 ? g.add(m) : g.add(m, (v) => ({ ...v, p: [-v.p[0], v.p[1], v.p[2]], n: [-v.n[0], v.n[1], v.n[2]] }), true);
    }
  }

  // tail fan
  for (let k = 0; k < TAIL_FEATHERS; k++) {
    g.add(feather(TAIL_LEN * (1 - 0.1 * Math.abs(k / (TAIL_FEATHERS - 1) - 0.5) * 2), 0.098, lite ? 2 : 4, lite ? 4 : 7, { point: 0.18, camber: 0.07, droop: 0.02, asym: 0,
      color: (t, s) => mul(mix3(SHADE, WHITE, smooth(0.1, 0.6, t) * (1 - 0.35 * Math.abs(s) ** 3)), lerp(0.72, 1, smooth(0.1, 0.7, t))), skin: () => rigid(TAIL_BASE + k) }));
  }

  // where every feather lies when the wing is folded, measured on the real sculpt
  const guide = (z: number, a: number): V3 => {
    const yc = lerp(0.575, 0.6, smooth(-0.35, -0.8, z)), A = (a * Math.PI) / 180, C = Math.cos(A), S = Math.sin(A);
    let r = 0; const zz = Math.max(z, -0.42);
    for (let k = 0; k < 40; k++) { const d = bodyCore([r * C, yc + r * S, zz]); if (d > -0.0005) break; r -= d * 0.8; }
    const s = smooth(-0.22, -0.62, z), w = lerp(0.12, 0.024, smooth(-0.3, -0.75, z)), h = lerp(0.12, 0.035, smooth(-0.3, -0.8, z));
    return [lerp(r * C, w * C, s), yc + lerp(r * S, h * S, s), z];
  };
  const gn = (z: number, a: number): V3 => { const e = 0.02, dz = sub(guide(z + e, a), guide(z - e, a)), da = sub(guide(z, a + 4), guide(z, a - 4)); const n = norm(cross(da, dz)); const A = a * Math.PI / 180; return dot(n, [Math.cos(A), Math.sin(A), 0]) < 0 ? mul(n, -1) : n; };
  const fold = FEATHERS.map((f) => {
    const at = (t: number) => { const z = lerp(f.fold.z0, f.fold.z1, t), a = lerp(f.fold.a0, f.fold.a1, t), n = gn(z, a); return { p: mad(guide(z, a), n, (f.row === 'lesser' ? lerp(-0.014, f.fold.h, smooth(0, 0.6, t)) : f.row === 'tertial' ? lerp(f.fold.h * 0.4, f.fold.h, smooth(0, 0.5, t)) : f.fold.h) + 0.008 * t), n }; };
    const R = at(0), M = at(0.5), T = at(1), r5 = (v: V3) => v.map((x) => +x.toFixed(5));
    return { root: r5(R.p), mid: r5(M.p), tip: r5(T.p), n0: r5(norm(add(R.n, M.n))), n1: r5(norm(add(M.n, T.n))) };
  });
  return { mesh: g, fold };
}
