import type Phaser from 'phaser';
import type { EnemyDef } from '../data/enemies';
import { PLAYER_BASE } from '../data/player';
import { contactMultiplier } from '../systems/debuffs';
import type { PlayerStatsV4 } from '../systems/stats';
import type { Enemy, EnemyManager } from './EnemyManager';

// 身体接触：敌人碰到主角造成伤害（共用受击无敌时间）；体修的接触伤害反过来伤敌
export class ContactSystem {
  private invulnerableUntil = 0;
  private readonly nearby: Enemy[] = [];

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly enemies: EnemyManager,
  ) {}

  /** 返回主角本帧受到的伤害（已扣减伤），0 表示未受伤 */
  update(
    dt: number,
    player: Phaser.GameObjects.Image,
    stats: Readonly<PlayerStatsV4>,
    onKill: (x: number, y: number, def: EnemyDef) => void,
  ): number {
    const queryRange = PLAYER_BASE.radius + this.enemies.maxRadius;
    this.enemies.grid.queryRadius(player.x, player.y, queryRange, this.nearby);
    let contactDamage = 0;
    for (const e of this.nearby) {
      if (!this.enemies.isAlive(e)) continue;
      const range = PLAYER_BASE.radius + e.radius;
      const dx = e.x - player.x;
      const dy = e.y - player.y;
      if (dx * dx + dy * dy > range * range) continue;
      // 多只敌人同时接触时，以最高接触伤害结算一次，继续共用受击无敌时间。
      // 减益与毒修路线（染毒敌人）降低该敌人的接触伤害
      const cut = e.poison.stacks > 0 ? stats.poisonedContactCutPct : 0;
      contactDamage = Math.max(contactDamage, e.def.contactDamage * e.contactMul * contactMultiplier(e.debuffs, cut));
      if (stats.contactDps > 0) {
        const x = e.x;
        const y = e.y;
        if (this.enemies.damage(e, stats.contactDps * (1 + stats.schoolAmp.body) * dt, false)) onKill(x, y, e.def);
      }
    }
    const now = this.scene.time.now;
    if (contactDamage === 0 || now < this.invulnerableUntil) return 0;
    this.invulnerableUntil = now + PLAYER_BASE.invulnerableMs;
    player.setTint(0xff6666);
    this.scene.time.delayedCall(PLAYER_BASE.invulnerableMs, () => player.clearTint());
    const reduced = contactDamage * (1 - stats.damageReduction);
    return stats.contactDamageFlatReduction > 0 ? Math.max(1, reduced - stats.contactDamageFlatReduction) : reduced;
  }
}
