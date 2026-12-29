import * as THREE from 'three';
import { JOINTS, JI, FEATHERS, ARM, TAIL_FEATHERS, TAIL_BASE, WING_BASE, BONES_PER_WING, BONE_COUNT, EYE_YAW } from './rig.ts';
import { surface } from '../core/materials.ts';

const { Matrix4: M4, Quaternion: Q4, Vector3: V } = THREE;
type Q = THREE.Quaternion; type Vec = THREE.Vector3; type M = THREE.Matrix4;

/** Every channel the animator can drive. Angles are radians. */
export class Pose {
  bodyY = 0; bodyZ = 0; bodyX = 0; pitch = 0; roll = 0; yaw = 0; squash = 0;
  chest = 0; neck1 = 0; neck2 = 0; neckYaw = 0; neckRoll = 0; head = 0; headYaw = 0; headRoll = 0;
  jaw = 0; lidU = 0.35; lidD = 0.5; brow = 0.15; gazeX = 0; gazeY = 0;
  tail = 0; tailYaw = 0; tailRoll = 0; tailSpread = 0.16;
  foldL = 1; flapL = 0; elbowL = 0; wristL = 0; sweepL = 0; twistL = 0; flexL = 0;
  foldR = 1; flapR = 0; elbowR = 0; wristR = 0; sweepR = 0; twistR = 0; flexR = 0;
  ruffle = 0;
  /** feet: model-space offsets from the rest stance; tuck pulls them up into the belly */
  footLx = 0; footLy = 0; footLz = 0; footLp = 0; toeL = 0; tuckL = 0;
  footRx = 0; footRy = 0; footRz = 0; footRp = 0; toeR = 0; tuckR = 0;
}
export type Channel = keyof Pose;
export const CHANNELS = Object.keys(new Pose()) as Channel[];

const REST_SWEEP = [0.2, -0.3, 0.16]; // absolute sweep of upper arm, forearm and hand: the gull's M shape
const X = new V(1, 0, 0), Y = new V(0, 1, 0), Z = new V(0, 0, 1), ONE = new V(1, 1, 1);
const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export class GullRig {
  readonly mesh: THREE.SkinnedMesh;
  readonly pose = new Pose();
  /** joint transforms in model space */
  readonly joints: M[] = JOINTS.map(() => new M4());
  private bones: THREE.Bone[] = [];
  private folded: { root: Vec; mid: Vec; q0: Q; q1: Q }[];
  private offsets = JOINTS.map((j) => new V(...j.at).sub(j.parent >= 0 ? new V(...JOINTS[j.parent].at) : new V()));
  private t = { m: new M4(), m2: new M4(), q: new Q4(), q2: new Q4(), q3: new Q4(), v: new V(), v2: new V(), v3: new V(), a: new V(), b: new V(), c: new V() };
  private seg = [0, 1, 2].map(() => ({ q: new Q4(), flat: new Q4(), p: new V(), ax: new V() }));

  constructor(geometry: THREE.BufferGeometry, fold: { root: number[]; mid: number[]; tip: number[]; n0: number[]; n1: number[] }[], shade?: THREE.BufferGeometry) {
    const inv: M[] = [];
    for (let i = 0; i < BONE_COUNT; i++) { const b = new THREE.Bone(); b.matrixAutoUpdate = b.matrixWorldAutoUpdate = false; this.bones.push(b); inv.push(new M4()); }
    JOINTS.forEach((j, i) => inv[i].makeTranslation(-j.at[0], -j.at[1], -j.at[2]));
    for (let s = 0; s < 2; s++) { let b = WING_BASE + s * BONES_PER_WING; for (const f of FEATHERS) { if (f.bones === 2) inv[b + 1].makeTranslation(0, 0, -f.len / 2); b += f.bones; } }
    const frame = (z: Vec, n: Vec) => { const zz = z.clone().normalize(), x = n.clone().cross(zz).normalize(), y = zz.clone().cross(x); return new Q4().setFromRotationMatrix(new M4().makeBasis(x, y, zz)); };
    this.folded = fold.map((f, i) => {
      const r = new V(...f.root), m = new V(...f.mid), t = new V(...f.tip);
      const q0 = frame(m.clone().sub(r), new V(...f.n0)), q1 = frame(t.clone().sub(m), new V(...f.n1));
      if (FEATHERS[i].bones === 1) { const q = frame(t.clone().sub(r), new V(...f.n0).add(new V(...f.n1))); q0.copy(q); q1.copy(q); }
      const roll = new Q4().setFromAxisAngle(Z, 0.1); q0.multiply(roll); q1.multiply(roll);
      return { root: r, mid: r.clone().addScaledVector(Z.clone().applyQuaternion(q0), FEATHERS[i].len / 2), q0, q1 };
    });
    const mat = surface({
      name: 'gull', side: THREE.DoubleSide,
      fragmentPars: `
        float barb(vec2 u) { float w = fwidth(u.y) + fwidth(u.x); return sin((u.y - abs(u.x) * 0.9) * 9.0) * clamp(1.0 - w * 2.2, 0.0, 1.0); }`,
      color: `
        float glint = step(0.95, vMat.y);
        float down = step(0.15, vMat.y) * (1.0 - glint);
        diffuseColor.rgb *= 1.0 + step(0.38, vMat.y) * down * 0.05 * barb(vUvD);`,
      emissive: `
        totalEmissiveRadiance += glint * vec3(1.6);
        float rim = pow(1.0 - saturate(dot(normalize(vViewPosition), normal)), 3.0);
        totalEmissiveRadiance += down * rim * vec3(0.16, 0.21, 0.25) * (0.35 + 0.65 * diffuseColor.rgb);`,
    });
    this.mesh = new THREE.SkinnedMesh(geometry, mat);
    this.mesh.bindMode = THREE.DetachedBindMode;
    this.mesh.bind(new THREE.Skeleton(this.bones, inv), new M4());
    this.mesh.frustumCulled = false;
    this.mesh.name = 'gull';
    if (shade) { const s = new THREE.SkinnedMesh(shade, mat); s.bindMode = THREE.DetachedBindMode; s.bind(this.mesh.skeleton, new M4()); s.frustumCulled = false; s.layers.set(1); this.mesh.add(s); } else this.mesh.layers.enable(1);
    this.apply();
  }

  private joint(name: string, q: Q | null, dx = 0, dy = 0, dz = 0) {
    const i = JI[name], j = JOINTS[i], o = this.offsets[i], m = this.joints[i];
    this.t.m.compose(this.t.v.set(o.x + dx, o.y + dy, o.z + dz), q ?? this.t.q.identity(), ONE);
    j.parent >= 0 ? m.multiplyMatrices(this.joints[j.parent], this.t.m) : m.copy(this.t.m);
    return m;
  }
  private euler = new THREE.Euler();
  private rot(pitchUp: number, yaw = 0, roll = 0, out = this.t.q2) { return out.setFromEuler(this.euler.set(-pitchUp, yaw, roll, 'YXZ')); }

  /** Turns the current pose into bone matrices. */
  apply() {
    const p = this.pose, B = this.bones, t = this.t;
    this.joint('root', null);
    this.joint('body', this.rot(p.pitch, p.yaw, p.roll), p.bodyX, p.bodyY, p.bodyZ);
    if (p.squash) this.joints[JI.body].scale(t.v.set(1 + p.squash * 0.5, 1 - p.squash, 1 + p.squash * 0.5));
    this.joint('chest', this.rot(p.chest));
    this.joint('neck1', this.rot(p.neck1, p.neckYaw * 0.4, p.neckRoll * 0.5));
    this.joint('neck2', this.rot(p.neck2, p.neckYaw * 0.6, p.neckRoll * 0.5));
    this.joint('head', this.rot(p.head, p.headYaw, p.headRoll));
    this.joint('jaw', this.rot(-p.jaw));
    this.joint('tail', this.rot(-p.tail, p.tailYaw, p.tailRoll));
    for (const s of [1, -1]) {
      const S = s > 0 ? 'L' : 'R', g = this.rot(p.gazeY, p.gazeX - s * 0.16);
      this.joint('eye' + S, g);
      const ax = t.a.set(Math.cos(EYE_YAW * s), 0, -Math.sin(EYE_YAW * s)), out = t.b.set(Math.sin(EYE_YAW * s), 0, Math.cos(EYE_YAW * s));
      // the scowl: lids tilt down towards the beak
      t.q3.setFromAxisAngle(out, s * (0.1 + p.brow * 0.55));
      this.joint('lidU' + S, t.q2.setFromAxisAngle(ax, -p.lidU).premultiply(t.q3));
      t.q3.setFromAxisAngle(out, s * -0.05);
      this.joint('lidD' + S, t.q2.setFromAxisAngle(ax, p.lidD).premultiply(t.q3));
      this.joint('brow' + S, t.q2.setFromAxisAngle(Z, s * p.brow * 0.9), 0, 0.012 - p.brow * 0.035 + Math.max(0, p.lidU - 0.5) * 0.025, 0);
      this.leg(S, s);
      this.wing(S, s);
    }
    for (let i = 0; i < JOINTS.length; i++) B[i].matrixWorld.copy(this.joints[i]);
    const tail = this.joints[JI.tail], tp = JOINTS[JI.tail].at, mid = (TAIL_FEATHERS - 1) / 2;
    for (let k = 0; k < TAIL_FEATHERS; k++) {
      const u = (k - mid) / mid;
      t.q.setFromAxisAngle(Y, Math.PI + u * (0.1 + p.tailSpread)); t.q2.setFromAxisAngle(Z, u * -0.12 + 0.06); t.q.multiply(t.q2);
      t.m.compose(t.v.set(-u * 0.028, 0.588 - tp[1] - Math.abs(u) * 0.014 + k * 0.0006, -0.475 - tp[2] + Math.abs(u) * 0.02), t.q, ONE);
      B[TAIL_BASE + k].matrixWorld.multiplyMatrices(tail, t.m);
    }
  }

  private leg(S: 'L' | 'R', s: number) {
    const p = this.pose, t = this.t, ti = JI['thigh' + S], si = JI['shank' + S], fi = JI['foot' + S];
    const hipR = JOINTS[ti].at, ankR = JOINTS[si].at, footR = JOINTS[fi].at, body = this.joints[JI.body], tuck = p[('tuck' + S) as Channel];
    const hip = t.a.set(hipR[0], hipR[1] - 0.54, hipR[2] + 0.05).applyMatrix4(body);
    const foot = t.b.set(footR[0] + p[('foot' + S + 'x') as Channel], footR[1] + p[('foot' + S + 'y') as Channel], footR[2] + p[('foot' + S + 'z') as Channel]);
    if (tuck > 0) foot.lerp(t.v.set(0.075 * s, -0.155, -0.25).applyMatrix4(body), tuck);
    const L1 = Math.hypot(hipR[1] - ankR[1], hipR[2] - ankR[2]), L2 = Math.hypot(ankR[1] - footR[1], ankR[2] - footR[2]);
    const d = t.c.copy(foot).sub(hip); let D = d.length(); const max = (L1 + L2) * 0.995;
    if (D > max) { d.multiplyScalar(max / D); foot.copy(hip).add(d); D = max; }
    d.normalize();
    // birds' ankles fold backwards: bend towards the tail
    const back = t.v2.set(0, 0.25, -1).transformDirection(body); back.addScaledVector(d, -back.dot(d)).normalize();
    const c = Math.min(1, Math.max(-1, (L1 * L1 + D * D - L2 * L2) / (2 * L1 * D))), h = Math.sqrt(1 - c * c) * L1;
    const ank = t.v3.copy(hip).addScaledVector(d, c * L1).addScaledVector(back, h);
    const u1 = t.v.set(ankR[0] - hipR[0], ankR[1] - hipR[1], ankR[2] - hipR[2]).normalize();
    const u2 = d.copy(ank).sub(hip).normalize();
    this.joints[ti].compose(hip, t.q.setFromUnitVectors(u1, u2), ONE);
    u1.set(footR[0] - ankR[0], footR[1] - ankR[1], footR[2] - ankR[2]).normalize(); u2.copy(foot).sub(ank).normalize();
    this.joints[si].compose(ank, t.q.setFromUnitVectors(u1, u2), ONE);
    this.rot(-p[('foot' + S + 'p') as Channel] - tuck * 2.3, s * 0.16);
    if (tuck > 0) { t.q.setFromRotationMatrix(body); t.q.slerp(t.q3.identity(), 1 - tuck); t.q2.premultiply(t.q); }
    this.joints[fi].compose(foot, t.q2, ONE);
    this.joint('toes' + S, this.rot(-p[('toe' + S) as Channel] - tuck * 0.5));
  }

  /** Wings are solved in left-hand space; the right one is the mirror image. */
  private wing(S: 'L' | 'R', s: number) {
    const p = this.pose, t = this.t, B = this.bones, ch = (n: string) => p[(n + S) as Channel];
    const mirror = (m: M) => { const e = m.elements; if (s < 0) { e[1] *= -1; e[2] *= -1; e[4] *= -1; e[8] *= -1; e[12] *= -1; } return m; };
    const chest = mirror(t.m2.copy(this.joints[JI.chest])), body = mirror(new M4().copy(this.joints[JI.body]));
    const qc = new Q4().setFromRotationMatrix(chest), qb = new Q4().setFromRotationMatrix(body);
    const fold = ch('fold'), f = smooth(0, 1, fold), sweep = ch('sweep'), twist = ch('twist'), flex = ch('flex');
    const flap = ch('flap'), elbow = ch('elbow'), wrist = ch('wrist');
    const up = [flap, flap + elbow, flap + elbow + wrist];
    const sw = [REST_SWEEP[0] + sweep * 0.3, REST_SWEEP[1] + sweep * 0.1, REST_SWEEP[2] + sweep];
    const FY = [1.62, -1.2, 1.6], len = [ARM.upper, ARM.fore, ARM.hand];
    const at = new V(0.13 - 0.07 * f, 0.08 - 0.03 * f, 0.04 - 0.05 * f).applyMatrix4(chest);
    for (let k = 0; k < 3; k++) {
      const g = this.seg[k];
      const qs = new Q4().setFromAxisAngle(Z, up[k]).multiply(t.q.setFromAxisAngle(X, -twist * (0.5 + k * 0.35))).multiply(t.q2.setFromAxisAngle(Y, sw[k]));
      const qf = new Q4().setFromAxisAngle(Z, -0.12).multiply(t.q.setFromAxisAngle(Y, FY[k])).multiply(t.q2.setFromAxisAngle(X, k === 1 ? 1.0 : -1.0));
      g.q.copy(qc).multiply(qs.slerp(qf, f));
      g.p.copy(at); g.ax.copy(X).applyQuaternion(g.q); at.addScaledVector(g.ax, len[k]);
      g.flat.copy(g.q).multiply(t.q.setFromAxisAngle(Y, -REST_SWEEP[k]));
      const thick = 1 - f * 0.88;
      mirror(this.joints[JI[['arm', 'fore', 'hand'][k] + S]].compose(g.p, g.q, t.v.set(1, thick, thick)));
    }
    let b = WING_BASE + (s > 0 ? 0 : BONES_PER_WING);
    const q = t.q, q1 = t.q3, root = t.a, mid = t.b, dir = t.c;
    for (let i = 0; i < FEATHERS.length; i++) {
      const F = FEATHERS[i], fo = this.folded[i], k = Math.min(2, Math.floor(F.t)), fr = F.t - k, g = this.seg[k];
      // open position: rides the arm, blending across the elbow and wrist so the fan never splits
      q.copy(g.flat);
      if (fr > 0.6 && k < 2) q.slerp(this.seg[k + 1].flat, (fr - 0.6) * 1.25); else if (fr < 0.4 && k > 0) q.slerp(this.seg[k - 1].flat, (0.4 - fr) * 1.25);
      root.set(0, F.lift, -F.back).applyQuaternion(q).add(g.p).addScaledVector(g.ax, fr * len[k]);
      const A = (F.angle * Math.PI) / 180;
      q.multiply(t.q2.setFromAxisAngle(Y, Math.atan2(Math.cos(A), -Math.sin(A)))).multiply(t.q2.setFromAxisAngle(Z, (F.roll * Math.PI) / 180));
      const bend = flex * (F.row === 'primary' ? 0.35 + F.k * 0.9 : F.bones === 2 ? 0.4 : 0.12);
      q.multiply(t.q2.setFromAxisAngle(X, -bend * 0.35));
      q1.copy(q).multiply(t.q2.setFromAxisAngle(X, -bend));
      // closed position: tucked against the sculpted flank, tips last
      const w = smooth(0, 1, Math.min(1, Math.max(0, fold * 1.25 - F.k * 0.25 * (1 - fold))));
      if (w > 0) {
        const ru = p.ruffle * (0.6 + 0.4 * Math.sin(i * 2.4)) * 0.02;
        t.v.copy(fo.root).add(t.v2.set(ru, ru * 0.5, 0)); t.v.y -= 0.54; t.v.z += 0.05; t.v.applyMatrix4(body);
        root.lerp(t.v, w);
        t.q2.copy(qb).multiply(fo.q0); if (ru) t.q2.multiply(new Q4().setFromAxisAngle(X, -ru * 9)); q.slerp(t.q2, w);
        t.q2.copy(qb).multiply(fo.q1); q1.slerp(t.q2, w);
      }
      mirror(B[b].matrixWorld.compose(root, q, ONE));
      if (F.bones === 2) { dir.copy(Z).applyQuaternion(q); mid.copy(root).addScaledVector(dir, F.len / 2); mirror(B[b + 1].matrixWorld.compose(mid, q1, ONE)); }
      b += F.bones;
    }
  }

  headMatrix(out = new M4()) { return out.multiplyMatrices(this.mesh.matrixWorld, this.joints[JI.head]); }
  private jm = new M4(); jointMatrix(name: string) { return this.jm.multiplyMatrices(this.mesh.matrixWorld, this.joints[JI[name]]); }
  /** World-space position of a joint, for effects and the camera. */
  jointWorld(name: string, out: Vec) { return out.setFromMatrixPosition(this.joints[JI[name]]).applyMatrix4(this.mesh.matrixWorld); }
}
