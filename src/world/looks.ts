import * as THREE from 'three';
import { shared, SUN_DIR, SUN_COLOR, FOG_COLOR } from '../core/materials.ts';

/** The same beach at seven moments. Everything here is a number or a colour, so changing it costs nothing to draw. */
export type Look = 'morning' | 'siesta' | 'lost' | 'mist' | 'storm' | 'night' | 'feast';
type C = [number, number, number];
interface Light { dir: C; sun: string; power: number; env: number; low: C; mid: C; top: C; glow: C; glowK: number; halo: C; disc: C; fog: string; near: number; far: number; sea: C; farSea: C; farSun: C; cloud: C; stars: number; gust: number; rain: number; night: number; mist: number; bounce: C }
const BASE: Light = { dir: [-0.62, 0.6, 0.42], sun: '#FFE3B8', power: 3.4, env: 0.82, low: [0.76, 0.87, 0.86], mid: [0.3, 0.62, 0.82], top: [0.095, 0.39, 0.74], glow: [1, 0.85, 0.63], glowK: 1, halo: [1, 0.76, 0.44], disc: [3, 2.79, 2.34], fog: '#D8E6E4', near: 40, far: 420, sea: [1, 1, 1], farSea: [0.62, 0.78, 0.8], farSun: [0.9, 0.85, 0.72], cloud: [1, 1, 1], stars: 0, gust: 1, rain: 0, night: 0, mist: 0, bounce: [0.9, 0.63, 0.44] };
export const LOOKS: Record<Look, Light> = {
  morning: BASE,
  siesta: { ...BASE, dir: [-0.3, 0.92, 0.25], sun: '#FFF4DA', power: 4.3, env: 1, low: [0.96, 0.9, 0.74], mid: [0.5, 0.74, 0.8], top: [0.17, 0.5, 0.74], glow: [1, 0.92, 0.7], fog: '#F1E6CC', near: 25, far: 230, farSea: [0.86, 0.87, 0.76], sea: [1.05, 1.08, 1], cloud: [1.03, 1, 0.92], gust: 0.45 },
  lost: { ...BASE, dir: [-0.5, 0.3, -0.62], sun: '#FFB679', power: 3.1, env: 0.85, low: [1, 0.56, 0.34], mid: [0.85, 0.47, 0.5], top: [0.27, 0.27, 0.56], glow: [1, 0.62, 0.26], glowK: 1.35, halo: [1.3, 0.62, 0.22], disc: [4, 2.2, 0.9], fog: '#F0B797', near: 35, far: 330, sea: [0.95, 0.62, 0.66], farSea: [0.92, 0.55, 0.47], farSun: [1.15, 0.68, 0.36], cloud: [1.08, 0.7, 0.62], bounce: [0.86, 0.56, 0.42] },
  mist: { ...BASE, sun: '#FFF4DE', power: 1.15, env: 1, low: [0.8, 0.86, 0.87], mid: [0.8, 0.86, 0.87], top: [0.74, 0.82, 0.86], glowK: 0, halo: [0.12, 0.1, 0.07], disc: [0.1, 0.1, 0.08], fog: '#DCE6E6', near: 3, far: 27, sea: [0.9, 0.95, 0.95], farSea: [0.8, 0.86, 0.87], farSun: [0.8, 0.86, 0.87], gust: 0.4, mist: 1 },
  storm: { ...BASE, sun: '#D5E2EE', power: 1.25, env: 0.95, low: [0.56, 0.62, 0.64], mid: [0.36, 0.43, 0.48], top: [0.18, 0.23, 0.29], glow: [0.7, 0.72, 0.66], glowK: 0.5, halo: [0.1, 0.1, 0.1], disc: [0, 0, 0], fog: '#8E9BA0', near: 14, far: 170, sea: [0.52, 0.63, 0.68], farSea: [0.46, 0.53, 0.56], farSun: [0.52, 0.56, 0.56], cloud: [0.44, 0.5, 0.56], gust: 3, rain: 1, bounce: [0.5, 0.45, 0.4] },
  night: { ...BASE, dir: [-0.52, 0.62, -0.5], sun: '#8FB0FF', power: 1.0, env: 1.25, low: [0.13, 0.21, 0.36], mid: [0.05, 0.1, 0.23], top: [0.015, 0.035, 0.11], glow: [0.18, 0.26, 0.4], glowK: 0.8, halo: [0.24, 0.3, 0.42], disc: [2.4, 2.5, 2.4], fog: '#1B2B47', near: 18, far: 190, sea: [0.13, 0.2, 0.32], farSea: [0.09, 0.15, 0.27], farSun: [0.24, 0.32, 0.48], cloud: [0.16, 0.21, 0.33], stars: 1, gust: 0.6, night: 1, bounce: [0.1, 0.11, 0.17] },
  feast: { ...BASE, dir: [-0.72, 0.4, 0.34], sun: '#FFC98C', power: 3.7, env: 0.85, low: [1, 0.8, 0.66], mid: [0.62, 0.66, 0.84], top: [0.26, 0.4, 0.76], glow: [1, 0.74, 0.46], glowK: 1.2, halo: [1.1, 0.7, 0.34], fog: '#F3D3B8', near: 40, far: 380, sea: [1, 0.92, 0.94], farSea: [0.9, 0.76, 0.7], farSun: [1.1, 0.82, 0.56], cloud: [1.08, 0.9, 0.84], gust: 1.3 },
};
const v3 = () => ({ value: new THREE.Vector3() });
/** shared by the sky, its reflections and the sea */
export const SKY = { sun: { value: SUN_DIR }, uLow: v3(), uMid: v3(), uTop: v3(), uGlow: v3(), uGlowK: { value: 1 }, uHalo: v3(), uDisc: v3(), uBounce: v3(), uStars: { value: 0 }, uSea: v3(), uFarSea: v3(), uFarSun: v3(), uCloud: v3(), uMist: { value: new THREE.Vector2() } };
export function setSky(k: Look): Light {
  const l = LOOKS[k], s = SKY; SUN_DIR.set(...l.dir).normalize(); SUN_COLOR.set(l.sun); FOG_COLOR.set(l.fog);
  s.uLow.value.set(...l.low); s.uMid.value.set(...l.mid); s.uTop.value.set(...l.top); s.uGlow.value.set(...l.glow); s.uGlowK.value = l.glowK; s.uHalo.value.set(...l.halo); s.uDisc.value.set(...l.disc); s.uBounce.value.set(...l.bounce); s.uStars.value = l.stars; s.uSea.value.set(...l.sea); s.uFarSea.value.set(...l.farSea); s.uFarSun.value.set(...l.farSun); s.uCloud.value.set(...l.cloud); s.uMist.value.set(l.near, l.mist ? l.far : 1e6);
  shared.uGust.value = l.gust; shared.uNight.value = l.night; return l;
}
setSky('morning');
