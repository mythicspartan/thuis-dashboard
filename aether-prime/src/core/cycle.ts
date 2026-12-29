// Getekende animatiecycli: sleutelhoudingen met vloeiende (Catmull-Rom) overgangen die rondlopen.
export function cycle(phase: number, keys: readonly number[]): number {
  const n = keys.length;
  const x = ((((phase / (Math.PI * 2)) % 1) + 1) % 1) * n;
  const i = Math.floor(x);
  const t = x - i;
  const p0 = keys[(i + n - 1) % n], p1 = keys[i % n], p2 = keys[(i + 1) % n], p3 = keys[(i + 2) % n];
  return p1 + 0.5 * t * (p2 - p0 + t * (2 * p0 - 5 * p1 + 4 * p2 - p3 + t * (3 * (p1 - p2) + p3 - p0)));
}

/**
 * Heroïsche renpas, 8 houdingen: neerkomen, inveren, afzetten, zweven, en hetzelfde gespiegeld.
 * Waarden voor het rechterbeen/-arm; links loopt een halve cyclus verschoven.
 * Negatief bij been en arm is naar voren.
 */
export const RUN = {
  leg: [-0.75, -0.35, 0.15, 0.85, 0.7, 0.15, -0.65, -1.05],
  knee: [0.25, 0.75, 0.45, 0.7, 1.55, 2.0, 1.45, 0.6],
  arm: [0.75, 0.5, -0.1, -0.75, -0.95, -0.55, 0.1, 0.65],
  elbow: [-0.9, -0.85, -1.1, -1.5, -1.7, -1.4, -1.0, -0.85],
  /** Twee keer per cyclus: laag bij het inveren, hoog in de zweeffase. */
  bob: [-0.02, -0.1, 0.02, 0.15, -0.02, -0.1, 0.02, 0.15],
  twist: [0.26, 0.2, 0, -0.2, -0.26, -0.2, 0, 0.2],
} as const;
