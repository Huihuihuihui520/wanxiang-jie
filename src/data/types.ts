// 通用类型：流派、伤害标签、状态

/** 流派。general 为通用，不属于任何流派 */
export type School = 'sword' | 'body' | 'poison' | 'array' | 'general';

/**
 * 伤害标签，决定状态联动：
 * sword（剑气）对麻痹目标增伤；thunder（雷）命中中毒目标引爆毒层
 */
export type DamageTag = 'sword' | 'blunt' | 'thunder' | 'poison' | 'fire';

/** 四种状态，见 docs/design.md 6.2 节 */
export type StatusKind = 'burn' | 'poison' | 'paralyze' | 'armorBreak' | 'swordMark';

/**
 * 命中时施加状态。value 的含义随状态不同：
 * burn：每秒伤害；poison：叠加层数；paralyze：持续毫秒；armorBreak：持续毫秒
 */
export interface StatusApply {
  status: StatusKind;
  /** 触发概率 0~1 */
  chance: number;
  value: number;
}
