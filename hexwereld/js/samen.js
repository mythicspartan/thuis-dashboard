// Samen bouwen aan een gedeelde wereld, via de opslag die bij het artifact hoort (window.claude).
// Elke tegel is een eigen document, zodat twee mensen elkaar niet overschrijven:
//   samen/w1/tegels/<q>_<r>  { t: soort, d: draaiing, r: rivierzijden, v: wie, S: supertegel, P: [project, hoek, nummer], H: { plek: [gebouw, klaar, wie, materiaal] } }
//   samen/w1/spelers/<wie>~<toestel>  { wie, naam, kleur, n: aantal tegels, plus: verdiend, min: uitgegeven }
// De pot met punten is de som van alle spelers; ieder schrijft alleen zijn eigen bijdrage.
// De startwereld staat niet in de opslag maar komt uit data.js: verander era.start dus niet meer.
let samen = null;
const SAMENPAD = 'samen/w1/', KLEUREN = [0xe2604a, 0x3f86c9, 0xe0913f, 0x8f5bb5, 0x2f9c74, 0xd9558c, 0x5c6fd6, 0xb98a1f];
const kleurVan = id => KLEUREN[[...String(id)].reduce((a, c) => a * 31 + c.charCodeAt(0) >>> 0, 7) % KLEUREN.length];
const netteNaam = s => (typeof s === 'string' ? s.replace(/[\p{C}\s]+/gu, ' ').trim().slice(0, 20) : '') || 'Iemand';
const docId = k => k.replace(',', '_');
const lokaal = (k, maak) => { try { let v = localStorage.getItem(k); if (!v && maak) localStorage.setItem(k, v = maak()); return v; } catch { return maak?.(); } };
const wacht = (ms, v = null) => new Promise(r => setTimeout(r, ms, v));

// ---------- van opslag naar tegel
function basisTegels() { // de startwereld, met rivieren die op elkaar aansluiten
  const m = new Map(era.start.map(([q, r, type, g]) => [sleutel(q, r), { q, r, type, g }]));
  for (const t of m.values()) if (t.type === 'rivier') t.rl = DIRS.map((_, d) => d).filter(d => m.get(sleutel(t.q + DIRS[d][0], t.r + DIRS[d][1]))?.type === 'rivier');
  return m;
}
const soortOp = (S, k) => S.basis.get(k)?.type ?? (geldig(S.docs.get(k)?.t) ? S.docs.get(k).t : null);
const naast = (k, d) => { const [q, r] = k.split(',').map(Number), [a, b] = DIRS[(d + 6) % 6]; return sleutel(q + a, r + b); };
function projectOp(S, k) { // telt pas als alle drie de tegels het project hebben
  const lees1 = x => { const P = S.docs.get(x)?.P, h = soortOp(S, x); return Array.isArray(P) && h && delen(h).includes(P[0]) && HOEK[P[1]] ? P : null; };
  const P = lees1(k); if (!P) return null; const v = P[1], a = lees1(naast(k, v)), b = lees1(naast(k, v + 1));
  return a && b && a[0] === P[0] && b[0] === P[0] && a[1] === (v + 2) % 6 && b[1] === (v + 4) % 6 ? [P[0], v, P[2] === 1 ? 1 : 0] : null;
}
const riviersOp = (S, k) => S.basis.get(k)?.rl || (Array.isArray(S.docs.get(k)?.r) ? S.docs.get(k).r : []);
function gewenst(S, k) {
  const type = soortOp(S, k); if (!type) return null; const d = S.docs.get(k) || {}, s = delen(type), H = [];
  S.basis.get(k)?.g?.forEach((id, p) => H.push([id, p, 1, {}, null]));
  for (const [p, g] of Object.entries(d.H && typeof d.H === 'object' ? d.H : {})) if (HOEK[p] && Array.isArray(g) && Object.hasOwn(era.recepten, g[0]) && !H.some(h => h[1] === +p)) H.push([g[0], +p, g[1] ? 1 : 0, g[3] || {}, String(g[2])]);
  return { type, rot: Math.floor(getal(d.d, 0, 5)), van: d.v ? String(d.v) : null, S: s.includes(d.S) ? d.S : null, P: projectOp(S, k), H,
    r: s.includes('rivier') ? DIRS.map((_, i) => i).filter(i => { const b = naast(k, i), h = soortOp(S, b); return h && delen(h).includes('rivier') && (riviersOp(S, k).includes(i) || riviersOp(S, b).includes((i + 3) % 6)); }).slice(0, 3) : null };
}
const alsBewaard = w => ({ ...(w.type.includes('+') ? { d: [delen(w.type)[1], w.rot] } : {}), ...(w.r ? { r: w.r } : {}), ...(w.S ? { S: w.S } : {}), ...(w.P ? { P: w.P } : {}), ...(w.H.length ? { H: w.H } : {}) });

// Brengt de tegels op het scherm gelijk met de opslag. Tegels waar je zelf net aan schrijft slaan we over.
function verzoen(veranderde, stil) {
  if (!samen) return; const S = samen, ks = new Set(), vies = new Set(), verhuisd = []; let nieuws = '';
  for (const k of veranderde) { ks.add(k); for (let d = 0; d < 6; d++) ks.add(naast(k, d)); }
  const mee = [...ks].filter(k => !S.bezig.has(k)).map(k => [k, gewenst(S, k)]);
  for (const [k, w] of mee) {
    const t = tegels.get(k), [q, r] = k.split(',').map(Number); if (!w) { if (t) { legTegel(q, r, null); verhuisd.push(k); } continue; }
    if (t && t.type + (t.deel ? '+' + t.deel : '') === w.type && (!t.deel || t.rot === w.rot)) { t.van = w.van; continue; }
    if (proefT?.t.k === k) { wisProef(); if (!stil) melding('Daar legde net iemand anders een tegel'); }
    legTegel(q, r, delen(w.type)[0], { anim: !rustig && !stil, herstel: alsBewaard({ ...w, S: null, P: null, H: [] }) }).van = w.van; verhuisd.push(k);
  }
  for (const [k, w] of mee) {
    const t = tegels.get(k); if (!t || !w) continue;
    if (t.super !== w.S) { t.super = w.S; vies.add(t); buren(t).forEach(b => b && vies.add(b)); if (w.S && !stil && w.van) nieuws = `Er is een supertegel bij: ${era.tegels[w.S].vijf}`; }
    if (String(t.pr && [t.pr.soort, t.pr.v, t.pr.n]) !== String(w.P)) { t.pr = null; if (w.P) { zetProject(t, ...w.P); if (!stil && w.P[1] < 2) nieuws = `Er is een project gebouwd: ${era.projecten[w.P[0]][w.P[2]][0].toLowerCase()}`; } vies.add(t); buren(t).forEach(b => b && vies.add(b)); }
    if (w.r) { const oud = t.rl; t.rl = w.r.slice(); koppelWater(t); if (oud.slice().sort().join() !== t.rl.slice().sort().join()) { vies.add(t); buren(t).forEach(b => b && vies.add(b)); } }
    for (const g of t.gebs.slice()) if (!w.H.some(h => h[1] === g.p && h[0] === g.id && h[4] === (g.van ?? null))) { t.gebs.splice(t.gebs.indexOf(g), 1); vies.add(t); }
    for (const [id, p, klaar, inn, van] of w.H) {
      let g = t.gebs.find(g => g.p === p); const nieuw = !g; if (nieuw) { g = maakGeb(id, p, !!klaar); g.van = van; t.gebs.push(g); }
      if (nieuw || van !== S.id) for (const m in g.in) { const n = getal(inn[m], 0, era.recepten[id].kost[m]); if (n !== g.in[m]) { g.in[m] = n; vies.add(t); } }
      if (nieuw || (klaar && !g.af)) { g.af = !!klaar; vies.add(t); }
    }
  }
  for (const t of vies) if (tegels.get(t.k) === t && !animaties.has(t)) kleed(t);
  if (!vies.size && !verhuisd.length) return;
  if (proefT) zetProef(proefT.t.q, proefT.t.r, proefT.t.rot);
  werkBewonersBij(); toonKansen(); toonProject(); if (nieuws) { melding(nieuws); geluid.klaar(); }
}

// ---------- van tegel naar opslag
// Schrijft per tegel een voor een. Zolang dat loopt laat verzoen() die tegels met rust.
function inRij(ks, werk) {
  const S = samen; for (const k of ks) S.bezig.set(k, (S.bezig.get(k) || 0) + 1);
  const p = S.rij = S.rij.then(async () => { if (S.klaar) return; try { return await werk(S); } catch (e) { if (e?.code !== 'unavailable') throw e; await wacht(400 + Math.random() * 600); return await werk(S); } }).catch(e => { mislukt(S, e); return false; });
  p.then(() => setTimeout(() => { const los = ks.filter(k => { const n = S.bezig.get(k) - 1; n ? S.bezig.set(k, n) : S.bezig.delete(k); return !n; }); if (samen === S) verzoen(los, true); }, 700));
  return p;
}
function mislukt(S, e) {
  if (samen !== S) return; const code = e?.code;
  if (code === 'invalid_argument') { S.kijker = true; toonMissie(); melding('Je kijkt mee, maar mag hier nog niet bouwen'); }
  else if (code === 'quota_exceeded') melding('De gezamenlijke wereld zit vol');
  else if (['revoked', 'not_granted', 'capability_disabled', 'capability_removed'].includes(code)) verbroken(S);
  else melding('Bewaren lukte niet. Probeer het zo nog eens.');
}
function verbroken(S) { if (S.klaar) return; S.kijker = S.los = true; if (samen === S) { toonMissie(); melding('De verbinding is weg. Open het spel opnieuw om verder te bouwen.'); } }
const tegelDoc = (S, k) => S.db.doc(SAMENPAD + 'tegels/' + docId(k));
async function vul(S, k, velden) { if (S.docs.has(k) || S.bestaat.has(k)) await tegelDoc(S, k).update(velden); else await tegelDoc(S, k).set(velden); S.bestaat.add(k); }
function telMij(per, teken, soort = 'plus') { const S = samen; for (const s in per) S.mij[soort][s] = Math.max(0, (S.mij[soort][s] || 0) + teken * per[s]); bewaarMij(); }
function bewaarMij() {
  const S = samen; S.mijVies = true; if (S.mijLoopt) return; S.mijLoopt = true;
  (async () => { while (S.mijVies && !S.kijker) { await wacht(400); S.mijVies = false; await S.db.doc(SAMENPAD + 'spelers/' + S.plek).set(JSON.parse(JSON.stringify(S.mij))); } })().catch(e => mislukt(S, e)).finally(() => { S.mijLoopt = false; });
  toonSpelers();
}
// Een tegel leggen: eerst de plek opeisen. Was iemand anders net eerder, dan krijg je je tegel terug.
function samenLeg(t, actie) {
  t.van = samen.id; samen.mij.n++; telMij(actie.punten, 1);
  const doc = { t: actie.type, d: t.rot, v: samen.id, ...(is(t, 'rivier') ? { r: t.rl.filter(d => is(buur(t, d), 'rivier')) } : {}) };
  const S = samen; inRij([t.k], async S => {
    const ref = tegelDoc(S, t.k), slot = await ref.acquire({ holder: S.plek, ttlMs: 8000 }); if (!slot.acquired) return 'bezet';
    const er = await ref.get(); if (er.exists && er.data().t) return er.data().v === S.id && er.data().t === doc.t ? 'ja' : 'bezet'; await ref.set(doc); S.bestaat.add(t.k); return 'ja';
  }).then(uit => {
    if (samen !== S) return; actie.gelegd = uit === 'ja';
    if (actie.gelegd) { if (!actie.weg) for (const k of actie.supers) inRij([k], S => vul(S, k, { S: tegels.get(k)?.super || null })); return; }
    if (actie.weg) return; const i = stapel.indexOf(actie); if (i >= 0) stapel.push(...stapel.splice(i, 1)); else stapel.push(actie);
    ongedaan(true); if (uit === 'bezet') melding('Iemand anders was hier net eerder. Je krijgt je tegel terug.');
  });
}
function samenTerug(s) { // een zet teruggenomen
  s.weg = true; const S = samen;
  if (s.soort === 'tegel') { S.mij.n = Math.max(0, S.mij.n - 1); telMij(s.punten, -1); inRij([s.k], async S => { if (s.gelegd) { await tegelDoc(S, s.k).delete(); S.bestaat.delete(s.k); S.docs.delete(s.k); } }); for (const k of s.supers) if (k !== s.k) inRij([k], async S => { if (s.gelegd) await vul(S, k, { S: null }); }); }
  else if (s.soort === 'project') { telMij({ [s.wat]: s.kost }, -1, 'min'); inRij(s.ks, async S => { for (const k of s.ks) await vul(S, k, { P: null }); }); }
  else if (tegels.has(s.k)) samenGeb(tegels.get(s.k), s.g.p);
}
const magTerug = s => s.soort !== 'tegel' || !buren(tegels.get(s.k) || { q: s.q, r: s.r }).some(b => b?.van && b.van !== samen.id && !s.buren.includes(b.k));
function samenProject(drie, soort, n, kost) { telMij({ [soort]: kost }, 1, 'min'); const l = drie.map(([t, v]) => [t.k, [soort, v % 6, n]]); inRij(l.map(x => x[0]), async S => { for (const [k, P] of l) await vul(S, k, { P }); }); }
function samenGeb(t, p) { const g = t.gebs.find(g => g.p === p); if (g && g.van !== samen.id) return; const v = g ? [g.id, g.af ? 1 : 0, g.van, { ...g.in }] : 0; inRij([t.k], S => vul(S, t.k, { H: { [p]: v } })); }

// ---------- de pot, de spelers en wie er nu is
function toonPot() {
  const S = samen; if (!S) return; const alle = [...S.spelers].filter(([id]) => id !== S.plek).map(([, d]) => d).concat(S.mij);
  for (const s of TYPES) punten[s] = Math.max(0, alle.reduce((a, d) => a + Math.floor(getal(d?.plus?.[s], 0, 1e6)) - Math.floor(getal(d?.min?.[s], 0, 1e6)), 0));
  toonProject(); if (modus === 'project') toonKansen(); toonSpelers();
}
function toonSpelers() {
  const S = samen; $('medespelers').hidden = $('menu-samen').hidden = !S; if (!S) return;
  const punt1 = (kleur, tekst, extra) => { const li = document.createElement('li'), i = document.createElement('i'), b = document.createElement('span'); i.style.background = '#' + kleur.toString(16).padStart(6, '0'); b.textContent = tekst; li.append(i, b); if (extra) { const s = document.createElement('small'); s.textContent = extra; li.append(s); } return li; };
  const hier = new Map(S.hier.map(h => [h.id, h]));
  $('medespelers').replaceChildren(...(S.kijker ? [punt1(0xb9d6bf, 'Je kijkt mee')] : []), ...[...hier.values()].slice(0, 4).map(h => punt1(kleurVan(h.id), h.naam)), ...(hier.size > 4 ? [punt1(0xb9d6bf, `en ${hier.size - 4} anderen`)] : []));
  const per = new Map(); for (const [id, d] of [...S.spelers].filter(([id]) => id !== S.plek).concat([[S.plek, S.mij]])) { const wie = String(d?.wie ?? id), p = per.get(wie) || { naam: netteNaam(d?.naam), n: 0, s: 0 }; p.n += Math.floor(getal(d?.n, 0, 1e6)); p.s += TYPES.reduce((a, s) => a + Math.floor(getal(d?.plus?.[s], 0, 1e6)), 0); if (id === S.plek) p.naam = S.mij.naam; per.set(wie, p); }
  $('samen-lijst').replaceChildren(...[...per].filter(([w, p]) => p.n || w === S.id).sort((a, b) => b[1].n - a[1].n).map(([w, p]) => punt1(kleurVan(w), p.naam + (w === S.id ? ' (jij)' : ''), `${p.n} ${p.n === 1 ? 'tegel' : 'tegels'}, ${p.s} punten`)));
}
function samenPlek() { // laat anderen zien waar je een tegel past
  const S = samen; if (!S?.room) return; const plek = proefT ? [proefT.t.q, proefT.t.r] : null, s = String(plek); if (s === S.plekWas) return; S.plekWas = s;
  S.room.presence({ samen: { id: S.id, naam: S.mij.naam, plek } }).catch(() => { });
}
function toonHier(S, peers) {
  S.hier = peers.filter(p => !p.sameTab && p.kind !== 'agent' && p.presence?.samen).map(p => { const h = p.presence.samen; return { id: String(h.id), peer: p.peer, naam: netteNaam(h.naam), plek: Array.isArray(h.plek) && h.plek.length === 2 && h.plek.every(Number.isInteger) ? h.plek : null }; }).filter(h => h.id !== S.id);
  if (samen !== S) return; const nodig = new Map(S.hier.filter(h => h.plek).map(h => [h.peer, h]));
  for (const [k, m] of S.ringen) if (!nodig.has(k)) { scene.remove(m); m.material.dispose(); S.ringen.delete(k); }
  for (const [k, h] of nodig) { let m = S.ringen.get(k); if (!m) { m = new THREE.Mesh(spook.geometry, new THREE.MeshBasicMaterial({ transparent: true, opacity: .55, depthWrite: false, color: kleurVan(h.id) })); scene.add(m); S.ringen.set(k, m); } const [x, z] = midden(...h.plek); m.position.set(x, .02, z); }
  toonSpelers();
}

// ---------- erin en eruit
function toonSamen() { document.querySelectorAll('dialog[open]').forEach(d => d.close()); $('i-naam').value = lokaal(OPSLAG + '-naam') || ''; $('samen-stand').textContent = ''; $('b-samen').disabled = false; $('d-samen').showModal(); }
let samenPoging = 0;
async function startSamen(zelfde) {
  const zeg = s => { $('samen-stand').textContent = s; }, naam = $('i-naam').value.trim() || (zelfde && lokaal(OPSLAG + '-naam')) || '';
  if (!naam) { zeg('Vul eerst een naam in, dan weten de anderen wie er bouwt.'); $('i-naam').focus(); return; }
  const poging = ++samenPoging, weg = () => poging !== samenPoging, nietGelukt = s => { zeg(s); $('b-samen').disabled = false; };
  try { localStorage.setItem(OPSLAG + '-naam', netteNaam(naam)); } catch { }
  $('b-samen').disabled = true; zeg('Verbinden...');
  const pak = async (n, ms) => { try { return await Promise.race([window.claude?.use?.(n) ?? null, wacht(ms)]); } catch { return null; } };
  const [db, user] = await Promise.all([pak('db', 20000), pak('user', 8000)]); if (weg()) return;
  if (!db) { nietGelukt('Samen bouwen lukt hier niet. Open het spel via de link op claude.ai of in de Claude-app, en log in.'); return; }
  const id = await user?.id?.() || 'gast-' + lokaal(OPSLAG + '-ik', () => Math.random().toString(36).slice(2, 12)), mag = await user?.can?.('data.write') ?? null; if (weg()) return;
  const S = { db, id, plek: `${id}~${lokaal(OPSLAG + '-toestel', () => Math.random().toString(36).slice(2, 8))}`, kijker: mag === false, basis: basisTegels(), docs: new Map(), spelers: new Map(), bezig: new Map(), bestaat: new Set(), rij: Promise.resolve(), hier: [], ringen: new Map(), stop: [], mij: null, room: null, plekWas: null };
  const klaar = { tegels: false, spelers: false }; let traag = setTimeout(() => { if (!weg()) zeg('Het duurt wat langer dan normaal. Even geduld...'); }, 10000);
  const fout = e => { clearTimeout(traag); if (samen === S) verbroken(S); else if (!weg()) { S.stop.forEach(f => f()); nietGelukt('De gezamenlijke wereld is nu niet bereikbaar. Probeer het later nog eens.'); } };
  const binnen = () => { if (samen === S || !klaar.tegels || !klaar.spelers) return; clearTimeout(traag); if (weg()) { S.stop.forEach(f => f()); return; } gaSamen(S, netteNaam(naam)); };
  S.stop.push(() => clearTimeout(traag), db.collection(SAMENPAD + 'tegels').onSnapshot(snap => {
    const oud = S.docs; S.docs = new Map(snap.docs.filter(d => /^-?\d{1,5}_-?\d{1,5}$/.test(d.id)).map(d => [d.id.replace('_', ','), d.data() || {}]));
    if (samen === S) verzoen([...new Set([...oud.keys(), ...S.docs.keys()])].filter(k => oud.get(k) !== S.docs.get(k))); else { klaar.tegels ||= !snap.metadata.fromCache; setTimeout(binnen); }
  }, fout), db.collection(SAMENPAD + 'spelers').onSnapshot(snap => {
    S.spelers = new Map(snap.docs.map(d => [d.id, d.data() || {}])); if (samen === S) toonPot(); else { klaar.spelers ||= !snap.metadata.fromCache; setTimeout(binnen); }
  }, fout));
}
function gaSamen(S, naam) {
  const oud = S.spelers.get(S.plek), getallen = o => Object.fromEntries(TYPES.map(s => [s, Math.floor(getal(o?.[s], 0, 1e6))])), d = lees(OPSLAG + '-samen');
  S.mij = { wie: S.id, naam, n: Math.floor(getal(oud?.n, 0, 1e6)), plus: getallen(oud?.plus), min: getallen(oud?.min) };
  schrijf(); // de eigen wereld veilig wegleggen
  const ks = new Set([...S.basis.keys(), ...S.docs.keys()]), l = [...ks].map(k => [k, gewenst(S, k)]).filter(x => x[1]);
  wissel(null, { v: 1, voorraad: d?.voorraad || era.voorraad, hand: d?.hand || [], gevonden: d?.gevonden || [], punten: {}, tegels: l.map(([k, w]) => [...k.split(',').map(Number), delen(w.type)[0], alsBewaard(w)]) }, S);
  verzoen(ks, true); toonPot(); if (oud?.naam !== naam && !S.kijker) bewaarMij();
  melding(S.kijker ? 'Je kijkt mee in de gezamenlijke wereld' : 'Welkom in de gezamenlijke wereld');
  Promise.resolve(window.claude.use('room')).then(room => { if (!room || S.klaar) return; S.room = room; S.stop.push(room.onPeers(c => toonHier(S, c.peers), () => toonHier(S, []))); samenPlek(); }).catch(() => { });
}
function stopSamen() {
  samenPoging++; const S = samen; if (!S) return; S.rij.then(() => { S.klaar = true; });
  S.stop.forEach(f => f()); S.ringen.forEach(m => scene.remove(m)); S.room?.presence({ samen: null }).catch(() => { }); samen = null; toonSpelers();
}
