import type { EnemyDef } from '../data/enemies';
import type { AttackSource } from './CombatContext';
import type { Enemy } from './EnemyManager';

// 局内事件总线：金丹分支、本命神通、器灵等“在某件事发生时生效”的效果都通过它挂接，
// 不在 GameScene 里逐个接线（见 docs/architecture.md“效果系统”）

export interface RunEventMap {
  /** 一次命中结算完成（Combat.hitEnemy）；damage 为实际扣除的气血 */
  hit: { enemy: Enemy; source: AttackSource; damage: number; crit: boolean; killed: boolean };
  /** 敌人死亡（任何来源，每只只发一次）；enemy 是刚回收的对象，只能在回调里同步读取 */
  kill: { enemy: Enemy | null; def: EnemyDef; x: number; y: number };
  /** 主角受到伤害（damagePlayer，含护盾承伤）；hpLost 为穿透到气血的部分 */
  hurt: { amount: number; hpLost: number; contact: boolean };
  /** 攻击功法出手一次（投射物发射、挥击、脉冲、区域生成） */
  cast: { source: AttackSource; x: number; y: number; angle: number };
  /** 功法把敌人推开（combat.knockback）；distance 为实际推开的距离，首领不推时不派发 */
  knockback: { enemy: Enemy; source: AttackSource; distance: number };
}

export type RunEventName = keyof RunEventMap;
type Listener<K extends RunEventName> = (event: RunEventMap[K]) => void;

export class RunEvents {
  private readonly listeners: { [K in RunEventName]: Listener<K>[] } = { hit: [], kill: [], hurt: [], cast: [], knockback: [] };
  /** 正在派发的事件层数：效果在回调里再造成伤害时，事件仍会派发，但层数用于防止无限递归 */
  private depth = 0;

  on<K extends RunEventName>(name: K, listener: Listener<K>): () => void {
    const list = this.listeners[name] as Listener<K>[];
    list.push(listener);
    return () => {
      const i = list.indexOf(listener);
      if (i >= 0) list.splice(i, 1);
    };
  }

  emit<K extends RunEventName>(name: K, event: RunEventMap[K]): void {
    // 触发伤害本身不再引发触发（design.md 7.2 节）；这里另设硬上限，防止效果之间互相回调
    if (this.depth >= MAX_EVENT_DEPTH) return;
    this.depth += 1;
    try {
      for (const listener of [...(this.listeners[name] as Listener<K>[])]) listener(event);
    } finally {
      this.depth -= 1;
    }
  }

  clear(): void {
    for (const key of Object.keys(this.listeners) as RunEventName[]) this.listeners[key].length = 0;
  }
}

/** 事件嵌套派发的最大层数 */
export const MAX_EVENT_DEPTH = 4;
