import type { EffectContext, EffectHost, RunEffect } from './RunEffect';
import { EFFECT_FACTORIES } from './index';

// 管理全部规则型效果：开局创建一次，构筑变化时 sync，每帧 update，场景关闭时 destroy
export class EffectSystem {
  private readonly effects: RunEffect[];

  constructor(host: EffectHost) {
    this.effects = EFFECT_FACTORIES.map((create) => create(host));
  }

  /** 当前本命神通效果 id（e2e 读取） */
  get ids(): string[] {
    return this.effects.filter((e) => e.id.startsWith('innate:')).map((e) => e.id);
  }

  /** 全部效果 id */
  get allIds(): string[] {
    return this.effects.map((e) => e.id);
  }

  get(id: string): RunEffect | undefined {
    return this.effects.find((e) => e.id === id);
  }

  sync(ctx: EffectContext): void {
    for (const effect of this.effects) effect.sync(ctx);
  }

  update(dtMs: number): void {
    for (const effect of this.effects) effect.update?.(dtMs);
  }

  destroy(): void {
    for (const effect of this.effects) effect.destroy();
    this.effects.length = 0;
  }
}
