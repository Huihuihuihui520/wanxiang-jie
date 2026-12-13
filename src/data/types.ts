// 核心类型定义（v5 阶段 1.7：功法 × 五行词条 × 心法）

/** 五行属性 */
export type Element = 'metal' | 'water' | 'wood' | 'fire' | 'earth';

/** 相邻槽位关系：相生 / 相克 / 平放 */
export type ElementRelation = 'generate' | 'counter' | 'neutral';

/** 功法六大定位 */
export type GongfaRole = 'aoe' | 'snipe' | 'control' | 'guard' | 'sustain' | 'tempo';

/** 心法六大类别 */
export type XinfaCategory = 'element' | 'cycle' | 'role' | 'survival' | 'economy' | 'forbidden';

/** 心法稀有度：1凡 2灵 3仙 */
export type XinfaRarity = 1 | 2 | 3;

/** 功法出招形态 */
export type ArtifactForm =
  | 'sword_rain'
  | 'qi_ring'
  | 'heaven_smite'
  | 'flying_sword'
  | 'spirit_chain'
  | 'bagua_array'
  | 'mystic_shield'
  | 'spirit_whisk'
  | 'return_origin'
  | 'soul_palm'
  | 'echo_chant'
  | 'taiji_turn';

/** 功法品阶：1凡 2灵 3仙 4神 */
export type ArtifactTier = 1 | 2 | 3 | 4;

/** 伤害与事件来源标签（防双轴死循环） */
export type DamageOrigin = 'cycle' | 'domain';

/** 三种基础属性丹 */
export type PillKind = 'physique' | 'agility' | 'spirit';

/** 游戏运行阶段 */
export type GamePhase = 'starter' | 'combat' | 'shop' | 'victory' | 'defeat';

/** 敌人类型 */
export type EnemyKind = 'grunt' | 'rusher' | 'charger_elite' | 'shooter' | 'tank';

/** 功法配置表条目（定位、灵压系数、节拍互动与高阶质变独立于五行） */
export interface ArtifactDef {
  readonly id: string;
  readonly name: string;
  readonly role: GongfaRole;
  readonly form: ArtifactForm;
  /** 是否属于主动攻击类功法（决定触发五行命中词条或施放词条） */
  readonly isAttack: boolean;
  /** 灵压吃层系数（0=不吃灵压，1=标准，2=高爆发吃满） */
  readonly pressureScale: number;
  readonly baseDamage: number;
  readonly range: number;
  /** 近身弧度（rad）或范围/法阵/气环判定半径 */
  readonly arcOrRadius: number;
  readonly projectileSpeed?: number;
  readonly bounceCount?: number;
  readonly bounceRange?: number;
  readonly durationMs?: number;
  readonly tickIntervalMs?: number;
  readonly delayMs?: number;
  /** 护体护盾基础值 */
  readonly shieldAmount?: number;
  /** 续航回血基础值 */
  readonly healAmount?: number;
  /** 缚灵索定身时长（ms） */
  readonly rootMs?: number;
  /** 八卦阵移速与弹速保留比例 */
  readonly slowFactor?: number;
  /** 击退距离（px） */
  readonly knockback: number;
  /** 基础坊市售价（1阶灵珠） */
  readonly basePrice: number;
  readonly desc: string;
  readonly tier3Desc: string;
  readonly tier4Desc: string;
}

/** 槽位中装备的功法实例（每本独立随机五行） */
export interface SlotArtifact {
  defId: string;
  tier: ArtifactTier;
  element: Element;
}

/** 心法奇物配置条目（无槽位上限永久被动） */
export interface XinfaDef {
  readonly id: string;
  readonly name: string;
  readonly category: XinfaCategory;
  readonly rarity: XinfaRarity;
  readonly price: number;
  /** 是否局内唯一（购买后不再重复刷新） */
  readonly unique: boolean;
  readonly desc: string;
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
  /** 实体生成后 AI 初始蓄力进度（ms，让远程/精英尽快出手） */
  readonly initialAiTimerMs?: number;
  /** 冲锋精英预警时长（ms，必须 ≥ 600） */
  readonly telegraphMs?: number;
  readonly chargeWidth?: number;
  readonly chargeTriggerRange?: number;
  readonly chargeDistance?: number;
  readonly chargeSpeed?: number;
  readonly chargeCooldownMs?: number;
  /** 远程怪射弹参数 */
  readonly shootCooldownMs?: number;
  readonly bulletSpeed?: number;
  readonly bulletRadius?: number;
  readonly bulletDamage?: number;
}

/** 单波刷怪编组（固定总数，全清过波） */
export interface WaveSpawnGroup {
  readonly kind: EnemyKind;
  readonly intervalMs: number;
  readonly count: number;
  /** 本波该类怪固定刷出总数 */
  readonly total: number;
  readonly startDelayMs?: number;
}

/** 单波配置 */
export interface WaveDef {
  readonly wave: number;
  readonly realmName: string;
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
