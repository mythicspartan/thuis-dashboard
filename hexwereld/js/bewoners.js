// Bewoners werken een rij stapjes af: { ga }, { doe }, { fn }.
const bewoners = [];
const DUUR = t => era.tegels[t.type].loop;

// Dijkstra vanaf een tegel tot de eerste die aan doel(t) voldoet.
function zoek(van, doel, max = 1500) {
  const begin = tegels.get(van); if (!begin) return null;
  const kost = new Map([[van, 0]]), uit = new Map(), klaar = new Set(), heap = [[0, van]];
  const op = e => { let i = heap.push(e) - 1; while (i) { const p = i - 1 >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const af = () => { const e = heap[0], l = heap.pop(); if (heap.length) { heap[0] = l; for (let i = 0; ;) { let c = 2 * i + 1; if (c >= heap.length) break; if (heap[c + 1]?.[0] < heap[c][0]) c++; if (heap[i][0] <= heap[c][0]) break; [heap[i], heap[c]] = [heap[c], heap[i]]; i = c; } } return e; };
  while (heap.length && klaar.size < max) {
    const [c, k] = af(); if (klaar.has(k)) continue; klaar.add(k);
    const t = tegels.get(k);
    if (doel(t)) { const pad = [k]; for (let x = k; uit.has(x);) pad.unshift(x = uit.get(x)); return pad; }
    DIRS.forEach((_, d) => { const b = buur(t, d); if (!b || klaar.has(b.k)) return; const n = c + (zelfdeProject(t, b) ? 9 : 0) + DUUR(b) * (t.spoor[d] >= SPOOR ? .7 : 1); if (n < (kost.get(b.k) ?? 1e9)) { kost.set(b.k, n); uit.set(b.k, k); op([n, b.k]); } });
  }
  return null;
}

class Bewoner {
  constructor(thuis, i) {
    this.thuis = thuis; const t = tegels.get(thuis);
    this.nr = i; this.o = new THREE.Group(); this.o.scale.setScalar(.64); this.lijf = new THREE.Mesh(GEOmens[i % 6], MAT); this.lijf.castShadow = true;
    this.werktuig = new THREE.Mesh(GEOgereedschap, MAT); this.werktuig.position.set(.09, .16, .06); this.werktuig.visible = false;
    this.last = new THREE.Mesh(GEOdraag.hout, MAT); this.last.visible = false;
    this.o.add(this.lijf, this.werktuig, this.last); scene.add(this.o);
    const [x, z] = rust(t); this.o.position.set(t.x + x + (Math.random() - .5) * .2, 0, t.z + z);
    this.hier = thuis; this.rij = []; this.punten = null; this.fase = Math.random() * 9; this.pauze = Math.random() * 2; this.slaapt = false;
  }
  deur() { const l = tegels.get(this.thuis)?.gebs.filter(woont) || [], g = l[this.nr % l.length]; return g ? plekPunt(g.p, .3) : null; }
  draag(m) { this.last.visible = !!m; if (m) this.last.geometry = GEOdraag[m]; }
  stop() { const u = this.terug; this.terug = null; u?.(); this.rij = []; this.punten = null; this.actie = null; this.draag(null); this.werktuig.visible = false; this.slaapt = false; this.pauze = .5 + Math.random(); }
  weg() { this.stop(); scene.remove(this.o); }
  stap(dt, tijd) {
    if (!tegels.has(this.hier)) { this.stop(); this.hier = this.thuis; const t = tegels.get(this.thuis); if (!t) return; this.o.position.set(t.x, 0, t.z); }
    this.o.visible = !this.slaapt; this.lijf.rotation.x = 0; this.lijf.position.y = 0;
    if (this.pauze > 0) { this.pauze -= dt; return; }
    if (!this.actie) { if (!this.rij.length) this.kies(); this.actie = this.rij.shift(); if (!this.actie) { this.pauze = 1.5; return; } this.begin(); if (!this.actie) return; }
    const a = this.actie;
    if (a.ga) this.loop(dt, tijd);
    else if (a.slaap) { if (!slaaptijd()) { this.slaapt = false; this.actie = null; } }
    else if (a.doe) {
      a.t = (a.t || 0) + dt;
      if (a.werk) { const s = Math.sin(a.t * 7); this.werktuig.rotation.x = .5 + s * .9; this.lijf.rotation.x = .08 + s * .06; const n = Math.floor((a.t * 7 - 1.57) / 6.283); if (n > (a.n ?? 0)) { a.n = n; geluid.tik(a.klank, this.o.position); a.tik?.(); } }
      if (a.t >= a.doe) { this.werktuig.visible = false; this.actie = null; }
    }
  }
  begin() {
    const a = this.actie;
    if (a.fn) { this.actie = null; if (a.fn() === false) this.stop(); return; }
    if (a.slaap) { this.slaapt = true; return; }
    if (a.doe) { this.werktuig.visible = !!a.werk; if (a.kijk) this.o.rotation.y = Math.atan2(a.kijk[0] - this.o.position.x, a.kijk[1] - this.o.position.z); return; }
    const pad = zoek(this.hier, t => t.k === a.ga); if (!pad) { this.stop(); this.pauze = 2; return; }
    this.punten = [];
    const zetp = (t, p, x) => this.punten.push({ x: t.x + p[0], z: t.z + p[1], k: t.k, ...x });
    zetp(tegels.get(this.hier), rust(tegels.get(this.hier)));
    for (let i = 0; i + 1 < pad.length; i++) {
      const t = tegels.get(pad[i]), n = tegels.get(pad[i + 1]), d = DIRS.findIndex(([q, r]) => t.q + q === n.q && t.r + r === n.r);
      naarRand(t, d).slice(1).forEach(p => zetp(t, p));
      const terug = naarRand(n, (d + 3) % 6).reverse().slice(1); terug.forEach((p, j) => zetp(n, p, j === 0 ? { over: [t.k, d] } : {}));
    }
    if (a.bij) zetp(tegels.get(a.ga), a.bij);
  }
  loop(dt, tijd) {
    let rest = dt * .62 * tempo; const p = this.o.position;
    while (rest > 0 && this.punten.length) {
      const n = this.punten[0]; if (!tegels.has(n.k)) { this.stop(); return; }
      const dx = n.x - p.x, dz = n.z - p.z, l = Math.hypot(dx, dz);
      if (l > .001) draai(this.o, Math.atan2(dx, dz), dt * 9);
      if (l > rest) { p.x += dx / l * rest; p.z += dz / l * rest; rest = 0; }
      else { p.x = n.x; p.z = n.z; rest -= l; this.hier = n.k; if (n.over && !this.slentert) slijt(...n.over); this.punten.shift(); }
    }
    this.lijf.position.y = Math.abs(Math.sin(tijd * 9 + this.fase)) * .025;
    if (!this.punten.length) { this.punten = null; this.actie = null; }
  }
  kies() {
    const huis = this.thuis; this.slentert = false;
    if (slaaptijd()) { this.rij = [{ ga: huis, bij: this.deur() }, { slaap: 1 }]; return; }
    if (this.bouw() || this.oogst()) return;
    const t = tegels.get(this.hier), b = buren(t).filter(b => b && b.type !== 'water' && b.type !== 'berg');
    const n = b[Math.floor(Math.random() * b.length)];
    this.slentert = true; // alleen doelgerichte wandelingen slijten een pad uit
    this.rij = [...(n ? [{ ga: n.k }] : []), { doe: 2 + Math.random() * 4 }];
  }
  bouw() {
    const huis = this.thuis;
    const pad = bouwplaatsen.size && zoek(this.hier, t => t.gebs.some(g => !g.af && this.taak(g)));
    if (!pad) return false;
    const t = tegels.get(pad.at(-1)), g = t.gebs.find(g => !g.af && this.taak(g)), m = this.taak(g), kan = () => !!tegels.get(t.k)?.gebs.includes(g);
    const bij = plekPunt(g.p, .3), kijk = plekPunt(g.p).map((v, i) => v + (i ? t.z : t.x));
    if (m === 'afmaken') {
      g.bezet = true; this.terug = () => { g.bezet = false; };
      this.rij = [{ ga: t.k, bij }, { doe: 3.5, werk: 1, klank: 'hamer', kijk }, { fn: () => { if (!kan()) return false; this.terug = null; maakAf(t, g); } }];
      return true;
    }
    const n = Math.min(2, era.recepten[g.id].kost[m] - g.in[m] - (g.onderweg[m] || 0), voorraad[m]);
    voorraad[m] -= n; g.onderweg[m] = (g.onderweg[m] || 0) + n; toonVoorraad();
    this.terug = () => { g.onderweg[m] -= n; voorraad[m] += n; toonVoorraad(); };
    this.rij = [{ ga: huis, bij: this.deur() }, { fn: () => { this.draag(m); } }, { ga: t.k, bij },
      { fn: () => { if (!kan()) return false; this.terug = null; this.draag(null); g.onderweg[m] -= n; g.in[m] += n; toonBouw(g); if (samen) samenGeb(t, g.p); veranderd(); } },
      { doe: 1.8, werk: 1, klank: 'hamer', kijk }];
    return true;
  }
  taak(g) {
    if (samen && g.van !== samen.id) return null; // ieders bewoners bouwen aan zijn eigen plannen
    const k = era.recepten[g.id].kost;
    for (const m in k) if (g.in[m] + (g.onderweg[m] || 0) < k[m] && voorraad[m] > 0) return m;
    return !g.bezet && Object.keys(k).every(m => g.in[m] >= k[m]) ? 'afmaken' : null;
  }
  oogst() {
    const nodig = Object.fromEntries(MATS.map(m => [m, -voorraad[m]]));
    for (const k of bouwplaatsen) for (const g of tegels.get(k)?.gebs || []) if (!g.af && !(samen && g.van !== samen.id)) for (const [m, v] of Object.entries(era.recepten[g.id].kost)) nodig[m] += v - g.in[m] - (g.onderweg[m] || 0) + 20;
    for (const m of MATS.slice().sort((a, b) => nodig[b] - nodig[a] + (Math.random() - .5) * 6)) {
      if (voorraad[m] >= 40 && nodig[m] < 0) continue;
      const M = era.materialen[m], pad = zoek(this.hier, t => is(t, M.bron) && (m !== 'hout' || t.trees?.some(b => b.g >= 1 && !b.bezet)) && (m !== 'graan' || (t.halmen?.length && t.groei >= 1 && !t.bezet)));
      if (!pad) continue;
      const t = tegels.get(pad.at(-1)), kan = () => tegels.get(t.k) === t;
      let bij, kijk, tik, pak;
      if (m === 'hout') {
        const b = t.trees.filter(b => b.g >= 1 && !b.bezet).sort(() => Math.random() - .5)[0], l = Math.hypot(b.x, b.z) || 1;
        b.bezet = true; this.terug = () => { b.bezet = false; };
        bij = [b.x * (1 - .2 / l), b.z * (1 - .2 / l)]; kijk = [t.x + b.x, t.z + b.z];
        tik = () => { if (kan()) zet(b.slot, 1, .012); };
        pak = () => { b.bezet = false; b.g = 0; vallend.push({ b, t, u: 0, ry: Math.atan2(b.x, b.z) }); b.valt = true; geluid.tik('val', this.o.position); };
      } else if (m === 'graan') {
        t.bezet = true; this.terug = () => { t.bezet = false; }; bij = [(Math.random() - .5) * .6, (Math.random() - .5) * .6];
        pak = () => { t.bezet = false; t.groei = 0; toonAkker(t); };
      } else { bij = [(Math.random() - .5) * .5, .66]; kijk = [t.x, t.z - .1]; pak = () => { }; }
      const n = M.per + (opVoor(t, M.bron) ? 1 : 0) + (m === 'graan' && [...molens.keys()].length ? 1 : 0);
      this.rij = [{ ga: t.k, bij }, { doe: M.duur, werk: 1, klank: m, kijk, tik }, { fn: () => { if (!kan()) return false; this.terug = null; pak(); veranderd(); } }, { doe: .6 }, { fn: () => { this.draag(m); } }, { ga: this.thuis, bij: this.deur() }, { fn: () => { voorraad[m] += n; this.draag(null); toonVoorraad(m); veranderd(); } }];
      return true;
    }
    return false;
  }
}

const vallend = [], bouwplaatsen = new Set();
let tempo = 1;
function valBomen(dt) {
  for (let i = vallend.length; i--;) {
    const v = vallend[i], weg = !v.t.slots.includes(v.b.slot) || animaties.has(v.t); v.u += dt / .9;
    if (weg || v.u >= 1) { v.b.valt = false; const s = v.b.slot; s.rx = 0; s.ry = v.oud ?? s.ry; if (!weg) toonBoom(v.b); vallend.splice(i, 1); continue; }
    const s = v.b.slot; v.oud ??= s.ry; s.ry = v.ry; s.rx = Math.min(1, v.u * v.u * 2.2) * 1.5; zet(s, v.u > .7 ? (1 - v.u) / .3 : 1);
    if (!v.los) { v.los = 1; zet(v.b.stronk); }
  }
}
function slijt(k, d) {
  const a = tegels.get(k); if (!a) return; const b = buur(a, d); if (!b) return; const e = (d + 3) % 6;
  a.spoor[d] = Math.min(40, a.spoor[d] + 1); b.spoor[e] = Math.min(40, b.spoor[e] + 1);
  if (a.spoor[d] === SPOOR || b.spoor[e] === SPOOR) { if (!animaties.has(a)) kleed(a); if (!animaties.has(b)) kleed(b); }
}
function maakAf(t, g) {
  g.af = true; g.bezet = false; kleed(t); if (samen) samenGeb(t, g.p);
  // Buren in de omtrek kunnen er iets bij krijgen, zoals schapen bij een hooiberg.
  if (g.id === 'hooiberg') tegelsDichtbij(t, 2, b => { if (b !== t && !animaties.has(b)) kleed(b); });
  geluid.klaar(); ontdek(g.id) || melding(`${era.recepten[g.id].naam} is klaar`);
  werkBewonersBij(); veranderd();
}
const woont = g => g.af ? (era.recepten[g.id]?.bewoners || GEBOUW[g.id].bewoners || 0) : 0;
const plaatsIn = t => t.gebs.reduce((a, g) => a + woont(g), 0);
let aantalBewoners = 0;
function werkBewonersBij() {
  bouwplaatsen.clear(); aantalBewoners = 0;
  let oven = false; const wil = new Map();
  for (const t of tegels.values()) if (t.gebs.length) { if (t.gebs.some(g => !g.af)) bouwplaatsen.add(t.k); const n = plaatsIn(t); if (n) wil.set(t.k, n); aantalBewoners += n; if (heeft(t, 'oven')) oven = true; }
  tempo = oven ? 1.2 : 1;
  for (let i = bewoners.length; i--;) { const b = bewoners[i], n = wil.get(b.thuis); if (n) wil.set(b.thuis, n - 1); else { b.weg(); bewoners.splice(i, 1); } }
  // Boven de 80 lopen niet alle bewoners meer zichtbaar rond.
  for (const [k, n] of wil) for (let i = 0; i < n && bewoners.length < 80; i++) bewoners.push(new Bewoner(k, volgnr++));
  if (aantalBewoners >= 10) ontdek('dorp');
  toonVoorraad();
}
let volgnr = 0;

// Zelf bouwen: het dorp groeit mee met de hoeveelheid natuur.
function zelfBouwen() {
  if (bouwplaatsen.size || slaaptijd()) return;
  const alle = [...tegels.values()], gebouwen = alle.flatMap(t => t.gebs), wonen = alle.filter(plaatsIn), huisjes = gebouwen.filter(woont).length;
  if (gebouwen.length >= 2 + alle.length / 3) return;
  const kan = id => Object.entries(era.recepten[id].kost).every(([m, v]) => voorraad[m] >= v);
  const aantal = id => gebouwen.filter(g => g.id === id).length;
  const extraas = ['put', 'hooiberg', 'oven', 'molen'].filter(id => kan(id) && aantal(id) < Math.floor(huisjes / 4));
  const huizen = ['huis', 'boerderij', 'hut'].filter(kan);
  const id = extraas.length && Math.random() < .5 ? extraas[Math.floor(Math.random() * extraas.length)] : huizen.length ? huizen[Math.floor(Math.random() ** 1.6 * huizen.length)] : null;
  if (!id) return;
  const plekken = alle.filter(t => vrijePlekken(t).length && !animaties.has(t)).map(t => [Math.min(...wonen.map(w => hexAfstand(w, t))) + Math.random() * 1.5 - tel(t, 'water') * .2, t]).sort((a, b) => a[0] - b[0]);
  if (!plekken.length || plekken[0][0] > 9) return;
  zetBouwplan(plekken[0][1], id, vrijePlekken(plekken[0][1])[0]); melding(`De bewoners beginnen aan een ${era.recepten[id].naam.toLowerCase()}`);
}
function zetBouwplan(t, id, p) {
  const g = maakGeb(id, p); t.gebs.push(g); kleed(t); bouwplaatsen.add(t.k); veranderd(); return g;
}
