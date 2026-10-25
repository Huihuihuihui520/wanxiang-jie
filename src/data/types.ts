// 通用数据结构（见 docs/design.md v4、docs/techniques-v4.md、docs/skeleton-v4.md）

// —— 状态（麻痹、破甲、灼烧等，毒层见 src/systems/poison.ts） ——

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

// —— 攻击参数（4 种行为，见 src/game/behaviors/） ——

/** 投射物：朝最近敌人发射 */
export interface ProjectileParams {
  kind: 'projectile';
  damage: number;
  cooldownMs: number;
  /** 每次发射数量 */
  count: number;
  /** 可穿透敌人数（0 表示命中即消失） */
  pierce: number;
  /** 飞行速度（像素/秒） */
  speed: number;
  /** 索敌与飞行距离（像素） */
  range: number;
  /** 多发之间的散射角（弧度） */
  spreadRad: number;
  /** 命中半径（默认 10） */
  hitRadius?: number;
  /** 垂直于飞行方向的缩放比例（默认 1） */
  scaleY?: number;
}

/** 环绕：若干个物体绕主角旋转，碰到敌人造成伤害 */
export interface OrbitParams {
  kind: 'orbit';
  damage: number;
  count: number;
  /** 环绕半径（像素） */
  radius: number;
  /** 角速度（弧度/秒） */
  angularSpeed: number;
  /** 同一敌人被同一环绕物再次命中的间隔（毫秒） */
  hitIntervalMs: number;
  /** 命中时把普通敌人向外推开的距离（精英减半，首领不推） */
  knockback?: number;
  /** 同一敌人被推开的间隔（毫秒） */
  knockbackIntervalMs?: number;
}

/** 挥击：周期性向最近敌人方向扇形挥击 */
export interface SweepParams {
  kind: 'sweep';
  damage: number;
  cooldownMs: number;
  /** 挥击半径（像素） */
  range: number;
  /** 扇形张角（弧度） */
  arcRad: number;
  /** 击退距离（像素）；首领不击退，改为短暂减速 */
  knockback: number;
  /** 被击退的敌人撞到附近敌人时，对后者造成的碰撞伤害（触发） */
  collide?: { radius: number; damageMul: number };
}

/** 脉冲：周期性以主角为中心释放圆形冲击 */
export interface PulseParams {
  kind: 'pulse';
  damage: number;
  cooldownMs: number;
  /** 冲击半径（像素） */
  radius: number;
}

/** v4 首版三系 */
export type School = 'sword' | 'body' | 'poison';

export const SCHOOLS: readonly School[] = ['sword', 'body', 'poison'];

/** 功法标签：器灵按标签判定兼容（docs/techniques-v4.md 0.1 节） */
export type TechniqueTag = 'missile' | 'orbit' | 'area' | 'zone' | 'aura' | 'shield' | 'passive';

/** 伤害来源：决定吃哪些加成、能否触发副修效果（design.md 7.1 节） */
export type DamageSource = 'direct' | 'poison' | 'counter' | 'trigger';

/** 功法角色：核心（开局赠送、不可替换）、辅助、联动（只在指定主副组合下出现） */
export type TechniqueRole = 'core' | 'aux' | 'link';

/** 投射物扩展：索敌方式与落地范围判定（毒囊） */
export interface MissileParams extends ProjectileParams {
  gu?: GuParams;
  /** 贴地冲击波：沿途宽判定，尽头独立炸裂；两段各自对每目标一次 */
  wave?: { width: number; burstDamage: number; burstRadius: number; maxActive: number };
  /** 默认 nearest；highestHpElite 优先打气血最高的精英或首领 */
  targeting?: 'nearest' | 'highestHpElite';
  /** 落地（或命中）时对半径内敌人结算一次；毒囊用 */
  landRadius?: number;
  /** 朝实际位移的反方向发射；静止时正常索敌。spreadRad 为总张角 */
  reverseMovement?: boolean;
  /** 一次齐射对同一目标的命中上限（含弹射、折返） */
  volleyHitLimit?: number;
}

/** 金蚕蛊影：飞行、附着、噬咬与期满炸裂，参数均由功法层数据给出。 */
export interface GuParams {
  attachedMs: number;
  biteIntervalMs: number;
  burstDamage: number;
  burstRadius: number;
  maxActive: number;
  maxAttached: number;
  flightLifetimeMs: number;
}

/** 移动时在身后留下的毒径（每移动 spacing 像素生成一段） */
export interface TrailParams {
  spacing: number;
  radius: number;
  lifetimeMs: number;
  /** 本功法同时存在的毒径段数上限 */
  maxActive: number;
}

/** 地面持续区域（瘴气云、毒沼、剑阵、阵图）；可附带移动毒径 */
export interface ZoneParams {
  kind: 'zone';
  /** 每块区域每跳最多影响的目标数。 */
  maxTargets?: number;
  /** 区域内每次结算的伤害（0 表示只叠毒或减益） */
  damage: number;
  cooldownMs: number;
  radius: number;
  /** 区域存在时长 */
  lifetimeMs: number;
  /** 区域内结算间隔；同一敌人从本功法受影响的间隔也取这个值 */
  tickMs: number;
  /** 放置位置：脚下、最近的敌人处、searchRadius 内最密集的敌群处 */
  placement: 'self' | 'nearestEnemy' | 'densest';
  /** densest 的搜索半径 */
  searchRadius?: number;
  /** 生成瞬间对区域内敌人造成的伤害 */
  burstDamage?: number;
  /** 本功法同时存在的区域数上限 */
  maxActive?: number;
  trail?: TrailParams;
}

/** 光环：以主角为圆心、跟随移动，定时结算 */
export interface AuraParams {
  kind: 'aura';
  damage: number;
  tickMs: number;
  radius: number;
  /** 首领受到本光环减速的倍率（封顶前计算） */
  bossSlowMul?: number;
  maxTargets?: number;
}

/** 攻击参数：投射物、环绕、挥击、脉冲、地面区域、光环 */
export type AttackParams = MissileParams | OrbitParams | SweepParams | PulseParams | ZoneParams | AuraParams;
export type AttackKind = AttackParams['kind'];

/** 被动属性（每层数值；按层数线性叠加或按表取值见 levels） */
export type StatKeyV4 =
  | 'maxHp'
  /** 法宝本命神通：总气血上限百分比、接触伤害固定减免 */
  | 'maxHpPct'
  | 'contactDamageFlatReduction'
  | 'moveSpeedPct'
  | 'critChance'
  | 'damageReductionPct'
  | 'movingCooldownPct'
  | 'contactDps'
  /** 体系攻击功法额外造成“气血上限 × 该比例”的伤害 */
  | 'bodyHpDamagePct'
  | 'poisonDurationMs'
  /** 每秒回复气血（计入每秒回复上限） */
  | 'regenPerSec'
  /** 每层每秒毒伤（取所有来源的最大值，默认 2） */
  | 'poisonStackDps';

/** 命中时施加的减益（design.md 7.4 节：同类取最大值，按敌人等级封顶） */
export interface DebuffApply {
  /** 受到的毒伤提高，同类取最大；不提高直接或反震伤害 */
  poisonVulnPct?: number;
  poisonVulnMs?: number;
  slowPct?: number;
  slowMs?: number;
  /** 定身：只对普通敌人生效，精英、首领改为减速 */
  rootMs?: number;
  vulnPct?: number;
  vulnMs?: number;
  /** 降低该敌人的接触伤害 */
  contactCutPct?: number;
  contactCutMs?: number;
}

/** 命中附加的毒（层数）；只对 poison 来源或指定攻击生效 */
export interface PoisonOnHit {
  stacks: number;
}

export interface TechniqueLevel {
  /** 按已有每秒毒伤额外结算；attack.damage 为0，不叠毒、不消耗毒层。 */
  poisonBurst?: { multiplier: number; threshold: number; bonusMul: number; maxTargets: number };
  /** 染毒敌人死亡后的受限尸爆与传染 */
  plague?: { damage: number; perStack: number; spreadRatio: number; radius: number;
    waterRadius: number; waterLifetimeMs: number; waterTickMs: number; maxWater: number };
  /** 周围染毒敌人提供生存属性，死亡回复独立间隔 */
  poisonGuard?: { radius: number; maxCount: number; reductionPerEnemy: number; maxSpeedPct: number;
    heal: number; healThreshold: number; healIntervalMs: number };
  /** 定时生成普通护盾；共享总上限，破盾时反震 */
  timedShield?: { amount: number; intervalMs: number; breakDamage: number; breakRadius: number; maxTargets: number };
  /** 低于阈值时，仅本功法的每秒回复翻倍 */
  lowHpRegen?: { threshold: number; multiplier: number };
  /** 暴击事件推进所有剑修攻击的剩余冷却（独立全局间隔） */
  critAdvance?: { advanceMs: number; intervalMs: number };
  /** 按实际移动距离触发的剑丝（触发伤害） */
  distanceShot?: { spacing: number; intervalMs: number; damage: number; count: number; range: number; speed: number; maxActive: number };
  /** 剑修非触发击杀凝出剑罡；每层按当前接触伤害折算护盾 */
  swordGuard?: { kills: number; maxLayers: number; damage: number; count: number; range: number; speed: number; intervalMs: number };
  /** 碧落凝毒剑：剑修飞行物命中叠毒，命中 10 层以上消耗 5 层引爆十字翠绿剑花 */
  biluo?: { damagePerStack: number; consumeStacks: number; thresholdStacks: number; radius: number; aoeStacks: number; intervalMs: number };
  /** 千机蚀骨针：敌人毒层达 15 层以上射出紫金毒骨针，直接伤害可暴击并施加毒伤易伤 */
  qianji?: { damage: number; count: number; poisonVulnPct: number; poisonVulnMs: number; thresholdStacks: number; intervalMs: number; targetIntervalMs: number };
  /** 重钧破阵剑：剑修飞行物射程-30%但宽度翻倍并附带气血伤害；身边有敌人受击或反震时向四周环射6道短距重剑 */
  chongjun?: { hpRatio: number; swordDamage: number; rangeMul: number; widthMul: number; nearRadius: number; ringSwords: number; ringRange: number; ringKnockback: number; intervalMs: number };
  /** 剑罡裂天拳：崩山拳挥出时边缘射出3道扇形剑芒；拳罡与剑芒每命中同一精英或首领，下一拳对其伤害提高 */
  jiangang?: { rayDamage: number; bonusPerStack: number; maxStacks: number; durationMs: number; rayRange: number; rayCount: number };
  /** 腐骨化血掌：体修范围与反震功法命中叠毒；拳罡击退敌人留下毒液带；站在毒液带或周围有染毒敌人每秒回血 */
  fuguPalm?: { poisonStacks: number; trailDamage: number; trailDurationMs: number; trailTickMs: number; trailRadius: number; maxTrailsPerWave: number; healPerSec: number; healRadius: number };
  /** 瘟神不坏体：站在任意毒修持续区域减伤提高；受击引燃周围毒雾造成基础加气血上限8%毒爆并叠4层 */
  wenshen?: { damageReductionPct: number; burstDamage: number; hpRatio: number; burstRadius: number; burstPoisonStacks: number; burstIntervalMs: number };
  /** 攻击功法每层的攻击参数；辅助功法不填 */
  attack?: AttackParams;
  /** 被动属性 */
  stats?: Readonly<Partial<Record<StatKeyV4, number>>>;
  /** 命中叠毒 */
  poison?: PoisonOnHit;
  /** 本功法额外造成“气血上限 × 该比例”的伤害（体修指定技能） */
  hpDamagePct?: number;
  /** 受击反震（反震伤害，独立间隔）；hpPct 为额外的“气血上限 × 比例”伤害 */
  counter?: { damage: number; radius: number; intervalMs: number; hpPct?: number };
  /** 命中施加的减益 */
  debuff?: DebuffApply;
}

export interface TechniqueDef {
  id: string;
  name: string;
  school: School;
  role: TechniqueRole;
  tags: readonly TechniqueTag[];
  source: DamageSource;
  desc: string;
  color: number;
  /** 5 层，索引 0 对应第 1 层 */
  levels: readonly TechniqueLevel[];
  /** 联动功法的主副组合 */
  link?: { main: School; sub: School };
}

export const TECHNIQUE_MAX_LEVEL_V4 = 5;

/** 金丹分支（docs/techniques-v4.md 1.3、2.3、3.3 节）。参数部分在 attackParams.ts，运行时规则随 S3b 接入 */
export interface BranchDef {
  id: string;
  name: string;
  school: School;
  specialistOnly: boolean;
  desc: string;
  nascentDesc: string;
}

/** 器灵规则种类（参数改装在 attackParams.ts；运行时规则见 ACTIVE_SPIRIT_IDS 的说明） */
export type SpiritRule =
  | { kind: 'split'; countAdd: number; damageMul: number }
  | { kind: 'enlarge'; areaMul: number; cooldownMul: number }
  | { kind: 'toZone'; lifetimeMs: number; tickMs: number; damageMul: number }
  | { kind: 'toOrbit'; radius: number; angularSpeed: number; hitIntervalMs: number; lifetimeMs?: number }
  | { kind: 'bounce'; bounces: number; damageMul: number }
  | { kind: 'counter'; intervalMs: number; cooldownMul: number }
  | { kind: 'returning'; damageMul: number }
  | { kind: 'flash'; pierceAdd: number; cooldownMul: number; holdMs: number; speedMul: number }
  | { kind: 'stamp'; damageMul: number; rootMs: number; size: number; intervalMs: number }
  | { kind: 'awe'; stunMs: number; burstDamage: number; radius: number; burstRadius: number; intervalMs: number }
  | { kind: 'swarm'; speed: number; radiusMul: number; frequencyMul: number }
  | { kind: 'dew'; lifetimeMs: number; stacks: number; refreshRadius: number; radius: number }
  | { kind: 'chain'; damageMul: number; intervalMs: number; width: number }
  | { kind: 'pull'; distance: number; zoneSpeed: number; edgeWidth: number }
  | { kind: 'serpent'; widthMul: number; speedMul: number }
  | { kind: 'mirror'; sideDamageMul: number }
  | { kind: 'pin'; durationMs: number; intervalMs: number }
  | { kind: 'drift'; speed: number }
  | { kind: 'cling' };

export interface SpiritDefV4 {
  id: string;
  name: string;
  desc: string;
  /** 兼容的功法标签 */
  compat: readonly TechniqueTag[];
  /** 决定运动方式的“主要形态”，同一件法宝最多一个 */
  form: boolean;
  rule: SpiritRule;
  /** 专精器灵：只在该流派专精时出现 */
  specialistOf?: School;
}

/** 斗法法宝品阶 */
export type Tier = 'fan' | 'ling' | 'xian' | 'shen';

export const TIERS: readonly Tier[] = ['fan', 'ling', 'xian', 'shen'];

export interface TreasureDef {
  id: string;
  name: string;
  school: School;
  tier: Tier;
  desc: string;
  /** 本命神通（docs/techniques-v4.md 1.5、2.5、3.5 节）；运行时效果随后续任务接入 */
  innate: { name: string; desc: string; stats?: Readonly<Partial<Record<StatKeyV4, number>>> };
}

/** 通用属性卡（三选一兜底） */
export interface AttributeCardDef {
  id: string;
  name: string;
  desc: string;
  stats: Readonly<Partial<Record<StatKeyV4, number>>>;
  /** 每局最多选几次 */
  maxPicks: number;
}
