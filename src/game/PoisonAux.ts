import type Phaser from 'phaser';
import type { TechniqueLevel } from '../data/types';
import type { Build, BuildCatalog } from '../systems/build';
import { inCircle } from '../systems/geometry';
import { passCooldown } from '../systems/rateLimit';
import type { CombatContext } from './CombatContext';
import { CorpsePlague } from './CorpsePlague';
import type { Enemy } from './EnemyManager';

interface Host {
  readonly combat: CombatContext;
  refreshStats(): void;
  healPlayer(amount: number): void;
}

/** 毒修被动统一监听死亡事件；临时属性只通过全局属性计算入口生成。 */
export class PoisonAux {
  private guard?: TechniqueLevel['poisonGuard'];
  private readonly healGate = { readyAtMs: 0 };
  private readonly unsubscribe: () => void;
  readonly plague: CorpsePlague;
  nearbyCount = 0;

  constructor(scene: Phaser.Scene, private readonly host: Host) {
    this.plague = new CorpsePlague(scene, host.combat);
    this.unsubscribe = host.combat.events.on('kill', ({ enemy }) => { if (enemy) this.onKill(enemy); });
  }

  sync(build: Build, catalog: BuildCatalog): void {
    this.guard = undefined;
    let plague: TechniqueLevel | undefined;
    for (const owned of build.techniques) {
      const level = catalog.techniques[owned.id]?.levels[owned.level - 1];
      if (level?.poisonGuard) this.guard = level.poisonGuard;
      if (level?.plague) plague = level;
    }
    this.plague.sync(plague);
    this.updateCount();
  }

  update(): void {
    this.updateCount();
    this.plague.update();
  }

  private updateCount(): void {
    let count = 0;
    if (this.guard) {
      const ctx = this.host.combat;
      for (const enemy of ctx.enemies.active) {
        if (enemy.poison.stacks > 0 && enemy.poison.ms > 0
          && inCircle(ctx.player.x, ctx.player.y, this.guard.radius, enemy.x, enemy.y, enemy.radius)) count++;
        if (count >= this.guard.maxCount) break;
      }
    }
    if (count === this.nearbyCount) return;
    this.nearbyCount = count;
    this.host.refreshStats();
  }

  private onKill(enemy: Enemy): void {
    const p = this.guard;
    // 触发伤害不会再次触发回复；尸爆链仅由CorpsePlague自身白名单处理。
    if (p && !enemy.deathTriggered && enemy.deathPoison.stacks >= p.healThreshold
      && passCooldown(this.healGate, this.host.combat.nowMs, p.healIntervalMs)) this.host.healPlayer(p.heal);
    this.plague.onKill(enemy);
    this.updateCount();
  }

  destroy(): void { this.unsubscribe(); this.plague.destroy(); }
}
