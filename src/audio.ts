// WebAudio synth SFX — no audio files. Context is created lazily on the
// first user gesture (browser autoplay policy).

export class Sfx {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;

  /** Call from any user gesture so the context is allowed to start. */
  unlock(): void {
    if (!this.ctx) {
      const AC = window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.25;
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  private tone(freq: number, dur: number, type: OscillatorType = 'sine', vol = 0.5, slideTo?: number): void {
    if (!this.ctx || !this.master) return;
    const t0 = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo !== undefined) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  private noise(dur: number, vol = 0.4, cutoff = 1200): void {
    if (!this.ctx || !this.master) return;
    const t0 = this.ctx.currentTime;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = cutoff;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.master);
    src.start(t0);
  }

  /** Single orb pop. */
  pop(): void {
    this.tone(520, 0.09, 'square', 0.25, 180);
  }

  /** Chain of n orbs — pitch rises with the chain size. */
  chain(n: number): void {
    const size = Math.min(n, 12);
    const intensity = size / 12;
    this.noise(0.18 + intensity * 0.12, 0.3 + intensity * 0.22, 1800 + intensity * 1200);
    this.tone(300 + size * 45, 0.22, 'sawtooth', 0.18 + intensity * 0.2, 900 + size * 35);
  }

  /** Pot banked — cha-ching arpeggio. */
  bank(): void {
    this.tone(880, 0.1, 'sine', 0.4);
    window.setTimeout(() => this.tone(1174, 0.12, 'sine', 0.4), 70);
    window.setTimeout(() => this.tone(1568, 0.2, 'sine', 0.4), 140);
  }

  /** Pot busted — low thud. */
  bust(impact = 0): void {
    const intensity = Math.max(0, Math.min(1, impact));
    this.noise(0.4 + intensity * 0.15, 0.45 + intensity * 0.3, 500);
    this.tone(140 - intensity * 55, 0.4 + intensity * 0.12, 'sawtooth', 0.35 + intensity * 0.2, 40);
  }

  /** Golden orb hit. */
  golden(): void {
    this.tone(1318, 0.12, 'sine', 0.45);
    window.setTimeout(() => this.tone(1760, 0.18, 'sine', 0.45), 80);
  }

  /** Push-window tick; the final seconds are sharper and louder. */
  tick(critical = false): void {
    if (critical) {
      this.noise(0.06, 0.18, 1800);
      this.tone(1320, 0.08, 'square', 0.3, 650);
      return;
    }
    this.tone(980, 0.06, 'square', 0.2, 720);
  }

  win(): void {
    [523, 659, 784, 1046].forEach((f, i) =>
      window.setTimeout(() => this.tone(f, 0.18, 'sine', 0.4), i * 90));
  }

  lose(): void {
    [392, 330, 262].forEach((f, i) =>
      window.setTimeout(() => this.tone(f, 0.22, 'triangle', 0.35), i * 120));
  }
}
