// 核心类型定义（v3.0：5 槽并发五行本命阵 × 8 无属性基础招式 × 20 波限时生存）

/** 五行属性 */
export type Element = 'metal' | 'water' | 'wood' | 'fire' | 'earth';

/** 相邻槽位关系：相生 / 相克 / 平放 */
export type ElementRelation = 'generate' | 'counter' | 'neutral';

/** 正五边形外环边类型：相生 / 相克 / 同源 / 无效(空槽) */
export type PentagonEdgeKind = 'generate' | 'counter' | 'same' | 'none';

/** 5 组双向相克湮灭反应标识 */
export type AnnihilationPair =
  | 'water_fire'
  | 'fire_metal'
  | 'metal_wood'
  | 'wood_earth'
  | 'earth_water';

/** v3.0 基础招式 ID（W01–W08） */
export type SkillId = 'W01' | 'W02' | 'W03' | 'W04' | 'W05' | 'W06' | 'W07' | 'W08';

/** 招式类别：近战 / 远程 / 术法 */
export type SkillCategory = 'melee' | 'ranged' | 'magic';

/** 招式判定形态 */
export type SkillShape =
  | 'line_stab'
  | 'sector_sweep'
  | 'proj_single'
  | 'proj_pierce'
  | 'proj_fan'
  | 'proj_wave'
  | 'aoe_lightning';

/** v3.0 商店道具稀有度：1凡 2灵 3仙 */
export type ItemRarity = 1 | 2 | 3;

/** v3.0 商店道具类别：正负属性道具 / 规则心法 */
export type ItemKind = 'stat' | 'rule';

/** v3.1 27 个冻结商店道具 ID（I01–I23 + R01–R04） */
export type ItemId =
  | 'I01' | 'I02' | 'I03' | 'I04' | 'I05' | 'I06' | 'I07' | 'I08' | 'I09' | 'I10'
  | 'I11' | 'I12' | 'I13' | 'I14' | 'I15' | 'I16' | 'I17' | 'I18' | 'I19' | 'I20'
  | 'I21' | 'I22' | 'I23'
  | 'R01' | 'R02' | 'R03' | 'R04';

/** 8 维淬脉主属性键 */
export type StatKey =
  | 'maxHp'
  | 'armor'
  | 'moveSpeedPct'
  | 'strength'
  | 'spirit'
  | 'atkSpeedPct'
  | 'critRatePct'
  | 'lifestealPct';

/** 大境界标识：筑基 / 金丹 / 元婴 */
export type BreakthroughRealm = 'foundation' | 'core' | 'nascent';

/** v3.0 9 个大境界破境词条 ID */
export type BreakthroughId =
  | 'BT_SWORD_WAVE'
  | 'BT_PIERCE_PLUS'
  | 'BT_BLAST_MASTER'
  | 'BT_DEEP_PRESSURE'
  | 'BT_BLAST_HEAL'
  | 'BT_SAME_CRIT'
  | 'BT_SLOT0_HASTE'
  | 'BT_DEATH_SAVE'
  | 'BT_NASCENT_AURA';

/** 大境界破境三选一词条配置 */
export interface BreakthroughDef {
  readonly id: BreakthroughId;
  readonly realm: BreakthroughRealm;
  readonly realmName: string;
  readonly triggerWave: 4 | 9 | 14;
  readonly name: string;
  readonly tag: string;
  readonly desc: string;
}

/** 顶部 Boss 血条与阶段状态 */
export interface BossHudInfo {
  readonly name: string;
  readonly hp: number;
  readonly maxHp: number;
  readonly phase: 1 | 2;
  readonly detail?: string;
  readonly aliveCount?: number;
  readonly totalCount?: number;
  readonly enraged?: boolean;
}

/** 道具与属性词条增减量（百分比以小数表示，如 0.06 = +6%） */
export interface StatDelta {
  readonly maxHp?: number;
  readonly armor?: number;
  readonly moveSpeedPct?: number;
  readonly strength?: number;
  readonly spirit?: number;
  readonly atkSpeedPct?: number;
  readonly critRatePct?: number;
  readonly lifestealPct?: number;
  readonly orbDropPct?: number;
}

/** 构筑流派权重标签 */
export type BuildTag =
  | 'GRAND_CYCLE' | 'OVERCOMING' | 'EMPTY_SLOT' | 'SAME_ELEM' | 'FIRST_SLOT'
  | 'PROJECTILE' | 'WALL' | 'SHOTGUN' | 'SNIPER' | 'BULLET_CLEAR'
  | 'SHIELD' | 'HEAL' | 'METAL' | 'WOOD' | 'WATER' | 'FIRE' | 'EARTH'
  | 'LIGHTNING' | 'GENERIC';

/** 招式品阶：1凡 2灵 3仙 4神 */
export type ArtifactTier = 1 | 2 | 3 | 4;

/** 三种基础属性丹 */
export type PillKind = 'physique' | 'agility' | 'spirit';

/** 游戏运行阶段 */
export type GamePhase = 'starter' | 'combat' | 'upgrade' | 'breakthrough' | 'shop' | 'victory' | 'defeat';

/** 敌人类型 */
export type EnemyKind =
  | 'grunt'
  | 'rusher'
  | 'charger_elite'
  | 'shooter'
  | 'tank'
  | 'splitter'
  | 'split_mini'
  | 'teleporter_elite'
  | 'tri_shooter'
  | 'bomber'
  | 'warden'
  | 'boss_horn_king'
  | 'boss_thunder_lord'
  | 'boss_twin_yang'
  | 'boss_twin_yin'
  | 'boss_placeholder'
  | 'boss_ascension';

/** v3.0 无属性基础招式定义 */
export interface SkillDef {
  readonly id: SkillId;
  readonly name: string;
  readonly category: SkillCategory;
  readonly shape: SkillShape;
  readonly baseDamage: number;
  readonly strScale: number;
  readonly sprScale: number;
  readonly hpScale: number;
  readonly cooldownMs: number;
  readonly range: number;
  readonly widthOrRadius: number;
  readonly arcDeg: number;
  readonly projectileCount: number;
  readonly projectileSpeed: number;
  readonly basePierce: number;
  readonly knockback: number;
  readonly critMult: number;
  readonly tier4PerkDesc: string;
  readonly desc: string;
  readonly vfxId: string;
  readonly tags: readonly BuildTag[];
}

/** 槽位中装备的招式实例（五行归属所在阵眼） */
export interface SlotArtifact {
  defId: string;
  tier: ArtifactTier;
  element: Element;
}

/** v3.0 商店道具/规则心法配置条目 */
export interface ItemDef {
  readonly id: ItemId;
  readonly name: string;
  readonly kind: ItemKind;
  readonly rarity: ItemRarity;
  readonly price: number;
  /** null 表示可无限叠层；1 表示唯一不可叠层 */
  readonly maxStacks: number | null;
  readonly stats: StatDelta;
  readonly prosText: readonly string[];
  readonly consText: readonly string[];
  readonly ruleDesc?: string;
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
  readonly xpDrop?: number;
  readonly color: number;
  readonly isElite: boolean;
  readonly isBoss?: boolean;
  readonly knockbackResist?: number;
  readonly initialAiTimerMs?: number;
  /** 危险杀招预警时长（ms，必须 >= 650 且纯走位可躲） */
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
  readonly fanCount?: number;
  readonly fanSpreadDeg?: number;
  readonly explodeTriggerRange?: number;
  readonly explodeRadius?: number;
  readonly explodeDamage?: number;
  readonly auraRadius?: number;
  readonly auraSpeedBonus?: number;
  readonly auraDamageReduction?: number;
}

/** 单波加权敌怪池条目 */
export interface WaveEnemyWeight {
  readonly kind: EnemyKind;
  readonly weight: number;
}

/** v3.0 限时生存波次配置 */
export interface WaveDef {
  readonly wave: number;
  readonly realmName: string;
  readonly durationSec: number;
  readonly isBossWave?: boolean;
  readonly tribulationBosses?: readonly EnemyKind[];
  readonly hpMultiplier: number;
  readonly damageMultiplier: number;
  readonly speedMultiplier: number;
  readonly orbMultiplier: number;
  readonly spawnIntervalMs: number;
  readonly maxConcurrent: number;
  readonly batchMin: number;
  readonly batchMax: number;
  readonly tierWeights: readonly [number, number, number, number];
  readonly enemyPool: readonly WaveEnemyWeight[];
  readonly eliteKind?: EnemyKind;
  readonly eliteIntervalMs?: number;
}

/** 单局统计摘要 */
export interface RunStatsSummary {
  readonly wavesCleared: number;
  readonly kills: number;
  readonly annihilations: number;
  readonly grandCycles: number;
  readonly totalOrbsEarned: number;
  readonly realmName: string;
  readonly itemCount: number;
  readonly breakthroughs: readonly BreakthroughId[];
  readonly slots: readonly (SlotArtifact | null)[];
  readonly slotElements: readonly Element[];
  readonly statsLine: string;
}
