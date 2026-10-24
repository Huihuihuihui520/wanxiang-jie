import type Phaser from 'phaser';
import type { ArtifactDef } from '../data/artifacts/types';
import type { EnemyDef } from '../data/enemies';
import { STATUS_PARAMS } from '../data/statuses';
import { resolveHit } from '../systems/damage';
import { actualHitDamage } from '../systems/evolvedRules';
import type { PlayerStats } from '../systems/playerStats';
import type { Rng } from '../systems/rng';
import type { SpiritExtras } from '../systems/spirits';
import { applyStatus, copyStatus, createStatusState } from '../systems/status';
import type { CombatEvent } from '../systems/triggers';
import type { Vec2 } from '../systems/vec';
import type { CombatContext } from './CombatContext';
import type { Enemy, EnemyManager } from './EnemyManager';
import type { ProjectileManager } from './ProjectileManager';

/** Combat 依赖的场景回调 */
export interface CombatHooks {
  getPlayer(): Readonly<Vec2>;
  getStats(): Readonly<PlayerStats>;
  getSpiritExtras?(id: string): SpiritExtras | undefined;
  healPlayer(amount: number): void;
  /** 敌人死亡：掉落等处理。event 为本次击杀事件（同步使用，勿保存） */
  onKill(x: number, y: number, def: EnemyDef, event: CombatEvent): void;
  /** 命中事件（目标未死）。target 为被命中的敌人 */
  onHit(event: CombatEvent, target: Enemy): void;
}

// CombatContext 的实现：统一的伤害结算入口，并发出战斗事件供条件型功法使用
export class Combat implements CombatContext {
  /** 复用的事件与状态快照，避免每次命中分配对象 */
  private readonly event: CombatEvent = {
    type: 'hit',
    sourceId: '',
    tags: [],
    crit: false,
    targetStatus: createStatusState(),
    fromTrigger: false,
    x: 0,
    y: 0,
  };
  private readonly snapshot = createStatusState();

  constructor(
    readonly scene: Phaser.Scene,
    readonly enemies: EnemyManager,
    readonly projectiles: ProjectileManager,
    readonly rng: Rng,
    private readonly hooks: CombatHooks,
  ) {
    this.event.targetStatus = this.snapshot;
  }

  get player(): Readonly<Vec2> {
    return this.hooks.getPlayer();
  }

  get stats(): Readonly<PlayerStats> {
    return this.hooks.getStats();
  }

  healPlayer(amount: number): void {
    this.hooks.healPlayer(amount);
  }

  hitEnemy(enemy: Enemy, base: number, source: ArtifactDef): number {
    if (!this.enemies.isAlive(enemy)) return 0;
    const stats = this.stats;
    // 仅主位的真实攻击获得重压；触发伤害不再叠加器灵附伤。
    if (!source.triggerSource) base += stats.maxHp * (this.hooks.getSpiritExtras?.(source.id)?.maxHpDamagePct ?? 0);
    // 触发条件看的是命中之前的状态（例如“击杀被麻痹的敌人”）
    copyStatus(enemy.status, this.snapshot);
    const result = resolveHit(
      { base, tags: source.tags, damageMul: stats.damageMul * (['qingxiao_master', 'domain_lord'].includes(enemy.def.id) ? 1 + stats.bossDamagePct : 1), critChance: stats.critChance, critMultiplier: stats.critMultiplier },
      enemy.status,
      STATUS_PARAMS,
      this.rng,
    );
    // 先施加状态再扣血：本次命中施加的破甲等从下一次命中开始生效
    if (source.onHit) {
      for (const apply of source.onHit) {
        if (this.rng() < apply.chance) applyStatus(enemy.status, apply, STATUS_PARAMS);
      }
    }
    const e = this.event;
    e.sourceId = source.id;
    e.tags = source.tags;
    e.crit = result.crit;
    e.fromTrigger = source.triggerSource === true;
    e.x = enemy.x;
    e.y = enemy.y;
    const actual = actualHitDamage(enemy.hp, result.damage);
    if (this.enemies.damage(enemy, result.damage)) {
      e.type = 'kill';
      this.hooks.onKill(e.x, e.y, enemy.def, e);
    } else {
      e.type = 'hit';
      this.hooks.onHit(e, enemy);
    }
    return actual;
  }
}
