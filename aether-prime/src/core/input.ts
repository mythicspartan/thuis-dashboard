// Toetsenbord, muis en virtuele invoer van controller en aanraakscherm.
// Muis: Gebruikt Pointer Lock; valt terug op "vrij kijken" als dat geblokkeerd is.
export type Device = 'mouse' | 'pad' | 'touch';
type Source = 'pad' | 'touch';

export class Input {
  private down = new Set<string>();
  private pressed = new Set<string>();
  private mouse = [false, false, false];
  private held: Record<Source, Set<string>> = { pad: new Set(), touch: new Set() };
  private sticks: Record<Source, [number, number]> = { pad: [0, 0], touch: [0, 0] };
  /** Laatst gebruikte invoermiddel; bepaalt uitleg, hulpknoppen en richthulp. */
  device: Device = window.matchMedia?.('(pointer: coarse)').matches ? 'touch' : 'mouse';
  onDeviceChange: () => void = () => {};
  private clicked = [false, false, false];
  dx = 0;
  dy = 0;
  wheel = 0;
  /** true als de browser geen pointer lock toestaat (bijv. in een ingesloten frame). */
  fallback = false;
  /** Alleen dan tellen muisklikken en -bewegingen als spelinvoer. */
  active = false;
  onLockLost: () => void = () => {};
  private wasLocked = false;

  constructor(private element: HTMLElement) {
    window.addEventListener('keydown', (e) => {
      if (['Space', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Tab'].includes(e.code)) e.preventDefault();
      if (!e.repeat) this.pressed.add(e.code);
      this.down.add(e.code);
    });
    window.addEventListener('keyup', (e) => this.down.delete(e.code));
    window.addEventListener('blur', () => this.reset());
    element.addEventListener('mousedown', (e) => {
      if (!this.active) return;
      e.preventDefault();
      if (!this.locked && !this.fallback) {
        this.lock();
        return;
      }
      this.mouse[e.button] = true;
      this.clicked[e.button] = true;
    });
    window.addEventListener('mouseup', (e) => (this.mouse[e.button] = false));
    window.addEventListener('pointerdown', (e) => this.setDevice(e.pointerType === 'touch' ? 'touch' : 'mouse'), true);
    window.addEventListener('keydown', () => this.setDevice('mouse'));
    window.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('mousemove', (e) => {
      if (!this.active || (!this.locked && !this.fallback)) return;
      // Chrome levert soms enorme sprongen bij pointer lock; die negeren we.
      if (Math.abs(e.movementX) > 300 || Math.abs(e.movementY) > 300) return;
      this.dx += e.movementX;
      this.dy += e.movementY;
    });
    window.addEventListener('wheel', (e) => (this.wheel += Math.sign(e.deltaY)), { passive: true });
    document.addEventListener('pointerlockchange', () => {
      if (this.locked) this.wasLocked = true;
      else if (this.wasLocked) {
        this.wasLocked = false;
        this.reset();
        this.onLockLost();
      }
    });
    document.addEventListener('pointerlockerror', () => {
      // Alleen een mislukking ná een echte gebruikersactie zegt iets over de browser.
      // Direct na ESC weigert Chrome even; pas na herhaald falen schakelen we om.
      if (this.userAsked && ++this.failures >= 2) this.fallback = true;
    });
  }

  setDevice(device: Device): void {
    if (device === this.device) return;
    this.device = device;
    this.onDeviceChange();
  }

  /** Virtuele knop: een toetscode of 'Mouse0' / 'Mouse2'. */
  set(source: Source, code: string, on: boolean): void {
    const held = this.held[source];
    if (on && !held.has(code)) {
      if (code.startsWith('Mouse')) this.clicked[Number(code[5])] = true;
      else this.pressed.add(code);
    }
    if (on) held.add(code);
    else held.delete(code);
  }

  setMove(source: Source, x: number, y: number): void {
    this.sticks[source] = [x, y];
  }

  releaseSource(source: Source): void {
    this.held[source].clear();
    this.sticks[source] = [0, 0];
  }

  /** Analoge loopinvoer: x = rechts, y = achteruit. */
  get stick(): [number, number] {
    const { pad, touch } = this.sticks;
    return [pad[0] + touch[0], pad[1] + touch[1]];
  }

  get mouseDown(): boolean[] {
    return this.mouse.map((down, i) => down || this.held.pad.has(`Mouse${i}`) || this.held.touch.has(`Mouse${i}`));
  }

  get locked(): boolean {
    return document.pointerLockElement === this.element;
  }

  private failures = 0;
  private userAsked = false;

  lock(): void {
    if (this.fallback || this.locked || this.device !== 'mouse') return;
    this.userAsked = navigator.userActivation?.isActive ?? true;
    try {
      const result = this.element.requestPointerLock() as unknown as Promise<void> | undefined;
      // Fouten komen ook binnen als 'pointerlockerror'-event; daar tellen we ze.
      result?.then(
        () => (this.failures = 0),
        () => {},
      );
    } catch {
      this.fallback = true;
    }
  }

  unlock(): void {
    this.wasLocked = false;
    if (this.locked) document.exitPointerLock();
    this.reset();
  }

  isDown(code: string): boolean {
    return this.down.has(code) || this.held.pad.has(code) || this.held.touch.has(code);
  }
  wasPressed(code: string): boolean {
    return this.pressed.has(code);
  }
  wasClicked(button: number): boolean {
    return this.clicked[button];
  }

  endFrame(): void {
    this.pressed.clear();
    this.clicked = [false, false, false];
    this.dx = this.dy = this.wheel = 0;
  }

  reset(): void {
    this.down.clear();
    this.mouse = [false, false, false];
    this.releaseSource('pad');
    this.releaseSource('touch');
    this.endFrame();
  }
}
