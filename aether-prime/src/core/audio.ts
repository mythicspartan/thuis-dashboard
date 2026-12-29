// Alle geluiden worden procedureel opgebouwd met de Web Audio API.
type Wave = OscillatorType;

export class AudioSystem {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private noiseBuffer!: AudioBuffer;
  private hum: { osc: OscillatorNode; lfo: OscillatorNode; gain: GainNode } | null = null;
  private lastPlayed = new Map<string, number>();
  private musicTimer = 0;
  private discoTimer = 0;
  private beat = 0;
  muted = false;

  /** Moet vanuit een gebruikersactie (klik) worden aangeroepen. */
  start(): void {
    if (this.ctx) {
      void this.ctx.resume();
      return;
    }
    try {
      this.ctx = new AudioContext();
    } catch {
      return;
    }
    const comp = this.ctx.createDynamicsCompressor();
    comp.connect(this.ctx.destination);
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.5;
    this.master.connect(comp);
    // Korte galm, opgebouwd uit uitstervende ruis.
    const length = Math.floor(this.ctx.sampleRate * 1.6);
    const impulse = this.ctx.createBuffer(2, length, this.ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = impulse.getChannelData(ch);
      for (let i = 0; i < length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / length) ** 3;
    }
    const reverb = this.ctx.createConvolver();
    reverb.buffer = impulse;
    const wet = this.ctx.createGain();
    wet.gain.value = 0.18;
    this.master.connect(reverb).connect(wet).connect(comp);
    this.noiseBuffer = this.ctx.createBuffer(1, this.ctx.sampleRate, this.ctx.sampleRate);
    const data = this.noiseBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }

  toggleMute(): void {
    this.muted = !this.muted;
    if (this.ctx) this.master.gain.value = this.muted ? 0 : 0.5;
  }

  private tone(freq: number, dur: number, type: Wave, vol: number, endFreq?: number, delay = 0): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (endFreq) osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t + dur);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(vol, t + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain).connect(this.master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  private noise(dur: number, vol: number, filter: BiquadFilterType, freq: number, endFreq?: number, delay = 0): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + delay;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const f = this.ctx.createBiquadFilter();
    f.type = filter;
    f.frequency.setValueAtTime(freq, t);
    if (endFreq) f.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t + dur);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(gain).connect(this.master);
    src.start(t, Math.random() * 0.4);
    src.stop(t + dur + 0.02);
  }

  private throttled(key: string, gap: number): boolean {
    const now = performance.now();
    if (now - (this.lastPlayed.get(key) ?? 0) < gap) return true;
    this.lastPlayed.set(key, now);
    return false;
  }

  footstep(): void {
    this.noise(0.07, 0.13, 'lowpass', 500 + Math.random() * 300);
  }
  jump(): void {
    this.tone(220, 0.16, 'square', 0.07, 440);
  }
  land(power: number): void {
    const v = Math.min(1, power);
    this.noise(0.14, 0.12 + v * 0.3, 'lowpass', 500, 90);
    this.tone(95, 0.12, 'sine', 0.1 + v * 0.3, 40);
  }
  stoneHit(): void {
    if (this.throttled('stone', 70)) return;
    this.noise(0.12, 0.4, 'bandpass', 900, 300);
    this.tone(180, 0.09, 'triangle', 0.16, 90);
  }
  crumble(): void {
    this.noise(1.2, 0.7, 'lowpass', 900, 60);
    this.tone(60, 0.9, 'sine', 0.45, 24);
    for (let i = 0; i < 7; i++) this.noise(0.09, 0.3, 'bandpass', 500 + Math.random() * 900, undefined, 0.12 + i * 0.11 * Math.random() + i * 0.04);
  }
  woodBreak(): void {
    if (this.throttled('wood', 60)) return;
    for (let i = 0; i < 4; i++) this.noise(0.06, 0.35, 'bandpass', 1400 - i * 200, 600, i * 0.03);
    this.tone(260, 0.12, 'square', 0.08, 110);
  }
  /** Treffer op een vijand, verschillend per soort pantser. */
  impact(kind: string, heavy: boolean): void {
    if (this.throttled('impact', 55)) return;
    const base = { shield: 130, drone: 640, boss: 85, berserker: 250 }[kind] ?? 200;
    this.tone(base, heavy ? 0.22 : 0.1, kind === 'drone' ? 'triangle' : 'square', heavy ? 0.2 : 0.11, base * 0.45);
    this.noise(heavy ? 0.16 : 0.07, heavy ? 0.45 : 0.25, 'lowpass', kind === 'drone' ? 4200 : 1800, 200);
    if (kind === 'shield' || kind === 'boss') this.tone(base * 7.3, 0.16, 'triangle', 0.05, base * 6);
  }
  enemyDown(kind: string): void {
    if (kind === 'drone') {
      this.tone(900, 0.5, 'sawtooth', 0.09, 60);
    } else if (kind === 'shield') {
      this.tone(330, 0.6, 'square', 0.12, 45);
      this.tone(760, 0.4, 'triangle', 0.08, 200, 0.08);
    } else {
      this.tone(520, 0.3, 'sawtooth', 0.1, 70);
    }
  }
  portal(): void {
    if (this.throttled('portal', 160)) return;
    this.tone(140, 0.7, 'sine', 0.14, 720);
    this.noise(0.6, 0.1, 'bandpass', 600, 3200);
  }
  switchWeapon(): void {
    this.noise(0.05, 0.25, 'highpass', 2200);
    this.tone(660, 0.07, 'square', 0.06, 990, 0.04);
  }
  jetpack(): void {
    this.noise(0.45, 0.35, 'bandpass', 500, 2400);
    this.tone(90, 0.4, 'sawtooth', 0.12, 260);
  }
  jumppad(): void {
    this.tone(180, 0.45, 'triangle', 0.25, 1100);
    this.noise(0.3, 0.2, 'highpass', 900, 3000);
  }
  dodge(): void {
    this.noise(0.22, 0.2, 'bandpass', 1400, 300);
  }
  swing(step = 0): void {
    this.noise(0.18, 0.28, 'bandpass', 500 + step * 200, 2200);
  }
  hit(): void {
    if (this.throttled('hit', 45)) return;
    this.noise(0.09, 0.3, 'lowpass', 1600, 200);
    this.tone(150, 0.1, 'square', 0.1, 60);
  }
  clank(): void {
    if (this.throttled('clank', 90)) return;
    this.tone(1250, 0.18, 'square', 0.06, 900);
    this.tone(1870, 0.14, 'triangle', 0.08);
  }
  axeThrow(): void {
    this.swing(1);
    if (!this.ctx || this.hum) return;
    const osc = this.ctx.createOscillator();
    const lfo = this.ctx.createOscillator();
    const lfoGain = this.ctx.createGain();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.value = 140;
    lfo.frequency.value = 14;
    lfoGain.gain.value = 50;
    gain.gain.value = 0.06;
    lfo.connect(lfoGain).connect(osc.frequency);
    osc.connect(gain).connect(this.master);
    osc.start();
    lfo.start();
    this.hum = { osc, lfo, gain };
  }
  axeHumStop(): void {
    if (!this.hum || !this.ctx) return;
    const { osc, lfo, gain } = this.hum;
    const t = this.ctx.currentTime;
    gain.gain.setTargetAtTime(0.0001, t, 0.04);
    osc.stop(t + 0.25);
    lfo.stop(t + 0.25);
    this.hum = null;
  }
  axeCatch(): void {
    this.tone(520, 0.14, 'triangle', 0.2, 260);
    this.noise(0.1, 0.25, 'highpass', 2500);
  }
  fireball(): void {
    this.noise(0.25, 0.22, 'lowpass', 1800, 250);
    this.tone(320, 0.2, 'sawtooth', 0.08, 90);
  }
  rocket(): void {
    this.noise(0.4, 0.22, 'bandpass', 900, 300);
  }
  supernova(): void {
    this.tone(60, 1.3, 'sine', 0.4, 420);
    this.tone(880, 1.1, 'sawtooth', 0.04, 55);
  }
  shotgun(): void {
    this.noise(0.28, 0.6, 'lowpass', 3200, 150);
    this.tone(110, 0.22, 'square', 0.18, 40);
  }
  slam(): void {
    this.noise(0.45, 0.6, 'lowpass', 700, 60);
    this.tone(90, 0.4, 'sine', 0.5, 30);
  }
  explosion(big = false): void {
    if (this.throttled('boom', 60)) return;
    this.noise(big ? 1.1 : 0.55, big ? 0.7 : 0.45, 'lowpass', 1400, 60);
    this.tone(big ? 70 : 110, big ? 0.9 : 0.4, 'sine', 0.4, 28);
  }
  zap(): void {
    if (this.throttled('zap', 80)) return;
    this.noise(0.14, 0.3, 'highpass', 3000, 1200);
    this.tone(1400, 0.12, 'sawtooth', 0.08, 120);
  }
  laser(): void {
    if (this.throttled('laser', 70)) return;
    this.tone(900, 0.14, 'sawtooth', 0.07, 200);
  }
  coin(): void {
    if (this.throttled('coin', 40)) return;
    const f = 1500 + Math.random() * 500;
    this.tone(f, 0.08, 'triangle', 0.14);
    this.tone(f * 1.5, 0.12, 'triangle', 0.1, undefined, 0.04);
  }
  heal(): void {
    this.tone(520, 0.3, 'sine', 0.18, 1040);
  }
  hurt(): void {
    if (this.throttled('hurt', 200)) return;
    this.tone(200, 0.25, 'sawtooth', 0.18, 70);
  }
  levelUp(): void {
    [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.22, 'square', 0.1, undefined, i * 0.1));
    [1047, 1319, 1568].forEach((f) => this.tone(f, 0.7, 'triangle', 0.1, undefined, 0.42));
  }
  buy(): void {
    [880, 1175, 1760].forEach((f, i) => this.tone(f, 0.15, 'triangle', 0.16, undefined, i * 0.07));
  }
  deny(): void {
    this.tone(140, 0.2, 'square', 0.12, 110);
  }
  waveStart(): void {
    [196, 247, 392].forEach((f, i) => this.tone(f, 0.5, 'sawtooth', 0.1, undefined, i * 0.18));
  }
  roar(): void {
    this.tone(90, 1.4, 'sawtooth', 0.35, 38);
    this.noise(1.3, 0.35, 'bandpass', 420, 120);
  }
  victory(): void {
    [392, 523, 659, 784, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.35, 'square', 0.1, undefined, i * 0.16));
  }

  /** Zachte achtergrondbas, plus discobeat zolang de Disco-Drone actief is. */
  update(dt: number, combat: boolean, disco: boolean): void {
    if (!this.ctx) return;
    if (disco) {
      this.discoTimer -= dt;
      if (this.discoTimer <= 0) {
        this.discoTimer = 0.25;
        const notes = [262, 330, 392, 523, 440, 392, 330, 294];
        this.tone(notes[this.beat % 8] * 2, 0.16, 'square', 0.05);
        this.tone(this.beat % 2 ? 98 : 65, 0.18, 'triangle', 0.22);
        if (this.beat % 2) this.noise(0.05, 0.14, 'highpass', 6000);
        this.beat++;
      }
      return;
    }
    this.musicTimer -= dt;
    if (this.musicTimer <= 0) {
      this.musicTimer = combat ? 0.4 : 1.6;
      const bass = [55, 55, 65.4, 49, 55, 55, 73.4, 65.4];
      this.tone(bass[this.beat % 8], combat ? 0.3 : 1.4, 'triangle', combat ? 0.14 : 0.08);
      if (combat && this.beat % 2) this.noise(0.04, 0.07, 'highpass', 5000);
      if (this.beat % (combat ? 8 : 4) === 0) {
        const chords = [[220, 261.6, 329.6], [174.6, 220, 261.6], [196, 246.9, 293.7], [164.8, 207.7, 246.9]];
        const chord = chords[Math.floor(this.beat / (combat ? 8 : 4)) % 4];
        for (const f of chord) this.tone(f, combat ? 3 : 6, 'sine', 0.035);
      }
      this.beat++;
    }
  }
}
