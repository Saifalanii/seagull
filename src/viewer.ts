// Development model viewer: /viewer.html, driven by window.view(...) from tools/shots.mjs
import * as THREE from 'three';
import { Stage } from './core/Stage.ts';
import { loadBaked } from './core/assets.ts';
import { GullRig, type Pose } from './gull/GullRig.ts';
import { surface } from './core/materials.ts';
const canvas = document.querySelector('canvas')!, stage = new Stage(canvas), { scene, camera, renderer } = stage;
scene.background = new THREE.Color('#9fd0dd');
scene.add(new THREE.HemisphereLight('#BFE3FF', '#D9B58A', 1.5));
const b = await loadBaked('assets/gull.bin'), rig = new GullRig(b.geometry.gull, b.meta.fold);
rig.mesh.layers.enable(1); scene.add(rig.mesh);
const fg = new THREE.PlaneGeometry(8, 8).rotateX(-Math.PI / 2); fg.setAttribute('color', new THREE.BufferAttribute(new Float32Array(16).fill(0.72), 4)); fg.setAttribute('mat', new THREE.BufferAttribute(new Float32Array(16).fill(0), 4));
const floor = new THREE.Mesh(fg, surface({ name: 'floor', color: 'rough=.95; diffuseColor.rgb = vec3(.86,.66,.42);' })); scene.add(floor);
const rest = { ...rig.pose };
(window as any).view = (o: { pose?: Partial<Pose>; yaw: number; el: number; dist: number; at?: [number, number, number]; fov?: number; floor?: boolean }) => {
  Object.assign(rig.pose, rest, o.pose); rig.apply(); floor.visible = o.floor ?? true;
  renderer.setPixelRatio(1); renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight; camera.fov = o.fov ?? 30; camera.updateProjectionMatrix();
  const at = new THREE.Vector3(...(o.at ?? [0, 0.6, 0]));
  camera.position.set(Math.sin(o.yaw) * Math.cos(o.el), Math.sin(o.el), Math.cos(o.yaw) * Math.cos(o.el)).multiplyScalar(o.dist).add(at); camera.lookAt(at);
  stage.renderGullShadow(new THREE.Vector3(0, 0.6, 0)); stage.renderFolkShadow(new THREE.Vector3(0, 0.6, 0)); renderer.render(scene, camera);
};

// ---- people: view2({ who, act, t, g, v, ...camera }) ----
import { HumanRig, PEOPLE_COLOR } from './people/HumanRig.ts';
import { CAST } from './people/rig.ts';
import { strike } from './people/poses.ts';
const pb = { geometry: Object.assign({}, ...(await Promise.all(CAST.map((c) => loadBaked(`assets/${c}.bin`)))).map((x) => x.geometry)) as Record<string, THREE.BufferGeometry> }, ib = await loadBaked('assets/items.bin'), pm = surface({ name: 'people', side: THREE.DoubleSide, color: PEOPLE_COLOR }), folk: Record<string, HumanRig> = {};
for (const [n, g] of Object.entries(pb.geometry)) { folk[n] = new HumanRig(g, pm); folk[n].mesh.layers.enable(1); folk[n].mesh.visible = false; folk[n].mesh.frustumCulled = false; scene.add(folk[n].mesh); }
const im = surface({ name: 'items', side: THREE.DoubleSide }); const shelf = new THREE.Group(); Object.values(ib.geometry).forEach((g, i) => { const m = new THREE.Mesh(g, im); m.layers.enable(1); m.position.set((i % 5) * 0.5 - 1, 0.02, Math.floor(i / 5) * 0.55 - 0.5); shelf.add(m); }); shelf.visible = false; scene.add(shelf);
(window as any).view2 = (o: any) => { rig.mesh.visible = false; for (const f of Object.values(folk)) f.mesh.visible = false; shelf.visible = !!o.items; if (o.who) { const f = folk[o.who]; f.mesh.visible = true; strike(f.pose, o.act ?? 'stand', o.t ?? 1, o.g ?? 0, o.v ?? 1.4, 1); Object.assign(f.pose, o.pose); f.splat = o.splat ?? 0; f.apply(); f.mesh.updateMatrixWorld(true); } (window as any).view({ fov: 30, ...o, pose: {} }); };
// one item on its own, or the light gull used for the gang: view3({ item | mate, ...camera })
const solo = new THREE.Mesh(new THREE.BufferGeometry(), im); solo.layers.enable(1); scene.add(solo); solo.visible = false; const lite = new GullRig(b.geometry.mate, b.meta.fold); lite.mesh.visible = false; scene.add(lite.mesh);
(window as any).view3 = (o: any) => { (window as any).view2({ ...o }); solo.visible = !!o.item; if (o.item) solo.geometry = ib.geometry[o.item]; lite.mesh.visible = !!o.mate; if (o.mate) { Object.assign(lite.pose, rest, o.pose); lite.apply(); } (window as any).view({ fov: 30, ...o, pose: {} }); };
(window as any).ready = true;
