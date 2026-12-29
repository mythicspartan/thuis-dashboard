// Beweging, springen/jetpack, dodge-rol, animaties en de third-person camera.
import * as THREE from 'three';
import { clamp, damp, dampAngle, fromYaw, rand, yawOf } from '../core/math';
import { buildBoltBot, buildKael, type KaelRig } from './models';
import { GRAVITY } from '../world/Arena';
import { Scarf, SwingTrail } from '../fx/Ribbons';
import type { Body } from '../world/World';
import type { Game } from '../game';

export type Anim = 'none' | 'slash1' | 'slash2' | 'slash3' | 'throw' | 'catch' | 'shoot' | 'smash' | 'punch';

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
    if (melee && weapon?.visible && progress > 0.25 && progress < 0.85) {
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

  play(anim: Anim, duration: number): void {
    this.anim = anim;
    this.animTime = 0;
    this.animDur = duration;
    this.aiming = Math.max(this.aiming, duration + 0.35);
  }

  hurt(amount: number, from?: THREE.Vector3): boolean {
    if (this.invulnerable > 0 || this.hp <= 0) return false;
    this.hp = Math.max(0, this.hp - amount);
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
    const moving = move.lengthSq() > 0;
    if (moving) move.normalize();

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

    if (input.wasPressed('Space')) {
      if (this.onGround) {
        this.vel.y = 10.5;
        this.onGround = false;
        this.jumps = 1;
        audio.jump();
      } else if (this.jumps < 2) {
        this.jumps = 2;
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
      const rate = this.onGround ? 14 : this.launched ? (moving ? 0.8 : 0) : 5;
      this.vel.x = damp(this.vel.x, move.x * speed, rate, dt);
      this.vel.z = damp(this.vel.z, move.z * speed, rate, dt);
    }

    this.vel.y -= GRAVITY * dt;
    // Jetpack: spatie ingedrukt houden na de dubbele sprong geeft een zweefval.
    const gliding = this.jumps >= 2 && input.isDown('Space') && this.vel.y < -4;
    if (gliding) this.vel.y = -4;
    this.vel.y = Math.max(this.vel.y, -30);

    const wasGround = this.onGround;
    const fallSpeed = this.vel.y;
    world.move(this, dt);
    if (this.onGround) {
      this.jumps = 0;
      this.launched = false;
      if (!wasGround && fallSpeed < -12) {
        audio.footstep();
        fx.ring(this.pos.clone().add(new THREE.Vector3(0, 0.05, 0)), 1.4, 0xbfb4ff, 0.3);
      }
    } else if (wasGround && this.jumps === 0) {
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
          fx.particle(p, new THREE.Vector3(rand(-1, 1), rand(-9, -5), rand(-1, 1)), i ? 0xffd23a : 0x3db8ff, rand(0.2, 0.4), 0.22, 0, 2);
        }
      }
    }

    // Draairichting.
    const horizontal = Math.hypot(this.vel.x, this.vel.z);
    if (this.dodgeTime > 0) this.yaw = yawOf(this.dodgeDir.x, this.dodgeDir.z);
    else if (this.aiming > 0) this.yaw = dampAngle(this.yaw, this.camYaw, 22, dt);
    else if (moving) this.yaw = dampAngle(this.yaw, yawOf(move.x, move.z), 14, dt);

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
    const prev = this.walkPhase;
    this.walkPhase += dt * speed * 1.35;
    if (run > 0.4 && Math.floor(prev / Math.PI) !== Math.floor(this.walkPhase / Math.PI)) this.game.audio.footstep();
    const s = Math.sin(this.walkPhase);

    let armR = -s * 0.9 * run - 0.15;
    let armL = s * 0.9 * run;
    let elbowR = -0.35 - run * 0.5;
    let elbowL = -0.25 - run * 0.6;
    let legR = s * 0.95 * run;
    let legL = -s * 0.95 * run;
    let kneeR = Math.max(0, -Math.cos(this.walkPhase)) * 1.3 * run;
    let kneeL = Math.max(0, Math.cos(this.walkPhase)) * 1.3 * run;
    let twist = s * 0.12 * run;
    let lean = run * 0.18;
    let armZ = 0;
    const bob = Math.abs(Math.cos(this.walkPhase)) * 0.09 * run + Math.sin(time * 2) * 0.012 * (1 - run);

    if (!this.onGround) {
      legR = -0.7;
      kneeR = 1.2;
      legL = 0.25;
      kneeL = 0.5;
      armL = -0.5;
      lean = 0.1;
    }

    if (this.anim !== 'none') {
      this.animTime += dt;
      const p = clamp(this.animTime / this.animDur, 0, 1);
      // 'swing' versnelt de klap: korte aanloop, snelle uithaal.
      const swing = p < 0.3 ? 0 : clamp((p - 0.3) / 0.4, 0, 1);
      const wind = Math.min(1, p / 0.3);
      switch (this.anim) {
        case 'slash1':
          armR = -1.5 * wind;
          armZ = -1.3 + swing * 2.0;
          twist = -0.8 * wind + swing * 1.5;
          elbowR = -0.2;
          break;
        case 'slash2':
          armR = -1.6;
          armZ = 0.8 - swing * 2.2;
          twist = 0.7 - swing * 1.4;
          elbowR = -0.2;
          break;
        case 'slash3':
          armR = -3.0 * wind + swing * 2.6;
          armL = -3.0 * wind + swing * 2.4;
          elbowR = -0.4;
          lean = -0.25 * wind + swing * 0.75;
          break;
        case 'smash':
          armR = -3.1 * wind + swing * 2.7;
          armL = -2.8 * wind + swing * 2.3;
          elbowR = -0.3;
          lean = -0.3 * wind + swing * 0.85;
          break;
        case 'throw':
          armR = -2.8 + p * 2.2;
          elbowR = -0.8 + p * 0.7;
          twist = -0.6 + p * 1.1;
          break;
        case 'catch':
          armR = -1.7 + p * 1.2;
          twist = -0.35 * (1 - p);
          break;
        case 'punch':
          armL = -1.6;
          elbowL = -1.4 * (1 - Math.sin(p * Math.PI));
          twist = -0.4 * Math.sin(p * Math.PI);
          break;
        case 'shoot': {
          const kick = 1 - p;
          armR = -Math.PI / 2 - this.camPitch - kick * 0.25;
          elbowR = -0.02;
          break;
        }
      }
      if (p >= 1) this.anim = 'none';
    } else if (this.aiming > 0 && this.game.weapons.isRanged()) {
      armR = -Math.PI / 2 - this.camPitch;
      elbowR = -0.02;
    }

    r.body.position.y = 0.95 + bob;
    if (this.dodgeTime > 0) {
      const p = 1 - this.dodgeTime / 0.42;
      r.body.rotation.x = p * Math.PI * 2;
      r.body.position.y = 0.95 - Math.sin(p * Math.PI) * 0.35;
      legR = legL = -1.6;
      kneeR = kneeL = 2.1;
      armR = armL = -1.0;
    } else r.body.rotation.x = 0;

    r.torso.rotation.set(lean, twist, 0);
    r.head.rotation.set(this.aiming > 0 ? -this.camPitch * 0.5 : 0, -twist * 0.6, 0);
    r.armR.rotation.set(armR, 0, armZ - 0.12);
    r.armL.rotation.set(armL, 0, 0.12);
    r.elbowR.rotation.x = elbowR;
    r.elbowL.rotation.x = elbowL;
    r.legR.rotation.x = legR;
    r.legL.rotation.x = legL;
    r.kneeR.rotation.x = kneeR;
    r.kneeL.rotation.x = kneeL;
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
    const head = this.pos.clone().add(new THREE.Vector3(0, 1.95, 0));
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
    const shake = this.game.fx.shake;
    if (shake > 0) camera.position.add(new THREE.Vector3().randomDirection().multiplyScalar(shake * 0.22));
    const zoom = this.game.input.mouseDown[2] && this.game.weapons.isRanged() ? -18 : 0;
    const fov = 68 + this.fovKick + zoom;
    if (Math.abs(camera.fov - fov) > 0.05) {
      camera.fov = damp(camera.fov, fov, 10, dt);
      camera.updateProjectionMatrix();
    }
  }
}
