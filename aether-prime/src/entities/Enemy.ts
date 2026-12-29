// Vijand-AI: Cyber-Titanen (berserker, schildrobot, drone) en de basis voor Malakor.
import * as THREE from 'three';
import { clamp, damp, dampAngle, flatDist, fromYaw, rand, yawOf } from '../core/math';
import { disposeModel } from '../core/toon';
import { Spring } from '../core/spring';
import { buildEnemy, type EnemyKind, type EnemyModel } from './models';
import { GRAVITY } from '../world/Arena';
import type { Body } from '../world/World';
import type { Game } from '../game';

interface Stats {
  hp: number;
  speed: number;
  radius: number;
  height: number;
  bolts: number;
  mass: number;
  name: string;
}

export const STATS: Record<EnemyKind, Stats> = {
  berserker: { name: 'Laser-Berserker', hp: 70, speed: 6.8, radius: 0.55, height: 2.0, bolts: 24, mass: 1 },
  shield: { name: 'Schild-Titaan', hp: 210, speed: 3.1, radius: 0.95, height: 2.6, bolts: 50, mass: 3 },
  drone: { name: 'Cyber-Drone', hp: 45, speed: 5.5, radius: 0.65, height: 1.1, bolts: 18, mass: 0.7 },
  boss: { name: 'Overlord Malakor', hp: 4200, speed: 3.6, radius: 2.1, height: 6.8, bolts: 600, mass: 100 },
};

export class Enemy implements Body {
  pos = new THREE.Vector3();
  vel = new THREE.Vector3();
  onGround = false;
  radius: number;
  height: number;
  hp: number;
  maxHp: number;
  model: EnemyModel;
  stats: Stats;
  dead = false;
  yaw = 0;
  // statussen
  burnTime = 0;
  burnDps = 0;
  private burnTick = 0;
  danceTime = 0;
  stun = 0;
  flash = 0;
  private knock = new THREE.Vector3();
  // gedrag
  protected state: 'chase' | 'windup' | 'attack' | 'recover' = 'chase';
  protected stateTime = 0;
  protected cooldown = rand(0.5, 2);
  protected age = 0;
  private hasHit = false;
  private stuck = 0;
  private leapCooldown = 0;
  private taunt = 0;
  private hitTime = 0;
  private shootTime = 0;
  private lastState = 'chase';
  private tauntWait = rand(2, 6);
  private wobble = new Spring();
  private tiltX = new Spring();
  private tiltZ = new Spring();
  private crouch = new Spring();
  private lastPos = new THREE.Vector3();
  private strafe = Math.random() < 0.5 ? -1 : 1;
  private phase = rand(0, 6);

  constructor(protected game: Game, public kind: EnemyKind, spawn: THREE.Vector3, hpScale = 1) {
    this.stats = STATS[kind];
    this.radius = this.stats.radius;
    this.height = this.stats.height;
    this.hp = this.maxHp = Math.round(this.stats.hp * hpScale);
    this.model = buildEnemy(kind);
    this.pos.copy(spawn);
    this.lastPos.copy(spawn);
    game.scene.add(this.model.root);
    this.model.root.position.copy(spawn);
    game.audio.portal();
    game.fx.portal(spawn, this.radius * 1.6, this.height + 1.5, 0xff3d9a);
    game.fx.ring(spawn.clone().add(new THREE.Vector3(0, 0.1, 0)), this.radius * 4, 0xff3d9a, 0.7);
    game.fx.burst(this.center(), 0xff3d9a, 30, 7, 0.3);
  }

  center(): THREE.Vector3 {
    return this.pos.clone().add(new THREE.Vector3(0, this.height * 0.55, 0));
  }

  forward(): THREE.Vector3 {
    return fromYaw(this.yaw);
  }

  /** Duw de vijand weg; zware vijanden reageren minder. */
  push(v: THREE.Vector3): void {
    const k = 1 / this.stats.mass;
    this.knock.x += v.x * k;
    this.knock.z += v.z * k;
  }

  launch(speed: number): void {
    if (this.kind === 'boss' || this.kind === 'drone') return;
    this.vel.y = speed / Math.sqrt(this.stats.mass);
    this.onGround = false;
    this.stun = Math.max(this.stun, 1.1);
  }

  /** Schok door het lijf bij een treffer, weg van de aanvaller. */
  jolt(from: THREE.Vector3 | undefined, strength: number): void {
    const k = (Math.min(1.6, 0.4 + strength / 40) / Math.sqrt(this.stats.mass)) * (this.kind === 'boss' ? 1.6 : 1);
    this.wobble.v -= 3.2 * k;
    if (strength > 12) this.hitTime = 0.3;
    if (!from) return;
    const dir = this.pos.clone().sub(from).setY(0).normalize();
    const local = dir.applyAxisAngle(new THREE.Vector3(0, 1, 0), -this.yaw);
    this.tiltX.v += local.z * 6 * k;
    this.tiltZ.v -= local.x * 6 * k;
  }

  private juice(dt: number): void {
    const { root, body } = this.model;
    const winding = this.state === 'windup';
    const lunging = this.state === 'attack';
    const crouch = this.crouch.to(winding ? -0.16 : lunging ? 0.14 : 0, 180, 14, dt);
    const squash = THREE.MathUtils.clamp(this.wobble.to(0, 230, 11, dt) + crouch, -0.35, 0.35);
    body.scale.x *= 1 - squash * 0.6;
    body.scale.y *= 1 + squash;
    body.scale.z *= 1 - squash * 0.6;
    root.rotation.order = 'YXZ';
    root.rotation.x = THREE.MathUtils.clamp(this.tiltX.to(0, 120, 10, dt), -0.55, 0.55);
    root.rotation.z = THREE.MathUtils.clamp(this.tiltZ.to(0, 120, 10, dt), -0.55, 0.55);
  }

  dance(seconds: number): void {
    this.danceTime = Math.max(this.danceTime, this.kind === 'boss' ? seconds * 0.3 : seconds);
    this.state = 'chase';
  }

  ignite(dps: number, seconds: number): void {
    this.burnDps = Math.max(this.burnDps, dps);
    this.burnTime = Math.max(this.burnTime, seconds);
  }

  private fall: { vel: THREE.Vector3; spin: number; time: number } | null = null;

  /** Neergaan: achterover wegtuimelen. Geeft false zolang het lijf nog valt. */
  die(from: THREE.Vector3): void {
    this.dead = true;
    const away = this.pos.clone().sub(from).setY(0).normalize();
    const c = this.model.character;
    this.fall = { vel: away.multiplyScalar(9).setY(7), spin: c ? 0 : 9, time: c ? 1.3 : 0.55 };
    c?.animator.full('Death_A', { duration: 0.9, fade: 0.08 });
    this.model.material.emissive.setRGB(0.5, 0.5, 0.5);
  }

  updateCorpse(dt: number): boolean {
    const f = this.fall!;
    f.time -= dt;
    f.vel.y -= GRAVITY * dt;
    const root = this.model.root;
    root.position.addScaledVector(f.vel, dt);
    root.rotation.x -= f.spin * dt;
    this.model.armR.rotation.z -= dt * 6;
    this.model.armL.rotation.z += dt * 6;
    const ground = this.game.world.groundHeight(root.position.x, root.position.z, 0.3, root.position.y + 1);
    if (root.position.y <= ground) {
      root.position.y = ground;
      f.vel.multiplyScalar(Math.exp(-10 * dt));
    }
    if (this.model.character) {
      root.rotation.x *= Math.exp(-8 * dt);
      this.model.character.animator.update(dt);
    }
    this.model.material.emissive.multiplyScalar(Math.exp(-6 * dt));
    return f.time > 0;
  }

  destroy(): void {
    this.dead = true;
    this.game.scene.remove(this.model.root);
    disposeModel(this.model.root);
    this.model.material.dispose();
  }

  protected setState(s: Enemy['state']): void {
    this.state = s;
    this.stateTime = 0;
    this.hasHit = false;
  }

  update(dt: number): void {
    this.age += dt;
    this.stateTime += dt;
    this.cooldown -= dt;
    this.stun = Math.max(0, this.stun - dt);
    this.updateStatus(dt);
    if (this.dead) return;

    const player = this.game.player;
    const to = player.pos.clone().sub(this.pos);
    const dist = Math.hypot(to.x, to.z);
    const want = new THREE.Vector3();

    if (this.danceTime > 0) {
      this.danceTime -= dt;
    } else if (this.stun <= 0 && this.age > 0.7) {
      this.think(dt, to, dist, want);
    }

    // Niet in elkaar kruipen.
    for (const other of this.game.enemies) {
      if (other === this || other.dead) continue;
      const dx = this.pos.x - other.pos.x;
      const dz = this.pos.z - other.pos.z;
      const d = Math.hypot(dx, dz);
      const min = this.radius + other.radius;
      if (d < min && d > 0.01 && Math.abs(this.pos.y - other.pos.y) < 2) {
        const f = ((min - d) / min) * 5 * Math.min(1, other.stats.mass / this.stats.mass);
        want.x += (dx / d) * f;
        want.z += (dz / d) * f;
      }
    }

    const flying = this.kind === 'drone';
    const airborne = !flying && !this.onGround;
    const rate = airborne ? 0.6 : 9;
    this.vel.x = damp(this.vel.x, want.x, rate, dt);
    this.vel.z = damp(this.vel.z, want.z, rate, dt);
    if (flying) this.vel.y = damp(this.vel.y, want.y, 4, dt);
    else this.vel.y = Math.max(-30, this.vel.y - GRAVITY * dt);

    const saved = this.vel.clone();
    this.vel.add(this.knock);
    const touched = this.game.world.move(this, dt);
    this.vel.x = saved.x;
    this.vel.z = saved.z;
    this.knock.multiplyScalar(Math.exp(-5 * dt));

    if (!flying && this.kind !== 'boss') this.unstick(dt, want, dist, to.y, touched);
    this.animate(dt);
    this.juice(dt);
  }

  /** Springt over obstakels of naar een hoger gelegen speler; teleporteert als laatste redmiddel. */
  private unstick(dt: number, want: THREE.Vector3, dist: number, dy: number, touched: boolean): void {
    if (this.state !== 'chase' || this.danceTime > 0 || !this.onGround) return;
    const moved = flatDist(this.pos, this.lastPos);
    this.lastPos.copy(this.pos);
    const trying = Math.hypot(want.x, want.z) > 1;
    if (trying && moved < this.stats.speed * dt * 0.3) this.stuck += dt;
    else this.stuck = Math.max(0, this.stuck - dt);

    this.leapCooldown -= dt;
    const higher = dy > 1.4 && dist < 15 && this.leapCooldown <= 0;
    if (higher || (touched && this.stuck > 0.45)) {
      const target = this.game.player.pos;
      const apex = Math.max(this.pos.y, higher ? target.y : this.pos.y + 1.5) + 2.2;
      const vy = Math.sqrt(2 * GRAVITY * (apex - this.pos.y));
      const t = vy / GRAVITY + Math.sqrt((2 * Math.max(0.2, apex - target.y)) / GRAVITY);
      const scale = clamp(dist / t, 2, 13) / Math.max(dist, 0.01);
      this.vel.set((target.x - this.pos.x) * scale, vy, (target.z - this.pos.z) * scale);
      this.onGround = false;
      this.leapCooldown = 2;
      this.cooldown = Math.max(this.cooldown, 1.2);
      this.game.fx.burst(this.pos, 0xbfb4ff, 10, 4);
      if (this.stuck > 2.5) {
        // Teleporteer vlak bij de speler.
        const a = rand(0, Math.PI * 2);
        this.game.fx.burst(this.center(), 0xff3d9a, 25, 6);
        this.pos.set(target.x + Math.cos(a) * 4, target.y + 2, target.z + Math.sin(a) * 4);
        this.vel.set(0, 0, 0);
        this.stuck = 0;
      }
    }
  }

  /** Richting naar het doel, met voelsprieten om pilaren en muren heen. */
  protected steer(to: THREE.Vector3, speed: number): THREE.Vector3 {
    const base = yawOf(to.x, to.z);
    const origin = this.pos.clone().add(new THREE.Vector3(0, 0.8, 0));
    for (const off of [0, 0.6, -0.6, 1.2, -1.2, 1.9, -1.9]) {
      const dir = fromYaw(base + off * this.strafe);
      if (!this.game.world.raycast(origin, dir, this.radius + 2)) return dir.multiplyScalar(speed);
    }
    return fromYaw(base).multiplyScalar(speed);
  }

  protected think(dt: number, to: THREE.Vector3, dist: number, want: THREE.Vector3): void {
    const speed = this.stats.speed;
    const player = this.game.player;
    const face = yawOf(to.x, to.z);

    if (this.kind === 'drone') {
      const height = player.pos.y + 3.2 + Math.sin(this.age * 2 + this.phase) * 0.7;
      const side = new THREE.Vector3(-to.z, 0, to.x).normalize().multiplyScalar(this.strafe * speed * 0.6);
      const radial = new THREE.Vector3(to.x, 0, to.z).normalize().multiplyScalar(dist > 11 ? speed : dist < 7 ? -speed : 0);
      want.copy(side.add(radial));
      want.y = clamp((height - this.pos.y) * 2, -5, 5);
      const ground = this.game.world.groundHeight(this.pos.x, this.pos.z, 0.5, this.pos.y + 1.5);
      if (this.pos.y < ground + 1.2) want.y = 5;
      this.yaw = dampAngle(this.yaw, face, 8, dt);
      if (this.cooldown <= 0 && dist < 24) {
        this.cooldown = rand(1.6, 2.8);
        if (Math.random() < 0.3) this.strafe *= -1;
        if (this.game.world.lineOfSight(this.center(), player.center())) this.shoot(this.center(), 20, 8, 0xff3d7a);
      }
      return;
    }

    if (this.state === 'chase') {
      this.yaw = dampAngle(this.yaw, face, this.kind === 'shield' ? 2.4 : 10, dt);
      const reach = this.kind === 'shield' ? 3.2 : 2.6;
      if (dist < reach && Math.abs(to.y) < 2 && this.cooldown <= 0) this.setState('windup');
      else if (dist > reach * 0.7 || Math.abs(to.y) > 2) want.copy(this.steer(to, speed));
      // Berserkers vuren ook lasers op afstand.
      if (this.kind === 'berserker' && dist > 8 && dist < 22 && this.cooldown <= 0) {
        this.cooldown = rand(2.5, 4);
        if (this.game.world.lineOfSight(this.center(), player.center())) {
          this.shoot(this.center(), 22, 7, 0xff2d6f);
          this.shootTime = 0.45;
        }
      }
    } else if (this.state === 'windup') {
      this.yaw = dampAngle(this.yaw, face, this.kind === 'shield' ? 2 : 8, dt);
      if (this.stateTime > (this.kind === 'shield' ? 0.75 : 0.35)) this.setState('attack');
    } else if (this.state === 'attack') {
      const lunge = this.kind === 'shield' ? 9 : 13;
      want.copy(this.forward().multiplyScalar(lunge));
      if (!this.hasHit && dist < this.radius + 1.3 && Math.abs(to.y) < 2.2) {
        this.hasHit = true;
        this.game.hurtPlayer(this.kind === 'shield' ? 18 : 10, this.pos);
      }
      if (this.stateTime > 0.22) this.setState('recover');
    } else if (this.stateTime > (this.kind === 'shield' ? 1.1 : 0.55)) {
      this.cooldown = rand(0.5, 1.4);
      this.setState('chase');
    }
  }

  protected shoot(from: THREE.Vector3, speed: number, damage: number, color: number, spread = 0.03): void {
    const dir = this.game.player.center().sub(from).normalize();
    dir.add(new THREE.Vector3().randomDirection().multiplyScalar(spread)).normalize();
    this.game.enemyBolt(from.clone().addScaledVector(dir, this.radius + 0.2), dir.multiplyScalar(speed), damage, color);
  }

  private updateStatus(dt: number): void {
    if (this.burnTime > 0) {
      this.burnTime -= dt;
      this.burnTick -= dt;
      const c = this.center();
      c.add(new THREE.Vector3(rand(-1, 1), rand(-1, 1), rand(-1, 1)).multiplyScalar(this.radius * 0.8));
      this.game.fx.particle(c, new THREE.Vector3(0, rand(1, 3), 0), Math.random() < 0.5 ? 0xff6a1a : 0xffc23a, 0.35, 0.4);
      if (this.burnTick <= 0) {
        this.burnTick = 0.5;
        this.game.damageEnemy(this, this.burnDps * 0.5, 'blaster', { quiet: true, ignoreShield: true });
      }
    } else this.burnDps = 0;

    this.flash = Math.max(0, this.flash - dt * 7);
    const m = this.model.material;
    if (this.flash > 0) m.emissive.setRGB(this.flash * 0.45, this.flash * 0.45, this.flash * 0.45);
    else if (this.state === 'windup') m.emissive.setRGB(0.55 * Math.abs(Math.sin(this.stateTime * 18)), 0, 0);
    else if (this.danceTime > 0) m.emissive.setHSL((this.age * 0.9 + this.phase) % 1, 1, 0.22);
    else m.emissive.setRGB(0, 0, 0);
  }

  protected animate(dt: number): void {
    const { root, body, armR, armL } = this.model;
    root.position.copy(this.pos);
    root.rotation.y = this.yaw;
    if (this.kind === 'drone') body.position.y = 0.55;
    // Groei-animatie bij het verschijnen.
    const grow = Math.min(1, this.age / 0.5);
    body.scale.setScalar(grow);

    if (this.model.character) {
      this.animateCharacter(dt);
      return;
    }
    // Drone: klapperende vleugels, of wild tollen tijdens het dansen.
    if (this.danceTime > 0) {
      const t = this.age * 8 + this.phase;
      root.rotation.y = this.yaw + Math.sin(t * 0.25) * 2.5;
      body.rotation.z = Math.sin(t) * 0.25;
      body.position.y = 0.55 + Math.abs(Math.sin(t)) * 0.3;
      return;
    }
    body.rotation.z = 0;
    armR.rotation.z = Math.sin(this.age * 14) * 0.25;
    armL.rotation.z = -Math.sin(this.age * 14) * 0.25;
    body.rotation.x = clamp(this.vel.dot(this.forward()) * 0.05, -0.4, 0.4);
  }

  private animateCharacter(dt: number): void {
    const a = this.model.character!.animator;
    const speed = Math.hypot(this.vel.x, this.vel.z);
    const shield = this.kind === 'shield';
    const attacking = this.state === 'windup' || this.state === 'attack' || this.state === 'recover';
    const fresh = this.state === 'windup' && this.lastState !== 'windup';
    this.lastState = this.state;
    this.hitTime = Math.max(0, this.hitTime - dt);
    this.shootTime = Math.max(0, this.shootTime - dt);
    this.taunt = Math.max(0, this.taunt - dt);
    if (this.state === 'chase' && this.onGround && speed < 1.5) {
      this.tauntWait -= dt;
      if (this.tauntWait <= 0) {
        this.taunt = 1.2;
        this.tauntWait = rand(5, 11);
      }
    }

    const legs = speed > 4 ? 'Running_A' : speed > 0.5 ? 'Walking_A' : 'Idle';
    const pace = speed > 4 ? speed / 7 : speed > 0.5 ? speed / 2.4 : 1;
    if (this.danceTime > 0) a.full('Cheer', { speed: 1.4 });
    else if (this.stun > 0 || !this.onGround) a.full(this.onGround ? 'Hit_A' : 'Jump_Idle', { speed: 1.6 });
    else if (attacking) {
      // Eén doorlopende zwaai: de klap valt als de aanval ingaat.
      const windup = shield ? 0.75 : 0.35;
      a.full(shield ? '2H_Melee_Attack_Chop' : '1H_Melee_Attack_Slice_Horizontal', { duration: windup * 2.1, fade: 0.08, restart: fresh });
    } else if (this.age < 1.3) a.full('Taunt', { duration: 1.3, fade: 0.05 });
    else if (this.taunt > 0 && speed < 1.5) a.full('Taunt', { duration: 1.2 });
    else {
      a.lower(legs, { speed: pace });
      if (this.hitTime > 0) a.upper('Hit_A', { duration: 0.3, fade: 0.05 });
      else if (this.shootTime > 0) a.upper('Spellcast_Shoot', { duration: 0.45, fade: 0.08 });
      else a.upper(shield ? 'Blocking' : legs, { speed: shield ? 1 : pace });
    }
    a.update(dt);
  }
}
