// 核心类型定义（v2.0：15 高联动功法 × 五行双词条 × 5 组相克湮灭 × 32 心法 × 20 波）

/** 五行属性 */
export type Element = 'metal' | 'water' | 'wood' | 'fire' | 'earth';

/** 相邻槽位关系：相生 / 相克 / 平放 */
export type ElementRelation = 'generate' | 'counter' | 'neutral';

/** 5 组双向相克湮灭反应标识 */
export type AnnihilationPair =
  | 'water_fire'
  | 'fire_metal'
  | 'metal_wood'
  | 'wood_earth'
  | 'earth_water';

/** 功法六大定位 */
export type GongfaRole = 'aoe' | 'snipe' | 'control' | 'guard' | 'sustain' | 'tempo';

/** 心法四大类别 */
export type XinfaCategory = 'cycle' | 'physics' | 'reaction' | 'forbidden';

/** 心法稀有度：1凡 2灵 3仙 */
export type XinfaRarity = 1 | 2 | 3;

/** 功法出招形态（S01–S15） */
export type ArtifactForm =
  | 'S01' | 'S02' | 'S03' | 'S04' | 'S05'
  | 'S06' | 'S07' | 'S08' | 'S09' | 'S10'
  | 'S11' | 'S12' | 'S13' | 'S14' | 'S15';

/** 几何判定族 */
export type GeometryKind =
  | 'PROJECTILE_LINE'
  | 'PROJECTILE_HOMING'
  | 'BEAM_FULLSCREEN'
  | 'LOB_AOE'
  | 'SECTOR_SWEEP'
  | 'CHAIN_LIGHTNING'
  | 'DEPLOYABLE_FIELD'
  | 'SELF_ORBIT'
  | 'ECHO_META';

/** 构筑流派权重标签（用于第 4/9/14 波破境赐法智能保底） */
export type BuildTag =
  | 'GRAND_CYCLE' | 'OVERCOMING' | 'EMPTY_SLOT' | 'SAME_ELEM' | 'FIRST_SLOT'
  | 'PROJECTILE' | 'WALL' | 'SHOTGUN' | 'SNIPER' | 'BULLET_CLEAR'
  | 'SHIELD' | 'HEAL' | 'METAL' | 'WOOD' | 'WATER' | 'FIRE' | 'EARTH'
  | 'LIGHTNING' | 'GENERIC';

/** 功法品阶：1凡 2灵 3仙 4神 */
export type ArtifactTier = 1 | 2 | 3 | 4;

/** 三种基础属性丹 */
export type PillKind = 'physique' | 'agility' | 'spirit';

/** 游戏运行阶段 */
export type GamePhase = 'starter' | 'combat' | 'breakthrough' | 'shop' | 'victory' | 'defeat';

/** 敌人类型（含第 10–20 波分裂怪、瞬移精英与第 20 波双阶段 Boss） */
export type EnemyKind =
  | 'grunt'
  | 'rusher'
  | 'charger_elite'
  | 'shooter'
  | 'tank'
  | 'splitter'
  | 'split_mini'
  | 'teleporter_elite'
  | 'boss_ascension';

/** 功法配置条目 */
export interface ArtifactDef {
  readonly id: ArtifactForm;
  readonly name: string;
  readonly role: GongfaRole;
  readonly form: ArtifactForm;
  readonly canBeStarter: boolean;
  readonly geometry: GeometryKind;
  readonly baseDamageRatio: number;
  readonly baseProjectileCount: number;
  readonly baseSpeedPx: number;
  readonly range: number;
  readonly arcOrRadius: number;
  readonly basePierce: number;
  readonly baseWallBounces: number;
  readonly knockback: number;
  readonly tags: readonly BuildTag[];
  readonly vfxId: string;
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

/** 心法配置条目（无槽位上限永久被动） */
export interface XinfaDef {
  readonly id: string;
  readonly name: string;
  readonly category: XinfaCategory;
  readonly rarity: XinfaRarity;
  readonly price: number;
  /** 1 表示局内唯一 */
  readonly maxStacks: number;
  readonly mutuallyExclusiveIds?: readonly string[];
  readonly weightTags: readonly BuildTag[];
  readonly icdMs?: number;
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
  readonly isBoss?: boolean;
  readonly knockbackResist?: number;
  readonly initialAiTimerMs?: number;
  /** 危险杀招预警时长（ms，必须 ≥ 650 且纯走位可躲） */
  readonly telegraphMs?: number;
  readonly chargeWidth?: number;
  readonly chargeTriggerRange?: number;
  readonly chargeDistance?: number;
  readonly chargeSpeed?: number;
  readonly chargeCooldownMs?: number;
  readonly shootCooldownMs?: number;
  readonly bulletSpeed?: number;
  readonly bulletRadius?: number;
  readonly bulletDamage?: number;
  readonly splitCount?: number;
  readonly teleportRange?: number;
  readonly teleportCooldownMs?: number;
}

/** 单波刷怪编组 */
export interface WaveSpawnGroup {
  readonly kind: EnemyKind;
  readonly intervalMs: number;
  readonly count: number;
  readonly total: number;
  readonly startDelayMs?: number;
}

/** 单波配置 */
export interface WaveDef {
  readonly wave: number;
  readonly realmName: string;
  readonly hpMultiplier: number;
  readonly damageMultiplier: number;
  readonly orbMultiplier: number;
  readonly tierWeights: readonly [number, number, number, number];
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
