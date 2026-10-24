import type { BehaviorParams } from '../../data/artifacts/types';
import type { CombatContext } from '../CombatContext';

/**
 * 法宝行为接口。每件已装备的法宝对应一个行为实例。
 * 规则：
 * - 伤害一律通过 ctx.hitEnemy 结算
 * - 冷却乘以 ctx.stats.cooldownMul，范围乘以 ctx.stats.areaMul，数量加上 ctx.stats.extraProjectiles（如适用）
 * - 创建的显示对象在 destroy 中销毁；持续性对象必须有上限（src/config/limits.ts）
 */
export interface ArtifactBehavior {
  /** 等级变化时调用，传入新等级的参数 */
  configure(params: BehaviorParams): void;
  update(dtMs: number, ctx: CombatContext): void;
  /** 减少剩余主冷却，Infinity 表示立即就绪。 */
  advance?(ms: number): void;
  destroy(): void;
}
