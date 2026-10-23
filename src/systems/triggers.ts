// 条件型功法：判定触发器是否生效（纯函数）

import type { DamageTag } from '../data/types';
import type { TechniqueDef, TriggerCondition, TriggerDef, TriggerEvent } from '../data/techniques/types';
import type { Loadout } from './loadout';
import type { Rng } from './rng';
import { hasStatus, type StatusState } from './status';

/** 战斗事件。Combat 会复用同一个对象，处理方不得在回调之外保存它 */
export interface CombatEvent {
  type: TriggerEvent;
  tags: readonly DamageTag[];
  crit: boolean;
  /** 目标在本次伤害之前的状态 */
  targetStatus: Readonly<StatusState>;
  /** 伤害来自触发效果本身 */
  fromTrigger: boolean;
  /** 目标位置 */
  x: number;
  y: number;
}

/** 当前配装中生效的一个触发器 */
export interface ActiveTrigger {
  /** 冷却记录的键：功法 id + 序号 */
  key: string;
  technique: TechniqueDef;
  level: number;
  def: TriggerDef;
}

/** 列出配装中所有功法的触发器 */
export function activeTriggers(loadout: Loadout, techniques: Readonly<Record<string, TechniqueDef>>): ActiveTrigger[] {
  const result: ActiveTrigger[] = [];
  for (const item of loadout.techniques) {
    const technique = techniques[item.id];
    technique?.triggers?.forEach((def, i) => {
      result.push({ key: `${technique.id}#${i}`, technique, level: item.level, def });
    });
  }
  return result;
}

export function conditionMet(when: TriggerCondition | undefined, e: CombatEvent): boolean {
  if (!when) return true;
  if (when.sourceTag !== undefined && !e.tags.includes(when.sourceTag)) return false;
  if (when.targetStatus !== undefined && !hasStatus(e.targetStatus, when.targetStatus)) return false;
  if (when.crit !== undefined && when.crit !== e.crit) return false;
  return true;
}

/**
 * 判定一次事件是否触发。cooldownUntil 为该触发器下次可触发的时间。
 * 触发效果自身造成的伤害不会再触发任何触发器。
 */
export function shouldFire(t: ActiveTrigger, e: CombatEvent, nowMs: number, cooldownUntil: number, rng: Rng): boolean {
  if (e.fromTrigger || t.def.on !== e.type || nowMs < cooldownUntil) return false;
  if (!conditionMet(t.def.when, e)) return false;
  // 概率放在最后判定，避免条件不满足时也消耗随机数
  return rng() < (t.def.chance ?? 1);
}

/** 按层数缩放的数值 */
export function perLevel(value: number, level: number): number {
  return value * level;
}
