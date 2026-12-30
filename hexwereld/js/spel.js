// Beeld, licht, camera, geluid, bediening en de hoofdlus.
const $ = id => document.getElementById(id);
const rustig = matchMedia('(prefers-reduced-motion: reduce)').matches;
const doek = $('doek');
const renderer = new THREE.WebGLRenderer({ canvas: doek, antialias: true, alpha: true });
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const camera = new THREE.PerspectiveCamera(32, 1, 1, 160);
const hemel = new THREE.HemisphereLight(0xffffff, 0xb9c79a, 1.7), zon = new THREE.DirectionalLight(0xffffff, 2.4);
zon.castShadow = true; zon.shadow.mapSize.set(2048, 2048); zon.shadow.bias = -.0006; zon.shadow.normalBias = .025; zon.shadow.radius = 3;
scene.add(hemel, zon, zon.target);

// ---------- pictogrammen
const IC = {
  dobbel: '<path d="M12 3l8 4.500v9L12 21l-8-4.500v-9z"/>',
  ja: '<path d="M5 12.500l4.500 4.500L19 7.500"/>', nee: '<path d="M6 6l12 12M18 6L6 18"/>', plus: '<path d="M12 5v14M5 12h14"/>', min: '<path d="M5 12h14"/>', weg: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5"/>',
  geluid: '<path d="M4 10v4h4l5 4V6L8 10zM16.500 9a4 4 0 0 1 0 6M19 6.500a8 8 0 0 1 0 11"/>', stil: '<path d="M4 10v4h4l5 4V6L8 10zM17 10l4 4M21 10l-4 4"/>',
  boek: '<path d="M12 6c-2-1.500-5-2-8-2v14c3 0 6 .5 8 2 2-1.500 5-2 8-2V4c-3 0-6 .5-8 2zM12 6v14"/>', menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  links: '<path d="M5 5v5h5M5.500 10A7.500 7.500 0 1 1 5 14.500"/>', rechts: '<path d="M19 5v5h-5M18.500 10A7.500 7.500 0 1 0 19 14.500"/>', thuis: '<path d="M4 11l8-7 8 7M6 10v9h12v-9M10 19v-5h4v5"/>',
  terug: '<path d="M8 5L4 9l4 4M4 9h10a5 5 0 0 1 0 10H8"/>', ster: '<path d="M12 3.500l2.600 5.400 5.900.8-4.300 4.100 1 5.900-5.200-2.800-5.200 2.800 1-5.900L3.500 9.700l5.900-.8z"/>',
  loop: '<path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.600 5.600L7 7M17 17l1.400 1.400M18.400 5.600L17 7M7 17l-1.400 1.400"/><circle cx="12" cy="12" r="4"/><path d="M12 8a4 4 0 0 1 0 8z" fill="currentColor"/>',
  dag: '<circle cx="12" cy="12" r="4.500" fill="currentColor"/><path d="M12 2.500v2M12 19.500v2M2.500 12h2M19.500 12h2M5.300 5.300l1.400 1.400M17.300 17.300l1.400 1.400M18.700 5.300l-1.400 1.400M6.700 17.300l-1.400 1.400"/>',
  avond: '<path d="M3 18h18M7 18a5 5 0 0 1 10 0M12 6v3M4.500 11l1.800 1.300M19.500 11l-1.800 1.300"/>', nacht: '<path d="M19.500 14.500A8 8 0 0 1 9.500 4.500a8 8 0 1 0 10 10z" fill="currentColor"/>',
};
const ic = n => `<svg viewBox="0 0 24 24" aria-hidden="true">${IC[n]}</svg>`;
const MATIC = {
  hout: '<rect x="3" y="8" width="17" height="8" rx="4" fill="#a86f45"/><circle cx="17" cy="12" r="4" fill="#e9c08c"/><circle cx="17" cy="12" r="1.700" fill="#c28f5c"/>',
  steen: '<path d="M3 17l2-8 6-4 7 2 3 7-2 4z" fill="#aeb4b0"/><path d="M5 9l6-4 7 2-6 4z" fill="#d3d8d2"/><path d="M12 11l6-4 3 7-2 4z" fill="#8d9592"/>',
  graan: '<path d="M12 22V9" stroke="#d9a93c" stroke-width="2"/><g fill="#ffd65c"><ellipse cx="12" cy="5" rx="2.200" ry="3.500"/><ellipse cx="8.200" cy="9" rx="2" ry="3.300" transform="rotate(-28 8.200 9)"/><ellipse cx="15.800" cy="9" rx="2" ry="3.300" transform="rotate(28 15.800 9)"/><ellipse cx="8.500" cy="14" rx="2" ry="3.300" transform="rotate(-28 8.500 14)"/><ellipse cx="15.500" cy="14" rx="2" ry="3.300" transform="rotate(28 15.500 14)"/></g>',
  bewoners: '<circle cx="12" cy="7" r="4.200" fill="#f3cfa9"/><path d="M4.500 21c0-5 3-8.500 7.500-8.500s7.500 3.500 7.500 8.500z" fill="#e2694a"/>',
};
const mic = m => `<svg class="mat" viewBox="0 0 24 24" aria-hidden="true">${MATIC[m]}</svg>`;

// ---------- geluid (alles ter plekke opgewekt)
const geluid = {
  aan: true, ctx: null,
  start() {
    if (this.ctx || !this.aan) { if (this.aan) this.ctx?.resume(); return; }
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
    const c = this.ctx = new C(), uit = this.uit = c.createGain(); uit.gain.value = .5; uit.connect(c.destination);
    const e = c.createDelay(1), f = c.createGain(); e.delayTime.value = .31; f.gain.value = .3; e.connect(f).connect(e); e.connect(uit); this.echo = e;
    const b = c.createBuffer(1, c.sampleRate * 4, c.sampleRate), d = b.getChannelData(0); let l = 0;
    for (let i = 0; i < d.length; i++) d[i] = (l = (l + .02 * (Math.random() * 2 - 1)) / 1.02) * 3;
    this.ruis = b; const n = c.createBufferSource(), lp = c.createBiquadFilter(), g = c.createGain(), o = c.createOscillator(), og = c.createGain();
    n.buffer = b; n.loop = true; lp.type = 'lowpass'; lp.frequency.value = 480; g.gain.value = .07; o.frequency.value = .07; og.gain.value = .035; o.connect(og).connect(g.gain); n.connect(lp).connect(g).connect(uit); n.start(); o.start();
  },
  toon(f, v = .16, l = .9, soort = 'sine', w = 0, naar) {
    if (!this.ctx || !this.aan) return; const c = this.ctx, t = c.currentTime + w, o = c.createOscillator(), g = c.createGain();
    o.type = soort; o.frequency.setValueAtTime(f, t); if (naar) o.frequency.exponentialRampToValueAtTime(naar, t + l);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .012); g.gain.exponentialRampToValueAtTime(.0001, t + l); o.connect(g); g.connect(this.uit); g.connect(this.echo); o.start(t); o.stop(t + l + .05);
  },
  noot(i) { const s = [0, 2, 4, 7, 9, 12, 14, 16], f = 261.6 * 2 ** (s[(i + Math.floor(Math.random() * 3)) % 8] / 12); this.toon(f, .15, 1.1); this.toon(f * 2, .04, .6, 'triangle'); },
  klaar() { [0, 4, 7, 12].forEach((n, i) => this.toon(329.6 * 2 ** (n / 12), .11, 1.2, 'sine', i * .11)); },
  tik(soort, p) {
    const v = Math.max(0, 1 - Math.hypot(p.x - doelC.x, p.z - doelC.z) / 9) * Math.min(1, 16 / afstand); if (v < .05) return;
    if (soort === 'val') this.toon(130, .16 * v, .3, 'sine', 0, 55); else if (soort === 'graan') this.toon(900, .012 * v, .08, 'triangle', 0, 500); else this.toon({ hout: 210, steen: 1150, hamer: 330 }[soort] * (1 + Math.random() * .08), (soort === 'steen' ? .025 : .06) * v, .09, 'triangle', 0, soort === 'steen' ? 900 : 110);
  },
  vogel() { const f = 2100 + Math.random() * 1300, n = 2 + Math.floor(Math.random() * 3); for (let i = 0; i < n; i++) this.toon(f * (1 + Math.random() * .12), .016, .11, 'sine', i * .15, f * 1.25); },
  uil() { this.toon(392, .03, .3, 'sine', 0, 370); this.toon(392, .035, .7, 'sine', .45, 350); },
};

// ---------- dag en nacht: [tijd, lucht, zonkleur, zonkracht, hemelkracht, nacht]
const DAG = [[0, 0xf6c3a4, 0xffc48c, 2.0, 1.45, .15], [.08, 0xc2e3cf, 0xffe9c4, 2.5, 1.7, 0], [.3, 0x9fdcd3, 0xfff6e0, 2.7, 1.8, 0], [.52, 0xa9dccb, 0xfff0cf, 2.6, 1.75, 0], [.64, 0xf4a987, 0xffb072, 2.2, 1.35, .35], [.72, 0x6d5f8f, 0xb79bd8, 1.0, 1.1, .85], [.8, 0x26355f, 0x9fb8ff, .95, .95, 1], [.93, 0x26355f, 0x9fb8ff, .95, .95, 1], [1, 0xf6c3a4, 0xffc48c, 2.0, 1.45, .15]];
const DAGLENGTE = 420, VAST = { dag: .3, avond: .645, nacht: .86 };
let klok = .1, stand = 'loop', nacht = 0;
const lucht = new THREE.Color(), _a = new THREE.Color();
scene.fog = new THREE.Fog(0xffffff, 40, 90);
const slaaptijd = () => stand === 'loop' && nacht > .9;
function licht(dt) {
  if (stand === 'loop') klok = (klok + dt / DAGLENGTE) % 1;
  else { const v = ((VAST[stand] - klok + 1.5) % 1) - .5; klok = (klok + v * Math.min(1, dt * 1.6) + 1) % 1; }
  let i = 0; while (DAG[i + 1][0] < klok) i++;
  const a = DAG[i], b = DAG[i + 1], u = (klok - a[0]) / (b[0] - a[0]), mix = n => a[n] + (b[n] - a[n]) * u;
  lucht.set(a[1]).lerp(_a.set(b[1]), u); zon.color.set(a[2]).lerp(_a.set(b[2]), u); zon.intensity = mix(3); hemel.intensity = mix(4); nacht = mix(5);
  hemel.color.set(0xffffff).lerp(_a.set(0x8fa6f0), nacht * .8);
  renderer.setClearColor(lucht, 1); scene.fog.color.copy(lucht);
  MATraam.color.set(0x44636b).lerp(_a.set(0xffcf6b), Math.min(1, nacht * 1.6)); MATgloed.opacity = nacht * .62; MATring.opacity = .36 - nacht * .16;
  const h = -.9 + Math.sin(klok * 6.283) * .5, r = 28;
  const stap = 60 / 2048, tx = Math.round(doelC.x / stap) * stap, tz = Math.round(doelC.z / stap) * stap; // schaduw niet laten trillen
  zon.target.position.set(tx, 0, tz); zon.position.set(tx + Math.cos(h) * r * -.62, r * .85, tz + Math.sin(h) * r * -.62 + 4);
  const s = Math.min(30, 7 + afstand * .62), c = zon.shadow.camera;
  if (Math.abs(c.right - s) > .8) { c.left = c.bottom = -s; c.right = c.top = s; c.near = 1; c.far = 80; c.updateProjectionMatrix(); }
}

// ---------- camera
const doelC = new THREE.Vector3(.7, 0, -.1), wens = { x: .7, z: -.1, az: .32, d: 14 };
let az = .32, afstand = 24;
const ZMIN = 6, ZMAX = 44;
let kwaliteit = 0, gemeten = 0, beeldjes = 0; // daalt vanzelf als het apparaat het niet bijhoudt
function meet(dt) {
  gemeten += dt; if (++beeldjes < 90) return;
  if (gemeten / beeldjes > .032 && kwaliteit < 2) { kwaliteit++; maat(); if (kwaliteit === 2) { zon.shadow.mapSize.set(1024, 1024); zon.shadow.map?.dispose(); zon.shadow.map = null; } }
  gemeten = beeldjes = 0;
}
function maat() {
  const w = innerWidth, h = innerHeight; renderer.setPixelRatio(Math.min(devicePixelRatio, [2, 1.4, 1][kwaliteit])); renderer.setSize(w, h, false);
  camera.aspect = w / h; camera.fov = w < h ? 42 : 32; camera.setViewOffset(w, h, 0, h > 500 ? 55 : 20, w, h); camera.updateProjectionMatrix();
}
function kijk(dt) {
  const f = rustig ? 1 : 1 - Math.exp(-dt * 9);
  doelC.x += (wens.x - doelC.x) * f; doelC.z += (wens.z - doelC.z) * f; az += (wens.az - az) * f; afstand += (wens.d - afstand) * f * .7;
  const helling = .66 + Math.min(1, (afstand - ZMIN) / 30) * .3;
  camera.position.set(doelC.x + Math.sin(az) * Math.cos(helling) * afstand, Math.sin(helling) * afstand, doelC.z + Math.cos(az) * Math.cos(helling) * afstand);
  camera.lookAt(doelC); scene.fog.near = afstand * 1.5; scene.fog.far = afstand * 2.6 + 14;
}
const straal = new THREE.Raycaster(), vlak = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), raak = new THREE.Vector3();
function grond(x, y) { camera.updateMatrixWorld(); straal.setFromCamera(new THREE.Vector2(x / innerWidth * 2 - 1, 1 - y / innerHeight * 2), camera); return straal.ray.intersectPlane(vlak, raak) ? [raak.x, raak.z] : null; }
function schuif(x0, y0, x1, y1) { const a = grond(x0, y0); if (!a) return; const b = grond(x1, y1); if (!b) return; const v = [a[0] - b[0], a[1] - b[1]]; wens.x += v[0]; wens.z += v[1]; doelC.x += v[0]; doelC.z += v[1]; kijk(0); }

const vingers = new Map(); let gesleept = false, begin = null, knijp = null;
doek.addEventListener('pointerdown', e => { geluid.start(); doek.setPointerCapture(e.pointerId); vingers.set(e.pointerId, [e.clientX, e.clientY]); if (vingers.size === 1) { gesleept = false; begin = [e.clientX, e.clientY]; } else { gesleept = true; knijp = null; } });
doek.addEventListener('pointermove', e => {
  const o = vingers.get(e.pointerId);
  if (!o) { if (e.pointerType === 'mouse') zweef = [e.clientX, e.clientY]; return; }
  const n = [e.clientX, e.clientY]; vingers.set(e.pointerId, n);
  if (vingers.size === 1) {
    if (!gesleept && Math.hypot(n[0] - begin[0], n[1] - begin[1]) < 8) { vingers.set(e.pointerId, o); return; }
    gesleept = true; zweef = null;
    if (e.buttons & 2 || e.buttons & 4) { wens.az -= (n[0] - o[0]) * .008; wens.d = Math.min(ZMAX, Math.max(ZMIN, wens.d * (1 + (n[1] - o[1]) * .004))); } else schuif(...o, ...n);
  } else if (vingers.size === 2) {
    const [a, b] = [...vingers.values()], k = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), h: Math.atan2(b[1] - a[1], b[0] - a[0]), m: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] };
    if (knijp) { wens.d = Math.min(ZMAX, Math.max(ZMIN, wens.d * knijp.d / Math.max(20, k.d))); let v = k.h - knijp.h; if (v > Math.PI) v -= 6.283; if (v < -Math.PI) v += 6.283; wens.az += v; schuif(...knijp.m, ...k.m); }
    knijp = k;
  }
});
const los = e => { const was = vingers.delete(e.pointerId); knijp = null; if (was && !gesleept && !vingers.size && e.type === 'pointerup' && e.button === 0) tik(e.clientX, e.clientY); if (e.pointerType !== 'mouse') zweef = null; };
doek.addEventListener('pointerup', los); doek.addEventListener('pointercancel', los); doek.addEventListener('pointerleave', () => zweef = null);
doek.addEventListener('contextmenu', e => e.preventDefault());
doek.addEventListener('wheel', e => { e.preventDefault(); wens.d = Math.min(ZMAX, Math.max(ZMIN, wens.d * Math.exp(e.deltaY * (e.ctrlKey ? .008 : .0012)))); }, { passive: false });
const toetsen = new Set();
addEventListener('keydown', e => {
  if (e.target.matches('textarea,input') || document.querySelector('dialog[open]')) return;
  const k = e.key.toLowerCase();
  if ((e.ctrlKey || e.metaKey) && k === 'z') { e.preventDefault(); ongedaan(); return; }
  if (e.ctrlKey || e.metaKey) return;
  if (k === 'q') wens.az -= Math.PI / 6; else if (k === 'e') wens.az += Math.PI / 6; else if (k === 'h') naarKamp(); else if (k === 'r') draaiProef(); else if (k === 'escape') wisProef(); else if (k === 'enter' && !e.target.matches('button')) leg();
  else toetsen.add(k);
});
addEventListener('keyup', e => toetsen.delete(e.key.toLowerCase())); addEventListener('blur', () => toetsen.clear());
function toetsBeweeg(dt) {
  const as = (a, b, c, d) => (toetsen.has(a) || toetsen.has(b) ? 1 : 0) - (toetsen.has(c) || toetsen.has(d) ? 1 : 0), x = as('d', 'arrowright', 'a', 'arrowleft'), z = as('s', 'arrowdown', 'w', 'arrowup'), v = afstand * .6 * dt;
  wens.x += (Math.cos(az) * x + Math.sin(az) * z) * v; wens.z += (-Math.sin(az) * x + Math.cos(az) * z) * v;
}
function naarKamp() { const k = [...tegels.values()].find(t => t.gebs.some(g => g.id === 'kamp')); if (k) { wens.x = k.x; wens.z = k.z; wens.d = Math.min(wens.d, 18); } }

// ---------- plaatsen
let modus = 'natuur', project = 'bos', keus = 0, mix = new Set(['hout']), zweef = null;
const stapel = [];
// ---------- verhaal: sterren halen binnen een aantal tegels
let verhaal = {}; // per missie de beste score
const doelen = () => { const M = missieInfo(), alle = [...tegels.values()], x = M.extra || {}, n = s => alle.filter(t => t.pr && t.pr.v < 2 && (!s || (t.pr.soort === s && !t.pr.n))).length;
  return [{ tekst: `${M.sterren} sterren`, stand: `${missie.sterren} van ${M.sterren} sterren`, ok: missie.sterren >= M.sterren },
    ...(x.super ? [{ tekst: `Supertegel ${era.tegels[x.super].vijf}`, ok: alle.some(t => t.super === x.super) }] : []),
    ...(x.project ? [{ tekst: `Project ${era.projecten[x.project][0][0].toLowerCase()}`, ok: n(x.project) > 0 }] : []),
    ...(x.projecten ? [{ tekst: `${x.projecten} projecten`, stand: `${Math.min(n(), x.projecten)} van ${x.projecten} projecten`, ok: n() >= x.projecten }] : [])]; };
function toonMissie() {
  const M = missieInfo(); $('titel').textContent = M ? M.naam : samen ? 'Samen' : 'Stille hoek'; $('missie').hidden = !M; $('menu-wereld').hidden = !!M || !!samen; toonSpelers(); $('menu-missie').hidden = !M; if (!M) return;
  $('m-sterren').textContent = `${missie.sterren}/${M.sterren}`; $('m-tegels').textContent = missie.over; $('m-balk').style.width = Math.min(100, missie.sterren / M.sterren * 100) + '%';
  $('m-extra').innerHTML = doelen().slice(1).map(d => `<li class="${d.ok ? 'ja' : ''}">${ic(d.ok ? 'ja' : 'ster')}${d.stand || d.tekst}</li>`).join('');
}
// Telt een zet mee en onthoudt het verschil, zodat ongedaan maken klopt.
const eersteSuper = s => [...tegels.values()].filter(t => t.super === s).length === 1, eersteProject = s => projectKost(s) === era.projectkost[0] + era.projectkost[1];
function telMissie(actie, over, sterren) { if (!missie) return; missie.over += over; missie.sterren += sterren; actie.missie = [over, sterren]; }
function keurMissie() {
  if (!missie) return; toonMissie(); const M = missieInfo(), gehaald = doelen().every(d => d.ok);
  if (missie.klaar) verhaal[M.id] = Math.max(verhaal[M.id] || 0, missie.sterren);
  if (gehaald && !missie.klaar) { missie.klaar = true; verhaal[M.id] = Math.max(verhaal[M.id] || 0, missie.sterren); toonHoofdstuk('gehaald'); geluid.klaar(); }
  else if (!missie.over) toonHoofdstuk(missie.klaar ? 'einde' : 'op');
  veranderd();
}
let hoofdT;
function toonHoofdstuk(soort, id = missie.id) {
  clearTimeout(hoofdT); const M = era.missies.find(m => m.id === id), nr = era.missies.indexOf(M), volgende = era.missies[nr + 1], x = M.extra || {};
  const knop = (doe, t, hoofd) => `<button type="button" data-doe="${doe}" class="${hoofd ? 'hoofd' : ''}">${t}</button>`;
  const T = { intro: [M.naam, M.intro, knop('begin:' + id, 'Beginnen', 1) + knop('hoofdstukken', 'Terug')],
    gehaald: ['Gehaald!', M.slot, (volgende ? knop('intro:' + volgende.id, 'Volgend hoofdstuk', 1) : knop('hoofdstukken', 'Naar de hoofdstukken', 1)) + (missie?.over ? knop('sluit', `Verder leggen, nog ${missie.over}`) : '')],
    einde: ['Alle tegels liggen', `Je eindstand is ${missie?.sterren} sterren. Je beste is ${verhaal[id] || 0}.`, (volgende ? knop('intro:' + volgende.id, 'Volgend hoofdstuk', 1) : knop('hoofdstukken', 'Naar de hoofdstukken', 1)) + knop('begin:' + id, 'Opnieuw') + knop('sluit', 'Rondkijken')],
    op: ['Je tegels zijn op', 'Geeft niets. Een eerste project van een soort levert nog 3 tegels op, en je laatste zetten kun je terugnemen.', knop('sluit', 'Verder kijken', 1) + knop('begin:' + id, 'Opnieuw beginnen') + knop('hoofdstukken', 'Hoofdstukken')] }[soort];
  $('hs-nr').textContent = `Hoofdstuk ${nr + 1} van ${era.missies.length}`; $('hs-titel').textContent = T[0]; $('hs-tekst').textContent = T[1]; $('hs-knoppen').innerHTML = T[2];
  $('hs-doelen').innerHTML = soort === 'intro' ? [[`${M.sterren} sterren`, 'ster'], [`${M.tegels} tegels`, 'dobbel'], ...(x.super ? [[`Supertegel ${era.tegels[x.super].vijf}: vijf keer ${x.super} aan elkaar`, 'ster']] : []), ...(x.project ? [[`Project ${era.projecten[x.project][0][0].toLowerCase()}: ${era.projectkost[0]} punten ${x.project} en een vrije driehoek`, 'ster']] : []), ...(x.projecten ? [[`${x.projecten} projecten, je kiest zelf welke`, 'ster']] : []), ['Extra tegels: 2 voor de eerste supertegel van een soort, 3 voor het eerste project', 'plus']].map(([t, i]) => `<li>${ic(i)}${t}</li>`).join('')
    : soort === 'einde' ? '' : doelen().map(d => `<li class="${d.ok ? 'ja' : ''}">${ic(d.ok ? 'ja' : 'nee')}${d.stand || d.tekst}</li>`).join('');
  const open = () => { document.querySelectorAll('dialog[open]').forEach(d => d.close()); $('d-hoofdstuk').showModal(); };
  soort === 'intro' ? open() : hoofdT = setTimeout(open, 1300);
}
function lees(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }
const geldigeMissie = m => m && era.missies.some(x => x.id === m.id) ? { id: m.id, over: Math.floor(getal(m.over, 0, 999)), sterren: Math.floor(getal(m.sterren, 0, 99999)), klaar: !!m.klaar } : null;
// Eindeloos en verhaal hebben elk een eigen bewaarde wereld; ontdekkingen gelden voor allebei.
function wissel(nieuw, wereld, met = null) {
  clearTimeout(hoofdT); stopSamen(); samen = met; const had = gevonden; missie = nieuw; if (!opnieuw(wereld)) opnieuw(beginwereld()); had.forEach(i => gevonden.add(i));
  zetStand('natuur'); toonHand(); toonMissie(); wens.az = .32; wens.d = 14; naarKamp(); document.querySelectorAll('dialog[open]').forEach(d => d.close()); schrijf();
}
function speelEindeloos() { if (missie || samen) { schrijf(); wissel(null, lees(OPSLAG) || beginwereld()); } else $('d-start').close(); }
function beginMissie(id) { const M = era.missies.find(m => m.id === id); schrijf(); wissel({ id, over: M.tegels, sterren: 0, klaar: false }, { ...beginwereld(M.start, []) }); melding(`${M.sterren} sterren in ${M.tegels} tegels`); }
function hervatMissie() { if (missie) { $('d-start').close(); return; } const d = lees(OPSLAG + '-missie'), m = geldigeMissie(d?.missie); if (m) { schrijf(); wissel(m, d); } }
function toonStart() {
  clearTimeout(hoofdT); const d = missie ? { missie } : lees(OPSLAG + '-missie'), m = geldigeMissie(d?.missie), M = m && era.missies.find(x => x.id === m.id), klaar = era.missies.filter(x => verhaal[x.id]).length;
  $('b-samenkeus').hidden = !window.claude?.use; // samen bouwen is nog niet af en heeft gedeelde opslag nodig
  $('s-verder').hidden = !m; if (m) $('s-verder').textContent = `Verder met ${M.naam}`; $('s-stand').textContent = `${klaar} van ${era.missies.length} hoofdstukken gehaald`;
  $('hoofdstukken').innerHTML = era.missies.map((x, i) => { const mag = !i || verhaal[era.missies[i - 1].id] || verhaal[x.id];
    return `<li><button type="button" ${mag ? `data-doe="intro:${x.id}"` : 'disabled'}><b>${i + 1}</b><span>${x.naam}<small>${!mag ? 'Haal eerst het vorige hoofdstuk' : verhaal[x.id] ? `Beste: ${verhaal[x.id]} sterren, doel ${x.sterren}` : `${x.sterren} sterren in ${x.tegels} tegels`}</small></span>${verhaal[x.id] ? ic('ja') : ''}</button></li>`; }).join('');
  document.querySelectorAll('dialog[open]').forEach(d => d.close()); $('d-start').showModal(); $('d-start').scrollTop = 0;
}
function doe(s) { const [w, id] = s.split(':'); ({ intro: () => toonHoofdstuk('intro', id), begin: () => beginMissie(id), hoofdstukken: toonStart, start: () => { samenPoging++; toonStart(); }, samen: () => samen ? $('d-start').close() : toonSamen(), samenin: () => startSamen(), eindeloos: speelEindeloos, verder: hervatMissie, sluit: () => $('d-hoofdstuk').close(), opnieuw: () => toonHoofdstuk('intro') })[w](); }

const receptVoor = s => Object.keys(era.recepten).find(id => { const k = Object.keys(era.recepten[id].kost); return k.length === s.size && k.every(m => s.has(m)); });
function onthoud(s) { stapel.push(s); if (stapel.length > 60) stapel.shift(); $('b-terug').disabled = false; }
const betaal = (m, f) => { for (const k in m) voorraad[k] = Math.max(0, voorraad[k] + f * m[k]); toonVoorraad(); };
function ongedaan(moet) {
  const s = stapel.at(-1), t = s && tegels.get(s.k); if (!s) return;
  if (samen && !moet && !magTerug(s)) { melding('Iemand anders heeft hier al tegenaan gebouwd, die tegel blijft liggen'); return; }
  if (!moet && s.soort === 'tegel' && (t?.gebs.length || t?.pr)) { melding('Op deze tegel wordt gewoond of gebouwd, die blijft liggen'); return; }
  wisProef(); clearTimeout(hoofdT); stapel.pop(); if (missie && s.missie) { missie.over = Math.max(0, missie.over - s.missie[0]); missie.sterren = Math.max(0, missie.sterren - s.missie[1]); toonMissie(); } $('b-terug').disabled = !stapel.length;
  if (s.soort === 'tegel') {
    for (const k of s.supers) { const S = tegels.get(k); if (S) { S.super = null; kleed(S); kleedOevers(S); } } betaal(s.gift, -1); for (const m in s.punten) punten[m] = Math.max(0, punten[m] - s.punten[m]);
    legTegel(s.q, s.r, null); zak.unshift(hand[2]); hand = [s.type, hand[0], hand[1]]; toonHand();
  } else if (s.soort === 'project') {
    for (const k of s.ks) { const x = tegels.get(k); if (x) x.pr = null; } for (const k of s.ks) if (tegels.has(k)) kleed(tegels.get(k)); punten[s.wat] += s.kost; toonProject();
  } else if (s.soort === 'plan') { if (t?.gebs.includes(s.g) && !s.g.af) { t.gebs.splice(t.gebs.indexOf(s.g), 1); betaal(s.g.in, 1); kleed(t); } }
  else if (t && !t.gebs.some(g => g.p === s.g.p)) { betaal(s.terug, -1); s.g.onderweg = {}; s.g.bezet = false; t.gebs.push(s.g); kleed(t); }
  if (samen) samenTerug(s);
  werkBewonersBij(); veranderd(); toonHand(); if (missie) toonMissie();
}
function dichtste(plekken, t, x, z) { return plekken.sort((a, b) => Math.hypot(...af2(a, t, x, z)) - Math.hypot(...af2(b, t, x, z)))[0]; }
const af2 = (p, t, x, z) => { const [a, b] = plekPunt(p); return [t.x + a - x, t.z + b - z]; };
const hup = l => { if (!rustig) l.forEach((t, i) => { t.hup = -i * .12; huppen.add(t); }); };

// Legt de tegel uit je hand neer en kijkt of er een driehoek of een groep van vijf ontstaat.
// Een tik zet je tegel eerst op proef neer, met de punten erbij. Daarna bevestigen, draaien of terug.
let proefT = null;
function wisProef() { if (!proefT) return; ruim(proefT.t); wisSpeciaal(proefT.t); proefT = null; if (samen) queueMicrotask(samenPlek); $('bevestig').hidden = $('punt').hidden = true; }
function zetProef(q, r, rot) {
  wisProef(); const t = maakTegel(q, r, hand[0]); if (t.deel) t.rot = rot ?? besteRot(t); verbindRivier(t, true);
  proef = true; kleed(t); proef = false; zetDier(t, null); rokers.delete(t);
  proefT = { t, p: telPunten(t) }; $('punt').innerHTML = `+${proefT.p.som}${missie ? ic('ster') : ''}`; $('punt').className = proefT.p.verbonden > 1 ? 'top' : ''; $('bevestig').hidden = $('punt').hidden = false; $('b-draai').hidden = !t.deel || t.deel === 'rivier'; if (samen) queueMicrotask(samenPlek);
}
const draaiProef = () => { if (proefT && !$('b-draai').hidden) { const { q, r, rot } = proefT.t; zetProef(q, r, (rot + 1) % 6); geluid.toon(520, .05, .2); } };
const leg = () => { if (proefT) { const { q, r, rot } = proefT.t; wisProef(); legHand(q, r, rot); } };
const _v = new THREE.Vector3();
function toonProefStand(tijd) {
  if (!proefT) return; const { t } = proefT; for (const s of t.slots) zet(s, s.f ?? 1, .13 + (rustig ? 0 : Math.sin(tijd * 3) * .035));
  _v.set(t.x, 1.25, t.z).project(camera); $('punt').style.transform = `translate(${(_v.x + 1) / 2 * innerWidth}px,${(1 - _v.y) / 2 * innerHeight}px) translate(-50%,-50%)`;
}
function bouwProject(x, z) {
  const kost = projectKost(project), naam = era.projecten[project][keus][0];
  if (punten[project] < kost) { melding(`Nog ${kost - punten[project]} punten voor ${project} nodig`); return; }
  const p = projectPlekken(project).sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))[0];
  if (!p) { melding(`Hiervoor heb je drie vrije tegels ${project} in een driehoek nodig`); return; }
  if (Math.hypot(p.x - x, p.z - z) > 1.2) { melding('Tik op een gouden plek'); return; }
  punten[project] -= kost; for (const [t, v] of p.drie) { zetProject(t, project, v, keus); } for (const [t] of p.drie) { huppen.delete(t); animaties.delete(t); kleed(t); }
  const actie = { soort: 'project', ks: p.drie.map(([t]) => t.k), wat: project, kost }; const extra = missie && eersteProject(project) ? era.bonustegels.project : 0; telMissie(actie, extra, 0); onthoud(actie); if (samen) samenProject(p.drie, project, keus, kost); hup(groep(p.drie[0][0], project)); geluid.klaar(); ontdek(projectId(project, keus), true);
  melding(`${naam} gebouwd! Tegels die je aan deze groep legt, leveren dubbele punten op.${extra ? ` En ${extra} extra tegels.` : ''}`); toonHand(); keurMissie(); veranderd();
}
function legHand(q, r, rot) {
  const h = hand[0], soorten = delen(h), T = era.tegels[soorten[0]];
  const stond = Object.fromEntries(soorten.map(s => [s, new Set(DIRS.map(([a, b]) => tegels.get(sleutel(q + a, r + b))).filter(t => t && opVoor(t, s)))]));
  const los = maakTegel(q, r, h); if (los.deel) los.rot = rot ?? besteRot(los); verbindRivier(los, true); const P0 = telPunten(los);
  const t = legTegel(q, r, h, { anim: !rustig, rot: los.rot }), actie = { punten: P0.per, soort: 'tegel', k: t.k, q, r, type: h, supers: [], gift: {}, buren: buren(t).filter(Boolean).map(b => b.k) }, zinnen = [];
  for (const s in P0.per) punten[s] += P0.per[s];
  if (P0.monding) zinnen.push(`De rivier mondt uit in het water: +${P0.monding * 4} punten!`);
  if (P0.verbonden > 1) zinnen.push(`${P0.verbonden} groepen verbonden: +${P0.som} punten!`);
  hand.shift(); vulHand(); geluid.noot(T.noot);
  for (const s of soorten) {
    const S = era.tegels[s], g = groep(t, s), vers = [t, ...buren(t)].filter(b => b && opVoor(b, s) && !stond[s].has(b)), kan = g.filter(b => !b.super && !b.pr && !b.gebs.length);
    if (vers.length) ontdek(S.drie[0], true);
    if (Math.floor(g.length / 5) > g.filter(b => b.super === s).length && kan.length) {
      // De tegel met de meeste soortgenoten eromheen wordt de supertegel, liefst een hele en niet naast een andere.
      const punten = b => tel(b, s) - 3 * buren(b).filter(x => x?.super).length + (b === t ? .5 : 0) - (b.deel ? 4 : 0);
      const x = kan.sort((a, b) => punten(b) - punten(a))[0], bron = MATS.find(m => era.materialen[m].bron === s), gift = bron ? { [bron]: 10 } : Object.fromEntries(MATS.map(m => [m, 4]));
      x.super = s; if (!animaties.has(x)) kleed(x); kleedOevers(x); betaal(gift, 1); actie.supers.push(x.k); for (const m in gift) actie.gift[m] = (actie.gift[m] || 0) + gift[m]; hup(g); ontdek('s_' + s, true);
      zinnen.push(`Supertegel: ${S.vijf}! Je krijgt ${Object.entries(gift).map(([m, n]) => `${n} ${m}`).join(', ')}.`);
    } else if (vers.length) { hup(vers); zinnen.push(`Driehoek van ${S.naam.toLowerCase()}: ${S.drie[1]}`); }
  }
  if (zinnen.length) { geluid.klaar(); melding(zinnen.join(' ')); }
  const extra = missie ? actie.supers.filter(k => eersteSuper(tegels.get(k).super)).length * era.bonustegels.super : 0;
  telMissie(actie, extra - 1, P0.som); if (extra) melding(zinnen.join(' ') + ` En ${extra} extra tegels.`);
  onthoud(actie); if (samen) samenLeg(t, actie); toonHand(); werkBewonersBij(); keurMissie();
}
function tik(x, y) {
  const g = grond(x, y); if (!g) return; const [gx, gz] = g, [q, r] = naarHex(gx, gz), k = sleutel(q, r), t = tegels.get(k);
  if (samen?.kijker) { melding(samen.los ? 'De verbinding is weg. Open het spel opnieuw.' : 'Je kijkt mee. De eigenaar kan je bij het delen Bewerker maken.'); return; }
  if (modus === 'natuur') { if (missie && !missie.over) { toonHoofdstuk(missie.klaar ? 'einde' : 'op'); return; } if (open.has(k)) proefT?.t.k === k ? leg() : zetProef(q, r); else if (proefT) wisProef(); else melding(t ? 'Leg je tegel op een open plek aan de rand' : 'Leg hem tegen je wereld aan'); return; }
  if (modus === 'project') { bouwProject(gx, gz); return; }
  if (!t) return;
  if (modus === 'bouwen') {
    const id = receptVoor(mix); if (!id) { melding('Kies eerst een of meer materialen'); return; }
    if (t.type !== 'weide' || t.super) { melding('Bouwen kan op een gewone weide'); return; }
    const vrij = vrijePlekken(t); if (!vrij.length) { melding(t.op ? 'Deze weide is vol' : 'Deze weide is vol. In een driehoek passen er twee bij.'); return; }
    const n = zetBouwplan(t, id, dichtste(vrij, t, gx, gz)); if (samen) { n.van = samen.id; samenGeb(t, n.p); } onthoud({ soort: 'plan', k, g: n }); geluid.noot(6);
    if (!zoek(k, b => b.gebs.some(g => g.id === 'kamp'))) melding('Bewoners kunnen hier nog niet komen. Verbind het met het kamp.');
    else melding(`Bouwplan voor een ${era.recepten[id].naam.toLowerCase()}. De bewoners gaan aan de slag.`);
  } else {
    const l = t.gebs.filter(g => g.id !== 'kamp' && (!samen || g.van === samen.id)); if (!l.length) { melding(samen && t.gebs.some(g => g.id !== 'kamp') ? 'Dit gebouw is niet van jou' : t.gebs.length ? 'Het kamp blijft staan, hier wonen de eerste bewoners' : 'Hier staat geen gebouw'); return; }
    const p = dichtste(l.map(g => g.p), t, gx, gz), w = l.find(g => g.p === p), terug = { ...(w.af ? era.recepten[w.id].kost : w.in) };
    t.gebs.splice(t.gebs.indexOf(w), 1); betaal(terug, 1); onthoud({ soort: 'weg', k, g: w, terug }); if (samen) samenGeb(t, w.p); kleed(t); veranderd();
    geluid.toon(196, .12, .5, 'sine', 0, 130); werkBewonersBij();
  }
}
const spook = new THREE.Mesh(new THREE.CylinderGeometry(.93, .93, .05, 6), new THREE.MeshBasicMaterial({ transparent: true, opacity: .6, depthWrite: false })); spook.visible = false; scene.add(spook);
function toonSpook() {
  spook.visible = false; if (proefT || modus === 'project' || !zweef || vingers.size) return; const g = grond(...zweef); if (!g) return; const [q, r] = naarHex(...g), k = sleutel(q, r), t = tegels.get(k);
  const mag = modus === 'natuur' ? open.has(k) && !(missie && !missie.over) : modus === 'bouwen' ? t && vrijePlekken(t).length : t?.gebs.some(g => g.id !== 'kamp');
  if (!mag) return; const [x, z] = midden(q, r); spook.visible = true; spook.position.set(x, t ? .04 : -.03, z);
  spook.material.color.set(modus === 'weg' ? 0xff7a5c : modus === 'bouwen' ? 0xffd65c : era.tegels[delen(hand[0])[0]].kleur); spook.material.opacity = t ? .4 : .7;
}

// ---------- scherm
let meldT;
function melding(s) { const m = $('melding'); m.textContent = s; m.classList.add('zien'); clearTimeout(meldT); meldT = setTimeout(() => m.classList.remove('zien'), 3600); }
function ontdek(id, stil) {
  if (laden || proef || gevonden.has(id)) return false; gevonden.add(id);
  if (!stil) setTimeout(() => { melding(`Ontdekt: ${era.ontdekkingen[id][0].toLowerCase()}`); geluid.klaar(); }, 500); veranderd(); return true;
}
function toonVoorraad(m) {
  for (const k of [...MATS, 'bewoners']) { const li = $('v-' + k); if (li) li.lastChild.textContent = k === 'bewoners' ? aantalBewoners : voorraad[k]; }
  if (m) { const li = $('v-' + m); li.classList.add('erbij'); setTimeout(() => li.classList.remove('erbij'), 250); }
}
const tegelNaam = h => delen(h).map((s, i) => i ? era.tegels[s].naam.toLowerCase() : era.tegels[s].naam).join(' met ');
function toonHand() {
  const [nu, straks, later] = hand, [a, b] = delen(nu), T = era.tegels[a];
  $('h-beeld').src = beelden[nu]; $('h-naam').textContent = tegelNaam(nu);
  $('h-drie').textContent = b ? `Telt als ${a} en ${b}` : `Driehoek: ${T.drie[1]}`; $('h-vijf').textContent = b ? (b === 'rivier' ? 'Sluit aan op rivieren en water' : 'Draaien kan bij het passen') : `Vijf samen: ${T.vijf}`;
  const over = missie ? missie.over : 99; $('h-straks').hidden = over < 2; $('h-later').hidden = over < 3; $('h-beeld').style.opacity = over ? 1 : .25;
  if (!over) { $('h-naam').textContent = 'Geen tegels meer'; $('h-drie').textContent = 'Een nieuw soort project geeft er 3'; $('h-vijf').textContent = 'of neem een zet terug'; }
  $('h-straks').src = beelden[straks]; $('h-straks').alt = tegelNaam(straks); $('h-later').src = beelden[later]; $('h-later').alt = tegelNaam(later); toonKansen(); toonProject(); veranderd();
}
function toonProject() {
  $('p-soorten').innerHTML = TYPES.map(s => `<button type="button" data-p="${s}" aria-pressed="${s === project}" aria-label="${era.tegels[s].naam}: ${punten[s]} punten" class="${punten[s] >= projectKost(s) ? 'klaar' : ''}"><img alt="" src="${beelden[s]}">${punten[s]}</button>`).join('');
  $('b-project').classList.toggle('klaar', TYPES.some(s => punten[s] >= projectKost(s)));
  const kost = projectKost(project), heb = punten[project], [naam, tekst] = era.projecten[project][keus];
  $('pr-keus').innerHTML = era.projecten[project].map(([n], i) => `<button type="button" data-keus="${i}" aria-pressed="${i === keus}" aria-label="${n}" title="${n}"><img alt="" src="${beelden[projectId(project, i)]}"></button>`).join('');
  $('pr-naam').textContent = naam; $('pr-tekst').textContent = tekst; $('pr-balk').style.width = Math.min(100, heb / kost * 100) + '%';
  $('pr-stand').textContent = heb < kost ? `${heb} van ${kost} punten voor ${project}` : projectPlekken(project).length ? `Kost ${kost} punten. Tik op een gouden plek.` : `Genoeg punten! Maak nog een vrije driehoek ${project}.`;
}
function zetStand(s) { modus = s; wisProef(); toonKansen(); for (const p of ['natuur', 'bouwen', 'project', 'weg']) $('p-' + p).hidden = p !== s; document.querySelectorAll('[data-stand]').forEach(b => b.setAttribute('aria-pressed', b.dataset.stand === s)); }
function toonRecept() {
  document.querySelectorAll('#mats button').forEach(b => b.setAttribute('aria-pressed', mix.has(b.dataset.m)));
  const id = receptVoor(mix), [naam, kost, tekst] = $('r-tekst').children, R = era.recepten[id];
  $('r-beeld').style.visibility = R ? '' : 'hidden'; if (R) $('r-beeld').src = beelden[id];
  naam.textContent = R ? R.naam : 'Combineer'; kost.textContent = R ? Object.entries(R.kost).map(([m, v]) => `${v} ${m}`).join(', ') : ''; tekst.textContent = R ? R.tekst : 'Kies een of meer materialen. Elke combinatie wordt iets anders.';
}
function toonBoek() {
  const alle = Object.entries(era.ontdekkingen); $('boek-stand').textContent = `${gevonden.size} van de ${alle.length} gevonden. Haast is niet nodig.`;
  $('boek').innerHTML = alle.map(([id, [n, h]]) => `<li class="${gevonden.has(id) ? 'ja' : ''}">${ic('ster')}<b>${n}</b><span>${h}</span></li>`).join('');
}
const TIJDNAAM = { loop: 'Dag en nacht wisselen', dag: 'Altijd dag', avond: 'Altijd avond', nacht: 'Altijd nacht' };
function toonTijd() { const b = $('b-tijd'); b.innerHTML = ic(stand); b.title = TIJDNAAM[stand]; b.setAttribute('aria-label', 'Tijd van de dag: ' + TIJDNAAM[stand]); }
function toonGeluid() { const b = $('b-geluid'); b.innerHTML = ic(geluid.aan ? 'geluid' : 'stil'); b.title = geluid.aan ? 'Geluid uit' : 'Geluid aan'; b.setAttribute('aria-label', b.title); }

// Foto's van tegels en gebouwen voor in de lade, gemaakt met het spel zelf
const beelden = {}; let proef = false;
function maakBeelden() {
  proef = true; const n = 168, cam = new THREE.PerspectiveCamera(24, 1, .1, 50), c = document.createElement('canvas'); c.width = c.height = n;
  renderer.setPixelRatio(1); renderer.setSize(n, n, false); renderer.setClearColor(0, 0); scene.fog.near = 90; scene.fog.far = 99; zon.position.set(-9, 20, 8); zon.target.position.set(0, 0, 0);
  const schiet = (id, type, geb) => {
    const t = maakTegel(0, 0, type); if (geb) t.gebs.push(maakGeb(geb, 0, true)); kleed(t); zetDier(t, null); P.aarde.mesh.visible = P.wolk.mesh.visible = false;
    const w = [...molens.values()][0]; if (w) w.rotation.z = .5;
    cam.position.set(1.6, geb ? 2.7 : 3.5, 4.6); cam.lookAt(0, geb ? .16 : .12, geb ? -.48 : 0); cam.fov = geb ? 10 : 23; cam.updateProjectionMatrix(); vulPools(0, 0, 9); renderer.render(scene, cam);
    const x = c.getContext('2d'); x.clearRect(0, 0, n, n); x.drawImage(doek, 0, 0); beelden[id] = c.toDataURL(); ruim(t); wisSpeciaal(t); rokers.clear();
  };
  TYPES.forEach(t => { schiet(t, t); era.mengsels[t]?.forEach(m => schiet(t + '+' + m, t + '+' + m)); }); Object.keys(era.recepten).forEach(g => schiet(g, 'weide', g));
  for (const s of TYPES) for (const [i, G] of PROJECT[s].entries()) { // projecten, los gefotografeerd
    const a = plaats(G.pool, 0, 0, 0, { ry: .35 }), rad = G.rad && projectRad(G, 0, 0, .35);
    cam.position.set(1.6, 2.7, 4.6); cam.lookAt(0, .55, 0); cam.fov = 21; cam.updateProjectionMatrix(); vulPools(0, 0, 9); renderer.render(scene, cam);
    const x = c.getContext('2d'); x.clearRect(0, 0, n, n); x.drawImage(doek, 0, 0); beelden[projectId(s, i)] = c.toDataURL(); a.pool.weg(a.id); if (rad) scene.remove(rad);
  } P.aarde.mesh.visible = P.wolk.mesh.visible = true; proef = false;
}

// ---------- bewaren
const OPSLAG = 'stille-hoek-1'; let vuil = false;
function veranderd() { if (!laden && !proef) vuil = true; }
const allesBewaren = () => ({ ...bewaar(), klok: af(klok), stand, geluid: geluid.aan, zelf: $('i-zelf').checked, verhaal, ...(missie ? { missie } : {}), ...(samen ? { samen: 1, tegels: [], punten: {} } : {}) });
function schrijf() { vuil = false; try { localStorage.setItem(OPSLAG + (samen ? '-samen' : missie ? '-missie' : ''), JSON.stringify(allesBewaren())); localStorage.setItem(OPSLAG + '-verhaal', JSON.stringify(verhaal)); } catch { } }
function voegVerhaalToe(v) { if (v && typeof v === 'object') for (const m of era.missies) if (v[m.id]) verhaal[m.id] = Math.max(verhaal[m.id] || 0, Math.floor(getal(v[m.id], 0, 99999))); }
function opties(d) { voegVerhaalToe(d.verhaal); if (d.stand in TIJDNAAM) stand = d.stand; klok = getal(d.klok ?? .1, 0, .999); if (typeof d.geluid === 'boolean') geluid.aan = d.geluid; if (typeof d.zelf === 'boolean') $('i-zelf').checked = d.zelf; }
function opnieuw(d) { wisProef(); bewoners.splice(0).forEach(b => b.weg()); vallend.length = stapel.length = 0; $('b-terug').disabled = true; const ok = laad(d); werkBewonersBij(); toonHand(); return ok; }

function knoppen() {
  $('voorraad').innerHTML = [...MATS, 'bewoners'].map(m => `<li id="v-${m}" title="${era.materialen[m]?.naam || 'Bewoners'}" aria-label="${era.materialen[m]?.naam || 'Bewoners'}">${mic(m)}<span>0</span></li>`).join('');
  $('mats').innerHTML = MATS.map(m => `<button type="button" data-m="${m}">${mic(m)}${era.materialen[m].naam}</button>`).join('');
  for (const [b, i] of [['links', 'links'], ['rechts', 'rechts'], ['thuis', 'thuis'], ['terug', 'terug'], ['boek', 'boek'], ['menu', 'menu']]) $('b-' + b).innerHTML = ic(i);
  document.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return; geluid.start();
    if (b.dataset.stand) zetStand(b.dataset.stand);
    if (b.dataset.doe) { doe(b.dataset.doe); return; }
    if (b.dataset.p) { project = b.dataset.p; keus = 0; toonProject(); toonKansen(); }
    if (b.dataset.keus) { keus = +b.dataset.keus; toonProject(); }
    if (b.dataset.m) { mix.has(b.dataset.m) ? mix.delete(b.dataset.m) : mix.add(b.dataset.m); toonRecept(); }
    if (b.classList.contains('dicht')) b.closest('dialog').close();
  });
  $('b-ja').innerHTML = ic('ja'); $('b-nee').innerHTML = ic('nee'); $('b-draai').innerHTML = ic('rechts'); $('b-weg').innerHTML = ic('weg'); $('b-plus').innerHTML = ic('plus'); $('b-min').innerHTML = ic('min');
  $('b-ja').onclick = leg; $('b-nee').onclick = wisProef; $('b-draai').onclick = draaiProef;
  $('b-plus').onclick = () => wens.d = Math.max(ZMIN, wens.d / 1.35); $('b-min').onclick = () => wens.d = Math.min(ZMAX, wens.d * 1.35);
  new ResizeObserver(() => document.documentElement.style.setProperty('--lade', $('lade').offsetHeight + 'px')).observe($('lade'));
  $('b-terug').disabled = true; $('b-terug').onclick = () => ongedaan();
  $('b-links').onclick = () => wens.az -= Math.PI / 6; $('b-rechts').onclick = () => wens.az += Math.PI / 6; $('b-thuis').onclick = naarKamp;
  $('b-tijd').onclick = () => { const l = Object.keys(TIJDNAAM); stand = l[(l.indexOf(stand) + 1) % 4]; toonTijd(); melding(TIJDNAAM[stand]); veranderd(); };
  $('b-geluid').onclick = () => { geluid.aan = !geluid.aan; geluid.aan ? geluid.start() : geluid.ctx?.suspend(); toonGeluid(); veranderd(); };
  $('b-boek').onclick = () => { toonBoek(); $('d-boek').showModal(); $('d-boek').scrollTop = 0; };
  const zeg = s => $('menu-stand').textContent = s; let zeker = 0;
  $('b-menu').onclick = () => { zeg(''); zeker = 0; $('b-nieuw').textContent = 'Nieuwe wereld'; $('d-menu').showModal(); $('d-menu').scrollTop = 0; };
  document.querySelectorAll('#d-boek,#d-menu').forEach(d => d.addEventListener('click', e => { if (e.target === d) d.close(); }));
  $('d-start').addEventListener('close', () => { if (!missie && tegels.size === era.start.length) melding('Tik op een open plek om je tegel te passen'); });
  $('i-zelf').onchange = veranderd;
  $('b-kopie').onclick = async () => { const s = btoa(JSON.stringify(allesBewaren())); try { await navigator.clipboard.writeText(s); zeg('Code gekopieerd.'); } catch { $('i-code').value = s; $('i-code').select(); zeg('Kopiëren mocht niet. De code staat nu in het vak.'); } };
  $('b-open').onclick = () => { let d; try { d = JSON.parse(atob($('i-code').value.trim())); } catch { } const oud = allesBewaren(); if (d && opnieuw(d)) { opties(d); toonTijd(); toonGeluid(); schrijf(); naarKamp(); $('i-code').value = ''; $('d-menu').close(); melding('Welkom in deze wereld'); } else { if (!tegels.size) opnieuw(oud); werkBewonersBij(); zeg('Deze code klopt niet. Controleer of je hem helemaal hebt gekopieerd.'); } };
  $('b-nieuw').onclick = () => { if (!zeker) { zeker = 1; $('b-nieuw').textContent = 'Ja, opnieuw beginnen'; zeg('Je huidige wereld verdwijnt dan. Kopieer eerst de code als je hem wilt houden.'); return; } opnieuw(beginwereld()); schrijf(); naarKamp(); $('d-menu').close(); };
  zetStand('natuur'); toonRecept(); toonTijd(); toonGeluid();
}

// ---------- sfeer: rook, wolken, vuurvliegjes, vogels
const pluimen = [], wolken = [], vlucht = new THREE.Group(); let rookT = 0, vogelT = 5, vlieg = -1;
for (let i = 0; i < 26; i++) { const r = toeval(i * 77 + 5), s = 1 + r() * 1.6; wolken.push({ s: plaats(P.wolk, 0, -9 - r() * 6, 0, { s, ry: r() * .8 - .4 }), x: r() * 70, z: r() * 70 }); }
const vonk = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({ color: 0xffe68a, size: .07, transparent: true, opacity: 0, depthWrite: false }));
vonk.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(270), 3)); vonk.frustumCulled = false; scene.add(vonk);
for (let i = 0; i < 5; i++) { const v = new THREE.Mesh(DIER.vogel, new THREE.MeshLambertMaterial({ vertexColors: true, color: 0xfffaf0 })); v.position.set((i % 2 ? 1 : -1) * Math.ceil(i / 2) * .4, 0, -Math.ceil(i / 2) * .35); vlucht.add(v); } vlucht.visible = false; scene.add(vlucht);
const om = (v, m, w) => ((v - m + w / 2) % w + w) % w + m - w / 2;
function sfeer(dt, tijd) {
  if ((rookT -= dt) < 0) { rookT = .16; const l = [...rokers].filter(t => Math.hypot(t.x - doelC.x, t.z - doelC.z) < 18), t = l[Math.floor(Math.random() * l.length)]; if (t?.rook.length && pluimen.length < 70) { const [x, y, z] = t.rook[Math.floor(Math.random() * t.rook.length)]; pluimen.push({ s: plaats(P.rook, t.x + x, y, t.z + z, { s: .01 }), u: 0, d: Math.random() }); } }
  for (let i = pluimen.length; i--;) { const p = pluimen[i]; p.u += dt / 3.2; if (p.u >= 1) { P.rook.weg(p.s.id); pluimen.splice(i, 1); continue; } p.s.y += dt * .22; p.s.x += dt * (.05 + p.d * .06); p.s.s = Math.sin(p.u * Math.PI) * (.4 + p.u * .65); zet(p.s); }
  for (const w of wolken) { w.x += dt * .12; w.s.x = om(w.x, doelC.x, 70); w.s.z = om(w.z, doelC.z, 70); zet(w.s); }
  MATwolk.opacity = .5 - nacht * .3;
  vonk.material.opacity = nacht * .95;
  if (nacht > .05) { const a = vonk.geometry.attributes.position; for (let i = 0; i < 90; i++) a.setXYZ(i, om(i * 7.31 + Math.sin(tijd * .3 + i) * .6, doelC.x, 16), .25 + Math.sin(tijd * .7 + i * 2.1) * .18 + (i % 5) * .07, om(i * 3.77 + Math.cos(tijd * .26 + i * 1.7) * .6, doelC.z, 16)); a.needsUpdate = true; }
  if ((vogelT -= dt) < 0) { vogelT = 7 + Math.random() * 13; nacht < .4 ? geluid.vogel() : geluid.uil(); if (vlieg < 0 && nacht < .4 && Math.random() < .5) { vlieg = 0; vlucht.rz = (Math.random() - .5) * 14; vlucht.ox = doelC.x; vlucht.oz = doelC.z; } }
  if (vlieg >= 0) { vlieg += dt / 16; vlucht.visible = vlieg < 1; vlucht.position.set(vlucht.ox - 26 + vlieg * 52, 3.4, vlucht.oz + vlucht.rz + Math.sin(vlieg * 5) * 2); vlucht.rotation.y = Math.PI / 2; vlucht.children.forEach((v, i) => v.scale.set(.55 + .45 * Math.abs(Math.sin(tijd * 6 + i)), 1, 1)); if (vlieg >= 1) vlieg = -1; }
  for (const m of molens.values()) m.rotation[m.userData.as || 'z'] -= dt * (m.userData.v || .8);
  for (const v of vuren.values()) { const s = v.userData.s; v.scale.set(s * (1 + Math.sin(tijd * 9) * .1), s * (1 + Math.sin(tijd * 13) * .18), s); }
}

// ---------- hoofdlus
let vorig = 0, seconde = 0, opslagT = 0, bouwT = 25, tijd = 0;
function simuleer(dt) {
  tijd += dt; animeer(dt); valBomen(dt); for (const b of bewoners) b.stap(dt, tijd); beweegDieren(dt, tijd);
  if ((seconde += dt) >= 1) { groei(seconde); seconde = 0; }
  if ((bouwT -= dt) < 0) { bouwT = 22; if ($('i-zelf').checked && !missie && !samen) zelfBouwen(); }
}
function lus(nu) {
  requestAnimationFrame(lus); const dt = Math.min(.1, (nu - vorig) / 1000 || .016); vorig = nu;
  meet(dt); if (!rustig) tijdU.value += dt;
  toetsBeweeg(dt); kijk(dt); simuleer(dt); licht(dt); sfeer(dt, tijd); toonSpook(); toonProefStand(tijd);
  if ((opslagT += dt) > 3) { opslagT = 0; if (vuil) schrijf(); }
  vulPools(doelC.x, doelC.z, afstand); renderer.render(scene, camera);
}
function start(warm) {
  voegVerhaalToe(lees(OPSLAG + '-verhaal')); missie = warm?.v ? geldigeMissie(warm.missie) : null;
  maakBeelden(); knoppen(); const terugSamen = !!warm?.samen; let d = warm?.v && !terugSamen ? warm : null; if (!d) try { d = JSON.parse(localStorage.getItem(OPSLAG)); } catch { }
  if (d && laad(d)) opties(d); else laad(beginwereld());
  toonTijd(); toonGeluid(); maat(); werkBewonersBij(); toonVoorraad(); toonHand(); addEventListener('resize', maat);
  document.addEventListener('visibilitychange', () => { if (document.hidden) { schrijf(); geluid.ctx?.suspend(); } else if (geluid.aan) geluid.ctx?.resume(); }); addEventListener('pagehide', schrijf);
  requestAnimationFrame(lus); $('laadt').classList.add('klaar'); setTimeout(() => $('laadt').remove(), 800);
  toonMissie(); if (terugSamen) { toonSamen(); startSamen(true); } else if (!warm?.v) toonStart();
  hot?.snapshot?.(allesBewaren);
}
const hot = window.claude?.hot;
if (hot?.ready) hot.ready(start); else start(hot?.data);
