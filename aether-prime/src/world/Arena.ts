// De visuele en fysieke opbouw van de tempel-arena Aether-Prime.
import * as THREE from 'three';
import { PartBuilder, disposeModel, makeToonMaterial, stoneToon } from '../core/toon';
import { floorTexture, tileTexture } from './textures';
import { rand } from '../core/math';
import { ARENA_RADIUS, World, type Box, type Cyl } from './World';

export interface Breakable {
  center: THREE.Vector3;
  /** Halve afmetingen voor trefferdetectie. */
  half: THREE.Vector3;
  collider: Box | Cyl;
  mesh: THREE.Group;
  stump: THREE.Group;
  maxHp: number;
  hp: number;
  cooldown: number;
  shake: number;
  alive: boolean;
}

export interface JumpPad {
  pos: THREE.Vector3;
  velocity: THREE.Vector3;
  mesh: THREE.Group;
  squash: number;
}
export interface Crate {
  pos: THREE.Vector3;
  box: Box;
  mesh: THREE.Group;
  alive: boolean;
}

export const GRAVITY = 28;
export const VENDOR_POS = new THREE.Vector3(19, 0, -27);

const STONE = 0x8d86b8;
const STONE_DARK = 0x57507f;
const TRIM = 0xe8b84a;
const CYAN = 0x3df0ff;
const MAGENTA = 0xff4fd8;

export class Arena {
  private tiles = makeToonMaterial(0xffffff, false, 'stone');
  private skyTime = { value: 0 };
  jumpPads: JumpPad[] = [];
  crates: Crate[] = [];
  breakables: Breakable[] = [];
  private crystals: { mesh: THREE.Group; baseY: number; phase: number }[] = [];
  private smithArm!: THREE.Group;
  private smithHead!: THREE.Group;
  private vendorMarker!: THREE.Group;
  private skyStuff = new THREE.Group();
  /** Alles wat achter de zon hoort en dus geen stralen blokkeert. */
  sky: THREE.Object3D[] = [];

  constructor(private scene: THREE.Scene, private world: World) {
    this.tiles.map = this.tiles.bumpMap = tileTexture();
    this.tiles.bumpScale = 2;
    this.buildSky();
    this.buildStatic();
    this.buildBreakables();
    this.buildPads();
    this.buildCrystals();
    this.buildVendor();
    this.buildCrates();
  }

  private buildSky(): void {
    const sky = new THREE.Mesh(
      new THREE.SphereGeometry(320, 32, 20),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        uniforms: { time: this.skyTime },
        vertexShader: 'varying vec3 v; void main(){ v = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
        fragmentShader: `uniform float time; varying vec3 v;
          float hash(vec3 p){ return fract(sin(dot(p, vec3(17.1, 113.5, 61.7))) * 43758.5453); }
          float noise(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
            return mix(mix(mix(hash(i), hash(i+vec3(1,0,0)), f.x), mix(hash(i+vec3(0,1,0)), hash(i+vec3(1,1,0)), f.x), f.y),
                       mix(mix(hash(i+vec3(0,0,1)), hash(i+vec3(1,0,1)), f.x), mix(hash(i+vec3(0,1,1)), hash(i+vec3(1,1,1)), f.x), f.y), f.z); }
          float fbm(vec3 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { s += a * noise(p); p *= 2.1; a *= 0.5; } return s; }
          void main(){
            float h = normalize(v).y;
            vec3 horizon = vec3(0.42,0.12,0.45), mid = vec3(0.09,0.06,0.25), top = vec3(0.01,0.01,0.06);
            vec3 c = h < 0.25 ? mix(horizon, mid, clamp(h/0.25,0.0,1.0)) : mix(mid, top, clamp((h-0.25)/0.6,0.0,1.0));
            if (h < 0.0) c = mix(horizon, vec3(0.03,0.02,0.09), clamp(-h*4.0,0.0,1.0));
            vec3 d = normalize(v);
            float neb = fbm(d * 3.0 + vec3(time * 0.008));
            c += vec3(0.55, 0.16, 0.6) * smoothstep(0.48, 0.85, neb) * smoothstep(0.0, 0.2, h) * 0.55;
            c += vec3(0.08, 0.45, 0.6) * smoothstep(0.52, 0.85, fbm(d * 4.5 + 11.0)) * smoothstep(0.02, 0.3, h) * 0.5;
            float band = exp(-pow((h - 0.3 - sin(d.x * 3.0 + time * 0.12) * 0.07 - sin(d.z * 5.0) * 0.04) * 13.0, 2.0));
            c += vec3(0.1, 0.8, 0.65) * band * fbm(vec3(d.x * 14.0, d.z * 14.0, time * 0.15)) * 0.4;
            gl_FragColor = vec4(c,1.0);
          }`,
      }),
    );
    this.scene.add(sky);
    this.sky.push(sky, this.skyStuff);

    const stars = new Float32Array(900 * 3);
    for (let i = 0; i < 900; i++) {
      const v = new THREE.Vector3().randomDirection().multiplyScalar(300);
      stars.set([v.x, Math.abs(v.y) + 8, v.z], i * 3);
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(stars, 3));
    this.scene.add(new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 1.6, sizeAttenuation: false, fog: false })));

    const planet = (r: number, color: number, ring: number, x: number, y: number, z: number) => {
      const g = new THREE.Group();
      g.add(new THREE.Mesh(new THREE.SphereGeometry(r, 32, 20), new THREE.MeshBasicMaterial({ color, fog: false })));
      const band = new THREE.Mesh(
        new THREE.TorusGeometry(r * 1.6, r * 0.07, 6, 64),
        new THREE.MeshBasicMaterial({ color: ring, fog: false }),
      );
      band.rotation.x = 1.25;
      band.rotation.y = 0.35;
      g.add(band);
      g.position.set(x, y, z);
      this.skyStuff.add(g);
    };
    planet(22, 0xc4567e, 0xffc07a, -130, 80, 220);
    planet(9, 0x55c8d8, 0x9ae8ff, 200, 120, -90);
    this.scene.add(this.skyStuff);

    // Zwevende rotsen rondom de arena.
    const rocks = new PartBuilder();
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2 + rand(-0.1, 0.1);
      const r = rand(70, 110);
      const s = rand(2, 7);
      const y = rand(-18, 14);
      rocks.add(new THREE.DodecahedronGeometry(s), 0x4a3d74, { pos: [Math.cos(a) * r, y, Math.sin(a) * r], rot: [rand(0, 3), rand(0, 3), 0], outline: false });
      rocks.octa(s * 0.35, CYAN, { pos: [Math.cos(a) * r, y + s, Math.sin(a) * r], scale: [1, 2.2, 1], glow: 1.4 });
    }
    this.scene.add(rocks.build({ castShadow: false, receiveShadow: false }));
  }

  private block(b: PartBuilder, x: number, y: number, z: number, w: number, h: number, d: number, color: number, trim = true): void {
    this.world.addBox(x, y, z, w, h, d);
    b.box(w, h, d, color, { pos: [x, y + h / 2, z] });
    if (trim) {
      b.box(w + 0.16, 0.18, d + 0.16, TRIM, { pos: [x, y + h - 0.12, z] });
      // Iets verlaagd deksel zodat de gouden rand zichtbaar blijft.
      const top = new THREE.PlaneGeometry(w - 0.5, d - 0.5).rotateX(-Math.PI / 2);
      const uv = top.getAttribute('uv');
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (w / 4), uv.getY(i) * (d / 4));
      const mesh = new THREE.Mesh(top, this.tiles);
      mesh.position.set(x, y + h + 0.012, z);
      mesh.receiveShadow = true;
      this.scene.add(mesh);
    }
  }

  /** Trap die in richting (dx,dz) omhoog loopt en eindigt bij (x,z) op hoogte h. */
  private stairs(b: PartBuilder, x: number, z: number, dx: number, dz: number, h: number, width: number): void {
    const count = Math.round(h / 0.4) - 1;
    const depth = 0.8;
    for (let i = 0; i < count; i++) {
      const top = ((i + 1) * h) / (count + 1);
      const back = (count - i - 0.5) * depth;
      const w = dx !== 0 ? depth : width;
      const d = dz !== 0 ? depth : width;
      this.block(b, x - dx * back, 0, z - dz * back, w, top, d, i % 2 ? STONE : 0x9a93c6, false);
    }
  }

  private pillar(b: PartBuilder, x: number, z: number, r: number, h: number, base = 0): void {
    this.world.addCyl(x, z, r, base, base + h);
    // Buikig geprofileerde zuil met voet en kapiteel.
    const turn = (profile: [number, number][], color: number) =>
      b.add(new THREE.LatheGeometry(profile.map(([k, y]) => new THREE.Vector2(k * r, y)), 20), color, { pos: [x, base, z] });
    turn([[0.01, 0], [1.2, 0], [1.22, 0.22], [1.0, 0.36], [1.08, 0.52], [0.86, 0.66]], STONE_DARK);
    turn([[0.86, 0.66], [0.94, h * 0.3], [0.92, h * 0.5], [0.76, h - 0.75]], STONE);
    turn([[0.76, h - 0.75], [0.9, h - 0.6], [0.8, h - 0.5], [1.2, h - 0.2], [1.2, h], [0.01, h]], TRIM);
    b.torus(r * 0.9, 0.07, CYAN, { pos: [x, base + h * 0.62, z], rot: [Math.PI / 2, 0, 0], glow: 2 });
  }

  private buildStatic(): void {
    const b = new PartBuilder();

    // Vloer: concentrische ringen met gloeiende runen.
    const floor = new PartBuilder();
    floor.cyl(ARENA_RADIUS + 1, ARENA_RADIUS - 3, 3, 0x3b3563, { pos: [0, -1.52, 0] }, 64);
    floor.cyl(36, 36, 0.02, 0x4a4378, { pos: [0, -0.012, 0], outline: false }, 64);
    floor.cyl(24, 24, 0.02, 0x575090, { pos: [0, -0.006, 0], outline: false }, 64);
    for (const [r, c] of [[11, MAGENTA], [24, CYAN], [36, MAGENTA]] as [number, number][]) {
      floor.torus(r, 0.07, c, { pos: [0, 0.02, 0], rot: [Math.PI / 2, 0, 0], glow: 1.5 }, 96);
    }
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      floor.box(0.25, 0.04, 2.6, CYAN, { pos: [Math.cos(a) * 30, 0.01, Math.sin(a) * 30], rot: [0, -a + Math.PI / 2, 0], glow: 1.2 });
    }
    this.scene.add(floor.build({ castShadow: false, thickness: 0.06 }));
    const stoneFloor = makeToonMaterial(0xffffff, false, 'stone');
    stoneFloor.map = stoneFloor.bumpMap = floorTexture();
    stoneFloor.bumpScale = 2.5;
    const disc = new THREE.Mesh(new THREE.CircleGeometry(ARENA_RADIUS + 0.2, 96).rotateX(-Math.PI / 2), stoneFloor);
    disc.position.y = 0.006;
    disc.receiveShadow = true;
    this.scene.add(disc);

    // Ringmuur met zuilen en banieren.
    for (let i = 0; i < 48; i++) {
      const a = (i / 48) * Math.PI * 2;
      const r = ARENA_RADIUS + 0.8;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      const rot: [number, number, number] = [0, -a + Math.PI / 2, 0];
      b.box(6.4, 2.6, 1.4, STONE_DARK, { pos: [x, 1.3, z], rot });
      b.box(6.5, 0.3, 1.6, TRIM, { pos: [x, 2.7, z], rot });
      if (i % 4 === 0) {
        b.box(1.6, 9, 1.6, STONE, { pos: [x * 1.02, 4.5, z * 1.02], rot });
        b.octa(0.8, i % 8 ? CYAN : MAGENTA, { pos: [x * 1.02, 10.2, z * 1.02], scale: [1, 1.7, 1], glow: 2 });
        b.box(1.2, 3.4, 0.12, i % 8 ? 0x2a6fd6 : 0xb0306e, { pos: [x * 0.998, 5.8, z * 0.998], rot });
      }
    }

    // Centraal altaar.
    this.block(b, 0, 0, 0, 14, 1.2, 14, STONE_DARK);
    this.stairs(b, 0, -7, 0, 1, 1.2, 6);
    this.stairs(b, 0, 7, 0, -1, 1.2, 6);
    this.stairs(b, -7, 0, 1, 0, 1.2, 6);
    this.stairs(b, 7, 0, -1, 0, 1.2, 6);
    b.torus(3.2, 0.1, TRIM, { pos: [0, 1.23, 0], rot: [Math.PI / 2, 0, 0] }, 6);
    b.torus(1.8, 0.08, CYAN, { pos: [0, 1.23, 0], rot: [Math.PI / 2, 0, 0], glow: 1.15 });
    for (const [x, z] of [[-5.5, -5.5], [5.5, -5.5], [-5.5, 5.5], [5.5, 5.5]]) this.pillar(b, x, z, 0.7, 3.2, 1.2);

    // West- en oostplatform met trappen richting het centrum.
    for (const s of [-1, 1]) {
      this.block(b, s * 27, 0, 0, 12, 4, 20, STONE_DARK);
      this.stairs(b, s * 21, 0, s, 0, 4, 5);
      this.block(b, s * 27, 4, -6, 4, 1.3, 1, STONE);
      this.block(b, s * 27, 4, 6, 4, 1.3, 1, STONE);
      this.pillar(b, s * 31, -8.6, 0.8, 4, 4);
      this.pillar(b, s * 31, 8.6, 0.8, 4, 4);
    }

    // Troonplatform van Malakor in het noorden.
    this.block(b, 0, 0, 31, 24, 2.4, 14, STONE_DARK);
    this.stairs(b, 0, 24, 0, 1, 2.4, 10);
    for (const x of [-10, 10]) this.pillar(b, x, 36, 1.1, 7, 2.4);
    b.box(5, 6, 1.2, STONE, { pos: [0, 5.4, 38] });
    b.torus(2.2, 0.18, MAGENTA, { pos: [0, 6.4, 37.3], glow: 2.2 });
    this.world.addBox(0, 2.4, 38, 5, 6, 1.2);

    // Zwevende platforms (alleen via jump pads of jetpack).
    const floating: [number, number][] = [[-26, 22], [26, 22], [-26, -22]];
    for (const [x, z] of floating) {
      this.block(b, x, 6.3, z, 7, 0.7, 7, STONE_DARK);
      b.cone(2.8, 3.4, 0x3b3563, { pos: [x, 4.6, z], rot: [Math.PI, 0, 0] });
      b.octa(0.55, CYAN, { pos: [x, 2.6, z], scale: [1, 1.8, 1], glow: 2 });
    }

    // Grote pilaren en lage muurtjes om achter te schuilen.
    this.scene.add(b.build({ thickness: 0.045, material: stoneToon }));
  }

  private addBreakable(center: THREE.Vector3, half: THREE.Vector3, collider: Box | Cyl, b: PartBuilder, rubble: PartBuilder, hp: number): void {
    const mesh = b.build({ thickness: 0.045, material: stoneToon });
    const stump = rubble.build({ thickness: 0.035, material: stoneToon });
    stump.visible = false;
    this.scene.add(mesh, stump);
    this.breakables.push({ center, half, collider, mesh, stump, maxHp: hp, hp, cooldown: 0, shake: 0, alive: true });
  }

  private rubble(x: number, z: number, hw: number, hd: number): PartBuilder {
    const b = new PartBuilder();
    for (let i = 0; i < 9; i++) {
      const s = rand(0.18, 0.45);
      b.add(new THREE.DodecahedronGeometry(s), i % 3 ? STONE : STONE_DARK, { pos: [x + rand(-hw, hw), s * 0.5, z + rand(-hd, hd)], rot: [rand(0, 3), rand(0, 3), 0] });
    }
    return b;
  }

  private buildBreakables(): void {
    const pillars: [number, number, number, number][] = [
      [-13, -13, 1.3, 6.5], [13, -13, 1.3, 6.5], [-13, 13, 1.3, 6.5], [13, 13, 1.3, 6.5],
      [-38, -12, 1.1, 5], [38, -12, 1.1, 5], [-38, 12, 1.1, 5], [38, 12, 1.1, 5],
    ];
    for (const [x, z, r, h] of pillars) {
      const b = new PartBuilder();
      this.pillar(b, x, z, r, h);
      this.addBreakable(new THREE.Vector3(x, h / 2, z), new THREE.Vector3(r, h / 2, r), this.world.cyls[this.world.cyls.length - 1], b, this.rubble(x, z, r, r), 7);
    }
    const walls: [number, number, number, number, number][] = [
      [0, -22, 7, 1.6, 1.2], [-15, -30, 1.2, 1.6, 6], [-13, 3, 1.2, 1.5, 4], [13, -3, 1.2, 1.5, 4], [-9, 18, 5, 1.5, 1.2], [9, 18, 5, 1.5, 1.2],
    ];
    for (const [x, z, w, h, d] of walls) {
      this.world.addBox(x, 0, z, w, h, d);
      const b = new PartBuilder();
      // Gemetseld uit losse blokken.
      const along = w > d ? w : d;
      const n = Math.round(along / 1.2);
      for (let row = 0; row < 2; row++) {
        for (let i = 0; i < n; i++) {
          const offset = -along / 2 + (i + 0.5) * (along / n);
          const size: [number, number, number] = w > d ? [along / n - 0.04, h / 2 - 0.05, d] : [w, h / 2 - 0.05, along / n - 0.04];
          b.box(size[0], size[1], size[2], (i + row) % 2 ? STONE : 0x9a93c6, { pos: [x + (w > d ? offset : 0), h / 4 + row * (h / 2), z + (w > d ? 0 : offset)] });
        }
      }
      b.box(w + 0.16, 0.18, d + 0.16, TRIM, { pos: [x, h - 0.06, z] });
      this.addBreakable(new THREE.Vector3(x, h / 2, z), new THREE.Vector3(w / 2, h / 2, d / 2), this.world.boxes[this.world.boxes.length - 1], b, this.rubble(x, z, w / 2, d / 2), 4);
    }
  }

  /** Raakt een breekbaar object; geeft true als het hierdoor instort. */
  damageBreakable(o: Breakable): boolean {
    if (!o.alive || o.cooldown > 0) return false;
    o.cooldown = 0.28;
    o.shake = 0.25;
    if (--o.hp > 0) return false;
    o.alive = o.collider.active = o.mesh.visible = false;
    o.stump.visible = true;
    return true;
  }

  private restore(o: Breakable): void {
    o.alive = o.collider.active = o.mesh.visible = true;
    o.stump.visible = false;
    o.hp = o.maxHp;
  }

  private addPad(x: number, y: number, z: number, target: THREE.Vector3, apex: number): void {
    const vy = Math.sqrt(2 * GRAVITY * (apex - y));
    const t = vy / GRAVITY + Math.sqrt((2 * (apex - target.y)) / GRAVITY);
    const b = new PartBuilder();
    b.cyl(1.25, 1.4, 0.22, 0x2b2547, { pos: [0, 0.11, 0] }, 16);
    b.cyl(0.95, 0.95, 0.08, 0x33ffa0, { pos: [0, 0.26, 0], glow: 1.6 }, 16);
    b.torus(1.12, 0.09, TRIM, { pos: [0, 0.25, 0], rot: [Math.PI / 2, 0, 0] });
    b.cone(0.35, 0.5, 0xffffff, { pos: [0, 0.55, 0], glow: 1.3 }, 4);
    const mesh = b.build();
    mesh.position.set(x, y, z);
    this.scene.add(mesh);
    this.jumpPads.push({
      pos: new THREE.Vector3(x, y, z),
      velocity: new THREE.Vector3((target.x - x) / t, vy, (target.z - z) / t),
      mesh,
      squash: 0,
    });
  }

  private buildPads(): void {
    this.addPad(-17, 0, 20, new THREE.Vector3(-26, 7, 22), 10);
    this.addPad(17, 0, 20, new THREE.Vector3(26, 7, 22), 10);
    this.addPad(-17, 0, -20, new THREE.Vector3(-26, 7, -22), 10);
    this.addPad(30, 0, -15, new THREE.Vector3(28, 4, -3), 7.5);
    this.addPad(-30, 0, 15, new THREE.Vector3(-28, 4, 3), 7.5);
    this.addPad(0, 0, -15, new THREE.Vector3(0, 1.2, -1), 7);
  }

  private buildCrystals(): void {
    const spots: [number, number, number, number][] = [
      [0, 9.5, 0, CYAN], [-26, 10, 22, MAGENTA], [26, 10, 22, MAGENTA], [-26, 10, -22, CYAN],
      [-27, 8, 0, 0x8dff5a], [27, 8, 0, 0x8dff5a], [-40, 5, -26, MAGENTA], [40, 5, 26, CYAN],
    ];
    for (const [x, y, z, color] of spots) {
      const b = new PartBuilder();
      b.octa(0.7, color, { scale: [1, 1.9, 1], glow: 1.25, outline: true });
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2;
        b.octa(0.2, color, { pos: [Math.cos(a) * 1.2, rand(-0.5, 0.5), Math.sin(a) * 1.2], scale: [1, 1.8, 1], glow: 1.5 });
      }
      const mesh = b.build();
      mesh.position.set(x, y, z);
      this.scene.add(mesh);
      this.crystals.push({ mesh, baseY: y, phase: rand(0, 6) });
    }
  }

  private buildVendor(): void {
    const stall = new THREE.Group();
    const b = new PartBuilder();
    // Toonbank, palen, luifel.
    b.box(5, 1.1, 1.1, 0x8a5a32, { pos: [0, 0.55, 1.1] });
    b.box(5.3, 0.18, 1.4, 0xc98a45, { pos: [0, 1.18, 1.1] });
    for (const x of [-2.6, 2.6]) for (const z of [-1.7, 1.5]) b.cyl(0.13, 0.15, 3.8, 0x6b4426, { pos: [x, 1.9, z] });
    for (let i = 0; i < 9; i++) {
      b.box(0.66, 0.14, 4.1, i % 2 ? 0xf2e2c4 : 0xd9443f, { pos: [-2.64 + i * 0.66, 3.9, 0], rot: [0.16, 0, 0] });
    }
    // Aambeeld en smeedoven.
    b.box(0.5, 0.7, 0.5, 0x2e2e3c, { pos: [-3.7, 0.35, 0.6] });
    b.box(1.3, 0.35, 0.65, 0x555a70, { pos: [-3.7, 0.87, 0.6] });
    b.cone(0.22, 0.6, 0x555a70, { pos: [-4.55, 0.9, 0.6], rot: [0, 0, Math.PI / 2] });
    b.box(1.8, 1.8, 1.6, 0x6d4a52, { pos: [3.9, 0.9, -0.4] });
    b.box(1.0, 0.8, 0.1, 0xff7a1a, { pos: [3.9, 0.8, 0.42], glow: 2.6 });
    b.cyl(0.35, 0.5, 2.4, 0x4a343c, { pos: [3.9, 3, -0.4] });
    // Uitgestalde wapens.
    b.cyl(0.05, 0.05, 1.3, 0x6b4426, { pos: [-1.6, 1.34, 1.1], rot: [0, 0, Math.PI / 2] });
    b.box(0.35, 0.1, 0.6, 0x9fd8ff, { pos: [-1.05, 1.34, 1.1] });
    b.box(1.1, 0.22, 0.28, 0x3c4a8a, { pos: [0.3, 1.38, 1.1] });
    b.ball(0.18, 0x33ffa0, { pos: [1.6, 1.45, 1.1], glow: 1.8 });
    // Romp van Gorgon.
    b.box(1.5, 1.3, 1.0, 0x8f4a2f, { pos: [0, 1.5, -0.3] });
    b.box(1.2, 1.1, 0.12, 0x4a3426, { pos: [0, 1.3, 0.24] });
    for (const x of [-0.95, 0.95]) b.ball(0.38, 0x7a7f96, { pos: [x, 2.05, -0.3] });
    b.box(0.32, 1.0, 0.36, 0xd99a6c, { pos: [0.98, 1.45, -0.1], rot: [-0.5, 0, 0.12] });
    stall.add(b.build());

    const head = new PartBuilder();
    head.ball(0.46, 0xd99a6c, {});
    head.ball(0.14, 0xc47f55, { pos: [0, -0.04, 0.45] });
    head.cyl(0.5, 0.53, 0.34, 0x7a7f96, { pos: [0, 0.3, 0] });
    for (const s of [-1, 1]) {
      head.cone(0.14, 0.6, 0xf2e2c4, { pos: [s * 0.55, 0.5, 0], rot: [0, 0, -s * 0.8] });
      head.ball(0.07, 0x1b1230, { pos: [s * 0.17, 0.08, 0.42] });
      head.cone(0.14, 0.7, 0xd8572a, { pos: [s * 0.22, -0.62, 0.34], rot: [Math.PI, 0, s * 0.18] });
    }
    head.box(0.62, 0.42, 0.3, 0xd8572a, { pos: [0, -0.34, 0.33] });
    head.cone(0.22, 0.9, 0xd8572a, { pos: [0, -0.8, 0.33], rot: [Math.PI, 0, 0] });
    this.smithHead = head.build();
    this.smithHead.position.set(0, 2.55, -0.2);
    stall.add(this.smithHead);

    const arm = new PartBuilder();
    arm.box(0.32, 0.95, 0.36, 0xd99a6c, { pos: [0, -0.45, 0] });
    arm.cyl(0.06, 0.06, 0.9, 0x6b4426, { pos: [0, -0.95, 0.3], rot: [Math.PI / 2, 0, 0] });
    arm.box(0.42, 0.42, 0.5, 0x555a70, { pos: [0, -0.95, 0.8] });
    this.smithArm = arm.build();
    this.smithArm.position.set(-0.98, 2.0, -0.25);
    stall.add(this.smithArm);

    // Uithangbord.
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 128;
    const g = canvas.getContext('2d')!;
    g.fillStyle = '#2b1a40';
    g.fillRect(0, 0, 512, 128);
    g.strokeStyle = '#ffcb45';
    g.lineWidth = 10;
    g.strokeRect(5, 5, 502, 118);
    g.fillStyle = '#ffe9a8';
    g.textAlign = 'center';
    g.font = '900 52px Impact, "Arial Black", sans-serif';
    g.fillText('GORGON DE SMID', 256, 82);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 1.05), new THREE.MeshBasicMaterial({ map: tex }));
    sign.position.set(0, 4.75, 1.9);
    stall.add(sign);

    stall.position.copy(VENDOR_POS);
    // Kraam kijkt naar het midden (naar +z).
    this.scene.add(stall);
    this.world.addBox(VENDOR_POS.x, 0, VENDOR_POS.z + 1.1, 5.2, 1.25, 1.3);
    this.world.addBox(VENDOR_POS.x, 0, VENDOR_POS.z - 0.6, 5.2, 2.6, 2.1);
    this.world.addBox(VENDOR_POS.x + 3.9, 0, VENDOR_POS.z - 0.4, 1.8, 1.8, 1.6);
    this.world.addBox(VENDOR_POS.x - 3.7, 0, VENDOR_POS.z + 0.6, 1.3, 1.05, 0.65);

    const marker = new PartBuilder();
    marker.cone(0.45, 0.8, 0xffcb45, { rot: [Math.PI, 0, 0], glow: 1.8 }, 4);
    this.vendorMarker = marker.build();
    this.vendorMarker.position.set(VENDOR_POS.x, 6.3, VENDOR_POS.z + 1);
    this.scene.add(this.vendorMarker);
  }

  private buildCrates(): void {
    const spots: [number, number, number][] = [
      [-6, 0, -24], [-4.7, 0, -24.3], [-5.4, 1.2, -24.1], [8, 0, -19], [9.3, 0, -19.4],
      [-22, 0, -13], [-23.3, 0, -12.6], [22, 0, 13], [23.3, 0, 13.4],
      [-27, 4, -2], [27, 4, 2], [28.3, 4, 2.3], [-4, 1.2, 3], [4.4, 1.2, -3.4],
      [-26, 7, 23], [26, 7, 21], [-25, 7, -23], [-8, 2.4, 33], [8, 2.4, 33],
      [-36, 0, 24], [36, 0, 24], [-8, 0, -40], [12, 0, 40], [-33, 0, -30],
    ];
    for (const [x, y, z] of spots) {
      const b = new PartBuilder();
      b.box(1.2, 1.2, 1.2, 0xb9793a, { pos: [0, 0.6, 0] });
      for (const s of [-0.5, 0.5]) {
        b.box(1.28, 0.16, 1.28, 0x6d431f, { pos: [0, 0.6 + s, 0] });
      }
      b.box(0.5, 0.5, 1.26, 0xffcb45, { pos: [0, 0.6, 0], rot: [0, 0, Math.PI / 4] });
      b.box(1.26, 0.5, 0.5, 0xffcb45, { pos: [0, 0.6, 0], rot: [Math.PI / 4, 0, 0] });
      const mesh = b.build();
      mesh.position.set(x, y, z);
      this.scene.add(mesh);
      const box = this.world.addBox(x, y, z, 1.2, 1.2, 1.2);
      this.crates.push({ pos: new THREE.Vector3(x, y, z), box, mesh, alive: true });
    }
  }

  breakCrate(c: Crate): void {
    c.alive = false;
    c.box.active = false;
    c.mesh.visible = false;
  }

  respawnCrates(avoid: THREE.Vector3): void {
    for (const o of this.breakables) {
      if (Math.hypot(o.center.x - avoid.x, o.center.z - avoid.z) > Math.max(o.half.x, o.half.z) + 2) this.restore(o);
    }
    for (const c of this.crates) {
      if (c.alive || c.pos.distanceTo(avoid) < 3) continue;
      c.alive = true;
      c.box.active = true;
      c.mesh.visible = true;
    }
  }

  update(dt: number, time: number): void {
    this.skyTime.value = time;
    for (const o of this.breakables) {
      o.cooldown -= dt;
      if (o.shake <= 0) continue;
      o.shake -= dt;
      const k = Math.max(0, o.shake) * 0.3;
      o.mesh.position.set(Math.sin(time * 90) * k, 0, Math.cos(time * 70) * k);
    }
    for (const c of this.crystals) {
      c.mesh.rotation.y += dt * 0.8;
      c.mesh.position.y = c.baseY + Math.sin(time * 1.5 + c.phase) * 0.35;
    }
    for (const p of this.jumpPads) {
      p.squash = Math.max(0, p.squash - dt * 3);
      p.mesh.scale.set(1 + p.squash * 0.2, 1 - p.squash * 0.4 + Math.sin(time * 5) * 0.05, 1 + p.squash * 0.2);
    }
    // Gorgon hamert op zijn aambeeld.
    const cycle = (time * 1.1) % 1;
    this.smithArm.rotation.x = cycle < 0.75 ? -cycle * 3 : -2.25 + (cycle - 0.75) * 7;
    this.smithArm.rotation.z = -0.2;
    this.smithHead.rotation.y = Math.sin(time * 0.6) * 0.25;
    this.vendorMarker.rotation.y += dt * 2;
    this.vendorMarker.position.y = 6.3 + Math.sin(time * 3) * 0.25;
  }

  dispose(): void {
    disposeModel(this.skyStuff);
  }
}
