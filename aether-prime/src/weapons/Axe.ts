// Leviathan-X: drieslag-combo, werpen, vastzitten en terugroepen.
import * as THREE from 'three';
import { flatDist, segDistance } from '../core/math';
import type { Enemy } from '../entities/Enemy';
import type { Game } from '../game';
import type { WeaponSystem } from './WeaponSystem';
import { buildWeaponModel } from './models';
import { disposeModel } from '../core/toon';

type State = 'held' | 'flying' | 'stuck' | 'returning';

export class Axe {
  state: State = 'held';
  private combo = 0;
  private comboWindow = 0;
  private cooldown = 0;
  private buffered = false;
  private flight: THREE.Group | null = null;
  private vel = new THREE.Vector3();
  private travelled = 0;
  private stuckIn: Enemy | null = null;
  private stuckOffset = new THREE.Vector3();
  private returnTime = 0;
  private hitOnReturn = new Set<Enemy>();
  private bleed = 0;
  private pending: { time: number; step: number } | null = null;

  constructor(private game: Game, private weapons: WeaponSystem) {}

  private get level(): number {
    return this.weapons.level('axe');
  }
  private get color(): number {
    return this.level >= 3 ? 0x9fd8ff : 0x3dfff0;
  }
  private damage(base: number): number {
    return base * (1 + (this.level - 1) * 0.22);
  }

  attack(): void {
    if (this.cooldown > 0) {
      // Een klik vlak voor het einde van een slag telt voor de volgende.
      if (this.cooldown < 0.2) this.buffered = true;
      return;
    }
    this.buffered = false;
    const { player, audio } = this.game;
    if (this.state !== 'held') {
      // Zonder bijl: snelle vuistslag.
      this.cooldown = 0.35;
      player.play('punch', 0.3);
      audio.swing(2);
      this.meleeArc(2.2, this.damage(10), 4);
      return;
    }
    if (this.comboWindow <= 0) this.combo = 0;
    const step = this.combo % 3;
    this.combo++;
    const duration = step === 2 ? 0.58 : 0.38;
    this.cooldown = duration * 0.9;
    this.comboWindow = duration + 0.45;
    player.play((['slash1', 'slash2', 'slash3'] as const)[step], duration);
    audio.swing(step);
    this.pending = { time: duration * 0.45, step };
  }

  private strike(step: number): void {
    const { player, fx, audio, enemies } = this.game;
    const L = this.level;
    const radius = 3.0 + (L >= 5 ? 0.9 : L * 0.12);
    const at = player.center();
    fx.slash(at, player.yaw, this.color, radius, step === 0 ? 0.3 : step === 1 ? -0.3 : 0, step === 1 ? -1 : 1);
    if (step === 2) fx.slash(at.clone().add(new THREE.Vector3(0, -0.5, 0)), player.yaw, 0xffffff, radius * 1.15, 0, 1);
    this.meleeArc(radius, this.damage(step === 2 ? 48 : 26), step === 2 ? 11 : 4);

    if (step !== 2) return;
    const front = player.pos.clone().addScaledVector(player.forward(), 2.6);
    if (L >= 4) {
      for (const e of enemies) {
        if (e.dead || flatDist(e.pos, player.pos) > 11 || flatDist(e.pos, player.pos) < 3) continue;
        e.push(player.pos.clone().sub(e.pos).normalize().multiplyScalar(17));
        fx.beam(player.center(), e.center(), 0xff4fd8, 0.05, 0.25);
      }
    }
    if (L >= 3) {
      const targets = enemies.filter((e) => !e.dead && flatDist(e.pos, front) < 8).slice(0, 1 + L);
      for (const e of targets) {
        fx.lightning(e.center().add(new THREE.Vector3(0, 12, 0)), e.center());
        this.game.damageEnemy(e, this.damage(26), 'axe', { ignoreShield: true });
      }
      if (!targets.length) fx.lightning(front.clone().add(new THREE.Vector3(0, 12, 0)), front);
      audio.zap();
      fx.shake = Math.max(fx.shake, 0.35);
    }
  }

  private meleeArc(radius: number, damage: number, knock: number): void {
    const { player, fx } = this.game;
    const fwd = player.forward();
    let hits = 0;
    for (const e of this.game.enemies) {
      if (e.dead) continue;
      const to = e.pos.clone().sub(player.pos);
      const dy = to.y;
      to.y = 0;
      const d = to.length();
      if (d > radius + e.radius || dy > 2.6 || dy < -e.height) continue;
      if (d > e.radius + 0.8 && to.normalize().dot(fwd) < 0.1) continue;
      this.game.damageEnemy(e, damage, 'axe', { knock: e.pos.clone().sub(player.pos).setY(0).normalize().multiplyScalar(knock), from: player.pos });
      hits++;
    }
    this.game.smashCrates(player.pos.clone().addScaledVector(fwd, 1.4), radius * 0.75);
    if (hits) {
      fx.shake = Math.max(fx.shake, 0.18);
      if (knock > 8) fx.comic(player.pos.clone().addScaledVector(fwd, 2).add(new THREE.Vector3(0, 2.2, 0)), 'KRAK!');
    }
  }

  secondary(): void {
    if (this.state === 'held') this.throwAxe();
    else if (this.state !== 'returning') this.recall();
  }

  private throwAxe(): void {
    if (this.cooldown > 0) return;
    const { player, audio } = this.game;
    this.cooldown = 0.35;
    player.play('throw', 0.3);
    const from = player.center().addScaledVector(player.forward(), 0.8).add(new THREE.Vector3(0, 0.3, 0));
    const dir = this.game.aimPoint().sub(from).normalize();
    this.flight = buildWeaponModel('axe', this.level);
    this.flight.rotation.order = 'YXZ';
    this.flight.scale.setScalar(1.25);
    this.flight.position.copy(from);
    this.game.scene.add(this.flight);
    this.vel.copy(dir).multiplyScalar(32);
    this.travelled = 0;
    this.state = 'flying';
    this.hitOnReturn.clear();
    audio.axeThrow();
  }

  recall(): void {
    if (this.state === 'held' || this.state === 'returning') return;
    this.state = 'returning';
    this.stuckIn = null;
    this.returnTime = 0;
    this.hitOnReturn.clear();
    this.game.audio.axeThrow();
  }

  /** Direct terug in de hand (bij wapenwissel of herstart). */
  reset(): void {
    if (this.flight) {
      this.game.scene.remove(this.flight);
      disposeModel(this.flight);
      this.flight = null;
    }
    this.state = 'held';
    this.stuckIn = null;
    this.pending = null;
    this.cooldown = 0;
    this.game.audio.axeHumStop();
  }

  update(dt: number): void {
    this.cooldown -= dt;
    this.comboWindow -= dt;
    if (this.buffered && this.cooldown <= 0) this.attack();
    if (this.pending) {
      this.pending.time -= dt;
      if (this.pending.time <= 0) {
        this.game.player.lunge(this.pending.step === 2 ? 11 : 7);
        const step = this.pending.step;
        this.pending = null;
        this.strike(step);
      }
    }
    const axe = this.flight;
    if (!axe) return;
    const { fx, world, enemies, player, audio } = this.game;

    if (this.state === 'flying') {
      const from = axe.position.clone();
      const step = this.vel.clone().multiplyScalar(dt);
      const len = step.length();
      const hit = world.raycast(from, step.clone().divideScalar(len), len + 0.3);
      if (hit) this.game.smashCrates(hit.point, 0.15);
      const to = hit ? hit.point.clone() : from.clone().add(step);
      axe.position.copy(to);
      axe.rotation.set(axe.rotation.x + dt * 26, Math.atan2(this.vel.x, this.vel.z), 0);
      fx.particle(to, new THREE.Vector3(), this.color, 0.5, 0.25, 0, 1, 1.2);
      this.travelled += len;
      this.game.smashCrates(to, 1);

      const target = enemies.find((e) => !e.dead && segDistance(e.center(), from, to) < e.radius + 0.6);
      if (target) {
        this.game.damageEnemy(target, this.damage(40), 'axe', { from, ignoreShield: this.level >= 3 });
        this.stick(target.center().lerp(from, Math.min(0.5, (target.radius * 0.8) / Math.max(0.1, from.distanceTo(target.center())))));
        if (!target.dead) {
          this.stuckIn = target;
          this.stuckOffset.copy(axe.position).sub(target.pos);
        } else this.recall();
      } else if (hit) {
        this.stick(hit.point.clone().addScaledVector(hit.normal, 0.45));
        fx.burst(hit.point, this.color, 16, 6);
        audio.clank();
      } else if (this.travelled > 34) this.recall();
    } else if (this.state === 'stuck') {
      const e = this.stuckIn;
      if (e) {
        if (e.dead) this.stuckIn = null;
        else {
          axe.position.copy(e.pos).add(this.stuckOffset);
          this.bleed -= dt;
          if (this.bleed <= 0) {
            this.bleed = 0.5;
            this.game.damageEnemy(e, this.damage(7), 'axe', { quiet: true, ignoreShield: true });
          }
        }
      }
      if (Math.random() < dt * 14) fx.burst(axe.position, this.color, 1, 2, 0.2, 0.5, -1);
    } else if (this.state === 'returning') {
      this.returnTime += dt;
      const hand = player.rig.hand.getWorldPosition(new THREE.Vector3());
      const from = axe.position.clone();
      const to = hand.clone().sub(from);
      const dist = to.length();
      const speed = 24 + this.returnTime * 50;
      if (dist < speed * dt + 0.6 || this.returnTime > 2.5) {
        this.catchAxe();
        return;
      }
      to.divideScalar(dist);
      // Lichte boog terug naar de hand.
      const curve = new THREE.Vector3(-to.z, 0.3, to.x).multiplyScalar(Math.max(0, 0.45 - this.returnTime) * 1.6);
      axe.position.addScaledVector(to.add(curve).normalize(), speed * dt);
      axe.rotation.set(axe.rotation.x - dt * 30, Math.atan2(to.x, to.z), 0);
      fx.particle(axe.position, new THREE.Vector3(), this.color, 0.55, 0.3, 0, 1, 1.2);
      this.game.smashCrates(axe.position, 1);
      for (const e of enemies) {
        if (e.dead || this.hitOnReturn.has(e) || segDistance(e.center(), from, axe.position) > e.radius + 0.9) continue;
        this.hitOnReturn.add(e);
        this.game.damageEnemy(e, this.damage(30), 'axe', { from, ignoreShield: this.level >= 3 });
        if (this.level >= 4) e.push(player.pos.clone().sub(e.pos).setY(0).normalize().multiplyScalar(18));
      }
    }
  }

  private stick(point: THREE.Vector3): void {
    this.state = 'stuck';
    this.flight!.position.copy(point);
    this.flight!.rotation.set(0.7, Math.atan2(this.vel.x, this.vel.z), 0);
    this.bleed = 0.5;
    this.game.audio.axeHumStop();
    if (this.level >= 4) {
      this.game.fx.ring(point, 6, 0xff4fd8);
      for (const e of this.game.enemies) {
        if (e.dead || e.pos.distanceTo(point) > 7) continue;
        e.push(point.clone().sub(e.pos).setY(0).normalize().multiplyScalar(10));
      }
    }
  }

  private catchAxe(): void {
    const { player, audio, fx } = this.game;
    this.reset();
    audio.axeCatch();
    player.play('catch', 0.22);
    fx.shake = Math.max(fx.shake, 0.15);
    if (this.level >= 2) {
      const at = player.pos.clone().add(new THREE.Vector3(0, 0.6, 0));
      const radius = 4.5 + this.level * 0.4;
      fx.ring(at, radius, this.color);
      fx.flash(at, 2, this.color);
      this.game.damageArea(at, radius, this.damage(24), 'axe', { knock: 9 });
      audio.zap();
    }
  }
}
