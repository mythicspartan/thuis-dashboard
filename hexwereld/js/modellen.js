// Low-poly vormen en de instanced pools waarin ze getekend worden.
const kl = h => new THREE.Color(h);
const deel = (g, c, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = [1, 1, 1]) => ({ g, c,
  m: new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(...s)) });
const box = (w, h, d, c, x, y, z, rx, ry, rz) => deel(new THREE.BoxGeometry(w, h, d).translate(0, h / 2, 0), c, x, y, z, rx, ry, rz);
const cil = (a, b, h, n, c, x, y, z, rx, ry, rz) => deel(new THREE.CylinderGeometry(a, b, h, n).translate(0, h / 2, 0), c, x, y, z, rx, ry, rz);
const bol = (r, c, x, y, z, s, d = 1) => deel(new THREE.IcosahedronGeometry(r, d), c, x, y, z, 0, 0, 0, s);
function dak(w, h, d, c, x, y, z, ry) {
  const v = new THREE.Shape([[-w / 2, 0], [w / 2, 0], [0, h]].map(p => new THREE.Vector2(...p)));
  return deel(new THREE.ExtrudeGeometry(v, { depth: d, bevelEnabled: false }).translate(0, 0, -d / 2), c, x, y, z, 0, ry);
}
// Voegt delen samen tot een geometrie met vlakke normalen en kleur per vlak.
function mk(...delen) {
  const pos = [], col = [];
  for (const { g, c, m } of delen) {
    const n = (g.index ? g.toNonIndexed() : g).applyMatrix4(m), p = n.attributes.position, k = kl(c);
    for (let i = 0; i < p.count; i++) { pos.push(p.getX(i), p.getY(i), p.getZ(i)); col.push(k.r, k.g, k.b); }
  }
  const u = new THREE.BufferGeometry();
  u.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  u.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  u.computeVertexNormals();
  return u;
}

const tijdU = { value: 0 };
const MAT = new THREE.MeshLambertMaterial({ vertexColors: true });
const MATblad = new THREE.MeshLambertMaterial({ vertexColors: true });
MATblad.onBeforeCompile = s => {
  s.uniforms.uT = tijdU;
  s.vertexShader = 'uniform float uT;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
    #ifdef USE_INSTANCING
    float zw = sin(uT * 1.3 + instanceMatrix[3].x * .9 + instanceMatrix[3].z * .6);
    transformed.x += zw * .035 * position.y * position.y;
    #endif`);
};
const MATwater = new THREE.MeshLambertMaterial({ vertexColors: true });
MATwater.onBeforeCompile = s => {
  s.uniforms.uT = tijdU;
  s.vertexShader = 'varying vec3 vW;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
    #ifdef USE_INSTANCING
    vW = (modelMatrix * instanceMatrix * vec4(position, 1.)).xyz;
    #endif`);
  s.fragmentShader = 'varying vec3 vW; uniform float uT;\n' + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
    float g1 = sin(vW.x * 2.6 + uT * .5 + sin(vW.z * 1.7)) * sin(vW.z * 5.2 - uT * .6 + sin(vW.x * 2.1) * 1.4);
    diffuseColor.rgb += smoothstep(.72, .8, g1) * .16;`);
};
// Oeverland: de kleur volgt per pixel uit 'veld', de afstand tot de waterlijn. Zo blijft elke oever vloeiend.
const MAToever = new THREE.MeshLambertMaterial({ vertexColors: true });
MAToever.onBeforeCompile = s => {
  s.vertexShader = 'attribute float veld; varying float vV;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vV = veld;');
  s.fragmentShader = 'varying float vV;\n' + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
    float w1 = fwidth(vV) + .0001; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.82, .67, .36), smoothstep(-w1, w1, vV - .008));
    diffuseColor.rgb *= 1. - .16 * smoothstep(.062 - w1, .062 + w1, vV);`);
};
const MATvlak = new THREE.MeshLambertMaterial(); MATvlak.onBeforeCompile = MATwater.onBeforeCompile;
const MATraam = new THREE.MeshBasicMaterial({ color: 0x3d5a63 });
const MATring = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .34, depthWrite: false });
const MATrook = new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, opacity: .55, depthWrite: false });
const MATwolk = new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, opacity: .5 });
const MATgloed = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,190,90,.9)'); g.addColorStop(1, 'rgba(255,150,60,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  return new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
})();

const scene = new THREE.Scene();
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _p = new THREE.Vector3(), _s = new THREE.Vector3();
// Een pool bewaart alle exemplaren in M (standen) en C (kleuren). Alleen wat binnen
// zicht ligt gaat naar de grafische kaart, zodat een eindeloze wereld licht blijft.
class Pool {
  constructor(geo, mat = MAT, { werpt = true, vangt = true, orde = 0, klein = false } = {}) {
    this.geo = geo; this.mat = mat; this.o = { werpt, vangt, orde }; this.klein = klein; this.vrij = []; this.n = 0; this.vuil = true;
    this.M = new Float32Array(0); this.C = new Float32Array(0); this.maak(64); Pool.alle.push(this);
  }
  maak(cap) {
    if (this.mesh) { scene.remove(this.mesh); this.mesh.dispose(); }
    const M = new Float32Array(cap * 16), C = new Float32Array(cap * 3); M.set(this.M); C.set(this.C); this.M = M; this.C = C;
    const m = this.mesh = new THREE.InstancedMesh(this.geo, this.mat, cap);
    m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3);
    m.count = 0; m.frustumCulled = false; m.castShadow = this.o.werpt; m.receiveShadow = this.o.vangt; m.renderOrder = this.o.orde;
    this.cap = cap; this.vuil = true; scene.add(m);
  }
  nieuw() { if (this.vrij.length) return this.vrij.pop(); if (this.n >= this.cap) this.maak(this.cap * 2); return this.n++; }
  weg(id) { this.M.fill(0, id * 16, id * 16 + 16); this.vuil = true; this.vrij.push(id); }
  vul(x, z, r) {
    const { M, C, mesh } = this, A = mesh.instanceMatrix.array, K = mesh.instanceColor.array, rr = r * r; let u = 0;
    for (let i = 0, o = 0; i < this.n; i++, o += 16) {
      if (!M[o + 15]) continue;
      const dx = M[o + 12] - x, dz = M[o + 14] - z; if (dx * dx + dz * dz > rr) continue;
      for (let j = 0, p = u * 16; j < 16; j++) A[p + j] = M[o + j];
      K[u * 3] = C[i * 3]; K[u * 3 + 1] = C[i * 3 + 1]; K[u * 3 + 2] = C[i * 3 + 2]; u++;
    }
    mesh.count = u; this.vuil = false;
    for (const [a, l] of [[mesh.instanceMatrix, 16], [mesh.instanceColor, 3]]) { a.clearUpdateRanges(); a.addUpdateRange(0, u * l); a.needsUpdate = true; }
  }
}
Pool.alle = [];
const beeldveld = { x: 0, z: 0, r: 0 };
function vulPools(x, z, afstand) {
  const r = afstand * 1.25 + 6, v = beeldveld, ver = Math.hypot(x - v.x, z - v.z) > 1.5 || Math.abs(r - v.r) > 1;
  if (ver) { v.x = x; v.z = z; v.r = r; }
  // Grassprietjes en bloemen vallen op grote afstand niet meer op.
  for (const p of Pool.alle) if (ver || p.vuil) p.vul(v.x, v.z, p.klein ? Math.min(v.r, 26) : v.r);
}
// Een slot is een geplaatst onderdeel; zet() werkt de stand bij (f = groeifactor, dy = hoogteverschuiving).
function zet(s, f = 1, dy = 0) {
  _m.compose(_p.set(s.x, s.y + dy, s.z), _q.setFromEuler(_e.set(s.rx || 0, s.ry || 0, 0)), _s.set((s.sx ?? s.s ?? 1) * f, (s.sy ?? s.s ?? 1) * f, (s.sz ?? s.s ?? 1) * f));
  _m.toArray(s.pool.M, s.id * 16); s.pool.vuil = true;
}
function plaats(pool, x, y, z, o = {}) {
  const s = { pool, id: pool.nieuw(), x, y, z, ...o };
  zet(s); verf(s, o.c ?? 0xffffff);
  return s;
}
const _c = new THREE.Color();
function verf(s, c) { (c.isColor ? c : _c.set(c)).toArray(s.pool.C, s.id * 3); s.pool.vuil = true; }

const hx = (a, b, h, c, y) => cil(a, b, h, 6, c, 0, y, 0);
function wig() { // een zesde deel van een tegel, richting +x
  const v = new THREE.Shape([[0, 0], [.836, -.483], [.836, .483]].map(p => new THREE.Vector2(...p)));
  return mk(deel(new THREE.ShapeGeometry(v).rotateX(-Math.PI / 2), 0xffffff));
}
function bergtop(sneeuw) {
  const g = new THREE.ConeGeometry(1, 1, 8, 4).translate(0, .5, 0).toNonIndexed(), p = g.attributes.position, k = [];
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), h = Math.sin(x * 12.3 + y * 31.1 + z * 7.7);
    if (y > .01 && y < .99) p.setXYZ(i, x * (1 + h * .2), y + h * .05, z * (1 - h * .17));
  }
  for (let i = 0; i < p.count; i += 3) {
    const y = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3;
    const c = kl(y > .56 && sneeuw ? 0xffffff : y > .3 ? 0xa7a9a2 : y > .12 ? 0x8f968a : 0x86a067);
    for (let j = 0; j < 3; j++) k.push(c.r, c.g, c.b);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(k, 3)); g.deleteAttribute('uv'); g.computeVertexNormals();
  return g;
}
const HOUT = 0x8a5a3b, LICHTHOUT = 0xc28f5c, MUUR = 0xf6ead2, STEEN = 0xa9aca6, STRO = 0xe3bd62, ZONGEEL = 0xffd65c, ROOD = 0xd4573f;
const halm = [[-.05, -.04], [.05, -.02], [0, .05], [-.06, .05], [.07, .06]];

const P = {
  plak: new Pool(mk(hx(.965, 1, .03, 0xffffff, -.03), hx(1, 1, .13, 0xf0f0f0, -.16)), MAT, { werpt: false }),
  aarde: new Pool(mk(hx(1, .84, .42, 0xa87850, -.58), hx(.84, .3, .5, 0x8d6748, -1.08)), MAT, { werpt: false, vangt: false }),
  water: new Pool(new THREE.CircleGeometry(1.004, 6, Math.PI / 6).rotateX(-Math.PI / 2).translate(0, -.08, 0), MATvlak, { werpt: false }),
  den: new Pool(mk(cil(.035, .05, .22, 5, HOUT, 0, 0, 0), cil(0, .25, .36, 7, 0x3f8a55, 0, .16, 0), cil(0, .2, .32, 7, 0x4c9a5e, 0, .36, 0), cil(0, .14, .28, 7, 0x5daa69, 0, .56, 0)), MATblad),
  eik: new Pool(mk(cil(.035, .055, .32, 5, HOUT, 0, 0, 0), bol(.22, 0x6cb04f, 0, .5, 0, [1, .95, 1]), bol(.15, 0x7fc15b, .13, .42, .08), bol(.14, 0x5ea348, -.13, .44, -.04)), MATblad),
  berk: new Pool(mk(cil(.022, .032, .42, 5, 0xf1eee4, 0, 0, 0), bol(.16, 0xb5cf58, 0, .56, 0, [1, 1.35, 1])), MATblad),
  stronk: new Pool(mk(cil(.045, .055, .07, 6, LICHTHOUT, 0, 0, 0))),
  pol: new Pool(mk(cil(0, .018, .11, 3, 0x7fb84c, 0, 0, 0, 0, 0, .25), cil(0, .018, .14, 3, 0x8cc557, .02, 0, .01), cil(0, .018, .1, 3, 0x74ad45, .03, 0, -.01, .2, 0, -.3)), MATblad, { werpt: false, klein: true }),
  bloem: new Pool(mk(cil(.008, .008, .11, 3, 0x5c9a44, 0, 0, 0), bol(.034, 0xffffff, 0, .12, 0, [1, .6, 1], 0)), MATblad, { werpt: false, klein: true }),
  perk: new Pool(mk(...[[0, 0, .07], [.1, .03, .055], [-.09, .05, .06], [.03, -.1, .055], [-.05, -.08, .045], [.06, .11, .05]].map(([x, z, r]) => bol(r, 0xffffff, x, .035, z, [1.1, .85, 1.1], 0))), MATblad, { werpt: false }),
  bloesem: new Pool(mk(cil(.03, .05, .34, 5, 0x7a4e3c, 0, 0, 0), bol(.21, 0xff9cc4, 0, .5, 0, [1.05, .85, 1.05]), bol(.15, 0xffc0da, .14, .43, .07), bol(.14, 0xf585b2, -.14, .45, -.05)), MATblad),
  sneeuwden: new Pool(mk(cil(.035, .05, .2, 5, HOUT, 0, 0, 0), cil(0, .25, .34, 7, 0x5f9c86, 0, .14, 0), cil(0, .19, .2, 7, 0xffffff, 0, .29, 0), cil(0, .2, .3, 7, 0x6fab93, 0, .34, 0), cil(0, .145, .18, 7, 0xffffff, 0, .47, 0), cil(0, .14, .26, 7, 0xffffff, 0, .54, 0)), MATblad),
  sneeuwpop: new Pool(mk(bol(.13, 0xffffff, 0, .1, 0), bol(.095, 0xffffff, 0, .27, 0), bol(.07, 0xffffff, 0, .4, 0), cil(0, .016, .08, 4, 0xf08a35, 0, .4, .06, 1.57), cil(.05, .055, .07, 7, 0x3b4650, 0, .45, 0), cil(.085, .085, .012, 7, 0x3b4650, 0, .45, 0), cil(.075, .08, .03, 7, 0xd4573f, 0, .32, 0), bol(.01, 0x24303a, .025, .425, .06, [1, 1, 1], 0), bol(.01, 0x24303a, -.025, .425, .06, [1, 1, 1], 0), cil(.006, .008, .16, 3, HOUT, .08, .28, 0, 0, 0, -1), cil(.006, .008, .16, 3, HOUT, -.08, .28, 0, 0, 0, 1))),
  cactus: new Pool(mk(cil(.055, .06, .42, 7, 0x4f9a5c, 0, 0, 0), bol(.055, 0x4f9a5c, 0, .42, 0), cil(.035, .035, .1, 6, 0x5aa768, .05, .2, 0, 0, 0, -1.57), cil(.035, .035, .16, 6, 0x5aa768, .14, .19, 0), bol(.035, 0x5aa768, .14, .35, 0), cil(.03, .03, .09, 6, 0x5aa768, -.05, .13, 0, 0, 0, 1.57), cil(.03, .03, .12, 6, 0x5aa768, -.13, .12, 0), bol(.03, 0xff8fb1, 0, .48, 0, [1, .7, 1], 0))),
  ...Object.fromEntries([0xd4573f, 0x3f7f9c, 0xe0913f].map((c, i) => ['huisje' + i, new Pool(mk(box(.25, .19 + i * .03, .2, [0xfaf0dc, 0xf1e3cf, 0xfdf6e8][i], 0, 0, 0), dak(.32, .15, .26, c, 0, .19 + i * .03, 0, Math.PI / 2), box(.06, .11, .012, 0x6d4630, -.05, 0, .1), box(.05, .05, .012, 0xffe27a, .06, .07, .1), box(.04, .12, .04, 0xa86f55, .07, .24 + i * .03, -.04)))])),
  lantaarn: new Pool(mk(cil(.012, .018, .26, 5, 0x3b4650, 0, 0, 0), bol(.032, 0xffe27a, 0, .28, 0), cil(0, .04, .03, 6, 0x3b4650, 0, .3, 0))),
  fontein: new Pool(mk(cil(.2, .22, .07, 9, 0xb9b6ab, 0, 0, 0), cil(.17, .17, .01, 9, 0x6fcbdc, 0, .065, 0), cil(.03, .045, .17, 7, 0xc9c6bb, 0, .06, 0), cil(.09, .04, .035, 8, 0xc9c6bb, 0, .2, 0), cil(.005, .025, .1, 5, 0xd9f5f7, 0, .23, 0))),
  kei: new Pool(mk(bol(.09, STEEN, 0, .03, 0, [1.2, .8, 1], 0))),
  riet: new Pool(mk(cil(.008, .01, .3, 3, 0x7ba548, 0, 0, 0), cil(.018, .018, .08, 5, HOUT, 0, .26, 0), cil(.006, .01, .24, 3, 0x8db454, .05, 0, .02, 0, 0, -.12)), MATblad, { werpt: false }),
  lelie: new Pool(mk(cil(.085, .085, .012, 7, 0x5fa758, 0, 0, 0), bol(.026, 0xffd9e8, .02, .03, 0, [1, 1, 1], 0)), MAT, { werpt: false, klein: true }),
  voor: new Pool(mk(box(1, .035, .13, 0xffffff, 0, 0, 0)), MAT, { werpt: false }),
  graan: new Pool(mk(...halm.flatMap(([x, z]) => [cil(.008, .01, .2, 3, 0xffffff, x, 0, z), cil(.004, .022, .1, 4, 0xffffff, x, .18, z)])), MATblad, { werpt: false }),
  wig: new Pool(wig(), MAT, { werpt: false }),
  mesa: new Pool(mk(cil(.92, 1, .28, 9, 0xb98a68, 0, 0, 0), cil(.8, .9, .2, 9, 0xd3a57c, 0, .28, 0), cil(.76, .8, .3, 9, 0xb98a68, 0, .48, 0), cil(.68, .76, .16, 9, 0xd9b08a, 0, .78, 0), cil(.66, .69, .06, 9, 0x94bd62, 0, .94, 0))),
  kap: new Pool(mk(cil(.93, 1, 1, 9, 0xffffff, 0, 0, 0))),
  spits: new Pool(mk(cil(.25, 1, .6, 5, 0x9a9c98, 0, 0, 0), cil(0, .25, .4, 5, 0xb6b8b2, 0, .6, 0))),
  heuvel: new Pool(mk(bol(1, 0xffffff, 0, 0, 0, [1, .55, 1]))),
  struik: new Pool(mk(bol(.1, 0x6cb04f, 0, .06, 0, [1.1, .85, 1]), bol(.075, 0x84c25e, .09, .05, .04), bol(.02, 0xff7a8a, .02, .14, .05, [1, 1, 1], 0), bol(.02, 0xff7a8a, -.06, .11, .04, [1, 1, 1], 0)), MATblad),
  top: new Pool(bergtop(false)), sneeuwtop: new Pool(bergtop(true)),
  val: new Pool(mk(box(1, .05, 1, 0xd9f5f7, 0, 0, 0)), MATwater, { werpt: false }),
  korf: new Pool(mk(cil(.012, .012, .14, 4, HOUT, -.06, 0, 0), cil(.012, .012, .14, 4, HOUT, .06, 0, 0), bol(.12, STRO, 0, .23, 0, [1, 1.1, 1]), bol(.028, 0x4a3524, 0, .2, .11))),
  pad: new Pool(mk(box(.13, .012, 1, 0xffffff, 0, 0, 0)), MAT, { werpt: false }),
  plank: new Pool(mk(box(.26, .03, .1, LICHTHOUT, 0, 0, 0))),
  steiger: new Pool(mk(...[[-.4, -.5], [.4, -.5], [-.4, .15], [.4, .15]].map(([x, z]) => cil(.016, .016, .62, 4, LICHTHOUT, x, 0, z)), box(.84, .025, .025, LICHTHOUT, 0, .42, .15), box(.84, .025, .025, LICHTHOUT, 0, .42, -.5), box(.3, .05, .1, HOUT, .5, 0, .35))),
  schelp: new Pool(mk(cil(.01, .035, .02, 5, 0xffffff, 0, 0, 0)), MAT, { werpt: false, klein: true }),
  palm: new Pool(mk(cil(.025, .035, .3, 5, 0xb08250, 0, 0, 0, 0, 0, -.18), cil(.018, .025, .3, 5, 0xb98c58, .054, .29, 0, 0, 0, -.34),
    ...[0, 1, 2, 3, 4, 5].flatMap(i => { const a = i * 1.047, c = i % 2 ? 0x55a653 : 0x6abb5c; return [deel(new THREE.BoxGeometry(.075, .012, .2).translate(0, 0, .1), c, .15, .575, 0, -.12, a), deel(new THREE.BoxGeometry(.055, .012, .17).translate(0, 0, .08), c, .15 + Math.sin(a) * .19, .597, Math.cos(a) * .19, .6, a)]; }),
    bol(.025, HOUT, .13, .55, .03), bol(.025, HOUT, .17, .55, -.02)), MATblad),
  parasol: new Pool(mk(cil(.008, .008, .3, 4, MUUR, 0, 0, 0), cil(.02, .17, .08, 8, 0xff7a5c, 0, .26, 0), box(.12, .012, .26, 0x3f86a8, .2, 0, .05), box(.12, .014, .06, MUUR, .2, 0, -.05))),
  popje: new Pool(mk(cil(.012, .012, .42, 4, HOUT, 0, 0, 0), cil(.01, .01, .34, 4, HOUT, .17, .27, 0, 0, 0, Math.PI / 2), cil(.04, .08, .16, 6, 0x3f86a8, 0, .16, 0), bol(.05, STRO, 0, .38, 0), cil(0, .075, .09, 7, HOUT, 0, .41, 0))),
  goud: new Pool(new THREE.RingGeometry(.955, 1.0, 6, 1, Math.PI / 6).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffd65c }), { werpt: false, vangt: false }),
  kans: new Pool(new THREE.RingGeometry(.78, .9, 6, 1, Math.PI / 6).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffcf3f }), { werpt: false, vangt: false }),
  ring: new Pool(new THREE.RingGeometry(.84, .9, 6, 1, Math.PI / 6).rotateX(-Math.PI / 2), MATring, { werpt: false, vangt: false }),
  gloed: new Pool(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), MATgloed, { werpt: false, vangt: false, orde: 2 }),
  rook: new Pool(new THREE.IcosahedronGeometry(.07, 1), MATrook, { werpt: false, vangt: false }),
  wolk: new Pool(mk(bol(1, 0xffffff, 0, 0, 0, [1.7, .5, 1]), bol(.8, 0xffffff, 1.2, -.05, .3, [1.3, .45, 1]), bol(.8, 0xffffff, -1.2, -.05, -.1, [1.3, .4, 1])), MATwolk, { werpt: false, vangt: false }),
};

// Gebouwen staan achter op de tegel (z ~ -0.18), met de deur naar +z.
// ramen: [x, y, z, breedte, hoogte, draaiing]; rook: schoorsteenpunt; gloed: lichtvlek in de nacht
const GEBOUW = {
  kamp: { delen: [dak(.56, .46, .5, 0xe9d7ae, -.24, 0, -.24, .35), dak(.2, .3, .012, 0x6f4d38, -.15, 0, .008, .35),
      box(.34, .09, .1, HOUT, .38, 0, -.3), box(.34, .09, .1, LICHTHOUT, .38, .09, -.3),
      ...[0, 1, 2, 3, 4, 5].map(i => bol(.045, STEEN, .28 + Math.cos(i * 1.05) * .13, .02, .12 + Math.sin(i * 1.05) * .13, [1, .8, 1], 0)),
      cil(.02, .02, .18, 4, HOUT, .2, .02, .12, 0, 0, -1.3), cil(.02, .02, .18, 4, HOUT, .28, .02, .2, -1.3)],
    ramen: [], rook: [.28, .2, .12], vuur: [.28, .03, .12], gloed: [.28, .12, 1.7], bewoners: 2 },
  hut: { delen: [box(.52, .3, .44, 0xb98455, 0, 0, -.18), box(.54, .04, .46, 0x9a6a43, 0, .1, -.18), box(.54, .04, .46, 0x9a6a43, 0, .22, -.18),
      dak(.7, .32, .58, STRO, 0, .29, -.18), box(.12, .2, .02, 0x6d4630, -.08, 0, .045), box(.09, .24, .09, STEEN, .17, .38, -.3)],
    ramen: [[.12, .13, .05, .1, .1, 0], [.265, .12, -.18, .12, .1, 1]], rook: [.17, .66, -.3], gloed: [0, .15, 1.5] },
  huis: { delen: [box(.66, .12, .48, STEEN, 0, 0, -.2), box(.64, .34, .46, MUUR, 0, .12, -.2), box(.04, .34, .02, HOUT, -.3, .12, .035), box(.04, .34, .02, HOUT, .3, .12, .035), box(.64, .035, .02, HOUT, 0, .43, .035),
      dak(.6, .36, .76, ROOD, 0, .45, -.2, Math.PI / 2), box(.13, .24, .02, 0x3f6f78, 0, .02, .045), box(.16, .05, .1, STEEN, 0, 0, .09), box(.1, .3, .1, STEEN, -.2, .62, -.28)],
    ramen: [[-.19, .24, .035, .11, .13, 0], [.19, .24, .035, .11, .13, 0], [.325, .24, -.2, .13, .13, 1]], rook: [-.2, .96, -.28], gloed: [0, .15, 1.8] },
  boerderij: { delen: [box(.6, .32, .5, 0xc9513d, .02, 0, -.2), box(.02, .32, .52, MUUR, -.28, 0, -.2), box(.02, .32, .52, MUUR, .32, 0, -.2),
      dak(.72, .3, .6, 0x6b5a55, .02, .32, -.2), box(.24, .24, .02, MUUR, .02, 0, .055), box(.02, .3, .024, 0xc9513d, .02, .01, .058, 0, 0, .75), box(.02, .3, .024, 0xc9513d, .12, 0, .056, 0, 0, -.0),
      cil(.09, .09, .12, 8, STRO, -.42, .09, .06, Math.PI / 2), cil(.09, .09, .12, 8, STRO, -.42, .09, -.12, Math.PI / 2), cil(.1, .1, .5, 8, 0xd9dcd2, .46, 0, -.38), cil(0, .12, .12, 8, 0x6b5a55, .46, .5, -.38)],
    ramen: [[.02, .4, .105, .1, .1, 0]], gloed: [0, .15, 1.5] },
  put: { delen: [cil(.18, .2, .18, 9, STEEN, 0, 0, -.12), cil(.13, .13, .01, 9, 0x4fb9cf, 0, .178, -.12), cil(.016, .016, .44, 4, HOUT, -.17, 0, -.12), cil(.016, .016, .44, 4, HOUT, .17, 0, -.12), dak(.3, .15, .5, ROOD, 0, .42, -.12, Math.PI / 2), cil(.014, .014, .34, 4, LICHTHOUT, .17, .36, -.12, 0, 0, Math.PI / 2), cil(.035, .03, .06, 6, HOUT, .02, .24, -.12)], ramen: [] },
  hooiberg: { delen: [cil(.2, .26, .26, 9, STRO, -.12, 0, -.2), cil(0, .25, .24, 9, 0xd3a94c, -.12, .24, -.2), cil(.012, .012, .62, 4, HOUT, -.12, 0, -.2), cil(.1, .1, .16, 9, STRO, .28, .1, -.06, 0, .4, Math.PI / 2), box(.5, .03, .03, LICHTHOUT, .22, .12, -.48), cil(.018, .018, .18, 4, LICHTHOUT, 0, 0, -.47), cil(.018, .018, .18, 4, LICHTHOUT, .44, 0, -.47)], ramen: [] },
  oven: { delen: [box(.5, .14, .4, STEEN, 0, 0, -.18), bol(.22, 0xd98e63, 0, .14, -.18, [1, .95, .85]), box(.1, .3, .1, 0xb8704a, .06, .24, -.26), box(.36, .03, .16, LICHTHOUT, -.1, .16, .2), cil(.015, .015, .17, 4, HOUT, -.25, 0, .2), cil(.015, .015, .17, 4, HOUT, .05, 0, .2), bol(.04, 0xc98644, -.18, .21, .2, [1.4, .8, 1]), bol(.04, 0xc98644, -.05, .21, .21, [1.4, .8, 1])], ramen: [[0, .15, .015, .13, .1, 0]], rook: [.06, .58, -.26], gloed: [0, .2, 1.2] },
  molen: { delen: [cil(.27, .31, .16, 8, STEEN, 0, 0, -.22), cil(.18, .27, .6, 8, MUUR, 0, .16, -.22), cil(.03, .23, .24, 8, 0x4a6d73, 0, .76, -.22), box(.13, .22, .04, 0x6d4630, 0, 0, .06), cil(.025, .025, .22, 5, HOUT, 0, .8, -.12, Math.PI / 2)], ramen: [[0, .42, .0, .09, .11, 0]], wieken: [0, .8, .11], gloed: [0, .15, 1.4] },
};
for (const g of Object.values(GEBOUW)) {
  g.pool = new Pool(mk(...g.delen));
  if (g.ramen.length) g.raam = new Pool(mk(...g.ramen.map(([x, y, z, w, h, zij]) => box(zij ? .02 : w, h, zij ? w : .02, 0xffffff, x, y, z))), MATraam, { werpt: false, vangt: false });
}
// Blikvangers van de supertegels, midden op de tegel
const SUPER = {
  weide: { delen: [cil(.1, .17, .5, 7, HOUT, 0, 0, 0), cil(.05, .07, .35, 5, HOUT, .05, .38, 0, 0, 0, -.8), cil(.05, .07, .35, 5, HOUT, -.05, .38, 0, 0, 0, .8), bol(.42, 0x6cb04f, 0, .92, 0, [1, .8, 1]), bol(.3, 0x7fc15b, .36, .8, .1), bol(.3, 0x5ea348, -.36, .78, .04), bol(.27, 0x8ccc62, .05, .85, .32), bol(.27, 0x5ea348, 0, .85, -.32), box(.3, .02, .09, LICHTHOUT, .1, .1, .34), box(.02, .1, .08, HOUT, 0, 0, .34), box(.02, .1, .08, HOUT, .2, 0, .34)] },
  bos: { delen: [cil(.13, .2, .8, 7, HOUT, 0, 0, 0), cil(.36, .36, .04, 8, LICHTHOUT, 0, .5, 0), box(.34, .26, .28, 0xc28f5c, 0, .54, .06), dak(.44, .2, .4, ROOD, 0, .8, .06), box(.09, .15, .02, 0x6d4630, -.07, .54, .205), box(.08, .08, .02, 0xffe27a, .08, .62, .205), ...[0, 1, 2, 3, 4].map(i => box(.13, .015, .02, HOUT, -.07, .06 + i * .1, .35)), box(.015, .52, .015, HOUT, -.13, 0, .35), box(.015, .52, .015, HOUT, -.01, 0, .35), cil(.09, .12, .5, 6, HOUT, 0, .8, -.12), bol(.36, 0x4c9a5e, 0, 1.35, -.12, [1.15, .8, 1.1]), bol(.25, 0x5daa69, .3, 1.15, -.12), bol(.25, 0x3f8a55, -.3, 1.15, -.16)] },
  bloemen: { delen: [0xe2604a, 0xf59a45, 0xffd95a, 0x6fc26a, 0x55a8dc, 0x8f74cc].map((c, i) => deel(new THREE.TorusGeometry(.68 - i * .045, .026, 5, 18, Math.PI), c, 0, 0, 0)) },
  rivier: { delen: [...[-3, -2, -1, 0, 1, 2, 3].map(i => box(.2, .07, .28, i % 2 ? STEEN : 0xbcbfb8, i * .175, .23 - i * i * .023, 0, 0, 0, -i * .13)), ...[-3, -2, -1, 0, 1, 2, 3].flatMap(i => [-.13, .13].map(z => box(.15, .07, .04, 0xc9ccc4, i * .175, .3 - i * i * .023, z, 0, 0, -i * .13))), box(.12, .2, .28, STEEN, -.36, 0, 0), box(.12, .2, .28, STEEN, .36, 0, 0)] },
  strand: { delen: [cil(.32, .38, .1, 9, STEEN, 0, 0, 0), ...[0, 1, 2, 3, 4].map(i => cil(.2 - i * .02, .22 - i * .02, .2, 10, i % 2 ? 0xe2604a : 0xfffaf0, 0, .1 + i * .2, 0)), cil(.19, .16, .04, 10, 0x4a6d73, 0, 1.1, 0), cil(.08, .08, .14, 8, 0xffe27a, 0, 1.14, 0), cil(0, .14, .12, 10, 0xe2604a, 0, 1.28, 0), box(.09, .16, .03, 0x4a6d73, 0, .1, .215)], gloed: 2 },
  akker: { delen: [...[0, 1, 2, 3, 4, 5, 6, 7].map(i => bol(.24, i % 2 ? 0xf08a35 : 0xf59a45, Math.cos(i * .785) * .17, .27, Math.sin(i * .785) * .17, [.85, 1.12, .85])), cil(.03, .055, .16, 5, 0x5c9a44, 0, .5, 0, 0, 0, .25), box(.2, .012, .14, 0x6fb04c, .13, .52, .03, .1, .4, -.2), box(.1, .15, .02, 0x6d4630, 0, 0, .415), box(.07, .07, .03, 0xffe27a, .17, .2, .365, 0, .4)] },
  berg: { delen: [cil(.5, .82, .4, 9, 0x7d766f, 0, 0, 0), cil(.27, .5, .45, 9, 0x6b625e, 0, .4, 0), cil(.2, .27, .14, 9, 0x5a504e, 0, .85, 0), cil(.17, .17, .02, 9, 0xff9b3d, 0, .985, 0), box(.09, .5, .03, 0xff7a3c, .1, .46, .36, -.45, .25), box(.07, .3, .03, 0xffb04f, -.23, .6, .23, -.45, -.8)], rook: [0, 1.02, 0], gloed: 2.4 },
  sneeuw: { delen: [deel(new THREE.SphereGeometry(.42, 12, 5, 0, 6.283, 0, 1.571), 0xf7fbff, 0, 0, 0), ...[.13, .26].map(y => cil(Math.sqrt(.18 - y * y), Math.sqrt(.18 - y * y) + .008, .014, 12, 0xc3dcea, 0, y, 0)), cil(.18, .18, .26, 10, 0xeaf4fa, 0, 0, .3, Math.PI / 2), cil(.125, .125, .02, 10, 0x35566b, 0, 0, .555, Math.PI / 2), box(.09, .09, .01, 0xffe27a, 0, .015, .572), cil(.012, .012, .5, 4, HOUT, -.45, 0, .2), box(.16, .1, .01, ROOD, -.37, .38, .2)], gloed: 1.8 },
  woestijn: { delen: [deel(new THREE.TorusGeometry(.4, .13, 6, 10, Math.PI), 0xc4663f, 0, .22, 0, 0, 0, 0, [1, 1.35, 1.1]), cil(.15, .24, .3, 7, 0xb55a38, -.4, 0, 0), cil(.15, .24, .3, 7, 0xb55a38, .4, 0, 0), cil(.17, .16, .07, 7, 0xe0905c, -.4, .24, 0), cil(.17, .16, .07, 7, 0xe0905c, .4, .24, 0), bol(.14, 0xc4663f, .1, .04, .4, [1.3, .8, 1], 0), bol(.09, 0xd97f50, -.2, .03, .42, [1, .8, 1], 0)] },
  dorp: { delen: [box(.4, .05, .4, 0xb9b6ab, 0, 0, 0), box(.27, .85, .27, 0xf3e8d2, 0, .05, 0), box(.32, .04, .32, 0xb9b6ab, 0, .62, 0), ...[0, 1, 2, 3].map(i => cil(.075, .075, .012, 10, 0xffffff, Math.sin(i * 1.571) * .137, .765, Math.cos(i * 1.571) * .137, Math.PI / 2, i * 1.571)), ...[[-.1, -.1], [.1, -.1], [-.1, .1], [.1, .1]].map(([x, z]) => box(.045, .2, .045, 0xf3e8d2, x, .9, z)), bol(.075, ZONGEEL, 0, .98, 0, [1, 1.2, 1]), cil(0, .25, .36, 4, 0x3f7f9c, 0, 1.1, 0, 0, .785), bol(.03, ZONGEEL, 0, 1.48, 0), box(.1, .17, .02, 0x6d4630, 0, .05, .135), box(.06, .1, .02, 0xffe27a, 0, .36, .135)], gloed: 1.8 },
};
for (const g of Object.values(SUPER)) g.pool = new Pool(mk(...g.delen));
// Prestigeprojecten staan op het punt waar drie tegels samenkomen
const plein = c => cil(.8, .85, .05, 12, c, 0, 0, 0);
const toren = (x, z, h, r, c, d) => [cil(r, r * 1.12, h, 8, c, x, 0, z), cil(r * 1.2, r * 1.05, .06, 8, c, x, h, z), cil(0, r * 1.3, r * 2.2, 8, d, x, h + .06, z)];
const rondom = (n, r, f, a0 = 0) => Array.from({ length: n }, (_, i) => { const a = a0 + i / n * 6.283; return f(Math.cos(a) * r, Math.sin(a) * r, a, i); }).flat();
const PROJECT = {
  weide: { delen: [plein(0xc9c4b2), ...rondom(4, .52, (x, z) => toren(x, z, .55, .13, 0xe9e2d0, 0x3f6fa8), .785), ...[[0, .37, .74, .08], [0, -.37, .74, .08], [.37, 0, .08, .74], [-.37, 0, .08, .74]].map(([x, z, b, d]) => box(b, .34, d, 0xd9d0ba, x, .03, z)), box(.2, .24, .1, 0x6d4630, 0, .03, .375), box(.42, .62, .36, 0xf3ecdb, 0, .03, -.06), dak(.46, .24, .42, 0x3f6fa8, 0, .65, -.06), ...toren(.2, -.2, .95, .1, 0xf3ecdb, 0xd4573f), box(.012, .2, .012, HOUT, .2, 1.2, -.2), box(.14, .08, .01, ZONGEEL, .27, 1.31, -.2), ...[-.1, .1].map(x => box(.06, .1, .02, 0xffe27a, x, .36, .125))], gloed: 2.4 },
  bos: { delen: [plein(0x9aa08f), box(1, .08, 1, 0xb8b9ac, 0, .04, 0), box(.72, .3, .72, 0xe9d8b8, 0, .12, 0), ...[[.94, .42], [.74, .82], [.54, 1.2]].flatMap(([b, y]) => [cil(b * .3, b * .74, .16, 4, 0x2f6f5a, 0, y, 0, 0, .785), cil(b * .75, b * .75, .025, 4, 0xd4573f, 0, y - .02, 0, 0, .785)]), box(.52, .24, .52, 0xe9d8b8, 0, .56, 0), box(.36, .24, .36, 0xe9d8b8, 0, .95, 0), cil(.01, .03, .28, 6, ZONGEEL, 0, 1.34, 0), box(.18, .24, .02, 0x6d4630, 0, .12, .365), ...[-.26, .26].map(x => box(.1, .12, .02, 0xffe27a, x, .22, .365)), ...[-.42, .42].flatMap(x => [cil(.03, .04, .16, 6, STEEN, x, .05, .68), bol(.05, 0xffe27a, x, .25, .68), cil(0, .08, .06, 4, STEEN, x, .29, .68)])], gloed: 2.2 },
  bloemen: { delen: [plein(0xe9d6b8), cil(.6, .62, .22, 12, 0xf6f2e6, 0, .04, 0), deel(new THREE.SphereGeometry(.58, 12, 5, 0, 6.283, 0, 1.571), 0xbfeadf, 0, .26, 0), ...rondom(6, .575, (x, z, a) => box(.03, .2, .03, 0xffffff, x * 1.04, .06, z * 1.04, 0, -a)), deel(new THREE.TorusGeometry(.585, .016, 4, 16, Math.PI), 0xffffff, 0, .26, 0), deel(new THREE.TorusGeometry(.585, .016, 4, 16, Math.PI), 0xffffff, 0, .26, 0, 0, 1.047), deel(new THREE.TorusGeometry(.585, .016, 4, 16, Math.PI), 0xffffff, 0, .26, 0, 0, 2.094), cil(.12, .14, .1, 8, 0xffffff, 0, .82, 0), cil(0, .14, .12, 8, 0xff8fb1, 0, .92, 0), box(.24, .26, .14, 0xffffff, 0, .04, .62), box(.14, .2, .02, 0x4b9c78, 0, .05, .695), ...rondom(14, .76, (x, z, a, i) => bol(.06, [0xff8fb1, 0xffd95a, 0x9c8cf0, 0xffffff][i % 4], x, .09, z, [1, .8, 1], 0), .3)], gloed: 2 },
  water: { delen: [bol(.3, 0x8a5a3b, 0, .06, 0, [.8, .75, 2.3]), box(.4, .05, 1.15, 0xc28f5c, 0, .2, 0), box(.38, .2, .28, 0xa86f45, 0, .22, -.48), box(.4, .03, .3, ZONGEEL, 0, .41, -.48), cil(.012, .03, .4, 5, HOUT, 0, .22, .6, 1.1), ...[[.32, .95], [-.12, 1.15]].flatMap(([z, h]) => [cil(.022, .03, h, 6, HOUT, 0, .22, z), box(.62, .3, .02, 0xfff8e6, 0, .36, z + .05, -.08), box(.5, .26, .02, 0xfff8e6, 0, .72, z + .04, -.08), box(.2, .07, .01, 0xe2604a, .1, .2 + h, z)]), ...[-.3, 0, .3].flatMap(z => [box(.22, .03, .24, LICHTHOUT, .56, .06, z), cil(.025, .025, .22, 5, HOUT, .66, -.08, z)]), box(.14, .14, .14, 0xc28f5c, .56, .09, .3), bol(.05, 0xffe27a, 0, .5, -.6)], gloed: 1.8 },
  rivier: { delen: [plein(0xe4dfd0), cil(.68, .68, .035, 12, 0x4fb9cf, 0, .04, 0), cil(.36, .4, .16, 10, 0xf3efe2, 0, .04, 0), cil(.32, .32, .02, 10, 0x7fd3e2, 0, .19, 0), cil(.07, .1, .3, 8, 0xf3efe2, 0, .18, 0), cil(.2, .08, .08, 10, 0xf3efe2, 0, .46, 0), cil(.18, .18, .015, 10, 0x7fd3e2, 0, .535, 0), cil(.02, .05, .36, 6, 0xd9f5f7, 0, .54, 0), bol(.07, 0xd9f5f7, 0, .92, 0), ...rondom(6, .57, (x, z) => [cil(.035, .045, .46, 7, 0xf3efe2, x, .04, z), bol(.06, 0x55a8dc, x, .54, z)]), ...rondom(6, .28, (x, z) => bol(.035, 0xd9f5f7, x, .3, z), .5), deel(new THREE.TorusGeometry(.57, .025, 4, 24).rotateX(Math.PI / 2), 0xf3efe2, 0, .48, 0)], gloed: 2 },
  strand: { delen: [plein(0xe9c98f), ...[-.2, .2].flatMap(z => [cil(.03, .04, 1.02, 5, 0xffffff, -.4, .02, z, 0, 0, -.4), cil(.03, .04, 1.02, 5, 0xffffff, .4, .02, z, 0, 0, .4)]), cil(.045, .045, .5, 8, 0xe2604a, 0, .95, -.25, Math.PI / 2), box(.3, .2, .2, 0x3f86a8, .5, .05, .5), dak(.36, .12, .26, 0xffd95a, .5, .25, .5), ...rondom(8, .74, (x, z, a, i) => bol(.035, i % 2 ? 0xffe27a : 0xff8fb1, x, .1, z))], rad: [0, .95, 0], gloed: 2.2 },
  akker: { delen: [plein(0xd9b98a), ...[-.42, 0, .42].flatMap((x, i) => [dak(.44, .24, .92, [0xe2604a, 0xffd95a, 0x4b9c78][i], x, .42, -.12), ...[-.17, .17].flatMap(d => [-.52, -.12, .28].map(z => cil(.022, .022, .4, 5, 0xfffaf0, x + d, .03, z))), box(.36, .16, .7, 0xc28f5c, x, .04, -.12), ...[-.35, -.12, .1].map((z, j) => bol(.075, [0xf08a35, 0xe2604a, 0x6cb04f, 0xe3bd62][(i + j) % 4], x, .24, z, [1.3, .8, 1.2], 0))]), ...[-.45, .5].flatMap(x => [cil(.09, .09, .14, 8, STRO, x, .13, .58, 0, .5, Math.PI / 2)]), box(.24, .12, .16, 0xa86f45, 0, .08, .55), bol(.1, 0xf59a45, 0, .22, .55, [1.1, .7, .8], 0)], gloed: 2 },
  berg: { delen: [cil(.62, .82, .3, 9, 0x8f968a, 0, 0, 0), cil(.46, .48, .34, 12, 0xf6f2e6, 0, .3, 0), cil(.48, .48, .04, 12, 0x3f6f78, 0, .62, 0), deel(new THREE.SphereGeometry(.44, 12, 5, 0, 6.283, 0, 1.571), 0x5f8fae, 0, .65, 0), box(.13, .5, .1, 0x24394a, 0, .72, .3, -.55), cil(.055, .07, .5, 8, 0xe9e2d0, 0, .82, .2, .75), cil(.065, .065, .06, 8, ZONGEEL, 0, 1.17, .53, .75), box(.16, .2, .03, 0x6d4630, 0, .3, .465), ...[-.28, .28].map(x => box(.09, .1, .04, 0xffe27a, x, .42, .37, 0, x * 2)), ...toren(-.52, -.22, .5, .1, 0xf6f2e6, 0x3f6f78), ...[0, 1, 2].map(i => box(.24, .06, .09, STEEN, 0, .2 - i * .09, .6 + i * .09))], gloed: 2 },
};
const GEOrad = mk(deel(new THREE.TorusGeometry(.72, .022, 5, 24), 0xffffff, 0, 0, .1), deel(new THREE.TorusGeometry(.72, .022, 5, 24), 0xffffff, 0, 0, -.1), ...Array.from({ length: 8 }, (_, i) => { const a = i * Math.PI / 4; return [box(.02, .72, .02, 0xffd95a, 0, 0, .1, 0, 0, a), box(.02, .72, .02, 0xffd95a, 0, 0, -.1, 0, 0, a), bol(.085, [0xe2604a, 0x3f86a8, 0xffd95a, 0x4b9c78][i % 4], Math.cos(a) * .72, Math.sin(a) * .72, 0, [1, 1, 1.2])]; }).flat());
const GEOwiek = mk(...[0, 1, 2, 3].flatMap(i => { const a = i * Math.PI / 2; return [box(.025, .5, .02, HOUT, 0, 0, 0, 0, 0, a), box(.1, .36, .01, 0xfff8e6, -Math.sin(a) * .13 + Math.cos(a) * .055, Math.cos(a) * .13 + Math.sin(a) * .055, .012, 0, 0, a)]; }));
const GEOwaterrad = mk(...[-.09, .09].map(z => deel(new THREE.TorusGeometry(.4, .022, 5, 18), 0x8a5a3b, 0, 0, z)), ...Array.from({ length: 10 }, (_, i) => { const a = i * Math.PI / 5; return [deel(new THREE.BoxGeometry(.13, .02, .22), 0xc28f5c, Math.cos(a) * .4, Math.sin(a) * .4, 0, 0, 0, a), deel(new THREE.BoxGeometry(.4, .02, .03), 0xa86f45, Math.cos(a) * .2, Math.sin(a) * .2, 0, 0, 0, a)]; }).flat());
const GEOdraaimolen = mk(cil(.56, .56, .04, 14, 0xf3e8d2, 0, 0, 0), cil(.06, .06, .84, 8, ZONGEEL, 0, 0, 0), ...rondom(12, .3, (x, z, a, i) => deel(new THREE.CylinderGeometry(.04, .56, .26, 2, 1, false, 0, .5236).translate(0, .14, 0), i % 2 ? 0xfffaf0 : ROOD, 0, .82, 0, 0, a)), bol(.05, ZONGEEL, 0, 1.12, 0), ...rondom(6, .4, (x, z, a, i) => [cil(.008, .008, .84, 4, ZONGEEL, x, .02, z), bol(.075, [0xffffff, 0x8a5a3b, 0xff8fb1, 0x3f86a8, 0xffd95a, 0x4b9c78][i], x, .2 + i % 2 * .1, z, [.8, .8, .8]), deel(new THREE.BoxGeometry(.06, .1, .13), [0xffffff, 0x8a5a3b, 0xff8fb1, 0x3f86a8, 0xffd95a, 0x4b9c78][i], x + Math.sin(-a) * .09, .28 + i % 2 * .1, z + Math.cos(a) * -.09, 0, -a)]));
const zandtoren = (x, z, h, r) => [cil(r, r * 1.2, h, 9, 0xe8c27a, x, .04, z), ...rondom(5, r * .8, (a, b) => box(r * .45, r * .5, r * .45, 0xf0d08c, x + a, h + .03, z + b)), cil(0, r * .7, r * 1.6, 8, 0xdcb066, x, h + .04, z)];
const palm = (x, z, h) => [cil(.02, .035, h, 5, 0x9c6b43, x, .03, z), ...rondom(6, .13, (a, b, k) => box(.26, .015, .08, 0x4fae5f, x + a, h + .01, z + b, 0, -k, -.35))];
// Per soort een tweede project. rad = een draaiend deel: [x, y, z, vorm, schaal, snelheid, as]
const PROJECT2 = {
  weide: { delen: [plein(0xb7d67e), box(.26, .2, .26, 0xa86f45, 0, .2, 0), box(.3, .04, .3, 0xc28f5c, 0, .38, 0), ...[[-.12, -.12], [.12, -.12], [-.12, .12], [.12, .12]].map(([x, z]) => cil(.008, .008, .34, 4, HOUT, x, .4, z)), ...rondom(10, .2, (x, z, a, i) => bol(.31, i % 2 ? 0xfff4dc : 0xe2604a, x, 1.2, z, [1, 1.28, 1])), cil(.36, .15, .24, 10, ZONGEEL, 0, .7, 0), ...rondom(4, .62, (x, z) => [cil(.02, .025, .12, 5, HOUT, x, .04, z), box(.012, .012, .5, 0xe9d6a0, x * .62, .16, z * .62, -.25, Math.atan2(x, z))], .785), box(.3, .015, .22, 0xd4573f, .5, .05, .1), bol(.05, 0xf59a45, .5, .1, .1)], gloed: 1.6 },
  bos: { delen: [plein(0x8fbf67), bol(.4, 0xfbf7ee, 0, .4, 0, [1, 1, .9]), bol(.29, 0xfbf7ee, 0, .95, .06, [1.1, .95, .95]), ...[-1, 1].flatMap(k => [bol(.1, 0x2f3438, k * .24, 1.18, .02), bol(.075, 0x2f3438, k * .12, .98, .29, [.9, 1.15, .6]), bol(.025, 0xffffff, k * .11, 1, .33, [1, 1, 1], 0), bol(.15, 0x2f3438, k * .34, .54, .16, [.8, 1.5, .9]), bol(.17, 0x2f3438, k * .27, .13, .34, [1, .85, 1.3]), bol(.07, 0xd9b8a8, k * .27, .14, .54, [1, 1, .5])]), bol(.05, 0x2f3438, 0, .9, .345, [1.2, .8, .8]), cil(.02, .02, .5, 5, 0x6cb04f, .16, .5, .42, .3, 0, .7), ...[[-.62, -.3, 1.1], [-.5, -.48, 1.35], [.6, -.3, 1.25], [.48, -.5, 1], [-.68, .1, .8]].flatMap(([x, z, h]) => [cil(.028, .035, h, 6, 0x6cb04f, x, .03, z), ...[.4, .7, .95].map((u, i) => box(.2, .012, .06, 0x8ccc62, x + (i % 2 ? .08 : -.08), h * u, z, 0, i, i % 2 ? -.4 : .4))])], gloed: 1.4 },
  bloemen: { delen: [plein(0xead9b6), ...[[.72, 1], [.46, -1]].flatMap(([r, k]) => [box(r * 2, .24, .1, 0x5ea348, 0, .04, -r * .86 * k), box(.1, .24, r * 1.7, 0x6cb04f, -r, .04, 0), box(.1, .24, r * 1.7, 0x6cb04f, r, .04, 0), ...[-1, 1].map(q => box(r * .72, .24, .1, 0x5ea348, q * r * .64, .04, r * .86 * k))]), ...rondom(10, .74, (x, z, a, i) => bol(.05, [0xff6f9f, 0xffffff, 0xffd84f][i % 3], x, .3, z * .84)), cil(.05, .07, .4, 6, 0x7a4e3c, 0, .04, 0), bol(.25, 0xff9cc4, 0, .62, 0, [1.1, .8, 1.1]), bol(.17, 0xffc0da, .15, .54, .1), bol(.16, 0xf585b2, -.16, .55, -.06)], gloed: 1.4 },
  water: { delen: [...[[-.42, .2, .1], [.02, .27, .12]].map(([x, r, d]) => deel(new THREE.TorusGeometry(r, d, 7, 12, Math.PI), ROOD, x, 0, 0)), ...[[-.42, .2, .1], [.02, .27, .12]].flatMap(([x, r, d]) => [.6, 1.1, 1.57, 2.05, 2.55].map(a => cil(0, .045, .11, 4, ZONGEEL, x + Math.cos(a) * (r + d - .02), Math.sin(a) * (r + d - .02), 0, 0, 0, a - 1.571))), cil(.1, .14, .62, 8, ROOD, .52, -.05, 0, 0, 0, -.12), bol(.17, ROOD, .62, .66, 0, [1.25, .9, .9]), box(.22, .09, .18, 0xe57a5c, .78, .56, 0), ...[-.08, .08].flatMap(z => [bol(.045, 0xffffff, .69, .75, z), bol(.022, 0x24303a, .725, .76, z * 1.15), cil(0, .03, .2, 5, ZONGEEL, .54, .76, z, 0, 0, .5), cil(.004, .008, .2, 3, ZONGEEL, .86, .6, z, 0, 0, -1.2 )]), cil(0, .09, .3, 6, ROOD, -.74, -.04, 0, 0, 0, .5), box(.02, .16, .2, ZONGEEL, -.88, .16, 0, 0, 0, .5)], gloed: 1.4 },
  rivier: { delen: [plein(0xa9bd84), box(.62, .34, .46, 0xb9b6ab, 0, .03, -.3), box(.64, .26, .48, 0xf3e8d2, 0, .37, -.3), ...[-.3, 0, .3].map(x => box(.03, .26, .5, 0x8a5a3b, x, .37, -.3)), dak(.62, .32, .74, 0xa8553f, 0, .63, -.3, Math.PI / 2), box(.1, .3, .1, STEEN, .2, .8, -.38), box(.1, .18, .02, 0x6d4630, -.18, .03, -.06), ...[-.15, .15].map(x => box(.08, .08, .02, 0xffe27a, x, .45, -.05)), box(1.3, .03, .34, 0x4fb9cf, 0, .035, .32), ...[.12, .52].map(z => box(1.3, .07, .05, 0xe9d6a0, 0, .03, z)), cil(.03, .03, .42, 6, 0x6d4630, 0, .44, -.06, 1.571)], rad: [0, .44, .3, GEOwaterrad, 1, .5], gloed: 1.8 },
  strand: { delen: [plein(0xe9c98f), ...zandtoren(-.46, -.36, .5, .14), ...zandtoren(.46, -.36, .5, .14), ...zandtoren(-.46, .36, .38, .14), ...zandtoren(.46, .36, .38, .14), ...zandtoren(0, -.08, .85, .2), ...[-.36, .36].map(z => box(.8, .26, .1, 0xe3bb70, 0, .04, z)), ...[-.46, .46].map(x => box(.1, .26, .66, 0xe3bb70, x, .04, 0)), box(.17, .19, .02, 0x9c6b3a, 0, .04, .415), cil(.007, .007, .22, 4, HOUT, 0, 1.2, -.08), box(.14, .08, .01, 0x3f86a8, .07, 1.33, -.08), ...rondom(8, .77, (x, z, a, i) => bol(.035, i % 2 ? 0xffffff : 0xffb3a0, x, .06, z, [1, .6, 1], 0)), cil(.1, .07, .15, 8, 0xe2604a, .3, .04, .66), box(.03, .28, .03, HOUT, -.25, .04, .66, 0, 0, .3), box(.09, .12, .02, 0x3f86a8, -.25, .02, .66, 0, 0, .3)], gloed: 1.6 },
  akker: { delen: [plein(0xc9ab74), cil(.38, .46, .16, 8, 0x9c5f45, 0, .03, 0), cil(.24, .36, .82, 8, 0xf6ead2, 0, .19, 0), cil(.42, .42, .035, 8, 0x8a5a3b, 0, .4, 0), ...rondom(8, .4, (x, z) => box(.02, .1, .02, 0x8a5a3b, x, .43, z)), cil(.08, .27, .24, 8, 0x5b4636, 0, 1.01, 0), box(.12, .2, .02, 0x4b9c78, 0, .04, .44), ...[-.12, .12].map(x => box(.07, .08, .02, 0xffe27a, x, .62, .29)), ...[[-.6, .3], [.58, .36], [.66, -.05]].map(([x, z]) => cil(.1, .1, .15, 8, STRO, x, .12, z, 0, .5, 1.571))], rad: [0, 1.02, .36, GEOwiek, 1.45, .6], gloed: 2 },
  berg: { delen: [cil(.6, .82, .34, 8, 0x8f968a, 0, 0, 0), cil(.46, .62, .24, 7, 0xa3a89c, -.04, .32, -.06), box(.7, .3, .42, 0xfaf4e6, 0, .5, -.1), box(.78, .04, .5, 0xc4663f, 0, .8, -.1), dak(.5, .16, .76, 0xe0913f, 0, .83, -.1, Math.PI / 2), box(.3, .3, .26, 0xfaf4e6, 0, .9, -.12), dak(.36, .18, .4, 0xe0913f, 0, 1.2, -.12, Math.PI / 2), cil(.01, .03, .2, 6, ZONGEEL, 0, 1.36, -.12), ...[-.24, -.08, .08, .24].map(x => box(.07, .12, .02, 0xffe27a, x, .6, .115)), box(.09, .12, .02, 0xffe27a, 0, .97, .015), ...[0, 1, 2, 3].map(i => box(.24, .1, .1, 0xc9c6bb, 0, .4 - i * .1, .3 + i * .1)), ...rondom(8, .66, (x, z, a, i) => box(.07, .07, .01, [0x3f86a8, 0xffffff, 0xd4573f, 0x4b9c78, ZONGEEL][i % 5], x, .62 - .06 * (i % 2), z, 0, -a))], gloed: 2 },
};
Object.assign(PROJECT, {
  sneeuw: { delen: [plein(0xdcebf4), ...rondom(6, .55, (x, z, a, i) => [cil(.09, .13, .42 + i % 2 * .16, 6, 0xb5ddf0, x, .04, z), cil(0, .13, .32, 6, 0xe8f7ff, x, .46 + i % 2 * .16, z)]), cil(.27, .34, .6, 6, 0x9fd3ec, 0, .04, 0), cil(.17, .27, .32, 6, 0xc5e8f7, 0, .64, 0), cil(0, .2, .56, 6, 0xf2fbff, 0, .96, 0), ...rondom(6, .42, (x, z, a) => cil(0, .06, .3, 4, 0x86c4e4, x, .04, z, .3 * Math.sin(a), 0, -.3 * Math.cos(a)), .5), box(.16, .26, .03, 0x4f8fb5, 0, .04, .3), box(.08, .12, .03, 0xfff0b0, 0, .42, .27), bol(.05, 0xffffff, 0, 1.52, 0, [1, 1, 1], 0)], gloed: 2 },
  woestijn: { delen: [plein(0xe0a868), ...[0, 1, 2, 3, 4].map(i => cil(.78 - i * .15, .84 - i * .15, .17, 4, i % 2 ? 0xe9b978 : 0xdda562, 0, .03 + i * .17, -.08, 0, .785)), cil(0, .2, .26, 4, ZONGEEL, 0, .88, -.08, 0, .785), box(.18, .22, .1, 0x8a5a3b, 0, .03, .5), box(.26, .05, .14, 0xf0c98c, 0, .25, .5), ...[-.24, .24].flatMap(x => [cil(.035, .05, .4, 4, 0xe9b978, x, .03, .66, 0, .785), cil(0, .05, .07, 4, ZONGEEL, x, .43, .66, 0, .785)])], gloed: 1.8 },
  dorp: { delen: [plein(0xc9c0ab), box(.94, .4, .44, 0xf6ead2, 0, .04, -.14), box(1, .04, .5, 0xb9b6ab, 0, .44, -.14), dak(.5, .24, .98, 0x3f7f9c, 0, .48, -.14, Math.PI / 2), box(.26, .86, .26, 0xfdf6e8, 0, .04, .02), box(.31, .04, .31, 0xb9b6ab, 0, .9, .02), cil(0, .22, .34, 4, 0xd4573f, 0, .94, .02, 0, .785), cil(.09, .09, .014, 12, 0xffffff, 0, .74, .15, 1.571), box(.012, .06, .01, 0x24303a, 0, .74, .167), box(.045, .012, .01, 0x24303a, .018, .74, .167), box(.12, .2, .02, 0x6d4630, 0, .04, .155), ...[-.38, -.24, .24, .38].map(x => box(.08, .12, .02, 0xffe27a, x, .18, .085)), ...[-.42, .42].flatMap(x => [cil(.01, .012, .6, 4, 0x3b4650, x, .04, .42), box(.16, .1, .01, x < 0 ? ZONGEEL : 0xd4573f, x + .08, .52, .42)]), ...[-.2, .2].flatMap(x => [cil(.012, .016, .24, 5, 0x3b4650, x, .04, .56), bol(.035, 0xffe27a, x, .3, .56)])], gloed: 2.2 },
});
Object.assign(PROJECT2, {
  sneeuw: { delen: [plein(0xeef5f9), box(.6, .16, .44, 0x9c9a92, 0, .03, -.12), box(.58, .28, .42, 0xa86f45, 0, .19, -.12), ...[.27, .36].map(y => box(.6, .02, .44, 0x8a5a3b, 0, y, -.12)), dak(.72, .36, .62, 0x8a5a3b, 0, .45, -.1), dak(.8, .4, .56, 0xffffff, 0, .48, -.12), box(.09, .3, .09, STEEN, .18, .62, -.2), box(.11, .04, .11, 0xffffff, .18, .92, -.2), box(.1, .18, .02, 0x5b3a28, -.12, .19, .1), box(.12, .1, .02, 0xffe27a, .12, .27, .1), box(.7, .03, .24, 0xc28f5c, 0, .15, .2), ...[-.33, .33].map(x => cil(.015, .015, .14, 4, HOUT, x, .03, .3)), ...[-.42, -.36].map(x => box(.025, .4, .012, 0xd4573f, x, .04, .26, -.15)), ...[[.6, -.2, 1], [-.62, -.25, .85], [.55, .35, .65]].flatMap(([x, z, m]) => [cil(.03, .04, .12, 5, HOUT, x, .03, z), cil(0, .2 * m, .3 * m, 7, 0x5f9c86, x, .13, z), cil(0, .15 * m, .3 * m, 7, 0xffffff, x, .13 + .18 * m, z)]), bol(.09, 0xffffff, -.2, .1, .58), bol(.06, 0xffffff, -.2, .22, .58)], gloed: 2 },
  woestijn: { delen: [plein(0xdfae6c), cil(.44, .5, .03, 12, 0x8fbf67, 0, .04, 0), cil(.36, .36, .02, 12, 0x4fb9cf, 0, .06, 0), ...palm(-.42, -.3, .8), ...palm(.1, -.52, .95), ...palm(.5, -.2, .7), ...[[-.5, .4, 0xd4573f], [.48, .42, 0x3f7f9c]].flatMap(([x, z, c]) => [cil(.2, .22, .16, 8, 0xfff4dc, x, .04, z), cil(0, .27, .24, 8, c, x, .2, z), bol(.025, ZONGEEL, x, .45, z), box(.08, .13, .02, 0x6d4630, x * .72, .04, z * .62, 0, Math.atan2(-x, -z))]), box(.26, .015, .16, 0x8f4a86, 0, .05, .6), ...rondom(7, .42, (x, z, a, i) => i % 2 ? bol(.045, 0xff8fb1, x, .09, z, [1, 1, 1], 0) : cil(0, .04, .14, 4, 0x6cb04f, x, .06, z))], gloed: 1.8 },
  dorp: { delen: [plein(0xc9c0ab), cil(.62, .66, .07, 14, 0xd4573f, 0, .04, 0), ...rondom(8, .74, (x, z, a, i) => [cil(.01, .012, .2, 4, 0x3b4650, x, .04, z), bol(.028, [0xffe27a, 0xff8fb1][i % 2], x, .26, z)])], rad: [0, .12, 0, GEOdraaimolen, 1, .35, 'y'], gloed: 2.4 },
});
for (const s in PROJECT) { PROJECT[s] = [PROJECT[s], PROJECT2[s]]; for (const g of PROJECT[s]) g.pool = new Pool(mk(...g.delen)); }
const projectId = (s, n) => (n ? 'p2_' : 'p_') + s;
// Zet het draaiende deel van een project neer, gedraaid mee met de rest
function projectRad(G, x, z, ry) {
  const [a, y, b = 0, geo = GEOrad, maat = 1, v = .22, as = 'z'] = G.rad, o = new THREE.Mesh(geo, MAT);
  o.position.set(x + a * Math.cos(ry) + b * Math.sin(ry), y, z - a * Math.sin(ry) + b * Math.cos(ry)); o.rotation.y = ry; o.scale.setScalar(maat); o.userData = { v, as, s: maat }; o.castShadow = true; scene.add(o); return o;
}
const GEOvuur = mk(cil(0, .06, .2, 5, 0xff9b3d, 0, 0, 0), cil(0, .035, .13, 5, 0xffe27a, .02, .01, .03));

const poot = (x, z, h, c, d = .012) => cil(d, d, h, 4, c, x, 0, z);
const DIER = {
  hert: mk(bol(.09, 0xb4774a, 0, .22, 0, [.75, .8, 1.35]), cil(.028, .04, .15, 5, 0xb4774a, 0, .24, .09, .5), bol(.042, 0xb4774a, 0, .4, .18, [.8, .8, 1.3]), poot(-.04, .07, .2, 0x8e5b39), poot(.04, .07, .2, 0x8e5b39), poot(-.04, -.08, .2, 0x8e5b39), poot(.04, -.08, .2, 0x8e5b39), bol(.025, 0xffffff, 0, .25, -.125), cil(.004, .008, .13, 3, 0xe8d3ae, -.02, .43, .15, -.2, 0, .45), cil(.004, .008, .13, 3, 0xe8d3ae, .02, .43, .15, -.2, 0, -.45), cil(.003, .006, .06, 3, 0xe8d3ae, -.05, .49, .14, .5), cil(.003, .006, .06, 3, 0xe8d3ae, .05, .49, .14, .5)),
  eend: mk(bol(.065, 0xf4efe2, 0, .02, 0, [.8, .65, 1.3]), bol(.036, 0x2f7d5d, 0, .1, .07), cil(.004, .016, .035, 4, 0xf0a63a, 0, .095, .1, Math.PI / 2), cil(0, .03, .06, 4, 0xd9cfb8, 0, .03, -.07, -1.1)),
  schaap: mk(bol(.1, 0xfffaf0, 0, .15, 0, [.85, .8, 1.15]), bol(.045, 0x4a4340, 0, .18, .12, [.8, 1, 1.1]), bol(.035, 0xfffaf0, 0, .22, .1), poot(-.045, .06, .1, 0x4a4340), poot(.045, .06, .1, 0x4a4340), poot(-.045, -.06, .1, 0x4a4340), poot(.045, -.06, .1, 0x4a4340)),
  konijn: mk(bol(.055, 0xc9a27c, 0, .055, 0, [.85, .9, 1.25]), bol(.036, 0xc9a27c, 0, .115, .055), box(.014, .07, .01, 0xc9a27c, -.015, .135, .045, -.2), box(.014, .07, .01, 0xc9a27c, .015, .135, .045, -.2), bol(.02, 0xffffff, 0, .06, -.07)),
  vis: mk(bol(.045, 0xf08a5a, 0, 0, 0, [.5, .8, 1.7]), cil(0, .04, .06, 4, 0xe26f48, 0, 0, -.11, 1.57)),
  walvis: mk(bol(.24, 0x3f6f9c, 0, .02, 0, [.85, .75, 1.7]), bol(.2, 0xe4eef2, 0, -.05, .06, [.85, .6, 1.7]), box(.36, .025, .13, 0x3f6f9c, 0, .13, -.47, .5), box(.05, .05, .2, 0x3f6f9c, 0, .08, -.4, .4), bol(.018, 0x1d2b3a, -.17, .06, .25, [1, 1, 1], 0), bol(.018, 0x1d2b3a, .17, .06, .25, [1, 1, 1], 0), cil(.045, .01, .12, 5, 0xd9f5f7, 0, .19, .12)),
  vlinder: mk(box(.05, .004, .05, 0xffffff, -.028, 0, 0, 0, .3, .5), box(.05, .004, .05, 0xffffff, .028, 0, 0, 0, -.3, -.5), box(.008, .01, .06, 0x4a3524, 0, 0, 0)),
  pinguin: mk(bol(.055, 0x2f3d4a, 0, .075, 0, [.9, 1.35, .85]), bol(.045, 0xffffff, 0, .07, .018, [.85, 1.25, .85]), bol(.036, 0x2f3d4a, 0, .165, 0), cil(0, .012, .035, 4, 0xf0a63a, 0, .162, .032, 1.57), box(.014, .07, .035, 0x2f3d4a, .052, .045, 0, 0, 0, .3), box(.014, .07, .035, 0x2f3d4a, -.052, .045, 0, 0, 0, -.3), box(.06, .01, .05, 0xf0a63a, 0, 0, .02)),
  kameel: mk(bol(.1, 0xd9a566, 0, .26, 0, [.8, .8, 1.5]), bol(.055, 0xcc9450, 0, .35, .05), bol(.055, 0xcc9450, 0, .35, -.06), cil(.028, .036, .17, 5, 0xd9a566, 0, .27, .14, .45), bol(.042, 0xd9a566, 0, .45, .235, [.8, .8, 1.3]), poot(-.045, .1, .23, 0xc48f4e), poot(.045, .1, .23, 0xc48f4e), poot(-.045, -.1, .23, 0xc48f4e), poot(.045, -.1, .23, 0xc48f4e), box(.17, .025, .07, 0xd4573f, 0, .335, -.005)),
  vogel: mk(box(.16, .008, .05, 0xffffff, -.075, 0, 0, 0, .3, -.3), box(.16, .008, .05, 0xffffff, .075, 0, 0, 0, -.3, .3), bol(.03, 0xffffff, 0, 0, 0, [.8, .7, 2])),
};
const KLEDING = [0xe2694a, 0x3f86a8, 0xe8b13c, 0x7d5ba6, 0x4b9c78, 0xd6607f];
const HUID = [0xf3cfa9, 0xd9a273, 0x9b6a46, 0xf0c090];
const GEOmens = KLEDING.map((k, i) => mk(cil(.042, .085, .17, 7, k, 0, .05, 0), poot(-.03, 0, .06, 0x4a3524, .02), poot(.03, 0, .06, 0x4a3524, .02), bol(.06, HUID[i % 4], 0, .275, 0),
  ...(i % 2 ? [cil(.1, .1, .012, 8, STRO, 0, .305, 0), cil(.04, .058, .05, 8, STRO, 0, .315, 0)] : [cil(0, .066, .11, 7, kl(k).offsetHSL(0, 0, -.12).getHex(), 0, .29, -.012)])));
const GEOdraag = {
  hout: mk(cil(.035, .035, .28, 6, LICHTHOUT, .14, .26, .06, 0, 0, Math.PI / 2), cil(.03, .03, .24, 6, HOUT, .12, .3, .03, 0, 0, Math.PI / 2)),
  steen: mk(bol(.065, STEEN, 0, .19, .11, [1.2, .9, 1], 0)),
  graan: mk(cil(.05, .03, .2, 6, STRO, .05, .14, .11, 0, 0, .5), cil(.075, .04, .06, 6, 0xf0cf73, -.045, .31, .11, 0, 0, .5)),
};
const GEOgereedschap = mk(cil(.01, .01, .19, 4, HOUT, 0, 0, 0), box(.03, .05, .1, 0x7f8a8f, 0, .15, .02));
