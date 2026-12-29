// Personages: KayKit-modellen met eigen onderdelen (baard, jetpack, schild, lasers); Bolt en de drones zijn zelfgebouwd.
import * as THREE from 'three';
import { createCharacter, type Character } from '../core/characters';
import { PartBuilder, makeToonMaterial, sharedToon } from '../core/toon';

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
  /** Draaipunt op borsthoogte, voor salto en overhellen. */
  body: THREE.Group;
  hand: THREE.Group;
  nozzles: THREE.Object3D[];
  beard: THREE.Group;
  character: Character;
}

const GOLD = 0xffbe32;
const BEARD = 0xe8611c;
const RUNE = 0x3dfff0;
/** Hoogte van het draaipunt. */
export const PIVOT = 0.95;

export function buildKael(): KaelRig {
  const root = new THREE.Group();
  const body = pivot(root, 0, PIVOT, 0);
  const character = createCharacter('hero', 2.15);
  character.object.position.y = -PIVOT;
  body.add(character.object);
  const cape = character.object.getObjectByName('Barbarian_Cape');
  if (cape) cape.visible = false; // de jetpack zit daar

  const beard = pivot(character.socket('head'), 0, 0.12, 0.42);
  const b = new PartBuilder();
  b.ball(0.2, BEARD, { pos: [0, -0.06, -0.04], scale: [1.5, 0.8, 0.7] });
  b.add(horn([[0, 0, 0], [0, -0.2, 0.09], [0, -0.42, 0.04]], 0.16), BEARD, { pos: [0, -0.06, 0] });
  for (const s of [-1, 1]) {
    b.add(horn([[0, 0, 0], [s * 0.04, -0.17, 0.05], [s * 0.02, -0.34, 0.02]], 0.1), BEARD, { pos: [s * 0.17, -0.02, -0.02] });
    b.octa(0.026, RUNE, { pos: [s * 0.13, -0.13, 0.16], glow: 1.8 });
  }
  b.box(0.028, 0.11, 0.028, RUNE, { pos: [0, -0.16, 0.19], glow: 1.8 });
  b.box(0.09, 0.026, 0.028, RUNE, { pos: [0, -0.14, 0.195], glow: 1.8 });
  beard.add(b.build({ material: sharedToon }));

  const back = pivot(character.socket('chest'), 0, 0.05, -0.4);
  const j = new PartBuilder();
  j.add(new THREE.CapsuleGeometry(0.17, 0.2, 6, 16), 0x2557c7, { scale: [1.35, 1, 0.8] });
  j.torus(0.19, 0.035, GOLD, { pos: [0, 0.1, 0], rot: [Math.PI / 2, 0, 0], scale: [1.25, 0.82, 1] });
  j.ball(0.07, RUNE, { pos: [0, -0.02, -0.14], glow: 1.8 });
  const nozzles: THREE.Object3D[] = [];
  for (const s of [-1, 1]) {
    j.add(lathe([[0.05, 0.16], [0.11, 0.1], [0.085, -0.12], [0.12, -0.2]]), 0x8b92ad, { pos: [s * 0.24, -0.06, -0.02] });
    j.ball(0.055, RUNE, { pos: [s * 0.24, -0.25, -0.02], glow: 2.2 });
    nozzles.push(pivot(back, s * 0.24, -0.3, -0.02));
  }
  back.add(j.build({ material: sharedToon }));

  // Wapens zijn langs +z gemodelleerd; WeaponSystem draait de houder per soort wapen.
  const hand = new THREE.Group();
  character.socket('handslot.r', false).add(hand);
  return { root, body, hand, nozzles, beard, character };
}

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
  /** Alleen de drone heeft losse vleugels. */
  armR: THREE.Group;
  armL: THREE.Group;
  material: THREE.MeshStandardMaterial;
  character?: Character;
}

export function buildEnemy(kind: EnemyKind): EnemyModel {
  const root = new THREE.Group();
  const body = pivot(root, 0, 0, 0);
  if (kind === 'drone') {
    const material = makeToonMaterial(0xffffff, true, 'metal');
    const opts = { material };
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
    return { root, body, armR, armL, material };
  }

  const spec = {
    berserker: { model: 'minion', height: 2.15, tint: 0xff8c9c, eyes: 0xffd21a },
    shield: { model: 'warrior', height: 2.85, tint: 0x8ff0cc, eyes: 0x57ffd0 },
    boss: { model: 'mage', height: 6.4, tint: 0xb98cff, eyes: 0xff3030 },
  } as const;
  const { model, height, tint, eyes } = spec[kind];
  const character = createCharacter(model, height, tint);
  body.add(character.object);
  const glow = new THREE.MeshBasicMaterial({ color: new THREE.Color(eyes).multiplyScalar(2) });
  character.object.traverse((o) => {
    if (o instanceof THREE.Mesh && o.name.endsWith('_Eyes')) o.material = glow;
  });

  if (kind === 'berserker') {
    for (const side of ['r', 'l']) {
      const blade = new PartBuilder();
      blade.cyl(0.05, 0.06, 0.2, 0x3a2a66);
      blade.add(new THREE.CapsuleGeometry(0.04, 0.8, 4, 10), 0xff2d6f, { pos: [0, 0.55, 0], glow: 2.6 });
      character.socket(`handslot.${side}`, false).add(blade.build({ material: sharedToon }));
    }
  }
  if (kind === 'shield') {
    const sh = new PartBuilder();
    sh.add(dome(0.85, 0.26), 0x2a4a80, { pos: [0, 0, -0.55], rot: [Math.PI / 2, 0, 0], scale: [0.95, 1, 1.15] });
    sh.torus(0.62, 0.055, 0xf0b63a, { pos: [0, 0, 0.09], scale: [0.95, 1.14, 1] });
    sh.torus(0.24, 0.045, 0x57e8ff, { pos: [0, 0, 0.42], glow: 2 }, 6);
    const held = character.socket('handslot.l');
    held.add(sh.build({ material: sharedToon }));
    held.position.z = 0.15 / character.scale;
    const core = new PartBuilder().ball(0.17, 0x57ffd0, { glow: 1.8 }).build(); // zwakke plek achterop
    const spot = character.socket('chest');
    spot.add(core);
    core.position.set(0, 0.05, -0.42);
  }
  return { root, body, armR: new THREE.Group(), armL: new THREE.Group(), material: character.material, character };
}
