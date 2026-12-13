// 程序化 Web Audio 音效：支持连拾灵珠音调爬升、灵压递进出招与双层湮灭爆

export type SoundCue = 'cast' | 'hit' | 'kill' | 'annihilate' | 'orb' | 'buy' | 'merge' | 'hurt' | 'waveClear';

interface ToneSpec {
  readonly freq: number;
  readonly endFreq: number;
  readonly duration: number;
  readonly type: OscillatorType;
  readonly gain: number;
}

const CUE_SPECS: Record<SoundCue, ToneSpec> = {
  cast: { freq: 440, endFreq: 280, duration: 0.06, type: 'triangle', gain: 0.048 },
  hit: { freq: 200, endFreq: 110, duration: 0.05, type: 'square', gain: 0.036 },
  kill: { freq: 310, endFreq: 150, duration: 0.09, type: 'triangle', gain: 0.055 },
  annihilate: { freq: 150, endFreq: 48, duration: 0.28, type: 'sawtooth', gain: 0.12 },
  orb: { freq: 680, endFreq: 940, duration: 0.055, type: 'sine', gain: 0.045 },
  buy: { freq: 620, endFreq: 860, duration: 0.08, type: 'triangle', gain: 0.06 },
  merge: { freq: 540, endFreq: 1220, duration: 0.19, type: 'triangle', gain: 0.09 },
  hurt: { freq: 140, endFreq: 70, duration: 0.16, type: 'sawtooth', gain: 0.095 },
  waveClear: { freq: 440, endFreq: 880, duration: 0.28, type: 'sine', gain: 0.09 },
};

const COOLDOWN_MS = 45;

export class AudioFx {
  private ctx: AudioContext | null = null;
  private readonly lastPlayed = new Map<SoundCue, number>();
  private orbStreak = 0;
  private lastOrbMs = 0;

  play(cue: SoundCue, pitchMul = 1): void {
    const nowMs = performance.now();
    const prev = this.lastPlayed.get(cue) ?? 0;
    if (nowMs - prev < COOLDOWN_MS) return;
    this.lastPlayed.set(cue, nowMs);
    this.emitTone(CUE_SPECS[cue], pitchMul);
  }

  /** 按当前灵压（0..5）递增出招音调 */
  playCast(pressure: number): void {
    this.play('cast', 1 + Math.min(5, pressure) * 0.075);
  }

  /** 按当前灵压微调命中打击音色 */
  playHit(pressure: number): void {
    this.play('hit', 1 + Math.min(5, pressure) * 0.05);
  }

  /** 击杀脆响，精英更厚重 */
  playKill(isElite: boolean): void {
    this.play('kill', isElite ? 0.72 : 1.05);
  }

  /** 连捡灵珠音调逐颗爬升（480ms 内连击最高 +10 阶） */
  playOrb(): void {
    const now = performance.now();
    this.orbStreak = now - this.lastOrbMs < 480 ? Math.min(10, this.orbStreak + 1) : 0;
    this.lastOrbMs = now;
    this.play('orb', Math.pow(1.058, this.orbStreak));
  }

  /** 双层相克湮灭爆：重低音冲击 + 高频清脆引爆 */
  playAnnihilate(): void {
    this.play('annihilate', 1);
    this.emitTone({ freq: 880, endFreq: 260, duration: 0.16, type: 'triangle', gain: 0.08 }, 1);
  }

  destroy(): void {
    if (!this.ctx) return;
    try {
      void this.ctx.close();
    } catch {
      // ignore
    }
    this.ctx = null;
  }

  private emitTone(spec: ToneSpec, pitchMul: number): void {
    try {
      const ctx = this.ensureContext();
      if (!ctx || ctx.state === 'closed') return;
      if (ctx.state === 'suspended') {
        void ctx.resume().catch(() => {});
      }
      const t = ctx.currentTime;
      const osc = ctx.createOscillator();
      const amp = ctx.createGain();
      osc.type = spec.type;
      osc.frequency.setValueAtTime(Math.max(30, spec.freq * pitchMul), t);
      osc.frequency.exponentialRampToValueAtTime(Math.max(30, spec.endFreq * pitchMul), t + spec.duration);
      amp.gain.setValueAtTime(spec.gain, t);
      amp.gain.exponentialRampToValueAtTime(0.001, t + spec.duration);
      osc.connect(amp);
      amp.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + spec.duration + 0.01);
    } catch {
      // 无头浏览器或受限环境静默降级
    }
  }

  private ensureContext(): AudioContext | null {
    if (this.ctx) return this.ctx;
    const win = window as unknown as {
      AudioContext?: typeof AudioContext;
      webkitAudioContext?: typeof AudioContext;
    };
    const Ctor = win.AudioContext ?? win.webkitAudioContext;
    if (!Ctor) return null;
    this.ctx = new Ctor();
    return this.ctx;
  }
}
