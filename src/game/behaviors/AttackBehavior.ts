import type { AttackParams } from '../../data/types';
import type { AttackExtras } from '../../systems/attackParams';
import type { CombatContext } from '../CombatContext';

/**
 * 攻击行为接口。每部攻击功法对应一个行为实例。
 * 规则：
 * - 伤害一律通过 ctx.hitEnemy 结算
 * - 创建的显示对象在 destroy 中销毁；持续性对象必须有上限（src/config/limits.ts）
 */
export interface AttackBehavior {
  /** 层数、分支或器灵变化时调用，传入新的攻击参数与运行时效果（攻击方式不变） */
  configure(params: AttackParams, extras: AttackExtras): void;
  update(dtMs: number, ctx: CombatContext): void;
  /** 减少剩余冷却，Infinity 表示立即就绪。 */
  advance?(ms: number): void;
  destroy(): void;
}
