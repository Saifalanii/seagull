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
  stage.renderGullShadow(new THREE.Vector3(0, 0.6, 0)); renderer.render(scene, camera);
};
(window as any).ready = true;
