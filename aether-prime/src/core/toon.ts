// Toon-shading: MeshToonMaterial + inverted-hull outlines + samenvoegen van onderdelen.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const gradient = new THREE.DataTexture(new Uint8Array([95, 150, 215, 255]), 4, 1, THREE.RedFormat);
gradient.minFilter = THREE.NearestFilter;
gradient.magFilter = THREE.NearestFilter;
gradient.needsUpdate = true;

export type Surface = 'none' | 'metal' | 'stone';

/** Grijswaarden rond 0.5: slijtage voor metaal, vlekken en scheurtjes voor steen. */
function detailTexture(kind: 'metal' | 'stone'): THREE.CanvasTexture {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  g.fillStyle = '#808080';
  g.fillRect(0, 0, size, size);
  const dot = (light: number, alpha: number, rx: number, ry: number) => {
    g.fillStyle = `rgba(${light},${light},${light},${alpha})`;
    g.beginPath();
    g.ellipse(Math.random() * size, Math.random() * size, rx, ry, Math.random() * 3, 0, Math.PI * 2);
    g.fill();
  };
  const line = (light: number, alpha: number, width: number, length: number, bend: number) => {
    g.strokeStyle = `rgba(${light},${light},${light},${alpha})`;
    g.lineWidth = width;
    let x = Math.random() * size;
    let y = Math.random() * size;
    let a = Math.random() * 6.3;
    g.beginPath();
    g.moveTo(x, y);
    for (let i = 0; i < 4; i++) {
      a += (Math.random() - 0.5) * bend;
      g.lineTo((x += Math.cos(a) * length), (y += Math.sin(a) * length));
    }
    g.stroke();
  };
  const metal = kind === 'metal';
  for (let i = 0; i < 2600; i++) dot(Math.random() < 0.5 ? 30 : 225, 0.09, 1 + Math.random() * 4, 1 + Math.random() * 3);
  for (let i = 0; i < (metal ? 90 : 14); i++) dot(Math.random() < 0.6 ? 35 : 205, 0.13, 8 + Math.random() * 30, 6 + Math.random() * 22);
  if (metal) {
    for (let i = 0; i < 150; i++) line(245, 0.4, 1, 4 + Math.random() * 9, 0.2);
    for (let i = 0; i < 80; i++) dot(250, 0.55, 2 + Math.random() * 4, 1 + Math.random() * 3); // afgebladderde verf
  } else {
    for (let i = 0; i < 45; i++) line(25, 0.55, 1.5, 8 + Math.random() * 18, 1.6);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

const details = new Map<string, THREE.CanvasTexture>();

export function makeToonMaterial(color: THREE.ColorRepresentation = 0xffffff, vertexColors = true, surface: Surface = 'none'): THREE.MeshToonMaterial {
  const mat = new THREE.MeshToonMaterial({ color, vertexColors, gradientMap: gradient });
  mat.customProgramCacheKey = () => `toon-${surface}`;
  mat.onBeforeCompile = (shader) => {
    if (surface !== 'none') {
      let map = details.get(surface);
      if (!map) details.set(surface, (map = detailTexture(surface)));
      shader.uniforms.detailMap = { value: map };
      shader.uniforms.detailScale = { value: surface === 'metal' ? 0.85 : 0.28 };
      // Ruimte van het onderdeel zelf, zodat het patroon niet over bewegende ledematen glijdt.
      shader.vertexShader = 'varying vec3 vDetailPos;\nvarying vec3 vDetailNormal;\n' + shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvDetailPos = position;\nvDetailNormal = normal;',
      );
      shader.fragmentShader = 'uniform sampler2D detailMap;\nuniform float detailScale;\nvarying vec3 vDetailPos;\nvarying vec3 vDetailNormal;\n' + shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        vec3 blend = pow(abs(normalize(vDetailNormal)), vec3(4.0));
        blend /= blend.x + blend.y + blend.z;
        vec3 p = vDetailPos * detailScale;
        float wear = texture2D(detailMap, p.zy).r * blend.x + texture2D(detailMap, p.xz).r * blend.y + texture2D(detailMap, p.xy).r * blend.z;
        diffuseColor.rgb *= 1.0 + (wear - 0.5) * ${surface === 'metal' ? '0.95' : '1.25'};`,
      );
    }
    // Randlicht op opstaande vlakken: personages en pilaren komen los van de achtergrond.
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `float rim = 1.0 - clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0);
      float upright = 1.0 - clamp(dot(normal, normalize(viewMatrix[1].xyz)), 0.0, 1.0);
      outgoingLight += vec3(0.42, 0.55, 1.0) * smoothstep(0.58, 0.72, rim) * upright * 0.3;
      #include <opaque_fragment>`,
    );
  };
  return mat;
}

export const sharedToon = makeToonMaterial();
export const stoneToon = makeToonMaterial(0xffffff, true, 'stone');
export const metalToon = makeToonMaterial(0xffffff, true, 'metal');
export const sharedGlow = new THREE.MeshBasicMaterial({ vertexColors: true });

const outlineCache = new Map<number, THREE.ShaderMaterial>();

export function outlineMaterial(thickness = 0.03): THREE.ShaderMaterial {
  let mat = outlineCache.get(thickness);
  if (mat) return mat;
  mat = new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { thickness: { value: thickness } }]),
    fog: true,
    side: THREE.BackSide,
    vertexShader: /* glsl */ `
      attribute vec3 outlineNormal;
      uniform float thickness;
      #include <fog_pars_vertex>
      void main() {
        vec4 p = vec4(position, 1.0);
        vec3 n = outlineNormal;
        #ifdef USE_INSTANCING
          p = instanceMatrix * p;
          n = mat3(instanceMatrix) * n;
        #endif
        vec4 mvPosition = modelViewMatrix * p;
        float dist = clamp(-mvPosition.z / 11.0, 0.7, 2.6);
        mvPosition.xyz += normalize(normalMatrix * n) * thickness * dist;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */ `
      #include <fog_pars_fragment>
      void main() {
        gl_FragColor = vec4(0.015, 0.008, 0.03, 1.0);
        #include <fog_fragment>
      }`,
  });
  outlineCache.set(thickness, mat);
  return mat;
}

/** Gladgestreken normalen zodat de outline bij harde randen niet openbreekt. */
export function addOutlineNormals(geo: THREE.BufferGeometry): void {
  const pos = geo.getAttribute('position');
  const nor = geo.getAttribute('normal');
  const sums = new Map<string, THREE.Vector3>();
  const keys: string[] = [];
  for (let i = 0; i < pos.count; i++) {
    const key = `${pos.getX(i).toFixed(3)},${pos.getY(i).toFixed(3)},${pos.getZ(i).toFixed(3)}`;
    keys.push(key);
    let v = sums.get(key);
    if (!v) sums.set(key, (v = new THREE.Vector3()));
    v.x += nor.getX(i);
    v.y += nor.getY(i);
    v.z += nor.getZ(i);
  }
  const out = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const v = sums.get(keys[i])!;
    const len = v.length() || 1;
    out.set([v.x / len, v.y / len, v.z / len], i * 3);
  }
  geo.setAttribute('outlineNormal', new THREE.BufferAttribute(out, 3));
}

export interface PartOpts {
  pos?: [number, number, number];
  rot?: [number, number, number];
  scale?: [number, number, number];
  /** > 0: onderdeel gloeit met deze intensiteit (voedt de bloom). */
  glow?: number;
  outline?: boolean;
}

export interface BuildOpts {
  material?: THREE.Material;
  thickness?: number;
  castShadow?: boolean;
  receiveShadow?: boolean;
}

/** Verzamelt primitieven en voegt ze samen tot maximaal 3 meshes (toon, gloed, outline). */
export class PartBuilder {
  private solid: THREE.BufferGeometry[] = [];
  private glows: THREE.BufferGeometry[] = [];
  private lines: THREE.BufferGeometry[] = [];

  add(source: THREE.BufferGeometry, color: THREE.ColorRepresentation, o: PartOpts = {}): this {
    const geo = source.index ? source.toNonIndexed() : source;
    geo.deleteAttribute('uv');
    const matrix = new THREE.Matrix4().compose(
      new THREE.Vector3(...(o.pos ?? [0, 0, 0])),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(...(o.rot ?? [0, 0, 0]))),
      new THREE.Vector3(...(o.scale ?? [1, 1, 1])),
    );
    geo.applyMatrix4(matrix);
    const c = new THREE.Color(color);
    if (o.glow) c.multiplyScalar(o.glow);
    const count = geo.getAttribute('position').count;
    const colors = new Float32Array(count * 3);
    geo.computeBoundingBox();
    const { min, max } = geo.boundingBox!;
    const span = Math.max(1e-4, max.y - min.y);
    const position = geo.getAttribute('position');
    for (let i = 0; i < count; i++) {
      const k = o.glow ? 1 : 0.76 + 0.34 * ((position.getY(i) - min.y) / span);
      colors.set([c.r * k, c.g * k, c.b * k], i * 3);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    addOutlineNormals(geo);
    (o.glow ? this.glows : this.solid).push(geo);
    if (o.outline ?? !o.glow) this.lines.push(geo);
    return this;
  }

  box(w: number, h: number, d: number, color: THREE.ColorRepresentation, o: PartOpts = {}): this {
    const radius = Math.min(w, h, d) * 0.22;
    return this.add(new RoundedBoxGeometry(w, h, d, Math.max(w, h, d) < 0.15 ? 1 : Math.max(w, h, d) < 2 ? 3 : 2, radius), color, o);
  }

  ball(r: number, color: THREE.ColorRepresentation, o: PartOpts = {}): this {
    return this.add(new THREE.SphereGeometry(r, r < 0.08 ? 8 : r < 0.2 ? 14 : 22, r < 0.08 ? 6 : r < 0.2 ? 10 : 15), color, o);
  }

  cyl(rt: number, rb: number, h: number, color: THREE.ColorRepresentation, o: PartOpts = {}, seg = Math.max(rt, rb) < 0.2 ? 10 : 18): this {
    return this.add(new THREE.CylinderGeometry(rt, rb, h, seg), color, o);
  }

  cone(r: number, h: number, color: THREE.ColorRepresentation, o: PartOpts = {}, seg = 8): this {
    return this.add(new THREE.ConeGeometry(r, h, seg), color, o);
  }

  torus(r: number, tube: number, color: THREE.ColorRepresentation, o: PartOpts = {}, seg = 24): this {
    return this.add(new THREE.TorusGeometry(r, tube, r < 0.5 ? 8 : 10, r < 0.5 ? seg : Math.round(seg * 1.5)), color, o);
  }

  octa(r: number, color: THREE.ColorRepresentation, o: PartOpts = {}): this {
    return this.add(new THREE.OctahedronGeometry(r), color, o);
  }

  build(o: BuildOpts = {}): THREE.Group {
    const group = new THREE.Group();
    if (this.solid.length) {
      const mesh = new THREE.Mesh(mergeGeometries(this.solid), o.material ?? sharedToon);
      mesh.castShadow = o.castShadow ?? true;
      mesh.receiveShadow = o.receiveShadow ?? true;
      group.add(mesh);
    }
    if (this.glows.length) group.add(new THREE.Mesh(mergeGeometries(this.glows), sharedGlow));
    if (this.lines.length) group.add(new THREE.Mesh(mergeGeometries(this.lines), outlineMaterial(o.thickness ?? 0.028)));
    return group;
  }
}

/** Geeft geometrie vrij van een met PartBuilder gebouwd model (materialen zijn gedeeld). */
export function disposeModel(obj: THREE.Object3D): void {
  obj.traverse((o) => {
    if (o instanceof THREE.Mesh) o.geometry.dispose();
  });
}
