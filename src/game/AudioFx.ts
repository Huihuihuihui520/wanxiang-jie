// 仙侠飘逸五声音阶程序化音效：宫商角徵羽古筝泛音、滤风剑鸣、玉磬与法鼓（零刺耳方波/锯齿波）

export type SoundCue = 'cast' | 'hit' | 'kill' | 'annihilate' | 'orb' | 'buy' | 'merge' | 'hurt' | 'waveClear';

/** D 大调五声音阶频率（D5, E5, F#5, A5, B5, D6, E6, F#6, A6） */
const PENTATONIC = [587.33, 659.25, 739.99, 880.0, 987.77, 1174.66, 1318.51, 1479.98, 1760.0] as const;
const COOLDOWN_MS = 48;

export class AudioFx {
  private ctx: AudioContext | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private readonly lastPlayed = new Map<SoundCue, number>();
  private orbStreak = 0;
  private lastOrbMs = 0;
  private muted = false;

  get isMuted(): boolean {
    return this.muted;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
  }

  play(cue: SoundCue): void {
    if (this.muted || !this.canPlay(cue)) return;
    if (cue === 'buy') {
      this.playPluck(PENTATONIC[5], 0.14, 0.055);
      this.playPluck(PENTATONIC[8], 0.18, 0.045, 0.04);
      return;
    }
    if (cue === 'merge' || cue === 'waveClear') {
      this.playPluck(PENTATONIC[0], 0.16, 0.055, 0);
      this.playPluck(PENTATONIC[2], 0.18, 0.055, 0.055);
      this.playPluck(PENTATONIC[3], 0.2, 0.06, 0.11);
      this.playPluck(PENTATONIC[5], 0.28, 0.065, 0.17);
      return;
    }
    if (cue === 'hurt') {
      this.playSineGlide(135, 62, 0.18, 0.085);
      return;
    }
    this.playCast(0);
  }

  /** 御剑破空风声 + 随灵压层数递进的清灵弦音 */
  playCast(pressure: number): void {
    if (this.muted || !this.canPlay('cast')) return;
    const idx = Math.min(PENTATONIC.length - 1, Math.max(0, pressure));
    this.playWindWhoosh(1400 + pressure * 200, 0.09, 0.036);
    this.playPluck(PENTATONIC[idx] * 0.5, 0.11, 0.04);
  }

  /** 温润玉石灵力轻撞声，避免杂音 */
  playHit(pressure: number): void {
    if (this.muted || !this.canPlay('hit')) return;
    const base = 220 + Math.min(5, pressure) * 28;
    this.playSineGlide(base, base * 0.55, 0.065, 0.04);
  }

  /** 击杀玉磬余韵；精英怪配低沉古钟声 */
  playKill(isElite: boolean): void {
    if (this.muted || !this.canPlay('kill')) return;
    if (isElite) {
      this.playBell(293.66, 0.36, 0.075);
      this.playBell(440, 0.32, 0.05, 0.04);
      return;
    }
    this.playBell(PENTATONIC[5], 0.15, 0.042);
  }

  /** 拾取灵珠：古筝五声音阶连弹上行（480ms 内连捡逐音爬升） */
  playOrb(): void {
    if (this.muted || !this.canPlay('orb')) return;
    const now = performance.now();
    this.orbStreak = now - this.lastOrbMs < 480 ? Math.min(PENTATONIC.length - 1, this.orbStreak + 1) : 0;
    this.lastOrbMs = now;
    this.playPluck(PENTATONIC[this.orbStreak], 0.16, 0.048);
  }

  /** 五行湮灭爆：法鼓重震 + 灵风横扫 + 三和弦剑鸣清响 */
  playAnnihilate(): void {
    if (this.muted || !this.canPlay('annihilate')) return;
    this.playSineGlide(118, 38, 0.32, 0.12);
    this.playWindWhoosh(950, 0.24, 0.065);
    this.playBell(PENTATONIC[0], 0.3, 0.06, 0.01);
    this.playBell(PENTATONIC[3], 0.32, 0.055, 0.03);
    this.playBell(PENTATONIC[5], 0.38, 0.05, 0.05);
  }

  destroy(): void {
    if (!this.ctx) return;
    try {
      void this.ctx.close();
    } catch {
      // ignore
    }
    this.ctx = null;
    this.noiseBuf = null;
  }

  private canPlay(cue: SoundCue): boolean {
    const nowMs = performance.now();
    const prev = this.lastPlayed.get(cue) ?? 0;
    if (nowMs - prev < COOLDOWN_MS) return false;
    this.lastPlayed.set(cue, nowMs);
    return true;
  }

  private playPluck(freq: number, duration: number, gain: number, delaySec = 0): void {
    const ctx = this.readyContext();
    if (!ctx) return;
    try {
      const t = ctx.currentTime + delaySec;
      const fundamental = ctx.createOscillator();
      const harmonic = ctx.createOscillator();
      const amp = ctx.createGain();
      fundamental.type = 'triangle';
      harmonic.type = 'sine';
      fundamental.frequency.setValueAtTime(freq, t);
      harmonic.frequency.setValueAtTime(freq * 2, t);

      const harmGain = ctx.createGain();
      harmGain.gain.setValueAtTime(0.28, t);
      amp.gain.setValueAtTime(0.001, t);
      amp.gain.linearRampToValueAtTime(gain, t + 0.008);
      amp.gain.exponentialRampToValueAtTime(0.0008, t + duration);

      fundamental.connect(amp);
      harmonic.connect(harmGain);
      harmGain.connect(amp);
      amp.connect(ctx.destination);

      fundamental.start(t);
      harmonic.start(t);
      fundamental.stop(t + duration + 0.01);
      harmonic.stop(t + duration + 0.01);
    } catch {
      // ignore
    }
  }

  private playBell(freq: number, duration: number, gain: number, delaySec = 0): void {
    const ctx = this.readyContext();
    if (!ctx) return;
    try {
      const t = ctx.currentTime + delaySec;
      const body = ctx.createOscillator();
      const shimmer = ctx.createOscillator();
      const amp = ctx.createGain();
      const shimGain = ctx.createGain();

      body.type = 'sine';
      shimmer.type = 'sine';
      body.frequency.setValueAtTime(freq, t);
      shimmer.frequency.setValueAtTime(freq * 2.756, t);
      shimGain.gain.setValueAtTime(0.22, t);

      amp.gain.setValueAtTime(0.001, t);
      amp.gain.linearRampToValueAtTime(gain, t + 0.006);
      amp.gain.exponentialRampToValueAtTime(0.0008, t + duration);

      body.connect(amp);
      shimmer.connect(shimGain);
      shimGain.connect(amp);
      amp.connect(ctx.destination);

      body.start(t);
      shimmer.start(t);
      body.stop(t + duration + 0.01);
      shimmer.stop(t + duration + 0.01);
    } catch {
      // ignore
    }
  }

  private playSineGlide(startFreq: number, endFreq: number, duration: number, gain: number): void {
    const ctx = this.readyContext();
    if (!ctx) return;
    try {
      const t = ctx.currentTime;
      const osc = ctx.createOscillator();
      const amp = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(startFreq, t);
      osc.frequency.exponentialRampToValueAtTime(Math.max(28, endFreq), t + duration);
      amp.gain.setValueAtTime(gain, t);
      amp.gain.exponentialRampToValueAtTime(0.001, t + duration);
      osc.connect(amp);
      amp.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + duration + 0.01);
    } catch {
      // ignore
    }
  }

  private playWindWhoosh(centerFreq: number, duration: number, gain: number): void {
    const ctx = this.readyContext();
    if (!ctx) return;
    try {
      if (!this.noiseBuf) {
        const len = Math.floor(ctx.sampleRate * 0.3);
        const buf = ctx.createBuffer(1, len, ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
        this.noiseBuf = buf;
      }
      const t = ctx.currentTime;
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(centerFreq, t);
      filter.frequency.exponentialRampToValueAtTime(Math.max(300, centerFreq * 0.55), t + duration);
      filter.Q.setValueAtTime(2.6, t);

      const amp = ctx.createGain();
      amp.gain.setValueAtTime(0.001, t);
      amp.gain.linearRampToValueAtTime(gain, t + 0.015);
      amp.gain.exponentialRampToValueAtTime(0.001, t + duration);

      src.connect(filter);
      filter.connect(amp);
      amp.connect(ctx.destination);
      src.start(t);
      src.stop(t + duration + 0.01);
    } catch {
      // ignore
    }
  }

  private readyContext(): AudioContext | null {
    try {
      if (!this.ctx) {
        const win = window as unknown as {
          AudioContext?: typeof AudioContext;
          webkitAudioContext?: typeof AudioContext;
        };
        const Ctor = win.AudioContext ?? win.webkitAudioContext;
        if (!Ctor) return null;
        this.ctx = new Ctor();
      }
      if (this.ctx.state === 'closed') return null;
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    } catch {
      return null;
    }
  }
}
