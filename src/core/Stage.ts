import * as THREE from 'three';
import { shared, SUN_DIR, SUN_COLOR } from './materials.ts';

/** Renderer plus a tight, crisp shadow map that follows only the gull. */
export class Stage {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(55, 1, 0.08, 900);
  readonly sun = new THREE.DirectionalLight(SUN_COLOR, 3.4);
  private shadowCam = new THREE.OrthographicCamera(-1.5, 1.5, 1.5, -1.5, 0.1, 40);
  private shadowRT: THREE.WebGLRenderTarget;
  private depthMat = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide });
  private bias = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', alpha: false, stencil: false });
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.info.autoReset = false;
    const d = new THREE.DepthTexture(1024, 1024, THREE.UnsignedIntType);
    d.compareFunction = THREE.LessEqualCompare; d.minFilter = d.magFilter = THREE.LinearFilter;
    this.shadowRT = new THREE.WebGLRenderTarget(1024, 1024, { depthTexture: d });
    shared.uGullShadow.value = d;
    this.shadowCam.layers.set(1);
    this.sun.position.copy(SUN_DIR).multiplyScalar(60);
    this.scene.add(this.sun, this.sun.target);
  }

  renderGullShadow(at: THREE.Vector3) {
    const c = this.shadowCam;
    c.position.copy(at).addScaledVector(SUN_DIR, 14); c.lookAt(at); c.near = 0.1; c.far = 60; c.updateProjectionMatrix(); c.updateMatrixWorld();
    shared.uGullShadowMatrix.value.multiplyMatrices(this.bias, c.projectionMatrix).multiply(c.matrixWorldInverse);
    const r = this.renderer, auto = r.shadowMap.autoUpdate, need = r.shadowMap.needsUpdate;
    r.shadowMap.autoUpdate = false; r.shadowMap.needsUpdate = false;
    this.scene.overrideMaterial = this.depthMat; r.setRenderTarget(this.shadowRT); r.clear(); r.render(this.scene, c); r.setRenderTarget(null);
    this.scene.overrideMaterial = null; r.shadowMap.autoUpdate = auto; r.shadowMap.needsUpdate = need;
  }
}
