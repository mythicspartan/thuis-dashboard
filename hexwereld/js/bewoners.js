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
    DIRS.forEach((_, d) => { const b = buur(t, d); if (!b || klaar.has(b.k)) return; const n = c + DUUR(b) * (t.spoor[d] >= SPOOR ? .7 : 1); if (n < (kost.get(b.k) ?? 1e9)) { kost.set(b.k, n); uit.set(b.k, k); op([n, b.k]); } });
  }
  return null;
}

class Bewoner {
  constructor(thuis, i) {
    this.thuis = thuis; const t = tegels.get(thuis);
    this.o = new THREE.Group(); this.lijf = new THREE.Mesh(GEOmens[i % 6], MAT); this.lijf.castShadow = true;
    this.werktuig = new THREE.Mesh(GEOgereedschap, MAT); this.werktuig.position.set(.09, .16, .06); this.werktuig.visible = false;
    this.last = new THREE.Mesh(GEOdraag.hout, MAT); this.last.visible = false;
    this.o.add(this.lijf, this.werktuig, this.last); scene.add(this.o);
    const [x, z] = rust(t); this.o.position.set(t.x + x + (Math.random() - .5) * .2, 0, t.z + z);
    this.hier = thuis; this.rij = []; this.punten = null; this.fase = Math.random() * 9; this.pauze = Math.random() * 2; this.slaapt = false;
  }
  draag(m) { this.last.visible = !!m; if (m) this.last.geometry = GEOdraag[m]; }
  stop() { const u = this.terug; this.terug = null; u?.(); this.rij = []; this.punten = null; this.actie = null; this.draag(null); this.werktuig.visible = false; this.slaapt = false; this.pauze = .5 + Math.random(); }
  weg() { this.stop(); scene.remove(this.o); }
  stap(dt, tijd) {
    if (!tegels.has(this.hier)) { this.stop(); this.hier = this.thuis; const t = tegels.get(this.thuis); if (!t) return; this.o.position.set(t.x, 0, t.z + .45); }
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
    if (slaaptijd()) { this.rij = [{ ga: huis }, { slaap: 1 }]; return; }
    if (this.bouw() || this.oogst()) return;
    const t = tegels.get(this.hier), b = buren(t).filter(b => b && b.type !== 'water' && b.type !== 'berg');
    const n = b[Math.floor(Math.random() * b.length)];
    this.slentert = true; // alleen doelgerichte wandelingen slijten een pad uit
    this.rij = [...(n ? [{ ga: n.k }] : []), { doe: 2 + Math.random() * 4 }];
  }
  bouw() {
    const huis = this.thuis;
    const pad = bouwplaatsen.size && zoek(this.hier, t => t.geb && !t.geb.af && this.taak(t));
    if (!pad) return false;
    const t = tegels.get(pad.at(-1)), g = t.geb, m = this.taak(t), kan = () => tegels.get(t.k)?.geb === g || false;
    if (m === 'afmaken') {
      g.bezet = true; this.terug = () => { g.bezet = false; };
      this.rij = [{ ga: t.k }, { doe: 3.5, werk: 1, klank: 'hamer', kijk: [t.x, t.z - .2] }, { fn: () => { if (!kan()) return false; this.terug = null; maakAf(t); } }];
      return true;
    }
    const n = Math.min(2, era.recepten[g.id].kost[m] - g.in[m] - (g.onderweg[m] || 0), voorraad[m]);
    voorraad[m] -= n; g.onderweg[m] = (g.onderweg[m] || 0) + n; toonVoorraad();
    this.terug = () => { g.onderweg[m] -= n; voorraad[m] += n; toonVoorraad(); };
    this.rij = [{ ga: huis }, { fn: () => { this.draag(m); } }, { ga: t.k },
      { fn: () => { if (!kan()) return false; this.terug = null; this.draag(null); g.onderweg[m] -= n; g.in[m] += n; toonBouw(t); veranderd(); } },
      { doe: 1.8, werk: 1, klank: 'hamer', kijk: [t.x, t.z - .2] }];
    return true;
  }
  taak(t) {
    const g = t.geb, k = era.recepten[g.id].kost;
    for (const m in k) if (g.in[m] + (g.onderweg[m] || 0) < k[m] && voorraad[m] > 0) return m;
    return !g.bezet && Object.keys(k).every(m => g.in[m] >= k[m]) ? 'afmaken' : null;
  }
  oogst() {
    const nodig = Object.fromEntries(MATS.map(m => [m, -voorraad[m]]));
    for (const k of bouwplaatsen) { const g = tegels.get(k)?.geb; if (g && !g.af) for (const [m, v] of Object.entries(era.recepten[g.id].kost)) nodig[m] += v - g.in[m] - (g.onderweg[m] || 0) + 20; }
    for (const m of MATS.slice().sort((a, b) => nodig[b] - nodig[a] + (Math.random() - .5) * 6)) {
      if (voorraad[m] >= 40 && nodig[m] < 0) continue;
      const M = era.materialen[m], pad = zoek(this.hier, t => t.type === M.bron && !(t.type === 'bos' && !t.trees.some(b => b.g >= 1 && !b.bezet)) && !(t.type === 'akker' && (t.groei < 1 || t.bezet)));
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
      } else { bij = [(Math.random() - .5) * .6, .55]; kijk = [t.x, t.z - .1]; pak = () => { }; }
      const n = M.per + (m === 'graan' && [...molens.keys()].length ? 1 : 0);
      this.rij = [{ ga: t.k, bij }, { doe: M.duur, werk: 1, klank: m, kijk, tik }, { fn: () => { if (!kan()) return false; this.terug = null; pak(); veranderd(); } }, { doe: .6 }, { fn: () => { this.draag(m); } }, { ga: this.thuis }, { fn: () => { voorraad[m] += n; this.draag(null); toonVoorraad(m); veranderd(); } }];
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
function maakAf(t) {
  t.geb.af = true; t.geb.bezet = false; kleed(t);
  // Buren in de omtrek kunnen er iets bij krijgen, zoals schapen bij een hooiberg.
  if (t.geb.id === 'hooiberg') tegelsDichtbij(t, 2, b => { if (b !== t && !animaties.has(b)) kleed(b); });
  geluid.klaar(); ontdek(t.geb.id) || melding(`${era.recepten[t.geb.id].naam} is klaar`);
  werkBewonersBij(); veranderd();
}
const plaatsIn = t => t.geb?.af ? (era.recepten[t.geb.id]?.bewoners || GEBOUW[t.geb.id].bewoners || 0) : 0;
let aantalBewoners = 0;
function werkBewonersBij() {
  bouwplaatsen.clear(); aantalBewoners = 0;
  let oven = false; const wil = new Map();
  for (const t of tegels.values()) if (t.geb) { if (!t.geb.af) bouwplaatsen.add(t.k); const n = plaatsIn(t); if (n) wil.set(t.k, n); aantalBewoners += n; if (t.geb.id === 'oven' && t.geb.af) oven = true; }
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
  const alle = [...tegels.values()], gebouwen = alle.filter(t => t.geb), wonen = gebouwen.filter(plaatsIn);
  if (gebouwen.length >= 2 + alle.length / 9) return;
  const kan = id => Object.entries(era.recepten[id].kost).every(([m, v]) => voorraad[m] >= v);
  const heeft = id => gebouwen.filter(t => t.geb.id === id).length;
  const extraas = ['put', 'hooiberg', 'oven', 'molen'].filter(id => kan(id) && heeft(id) < Math.floor(wonen.length / 4));
  const huizen = ['huis', 'boerderij', 'hut'].filter(kan);
  const id = extraas.length && Math.random() < .5 ? extraas[Math.floor(Math.random() * extraas.length)] : huizen.length ? huizen[Math.floor(Math.random() ** 1.6 * huizen.length)] : null;
  if (!id) return;
  const plekken = alle.filter(t => t.type === 'weide' && !t.geb && !animaties.has(t)).map(t => [Math.min(...wonen.map(w => hexAfstand(w, t))) + Math.random() * 1.5 - tel(t, 'water') * .2, t]).sort((a, b) => a[0] - b[0]);
  if (!plekken.length || plekken[0][0] > 9) return;
  zetBouwplan(plekken[0][1], id); melding(`De bewoners beginnen aan een ${era.recepten[id].naam.toLowerCase()}`);
}
function zetBouwplan(t, id) {
  t.geb = { id, af: false, in: Object.fromEntries(Object.keys(era.recepten[id].kost).map(m => [m, 0])), onderweg: {} };
  kleed(t); bouwplaatsen.add(t.k); veranderd();
}
