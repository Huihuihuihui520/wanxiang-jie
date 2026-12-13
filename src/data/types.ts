// 核心类型定义（v5 阶段 1）

/** 五行属性 */
export type Element = 'metal' | 'water' | 'wood' | 'fire' | 'earth';

/** 相邻槽位关系：相生 / 相克 / 平放 */
export type ElementRelation = 'generate' | 'counter' | 'neutral';

/** 法宝基础攻击形态 */
export type ArtifactForm =
  | 'melee'
  | 'projectile'
  | 'pierce'
  | 'boomerang'
  | 'chain'
  | 'homing'
  | 'orbit'
  | 'zone'
  | 'area'
  | 'meteor'
  | 'wave';

/** 法宝品阶：1凡 2灵 3仙 4神 */
export type ArtifactTier = 1 | 2 | 3 | 4;

/** 伤害与事件来源标签（防双轴死循环） */
export type DamageOrigin = 'cycle' | 'domain';

/** 三种基础属性丹 */
export type PillKind = 'physique' | 'agility' | 'spirit';

/** 游戏运行阶段 */
export type GamePhase = 'combat' | 'shop' | 'victory' | 'defeat';

/** 敌人类型 */
export type EnemyKind = 'grunt' | 'rusher' | 'charger_elite' | 'shooter' | 'tank';

/** 法宝配置表条目（技能与形态独立于五行属性） */
export interface ArtifactDef {
  readonly id: string;
  readonly name: string;
  readonly form: ArtifactForm;
  readonly baseDamage: number;
  readonly range: number;
  /** 近身弧度（rad）或范围/法阵/飞剑判定半径 */
  readonly arcOrRadius: number;
  /** 投射物数量（仅 projectile / pierce / boomerang / homing / wave） */
  readonly projectileCount?: number;
  /** 投射物速度（px/s） */
  readonly projectileSpeed?: number;
  /** 投射物半径 */
  readonly projectileRadius?: number;
  /** 投射物散射角（rad） */
  readonly spreadRad?: number;
  /** 穿透目标次数上限 */
  readonly pierceCount?: number;
  /** 连环弹射次数 */
  readonly bounceCount?: number;
  /** 连环弹射寻敌半径（px） */
  readonly bounceRange?: number;
  /** 持续技能存在时长（ms） */
  readonly durationMs?: number;
  /** 持续技能触发间隔（ms） */
  readonly tickIntervalMs?: number;
  /** 环绕飞剑数量 */
  readonly orbitCount?: number;
  /** 环绕半径（px） */
  readonly orbitRadius?: number;
  /** 延迟落雷/陨印生效延时（ms） */
  readonly delayMs?: number;
  /** 追踪灵符角速度（rad/s） */
  readonly turnRate?: number;
  /** 击退距离（px） */
  readonly knockback: number;
  /** 基础坊市售价（1阶灵珠） */
  readonly basePrice: number;
  readonly desc: string;
}

/** 槽位中装备的法宝实例（每件独立随机五行） */
export interface SlotArtifact {
  defId: string;
  tier: ArtifactTier;
  element: Element;
}

/** 属性丹配置 */
export interface PillDef {
  readonly kind: PillKind;
  readonly name: string;
  readonly basePrice: number;
  readonly priceStep: number;
  readonly desc: string;
}

/** 敌人配置 */
export interface EnemyDef {
  readonly kind: EnemyKind;
  readonly name: string;
  readonly hp: number;
  readonly speed: number;
  readonly radius: number;
  readonly contactDamage: number;
  readonly orbDrop: number;
  readonly color: number;
  readonly isElite: boolean;
  /** 击退抗性倍率（0..1，默认精英 0.35，普通 1） */
  readonly knockbackResist?: number;
  /** 冲锋精英预警时长（ms，必须 ≥ 600） */
  readonly telegraphMs?: number;
  readonly chargeWidth?: number;
  readonly chargeDistance?: number;
  readonly chargeSpeed?: number;
  readonly chargeCooldownMs?: number;
  /** 远程怪射弹参数 */
  readonly shootCooldownMs?: number;
  readonly bulletSpeed?: number;
  readonly bulletRadius?: number;
  readonly bulletDamage?: number;
}

/** 单波刷怪编组 */
export interface WaveSpawnGroup {
  readonly kind: EnemyKind;
  /** 刷怪间隔（ms） */
  readonly intervalMs: number;
  /** 每次生成数量 */
  readonly count: number;
  /** 本波最多生成该类数量（可选，用于精英） */
  readonly maxTotal?: number;
  /** 延迟开始时间（ms） */
  readonly startDelayMs?: number;
}

/** 单波配置 */
export interface WaveDef {
  readonly wave: number;
  readonly realmName: string;
  readonly durationMs: number;
  readonly hpMultiplier: number;
  readonly groups: readonly WaveSpawnGroup[];
}

/** 单局统计摘要 */
export interface RunStatsSummary {
  readonly wavesCleared: number;
  readonly kills: number;
  readonly annihilations: number;
  readonly grandCycles: number;
  readonly totalOrbsEarned: number;
}
