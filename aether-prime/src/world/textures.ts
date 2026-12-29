// Procedurele steentexturen voor vloer en platforms.
import * as THREE from 'three';

function canvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  return [c, c.getContext('2d')!];
}

function finish(c: HTMLCanvasElement): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

const shade = (h: number, s: number, l: number) => `hsl(${h} ${s}% ${l}%)`;

/** Ronde tempelvloer: ringen van stenen met voegen, scheurtjes en runen. */
export function floorTexture(): THREE.CanvasTexture {
  const size = 2048;
  const [c, g] = canvas(size);
  const mid = size / 2;
  g.fillStyle = shade(248, 30, 24);
  g.fillRect(0, 0, size, size);
  const ring = size / 2 / 17;
  for (let i = 16; i >= 0; i--) {
    const r1 = (i + 1) * ring;
    const count = Math.max(6, Math.round((i + 0.5) * 4.2));
    const off = Math.random() * Math.PI;
    for (let k = 0; k < count; k++) {
      const a0 = off + (k / count) * Math.PI * 2;
      const a1 = off + ((k + 1) / count) * Math.PI * 2;
      const light = 39 + Math.random() * 9 + (i % 4 === 0 ? -6 : 0);
      g.beginPath();
      g.arc(mid, mid, r1, a0, a1);
      g.arc(mid, mid, i * ring, a1, a0, true);
      g.closePath();
      g.fillStyle = shade(246 + Math.random() * 14, 27, light);
      g.fill();
      g.lineWidth = 5;
      g.strokeStyle = shade(250, 35, 22);
      g.stroke();
      // Lichte rand aan de binnenkant geeft de steen volume.
      g.beginPath();
      g.arc(mid, mid, i * ring + 6, a0 + 0.008, a1 - 0.008);
      g.lineWidth = 3;
      g.strokeStyle = shade(248, 35, light + 11);
      g.stroke();
    }
  }
  for (let i = 0; i < 2600; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    g.fillStyle = Math.random() < 0.5 ? 'rgba(20,10,50,0.22)' : 'rgba(215,205,255,0.13)';
    g.beginPath();
    g.ellipse(x, y, 2 + Math.random() * 5, 1 + Math.random() * 3, Math.random() * 3, 0, Math.PI * 2);
    g.fill();
  }
  g.strokeStyle = 'rgba(18,8,45,0.45)';
  g.lineWidth = 2.5;
  for (let i = 0; i < 90; i++) {
    let x = Math.random() * size;
    let y = Math.random() * size;
    g.beginPath();
    g.moveTo(x, y);
    for (let k = 0; k < 5; k++) g.lineTo((x += Math.random() * 40 - 20), (y += Math.random() * 40 - 20));
    g.stroke();
  }
  // Runencirkel rond het altaar.
  g.font = '900 54px serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = 'rgba(120,235,255,0.55)';
  const runes = 'ᚠᚢᚦᚨᚱᚲᚷᚹᚺᚾᛁᛃᛇᛈᛉᛊᛏᛒᛖᛗᛚᛜᛞᛟ';
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    g.save();
    g.translate(mid + Math.cos(a) * 233, mid + Math.sin(a) * 233);
    g.rotate(a + Math.PI / 2);
    g.fillText(runes[i % runes.length], 0, 0);
    g.restore();
  }
  return finish(c);
}

/** Herhaalbare tegels voor de platformbovenkanten. */
export function tileTexture(): THREE.CanvasTexture {
  const [c, g] = canvas(512);
  g.fillStyle = shade(250, 35, 26);
  g.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 4; y++) {
    for (let x = -1; x < 4; x++) {
      const px = x * 128 + (y % 2) * 64;
      const l = 46 + Math.random() * 9;
      for (const dx of [0, 512]) {
        g.fillStyle = shade(248, 26, l);
        g.fillRect(px + dx + 4, y * 128 + 4, 120, 120);
        g.fillStyle = shade(248, 34, l + 11);
        g.fillRect(px + dx + 4, y * 128 + 4, 120, 5);
        g.fillStyle = shade(250, 34, l - 9);
        g.fillRect(px + dx + 4, y * 128 + 118, 120, 6);
      }
    }
  }
  for (let i = 0; i < 260; i++) {
    g.fillStyle = Math.random() < 0.5 ? 'rgba(20,10,50,0.25)' : 'rgba(215,205,255,0.16)';
    g.fillRect(Math.random() * 512, Math.random() * 512, 2 + Math.random() * 6, 2 + Math.random() * 3);
  }
  const t = finish(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
