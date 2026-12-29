// Gestileerde cartoonpersonages: een meebuigend lichaam met skelet plus harde onderdelen (pantser, ogen).
import * as THREE from 'three';
import { PartBuilder, makeToonMaterial, metalToon, sharedToon } from '../core/toon';
import { addSkin, type Flesh } from '../core/skin';

const STEEL = 0x8b92ad;
const DARK = 0x1c1a2c;

function pivot(parent: THREE.Object3D, x: number, y: number, z: number): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  parent.add(g);
  return g;
}

/** Bol-halfschaal: helmen, schouderplaten, kniekappen. */
function dome(r: number, sweep = 0.55): THREE.BufferGeometry {
  return new THREE.SphereGeometry(r, 28, 16, 0, Math.PI * 2, 0, Math.PI * sweep);
}

/** Draailichaam uit een profiel [straal, hoogte]. */
function lathe(profile: [number, number][], seg = 24): THREE.BufferGeometry {
  return new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), seg);
}

/** Gebogen, taps toelopende hoorn. */
function horn(points: [number, number, number][], radius: number): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  const geo = new THREE.TubeGeometry(curve, 16, radius, 10);
  const pos = geo.getAttribute('position');
  const v = new THREE.Vector3();
  for (let i = 0; i <= 16; i++) {
    const c = curve.getPointAt(i / 16);
    for (let j = 0; j <= 10; j++) {
      const n = i * 11 + j;
      v.fromBufferAttribute(pos, n).sub(c).multiplyScalar(1 - (i / 16) * 0.93).add(c);
      pos.setXYZ(n, v.x, v.y, v.z);
    }
  }
  geo.computeVertexNormals();
  return geo;
}

/** Groot cartoonoog met iris, pupil en glinstering. Kijkt langs +z. */
function eye(b: PartBuilder, x: number, y: number, z: number, r: number, iris: number): void {
  b.ball(r, 0xffffff, { pos: [x, y, z], scale: [1, 1.18, 0.7] });
  b.ball(r * 0.58, iris, { pos: [x, y - r * 0.05, z + r * 0.52], scale: [1, 1.15, 0.5], glow: 1.15 });
  b.ball(r * 0.3, 0x0a0616, { pos: [x, y - r * 0.05, z + r * 0.8], scale: [1, 1.15, 0.5] });
  b.ball(r * 0.13, 0xffffff, { pos: [x + r * 0.2, y + r * 0.22, z + r * 0.9], glow: 1.4 });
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
  lids: THREE.Object3D[];
  brows: THREE.Object3D[];
  beard: THREE.Group;
}

const ARMOR = 0x2557c7;
const ARMOR_LIGHT = 0x4f8cf0;
const GOLD = 0xffbe32;
const SKIN = 0xf0a874;
const LEATHER = 0x5a3426;
const SUIT = 0x23264a;
const BEARD = 0xe8611c;
const RUNE = 0x3dfff0;

export function buildKael(): KaelRig {
  const root = new THREE.Group();
  const body = pivot(root, 0, 0.95, 0); // zwaartepunt, ook as voor de koprol
  const torso = pivot(body, 0, 0.16, 0);
  const head = pivot(torso, 0, 0.92, 0.02);
  // Kael kijkt langs +z: zijn rechterkant is -x.
  const arm = (s: number) => {
    const shoulder = pivot(torso, s * 0.6, 0.62, 0);
    const elbow = pivot(shoulder, s * 0.04, -0.44, 0);
    return { shoulder, elbow };
  };
  const right = arm(-1);
  const left = arm(1);
  const leg = (s: number) => {
    const hip = pivot(body, s * 0.22, -0.08, 0);
    const knee = pivot(hip, s * 0.02, -0.43, 0);
    return { hip, knee };
  };
  const lr = leg(-1);
  const ll = leg(1);
  const hand = pivot(right.elbow, 0, -0.44, 0.02);

  // ── het lichaam: brede borst, smalle taille, grote onderarmen en voeten
  const flesh: Flesh[] = [
    { bone: body, a: [0, -0.05, 0], b: [0, 0.08, 0], r: 0.23, s: [1.25, 1, 0.95], color: LEATHER },
    { bone: torso, a: [0, 0.04, 0], b: [0, 0.24, 0], r: 0.2, r2: 0.27, s: [1.15, 1, 0.9], color: SUIT },
    { bone: torso, a: [0, 0.48, 0.02], r: 0.37, s: [1.32, 1, 0.88], color: ARMOR },
    { bone: torso, a: [-0.34, 0.62, 0], b: [0.34, 0.62, 0], r: 0.2, color: ARMOR },
    { bone: head, a: [0, -0.3, -0.02], b: [0, -0.02, 0], r: 0.15, color: SKIN },
    { bone: head, a: [0, 0.1, 0], r: 0.29, s: [1.05, 1.02, 1], color: SKIN },
  ];
  for (const [s, a] of [[-1, right], [1, left]] as const) {
    flesh.push(
      { bone: a.shoulder, a: [0, 0, 0], b: [s * 0.04, -0.42, 0], r: 0.15, r2: 0.11, color: SKIN },
      { bone: a.elbow, a: [0, 0, 0], b: [0, -0.2, 0], r: 0.11, r2: 0.18, color: SKIN },
      { bone: a.elbow, a: [0, -0.2, 0], b: [0, -0.32, 0], r: 0.18, r2: 0.16, color: ARMOR },
      { bone: a.elbow, a: [0, -0.45, 0.02], r: 0.15, s: [1.05, 1.1, 1.15], color: LEATHER },
      { bone: a.elbow, a: [-s * 0.11, -0.41, 0.1], b: [-s * 0.07, -0.5, 0.14], r: 0.058, color: LEATHER },
    );
  }
  for (const l of [lr, ll]) {
    flesh.push(
      { bone: l.hip, a: [0, 0.02, 0], b: [0, -0.4, 0], r: 0.17, r2: 0.11, color: SUIT },
      { bone: l.knee, a: [0, 0, 0], b: [0, -0.28, 0], r: 0.11, r2: 0.18, color: ARMOR },
      { bone: l.knee, a: [0, -0.34, -0.02], b: [0, -0.35, 0.19], r: 0.15, r2: 0.17, s: [1.1, 0.72, 1], color: 0x1f2f66 },
    );
  }
  addSkin('kael', root, flesh, metalToon, 0.028);

  // ── harde onderdelen
  const hips = new PartBuilder();
  hips.torus(0.27, 0.055, GOLD, { pos: [0, 0.09, 0], rot: [Math.PI / 2, 0, 0], scale: [1.12, 0.9, 1] });
  hips.ball(0.085, GOLD, { pos: [0, 0.09, 0.26], scale: [1.2, 1, 0.5] });
  hips.octa(0.06, RUNE, { pos: [0, 0.09, 0.31], glow: 2 });
  hips.add(new THREE.CylinderGeometry(0.11, 0.16, 0.38, 12, 1), 0xc4303c, { pos: [0, -0.14, 0.24], rot: [-0.14, 0, 0], scale: [1, 1, 0.22] });
  body.add(hips.build({ material: metalToon }));

  const t = new PartBuilder();
  for (const s of [-1, 1]) {
    t.add(dome(0.2, 0.5), ARMOR_LIGHT, { pos: [s * 0.18, 0.55, 0.23], rot: [Math.PI / 2 - 0.25, s * 0.3, 0], scale: [1, 0.55, 0.85] });
    t.torus(0.2, 0.026, GOLD, { pos: [s * 0.19, 0.55, 0.27], rot: [-0.25, s * 0.3, 0], scale: [1, 0.85, 1] });
  }
  t.ball(0.1, GOLD, { pos: [0, 0.5, 0.33], scale: [1, 1, 0.5] });
  t.octa(0.085, RUNE, { pos: [0, 0.5, 0.39], glow: 2.4 });
  t.torus(0.19, 0.06, GOLD, { pos: [0, 0.8, 0], rot: [Math.PI / 2, 0, 0] });
  // Jetpack
  t.add(new THREE.CapsuleGeometry(0.2, 0.22, 8, 20), STEEL, { pos: [0, 0.48, -0.36], scale: [1.15, 1, 0.75] });
  for (const s of [-1, 1]) {
    t.add(lathe([[0.001, -0.3], [0.09, -0.29], [0.14, -0.16], [0.15, 0.14], [0.11, 0.3], [0.001, 0.36]]), 0xc9cee4, { pos: [s * 0.25, 0.45, -0.47] });
    t.torus(0.147, 0.025, GOLD, { pos: [s * 0.25, 0.56, -0.47], rot: [Math.PI / 2, 0, 0] });
    t.add(lathe([[0.1, 0.02], [0.08, -0.04], [0.14, -0.13]]), DARK, { pos: [s * 0.25, 0.16, -0.47] });
    t.add(horn([[0, 0, 0], [s * 0.1, -0.1, -0.08], [s * 0.2, -0.14, -0.18]], 0.07), 0xc4303c, { pos: [s * 0.36, 0.55, -0.45] });
  }
  torso.add(t.build({ material: metalToon }));
  const nozzles = [-1, 1].map((s) => pivot(torso, s * 0.25, -0.02, -0.47));

  const h = new PartBuilder();
  const beard = pivot(head, 0, -0.02, 0.2);
  const bh = new PartBuilder();
  const brows: THREE.Object3D[] = [];
  const lids: THREE.Object3D[] = [];
  // Helm met neusstuk en kam
  h.add(dome(0.33, 0.46), ARMOR, { pos: [0, 0.17, -0.03], rot: [-0.22, 0, 0], scale: [1.04, 1, 1.06] });
  h.torus(0.325, 0.035, GOLD, { pos: [0, 0.215, -0.02], rot: [Math.PI / 2 - 0.22, 0, 0], scale: [1.04, 1.06, 1] });
  h.add(horn([[0, 0.28, 0.27], [0, 0.55, 0.05], [0, 0.48, -0.25], [0, 0.3, -0.4]], 0.06), GOLD, {});
  for (const s of [-1, 1]) {
    eye(h, s * 0.105, 0.11, 0.245, 0.082, 0x2fd8ff);
    // Zware wenkbrauwen en oogleden (bewegen mee met de stemming)
    const brow = pivot(head, s * 0.115, 0.215, 0.3);
    brow.add(new PartBuilder().add(new THREE.CapsuleGeometry(0.038, 0.11, 6, 12), BEARD, { rot: [0, 0, Math.PI / 2 + s * 0.28] }).build());
    brows.push(brow);
    const lid = pivot(head, s * 0.105, 0.208, 0.262);
    lid.add(new PartBuilder().ball(0.09, SKIN, { pos: [0, -0.098, 0], scale: [1, 1.18, 0.82] }).build());
    lid.scale.y = 0.02;
    lids.push(lid);
    h.add(horn([[0, 0, 0], [s * 0.2, 0.02, 0], [s * 0.3, 0.16, 0.02], [s * 0.3, 0.36, 0.08]], 0.09), 0xfdf3d8, { pos: [s * 0.27, 0.22, -0.04] });
    h.torus(0.09, 0.024, GOLD, { pos: [s * 0.3, 0.22, -0.04], rot: [0, Math.PI / 2, 0] });
    h.ball(0.075, SKIN, { pos: [s * 0.3, 0.04, -0.02], scale: [0.55, 1, 0.85] });
    // Snor en baardvlechten
    h.add(horn([[0, 0, 0], [s * 0.13, -0.03, 0.02], [s * 0.21, -0.14, 0], [s * 0.2, -0.24, 0]], 0.065), BEARD, { pos: [s * 0.02, -0.02, 0.31] });
    bh.add(horn([[0, 0, 0], [s * 0.04, -0.17, 0.05], [s * 0.02, -0.36, 0.02]], 0.085), BEARD, { pos: [s * 0.13, -0.06, 0.01] });
    bh.torus(0.043, 0.016, GOLD, { pos: [s * 0.165, -0.28, 0.04], rot: [Math.PI / 2, 0, 0] });
  }
  h.ball(0.085, 0xe08a5c, { pos: [0, 0.035, 0.33], scale: [1, 0.9, 0.95] });
  bh.ball(0.2, BEARD, { pos: [0, -0.12, -0.05], scale: [1.15, 0.85, 0.8] });
  bh.add(horn([[0, 0, 0], [0, -0.2, 0.09], [0, -0.42, 0.04]], 0.15), BEARD, { pos: [0, -0.1, 0] });
  // Gloeiende runen in de baard
  bh.box(0.028, 0.11, 0.028, RUNE, { pos: [0, -0.2, 0.185], glow: 2.6 });
  bh.box(0.09, 0.026, 0.028, RUNE, { pos: [0, -0.18, 0.19], glow: 2.6 });
  bh.octa(0.032, RUNE, { pos: [0, -0.31, 0.15], glow: 2.6 });
  for (const s of [-1, 1]) bh.octa(0.026, RUNE, { pos: [s * 0.12, -0.17, 0.14], glow: 2.6 });
  beard.add(bh.build({ material: sharedToon }));
  head.add(h.build({ material: sharedToon }));

  for (const [s, a] of [[-1, right], [1, left]] as const) {
    const p = new PartBuilder();
    p.add(dome(0.27, 0.52), ARMOR_LIGHT, { pos: [s * 0.03, 0.02, 0], rot: [0, 0, -s * 0.4], scale: [1.1, 0.95, 1.1] });
    p.torus(0.268, 0.032, GOLD, { pos: [s * 0.028, 0.012, 0], rot: [Math.PI / 2, -s * 0.4, 0], scale: [1.1, 1.1, 1] });
    p.add(horn([[0, 0, 0], [s * 0.07, 0.13, 0], [s * 0.16, 0.2, 0]], 0.07), GOLD, { pos: [s * 0.12, 0.2, 0] });
    a.shoulder.add(p.build({ material: metalToon }));
    const f = new PartBuilder();
    f.add(lathe([[0.155, -0.34], [0.205, -0.31], [0.19, -0.2], [0.17, -0.17]]), GOLD, {});
    f.octa(0.05, RUNE, { pos: [0, -0.26, 0.2], scale: [1, 1.5, 0.5], glow: 2 });
    for (let i = 0; i < 3; i++) f.ball(0.042, STEEL, { pos: [(i - 1) * 0.082, -0.49, 0.16] });
    a.elbow.add(f.build({ material: metalToon }));
  }
  for (const l of [lr, ll]) {
    const p = new PartBuilder();
    p.add(dome(0.12, 0.5), GOLD, { pos: [0, -0.02, 0.09], rot: [Math.PI / 2 - 0.15, 0, 0], scale: [1, 0.8, 1.2] });
    p.torus(0.175, 0.03, GOLD, { pos: [0, -0.28, 0], rot: [Math.PI / 2, 0, 0] });
    p.add(new THREE.CapsuleGeometry(0.05, 0.19, 6, 12), GOLD, { pos: [0, -0.4, 0.14], rot: [0, 0, Math.PI / 2], scale: [0.7, 1.15, 1.6] });
    l.knee.add(p.build({ material: metalToon }));
  }

  return {
    root, body, torso, head,
    armR: right.shoulder, armL: left.shoulder, elbowR: right.elbow, elbowL: left.elbow,
    legR: lr.hip, legL: ll.hip, kneeR: lr.knee, kneeL: ll.knee,
    hand, nozzles, lids, brows, beard,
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

  if (kind === 'drone') {
    const b = new PartBuilder();
    b.add(lathe([[0.001, -0.34], [0.22, -0.3], [0.46, -0.12], [0.52, 0.02], [0.4, 0.2], [0.2, 0.32], [0.001, 0.35]], 32), 0x8a55e0, {});
    b.torus(0.55, 0.055, 0x3a2a66, { rot: [Math.PI / 2, 0, 0] });
    eye(b, 0, 0.02, 0.42, 0.17, 0xff3d7a);
    b.add(new THREE.CapsuleGeometry(0.035, 0.26, 4, 10), 0x3a2a66, { pos: [0, 0.28, 0.44], rot: [0, 0, Math.PI / 2 + 0.12] });
    b.add(horn([[0, 0, 0], [0, -0.18, -0.02], [0, -0.34, 0.1]], 0.12), 0x3a2a66, { pos: [0, -0.28, 0] });
    b.ball(0.07, 0x3dfff0, { pos: [0, -0.62, 0.1], glow: 2 });
    for (const s of [-1, 1]) b.add(horn([[0, 0, 0], [s * 0.14, 0.18, -0.05], [s * 0.16, 0.38, -0.14]], 0.06), 0xc9b0ff, { pos: [s * 0.24, 0.24, -0.05] });
    body.add(b.build(opts));
    const wing = (s: number) => {
      const p = pivot(body, s * 0.55, 0, 0);
      const w = new PartBuilder();
      w.ball(0.11, 0x3a2a66);
      w.ball(0.42, 0xb08aff, { pos: [s * 0.4, 0, -0.08], rot: [0, s * 0.3, 0], scale: [1.1, 0.09, 0.45] });
      w.ball(0.09, 0x3dfff0, { pos: [s * 0.82, 0, -0.2], glow: 1.6 });
      p.add(w.build(opts));
      return p;
    };
    const [armR, armL] = [wing(-1), wing(1)];
    return { root, body, armR, armL, legR: new THREE.Group(), legL: new THREE.Group(), material };
  }

  // Tweebenige vijanden delen dezelfde opbouw; alleen de maten en kleuren verschillen.
  const spec = {
    berserker: { hip: [0.2, 0.68], knee: 0.34, shoulder: [0.52, 1.38], elbow: 0.36, main: 0xd8324e, dark: 0x4a2250, light: 0xff7a52, bulk: 1 },
    shield: { hip: [0.42, 0.85], knee: 0.42, shoulder: [0.92, 1.9], elbow: 0.5, main: 0x2fa283, dark: 0x1d4a46, light: 0x6fe0b4, bulk: 1.65 },
    boss: { hip: [0.38, 0.9], knee: 0.45, shoulder: [0.92, 1.95], elbow: 0.62, main: 0x6a2f9e, dark: 0x251143, light: 0xa04fd0, bulk: 1.55 },
  }[kind];
  const { main, dark, light, bulk } = spec;
  const [hipX, hipY] = spec.hip;
  const [shX, shY] = spec.shoulder;
  const arm = (s: number) => {
    const p = pivot(body, s * shX, shY, 0);
    return { shoulder: p, elbow: pivot(p, s * 0.04, -spec.elbow, 0) };
  };
  const leg = (s: number) => {
    const p = pivot(body, s * hipX, hipY, 0);
    return { hip: p, knee: pivot(p, s * 0.03, -spec.knee, 0) };
  };
  const [ar, al, lr, ll] = [arm(-1), arm(1), leg(-1), leg(1)];

  const chestY = shY - 0.2 * bulk;
  const flesh: Flesh[] = [
    // Gorilla-silhouet: enorme borst op smalle heupen.
    { bone: body, a: [0, hipY, 0], r: 0.17 * bulk, s: [1.25, 0.9, 1], color: dark },
    { bone: body, a: [0, hipY + 0.1, 0], b: [0, chestY - 0.1, 0], r: 0.14 * bulk, r2: 0.2 * bulk, color: dark },
    { bone: body, a: [0, chestY, 0], r: 0.31 * bulk, s: [1.3, 1, 0.95], color: main },
    { bone: body, a: [-shX * 0.65, shY, -0.02], b: [shX * 0.65, shY, -0.02], r: 0.15 * bulk, color: main },
  ];
  for (const a of [ar, al]) {
    flesh.push(
      { bone: a.shoulder, a: [0, 0, 0], r: 0.17 * bulk, color: light },
      { bone: a.shoulder, a: [0, 0, 0], b: [0, -spec.elbow, 0], r: 0.11 * bulk, r2: 0.08 * bulk, color: dark },
      { bone: a.elbow, a: [0, 0, 0], b: [0, -spec.elbow * 0.6, 0.02], r: 0.09 * bulk, r2: 0.16 * bulk, color: main },
      { bone: a.elbow, a: [0, -spec.elbow * 0.9, 0.04], r: 0.15 * bulk, color: dark },
    );
  }
  for (const l of [lr, ll]) {
    const foot = hipY - spec.knee - 0.11 * bulk;
    flesh.push(
      { bone: l.hip, a: [0, 0, 0], b: [0, -spec.knee, 0], r: 0.14 * bulk, r2: 0.09 * bulk, color: dark },
      { bone: l.knee, a: [0, 0, 0], b: [0, -foot * 0.6, 0], r: 0.09 * bulk, r2: 0.13 * bulk, color: main },
      { bone: l.knee, a: [0, -foot, -0.02], b: [0, -foot, 0.18], r: 0.12 * bulk, r2: 0.14 * bulk, s: [1.15, 0.75, 1], color: dark },
    );
  }
  addSkin(kind, root, flesh, material, 0.028 * bulk);

  const headY = shY + (kind === 'boss' ? 0.42 : kind === 'shield' ? 0.42 : 0.28);
  const headZ = kind === 'shield' ? 0.18 : 0.1;
  const h = new PartBuilder();
  const hr = kind === 'berserker' ? 0.26 : 0.3;
  h.ball(hr, dark, { pos: [0, headY, headZ], scale: [1.05, 0.92, 1] });
  h.add(dome(hr * 1.08, 0.42), main, { pos: [0, headY + 0.03, headZ - 0.01], rot: [-0.15, 0, 0] });
  // Onderkaak met slagtanden
  h.ball(hr * 0.75, main, { pos: [0, headY - hr * 0.6, headZ + hr * 0.3], scale: [1.25, 0.6, 0.9] });
  for (const s of [-1, 1]) {
    h.cone(0.045, 0.14, 0xfdf3d8, { pos: [s * hr * 0.55, headY - hr * 0.3, headZ + hr * 0.85] });
    eye(h, s * hr * 0.4, headY + 0.02, headZ + hr * 0.82, hr * 0.27, kind === 'boss' ? 0xff3030 : 0xffd21a);
    h.add(new THREE.CapsuleGeometry(0.04, 0.14, 4, 10), dark, { pos: [s * hr * 0.42, headY + hr * 0.45, headZ + hr * 0.95], rot: [0, 0, Math.PI / 2 + s * 0.45] });
    const big = kind === 'boss' ? 1.7 : 1;
    h.add(horn([[0, 0, 0], [s * 0.18 * big, 0.08 * big, 0], [s * 0.24 * big, 0.25 * big, -0.03], [s * 0.18 * big, 0.42 * big, 0]], 0.085 * big), 0xfdf3d8, { pos: [s * hr * 0.75, headY + hr * 0.4, headZ - 0.05] });
  }
  body.add(h.build(opts));

  const armor = new PartBuilder();
  const front = 0.31 * bulk * 0.95;
  armor.ball(0.1 * bulk, 0x2a1830, { pos: [0, chestY, front - 0.02], scale: [1, 1, 0.45] });
  armor.ball(0.07 * bulk, kind === 'shield' ? 0x57ffd0 : 0xff5a3a, { pos: [0, chestY, front + 0.02], scale: [1, 1, 0.5], glow: 2.2 });
  armor.torus(0.19 * bulk, 0.045 * bulk, 0xf0b63a, { pos: [0, hipY + 0.05, 0], rot: [Math.PI / 2, 0, 0], scale: [1.2, 0.95, 1] });
  for (const s of [-1, 1]) armor.add(lathe([[0.07, 0], [0.085, 0.2], [0.11, 0.24], [0.06, 0.26]]), STEEL, { pos: [s * 0.2 * bulk, chestY + 0.1 * bulk, -0.3 * bulk], rot: [-0.55, 0, 0], scale: [bulk, bulk, bulk] });
  if (kind === 'shield') armor.ball(0.17, 0x57ffd0, { pos: [0, chestY, -0.55], glow: 1.8 }); // zwakke plek achterop
  if (kind === 'boss') armor.add(new THREE.CylinderGeometry(0.6, 0.95, 1.7, 20, 1, true, Math.PI * 0.65, Math.PI * 0.7), 0xa01848, { pos: [0, 1.2, -0.05] });
  body.add(armor.build(opts));

  for (const [s, a] of [[-1, ar], [1, al]] as const) {
    const p = new PartBuilder();
    p.add(dome(0.22 * bulk, 0.5), kind === 'boss' ? 0xf0b63a : light, { pos: [s * 0.03, 0.03, 0], rot: [0, 0, -s * 0.45] });
    p.add(horn([[0, 0, 0], [s * 0.08, 0.14, 0], [s * 0.18, 0.22, 0]], 0.07 * bulk), 0xfdf3d8, { pos: [s * 0.1 * bulk, 0.18 * bulk, 0] });
    a.shoulder.add(p.build(opts));
    const f = new PartBuilder();
    f.torus(0.14 * bulk, 0.035 * bulk, 0xf0b63a, { pos: [0, -spec.elbow * 0.62, 0.02], rot: [Math.PI / 2, 0, 0] });
    if (kind === 'berserker') f.add(new THREE.CapsuleGeometry(0.035, 0.85, 4, 10), 0xff2d6f, { pos: [0, -spec.elbow * 0.9, 0.5], rot: [Math.PI / 2, 0, 0], glow: 2.6 });
    if (kind === 'boss') f.ball(0.11, 0xff2d9a, { pos: [0, -spec.elbow * 0.9, 0.3], glow: 2.4 });
    a.elbow.add(f.build(opts));
  }
  if (kind === 'shield') {
    const sh = new PartBuilder();
    const face = dome(1.02, 0.26);
    sh.add(face, 0x2a4a80, { pos: [-0.55, -0.7, -0.2], rot: [Math.PI / 2, 0, 0], scale: [0.95, 1, 1.15] });
    sh.torus(0.69, 0.06, 0xf0b63a, { pos: [-0.55, -0.7, 0.62], scale: [0.95, 1.14, 1] });
    sh.torus(0.27, 0.045, 0x57e8ff, { pos: [-0.55, -0.7, 0.99], glow: 2 }, 6);
    al.shoulder.add(sh.build(opts));
  }
  if (kind === 'boss') root.scale.setScalar(2.4);
  return {
    root, body,
    armR: ar.shoulder, armL: al.shoulder, legR: lr.hip, legL: ll.hip,
    kneeR: lr.knee, kneeL: ll.knee, elbowR: ar.elbow, elbowL: al.elbow,
    material,
  };
}
