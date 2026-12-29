// Golven vijanden met een korte pauze ertussen; de laatste golf is Malakor.
import * as THREE from 'three';
import { pick, rand } from '../core/math';
import type { EnemyKind } from './models';
import type { Game } from '../game';

const WAVES: { kinds: Partial<Record<EnemyKind, number>>; title: string }[] = [
  { title: 'Verkenners', kinds: { berserker: 4 } },
  { title: 'Luchtaanval', kinds: { berserker: 4, drone: 3 } },
  { title: 'De Schildwacht', kinds: { berserker: 4, shield: 2, drone: 2 } },
  { title: 'Titanenstorm', kinds: { berserker: 7, shield: 3, drone: 4 } },
  { title: 'OVERLORD MALAKOR', kinds: { boss: 1, drone: 2 } },
];

const SPAWNS: [number, number][] = [
  [-36, -28], [36, -30], [-40, 4], [40, -4], [-36, 30], [36, 32], [0, 43], [-16, 42],
  [18, 6], [-18, -6], [0, 14], [-24, -32], [30, 20], [-30, 22],
];

export class Waves {
  static readonly total = WAVES.length;
  index = 0; // aantal gestarte golven
  countdown = 8;
  private queue: EnemyKind[] = [];
  private spawnTimer = 0;
  active = false;

  constructor(private game: Game) {}

  reset(toWave = 0): void {
    this.index = toWave;
    this.countdown = toWave === 0 ? 10 : 6;
    this.queue = [];
    this.active = false;
  }

  get remaining(): number {
    return this.queue.length + this.game.enemies.filter((e) => !e.dead).length;
  }

  startNow(): void {
    if (!this.active) this.countdown = 0;
  }

  update(dt: number): void {
    if (!this.active) {
      if (this.index >= WAVES.length) return;
      this.countdown -= dt;
      if (this.countdown <= 0) this.start();
      return;
    }
    this.spawnTimer -= dt;
    const alive = this.game.enemies.filter((e) => !e.dead).length;
    if (this.queue.length && this.spawnTimer <= 0 && alive < 10) {
      this.spawnTimer = 0.7;
      this.spawn(this.queue.shift()!);
    }
    if (!this.queue.length && alive === 0) {
      this.active = false;
      if (this.index >= WAVES.length) {
        this.game.win();
        return;
      }
      this.countdown = 18;
      this.game.waveCleared(this.index);
    }
  }

  private start(): void {
    const wave = WAVES[this.index];
    this.index++;
    this.active = true;
    this.queue = [];
    for (const [kind, n] of Object.entries(wave.kinds) as [EnemyKind, number][]) {
      for (let i = 0; i < n; i++) this.queue.push(kind);
    }
    if (!wave.kinds.boss) this.queue.sort(() => Math.random() - 0.5);
    this.spawnTimer = 0.8;
    this.game.arena.respawnCrates(this.game.player.pos);
    this.game.ui.banner(this.index === WAVES.length ? wave.title : `GOLF ${this.index}`, this.index === WAVES.length ? 'De Heerser van de Cyber-Titanen' : wave.title);
    this.game.audio.waveStart();
  }

  private spawn(kind: EnemyKind): void {
    if (kind === 'boss') {
      this.game.spawnBoss(new THREE.Vector3(0, 2.4, 31));
      return;
    }
    const player = this.game.player.pos;
    const far = SPAWNS.filter(([x, z]) => Math.hypot(x - player.x, z - player.z) > 14);
    const [x, z] = pick(far);
    const pos = new THREE.Vector3(x + rand(-1.5, 1.5), 0, z + rand(-1.5, 1.5));
    pos.y = this.game.world.groundHeight(pos.x, pos.z, 1, 3) + (kind === 'drone' ? 6 : 0.1);
    this.game.spawnEnemy(kind, pos);
  }
}
