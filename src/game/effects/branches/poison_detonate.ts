import { BRANCH_PARAMS } from '../../../data/branches';
import { applyDebuff, rankOf } from '../../../systems/debuffs';
import { detonatePoison, POISON_V4 } from '../../../systems/poison';
import { detonationCost, detonationTargets } from '../../../systems/poisonBranches';
import type { EffectContext, EffectHost, RunEffect } from '../RunEffect';
import { blast, burstsOf, innateSource } from '../innate/shared';

export function poisonDetonate(host: EffectHost): RunEffect {
  const b = BRANCH_PARAMS.poison_detonate;
  const source = { ...innateSource('poison_detonate', 'poison'), id: 'poison_detonate', color: 0xaa00ff };
  let context: EffectContext | undefined, nextAt = 0;
  return {
    id: 'branch:poison_detonate',
    sync(ctx) {
      const active = ctx.build.main === 'poison' && ctx.build.branch === 'poison_detonate';
      if (!active && context) burstsOf(host).clear('poison_detonate', host.elapsedMs);
      if (active && !context) nextAt = host.elapsedMs + b.intervalMs;
      context = active ? ctx : undefined;
    },
    update() {
      if (!context) return;
      burstsOf(host).update(host.elapsedMs);
      if (host.elapsedMs < nextAt) return;
      nextAt = host.elapsedMs + b.intervalMs;
      const { x, y } = host.combat.player;
      const targets = detonationTargets(host.combat.enemies.active.map(enemy => ({ enemy, generation: enemy.generation,
        id: enemy.id, stacks: enemy.poison.stacks, ms: enemy.poison.ms, radius: enemy.radius,
        dist: Math.hypot(enemy.x - x, enemy.y - y) })), context.nascent);
      for (const target of targets) {
        const enemy = target.enemy;
        if (!host.combat.enemies.isAlive(enemy) || enemy.generation !== target.generation) continue;
        const rank = rankOf(enemy.def), cost = detonationCost(enemy.poison.stacks, rank, context.nascent);
        const perStack = context.nascent ? b.nascentDamagePerStack : b.damagePerStack;
        const damage = detonatePoison(enemy.poison, cost, perStack / POISON_V4.dpsPerStack, POISON_V4);
        if (context.nascent && rank !== 'normal') applyDebuff(enemy.debuffs, { slowPct: b.slowPct, slowMs: b.slowMs }, rank);
        blast(host, enemy, b.radius, damage, source);
        burstsOf(host).show('poison_detonate', enemy, b.radius, source.color, host.elapsedMs);
      }
    },
    destroy() { if (context) burstsOf(host).clear('poison_detonate', host.elapsedMs); context = undefined; },
  };
}
