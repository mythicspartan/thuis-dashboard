// Kogels van speler en vijanden: vuurbollen, raketten, hagel, singulariteiten en vijandlasers.
import * as THREE from 'three';
import { segDistance } from '../core/math';
import type { Enemy } from '../entities/Enemy';
import type { Game } from '../game';

export interface Projectile {
  mesh: THREE.Object3D;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  life: number;
  radius: number;
  friendly: boolean;
  gravity?: number;
  bounces?: number;
  pierce?: boolean;
  trail?: number;
  trailSize?: number;
  homing?: number;
  orient?: boolean;
  hitSet?: Set<Enemy>;
  onEnemy?: (e: Enemy, p: Projectile) => void;
  onPlayer?: () => void;
  /** Wordt aangeroepen bij een wandtreffer of einde levensduur. */
  onEnd?: (point: THREE.Vector3) => void;
}

export class Projectiles {
  list: Projectile[] = [];

  constructor(private game: Game) {}

  add(p: Projectile): void {
    p.mesh.position.copy(p.pos);
    this.game.scene.add(p.mesh);
    this.list.push(p);
  }

  clear(): void {
    for (const p of this.list) this.game.scene.remove(p.mesh);
    this.list.length = 0;
  }

  update(dt: number): void {
    const { world, fx, player, enemies } = this.game;
    this.list = this.list.filter((p) => {
      p.life -= dt;
      if (p.gravity) p.vel.y -= p.gravity * dt;
      if (p.homing) this.home(p, dt);

      const from = p.pos.clone();
      const step = p.vel.clone().multiplyScalar(dt);
      const len = step.length();
      let ended = p.life <= 0;
      if (len > 1e-5) {
        const dir = step.clone().divideScalar(len);
        const hit = world.raycast(from, dir, len + p.radius * 0.5);
        const to = hit ? hit.point.clone() : from.clone().add(step);

        if (p.friendly) {
          for (const e of enemies) {
            if (e.dead || p.hitSet?.has(e)) continue;
            const c = e.center();
            // Twee meetpunten zodat hoge vijanden ook aan kop en voeten geraakt worden.
            const low = c.clone().setY(e.pos.y + e.radius);
            const high = c.clone().setY(e.pos.y + e.height - e.radius * 0.6);
            const d = Math.min(segDistance(c, from, to), segDistance(low, from, to), segDistance(high, from, to));
            if (d > e.radius + p.radius) continue;
            (p.hitSet ??= new Set()).add(e);
            p.onEnemy?.(e, p);
            if (!p.pierce) {
              ended = true;
              p.pos.copy(c).lerp(from, 0.4);
              break;
            }
          }
          if (!ended) {
            for (const crate of this.game.arena.crates) {
              if (!crate.alive) continue;
              if (segDistance(crate.pos.clone().setY(crate.pos.y + 0.6), from, to) < 0.75 + p.radius) {
                this.game.smashCrate(crate);
              }
            }
          }
        } else if (segDistance(player.center(), from, to) < p.radius + 0.5) {
          p.onPlayer?.();
          ended = true;
        }

        if (!ended) {
          if (hit) {
            if (p.friendly) this.game.smashCrates(hit.point, 0.15);
            if (p.bounces && p.bounces > 0) {
              p.bounces--;
              p.vel.reflect(hit.normal);
              p.pos.copy(hit.point).addScaledVector(hit.normal, 0.08);
              p.hitSet?.clear();
              fx.burst(hit.point, p.trail ?? 0xffffff, 6, 5, 0.15, 0.25);
            } else {
              p.pos.copy(hit.point).addScaledVector(hit.normal, 0.1);
              ended = true;
              fx.burst(p.pos, p.trail ?? 0xffffff, 8, 4, 0.18, 0.3);
            }
          } else p.pos.add(step);
        }
      }

      p.mesh.position.copy(p.pos);
      if (p.orient) p.mesh.lookAt(p.pos.clone().add(p.vel));
      if (p.trail !== undefined) fx.particle(p.pos, new THREE.Vector3(), p.trail, p.trailSize ?? 0.3, 0.2, 0, 1, 1.3);

      if (ended) {
        p.onEnd?.(p.pos.clone());
        this.game.scene.remove(p.mesh);
        return false;
      }
      return true;
    });
  }

  private home(p: Projectile, dt: number): void {
    let best: Enemy | null = null;
    let bestScore = 26;
    const dir = p.vel.clone().normalize();
    for (const e of this.game.enemies) {
      if (e.dead) continue;
      const to = e.center().sub(p.pos);
      const d = to.length();
      // Voorkeur voor doelen die voor de raket liggen.
      const score = d * (2 - to.normalize().dot(dir));
      if (score < bestScore) {
        bestScore = score;
        best = e;
      }
    }
    if (!best) return;
    const speed = p.vel.length();
    p.vel.normalize().lerp(best.center().sub(p.pos).normalize(), Math.min(1, p.homing! * dt)).normalize().multiplyScalar(speed);
  }
}
