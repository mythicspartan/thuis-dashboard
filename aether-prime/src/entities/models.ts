// Gestileerde 3D-personages, opgebouwd uit primitieven met losse scharnierpunten.
import * as THREE from 'three';
import { PartBuilder, makeToonMaterial, metalToon } from '../core/toon';

const STEEL = 0x8b92ad;
const DARK = 0x1c1a2c;

/** Rij klinknagels tussen twee punten. */
function rivets(b: PartBuilder, from: [number, number, number], to: [number, number, number], count: number, size = 0.028, color = STEEL): void {
  for (let i = 0; i < count; i++) {
    const k = count === 1 ? 0.5 : i / (count - 1);
    b.ball(size, color, { pos: [from[0] + (to[0] - from[0]) * k, from[1] + (to[1] - from[1]) * k, from[2] + (to[2] - from[2]) * k], outline: false });
  }
}

/** Uitlaatpijp met donkere monding. */
function exhaust(b: PartBuilder, x: number, y: number, z: number, r: number, tilt = -0.5): void {
  b.cyl(r, r * 1.15, r * 4, STEEL, { pos: [x, y, z], rot: [tilt, 0, 0] });
  b.torus(r, r * 0.28, DARK, { pos: [x, y + Math.cos(tilt) * r * 2, z + Math.sin(tilt) * r * 2], rot: [Math.PI / 2 + tilt, 0, 0] });
}

function pivot(parent: THREE.Object3D, x: number, y: number, z: number): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  parent.add(g);
  return g;
}

export interface KaelRig {
  root: THREE.Group;
  body: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  armR: THREE.Group;
  armL: THREE.Group;
  elbowR: THREE.Group;
  elbowL: THREE.Group;
  legR: THREE.Group;
  legL: THREE.Group;
  kneeR: THREE.Group;
  kneeL: THREE.Group;
  hand: THREE.Group;
  nozzles: THREE.Object3D[];
}

const ARMOR = 0x2f4a9e;
const ARMOR_LIGHT = 0x4d79d8;
const GOLD = 0xf0b63a;
const SKIN = 0xe0a074;
const LEATHER = 0x4a2f2a;
const RUNE = 0x3dfff0;

export function buildKael(): KaelRig {
  const root = new THREE.Group();
  const body = pivot(root, 0, 0.95, 0); // zwaartepunt, ook as voor de koprol

  const hips = new PartBuilder();
  hips.box(0.62, 0.28, 0.42, LEATHER);
  hips.box(0.66, 0.1, 0.46, GOLD, { pos: [0, 0.12, 0] });
  hips.box(0.26, 0.42, 0.08, 0xb0303a, { pos: [0, -0.2, 0.22] });
  hips.octa(0.09, RUNE, { pos: [0, 0.1, 0.25], glow: 2 });
  body.add(hips.build());

  const torso = pivot(body, 0, 0.16, 0);
  const t = new PartBuilder();
  t.box(0.66, 0.34, 0.42, LEATHER, { pos: [0, 0.14, 0] });
  t.box(0.92, 0.52, 0.56, ARMOR, { pos: [0, 0.5, 0] });
  t.box(0.5, 0.36, 0.1, ARMOR_LIGHT, { pos: [0, 0.5, 0.29] });
  t.octa(0.11, RUNE, { pos: [0, 0.48, 0.36], glow: 2.2 });
  t.box(0.96, 0.1, 0.6, GOLD, { pos: [0, 0.72, 0] });
  // Jetpack
  t.box(0.5, 0.52, 0.26, 0x6a6f8a, { pos: [0, 0.48, -0.4] });
  for (const s of [-1, 1]) {
    t.cyl(0.13, 0.15, 0.62, 0x9aa0bd, { pos: [s * 0.24, 0.44, -0.47] });
    t.cyl(0.1, 0.14, 0.14, 0x2b2b3a, { pos: [s * 0.24, 0.08, -0.47] });
    t.ball(0.13, GOLD, { pos: [s * 0.24, 0.76, -0.47] });
  }
  for (const s of [-1, 1]) {
    t.box(0.2, 0.3, 0.08, ARMOR_LIGHT, { pos: [s * 0.33, 0.48, 0.29], rot: [0, s * 0.12, 0] });
    t.box(0.07, 0.62, 0.05, LEATHER, { pos: [s * 0.27, 0.52, 0.31], rot: [0, 0, s * 0.12] });
    exhaust(t, s * 0.1, 0.84, -0.44, 0.045);
    rivets(t, [s * 0.41, 0.33, 0.29], [s * 0.41, 0.66, 0.29], 4);
  }
  for (let i = 0; i < 3; i++) t.box(0.34, 0.035, 0.03, DARK, { pos: [0, 0.34 + i * 0.07, -0.54] });
  rivets(t, [-0.4, 0.72, 0.31], [0.4, 0.72, 0.31], 9, 0.022, 0xfff0b0);
  torso.add(t.build({ material: metalToon }));
  const nozzles = [-1, 1].map((s) => pivot(torso, s * 0.24, -0.02, -0.47));

  const head = pivot(torso, 0, 0.92, 0.02);
  const h = new PartBuilder();
  h.ball(0.27, SKIN, { pos: [0, 0.08, 0] });
  h.ball(0.29, ARMOR, { pos: [0, 0.17, -0.03], scale: [1.05, 0.82, 1.05] });
  h.box(0.1, 0.16, 0.5, GOLD, { pos: [0, 0.4, -0.03] });
  h.box(0.5, 0.08, 0.1, GOLD, { pos: [0, 0.2, 0.25] });
  h.ball(0.07, 0xc9825a, { pos: [0, 0.05, 0.27] });
  for (const s of [-1, 1]) {
    h.box(0.09, 0.045, 0.04, RUNE, { pos: [s * 0.1, 0.11, 0.26], glow: 2 });
    h.cone(0.08, 0.34, 0xf4ead0, { pos: [s * 0.33, 0.28, -0.04], rot: [0, 0, -s * 0.9] });
    h.box(0.22, 0.07, 0.1, 0xd05a24, { pos: [s * 0.11, -0.03, 0.26], rot: [0, 0, -s * 0.3] });
    h.cone(0.09, 0.36, 0xd05a24, { pos: [s * 0.14, -0.26, 0.18], rot: [Math.PI, 0, s * 0.22] });
  }
  h.box(0.36, 0.22, 0.2, 0xd05a24, { pos: [0, -0.13, 0.17] });
  h.cone(0.13, 0.46, 0xd05a24, { pos: [0, -0.36, 0.2], rot: [Math.PI, 0, 0] });
  // Gloeiende runen in de baard
  h.box(0.035, 0.12, 0.03, RUNE, { pos: [0, -0.2, 0.3], glow: 2.6 });
  h.box(0.1, 0.03, 0.03, RUNE, { pos: [0, -0.17, 0.31], glow: 2.6 });
  h.octa(0.035, RUNE, { pos: [0, -0.34, 0.31], glow: 2.6 });
  for (const s of [-1, 1]) h.octa(0.03, RUNE, { pos: [s * 0.14, -0.2, 0.28], glow: 2.6 });
  head.add(h.build({ thickness: 0.022 }));

  const arm = (s: number) => {
    const shoulder = pivot(torso, s * 0.6, 0.62, 0);
    const a = new PartBuilder();
    a.ball(0.25, ARMOR_LIGHT, { scale: [1.15, 0.9, 1.1] });
    a.torus(0.2, 0.045, GOLD, { pos: [0, -0.06, 0], rot: [Math.PI / 2, 0, 0] });
    a.cone(0.09, 0.22, GOLD, { pos: [s * 0.14, 0.22, 0], rot: [0, 0, -s * 0.5] });
    a.box(0.22, 0.38, 0.24, SKIN, { pos: [0, -0.24, 0] });
    for (let i = 0; i < 6; i++) {
      const k = (i / 6) * Math.PI * 2;
      a.ball(0.028, STEEL, { pos: [Math.cos(k) * 0.23, -0.02, Math.sin(k) * 0.22], outline: false });
    }
    a.box(0.26, 0.07, 0.28, LEATHER, { pos: [0, -0.3, 0] });
    shoulder.add(a.build({ material: metalToon }));
    const elbow = pivot(shoulder, 0, -0.44, 0);
    const f = new PartBuilder();
    f.box(0.26, 0.34, 0.28, ARMOR, { pos: [0, -0.14, 0] });
    f.box(0.28, 0.07, 0.3, GOLD, { pos: [0, -0.29, 0] });
    f.box(0.06, 0.14, 0.02, RUNE, { pos: [0, -0.13, 0.15], glow: 2 });
    f.box(0.2, 0.2, 0.22, LEATHER, { pos: [0, -0.42, 0] });
    f.box(0.08, 0.2, 0.22, ARMOR_LIGHT, { pos: [s * 0.14, -0.13, 0] });
    rivets(f, [s * 0.185, -0.05, -0.08], [s * 0.185, -0.21, -0.08], 3, 0.022);
    for (let i = 0; i < 3; i++) f.box(0.05, 0.08, 0.05, STEEL, { pos: [(i - 1) * 0.065, -0.52, 0.09] });
    elbow.add(f.build({ material: metalToon }));
    return { shoulder, elbow };
  };
  // Kael kijkt langs +z: zijn rechterkant is -x.
  const right = arm(-1);
  const left = arm(1);
  const hand = pivot(right.elbow, 0, -0.44, 0.02);

  const leg = (s: number) => {
    const hip = pivot(body, s * 0.22, -0.08, 0);
    const u = new PartBuilder();
    u.box(0.28, 0.46, 0.3, LEATHER, { pos: [0, -0.2, 0] });
    hip.add(u.build());
    const knee = pivot(hip, 0, -0.43, 0);
    const l = new PartBuilder();
    l.box(0.3, 0.4, 0.32, ARMOR, { pos: [0, -0.18, 0] });
    l.ball(0.13, GOLD, { pos: [0, 0, 0.13] });
    l.box(0.34, 0.2, 0.48, 0x23305f, { pos: [0, -0.34, 0.07] });
    l.box(0.36, 0.06, 0.5, GOLD, { pos: [0, -0.41, 0.07] });
    l.box(0.18, 0.24, 0.06, ARMOR_LIGHT, { pos: [0, -0.2, 0.17] });
    l.cyl(0.05, 0.05, 0.3, STEEL, { pos: [s * 0.16, -0.18, -0.08] });
    rivets(l, [-0.13, -0.34, 0.32], [0.13, -0.34, 0.32], 4, 0.022);
    knee.add(l.build({ material: metalToon }));
    return { hip, knee };
  };
  const lr = leg(-1);
  const ll = leg(1);

  return {
    root,
    body,
    torso,
    head,
    armR: right.shoulder,
    armL: left.shoulder,
    elbowR: right.elbow,
    elbowL: left.elbow,
    legR: lr.hip,
    legL: ll.hip,
    kneeR: lr.knee,
    kneeL: ll.knee,
    hand,
    nozzles,
  };
}

/** De kleine zwevende robot-metgezel. */
export function buildBoltBot(): { root: THREE.Group; rotor: THREE.Group; eye: THREE.Group } {
  const root = new THREE.Group();
  const b = new PartBuilder();
  b.ball(0.24, 0xd7dcea);
  b.torus(0.245, 0.035, 0xf0b63a, { rot: [Math.PI / 2, 0, 0] });
  b.ball(0.17, 0x23204a, { pos: [0, 0.02, 0.12] });
  b.cyl(0.018, 0.018, 0.16, 0x8a90ad, { pos: [0, 0.3, 0] });
  b.ball(0.05, 0xff5a5a, { pos: [0, 0.4, 0], glow: 2 });
  for (const s of [-1, 1]) {
    b.box(0.1, 0.16, 0.16, 0xf0b63a, { pos: [s * 0.27, 0, 0] });
    b.cone(0.05, 0.22, 0x8a90ad, { pos: [s * 0.34, -0.1, -0.03], rot: [0, 0, s * 2.4] });
  }
  root.add(b.build({ thickness: 0.018 }));
  const eye = new PartBuilder().ball(0.075, 0x3dfff0, { glow: 2.4 }).build();
  eye.position.set(0, 0.03, 0.27);
  root.add(eye);
  const rotor = new PartBuilder().torus(0.17, 0.025, 0x3dfff0, { rot: [Math.PI / 2, 0, 0], glow: 1.8 }).build();
  rotor.position.y = -0.3;
  root.add(rotor);
  return { root, rotor, eye };
}

export type EnemyKind = 'berserker' | 'shield' | 'drone' | 'boss';

export interface EnemyModel {
  root: THREE.Group;
  body: THREE.Group;
  armR: THREE.Group;
  armL: THREE.Group;
  legR: THREE.Group;
  legL: THREE.Group;
  kneeR?: THREE.Group;
  kneeL?: THREE.Group;
  elbowR?: THREE.Group;
  elbowL?: THREE.Group;
  material: THREE.MeshStandardMaterial;
}

export function buildEnemy(kind: EnemyKind): EnemyModel {
  const material = makeToonMaterial(0xffffff, true, 'metal');
  const root = new THREE.Group();
  const body = pivot(root, 0, 0, 0);
  const opts = { material };
  let armR = new THREE.Group();
  let armL = new THREE.Group();
  let legR = new THREE.Group();
  let legL = new THREE.Group();
  const knees: THREE.Group[] = [];
  const elbows: THREE.Group[] = [];

  if (kind === 'berserker') {
    const b = new PartBuilder();
    b.box(0.7, 0.62, 0.48, 0xc8354f, { pos: [0, 1.15, 0] });
    b.box(0.36, 0.3, 0.3, 0x3a2038, { pos: [0, 0.74, 0] });
    b.ball(0.27, 0x4a2a48, { pos: [0, 1.66, 0.06] });
    b.box(0.42, 0.09, 0.08, 0xffe14d, { pos: [0, 1.68, 0.31], glow: 2.4 });
    for (const s of [-1, 1]) b.cone(0.1, 0.5, 0xffd9c2, { pos: [s * 0.22, 1.94, -0.04], rot: [-0.4, 0, -s * 0.5] });
    b.octa(0.13, 0xff5a3a, { pos: [0, 1.18, 0.27], glow: 2 });
    for (const s of [-1, 1]) {
      b.box(0.26, 0.3, 0.1, 0xff7a5c, { pos: [s * 0.2, 1.26, 0.25], rot: [0, s * 0.18, s * 0.08] });
      exhaust(b, s * 0.2, 1.5, -0.3, 0.07);
      rivets(b, [s * 0.31, 0.93, 0.25], [s * 0.31, 1.38, 0.25], 4);
    }
    for (let i = 0; i < 4; i++) b.cone(0.06, 0.2, 0xffd9c2, { pos: [0, 1.0 + i * 0.16, -0.3], rot: [-Math.PI / 2, 0, 0] });
    for (let i = 0; i < 3; i++) b.box(0.3, 0.05, 0.34, STEEL, { pos: [0, 0.64 + i * 0.09, 0] });
    body.add(b.build(opts));
    const arm = (s: number) => {
      const p = pivot(body, s * 0.52, 1.38, 0);
      const a = new PartBuilder();
      a.ball(0.19, 0xff7a5c);
      a.box(0.18, 0.34, 0.2, 0x4a2a48, { pos: [0, -0.2, 0] });
      p.add(a.build(opts));
      const elbow = pivot(p, 0, -0.36, 0);
      const f = new PartBuilder();
      f.ball(0.11, STEEL);
      f.box(0.17, 0.3, 0.19, 0x4a2a48, { pos: [0, -0.13, 0] });
      f.box(0.24, 0.24, 0.26, 0xc8354f, { pos: [0, -0.28, 0] });
      f.box(0.07, 0.1, 0.95, 0xff2d6f, { pos: [0, -0.32, 0.55], glow: 2.6 });
      elbow.add(f.build(opts));
      elbows.push(elbow);
      return p;
    };
    const leg = (s: number) => {
      const p = pivot(body, s * 0.2, 0.68, 0);
      const l = new PartBuilder();
      l.box(0.22, 0.36, 0.24, 0x4a2a48, { pos: [0, -0.16, 0] });
      p.add(l.build(opts));
      const knee = pivot(p, 0, -0.34, 0);
      const k = new PartBuilder();
      k.ball(0.12, STEEL);
      k.box(0.2, 0.3, 0.2, 0xc8354f, { pos: [0, -0.16, -0.03] });
      k.box(0.26, 0.14, 0.42, 0x2a1830, { pos: [0, -0.27, 0.05] });
      knee.add(k.build(opts));
      knees.push(knee);
      return p;
    };
    [armR, armL, legR, legL] = [arm(-1), arm(1), leg(-1), leg(1)];
  } else if (kind === 'shield') {
    const b = new PartBuilder();
    b.box(1.5, 1.15, 1.0, 0x3f8f78, { pos: [0, 1.6, 0] });
    b.box(1.0, 0.4, 0.8, 0x23403c, { pos: [0, 0.95, 0] });
    b.box(0.6, 0.42, 0.56, 0x2d6b5a, { pos: [0, 2.36, 0.12] });
    b.box(0.4, 0.1, 0.06, 0xff5a3a, { pos: [0, 2.38, 0.42], glow: 2.5 });
    for (const s of [-1, 1]) b.cyl(0.14, 0.14, 0.6, 0xf0b63a, { pos: [s * 0.45, 2.2, -0.4] });
    b.ball(0.2, 0x57ffd0, { pos: [0, 1.6, -0.55], glow: 1.8 }); // zwakke plek achterop
    for (const s of [-1, 1]) {
      b.box(0.55, 0.45, 0.14, 0x57c4a4, { pos: [s * 0.36, 1.82, 0.52], rot: [0, s * 0.1, 0] });
      b.box(0.55, 0.4, 0.14, 0x2d6b5a, { pos: [s * 0.36, 1.33, 0.52], rot: [0, s * 0.1, 0] });
      exhaust(b, s * 0.28, 2.3, -0.55, 0.11);
      rivets(b, [s * 0.68, 1.15, 0.53], [s * 0.68, 2.05, 0.53], 6, 0.04);
      rivets(b, [s * 0.12, 2.06, 0.6], [s * 0.6, 2.06, 0.6], 4, 0.035, 0xf0b63a);
    }
    for (let i = 0; i < 4; i++) b.box(0.62, 0.05, 0.06, DARK, { pos: [0, 0.82 + i * 0.09, 0.42] });
    body.add(b.build(opts));
    armR = pivot(body, -1.0, 1.95, 0);
    const a = new PartBuilder();
    a.ball(0.36, 0x57c4a4);
    a.box(0.34, 0.8, 0.36, 0x23403c, { pos: [0, -0.45, 0] });
    a.box(0.55, 0.55, 0.62, 0x3f8f78, { pos: [0, -0.95, 0.1] });
    armR.add(a.build(opts));
    armL = pivot(body, 1.0, 1.95, 0);
    const s = new PartBuilder();
    s.ball(0.36, 0x57c4a4);
    s.box(0.34, 0.6, 0.36, 0x23403c, { pos: [0, -0.35, 0.1] });
    s.box(1.55, 1.9, 0.18, 0x2a3f6e, { pos: [-0.6, -0.55, 0.85] });
    s.box(1.65, 0.14, 0.22, 0xf0b63a, { pos: [-0.6, 0.42, 0.85] });
    s.box(1.65, 0.14, 0.22, 0xf0b63a, { pos: [-0.6, -1.52, 0.85] });
    s.torus(0.4, 0.06, 0x57e8ff, { pos: [-0.6, -0.55, 0.97], glow: 2 }, 6);
    armL.add(s.build(opts));
    const leg = (side: number) => {
      const p = pivot(body, side * 0.45, 0.85, 0);
      const l = new PartBuilder();
      l.box(0.45, 0.45, 0.5, 0x23403c, { pos: [0, -0.2, 0] });
      l.cyl(0.08, 0.08, 0.4, STEEL, { pos: [side * 0.24, -0.26, -0.14] });
      p.add(l.build(opts));
      const knee = pivot(p, 0, -0.42, 0);
      const k = new PartBuilder();
      k.ball(0.2, STEEL);
      k.box(0.4, 0.26, 0.44, 0x23403c, { pos: [0, -0.14, 0] });
      k.box(0.6, 0.3, 0.75, 0x3f8f78, { pos: [0, -0.28, 0.08] });
      for (let i = 0; i < 6; i++) k.box(0.66, 0.07, 0.08, DARK, { pos: [0, -0.41, -0.24 + i * 0.13] });
      knee.add(k.build(opts));
      knees.push(knee);
      return p;
    };
    [legR, legL] = [leg(-1), leg(1)];
  } else if (kind === 'drone') {
    const b = new PartBuilder();
    b.ball(0.45, 0x7a4fd0, { scale: [1.1, 0.75, 1.1] });
    b.torus(0.62, 0.07, 0x3a2a66, { rot: [Math.PI / 2, 0, 0] });
    b.ball(0.18, 0xff3d7a, { pos: [0, 0, 0.42], glow: 2.4 });
    b.cone(0.16, 0.34, 0x3a2a66, { pos: [0, -0.42, 0], rot: [Math.PI, 0, 0] });
    b.ball(0.07, 0x3dfff0, { pos: [0, -0.62, 0], glow: 2 });
    body.add(b.build(opts));
    const wing = (s: number) => {
      const p = pivot(body, s * 0.6, 0, 0);
      const w = new PartBuilder();
      w.box(0.75, 0.08, 0.34, 0xb08aff, { pos: [s * 0.35, 0, -0.05], rot: [0, s * 0.3, 0] });
      w.box(0.12, 0.3, 0.45, 0x3dfff0, { pos: [s * 0.72, 0, -0.1], glow: 1.5 });
      p.add(w.build(opts));
      return p;
    };
    [armR, armL] = [wing(-1), wing(1)];
  } else {
    // Overlord Malakor (gebouwd op ware grootte 1, daarna 2,9x geschaald).
    const b = new PartBuilder();
    b.box(1.35, 0.9, 0.75, 0x3a1d5c, { pos: [0, 1.65, 0] });
    b.box(0.7, 0.45, 0.55, 0x1f1233, { pos: [0, 1.05, 0] });
    b.box(0.8, 0.16, 0.62, 0xf0b63a, { pos: [0, 0.92, 0] });
    b.octa(0.24, 0xff2d9a, { pos: [0, 1.7, 0.42], glow: 2.6 });
    b.box(0.5, 0.46, 0.48, 0x57307f, { pos: [0, 2.35, 0.08] });
    b.box(0.42, 0.14, 0.1, 0x1f1233, { pos: [0, 2.22, 0.33] });
    for (const s of [-1, 1]) {
      b.box(0.14, 0.07, 0.05, 0xff3a3a, { pos: [s * 0.12, 2.41, 0.33], glow: 3 });
      b.cone(0.14, 0.75, 0xf4ead0, { pos: [s * 0.38, 2.72, 0], rot: [0, 0, -s * 0.65] });
      b.ball(0.38, 0xf0b63a, { pos: [s * 0.85, 2.02, 0] });
      b.cone(0.13, 0.55, 0xff2d9a, { pos: [s * 1.02, 2.42, 0], rot: [0, 0, -s * 0.5], glow: 1.4 });
    }
    b.cone(0.1, 0.5, 0xf0b63a, { pos: [0, 2.78, 0.05] });
    b.box(1.3, 1.9, 0.08, 0x8a1746, { pos: [0, 1.2, -0.52], rot: [0.14, 0, 0] });
    body.add(b.build(opts));
    const arm = (s: number) => {
      const p = pivot(body, s * 0.95, 1.95, 0);
      const a = new PartBuilder();
      a.box(0.32, 0.6, 0.36, 0x57307f, { pos: [0, -0.3, 0] });
      p.add(a.build(opts));
      const elbow = pivot(p, 0, -0.62, 0);
      const f = new PartBuilder();
      f.box(0.46, 0.6, 0.5, 0x3a1d5c, { pos: [0, -0.28, 0.05] });
      f.torus(0.3, 0.06, 0xf0b63a, { pos: [0, -0.08, 0.05], rot: [Math.PI / 2, 0, 0] });
      f.ball(0.3, 0x1f1233, { pos: [0, -0.68, 0.1] });
      f.ball(0.11, 0xff2d9a, { pos: [0, -0.68, 0.4], glow: 2.4 });
      elbow.add(f.build(opts));
      elbows.push(elbow);
      return p;
    };
    const leg = (s: number) => {
      const p = pivot(body, s * 0.38, 0.9, 0);
      const l = new PartBuilder();
      l.box(0.42, 0.5, 0.45, 0x1f1233, { pos: [0, -0.22, 0] });
      p.add(l.build(opts));
      const knee = pivot(p, 0, -0.45, 0);
      const k = new PartBuilder();
      k.box(0.5, 0.45, 0.55, 0x57307f, { pos: [0, -0.15, 0.02] });
      k.box(0.58, 0.2, 0.75, 0xf0b63a, { pos: [0, -0.36, 0.1] });
      knee.add(k.build(opts));
      knees.push(knee);
      return p;
    };
    [armR, armL, legR, legL] = [arm(-1), arm(1), leg(-1), leg(1)];
    root.scale.setScalar(2.4);
  }
  const [kneeR, kneeL] = knees;
  const [elbowR, elbowL] = elbows;
  return { root, body, armR, armL, legR, legL, kneeR, kneeL, elbowR, elbowL, material };
}
