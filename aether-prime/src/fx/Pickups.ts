// 3D-moertjes, schroeven en gezondheidsbolletjes die stuiteren en magnetisch naar Kael vliegen.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { addOutlineNormals, makeToonMaterial, outlineMaterial } from '../core/toon';
import { rand } from '../core/math';
import type { World } from '../world/World';

type Kind = 'nut' | 'screw' | 'health';
interface Pickup {
  kind: Kind;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  value: number;
  age: number;
  spin: number;
  magnet: boolean;
  dead: boolean;
}

const CAP = 400;

export class Pickups {
  private items: Pickup[] = [];
  private meshes: Record<Kind, THREE.InstancedMesh[]>;
  private dummy = new THREE.Object3D();

  constructor(scene: THREE.Scene, private world: World) {
    const make = (geo: THREE.BufferGeometry, color: number, emissive: number) => {
      addOutlineNormals(geo);
      const mat = makeToonMaterial(color, false);
      mat.emissive.set(emissive);
      const meshes = [new THREE.InstancedMesh(geo, mat, CAP), new THREE.InstancedMesh(geo, outlineMaterial(0.022), CAP)];
      for (const m of meshes) {
        m.count = 0;
        m.frustumCulled = false;
        scene.add(m);
      }
      return meshes;
    };
    const nut = new THREE.TorusGeometry(0.17, 0.085, 5, 6).toNonIndexed();
    const screw = mergeGeometries([
      new THREE.CylinderGeometry(0.06, 0.03, 0.34, 8),
      new THREE.CylinderGeometry(0.14, 0.14, 0.09, 6).translate(0, 0.2, 0),
    ]).toNonIndexed();
    const orb = new THREE.IcosahedronGeometry(0.24, 1);
    this.meshes = { nut: make(nut, 0xffc629, 0x553300), screw: make(screw, 0xffb03a, 0x442200), health: make(orb, 0x4dff7c, 0x117733) };
  }

  private add(kind: Kind, pos: THREE.Vector3, value: number): void {
    this.items.push({
      kind,
      pos: pos.clone(),
      vel: new THREE.Vector3(rand(-4, 4), rand(4, 9), rand(-4, 4)),
      value,
      age: 0,
      spin: rand(0, 6),
      magnet: false,
      dead: false,
    });
  }

  /** Spat `total` Bolts uit elkaar in losse moertjes en schroeven. */
  scatter(pos: THREE.Vector3, total: number): void {
    const count = Math.min(18, Math.max(3, Math.round(total / 5)));
    const each = Math.floor(total / count);
    let rest = total - each * count;
    for (let i = 0; i < count; i++) this.add(i % 3 === 2 ? 'screw' : 'nut', pos, each + (rest-- > 0 ? 1 : 0));
  }

  health(pos: THREE.Vector3): void {
    this.add('health', pos, 20);
  }

  clear(): void {
    this.items.length = 0;
  }

  update(dt: number, target: THREE.Vector3, needsHealth: boolean, collect: (kind: 'bolt' | 'health', value: number) => void): void {
    for (const p of this.items) {
      p.age += dt;
      p.spin += dt * 4;
      const d = p.pos.distanceTo(target);
      const wanted = p.kind !== 'health' || needsHealth;
      if (wanted && p.age > 0.45 && d < 8) p.magnet = true;
      if (p.magnet && wanted) {
        const speed = Math.min(30, 8 + p.age * 14);
        p.vel.lerp(target.clone().sub(p.pos).normalize().multiplyScalar(speed), Math.min(1, dt * 9));
        p.pos.addScaledVector(p.vel, dt);
        if (d < 0.9) {
          p.dead = true;
          collect(p.kind === 'health' ? 'health' : 'bolt', p.value);
        }
      } else {
        p.magnet = false;
        p.vel.y -= 22 * dt;
        const prevY = p.pos.y;
        p.pos.addScaledVector(p.vel, dt);
        const ground = this.world.groundHeight(p.pos.x, p.pos.z, 0.15, prevY + 0.1) + 0.22;
        if (p.pos.y < ground) {
          p.pos.y = ground;
          p.vel.y = Math.abs(p.vel.y) > 2 ? -p.vel.y * 0.5 : 0;
          p.vel.x *= 0.75;
          p.vel.z *= 0.75;
        }
        const r = Math.hypot(p.pos.x, p.pos.z);
        if (r > this.world.radius - 1) p.pos.multiply(new THREE.Vector3((this.world.radius - 1) / r, 1, (this.world.radius - 1) / r));
      }
      if (p.age > 90) p.dead = true;
    }
    this.items = this.items.filter((p) => !p.dead);

    const counts: Record<Kind, number> = { nut: 0, screw: 0, health: 0 };
    for (const p of this.items) {
      const i = counts[p.kind];
      if (i >= CAP) continue;
      counts[p.kind]++;
      this.dummy.position.copy(p.pos);
      this.dummy.rotation.set(p.spin * 0.7, p.spin, 0);
      this.dummy.updateMatrix();
      for (const m of this.meshes[p.kind]) m.setMatrixAt(i, this.dummy.matrix);
    }
    for (const kind of Object.keys(counts) as Kind[]) {
      for (const m of this.meshes[kind]) {
        m.count = counts[kind];
        m.instanceMatrix.needsUpdate = true;
      }
    }
  }
}
