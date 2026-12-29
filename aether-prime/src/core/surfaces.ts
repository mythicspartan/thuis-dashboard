// Procedurele oppervlakken. Elk kanaal van de textuur heeft een eigen betekenis:
// R = hoogte (reliëf), G = kleurvariatie, B = ruwheid. 0.5 is neutraal.
import * as THREE from 'three';

const SIZE = 512;

/** Naadloos herhalende waardenruis. */
function noise(cells: number): Float32Array {
  const grid = Array.from({ length: cells * cells }, Math.random);
  const out = new Float32Array(SIZE * SIZE);
  const fade = (t: number) => t * t * (3 - 2 * t);
  for (let y = 0; y < SIZE; y++) {
    const fy = (y / SIZE) * cells;
    const y0 = Math.floor(fy);
    const ty = fade(fy - y0);
    for (let x = 0; x < SIZE; x++) {
      const fx = (x / SIZE) * cells;
      const x0 = Math.floor(fx);
      const tx = fade(fx - x0);
      const at = (i: number, j: number) => grid[(j % cells) * cells + (i % cells)];
      const top = at(x0, y0) + (at(x0 + 1, y0) - at(x0, y0)) * tx;
      const bottom = at(x0, y0 + 1) + (at(x0 + 1, y0 + 1) - at(x0, y0 + 1)) * tx;
      out[y * SIZE + x] = top + (bottom - top) * ty;
    }
  }
  return out;
}

function fbm(start: number, octaves: number): Float32Array {
  const out = new Float32Array(SIZE * SIZE);
  let amp = 0.5;
  let total = 0;
  for (let o = 0; o < octaves; o++) {
    const layer = noise(start << o);
    for (let i = 0; i < out.length; i++) out[i] += layer[i] * amp;
    total += amp;
    amp *= 0.55;
  }
  for (let i = 0; i < out.length; i++) out[i] /= total;
  return out;
}

/** Krassen of barsten als grijswaardenmasker. */
function strokes(count: number, width: number, length: number, bend: number): Uint8ClampedArray {
  const c = document.createElement('canvas');
  c.width = c.height = SIZE;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.strokeStyle = '#fff';
  g.lineCap = 'round';
  for (let i = 0; i < count; i++) {
    g.lineWidth = width * (0.5 + Math.random());
    g.globalAlpha = 0.35 + Math.random() * 0.65;
    let x = Math.random() * SIZE;
    let y = Math.random() * SIZE;
    let a = Math.random() * 6.3;
    g.beginPath();
    g.moveTo(x, y);
    for (let k = 0; k < 5; k++) {
      a += (Math.random() - 0.5) * bend;
      g.lineTo((x += Math.cos(a) * length * Math.random()), (y += Math.sin(a) * length * Math.random()));
    }
    g.stroke();
  }
  return g.getImageData(0, 0, SIZE, SIZE).data;
}

export function surfaceTexture(kind: 'metal' | 'stone'): THREE.DataTexture {
  const metal = kind === 'metal';
  const large = fbm(4, 4);
  const fine = fbm(64, 3);
  const chips = fbm(14, 4);
  const marks = metal ? strokes(260, 1.1, 14, 0.25) : strokes(55, 1.6, 26, 1.7);
  const data = new Uint8Array(SIZE * SIZE * 4);
  for (let i = 0; i < SIZE * SIZE; i++) {
    const mark = marks[i * 4 + 3] / 255;
    let height: number;
    let tone: number;
    let rough: number;
    if (metal) {
      // Afgebladderde verf: blank, gladder en iets verdiept.
      const chip = THREE.MathUtils.smoothstep(chips[i], 0.66, 0.69);
      height = 0.55 + (large[i] - 0.5) * 0.25 + (fine[i] - 0.5) * 0.08 - chip * 0.18 - mark * 0.15;
      tone = 0.5 + (large[i] - 0.5) * 0.45 + chip * 0.3 + mark * 0.3;
      rough = 0.5 + (large[i] - 0.5) * 0.8 + (fine[i] - 0.5) * 0.3 - chip * 0.28 - mark * 0.25;
    } else {
      const pit = THREE.MathUtils.smoothstep(chips[i], 0.62, 0.74);
      height = 0.5 + (large[i] - 0.5) * 0.7 + (fine[i] - 0.5) * 0.22 - pit * 0.22 - mark * 0.4;
      tone = 0.5 + (large[i] - 0.5) * 0.7 + (fine[i] - 0.5) * 0.4 - pit * 0.1 - mark * 0.3;
      rough = 0.5 + (fine[i] - 0.5) * 0.3;
    }
    data[i * 4] = THREE.MathUtils.clamp(height, 0, 1) * 255;
    data[i * 4 + 1] = THREE.MathUtils.clamp(tone, 0, 1) * 255;
    data[i * 4 + 2] = THREE.MathUtils.clamp(rough, 0, 1) * 255;
    data[i * 4 + 3] = 255;
  }
  const t = new THREE.DataTexture(data, SIZE, SIZE);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}
