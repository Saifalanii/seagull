import './style.css';
import * as THREE from 'three';
import { Stage } from './core/Stage.ts';
import { loadBaked } from './core/assets.ts';
import { shared, surface } from './core/materials.ts';
import { view } from './core/view.ts';
import { Sound } from './core/Sound.ts';
import { load, store } from './core/save.ts';
import { NEST } from './world/layout.ts';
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
import { BROOD, Game } from './game/Game.ts';
import { Gang } from './game/Gang.ts';
import { Marks } from './game/Marks.ts';
import { LUNCHES } from './game/lunches.ts';
import { Hud, growth } from './game/Hud.ts';

const $ = <T extends HTMLElement>(s: string) => document.querySelector<T>(s)!;
const save = load(), test = new URLSearchParams(location.search).has('test');

const STILL = { x: 0, y: 0, fly: false, land: true }, AWAY = { x: 0, y: 0.75, fly: false, land: false }, HOVER = { x: 0, y: 0, fly: false, land: false };
async function start() {
  const canvas = $<HTMLCanvasElement>('#view'), stage = new Stage(canvas), { renderer, scene, camera } = stage;
  const tl = new THREE.TextureLoader(), tex = async (n: string, wrap = true) => { const t = await tl.loadAsync(`assets/${n}.png`); if (wrap) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.flipY = false; t.colorSpace = THREE.NoColorSpace; t.anisotropy = 4; return t; };
  let done = 0; const step = <T,>(p: Promise<T>) => p.then((x) => { $('#bar').style.transform = `scaleX(${++done / (7 + CAST.length)})`; return x; });
  const [gullData, beach, sand, water, noise, ground] = await Promise.all([step(loadBaked('assets/gull.bin')), step(loadBaked('assets/beach.bin')), step(tex('sand')), step(tex('water')), step(tex('noise')), step(tex('ground', false))]);
  const [items, ...cast] = await Promise.all(['items', ...CAST].map((n) => step(loadBaked(`assets/${n}.bin`))));
  shared.uNoise.value = noise; setRocks(beach.meta.rocks);
  const world = new World(stage, beach, { sand, water, ground }), fx = new Effects(scene);
  const rig = new GullRig(gullData.geometry.gull, gullData.meta.fold, gullData.geometry.shade), body = new GullBody(), anim = new GullAnimator(rig, body), cam = new FollowCamera(camera);
  rig.mesh.scale.setScalar(GULL_SCALE); rig.mesh.receiveShadow = true; scene.add(rig.mesh);
  const stuff = surface({ name: 'items', side: THREE.DoubleSide });
  // someone who has had enough goes red in the face
  const redden = CAST.map((c, i) => { const mad = { value: 0 }; return { mad, m: surface({ name: 'folk', side: THREE.DoubleSide, seeThrough: true, uniforms: { uMad: mad }, vertexPars: 'varying float vHead;', vertex: 'vHead = smoothstep(1.40, 1.47, position.y);', fragmentPars: 'uniform float uMad; varying float vHead;', color: PEOPLE_COLOR + '\n { vec3 k = diffuseColor.rgb; float s = smoothstep(0.03, 0.12, k.r - k.b) * vHead * uMad; diffuseColor.rgb = mix(k, vec3(max(k.r, 0.42) * 1.1, k.g * 0.28, k.b * 0.3), s); }' }) }; });
  const people = Object.fromEntries(CAST.map((c, i) => { const r = new HumanRig(cast[i].geometry[c], redden[i].m, cast[i].geometry.shade); r.mesh.receiveShadow = true; return [c, r]; })) as Record<Cast, HumanRig>;
  const game = new Game(body, people, items.geometry, stuff), marks = new Marks(scene, items.geometry.splat, stuff), hud = new Hud(game, camera); scene.add(game.group);
  const gang = new Gang(scene, game, gullData.geometry.mate, gullData.meta.fold, items.geometry, stuff);
  const controls = new Controls(document.body); controls.onPoop = () => { game.poop(); }; controls.onCall = () => { game.call(); }; controls.onLook = (x, y) => cam.drag(x, y, save.look);

  const sound = new Sound(camera); sound.enable(save.sound); sound.load('assets/sounds.bin').catch((e) => console.warn('No sound:', e)); // the game never waits for it
  const v = new THREE.Vector3(), pos = new THREE.Vector3();
  body.onEvent = (e, k) => {
    if (e === 'takeoff') { sound.takeoff(); if (body.pos.y < 0.05 && ground0(body) < 0) fx.splash(body.pos, 16); else fx.puff(body.pos, 9, 1.3); fx.feathers(v.copy(body.pos).setY(body.pos.y + 0.35), 2); }
    if (e === 'splash') learn('land');
    if (e === 'land' || e === 'splash') sound.land(k, e === 'splash');
    if (e === 'land') { learn('land'); fx.puff(body.pos, 6 + Math.round(k * 6), 0.7 + k * 0.6); cam.bump(k); }
    if (e === 'edge') say('Strong wind out here! Back to the beach.');
    if (e === 'splash') { fx.splash(body.pos, 22); cam.bump(k); }
  };
  const ground0 = (b: GullBody) => (b.mode === 'float' ? -1 : 1);
  let climbT = 0; anim.onFlap = () => sound.flap(body.mode === 'air' && body.vy > 1 ? 1 - climbT / 1.1 : 0); anim.onStep = (at, _s, speed) => { sound.step(speed, at.y < 0.02); if (at.y < 0.02) fx.splash(at, 2); else { fx.print(at, rig.mesh.rotation.y); if (speed > 2.6) fx.puff(at, 2, 0.45); } };

  // ---------- size and adaptive resolution ----------
  let ratio = 1; const cap = () => Math.min(devicePixelRatio || 1, save.quality === 'low' ? 1.25 : 2);
  const resize = () => { view.update($('#game')); renderer.setPixelRatio(ratio); renderer.setSize(view.w, view.h, false); camera.aspect = view.w / view.h; camera.updateProjectionMatrix(); };
  ratio = cap(); resize(); addEventListener('resize', resize);
  let slow = 0, quick = 0, avg = 16.7, best = 100;
  const adapt = (ms: number) => {
    avg += (ms - avg) * 0.05; best = Math.min(best * 1.0005, Math.max(avg, 8)); if (save.quality !== 'auto') return;
    // Low Power Mode pins Safari near 33 ms whatever we draw, so give up resolution only down to a floor
    if (avg > 19.5) { slow += ms; quick = 0; } else { slow = 0; if (avg < 17.6) quick += ms; }
    if (slow > 900 && ratio > 1.15) { ratio = Math.max(1.15, ratio - 0.2); slow = 0; resize(); } else if (quick > 12000 && ratio < cap() - 0.05) { ratio = Math.min(cap(), ratio + 0.1); quick = 0; resize(); }
  };

  // ---------- small UI ----------
  const hints = $('#hints'); let sayT = 0; const say = (t: string) => { hints.dataset.show = 'say'; hints.textContent = t; clearTimeout(sayT); sayT = window.setTimeout(() => { hints.dataset.show = tip = ''; hint(); }, 2600); };
  // one tip at a time, when it is useful; the line at the top says what to do next
  const TIPS: [keyof typeof save.seen, string, () => boolean][] = [['move', 'Left thumb moves you, on foot and in the air.', () => true], ['fly', 'Hold Fly to go up. Let go to stay at that height.', () => true], ['land', 'Hold Down to sink and land. It drifts towards things to take.', () => body.mode === 'air'], ['bank', 'Gulls wait for presents at your nest, up on the tower.', () => game.bag.length > 0], ['aim', 'Fly over someone and tap Drop when the circle turns red.', () => game.belly > 0 && !game.bag.length], ['call', 'In trouble? Tap Call and your gang will mob the nearest lifeguard.', () => game.ready > 0 && game.ready < 5 && game.sees > 3], ['look', 'Drag on the right to look around.', () => game.mates.length > 0]];
  let intro = -1, introT = 0, tip = ''; const hint = () => { if (hints.dataset.show === 'say') return; const n = game.lesson || intro >= 0 ? undefined : TIPS.find(([k, , when]) => !save.seen[k] && when()); if ((n?.[0] ?? '') === tip) return; tip = n?.[0] ?? ''; hints.dataset.show = tip; if (n) hints.textContent = n[1]; };
  hud.say = say;
  game.onEvent = (e) => {
    hud.event(e); sound.event(e, game); const at = e.at;
    if (e.type === 'eat') { anim.gulp(); fx.puff(at!, 3, 0.4); } if (e.type === 'steal') fx.puff(at!, 9, 0.9); if (e.type === 'locked') cam.reset(body); if (e.type === 'jailed' || e.type === 'freed') { fx.puff(at!, 10, 1.2); fx.feathers(at!, 5); } if (e.type === 'nabbed') fx.feathers(at!, 8); if (e.type === 'tug') { if (e.text !== 'gang') anim.play('peck'); fx.puff(at!, 2, 0.4); } if (e.type === 'splash') fx.splash(at!, 26); if (e.type === 'bank') { learn('bank'); save.story = true; store(save); gang.fed(); fx.feathers(at!, 4); } if (e.type === 'call') { learn('call'); anim.play('squawk'); } if (e.type === 'win') { fx.puff(at!, 18, 2); cam.bump(1.5); } if (e.type === 'hit') { fx.feathers(at!, 9); cam.bump(1.6); } if (e.type === 'splat') { fx.goo(at!, 14); cam.bump(0.4); learn('aim'); } if (e.type === 'burst' || e.type === 'duck') fx.goo(at!, 7); if (e.type === 'chain') { fx.puff(at!, 16, 1.6); cam.bump(0.8); } if (e.type === 'miss') fx.puff(at!, 5, 0.6);
    if (e.type === 'end') { $('#again').textContent = game.won ? (game.fledging ? 'Meet the new chicks' : 'Next lunch') : 'Try again'; if (game.won) { save.day = game.day + 1; store(save); } hud.over(); setTimeout(() => { if (game.phase === 'over') $('#over').hidden = false; }, game.fledging ? 14500 : game.won ? 8600 : 2600); }
  };
  // before the very first round: here is the prize, here is your nest. A tap skips ahead.
  const STORY: [number, string][] = [[4.4, 'Your chicks are hungry! Seven lunches and they can fly'], [3.8, 'This is full of food, but too heavy for you'], [4.2, 'Five gulls can lift it. Each wants a present']];
  let INTRO = STORY;
  const showIntro = () => { introT = 0; hud.caption = INTRO[intro]?.[1] ?? ''; const tale = INTRO === STORY && intro === 0; hud.dream = tale; if (tale) { sound.peep(); gang.fed(); } document.body.classList.toggle('intro', !!hud.caption); if (!hud.caption) { intro = -1; cam.reset(body); hint(); } };
  $('#pad').addEventListener('pointerdown', () => { if (intro >= 0 && introT > 0.4) { intro++; showIntro(); } });
  /** Every lunch opens with a look at what is different this time. */
  const begin = () => {
    $('#title').hidden = $('#over').hidden = true; game.start(save.day); const L = game.lunchNow; world.look(L.id); world.fires.set(game.fires); body.reset(...L.start); cam.reset(body); game.lesson = !save.story;
    INTRO = game.lesson ? STORY : [[2.6, `Lunch ${game.meals + 1}: ${L.name}`], [4.2, L.line]]; intro = 0; showIntro(); if (game.day > 1 && game.meals === 0) say('Three new chicks have hatched, and they are hungry!');
  }; world.look(LUNCHES[(save.day - 1) % BROOD].id); $('#play').onclick = $('#again').onclick = begin; { const n = (save.day - 1) % BROOD; $('#grow').innerHTML = growth(n); if (n) $('#play').textContent = `Go for lunch ${n + 1} of ${BROOD}`; }
  const learn = (w: keyof typeof save.seen) => { if (save.seen[w]) return; save.seen[w] = true; store(save); };
  controls.onFirst = (w) => { if (save.seen[w]) return; save.seen[w] = true; store(save); }; setInterval(hint, 400);
  const sheet = $('#settings'), fps = $('#fps'); $('#gear').onclick = () => { sheet.hidden = !sheet.hidden; }; $('#close').onclick = () => { sheet.hidden = true; };
  const seg = (id: string, get: () => string, set: (v: string) => void) => { const all = [...document.querySelectorAll<HTMLButtonElement>(id + ' button')], show = () => all.forEach((b) => b.classList.toggle('sel', b.dataset.v === get())); for (const b of all) b.onclick = () => { set(b.dataset.v!); store(save); show(); }; show(); };
  seg('#quality', () => save.quality, (v) => { save.quality = v as any; ratio = cap(); resize(); }); seg('#look', () => String(save.look), (v) => { save.look = +v; }); seg('#sound', () => (save.sound ? '1' : ''), (v) => { save.sound = !!v; sound.enable(save.sound); }); document.addEventListener('click', (e) => { if ((e.target as Element).closest('#play, #again, #gear, .sheet button')) sound.tap(); });
  fps.hidden = !save.fps; seg('#showfps', () => (save.fps ? '1' : ''), (v) => { save.fps = !!v; fps.hidden = !v; });

  // ---------- loop: fixed-step movement, interpolated drawing ----------
  const H = 1 / 120; let acc = 0, last = 0, time = 0, frames = 0, fpsT = 0, lost = false;
  /** A set-piece view of a spot, pushed left so a card fits on the right. */
  const frame3 = (x: number, y: number, z: number, a: number, el: number, d: number, left: number) => { camera.position.set(x + Math.sin(a) * Math.cos(el) * d, y + Math.sin(el) * d, z + Math.cos(a) * Math.cos(el) * d); camera.up.set(0, 1, 0); const lx = Math.cos(a) * left, lz = -Math.sin(a) * left; camera.position.x += lx; camera.position.z += lz; camera.lookAt(x + lx, y, z + lz); camera.updateMatrixWorld(); };
  const tick = (dt: number) => {
    climbT = body.mode === 'air' && body.vy > 1 ? climbT + dt : Math.max(0, climbT - dt * 2); time += dt; if (intro >= 0 && (introT += dt) > INTRO[intro][0]) { intro++; showIntro(); }
    acc += dt; while (acc >= H) { body.step(H, game.phase === 'play' ? (intro >= 0 ? STILL : controls.state) : game.phase === 'over' && game.won ? (game.feast ? HOVER : AWAY) : STILL, game.phase === 'over' && game.won ? Math.atan2(NEST.x - body.pos.x, NEST.z - body.pos.z) : cam.yaw); acc -= H; }
    const a = acc / H, dy = Math.atan2(Math.sin(body.yaw - body.prevYaw), Math.cos(body.yaw - body.prevYaw)), yaw = body.prevYaw + dy * a; pos.lerpVectors(body.prev, body.pos, a);
    document.body.classList.toggle('air', body.mode === 'air'); rig.mesh.position.copy(pos); rig.mesh.rotation.y = yaw; rig.mesh.updateMatrixWorld(); anim.update(dt, pos, yaw);
    cam.update(dt, body, pos, yaw); if (game.phase === 'title') { const a = yaw + 0.55 + Math.sin(time * 0.25) * 0.35; frame3(pos.x, pos.y + 0.42, pos.z, a, 0.1, 2.5, 0.55); } else if (INTRO !== STORY && intro >= 0) { const s = game.lunchNow.show, t = introT + (intro ? 2.6 : 0), g = game.guard, c = s === 'guard' ? v.copy(g.pos).setY(g.pos.y + 1) : s === 'present' ? v.copy(game.mark?.pos ?? game.cooler.pos) : v.copy(game.cooler.pos).setY(game.cooler.pos.y + 0.7); frame3(c.x, c.y + 0.25, c.z, (s === 'guard' ? g.yaw + 0.7 : 0.7) - t * 0.05, 0.2, (s === 'cooler' ? 8 : s === 'guard' ? 5.4 : 5) - t * 0.25, 0); } else if (intro === 0) frame3(NEST.x, NEST.y + 0.25, NEST.z, 0.5 + introT * 0.1, 0.3, 3.4 - introT * 0.1, 0); else if (intro === 1) { const c = game.cooler.pos; frame3(c.x, c.y + 0.75, c.z, 0.75 - introT * 0.12, 0.2, 5.2, 0); } else if (intro === 2) { const c = game.mark?.pos ?? game.cooler.pos; frame3(c.x, c.y + 0.2, c.z, -1.15 - introT * 0.08, 0.34, 2.3, 0); } else if (game.won && game.feast > 0) frame3(NEST.x, NEST.y + 1.75, NEST.z, 0.75 - Math.min(game.feast, 12) * 0.03, 0.1, 7.8, 2); else if (game.phase === 'over' && !game.won && game.overT > 0.5) { const c = game.cooler; frame3(c.pos.x, c.pos.y + 1.25, c.pos.z, c.yaw + 0.35 + Math.sin(time * 0.3) * 0.15, 0.08, 4.2, 0.9); } world.slant.value += (game.windDir - world.slant.value) * Math.min(1, dt * 1.5); world.update(time, camera); world.fires.update(time); { const s = game.person('bruno')!, b = world.fires.blanket; if ((b.visible = s.p.act === 'lie' && game.lunchNow.id === 'night')) { b.position.copy(s.p.pos); b.rotation.y = s.p.yaw; b.translateZ(0.32); } } shared.uGullAt.value.copy(pos).setY(pos.y + 0.3); game.watch.forEach((w, i) => { const t = shared.uTorch.value[i], d = shared.uTorchDir.value[i]; t.copy(w.p.pos); t.y += w.state === 'slip' ? 0.3 : 1.25; d.set(Math.sin(w.p.yaw), 0, Math.cos(w.p.yaw)); const m = world.torches[i]; if (m && (m.visible = shared.uNight.value > 0)) { w.p.hand(m.position, 'L'); m.rotation.y = w.p.yaw; } }); for (const f of game.folk) redden[CAST.indexOf(f.who)].mad.value = f.red; for (const c of CAST) people[c].far(camera.position.distanceTo(people[c].mesh.position)); fx.update(dt); game.update(dt); gang.update(dt, pos, yaw, rig); sound.update(dt, game); marks.update(game, dt, pos, INTRO !== STORY ? (intro >= 0 ? 'none' : '') : intro === 0 ? 'none' : intro === 1 ? 'cooler' : intro === 2 ? 'steal' : ''); game.beak.visible = game.beakShown; anim.beakOpen += ((game.beakShown ? 0.28 : 0) - anim.beakOpen) * Math.min(1, dt * 14); if (game.beakShown) { rig.jointWorld('head', game.beak.position); const f = v.set(0, -0.03, game.bag[0] === 'hat' ? 0.4 : 0.27).applyMatrix4(rig.headMatrix()); game.beak.position.copy(f); game.beak.rotation.set(0, yaw + 1.57, 0); game.beak.scale.setScalar(0.85); }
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
  if (new URLSearchParams(location.search).has('probe')) (window as any).probe = { body, cam, game, renderer, sound };
  if (test) (window as any).game = { save, body, anim, cam, controls, tick, draw, renderer, rig, stage, fx, close: (yaw: number, el: number, d: number, y = 0.4) => { const a = body.yaw + yaw; camera.position.set(pos.x + Math.sin(a) * Math.cos(el) * d, pos.y + y + Math.sin(el) * d, pos.z + Math.cos(a) * Math.cos(el) * d); camera.up.set(0, 1, 0); camera.lookAt(pos.x, pos.y + y, pos.z); camera.updateMatrixWorld(); draw(); }, world, THREE, G: game, gang, begin, hud, view, ready: true, run: (s: number) => { for (let i = 0; i < s * 60; i++) { tick(1 / 60); hud.update(1 / 60); } draw(); } }; else requestAnimationFrame(frame);
}
start().catch((e) => { console.error(e); $('#load').classList.remove('gone'); $('#msg').textContent = 'The beach could not load. Please update Safari or try again.'; });
