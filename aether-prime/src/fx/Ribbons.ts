// Het lichtspoor achter een wapenzwaai.
import * as THREE from 'three';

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
