// Gamestate, rendering, schade-afhandeling en de update-lus.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { AudioSystem } from './core/audio';
import { Input } from './core/input';
import { GamepadControls } from './core/gamepad';
import { TouchControls } from './core/touch';
import { PartBuilder } from './core/toon';
import { pick, rand, randInt, segDistance } from './core/math';
import { Arena, VENDOR_POS, type Breakable, type Crate } from './world/Arena';
import { World } from './world/World';
import { Player } from './entities/Player';
import { Enemy } from './entities/Enemy';
import { Boss } from './entities/Boss';
import { Waves } from './entities/Waves';
import type { EnemyKind } from './entities/models';
import { WeaponSystem } from './weapons/WeaponSystem';
import { Projectiles } from './weapons/Projectiles';
import type { ItemId } from './weapons/defs';
import { Effects } from './fx/Effects';
import { Pickups } from './fx/Pickups';
import { UI } from './ui/UI';
import { Ambience } from './fx/Ambience';
import { createGradePass } from './post/GradePass';
import { makeEnvironment } from './core/environment';
import { GodRaysPass } from './post/GodRays';
import { Scatter } from './world/Scatter';

import { buildEnemy } from './entities/models';
import { disposeModel } from './core/toon';

const SUN_DIR = new THREE.Vector3(0.42, 0.36, 0.83).normalize();

export type State = 'start' | 'playing' | 'paused' | 'shop' | 'gameover' | 'victory';

export interface DamageOpts {
  knock?: THREE.Vector3;
  launch?: number;
  from?: THREE.Vector3;
  ignoreShield?: boolean;
  quiet?: boolean;
}
export interface AreaOpts {
  knock?: number;
  launch?: number;
  burn?: number;
  ignoreShield?: boolean;
}

export class Game {
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(68, 1, 0.1, 700);
  renderer: THREE.WebGLRenderer;
  private composer: EffectComposer;
  private bloom: UnrealBloomPass;
  private sun = new THREE.DirectionalLight(0xffd4a0, 3.1);
  private scatter!: Scatter;
  input: Input;
  audio = new AudioSystem();
  world = new World();
  arena: Arena;
  player: Player;
  enemies: Enemy[] = [];
  boss: Boss | null = null;
  waves: Waves;
  weapons: WeaponSystem;
  projectiles: Projectiles;
  fx: Effects;
  pickups: Pickups;
  ui: UI;
  state: State = 'start';
  bolts = 0;
  time = 0;
  kills = 0;
  bloomEnabled = true;
  private checkpoint = 0;
  private gamepad: GamepadControls;
  private touch: TouchControls;
  /** Telefoon of tablet: lichtere grafische instellingen. */
  private mobile = window.matchMedia?.('(pointer: coarse)').matches ?? false;
  private grade = createGradePass();
  private ambience: Ambience;
  private hitStop = 0;
  private hurtFx = 0;
  combo = 0;
  private comboTime = 0;
  private corpses: Enemy[] = [];
  private lastFrame = 0;
  private endDelay = 0;
  private pendingEnd: 'gameover' | 'victory' | null = null;

  constructor(root: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, this.mobile ? 1.25 : 1.5));
    this.bloomEnabled = !this.mobile;
    this.renderer.shadowMap.enabled = true;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.98;
    this.scene.environment = makeEnvironment(this.renderer, SUN_DIR);
    this.scene.environmentIntensity = 0.65;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    root.appendChild(this.renderer.domElement);

    this.scene.fog = new THREE.Fog(0x2a1650, 55, 170);
    this.scene.add(new THREE.HemisphereLight(0xb9c4ff, 0x4a2a66, 0.9));
    this.sun.position.copy(SUN_DIR).multiplyScalar(50);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.setScalar(this.mobile ? 1024 : 2048);
    const c = this.sun.shadow.camera;
    c.left = c.bottom = -28;
    c.right = c.top = 28;
    c.near = 5;
    c.far = 110;
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.03;
    this.scene.add(this.sun, this.sun.target);
    const rim = new THREE.DirectionalLight(0xff4fd8, 0.7);
    rim.position.set(-30, 12, 30);
    this.scene.add(rim);

    this.composer = new EffectComposer(this.renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 }));
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.34, 0.3, 1.05);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    this.composer.addPass(this.grade);

    this.input = new Input(this.renderer.domElement);
    this.arena = new Arena(this.scene, this.world);
    this.ambience = new Ambience(this.scene);
    this.scatter = new Scatter(this.scene, this.world, !this.mobile);
    this.composer.insertPass(new GodRaysPass(this.scene, this.camera, SUN_DIR, this.arena.sky), 2);
    this.fx = new Effects(this.scene, this.camera, root);
    this.pickups = new Pickups(this.scene, this.world);
    this.projectiles = new Projectiles(this);
    this.player = new Player(this);
    this.ui = new UI(this, root);
    this.weapons = new WeaponSystem(this);
    this.waves = new Waves(this);
    // Vijandlichamen alvast opbouwen, zodat de eerste verschijning niet hapert.
    for (const kind of ['berserker', 'shield', 'drone', 'boss'] as const) disposeModel(buildEnemy(kind).root);
    this.gamepad = new GamepadControls(this);
    this.touch = new TouchControls(this, root);
    this.input.onDeviceChange = () => this.ui.deviceChanged();

    this.input.onLockLost = () => {
      if (this.state === 'playing') this.pause();
    };
    window.addEventListener('resize', () => this.resize());
    window.addEventListener('keydown', (e) => this.menuKey(e));
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.state === 'playing') this.pause();
    });
    this.resize();
    this.player.updateCamera(1);
    this.ui.show('start');
  }

  private resize(): void {
    const w = window.innerWidth || 1;
    const h = window.innerHeight || 1;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.composer.setSize(w, h);
    this.bloom.setSize(w / 2, h / 2);
  }

  private menuKey(e: KeyboardEvent): void {
    if (e.repeat) return;
    if (e.code === 'KeyM') this.audio.toggleMute();
    if (this.state === 'shop' && (e.code === 'Escape' || e.code === 'KeyE' || e.code === 'KeyB')) {
      this.resume();
    } else if (this.state === 'paused' && (e.code === 'Escape' || e.code === 'KeyP') && !e.defaultPrevented) {
      // Escape die zojuist de pointer lock verbrak, mag niet meteen hervatten.
      if (performance.now() - this.pausedAt > 400) this.resume();
    } else if (this.state === 'playing' && (e.code === 'Escape' || e.code === 'KeyP')) {
      this.pause();
    }
  }

  private pausedAt = 0;

  start(): void {
    this.audio.start();
    if (this.input.device === 'touch') {
      // Volledig scherm en liggend, waar de browser dat toestaat.
      const lock = () => (screen.orientation as unknown as { lock?: (o: string) => Promise<void> }).lock?.('landscape');
      document.documentElement.requestFullscreen?.().then(lock).catch(() => {});
    }
    this.player.reset();
    this.player.updateCamera(1);
    this.resume();
    this.ui.banner('AETHER-PRIME', 'Verken de arena, sla kratten kapot en bezoek Gorgon');
  }

  resume(): void {
    this.audio.start();
    this.state = 'playing';
    this.ui.show(null);
    this.input.reset();
    this.input.active = true;
    this.input.lock();
  }

  pause(): void {
    this.state = 'paused';
    this.pausedAt = performance.now();
    this.input.active = false;
    this.input.unlock();
    this.audio.axeHumStop();
    this.ui.show('paused');
  }

  openShop(): void {
    this.state = 'shop';
    this.input.active = false;
    this.input.unlock();
    this.ui.show('shop');
  }

  nearVendor(): boolean {
    return Math.hypot(this.player.pos.x - VENDOR_POS.x, this.player.pos.z - (VENDOR_POS.z + 2)) < 4.8 && this.player.pos.y < 2;
  }

  /** Volledig opnieuw beginnen. */
  newGame(): void {
    this.clearCombat();
    this.pickups.clear();
    this.bolts = 0;
    this.kills = 0;
    this.player.maxHp = 150;
    this.player.reset();
    this.weapons.reset();
    this.arena.respawnCrates(this.player.pos);
    this.waves.reset();
    this.checkpoint = 0;
    this.ui.clearBanner();
    this.resume();
  }

  /** Na een nederlaag: dezelfde golf opnieuw, uitrusting blijft. */
  retryWave(): void {
    this.clearCombat();
    this.player.reset();
    this.weapons.axe.reset();
    this.weapons.gadgets.reset();
    this.weapons.clearTransient();
    this.waves.reset(this.checkpoint);
    this.resume();
  }

  private clearCombat(): void {
    for (const e of this.enemies) e.destroy();
    this.enemies = [];
    this.boss = null;
    this.projectiles.clear();
    for (const e of this.corpses) e.destroy();
    this.corpses.length = 0;
    this.fx.clear();
    this.pendingEnd = null;
  }

  spawnEnemy(kind: EnemyKind, pos: THREE.Vector3): Enemy {
    const scale = 1 + Math.max(0, this.waves.index - 1) * 0.12;
    const e = new Enemy(this, kind, pos, scale);
    this.enemies.push(e);
    return e;
  }

  spawnBoss(pos: THREE.Vector3): void {
    this.boss = new Boss(this, pos);
    this.enemies.push(this.boss);
    this.audio.roar();
    this.fx.shake = 1;
  }

  damageEnemy(e: Enemy, amount: number, source: ItemId, o: DamageOpts = {}): void {
    if (e.dead) return;
    let dmg = amount;
    // Schildrobot: aanvallen van voren worden grotendeels geblokkeerd.
    if (e.kind === 'shield' && !o.ignoreShield && o.from && e.danceTime <= 0) {
      const dir = o.from.clone().sub(e.pos).setY(0).normalize();
      if (dir.dot(e.forward()) > 0.45) {
        dmg *= 0.25;
        this.audio.clank();
        this.fx.burst(e.center().addScaledVector(e.forward(), 1), 0x57e8ff, 6, 5, 0.18, 0.3);
        if (Math.random() < 0.25) this.fx.comic(e.center().add(new THREE.Vector3(0, 1.6, 0)), 'KLANG!');
      }
    }
    const discoBoost = e.danceTime > 0 && this.weapons.level('disco') >= 2 ? 0.5 : 0;
    const bonus = dmg * discoBoost;
    dmg += bonus;
    const dealt = Math.min(dmg, e.hp);
    e.hp -= dmg;
    this.weapons.addXp(source, dealt);
    if (bonus > 0 && source !== 'disco') this.weapons.addXp('disco', Math.min(bonus, dealt));

    if (o.knock) e.push(o.knock);
    if (!o.quiet) e.jolt(o.from ?? this.player.pos, dmg);
    if (o.launch) e.launch(o.launch);
    if (!o.quiet) {
      e.flash = 0.8;
      this.audio.impact(e.kind, dmg >= 45);
      this.fx.burst(e.center(), 0xffe27a, 5, 6, 0.18, 0.25);
    }
    if (!o.quiet) {
      this.ui.hitMarker(e.hp <= 0);
      if (dmg >= 45) this.hitStop = Math.max(this.hitStop, 0.045);
    }
    this.fx.damageNumber(e.pos.clone().add(new THREE.Vector3(0, e.height + 0.2, 0)), dmg, dmg >= 45);
    if (e.hp <= 0) this.kill(e);
  }

  private kill(e: Enemy): void {
    const c = e.center();
    const boss = e.kind === 'boss';
    this.kills++;
    this.combo = this.comboTime > 0 ? this.combo + 1 : 1;
    this.comboTime = 3.5;
    this.ui.combo(this.combo);
    this.hitStop = Math.max(this.hitStop, boss ? 0.35 : 0.06);
    this.fx.explosion(c, boss ? 7 : e.radius * 2.6, boss ? 0xff2d9a : 0xff8a2a);
    this.fx.comic(c.clone().add(new THREE.Vector3(0, 1, 0)), boss ? 'KA-BOOOOM!' : pick(['BOOM!', 'KRAK!', 'POW!', 'ZAP!']));
    this.audio.explosion(boss || e.kind === 'shield');
    this.audio.enemyDown(e.kind);
    this.fx.shake = Math.max(this.fx.shake, boss ? 1.5 : 0.2);
    this.pickups.scatter(c, e.stats.bolts + randInt(0, 8));
    if (Math.random() < (e.kind === 'shield' ? 0.6 : 0.18)) this.pickups.health(c);
    const palette = { berserker: [0xc8354f, 0x4a2a48, 0xff7a5c], shield: [0x3f8f78, 0x23403c, 0xf0b63a], drone: [0x7a4fd0, 0x3a2a66, 0x3dfff0], boss: [0x3a1d5c, 0x57307f, 0xf0b63a] }[e.kind];
    this.fx.debris(c, this.world.groundHeight(c.x, c.z, 0.3, c.y), palette, boss ? 70 : e.kind === 'shield' ? 22 : 12, boss ? 0.6 : 0.26);
    if (boss) e.destroy();
    else {
      e.die(this.player.pos);
      this.corpses.push(e);
    }
    if (boss) {
      this.boss = null;
      for (let i = 0; i < 6; i++) this.fx.explosion(c.clone().add(new THREE.Vector3(rand(-3, 3), rand(-2, 3), rand(-3, 3))), rand(2, 4));
      for (const other of this.enemies) if (!other.dead) this.damageEnemy(other, 9999, 'axe', { ignoreShield: true, quiet: true });
    }
  }

  damageArea(center: THREE.Vector3, radius: number, amount: number, source: ItemId, o: AreaOpts = {}): void {
    for (const e of this.enemies) {
      if (e.dead) continue;
      // Afstand tot de as van de vijand, zodat grote vijanden ook geraakt worden.
      const low = e.pos.clone().setY(e.pos.y + 0.3);
      const high = e.pos.clone().setY(e.pos.y + e.height);
      if (segDistance(center, low, high) > radius + e.radius) continue;
      const push = e.pos.clone().sub(center).setY(0).normalize();
      if (o.burn) e.ignite(o.burn, 2.5);
      this.damageEnemy(e, amount, source, { knock: push.multiplyScalar(o.knock ?? 0), launch: o.launch, from: center, ignoreShield: o.ignoreShield });
    }
    this.smashCrates(center, radius);
  }

  smashCrates(center: THREE.Vector3, radius: number): void {
    for (const o of this.arena.breakables) {
      if (!o.alive) continue;
      // Afstand tot de buitenkant van het object.
      const dx = Math.max(0, Math.abs(center.x - o.center.x) - o.half.x);
      const dy = Math.max(0, Math.abs(center.y - o.center.y) - o.half.y);
      const dz = Math.max(0, Math.abs(center.z - o.center.z) - o.half.z);
      if (Math.hypot(dx, dy, dz) < radius) this.hitStone(o, center);
    }
    for (const c of this.arena.crates) {
      if (c.alive && center.distanceTo(c.pos.clone().setY(c.pos.y + 0.6)) < radius + 0.7) this.smashCrate(c);
    }
  }

  hitStone(o: Breakable, from: THREE.Vector3): void {
    if (!o.alive || o.cooldown > 0) return;
    const at = from.clone().lerp(o.center, 0.4);
    const floor = o.center.y - o.half.y;
    const colors = [0x8d86b8, 0x57507f, 0x9a93c6, 0xe8b84a];
    if (!this.arena.damageBreakable(o)) {
      this.fx.burst(at, 0xbdb6e0, 6, 4, 0.22, 0.4, 10);
      this.fx.debris(at, floor, colors, 3, 0.18);
      this.audio.stoneHit();
      return;
    }
    const chunks = Math.round(14 + o.half.x * o.half.y * o.half.z * 3);
    for (let i = 0; i < 4; i++) {
      const p = o.center.clone().add(new THREE.Vector3(rand(-o.half.x, o.half.x), rand(-o.half.y, o.half.y), rand(-o.half.z, o.half.z)));
      this.fx.debris(p, floor, colors, Math.ceil(chunks / 4), 0.55);
      this.fx.burst(p, 0x9d95c4, 14, 5, 0.6, 0.9, 2);
    }
    this.fx.comic(o.center.clone(), 'KRAAAK!');
    this.fx.shake = Math.max(this.fx.shake, 0.55);
    this.audio.crumble();
    this.pickups.scatter(o.center.clone(), randInt(8, 18));
  }

  smashCrate(c: Crate): void {
    if (!c.alive) return;
    this.arena.breakCrate(c);
    const at = c.pos.clone().add(new THREE.Vector3(0, 0.7, 0));
    this.fx.burst(at, 0xc98a45, 10, 6, 0.3, 0.5, 14);
    this.fx.debris(at, c.pos.y, [0xb9793a, 0x6d431f, 0xffcb45], 11);
    this.fx.comic(at, 'KRAK!');
    this.audio.woodBreak();
    this.pickups.scatter(at, randInt(12, 26));
    if (Math.random() < 0.12) this.pickups.health(at);
  }

  hurtPlayer(amount: number, from?: THREE.Vector3): void {
    if (this.state !== 'playing' || this.pendingEnd) return;
    if (!this.player.hurt(amount, from)) return;
    this.audio.hurt();
    this.hurtFx = 1;
    this.fx.shake = Math.max(this.fx.shake, 0.4);
    if (this.player.hp <= 0) {
      this.pendingEnd = 'gameover';
      this.endDelay = 1.2;
      this.fx.explosion(this.player.center(), 2.5, 0x57e8ff);
      this.fx.comic(this.player.pos.clone().add(new THREE.Vector3(0, 3, 0)), 'K.O.!');
    }
  }

  enemyBolt(pos: THREE.Vector3, vel: THREE.Vector3, damage: number, color: number, size = 0.2): void {
    this.projectiles.add({
      mesh: new PartBuilder().ball(size, color, { glow: 2.4, outline: true }).build({ thickness: 0.02 }),
      pos: pos.clone(),
      vel,
      life: 3,
      radius: size,
      friendly: false,
      trail: color,
      trailSize: size * 2,
      onPlayer: () => this.hurtPlayer(damage),
    });
    this.audio.laser();
  }

  /** Punt in de wereld onder het richtkruis. */
  aimPoint(): THREE.Vector3 {
    const origin = this.camera.position;
    const dir = this.camera.getWorldDirection(new THREE.Vector3());
    const playerAlong = Math.max(0, this.player.center().sub(origin).dot(dir));
    let best = this.world.raycast(origin, dir, 80)?.dist ?? 80;
    for (const e of this.enemies) {
      if (e.dead) continue;
      const to = e.center().sub(origin);
      const along = to.dot(dir);
      if (along < playerAlong + 0.5 || along > best) continue;
      // Lichte richthulp: de straal hoeft de vijand maar net te schampen.
      const assist = this.input.device === 'mouse' ? 0.35 : 1.4;
      if (to.addScaledVector(dir, -along).length() < e.radius + assist) best = along;
    }
    if (best < playerAlong + 1) best = playerAlong + 8;
    return origin.clone().addScaledVector(dir, best);
  }

  waveCleared(wave: number): void {
    this.checkpoint = wave;
    this.player.hp = Math.min(this.player.maxHp, this.player.hp + 40);
    const bonus = 40 + wave * 20;
    this.bolts += bonus;
    this.ui.banner(`GOLF ${wave} VERSLAGEN!`, `+${bonus} Bolts bonus — bezoek Gorgon of start zelf de volgende golf`);
    this.audio.levelUp();
  }

  win(): void {
    this.pendingEnd = 'victory';
    this.endDelay = 3.5;
  }

  private finish(state: 'gameover' | 'victory'): void {
    this.pendingEnd = null;
    this.state = state;
    this.input.active = false;
    this.input.unlock();
    this.audio.axeHumStop();
    if (state === 'victory') this.audio.victory();
    this.ui.show(state);
  }

  /** Eén simulatiestap. Los van de rendering, zodat testen hem direct kunnen aansturen. */
  step(realDt: number): void {
    // Hit-stop: een klap laat de wereld heel even haperen.
    const dt = this.hitStop > 0 ? realDt * 0.12 : realDt;
    this.hitStop = Math.max(0, this.hitStop - realDt);
    this.hurtFx = Math.max(0, this.hurtFx - realDt * 2.2);
    this.comboTime -= dt;
    this.time += dt;
    this.gamepad.update(realDt);
    const playing = this.state === 'playing';
    if (playing) {
      const alive = this.player.hp > 0;
      if (alive) {
        if (this.input.wasPressed('KeyG')) this.waves.startNow();
        if ((this.input.wasPressed('KeyE') || this.input.wasPressed('KeyB')) && this.nearVendor()) {
          this.openShop();
          this.input.endFrame();
          return;
        }
        this.player.update(dt);
        this.player.updateCamera(dt);
        this.weapons.update(dt);
      }
      for (const e of [...this.enemies]) if (!e.dead) e.update(dt);
      this.enemies = this.enemies.filter((e) => !e.dead);
      this.projectiles.update(dt);
      this.corpses = this.corpses.filter((e) => {
        if (e.updateCorpse(dt)) return true;
        this.fx.burst(e.model.root.position.clone().setY(e.model.root.position.y + 0.6), 0xffa23a, 16, 7, 0.3, 0.5);
        e.destroy();
        return false;
      });
      this.pickups.update(dt, this.player.center(), this.player.hp < this.player.maxHp, (kind, value) => {
        if (kind === 'bolt') {
          this.bolts += value;
          this.audio.coin();
        } else {
          this.player.hp = Math.min(this.player.maxHp, this.player.hp + value);
          this.audio.heal();
          this.fx.label(this.player.center().add(new THREE.Vector3(0, 1, 0)), `+${value}`, 'heal');
        }
      });
      if (this.pendingEnd) {
        this.endDelay -= dt;
        if (this.endDelay <= 0) this.finish(this.pendingEnd);
      } else if (alive) this.waves.update(dt);
      this.audio.update(dt, this.waves.active, this.weapons.gadgets.discoActive);
    }
    if (this.state !== 'paused' && this.state !== 'shop') {
      this.arena.update(dt, this.time);
      this.fx.update(dt);
    }
    if (this.state === 'start') {
      // Titelshot: Kael rechts in beeld met de tempel erachter.
      const sway = Math.sin(this.time * 0.25);
      this.player.yaw = Math.PI - 0.3 + sway * 0.1;
      this.player.camYaw = Math.PI;
      const wide = this.camera.aspect > 1.2;
      this.camera.position.set(0.6 + sway * 0.35, 1.9, -39.2);
      this.camera.lookAt(wide ? 2.3 : 0, 1.75, -34);
      this.player.idle(dt);
    }
    this.ambience.update(this.time, this.player.pos);
    this.scatter.update(this.time);
    const playingNow = this.state === 'playing';
    this.grade.uniforms.time.value = this.time;
    this.grade.uniforms.hurt.value = playingNow ? this.hurtFx : 0;
    this.grade.uniforms.danger.value = playingNow && this.player.hp < this.player.maxHp * 0.3 ? 1 : 0;
    this.sun.position.copy(SUN_DIR).multiplyScalar(50).add(this.sun.target.position.set(this.player.pos.x, 0, this.player.pos.z));
    this.ui.update();
    this.touch.update();
    this.input.endFrame();
  }

  render(): void {
    if (this.bloomEnabled) this.composer.render();
    else this.renderer.render(this.scene, this.camera);
  }

  run(): void {
    this.renderer.setAnimationLoop((now) => {
      const dt = Math.min(0.05, Math.max(0, (now - this.lastFrame) / 1000));
      this.lastFrame = now;
      this.step(dt);
      this.render();
    });
  }
}
