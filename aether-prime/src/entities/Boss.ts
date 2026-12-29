// Overlord Malakor: grondslag, orb-salvo's, stormloop, drones oproepen en (bij razernij) meteoren.
import * as THREE from 'three';
import { dampAngle, fromYaw, pick, rand, yawOf } from '../core/math';
import { Enemy } from './Enemy';
import type { Game } from '../game';

type Attack = 'slam' | 'volley' | 'charge' | 'summon' | 'meteor';

interface Wave {
  origin: THREE.Vector3;
  radius: number;
  hit: boolean;
}

export class Boss extends Enemy {
  private attack: Attack = 'volley';
  private shots = 0;
  private waves: Wave[] = [];
  private meteors: { pos: THREE.Vector3; time: number }[] = [];
  enraged = false;
  private last: Attack = 'charge';

  constructor(game: Game, spawn: THREE.Vector3) {
    super(game, 'boss', spawn);
    this.cooldown = 2;
    this.yaw = Math.PI;
  }

  protected think(dt: number, to: THREE.Vector3, dist: number, want: THREE.Vector3): void {
    const speed = this.stats.speed * (this.enraged ? 1.45 : 1);
    const face = yawOf(to.x, to.z);
    const haste = this.enraged ? 0.7 : 1;

    if (this.state === 'chase') {
      this.yaw = dampAngle(this.yaw, face, 4, dt);
      if (dist > 6) want.copy(fromYaw(face).multiplyScalar(speed));
      // Malakor zit niet vast: hij springt naar de speler als die hoger staat.
      if (this.onGround && to.y > 1.5 && dist < 20 && this.cooldown <= 0.3) {
        this.vel.y = Math.sqrt(2 * 28 * (to.y + 2));
        this.vel.x = to.x;
        this.vel.z = to.z;
        this.onGround = false;
      }
      if (this.cooldown <= 0 && this.onGround) this.choose(dist);
    } else if (this.state === 'windup') {
      this.yaw = dampAngle(this.yaw, face, this.attack === 'charge' ? 6 : 3, dt);
      if (this.stateTime > 0.9 * haste) {
        this.setState('attack');
        this.shots = 0;
        if (this.attack === 'slam') this.slam();
        if (this.attack === 'summon') this.summon();
        if (this.attack === 'meteor') this.callMeteors();
        if (this.attack === 'charge') this.game.audio.roar();
      }
    } else if (this.state === 'attack') {
      if (this.attack === 'volley') {
        this.yaw = dampAngle(this.yaw, face, 5, dt);
        if (this.stateTime > this.shots * 0.22 * haste) {
          this.shots++;
          const from = this.pos.clone().add(new THREE.Vector3(0, 3.6, 0)).addScaledVector(this.forward(), 2);
          for (const off of [-0.22, 0, 0.22]) {
            const dir = this.game.player.center().sub(from).normalize();
            dir.applyAxisAngle(new THREE.Vector3(0, 1, 0), off + rand(-0.05, 0.05));
            this.game.enemyBolt(from, dir.multiplyScalar(17), 9, 0xff2d9a, 0.4);
          }
          this.game.audio.laser();
        }
        if (this.shots >= (this.enraged ? 9 : 6)) this.setState('recover');
      } else if (this.attack === 'charge') {
        want.copy(this.forward().multiplyScalar(19));
        this.game.fx.burst(this.pos, 0xff2d9a, 4, 5, 0.4);
        if (dist < this.radius + 1.2 && Math.abs(to.y) < 4) this.game.hurtPlayer(26, this.pos);
        if (this.stateTime > 1.1) this.setState('recover');
      } else if (this.stateTime > 0.5) this.setState('recover');
    } else if (this.stateTime > 1.1 * haste) {
      this.cooldown = rand(0.6, 1.4) * haste;
      this.setState('chase');
    }
  }

  private choose(dist: number): void {
    const options: Attack[] = dist < 10 ? ['slam', 'slam', 'volley', 'charge'] : ['volley', 'charge', 'summon', 'slam'];
    if (this.enraged) options.push('meteor', 'meteor');
    const filtered = options.filter((o) => o !== this.last);
    this.attack = pick(filtered);
    this.last = this.attack;
    this.setState('windup');
    const warn = { slam: 'SPRING!', volley: 'SALVO!', charge: 'STORMLOOP!', summon: 'KOM, DRONES!', meteor: 'METEOREN!' }[this.attack];
    this.game.fx.comic(this.pos.clone().add(new THREE.Vector3(0, this.height + 0.5, 0)), warn);
  }

  private slam(): void {
    this.waves.push({ origin: this.pos.clone(), radius: 1, hit: false });
    if (this.enraged) this.waves.push({ origin: this.pos.clone(), radius: -7, hit: false });
    this.game.audio.slam();
    this.game.smashCrates(this.pos.clone().setY(this.pos.y + 1), 5);
    this.game.fx.shake = 1;
    this.game.fx.comic(this.pos.clone().add(new THREE.Vector3(0, 1.5, 0)), 'BOOM!');
  }

  private summon(): void {
    const count = this.enraged ? 3 : 2;
    const drones = this.game.enemies.filter((e) => e.kind === 'drone' && !e.dead).length;
    for (let i = 0; i < Math.min(count, 4 - drones); i++) {
      this.game.spawnEnemy('drone', this.pos.clone().add(new THREE.Vector3(rand(-6, 6), 6, rand(-6, 6))));
    }
    this.game.audio.roar();
  }

  private callMeteors(): void {
    for (let i = 0; i < 9; i++) {
      const p = this.game.player.pos.clone();
      if (i > 0) p.add(new THREE.Vector3(rand(-9, 9), 0, rand(-9, 9)));
      p.y = this.game.world.groundHeight(p.x, p.z, 0.3, p.y + 1);
      this.meteors.push({ pos: p, time: 1.2 + i * 0.14 });
    }
    this.game.audio.roar();
  }

  update(dt: number): void {
    if (!this.enraged && this.hp < this.maxHp * 0.5) {
      this.enraged = true;
      this.game.audio.roar();
      this.game.ui.banner('MALAKOR IS WOEDEND!', 'Meteoren en dubbele schokgolven');
      this.game.fx.explosion(this.center(), 6, 0xff2d9a);
    }
    super.update(dt);
    if (this.dead) return;

    const player = this.game.player;
    for (const w of this.waves) {
      w.radius += dt * 15;
      if (w.radius <= 1) continue;
      const at = w.origin.clone().add(new THREE.Vector3(0, 0.25, 0));
      for (let i = 0; i < 5; i++) {
        const a = rand(0, Math.PI * 2);
        this.game.fx.particle(at.clone().add(new THREE.Vector3(Math.cos(a) * w.radius, 0, Math.sin(a) * w.radius)), new THREE.Vector3(0, rand(1, 3), 0), 0xff2d9a, 0.55, 0.3);
      }
      if (Math.floor(w.radius * 2) % 5 === 0) this.game.fx.ring(at, w.radius, 0xff2d9a, 0.15);
      const d = Math.hypot(player.pos.x - w.origin.x, player.pos.z - w.origin.z);
      if (!w.hit && Math.abs(d - w.radius) < 0.8 && player.pos.y - w.origin.y < 0.9 && player.pos.y - w.origin.y > -2) {
        w.hit = true;
        this.game.hurtPlayer(20, w.origin);
      }
    }
    this.waves = this.waves.filter((w) => w.radius < 30);

    for (const m of this.meteors) {
      m.time -= dt;
      if (Math.random() < dt * 14) this.game.fx.ring(m.pos.clone().add(new THREE.Vector3(0, 0.08, 0)), 2.6, 0xff3a3a, 0.3);
      if (m.time < 0.35) {
        this.game.fx.particle(m.pos.clone().add(new THREE.Vector3(0, m.time * 40, 0)), new THREE.Vector3(), 0xff6a2a, 2.2, 0.15);
      }
      if (m.time <= 0) {
        this.game.fx.explosion(m.pos, 2.6, 0xff4a6a);
        this.game.audio.explosion();
        this.game.fx.shake = Math.max(this.game.fx.shake, 0.4);
        if (player.center().distanceTo(m.pos) < 3) this.game.hurtPlayer(18, m.pos);
      }
    }
    this.meteors = this.meteors.filter((m) => m.time > 0);
  }

  private shown = '';

  protected animate(dt: number): void {
    const { root, body, character } = this.model;
    const a = character!.animator;
    root.position.copy(this.pos);
    root.rotation.y = this.yaw;
    body.scale.setScalar(Math.min(1, this.age / 0.7));
    const speed = Math.hypot(this.vel.x, this.vel.z);
    const phase = `${this.state}:${this.attack}`;
    const fresh = phase !== this.shown;
    this.shown = phase;
    const busy = this.state === 'windup' || this.state === 'attack';
    if (this.danceTime > 0) a.full('Cheer', { speed: 1 });
    else if (this.age < 1.6) a.full('Taunt', { duration: 1.6 });
    else if (busy && this.attack === 'charge') a.full(this.state === 'windup' ? 'Taunt' : 'Running_A', { speed: 1.5 });
    else if (busy && this.attack === 'slam') {
      // Start bij het ophalen; de klap valt als de aanval ingaat.
      if (this.state === 'windup') a.full('2H_Melee_Attack_Chop', { duration: (this.enraged ? 0.63 : 0.9) * 2, restart: fresh });
    } else if (busy && this.attack === 'volley') {
      a.full(this.state === 'windup' ? 'Spellcasting' : 'Spellcast_Shoot', { speed: this.state === 'windup' ? 1 : 3 });
    } else if (busy) a.full('Spellcast_Raise', { duration: 1.1, restart: fresh && this.state === 'windup' });
    else if (speed > 0.5) a.full('Walking_A', { speed: speed / 5 });
    else a.full('Idle');
    a.update(dt);
  }
}
