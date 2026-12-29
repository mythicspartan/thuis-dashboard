// Aanraakbediening: virtuele stick links, rondkijken rechts en actieknoppen.
import type { Game } from '../game';

const RANGE = 55;

const BUTTONS: [string, string, string][] = [
  ['Mouse0', 'attack', 'AANVAL'],
  ['Mouse2', 'alt', 'SPECIAAL'],
  ['Space', 'jump', 'SPRING'],
  ['ShiftLeft', 'dodge', 'DODGE'],
  ['KeyE', 'use', 'WINKEL'],
  ['KeyG', 'next', 'VOLGENDE GOLF'],
  ['pause', 'pause', 'II'],
];

export class TouchControls {
  private layer: HTMLElement;
  private base: HTMLElement;
  private knob: HTMLElement;
  private use: HTMLElement;
  private next: HTMLElement;
  private stickId: number | null = null;
  private lookId: number | null = null;
  private origin = { x: 0, y: 0 };
  private last = { x: 0, y: 0 };
  private visible = false;

  constructor(private game: Game, root: HTMLElement) {
    this.layer = document.createElement('div');
    this.layer.id = 'touch';
    this.layer.className = 'hidden';
    this.layer.innerHTML =
      '<div class="stick"><div></div></div>' +
      BUTTONS.map(([code, cls, label]) => `<button class="tbtn ${cls}" data-code="${code}">${label}</button>`).join('') +
      '<div class="rotate">↻ Draai je telefoon voor het beste beeld</div>';
    // Vóór het menu-scherm, zodat menu's eroverheen liggen.
    root.insertBefore(this.layer, root.querySelector('#screen'));
    this.base = this.layer.querySelector('.stick')!;
    this.knob = this.base.firstElementChild as HTMLElement;
    this.use = this.layer.querySelector('.use')!;
    this.next = this.layer.querySelector('.next')!;

    this.layer.querySelectorAll<HTMLElement>('.tbtn').forEach((button) => this.bindButton(button));
    this.layer.addEventListener('pointerdown', (e) => this.down(e));
    this.layer.addEventListener('pointermove', (e) => this.move(e));
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
      this.layer.addEventListener(type, (e) => this.up(e));
    }
  }

  private bindButton(button: HTMLElement): void {
    const code = button.dataset.code!;
    let id: number | null = null;
    button.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (code === 'pause') {
        this.game.pause();
        return;
      }
      id = e.pointerId;
      button.setPointerCapture(id);
      button.classList.add('on');
      this.last = { x: e.clientX, y: e.clientY };
      this.game.input.set('touch', code, true);
    });
    // Met de duim op de aanvalsknop kun je tegelijk richten.
    let prev: { x: number; y: number } | null = null;
    button.addEventListener('pointermove', (e) => {
      e.stopPropagation();
      if (e.pointerId !== id || code !== 'Mouse0') return;
      if (prev) this.look(e.clientX - prev.x, e.clientY - prev.y);
      prev = { x: e.clientX, y: e.clientY };
    });
    const release = (e: PointerEvent) => {
      e.stopPropagation();
      if (e.pointerId !== id) return;
      id = null;
      prev = null;
      button.classList.remove('on');
      this.game.input.set('touch', code, false);
    };
    button.addEventListener('pointerup', release);
    button.addEventListener('pointercancel', release);
    button.addEventListener('lostpointercapture', release);
  }

  private look(dx: number, dy: number): void {
    this.game.input.dx += dx * 2.4;
    this.game.input.dy += dy * 2;
  }

  private down(e: PointerEvent): void {
    e.preventDefault();
    this.layer.setPointerCapture(e.pointerId);
    if (e.clientX < window.innerWidth * 0.45 && this.stickId === null) {
      this.stickId = e.pointerId;
      this.origin = { x: e.clientX, y: e.clientY };
      this.base.style.left = `${e.clientX}px`;
      this.base.style.top = `${e.clientY}px`;
      this.base.classList.add('on');
    } else if (this.lookId === null) {
      this.lookId = e.pointerId;
      this.last = { x: e.clientX, y: e.clientY };
    }
  }

  private move(e: PointerEvent): void {
    if (e.pointerId === this.stickId) {
      let x = (e.clientX - this.origin.x) / RANGE;
      let y = (e.clientY - this.origin.y) / RANGE;
      const len = Math.hypot(x, y);
      if (len > 1) {
        x /= len;
        y /= len;
      }
      this.knob.style.translate = `${x * RANGE}px ${y * RANGE}px`;
      this.game.input.setMove('touch', len < 0.12 ? 0 : x, len < 0.12 ? 0 : y);
    } else if (e.pointerId === this.lookId) {
      this.look(e.clientX - this.last.x, e.clientY - this.last.y);
      this.last = { x: e.clientX, y: e.clientY };
    }
  }

  private up(e: PointerEvent): void {
    if (e.pointerId === this.stickId) this.releaseStick();
    if (e.pointerId === this.lookId) this.lookId = null;
  }

  private releaseStick(): void {
    this.stickId = null;
    this.base.classList.remove('on');
    this.base.style.left = this.base.style.top = '';
    this.knob.style.translate = '';
    this.game.input.setMove('touch', 0, 0);
  }

  update(): void {
    const g = this.game;
    document.body.classList.toggle('is-touch', g.input.device === 'touch');
    const show = g.input.device === 'touch' && g.state === 'playing';
    if (show !== this.visible) {
      this.visible = show;
      this.layer.classList.toggle('hidden', !show);
      if (!show) {
        this.releaseStick();
        this.lookId = null;
        this.layer.querySelectorAll('.on').forEach((b) => b.classList.remove('on'));
        g.input.releaseSource('touch');
      }
    }
    if (!show) return;
    this.use.classList.toggle('hidden', !g.nearVendor());
    this.next.classList.toggle('hidden', g.waves.active);
  }
}
