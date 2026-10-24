import type Phaser from 'phaser';
import { LIMITS } from '../config/limits';
import type { ArtifactDef } from '../data/artifacts/types';
import { STATUS_PARAMS } from '../data/statuses';
import type { TechniqueDef, TriggerEffect } from '../data/techniques/types';
import { inCircle } from '../systems/geometry';
import type { Loadout } from '../systems/loadout';
import { applyStatus } from '../systems/status';
import { activeTriggers, perLevel, shouldFire, type ActiveTrigger, type CombatEvent, type SpiritTrigger } from '../systems/triggers';
import type { CombatContext } from './CombatContext';
import type { Enemy } from './EnemyManager';

const FADE_MS = 200;

interface Visual {
  g: Phaser.GameObjects.Graphics;
  fadeMs: number;
}

// 条件型功法的执行端：接收 Combat 发出的事件，判定并执行触发效果
export class TriggerSystem {
  private triggers: ActiveTrigger[] = [];
  private readonly cooldownUntil = new Map<string, number>();
  /** 每个触发器对应的伤害来源（带 triggerSource 标记，防止连锁） */
  private readonly sources = new Map<string, ArtifactDef>();
  private readonly visuals: Visual[] = [];
  private nextVisual = 0;
  private nowMs = 0;
  private readonly nearby: Enemy[] = [];
  private readonly fired: ActiveTrigger[] = [];

  constructor(
    scene: Phaser.Scene,
    private readonly getContext: () => CombatContext,
  ) {
    for (let i = 0; i < LIMITS.maxTriggerVisuals; i++) {
      this.visuals.push({ g: scene.add.graphics().setDepth(22).setVisible(false), fadeMs: 0 });
    }
  }

  /** 配装变化后调用 */
  sync(loadout: Loadout, techniques: Readonly<Record<string, TechniqueDef>>, spiritTriggers: readonly SpiritTrigger[] = []): void {
    this.triggers = activeTriggers(loadout, techniques, spiritTriggers);
  }

  update(dtMs: number): void {
    this.nowMs += dtMs;
    for (const v of this.visuals) {
      if (v.fadeMs <= 0) continue;
      v.fadeMs = Math.max(0, v.fadeMs - dtMs);
      v.g.setAlpha(v.fadeMs / FADE_MS).setVisible(v.fadeMs > 0);
    }
  }

  /** target 为命中且仍存活的敌人；击杀事件传 null */
  handle(e: CombatEvent, target: Enemy | null): void {
    if (e.fromTrigger || this.triggers.length === 0) return;
    const ctx = this.getContext();
    // 先用完整的事件判定全部触发器，再执行效果：效果里的 hitEnemy 会改写 Combat 复用的事件对象
    const fired = this.fired;
    fired.length = 0;
    for (const t of this.triggers) {
      if (!shouldFire(t, e, this.nowMs, this.cooldownUntil.get(t.key) ?? 0, ctx.rng)) continue;
      if (t.def.cooldownMs) this.cooldownUntil.set(t.key, this.nowMs + t.def.cooldownMs);
      fired.push(t);
    }
    if (fired.length === 0) return;
    const x = e.x;
    const y = e.y;
    // 嵌套调用（来自触发效果的伤害）会在上面的 fromTrigger 判断处直接返回，不会改动 fired
    for (const t of fired) this.execute(t, t.def.effect, x, y, target, ctx);
    fired.length = 0;
  }

  destroy(): void {
    for (const v of this.visuals) v.g.destroy();
    this.visuals.length = 0;
  }

  private execute(t: ActiveTrigger, effect: TriggerEffect, x: number, y: number, target: Enemy | null, ctx: CombatContext): void {
    switch (effect.kind) {
      case 'burst': {
        const source = this.sourceFor(t, effect.tags, effect.color);
        const phase = ctx.rng() * Math.PI * 2;
        const damage = perLevel(effect.damagePerLevel, t.level);
        for (let i = 0; i < effect.count; i++) {
          const angle = phase + (i * Math.PI * 2) / effect.count;
          ctx.projectiles.fire(source, x, y, { angle, speed: effect.speed, range: effect.range, damage, pierce: 0 });
        }
        break;
      }
      case 'applyStatus':
        if (target && ctx.enemies.isAlive(target)) {
          applyStatus(target.status, { status: effect.status, chance: 1, value: effect.value }, STATUS_PARAMS);
        }
        break;
      case 'shockwave': {
        const source = this.sourceFor(t, effect.tags, effect.color);
        const damage = perLevel(effect.damagePerLevel, t.level);
        ctx.enemies.grid.queryRadius(x, y, effect.radius + ctx.enemies.maxRadius, this.nearby);
        for (const enemy of this.nearby) {
          if (ctx.enemies.isAlive(enemy) && inCircle(x, y, effect.radius, enemy.x, enemy.y, enemy.radius)) {
            ctx.hitEnemy(enemy, damage, source);
          }
        }
        this.showRing(x, y, effect.radius, source.color);
        break;
      }
      case 'heal':
        ctx.healPlayer(perLevel(effect.amountPerLevel, t.level));
        break;
    }
  }

  private sourceFor(t: ActiveTrigger, tags: ArtifactDef['tags'], color = 0xffffff): ArtifactDef {
    let source = this.sources.get(t.key);
    if (!source) {
      source = {
        id: `trigger:${t.key}`,
        name: t.technique.name,
        school: t.technique.school,
        desc: '',
        tags,
        color,
        levels: [],
        triggerSource: true,
      };
      this.sources.set(t.key, source);
    }
    return source;
  }

  private showRing(x: number, y: number, radius: number, color: number): void {
    const v = this.visuals[this.nextVisual];
    this.nextVisual = (this.nextVisual + 1) % this.visuals.length;
    v.g.clear().lineStyle(3, color).strokeCircle(x, y, radius).setAlpha(1).setVisible(true);
    v.fadeMs = FADE_MS;
  }
}
