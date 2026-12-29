// Tileable textures, computed per pixel and written as PNG.
import { deflateSync, crc32 } from 'node:zlib';
import { clamp, lerp, smooth, rng } from './core.ts';

export function png(w: number, h: number, px: Uint8Array) {
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) { raw[y * (w * 4 + 1)] = 0; Buffer.from(px.buffer, y * w * 4, w * 4).copy(raw, y * (w * 4 + 1) + 1); }
  const chunk = (t: string, d: Buffer) => { const b = Buffer.concat([Buffer.from(t), d]), l = Buffer.alloc(4), c = Buffer.alloc(4); l.writeUInt32BE(d.length); c.writeUInt32BE(crc32(b) >>> 0); return Buffer.concat([l, b, c]); };
  const ih = Buffer.alloc(13); ih.writeUInt32BE(w, 0); ih.writeUInt32BE(h, 4); ih[8] = 8; ih[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}
/** Value noise that wraps every `per` cells. */
export function tileNoise(seed: number) {
  const r = rng(seed), T = Array.from({ length: 65536 }, () => r());
  return (x: number, y: number, per: number) => {
    const xi = Math.floor(x), yi = Math.floor(y), f = (t: number) => t * t * t * (t * (t * 6 - 15) + 10), u = f(x - xi), v = f(y - yi);
    const g = (a: number, b: number) => T[((((a % per) + per) % per) * 257 + (((b % per) + per) % per) * 7919) & 65535];
    return lerp(lerp(g(xi, yi), g(xi + 1, yi), u), lerp(g(xi, yi + 1), g(xi + 1, yi + 1), u), v);
  };
}
const fb = (n: ReturnType<typeof tileNoise>, u: number, v: number, per: number, o: number) => { let s = 0, a = 0.5, t = 0; for (let i = 0; i < o; i++) { s += a * n(u * per + i * 13, v * per + i * 7, per); t += a; a *= 0.5; per *= 2; } return s / t; };

function normals(N: number, H: Float32Array, k: number, extra: (i: number) => [number, number]) {
  const px = new Uint8Array(N * N * 4), h = (x: number, y: number) => H[((y + N) % N) * N + ((x + N) % N)];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const dx = (h(x - 1, y) - h(x + 1, y)) * k, dy = (h(x, y - 1) - h(x, y + 1)) * k, l = Math.hypot(dx, dy, 1), i = y * N + x, e = extra(i);
    px.set([(dx / l) * 127 + 128, (dy / l) * 127 + 128, clamp(e[0]) * 255, clamp(e[1]) * 255], i * 4);
  }
  return png(N, N, px);
}
export function sandTexture(N = 512) {
  const n = tileNoise(3), H = new Float32Array(N * N), r = rng(5);
  const dents = Array.from({ length: 46 }, () => ({ x: r(), y: r(), a: r() * 6.28, s: 0.02 + r() * 0.022, d: 0.35 + r() * 0.65 }));
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = x / N, v = y / N; let h = fb(n, u, v, 5, 5) * 0.8;
    const warp = fb(n, u, v, 4, 3) * 5; h += (0.5 + 0.5 * Math.sin((v * 22 + warp) * 6.2832)) * 0.13 * smooth(0.45, 0.62, fb(n, u + 0.3, v, 3, 2));
    for (const d of dents) { // soft scuffs left by feet
      let dx = u - d.x, dy = v - d.y; dx -= Math.round(dx); dy -= Math.round(dy);
      const c = Math.cos(d.a), s = Math.sin(d.a), q = Math.hypot((dx * c + dy * s) / d.s, (-dx * s + dy * c) / (d.s * 0.55));
      if (q < 2) h += d.d * (-0.34 * smooth(1.1, 0.3, q) + 0.12 * Math.exp(-((q - 1.25) ** 2) * 12));
    }
    H[y * N + x] = h;
  }
  return normals(N, H, 5.5, (i) => [H[i], r()]);
}
export function waterTexture(N = 256) {
  const n = tileNoise(8), H = new Float32Array(N * N), F = new Float32Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = x / N, v = y / N, a = fb(n, u, v, 4, 4), b = fb(n, u + 0.4, v + 0.2, 6, 3);
    H[y * N + x] = 1 - Math.abs(a * 2 - 1) * 1.1 + b * 0.5; F[y * N + x] = 1 - Math.abs(fb(n, u + 0.7, v + 0.1, 7, 3) * 2 - 1) * 3.2; // lacy foam ridges
  }
  return normals(N, H, 6, (i) => [F[i], H[i] * 0.6]);
}
export function noiseTexture(N = 256) {
  const a = tileNoise(21), b = tileNoise(22), px = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const u = x / N, v = y / N; px.set([fb(a, u, v, 4, 5) * 255, fb(b, u, v, 8, 4) * 255, fb(a, u, v, 32, 2) * 255, fb(b, u, v, 3, 3) * 255], (y * N + x) * 4); }
  return png(N, N, px);
}
/** Top-down contact shading for the beach: soft dark pools under everything that stands on it. */
export function groundShade(N: number, size: number, blobs: { x: number; z: number; r: number; k: number }[]) {
  const px = new Uint8Array(N * N * 4), o = new Float32Array(N * N).fill(1), c = (w: number) => Math.min(N - 1, Math.max(0, Math.round((w / size + 0.5) * N)));
  for (const b of blobs) { const R = b.r * 1.7; for (let y = c(b.z - R); y <= c(b.z + R); y++) for (let x = c(b.x - R); x <= c(b.x + R); x++) { const d = Math.hypot((x / N - 0.5) * size - b.x, (y / N - 0.5) * size - b.z) / b.r; if (d < 1.7) o[y * N + x] *= 1 - b.k * (1 - smooth(0.35, 1.7, d)); } }
  for (let i = 0; i < N * N; i++) px.set([o[i] * 255, 0, 0, 255], i * 4);
  return png(N, N, px);
}
