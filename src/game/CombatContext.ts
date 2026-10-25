import type Phaser from 'phaser';
import type { ExecuteParams } from '../systems/branchRules';
import type { DamageSource, DebuffApply, School, StatusApply } from '../data/types';
import type { Rng } from '../systems/rng';
import type { PlayerStatsV4 } from '../systems/stats';
import type { Budget } from '../systems/rateLimit';
import type { TechniqueLevel } from '../data/types';
import type { Vec2 } from '../systems/vec';
import type { Enemy, EnemyManager } from './EnemyManager';
import type { ProjectileManager } from './ProjectileManager';
import type { RunEvents } from './RunEvents';

/** 一次攻击的来源：由功法（或反震等效果）生成，决定伤害吃哪些加成 */
export interface AttackSource {
  /** 受限尸爆链的显式深度；只有瘟疫自身可继续这条链。 */
  plagueDepth?: number;
  /** 触发毒伤仍吃毒伤加成，但不暴击或引发其他触发。 */
  poisonDamage?: boolean;
  poisonBurst?: TechniqueLevel['poisonBurst'];
  id: string;
  school: School;
  source: DamageSource;
  /** 占位颜色 */
  color: number;
  /** 本功法额外的“气血上限 × 比例”伤害 */
  hpDamagePct: number;
  /** 命中叠毒层数 */
  poisonStacks: number;
  /** 毒来源编号（0~15，百毒交汇用） */
  poisonSource: number;
  /** 投射物命中或飞到尽头时，对半径内敌人结算一次（毒囊） */
  landRadius?: number;
  /** 命中时概率施加的状态 */
  onHit?: readonly StatusApply[];
  /** 命中时施加的减益 */
  debuff?: DebuffApply;
  /** 金丹·斩首：处决普通敌人、对精英与首领额外伤害 */
  execute?: ExecuteParams;
  /** 由触发效果产生：不再触发副修附加效果，也不再吃气血系数 */
  fromTrigger?: boolean;
}

/**
 * 攻击行为可访问的战斗环境。行为只通过这个接口与场景交互，
 * 新增攻击行为时不需要修改 GameScene。
 */
export interface CombatContext {
  readonly poisonBudgets: { spread: Budget; corpse: Budget };
  readonly scene: Phaser.Scene;
  /** 主角当前位置（只读，勿修改） */
  readonly player: Readonly<Vec2>;
  /** 本帧实际位移（碰到边界时为 0），不用摇杆意图代替 */
  readonly movement: Readonly<Vec2>;
  readonly stats: Readonly<PlayerStatsV4>;
  readonly enemies: EnemyManager;
  readonly projectiles: ProjectileManager;
  readonly rng: Rng;
  /** 局内时间（毫秒） */
  readonly nowMs: number;
  /** 按目标的触发间隔：同一敌人、同一 key 距上次不足 intervalMs 时返回 false */
  passGate(enemyId: number, key: string, intervalMs: number): boolean;
  /**
   * 对敌人造成一次命中：按属性与法宝增幅结算伤害、施加状态与毒、处理死亡。
   * base 为功法本身伤害，不要预先乘任何加成。返回实际扣除的气血；目标已死亡时返回 0。
   */
  hitEnemy(enemy: Enemy, base: number, source: AttackSource): number;
  /** 回复主角气血，不能超过当前气血上限。 */
  healPlayer(amount: number): void;
  /** 局内事件：命中、击杀、受伤、出手（效果系统订阅，见 src/game/effects/） */
  readonly events: RunEvents;
  /**
   * 增加一个伤害修正：在易伤之后、扣血之前按顺序调用，返回修正后的伤害（本命神通“对满血敌人 +20%”等）。
   * 返回值是移除函数
   */
  addDamageModifier(modifier: DamageModifier): () => void;
  /** 增加一个暴击覆盖：直接伤害结算前调用，任一返回 true 时本次必定暴击（真实暴击，会派发暴击相关回调）。返回移除函数 */
  addCritOverride(override: CritOverride): () => void;
  /**
   * 功法击退的统一入口：按击退修正调整距离，普通敌人全额、精英减半、首领不推；
   * 推开时派发 knockback 事件。返回实际推开的距离
   */
  knockback(enemy: Enemy, source: AttackSource, dirX: number, dirY: number, distance: number): number;
  /** 增加一个击退距离修正（本命神通“重压”等）。返回移除函数 */
  addKnockbackModifier(modifier: KnockbackModifier): () => void;
}

export type CritOverride = (enemy: Enemy, source: AttackSource) => boolean;
export type KnockbackModifier = (enemy: Enemy, source: AttackSource, distance: number) => number;

export type DamageModifier = (enemy: Enemy, source: AttackSource, damage: number) => number;
