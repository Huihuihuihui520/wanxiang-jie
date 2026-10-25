import { LIMITS } from '../../../config/limits';
import { BRANCH_PARAMS } from '../../../data/branches';
import { POISON_SOURCE_INDEX } from '../../../data/techniques';
import { rankOf } from '../../../systems/debuffs';
import { inCircle } from '../../../systems/geometry';
import { nextPlagueDepth } from '../../../systems/poisonAux';
import { applyPoison, POISON_V4 } from '../../../systems/poison';
import { enqueuePoisonCorpse, stepFullCorpse, type FullCorpseState } from '../../../systems/poisonCorpse';
import { consumeBudget } from '../../../systems/rateLimit';
import type { Enemy } from '../../EnemyManager';
import type { EffectHost, RunEffect } from '../RunEffect';
import { burstsOf, innateSource } from '../innate/shared';

interface Corpse { x: number; y: number; stacks: number; depth: number }

export function poisonCorpse(host: EffectHost): RunEffect & { readonly queued: number } {
  const b = BRANCH_PARAMS.poison_corpse;
  let active = false, nascent = false, queue: Corpse[] = [];
  const full = new Map<Enemy, FullCorpseState>();
  const source = { ...innateSource('poison_corpse', 'poison'), id: 'poison_corpse', color: 0xaa00ff };
  const off = host.runEvents.on('kill', ({ enemy }) => {
    if (enemy) full.delete(enemy);
    if (!active || !enemy || enemy.deathPoison.stacks <= 0 || enemy.deathPoison.ms <= 0) return;
    const depth = nextPlagueDepth(enemy.deathTriggered, enemy.plagueDepth, LIMITS.maxChainDepth);
    if (depth !== null) queue = enqueuePoisonCorpse(queue, { x: enemy.x, y: enemy.y, stacks: enemy.deathPoison.stacks, depth });
  });
  return {
    id: 'branch:poison_corpse',
    get queued() { return queue.length; },
    sync(ctx) {
      active = ctx.build.main === 'poison' && ctx.build.branch === 'poison_corpse'; nascent = ctx.nascent;
      if (!active) { full.clear(); queue = []; }
    },
    update() {
      if (!active) return;
      if (nascent) for (const enemy of host.combat.enemies.active) {
        const next = stepFullCorpse(full.get(enemy), enemy.generation,
          enemy.poison.stacks === POISON_V4.maxStacks && enemy.poison.ms > 0, rankOf(enemy.def), host.elapsedMs);
        full.set(enemy, next.state);
        if (next.burst) queue = enqueuePoisonCorpse(queue, { x: enemy.x, y: enemy.y, stacks: POISON_V4.maxStacks, depth: 1 });
      }
      for (const [enemy, state] of full) if (!host.combat.enemies.isAlive(enemy) || enemy.generation !== state.generation) full.delete(enemy);
      while (queue.length) {
        // 与 CorpsePlague 使用同一预算对象及 nextPlagueDepth，不创建第二份尸爆次数计数。
        if (!consumeBudget(host.combat.poisonBudgets.corpse, host.elapsedMs, LIMITS.maxCorpseBurstsPerSec)) { queue = []; break; }
        const corpse = queue.shift()!;
        for (const enemy of [...host.combat.enemies.active]) {
          if (!host.combat.enemies.isAlive(enemy) || !inCircle(corpse.x, corpse.y, b.radius, enemy.x, enemy.y, enemy.radius)) continue;
          if (consumeBudget(host.combat.poisonBudgets.spread, host.elapsedMs, LIMITS.maxContagionPerSec))
            applyPoison(enemy.poison, b.spreadStacks, POISON_SOURCE_INDEX.fushi_plague, POISON_V4, host.stats.poisonDurationBonusMs, corpse.depth);
          host.combat.hitEnemy(enemy, corpse.stacks * b.damagePerStack, { ...source, plagueDepth: corpse.depth });
        }
        burstsOf(host).show('poison_corpse', corpse, b.radius, source.color, host.elapsedMs);
      }
      burstsOf(host).update(host.elapsedMs);
    },
    destroy() { off(); full.clear(); queue = []; if (active) burstsOf(host).clear('poison_corpse', host.elapsedMs); active = false; },
  };
}
