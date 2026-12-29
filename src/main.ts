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
import type { Look } from './world/looks.ts';
import { World } from './world/World.ts';
import { Effects } from './world/Effects.ts';
import { GullRig } from './gull/GullRig.ts';
import { GullBody, GULL_SCALE } from './gull/GullBody.ts';
import { GullAnimator } from './gull/GullAnimator.ts';
import { FollowCamera } from './camera/FollowCamera.ts';
import { Controls } from './input/Controls.ts';
import { HumanRig, PEOPLE_COLOR } from './people/HumanRig.ts';
import { CAST, type Cast } from './people/rig.ts';
import { Game, isPiece, type Piece } from './game/Game.ts';
import { Wardrobe, POWER, FIT } from './game/Wardrobe.ts';
import { Gang } from './game/Gang.ts';
import { Marks } from './game/Marks.ts';
import { Hud, NAME, icon } from './game/Hud.ts';

const $ = <T extends HTMLElement>(s: string) => document.querySelector<T>(s)!;
const save = load(), test = new URLSearchParams(location.search).has('test');

const STILL = { x: 0, y: 0, fly: false, land: true };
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
  const game = new Game(body, people, items.geometry, surface({ name: 'things', side: THREE.DoubleSide, seeThrough: true })), marks = new Marks(scene, items.geometry.splat, stuff), hud = new Hud(game, camera); scene.add(game.group);
  const gang = new Gang(scene, game, gullData.geometry.mate, gullData.meta.fold, items.geometry, stuff), wardrobe = new Wardrobe(scene, game, items.geometry, stuff);
  const controls = new Controls(document.body); controls.onPoop = () => { game.poop(); }; controls.onCall = () => { game.call(); }; controls.onLook = (x, y) => { if (game.phase === 'nest') spin -= x * 0.008; else cam.drag(x, y, save.look); }; let spin = 0;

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
  // the controls, each explained once. What to do with them is up to you.
  const TIPS: [keyof typeof save.seen, string, () => boolean][] = [['move', 'Left thumb moves you, on foot and in the air.', () => true], ['fly', 'Hold Fly to go up. Let go to stay at that height.', () => true], ['land', 'Hold Down to sink and land.', () => body.mode === 'air'], ['pull', 'Stay close to something and you start pulling at it.', () => !game.done && !game.bag.length && game.astray === 0], ['aim', 'Drop works in the air, after a snack. The circle shows where it lands.', () => game.belly > 0 && body.mode === 'air' && !game.bag.length], ['call', 'Call brings your gang down on whoever is closest.', () => game.sees > 3 && save.seen.pull], ['look', 'Drag on the right to look around.', () => save.seen.pull]];
  let intro = -1, introT = 0, tip = ''; const hint = () => { if (hints.dataset.show === 'say') return; const n = intro >= 0 || game.phase !== 'play' ? undefined : TIPS.find(([k, , when]) => !save.seen[k] && when()); if ((n?.[0] ?? '') === tip) return; tip = n?.[0] ?? ''; hints.dataset.show = tip; if (n) hints.textContent = n[1]; };
  hud.say = say;
  game.onEvent = (e) => {
    hud.event(e); sound.event(e, game); const at = e.at;
    if (e.type === 'eat') { anim.gulp(); fx.puff(at!, 3, 0.4); } if (e.type === 'steal') { fx.puff(at!, 9, 0.9); cam.bump(0.6); learn('pull'); } if (e.type === 'locked') cam.reset(body); if (e.type === 'freed') { fx.puff(at!, 10, 1.2); fx.feathers(at!, 5); } if (e.type === 'tug') { if (e.text !== 'gang') { anim.play('peck'); learn('pull'); } fx.puff(at!, 2, 0.4); } if (e.type === 'splash') fx.splash(at!, 26);
    if (e.type === 'bank') { keep(); fx.feathers(at!, 6); spin = 0; wardrobe.put(e.text as Piece); fresh = e.text as Piece; if (game.done) { scene3 = 3.6; $('#nest').hidden = true; } else dress(); }
    if (e.type === 'call') { learn('call'); anim.play('squawk'); } if (e.type === 'hit') { fx.feathers(at!, 9); cam.bump(1.6); } if (e.type === 'splat') { fx.goo(at!, 14); cam.bump(0.4); learn('aim'); } if (e.type === 'burst' || e.type === 'duck') fx.goo(at!, 7); if (e.type === 'chain') { fx.puff(at!, 16, 1.6); cam.bump(0.8); } if (e.type === 'miss') fx.puff(at!, 5, 0.6);
  };
  /** saved the moment something reaches the nest, and every time you change */
  const keep = () => { save.own = [...new Set([...save.own.filter((k) => !isPiece(k)), ...game.own])]; save.wear = [...game.wear]; store(save); };
  // ---------- the nest: try things on, then out again ----------
  let fresh: Piece | '' = '', /** seconds left of watching them storm off */ scene3 = 0;
  const dress = () => {
    const T = game.target, left = T.pieces.length - game.stage; $('#rank').textContent = fresh ? (left ? `${NAME[fresh]}: yours for good` : `You took everything ${T.name} had!`) : 'Your nest';
    $('#rack').innerHTML = T.pieces.map((k) => `<button data-k="${k}" class="${game.wear.includes(k) ? 'on' : ''}" aria-pressed="${game.wear.includes(k)}"${game.own.includes(k) ? '' : ' disabled'}>${icon(k)}${NAME[k]}</button>`).join('');
    const pw = game.wear.find((k) => POWER[k]); $('#power').textContent = pw ? `${NAME[pw]}: ${POWER[pw]!.toLowerCase()}` : left ? 'Tap to put on or take off' : ''; $('#nest').hidden = false;
  };
  $('#rack').onclick = (e) => { const k = (e.target as Element).closest('button')?.dataset.k as Piece | undefined; if (!k || !game.own.includes(k)) return; const i = game.wear.indexOf(k); if (i >= 0) game.wear.splice(i, 1); else { game.wear.push(k); wardrobe.put(k); anim.play('ruffle'); } sound.dress(); keep(); dress(); };
  $('#leave').onclick = () => { $('#nest').hidden = true; fresh = ''; game.leave(); cam.reset(body); if (game.done) say('The beach is yours. More people to rob are on their way.'); };
  // before the very first theft: this is who, and these are the things
  const showIntro = () => { introT = 0; hud.caption = intro === 0 ? `This is ${game.target.name}. Take everything.` : ''; document.body.classList.toggle('intro', !!hud.caption); if (!hud.caption) { intro = -1; cam.reset(body); hint(); } };
  $('#pad').addEventListener('pointerdown', () => { if (intro >= 0 && introT > 0.4) { intro++; showIntro(); } });
  const begin = () => {
    $('#title').hidden = $('#nest').hidden = true; body.reset(-4, 6, 2.2); game.start(save.own.filter(isPiece), save.wear.filter(isPiece)); if (!game.done) { const h = game.mark.home, x = h.x - Math.sign(h.x || 1) * 11, z = Math.min(h.z + 5, 12); body.reset(x, z, Math.atan2(h.x - x, h.z - z)); } cam.reset(body); intro = game.own.length ? -1 : 0; showIntro();
  };
  game.own = save.own.filter(isPiece); game.wear = save.wear.filter(isPiece).filter((k) => game.own.includes(k)); game.settle(); $('#play').onclick = begin;
  const title = () => { const n = game.stage, N = game.target; $('#sub').textContent = !n ? `${N.name} has a bag, a necklace and a sun hat. For now.` : game.done ? `${N.name} went home with nothing. More people to rob are on their way.` : `${N.name} still has ${N.pieces.length - n === 1 ? 'one thing' : 'two things'} left.`; $('#play').textContent = game.done ? 'Fly around' : 'Go stealing'; }; title();
  // one slip of the thumb must never cost you what you own
  let sure = 0; $('#reset').onclick = () => { if (Date.now() - sure > 4000) { sure = Date.now(); $('#reset').textContent = 'Sure? Tap again'; setTimeout(() => { $('#reset').textContent = 'Give everything back'; }, 4000); return; } sure = 0; save.own = []; save.wear = []; store(save); game.wear = []; game.learned = ''; body.held = null; sheet.hidden = true; begin(); };
  const learn = (w: keyof typeof save.seen) => { if (save.seen[w]) return; save.seen[w] = true; store(save); };
  controls.onFirst = (w) => { if (save.seen[w]) return; save.seen[w] = true; store(save); }; setInterval(hint, 400);
  const sheet = $('#settings'), fps = $('#fps'); $('#gear').onclick = () => { sheet.hidden = !sheet.hidden; }; $('#close').onclick = () => { sheet.hidden = true; };
  const seg = (id: string, get: () => string, set: (v: string) => void) => { const all = [...document.querySelectorAll<HTMLButtonElement>(id + ' button')], show = () => all.forEach((b) => b.classList.toggle('sel', b.dataset.v === get())); for (const b of all) b.onclick = () => { set(b.dataset.v!); store(save); show(); }; show(); };
  seg('#quality', () => save.quality, (v) => { save.quality = v as any; ratio = cap(); resize(); }); seg('#look', () => String(save.look), (v) => { save.look = +v; }); seg('#sound', () => (save.sound ? '1' : ''), (v) => { save.sound = !!v; sound.enable(save.sound); }); document.addEventListener('click', (e) => { if ((e.target as Element).closest('#play, #leave, #gear, .sheet button')) sound.tap(); });
  fps.hidden = !save.fps; seg('#showfps', () => (save.fps ? '1' : ''), (v) => { save.fps = !!v; fps.hidden = !v; });

  // ---------- loop: fixed-step movement, interpolated drawing ----------
  const H = 1 / 120; let acc = 0, last = 0, time = 0, frames = 0, fpsT = 0, lost = false;
  /** A set-piece view of a spot, pushed left so a card fits on the right. */
  const frame3 = (x: number, y: number, z: number, a: number, el: number, d: number, left: number) => { camera.position.set(x + Math.sin(a) * Math.cos(el) * d, y + Math.sin(el) * d, z + Math.cos(a) * Math.cos(el) * d); camera.up.set(0, 1, 0); const lx = Math.cos(a) * left, lz = -Math.sin(a) * left; camera.position.x += lx; camera.position.z += lz; camera.lookAt(x + lx, y, z + lz); camera.updateMatrixWorld(); };
  let look: Look | '' = ''; const tick = (dt: number) => {
    climbT = body.mode === 'air' && body.vy > 1 ? climbT + dt : Math.max(0, climbT - dt * 2); time += dt; if (intro >= 0 && (introT += dt) > 4.2) { intro++; showIntro(); } if (scene3 > 0 && (scene3 -= dt) <= 0) dress(); if (game.atNest) { game.roost(); spin = 0; dress(); } if (game.look !== look) { look = game.look; world.look(look); world.fires.set(game.fires); }
    acc += dt; while (acc >= H) { body.step(H, game.phase === 'play' && intro < 0 ? controls.state : STILL, cam.yaw); acc -= H; }
    const a = acc / H, dy = Math.atan2(Math.sin(body.yaw - body.prevYaw), Math.cos(body.yaw - body.prevYaw)), yaw = body.prevYaw + dy * a; pos.lerpVectors(body.prev, body.pos, a);
    document.body.classList.toggle('air', body.mode === 'air'); rig.mesh.position.copy(pos); rig.mesh.rotation.y = yaw; rig.mesh.updateMatrixWorld(); anim.glance = game.glance; anim.update(dt, pos, yaw);
    cam.update(dt, body, pos, yaw); if (game.phase === 'title') { const a = yaw + 0.55 + Math.sin(time * 0.25) * 0.35; frame3(pos.x, pos.y + 0.42, pos.z, a, 0.1, 2.5, 0.55); } else if (intro === 0) { const q = game.mark.p.pos; frame3(q.x, q.y + 0.75, q.z, game.mark.p.yaw + 0.75 - introT * 0.12, 0.13, 3.7 - introT * 0.12, 0); } else if (scene3 > 0) { const m = game.mark.p; frame3(m.pos.x, m.pos.y + 1, m.pos.z, game.mark.home.yaw + 0.4, 0.12, 4.4, 0); } else if (game.phase === 'nest') frame3(pos.x, pos.y + 0.44, pos.z, yaw + 0.55 + spin, 0.14, 1.95, 0.5);
    world.update(time, camera); world.fires.update(time); { const s = game.person('bruno')!, b = world.fires.blanket; if ((b.visible = s.p.act === 'lie' && game.look === 'night')) { b.position.copy(s.p.pos); b.rotation.y = s.p.yaw; b.translateZ(0.32); } } shared.uGullAt.value.copy(pos).setY(pos.y + 0.3); game.watch.forEach((w, i) => { const t = shared.uTorch.value[i], d = shared.uTorchDir.value[i]; t.copy(w.p.pos); t.y += w.state === 'slip' ? 0.3 : 1.25; d.set(Math.sin(w.p.yaw), 0, Math.cos(w.p.yaw)); const m = world.torches[i]; if (m && (m.visible = shared.uNight.value > 0)) { w.p.hand(m.position, 'L'); m.rotation.y = w.p.yaw; } }); for (const f of game.folk) redden[CAST.indexOf(f.who)].mad.value = f.red; for (const c of CAST) people[c].far(camera.position.distanceTo(people[c].mesh.position)); fx.update(dt); game.update(dt); gang.update(dt, pos, yaw); sound.update(dt, game); marks.update(game, dt, pos); wardrobe.update(dt, rig, body.accel); anim.beakOpen += ((game.beakShown ? 0.28 : 0) - anim.beakOpen) * Math.min(1, dt * 14);
  };
  const draw = () => { renderer.info.reset(); shared.uGullFeet.value = game.phase !== 'play' || intro >= 0 ? 999 : pos.y + 0.03; /* nobody fades out in a set piece */ shared.uGullView.value.copy(pos).setY(pos.y + 0.4).applyMatrix4(camera.matrixWorldInverse); stage.renderGullShadow(v.copy(pos).setY(pos.y + 0.35)); stage.renderFolkShadow(v.set(pos.x + Math.sin(cam.yaw) * 7, 0.5, pos.z + Math.cos(cam.yaw) * 7)); renderer.render(scene, camera); };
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
  if (test) (window as any).game = { save, body, anim, cam, controls, tick, draw, renderer, rig, stage, fx, close: (yaw: number, el: number, d: number, y = 0.4) => { const a = body.yaw + yaw; camera.position.set(pos.x + Math.sin(a) * Math.cos(el) * d, pos.y + y + Math.sin(el) * d, pos.z + Math.cos(a) * Math.cos(el) * d); camera.up.set(0, 1, 0); camera.lookAt(pos.x, pos.y + y, pos.z); camera.updateMatrixWorld(); draw(); }, world, THREE, G: game, gang, begin, hud, view, wardrobe, FIT, ready: true, run: (s: number) => { for (let i = 0; i < s * 60; i++) { tick(1 / 60); hud.update(1 / 60); } draw(); } }; else requestAnimationFrame(frame);
}
start().catch((e) => { console.error(e); $('#load').classList.remove('gone'); $('#msg').textContent = 'The beach could not load. Please update Safari or try again.'; });
