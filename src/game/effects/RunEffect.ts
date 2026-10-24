import type { Build, BuildCatalog } from '../../systems/build';
import type { PlayerStatsV4 } from '../../systems/stats';
import type { CombatContext } from '../CombatContext';
import type { RunEvents } from '../RunEvents';
import type { TechniqueSystem } from '../TechniqueSystem';

/** 效果可以访问的场景成员（GameScene 直接满足） */
export interface EffectHost {
  /** 战斗环境；需要画显示对象时用 combat.scene */
  readonly combat: CombatContext;
  /** 局内事件总线（不是 Phaser 的 scene.events） */
  readonly runEvents: RunEvents;
  readonly techniques: TechniqueSystem;
  readonly build: Build;
  readonly stats: Readonly<PlayerStatsV4>;
  readonly elapsedMs: number;
  readonly hp: number;
  /** 回复气血：受每秒回复上限约束 */
  healPlayer(amount: number): void;
  /** 增加护盾：受护盾总量上限约束 */
  gainShield(amount: number): void;
}

/** 本次构筑下效果是否生效、用哪一档参数 */
export interface EffectContext {
  build: Build;
  catalog: BuildCatalog;
  /** 已进入元婴（金丹分支使用元婴强化） */
  nascent: boolean;
}

/**
 * 一个“规则型”效果：金丹分支、本命神通、器灵运行时规则等。
 * - 在构造时用 host.runEvents.on 订阅事件，在 destroy 时退订；
 * - sync 在构筑变化后调用，效果自己判断是否生效（未生效时什么都不做）；
 * - 伤害一律走 host.combat.hitEnemy，持续对象必须有上限（src/config/limits.ts）。
 */
export interface RunEffect {
  readonly id: string;
  sync(ctx: EffectContext): void;
  /** 每帧调用（只在战斗进行时） */
  update?(dtMs: number): void;
  destroy(): void;
}

export type EffectFactory = (host: EffectHost) => RunEffect;
