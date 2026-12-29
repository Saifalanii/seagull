import { HPose } from './HumanRig.ts';
const TAU = Math.PI * 2, REST = new HPose();
export const cl = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const sm = (a: number, b: number, x: number) => { const t = cl((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const { sin, cos, PI } = Math;
export type Act = 'stand' | 'hips' | 'walk' | 'run' | 'throw' | 'whistle' | 'slip' | 'wipe' | 'fist' | 'grab' | 'panic' | 'lie' | 'sit' | 'lounge' | 'hold' | 'gasp' | 'search' | 'duck' | 'perch' | 'swat' | 'carry' | 'warm' | 'brace' | 'wary' | 'doze' | 'yawn' | 'holdhat' | 'puff' | 'cower';
/** Fills p with the pose for an act. t: seconds in the act, g: gait phase, v: speed. */
export function strike(p: HPose, act: Act, t: number, g: number, v: number, seed: number) {
  Object.assign(p, REST); const br = sin(t * 1.8 + seed), sway = sin(t * 0.8 + seed * 2);
  p.chest = br * 0.018; p.raiseL += br * 0.012; p.raiseR += br * 0.012;
  const gait = (run: number) => {
    const duty = 0.6 - 0.24 * run, stride = strideOf(v), reach = Math.min(0.36, (stride * duty) / 2);
    for (const s of [1, -1]) { const S = s > 0 ? 'L' : 'R', ph = (((g + (s > 0 ? 0 : 0.5)) % 1) + 1) % 1, q = p as any; let z, y = 0, r = 0;
      if (ph < duty) { const u = ph / duty; z = reach * (1 - 2 * u); r = u < 0.15 ? -(0.15 - u) * 2.2 : sm(0.55, 1, u) * 0.75; y = sm(0.6, 1, u) * 0.07; }
      else { const u = (ph - duty) / (1 - duty), k = sm(0, 1, u); z = -reach + 2 * reach * k; y = sin(PI * u) * (0.1 + 0.2 * run) + (1 - u) * 0.07; r = 0.75 * (1 - k) * (1 + 0.5 * run) - 0.33 * k; }
      q[`foot${S}z`] = z - 0.02; q[`foot${S}y`] = y; q[`foot${S}p`] = r; q[`foot${S}x`] = -s * 0.025; }
    const w = cos(g * TAU), b2 = cos(g * TAU * 2 - 0.6);
    p.y = -0.035 - run * 0.045 - b2 * (0.014 + run * 0.026); p.yaw = -w * (0.08 + run * 0.09); p.twist = w * (0.2 + run * 0.28); p.headYaw = -w * 0.08; p.roll = sin(g * TAU) * 0.035; p.side = -sin(g * TAU) * 0.05; p.pitch = 0.03 + run * 0.16; p.spine = 0.02 + run * 0.1; p.head = -run * 0.2;
    p.swingL = -w * (0.42 + run * 0.5); p.swingR = w * (0.42 + run * 0.5); p.elbowL = 0.35 + run * 1.15 + Math.max(0, -w) * 0.25; p.elbowR = 0.35 + run * 1.15 + Math.max(0, w) * 0.25; p.raiseL = p.raiseR = 0.17 + run * 0.08;
  };
  const tremble = sin(t * 24);
  switch (act) {
    case 'stand': case 'hips': case 'search': case 'hold':
      p.x = sway * 0.018; p.roll = -sway * 0.025; p.side = sway * 0.03; p.headYaw = sin(t * 0.5 + seed) * 0.35; p.y = -0.012;
      if (act === 'hips') { p.raiseL = p.raiseR = 0.72; p.swingL = p.swingR = -0.22; p.elbowL = p.elbowR = 1.75; p.turnL = p.turnR = 1.25; p.chest -= 0.06; }
      if (act === 'hold') { p.raiseR = 0.2; p.swingR = 0.55; p.elbowR = 1.75; p.turnR = 0.45; p.head = 0.08; }
      if (act === 'search') { p.raiseR = 1.25; p.swingR = 0.55; p.elbowR = 2.05; p.turnR = 0.7; p.wristR = 0.2; p.pitch = 0.08; p.headYaw = sin(t * 1.6) * 0.75; p.twist = sin(t * 1.6) * 0.3; p.scowl = 0.6; }
      break;
    case 'walk': gait(0); p.scowl = 0.4; break;
    case 'carry': gait(0.35); p.twist *= 0.3; p.raiseL = p.raiseR = 0.25; p.swingL = p.swingR = 1.15 + tremble * 0.04; p.elbowL = p.elbowR = 0.75 + tremble * 0.05; p.turnL = p.turnR = 0.35; p.scowl = -0.2; p.mouth = 0.35; p.head = -0.12; break;
    case 'run': gait(1); p.scowl = 0.9; p.mouth = 0.35; break;
    case 'panic': gait(1); p.pitch = 0.02; p.spine = -0.08; p.raiseL = 2.35 + sin(t * 13) * 0.3; p.raiseR = 2.35 + sin(t * 13 + 2) * 0.3; p.swingL = p.swingR = 0.2; p.elbowL = 0.7 + sin(t * 15) * 0.4; p.elbowR = 0.7 + sin(t * 15 + 1) * 0.4; p.mouth = 0.85 + tremble * 0.12; p.brow = 1; p.scowl = -0.6; p.lid = -0.75; p.headYaw = sin(t * 5) * 0.4; break;
    case 'throw': { // wind up for 0.62 s, let go, follow through
      const w = sm(0, 0.4, t) * (1 - sm(0.56, 0.68, t)), h = sm(0.54, 0.7, t) * (1 - sm(0.95, 1.25, t));
      p.twist = -w * 0.85 + h * 0.7; p.yaw = -w * 0.3 + h * 0.25; p.spine = -w * 0.22 + h * 0.42; p.pitch = -w * 0.1 + h * 0.12; p.side = w * 0.14;
      p.raiseR = 0.2 + w * 1.75 + h * 1.0; p.swingR = -w * 0.35 + h * 1.55; p.elbowR = 0.2 + w * 1.5 + h * 0.15; p.turnR = -w * 1.1; p.raiseL = 0.2 + w * 0.95; p.swingL = w * 1.1 - h * 0.6; p.elbowL = 0.3 + h * 0.7;
      p.footLz = 0.14 * w + 0.24 * sm(0.4, 0.58, t) * (1 - sm(1, 1.3, t)); p.footLy = w * 0.1 * (1 - sm(0.42, 0.56, t)); p.footRz = -0.16 * Math.max(w, h); p.footRp = h * 0.6; p.footRy = h * 0.05; p.y = -0.05 * (w + h); p.z = -w * 0.06 + h * 0.12;
      p.headYaw = -p.twist * 0.9 - p.yaw; p.scowl = 1; p.mouth = h * 0.8; p.head = -0.15 * w; break; }
    case 'swat': { // arm up as a warning, then down hard
      const w = sm(0, 0.2, t) * (1 - sm(0.32, 0.42, t)), h = sm(0.3, 0.42, t) * (1 - sm(0.62, 0.95, t));
      p.twist = -w * 0.5 + h * 0.6; p.yaw = -w * 0.15 + h * 0.2; p.spine = -w * 0.16 + h * 0.55; p.pitch = h * 0.24; p.raiseR = 0.25 + w * 2.0 + h * 0.5; p.swingR = w * 0.5 + h * 1.35; p.elbowR = 0.2 + w * 1.15 + h * 0.1; p.raiseL = 0.3 + w * 0.4; p.swingL = w * 0.7 - h * 0.4; p.elbowL = 0.5 + w * 0.5;
      p.footLz = 0.22 * h; p.footRz = -0.14 * Math.max(w, h); p.footRp = h * 0.4; p.y = -0.03 * w - 0.1 * h; p.head = -0.1 * w - 0.25 * h; p.scowl = 1; p.mouth = 0.3 + h * 0.5; break; }
    case 'whistle': { const k = sm(0, 0.2, t); p.raiseR = 0.35 * k; p.swingR = 1.05 * k; p.elbowR = 0.2 + 2.0 * k; p.turnR = 0.5 * k; p.raiseL = 0.15 + k * 0.5; p.swingL = k * 1.35; p.elbowL = 0.25 * (1 - k); p.spine = -0.08 * k; p.chest = 0.02 * tremble * k; p.scowl = 1; p.lid = -0.25; p.y = -0.02; p.footLz = 0.12; p.footRz = -0.12; break; }
    case 'slip': { // feet fly out, lands on his bottom, wipes his eyes, gets back up
      const f = sm(0, 0.42, t), up = sm(3.25, 3.95, t), dn = f * (1 - up), air = sin(PI * cl(t / 0.45)), wi = sm(0.95, 1.2, t) * (1 - sm(3.0, 3.3, t)), bounce = sin(PI * cl((t - 0.42) / 0.22)) * 0.07 * (t > 0.42 ? 1 : 0);
      p.ik = 1 - dn; p.y = -0.74 * dn + air * 0.22 + bounce; p.z = 0; p.pitch = -0.34 * dn - air * 0.55 + up * (1 - up) * 1.6; p.spine = 0.3 * dn * wi + 0.1 * dn; p.legL = 1.62 * dn + air * 0.35; p.legR = 1.75 * dn + air * 0.2; p.kneeL = 0.94 * dn - air * 0.6; p.kneeR = 1.22 * dn - air * 0.8; p.outL = 0.22 * dn; p.outR = 0.28 * dn; p.ankleL = p.ankleR = 0.2 * dn;
      const fl = 1 - wi; p.raiseL = 0.2 + dn * fl * (0.5 + air * 1.4); p.raiseR = 0.2 + dn * fl * (0.5 + air * 1.6); p.swingL = -0.6 * dn * fl + wi * 1.5; p.swingR = -0.6 * dn * fl + wi * 1.45; p.elbowL = 0.25 + wi * (2.1 + sin(t * 11) * 0.14); p.elbowR = 0.25 + wi * (2.1 + sin(t * 11 + PI) * 0.14); p.turnL = wi * 0.75; p.turnR = wi * 0.75;
      p.head = dn * 0.1 + wi * 0.28; p.headRoll = wi * sin(t * 5.5) * 0.12; p.headYaw = wi * sin(t * 5.5) * 0.12; p.mouth = Math.max(air, 0.25 * dn * (1 - wi)); p.lid = wi > 0.3 ? 0.35 : -0.6; p.brow = 1 - wi; p.scowl = t > 2.8 ? 1 : -0.4; p.footLx = 0.05 * up * (1 - up) * 4; break; }
    case 'wipe': { p.swingL = 1.5; p.swingR = 1.45; p.elbowL = 2.1 + sin(t * 11) * 0.14; p.elbowR = 2.1 + sin(t * 11 + PI) * 0.14; p.turnL = p.turnR = 0.75; p.spine = 0.25; p.head = 0.3; p.lid = 0.35; p.headYaw = sin(t * 5.5) * 0.12; p.y = -0.04; p.mouth = 0.2; break; }
    case 'fist': { const k = sin(t * 13); p.raiseR = 1.15; p.swingR = 0.75; p.elbowR = 1.5 + k * 0.28; p.turnR = 0.3; p.raiseL = 0.65; p.swingL = -0.2; p.elbowL = 1.7; p.turnL = 1.2; p.spine = 0.1; p.pitch = 0.05; p.mouth = 0.5 + Math.abs(sin(t * 8)) * 0.4; p.scowl = 1; p.head = -0.12 + k * 0.03; p.footLz = 0.1; p.footRz = -0.08; p.y = -0.02 + Math.abs(k) * 0.01; break; }
    case 'grab': { const k = sm(0, 0.2, t) * (1 - sm(0.45, 0.8, t)); p.pitch = 0.5 * k; p.spine = 0.6 * k; p.swingL = p.swingR = 1.35 * k + 0.05; p.raiseL = p.raiseR = 0.15 + 0.35 * (1 - sm(0.2, 0.3, t)) * k; p.elbowL = p.elbowR = 0.25; p.footLz = 0.3 * k; p.footRz = -0.2 * k; p.footRp = 0.4 * k; p.y = -0.16 * k; p.head = -0.4 * k; p.scowl = 1; p.mouth = 0.6 * k; break; }
    case 'duck': { const k = sm(0, 0.1, t); p.raiseL = p.raiseR = 0.4 + 1.9 * k; p.swingL = p.swingR = 0.35 * k; p.elbowL = p.elbowR = 1.9 * k; p.turnL = p.turnR = -1.1 * k; p.spine = 0.45 * k; p.pitch = 0.15 * k; p.y = -0.2 * k; p.head = 0.35 * k; p.lid = 0.2; p.scowl = 0.8; p.footLx = 0.06; p.footRx = -0.06; break; }
    case 'gasp': { const k = sm(0, 0.12, t); p.raiseL = p.raiseR = 0.3 + 0.35 * k; p.swingL = p.swingR = 0.75 * k; p.elbowL = p.elbowR = 2.0 * k; p.turnL = p.turnR = 0.5; p.mouth = k; p.brow = k; p.scowl = -0.7; p.lid = -0.8; p.spine = -0.12 * k; break; }
    case 'lie': { p.ik = 0; p.y = -0.72; p.pitch = -PI / 2 + 0.03; p.spine = 0.12; p.head = 0.32; p.legL = 0.02; p.legR = 0.75 + sin(t * 0.7) * 0.03; p.kneeR = 1.35 + sin(t * 0.7) * 0.03; p.ankleL = -0.5; p.outL = 0.1; p.raiseL = 0.55; p.raiseR = 0.5; p.swingL = p.swingR = 0.12; p.elbowL = 1.5; p.elbowR = 1.65; p.turnL = p.turnR = 1.15; p.lid = 0.25; p.chest += br * 0.02; p.mouth = 0.05 + 0.05 * sm(0.2, 1, br); break; }
    case 'sit': case 'wary': case 'doze': case 'yawn': { p.ik = 0; p.y = -0.72; p.pitch = -0.28; p.spine = 0.18; p.legL = 1.62; p.kneeL = 0.84; p.legR = 1.38; p.kneeR = 0.36; p.outL = p.outR = 0.14; p.ankleL = -0.2; p.ankleR = -0.1; p.raiseL = 0.28; p.swingL = -0.62; p.elbowL = 0.12; p.wristL = -0.8; p.raiseR = 0.22; p.swingR = 0.75; p.elbowR = 1.5; p.turnR = 0.4; p.headYaw = sin(t * 0.45 + seed) * 0.4; p.head = 0.05;
      if (act === 'wary') { p.pitch = -0.12; p.headYaw = 0; p.twist = 0; p.brow = 0.5; p.lid = -0.65; p.head = -0.05; }
      if (act === 'doze') { p.spine = 0.42 + br * 0.03; p.head = 0.62 + br * 0.05; p.headRoll = 0.22; p.headYaw = 0.1; p.lid = 1; p.mouth = 0.14 + br * 0.06; p.swingR = 0.5; p.elbowR = 1.1; }
      if (act === 'yawn') { const k = sm(0.1, 0.7, t) * (1 - sm(1.8, 2.3, t)); p.mouth = k; p.lid = lerp(-0.4, 0.95, k); p.head = -0.3 * k; p.spine = 0.18 - 0.25 * k; p.raiseL = lerp(0.28, 2.3, k); p.swingL = lerp(-0.62, 0.1, k); p.elbowL = lerp(0.12, 0.9, k); p.wristL = -0.8 * (1 - k); p.headYaw = 0; }
      break; }
    case 'holdhat': { p.x = sway * 0.018; p.roll = -sway * 0.025; p.y = -0.02; p.footLz = 0.06; p.footRz = -0.06; p.raiseL = 2.4; p.swingL = 0.2; p.elbowL = 1.25; p.turnL = -1.2; p.raiseR = 0.45; p.swingR = 0.25 + 0.15 * sin(t * 2.6); p.elbowR = 1.7; p.turnR = 0.5; p.scowl = 0.7; p.brow = 0.2; p.headYaw = sin(t * 1.1) * 0.5; break; }
    case 'puff': { const w = sin(t * 7); p.pitch = 0.42; p.spine = 0.5 + w * 0.05; p.chest = w * 0.05; p.y = -0.1; p.swingL = p.swingR = 0.72; p.raiseL = p.raiseR = 0.22; p.elbowL = p.elbowR = 0.3; p.head = 0.1 + w * 0.05; p.mouth = 0.45 + w * 0.2; p.lid = 0.3; p.footLx = 0.06; p.footRx = -0.06; break; }
    case 'cower': { const s = sin(t * 26) * 0.012; p.y = -0.4; p.x = s; p.pitch = 0.35; p.spine = 0.65; p.head = 0.45; p.raiseL = p.raiseR = 2.2; p.swingL = p.swingR = 0.35; p.elbowL = p.elbowR = 1.9; p.turnL = p.turnR = -1.0; p.lid = 0.8; p.brow = 0.8; p.scowl = -0.5; p.footLz = 0.1; p.footRz = -0.12; break; }
    case 'warm': { // by the fire, knees up, hands held out to it
      const rub = sm(0.55, 0.8, sin(t * 0.45 + seed * 3)); p.ik = 0; p.y = -0.72; p.pitch = -0.05; p.spine = 0.34 + br * 0.01; p.legL = 1.72; p.kneeL = 1.25; p.legR = 1.62; p.kneeR = 1.05; p.outL = p.outR = 0.2; p.ankleL = p.ankleR = -0.15; p.raiseL = p.raiseR = 0.3 - rub * 0.12; p.swingL = 1.22 - rub * 0.25; p.swingR = 1.28 - rub * 0.25; p.elbowL = 0.45 + rub * 0.75; p.elbowR = 0.4 + rub * 0.8 + rub * sin(t * 14) * 0.08; p.turnL = p.turnR = 0.15 + rub * 0.3; p.wristL = p.wristR = -0.35 * (1 - rub); p.head = -0.05; p.headYaw = sin(t * 0.4 + seed) * 0.22; break; }
    case 'brace': { // leaning into the storm, one arm in front of the face, the other hugging himself
      const g2 = sin(t * 1.3 + seed) * 0.5 + sin(t * 3.7 + seed) * 0.2; p.pitch = 0.16 + g2 * 0.07; p.spine = 0.2 + g2 * 0.05; p.y = -0.07; p.footLz = 0.16; p.footRz = -0.2; p.footLx = 0.05; p.raiseR = 1.05; p.swingR = 1.0; p.elbowR = 1.75 + g2 * 0.1; p.turnR = 0.75; p.raiseL = 0.25; p.swingL = 0.5; p.elbowL = 1.95; p.turnL = 0.95; p.head = 0.18; p.lid = 0.4; p.scowl = 0.5; p.roll = g2 * 0.03; p.side = -g2 * 0.04; break; }
    case 'perch': { // sitting up on something, having lunch
      const b2 = Math.max(0, sin(t * 2.1)); p.ik = 0; p.y = -0.72; p.pitch = -0.06; p.spine = 0.1; p.legL = 1.5; p.legR = 1.4; p.kneeL = 1.35 + sin(t * 1.7) * 0.12; p.kneeR = 1.2 - sin(t * 1.7) * 0.12; p.outL = p.outR = 0.12; p.raiseL = 0.35; p.swingL = -0.35; p.elbowL = 0.15; p.raiseR = 0.3; p.swingR = 0.75 + b2 * 0.45; p.elbowR = 1.75 + b2 * 0.35; p.turnR = 0.45; p.head = 0.05 + b2 * 0.08; p.headYaw = sin(t * 0.6) * 0.2; p.mouth = b2 > 0.75 ? 0.6 : 0.12 + 0.12 * Math.abs(sin(t * 9)); p.brow = 0.7; p.scowl = -0.5; break; }
    case 'lounge': { p.ik = 0; p.y = -0.72; p.pitch = -0.62; p.spine = 0.3; p.legL = 1.0; p.legR = 1.15; p.kneeL = 0.25; p.kneeR = 0.56; p.outL = 0.1; p.outR = 0.14; p.raiseL = p.raiseR = 0.3; p.swingL = p.swingR = -0.85; p.elbowL = p.elbowR = 0.3; p.wristL = p.wristR = -0.7; p.head = 0.2; p.headYaw = sin(t * 0.4 + seed) * 0.45; p.lid = -0.15; break; }
  }
}
export const strideOf = (v: number) => 0.5 + 0.34 * v + 0.1 * Math.max(0, v - 2.4);
