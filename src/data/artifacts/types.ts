import type { TriggerDef } from '../techniques/types';
import type { DamageTag, School, StatusApply } from '../types';

// 法宝数据结构。每件法宝选择一种行为（kind），各等级参数必须是同一种 kind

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
  /** 击退距离（像素） */
  knockback: number;
}

/** 脉冲：周期性以主角为中心释放圆形冲击 */
export interface PulseParams {
  kind: 'pulse';
  damage: number;
  cooldownMs: number;
  /** 冲击半径（像素） */
  radius: number;
}

/** 庚金剑阵：剑光只用于显示，接触伤害按圆环区域统一判定。 */
export interface SwordArrayParams {
  kind: 'swordArray';
  orbitCount: number;
  radius: number;
  angularSpeed: number;
  orbitDamage: number;
  hitIntervalMs: number;
  strikeCooldownMs: number;
  strikeDamage: number;
  strikeRange: number;
}

/** 不灭崩山尺：扇形全伤、圆形震荡波半伤，按实际伤害吸血。 */
export interface QuakeParams {
  kind: 'quake';
  damage: number;
  maxHpRatio: number;
  cooldownMs: number;
  range: number;
  arcRad: number;
  knockback: number;
  waveRadius: number;
  lifestealPct: number;
  /** 单次挥击吸血上限，占气血上限的比例 */
  lifestealCapPct: number;
}

export type BehaviorParams = ProjectileParams | OrbitParams | SweepParams | PulseParams | SwordArrayParams | QuakeParams;
export type BehaviorKind = BehaviorParams['kind'];

export interface ArtifactDef {
  id: string;
  name: string;
  school: School;
  /** 顿悟卡片上的说明 */
  desc: string;
  /** 伤害标签，用于状态联动 */
  tags: readonly DamageTag[];
  /** 占位颜色 */
  color: number;
  /** 索引 0 对应 1 级。普通法宝 5 级，本命仙器只有 1 级 */
  levels: readonly BehaviorParams[];
  /** 镶入其他主法宝辅孔时的器灵效果（见 docs/design.md 6.3 节）；本命仙器没有 */
  spirit?: SpiritDef;
  /** 命中时施加的状态 */
  onHit?: readonly StatusApply[];
  /** 是否为进化后的本命仙器（不会出现在顿悟三选一中） */
  evolved?: boolean;
  /** 运行时由功法触发效果生成的伤害来源；其伤害不再引发触发器，防止连锁 */
  triggerSource?: boolean;
}

/** 普通法宝满级（主位与辅孔共用） */
export const ARTIFACT_MAX_LEVEL = 5;

/**
 * 器灵每级效果。数值类字段在多个辅孔之间直接相加。
 * 主法宝的攻击方式没有对应参数时，该字段折算为“伤害 +SPIRIT_FALLBACK_DAMAGE_PCT × 器灵等级”。
 */
export interface SpiritLevel {
  /** 发射/环绕数量增加（飞剑、环绕） */
  countAdd?: number;
  /** 穿透次数增加（飞剑） */
  pierceAdd?: number;
  /** 伤害提高比例（全部） */
  damagePct?: number;
  /** 冷却延长比例，负数为缩短（有冷却的攻击；环绕按命中间隔） */
  cooldownPct?: number;
  /** 范围提高比例（环绕、挥击、脉冲、本命仙器） */
  areaPct?: number;
  /** 每次命中附加“主角气血上限 × 该比例”的伤害（全部） */
  maxHpDamagePct?: number;
  /** 主角受伤时立即触发一次主法宝，内置冷却（毫秒）；环绕没有冷却，按折算处理 */
  counterCooldownMs?: number;
  /** 主法宝命中、击杀时的触发效果，只对主法宝自身的伤害生效 */
  triggers?: readonly TriggerDef[];
}

export interface SpiritDef {
  /** 显示名，例如“分裂” */
  name: string;
  /** 卡片说明 */
  desc: string;
  /** 索引 0 对应 1 级，长度等于 ARTIFACT_MAX_LEVEL */
  levels: readonly SpiritLevel[];
}

/** 器灵参数不适用于主法宝攻击方式时，每级折算的伤害加成 */
export const SPIRIT_FALLBACK_DAMAGE_PCT = 0.12;

/** 每个主位法宝最多的辅孔数（含乾坤鼎“万兵剑胎”追加的） */
export const MAX_SOCKETS_PER_MAIN = 3;
