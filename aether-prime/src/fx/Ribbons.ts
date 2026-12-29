// Linten: het spoor achter een wapenzwaai en Kaels wapperende sjaals.
import * as THREE from 'three';
import { makeToonMaterial } from '../core/toon';

function ribbonGeometry(count: number, colored: boolean): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 6), 3).setUsage(THREE.DynamicDrawUsage));
  if (colored) geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(count * 6), 3).setUsage(THREE.DynamicDrawUsage));
  const index: number[] = [];
  for (let i = 0; i < count - 1; i++) {
    const a = i * 2;
    index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  geo.setIndex(index);
  return geo;
}

const SAMPLES = 40;

export class SwingTrail {
  private points: { a: THREE.Vector3; b: THREE.Vector3; age: number }[] = [];
  private mesh: THREE.Mesh;
  private color = new THREE.Color();
  private life = 0.17;

  constructor(scene: THREE.Scene) {
    this.mesh = new THREE.Mesh(
      ribbonGeometry(SAMPLES, true),
      new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
    );
    this.mesh.frustumCulled = false;
    scene.add(this.mesh);
  }

  push(a: THREE.Vector3, b: THREE.Vector3, color: number): void {
    this.color.set(color);
    const last = this.points[0];
    // Tussenpunten maken de boog vloeiend bij snelle slagen.
    if (last && last.age < 0.08) {
      for (let i = 1; i < 3; i++) {
        this.points.unshift({ a: last.a.clone().lerp(a, i / 3), b: last.b.clone().lerp(b, i / 3), age: (last.age * (3 - i)) / 3 });
      }
    }
    this.points.unshift({ a: a.clone(), b: b.clone(), age: 0 });
  }

  clear(): void {
    this.points.length = 0;
  }

  update(dt: number): void {
    for (const p of this.points) p.age += dt;
    this.points = this.points.filter((p) => p.age < this.life).slice(0, SAMPLES);
    const pos = this.mesh.geometry.getAttribute('position') as THREE.BufferAttribute;
    const col = this.mesh.geometry.getAttribute('color') as THREE.BufferAttribute;
    this.points.forEach((p, i) => {
      const f = (1 - p.age / this.life) ** 2;
      pos.setXYZ(i * 2, p.a.x, p.a.y, p.a.z);
      pos.setXYZ(i * 2 + 1, p.b.x, p.b.y, p.b.z);
      col.setXYZ(i * 2, this.color.r * f * 0.02, this.color.g * f * 0.02, this.color.b * f * 0.02);
      col.setXYZ(i * 2 + 1, this.color.r * f * 0.75, this.color.g * f * 0.75, this.color.b * f * 0.75);
    });
    this.mesh.geometry.setDrawRange(0, Math.max(0, this.points.length - 1) * 6);
    pos.needsUpdate = col.needsUpdate = true;
  }
}

const LINKS = 9;
const SEGMENT = 0.15;

/** Verlet-ketting die als stoffen lint wordt getekend. */
export class Scarf {
  readonly mesh: THREE.Mesh;
  private pos = Array.from({ length: LINKS }, () => new THREE.Vector3());
  private prev = Array.from({ length: LINKS }, () => new THREE.Vector3());
  private ready = false;

  constructor(scene: THREE.Scene, color: number, private phase: number) {
    const mat = makeToonMaterial(color, false);
    mat.side = THREE.DoubleSide;
    mat.emissive.set(color).multiplyScalar(0.12);
    this.mesh = new THREE.Mesh(ribbonGeometry(LINKS, false), mat);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = true;
    scene.add(this.mesh);
  }

  update(dt: number, time: number, anchor: THREE.Vector3, forward: THREE.Vector3, floor: number): void {
    if (!this.ready || this.pos[0].distanceTo(anchor) > 3) {
      this.ready = true;
      this.pos.forEach((p, i) => p.copy(anchor).addScaledVector(forward, -i * SEGMENT * 0.6).setY(anchor.y - i * SEGMENT * 0.8));
      this.pos.forEach((p, i) => this.prev[i].copy(p));
    }
    const h = Math.min(dt, 1 / 40);
    this.pos[0].copy(anchor);
    const side = new THREE.Vector3(-forward.z, 0, forward.x);
    for (let i = 1; i < LINKS; i++) {
      const p = this.pos[i];
      const v = p.clone().sub(this.prev[i]).multiplyScalar(0.9);
      this.prev[i].copy(p);
      p.add(v);
      p.y -= 7 * h * h;
      p.addScaledVector(forward, -(3 + Math.sin(time * 7 + i * 0.8 + this.phase)) * h * h);
      p.addScaledVector(side, Math.sin(time * 5 + i + this.phase) * 2.2 * h * h);
    }
    for (let k = 0; k < 2; k++) {
      for (let i = 1; i < LINKS; i++) {
        const p = this.pos[i];
        // Achter de rug en boven de vloer blijven.
        const front = (p.x - anchor.x) * forward.x + (p.z - anchor.z) * forward.z;
        if (front > -0.02) p.addScaledVector(forward, -front - 0.02);
        p.y = Math.max(p.y, floor + 0.04);
        const d = p.clone().sub(this.pos[i - 1]);
        p.copy(this.pos[i - 1]).addScaledVector(d.normalize(), SEGMENT);
      }
    }
    const attr = this.mesh.geometry.getAttribute('position') as THREE.BufferAttribute;
    this.pos.forEach((p, i) => {
      const w = 0.13 * (1 - (i / LINKS) * 0.55);
      attr.setXYZ(i * 2, p.x - side.x * w, p.y, p.z - side.z * w);
      attr.setXYZ(i * 2 + 1, p.x + side.x * w, p.y, p.z + side.z * w);
    });
    attr.needsUpdate = true;
    this.mesh.geometry.computeVertexNormals();
  }
}
