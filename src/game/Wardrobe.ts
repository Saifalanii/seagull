// What the bandit has stolen: worn on the body, held in the beak, or lying ready in the nest. Pictures only.
import * as THREE from 'three';
import type { GullRig } from '../gull/GullRig.ts';
import { NEST } from '../world/layout.ts';
import { PIECES, type Game, type Piece } from './Game.ts';

type V = [number, number, number]; interface Fit { joint: string; at: V; turn: V; size: number }
/** how the gull wears each thing: joint, place, turn, size */
export const FIT: Record<Piece, Fit> = {
  sunhat: { joint: 'head', at: [0, 0.243, 0.018], turn: [-0.16, 0, 0.05], size: 0.76 },
  necklace: { joint: 'chest', at: [0, -0.07, 0.05], turn: [0.06, 0, 0], size: 1.55 },
  beachbag: { joint: 'body', at: [0, 0.12, -0.14], turn: [-0.1, 0, 0], size: 0.86 },
};
/** how it hangs from the beak */
const HANG: Record<Piece, { at: V; turn: V; size: number }> = {
  sunhat: { at: [0, -0.02, 0.44], turn: [0.5, 0, 0], size: 0.62 }, necklace: { at: [0, -0.33, 0.26], turn: [0, 0, 0], size: 1.05 }, beachbag: { at: [0, -0.33, 0.27], turn: [0, 1.57, 0], size: 0.62 },
};
/** where the things you are not wearing lie */
const REST: Record<Piece, { at: V; turn: V; size: number }> = { sunhat: { at: [0.62, 0.17, 0.3], turn: [0.35, 0.6, -0.25], size: 0.72 }, necklace: { at: [-0.42, 0.14, 0.6], turn: [-1.35, 0.3, 0], size: 1 }, beachbag: { at: [-0.72, 0.1, -0.12], turn: [0, 0.5, 0.08], size: 0.72 } };
/** the one thing it lets you do */
export const POWER: Partial<Record<Piece, string>> = { sunhat: 'Sit still and nobody sees you' };

export class Wardrobe {
  private worn = {} as Record<Piece, THREE.Mesh>; private spare = {} as Record<Piece, THREE.Mesh>; private pop = {} as Record<Piece, number>; private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private e = new THREE.Euler(); private s = new THREE.Vector3(); private a = new THREE.Vector3(); private swing = 0; private sv = 0;
  private readonly game: Game;
  constructor(scene: THREE.Scene, game: Game, geo: Record<string, THREE.BufferGeometry>, mat: THREE.Material) {
    this.game = game; for (const k of PIECES) { this.pop[k] = 1; const w = (this.worn[k] = new THREE.Mesh(geo[k], mat)); w.matrixAutoUpdate = w.visible = false; w.layers.enable(1); w.receiveShadow = true; w.frustumCulled = false; const r = REST[k], s = (this.spare[k] = new THREE.Mesh(geo[k], mat)); s.position.set(NEST.x + r.at[0], NEST.y + r.at[1], NEST.z + r.at[2]); s.rotation.set(...r.turn); s.scale.setScalar(r.size); s.visible = false; s.layers.enable(2); s.receiveShadow = true; scene.add(w, s); }
  }
  /** something was just put on */ put(k: Piece) { this.pop[k] = 0; }
  update(dt: number, rig: GullRig, accel: number) {
    const g = this.game; this.sv += (-60 * this.swing - 7 * this.sv - accel * 0.5) * dt; this.swing = Math.max(-0.5, Math.min(0.5, this.swing + this.sv * dt));
    for (const k of PIECES) { const on = g.wear.includes(k), w = this.worn[k], f = FIT[k]; w.visible = on; this.spare[k].visible = g.own.includes(k) && !on; if (!on) continue;
      const p = (this.pop[k] = Math.min(1, this.pop[k] + dt * 3.2)), b = p < 1 ? 1 + Math.sin(p * Math.PI * 2.5) * 0.28 * (1 - p) : 1; w.matrix.copy(rig.jointMatrix(f.joint)).multiply(this.m.compose(this.a.fromArray(f.at).setY(f.at[1] + (1 - p) * (1 - p) * 0.35), this.q.setFromEuler(this.e.set(f.turn[0] + (k === 'necklace' ? this.swing * 0.4 : 0), f.turn[1], f.turn[2])), this.s.setScalar(f.size * b))); w.matrixWorldNeedsUpdate = true; }
    const B = g.beak; B.visible = g.beakShown; if (!B.visible) return; const k = g.bag[0], h = k && !g.snacking ? HANG[k] : null; B.position.set(0, h ? 0 : -0.03, h ? 0.27 : 0.27).applyMatrix4(rig.headMatrix()); const yaw = rig.mesh.rotation.y;
    if (h) { B.position.set(0, 0, h.at[2]).applyMatrix4(rig.headMatrix()); B.position.y += h.at[1] * 0.66; B.rotation.set(h.turn[0] + this.swing, yaw + h.turn[1], h.turn[2], 'YXZ'); B.scale.setScalar(h.size * 0.8); } else { B.rotation.set(0, yaw + 1.57, 0, 'YXZ'); B.scale.setScalar(0.85); }
  }
}
