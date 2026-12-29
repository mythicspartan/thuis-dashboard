// Disco-Drone (Q) en Mini-Bot Zwerm (F).
import * as THREE from 'three';
import { clamp, rand } from '../core/math';
import { PartBuilder, disposeModel } from '../core/toon';
import type { Enemy } from '../entities/Enemy';
import type { Game } from '../game';
import type { WeaponSystem } from './WeaponSystem';

const DISCO_COLORS = [0xff4fd8, 0x57e8ff, 0xffe14d, 0x8dff5a, 0xb46bff, 0xff6a3a];

interface Disco {
  group: THREE.Group;
  ball: THREE.Group;
  lights: THREE.Mesh[];
  target: THREE.Vector3;
  time: number;
  laser: number;
  tagged: Set<Enemy>;
}
interface Spider {
  mesh: THREE.Group;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  onGround: boolean;
  radius: number;
  height: number;
  time: number;
}

export class Gadgets {
  cooldown = { disco: 0, spiders: 0 };
  private disco: Disco | null = null;
  private spiders: Spider[] = [];

  constructor(private game: Game, private weapons: WeaponSystem) {}

  maxCooldown(id: 'disco' | 'spiders'): number {
    return id === 'disco' ? 18 : 11;
  }

  get discoActive(): boolean {
    return this.disco !== null;
  }

  throwDisco(): void {
    if (this.cooldown.disco > 0) {
      this.game.audio.deny();
      return;
    }
    this.cooldown.disco = this.maxCooldown('disco');
    this.removeDisco();
    const { player, fx } = this.game;
    player.companionThrow = 0.45;

    // Landingspunt: waar de speler naar kijkt, maximaal 14 m ver.
    const aim = this.game.aimPoint();
    const to = aim.sub(player.pos).setY(0);
    const dist = clamp(to.length(), 3, 14);
    to.normalize();
    const hit = this.game.world.raycast(player.center(), to, dist);
    const target = player.pos.clone().addScaledVector(to, hit ? Math.max(1, hit.dist - 1) : dist);
    target.y = this.game.world.groundHeight(target.x, target.z, 0.5, player.pos.y + 3) + 3.4;

    const group = new THREE.Group();
    const b = new PartBuilder();
    b.add(new THREE.IcosahedronGeometry(0.62, 1), 0xd6dcf5);
    for (let i = 0; i < 26; i++) {
      const v = new THREE.Vector3().randomDirection().multiplyScalar(0.62);
      b.octa(0.08, DISCO_COLORS[i % 6], { pos: [v.x, v.y, v.z], glow: 2.2 });
    }
    b.cyl(0.04, 0.04, 0.3, 0x555a70, { pos: [0, 0.75, 0] });
    b.torus(0.3, 0.035, 0x57e8ff, { pos: [0, 0.92, 0], rot: [Math.PI / 2, 0, 0], glow: 2 });
    const ball = b.build();
    group.add(ball);

    const cone = new THREE.ConeGeometry(1.1, 5.5, 20, 1, true).translate(0, -2.75, 0);
    const lights = DISCO_COLORS.map((color) => {
      const m = new THREE.Mesh(
        cone,
        new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.17, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
      );
      group.add(m);
      return m;
    });
    group.position.copy(player.companion.root.position);
    this.game.scene.add(group);
    this.disco = { group, ball, lights, target, time: 6 + this.weapons.level('disco') * 0.5, laser: 0.5, tagged: new Set() };
    fx.comic(player.pos.clone().add(new THREE.Vector3(0, 3, 0)), 'DISCO!');
  }

  releaseSpiders(): void {
    if (!this.weapons.owned.has('spiders')) return;
    if (this.cooldown.spiders > 0) {
      this.game.audio.deny();
      return;
    }
    this.cooldown.spiders = this.maxCooldown('spiders');
    const { player, audio } = this.game;
    const level = this.weapons.level('spiders');
    const count = level >= 5 ? 9 : 3 + level;
    for (let i = 0; i < count; i++) {
      const b = new PartBuilder();
      b.ball(0.24, 0x3c3a5e, { scale: [1, 0.7, 1.15] });
      b.ball(0.1, 0xff3a3a, { pos: [0, 0.14, -0.05], glow: 2.4 });
      for (const s of [-1, 1]) b.ball(0.05, 0xffd23a, { pos: [s * 0.09, 0.04, 0.26], glow: 2 });
      for (const s of [-1, 1]) for (const z of [-0.18, 0, 0.18]) {
        b.box(0.34, 0.05, 0.05, 0xf0b63a, { pos: [s * 0.3, 0, z], rot: [0, s * z * 1.8, -s * 0.5] });
      }
      const mesh = b.build({ thickness: 0.014 });
      const a = player.yaw + (i / count - 0.5) * 2.4;
      const pos = player.pos.clone().add(new THREE.Vector3(Math.sin(a) * 0.9, 0.4, Math.cos(a) * 0.9));
      this.game.scene.add(mesh);
      this.spiders.push({ mesh, pos, vel: new THREE.Vector3(Math.sin(a) * 7, rand(4, 7), Math.cos(a) * 7), onGround: false, radius: 0.3, height: 0.4, time: 7 + rand(0, 1) });
    }
    audio.rocket();
  }

  private removeDisco(): void {
    if (!this.disco) return;
    this.game.scene.remove(this.disco.group);
    disposeModel(this.disco.group);
    for (const l of this.disco.lights) (l.material as THREE.Material).dispose();
    this.disco = null;
  }

  reset(): void {
    this.removeDisco();
    for (const s of this.spiders) {
      this.game.scene.remove(s.mesh);
      disposeModel(s.mesh);
    }
    this.spiders = [];
    this.cooldown.disco = this.cooldown.spiders = 0;
  }

  update(dt: number): void {
    this.cooldown.disco = Math.max(0, this.cooldown.disco - dt);
    this.cooldown.spiders = Math.max(0, this.cooldown.spiders - dt);
    this.updateDisco(dt);
    this.updateSpiders(dt);
  }

  private updateDisco(dt: number): void {
    const d = this.disco;
    if (!d) return;
    const { fx, audio, enemies } = this.game;
    const level = this.weapons.level('disco');
    const time = this.game.time;
    d.time -= dt;
    d.group.position.lerp(d.target, 1 - Math.exp(-4 * dt));
    d.ball.rotation.y += dt * 3;
    d.lights.forEach((l, i) => {
      const a = time * 2.2 + (i / d.lights.length) * Math.PI * 2;
      l.rotation.set(Math.sin(a) * 0.75, 0, Math.cos(a) * 0.75);
    });
    if (Math.random() < dt * 30) {
      const p = d.group.position.clone().add(new THREE.Vector3(rand(-4, 4), rand(-3, 1), rand(-4, 4)));
      fx.particle(p, new THREE.Vector3(0, 1, 0), DISCO_COLORS[Math.floor(rand(0, 6))], 0.22, 0.8);
    }

    const range = level >= 4 ? 13 : 10;
    const dancing: Enemy[] = [];
    for (const e of enemies) {
      if (e.dead || e.center().distanceTo(d.group.position) > range) continue;
      if (!d.tagged.has(e)) {
        d.tagged.add(e);
        e.dance(d.time);
        this.weapons.addXp('disco', 40);
        fx.comic(e.center().add(new THREE.Vector3(0, e.height * 0.6, 0)), '♪ DANS! ♪');
      }
      if (e.danceTime > 0) dancing.push(e);
    }
    if (level >= 2) {
      d.laser -= dt;
      if (d.laser <= 0 && dancing.length) {
        d.laser = level >= 3 ? 0.22 : 0.4;
        const e = dancing[Math.floor(rand(0, dancing.length))];
        fx.beam(d.group.position, e.center(), DISCO_COLORS[Math.floor(rand(0, 6))], 0.09, 0.18);
        this.game.damageEnemy(e, 9 + level * 3, 'disco', { ignoreShield: true });
        audio.laser();
      }
    }
    if (d.time <= 0) {
      fx.burst(d.group.position, 0xff4fd8, 40, 9);
      this.removeDisco();
    }
  }

  private updateSpiders(dt: number): void {
    const { world, fx, audio, enemies } = this.game;
    const level = this.weapons.level('spiders');
    this.spiders = this.spiders.filter((s) => {
      s.time -= dt;
      let target: Enemy | null = null;
      let best = 40;
      for (const e of enemies) {
        const d = e.pos.distanceTo(s.pos);
        if (!e.dead && d < best) {
          best = d;
          target = e;
        }
      }
      if (s.onGround) {
        if (target) {
          const to = target.pos.clone().sub(s.pos);
          const flat = Math.hypot(to.x, to.z) || 1;
          s.vel.x = (to.x / flat) * 11;
          s.vel.z = (to.z / flat) * 11;
          // Spring naar drones en hogere doelen.
          if (to.y > 0.8 && flat < 6) s.vel.y = Math.sqrt(2 * 28 * (to.y + 1));
        } else {
          s.vel.x *= 0.9;
          s.vel.z *= 0.9;
        }
      }
      s.vel.y -= 28 * dt;
      const bumped = world.move(s, dt);
      if (bumped && s.onGround && target) s.vel.y = 10;
      s.mesh.position.set(s.pos.x, s.pos.y + 0.22 + Math.abs(Math.sin(this.game.time * 22)) * 0.06, s.pos.z);
      s.mesh.rotation.y = Math.atan2(s.vel.x, s.vel.z);

      const reached = target && target.center().distanceTo(s.pos) < target.radius + 1.1;
      if (reached || s.time <= 0) {
        const radius = level >= 5 ? 4.2 : level >= 3 ? 3.4 : 2.7;
        const at = s.pos.clone().add(new THREE.Vector3(0, 0.4, 0));
        fx.explosion(at, radius * 0.7, 0xffb03a);
        audio.explosion();
        this.game.damageArea(at, radius, 24 + level * 7, 'spiders', { knock: 7 });
        this.game.scene.remove(s.mesh);
        disposeModel(s.mesh);
        return false;
      }
      return true;
    });
  }
}
