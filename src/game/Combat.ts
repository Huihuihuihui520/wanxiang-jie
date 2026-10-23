import type Phaser from 'phaser';
import type { ArtifactDef } from '../data/artifacts/types';
import type { EnemyDef } from '../data/enemies';
import { STATUS_PARAMS } from '../data/statuses';
import { resolveHit } from '../systems/damage';
import { actualHitDamage } from '../systems/evolvedRules';
import type { PlayerStats } from '../systems/playerStats';
import type { Rng } from '../systems/rng';
import { applyStatus } from '../systems/status';
import type { Vec2 } from '../systems/vec';
import type { CombatContext } from './CombatContext';
import type { Enemy, EnemyManager } from './EnemyManager';
import type { ProjectileManager } from './ProjectileManager';

// CombatContext 的实现：统一的伤害结算入口
export class Combat implements CombatContext {
  constructor(
    readonly scene: Phaser.Scene & { healPlayer(amount: number): void },
    readonly enemies: EnemyManager,
    readonly projectiles: ProjectileManager,
    readonly rng: Rng,
    private readonly getPlayer: () => Readonly<Vec2>,
    private readonly getStats: () => Readonly<PlayerStats>,
    private readonly onKill: (x: number, y: number, def: EnemyDef) => void,
  ) {}

  get player(): Readonly<Vec2> {
    return this.getPlayer();
  }

  get stats(): Readonly<PlayerStats> {
    return this.getStats();
  }

  healPlayer(amount: number): void {
    this.scene.healPlayer(amount);
  }

  hitEnemy(enemy: Enemy, base: number, source: ArtifactDef): number {
    if (!this.enemies.isAlive(enemy)) return 0;
    const stats = this.stats;
    const result = resolveHit(
      { base, tags: source.tags, damageMul: stats.damageMul, critChance: stats.critChance, critMultiplier: stats.critMultiplier },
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
    const x = enemy.x;
    const y = enemy.y;
    const actual = actualHitDamage(enemy.hp, result.damage);
    if (this.enemies.damage(enemy, result.damage)) this.onKill(x, y, enemy.def);
    return actual;
  }
}
