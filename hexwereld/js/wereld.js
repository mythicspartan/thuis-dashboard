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

const tegels = new Map(), open = new Map(), dieren = new Map(), molens = new Map(), vuren = new Map(), rokers = new Set(), animaties = new Set();
let voorraad = {}, gevonden = new Set();
const buur = (t, d) => tegels.get(sleutel(t.q + DIRS[d][0], t.r + DIRS[d][1]));
const buren = t => DIRS.map((_, d) => buur(t, d));
const tel = (t, type) => buren(t).filter(b => b?.type === type).length;

const maakTegel = (q, r, type) => ({ q, r, k: sleutel(q, r), type, trees: null, groei: 1, geb: null, spoor: [0, 0, 0, 0, 0, 0], slots: [], ...(([x, z]) => ({ x, z }))(midden(q, r)) });
// Rustpunt op een tegel, en de route van daar naar een rand.
const rust = t => t.geb ? [0, .45] : t.type === 'berg' ? [0, .62] : t.type === 'bos' ? [0, .1] : [0, 0];
function naarRand(t, d) {
  const p = [rust(t)];
  if ((t.geb || t.type === 'berg') && (d === 1 || d === 2)) p.push([(d === 1 ? 1 : -1) * .62, -.05]);
  p.push(RAND[d]);
  return p;
}
const SPOOR = 10; // zo vaak gelopen voordat er een pad zichtbaar is
const lijnstukken = t => t.spoor.flatMap((n, d) => n < SPOOR ? [] : naarRand(t, d).slice(1).map((p, i) => [naarRand(t, d)[i], p]));
function bijPad(st, x, z, m = .17) {
  return st.some(([a, b]) => { const dx = b[0] - a[0], dz = b[1] - a[1], u = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(x - a[0] - u * dx, z - a[1] - u * dz) < m; });
}

function ruim(t) { for (const s of t.slots) s.pool.weg(s.id); t.slots = []; animaties.delete(t); }
const boomMaat = g => .18 + .82 * g;
const graanKleur = g => _c.set(0x86b84a).lerp(kl(0xf0c14f), Math.max(0, g * 1.4 - .4));

// Bouwt alle zichtbare onderdelen van een tegel opnieuw op. Vaste zaad per plek, dus stabiel.
function kleed(t) {
  ruim(t);
  const rnd = toeval(zaadVan(t.q, t.r)), R = (a, b) => a + rnd() * (b - a), nb = buren(t), n = type => nb.filter(b => b?.type === type).length;
  const pad = lijnstukken(t), put = (pool, x, y, z, o) => { const s = plaats(pool, t.x + x, y, t.z + z, o); t.slots.push(s); return s; };
  const strooi = (aantal, min, max, f, vrij = .15) => { for (let i = 0, a = R(0, 6.28); i < aantal; i++, a += 2.4) { const r = Math.sqrt(R(min * min, max * max)), x = Math.cos(a) * r, z = Math.sin(a) * r; if (!bijPad(pad, x, z, vrij) && !(t.geb && Math.abs(x) < .45 && z < .2 && z > -.55)) f(x, z, i); } };
  const tint = R(-.018, .018);
  const kleur = kl(era.tegels[t.type].kleur).offsetHSL(tint * .4, 0, tint);
  let dier = null;
  put(P.aarde, 0, 0, 0);
  if (t.type === 'water') {
    put(P.water, 0, 0, 0, { c: kleur });
    nb.forEach((b, d) => { if (b && b.type !== 'water') put(P.oever, 0, .0, 0, { ry: d * Math.PI / 3, c: b.type === 'berg' ? 0x9aa08f : 0xe9d6a0 }); });
    const land = nb.map((b, d) => b && b.type !== 'water' ? d : -1).filter(d => d >= 0);
    for (const d of land) if (rnd() < .6) for (let i = 0; i < 3; i++) { const u = R(-.3, .3), [ex, ez] = RAND[d], x = ex * .78 - ez * u, z = ez * .78 + ex * u; if (!bijPad(pad, x, z, .2)) put(P.riet, x, -.12, z, { ry: R(0, 6), s: R(.7, 1.1) }); }
    if (land.length) strooi(4, .1, .55, (x, z) => put(P.lelie, x, -.085, z, { ry: R(0, 6), s: R(.7, 1.3) }), .25);
    if (n('water') >= 3 && land.length) { dier = 'eend'; ontdek('eend'); }
  } else put(P.plak, 0, 0, 0, { c: kleur });

  if (t.type === 'weide') {
    strooi(t.geb ? 6 : 9, .15, .82, (x, z, i) => i % 4 === 3 ? put(P.bloem, x, 0, z, { s: R(.7, 1), c: rnd() < .5 ? 0xffffff : 0xffe066 }) : put(P.pol, x, 0, z, { ry: R(0, 6), s: R(.7, 1.2) }));
    if (rnd() < .3 && !t.geb) strooi(1, .4, .7, (x, z) => put(P.kei, x, 0, z, { ry: R(0, 6), s: R(.6, 1.1) }));
    if (rnd() < .22 && !t.geb && !pad.length) { const a = R(0, 6), s = put(P.eik, Math.cos(a) * .55, 0, Math.sin(a) * .55, { s: R(.8, 1), ry: a }); s.boompje = 1; }
    if (n('water') === 0 && tegelsDichtbij(t, 2, b => b.geb?.id === 'hooiberg' && b.geb.af)) dier = 'schaap';
  }
  if (t.type === 'bos') {
    const oud = n('bos') >= 4, soort = rnd();
    t.trees ??= Array.from({ length: 6 }, () => ({ g: 1 }));
    t.trees.forEach((b, i) => {
      const a = i / 6 * 6.283 + R(-.3, .3) + .3, r = i % 2 ? R(.62, .72) : R(.4, .5);
      b.x = Math.cos(a) * r; b.z = Math.sin(a) * r;
      const k = rnd() < .25 ? rnd() : soort, pool = k < .5 ? P.den : k < .82 ? P.eik : P.berk, v = R(.86, 1);
      b.maat = R(.85, 1.12) * (oud ? 1.25 : 1);
      b.slot = put(pool, b.x, 0, b.z, { s: b.maat, ry: R(0, 6), c: _c.setRGB(v, v, v * .95).clone() });
      b.stronk = put(P.stronk, b.x, 0, b.z); toonBoom(b);
    });
    strooi(5, .1, .8, (x, z) => put(P.pol, x, 0, z, { ry: R(0, 6), s: R(.8, 1.2), c: 0xc9e0b0 }));
    if (oud) { dier = 'hert'; ontdek('hert'); }
  }
  if (t.type === 'bloemen') {
    const K = [[0xff8fb1, 0xffffff, 0xffd84f], [0x9c8cf0, 0xffffff, 0xd68ce8], [0xff7a55, 0xffc94a, 0xffffff]][Math.floor(rnd() * 3)];
    strooi(34, .05, .84, x => 0); // zaad vooruit draaien zodat paden de kleuren niet veranderen
    for (let i = 0; i < 40; i++) { const a = R(0, 6.28), r = Math.sqrt(R(0, .7)), x = Math.cos(a) * r, z = Math.sin(a) * r, s = R(.8, 1.45), c = K[Math.floor(rnd() * 3)]; if (!bijPad(pad, x, z, .13)) put(P.bloem, x, 0, z, { s, c }); }
    if (n('bloemen') >= 2) { put(P.korf, .42, 0, -.4, { ry: .3 }); ontdek('korf'); }
    dier = 'vlinder';
  }
  if (t.type === 'akker') {
    const ry = Math.floor(rnd() * 3) * Math.PI / 3; t.halmen = [];
    for (let i = -3; i <= 3; i++) {
      const l = 2 * (.86 - Math.abs(i) * .11) * .93, c = Math.cos(ry), s = Math.sin(ry), z = i * .21;
      put(P.voor, z * s, 0, z * c, { ry, sx: l, c: i % 2 ? 0xa67843 : 0xb08250 });
      for (let x = -l / 2 + .12; x < l / 2; x += .2) { const wx = x * c + z * s, wz = -x * s + z * c, m = R(.85, 1.15); if (!bijPad(pad, wx, wz, .14)) { const h = put(P.graan, wx, .03, wz, { ry: R(0, 6) }); h.maat = m; t.halmen.push(h); } }
    }
    toonAkker(t);
  }
  if (t.type === 'berg') {
    const b = n('berg'), hoog = .75 + b * .13, sneeuw = b >= 3, pool = sneeuw ? P.sneeuwtop : P.top;
    put(pool, 0, 0, -.14, { sx: .72, sy: hoog, sz: .64, ry: R(0, 6) });
    put(P.top, -.46, 0, .16, { sx: .36, sy: hoog * .5, sz: .34, ry: R(0, 6) });
    put(P.top, .45, 0, .2, { sx: .34, sy: hoog * .38, sz: .34, ry: R(0, 6) });
    strooi(4, .6, .84, (x, z) => put(P.kei, x, 0, z, { ry: R(0, 6), s: R(.7, 1.5) }));
    if (sneeuw) ontdek('sneeuw');
    const w = nb.findIndex(x => x?.type === 'water');
    if (w >= 0) {
      const [ex, ez] = RAND[w], l = Math.hypot(ex, ez), ux = ex / l, uz = ez / l, a = [ux * .2, hoog * .66, -.14 + uz * .2], e = [ux * .8, .02, uz * .8];
      const dx = e[0] - a[0], dy = e[1] - a[1], dz = e[2] - a[2], plat = Math.hypot(dx, dz);
      put(P.val, (a[0] + e[0]) / 2, (a[1] + e[1]) / 2, (a[2] + e[2]) / 2, { ry: Math.atan2(dx, dz), rx: Math.atan2(-dy, plat), sx: .17, sz: Math.hypot(plat, dy) + .06 });
      put(P.val, ux * .87, -.06, uz * .87, { ry: Math.atan2(ux, uz), rx: .75, sx: .2, sz: .26 });
      ontdek('waterval');
    }
  }
  // Paden, of planken over water
  for (const [a, b] of pad) {
    const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz), ry = Math.atan2(dx, dz);
    if (l < .05) continue;
    if (t.type === 'water') { for (let u = .06; u < l; u += .125) put(P.plank, a[0] + dx * u / l, -.03, a[1] + dz * u / l, { ry: ry + R(-.06, .06) }); ontdek('brug'); }
    else put(P.pad, a[0] + dx / 2, .001 + R(0, .003), a[1] + dz / 2, { ry, sz: l + .1, c: t.type === 'berg' ? 0xb3ab97 : 0xdcc48f });
  }
  // Gebouw
  zetSpeciaal(molens, t, null); zetSpeciaal(vuren, t, null); rokers.delete(t);
  if (t.geb) {
    const G = GEBOUW[t.geb.id];
    t.geb.slot = put(G.pool, 0, 0, 0);
    if (t.geb.af) {
      if (G.raam) put(G.raam, 0, 0, 0);
      if (G.gloed) put(P.gloed, G.gloed[0], .025, G.gloed[1], { s: G.gloed[2] });
      if (G.rook) rokers.add(t);
      if (G.wieken) zetSpeciaal(molens, t, GEOwiek, G.wieken);
      if (G.vuur) zetSpeciaal(vuren, t, GEOvuur, G.vuur);
      if (G.bewoners) { put(P.pol, -.45, 0, .2, { s: 1.2 }); put(P.bloem, .42, 0, .16, { c: 0xff8fb1 }); put(P.bloem, .36, 0, .22, { c: 0xffe066 }); }
    } else { put(P.steiger, 0, 0, -.02); toonBouw(t); }
  }
  zetDier(t, dier);
}
function zetSpeciaal(m, t, geo, p) {
  const o = m.get(t.k); if (o) { scene.remove(o); m.delete(t.k); }
  if (geo) { const o = new THREE.Mesh(geo, geo === GEOvuur ? new THREE.MeshBasicMaterial({ vertexColors: true }) : MAT); o.position.set(t.x + p[0], p[1], t.z + p[2]); o.castShadow = geo !== GEOvuur; scene.add(o); m.set(t.k, o); }
}
function toonBoom(b) { zet(b.slot, b.g < .04 ? 0 : boomMaat(b.g)); zet(b.stronk, b.g < .45 ? 1 : 0); }
function toonAkker(t) { const c = graanKleur(t.groei).clone(); for (const h of t.halmen) { h.sy = h.maat * (.15 + .85 * t.groei); h.sx = h.sz = .6 + .4 * t.groei; zet(h); verf(h, c); } }
const som = o => Object.values(o).reduce((a, b) => a + b, 0);
function toonBouw(t) { const f = som(t.geb.in) / som(era.recepten[t.geb.id].kost); t.geb.slot.sy = .04 + .9 * f; zet(t.geb.slot); }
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
  const lijst = Array.from({ length: { hert: 1, eend: 2, schaap: 2, vlinder: 3 }[soort] }, (_, i) => {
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
    const basis = soort === 'eend' ? -.075 + Math.sin(tijd * 1.6 + d.fase) * .008 : 0;
    if (d.doel) {
      const dx = d.doel[0] - p.x, dz = d.doel[1] - p.z, l = Math.hypot(dx, dz), v = soort === 'eend' ? .12 : .2;
      if (l < .03) { d.doel = null; d.wacht = 2 + Math.random() * 6; }
      else { p.x += dx / l * v * dt; p.z += dz / l * v * dt; draai(d.o, Math.atan2(dx, dz), dt * 3); p.y = basis + (soort === 'eend' ? 0 : Math.abs(Math.sin(tijd * 7 + d.fase)) * .02); }
    } else {
      p.y = basis; d.wacht -= dt;
      if (d.wacht < 0) { const a = Math.random() * 6.28, r = Math.random() * .6; d.doel = [t.x + Math.cos(a) * r, t.z + Math.sin(a) * r]; }
    }
  }
}
function draai(o, doel, f) { let v = (doel - o.rotation.y) % 6.283; if (v > Math.PI) v -= 6.283; if (v < -Math.PI) v += 6.283; o.rotation.y += v * Math.min(1, f); }

// Een tegel neerleggen (type = null haalt hem weg); werkt buren en open plekken bij.
function legTegel(q, r, type, { anim = false, geb = null, herstel = null } = {}) {
  const k = sleutel(q, r), oud = tegels.get(k);
  if (oud) { ruim(oud); zetDier(oud, null); zetSpeciaal(molens, oud, null); zetSpeciaal(vuren, oud, null); rokers.delete(oud); tegels.delete(k); }
  let t = null;
  if (type) {
    t = maakTegel(q, r, type);
    if (herstel) pasToe(t, herstel); else { if (geb) t.geb = geb; if (oud) t.spoor = oud.spoor; }
    tegels.set(k, t);
  }
  if (laden) return t;
  if (t) { kleed(t); if (anim) { t.anim = 0; animaties.add(t); } }
  for (const [a, b] of DIRS) { const n = tegels.get(sleutel(q + a, r + b)); if (n) { const bezig = animaties.has(n); kleed(n); if (bezig) animaties.add(n); } plek(q + a, r + b); }
  plek(q, r); veranderd();
  return t;
}
function plek(q, r) {
  const k = sleutel(q, r), vrij = !tegels.has(k) && DIRS.some(([a, b]) => tegels.has(sleutel(q + a, r + b)));
  if (vrij && !open.has(k)) { const [x, z] = midden(q, r); open.set(k, plaats(P.ring, x, -.02, z)); }
  if (!vrij && open.has(k)) { const s = open.get(k); s.pool.weg(s.id); open.delete(k); }
}

// Opslaan: [q, r, type, extra?]
let laden = false;
const af = v => Math.round(v * 100) / 100;
function extra(t) {
  const e = {};
  if (t.trees?.some(b => b.g < 1)) e.b = t.trees.map(b => af(b.g));
  if (t.type === 'akker' && t.groei < 1) e.g = af(t.groei);
  if (t.geb) e.h = [t.geb.id, t.geb.af ? 1 : 0, t.geb.in || {}];
  if (t.spoor.some(Boolean)) e.s = t.spoor.slice();
  return e;
}
const getal = (v, a, b) => Math.min(b, Math.max(a, Number(v) || 0));
function pasToe(t, e) {
  if (Array.isArray(e.b) && t.type === 'bos') t.trees = Array.from({ length: 6 }, (_, i) => ({ g: getal(e.b[i] ?? 1, 0, 1) }));
  if (e.g !== undefined) t.groei = getal(e.g, 0, 1);
  if (Array.isArray(e.h) && Object.hasOwn(GEBOUW, e.h[0]) && (e.h[0] === 'kamp' || era.recepten[e.h[0]])) {
    const id = e.h[0]; t.geb = { id, af: id === 'kamp' || !!e.h[1], in: {}, onderweg: {} };
    if (id !== 'kamp') for (const m in era.recepten[id].kost) { t.geb.in[m] = getal(e.h[2]?.[m], 0, era.recepten[id].kost[m]); }
  }
  if (Array.isArray(e.s)) t.spoor = t.spoor.map((_, i) => getal(e.s[i], 0, 40));
}
const bewaar = () => ({ v: 1, tijdperk: eraId, voorraad: { ...voorraad }, gevonden: [...gevonden], tegels: [...tegels.values()].map(t => { const e = extra(t), a = [t.q, t.r, t.type]; if (Object.keys(e).length) a.push(e); return a; }) });
function laad(d) {
  if (!d || d.v !== 1 || !Array.isArray(d.tegels)) return false;
  const lijst = d.tegels.filter(a => Array.isArray(a) && Number.isInteger(a[0]) && Number.isInteger(a[1]) && Object.hasOwn(era.tegels, a[2]));
  if (!lijst.some(a => a[3]?.h?.[0] === 'kamp')) return false;
  laden = true;
  for (const t of [...tegels.values()]) legTegel(t.q, t.r, null);
  for (const [k, s] of [...open]) { s.pool.weg(s.id); open.delete(k); }
  voorraad = Object.fromEntries(MATS.map(m => [m, Math.floor(getal(d.voorraad?.[m], 0, 9999))]));
  gevonden = new Set((Array.isArray(d.gevonden) ? d.gevonden : []).filter(i => Object.hasOwn(era.ontdekkingen, i)));
  for (const [q, r, type, e] of lijst) legTegel(q, r, type, { herstel: e || {} });
  for (const t of tegels.values()) { kleed(t); for (const [a, b] of DIRS) plek(t.q + a, t.r + b); }
  laden = false; veranderd();
  return true;
}
const beginwereld = () => ({ v: 1, voorraad: era.voorraad, gevonden: ['hut'], tegels: era.start.map(([q, r, t, g]) => g ? [q, r, t, { h: [g, 1, {}] }] : [q, r, t]) });

// Rustige teruggroei, een keer per seconde
function groei(s) {
  for (const t of tegels.values()) {
    if (t.trees?.some(b => b.g < 1)) {
      const f = tegelsDichtbij(t, 2, b => b.geb?.id === 'put' && b.geb.af) ? 2 : 1;
      for (const b of t.trees) if (b.g < 1) { b.g = Math.min(1, b.g + s / 75 * f); if (b.slot && !b.valt) toonBoom(b); }
    }
    if (t.type === 'akker' && t.groei < 1) { t.groei = Math.min(1, t.groei + s / 45 * (tegelsDichtbij(t, 2, b => b.geb?.id === 'boerderij' && b.geb.af) ? 2 : 1)); toonAkker(t); }
  }
}
function animeer(dt) {
  for (const t of animaties) {
    t.anim = Math.min(1, (t.anim ?? 1) + dt * 1.9);
    const u = t.anim, val = (1 - Math.min(1, u * 2)) ** 2 * 1.3 - Math.sin(Math.min(1, Math.max(0, u - .45) * 3) * Math.PI) * .06;
    const pop = Math.max(0, (u - .4) / .6), f = 1 + 2.4 * (pop - 1) ** 3 + 1.4 * (pop - 1) ** 2;
    for (const s of t.slots) { const basis = s.pool === P.plak || s.pool === P.aarde || s.pool === P.water || s.pool === P.oever; zet(s, basis ? 1 : Math.max(0, f), val); }
    if (u >= 1) { animaties.delete(t); kleed(t); }
  }
}
