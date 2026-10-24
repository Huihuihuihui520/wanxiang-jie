import type { DamageTag, School, StatusKind } from '../types';

/**
 * 功法可提供的属性（每层的加成量，按层数线性叠加）：
 * damagePct 伤害提高比例；moveSpeedPct 移速提高比例；pickupPct 拾取范围提高比例；
 * cooldownPct 法宝冷却缩短比例；areaPct 法宝范围（半径）提高比例；extraProjectiles 投射物/环绕物数量；
 * maxHp 气血上限；critChance 暴击率；critDamagePct 暴击伤害提高比例；
 * damageReductionPct 受到伤害降低比例；regenPerSec 每秒回复气血；
 * contactDps 身体接触敌人时每秒造成的伤害（体修）；xpGainPct 灵气获取提高比例；
 * hpToDamagePct 每 100 点气血上限提高的伤害比例（体修“气血转攻击”）
 */
export type StatKey =
  | 'damagePct'
  | 'moveSpeedPct'
  | 'pickupPct'
  | 'cooldownPct'
  | 'areaPct'
  | 'extraPierce'
  | 'bossDamagePct'
  | 'extraProjectiles'
  | 'maxHp'
  | 'critChance'
  | 'critDamagePct'
  | 'damageReductionPct'
  | 'regenPerSec'
  | 'contactDps'
  | 'xpGainPct'
  | 'hpToDamagePct'
  | 'movingCooldownPct'
  | 'splitDamagePct';

export interface TechniqueDef {
  id: string;
  name: string;
  school: School;
  desc: string;
  /** 每层提供的属性（纯触发型功法可为空对象） */
  perLevel: Readonly<Partial<Record<StatKey, number>>>;
  /** 条件触发效果（见 docs/architecture.md“条件型功法”） */
  triggers?: readonly TriggerDef[];
}

/** 触发事件：hit 命中（目标未死）、kill 击杀 */
export type TriggerEvent = 'hit' | 'kill' | 'hurt';

/** 触发条件，所有列出的条件都满足才触发；不写表示不限 */
export interface TriggerCondition {
  /** 伤害来源带有该标签 */
  sourceTag?: DamageTag;
  /** 目标在本次伤害之前处于该状态 */
  targetStatus?: StatusKind;
  /** 本次命中为暴击 */
  crit?: boolean;
}

/**
 * 触发效果。名称带 PerLevel 的数值乘以功法层数。
 * burst：从目标处向四周均匀发射 count 道投射物；
 * applyStatus：对目标施加状态（仅 hit 事件有效，value 含义同 StatusApply）；
 * shockwave：在目标处产生圆形冲击；
 * heal：回复主角气血。
 */
export type TriggerEffect =
  | { kind: 'swordMark'; radius: number; damageBase: number; damagePerLevel: number }
  | { kind: 'advanceCooldowns'; msPerLevel: number }
  | { kind: 'burst'; count: number; damagePerLevel: number; range: number; speed: number; tags: readonly DamageTag[]; color?: number }
  | { kind: 'applyStatus'; status: StatusKind; value: number }
  | { kind: 'shockwave'; radius: number; damagePerLevel: number; tags: readonly DamageTag[]; color?: number }
  | { kind: 'heal'; amountPerLevel: number };

export interface TriggerDef {
  on: TriggerEvent;
  when?: TriggerCondition;
  /** 触发概率 0~1，默认 1 */
  chance?: number;
  /** 内置冷却（毫秒），默认 0 */
  cooldownMs?: number;
  effect: TriggerEffect;
}

/** 功法满层 */
export const TECHNIQUE_MAX_LEVEL = 5;
