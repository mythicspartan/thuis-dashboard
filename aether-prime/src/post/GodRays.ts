// Gouden lichtstralen: een maskerbeeld van de zon (met alles ervoor zwart) wordt radiaal uitgesmeerd.
import * as THREE from 'three';
import { FullScreenQuad, Pass } from 'three/addons/postprocessing/Pass.js';

export class GodRaysPass extends Pass {
  private target = new THREE.WebGLRenderTarget(1, 1);
  private black = new THREE.MeshBasicMaterial({ color: 0x000000, fog: false });
  private sunScene = new THREE.Scene();
  private sun: THREE.Sprite;
  private quad: FullScreenQuad;
  private material: THREE.ShaderMaterial;
  private hidden: THREE.Object3D[] = [];
  private screen = new THREE.Vector3();
  private facing = new THREE.Vector3();

  constructor(private scene: THREE.Scene, private camera: THREE.PerspectiveCamera, private direction: THREE.Vector3, private sky: THREE.Object3D[]) {
    super();
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d')!;
    const glow = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    glow.addColorStop(0, '#fff');
    glow.addColorStop(0.25, '#ffe2a0');
    glow.addColorStop(1, '#000');
    g.fillStyle = glow;
    g.fillRect(0, 0, 128, 128);
    this.sun = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    this.sun.scale.setScalar(78);
    this.sunScene.add(this.sun);

    this.material = new THREE.ShaderMaterial({
      uniforms: { tDiffuse: { value: null }, tMask: { value: this.target.texture }, center: { value: new THREE.Vector2() }, strength: { value: 0 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: /* glsl */ `
        uniform sampler2D tDiffuse, tMask; uniform vec2 center; uniform float strength; varying vec2 vUv;
        void main(){
          vec2 step = (center - vUv) / 48.0;
          vec2 uv = vUv + step * fract(sin(dot(vUv, vec2(12.9898, 78.233))) * 43758.5453);
          float sum = 0.0, weight = 1.0;
          for (int i = 0; i < 48; i++) { sum += texture2D(tMask, uv).r * weight; weight *= 0.95; uv += step; }
          gl_FragColor = texture2D(tDiffuse, vUv) + vec4(1.0, 0.72, 0.36, 0.0) * sum * strength * 0.052;
        }`,
      depthTest: false,
      depthWrite: false,
    });
    this.quad = new FullScreenQuad(this.material);
  }

  setSize(w: number, h: number): void {
    this.target.setSize(Math.max(1, w >> 2), Math.max(1, h >> 2));
  }

  render(renderer: THREE.WebGLRenderer, write: THREE.WebGLRenderTarget, read: THREE.WebGLRenderTarget): void {
    this.camera.getWorldDirection(this.facing);
    const facing = this.facing.dot(this.direction);
    const strength = THREE.MathUtils.smoothstep(facing, 0.15, 0.75);
    if (strength > 0) {
      this.screen.copy(this.camera.position).addScaledVector(this.direction, 300).project(this.camera);
      this.material.uniforms.center.value.set(this.screen.x * 0.5 + 0.5, this.screen.y * 0.5 + 0.5);
      this.sun.position.copy(this.camera.position).addScaledVector(this.direction, 300);
      this.renderMask(renderer);
    }
    this.material.uniforms.strength.value = strength;
    this.material.uniforms.tDiffuse.value = read.texture;
    renderer.setRenderTarget(this.renderToScreen ? null : write);
    this.quad.render(renderer);
  }

  private renderMask(renderer: THREE.WebGLRenderer): void {
    const { scene } = this;
    const hide = (o: THREE.Object3D) => {
      if (!o.visible) return;
      o.visible = false;
      this.hidden.push(o);
    };
    this.sky.forEach(hide);
    scene.traverseVisible((o) => {
      const m = (o as THREE.Mesh).material as THREE.Material | undefined;
      if (o instanceof THREE.Points || o instanceof THREE.Sprite || (m && !Array.isArray(m) && m.transparent)) this.hidden.push(o);
    });
    for (const o of this.hidden) o.visible = false;

    const autoClear = renderer.autoClear;
    const shadows = renderer.shadowMap.autoUpdate;
    const clear = renderer.getClearAlpha();
    const fog = scene.fog;
    renderer.shadowMap.autoUpdate = false;
    renderer.setRenderTarget(this.target);
    renderer.setClearColor(0x000000, 1);
    renderer.clear();
    renderer.autoClear = false;
    renderer.render(this.sunScene, this.camera);
    scene.fog = null;
    scene.overrideMaterial = this.black;
    renderer.render(scene, this.camera);
    scene.overrideMaterial = null;
    scene.fog = fog;
    renderer.autoClear = autoClear;
    renderer.shadowMap.autoUpdate = shadows;
    renderer.setClearAlpha(clear);

    for (const o of this.hidden) o.visible = true;
    this.hidden.length = 0;
  }
}
