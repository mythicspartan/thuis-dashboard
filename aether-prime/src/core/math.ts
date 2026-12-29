import * as THREE from 'three';

export const rand = (a: number, b: number) => a + Math.random() * (b - a);
export const randInt = (a: number, b: number) => Math.floor(rand(a, b + 1));
export const pick = <T>(list: T[]): T => list[Math.floor(Math.random() * list.length)];
export const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** Framerate-onafhankelijke demping. */
export const damp = (a: number, b: number, rate: number, dt: number) => lerp(a, b, 1 - Math.exp(-rate * dt));

export function dampAngle(a: number, b: number, rate: number, dt: number): number {
  const delta = Math.atan2(Math.sin(b - a), Math.cos(b - a));
  return a + delta * (1 - Math.exp(-rate * dt));
}

export const yawOf = (x: number, z: number) => Math.atan2(x, z);
export const fromYaw = (yaw: number) => new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
export const flatDist = (a: THREE.Vector3, b: THREE.Vector3) => Math.hypot(a.x - b.x, a.z - b.z);

/** Afstand van punt p tot lijnstuk a-b. */
export function segDistance(p: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3): number {
  const ab = b.clone().sub(a);
  const t = clamp(p.clone().sub(a).dot(ab) / (ab.lengthSq() || 1), 0, 1);
  return p.distanceTo(a.clone().addScaledVector(ab, t));
}
