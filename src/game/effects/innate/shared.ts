import type Phaser from 'phaser';
import { LIMITS } from '../../../config/limits';
import type { School } from '../../../data/types';
import { applyDebuff, rankOf } from '../../../systems/debuffs';
import { inCircle } from '../../../systems/geometry';
import { boundedBurst } from '../../../systems/treasureInnates';
import type { Vec2 } from '../../../systems/vec';
import type { AttackSource } from '../../CombatContext';
import type { Enemy } from '../../EnemyManager';
import type { EffectContext, EffectHost, RunEffect } from '../RunEffect';
import { beforeAweCounter } from '../spirits/aweHooks';

interface Running {
  sync?(ctx: EffectContext): void;
  update?(dtMs: number): void;
  destroy?(): void;
}

/** 换装即退订并丢弃计数、计时和持续对象；升级等同装备 sync 不重置进度。 */
export function innate(host: EffectHost, treasureId: string, start: (ctx: EffectContext) => Running = () => ({})): RunEffect {
  let running: Running | undefined;
  return {
    id: `innate:${treasureId}`,
    sync(ctx) {
      const equipped = [ctx.build.treasures.main, ctx.build.treasures.sub].some(slot => slot?.id === treasureId);
      if (!equipped) { running?.destroy?.(); running = undefined; }
      else { running ??= start(ctx); running.sync?.(ctx); }
    },
    update(dtMs) { running?.update?.(dtMs); bursts.get(host.combat.scene)?.update(host.elapsedMs); },
    destroy() { running?.destroy?.(); running = undefined; bursts.get(host.combat.scene)?.clear(treasureId, host.elapsedMs); },
  };
}

export function innateSource(id: string, school: School, source: AttackSource['source'] = 'trigger'): AttackSource {
  return { id: `innate:${id}`, school, source, color: school === 'poison' ? 0x9cdd65 : school === 'body' ? 0xffb300 : 0x90caf9,
    fromTrigger: source === 'trigger' || source === 'counter', hpDamagePct: 0, poisonStacks: 0, poisonSource: 0 };
}

/** 战斗中敌人池本身有限；快照防止结算死亡交换 active 下标而漏判。 */
export function blast(host: EffectHost, center: Vec2, radius: number, damage: number, source: AttackSource): void {
  beforeAweCounter(host.combat, source);
  for (const enemy of [...host.combat.enemies.active]) {
    if (host.combat.enemies.isAlive(enemy) && inCircle(center.x, center.y, radius, enemy.x, enemy.y, enemy.radius)) {
      host.combat.hitEnemy(enemy, damage, source);
    }
  }
}

interface Burst extends Vec2 { owner: string; radius: number; color: number; until: number }
class BurstPool {
  private readonly graphics: Phaser.GameObjects.Graphics;
  private entries: Burst[] = [];
  constructor(scene: Phaser.Scene) { this.graphics = scene.add.graphics().setDepth(21).setName('innate-bursts'); }
  show(owner: string, point: Vec2, radius: number, color: number, now: number): void {
    if (LIMITS.maxInnateBursts <= 0) return;
    this.entries = boundedBurst(this.entries, { ...point, owner, radius, color, until: now + 250 }, LIMITS.maxInnateBursts);
    this.update(now);
  }
  clear(owner: string, now: number): void { this.entries = this.entries.filter(e => e.owner !== owner); this.update(now); }
  update(now: number): void {
    this.entries = this.entries.filter(e => e.until > now);
    this.graphics.clear();
    for (const e of this.entries) this.graphics.lineStyle(4, e.color, (e.until - now) / 250).strokeCircle(e.x, e.y, e.radius);
  }
  destroy(): void { this.entries = []; this.graphics.destroy(); }
}
const bursts = new WeakMap<Phaser.Scene, BurstPool>();
export function burstsOf(host: EffectHost): BurstPool {
  const scene = host.combat.scene;
  let pool = bursts.get(scene);
  if (!pool) {
    pool = new BurstPool(scene);
    bursts.set(scene, pool);
    scene.events.once('shutdown', () => { pool!.destroy(); bursts.delete(scene); });
  }
  return pool;
}

/** 可撤销的减速：保留被覆盖的较弱减速，失效时恢复其剩余时长，不清掉外部较强减速。 */
export class SlowLease {
  private readonly leases = new Map<Enemy, { pct: number; oldPct: number; oldUntil: number }>();
  constructor(private readonly pct: number, private readonly holdMs = 50) {}
  apply(enemy: Enemy, now: number): void {
    const s = enemy.debuffs;
    let lease = this.leases.get(enemy);
    if (!lease) {
      lease = { pct: this.pct, oldPct: s.slowPct, oldUntil: now + s.slowMs };
      this.leases.set(enemy, lease);
    } else if (s.slowPct !== this.pct && s.slowMs > 0) {
      lease.oldPct = s.slowPct; lease.oldUntil = now + s.slowMs;
    }
    applyDebuff(s, { slowPct: this.pct, slowMs: this.holdMs }, rankOf(enemy.def));
  }
  retain(enemies: readonly Enemy[], now: number): void {
    const wanted = new Set(enemies);
    for (const [enemy, lease] of this.leases) {
      if (wanted.has(enemy)) continue;
      const s = enemy.debuffs;
      if (s.slowPct === lease.pct && s.slowMs <= this.holdMs) {
        s.slowMs = Math.max(0, lease.oldUntil - now);
        s.slowPct = s.slowMs > 0 ? lease.oldPct : 0;
      }
      this.leases.delete(enemy);
    }
  }
}
