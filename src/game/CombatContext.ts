import type Phaser from 'phaser';
import type { ArtifactDef } from '../data/artifacts/types';
import type { PlayerStats } from '../systems/playerStats';
import type { Rng } from '../systems/rng';
import type { Vec2 } from '../systems/vec';
import type { Enemy, EnemyManager } from './EnemyManager';
import type { ProjectileManager } from './ProjectileManager';

/**
 * 法宝行为可访问的战斗环境。行为只通过这个接口与场景交互，
 * 新增法宝行为时不需要修改 GameScene。
 */
export interface CombatContext {
  readonly scene: Phaser.Scene;
  /** 主角当前位置（只读，勿修改） */
  readonly player: Readonly<Vec2>;
  readonly stats: Readonly<PlayerStats>;
  readonly enemies: EnemyManager;
  readonly projectiles: ProjectileManager;
  readonly rng: Rng;
  /**
   * 对敌人造成一次命中：按属性与状态联动结算伤害、按 source.onHit 施加状态、处理死亡掉落。
   * base 为法宝本身伤害，不要预先乘以 stats.damageMul。
   * 返回实际扣除的气血（不含过量伤害）；目标已死亡时返回 0。
   */
  hitEnemy(enemy: Enemy, base: number, source: ArtifactDef): number;
  /** 回复主角气血，不能超过当前气血上限。 */
  healPlayer(amount: number): void;
}
