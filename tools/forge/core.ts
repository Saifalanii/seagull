// Geometry toolkit: signed-distance sculpting, surface-net meshing, lofts, sheets.
export type V3 = [number, number, number];
export type Sdf = (x: number, y: number, z: number) => number;

export const clamp = (x: number, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mul = (a: V3, s: number): V3 => [a[0] * s, a[1] * s, a[2] * s];
export const mad = (a: V3, b: V3, s: number): V3 => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];
export const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len = (a: V3) => Math.hypot(a[0], a[1], a[2]);
export const norm = (a: V3): V3 => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const mix3 = (a: V3, b: V3, t: number): V3 => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

/** Seeded random so every build produces the same world. */
export function rng(seed: number) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

const toLin = (c: number) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
export function hex(h: string): V3 {
  const n = parseInt(h.slice(1), 16);
  return [toLin((n >> 16) / 255), toLin(((n >> 8) & 255) / 255), toLin((n & 255) / 255)];
}

// ---- noise ----
function h3(x: number, y: number, z: number) {
  let n = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647 ^ 1274126177);
  n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}
export function noise(x: number, y: number, z: number) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const f = (t: number) => t * t * (3 - 2 * t);
  const u = f(x - xi), v = f(y - yi), w = f(z - zi);
  const c = (a: number, b: number, d: number) => h3(xi + a, yi + b, zi + d);
  return lerp(lerp(lerp(c(0, 0, 0), c(1, 0, 0), u), lerp(c(0, 1, 0), c(1, 1, 0), u), v), lerp(lerp(c(0, 0, 1), c(1, 0, 1), u), lerp(c(0, 1, 1), c(1, 1, 1), u), v), w) * 2 - 1;
}
export const fbm = (x: number, y: number, z: number, o = 4) => { let a = 0.5, s = 0; for (let i = 0; i < o; i++) { s += a * noise(x, y, z); x = x * 2.03 + 7; y = y * 2.03 + 3; z = z * 2.03 + 5; a *= 0.5; } return s; };

// ---- signed distance primitives ----
export const smin = (a: number, b: number, k: number) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
export const smax = (a: number, b: number, k: number) => -smin(-a, -b, k);
export const sphere = (p: V3, c: V3, r: number) => Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]) - r;
/** Ellipsoid with optional pitch (rotation about X). */
export function ellipsoid(p: V3, c: V3, r: V3, pitch = 0) {
  let x = p[0] - c[0], y = p[1] - c[1], z = p[2] - c[2];
  if (pitch) { const C = Math.cos(pitch), S = Math.sin(pitch), y2 = y * C - z * S; z = y * S + z * C; y = y2; }
  const k0 = Math.hypot(x / r[0], y / r[1], z / r[2]);
  const k1 = Math.hypot(x / (r[0] * r[0]), y / (r[1] * r[1]), z / (r[2] * r[2]));
  return k1 < 1e-9 ? -Math.min(r[0], r[1], r[2]) : (k0 * (k0 - 1)) / k1;
}
export function cone(p: V3, a: V3, b: V3, ra: number, rb: number) {
  const ab = sub(b, a), t = clamp(dot(sub(p, a), ab) / dot(ab, ab));
  return len(sub(p, mad(a, ab, t))) - lerp(ra, rb, t);
}
export function box(p: V3, c: V3, h: V3, r: number) {
  const x = Math.abs(p[0] - c[0]) - h[0] + r, y = Math.abs(p[1] - c[1]) - h[1] + r, z = Math.abs(p[2] - c[2]) - h[2] + r;
  return Math.hypot(Math.max(x, 0), Math.max(y, 0), Math.max(z, 0)) + Math.min(Math.max(x, y, z), 0) - r;
}
export function gradient(f: Sdf, p: V3, e = 0.003): V3 {
  return norm([f(p[0] + e, p[1], p[2]) - f(p[0] - e, p[1], p[2]), f(p[0], p[1] + e, p[2]) - f(p[0], p[1] - e, p[2]), f(p[0], p[1], p[2] + e) - f(p[0], p[1], p[2] - e)]);
}
/** Five-tap ambient occlusion sampled along the normal. */
export function occlusion(f: Sdf, p: V3, n: V3, scale: number, strength = 1) {
  let o = 0, w = 1;
  for (let i = 1; i <= 5; i++) { const h = scale * i * 0.2; o += (h - Math.max(-h, f(p[0] + n[0] * h, p[1] + n[1] * h, p[2] + n[2] * h))) * w; w *= 0.75; }
  return clamp(1 - (o / scale) * strength * 0.55);
}

export interface Vert { p: V3; n: V3; c: V3; uv?: [number, number]; /** roughness, detail type, wind, wrap/translucency */ m?: [number, number, number, number]; j?: number[]; w?: number[] }

export class Mesh {
  v: Vert[] = [];
  i: number[] = [];
  vert(v: Vert) { this.v.push(v); return this.v.length - 1; }
  quad(a: number, b: number, c: number, d: number) { this.i.push(a, b, c, a, c, d); }
  add(o: Mesh, map?: (v: Vert) => Vert, flip = false) {
    const b = this.v.length;
    for (const v of o.v) this.v.push(map ? map(v) : v);
    for (let k = 0; k < o.i.length; k += 3) flip ? this.i.push(o.i[k] + b, o.i[k + 2] + b, o.i[k + 1] + b) : this.i.push(o.i[k] + b, o.i[k + 1] + b, o.i[k + 2] + b);
    return this;
  }
  /** Place with rotation (yaw, then pitch/roll in local space), scale and offset. */
  place(o: Mesh, at: V3, yaw = 0, s = 1, pitch = 0, roll = 0) {
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch), cr = Math.cos(roll), sr = Math.sin(roll);
    const R = (q: V3): V3 => {
      let [x, y, z] = q; let t = x * cr - y * sr; y = x * sr + y * cr; x = t;
      t = y * cp - z * sp; z = y * sp + z * cp; y = t;
      return [x * cy + z * sy, y, -x * sy + z * cy];
    };
    return this.add(o, (v) => ({ ...v, p: add(mul(R(v.p), s), at), n: R(v.n) }));
  }
  /** Turn the sheet over, so its lit face points the other way. */
  flip() { for (let k = 0; k < this.i.length; k += 3) { const t = this.i[k + 1]; this.i[k + 1] = this.i[k + 2]; this.i[k + 2] = t; } for (const v of this.v) v.n = mul(v.n, -1); return this; }
  /** Make every triangle's winding agree with its normals. */
  agree() {
    for (let k = 0; k < this.i.length; k += 3) { const [a, b, c] = [this.v[this.i[k]], this.v[this.i[k + 1]], this.v[this.i[k + 2]]]; if (dot(cross(sub(b.p, a.p), sub(c.p, a.p)), add(a.n, add(b.n, c.n))) < 0) { const t = this.i[k + 1]; this.i[k + 1] = this.i[k + 2]; this.i[k + 2] = t; } }
    return this;
  }
  recomputeNormals() {
    const N: V3[] = this.v.map(() => [0, 0, 0]);
    for (let k = 0; k < this.i.length; k += 3) {
      const [a, b, c] = [this.i[k], this.i[k + 1], this.i[k + 2]];
      const n = cross(sub(this.v[b].p, this.v[a].p), sub(this.v[c].p, this.v[a].p));
      for (const q of [a, b, c]) N[q] = add(N[q], n);
    }
    this.v.forEach((v, k) => (v.n = norm(N[k])));
    return this;
  }
}

export type Paint = (p: V3, n: V3, ao: number) => Partial<Vert> & { c: V3 };

/** Naive surface nets, then vertices are pulled exactly onto the surface: clean, even quads. */
export function sculpt(f: Sdf, lo: V3, hi: V3, cell: number, paint: Paint, aoScale = cell * 8, project = 4): Mesh {
  const nx = Math.ceil((hi[0] - lo[0]) / cell) + 1, ny = Math.ceil((hi[1] - lo[1]) / cell) + 1, nz = Math.ceil((hi[2] - lo[2]) / cell) + 1;
  const g = new Float32Array(nx * ny * nz), at = (x: number, y: number, z: number) => x + nx * (y + ny * z);
  for (let z = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) g[at(x, y, z)] = f(lo[0] + x * cell, lo[1] + y * cell, lo[2] + z * cell);
  const id = new Int32Array(nx * ny * nz).fill(-1), m = new Mesh();
  const E = [[0, 1], [0, 2], [0, 4], [1, 3], [1, 5], [2, 3], [2, 6], [3, 7], [4, 5], [4, 6], [5, 7], [6, 7]];
  for (let z = 0; z < nz - 1; z++) for (let y = 0; y < ny - 1; y++) for (let x = 0; x < nx - 1; x++) {
    const d: number[] = []; let neg = 0;
    for (let c = 0; c < 8; c++) { const q = g[at(x + (c & 1), y + ((c >> 1) & 1), z + (c >> 2))]; d.push(q); if (q < 0) neg++; }
    if (neg === 0 || neg === 8) continue;
    let sx = 0, sy = 0, sz = 0, n = 0;
    for (const [a, b] of E) if (d[a] < 0 !== d[b] < 0) {
      const t = d[a] / (d[a] - d[b]);
      sx += lerp(a & 1, b & 1, t); sy += lerp((a >> 1) & 1, (b >> 1) & 1, t); sz += lerp(a >> 2, b >> 2, t); n++;
    }
    let p: V3 = [lo[0] + (x + sx / n) * cell, lo[1] + (y + sy / n) * cell, lo[2] + (z + sz / n) * cell];
    for (let k = 0; k < project; k++) { const q = f(p[0], p[1], p[2]); if (Math.abs(q) < 1e-5) break; p = mad(p, gradient(f, p, cell * 0.2), -clamp(q, -cell * 0.4, cell * 0.4) * 0.8); }
    const nn = gradient(f, p, cell * 0.35), ao = occlusion(f, p, nn, aoScale);
    id[at(x, y, z)] = m.vert({ p, n: nn, ...paint(p, nn, ao) });
  }
  const q = (a: number, b: number, c: number, d: number, flip: boolean) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; flip ? m.quad(a, d, c, b) : m.quad(a, b, c, d); };
  for (let z = 1; z < nz - 1; z++) for (let y = 1; y < ny - 1; y++) for (let x = 1; x < nx - 1; x++) {
    const o = g[at(x, y, z)] < 0;
    if (o !== g[at(x + 1, y, z)] < 0) q(id[at(x, y - 1, z - 1)], id[at(x, y, z - 1)], id[at(x, y, z)], id[at(x, y - 1, z)], !o);
    if (o !== g[at(x, y + 1, z)] < 0) q(id[at(x - 1, y, z - 1)], id[at(x - 1, y, z)], id[at(x, y, z)], id[at(x, y, z - 1)], !o);
    if (o !== g[at(x, y, z + 1)] < 0) q(id[at(x - 1, y - 1, z)], id[at(x, y - 1, z)], id[at(x, y, z)], id[at(x - 1, y, z)], !o);
  }
  return m;
}

/** Parametric sheet: fn(u,v) in 0..1 -> vertex. Normals are derived from the surface. */
export function sheet(nu: number, nv: number, fn: (u: number, v: number) => Omit<Vert, 'n'> & { n?: V3 }, keepNormals = false): Mesh {
  const m = new Mesh();
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) m.vert({ n: [0, 1, 0], ...fn(i / nu, j / nv) } as Vert);
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i; m.quad(a, a + nu + 1, a + nu + 2, a + 1); }
  return keepNormals ? m : m.recomputeNormals();
}

/** Tube along a path with a radius/shape callback; closed ends. Seam vertices share normals. */
export function tube(path: V3[], radius: (t: number, a: number) => number, seg: number, paint: (t: number, a: number, p: V3) => Partial<Vert> & { c: V3 }, up: V3 = [0, 0, 1], cap = true): Mesh {
  const m = new Mesh(), n = path.length;
  for (let k = 0; k < n; k++) {
    const T = norm(sub(path[Math.min(n - 1, k + 1)], path[Math.max(0, k - 1)]));
    const X = norm(cross(up, T)), Y = cross(T, X), t = k / (n - 1);
    for (let s = 0; s <= seg; s++) {
      const a = (s / seg) * Math.PI * 2, r = radius(t, a), d = add(mul(X, Math.cos(a)), mul(Y, Math.sin(a)));
      const p = mad(path[k], d, r);
      m.vert({ p, n: d, uv: [s / seg, t], ...paint(t, a, p) });
    }
  }
  for (let k = 0; k < n - 1; k++) for (let s = 0; s < seg; s++) { const a = k * (seg + 1) + s; m.quad(a, a + 1, a + seg + 2, a + seg + 1); }
  m.recomputeNormals();
  for (let k = 0; k < n; k++) { const a = m.v[k * (seg + 1)], b = m.v[k * (seg + 1) + seg]; a.n = b.n = norm(add(a.n, b.n)); }
  if (cap) for (const k of [0, n - 1]) {
    const T = norm(k ? sub(path[k], path[k - 1]) : sub(path[0], path[1])), base = k * (seg + 1);
    const c = m.vert({ ...m.v[base], p: path[k], n: T }), ring: number[] = [];
    for (let s = 0; s <= seg; s++) ring.push(m.vert({ ...m.v[base + s], n: T }));
    for (let s = 0; s < seg; s++) k ? m.i.push(c, ring[s], ring[s + 1]) : m.i.push(c, ring[s + 1], ring[s]);
  }
  return m;
}

/** Smooth curve through points. */
export function curve(pts: V3[], n: number): V3[] {
  const out: V3[] = [], P = (i: number) => pts[clamp(i, 0, pts.length - 1)];
  for (let k = 0; k < n; k++) {
    const x = (k / (n - 1)) * (pts.length - 1), i = Math.min(Math.floor(x), pts.length - 2), t = x - i;
    const [a, b, c, d] = [P(i - 1), P(i), P(i + 1), P(i + 2)];
    out.push([0, 1, 2].map((q) => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t * t * t)) as V3);
  }
  return out;
}

// ---- binary pack ----
export class Pack {
  head: { meshes: any[]; meta: any } = { meshes: [], meta: {} };
  chunks: Buffer[] = [];
  size = 0;
  put(a: ArrayBufferView) {
    const b = Buffer.from(a.buffer, a.byteOffset, a.byteLength), o = this.size, pad = (4 - (b.length % 4)) % 4;
    this.chunks.push(b, Buffer.alloc(pad)); this.size += b.length + pad; return o;
  }
  mesh(name: string, m: Mesh, skinned = false) {
    if (!skinned) m.agree();
    const n = m.v.length, P = new Uint16Array(n * 3), N = new Int8Array(n * 3), C = new Uint16Array(n * 3), U = new Uint16Array(n * 2), M = new Uint8Array(n * 4);
    const J = new Uint16Array(n * 4), W = new Uint8Array(n * 4);
    const range = (get: (v: Vert) => number[], d: number) => { const lo = Array(d).fill(Infinity), hi = Array(d).fill(-Infinity); for (const v of m.v) get(v).forEach((x, q) => { lo[q] = Math.min(lo[q], x); hi[q] = Math.max(hi[q], x); }); return { lo, ex: hi.map((h, q) => h - lo[q] || 1) }; };
    const uv0 = [0, 0], rp = range((v) => v.p, 3), ru = range((v) => v.uv ?? uv0, 2), q16 = (a: number[], r: { lo: number[]; ex: number[] }) => a.map((x, q) => Math.round(((x - r.lo[q]) / r.ex[q]) * 65535));
    m.v.forEach((v, k) => {
      P.set(q16(v.p, rp), k * 3); N.set(v.n.map((x) => Math.round(clamp(x, -1, 1) * 127)), k * 3);
      C.set(v.c.map((x) => Math.round(clamp(x) * 65535)), k * 3); U.set(q16(v.uv ?? uv0, ru), k * 2);
      M.set((v.m ?? [0.9, 0, 0, 0]).map((x) => Math.round(clamp(x) * 255)), k * 4);
      if (skinned) {
        const s = v.j!.map((j, q) => [j, v.w![q]] as const).sort((a, b) => b[1] - a[1]).slice(0, 4), t = s.reduce((a, b) => a + b[1], 0);
        let left = 255; s.forEach(([j, w], q) => { J[k * 4 + q] = j; const x = Math.min(left, Math.round((w / t) * 255)); W[k * 4 + q] = x; left -= x; }); W[k * 4] += left;
      }
    });
    const idx = n > 65535 ? new Uint32Array(m.i) : new Uint16Array(m.i);
    const e: any = { name, rp, ru, verts: n, tris: m.i.length / 3, index: [this.put(idx), idx.length, n > 65535 ? 4 : 2], position: this.put(P), normal: this.put(N), color: this.put(C), uv: this.put(U), mat: this.put(M) };
    if (skinned) { e.skinIndex = this.put(J); e.skinWeight = this.put(W); }
    this.head.meshes.push(e);
    console.log(`  ${name.padEnd(16)} ${String(n).padStart(7)} verts ${String(m.i.length / 3).padStart(7)} tris`);
  }
  build() {
    let h = Buffer.from(JSON.stringify(this.head)); h = Buffer.concat([h, Buffer.alloc((4 - (h.length % 4)) % 4, 32)]);
    const l = Buffer.alloc(4); l.writeUInt32LE(h.length); return Buffer.concat([l, h, ...this.chunks]);
  }
}
