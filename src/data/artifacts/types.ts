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
  /** 索引 0 对应 1 级。普通法宝 8 级，本命仙器只有 1 级 */
  levels: readonly BehaviorParams[];
  /** 命中时施加的状态 */
  onHit?: readonly StatusApply[];
  /** 是否为进化后的本命仙器（不会出现在顿悟三选一中） */
  evolved?: boolean;
  /** 运行时由功法触发效果生成的伤害来源；其伤害不再引发触发器，防止连锁 */
  triggerSource?: boolean;
}

/** 普通法宝满级 */
export const ARTIFACT_MAX_LEVEL = 8;
