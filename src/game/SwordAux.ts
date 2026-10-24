import type Phaser from 'phaser';
import type { TechniqueLevel } from '../data/types';
import type { Build, BuildCatalog } from '../systems/build';
import { passCooldown } from '../systems/rateLimit';
import { absorbDamage } from '../systems/recovery';
import { countSwordKill, fitGuard, isSwordKill, stepDistanceShot, type DistanceState } from '../systems/swordAux';
import { findNearest, spreadAngles } from '../systems/targeting';
import type { AttackSource, CombatContext } from './CombatContext';
import type { TechniqueSystem } from './TechniqueSystem';

interface Host {
  shield: number;
  readonly elapsedMs: number;
  readonly stats: { maxHp: number; damageReduction: number };
  readonly techniques: TechniqueSystem;
  readonly combat: CombatContext;
  gainShield(amount: number): void;
}

/** 剑修事件适配层：规则在 systems/swordAux；所有伤害仍走 Combat。 */
export class SwordAux {
  private crit?: TechniqueLevel['critAdvance'];
  private shot?: TechniqueLevel['distanceShot'];
  private guard?: TechniqueLevel['swordGuard'];
  private distance: DistanceState = { distance: 0, readyAtMs: 0 };
  private readonly critGate = { readyAtMs: 0 };
  private readonly burstGate = { readyAtMs: 0 };
  private kills = 0;
  layers = 0;
  /** 上次折算的一层剑罡值；接触时用该次实际伤害重新折算。 */
  private unit = 0;
  private readonly label: Phaser.GameObjects.Text;

  constructor(scene: Phaser.Scene, private readonly host: Host) {
    this.label = scene.add.text(0, 0, '', { fontSize: '20px', color: '#7fe9ff' }).setOrigin(0.5).setDepth(35);
  }

  get reserved(): number { return this.layers * this.unit; }

  sync(build: Build, catalog: BuildCatalog): void {
    this.crit = undefined; this.shot = undefined; this.guard = undefined;
    for (const owned of build.techniques) {
      const level = catalog.techniques[owned.id]?.levels[owned.level - 1];
      if (level?.critAdvance) this.crit = level.critAdvance;
      if (level?.distanceShot) this.shot = level.distanceShot;
      if (level?.swordGuard) this.guard = level.swordGuard;
    }
    if (!this.shot) this.distance = { distance: 0, readyAtMs: 0 };
    if (!this.guard) this.kills = 0;
    // 未接触时以开局杂兵伤害作为初始预留；真实接触必须重新折算。
    const damage = this.unit || this.host.combat.enemies.defaultDef.contactDamage * (1 - this.host.stats.damageReduction);
    this.resize(this.guard ? Math.min(this.layers, this.guard.maxLayers) : 0, damage);
  }

  onCrit(): void {
    if (this.crit && passCooldown(this.critGate, this.host.elapsedMs, this.crit.intervalMs)) {
      this.host.techniques.advanceSword(this.crit.advanceMs);
    }
  }

  /** 敌人死亡（任何来源）：被剑修功法直接命中后 1 秒内死亡才计入剑罡击杀 */
  onEnemyDied(swordHitMs: number): void {
    if (!this.guard || !isSwordKill(this.host.elapsedMs, swordHitMs)) return;
    const result = countSwordKill(this.kills, this.guard.kills);
    this.kills = result.kills;
    if (result.gained) this.resize(this.layers + 1, this.unit);
  }

  update(): void {
    const ctx = this.host.combat;
    this.label.setPosition(ctx.player.x, ctx.player.y - 38).setText(this.layers ? `剑罡 ${this.layers}` : '');
    const p = this.shot;
    if (!p) return;
    const result = stepDistanceShot(this.distance, Math.hypot(ctx.movement.x, ctx.movement.y), ctx.nowMs, p.spacing, p.intervalMs);
    this.distance = result.state;
    if (!result.fire) return;
    const target = findNearest(ctx.player.x, ctx.player.y, ctx.enemies.active, p.range);
    if (!target) return;
    const angle = Math.atan2(target.y - ctx.player.y, target.x - ctx.player.x);
    this.fire('duanshui_flow', p.damage, p.count, angle, 0.06, p.range, p.speed, p.maxActive);
  }

  /** 保留剑罡供接触使用；其他伤害只消耗普通护盾。 */
  absorb(amount: number, contact: boolean): { shield: number; damage: number; broke: boolean } {
    const { host } = this;
    if (contact && this.layers > 0) {
      this.resize(this.layers, amount);
      if (this.layers > 0) {
        this.layers -= 1;
        const absorbed = absorbDamage(host.shield, amount);
        if (this.guard && passCooldown(this.burstGate, host.elapsedMs, this.guard.intervalMs)) {
          const p = this.guard;
          this.fire('jiangang_guard', p.damage, p.count, 0, Math.PI * 2 / p.count, p.range, p.speed);
        }
        return absorbed;
      }
    }
    const absorbed = absorbDamage(Math.max(0, host.shield - this.reserved), amount);
    return { ...absorbed, shield: absorbed.shield + this.reserved };
  }

  /** 全局护盾入口为剑罡保留空间；气血上限或接触伤害变化时只保留完整层。 */
  private resize(requested: number, damage: number): void {
    const other = Math.max(0, this.host.shield - this.reserved);
    this.unit = damage;
    this.layers = fitGuard(requested, this.guard?.maxLayers ?? 0, damage, other, this.host.stats.maxHp);
    this.host.shield = other;
    this.host.gainShield(this.reserved);
  }

  private fire(id: string, damage: number, count: number, angle: number, spread: number, range: number, speed: number, maxActive?: number): void {
    const ctx = this.host.combat;
    const source: AttackSource = {
      id, school: 'sword', source: 'trigger', fromTrigger: true, color: 0xe0f7fa,
      hpDamagePct: 0, poisonStacks: 0, poisonSource: 0,
    };
    for (const a of spreadAngles(angle, count, spread)) {
      ctx.projectiles.fire(source, ctx.player.x, ctx.player.y, { angle: a, speed, range, damage, pierce: 0, maxActive });
    }
  }

  destroy(): void { this.label.destroy(); }
}
