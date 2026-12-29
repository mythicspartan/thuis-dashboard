// Inventaris, XP/levels, wapenmodel in de hand en de aanvallen van blaster, shotgun en hamer.
import * as THREE from 'three';
import { dampAngle, rand, yawOf } from '../core/math';
import { PartBuilder, disposeModel } from '../core/toon';
import type { Game } from '../game';
import { Axe } from './Axe';
import { Gadgets } from './Gadgets';
import { ITEMS, MAX_LEVEL, XP_LEVELS, type ItemId, type WeaponId } from './defs';
import { buildWeaponModel } from './models';

const WEAPON_ORDER: WeaponId[] = ['axe', 'blaster', 'shotgun', 'hammer'];

interface Singularity {
  pos: THREE.Vector3;
  time: number;
  tick: number;
  mesh: THREE.Group;
  level: number;
}

const RANGED_GRIP = new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, -1), new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 1, 0));

export class WeaponSystem {
  owned = new Set<ItemId>();
  xp = {} as Record<ItemId, number>;
  current: WeaponId = 'axe';
  axe: Axe;
  gadgets: Gadgets;
  private model: THREE.Group | null = null;
  private cooldown = 0;
  private growTime = 0;
  private slam: { time: number; leap: boolean } | null = null;
  private singularities: Singularity[] = [];
  private shotCount = 0;

  constructor(private game: Game) {
    this.axe = new Axe(game, this);
    this.gadgets = new Gadgets(game, this);
    this.reset();
  }

  reset(): void {
    this.axe.reset();
    this.gadgets.reset();
    this.clearTransient();
    this.owned = new Set<ItemId>(['axe', 'blaster', 'disco']);
    for (const id of Object.keys(ITEMS) as ItemId[]) this.xp[id] = 0;
    this.current = 'axe';
    this.refreshModel();
  }

  clearTransient(): void {
    for (const s of this.singularities) {
      this.game.scene.remove(s.mesh);
      disposeModel(s.mesh);
    }
    this.singularities = [];
    this.slam = null;
    this.cooldown = 0;
  }

  level(id: ItemId): number {
    let level = 1;
    while (level < MAX_LEVEL && this.xp[id] >= XP_LEVELS[level]) level++;
    return level;
  }

  progress(id: ItemId): number {
    const level = this.level(id);
    if (level >= MAX_LEVEL) return 1;
    return (this.xp[id] - XP_LEVELS[level - 1]) / (XP_LEVELS[level] - XP_LEVELS[level - 1]);
  }

  addXp(id: ItemId, amount: number): void {
    const before = this.level(id);
    this.xp[id] += amount;
    const after = this.level(id);
    if (after === before) return;
    const { player, fx, audio, ui } = this.game;
    audio.levelUp();
    fx.comic(player.pos.clone().add(new THREE.Vector3(0, 3, 0)), 'LEVEL UP!');
    fx.ring(player.pos.clone().add(new THREE.Vector3(0, 0.1, 0)), 4, 0xffe14d, 0.7);
    for (let i = 0; i < 60; i++) {
      const a = rand(0, Math.PI * 2);
      fx.particle(player.pos.clone().add(new THREE.Vector3(Math.cos(a), 0, Math.sin(a))), new THREE.Vector3(0, rand(2, 8), 0), 0xffe14d, 0.2, rand(0.5, 1.2), 2, 1, 1.1);
    }
    ui.banner(`${ITEMS[id].name} — LVL ${after}`, ITEMS[id].levels[after - 1]);
    if (id === this.current) {
      this.refreshModel();
      this.growTime = 0.8;
    }
  }

  isRanged(): boolean {
    return this.current === 'blaster' || this.current === 'shotgun';
  }

  select(id: WeaponId): void {
    if (!this.owned.has(id) || id === this.current) return;
    this.game.audio.switchWeapon();
    this.axe.reset();
    this.slam = null;
    this.current = id;
    this.cooldown = 0.18;
    this.refreshModel();
    this.growTime = 0.25;
  }

  cycle(dir: number): void {
    const list = WEAPON_ORDER.filter((w) => this.owned.has(w));
    this.select(list[(list.indexOf(this.current) + dir + list.length) % list.length]);
  }

  refreshModel(): void {
    const hand = this.game.player.rig.hand;
    if (this.model) {
      hand.remove(this.model);
      disposeModel(this.model);
    }
    this.model = buildWeaponModel(this.current, this.level(this.current));
    hand.add(this.model);
    // Vuurwapens wijzen bij het richten langs de onderarm; slagwapens staan dwars op de vuist.
    // (De loop van een vuurwapen is langs -y gemodelleerd, de bovenkant langs +z.)
    if (this.isRanged()) hand.quaternion.setFromRotationMatrix(RANGED_GRIP);
    else hand.rotation.set(-Math.PI / 2, 0, Math.PI / 2);
  }

  update(dt: number): void {
    const { input } = this.game;
    this.cooldown -= dt;
    this.axe.update(dt);
    this.gadgets.update(dt);
    this.updateSingularities(dt);

    for (let i = 0; i < 4; i++) if (input.wasPressed(`Digit${i + 1}`)) this.select(WEAPON_ORDER[i]);
    if (input.wheel) this.cycle(Math.sign(input.wheel));
    if (input.wasPressed('KeyQ')) this.gadgets.throwDisco();
    if (input.wasPressed('KeyF')) this.gadgets.releaseSpiders();

    const primary = input.mouseDown[0] || input.wasClicked(0);
    const secondary = input.wasClicked(2);
    const busy = this.game.player.dodgeTime > 0;
    if (primary && !this.isRanged() && input.device !== 'mouse') this.faceNearestEnemy(dt);
    if (this.isRanged() && (input.mouseDown[0] || input.mouseDown[2])) this.game.player.aiming = Math.max(this.game.player.aiming, 0.5);

    if (!busy) {
      if (this.current === 'axe') {
        if (primary) this.axe.attack();
        if (secondary) this.axe.secondary();
      } else if (this.current === 'blaster') {
        if (primary) this.fireBlaster();
      } else if (this.current === 'shotgun') {
        if (primary) this.fireShotgun();
      } else {
        if (primary) this.swingHammer(false);
        if (secondary) this.swingHammer(true);
      }
    }
    this.updateSlam(dt);

    if (this.model) {
      this.model.visible = !(this.current === 'axe' && this.axe.state !== 'held');
      this.growTime = Math.max(0, this.growTime - dt);
      this.model.scale.setScalar(1 + Math.sin(this.growTime * 10) * this.growTime * 0.9);
    }
  }

  /** Zonder muis draait Kael bij melee vanzelf naar de dichtstbijzijnde vijand. */
  private faceNearestEnemy(dt: number): void {
    const player = this.game.player;
    let best = 5.5;
    let yaw: number | null = null;
    for (const e of this.game.enemies) {
      const d = e.pos.distanceTo(player.pos) - e.radius;
      if (!e.dead && d < best) {
        best = d;
        yaw = yawOf(e.pos.x - player.pos.x, e.pos.z - player.pos.z);
      }
    }
    if (yaw !== null) player.camYaw = dampAngle(player.camYaw, yaw, 14, dt);
  }

  private muzzle(): { from: THREE.Vector3; dir: THREE.Vector3 } {
    const player = this.game.player;
    player.yaw = player.camYaw;
    const fwd = player.forward();
    const right = new THREE.Vector3(-fwd.z, 0, fwd.x);
    const from = player.pos.clone().add(new THREE.Vector3(0, 1.6, 0)).addScaledVector(right, 0.55).addScaledVector(fwd, 0.6);
    // Niet door een muur heen vuren.
    const chest = player.center();
    const to = from.clone().sub(chest);
    const len = to.length();
    const hit = this.game.world.raycast(chest, to.divideScalar(len), len);
    if (hit) from.copy(hit.point).addScaledVector(hit.normal, 0.15);
    const dir = this.game.aimPoint().sub(from).normalize();
    return { from, dir };
  }

  private orb(radius: number, color: number, glow = 2.4): THREE.Group {
    return new PartBuilder().ball(radius, color, { glow, outline: true }).build({ thickness: 0.015 });
  }

  private fireBlaster(): void {
    if (this.cooldown > 0) return;
    const L = this.level('blaster');
    const { player, fx, audio } = this.game;
    this.cooldown = L >= 4 ? 0.85 : L === 3 ? 0.3 : 0.26;
    player.play('shoot', Math.min(0.25, this.cooldown));
    const { from, dir } = this.muzzle();
    fx.burst(from, L >= 4 ? 0xc46bff : 0xffa02a, 5, 3, 0.25, 0.15);

    if (L >= 4) {
      audio.supernova();
      const b = new PartBuilder();
      b.ball(0.34, 0x0a0015, { outline: true });
      b.torus(0.55, 0.06, 0xc46bff, { rot: [1.2, 0, 0], glow: 2.6 });
      b.torus(0.46, 0.04, 0x57e8ff, { rot: [-0.7, 0.6, 0], glow: 2.4 });
      this.game.projectiles.add({
        mesh: b.build(),
        pos: from,
        vel: dir.multiplyScalar(22),
        life: 1.3,
        radius: 0.6,
        friendly: true,
        trail: 0xc46bff,
        trailSize: 0.7,
        onEnd: (point) => this.openSingularity(point, L),
      });
      return;
    }

    if (L === 3) {
      audio.rocket();
      const side = ++this.shotCount % 2 ? 1 : -1;
      const b = new PartBuilder();
      b.cyl(0.09, 0.09, 0.4, 0xd7dcea, { rot: [Math.PI / 2, 0, 0] });
      b.cone(0.09, 0.2, 0xff3a3a, { pos: [0, 0, 0.3], rot: [Math.PI / 2, 0, 0] });
      for (const s of [-1, 1]) b.box(0.26, 0.03, 0.12, 0xf0b63a, { pos: [s * 0.1, 0, -0.16] });
      const launch = dir.clone().add(new THREE.Vector3(-dir.z, rand(0.05, 0.2), dir.x).multiplyScalar(side * 0.16)).normalize();
      this.game.projectiles.add({
        mesh: b.build({ thickness: 0.014 }),
        pos: from,
        vel: launch.multiplyScalar(26),
        life: 2.2,
        radius: 0.3,
        friendly: true,
        homing: 7,
        orient: true,
        trail: 0xff8a2a,
        onEnd: (point) => {
          fx.explosion(point, 2.2);
          audio.explosion();
          this.game.damageArea(point, 2.8, 30, 'blaster', { knock: 5, burn: 9 });
        },
      });
      return;
    }

    audio.fireball();
    this.game.projectiles.add({
      mesh: this.orb(0.2, 0xff8a1a),
      pos: from,
      vel: dir.multiplyScalar(38),
      life: 1.4,
      radius: 0.3,
      friendly: true,
      trail: 0xff6a1a,
      trailSize: 0.45,
      onEnemy: (e) => {
        this.game.damageEnemy(e, L >= 2 ? 20 : 17, 'blaster', { from, knock: dir.clone().setY(0).normalize().multiplyScalar(2) });
        if (L >= 2) e.ignite(10, 3);
        fx.burst(e.center(), 0xff8a2a, 14, 6);
      },
      onEnd: (point) => this.game.smashCrates(point, 0.6),
    });
  }

  private openSingularity(pos: THREE.Vector3, level: number): void {
    const b = new PartBuilder();
    b.ball(0.8, 0x05000a, { outline: true });
    b.torus(1.45, 0.1, 0xc46bff, { rot: [1.35, 0, 0], glow: 2.8 }, 40);
    b.torus(1.95, 0.05, 0x57e8ff, { rot: [1.2, 0.4, 0], glow: 2.4 }, 40);
    const mesh = b.build({ castShadow: false });
    pos.y = Math.max(pos.y, this.game.world.groundHeight(pos.x, pos.z, 0.3, pos.y + 1) + 1.2);
    mesh.position.copy(pos);
    this.game.scene.add(mesh);
    this.singularities.push({ pos: pos.clone(), time: level >= 5 ? 2.6 : 1.9, tick: 0, mesh, level });
    this.game.fx.comic(pos.clone().add(new THREE.Vector3(0, 2, 0)), 'VWOOOM!');
  }

  private updateSingularities(dt: number): void {
    const { fx, audio, enemies } = this.game;
    this.singularities = this.singularities.filter((s) => {
      s.time -= dt;
      s.tick -= dt;
      const range = s.level >= 5 ? 10.5 : 8;
      s.mesh.rotation.y += dt * 9;
      s.mesh.scale.setScalar(1 + Math.sin(this.game.time * 20) * 0.08);
      for (let i = 0; i < 4; i++) {
        const offset = new THREE.Vector3().randomDirection().multiplyScalar(rand(2, range * 0.6));
        fx.particle(s.pos.clone().add(offset), offset.clone().multiplyScalar(-2.6), 0xc46bff, 0.25, 0.38, 0, 0);
      }
      const damaging = s.tick <= 0;
      if (damaging) s.tick = 0.3;
      for (const e of enemies) {
        if (e.dead) continue;
        const to = s.pos.clone().sub(e.center());
        const d = to.length();
        if (d > range) continue;
        if (e.kind !== 'boss') {
          e.push(to.setY(0).normalize().multiplyScalar(Math.min(70, d * 24) * dt));
          if (e.kind === 'drone') e.vel.y += Math.sign(s.pos.y - e.pos.y) * 20 * dt;
          e.stun = Math.max(e.stun, 0.15);
        }
        if (damaging && d < 4 + e.radius) this.game.damageEnemy(e, s.level >= 5 ? 16 : 11, 'blaster', { ignoreShield: true });
      }
      if (s.time <= 0) {
        fx.explosion(s.pos, s.level >= 5 ? 5.5 : 4.2, 0xc46bff);
        fx.comic(s.pos.clone(), 'BOOM!');
        fx.shake = Math.max(fx.shake, 0.6);
        audio.explosion(true);
        this.game.damageArea(s.pos, s.level >= 5 ? 6.5 : 5, s.level >= 5 ? 90 : 60, 'blaster', { knock: 14, ignoreShield: true });
        this.game.scene.remove(s.mesh);
        disposeModel(s.mesh);
        return false;
      }
      return true;
    });
  }

  private fireShotgun(): void {
    if (this.cooldown > 0) return;
    const L = this.level('shotgun');
    const { player, fx, audio } = this.game;
    this.cooldown = 0.75;
    player.play('shoot', 0.3);
    const { from, dir } = this.muzzle();
    audio.shotgun();
    fx.shake = Math.max(fx.shake, 0.3);
    fx.flash(from.clone().addScaledVector(dir, 0.5), 0.8, 0xb46bff, 0.12);
    const pellets = L >= 5 ? 15 : L >= 4 ? 12 : 9;
    const side = new THREE.Vector3(-dir.z, 0, dir.x).normalize();
    const up = new THREE.Vector3().crossVectors(side, dir).normalize();
    const knock = L >= 2 ? 6 : 1.6;
    for (let i = 0; i < pellets; i++) {
      const spread = dir
        .clone()
        .addScaledVector(side, (i / (pellets - 1) - 0.5) * 0.36 + rand(-0.025, 0.025))
        .addScaledVector(up, rand(-0.07, 0.07))
        .normalize();
      this.game.projectiles.add({
        mesh: this.orb(0.09, L >= 3 ? 0x57e8ff : 0xb46bff),
        pos: from.clone(),
        vel: spread.clone().multiplyScalar(46),
        life: L >= 3 ? 0.75 : 0.42,
        radius: 0.25,
        friendly: true,
        bounces: L >= 4 ? 2 : L >= 3 ? 1 : 0,
        trail: 0x9a5bff,
        trailSize: 0.22,
        onEnemy: (e) => {
          this.game.damageEnemy(e, 8 + L, 'shotgun', { from, knock: spread.clone().setY(0).normalize().multiplyScalar(knock) });
        },
      });
    }
    if (L >= 2) fx.comic(from.clone().addScaledVector(dir, 3), 'KABAM!');
  }

  private swingHammer(leap: boolean): void {
    if (this.cooldown > 0 || this.slam) return;
    const { player, audio } = this.game;
    this.cooldown = leap ? 1.6 : 0.85;
    player.play('smash', leap ? 0.8 : 0.6);
    audio.swing(0);
    if (leap) {
      player.yaw = player.camYaw;
      const fwd = player.forward();
      player.vel.set(fwd.x * 11, 11, fwd.z * 11);
      player.onGround = false;
      player.invulnerable = Math.max(player.invulnerable, 0.6);
    }
    this.slam = { time: leap ? 0.56 : 0.38, leap };
  }

  private updateSlam(dt: number): void {
    const s = this.slam;
    if (!s) return;
    const { player, fx, audio } = this.game;
    s.time -= dt;
    if (s.time > 0 || (s.leap && !player.onGround && s.time > -1)) return;
    this.slam = null;
    const L = this.level('hammer');
    const bonus = 1 + (L - 1) * 0.22;
    const at = player.pos.clone().addScaledVector(player.forward(), s.leap ? 0.8 : 2.1);
    at.y += 0.15;
    const radius = (s.leap ? 4.5 : 3) + (L >= 4 ? 1 : 0);
    audio.slam();
    fx.shake = Math.max(fx.shake, s.leap ? 0.9 : 0.55);
    fx.ring(at, radius, 0x8dff5a);
    fx.burst(at, 0xbfb4ff, 28, 8, 0.35);
    fx.comic(at.clone().add(new THREE.Vector3(0, 1.8, 0)), s.leap ? 'KA-BOOM!' : 'BONK!');
    this.game.damageArea(at, radius, 55 * bonus * (s.leap ? 1.3 : 1), 'hammer', { knock: 8, launch: L >= 3 ? 14 : 0, ignoreShield: true });
    if (L >= 2) {
      // Schokgolf over de grond: drie uitdijende banen naar voren.
      const reach = 9 + L * 1.5;
      const hit = new Set();
      for (const off of L >= 5 ? [-0.8, -0.4, 0, 0.4, 0.8] : [-0.4, 0, 0.4]) {
        const dir = new THREE.Vector3(Math.sin(player.yaw + off), 0, Math.cos(player.yaw + off));
        for (let d = radius; d < reach; d += 1.2) {
          const p = at.clone().addScaledVector(dir, d);
          fx.burst(p, 0x8dff5a, 4, 3, 0.35, 0.3 + d * 0.03, 4);
          for (const e of this.game.enemies) {
            if (e.dead || hit.has(e) || Math.hypot(e.pos.x - p.x, e.pos.z - p.z) > e.radius + 1 || Math.abs(e.pos.y - player.pos.y) > 2) continue;
            hit.add(e);
            this.game.damageEnemy(e, 30 * bonus, 'hammer', { knock: dir.clone().multiplyScalar(7), launch: L >= 3 ? 13 : 0, ignoreShield: true });
          }
          this.game.smashCrates(p, 1);
        }
      }
    }
  }
}
