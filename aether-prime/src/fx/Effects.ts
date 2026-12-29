// Deeltjes, ringen, slagbogen, bliksem, brokstukken, schadegetallen en screenshake.
import * as THREE from 'three';
import { rand } from '../core/math';
import { makeToonMaterial } from '../core/toon';

const MAX = 5000;
const DEBRIS = 180;

interface Chunk {
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  rot: THREE.Euler;
  size: number;
  life: number;
  floor: number;
  color: THREE.Color;
}

interface Particle {
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  color: THREE.Color;
  size: number;
  life: number;
  max: number;
  gravity: number;
  drag: number;
}
interface Temp {
  obj: THREE.Mesh;
  life: number;
  max: number;
  update: (t: number, m: THREE.Mesh) => void;
  ownGeometry: boolean;
}
interface Label {
  el: HTMLDivElement;
  pos: THREE.Vector3;
  life: number;
  max: number;
  rise: number;
}

const unitRing = new THREE.RingGeometry(0.82, 1, 48).rotateX(-Math.PI / 2);
const unitSphere = new THREE.SphereGeometry(1, 16, 12);
const unitCyl = new THREE.CylinderGeometry(1, 1, 1, 5, 1, true).translate(0, 0.5, 0).rotateX(Math.PI / 2);

function additive(color: number, intensity: number, opacity = 1): THREE.MeshBasicMaterial {
  const c = new THREE.Color(color).multiplyScalar(intensity);
  return new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
}

export class Effects {
  private particles: Particle[] = [];
  private points: THREE.Points;
  private temps: Temp[] = [];
  private labels: Label[] = [];
  private layer: HTMLElement;
  shake = 0;
  private chunks: Chunk[] = [];
  private chunkMesh: THREE.InstancedMesh;
  private dummy = new THREE.Object3D();

  constructor(private scene: THREE.Scene, private camera: THREE.PerspectiveCamera, root: HTMLElement) {
    this.layer = document.createElement('div');
    this.layer.id = 'labels';
    root.appendChild(this.layer);

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MAX * 3), 3));
    geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(MAX * 3), 3));
    geo.setAttribute('size', new THREE.BufferAttribute(new Float32Array(MAX), 1));
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexColors: true,
      vertexShader: `attribute float size; varying vec3 vColor;
        void main(){ vColor = color; vec4 mv = modelViewMatrix * vec4(position,1.0);
          gl_PointSize = size * (520.0 / -mv.z); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `varying vec3 vColor;
        void main(){ float d = length(gl_PointCoord - 0.5); if (d > 0.5) discard;
          gl_FragColor = vec4(vColor, smoothstep(0.5, 0.15, d)); }`,
    });
    this.points = new THREE.Points(geo, mat);
    this.points.frustumCulled = false;
    scene.add(this.points);
    this.chunkMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), makeToonMaterial(0xffffff, false), DEBRIS);
    this.chunkMesh.setColorAt(0, new THREE.Color());
    this.chunkMesh.count = 0;
    this.chunkMesh.castShadow = true;
    this.chunkMesh.frustumCulled = false;
    scene.add(this.chunkMesh);
  }

  /** Brokstukken die wegspatten en blijven stuiteren. */
  debris(pos: THREE.Vector3, floor: number, colors: number[], count: number, size = 0.24): void {
    for (let i = 0; i < count; i++) {
      if (this.chunks.length >= DEBRIS) this.chunks.shift();
      this.chunks.push({
        pos: pos.clone(),
        vel: new THREE.Vector3(rand(-7, 7), rand(3, 11), rand(-7, 7)),
        rot: new THREE.Euler(rand(0, 6), rand(0, 6), 0),
        size: size * rand(0.5, 1.5),
        life: rand(1.6, 2.8),
        floor,
        color: new THREE.Color(colors[i % colors.length]),
      });
    }
  }

  /** Verschijningspoort voor vijanden. */
  portal(pos: THREE.Vector3, radius: number, height: number, color: number): void {
    const column = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, 1, 24, 1, true).translate(0, 0.5, 0), additive(color, 1.0, 0.4));
    column.position.copy(pos);
    this.temp(column, 0.7, (t, o) => {
      o.scale.set(1.2 - t, height * (1 + t), 1.2 - t);
      (o.material as THREE.MeshBasicMaterial).opacity = 0.4 * (1 - t);
    }, true);
    for (let i = 0; i < 3; i++) {
      const hoop = new THREE.Mesh(unitRing, additive(color, 2.2));
      hoop.position.copy(pos);
      this.temp(hoop, 0.8, (t, o) => {
        o.position.y = pos.y + ((t * 1.5 + i / 3) % 1) * height;
        o.scale.setScalar(radius * (1.6 - t * 0.6));
        (o.material as THREE.MeshBasicMaterial).opacity = 1 - t;
      });
    }
  }

  particle(pos: THREE.Vector3, vel: THREE.Vector3, color: number, size: number, life: number, gravity = 0, drag = 1, intensity = 1.8): void {
    if (this.particles.length >= MAX) return;
    this.particles.push({
      pos: pos.clone(),
      vel: vel.clone(),
      color: new THREE.Color(color).multiplyScalar(intensity),
      size,
      life,
      max: life,
      gravity,
      drag,
    });
  }

  burst(pos: THREE.Vector3, color: number, count: number, speed: number, size = 0.22, life = 0.6, gravity = 8): void {
    for (let i = 0; i < count; i++) {
      const v = new THREE.Vector3().randomDirection().multiplyScalar(speed * rand(0.3, 1));
      this.particle(pos, v, color, size * rand(0.6, 1.4), life * rand(0.6, 1.3), gravity, 2);
    }
  }

  private temp(obj: THREE.Mesh, life: number, update: Temp['update'], ownGeometry = false): void {
    this.scene.add(obj);
    update(0, obj);
    this.temps.push({ obj, life, max: life, update, ownGeometry });
  }

  ring(pos: THREE.Vector3, radius: number, color: number, life = 0.45): void {
    const m = new THREE.Mesh(unitRing, additive(color, 1.25, 0.8));
    m.position.copy(pos);
    this.temp(m, life, (t, o) => {
      o.scale.setScalar(Math.max(0.05, radius * Math.sqrt(t)));
      (o.material as THREE.MeshBasicMaterial).opacity = 1 - t;
    });
  }

  flash(pos: THREE.Vector3, radius: number, color: number, life = 0.25): void {
    const m = new THREE.Mesh(unitSphere, additive(color, 1.8, 0.8));
    m.position.copy(pos);
    this.temp(m, life, (t, o) => {
      o.scale.setScalar(radius * (0.3 + 0.7 * t));
      (o.material as THREE.MeshBasicMaterial).opacity = 0.8 * (1 - t);
    });
  }

  explosion(pos: THREE.Vector3, radius: number, color = 0xff8a2a): void {
    this.flash(pos, radius * 0.8, color, 0.3);
    this.ring(pos, radius * 1.3, color);
    this.burst(pos, color, 26, radius * 4, 0.4, 0.55, 6);
    this.burst(pos, 0xffe27a, 16, radius * 6, 0.18, 0.4, 10);
    for (let i = 0; i < 10; i++) {
      const v = new THREE.Vector3(rand(-1, 1), rand(0.3, 1.5), rand(-1, 1));
      this.particle(pos, v, 0x55456a, rand(0.6, 1.2), rand(0.6, 1), -1, 1.5, 0.5);
    }
  }

  /** Gloeiende halve maan voor melee-slagen. */
  slash(pos: THREE.Vector3, yaw: number, color: number, radius: number, tilt: number, dir: number): void {
    const geo = new THREE.RingGeometry(radius * 0.5, radius, 32, 1, -Math.PI * 0.15, Math.PI * 1.3).rotateX(Math.PI / 2);
    const m = new THREE.Mesh(geo, additive(color, 0.9, 0.35));
    m.position.copy(pos);
    m.rotation.order = 'YXZ';
    this.temp(
      m,
      0.22,
      (t, o) => {
        o.rotation.set(0, yaw - 0.45 + dir * (t - 0.5) * 1.8, tilt);
        o.scale.setScalar(0.85 + t * 0.25);
        (o.material as THREE.MeshBasicMaterial).opacity = 0.35 * (1 - t * t);
      },
      true,
    );
  }

  beam(from: THREE.Vector3, to: THREE.Vector3, color: number, width = 0.06, life = 0.12): void {
    const m = new THREE.Mesh(unitCyl, additive(color, 2.5));
    m.position.copy(from);
    m.lookAt(to);
    const len = from.distanceTo(to);
    this.temp(m, life, (t, o) => {
      o.scale.set(width * (1 - t * 0.7), width * (1 - t * 0.7), len);
      (o.material as THREE.MeshBasicMaterial).opacity = 1 - t;
    });
  }

  lightning(from: THREE.Vector3, to: THREE.Vector3, color = 0x9fd8ff, width = 0.07): void {
    let prev = from.clone();
    const segments = 7;
    for (let i = 1; i <= segments; i++) {
      const next = from.clone().lerp(to, i / segments);
      if (i < segments) next.add(new THREE.Vector3().randomDirection().multiplyScalar(0.7));
      this.beam(prev, next, color, width, 0.2);
      prev = next;
    }
    this.burst(to, color, 14, 7, 0.2, 0.35);
  }

  label(pos: THREE.Vector3, text: string, cls: string, life = 0.8, rise = 1.4): void {
    if (this.labels.length > 70) {
      this.labels[0].el.remove();
      this.labels.shift();
    }
    const el = document.createElement('div');
    el.className = `label ${cls}`;
    el.textContent = text;
    el.style.setProperty('--tilt', `${rand(-12, 12).toFixed(0)}deg`);
    this.layer.appendChild(el);
    this.labels.push({ el, pos: pos.clone().add(new THREE.Vector3(rand(-0.3, 0.3), 0, rand(-0.3, 0.3))), life, max: life, rise });
  }

  damageNumber(pos: THREE.Vector3, amount: number, crit = false): void {
    this.label(pos, String(Math.round(amount)), crit ? 'dmg crit' : 'dmg');
  }

  comic(pos: THREE.Vector3, word: string): void {
    this.label(pos, word, 'comic', 0.75, 0.8);
  }

  clear(): void {
    this.chunks.length = 0;
    this.particles.length = 0;
    for (const t of this.temps) this.remove(t);
    this.temps.length = 0;
    for (const l of this.labels) l.el.remove();
    this.labels.length = 0;
  }

  private remove(t: Temp): void {
    this.scene.remove(t.obj);
    (t.obj.material as THREE.Material).dispose();
    if (t.ownGeometry) t.obj.geometry.dispose();
  }

  update(dt: number): void {
    this.shake = Math.max(0, this.shake - dt * 2.2);

    this.chunks = this.chunks.filter((c) => (c.life -= dt) > 0);
    this.chunks.forEach((c, i) => {
      c.vel.y -= 24 * dt;
      c.pos.addScaledVector(c.vel, dt);
      if (c.pos.y < c.floor + c.size / 2) {
        c.pos.y = c.floor + c.size / 2;
        c.vel.y = Math.abs(c.vel.y) > 2 ? -c.vel.y * 0.4 : 0;
        c.vel.x *= 0.82;
        c.vel.z *= 0.82;
      } else {
        c.rot.x += dt * 8;
        c.rot.y += dt * 5;
      }
      this.dummy.position.copy(c.pos);
      this.dummy.rotation.copy(c.rot);
      this.dummy.scale.setScalar(c.size * Math.min(1, c.life * 2));
      this.dummy.updateMatrix();
      this.chunkMesh.setMatrixAt(i, this.dummy.matrix);
      this.chunkMesh.setColorAt(i, c.color);
    });
    this.chunkMesh.count = this.chunks.length;
    this.chunkMesh.instanceMatrix.needsUpdate = true;
    this.chunkMesh.instanceColor!.needsUpdate = true;

    const posAttr = this.points.geometry.getAttribute('position') as THREE.BufferAttribute;
    const colAttr = this.points.geometry.getAttribute('color') as THREE.BufferAttribute;
    const sizeAttr = this.points.geometry.getAttribute('size') as THREE.BufferAttribute;
    let n = 0;
    for (const p of this.particles) {
      p.life -= dt;
      if (p.life <= 0) continue;
      p.vel.y -= p.gravity * dt;
      p.vel.multiplyScalar(Math.max(0, 1 - p.drag * dt));
      p.pos.addScaledVector(p.vel, dt);
      const f = p.life / p.max;
      posAttr.setXYZ(n, p.pos.x, p.pos.y, p.pos.z);
      colAttr.setXYZ(n, p.color.r, p.color.g, p.color.b);
      sizeAttr.setX(n, p.size * (0.4 + 0.6 * f));
      this.particles[n++] = p;
    }
    this.particles.length = n;
    this.points.geometry.setDrawRange(0, n);
    posAttr.needsUpdate = colAttr.needsUpdate = sizeAttr.needsUpdate = true;

    this.temps = this.temps.filter((t) => {
      t.life -= dt;
      if (t.life <= 0) {
        this.remove(t);
        return false;
      }
      t.update(1 - t.life / t.max, t.obj);
      return true;
    });

    const v = new THREE.Vector3();
    this.labels = this.labels.filter((l) => {
      l.life -= dt;
      if (l.life <= 0) {
        l.el.remove();
        return false;
      }
      l.pos.y += l.rise * dt;
      v.copy(l.pos).project(this.camera);
      const visible = v.z < 1 && Math.abs(v.x) < 1.2 && Math.abs(v.y) < 1.2;
      l.el.style.display = visible ? '' : 'none';
      if (visible) {
        l.el.style.left = `${((v.x + 1) / 2) * 100}%`;
        l.el.style.top = `${((1 - v.y) / 2) * 100}%`;
        l.el.style.opacity = String(Math.min(1, (l.life / l.max) * 2.5));
      }
      return true;
    });
  }
}
