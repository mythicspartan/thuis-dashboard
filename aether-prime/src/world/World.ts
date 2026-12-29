// Botsingswereld: assen-uitgelijnde boxen, verticale cilinders, vloer en ronde arenamuur.
import * as THREE from 'three';

export interface Box {
  min: THREE.Vector3;
  max: THREE.Vector3;
  active: boolean;
}
export interface Cyl {
  x: number;
  z: number;
  r: number;
  y0: number;
  y1: number;
  active: boolean;
}
export interface Body {
  pos: THREE.Vector3; // voeten
  vel: THREE.Vector3;
  radius: number;
  height: number;
  onGround: boolean;
}
export interface RayHit {
  dist: number;
  point: THREE.Vector3;
  normal: THREE.Vector3;
}

export const ARENA_RADIUS = 48;

export class World {
  boxes: Box[] = [];
  cyls: Cyl[] = [];
  radius = ARENA_RADIUS;

  addBox(x: number, y: number, z: number, w: number, h: number, d: number): Box {
    const box = {
      min: new THREE.Vector3(x - w / 2, y, z - d / 2),
      max: new THREE.Vector3(x + w / 2, y + h, z + d / 2),
      active: true,
    };
    this.boxes.push(box);
    return box;
  }

  addCyl(x: number, z: number, r: number, y0: number, y1: number): Cyl {
    const cyl = { x, z, r, y0, y1, active: true };
    this.cyls.push(cyl);
    return cyl;
  }

  /** Hoogste vlak onder de voetafdruk dat niet boven maxY ligt. */
  groundHeight(x: number, z: number, radius: number, maxY: number): number {
    let ground = 0;
    for (const b of this.boxes) {
      if (!b.active || b.max.y > maxY || b.max.y <= ground) continue;
      const dx = x - Math.max(b.min.x, Math.min(x, b.max.x));
      const dz = z - Math.max(b.min.z, Math.min(z, b.max.z));
      if (dx * dx + dz * dz < radius * radius) ground = b.max.y;
    }
    for (const c of this.cyls) {
      if (!c.active || c.y1 > maxY || c.y1 <= ground) continue;
      if (Math.hypot(x - c.x, z - c.z) < c.r + radius * 0.5) ground = c.y1;
    }
    return ground;
  }

  private pushOut(body: Body, step: number): boolean {
    const { pos, radius } = body;
    let touched = false;
    for (const b of this.boxes) {
      if (!b.active || b.max.y <= pos.y + step || b.min.y >= pos.y + body.height) continue;
      const cx = Math.max(b.min.x, Math.min(pos.x, b.max.x));
      const cz = Math.max(b.min.z, Math.min(pos.z, b.max.z));
      const dx = pos.x - cx;
      const dz = pos.z - cz;
      const d2 = dx * dx + dz * dz;
      if (d2 >= radius * radius) continue;
      touched = true;
      if (d2 > 1e-8) {
        const d = Math.sqrt(d2);
        pos.x = cx + (dx / d) * radius;
        pos.z = cz + (dz / d) * radius;
      } else {
        // Middelpunt zit in de box: via de dichtstbijzijnde zijde naar buiten.
        const sides = [pos.x - b.min.x, b.max.x - pos.x, pos.z - b.min.z, b.max.z - pos.z];
        const i = sides.indexOf(Math.min(...sides));
        if (i === 0) pos.x = b.min.x - radius;
        else if (i === 1) pos.x = b.max.x + radius;
        else if (i === 2) pos.z = b.min.z - radius;
        else pos.z = b.max.z + radius;
      }
    }
    for (const c of this.cyls) {
      if (!c.active || c.y1 <= pos.y + step || c.y0 >= pos.y + body.height) continue;
      const dx = pos.x - c.x;
      const dz = pos.z - c.z;
      const min = c.r + radius;
      const d = Math.hypot(dx, dz);
      if (d >= min) continue;
      touched = true;
      pos.x = c.x + (d > 1e-4 ? dx / d : 1) * min;
      pos.z = c.z + (d > 1e-4 ? dz / d : 0) * min;
    }
    const r = Math.hypot(pos.x, pos.z);
    const limit = this.radius - radius;
    if (r > limit) {
      pos.x *= limit / r;
      pos.z *= limit / r;
      touched = true;
    }
    return touched;
  }

  /** Verplaatst een lichaam in kleine substappen. Geeft true terug bij zijdelings contact. */
  move(body: Body, dt: number): boolean {
    const speed = body.vel.length();
    const steps = Math.max(1, Math.ceil((speed * dt) / 0.25));
    const h = dt / steps;
    let touched = false;
    for (let i = 0; i < steps; i++) {
      const wasGround = body.onGround;
      const step = wasGround ? 0.55 : 0.25;
      const prevY = body.pos.y;
      body.pos.x += body.vel.x * h;
      body.pos.z += body.vel.z * h;
      touched = this.pushOut(body, step) || touched;
      body.pos.y += body.vel.y * h;
      body.onGround = false;
      if (body.vel.y <= 0) {
        const ground = this.groundHeight(body.pos.x, body.pos.z, body.radius * 0.85, prevY + step);
        const snap = wasGround && body.pos.y - ground < 0.5;
        if (body.pos.y <= ground || snap) {
          body.pos.y = ground;
          body.vel.y = 0;
          body.onGround = true;
        }
      } else {
        for (const b of this.boxes) {
          if (!b.active) continue;
          if (prevY + body.height <= b.min.y + 0.01 && body.pos.y + body.height > b.min.y) {
            const dx = body.pos.x - Math.max(b.min.x, Math.min(body.pos.x, b.max.x));
            const dz = body.pos.z - Math.max(b.min.z, Math.min(body.pos.z, b.max.z));
            if (dx * dx + dz * dz < body.radius * body.radius * 0.7) {
              body.pos.y = b.min.y - body.height;
              body.vel.y = 0;
            }
          }
        }
      }
    }
    return touched;
  }

  /** Eerste treffer met wereldgeometrie langs een genormaliseerde richting. */
  raycast(o: THREE.Vector3, d: THREE.Vector3, maxDist: number): RayHit | null {
    let best = maxDist;
    const normal = new THREE.Vector3();
    let found = false;

    if (d.y < -1e-6) {
      const t = -o.y / d.y;
      if (t >= 0 && t < best) {
        best = t;
        normal.set(0, 1, 0);
        found = true;
      }
    }

    for (const b of this.boxes) {
      if (!b.active) continue;
      let tMin = 0;
      let tMax = best;
      let axis = -1;
      let sign = 0;
      let miss = false;
      for (let a = 0; a < 3; a++) {
        const oa = o.getComponent(a);
        const da = d.getComponent(a);
        const lo = b.min.getComponent(a);
        const hi = b.max.getComponent(a);
        if (Math.abs(da) < 1e-8) {
          if (oa < lo || oa > hi) miss = true;
          continue;
        }
        let t1 = (lo - oa) / da;
        let t2 = (hi - oa) / da;
        let s = -1;
        if (t1 > t2) {
          [t1, t2] = [t2, t1];
          s = 1;
        }
        if (t1 > tMin) {
          tMin = t1;
          axis = a;
          sign = s;
        }
        tMax = Math.min(tMax, t2);
        if (tMin > tMax) miss = true;
        if (miss) break;
      }
      if (!miss && axis >= 0 && tMin < best) {
        best = tMin;
        normal.set(0, 0, 0).setComponent(axis, sign);
        found = true;
      }
    }

    for (const c of this.cyls) {
      if (!c.active) continue;
      const ox = o.x - c.x;
      const oz = o.z - c.z;
      const a = d.x * d.x + d.z * d.z;
      if (a < 1e-8) continue;
      const b = ox * d.x + oz * d.z;
      const disc = b * b - a * (ox * ox + oz * oz - c.r * c.r);
      if (disc < 0) continue;
      const t = (-b - Math.sqrt(disc)) / a;
      const y = o.y + d.y * t;
      if (t >= 0 && t < best && y >= c.y0 && y <= c.y1) {
        best = t;
        normal.set(ox + d.x * t, 0, oz + d.z * t).normalize();
        found = true;
      }
    }

    // Arenamuur: van binnenuit de cirkel raken.
    const a = d.x * d.x + d.z * d.z;
    if (a > 1e-8) {
      const b = o.x * d.x + o.z * d.z;
      const disc = b * b - a * (o.x * o.x + o.z * o.z - this.radius * this.radius);
      if (disc > 0) {
        const t = (-b + Math.sqrt(disc)) / a;
        if (t >= 0 && t < best && o.y + d.y * t < 9) {
          best = t;
          normal.set(-(o.x + d.x * t), 0, -(o.z + d.z * t)).normalize();
          found = true;
        }
      }
    }

    if (!found) return null;
    return { dist: best, point: o.clone().addScaledVector(d, best), normal };
  }

  lineOfSight(a: THREE.Vector3, b: THREE.Vector3): boolean {
    const d = b.clone().sub(a);
    const len = d.length();
    return len < 0.01 || !this.raycast(a, d.divideScalar(len), len - 0.05);
  }
}
