// HUD, startscherm, pauzemenu, winkel en eindschermen (DOM-overlay).
import * as THREE from 'three';
import { ITEMS, MAX_LEVEL, type ItemId } from '../weapons/defs';
import { Waves } from '../entities/Waves';
import { VENDOR_POS } from '../world/Arena';
import type { Game } from '../game';
import type { Enemy } from '../entities/Enemy';
import { BOLT_ICON, ICONS } from './icons';

type Screen = 'start' | 'paused' | 'shop' | 'gameover' | 'victory' | null;

const CONTROLS = `
<div class="controls">
  <b>Muis</b><span>rondkijken (of pijltjestoetsen)</span>
  <b>W A S D</b><span>rennen</span>
  <b>Spatie</b><span>springen · nogmaals: jetpack-boost · vasthouden: zweven</span>
  <b>Shift</b><span>dodge-rol (even onkwetsbaar)</span>
  <b>Linkermuis</b><span>aanvallen / schieten</span>
  <b>Rechtermuis</b><span>bijl gooien & terugroepen · hamer-sprongslag · inzoomen</span>
  <b>1–4 / scroll</b><span>wapen wisselen</span>
  <b>Q · F</b><span>Disco-Drone · Mini-Bot Zwerm</span>
  <b>E of B</b><span>winkel bij Gorgon de Smid</span>
  <b>G</b><span>volgende golf direct starten</span>
  <b>Esc / P · M</b><span>pauze · geluid aan/uit</span>
</div>`;

const PAD_CONTROLS = `
<div class="controls">
  <b>Linkerstick</b><span>lopen en rennen</span>
  <b>Rechterstick</b><span>rondkijken</span>
  <b>A / ✕</b><span>springen · jetpack · zweven</span>
  <b>B / ○</b><span>dodge-rol</span>
  <b>RT · LT</b><span>aanvallen · speciaal</span>
  <b>Y / △</b><span>volgend wapen (ook D-pad links/rechts)</span>
  <b>LB · RB</b><span>Disco-Drone · Mini-Bot Zwerm</span>
  <b>X / □</b><span>winkel bij Gorgon</span>
  <b>D-pad omhoog</b><span>volgende golf</span>
  <b>Start</b><span>pauze</span>
</div>`;

const TOUCH_CONTROLS = `
<div class="controls">
  <b>Linkerduim</b><span>slepen om te lopen</span>
  <b>Rechterduim</b><span>vegen om rond te kijken (ook op de aanvalsknop)</span>
  <b>Aanval · Speciaal</b><span>slaan of schieten · bijl gooien, sprongslag</span>
  <b>Spring · Dodge</b><span>twee keer springen voor de jetpack</span>
  <b>Balk bovenin</b><span>tik om van wapen te wisselen of een gadget te gebruiken</span>
</div>`;

const HUD_ITEMS: ItemId[] = ['axe', 'blaster', 'shotgun', 'hammer', 'disco', 'spiders'];

export class UI {
  private hud: HTMLElement;
  private screen: HTMLElement;
  private el: Record<string, HTMLElement> = {};
  private slots = new Map<ItemId, { root: HTMLElement; level: HTMLElement; xp: HTMLElement; cool: HTMLElement }>();
  private bannerTimer = 0;
  private bars = new Map<Enemy, HTMLElement>();
  private barLayer: HTMLElement;
  private lastBolts = 0;
  private comboTimer = 0;
  private radar: CanvasRenderingContext2D;
  private cache = new Map<HTMLElement, string>();
  private current: Screen = null;

  constructor(private game: Game, root: HTMLElement) {
    this.hud = document.createElement('div');
    this.hud.id = 'hud';
    this.hud.innerHTML = `
      <div id="enemybars"></div>
      <div id="crosshair"><i></i><i></i><i></i><i></i><u></u></div>
      <div id="combo"></div>
      <div class="panel" id="status">
        <div class="name">KAEL</div>
        <div class="bar hp"><div class="ghost" data-id="hpGhost"></div><div data-id="hp"></div><span data-id="hpText"></span></div>
        <div class="bolts">${BOLT_ICON}<b data-id="bolts">0</b></div>
      </div>
      <div class="panel" id="wave"><div class="name" data-id="wave"></div><div data-id="waveInfo"></div><div class="pips" data-id="pips"></div></div>
      <canvas id="radar" width="150" height="150"></canvas>
      <div id="boss" class="hidden"><div class="name">OVERLORD MALAKOR</div><div class="bar boss"><div class="ghost" data-id="bossGhost"></div><div data-id="bossHp"></div></div></div>
      <div id="banner"><h2 data-id="bannerTitle"></h2><p data-id="bannerSub"></p></div>
      <div id="prompt" class="hidden"><kbd data-id="promptKey">E</kbd> Praat met Gorgon de Smid</div>
      <div id="hint" class="hidden"></div>
      <div id="weaponbar"></div>`;
    root.appendChild(this.hud);
    this.hud.querySelectorAll<HTMLElement>('[data-id]').forEach((e) => (this.el[e.dataset.id!] = e));
    this.barLayer = this.hud.querySelector('#enemybars')!;
    this.el.pips.innerHTML = '<i></i>'.repeat(Waves.total);
    for (const id of ['combo', 'boss', 'banner', 'prompt', 'hint', 'crosshair']) this.el[id] = this.hud.querySelector(`#${id}`)!;
    this.radar = this.hud.querySelector<HTMLCanvasElement>('#radar')!.getContext('2d')!;

    const bar = this.hud.querySelector('#weaponbar')!;
    for (const id of HUD_ITEMS) {
      const def = ITEMS[id];
      const slot = document.createElement('div');
      slot.className = 'slot';
      slot.style.setProperty('--c', def.color);
      slot.innerHTML = `<kbd>${def.key}</kbd><div class="icon">${ICONS[id]}</div><div class="label-name">${def.name}</div>
        <div class="lvl"></div><div class="bar xp"><div></div></div><div class="cool"></div>`;
      bar.appendChild(slot);
      // Op een aanraakscherm zijn de vakjes knoppen.
      slot.addEventListener('pointerdown', (e) => {
        if (game.input.device !== 'touch' || game.state !== 'playing') return;
        e.preventDefault();
        if (id === 'disco') game.weapons.gadgets.throwDisco();
        else if (id === 'spiders') game.weapons.gadgets.releaseSpiders();
        else game.weapons.select(id);
      });
      this.slots.set(id, {
        root: slot,
        level: slot.querySelector('.lvl')!,
        xp: slot.querySelector('.xp div')!,
        cool: slot.querySelector('.cool')!,
      });
    }

    this.screen = document.createElement('div');
    this.screen.id = 'screen';
    root.appendChild(this.screen);
    this.screen.addEventListener('click', (e) => this.onClick(e));
  }

  private onClick(e: MouseEvent): void {
    const button = (e.target as HTMLElement).closest<HTMLElement>('[data-action]');
    if (!button) return;
    const { action, item } = button.dataset;
    const game = this.game;
    if (action === 'start') game.start();
    else if (action === 'resume') game.resume();
    else if (action === 'retry') game.retryWave();
    else if (action === 'new') game.newGame();
    else if (action === 'bloom') {
      game.bloomEnabled = !game.bloomEnabled;
      this.show('paused');
    } else if (action === 'mute') {
      game.audio.toggleMute();
      this.show('paused');
    } else if (action === 'buy') this.buy(item!);
  }

  private shopEntries() {
    const g = this.game;
    const weapon = (id: ItemId) => ({
      id: id as string,
      icon: ICONS[id],
      name: ITEMS[id].name,
      text: ITEMS[id].blurb,
      levels: ITEMS[id].levels,
      price: ITEMS[id].price,
      owned: g.weapons.owned.has(id),
    });
    return [
      weapon('shotgun'),
      weapon('hammer'),
      weapon('spiders'),
      { id: 'repair', icon: ICONS.repair, name: 'Herstel-elixer', text: 'Vult je gezondheid volledig aan.', levels: null, price: 60, owned: false },
      { id: 'armor', icon: ICONS.armor, name: 'Runenpantser', text: '+25 maximale gezondheid (tot 250).', levels: null, price: 180, owned: g.player.maxHp >= 250 },
    ];
  }

  private buy(id: string): void {
    const g = this.game;
    const entry = this.shopEntries().find((s) => s.id === id);
    if (!entry || entry.owned || g.bolts < entry.price || (id === 'repair' && g.player.hp >= g.player.maxHp)) {
      g.audio.deny();
      return;
    }
    g.bolts -= entry.price;
    g.audio.buy();
    if (id === 'repair') g.player.hp = g.player.maxHp;
    else if (id === 'armor') {
      g.player.maxHp += 25;
      g.player.hp += 25;
    } else {
      g.weapons.owned.add(id as ItemId);
      if (id === 'shotgun' || id === 'hammer') g.weapons.select(id);
    }
    this.show('shop');
    this.update();
  }

  show(screen: Screen): void {
    this.current = screen;
    this.screen.className = screen ?? 'hidden';
    this.hud.classList.toggle('hidden', screen === 'start');
    const g = this.game;
    if (screen === 'start') {
      this.screen.innerHTML = `<div class="card">
        <h1 class="logo">AETHER<span>PRIME</span></h1>
        <p class="sub">Kael en Bolt tegen Overlord Malakor</p>
        <p>Overleef ${Waves.total - 1} golven Cyber-Titanen, verzamel Bolts, laat je wapens evolueren en versla Malakor.</p>
        ${this.controls()}
        <button data-action="start">▶ Start het avontuur</button></div>`;
    } else if (screen === 'paused') {
      this.screen.innerHTML = `<div class="card"><h1>PAUZE</h1>${this.controls()}
        <button data-action="resume">▶ Verder spelen</button>
        <div class="row"><button class="small" data-action="mute">Geluid: ${g.audio.muted ? 'uit' : 'aan'}</button>
        <button class="small" data-action="bloom">Gloed-effect: ${g.bloomEnabled ? 'aan' : 'uit'}</button>
        <button class="small" data-action="new">Opnieuw beginnen</button></div></div>`;
    } else if (screen === 'shop') {
      const cards = this.shopEntries()
        .map((s) => {
          const levels = s.levels ? `<ol>${s.levels.map((l) => `<li>${l}</li>`).join('')}</ol>` : '';
          const can = !s.owned && g.bolts >= s.price;
          return `<div class="item ${s.owned ? 'owned' : ''}">
            <div class="icon">${s.icon}</div><h3>${s.name}</h3><p>${s.text}</p>${levels}
            <button class="small ${can ? '' : 'disabled'}" data-action="buy" data-item="${s.id}">${s.owned ? '✔ In bezit' : `${BOLT_ICON} ${s.price}`}</button></div>`;
        })
        .join('');
      this.screen.innerHTML = `<div class="card shop"><h1>SMEDERIJ VAN GORGON</h1>
        <p class="sub">"Goed staal kost goede Bolts, jongen!" — je hebt <b>${BOLT_ICON} ${g.bolts}</b></p>
        <div class="grid">${cards}</div>
        <button data-action="resume">Terug naar de arena (E / Esc)</button></div>`;
    } else if (screen === 'gameover') {
      this.screen.innerHTML = `<div class="card"><h1>GEVELD!</h1>
        <p>Je wapens, levels en Bolts blijven behouden.</p>
        <button data-action="retry">↻ Golf opnieuw proberen</button>
        <div class="row"><button class="small" data-action="new">Helemaal opnieuw</button></div></div>`;
    } else if (screen === 'victory') {
      this.screen.innerHTML = `<div class="card"><h1>OVERWINNING!</h1>
        <p class="sub">Overlord Malakor is verslagen. Aether-Prime is vrij.</p>
        <p>Vijanden verslagen: <b>${g.kills}</b> · Bolts over: <b>${g.bolts}</b></p>
        <button data-action="new">↻ Nieuw avontuur</button></div>`;
    } else this.screen.innerHTML = '';
    if (screen && this.game.input.device === 'pad') this.moveFocus(0);
  }

  private controls(): string {
    const device = this.game.input.device;
    return device === 'pad' ? PAD_CONTROLS : device === 'touch' ? TOUCH_CONTROLS : CONTROLS;
  }

  deviceChanged(): void {
    if (this.current === 'start' || this.current === 'paused') this.show(this.current);
  }

  /** Menunavigatie met de controller. */
  moveFocus(step: number): void {
    const buttons = [...this.screen.querySelectorAll<HTMLElement>('[data-action]')];
    if (!buttons.length) return;
    let i = buttons.findIndex((b) => b.classList.contains('focus'));
    i = i < 0 ? 0 : (i + step + buttons.length) % buttons.length;
    buttons.forEach((b, n) => b.classList.toggle('focus', n === i));
    buttons[i].scrollIntoView({ block: 'nearest' });
  }

  activateFocus(): void {
    const button = this.screen.querySelector<HTMLElement>('[data-action].focus');
    if (!button) {
      this.moveFocus(0);
      return;
    }
    const index = [...this.screen.querySelectorAll('[data-action]')].indexOf(button);
    button.click();
    // Na een aankoop wordt het scherm opnieuw getekend: houd dezelfde knop vast.
    if (this.current === 'shop') {
      this.screen.querySelectorAll<HTMLElement>('[data-action]').forEach((b, n) => b.classList.toggle('focus', n === index));
    }
  }

  banner(title: string, sub = ''): void {
    this.el.bannerTitle.textContent = title;
    this.el.bannerSub.textContent = sub;
    const b = this.el.banner;
    b.classList.remove('show');
    void b.offsetWidth;
    b.classList.add('show');
    this.bannerTimer = this.game.time + 3;
  }

  clearBanner(): void {
    this.el.banner.classList.remove('show');
    this.bannerTimer = 0;
  }

  private replay(el: HTMLElement, cls: string): void {
    el.classList.remove(cls);
    void el.offsetWidth;
    el.classList.add(cls);
  }

  hitMarker(kill: boolean): void {
    this.el.crosshair.classList.toggle('kill', kill);
    this.replay(this.el.crosshair, 'hit');
  }

  combo(count: number): void {
    if (count < 2) return;
    this.el.combo.innerHTML = `<b>x${count}</b><span>${count >= 8 ? 'ONSTOPBAAR!' : count >= 5 ? 'MEGACOMBO!' : 'COMBO'}</span>`;
    this.replay(this.el.combo, 'show');
    this.comboTimer = this.game.time + 3;
  }

  /** Kleine gezondheidsbalkjes boven beschadigde vijanden. */
  private updateEnemyBars(): void {
    const { enemies, camera } = this.game;
    const v = new THREE.Vector3();
    for (const e of enemies) {
      if (e.dead || e.kind === 'boss' || e.hp >= e.maxHp) continue;
      let bar = this.bars.get(e);
      if (!bar) {
        bar = document.createElement('div');
        bar.className = 'ebar';
        bar.innerHTML = '<div class="ghost"></div><div></div>';
        this.barLayer.appendChild(bar);
        this.bars.set(e, bar);
      }
      v.copy(e.pos).setY(e.pos.y + e.height + 0.35).project(camera);
      bar.style.display = v.z < 1 && Math.abs(v.x) < 1 && Math.abs(v.y) < 1 ? '' : 'none';
      bar.style.left = `${((v.x + 1) / 2) * 100}%`;
      bar.style.top = `${((1 - v.y) / 2) * 100}%`;
      const width = `${Math.max(0, e.hp / e.maxHp) * 100}%`;
      for (const child of bar.children) (child as HTMLElement).style.width = width;
    }
    for (const [e, bar] of this.bars) {
      if (e.dead) {
        bar.remove();
        this.bars.delete(e);
      }
    }
  }

  private text(el: HTMLElement, value: string): void {
    if (this.cache.get(el) === value) return;
    this.cache.set(el, value);
    el.textContent = value;
  }

  update(): void {
    const g = this.game;
    if (this.current === 'start') return;
    const p = g.player;
    this.el.hp.style.width = this.el.hpGhost.style.width = `${(p.hp / p.maxHp) * 100}%`;
    if (g.bolts > this.lastBolts) this.replay(this.el.bolts, 'pop');
    this.lastBolts = g.bolts;
    if (this.comboTimer && g.time > this.comboTimer) {
      this.el.combo.classList.remove('show');
      this.comboTimer = 0;
    }
    this.updateEnemyBars();
    this.text(this.el.hpText, `${Math.ceil(p.hp)} / ${p.maxHp}`);
    this.text(this.el.bolts, String(g.bolts));
    const w = g.waves;
    this.text(this.el.wave, w.index === 0 ? 'VERKEN DE ARENA' : `GOLF ${w.index} / ${Waves.total}`);
    this.text(
      this.el.waveInfo,
      w.active ? `Vijanden: ${w.remaining}` : w.index < Waves.total ? `Volgende golf over ${Math.max(0, Math.ceil(w.countdown))}s${g.input.device === 'mouse' ? '  [G]' : ''}` : '',
    );
    this.el.boss.classList.toggle('hidden', !g.boss);
    if (g.boss) this.el.bossHp.style.width = this.el.bossGhost.style.width = `${Math.max(0, g.boss.hp / g.boss.maxHp) * 100}%`;
    [...this.el.pips.children].forEach((pip, i) => {
      pip.className = i < w.index - (w.active ? 1 : 0) ? 'done' : w.active && i === w.index - 1 ? 'now' : '';
    });
    this.el.prompt.classList.toggle('hidden', !(g.state === 'playing' && g.nearVendor() && g.input.device !== 'touch'));
    this.text(this.el.promptKey, g.input.device === 'pad' ? 'X' : 'E');
    const mouse = g.input.device === 'mouse';
    const unlocked = mouse && !g.input.locked && !g.input.fallback;
    this.el.hint.classList.toggle('hidden', !(g.state === 'playing' && (unlocked || (mouse && g.input.fallback && g.time % 20 < 6))));
    this.text(this.el.hint, unlocked ? 'Klik op het beeld om de muis vast te zetten' : 'Vrij-kijkmodus: beweeg de muis of gebruik de pijltjestoetsen');
    this.el.crosshair.classList.toggle('melee', !g.weapons.isRanged());
    if (this.bannerTimer && this.game.time > this.bannerTimer) {
      this.el.banner.classList.remove('show');
      this.bannerTimer = 0;
    }
    for (const [id, slot] of this.slots) {
      const owned = g.weapons.owned.has(id);
      const level = g.weapons.level(id);
      slot.root.classList.toggle('locked', !owned);
      slot.root.classList.toggle('active', id === g.weapons.current);
      this.text(slot.level, owned ? (level >= MAX_LEVEL ? 'MAX' : `LVL ${level}`) : '🔒');
      slot.xp.style.width = `${owned ? g.weapons.progress(id) * 100 : 0}%`;
      const cool = id === 'disco' || id === 'spiders' ? g.weapons.gadgets.cooldown[id] / g.weapons.gadgets.maxCooldown(id) : 0;
      slot.cool.style.height = `${cool * 100}%`;
    }
    this.drawRadar();
  }

  private drawRadar(): void {
    const g = this.game;
    const ctx = this.radar;
    const size = 150;
    const half = size / 2;
    const scale = half / 50;
    ctx.clearRect(0, 0, size, size);
    ctx.save();
    ctx.beginPath();
    ctx.arc(half, half, half - 3, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(20,12,45,0.72)';
    ctx.fill();
    ctx.strokeStyle = '#57e8ff';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.clip();
    ctx.translate(half, half);
    ctx.rotate(g.player.camYaw);
    const dot = (p: THREE.Vector3, color: string, r: number) => {
      let dx = -(p.x - g.player.pos.x) * scale;
      let dy = -(p.z - g.player.pos.z) * scale;
      const d = Math.hypot(dx, dy);
      if (d > half - 9) {
        dx *= (half - 9) / d;
        dy *= (half - 9) / d;
      }
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(dx, dy, r, 0, Math.PI * 2);
      ctx.fill();
    };
    dot(VENDOR_POS, '#ffcb45', 5);
    for (const e of g.enemies) dot(e.pos, e.kind === 'boss' ? '#ff2d9a' : '#ff5a5a', e.kind === 'boss' ? 7 : 3.5);
    ctx.restore();
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.moveTo(half, half - 7);
    ctx.lineTo(half + 5, half + 5);
    ctx.lineTo(half - 5, half + 5);
    ctx.fill();
  }
}
