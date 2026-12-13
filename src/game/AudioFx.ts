// 轻量程序化 Web Audio 音效（零外部音频资产，带冷却节流与异常兜底）

export type SoundCue = 'cast' | 'hit' | 'annihilate' | 'orb' | 'buy' | 'merge' | 'hurt' | 'waveClear';

interface ToneSpec {
  readonly freq: number;
  readonly endFreq: number;
  readonly duration: number;
  readonly type: OscillatorType;
  readonly gain: number;
}

const CUE_SPECS: Record<SoundCue, ToneSpec> = {
  cast: { freq: 520, endFreq: 340, duration: 0.06, type: 'triangle', gain: 0.05 },
  hit: { freq: 210, endFreq: 120, duration: 0.05, type: 'square', gain: 0.04 },
  annihilate: { freq: 160, endFreq: 55, duration: 0.24, type: 'sawtooth', gain: 0.12 },
  orb: { freq: 760, endFreq: 1040, duration: 0.05, type: 'sine', gain: 0.04 },
  buy: { freq: 620, endFreq: 860, duration: 0.08, type: 'triangle', gain: 0.06 },
  merge: { freq: 540, endFreq: 1180, duration: 0.18, type: 'triangle', gain: 0.09 },
  hurt: { freq: 140, endFreq: 75, duration: 0.14, type: 'sawtooth', gain: 0.09 },
  waveClear: { freq: 440, endFreq: 880, duration: 0.26, type: 'sine', gain: 0.09 },
};

const COOLDOWN_MS = 55;

export class AudioFx {
  private ctx: AudioContext | null = null;
  private readonly lastPlayed = new Map<SoundCue, number>();

  play(cue: SoundCue): void {
    const nowMs = performance.now();
    const prev = this.lastPlayed.get(cue) ?? 0;
    if (nowMs - prev < COOLDOWN_MS) return;
    this.lastPlayed.set(cue, nowMs);

    try {
      const ctx = this.ensureContext();
      if (!ctx || ctx.state === 'closed') return;
      if (ctx.state === 'suspended') {
        void ctx.resume().catch(() => {});
      }
      const spec = CUE_SPECS[cue];
      const t = ctx.currentTime;
      const osc = ctx.createOscillator();
      const amp = ctx.createGain();
      osc.type = spec.type;
      osc.frequency.setValueAtTime(spec.freq, t);
      osc.frequency.exponentialRampToValueAtTime(Math.max(30, spec.endFreq), t + spec.duration);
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

  destroy(): void {
    if (!this.ctx) return;
    try {
      void this.ctx.close();
    } catch {
      // ignore
    }
    this.ctx = null;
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
