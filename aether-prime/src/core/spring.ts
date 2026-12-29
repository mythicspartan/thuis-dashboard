// Gedempte veer: geeft bewegingen aanloop, doorzwaai en natrillen.
export class Spring {
  v = 0;
  constructor(public x = 0) {}

  to(target: number, stiffness: number, damping: number, dt: number): number {
    // Kleine substappen houden stijve veren stabiel bij lage framerates.
    const steps = Math.max(1, Math.ceil(dt * 120));
    const h = dt / steps;
    for (let i = 0; i < steps; i++) {
      this.v += ((target - this.x) * stiffness - this.v * damping) * h;
      this.x += this.v * h;
    }
    return this.x;
  }
}

/** Verloop langs sleutelmomenten [tijd, waarde], met zachte overgangen. */
export function keyframes(t: number, keys: [number, number][]): number {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    const [t1, v1] = keys[i];
    if (t > t1) continue;
    const [t0, v0] = keys[i - 1];
    const k = (t - t0) / (t1 - t0);
    return v0 + (v1 - v0) * k * k * (3 - 2 * k);
  }
  return keys[keys.length - 1][1];
}
