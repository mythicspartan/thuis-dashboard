// Beweging, springen/jetpack, dodge-rol, animaties en de third-person camera.
import * as THREE from 'three';
import { clamp, damp, dampAngle, fromYaw, rand, yawOf } from '../core/math';
import { buildBoltBot, buildKael, type KaelRig } from './models';
import { GRAVITY } from '../world/Arena';
import { Spring, keyframes } from '../core/spring';
import { RUN, cycle } from '../core/cycle';
import { Scarf, SwingTrail } from '../fx/Ribbons';
import type { Body } from '../world/World';
import type { Game } from '../game';

export type Anim = 'none' | 'slash1' | 'slash2' | 'slash3' | 'throw' | 'catch' | 'shoot' | 'smash' | 'punch';

const JOINTS = [
  'armRx', 'armRz', 'armLx', 'armLz', 'elbR', 'elbL', 'legR', 'legL', 'legRz', 'legLz', 'kneeR', 'kneeL',
  'lean', 'twist', 'roll', 'hipYaw', 'headX', 'headY',
] as const;
type Pose = Record<(typeof JOINTS)[number], number>;

export class Player implements Body {
  pos = new THREE.Vector3(0, 0, -34);
  vel = new THREE.Vector3();
  radius = 0.45;
  height = 1.95;
  onGround = true;
  hp = 150;
  maxHp = 150;
  yaw = 0; // kijkrichting van het model
  camYaw = 0;
  camPitch = -0.2;
  invulnerable = 0;
  dodgeTime = 0;
  private dodgeCooldown = 0;
  private dodgeDir = new THREE.Vector3();
  private jumps = 0;
  private launched = false;
  private boost = 0;
  private anim: Anim = 'none';
  private animTime = 0;
  private animDur = 1;
  /** Zolang > 0 kijkt Kael in de richtrichting. */
  aiming = 0;
  private walkPhase = 0;
  private sinceHurt = 10;
  rig: KaelRig;
  companion = buildBoltBot();
  companionThrow = 0;
  private camDist = 5.6;
  fovKick = 0;
  private scarves: Scarf[];
  private trail: SwingTrail;
  private springs = Object.fromEntries(JOINTS.map((j) => [j, new Spring()])) as Record<keyof Pose, Spring>;
  /** Indeuken bij landen, uitrekken bij springen. */
  private squash = new Spring();
  private bankPitch = new Spring();
  private bankRoll = new Spring();
  private prevVel = new THREE.Vector3();
  private prevYaw = 0;
  private coyote = 0;
  private turning = false;
  private idleTime = 0;
  private fidget = -1;
  private fidgetCount = 0;
  private blink = 2;
  private flinch = new Spring();
  private beardSwing = new Spring();
  private flip = 0;
  private jumpBuffer = 0;
  private jumpWasHeld = false;
  private lungeSpeed = 0;
  private anchor = new THREE.Vector3(0, 0, -34);
  private camRoll = 0;

  constructor(private game: Game) {
    this.rig = buildKael();
    game.scene.add(this.rig.root, this.companion.root);
    this.scarves = [new Scarf(game.scene, 0xd9344a, 0), new Scarf(game.scene, 0xc02a5a, 2.4)];
    this.trail = new SwingTrail(game.scene);
    this.companion.root.position.set(1, 2.4, -34);
  }

  reset(): void {
    this.pos.set(0, 0, -34);
    this.vel.set(0, 0, 0);
    this.hp = this.maxHp;
    this.yaw = this.camYaw = 0;
    this.camPitch = -0.2;
    this.invulnerable = 2;
    this.dodgeTime = 0;
    this.launched = false;
    this.trail.clear();
  }

  /** Rustanimatie voor het titelscherm. */
  idle(dt: number): void {
    this.animate(dt, 0);
    this.updateCompanion(dt);
    this.decorate(dt);
  }

  private decorate(dt: number): void {
    const rig = this.rig;
    rig.root.updateMatrixWorld(true);
    const forward = this.forward();
    this.scarves.forEach((scarf, i) => {
      const anchor = rig.torso.localToWorld(new THREE.Vector3(i ? 0.42 : -0.42, 0.74, -0.34));
      scarf.mesh.visible = rig.root.visible && this.dodgeTime <= 0;
      scarf.update(dt, this.game.time, anchor, forward, this.onGround ? this.pos.y : 0);
    });
    const melee = this.anim === 'slash1' || this.anim === 'slash2' || this.anim === 'slash3' || this.anim === 'smash';
    const progress = this.animTime / this.animDur;
    const weapon = rig.hand.children[0];
    if (melee && weapon?.visible && progress > (this.anim === 'slash3' || this.anim === 'smash' ? 0.34 : 0.22) && progress < 0.72) {
      const hammer = this.anim === 'smash';
      this.trail.push(
        weapon.localToWorld(new THREE.Vector3(0, 0, 0.35)),
        weapon.localToWorld(new THREE.Vector3(0, 0, hammer ? 1.35 : 1.2)),
        hammer ? 0x8dff5a : 0x57e8ff,
      );
    }
    this.trail.update(dt);
  }

  center(): THREE.Vector3 {
    return this.pos.clone().add(new THREE.Vector3(0, 1.15, 0));
  }

  forward(): THREE.Vector3 {
    return fromYaw(this.yaw);
  }

  /** Korte uitval naar voren tijdens een slag. */
  lunge(speed: number): void {
    this.lungeSpeed = Math.max(this.lungeSpeed, speed);
  }

  play(anim: Anim, duration: number): void {
    this.anim = anim;
    this.animTime = 0;
    this.animDur = duration;
    this.aiming = Math.max(this.aiming, duration + 0.35);
  }

  hurt(amount: number, from?: THREE.Vector3): boolean {
    if (this.invulnerable > 0 || this.hp <= 0) return false;
    this.hp = Math.max(0, this.hp - amount);
    this.flinch.v += 9;
    this.invulnerable = 0.45;
    this.sinceHurt = 0;
    if (from) {
      const push = this.pos.clone().sub(from).setY(0).normalize().multiplyScalar(6);
      this.vel.x += push.x;
      this.vel.z += push.z;
    }
    return true;
  }

  update(dt: number): void {
    const { input, audio, fx, world, arena } = this.game;

    // Kijken: muis, of pijltjestoetsen als alternatief.
    this.camYaw -= input.dx * 0.0024;
    this.camPitch -= input.dy * 0.0022;
    if (input.isDown('ArrowLeft')) this.camYaw += dt * 2.4;
    if (input.isDown('ArrowRight')) this.camYaw -= dt * 2.4;
    if (input.isDown('ArrowUp')) this.camPitch += dt * 1.5;
    if (input.isDown('ArrowDown')) this.camPitch -= dt * 1.5;
    this.camPitch = clamp(this.camPitch, -1.1, 0.75);

    const fwd = fromYaw(this.camYaw);
    const right = new THREE.Vector3(-fwd.z, 0, fwd.x);
    const move = new THREE.Vector3();
    if (input.isDown('KeyW')) move.add(fwd);
    if (input.isDown('KeyS')) move.sub(fwd);
    if (input.isDown('KeyD')) move.add(right);
    if (input.isDown('KeyA')) move.sub(right);
    const [sx, sy] = input.stick;
    move.addScaledVector(right, sx).addScaledVector(fwd, -sy);
    // Een halve uitslag van de stick is wandelen.
    if (move.lengthSq() > 1) move.normalize();
    const moving = move.lengthSq() > 0.01;

    this.dodgeCooldown -= dt;
    this.invulnerable = Math.max(0, this.invulnerable - dt);
    this.aiming = Math.max(0, this.aiming - dt);
    this.sinceHurt += dt;
    if (this.sinceHurt > 6 && this.hp > 0) this.hp = Math.min(this.maxHp, this.hp + dt * 4);

    if ((input.wasPressed('ShiftLeft') || input.wasPressed('ShiftRight')) && this.dodgeCooldown <= 0) {
      this.dodgeDir.copy(moving ? move : this.forward());
      this.dodgeTime = 0.42;
      this.dodgeCooldown = 0.75;
      this.invulnerable = Math.max(this.invulnerable, 0.4);
      this.launched = false;
      this.anim = 'none';
      audio.dodge();
    }

    this.coyote = this.onGround ? 0.12 : this.coyote - dt;
    this.jumpBuffer = input.wasPressed('Space') ? 0.14 : this.jumpBuffer - dt;
    // Kort tikken = lage sprong.
    const held = input.isDown('Space');
    if (this.jumpWasHeld && !held && this.jumps === 1 && !this.launched && this.vel.y > 4) this.vel.y *= 0.55;
    this.jumpWasHeld = held;

    if (this.jumpBuffer > 0) {
      if (this.onGround || (this.coyote > 0 && this.jumps === 0)) {
        this.vel.y = 10.5;
        this.onGround = false;
        this.jumps = 1;
        this.coyote = this.jumpBuffer = 0;
        this.squash.v += 3.2;
        audio.jump();
      } else if (this.jumps < 2 && input.wasPressed('Space')) {
        this.jumpBuffer = 0;
        this.squash.v += 2.6;
        this.jumps = 2;
        this.flip = 0.55;
        this.vel.y = 11.5;
        this.boost = 0.35;
        this.launched = false;
        audio.jetpack();
        fx.ring(this.pos.clone(), 1.6, 0x57e8ff);
      }
    }

    if (this.dodgeTime > 0) {
      this.dodgeTime -= dt;
      this.vel.x = this.dodgeDir.x * 17;
      this.vel.z = this.dodgeDir.z * 17;
      fx.particle(this.center(), new THREE.Vector3(), 0x57e8ff, 0.7, 0.25, 0, 1, 0.9);
    } else {
      const speed = 9.5;
      // Na een jump pad behoudt Kael zijn boog, tenzij de speler zelf bijstuurt.
      const rate = this.onGround ? 10 : this.launched ? (moving ? 0.8 : 0) : 5;
      // Iets trager optrekken dan afremmen geeft gewicht zonder zwabberen.
      const accel = this.onGround ? (moving ? 10 : 13) : rate;
      this.vel.x = damp(this.vel.x, move.x * speed, accel, dt);
      this.vel.z = damp(this.vel.z, move.z * speed, accel, dt);
    }

    this.vel.y -= GRAVITY * dt;
    // Jetpack: spatie ingedrukt houden na de dubbele sprong geeft een zweefval.
    const gliding = this.jumps >= 2 && input.isDown('Space') && this.vel.y < -4;
    if (gliding) this.vel.y = -4;
    this.vel.y = Math.max(this.vel.y, -30);

    const wasGround = this.onGround;
    const fallSpeed = this.vel.y;
    const push = this.forward().multiplyScalar(this.lungeSpeed);
    this.vel.add(push);
    world.move(this, dt);
    this.vel.x -= push.x;
    this.vel.z -= push.z;
    this.lungeSpeed = damp(this.lungeSpeed, 0, 11, dt);
    if (this.onGround) {
      if (!wasGround) {
        this.squash.v -= clamp(-fallSpeed * 0.2, 0.8, 4.5);
        if (fallSpeed < -5) this.game.audio.land(-fallSpeed / 22);
      }
      this.jumps = 0;
      this.launched = false;
      if (!wasGround && fallSpeed < -12) {
        audio.footstep();
        fx.ring(this.pos.clone().add(new THREE.Vector3(0, 0.05, 0)), 1.4, 0xbfb4ff, 0.3);
      }
    } else if (this.coyote <= 0 && this.jumps === 0) {
      this.jumps = 1;
    }

    for (const pad of arena.jumpPads) {
      if (Math.hypot(this.pos.x - pad.pos.x, this.pos.z - pad.pos.z) < 1.3 && Math.abs(this.pos.y - pad.pos.y) < 0.4 && this.vel.y <= 0.1) {
        this.vel.copy(pad.velocity);
        this.pos.x = pad.pos.x;
        this.pos.z = pad.pos.z;
        this.onGround = false;
        this.launched = true;
        this.jumps = 1;
        this.squash.v += 5;
        this.dodgeTime = 0;
        pad.squash = 1;
        audio.jumppad();
        fx.burst(pad.pos, 0x33ffa0, 24, 8);
      }
    }

    this.boost = Math.max(0, this.boost - dt);
    if (this.boost > 0 || gliding) {
      for (const n of this.rig.nozzles) {
        const p = n.getWorldPosition(new THREE.Vector3());
        for (let i = 0; i < 2; i++) {
          fx.particle(p, new THREE.Vector3(rand(-1, 1), rand(-9, -5), rand(-1, 1)), i ? 0xffd23a : 0x3db8ff, rand(0.11, 0.22), 0.18, 0, 2);
        }
      }
    }

    // Draairichting.
    const horizontal = Math.hypot(this.vel.x, this.vel.z);
    if (this.dodgeTime > 0) this.yaw = yawOf(this.dodgeDir.x, this.dodgeDir.z);
    else if (this.aiming > 0) this.yaw = dampAngle(this.yaw, this.camYaw, 22, dt);
    else if (moving) this.yaw = dampAngle(this.yaw, yawOf(move.x, move.z), 14, dt);
    // Stilstaan en ver omkijken: Kael zet een paar passen om mee te draaien.
    const off = Math.atan2(Math.sin(this.camYaw - this.yaw), Math.cos(this.camYaw - this.yaw));
    if (moving) this.turning = false;
    else if (Math.abs(off) > 1.15) this.turning = true;
    else if (Math.abs(off) < 0.15) this.turning = false;
    if (this.turning) {
      this.yaw = dampAngle(this.yaw, this.camYaw, 7, dt);
      this.walkPhase += dt * 9;
    }

    this.animate(dt, horizontal);
    this.updateCompanion(dt);
    this.decorate(dt);
    this.fovKick = damp(this.fovKick, this.dodgeTime > 0 || this.launched ? 9 : 0, 7, dt);
  }

  private animate(dt: number, speed: number): void {
    const r = this.rig;
    r.root.position.copy(this.pos);
    r.root.rotation.y = this.yaw;
    const time = this.game.time;
    const run = this.onGround ? clamp(speed / 9.5, 0, 1) : 0;

    // Snelheid ten opzichte van de kijkrichting, zodat achteruit en zijwaarts anders lopen.
    const fwd = this.forward();
    const side = new THREE.Vector3(-fwd.z, 0, fwd.x);
    const ahead = speed > 0.3 ? (this.vel.x * fwd.x + this.vel.z * fwd.z) / speed : 1;
    const strafe = speed > 0.3 ? (this.vel.x * side.x + this.vel.z * side.z) / speed : 0;
    const prev = this.walkPhase;
    this.walkPhase += dt * speed * 1.38 * (ahead < -0.3 ? -1 : 1);
    if (run > 0.4 && Math.floor(prev / Math.PI) !== Math.floor(this.walkPhase / Math.PI)) this.game.audio.footstep();
    const s = Math.sin(this.walkPhase);
    const c = Math.cos(this.walkPhase);
    const breathe = Math.sin(time * 2.1) * (1 - run);
    const shift = Math.sin(time * 0.7) * (1 - run);

    // Stand en renpas worden gemengd op snelheid.
    const phase = this.walkPhase;
    const half = phase + Math.PI;
    const mix = (idle: number, running: number) => idle + (running - idle) * run;
    const reach = 0.4 + 0.6 * Math.abs(ahead);
    const pose: Pose = {
      armRx: mix(-0.12 + breathe * 0.05, cycle(phase, RUN.arm) - 0.1),
      armRz: mix(-0.2 - breathe * 0.06, -0.3),
      armLx: mix(breathe * 0.05, cycle(half, RUN.arm)),
      armLz: mix(0.2 + breathe * 0.06, 0.3),
      elbR: mix(-0.35, cycle(phase, RUN.elbow)),
      elbL: mix(-0.3, cycle(half, RUN.elbow)),
      legR: mix(-0.06, cycle(phase, RUN.leg) * reach),
      legL: mix(0.06, cycle(half, RUN.leg) * reach),
      legRz: -strafe * c * 0.35 * run - 0.05 - shift * 0.05,
      legLz: strafe * c * 0.35 * run + 0.05 - shift * 0.05,
      kneeR: mix(0.14 + Math.max(0, -shift) * 0.22, cycle(phase, RUN.knee) * reach),
      kneeL: mix(0.14 + Math.max(0, shift) * 0.22, cycle(half, RUN.knee) * reach),
      lean: mix(breathe * 0.035, 0.24 * ahead),
      twist: cycle(phase, RUN.twist) * run,
      roll: -c * 0.05 * run + shift * 0.055,
      hipYaw: -cycle(phase, RUN.twist) * 0.6 * run,
      headX: mix(breathe * 0.02, -0.14),
      headY: Math.sin(time * 0.45) * 0.25 * (1 - run),
    };

    // Na een paar seconden stilstaan doet Kael iets: rondkijken, baard strelen, spierballen tonen.
    this.idleTime = run < 0.05 && this.onGround && this.anim === 'none' && this.aiming <= 0 && !this.turning && this.sinceHurt > 2 ? this.idleTime + dt : 0;
    if (this.idleTime > 4.5 && this.fidget < 0) this.fidget = 0;
    if (this.idleTime === 0) this.fidget = -1;
    if (this.fidget >= 0) {
      this.fidget += dt;
      const length = 2.6;
      const k = (keys: [number, number][]) => keyframes(this.fidget / length, keys);
      const blend = k([[0, 0], [0.18, 1], [0.8, 1], [1, 0]]);
      const to = (joint: keyof Pose, value: number) => (pose[joint] += (value - pose[joint]) * blend);
      switch (this.fidgetCount % 3) {
        case 0: // rondkijken
          to('headY', k([[0, 0], [0.25, 0.9], [0.45, 0.9], [0.65, -0.9], [0.82, -0.9], [1, 0]]));
          to('twist', k([[0, 0], [0.25, 0.3], [0.65, -0.3], [1, 0]]));
          to('armLx', -0.5);
          break;
        case 1: // baard strelen
          to('armLx', -0.95);
          to('armLz', -0.55);
          to('elbL', -1.85 + Math.sin(this.fidget * 9) * 0.22);
          to('headX', 0.16);
          break;
        default: // spierballen
          to('armLz', 1.45);
          to('armRz', -1.45);
          to('armLx', -0.15);
          to('armRx', -0.15);
          to('elbL', -2.15 - Math.sin(this.fidget * 11) * 0.12);
          to('elbR', -2.15 - Math.sin(this.fidget * 11) * 0.12);
          to('lean', -0.16);
          to('headX', -0.12);
      }
      if (this.fidget >= length) {
        this.fidget = -1;
        this.idleTime = 0;
        this.fidgetCount++;
      }
    }
    if (this.turning && this.onGround) {
      pose.legR = s * 0.3;
      pose.legL = -s * 0.3;
      pose.kneeR = 0.1 + Math.max(0, -c) * 0.7;
      pose.kneeL = 0.1 + Math.max(0, c) * 0.7;
    }
    // Hoofd en romp kijken mee waar de camera kijkt.
    const look = clamp(Math.atan2(Math.sin(this.camYaw - this.yaw), Math.cos(this.camYaw - this.yaw)), -1.1, 1.1);
    if (speed < 1) {
      pose.headY = look * 0.65;
      pose.twist += look * 0.2;
    }

    if (!this.onGround) {
      const rising = clamp(this.vel.y / 10, -1, 1);
      Object.assign(pose, {
        legR: -0.9 - rising * 0.2, kneeR: 1.5, legL: 0.35 - rising * 0.2, kneeL: 0.7 - rising * 0.3,
        armLx: -0.7 - rising * 0.6, armLz: 0.8 - rising * 0.25, armRz: -0.7 + rising * 0.2,
        lean: 0.08 + rising * 0.12,
      });
    }

    // Aanvallen volgen sleutelmomenten: aanloop, snelle uithaal, doorzwaai, herstel.
    let stiffness = 190;
    let damping = 19;
    let hop = 0;
    if (this.anim !== 'none') {
      this.animTime += dt;
      const p = clamp(this.animTime / this.animDur, 0, 1);
      const k = (keys: [number, number][]) => keyframes(p, keys);
      stiffness = 520;
      damping = 30;
      const still = run < 0.3 && this.onGround;
      switch (this.anim) {
        case 'slash1':
          pose.armRx = k([[0, -0.4], [0.25, -1.9], [0.55, -1.15], [1, -0.5]]);
          pose.armRz = k([[0, -0.4], [0.25, -1.7], [0.55, 1.0], [0.75, 1.15], [1, 0.3]]);
          pose.twist = k([[0, 0], [0.25, -1.05], [0.55, 0.95], [1, 0.25]]);
          pose.armLx = k([[0, 0], [0.25, -0.9], [0.55, 0.7], [1, 0]]);
          pose.elbR = -0.15;
          pose.lean = k([[0, 0], [0.25, -0.08], [0.55, 0.3], [1, 0.1]]);
          break;
        case 'slash2':
          pose.armRx = k([[0, -1.2], [0.2, -1.5], [0.55, -1.7], [1, -0.6]]);
          pose.armRz = k([[0, 0.9], [0.2, 1.2], [0.55, -1.5], [0.75, -1.7], [1, -0.4]]);
          pose.twist = k([[0, 0.6], [0.2, 0.95], [0.55, -1.0], [1, -0.2]]);
          pose.armLx = k([[0, 0.5], [0.55, -0.9], [1, 0]]);
          pose.elbR = -0.2;
          pose.lean = 0.2;
          break;
        case 'slash3':
        case 'smash':
          pose.armRx = k([[0, -0.6], [0.34, -3.45], [0.54, -0.55], [0.7, -0.4], [1, -0.3]]);
          pose.armLx = k([[0, -0.6], [0.34, -3.2], [0.54, -0.65], [0.7, -0.5], [1, -0.2]]);
          pose.armRz = -0.1;
          pose.armLz = 0.1;
          pose.elbR = k([[0, -0.4], [0.34, -0.9], [0.54, -0.05], [1, -0.4]]);
          pose.lean = k([[0, 0], [0.34, -0.45], [0.54, 0.75], [0.75, 0.6], [1, 0.1]]);
          pose.headX = k([[0.34, -0.2], [0.54, 0.3], [1, 0]]);
          hop = k([[0, 0], [0.18, -0.14], [0.36, 0.28], [0.54, -0.28], [0.75, -0.2], [1, 0]]);
          if (still) {
            pose.kneeR = k([[0, 0.2], [0.34, 0.2], [0.54, 0.9], [1, 0.2]]);
            pose.kneeL = pose.kneeR;
          }
          break;
        case 'throw':
          pose.armRx = k([[0, -1], [0.3, -3.2], [0.6, -0.8], [1, -0.3]]);
          pose.elbR = k([[0, -0.8], [0.3, -1.5], [0.6, -0.05], [1, -0.4]]);
          pose.twist = k([[0, 0], [0.3, -0.9], [0.6, 0.8], [1, 0.1]]);
          pose.armLx = k([[0, 0], [0.3, -1.4], [0.6, 0.6], [1, 0]]);
          pose.lean = k([[0, 0], [0.3, -0.2], [0.6, 0.45], [1, 0]]);
          break;
        case 'catch':
          pose.armRx = k([[0, -2.0], [0.35, -0.7], [1, -0.2]]);
          pose.elbR = k([[0, -0.1], [0.35, -1.2], [1, -0.4]]);
          pose.twist = k([[0, 0.1], [0.35, -0.6], [1, 0]]);
          pose.lean = k([[0, 0], [0.35, -0.22], [1, 0]]);
          break;
        case 'punch':
          pose.armLx = k([[0, -0.6], [0.3, -0.3], [0.55, -1.65], [1, -0.5]]);
          pose.elbL = k([[0, -1.3], [0.3, -1.8], [0.55, -0.05], [1, -0.8]]);
          pose.twist = k([[0, 0], [0.3, 0.5], [0.55, -0.6], [1, 0]]);
          break;
        case 'shoot': {
          const kick = (1 - p) * (1 - p);
          pose.armRx = -Math.PI / 2 - this.camPitch - kick * 0.55;
          pose.armRz = -0.05;
          pose.elbR = -0.05 - kick * 0.6;
          pose.armLx = -0.9 - this.camPitch * 0.6;
          pose.armLz = -0.35;
          pose.elbL = -0.6;
          pose.lean -= kick * 0.18;
          pose.twist += kick * 0.25;
          break;
        }
      }
      if (still && (this.anim === 'slash1' || this.anim === 'slash2')) {
        const lead = this.anim === 'slash1' ? 1 : -1;
        pose.legR = -0.45 * lead;
        pose.legL = 0.45 * lead;
        pose.kneeR = 0.45;
        pose.kneeL = 0.45;
      }
      if (p >= 1) this.anim = 'none';
    } else if (this.aiming > 0 && this.game.weapons.isRanged()) {
      pose.armRx = -Math.PI / 2 - this.camPitch;
      pose.armRz = -0.05;
      pose.elbR = -0.05;
      pose.armLx = -0.8 - this.camPitch * 0.5;
      pose.armLz = -0.3;
      pose.elbL = -0.6;
    }
    if (this.aiming > 0) {
      pose.headX = -this.camPitch * 0.55;
      pose.headY = -pose.twist * 0.6;
    }

    // Schok bij schade.
    const flinch = this.flinch.to(0, 180, 12, dt);
    pose.lean -= flinch * 0.5;
    pose.headX -= flinch * 0.6;
    pose.armLz += Math.abs(flinch) * 0.9;
    pose.armRz -= Math.abs(flinch) * 0.9;

    const value = {} as Pose;
    for (const joint of JOINTS) {
      // Armen iets losser dan de romp: dat geeft naslepen.
      const loose = this.anim === 'none' && (joint === 'armLx' || joint === 'armLz' || joint === 'elbL' || joint === 'elbR') ? 0.6 : 1;
      value[joint] = this.springs[joint].to(pose[joint], stiffness * loose, damping * Math.sqrt(loose), dt);
    }

    // Overhellen bij versnellen, remmen en bochten.
    const ax = (this.vel.x - this.prevVel.x) / Math.max(dt, 1e-4);
    const az = (this.vel.z - this.prevVel.z) / Math.max(dt, 1e-4);
    this.prevVel.copy(this.vel);
    const turn = Math.atan2(Math.sin(this.yaw - this.prevYaw), Math.cos(this.yaw - this.prevYaw)) / Math.max(dt, 1e-4);
    this.prevYaw = this.yaw;
    const pitch = this.bankPitch.to(clamp((ax * fwd.x + az * fwd.z) * 0.0045, -0.24, 0.24), 110, 13, dt);
    const roll = this.bankRoll.to(clamp((ax * side.x + az * side.z) * 0.004 + turn * speed * 0.0035, -0.28, 0.28), 110, 13, dt);

    const squash = clamp(this.squash.to(0, 260, 15, dt), -0.3, 0.25);
    r.root.scale.set(1 - squash * 0.55, 1 + squash, 1 - squash * 0.55);
    // Korte zweeffase per pas: daardoor lijken de voeten niet te schuiven.
    const bob = cycle(phase, RUN.bob) * run + breathe * 0.02;

    r.body.position.y = 0.95 + bob + hop + Math.min(0, squash) * 0.8;
    r.body.rotation.set(pitch, value.hipYaw, roll + value.roll);
    if (this.dodgeTime > 0) {
      const p = 1 - this.dodgeTime / 0.42;
      r.body.rotation.x = p * p * (3 - 2 * p) * Math.PI * 2;
      r.body.position.y = 0.95 - Math.sin(p * Math.PI) * 0.4;
      for (const [joint, v] of [['legR', -1.7], ['legL', -1.5], ['kneeR', 2.2], ['kneeL', 2.0], ['armRx', -1.1], ['armLx', -1.1]] as const) {
        this.springs[joint].x = value[joint] = v;
        this.springs[joint].v = 0;
      }
    }

    // Dubbele sprong: een salto, opgetrokken tot een bal.
    if (this.flip > 0 && this.dodgeTime <= 0) {
      this.flip = this.onGround ? 0 : Math.max(0, this.flip - dt);
      const k = 1 - this.flip / 0.55;
      r.body.rotation.x = k * k * (3 - 2 * k) * Math.PI * 2;
      for (const [joint, v] of [['legR', -1.5], ['legL', -1.2], ['kneeR', 2.1], ['kneeL', 1.8]] as const) {
        this.springs[joint].x = value[joint] = v;
        this.springs[joint].v = 0;
      }
    }

    // Gezicht: knipperen, wenkbrauwen naar stemming, baard zwaait na.
    this.blink -= dt;
    if (this.blink < -0.13) this.blink = rand(1.5, 4.5);
    const hurt = this.sinceHurt < 0.5;
    const fierce = this.anim !== 'none' || this.aiming > 0;
    const shut = hurt ? 0.75 : this.blink < 0 ? Math.sin((-this.blink / 0.13) * Math.PI) : fierce ? 0.28 : 0.02;
    for (const lid of r.lids) lid.scale.y = Math.max(0.02, shut);
    r.brows.forEach((brow, i) => {
      const side = i === 0 ? -1 : 1;
      brow.position.y = damp(brow.position.y, hurt ? 0.25 : fierce ? 0.19 : 0.218 + breathe * 0.004, 18, dt);
      brow.rotation.z = damp(brow.rotation.z, hurt ? -side * 0.35 : fierce ? side * 0.22 : 0, 18, dt);
    });
    r.beard.rotation.x = this.beardSwing.to(clamp(-run * 0.35 * ahead + this.vel.y * 0.02 - bob * 1.6, -0.75, 0.45), 90, 7, dt);
    r.beard.rotation.z = clamp(-roll * 1.8 - strafe * run * 0.15, -0.35, 0.35);

    r.torso.rotation.set(value.lean, value.twist, -value.roll * 0.6);
    r.head.rotation.set(value.headX - value.lean * 0.35, value.headY - value.twist * 0.35, -roll * 0.5);
    r.armR.rotation.set(value.armRx, 0, value.armRz);
    r.armL.rotation.set(value.armLx, 0, value.armLz);
    r.elbowR.rotation.x = value.elbR;
    r.elbowL.rotation.x = value.elbL;
    r.legR.rotation.set(value.legR, 0, value.legRz);
    r.legL.rotation.set(value.legL, 0, value.legLz);
    r.kneeR.rotation.x = value.kneeR;
    r.kneeL.rotation.x = value.kneeL;
    r.root.visible = this.invulnerable <= 0 || this.dodgeTime > 0 || Math.sin(time * 40) > -0.4;
  }

  private updateCompanion(dt: number): void {
    const time = this.game.time;
    const fwd = fromYaw(this.camYaw);
    const left = new THREE.Vector3(fwd.z, 0, -fwd.x);
    const target = this.pos
      .clone()
      .addScaledVector(left, 1.05)
      .addScaledVector(fwd, -0.15)
      .add(new THREE.Vector3(0, 2.15 + Math.sin(time * 2.6) * 0.14, 0));
    const bot = this.companion.root;
    bot.position.lerp(target, 1 - Math.exp(-7 * dt));
    this.companionThrow = Math.max(0, this.companionThrow - dt);
    bot.rotation.y = dampAngle(bot.rotation.y, this.camYaw + Math.sin(time * 0.9) * 0.35 + this.companionThrow * 14, 10, dt);
    bot.rotation.z = damp(bot.rotation.z, clamp((target.x - bot.position.x) * -0.5, -0.5, 0.5), 8, dt);
    bot.rotation.x = damp(bot.rotation.x, clamp((target.z - bot.position.z) * 0.4, -0.5, 0.5), 8, dt);
    this.companion.rotor.rotation.y += dt * 9;
    this.companion.rotor.scale.setScalar(1 + Math.sin(time * 12) * 0.08);
    this.companion.eye.scale.y = Math.sin(time * 1.7) > 0.985 ? 0.15 : 1; // knipperen
  }

  updateCamera(dt: number): void {
    const camera = this.game.camera;
    const dir = new THREE.Vector3(
      Math.sin(this.camYaw) * Math.cos(this.camPitch),
      Math.sin(this.camPitch),
      Math.cos(this.camYaw) * Math.cos(this.camPitch),
    );
    const right = new THREE.Vector3(-Math.cos(this.camYaw), 0, Math.sin(this.camYaw));
    if (this.anchor.distanceTo(this.pos) > 4) this.anchor.copy(this.pos);
    this.anchor.x = damp(this.anchor.x, this.pos.x, 20, dt);
    this.anchor.z = damp(this.anchor.z, this.pos.z, 20, dt);
    this.anchor.y = damp(this.anchor.y, this.pos.y, 9, dt);
    const head = this.anchor.clone().add(new THREE.Vector3(0, 1.95, 0));
    // Schouderpunt, zelf ook gecontroleerd zodat de camera niet in een muur start.
    const side = this.game.world.raycast(head, right, 1.0);
    const pivot = head.addScaledVector(right, side ? Math.max(0, side.dist - 0.2) : 0.8);
    const back = dir.clone().negate();
    const hit = this.game.world.raycast(pivot, back, 5.8);
    const wanted = hit ? Math.max(0.8, hit.dist - 0.3) : 5.6;
    this.camDist = wanted < this.camDist ? wanted : damp(this.camDist, wanted, 6, dt);
    camera.position.copy(pivot).addScaledVector(back, this.camDist);
    // Niet vlak boven een traptrede of krat blijven hangen: dan vult die het hele beeld.
    const floor = this.game.world.groundHeight(camera.position.x, camera.position.z, 0.6, camera.position.y + 0.2);
    camera.position.y = Math.max(camera.position.y, floor + 0.9);
    camera.lookAt(camera.position.clone().add(dir));
    const speed = Math.hypot(this.vel.x, this.vel.z);
    const lateral = this.vel.x * right.x + this.vel.z * right.z;
    this.camRoll = damp(this.camRoll, -lateral * 0.0022, 6, dt);
    camera.rotateZ(this.camRoll);
    const shake = this.game.fx.shake;
    if (shake > 0) camera.position.add(new THREE.Vector3().randomDirection().multiplyScalar(shake * 0.22));
    const zoom = this.game.input.mouseDown[2] && this.game.weapons.isRanged() ? -18 : 0;
    const fov = 68 + this.fovKick + zoom + clamp(speed / 9.5, 0, 1) * 3.5;
    if (Math.abs(camera.fov - fov) > 0.05) {
      camera.fov = damp(camera.fov, fov, 10, dt);
      camera.updateProjectionMatrix();
    }
  }
}
