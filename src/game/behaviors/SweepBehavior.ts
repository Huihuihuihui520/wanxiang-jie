import type Phaser from 'phaser';
import { BRANCH_PARAMS } from '../../data/branches';
import type { AttackParams, SweepParams } from '../../data/types';
import { attackBase } from '../../systems/damage';
import { aftershockSteps, reserveAftershockArea } from '../../systems/bodyBranches';
import { LIMITS } from '../../config/limits';
import { comboStages } from '../../systems/bodyCombo';
import { prepareBodyStrike, type BodyStrike } from '../effects/branches/bodyStrike';
import { applyDebuff, rankOf } from '../../systems/debuffs';
import { inCircle, inSector } from '../../systems/geometry';
import { findNearest } from '../../systems/targeting';
import type { AttackExtras } from '../../systems/attackParams';
import type { AttackSource, CombatContext } from '../CombatContext';
import type { Enemy } from '../EnemyManager';
import { zonePoolOf, type Zone, type ZonePool } from '../ZonePool';
import type { AttackBehavior } from './AttackBehavior';
import { poisonAreaEnds } from '../effects/spirits/dewHooks';
import { inStamp, stampCorners } from '../../systems/bodySpirits';
import { beforeAweArea } from '../effects/spirits/aweHooks';
import { pullArea } from './Pull';

const RETARGET_MS = 100;
const DOUBLE_SWING_RAD = Math.PI / 4;
const BOSS_KNOCKBACK_SLOW = { slowPct: 0.2, slowMs: 500 } as const;
const FADE_MS = 200;
const AFTERSHOCK = BRANCH_PARAMS.body_aftershock;
/** 裂地减速带的结算间隔与每次施加的减速时长 */
const BELT_TICK_MS = 250;
const BELT_SLOW = { slowPct: AFTERSHOCK.slowPct, slowMs: 400 } as const;

/** 一次挥击的扇形范围（余震按原扇形再判定） */
interface Strike {
  stampSize?: number;
  x: number;
  y: number;
  angles: number[];
  range: number;
  arcRad: number;
  atMs: number;
  damage: number;
}

interface Belt extends Strike {
  zone: Zone;
}
interface ComboStrike {
  params: SweepParams;
  source: AttackSource;
  angle: number;
  stage: number;
  atMs: number;
}

export class SweepBehavior implements AttackBehavior {
  private params!: SweepParams;
  private extras!: AttackExtras;
  private timerMs = 0;
  private fadeMs = 0;
  private readonly nearby: Enemy[] = [];
  private readonly contacts: Enemy[] = [];
  private readonly struck = new Set<number>();
  private readonly bumped = new Set<number>();
  /** 碰撞伤害的来源：触发伤害，不吃气血系数、不再触发其他效果 */
  private collision!: AttackSource;
  /** 待结算余震共用 maxDelayedHits；裂地带不超过 AFTERSHOCK.maxActive。 */
  private readonly shocks: Strike[] = [];
  private readonly belts: Belt[] = [];
  private readonly combos: ComboStrike[] = [];
  private readonly pool: ZonePool;
  // 每个行为仅持有一个 Graphics，释放时清空并重画。
  private readonly graphics: Phaser.GameObjects.Graphics;

  constructor(scene: Phaser.Scene, private readonly def: AttackSource, params: AttackParams, extras: AttackExtras) {
    this.configure(params, extras);
    this.graphics = scene.add.graphics().setDepth(20).setVisible(false);
    this.pool = zonePoolOf(scene);
  }

  configure(params: AttackParams, extras: AttackExtras): void {
    if (params.kind !== 'sweep') throw new Error(`参数类型不匹配: ${params.kind}`);
    this.params = params;
    if (!extras.bodyCombo || extras.bodyCombo.nascent !== this.extras?.bodyCombo?.nascent) this.combos.length = 0;
    this.extras = extras;
    if (!extras.aftershock) {
      this.shocks.length = 0;
      for (const belt of this.belts) this.pool.release(belt.zone);
      this.belts.length = 0;
    }
    this.collision = { ...this.def, id: `${this.def.id}:collide`, fromTrigger: true, poisonStacks: 0, debuff: undefined };
  }

  advance(ms: number): void {
    this.timerMs = Math.max(0, this.timerMs - ms);
  }

  update(dtMs: number, ctx: CombatContext): void {
    this.fadeMs = Math.max(0, this.fadeMs - dtMs);
    this.graphics.setAlpha(0.35 * this.fadeMs / FADE_MS).setVisible(this.fadeMs > 0);
    this.updateAftershocks(ctx);
    this.updateCombos(ctx);
    this.timerMs -= dtMs;
    if (this.timerMs > 0) return;
    const p = this.params;
    const { x, y } = ctx.player;
    const range = this.extras.stamp ? Math.hypot(this.extras.stamp.size, this.extras.stamp.size / 2)
      : this.extras.bodyFullforce ? Math.max(p.range, BRANCH_PARAMS.body_fullforce.range * p.range / this.extras.bodyFullforce.baseRange)
      : this.extras.bodyBloodsurge ? p.range * BRANCH_PARAMS.body_bloodsurge.rangeMul : p.range;
    const padding = ctx.enemies.active.reduce((max, enemy) => Math.max(max, enemy.radius), 0);
    ctx.enemies.grid.queryRadius(x, y, range + padding, this.nearby);
    const target = findNearest(x, y, this.nearby.filter((enemy) => ctx.enemies.isAlive(enemy)), range);
    if (!target) {
      this.timerMs = RETARGET_MS;
      return;
    }
    const base = Math.atan2(target.y - y, target.x - x);
    const strike = prepareBodyStrike(ctx, p, this.def, x, y, base);
    if (!this.extras.stamp && (target.x - x) ** 2 + (target.y - y) ** 2 > strike.params.range ** 2) {
      this.timerMs = RETARGET_MS;
      return;
    }
    beforeAweArea(ctx, strike.source);
    this.swing(strike, ctx);
    this.timerMs = strike.params.cooldownMs;
    ctx.events.emit('cast', { source: strike.source, x, y, angle: base });
    if (this.extras.bodyCombo) {
      for (const [stage, step] of comboStages(this.extras.bodyCombo.nascent).entries()) {
        if (!stage || this.combos.length >= LIMITS.maxDelayedHits) continue;
        this.combos.push({ params: { ...p }, source: { ...this.def }, angle: base, stage, atMs: ctx.nowMs + step.delayMs });
      }
      this.combos.sort((a, b) => a.atMs - b.atMs);
    }
    if (this.extras.aftershock) {
      const full = attackBase(p.damage, this.def.school, this.def.hpDamagePct, ctx.stats) * (this.extras.stamp?.damageMul ?? 1);
      const angles = this.extras.doubleSwing ? [base - DOUBLE_SWING_RAD / 2, base + DOUBLE_SWING_RAD / 2] : [base];
      for (const step of aftershockSteps(!!this.extras.aftershockNascent)) {
        if (this.shocks.length >= LIMITS.maxDelayedHits) break;
        this.shocks.push({ x, y, angles, range: range * step.rangeMul, arcRad: p.arcRad, stampSize: this.extras.stamp ? this.extras.stamp.size * step.rangeMul : undefined,
          atMs: ctx.nowMs + step.delayMs, damage: full * step.damageMul });
      }
      this.shocks.sort((a, b) => a.atMs - b.atMs);
    }
  }

  private updateCombos(ctx: CombatContext): void {
    while (this.combos.length && this.combos[0].atMs <= ctx.nowMs) {
      const next = this.combos.shift()!;
      this.swing(prepareBodyStrike(ctx, next.params, next.source, ctx.player.x, ctx.player.y, next.angle, next.stage), ctx);
    }
  }

  private swing(strike: BodyStrike, ctx: CombatContext): void {
    const { params: p, source, x, y, angle: base, power } = strike;
    const stamp = this.extras.stamp;
    const range = stamp ? Math.hypot(stamp.size, stamp.size / 2) : p.range;
    ctx.enemies.grid.queryRadius(x, y, range + ctx.enemies.maxRadius, this.nearby);
    // 分光：左右各挥一次（夹角 45°）；同一敌人每次出手只吃一刀
    const angles = this.extras.doubleSwing ? [base - DOUBLE_SWING_RAD / 2, base + DOUBLE_SWING_RAD / 2] : [base];
    this.struck.clear();
    this.bumped.clear();
    for (const angle of angles) {
      for (const enemy of this.nearby) {
        if (this.struck.has(enemy.id) || !ctx.enemies.isAlive(enemy)) continue;
        if (!(stamp ? inStamp(x, y, angle, stamp.size, enemy.x, enemy.y, enemy.radius)
          : inSector(x, y, angle, p.arcRad, range, enemy.x, enemy.y, enemy.radius))) continue;
        this.struck.add(enemy.id);
        const dx = enemy.x - x || Math.cos(angle);
        const dy = enemy.y - y || Math.sin(angle);
        ctx.hitEnemy(enemy, p.damage, source);
        if (stamp && ctx.enemies.isAlive(enemy) && ctx.passGate(enemy.id, `${source.id}:stamp`, stamp.intervalMs))
          applyDebuff(enemy.debuffs, { rootMs: stamp.rootMs }, rankOf(enemy.def));
        if (this.extras.pull && ctx.enemies.isAlive(enemy)) { pullArea(ctx, source, enemy, this.extras.pull); continue; }
        if (!ctx.enemies.isAlive(enemy) || p.knockback <= 0) continue;
        if (rankOf(enemy.def) === 'boss') {
          // 首领不吃击退，改为短暂减速
          applyDebuff(enemy.debuffs, BOSS_KNOCKBACK_SLOW, 'boss');
        } else if (ctx.knockback(enemy, source, dx, dy, p.knockback) > 0 && p.collide) {
          // 碰撞伤害按拳罡的完整伤害（含气血系数）折算
          const full = attackBase(p.damage, source.school, source.hpDamagePct, ctx.stats);
          this.collide(enemy, full * power * p.collide.damageMul, p.collide.radius, ctx);
        }
      }
    }
    this.graphics.clear().setPosition(x, y).setAlpha(0.35).setVisible(true);
    for (const angle of angles) {
      if (stamp) { this.graphics.fillStyle(this.def.color).fillPoints(stampCorners(angle, stamp.size), true); continue; }
      this.graphics.fillStyle(this.def.color).beginPath().moveTo(0, 0);
      this.graphics.arc(0, 0, range, angle - p.arcRad / 2, angle + p.arcRad / 2);
      this.graphics.closePath().fillPath();
    }
    this.fadeMs = FADE_MS;
    poisonAreaEnds(ctx, source, { x, y }, FADE_MS);
  }

  /** 余震：到时在原扇形内再结算一次（不击退），并留下裂地减速带 */
  private updateAftershocks(ctx: CombatContext): void {
    const now = ctx.nowMs;
    while (this.shocks.length > 0 && this.shocks[0].atMs <= now) {
      const shock = this.shocks.shift()!;
      // 余震按拳罡完整伤害（含气血系数）的比例结算
      const source = { ...this.def, id: `${this.def.id}:aftershock`, fromTrigger: true,
        hpDamagePct: 0, poisonStacks: 0, debuff: undefined };
      this.forEachInside(shock, ctx, (enemy) => ctx.hitEnemy(enemy, shock.damage, source));
      const retired = reserveAftershockArea(this.belts);
      if (retired) this.pool.release(retired.zone);
      const zone = this.pool.acquire();
      if (!zone) continue;
      Object.assign(zone, { x: shock.x, y: shock.y, radius: shock.range, expiresAt: now + AFTERSHOCK.slowZoneMs, nextTickAt: now, school: 'body' });
      const g = zone.graphics.clear().setPosition(shock.x, shock.y).setVisible(true).setScale(1);
      for (const angle of shock.angles) {
        if (shock.stampSize) { g.fillStyle(0x8d6e63, 0.3).fillPoints(stampCorners(angle, shock.stampSize), true); continue; }
        g.fillStyle(0x8d6e63, 0.3).beginPath().moveTo(0, 0);
        g.arc(0, 0, shock.range, angle - shock.arcRad / 2, angle + shock.arcRad / 2).closePath().fillPath();
      }
      this.belts.push({ ...shock, zone });
    }
    for (let i = this.belts.length - 1; i >= 0; i--) {
      const belt = this.belts[i];
      if (now >= belt.zone.expiresAt) {
        this.pool.release(belt.zone);
        this.belts.splice(i, 1);
      } else if (now >= belt.zone.nextTickAt) {
        belt.zone.nextTickAt = now + BELT_TICK_MS;
        this.forEachInside(belt, ctx, (enemy) => applyDebuff(enemy.debuffs, BELT_SLOW, rankOf(enemy.def)));
      }
    }
  }

  private forEachInside(strike: Strike, ctx: CombatContext, fn: (enemy: Enemy) => void): void {
    ctx.enemies.grid.queryRadius(strike.x, strike.y, strike.range + ctx.enemies.maxRadius, this.contacts);
    for (const enemy of this.contacts) {
      if (!ctx.enemies.isAlive(enemy)) continue;
      const inside = strike.angles.some((a) => strike.stampSize ? inStamp(strike.x, strike.y, a, strike.stampSize, enemy.x, enemy.y, enemy.radius)
        : inSector(strike.x, strike.y, a, strike.arcRad, strike.range, enemy.x, enemy.y, enemy.radius));
      if (inside) fn(enemy);
    }
  }

  /** 余震与减速带数量（e2e 读取） */
  get aftershockCounts(): { pending: number; belts: number } {
    return { pending: this.shocks.length, belts: this.belts.length };
  }

  /** 被击退的敌人撞到附近的敌人：对后者造成碰撞伤害（触发），每个敌人每次出手最多吃一次，不连锁 */
  private collide(mover: Enemy, damage: number, radius: number, ctx: CombatContext): void {
    ctx.enemies.grid.queryRadius(mover.x, mover.y, radius + mover.radius + ctx.enemies.maxRadius, this.contacts);
    for (const other of this.contacts) {
      if (other === mover || this.bumped.has(other.id) || !ctx.enemies.isAlive(other)) continue;
      if (!inCircle(mover.x, mover.y, radius + mover.radius, other.x, other.y, other.radius)) continue;
      this.bumped.add(other.id);
      ctx.hitEnemy(other, damage, this.collision);
    }
  }

  destroy(): void {
    for (const belt of this.belts) this.pool.release(belt.zone);
    this.belts.length = 0;
    this.shocks.length = 0;
    this.combos.length = 0;
    this.graphics.destroy();
    this.nearby.length = 0;
  }
}
