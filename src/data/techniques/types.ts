import type { School } from '../types';

/**
 * 功法可提供的属性（每层的加成量，按层数线性叠加）：
 * damagePct 伤害提高比例；moveSpeedPct 移速提高比例；pickupPct 拾取范围提高比例；
 * cooldownPct 法宝冷却缩短比例；areaPct 法宝范围（半径）提高比例；extraProjectiles 投射物/环绕物数量；
 * maxHp 气血上限；critChance 暴击率；critDamagePct 暴击伤害提高比例；
 * damageReductionPct 受到伤害降低比例；regenPerSec 每秒回复气血；
 * contactDps 身体接触敌人时每秒造成的伤害（体修）；xpGainPct 灵气获取提高比例
 */
export type StatKey =
  | 'damagePct'
  | 'moveSpeedPct'
  | 'pickupPct'
  | 'cooldownPct'
  | 'areaPct'
  | 'extraProjectiles'
  | 'maxHp'
  | 'critChance'
  | 'critDamagePct'
  | 'damageReductionPct'
  | 'regenPerSec'
  | 'contactDps'
  | 'xpGainPct';

export interface TechniqueDef {
  id: string;
  name: string;
  school: School;
  desc: string;
  /** 每层提供的属性 */
  perLevel: Readonly<Partial<Record<StatKey, number>>>;
}

/** 功法满层 */
export const TECHNIQUE_MAX_LEVEL = 5;
