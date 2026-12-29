import './style.css';
import * as THREE from 'three';
import { Stage } from './core/Stage.ts';
import { loadBaked } from './core/assets.ts';
import { shared } from './core/materials.ts';
import { load, store } from './core/save.ts';
import { setRocks } from './world/physics.ts';
import { World } from './world/World.ts';
import { Effects } from './world/Effects.ts';
import { GullRig } from './gull/GullRig.ts';
import { GullBody, GULL_SCALE } from './gull/GullBody.ts';
import { GullAnimator } from './gull/GullAnimator.ts';
import { FollowCamera } from './camera/FollowCamera.ts';
import { Controls } from './input/Controls.ts';

const $ = <T extends HTMLElement>(s: string) => document.querySelector<T>(s)!;
const save = load(), test = new URLSearchParams(location.search).has('test');

async function start() {
  const canvas = $<HTMLCanvasElement>('#view'), stage = new Stage(canvas), { renderer, scene, camera } = stage;
  const tl = new THREE.TextureLoader(), tex = async (n: string, wrap = true) => { const t = await tl.loadAsync(`assets/${n}.png`); if (wrap) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.flipY = false; t.colorSpace = THREE.NoColorSpace; t.anisotropy = 4; return t; };
  let done = 0; const step = <T,>(p: Promise<T>) => p.then((x) => { $('#bar').style.transform = `scaleX(${++done / 6})`; return x; });
  const [gullData, beach, sand, water, noise, ground] = await Promise.all([step(loadBaked('assets/gull.bin')), step(loadBaked('assets/beach.bin')), step(tex('sand')), step(tex('water')), step(tex('noise')), step(tex('ground', false))]);
  shared.uNoise.value = noise; setRocks(beach.meta.rocks);
  const world = new World(stage, beach, { sand, water, ground }), fx = new Effects(scene);
  const rig = new GullRig(gullData.geometry.gull, gullData.meta.fold), body = new GullBody(), anim = new GullAnimator(rig, body), cam = new FollowCamera(camera);
  rig.mesh.layers.enable(1); rig.mesh.scale.setScalar(GULL_SCALE); rig.mesh.receiveShadow = true; scene.add(rig.mesh);
  const controls = new Controls(document.body); controls.onLook = (x, y) => cam.drag(x, y, save.look);

  const v = new THREE.Vector3(), pos = new THREE.Vector3();
  body.onEvent = (e, k) => {
    if (e === 'takeoff') { if (body.pos.y < 0.05 && ground0(body) < 0) fx.splash(body.pos, 16); else fx.puff(body.pos, 9, 1.3); fx.feathers(v.copy(body.pos).setY(body.pos.y + 0.35), 2); }
    if (e === 'land') { fx.puff(body.pos, 6 + Math.round(k * 6), 0.7 + k * 0.6); cam.bump(k); }
    if (e === 'edge') say('Strong wind out here! Back to the beach.');
    if (e === 'splash') { fx.splash(body.pos, 22); cam.bump(k); }
  };
  const ground0 = (b: GullBody) => (b.mode === 'float' ? -1 : 1);
  anim.onStep = (at, _s, speed) => { if (at.y < 0.02) fx.splash(at, 2); else { fx.print(at, rig.mesh.rotation.y); if (speed > 2.6) fx.puff(at, 2, 0.45); } };

  // ---------- size and adaptive resolution ----------
  let ratio = 1; const cap = () => Math.min(devicePixelRatio || 1, save.quality === 'low' ? 1.25 : 2);
  const resize = () => { renderer.setPixelRatio(ratio); renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); };
  ratio = cap(); resize(); addEventListener('resize', resize);
  let slow = 0, quick = 0, avg = 16.7, best = 100;
  const adapt = (ms: number) => {
    avg += (ms - avg) * 0.05; best = Math.min(best * 1.0005, Math.max(avg, 8)); if (save.quality !== 'auto') return;
    // Low Power Mode pins Safari near 33 ms whatever we draw, so give up resolution only down to a floor
    if (avg > 19.5) { slow += ms; quick = 0; } else { slow = 0; if (avg < 17.6) quick += ms; }
    if (slow > 900 && ratio > 1.15) { ratio = Math.max(1.15, ratio - 0.2); slow = 0; resize(); } else if (quick > 12000 && ratio < cap() - 0.05) { ratio = Math.min(cap(), ratio + 0.1); quick = 0; resize(); }
  };

  // ---------- small UI ----------
  const hints = $('#hints'); let sayT = 0; const say = (t: string) => { hints.dataset.show = 'say'; hints.textContent = t; clearTimeout(sayT); sayT = window.setTimeout(hint, 2600); };
  const hint = () => { const n = !save.seen.move ? 'move' : !save.seen.fly ? 'fly' : !save.seen.land ? 'land' : !save.seen.look ? 'look' : ''; hints.dataset.show = n; hints.textContent = n === 'move' ? 'Slide your left thumb to walk. Push further to run.' : n === 'fly' ? 'Tap the wing to take off. Hold it to climb.' : n === 'land' ? 'Steer left and right with your thumb. Tap the arrow to land.' : n === 'look' ? 'Drag on the right to look around.' : ''; };
  controls.onFirst = (w) => { if (save.seen[w]) return; save.seen[w] = true; store(save); setTimeout(hint, 1400); }; hint();
  const sheet = $('#settings'), fps = $('#fps'); $('#gear').onclick = () => { sheet.hidden = !sheet.hidden; }; $('#close').onclick = () => { sheet.hidden = true; };
  const q = $<HTMLSelectElement>('#quality'), lk = $<HTMLInputElement>('#look'), sf = $<HTMLInputElement>('#showfps'); q.value = save.quality; lk.value = String(save.look); sf.checked = save.fps; fps.hidden = !save.fps;
  q.onchange = () => { save.quality = q.value as any; ratio = cap(); resize(); store(save); }; lk.oninput = () => { save.look = +lk.value; store(save); }; sf.onchange = () => { save.fps = sf.checked; fps.hidden = !save.fps; store(save); };

  // ---------- loop: fixed-step movement, interpolated drawing ----------
  const H = 1 / 120; let acc = 0, last = 0, time = 0, frames = 0, fpsT = 0, lost = false;
  const tick = (dt: number) => {
    time += dt; acc += dt; while (acc >= H) { body.step(H, controls.state, cam.yaw); acc -= H; }
    const a = acc / H, dy = Math.atan2(Math.sin(body.yaw - body.prevYaw), Math.cos(body.yaw - body.prevYaw)), yaw = body.prevYaw + dy * a; pos.lerpVectors(body.prev, body.pos, a);
    document.body.classList.toggle('air', body.mode === 'air'); rig.mesh.position.copy(pos); rig.mesh.rotation.y = yaw; rig.mesh.updateMatrixWorld(); anim.update(dt, pos, yaw);
    cam.update(dt, body, pos, yaw); world.update(time, camera); fx.update(dt);
  };
  const draw = () => { renderer.info.reset(); shared.uGullFeet.value = pos.y + 0.03; shared.uGullView.value.copy(pos).setY(pos.y + 0.4).applyMatrix4(camera.matrixWorldInverse); stage.renderGullShadow(v.copy(pos).setY(pos.y + 0.35)); renderer.render(scene, camera); };
  const frame = (t: number) => {
    requestAnimationFrame(frame); if (lost) return; const ms = last ? t - last : 16; last = t; if (ms > 400) { draw(); return; }
    if (sheet.hidden) tick(Math.min(ms / 1000, 0.06)); draw(); adapt(ms); frames++; fpsT += ms;
    if (fpsT > 500) { if (save.fps) fps.textContent = `${Math.round((frames * 1000) / fpsT)} fps · ${ratio.toFixed(2)}x · ${Math.round(renderer.info.render.triangles / 1000)}k · ${renderer.info.render.calls} calls`; frames = 0; fpsT = 0; }
  };
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); lost = true; $('#load').classList.remove('gone'); $('#msg').textContent = 'Waking the beach back up…'; setTimeout(() => lost && location.reload(), 2500); });
  canvas.addEventListener('webglcontextrestored', () => location.reload());
  tick(0.016); await renderer.compileAsync(scene, camera); draw();
  $('#load').classList.add('gone'); document.body.classList.add('ready');
  if (new URLSearchParams(location.search).has('probe')) (window as any).probe = { body, cam };
  if (test) (window as any).game = { body, anim, cam, controls, tick, draw, renderer, rig, stage, fx, close: (yaw: number, el: number, d: number, y = 0.4) => { const a = body.yaw + yaw; camera.position.set(pos.x + Math.sin(a) * Math.cos(el) * d, pos.y + y + Math.sin(el) * d, pos.z + Math.cos(a) * Math.cos(el) * d); camera.up.set(0, 1, 0); camera.lookAt(pos.x, pos.y + y, pos.z); camera.updateMatrixWorld(); draw(); }, world, THREE, ready: true, run: (s: number) => { for (let i = 0; i < s * 60; i++) tick(1 / 60); draw(); } }; else requestAnimationFrame(frame);
}
start().catch((e) => { console.error(e); $('#load').classList.remove('gone'); $('#msg').textContent = 'The beach could not load. Please update Safari or try again.'; });
