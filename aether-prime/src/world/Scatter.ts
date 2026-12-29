// Procedurele instancing: een paar basisvormen, duizenden kopieën.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { makeToonMaterial } from '../core/toon';
import { rand } from '../core/math';
import { ARENA_RADIUS, type World } from './World';

function colored(geo: THREE.BufferGeometry, color: number, matrix: THREE.Matrix4): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo;
  g.deleteAttribute('uv');
  g.applyMatrix4(matrix);
  const c = new THREE.Color(color);
  const n = g.getAttribute('position').count;
  const data = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) data.set([c.r, c.g, c.b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(data, 3));
  return g;
}

const at = (x: number, y: number, z: number, rx = 0, rz = 0) =>
  new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, 0, rz)).setPosition(x, y, z);

function tree(): THREE.BufferGeometry {
  const stem = new THREE.CatmullRomCurve3([[0, 0, 0], [0.25, 1.4, 0], [0.05, 2.8, 0.15], [0.45, 4.1, 0.1]].map((p) => new THREE.Vector3(...p)));
  const cap = (r: number) => new THREE.SphereGeometry(r, 12, 6, 0, Math.PI * 2, 0, Math.PI * 0.55).scale(1, 0.62, 1);
  return mergeGeometries([
    colored(new THREE.TubeGeometry(stem, 10, 0.24, 7), 0x7a4a78, at(0, 0, 0)),
    colored(cap(1.7), 0x17a3a0, at(0.45, 4.0, 0.1, 0.1, -0.12)),
    colored(new THREE.CircleGeometry(1.65, 12).rotateX(Math.PI / 2), 0xffb0d8, at(0.45, 3.82, 0.1, 0.1, -0.12)),
    colored(cap(0.85), 0x2fc4a8, at(-0.65, 2.5, 0.2, 0, 0.35)),
    colored(cap(0.6), 0xe0569c, at(0.95, 1.7, -0.2, -0.2, -0.4)),
    colored(new THREE.SphereGeometry(0.2, 8, 6), 0xffe27a, at(0.45, 5.05, 0.1)),
  ]);
}

function tuft(): THREE.BufferGeometry {
  const blade = (x: number, z: number, h: number, rz: number, color: number) =>
    colored(new THREE.ConeGeometry(0.05, h, 3), color, at(x, h / 2, z, rand(-0.25, 0.25), rz));
  return mergeGeometries([
    blade(0, 0, 0.5, 0, 0x3aa595),
    blade(0.11, 0.05, 0.34, -0.45, 0x256f7c),
    blade(-0.1, 0.03, 0.38, 0.4, 0x256f7c),
    blade(0.02, -0.11, 0.3, 0.15, 0x67549f),
  ]);
}

export class Scatter {
  private time = { value: 0 };

  constructor(scene: THREE.Scene, world: World, dense: boolean) {
    // Buitengrond waarop het woud staat.
    const ground = new THREE.Mesh(new THREE.RingGeometry(ARENA_RADIUS + 0.5, 92, 96).rotateX(-Math.PI / 2), makeToonMaterial(0x2b2350, false, 'stone'));
    ground.position.y = -0.6;
    scene.add(ground);

    this.place(scene, tree(), dense ? 1400 : 500, false, () => {
      const a = rand(0, Math.PI * 2);
      const r = Math.sqrt(rand(52 ** 2, 90 ** 2));
      const s = rand(0.6, 1.5);
      return { x: Math.cos(a) * r, y: -0.6, z: Math.sin(a) * r, sx: s, sy: s * rand(0.8, 1.35) };
    });

    // Begroeiing: alleen op vrije vloer, in plukjes.
    let patchX = 0;
    let patchZ = 0;
    let left = 0;
    const free = () => {
      for (let tries = 0; tries < 30; tries++) {
        if (left <= 0) {
          const a = rand(0, Math.PI * 2);
          const r = Math.sqrt(rand(10 ** 2, 46 ** 2));
          patchX = Math.cos(a) * r;
          patchZ = Math.sin(a) * r;
          left = 14;
        }
        left--;
        const x = patchX + rand(-1.6, 1.6);
        const z = patchZ + rand(-1.6, 1.6);
        if (Math.hypot(x, z) < 47 && world.groundHeight(x, z, 0.5, 20) === 0) return { x, z };
        left = 0;
      }
      return { x: 0, z: 46 };
    };
    const small = () => {
      const s = rand(0.45, 0.85);
      return { ...free(), y: 0, sx: s, sy: s * rand(0.6, 1) };
    };
    this.place(scene, tuft(), dense ? 1500 : 500, true, small);
    this.place(scene, colored(new THREE.DodecahedronGeometry(0.13), 0x6d639c, at(0, 0.05, 0)), dense ? 900 : 300, false, () => {
      const s = rand(0.4, 1.4);
      return { ...free(), y: 0, sx: s, sy: s * 0.6 };
    });
  }

  private place(
    scene: THREE.Scene,
    geo: THREE.BufferGeometry,
    count: number,
    sway: boolean,
    spot: () => { x: number; y: number; z: number; sx: number; sy: number },
  ): void {
    const material = makeToonMaterial();
    if (sway) {
      const rim = material.onBeforeCompile.bind(material);
      material.onBeforeCompile = (shader, renderer) => {
        rim(shader, renderer);
        shader.uniforms.swayTime = this.time;
        shader.vertexShader = 'uniform float swayTime;\n' + shader.vertexShader.replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          transformed.x += sin(swayTime * 2.0 + instanceMatrix[3].x * 0.7 + instanceMatrix[3].z * 0.5) * position.y * position.y * 0.35;`,
        );
      };
      material.customProgramCacheKey = () => 'sway';
    }
    const mesh = new THREE.InstancedMesh(geo, material, count);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const tint = new THREE.Color();
    for (let i = 0; i < count; i++) {
      const p = spot();
      q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, rand(0, Math.PI * 2));
      m.compose(new THREE.Vector3(p.x, p.y, p.z), q, new THREE.Vector3(p.sx, p.sy, p.sx));
      mesh.setMatrixAt(i, m);
      mesh.setColorAt(i, tint.setScalar(rand(0.75, 1.15)));
    }
    mesh.receiveShadow = true;
    scene.add(mesh);
  }

  update(time: number): void {
    this.time.value = time;
  }
}
