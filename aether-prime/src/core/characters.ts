// Geanimeerde personages van KayKit (Kay Lousberg, CC0): laden, klonen en animaties mengen.
import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import heroGlb from '../assets/models/hero.glb?inline';
import warriorGlb from '../assets/models/warrior.glb?inline';
import minionGlb from '../assets/models/minion.glb?inline';
import mageGlb from '../assets/models/mage.glb?inline';
import heroPng from '../assets/models/hero.png?inline';
import skeletonPng from '../assets/models/skeleton.png?inline';

export type CharacterKind = 'hero' | 'warrior' | 'minion' | 'mage';

const SOURCES: Record<CharacterKind, [string, string]> = {
  hero: [heroGlb, heroPng],
  warrior: [warriorGlb, skeletonPng],
  minion: [minionGlb, skeletonPng],
  mage: [mageGlb, skeletonPng],
};

const library = new Map<CharacterKind, { gltf: GLTF; texture: THREE.Texture }>();

/** Data-URL zelf uitpakken: een fetch() daarop wordt niet overal toegestaan. */
function decode(url: string): ArrayBuffer {
  const bytes = atob(url.slice(url.indexOf(',') + 1));
  const data = new Uint8Array(bytes.length);
  for (let i = 0; i < bytes.length; i++) data[i] = bytes.charCodeAt(i);
  return data.buffer;
}

export async function loadCharacters(): Promise<void> {
  const loader = new GLTFLoader();
  const textures = new THREE.TextureLoader();
  await Promise.all(
    (Object.entries(SOURCES) as [CharacterKind, [string, string]][]).map(async ([kind, [glb, png]]) => {
      const [gltf, texture] = await Promise.all([loader.parseAsync(decode(glb), ''), textures.loadAsync(png)]);
      texture.flipY = false;
      texture.colorSpace = THREE.SRGBColorSpace;
      // Klonen delen hun geometrie; die mag niet met één vijand worden weggegooid.
      gltf.scene.traverse((o) => {
        if (o instanceof THREE.Mesh) o.geometry.userData.shared = true;
      });
      library.set(kind, { gltf, texture });
    }),
  );
}

export type Half = 'upper' | 'lower';

interface PlayOptions {
  fade?: number;
  speed?: number;
  /** Eenmalig afspelen en op het eindbeeld blijven staan. */
  once?: boolean;
  /** Eenmalig, precies in deze tijd. */
  duration?: number;
  /** Ook opnieuw starten als deze animatie al loopt. */
  restart?: boolean;
}

/** Boven- en onderlijf zijn apart aan te sturen, zodat je al rennend kunt slaan. */
export class Animator {
  private mixer: THREE.AnimationMixer;
  private clips = new Map<string, THREE.AnimationClip>();
  private current: Partial<Record<Half, THREE.AnimationAction>> = {};

  constructor(root: THREE.Object3D, animations: THREE.AnimationClip[]) {
    this.mixer = new THREE.AnimationMixer(root);
    for (const clip of animations) {
      for (const half of ['upper', 'lower'] as const) {
        const tracks = clip.tracks.filter((t) => /^(root|hips|upperleg|lowerleg|foot|toes)/.test(t.name) === (half === 'lower'));
        this.clips.set(`${clip.name}|${half}`, new THREE.AnimationClip(`${clip.name}|${half}`, clip.duration, tracks));
      }
    }
  }

  private set(half: Half, name: string, o: PlayOptions): void {
    const clip = this.clips.get(`${name}|${half}`);
    if (!clip) throw new Error(`Onbekende animatie: ${name}`);
    const action = this.mixer.clipAction(clip);
    const previous = this.current[half];
    action.timeScale = o.duration ? clip.duration / o.duration : (o.speed ?? 1);
    if (previous === action && !o.restart) return;
    const once = o.once || o.duration !== undefined;
    action.reset();
    action.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, Infinity);
    action.clampWhenFinished = once;
    action.play();
    // Zelfde animatie als de andere helft: in de pas blijven lopen.
    const other = this.current[half === 'upper' ? 'lower' : 'upper'];
    if (!once && other?.getClip().name.startsWith(`${name}|`)) action.time = other.time;
    if (previous && previous !== action) action.crossFadeFrom(previous, o.fade ?? 0.18, false);
    this.current[half] = action;
  }

  upper(name: string, o: PlayOptions = {}): void {
    this.set('upper', name, o);
  }

  lower(name: string, o: PlayOptions = {}): void {
    this.set('lower', name, o);
  }

  full(name: string, o: PlayOptions = {}): void {
    this.set('upper', name, o);
    this.set('lower', name, o);
  }

  update(dt: number): void {
    this.mixer.update(dt);
  }
}

export interface Character {
  /** Voeten op y = 0, kijkt langs +Z. */
  object: THREE.Group;
  animator: Animator;
  material: THREE.MeshStandardMaterial;
  bone(name: string): THREE.Object3D;
  /**
   * Houder op een bot, in de maat van de spelwereld. `aligned` draait hem gelijk met het personage
   * in de ruststand; anders volgt hij de assen van het bot (voor wapens).
   */
  socket(name: string, aligned?: boolean): THREE.Group;
  scale: number;
}

export function createCharacter(kind: CharacterKind, height: number, tint = 0xffffff): Character {
  const { gltf, texture } = library.get(kind)!;
  const object = clone(gltf.scene) as THREE.Group;
  const material = new THREE.MeshStandardMaterial({ map: texture, color: tint, roughness: 0.72, metalness: 0.08 });
  object.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      o.material = material;
      o.castShadow = o.receiveShadow = true;
      o.frustumCulled = false;
    }
  });
  object.updateMatrixWorld(true);
  const head = object.getObjectByName('head')!.getWorldPosition(new THREE.Vector3()).y;
  // De grote chibikop begint bij het hoofdbot; reken die erbij.
  const scale = height / (head * 1.9);
  object.scale.setScalar(scale);
  const bone = (name: string) => {
    const found = object.getObjectByName(THREE.PropertyBinding.sanitizeNodeName(name));
    if (!found) throw new Error(`Onbekend bot: ${name}`);
    return found;
  };
  return {
    object,
    material,
    scale,
    bone,
    animator: new Animator(object, gltf.animations),
    socket(name, aligned = true) {
      const group = new THREE.Group();
      group.scale.setScalar(1 / scale);
      const parent = bone(name);
      if (aligned) {
        object.updateMatrixWorld(true);
        group.quaternion.copy(parent.getWorldQuaternion(new THREE.Quaternion()).invert()).premultiply(new THREE.Quaternion());
      }
      parent.add(group);
      return group;
    },
  };
}
