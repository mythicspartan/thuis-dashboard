// Doorlopende, meebuigende lichamen: vormen worden vloeiend samengesmolten (afstandsveld),
// omgezet in een mesh ("surface nets") en aan de scharnierpunten gewogen.
import * as THREE from 'three';

export interface Flesh {
  bone: THREE.Object3D;
  /** Uiteinden van een taps toelopende capsule, in de ruimte van het bot. */
  a: [number, number, number];
  b?: [number, number, number];
  r: number;
  r2?: number;
  /** Platdrukken per as (breedte, hoogte, diepte). */
  s?: [number, number, number];
  color: number;
}

const BLEND = 0.055;
const cache = new Map<string, THREE.BufferGeometry>();

function build(root: THREE.Object3D, parts: Flesh[], cell: number, bones: THREE.Object3D[]): THREE.BufferGeometry {
  root.updateMatrixWorld(true);
  const prims = parts.map((p) => {
    const offset = new THREE.Vector3().setFromMatrixPosition(p.bone.matrixWorld);
    const a = new THREE.Vector3(...p.a).add(offset);
    const b = new THREE.Vector3(...(p.b ?? p.a)).add(offset);
    const s = new THREE.Vector3(...(p.s ?? [1, 1, 1]));
    return { a, b, s, r: p.r, r2: p.r2 ?? p.r, color: new THREE.Color(p.color), bone: bones.indexOf(p.bone), min: Math.min(s.x, s.y, s.z) };
  });
  type Prim = (typeof prims)[number];
  const dist = (p: Prim, x: number, y: number, z: number): number => {
    // In de platgedrukte ruimte rekenen.
    const px = (x - p.a.x) / p.s.x, py = (y - p.a.y) / p.s.y, pz = (z - p.a.z) / p.s.z;
    const bx = (p.b.x - p.a.x) / p.s.x, by = (p.b.y - p.a.y) / p.s.y, bz = (p.b.z - p.a.z) / p.s.z;
    const len = bx * bx + by * by + bz * bz;
    const t = len > 0 ? Math.max(0, Math.min(1, (px * bx + py * by + pz * bz) / len)) : 0;
    return (Math.hypot(px - bx * t, py - by * t, pz - bz * t) - (p.r + (p.r2 - p.r) * t)) * p.min;
  };
  const field = (x: number, y: number, z: number): number => {
    let d = 1e3;
    for (const p of prims) {
      const e = dist(p, x, y, z);
      const h = Math.max(0, BLEND - Math.abs(d - e)) / BLEND;
      d = Math.min(d, e) - h * h * BLEND * 0.25;
    }
    return d;
  };

  const box = new THREE.Box3();
  for (const p of prims) {
    const reach = Math.max(p.r, p.r2) * Math.max(p.s.x, p.s.y, p.s.z) + cell * 3;
    for (const v of [p.a, p.b]) {
      box.expandByPoint(v.clone().addScalar(reach));
      box.expandByPoint(v.clone().addScalar(-reach));
    }
  }
  const size = box.getSize(new THREE.Vector3());
  const nx = Math.ceil(size.x / cell) + 1, ny = Math.ceil(size.y / cell) + 1, nz = Math.ceil(size.z / cell) + 1;
  const values = new Float32Array(nx * ny * nz);
  const id = (i: number, j: number, k: number) => i + nx * (j + ny * k);
  for (let k = 0; k < nz; k++)
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) values[id(i, j, k)] = field(box.min.x + i * cell, box.min.y + j * cell, box.min.z + k * cell);

  // Per cel met een tekenwisseling één punt.
  const vertex = new Int32Array(nx * ny * nz).fill(-1);
  const points: number[] = [];
  for (let k = 0; k < nz - 1; k++) {
    for (let j = 0; j < ny - 1; j++) {
      for (let i = 0; i < nx - 1; i++) {
        let x = 0, y = 0, z = 0, n = 0;
        for (let axis = 0; axis < 3; axis++) {
          for (let u = 0; u < 2; u++) {
            for (let v = 0; v < 2; v++) {
              const c = [i, j, k];
              c[(axis + 1) % 3] += u;
              c[(axis + 2) % 3] += v;
              const d0 = values[id(c[0], c[1], c[2])];
              const e = [...c];
              e[axis] += 1;
              const d1 = values[id(e[0], e[1], e[2])];
              if (d0 < 0 === d1 < 0) continue;
              const t = d0 / (d0 - d1);
              x += c[0] + (axis === 0 ? t : 0);
              y += c[1] + (axis === 1 ? t : 0);
              z += c[2] + (axis === 2 ? t : 0);
              n++;
            }
          }
        }
        if (!n) continue;
        vertex[id(i, j, k)] = points.length / 3;
        points.push(box.min.x + (x / n) * cell, box.min.y + (y / n) * cell, box.min.z + (z / n) * cell);
      }
    }
  }
  const index: number[] = [];
  const step = [1, nx, nx * ny];
  for (let k = 1; k < nz - 1; k++) {
    for (let j = 1; j < ny - 1; j++) {
      for (let i = 1; i < nx - 1; i++) {
        const o = id(i, j, k);
        for (let axis = 0; axis < 3; axis++) {
          const inside = values[o] < 0;
          if (inside === values[o + step[axis]] < 0) continue;
          const u = step[(axis + 1) % 3], v = step[(axis + 2) % 3];
          const q = [vertex[o - u - v], vertex[o - v], vertex[o], vertex[o - u]];
          if (!inside) q.reverse();
          index.push(q[0], q[1], q[2], q[0], q[2], q[3]);
        }
      }
    }
  }

  const count = points.length / 3;
  const normal = new Float32Array(count * 3);
  const color = new Float32Array(count * 3);
  const skinIndex = new Uint16Array(count * 4);
  const skinWeight = new Float32Array(count * 4);
  const g = new THREE.Vector3();
  const weights = new Float32Array(bones.length);
  for (let n = 0; n < count; n++) {
    const x = points[n * 3], y = points[n * 3 + 1], z = points[n * 3 + 2];
    const h = cell * 0.5;
    g.set(field(x + h, y, z) - field(x - h, y, z), field(x, y + h, z) - field(x, y - h, z), field(x, y, z + h) - field(x, y, z - h)).normalize();
    normal.set([g.x, g.y, g.z], n * 3);
    let r = 0, gr = 0, b = 0, total = 0;
    weights.fill(0);
    for (const p of prims) {
      const d = Math.max(0, dist(p, x, y, z));
      const w = Math.exp(-d / 0.008);
      r += p.color.r * w;
      gr += p.color.g * w;
      b += p.color.b * w;
      total += w;
      weights[p.bone] = Math.max(weights[p.bone], Math.exp(-d / 0.035));
    }
    // Lichte verticale schaduw, zodat de onderkant niet vlak oogt.
    const ao = 0.82 + 0.18 * Math.max(0, Math.min(1, g.y * 0.5 + 0.5));
    total = total || 1;
    color.set([(r / total) * ao, (gr / total) * ao, (b / total) * ao], n * 3);
    const best = [...weights.keys()].sort((a, c) => weights[c] - weights[a]).slice(0, 4);
    const sum = best.reduce((s, i) => s + weights[i], 0) || 1;
    best.forEach((bone, i) => {
      skinIndex[n * 4 + i] = bone;
      skinWeight[n * 4 + i] = weights[bone] / sum;
    });
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(color, 3));
  geo.setAttribute('skinIndex', new THREE.BufferAttribute(skinIndex, 4));
  geo.setAttribute('skinWeight', new THREE.BufferAttribute(skinWeight, 4));
  geo.setIndex(index);
  return geo;
}

/** Voegt een meebuigend lichaam toe aan root (dat in rusthouding op de oorsprong staat). */
export function addSkin(key: string, root: THREE.Object3D, parts: Flesh[], material: THREE.Material, cell = 0.035): void {
  const bones = [...new Set(parts.map((p) => p.bone))];
  let geo = cache.get(key);
  if (!geo) cache.set(key, (geo = build(root, parts, cell, bones)));
  const mesh = new THREE.SkinnedMesh(geo.clone(), material);
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  root.add(mesh);
  root.updateMatrixWorld(true);
  mesh.bind(new THREE.Skeleton(bones as THREE.Bone[]));
}
