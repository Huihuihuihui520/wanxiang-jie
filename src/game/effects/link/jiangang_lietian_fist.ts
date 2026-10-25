import { rankOf } from '../../../systems/debuffs';
import { spreadAngles } from '../../../systems/targeting';
import { addJiangangStack, calculateJiangangBonus, isJiangangTarget } from '../../../systems/linkTechniques';
import type { AttackSource } from '../../CombatContext';
import type { Enemy } from '../../EnemyManager';
import type { EffectContext, EffectHost, RunEffect } from '../RunEffect';

interface TargetMark {
  stacks: number;
  expireAtMs: number;
}

/** 剑罡裂天拳（主体副剑）：崩山拳挥出时射出3道扇形剑芒；命中精英首领叠印记，提升下一拳对其伤害 */
export function jiangangLietianFist(host: EffectHost): RunEffect {
  let currentCtx: EffectContext | undefined;
  let active = false;
  let level = 1;
  const targetMarks = new Map<Enemy, TargetMark>();

  function fireRays(x: number, y: number, angle: number, jiangang: { rayCount: number; rayRange: number; rayDamage: number }): void {
    const raySource: AttackSource = {
      id: 'jiangang_lietian_ray',
      school: 'sword',
      source: 'direct',
      fromTrigger: false,
      color: 0xffd54f,
      hpDamagePct: 0,
      poisonStacks: 0,
      poisonSource: 0,
    };
    for (const a of spreadAngles(angle, jiangang.rayCount, 0.35)) {
      host.combat.projectiles.fire(raySource, x, y, {
        angle: a,
        speed: 850,
        range: jiangang.rayRange,
        damage: jiangang.rayDamage,
        pierce: 0,
      });
    }
  }

  const removeModifier = host.combat.addDamageModifier((enemy, source, damage) => {
    if (!active || !currentCtx || source.id !== 'bengshan_fist') return damage;
    const jiangang = currentCtx.catalog.techniques.jiangang_lietian_fist?.levels[level - 1]?.jiangang;
    if (!jiangang) return damage;

    const mark = targetMarks.get(enemy);
    if (!mark || host.elapsedMs > mark.expireAtMs || mark.stacks <= 0) return damage;

    const bonus = calculateJiangangBonus(mark.stacks, jiangang.bonusPerStack, jiangang.maxStacks);
    return damage * (1 + bonus);
  });

  const offCast = host.runEvents.on('cast', ({ source, x, y, angle }) => {
    if (!active || !currentCtx || source.id !== 'bengshan_fist') return;
    const jiangang = currentCtx.catalog.techniques.jiangang_lietian_fist?.levels[level - 1]?.jiangang;
    if (!jiangang) return;
    fireRays(x, y, angle, jiangang);
  });

  const offHit = host.runEvents.on('hit', ({ enemy, source }) => {
    if (!active || !currentCtx || !host.combat.enemies.isAlive(enemy)) return;
    if (source.id !== 'bengshan_fist' && source.id !== 'jiangang_lietian_ray') return;
    if (!isJiangangTarget(rankOf(enemy.def))) return;

    const jiangang = currentCtx.catalog.techniques.jiangang_lietian_fist?.levels[level - 1]?.jiangang;
    if (!jiangang) return;

    const current = targetMarks.get(enemy);
    const prevStacks = current && host.elapsedMs <= current.expireAtMs ? current.stacks : 0;
    const nextStacks = addJiangangStack(prevStacks, jiangang.maxStacks);
    targetMarks.set(enemy, { stacks: nextStacks, expireAtMs: host.elapsedMs + jiangang.durationMs });
  });

  const offKill = host.runEvents.on('kill', ({ enemy }) => {
    if (enemy) targetMarks.delete(enemy);
  });

  return {
    id: 'link:jiangang_lietian_fist',
    sync(ctx: EffectContext) {
      currentCtx = ctx;
      const owned = ctx.build.techniques.find((t) => t.id === 'jiangang_lietian_fist');
      active = owned !== undefined;
      level = owned?.level ?? 1;
      if (!active) targetMarks.clear();
    },
    destroy() {
      removeModifier();
      offCast();
      offHit();
      offKill();
      targetMarks.clear();
    },
  };
}
