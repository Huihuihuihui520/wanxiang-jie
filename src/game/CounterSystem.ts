import type Phaser from 'phaser';
import { LIMITS } from '../config/limits';
import { inCircle } from '../systems/geometry';
import { passCooldown, type Cooldown } from '../systems/rateLimit';
import type { AttackSource, CombatContext } from './CombatContext';
import type { Enemy } from './EnemyManager';

const FADE_MS = 250;
const COLOR = 0xe0b070;

interface Ring {
  graphics: Phaser.GameObjects.Graphics;
  fadeMs: number;
}

// 受击反震（荆棘铁衣、体修副修）：各来源独立间隔，反震伤害不再触发任何效果（design.md 7.2 节）
export class CounterSystem {
  private readonly cooldowns = new Map<string, Cooldown>();
  private readonly rings: Ring[] = [];
  private readonly nearby: Enemy[] = [];
  private next = 0;

  constructor(scene: Phaser.Scene) {
    for (let i = 0; i < LIMITS.maxTriggerVisuals; i++) {
      this.rings.push({ graphics: scene.add.graphics().setDepth(20).setVisible(false), fadeMs: 0 });
    }
  }

  /** 主角受伤后调用 */
  onHurt(nowMs: number, ctx: CombatContext): void {
    for (const counter of ctx.stats.counters) {
      let cd = this.cooldowns.get(counter.id);
      if (!cd) {
        cd = { readyAtMs: 0 };
        this.cooldowns.set(counter.id, cd);
      }
      if (!passCooldown(cd, nowMs, counter.intervalMs)) continue;
      const source: AttackSource = {
        id: counter.id, school: 'body', source: 'counter', color: COLOR,
        hpDamagePct: 0, poisonStacks: 0, poisonSource: 0, fromTrigger: true,
      };
      const { x, y } = ctx.player;
      ctx.enemies.grid.queryRadius(x, y, counter.radius + ctx.enemies.maxRadius, this.nearby);
      for (const enemy of this.nearby) {
        if (ctx.enemies.isAlive(enemy) && inCircle(x, y, counter.radius, enemy.x, enemy.y, enemy.radius)) {
          ctx.hitEnemy(enemy, counter.damage + ctx.stats.maxHp * (counter.hpPct ?? 0), source);
        }
      }
      this.show(x, y, counter.radius);
    }
  }

  update(dtMs: number): void {
    for (const ring of this.rings) {
      if (ring.fadeMs <= 0) continue;
      ring.fadeMs -= dtMs;
      ring.graphics.setAlpha(Math.max(0, ring.fadeMs / FADE_MS)).setVisible(ring.fadeMs > 0);
    }
  }

  /** 显示对象池固定容量，超出时复用最旧的 */
  private show(x: number, y: number, radius: number): void {
    const ring = this.rings[this.next];
    this.next = (this.next + 1) % this.rings.length;
    ring.fadeMs = FADE_MS;
    ring.graphics.clear().setPosition(x, y).setAlpha(1).setVisible(true).lineStyle(3, COLOR).strokeCircle(0, 0, radius);
  }

  destroy(): void {
    for (const ring of this.rings) ring.graphics.destroy();
    this.rings.length = 0;
  }
}
