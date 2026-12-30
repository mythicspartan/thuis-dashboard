// De tegels zelf: raster, aankleding, dieren, opslaan.
const era = TIJDPERKEN.natuur, eraId = 'natuur';
const TYPES = Object.keys(era.tegels), MATS = Object.keys(era.materialen);
const W3 = Math.sqrt(3);
const DIRS = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]]; // O, NO, NW, W, ZW, ZO
const sleutel = (q, r) => q + ',' + r;
const midden = (q, r) => [W3 * (q + r / 2), 1.5 * r];
const RAND = DIRS.map(([q, r]) => midden(q, r).map(v => v / 2));
function naarHex(x, z) {
  const r = z / 1.5, q = x / W3 - r / 2, s = -q - r;
  let a = Math.round(q), b = Math.round(r); const c = Math.round(s);
  const da = Math.abs(a - q), db = Math.abs(b - r), dc = Math.abs(c - s);
  if (da > db && da > dc) a = -b - c; else if (db > dc) b = -a - c;
  return [a + 0, b + 0];
}
const hexAfstand = (a, b) => (Math.abs(a.q - b.q) + Math.abs(a.r - b.r) + Math.abs(a.q + a.r - b.q - b.r)) / 2;
function toeval(zaad) { return () => { zaad = zaad + 0x6D2B79F5 | 0; let t = Math.imul(zaad ^ zaad >>> 15, 1 | zaad); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const zaadVan = (q, r) => Math.imul(q, 73856093) ^ Math.imul(r, 19349663);

const tegels = new Map(), open = new Map(), dieren = new Map(), molens = new Map(), vuren = new Map(), rokers = new Set(), animaties = new Set(), huppen = new Set();
let voorraad = {}, gevonden = new Set();
const buur = (t, d) => tegels.get(sleutel(t.q + DIRS[d][0], t.r + DIRS[d][1]));
const buren = t => DIRS.map((_, d) => buur(t, d));
const is = (t, soort) => !!t && (t.type === soort || t.deel === soort);
const delen = h => h.split('+');
const geldig = h => typeof h === 'string' && (([a, b, c]) => !c && Object.hasOwn(era.tegels, a) && (b === undefined || !!era.mengsels[a]?.includes(b)))(delen(h));
const tel = (t, type) => buren(t).filter(b => is(b, type)).length;
const opVoor = (t, soort) => t.type === soort ? t.op : t.deel === soort && t.op2;
// Een gemengde tegel heeft zijn tweede deel op drie zijden naast elkaar, vanaf zijde rot.
const zijde = (x, z) => { let b = 0, m = -9; RAND.forEach(([a, c], d) => { const v = a * x + c * z; if (v > m) { m = v; b = d; } }); return b; };
// Welke soort ligt er aan zijde d?
const zijSoort = (t, d) => t.super || (t.deel && t.deel !== 'rivier' && (d - t.rot + 6) % 6 < 3 ? t.deel : t.type);
// Hoekpunt tussen zijde d en d+1; daar komen drie tegels samen.
const punt = d => [(RAND[d][0] + RAND[(d + 1) % 6][0]) * 2 / 3, (RAND[d][1] + RAND[(d + 1) % 6][1]) * 2 / 3];
const zelfdeProject = (a, b) => !!a.pr && !!b?.pr && a.pr.id === b.pr.id;
const inDeel = (t, x, z) => (zijde(x, z) - t.rot + 6) % 6 < 3;
function besteRot(t) {
  const nb = buren(t); let beste = 5, m = -1;
  for (const rot of [5, 0, 1, 2, 3, 4]) { let s = 0; nb.forEach((b, d) => { if (b && zijSoort(b, (d + 3) % 6) === zijSoort({ ...t, rot }, d)) s++; }); if (s > m) { m = s; beste = rot; } }
  return beste;
}

const maakTegel = (q, r, type) => ({ q, r, k: sleutel(q, r), type: delen(type)[0], deel: delen(type)[1] || null, rot: 5, rl: [], trees: null, groei: 1, gebs: [], super: null, pr: null, op: false, op2: false, spoor: [0, 0, 0, 0, 0, 0], slots: [], ...(([x, z]) => ({ x, z }))(midden(q, r)) });
// Rustpunt op een tegel, en de route van daar naar een rand.
const RADIAAL = d => d * Math.PI / 3;
const omheen = t => t.super || t.type === 'berg';
const rust = t => omheen(t) ? [0, .64] : t.type === 'bos' ? [0, .1] : [0, 0];
function naarRand(t, d) {
  const p = [rust(t)];
  if (omheen(t) && (d === 1 || d === 2)) p.push([(d === 1 ? 1 : -1) * .62, -.05]);
  p.push(RAND[d]);
  return p;
}
const SPOOR = 10; // zo vaak gelopen voordat er een pad zichtbaar is
const lijnstukken = t => t.spoor.flatMap((n, d) => n < SPOOR || zelfdeProject(t, buur(t, d)) ? [] : naarRand(t, d).slice(1).map((p, i) => [naarRand(t, d)[i], p]));
function bijPad(st, x, z, m = .17) {
  return st.some(([a, b]) => { const dx = b[0] - a[0], dz = b[1] - a[1], u = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(x - a[0] - u * dx, z - a[1] - u * dz) < m; });
}

// Zes bouwplekken in de hoeken, precies tussen de paden door. Een gewone weide heeft er vier.
const HOEK = [[0, -1], [.866, -.5], [-.866, -.5], [.866, .5], [-.866, .5], [0, 1]];
const plekPunt = (p, r = .6) => [HOEK[p][0] * r, HOEK[p][1] * r];
const vrijePlekken = t => t.type !== 'weide' || t.super ? [] : [0, 1, 2, 3, 4, 5].slice(0, t.op || t.deel ? 6 : 4).filter(p => !t.deel || [-.3, .3].every(s => !inDeel(t, HOEK[p][0] - HOEK[p][1] * s, HOEK[p][1] + HOEK[p][0] * s))).filter(p => !t.pr || Math.hypot(...punt(t.pr.v).map((v, i) => v - HOEK[p][i] * .6)) > .75).filter(p => !t.gebs.some(g => g.p === p));
const heeft = (t, id) => t.gebs.some(g => g.id === id && g.af);
const maakGeb = (id, p, klaar = false) => ({ id, p, af: klaar, in: Object.fromEntries(Object.keys(era.recepten[id]?.kost || {}).map(m => [m, 0])), onderweg: {} });

// Driehoek: twee buren naast elkaar van dezelfde soort. Groep: alles wat aan elkaar vastzit.
const driehoek = (q, r, type) => { const z = d => is(tegels.get(sleutel(q + DIRS[d % 6][0], r + DIRS[d % 6][1])), type); return DIRS.some((_, d) => z(d) && z(d + 1)); };
function groep(t, soort) { const g = new Set([t]); for (const a of g) for (const b of buren(a)) if (is(b, soort)) g.add(b); return [...g]; }

// Rivieren lopen als een lijn door: elke riviertegel kiest hooguit twee andere rivieren.
// Raakt hij een tegel met water, heel of half, dan mondt hij daar altijd in uit.
const natTegel = b => !!b && (b.super ? b.super === 'water' : is(b, 'water'));
const stroomt = b => !!b && (natTegel(b) || (b.super ? b.super === 'rivier' : is(b, 'rivier')));
const kanMonden = t => t.rl.length < 2 || !t.rl.some(d => natTegel(buur(t, d)));
function koppelWater(t) {
  if (!is(t, 'rivier') || !kanMonden(t)) return;
  // het liefst recht tegenover waar de rivier vandaan komt
  const recht = d => t.rl.length ? Math.min(...t.rl.map(e => Math.min((d - e + 6) % 6, (e - d + 6) % 6))) : 0;
  const d = [0, 1, 2, 3, 4, 5].filter(d => natTegel(buur(t, d)) && !t.rl.includes(d)).sort((a, b) => recht(b) - recht(a))[0]; if (d !== undefined) t.rl.push(d);
}
function verbindRivier(t, alleenKijken) {
  const vrij = x => x.rl.length < 3 && x.rl.filter(d => is(buur(x, d), 'rivier')).length < 2;
  if (is(t, 'rivier')) DIRS.map((_, d) => d).sort((a, b) => (buur(t, a)?.rl.length ?? 9) - (buur(t, b)?.rl.length ?? 9)).forEach(d => {
    const b = buur(t, d); if (is(b, 'rivier') && vrij(t) && vrij(b) && !t.rl.includes(d)) { t.rl.push(d); if (!alleenKijken) b.rl.push((d + 3) % 6); }
  });
  for (const x of alleenKijken ? [t] : [t, ...buren(t)]) if (x) koppelWater(x);
}
// Plekken waar een nog niet gelegde tegel een rivier in water laat uitmonden
const mondingen = t => DIRS.filter((_, d) => { const b = buur(t, d); return b && ((t.rl.includes(d) && natTegel(b)) || (natTegel(t) && is(b, 'rivier') && stroomt(b) && kanMonden(b))); }).length;
// Na het komen of gaan van een supertegel kan een rivier ernaast anders lopen
const kleedOevers = t => { for (const b of buren(t)) if (b && (is(b, 'rivier') || is(b, 'water')) && !animaties.has(b)) kleed(b); };
function rivierLoop(t) {
  const nb = buren(t), w = t.rl.filter(d => stroomt(nb[d]));
  if (w.length > 2) { // de twee die het rechtst tegenover elkaar liggen vormen de hoofdstroom
    const boog = (a, b) => Math.min((a - b + 6) % 6, (b - a + 6) % 6); let beste = w, m = 0;
    for (const p of [[0, 1, 2], [0, 2, 1], [1, 2, 0]]) { const v = boog(w[p[0]], w[p[1]]); if (v > m) { m = v; beste = p.map(i => w[i]); } } return beste;
  }
  if (w.length > 1) return w;
  if (w.length) { const o = (w[0] + 3) % 6; return nb[o] ? w : [w[0], o]; }
  const d = [0, 1, 2].find(d => !nb[d] && !nb[d + 3]) ?? [0, 1, 2].find(d => !nb[d] || !nb[d + 3]); return d === undefined ? [] : [d, d + 3].filter(d => !nb[d]);
}

// ---------- water: rivieren, meren en halve meren vormen samen een doorlopend veld.
// veld > 0 is oever of water, veld < 0 is land. Buurtegels rekenen op hun grens hetzelfde uit, dus er is geen naad.
const BREED = .27, WATERPEIL = -.08;
const natZij = (t, d) => zijSoort(t, (d + 6) % 6) === 'water';
const isStroom = t => t.super ? t.super === 'rivier' : is(t, 'rivier');
const kromme = (a, c, d, b, f = () => [0, 0]) => Array.from({ length: 17 }, (_, i) => { const u = i / 16, v = 1 - u, [ox, oz] = f(u); return [0, 1].map(k => v * v * v * a[k] + 3 * v * v * u * c[k] + 3 * v * u * u * d[k] + u * u * u * b[k] + (k ? oz : ox)).concat(BREED); });
function stroomLijn(t) { // punten [x, z, straal] van de stroom op deze tegel
  const nb = buren(t), maal = (d, v) => RAND[d].map(k => k * v);
  if (isStroom(t)) {
    const w = rivierLoop(t), rnd = toeval(zaadVan(t.q, t.r) + 7), s = [rnd() - .5, rnd() - .5], uit = (d, l) => { if (nb[d] && natZij(nb[d], d + 3)) for (let v = 1.07; v < 1.5; v += .07) l.push([...maal(d, v), BREED]); return l; };
    if (w.length < 2) { const l = [[0, 0, .42], [.1, .06, .36], [-.1, .05, .36]]; return w.length ? uit(w[0], [...kromme([0, 0], [0, 0], maal(w[0], .4), RAND[w[0]]), ...l]) : l; }
    const [a, b, c] = w, scherp = Math.min((a - b + 6) % 6, (b - a + 6) % 6) === 1;
    const l = kromme(RAND[a], maal(a, .3), maal(b, .3), RAND[b], u => { const k = scherp ? 0 : .42 * Math.sin(Math.PI * u) ** 2; return [s[0] * k, s[1] * k]; });
    if (c !== undefined) { const m = l[8]; l.push(...kromme(RAND[c], maal(c, .5), [(m[0] + RAND[c][0] * .3) * .8, (m[1] + RAND[c][1] * .3) * .8], m)); uit(c, l); }
    uit(a, l); return uit(b, l);
  }
  // half meer: een rivier aan de droge kant stroomt door naar het water
  const l = []; if (!t.super && t.deel === 'water') for (let d = 0; d < 6; d++) if (!natZij(t, d) && nb[d] && is(nb[d], 'rivier') && stroomt(nb[d]) && nb[d].rl.includes((d + 3) % 6)) { const m = maal((t.rot + 1) % 6, .5); l.push(...kromme(RAND[d], maal(d, .4), [0, 0], m)); }
  return l;
}
const heeftVeld = t => isStroom(t) || [0, 1, 2, 3, 4, 5].some(d => natZij(t, d));
function maakVeld(t) { // geeft veld(x, z) in tegelcoordinaten
  const nb = buren(t), lijn = [], seg = [], O = [0, 0], al = new Set();
  for (const k of [t, ...nb]) if (k) {
    const ox = k.x - t.x, oz = k.z - t.z, erbij = (a, b) => { const mx = (a[0] + b[0]) / 2 + ox, mz = (a[1] + b[1]) / 2 + oz, id = Math.round(mx * 50) + ',' + Math.round(mz * 50); if (Math.hypot(mx, mz) < 2 && !al.has(id)) { al.add(id); seg.push([a[0] + ox, a[1] + oz, b[0] - a[0], b[1] - a[1], (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2]); } };
    for (const [x, z, r] of k === t ? t.rv : stroomLijn(k)) if (Math.hypot(x + ox, z + oz) < 1.5) lijn.push([x + ox, z + oz, r]);
    for (let d = 0; d < 6; d++) {
      const b = k === t ? nb[d] : buur(k, d), nat = natZij(k, d), p0 = punt((d + 5) % 6), p1 = punt(d);
      if (b && nat !== natZij(b, d + 3)) erbij(p0, p1);
      if (nat && !natZij(k, d + 1)) erbij(O, p1);
      if (nat && !natZij(k, d + 5)) erbij(O, p0);
    }
  }
  return Object.assign((x, z) => {
    let m = .5, r = -.5;
    for (const [ax, az, dx, dz, l] of seg) { const u = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l)), v = Math.hypot(ax + dx * u - x, az + dz * u - z); if (v < m) m = v; }
    if (!natZij(t, zijde(x, z))) m = -m;
    for (const [a, b, s] of lijn) { const v = s - Math.hypot(a - x, b - z); if (v > r) r = v; }
    const K = .16, h = Math.max(K - Math.abs(m - r), 0) / K; let f = Math.max(m, r) + h * h * K / 4;
    if (f > 0) { const X = x + t.x, Z = z + t.z; f += Math.min(1, f / .1) * .022 * (Math.sin(X * 5.3 + Z * 2.1) + Math.sin(Z * 6.1 - X * 3.3)); }
    return f;
  }, { oever: seg.length + lijn.length > 0 });
}
// Een vast rooster over de zeshoek; per tegel wordt daar het oeverland van gemaakt.
const ROOSTER = (() => {
  const N = 13, V = [], I = [], idx = new Map(), nr = (x, z, rand) => { const k = Math.round(x * 1e4) + ',' + Math.round(z * 1e4); if (!idx.has(k)) { idx.set(k, V.length); V.push([x, z, rand]); } return idx.get(k); };
  const zijkant = [];
  for (let d = 0; d < 6; d++) { const A = punt((d + 5) % 6), B = punt(d), p = (i, j) => nr((A[0] * (i - j) + B[0] * j) / N, (A[1] * (i - j) + B[1] * j) / N, i === N);
    for (let i = 0; i < N; i++) for (let j = 0; j <= i; j++) { I.push(p(i, j), p(i + 1, j), p(i + 1, j + 1)); if (j < i) I.push(p(i, j), p(i + 1, j + 1), p(i, j + 1)); }
    for (let j = 0; j < N; j++) zijkant.push([p(N, j), p(N, j + 1)]); }
  const [a, b, c] = I.slice(0, 3).map(i => V[i]); if ((b[1] - a[1]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[1] - a[1]) < 0) for (let i = 0; i < I.length; i += 3) [I[i + 1], I[i + 2]] = [I[i + 2], I[i + 1]];
  return { V, I, zijkant };
})();
function oeverland(t, kleur) {
  const { V, I, zijkant } = ROOSTER, n = V.length, pos = [], veld = [], kl3 = [], ix = I.slice();
  for (const [x, z, rand] of V) { const f = t.veld(x, z), h = f > 0 ? -Math.min(.24, f * 1.05) : 0; pos.push(x, rand ? Math.min(h, -.03) : h, z); veld.push(f); kl3.push(kleur.r, kleur.g, kleur.b); }
  // zijkant: land loopt door tot de aarde, open water laat een blauwe rand zien; tussen buren blijft hij onder water
  const wk = kl(era.tegels.water.kleur).clone();
  const nb = buren(t), N1 = zijkant.length / 6;
  zijkant.forEach(([a, b], i) => { const s = pos.length / 3, peil = nb[Math.floor(i / N1)] ? -.13 : WATERPEIL; for (const i of [a, b]) { const h = pos[i * 3 + 1], nat = h < WATERPEIL, c = nat ? wk : kleur; for (const y of [nat ? peil : h, -.17]) { pos.push(pos[i * 3], y, pos[i * 3 + 2]); veld.push(nat ? -1 : Math.min(veld[i], .05)); kl3.push(c.r * .92, c.g * .92, c.b * .92); } } ix.push(s, s + 1, s + 2, s + 1, s + 3, s + 2, s, s + 2, s + 1, s + 1, s + 2, s + 3); });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(kl3, 3)); g.setAttribute('veld', new THREE.Float32BufferAttribute(veld, 1));
  // normalen alleen uit het bovenvlak, de zijkant kijkt naar buiten
  g.setIndex(I); g.computeVertexNormals(); const N = g.attributes.normal; for (let i = n; i < pos.length / 3; i++) { const x = pos[i * 3], z = pos[i * 3 + 2], l = Math.hypot(x, z); N.setXYZ(i, x / l, 0, z / l); } g.setIndex(ix);
  const mesh = new THREE.Mesh(g, MAToever); mesh.receiveShadow = true; mesh.matrixAutoUpdate = false; scene.add(mesh);
  // doet zich voor als onderdeel uit een pool, zodat neerleggen, passen en huppen vanzelf meewerken
  const pool = { basis: true, M: mesh.matrix.elements, set vuil(_) { mesh.matrixWorldNeedsUpdate = true; }, weg() { scene.remove(mesh); g.dispose(); } };
  const s = { pool, id: 0, x: t.x, y: 0, z: t.z }; zet(s); return s;
}

function ruim(t) { for (const s of t.slots) s.pool.weg(s.id); t.slots = []; animaties.delete(t); huppen.delete(t); }
const boomMaat = g => .18 + .82 * g;
const graanKleur = (g, rijp) => _c.set(0x86b84a).lerp(kl(rijp), Math.max(0, g * 1.4 - .4));

// Bouwt alle zichtbare onderdelen van een tegel opnieuw op. Vaste zaad per plek, dus stabiel.
function kleed(t) {
  ruim(t);
  const rnd = toeval(zaadVan(t.q, t.r)), R = (a, b) => a + rnd() * (b - a), nb = buren(t), n = type => nb.filter(b => b?.type === type).length;
  const pad = lijnstukken(t), put = (pool, x, y, z, o) => { const s = plaats(pool, t.x + x, y, t.z + z, o); t.slots.push(s); return s; };
  let nu = t.super || t.type; const heeft_water = heeftVeld(t); t.rv = stroomLijn(t); t.veld = heeft_water ? maakVeld(t) : () => -1;
  const hoofd = nu, tweede = t.super ? null : t.deel, hier = soort => hoofd === soort || tweede === soort ? (nu = soort, true) : false;
  const droog = (x, z) => t.veld(x, z) < -.03;
  const PP = t.pr && punt(t.pr.v), vrijVan = (x, z) => !PP || Math.hypot(x - PP[0], z - PP[1]) > .92;
  const mag = (x, z) => vrijVan(x, z) && (hoofd === 'water' ? t.veld(x, z) > .2 : tweede === 'water' && nu === 'water' ? t.veld(x, z) > .17 : droog(x, z) && (!tweede || tweede === 'rivier' || tweede === 'water' || inDeel(t, x, z) === (nu === tweede)));
  const zoekPlek = r => { let a = R(0, 6.28); for (let i = 0; i < 14; i++, a += .45) { const x = Math.cos(a) * r, z = Math.sin(a) * r; if (mag(x, z)) return [x, z]; } return null; };
  const variant = ((t.q - t.r) % 3 + 3) % 3; // buren hebben altijd een andere variant
  if (hoofd !== 'bos' && tweede !== 'bos') t.trees = null;
  if (hoofd !== 'akker' && tweede !== 'akker') t.halmen = null;
  const strooi = (aantal, min, max, f, vrij = .15) => { for (let i = 0, a = R(0, 6.28); i < aantal; i++, a += 2.4) { const r = Math.sqrt(R(min * min, max * max)), x = Math.cos(a) * r, z = Math.sin(a) * r; if (mag(x, z) && !bijPad(pad, x, z, vrij) && !t.gebs.some(g => { const [a, b] = plekPunt(g.p); return Math.hypot(x - a, z - b) < .3; })  && !(t.super && Math.hypot(x, z) < .45)) f(x, z, i); } };
  const tint = R(-.018, .018);
  const kleur = kl(era.tegels[hoofd].kleur).offsetHSL(tint * .4, 0, tint);
  const op = t.op = driehoek(t.q, t.r, t.type);
  t.op2 = !!t.deel && driehoek(t.q, t.r, t.deel); const opHier = () => nu === t.type ? op : nu === t.deel && t.op2;
  let dier = null;
  put(P.aarde, 0, 0, 0);
  if (heeft_water) { put(P.water, 0, 0, 0, { c: era.tegels.water.kleur }); if (t.veld.oever || nb.some(b => !b)) t.slots.push(oeverland(t, hoofd === 'water' ? kl(0xe9c98a).clone() : kleur)); }
  else put(P.plak, 0, 0, 0, { c: kleur });
  if (hoofd === 'water' || tweede === 'water') {
    nu = 'water'; const rand = (x, z) => { const f = t.veld(x, z); return f > .06 && f < .19; };
    for (let i = 0, a = R(0, 6); i < 26; i++, a += 2.4) { const r = R(.25, .84), x = Math.cos(a) * r, z = Math.sin(a) * r, s = R(.6, .95), ry = R(0, 6); if (rand(x, z) && !bijPad(pad, x, z, .2)) put(P.riet, x, -.1, z, { ry, s }); }
    if (t.super !== 'water') strooi(6, .1, .75, (x, z) => put(P.lelie, x, WATERPEIL + .002, z, { ry: R(0, 6), s: R(.7, 1.2) }), .25);
    if (hoofd === 'water') dier = t.super ? 'walvis' : op ? 'eend' : null;
  }
  if (tweede && tweede !== 'rivier' && tweede !== 'water') for (let i = 0; i < 3; i++) put(P.wig, 0, .004, 0, { ry: (t.rot + i) * Math.PI / 3, c: kl(era.tegels[tweede].kleur).offsetHSL(tint * .4, 0, tint) }); // het tweede deel als drie wiggen bovenop
  if (isStroom(t) && rivierLoop(t).length < 2) for (let i = 0; i < 8; i++) { const a = i * .8 + .3, r = R(.4, .5), x = Math.cos(a) * r, z = Math.sin(a) * r, s = R(.5, .9); if (Math.abs(t.veld(x, z)) < .06) put(P.kei, x, -.02, z, { ry: a, s }); } // bron

  if (hier('weide')) {
    if (variant === 1 && !t.gebs.length && !t.super) strooi(3, .35, .75, (x, z) => put(P.struik, x, 0, z, { ry: R(0, 6), s: R(.8, 1.3) }));
    if (variant === 2 && !t.gebs.length && !t.super && !tweede && !t.pr && !pad.length && rnd() < .6) { const a = R(0, 6); put(P.heuvel, Math.cos(a) * .3, -.03, Math.sin(a) * .3, { s: R(.3, .42), ry: a, c: kleur }); }
    strooi(t.gebs.length ? 6 : 9, .15, .82, (x, z, i) => i === 3 ? put(P.bloem, x, 0, z, { s: R(.7, 1), c: 0xffffff }) : put(P.pol, x, 0, z, { ry: R(0, 6), s: R(.7, 1.2) }));
    if (rnd() < .3 && !t.gebs.length) strooi(1, .4, .7, (x, z) => put(P.kei, x, 0, z, { ry: R(0, 6), s: R(.6, 1.1) }));
    if (rnd() < .3 && !t.gebs.length && !pad.length && !t.super && !tweede && !t.pr) { const a = R(0, 6), s = put(P.eik, Math.cos(a) * .55, 0, Math.sin(a) * .55, { s: R(.8, 1), ry: a }); s.boompje = 1; }
    if (hoofd === 'weide' ? t.gebs.length < 3 : opHier()) dier = t.gebs.length < 2 && tegelsDichtbij(t, 1, b => heeft(b, 'hooiberg')) ? 'schaap' : opHier() ? 'konijn' : null;
  }
  if (hier('bos')) {
    const oud = opHier(), soort = rnd();
    t.trees ??= Array.from({ length: tweede && tweede !== 'rivier' ? 4 : 6 }, () => ({ g: 1 }));
    t.trees.forEach((b, i) => {
      let a = (tweede && tweede !== 'rivier' ? .55 - RADIAAL(t.rot + (nu === tweede ? 1 : 4)) + (i - 2) * .72 : i / 6 * 6.283 + .3) + R(-.2, .2); let r = t.super ? R(.66, .76) : i % 2 ? R(.62, .72) : R(.4, .5);
      for (let j = 0; j < 14 && !mag(Math.cos(a) * r, Math.sin(a) * r); j++) { a += .45; r = r > .6 ? .55 : .72; }
      b.x = Math.cos(a) * r; b.z = Math.sin(a) * r;
      const k = rnd() < .25 ? rnd() : soort, pool = k < .5 ? P.den : k < .82 ? P.eik : P.berk, v = R(.86, 1);
      b.maat = R(.85, 1.12) * (oud ? 1.25 : 1);
      b.slot = put(pool, b.x, 0, b.z, { s: b.maat, ry: R(0, 6), c: _c.setRGB(v, v, v * .95).clone() });
      b.stronk = put(P.stronk, b.x, 0, b.z); toonBoom(b);
    });
    strooi(5, .1, .8, (x, z) => put(P.pol, x, 0, z, { ry: R(0, 6), s: R(.8, 1.2), c: 0xc9e0b0 }));
    if (oud) dier = 'hert';
  }
  if (hier('bloemen')) {
    // Roze bloesemveld: perken vol bloemen en een paar bloesembomen, zodat je het nooit met weide verwart
    const K = [[0xff6f9f, 0xffffff, 0xffd84f], [0x8f78f0, 0xffffff, 0xff8fc0], [0xf0508a, 0xffc94a, 0xffffff]][variant];
    for (let i = 0; i < 13; i++) { const a = i * 2.4 + R(0, .5), r = Math.sqrt(R(.02, .72)), x = Math.cos(a) * r, z = Math.sin(a) * r, s = R(.8, 1.25), ry = R(0, 6); if (mag(x, z) && !bijPad(pad, x, z, .2) && !(t.super && Math.hypot(x, z) < .35)) put(P.perk, x, 0, z, { s, ry, c: K[i % 3] }); }
    for (let i = 0; i < 26; i++) { const a = R(0, 6.28), r = Math.sqrt(R(0, .7)), x = Math.cos(a) * r, z = Math.sin(a) * r, s = R(.8, 1.45), c = K[Math.floor(rnd() * 3)]; if (mag(x, z) && !bijPad(pad, x, z, .13)) put(P.bloem, x, 0, z, { s, c }); }
    for (const s of tweede ? [1] : [1.1, .85, .95]) { const p = zoekPlek(R(.52, .66)); if (p && !bijPad(pad, ...p, .2) && Math.hypot(p[0] - .42, p[1] + .4) > .3) put(P.bloesem, p[0], 0, p[1], { s, ry: R(0, 6) }); }
    if (opHier() && !t.super) { const p = mag(.42, -.4) ? [.42, -.4] : zoekPlek(.55); if (p) put(P.korf, p[0], 0, p[1], { ry: .3 }); }
    dier = 'vlinder';
  }
  if (hier('akker')) {
    t.rijp = [0xf0c14f, 0xe79a4a, 0xf3dc86][variant];
    const ry = Math.floor(rnd() * 3) * Math.PI / 3; t.halmen = [];
    for (let i = -3; i <= 3; i++) {
      const l = 2 * (.86 - Math.abs(i) * .11) * .93, c = Math.cos(ry), s = Math.sin(ry), z = i * .21;
      if (tweede || t.pr) { for (let x = -l / 2 + .09; x < l / 2; x += .18) if (mag(x * c + z * s, -x * s + z * c)) put(P.voor, x * c + z * s, 0, -x * s + z * c, { ry, sx: .185, c: i % 2 ? 0xa67843 : 0xb08250 }); }
      else put(P.voor, z * s, 0, z * c, { ry, sx: l, c: i % 2 ? 0xa67843 : 0xb08250 });
      for (let x = -l / 2 + .12; x < l / 2; x += .2) { const wx = x * c + z * s, wz = -x * s + z * c, m = R(.85, 1.15); if (mag(wx, wz) && !bijPad(pad, wx, wz, .1) && !(t.super && Math.hypot(wx, wz) < .5) && !(op && Math.hypot(wx + .3, wz + .3) < .12)) { const h = put(P.graan, wx, .03, wz, { ry: R(0, 6) }); h.maat = m; t.halmen.push(h); } }
    }
    if (opHier() && !t.super) { const p = mag(-.3, -.3) ? [-.3, -.3] : zoekPlek(.5); if (p) put(P.popje, p[0], 0, p[1], { ry: .4 }); }
    toonAkker(t);
  }
  if (hier('strand')) {
    const zee = nb.some(b => is(b, 'water') || is(b, 'rivier'));
    strooi(zee ? 9 : 6, .1, .84, (x, z, i) => i % 5 === 4 ? put(P.kei, x, 0, z, { ry: R(0, 6), s: R(.4, .7), c: 0xfff2d8 }) : put(P.schelp, x, 0, z, { ry: R(0, 6), s: R(.8, 1.4), c: [0xffffff, 0xffc3b0, 0xf7a58f][i % 3] }));
    strooi(4, .5, .85, (x, z) => put(P.pol, x, 0, z, { ry: R(0, 6), s: R(.9, 1.3), c: 0xe8dfa0 }));
    if (opHier() && !t.super) { for (const s of [1.15, .9]) { const p = zoekPlek(s > 1 ? .4 : .66); if (p) put(P.palm, p[0], 0, p[1], { s, ry: R(0, 6) }); } if (variant) { const p = zoekPlek(.52); if (p) put(P.parasol, p[0], 0, p[1], { ry: R(-.5, .5) }); } }
  }
  if (hier('sneeuw')) {
    strooi(5, .2, .8, (x, z) => put(P.heuvel, x, -.02, z, { s: R(.1, .2), sy: R(.07, .13), sx: R(.13, .24), sz: R(.12, .2), c: 0xffffff }));
    for (const s of t.super || tweede ? [.8, 1] : [1.05, .8, .95, .7]) { const p = zoekPlek(R(.55, .72)); if (p && !bijPad(pad, ...p, .2)) put(P.sneeuwden, p[0], 0, p[1], { s, ry: R(0, 6) }); }
    strooi(3, .2, .8, (x, z) => put(P.kei, x, 0, z, { s: R(.5, .9), ry: R(0, 6), c: 0xd5e6f2 }));
    if (!t.super && variant === 1) { const p = zoekPlek(.3); if (p && !bijPad(pad, ...p, .18)) put(P.sneeuwpop, p[0], 0, p[1], { ry: R(-.6, .6) }); }
    if (opHier() && !t.super) dier = 'pinguin';
  }
  if (hier('woestijn')) {
    strooi(5, .2, .75, (x, z) => put(P.heuvel, x, -.03, z, { sx: R(.2, .34), sy: R(.08, .15), sz: R(.12, .2), ry: R(0, 3), c: 0xedab70 }));
    for (const s of tweede || t.super ? [.95] : [1.1, .8, .65]) { const p = zoekPlek(R(.5, .7)); if (p && !bijPad(pad, ...p, .17)) put(P.cactus, p[0], 0, p[1], { s, ry: R(0, 6) }); }
    strooi(4, .3, .82, (x, z) => put(P.kei, x, 0, z, { ry: R(0, 6), s: R(.6, 1.6), c: 0xe08a5c }));
    if (opHier() && !t.super && (variant === 1 || proef)) dier = 'kameel'; // een enkele, geen kudde
  }
  if (hier('dorp')) {
    HOEK.forEach(([a, b], i) => { const x = a * .6, z = b * .6, s = R(.95, 1.15), k = Math.floor(rnd() * 3), leeg = rnd() < .14; if (leeg || !mag(x, z) || bijPad(pad, x, z, .2)) return; put(P['huisje' + k], x, 0, z, { s, ry: Math.atan2(-x, -z) + R(-.15, .15) }); });
    if (!t.super) { if (opHier() && mag(0, tweede ? .001 : 0)) put(P.fontein, 0, 0, 0); else if (opHier()) { const p = zoekPlek(.35); if (p) put(P.fontein, p[0], 0, p[1], { s: .8 }); } }
    strooi(3, .3, .5, (x, z) => put(P.lantaarn, x, 0, z), .12);
    strooi(5, .72, .86, (x, z, i) => i % 2 ? put(P.bloem, x, 0, z, { s: 1.2, c: 0xff8fb1 }) : put(P.eik, x, 0, z, { s: R(.35, .5), ry: R(0, 6) }));
    put(P.gloed, 0, .02, 0, { s: 1.5 });
  }
  if (hoofd === 'rivier' || tweede === 'rivier') {
    nu = 'rivier'; if (hoofd === 'rivier') strooi(12, .2, .84, (x, z, i) => { if (droog(x, z)) i % 3 ? put(P.pol, x, 0, z, { ry: R(0, 6), s: R(.7, 1.2) }) : put(P.riet, x, 0, z, { ry: R(0, 6), s: R(.6, .85) }); });
    if (opHier() && !t.super) dier = 'vis';
  }
  if (hier('berg') && !t.super) kleedBerg();
  function kleedBerg() {
    const w = tweede ? -1 : nb.findIndex(x => x?.type === 'water'), sneeuw = opHier();
    let v = variant + 3 * (zaadVan(t.r, t.q) >>> 3 & 1); if (w >= 0 && v > 3) v = 0;
    const c = [0xffffff, 0xf6dcc2, 0xd9e3f2, 0xffffff, 0xe4ecd2, 0xe3d6e6][v], h = 1 + n('berg') * .08;
    // [x, z, breedte, hoogte] per soort: grote top, tweeling, bergrug, tafelberg, rotsheuvels, spitsen
    let toppen = [[[0, -.14, .72, 1], [-.46, .16, .36, .5], [.45, .2, .34, .36]], [[-.28, -.12, .5, .85], [.3, -.06, .48, 1.08], [0, .3, .3, .3]], [[-.5, .1, .36, .55], [-.18, -.08, .44, .9], [.2, -.12, .42, .72], [.52, .02, .32, .45]], [[0, -.1, .66, .78], [.5, .36, .24, .3]], [[-.3, -.22, .42, .42], [.3, -.12, .5, .55], [-.05, .3, .36, .3]], [[-.1, -.2, .3, 1.15], [.28, -.1, .25, .85], [-.42, .02, .24, .62], [.12, .2, .2, .5], [.5, .2, .17, .36]]][v];
    if (PP && !tweede) { const a = Math.atan2(-PP[1], -PP[0]), cx = Math.cos(a), cz = Math.sin(a); toppen = toppen.map(([x, z, b, y]) => [cx * (.42 + z * .3) - cz * x * .8, cz * (.42 + z * .3) + cx * x * .8, b * .58, y * .72]); }
    else if (tweede === 'rivier' || t.rv.length) toppen = toppen.slice(0, 3).map(([, , b, y]) => { const p = zoekPlek(R(.55, .66)); return p && [p[0], p[1], Math.min(.33, b * .7), y * .7]; }).filter(Boolean);
    else if (tweede) { const a = -RADIAAL(t.rot + (nu === tweede ? 1 : 4)), cx = Math.cos(a), cz = Math.sin(a); toppen = toppen.map(([x, z, b, y]) => [cx * (.42 + z * .3) - cz * x * .75, cz * (.42 + z * .3) + cx * x * .75, b * .58, y * .72]); }
    toppen.forEach(([x, z, b, y], i) => {
      const o = { ry: R(0, 6), sx: b, sy: y * h, sz: b * R(.88, 1), c };
      if (v === 3) { put(P.mesa, x, 0, z, o); if (sneeuw) put(P.kap, x, y * h * .99, z, { ...o, sx: b * .68, sz: o.sz * .68, sy: .05, c: 0xffffff }); }
      else if (v === 4) { put(P.heuvel, x, -.02, z, { ...o, sy: y * h * 1.3, c: sneeuw && i === 1 ? 0xffffff : i % 2 ? 0x9fa39a : 0x8fa574 }); if (!tweede) put(P.den, x + b * .7, 0, z + b * .5, { s: R(.6, .85), ry: R(0, 6) }); }
      else if (v === 5) { put(P.spits, x, 0, z, o); if (sneeuw && i < 3) put(P.top, x, y * h * .72, z, { ...o, sx: b * .3, sz: b * .3, sy: y * h * .3, c: 0xffffff }); }
      else put(sneeuw && i < 2 ? P.sneeuwtop : P.top, x, 0, z, o);
    });
    toppen = toppen.filter(([x, z, b]) => vrijVan(x, z));
    strooi(5, .55, .84, (x, z) => put(P.kei, x, 0, z, { ry: R(0, 6), s: R(.7, 1.5), c }));
    if (v === 1 || v === 2) strooi(2, .7, .82, (x, z) => put(P.den, x, 0, z, { s: R(.45, .65), ry: R(0, 6) }), .25);
    if (w >= 0) {
      const [px, pz, b, y] = toppen[0], [ex, ez] = RAND[w], l = Math.hypot(ex, ez), ux = ex / l, uz = ez / l, f = v === 3 ? .8 : .3, a = [px + ux * b * f, y * h * (v === 3 ? 1.01 : .76), pz + uz * b * f], e = [ux * .82, .02, uz * .82];
      const dx = e[0] - a[0], dy = e[1] - a[1], dz = e[2] - a[2], plat = Math.hypot(dx, dz);
      put(P.val, (a[0] + e[0]) / 2, (a[1] + e[1]) / 2, (a[2] + e[2]) / 2, { ry: Math.atan2(dx, dz), rx: Math.atan2(-dy, plat), sx: .17, sz: Math.hypot(plat, dy) + .06 });
      put(P.val, ux * .87, -.06, uz * .87, { ry: Math.atan2(ux, uz), rx: .75, sx: .2, sz: .26 });
      ontdek('waterval');
    }
  }
  // Naden dichtgroeien: gelijke buren vormen samen een bos of bergketen
  for (let d = 0; d < 3; d++) {
    const b = nb[d], s = b && zijSoort(t, d); if (!b || zijSoort(b, d + 3) !== s || t.spoor[d] >= SPOOR || zelfdeProject(t, b)) continue;
    const [x, z] = RAND[d], langs = u => [x - z / .866 * u, z + x / .866 * u];
    const dicht = p => ![t, b].some(k => k.pr && Math.hypot(p[0] - punt(k.pr.v)[0] - k.x + t.x, p[1] - punt(k.pr.v)[1] - k.z + t.z) < .95);
    if (s === 'berg') { const c = [0xf4ece0, 0xe6e8ea, 0xf0e2d6][variant]; for (const [u, w, h] of [[R(-.12, .12), .42, R(.55, .8)], [R(.25, .36), .26, R(.3, .45)], [R(-.36, -.25), .26, R(.3, .45)]]) { const p = langs(u); if (dicht(p)) put(P.top, p[0], 0, p[1], { sx: w, sy: h, sz: w * .95, ry: R(0, 6), c }); } }
    const stroom = t.rl.includes(d) || (t.deel === 'water' || b.deel === 'water') && [t, b].some(k => k.rv?.some(p => Math.hypot(p[0] + k.x - t.x - x, p[1] + k.z - t.z - z) < .2));
    if (s === 'bloemen') for (const u of [-.3, .3]) { const p = langs(u + R(-.05, .05)); if (dicht(p)) put(P.bloesem, p[0], 0, p[1], { s: R(.65, .9), ry: R(0, 6) }); }
    if (s === 'sneeuw') for (const u of [-.32, .3]) { const p = langs(u); if (dicht(p)) put(P.sneeuwden, p[0], 0, p[1], { s: R(.6, .95), ry: R(0, 6) }); }
    if (s === 'woestijn') { const p = langs(R(-.3, .3)); if (dicht(p)) put(P.heuvel, p[0], -.03, p[1], { sx: R(.25, .36), sy: R(.12, .2), sz: R(.18, .26), ry: R(0, 3), c: 0xedab70 }); }
    if (s === 'dorp') for (const u of [-.27, .27]) { const p = langs(u), k = Math.floor(rnd() * 3); if (dicht(p)) put(P['huisje' + k], p[0], 0, p[1], { s: R(.85, 1), ry: Math.atan2(x, z) + (u > 0 ? Math.PI : 0) }); }
    if (s === 'bos') for (const u of [-.3, .02, .32]) { if (stroom && Math.abs(u) < .2) continue; const p = langs(u + R(-.05, .05)); if (dicht(p)) put([P.den, P.eik, P.eik, P.berk][Math.floor(rnd() * 4)], p[0], 0, p[1], { s: R(.7, 1), ry: R(0, 6) }); }
  }
  // Paden, of planken over water
  for (const [a, b] of pad) {
    const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz), ry = Math.atan2(dx, dz);
    if (l < .05) continue;
    const nat = heeft_water ? (x, z) => t.veld(x, z) > .03 : null;
    if (nat) { for (let u = .06; u < l; u += .125) if (nat(a[0] + dx * u / l, a[1] + dz * u / l)) put(P.plank, a[0] + dx * u / l, .025, a[1] + dz * u / l, { ry: ry + R(-.06, .06) }); ontdek('brug'); }
    const verf2 = hoofd === 'berg' ? 0xb3ab97 : hoofd === 'strand' ? 0xdcbf7d : hoofd === 'sneeuw' ? 0xc3cfd6 : hoofd === 'woestijn' ? 0xc9824c : hoofd === 'dorp' ? 0xb8ab93 : 0xdcc48f;
    if (nat) { for (let u = .06; u < l; u += .12) { const x = a[0] + dx * u / l, z = a[1] + dz * u / l; if (!nat(x, z)) put(P.pad, x, .002, z, { ry, sz: .14, c: verf2 }); } }
    else if (!nat) put(P.pad, a[0] + dx / 2, .001 + R(0, .003), a[1] + dz / 2, { ry, sz: l + .1, c: verf2 });
  }
  // Gebouwen, elk in een eigen hoek met de deur naar het midden
  wisSpeciaal(t); t.rook = [];
  for (const g of t.gebs) {
    const G = GEBOUW[g.id], s = g.id === 'kamp' ? .68 : .56, [x, z] = plekPunt(g.p, .6 - .18 * s), ry = Math.atan2(-x, -z), c = Math.cos(ry), n = Math.sin(ry);
    const lok = p => [x + (p[0] * c + p[2] * n) * s, p[1] * s, z + (p[2] * c - p[0] * n) * s];
    g.slot = put(G.pool, x, 0, z, { ry, s });
    if (g.af) {
      if (G.raam) put(G.raam, x, 0, z, { ry, s });
      if (G.gloed) { const p = lok([G.gloed[0], 0, G.gloed[1]]); put(P.gloed, p[0], .025, p[2], { s: G.gloed[2] * .62 }); }
      if (G.rook) t.rook.push(lok(G.rook));
      if (G.wieken) zetSpeciaal(molens, t, g.p, GEOwiek, lok(G.wieken), ry, s);
      if (G.vuur) zetSpeciaal(vuren, t, g.p, GEOvuur, lok(G.vuur), ry, s);
    } else { put(P.steiger, x, 0, z, { ry, s }); toonBouw(g); }
  }
  if (t.super) {
    if (hoofd !== 'water' && hoofd !== 'rivier') put(P.goud, 0, .01, 0); // op water zou de ring een afscheiding lijken
    const G = SUPER[t.super];
    if (G) { let ry = .3, gx = 0, gz = 0; if (t.super === 'rivier') { const a = t.rv[7], b = t.rv[9]; if (a && b) { ry = Math.atan2(a[0] - b[0], a[1] - b[1]); gx = t.rv[8][0]; gz = t.rv[8][1]; } } put(G.pool, gx, 0, gz, { ry }); if (G.gloed) put(P.gloed, 0, .03, 0, { s: G.gloed }); if (G.rook) t.rook.push(G.rook); }
  }
  if (PP && t.pr.v < 2) { // een van de drie tegels tekent het project
    const G = PROJECT[t.pr.soort][t.pr.n], y = t.pr.soort === 'water' ? -.09 : 0; put(G.pool, PP[0], y, PP[1], { ry: .2 }); put(P.gloed, PP[0], .05, PP[1], { s: G.gloed });
    if (G.rad) molens.set(t.k + '/7', projectRad(G, t.x + PP[0], t.z + PP[1], .2));
  }
  t.rook.length ? rokers.add(t) : rokers.delete(t);
  zetDier(t, dier);
}
function zetSpeciaal(m, t, plek, geo, p, ry, s) {
  const o = new THREE.Mesh(geo, geo === GEOvuur ? new THREE.MeshBasicMaterial({ vertexColors: true }) : MAT);
  o.position.set(t.x + p[0], p[1], t.z + p[2]); o.rotation.y = ry; o.scale.setScalar(s); o.userData.s = s; o.castShadow = geo !== GEOvuur; scene.add(o); m.set(t.k + '/' + plek, o);
}
function wisSpeciaal(t) { for (const m of [molens, vuren]) for (let p = 0; p < 8; p++) { const o = m.get(t.k + '/' + p); if (o) { scene.remove(o); m.delete(t.k + '/' + p); } } }
function toonBoom(b) { zet(b.slot, b.slot.f = b.g < .04 ? 0 : boomMaat(b.g)); zet(b.stronk, b.stronk.f = b.g < .45 ? 1 : 0); }
function toonAkker(t) { if (!t.halmen) return; const c = graanKleur(t.groei, t.rijp).clone(); for (const h of t.halmen) { h.sy = h.maat * (.15 + .85 * t.groei); h.sx = h.sz = .6 + .4 * t.groei; zet(h); verf(h, c); } }
const som = o => Object.values(o).reduce((a, b) => a + b, 0);
function toonBouw(g) { const f = som(g.in) / som(era.recepten[g.id].kost); g.slot.sy = g.slot.s * (.04 + .9 * f); zet(g.slot); }
function tegelsDichtbij(t, r, f) {
  for (let q = -r; q <= r; q++) for (let s = Math.max(-r, -q - r); s <= Math.min(r, -q + r); s++) { const b = tegels.get(sleutel(t.q + q, t.r + s)); if (b && f(b)) return b; }
  return null;
}

// Dieren: licht zwervend rond hun eigen tegel
function zetDier(t, soort) {
  let l = dieren.get(t.k);
  if (l && l.soort === soort) return;
  if (l) { l.lijst.forEach(d => scene.remove(d.o)); dieren.delete(t.k); }
  const geteld = [...dieren.values()].filter(d => d.soort === soort).length;
  if (!soort || geteld > 24 || (soort === 'hert' && toeval(zaadVan(t.r, t.q))() < .35 && geteld)) return;
  const lijst = Array.from({ length: { hert: 1, eend: 2, schaap: 2, vlinder: 3, konijn: 2, vis: 2, walvis: 1, pinguin: 3, kameel: 1 }[soort] }, (_, i) => {
    const o = new THREE.Mesh(DIER[soort], soort === 'vlinder' ? new THREE.MeshLambertMaterial({ vertexColors: true, color: [0xffd95a, 0xff9ec0, 0xffffff][i] }) : MAT);
    o.castShadow = soort !== 'vlinder'; if (soort === 'schaap' && i) o.scale.setScalar(.75); if (soort === 'eend' && i) o.scale.setScalar(.8);
    o.position.set(t.x + (Math.random() - .5) * .5, 0, t.z + (Math.random() - .5) * .5); scene.add(o);
    return { o, wacht: Math.random() * 3, doel: null, fase: Math.random() * 9 };
  });
  dieren.set(t.k, { soort, t, lijst });
}
function beweegDieren(dt, tijd) {
  for (const { soort, t, lijst } of dieren.values()) for (const d of lijst) {
    const p = d.o.position;
    if (soort === 'vlinder') {
      const a = tijd * .5 + d.fase * 3; p.set(t.x + Math.sin(a) * .5 + Math.sin(a * 2.7) * .15, .3 + Math.sin(a * 3.1) * .1, t.z + Math.cos(a * 1.3) * .5);
      d.o.rotation.y = a * 1.4; d.o.scale.x = .35 + .65 * Math.abs(Math.sin(tijd * 9 + d.fase)); d.o.visible = nacht < .5; continue;
    }
    if (soort === 'vis') { // springt om de paar tellen in een boogje uit de rivier
      const u = (tijd * .28 + d.fase) % 1 * 4.5, k = t.rv[Math.floor(t.rv.length / 2)] || [0, 0]; d.o.visible = u < 1;
      p.set(t.x + k[0] + (u - .5) * .3, Math.sin(Math.min(1, u) * Math.PI) * .26, t.z + k[1]); d.o.rotation.set((u - .5) * 2.2, Math.PI / 2, 0, 'YXZ'); continue;
    }
    if (soort === 'walvis') { const a = tijd * .16 + d.fase; p.set(t.x + Math.cos(a) * .3, -.1 + Math.sin(tijd * .7) * .05, t.z + Math.sin(a) * .3); d.o.rotation.y = -a; continue; }
    const basis = soort === 'eend' ? -.075 + Math.sin(tijd * 1.6 + d.fase) * .008 : 0;
    if (d.doel) {
      const dx = d.doel[0] - p.x, dz = d.doel[1] - p.z, l = Math.hypot(dx, dz), v = soort === 'eend' ? .12 : .2;
      if (l < .03) { d.doel = null; d.wacht = 2 + Math.random() * 6; }
      else { p.x += dx / l * v * dt; p.z += dz / l * v * dt; draai(d.o, Math.atan2(dx, dz), dt * 3); p.y = basis + (soort === 'eend' ? 0 : Math.abs(Math.sin(tijd * 7 + d.fase)) * (soort === 'konijn' ? .06 : soort === 'kameel' ? .008 : .02)); }
    } else {
      p.y = basis; d.wacht -= dt;
      if (d.wacht < 0) { const a = Math.random() * 6.28, r = Math.random() * .6; d.doel = [t.x + Math.cos(a) * r, t.z + Math.sin(a) * r]; }
    }
  }
}
function draai(o, doel, f) { let v = (doel - o.rotation.y) % 6.283; if (v > Math.PI) v -= 6.283; if (v < -Math.PI) v += 6.283; o.rotation.y += v * Math.min(1, f); }

// Een tegel neerleggen (type = null haalt hem weg); werkt buren en open plekken bij.
function legTegel(q, r, type, { anim = false, herstel = null, rot = null } = {}) {
  const k = sleutel(q, r), oud = tegels.get(k), losse = [];
  if (oud) { buren(oud).forEach((b, d) => { if (b) b.rl = b.rl.filter(x => x !== (d + 3) % 6); }); ruim(oud); zetDier(oud, null); wisSpeciaal(oud); rokers.delete(oud); tegels.delete(k); if (!laden) for (const b of buren(oud)) if (b) { koppelWater(b); if (is(b, 'rivier')) losse.push(...b.rl.map(d => buur(b, d))); } }
  let t = null;
  if (type) {
    t = maakTegel(q, r, type);
    tegels.set(k, t);
    if (herstel) pasToe(t, herstel); else if (t.deel) t.rot = rot ?? besteRot(t);
    if (!herstel?.r) verbindRivier(t);
  }
  if (laden) return t;
  if (t) { kleed(t); if (anim) { t.anim = 0; animaties.add(t); } }
  for (const [a, b] of DIRS) { const n = tegels.get(sleutel(q + a, r + b)); if (n) { const bezig = animaties.has(n); kleed(n); if (bezig) animaties.add(n); } plek(q + a, r + b); }
  for (const b of losse) if (b && is(b, 'water')) kleed(b);
  plek(q, r); veranderd();
  return t;
}
function plek(q, r) {
  const k = sleutel(q, r), vrij = !tegels.has(k) && DIRS.some(([a, b]) => tegels.has(sleutel(q + a, r + b)));
  if (vrij && !open.has(k)) { const [x, z] = midden(q, r); open.set(k, plaats(P.ring, x, -.02, z)); }
  if (!vrij && open.has(k)) { const s = open.get(k); s.pool.weg(s.id); open.delete(k); }
}

// De hand: je krijgt steeds een tegel uit een geschudde zak, en ziet welke erna komt.
let hand = [], zak = [], punten = {};
let missie = null; // null in de eindeloze modus, anders { id, over, sterren, klaar }
const missieInfo = () => era.missies.find(m => m.id === missie?.id);
function vulHand() {
  while (hand.length < 3) {
    if (!zak.length) { const M = missieInfo(); zak = TYPES.flatMap(t => Array.from({ length: M?.zak ? M.zak[t] || 0 : era.tegels[t].zak }, () => { const m = era.mengsels[t]; return m && Math.random() < (M?.meng ?? era.mengkans) ? t + '+' + m[Math.floor(Math.random() * m.length)] : t; })); for (let i = zak.length; i--;) { const j = Math.floor(Math.random() * (i + 1)); [zak[i], zak[j]] = [zak[j], zak[i]]; } }
    hand.push(zak.shift());
  }
}
// Wat levert deze tegel op deze plek op?
// Punten voor een nog niet gelegde tegel, per soort: elke passende zijde telt, een grote
// groep telt extra, groepen verbinden levert een bonus op, en bij een project telt alles dubbel.
function telPunten(t) {
  const uit = {}; let verbonden = 0;
  for (const s of delen(t.deel ? t.type + '+' + t.deel : t.type)) {
    const passend = buren(t).filter((b, d) => b && (s === 'rivier' ? is(b, s) : zijSoort(t, d) === s && zijSoort(b, (d + 3) % 6) === s)); if (!passend.length) continue;
    const groepen = []; for (const b of passend) if (!groepen.some(g => g.includes(b))) groepen.push(groep(b, s));
    const omvang = groepen.reduce((a, g) => a + g.length, 1), dubbel = groepen.some(g => g.some(b => b.pr?.soort === s)) ? 2 : 1;
    uit[s] = (passend.length + Math.min(10, Math.floor(omvang / 3)) + 5 * (groepen.length - 1)) * dubbel; verbonden = Math.max(verbonden, groepen.length);
  }
  const m = mondingen(t); if (m) for (const s of ['rivier', 'water']) uit[s] = (uit[s] || 0) + 2 * m;
  return { per: uit, som: som(uit), verbonden, monding: m };
}
// Projecten: drie vrije tegels van dezelfde soort rond een hoekpunt
const projectKost = s => era.projectkost[0] + era.projectkost[1] * [...tegels.values()].filter(t => t.pr?.soort === s && t.pr.v < 2).length;
function zetProject(t, soort, v, n = 0) { const [x, z] = punt(v); t.pr = { soort, v, n, id: `${Math.round((t.x + x) * 10)}/${Math.round((t.z + z) * 10)}` }; }
function projectPlekken(s) {
  const kan = t => is(t, s) && !t.super && !t.pr && !t.gebs.length, l = [];
  for (const t of tegels.values()) if (kan(t)) for (const v of [0, 1]) { const a = buur(t, v), b = buur(t, v + 1); if (kan(a) && kan(b)) { const [x, z] = punt(v); l.push({ x: t.x + x, z: t.z + z, drie: [[t, v], [a, v + 2], [b, v + 4]] }); } }
  return l;
}
function kansOp(q, r, h) {
  let uit = null;
  for (const soort of delen(h)) {
    const g = new Set(); for (const [a, b] of DIRS) { const t = tegels.get(sleutel(q + a, r + b)); if (is(t, soort) && !g.has(t)) groep(t, soort).forEach(x => g.add(x)); }
    if (Math.floor((g.size + 1) / 5) > [...g].filter(t => t.super === soort).length) return 'super';
    if (driehoek(q, r, soort)) uit = 'driehoek';
  }
  return uit;
}
const kansen = [];
function toonKansen() {
  kansen.splice(0).forEach(s => s.pool.weg(s.id));
  if (modus === 'project') { if (punten[project] >= projectKost(project)) for (const p of projectPlekken(project)) kansen.push(plaats(P.kans, p.x, .05, p.z, { s: .5 })); return; }
  if (modus === 'natuur' && !(missie && !missie.over)) for (const k of open.keys()) { const [q, r] = k.split(',').map(Number); if (kansOp(q, r, hand[0])) { const [x, z] = midden(q, r); kansen.push(plaats(P.kans, x, -.015, z)); } }
}

// Opslaan: [q, r, type, extra?]
let laden = false;
const af = v => Math.round(v * 100) / 100;
function extra(t) {
  const e = {};
  if (t.trees?.some(b => b.g < 1)) e.b = t.trees.map(b => af(b.g));
  if (t.groei < 1) e.g = af(t.groei);
  if (t.super) e.S = t.super;
  if (t.pr) e.P = [t.pr.soort, t.pr.v, t.pr.n];
  if (t.deel) e.d = [t.deel, t.rot];
  if (is(t, 'rivier')) e.r = t.rl.slice();
  if (t.gebs.length) e.H = t.gebs.map(g => [g.id, g.p, g.af ? 1 : 0, g.in]);
  if (t.spoor.some(Boolean)) e.s = t.spoor.slice();
  return e;
}
const getal = (v, a, b) => Math.min(b, Math.max(a, Number(v) || 0));
function pasToe(t, e) {
  if (Array.isArray(e.d) && geldig(t.type + '+' + e.d[0])) { t.deel = e.d[0]; t.rot = Math.floor(getal(e.d[1], 0, 5)); }
  if (Array.isArray(e.r)) t.rl = e.r.filter(d => Number.isInteger(d) && d >= 0 && d < 6).slice(0, 3);
  if (Array.isArray(e.b) && e.b.length && is(t, 'bos')) t.trees = e.b.slice(0, 6).map(g => ({ g: getal(g, 0, 1) }));
  if (e.g !== undefined) t.groei = getal(e.g, 0, 1);
  if (Array.isArray(e.P) && is(t, e.P[0]) && HOEK[e.P[1]]) zetProject(t, e.P[0], e.P[1], e.P[2] === 1 ? 1 : 0);
  if (e.S) t.super = is(t, e.S) ? e.S : t.type;
  // Oudere werelden hadden een gebouw per tegel (e.h), nu meerdere (e.H).
  for (const [id, p, klaar, inn, van] of Array.isArray(e.H) ? e.H.filter(Array.isArray) : Array.isArray(e.h) ? [[e.h[0], 0, e.h[1], e.h[2]]] : []) {
    if (!Object.hasOwn(GEBOUW, id) || !HOEK[p] || t.gebs.some(g => g.p === p)) continue;
    const g = maakGeb(id, p, id === 'kamp' || !!klaar); for (const m in g.in) g.in[m] = getal(inn?.[m], 0, era.recepten[id].kost[m]); if (van) g.van = van; t.gebs.push(g);
  }
  if (Array.isArray(e.s)) t.spoor = t.spoor.map((_, i) => getal(e.s[i], 0, 40));
}
const bewaar = () => ({ v: 1, tijdperk: eraId, voorraad: { ...voorraad }, punten: { ...punten }, hand: [...hand, ...zak.slice(0, 40)], gevonden: [...gevonden], tegels: [...tegels.values()].map(t => { const e = extra(t), a = [t.q, t.r, t.type]; if (Object.keys(e).length) a.push(e); return a; }) });
function laad(d) {
  if (!d || d.v !== 1 || !Array.isArray(d.tegels)) return false;
  const lijst = d.tegels.filter(a => Array.isArray(a) && Number.isInteger(a[0]) && Number.isInteger(a[1]) && Object.hasOwn(era.tegels, a[2]));
  if (!lijst.some(a => a[3]?.h?.[0] === 'kamp' || (Array.isArray(a[3]?.H) && a[3].H.some(h => h?.[0] === 'kamp')))) return false;
  laden = true;
  for (const t of [...tegels.values()]) legTegel(t.q, t.r, null);
  for (const [k, s] of [...open]) { s.pool.weg(s.id); open.delete(k); }
  voorraad = Object.fromEntries(MATS.map(m => [m, Math.floor(getal(d.voorraad?.[m], 0, 9999))]));
  gevonden = new Set((Array.isArray(d.gevonden) ? d.gevonden : []).filter(i => Object.hasOwn(era.ontdekkingen, i)));
  punten = Object.fromEntries(TYPES.map(s => [s, Math.floor(getal(d.punten?.[s], 0, 99999))]));
  zak = (Array.isArray(d.hand) ? d.hand : []).filter(geldig).slice(0, 60); hand = []; vulHand();
  for (const [q, r, type, e] of lijst) legTegel(q, r, type, { herstel: e || {} });
  for (const t of tegels.values()) if (t.pr && !(zelfdeProject(t, buur(t, t.pr.v)) && zelfdeProject(t, buur(t, (t.pr.v + 1) % 6)))) t.pr = null;
  for (const t of tegels.values()) if (is(t, 'rivier')) { t.rl = t.rl.filter(d => { const b = buur(t, d); return is(b, 'water') || (is(b, 'rivier') && b.rl.includes((d + 3) % 6)); }); koppelWater(t); }
  for (const t of tegels.values()) { kleed(t); for (const [a, b] of DIRS) plek(t.q + a, t.r + b); }
  laden = false; veranderd();
  return true;
}
const beginwereld = (start = era.start, hand = era.eerst) => ({ v: 1, voorraad: era.voorraad, gevonden: ['hut'], hand, tegels: start.map(([q, r, t, g]) => g ? [q, r, t, { H: g.map((id, p) => [id, p, 1, {}]) }] : [q, r, t]) });

// Rustige teruggroei, een keer per seconde
function groei(s) {
  for (const t of tegels.values()) {
    if (t.trees?.some(b => b.g < 1)) {
      const f = tegelsDichtbij(t, 2, b => heeft(b, 'put')) ? 2 : 1;
      for (const b of t.trees) if (b.g < 1) { b.g = Math.min(1, b.g + s / 75 * f); if (b.slot && !b.valt) toonBoom(b); }
    }
    if (t.halmen && t.groei < 1) { t.groei = Math.min(1, t.groei + s / 45 * (tegelsDichtbij(t, 2, b => heeft(b, 'boerderij')) ? 2 : 1)); toonAkker(t); }
  }
}
function animeer(dt) {
  for (const t of animaties) {
    t.anim = Math.min(1, (t.anim ?? 1) + dt * 1.9);
    const u = t.anim, val = (1 - Math.min(1, u * 2)) ** 2 * 1.3 - Math.sin(Math.min(1, Math.max(0, u - .45) * 3) * Math.PI) * .06;
    const pop = Math.max(0, (u - .4) / .6), f = 1 + 2.4 * (pop - 1) ** 3 + 1.4 * (pop - 1) ** 2;
    for (const s of t.slots) { const basis = s.pool === P.plak || s.pool === P.aarde || s.pool === P.water || s.pool.basis; zet(s, basis ? 1 : Math.max(0, f) * (s.f ?? 1), val); }
    if (u >= 1) { animaties.delete(t); kleed(t); }
  }
  for (const t of huppen) { // vrolijk hupje van tegels die samen iets vormen
    if (animaties.has(t)) continue; t.hup += dt * 1.8; const u = Math.max(0, Math.min(1, t.hup));
    for (const s of t.slots) zet(s, s.f ?? 1, Math.sin(u * Math.PI) * .22);
    if (u >= 1) { huppen.delete(t); kleed(t); }
  }
}
