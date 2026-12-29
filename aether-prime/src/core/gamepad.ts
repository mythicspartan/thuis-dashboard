// Controller (standaard-indeling: Xbox, PlayStation, Switch Pro).
import type { Game } from '../game';

const DEAD = 0.18;
const stick = (x: number, y: number): [number, number] => {
  const len = Math.hypot(x, y);
  if (len < DEAD) return [0, 0];
  const k = Math.min(1, (len - DEAD) / (1 - DEAD)) / len;
  return [x * k, y * k];
};

/** Knopnummer → spelactie. */
const HOLD: [number, string][] = [
  [0, 'Space'], // A / kruis
  [1, 'ShiftLeft'], // B / rondje
  [2, 'KeyE'], // X / vierkant
  [4, 'KeyQ'], // LB
  [5, 'KeyF'], // RB
  [6, 'Mouse2'], // LT
  [7, 'Mouse0'], // RT
  [12, 'KeyG'], // D-pad omhoog
];

export class GamepadControls {
  private prev: boolean[] = [];
  private navHeld = false;

  constructor(private game: Game) {}

  private read(): Gamepad | null {
    try {
      return Array.from(navigator.getGamepads?.() ?? []).find((p) => p?.connected) ?? null;
    } catch {
      return null; // geblokkeerd in sommige ingesloten frames
    }
  }

  update(dt: number): void {
    const pad = this.read();
    const { input } = this.game;
    if (!pad) {
      if (this.prev.length) {
        input.releaseSource('pad');
        this.prev = [];
      }
      return;
    }
    const down = pad.buttons.map((b) => b.pressed || b.value > 0.4);
    const edge = (i: number) => down[i] && !this.prev[i];
    const [lx, ly] = stick(pad.axes[0] ?? 0, pad.axes[1] ?? 0);
    const [rx, ry] = stick(pad.axes[2] ?? 0, pad.axes[3] ?? 0);
    if (down.some(Boolean) || lx || ly || rx || ry) input.setDevice('pad');

    if (this.game.state === 'playing') {
      input.setMove('pad', lx, ly);
      // Kwadratische respons: fijn richten rond het midden, snel draaien aan de rand.
      input.dx += rx * Math.abs(rx) * 1250 * dt;
      input.dy += ry * Math.abs(ry) * 850 * dt;
      for (const [button, code] of HOLD) {
        if (down[button] !== !!this.prev[button]) input.set('pad', code, down[button]);
      }
      if (edge(3) || edge(15)) input.wheel += 1; // Y of D-pad rechts
      if (edge(14)) input.wheel -= 1;
      if (edge(9)) this.game.pause();
    } else {
      input.releaseSource('pad');
      const step = down[13] || down[15] || ly > 0.6 || lx > 0.6 ? 1 : down[12] || down[14] || ly < -0.6 || lx < -0.6 ? -1 : 0;
      if (step && !this.navHeld) this.game.ui.moveFocus(step);
      this.navHeld = step !== 0;
      if (edge(0)) this.game.ui.activateFocus();
      else if ((edge(1) || edge(9)) && (this.game.state === 'shop' || this.game.state === 'paused')) this.game.resume();
    }
    this.prev = down;
  }
}
