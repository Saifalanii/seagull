import * as THREE from 'three';
import { HJOINTS, HI, ARM_DROP } from './rig.ts';
const { Quaternion: Q4, Vector3: V } = THREE;
/** Channels an animator can drive. Radians; positive pitch leans forward, positive swing goes forward. */
export class HPose {
  x = 0; y = 0; z = 0; pitch = 0; roll = 0; yaw = 0; spine = 0; twist = 0; side = 0; chest = 0; neck = 0; head = 0; headYaw = 0; headRoll = 0;
  mouth = 0; lid = -0.5; brow = 0; scowl = -0.2; gazeX = 0; gazeY = 0;
  raiseL = 0.16; swingL = 0.04; turnL = 0; elbowL = 0.22; wristL = 0; raiseR = 0.16; swingR = 0.04; turnR = 0; elbowR = 0.22; wristR = 0;
  /** 1 = feet follow the targets below; 0 = joint angles */
  ik = 1; footLx = 0; footLy = 0; footLz = 0; footLp = 0; footRx = 0; footRy = 0; footRz = 0; footRp = 0;
  legL = 0; outL = 0.04; kneeL = 0; ankleL = 0; legR = 0; outR = 0.04; kneeR = 0; ankleR = 0;
}
export type HChannel = keyof HPose;
export const HCHANNELS = Object.keys(new HPose()) as HChannel[];
const X = new V(1, 0, 0), Z = new V(0, 0, 1);
const a = new V(), b = new V(), c = new V(), d = new V(), q = new Q4(), q2 = new Q4(), q3 = new Q4(), e = new THREE.Euler();
const cl = (x: number, l = 0, h = 1) => Math.min(h, Math.max(l, x));

export class HumanRig {
  readonly mesh: THREE.SkinnedMesh; readonly pose = new HPose(); splat = 0;
  private full: THREE.BufferGeometry; private lean?: THREE.BufferGeometry; readonly bones: THREE.Bone[]; private rest: THREE.Vector3[];
  constructor(geometry: THREE.BufferGeometry, material: THREE.Material, shade?: THREE.BufferGeometry) {
    this.full = geometry; this.lean = shade;
    this.bones = HJOINTS.map(() => new THREE.Bone());
    this.rest = HJOINTS.map((j) => new V(...j.at).sub(j.parent >= 0 ? new V(...HJOINTS[j.parent].at) : new V()));
    this.mesh = new THREE.SkinnedMesh(geometry, material);
    HJOINTS.forEach((j, i) => { this.bones[i].position.copy(this.rest[i]); (j.parent >= 0 ? this.bones[j.parent] : this.mesh).add(this.bones[i]); });
    this.mesh.updateMatrixWorld(true); this.mesh.bind(new THREE.Skeleton(this.bones)); this.mesh.frustumCulled = true; this.mesh.boundingSphere = new THREE.Sphere(new V(0, 0.9, 0), 1.5); this.apply();
    // a leaner body casts the shadow
    if (shade) { const s = new THREE.SkinnedMesh(shade, material); s.bind(this.mesh.skeleton, this.mesh.bindMatrix); s.layers.set(2); s.boundingSphere = this.mesh.boundingSphere; this.mesh.add(s); } else this.mesh.layers.enable(2);
  }
  /** People far down the beach are drawn with the lean body; nobody can tell from there. */
  far(d: number) { const g = this.mesh.geometry; if (this.lean) { if (d > 24 && g === this.full) this.mesh.geometry = this.lean; else if (d < 22 && g !== this.full) this.mesh.geometry = this.full; } }
  bone(n: string) { return this.bones[HI[n]]; }
  private rot(n: string, pitch: number, yaw = 0, roll = 0) { this.bones[HI[n]].quaternion.setFromEuler(e.set(pitch, yaw, roll, 'YXZ')); }
  apply() {
    const p = this.pose, B = (n: string) => this.bones[HI[n]], hips = B('hips');
    hips.position.copy(this.rest[0]).add(a.set(p.x, p.y, p.z)); this.rot('hips', p.pitch, p.yaw, p.roll);
    this.rot('spine', p.spine * 0.5, p.twist * 0.45, p.side * 0.5); this.rot('chest', p.spine * 0.5 + p.chest, p.twist * 0.55, p.side * 0.5);
    this.rot('neck', p.neck + p.head * 0.35, p.headYaw * 0.4, p.headRoll * 0.4); this.rot('head', p.head * 0.65, p.headYaw * 0.6, p.headRoll * 0.6);
    const m = B('mouth'); m.scale.set(0.3 + 0.7 * Math.min(1, p.mouth * 1.6), Math.max(0.02, p.mouth), p.mouth > 0.03 ? 0.35 + 0.65 * Math.min(1, p.mouth * 2) : 0.02); m.position.z = this.rest[HI.mouth].z - (1 - Math.min(1, p.mouth * 4)) * 0.05;
    const k = this.splat; B('splat').scale.setScalar(Math.max(0.001, k)); B('splat').position.copy(this.rest[HI.splat]).add(a.set(0, (1 - k) * -0.05, (1 - k) * -0.06));
    for (const s of [1, -1] as const) {
      const S = s > 0 ? 'L' : 'R', g = (n: string) => p[(n + S) as HChannel];
      this.rot('eye' + S, -p.gazeY, p.gazeX); this.rot('lid' + S, p.lid, 0, -s * p.scowl * 0.35);
      this.rot('brow' + S, 0, 0, s * p.scowl * 0.7); B('brow' + S).position.y = this.rest[HI['brow' + S]].y + p.brow * 0.02 - p.scowl * 0.008;
      // arms: measured from hanging at the side
      const D = a.set(Math.cos(ARM_DROP) * s, -Math.sin(ARM_DROP), 0), hinge = b.copy(D).cross(Z);
      B('arm' + S).quaternion.setFromAxisAngle(X, -g('swing')).multiply(q.setFromAxisAngle(Z, s * (g('raise') - (Math.PI / 2 - ARM_DROP)))).multiply(q2.setFromAxisAngle(D, s * g('turn')));
      B('fore' + S).quaternion.setFromAxisAngle(hinge, g('elbow')); B('hand' + S).quaternion.setFromAxisAngle(Z, -s * g('wrist'));
      // legs: joint angles, or solved so the foot lands where it is told
      const leg = B('leg' + S), shin = B('shin' + S), foot = B('foot' + S), r1 = this.rest[HI['shin' + S]], r2 = this.rest[HI['foot' + S]], F = HJOINTS[HI['foot' + S]].at;
      leg.quaternion.setFromAxisAngle(X, -g('leg')).multiply(q.setFromAxisAngle(Z, s * g('out'))); shin.quaternion.setFromAxisAngle(X, g('knee')); foot.quaternion.setFromAxisAngle(X, -g('ankle'));
      if (p.ik > 0.001) {
        const inv = q3.copy(hips.quaternion).invert(), L1 = r1.length(), L2 = r2.length();
        const t = c.set(F[0] + (p as any)[`foot${S}x`], F[1] + (p as any)[`foot${S}y`], F[2] + (p as any)[`foot${S}z`]).sub(hips.position).applyQuaternion(inv).sub(this.rest[HI['leg' + S]]);
        let len = t.length(); const max = (L1 + L2) * 0.998; if (len > max) { t.multiplyScalar(max / len); len = max; }
        const dir = d.copy(t).normalize(), fw = a.set(s * 0.12, 0, 1).addScaledVector(dir, -(s * 0.12 * dir.x + dir.z)).normalize(), co = cl((L1 * L1 + len * len - L2 * L2) / (2 * L1 * len), -1, 1), si = Math.sqrt(1 - co * co);
        const knee = b.copy(dir).multiplyScalar(co * L1).addScaledVector(fw, si * L1), u = new V().copy(r1).normalize(), w = new V().copy(knee).normalize();
        const ql = new Q4().setFromUnitVectors(u, w), qs = new Q4().setFromUnitVectors(u.copy(r2).normalize(), w.copy(t).sub(knee).normalize()), li = ql.clone().invert();
        const ws = qs.clone(); qs.premultiply(li); const qf = new Q4().copy(ws).premultiply(hips.quaternion).invert().multiply(q.setFromEuler(e.set((p as any)[`foot${S}p`], s * 0.14, 0, 'YXZ')));
        leg.quaternion.slerp(ql, p.ik); shin.quaternion.slerp(qs, p.ik); foot.quaternion.slerp(qf, p.ik);
      }
    }
  }
}

/** Skin, cloth and hair in one material. Stripes and hems are drawn from exact garment coordinates, so they stay razor sharp. */
export const PEOPLE_COLOR = /* glsl */ `
  float garment = floor(vMat.z * 8.0 + 0.5), aoK = mix(0.5, 1.0, vMat.y), gx = vUvD.x, gy = vUvD.y, aa = fwidth(gy) + 1e-5, trim = 0.0; vec3 tc = vec3(1.0, 0.92, 0.78);
  #define BAND(c, w) (1.0 - smoothstep(w - aa, w + aa, abs(gy - (c))))
  if (garment > 0.5 && garment < 1.5) { trim = BAND(1.135, 0.034); tc = vec3(0.81, 0.055, 0.03); }
  else if (garment > 1.5 && garment < 2.5) trim = max(max(BAND(1.08, 0.019), BAND(1.0, 0.019)), max(BAND(0.92, 0.019), BAND(0.84, 0.019)));
  else if (garment > 2.5 && garment < 3.5) trim = 1.0 - smoothstep(1.106 - aa, 1.106 + aa, gy);
  else if (garment > 3.5 && garment < 4.5) { float ax = fwidth(gx) + 1e-5; trim = max(1.0 - smoothstep(0.03 - aa, 0.03 + aa, gy), 1.0 - smoothstep(0.02 - ax, 0.02 + ax, abs(gx + 0.005))); }
  else if (garment > 4.5 && garment < 5.5) { vec2 q = vec2(gx, gy) * 14.0; q.x += 0.5 * floor(q.y); float r = length(fract(q) - 0.5), ar = aa * 14.0; trim = 1.0 - smoothstep(0.26 - ar, 0.26 + ar, r); tc = vec3(1.0, 0.64, 0.13); }
  else if (garment > 5.5) { float r = length(vec2(gx, gy * 1.1)), ar = fwidth(r); trim = 1.0 - smoothstep(0.027 - ar, 0.027 + ar, r); }
  diffuseColor.rgb = mix(diffuseColor.rgb, tc * aoK, trim);`;
