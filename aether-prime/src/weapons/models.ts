// 3D-modellen per wapen en level; hogere levels zijn groter en krijgen extra onderdelen.
import * as THREE from 'three';
import { PartBuilder } from '../core/toon';
import type { WeaponId } from './defs';

const GOLD = 0xf0b63a;
const STEEL = 0xb9c6e6;
const DARK = 0x2c2a45;

// Alle modellen: greep in de oorsprong. Melee-kop wijst naar +z, vuurwapenloop naar -y (verlengde van de arm).
export function buildWeaponModel(id: WeaponId, level: number): THREE.Group {
  const b = new PartBuilder();
  const L = level;

  if (id === 'axe') {
    const glow = L >= 3 ? 0x9fd8ff : 0x3dfff0;
    b.cyl(0.05, 0.06, 1.05, 0x6b4426, { pos: [0, 0, 0.3], rot: [Math.PI / 2, 0, 0] });
    b.torus(0.07, 0.025, GOLD, { pos: [0, 0, -0.18] });
    b.box(0.14, 0.2, 0.24, DARK, { pos: [0, 0, 0.78] });
    const blade = (dir: number, size: number) => {
      b.add(new THREE.CylinderGeometry(0.34 * size, 0.34 * size, 0.07, 14, 1, false, 0, Math.PI), STEEL, {
        pos: [0, dir * 0.12, 0.78], rot: [0, 0, Math.PI / 2], scale: [dir, 1, 1],
      });
      b.torus(0.33 * size, 0.022, glow, { pos: [0, dir * 0.12, 0.78], rot: [0, Math.PI / 2, 0], scale: [1, 1, 1], glow: 2 }, 24);
    };
    blade(1, 1 + L * 0.08);
    if (L >= 3) blade(-1, 0.8 + L * 0.07);
    else b.cone(0.09, 0.26, STEEL, { pos: [0, -0.22, 0.78], rot: [Math.PI, 0, 0] });
    b.octa(0.09, glow, { pos: [0.08, 0, 0.78], glow: 2.6 });
    b.octa(0.09, glow, { pos: [-0.08, 0, 0.78], glow: 2.6 });
    if (L >= 2) b.cone(0.07, 0.3, glow, { pos: [0, 0, 1.03], rot: [Math.PI / 2, 0, 0], glow: 2 });
    if (L >= 4) for (const s of [-1, 1]) b.octa(0.08, 0xff4fd8, { pos: [0, s * 0.42, 0.55], scale: [1, 1.8, 1], glow: 2.2 });
    if (L >= 5) b.torus(0.56, 0.025, GOLD, { pos: [0, 0, 0.78], rot: [0, Math.PI / 2, 0], glow: 1.8 }, 40);
  } else if (id === 'blaster') {
    const nova = L >= 4;
    const body = nova ? 0x4a2a7a : 0xd94a2a;
    const glow = nova ? 0xc46bff : 0xffa02a;
    const s = 1 + (L - 1) * 0.11;
    b.box(0.22 * s, 0.5 * s, 0.26 * s, body, { pos: [0, -0.18, 0.04] });
    b.box(0.12, 0.14, 0.26, DARK, { pos: [0, 0, 0] });
    b.cyl(0.09 * s, 0.11 * s, 0.34 * s, STEEL, { pos: [0, -0.55 * s, 0.06] });
    b.torus(0.12 * s, 0.03, GOLD, { pos: [0, -0.7 * s, 0.06], rot: [Math.PI / 2, 0, 0] });
    b.ball(0.07 * s, glow, { pos: [0, -0.74 * s, 0.06], glow: 2.6 });
    b.ball(0.11 * s, glow, { pos: [0, -0.16, 0.2 * s], glow: 2 });
    if (L >= 2) for (const x of [-1, 1]) b.cyl(0.05, 0.05, 0.36, GOLD, { pos: [x * 0.16 * s, -0.26, 0.02] });
    if (L >= 3) for (const x of [-1, 1]) {
      b.box(0.14, 0.3, 0.16, DARK, { pos: [x * 0.2 * s, -0.36, 0.18] });
      b.cone(0.055, 0.14, 0xff3a3a, { pos: [x * 0.2 * s, -0.58, 0.18], rot: [Math.PI, 0, 0], glow: 1.6 });
    }
    if (nova) {
      b.torus(0.24 * s, 0.028, glow, { pos: [0, -0.6 * s, 0.06], rot: [Math.PI / 2, 0, 0], glow: 2.4 });
      b.torus(0.19 * s, 0.022, 0x57e8ff, { pos: [0, -0.84 * s, 0.06], rot: [Math.PI / 2, 0, 0], glow: 2.4 });
    }
    if (L >= 5) for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      b.cone(0.05, 0.34, GOLD, { pos: [Math.cos(a) * 0.2, -0.82 * s, 0.06 + Math.sin(a) * 0.2], rot: [Math.PI, 0, 0] });
    }
  } else if (id === 'shotgun') {
    const s = 1 + (L - 1) * 0.1;
    b.box(0.26 * s, 0.34, 0.24, 0x3c3a8a, { pos: [0, -0.1, 0.04] });
    b.box(0.13, 0.24, 0.3, 0x6b4426, { pos: [0, 0.08, -0.06], rot: [0.4, 0, 0] });
    const barrels = L >= 4 ? [-0.14, 0, 0.14] : [-0.08, 0.08];
    for (const x of barrels) {
      b.cyl(0.075 * s, 0.085 * s, 0.6 * s, STEEL, { pos: [x * s, -0.52, 0.06] });
      b.cyl(0.05 * s, 0.05 * s, 0.05, 0xb46bff, { pos: [x * s, -0.52 - 0.31 * s, 0.06], glow: 2.6 });
    }
    b.box(0.34 * s, 0.14, 0.2, GOLD, { pos: [0, -0.46, 0.04] });
    if (L >= 2) b.torus(0.2 * s, 0.03, 0xb46bff, { pos: [0, -0.66, 0.06], rot: [Math.PI / 2, 0, 0], glow: 2 });
    if (L >= 3) for (const x of [-1, 1]) b.octa(0.09, 0x57e8ff, { pos: [x * 0.22 * s, -0.16, 0.06], scale: [1, 1.8, 1], glow: 2.2 });
    if (L >= 5) b.torus(0.28, 0.025, GOLD, { pos: [0, -0.82, 0.06], rot: [Math.PI / 2, 0, 0], glow: 1.8 });
  } else {
    const s = 1 + (L - 1) * 0.13;
    b.cyl(0.055, 0.065, 1.15, 0x4a2f2a, { pos: [0, 0, 0.34], rot: [Math.PI / 2, 0, 0] });
    b.torus(0.08, 0.028, GOLD, { pos: [0, 0, -0.2] });
    b.box(0.36 * s, 0.66 * s, 0.4 * s, 0x5a607a, { pos: [0, 0, 0.95] });
    for (const y of [-1, 1]) {
      b.box(0.42 * s, 0.14, 0.46 * s, GOLD, { pos: [0, y * 0.3 * s, 0.95] });
      b.box(0.22 * s, 0.04, 0.24 * s, 0x8dff5a, { pos: [0, y * 0.385 * s, 0.95], glow: 2.2 });
    }
    b.octa(0.12 * s, 0x8dff5a, { pos: [0.2 * s, 0, 0.95], glow: 2.4 });
    b.octa(0.12 * s, 0x8dff5a, { pos: [-0.2 * s, 0, 0.95], glow: 2.4 });
    if (L >= 2) b.torus(0.3 * s, 0.03, 0x8dff5a, { pos: [0, 0, 0.66], glow: 2 });
    if (L >= 3) for (const x of [-1, 1]) b.cone(0.1, 0.3, STEEL, { pos: [x * 0.3 * s, 0, 0.95], rot: [0, 0, -x * Math.PI / 2] });
    if (L >= 4) b.cone(0.12, 0.36, 0x8dff5a, { pos: [0, 0, 0.95 + 0.34 * s], rot: [Math.PI / 2, 0, 0], glow: 2 });
    if (L >= 5) b.torus(0.6, 0.03, GOLD, { pos: [0, 0, 0.95], rot: [Math.PI / 2, 0, 0], glow: 2 }, 40);
  }
  return b.build({ thickness: 0.02 });
}
