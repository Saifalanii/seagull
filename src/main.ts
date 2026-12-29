import './style.css';
import * as THREE from 'three';
import { Stage } from './core/Stage.ts';
import { loadBaked } from './core/assets.ts';
import { shared, surface } from './core/materials.ts';
import { load, store } from './core/save.ts';
import { setRocks } from './world/physics.ts';
import { World } from './world/World.ts';
import { Effects } from './world/Effects.ts';
import { GullRig } from './gull/GullRig.ts';
import { GullBody, GULL_SCALE } from './gull/GullBody.ts';
import { GullAnimator } from './gull/GullAnimator.ts';
import { FollowCamera } from './camera/FollowCamera.ts';
import { Controls } from './input/Controls.ts';
import { HumanRig, PEOPLE_COLOR } from './people/HumanRig.ts';
import { CAST, type Cast } from './people/rig.ts';
import { Game } from './game/Game.ts';
import { Marks } from './game/Marks.ts';
import { Hud } from './game/Hud.ts';

const $ = <T extends HTMLElement>(s: string) => document.querySelector<T>(s)!;
const save = load(), test = new URLSearchParams(location.search).has('test');

const STILL = { x: 0, y: 0, fly: false, land: true };
async function start() {
  const canvas = $<HTMLCanvasElement>('#view'), stage = new Stage(canvas), { renderer, scene, camera } = stage;
  const tl = new THREE.TextureLoader(), tex = async (n: string, wrap = true) => { const t = await tl.loadAsync(`assets/${n}.png`); if (wrap) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.flipY = false; t.colorSpace = THREE.NoColorSpace; t.anisotropy = 4; return t; };
  let done = 0; const step = <T,>(p: Promise<T>) => p.then((x) => { $('#bar').style.transform = `scaleX(${++done / 12})`; return x; });
  const [gullData, beach, sand, water, noise, ground] = await Promise.all([step(loadBaked('assets/gull.bin')), step(loadBaked('assets/beach.bin')), step(tex('sand')), step(tex('water')), step(tex('noise')), step(tex('ground', false))]);
  const [items, ...cast] = await Promise.all(['items', ...CAST].map((n) => step(loadBaked(`assets/${n}.bin`))));
  shared.uNoise.value = noise; setRocks(beach.meta.rocks);
  const world = new World(stage, beach, { sand, water, ground }), fx = new Effects(scene);
  const rig = new GullRig(gullData.geometry.gull, gullData.meta.fold, gullData.geometry.shade), body = new GullBody(), anim = new GullAnimator(rig, body), cam = new FollowCamera(camera);
  rig.mesh.scale.setScalar(GULL_SCALE); rig.mesh.receiveShadow = true; scene.add(rig.mesh);
  const skin = surface({ name: 'people', side: THREE.DoubleSide, seeThrough: true, color: PEOPLE_COLOR }), stuff = surface({ name: 'items', side: THREE.DoubleSide });
  const people = Object.fromEntries(CAST.map((c, i) => { const r = new HumanRig(cast[i].geometry[c], skin, cast[i].geometry.shade); r.mesh.receiveShadow = true; return [c, r]; })) as Record<Cast, HumanRig>;
  const game = new Game(body, people, items.geometry, stuff), marks = new Marks(scene, items.geometry.splat, stuff), hud = new Hud(game, camera); scene.add(game.group);
  const controls = new Controls(document.body); controls.onPoop = () => { game.poop(); }; controls.onLook = (x, y) => cam.drag(x, y, save.look);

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
  const hint = () => { const n = !save.seen.move ? 'move' : !save.seen.fly ? 'fly' : !save.seen.land ? 'land' : !save.seen.grab ? 'grab' : !save.seen.aim ? 'aim' : !save.seen.look ? 'look' : ''; hints.dataset.show = n; hints.textContent = n === 'move' ? 'Slide your left thumb to walk. Push further to run.' : n === 'fly' ? 'Tap the wing to take off. Hold it to climb.' : n === 'land' ? 'Steer left and right with your thumb. Tap the arrow to land.' : n === 'grab' ? 'Swoop or walk over ringed things to steal them. Orange is food, teal is loot.' : n === 'aim' ? 'With food in your belly, fly over the lifeguard and tap the drop when the circle turns red.' : n === 'look' ? 'Drag on the right to look around.' : ''; };
  hud.say = say;
  game.onEvent = (e) => {
    hud.event(e); const at = e.at;
    if (e.type === 'eat') { anim.gulp(); fx.puff(at!, 3, 0.4); learn('grab'); } if (e.type === 'steal') { fx.puff(at!, 5, 0.6); learn('grab'); } if (e.type === 'hit') { fx.feathers(at!, 9); cam.bump(1.6); } if (e.type === 'splat') { fx.goo(at!, 14); cam.bump(0.4); learn('aim'); } if (e.type === 'burst' || e.type === 'duck') fx.goo(at!, 7); if (e.type === 'chain') { fx.puff(at!, 16, 1.6); cam.bump(0.8); } if (e.type === 'miss') fx.puff(at!, 5, 0.6);
    if (e.type === 'end') { const rec = game.score > save.best; save.best = Math.max(save.best, game.score); store(save); hud.over(save.best, rec); setTimeout(() => { $('#over').hidden = false; }, 900); }
  };
  const begin = () => { $('#title').hidden = $('#over').hidden = true; body.reset(); cam.reset(body); game.start(); hint(); }; $('#play').onclick = $('#again').onclick = begin; $('#bestline').textContent = save.best ? `Best haul ${save.best}` : '';
  const learn = (w: keyof typeof save.seen) => { if (save.seen[w]) return; save.seen[w] = true; store(save); setTimeout(hint, 1200); };
  controls.onFirst = (w) => { if (save.seen[w]) return; save.seen[w] = true; store(save); setTimeout(hint, 1400); }; hint();
  const sheet = $('#settings'), fps = $('#fps'); $('#gear').onclick = () => { sheet.hidden = !sheet.hidden; }; $('#close').onclick = () => { sheet.hidden = true; };
  const q = $<HTMLSelectElement>('#quality'), lk = $<HTMLInputElement>('#look'), sf = $<HTMLInputElement>('#showfps'); q.value = save.quality; lk.value = String(save.look); sf.checked = save.fps; fps.hidden = !save.fps;
  q.onchange = () => { save.quality = q.value as any; ratio = cap(); resize(); store(save); }; lk.oninput = () => { save.look = +lk.value; store(save); }; sf.onchange = () => { save.fps = sf.checked; fps.hidden = !save.fps; store(save); };

  // ---------- loop: fixed-step movement, interpolated drawing ----------
  const H = 1 / 120; let acc = 0, last = 0, time = 0, frames = 0, fpsT = 0, lost = false;
  const tick = (dt: number) => {
    time += dt; acc += dt; while (acc >= H) { body.step(H, game.phase === 'play' ? controls.state : STILL, cam.yaw); acc -= H; }
    const a = acc / H, dy = Math.atan2(Math.sin(body.yaw - body.prevYaw), Math.cos(body.yaw - body.prevYaw)), yaw = body.prevYaw + dy * a; pos.lerpVectors(body.prev, body.pos, a);
    document.body.classList.toggle('air', body.mode === 'air'); rig.mesh.position.copy(pos); rig.mesh.rotation.y = yaw; rig.mesh.updateMatrixWorld(); anim.update(dt, pos, yaw);
    cam.aiming = game.aim.on ? 1 : 0; cam.update(dt, body, pos, yaw); if (game.phase === 'title') { const a = yaw + 0.55 + Math.sin(time * 0.25) * 0.35; camera.position.set(pos.x + Math.sin(a) * 2.9, pos.y + 0.6, pos.z + Math.cos(a) * 2.9); camera.up.set(0, 1, 0); camera.lookAt(pos.x, pos.y + 0.5, pos.z); camera.updateMatrixWorld(); } world.update(time, camera); fx.update(dt); game.update(dt); marks.update(game, dt); game.beak.visible = game.beakShown; anim.beakOpen += ((game.beakShown ? 0.28 : 0) - anim.beakOpen) * Math.min(1, dt * 14); if (game.beakShown) { rig.jointWorld('head', game.beak.position); const f = v.set(0, -0.03, 0.27).applyMatrix4(rig.headMatrix()); game.beak.position.copy(f); game.beak.rotation.set(0, yaw + 1.57, 0); game.beak.scale.setScalar(0.85); }
  };
  const draw = () => { renderer.info.reset(); shared.uGullFeet.value = pos.y + 0.03; shared.uGullView.value.copy(pos).setY(pos.y + 0.4).applyMatrix4(camera.matrixWorldInverse); stage.renderGullShadow(v.copy(pos).setY(pos.y + 0.35)); stage.renderFolkShadow(v.set(pos.x + Math.sin(cam.yaw) * 7, 0.5, pos.z + Math.cos(cam.yaw) * 7)); renderer.render(scene, camera); };
  const frame = (t: number) => {
    requestAnimationFrame(frame); if (lost) return; const ms = last ? t - last : 16; last = t; if (ms > 400) { draw(); return; }
    if (sheet.hidden) { tick(Math.min(ms / 1000, 0.06)); hud.update(Math.min(ms / 1000, 0.06)); } draw(); adapt(ms); frames++; fpsT += ms;
    if (fpsT > 500) { if (save.fps) fps.textContent = `${Math.round((frames * 1000) / fpsT)} fps · ${ratio.toFixed(2)}x · ${Math.round(renderer.info.render.triangles / 1000)}k · ${renderer.info.render.calls} calls`; frames = 0; fpsT = 0; }
  };
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); lost = true; $('#load').classList.remove('gone'); $('#msg').textContent = 'Waking the beach back up…'; setTimeout(() => lost && location.reload(), 2500); });
  canvas.addEventListener('webglcontextrestored', () => location.reload());
  tick(0.016); await renderer.compileAsync(scene, camera); draw();
  $('#load').classList.add('gone'); document.body.classList.add('ready');
  if (new URLSearchParams(location.search).has('probe')) (window as any).probe = { body, cam, game };
  if (test) (window as any).game = { body, anim, cam, controls, tick, draw, renderer, rig, stage, fx, close: (yaw: number, el: number, d: number, y = 0.4) => { const a = body.yaw + yaw; camera.position.set(pos.x + Math.sin(a) * Math.cos(el) * d, pos.y + y + Math.sin(el) * d, pos.z + Math.cos(a) * Math.cos(el) * d); camera.up.set(0, 1, 0); camera.lookAt(pos.x, pos.y + y, pos.z); camera.updateMatrixWorld(); draw(); }, world, THREE, G: game, begin, hud, ready: true, run: (s: number) => { for (let i = 0; i < s * 60; i++) { tick(1 / 60); hud.update(1 / 60); } draw(); } }; else requestAnimationFrame(frame);
}
start().catch((e) => { console.error(e); $('#load').classList.remove('gone'); $('#msg').textContent = 'The beach could not load. Please update Safari or try again.'; });
