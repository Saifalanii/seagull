import * as THREE from 'three';

export interface Baked { geometry: Record<string, THREE.BufferGeometry>; meta: any }

/** Files store 16-bit offsets inside each mesh's bounds; expand them to real units. */
function unpack(a: Uint16Array, r: { lo: number[]; ex: number[] }) { const d = r.lo.length, o = new Float32Array(a.length); for (let i = 0; i < a.length; i++) { const q = i % d; o[i] = r.lo[q] + (a[i] / 65535) * r.ex[q]; } return o; }
/** GPUs want 4-byte aligned attributes. */
function pad4<T extends Int8Array | Uint16Array>(a: T, o: T) { for (let i = 0, n = a.length / 3; i < n; i++) { o[i * 4] = a[i * 3]; o[i * 4 + 1] = a[i * 3 + 1]; o[i * 4 + 2] = a[i * 3 + 2]; } return o; }

/** Loads a file written by tools/forge. */
export async function loadBaked(url: string): Promise<Baked> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Could not load ${url} (${res.status})`);
  const buf = await res.arrayBuffer();
  const hl = new DataView(buf).getUint32(0, true), base = 4 + hl;
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, hl)));
  const geometry: Baked['geometry'] = {};
  for (const m of head.meshes) {
    const g = new THREE.BufferGeometry(), n = m.verts;
    const [io, ic, ib] = m.index;
    g.setIndex(new THREE.BufferAttribute(ib === 4 ? new Uint32Array(buf, base + io, ic) : new Uint16Array(buf, base + io, ic), 1));
    g.setAttribute('position', new THREE.BufferAttribute(unpack(new Uint16Array(buf, base + m.position, n * 3), m.rp), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(pad4(new Int8Array(buf, base + m.normal, n * 3), new Int8Array(n * 4)), 4, true));
    g.setAttribute('color', new THREE.BufferAttribute(pad4(new Uint16Array(buf, base + m.color, n * 3), new Uint16Array(n * 4).fill(65535)), 4, true));
    g.setAttribute('uv', new THREE.BufferAttribute(unpack(new Uint16Array(buf, base + m.uv, n * 2), m.ru), 2));
    g.setAttribute('mat', new THREE.BufferAttribute(new Uint8Array(buf, base + m.mat, n * 4), 4, true));
    if (m.skinIndex !== undefined) {
      g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint16Array(buf, base + m.skinIndex, n * 4), 4));
      g.setAttribute('skinWeight', new THREE.BufferAttribute(new Uint8Array(buf, base + m.skinWeight, n * 4), 4, true));
    }
    g.computeBoundingSphere();
    geometry[m.name] = g;
  }
  return { geometry, meta: head.meta };
}
