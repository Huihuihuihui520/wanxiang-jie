import { LIMITS } from '../../../config/limits';
import { BRANCH_PARAMS } from '../../../data/branches';
import { POISON_SOURCE_INDEX } from '../../../data/techniques';
import { rankOf } from '../../../systems/debuffs';
import { POISON_V4 } from '../../../systems/poison';
import { countPoisonKinds, overflowRemainder, poisonOverflow } from '../../../systems/poisonBranches';
import { consumeBudget, createBudget } from '../../../systems/rateLimit';
import type { AttackSource } from '../../CombatContext';
import type { Enemy } from '../../EnemyManager';
import type { EffectHost, RunEffect } from '../RunEffect';
import { blast, burstsOf, innateSource, SlowLease } from '../innate/shared';

interface Overflow { generation: number; remainder: number }

export function poisonConfluence(host: EffectHost): RunEffect {
  const b = BRANCH_PARAMS.poison_confluence;
  let active = false, nascent = false, poisonMask = 0;
  const amounts = new Map<Enemy, Overflow>();
  const pending = new Map<Enemy, { generation: number; source: AttackSource; amount: number; reset: boolean }>();
  const organ = new Map<Enemy, { generation: number; readyAt: number }>();
  const budget = createBudget(), slow = new SlowLease(b.bossSlowPct);
  const source = { ...innateSource('poison_confluence', 'poison'), id: 'poison_confluence:overflow',
    poisonStacks: b.spreadStacks, poisonSource: POISON_SOURCE_INDEX.wanzhang_poison_art };
  const organSource = { ...source, id: 'poison_confluence:organs', poisonStacks: 0 };
  const offDamage = host.combat.addDamageModifier((enemy, src, damage) => {
    if (active && !src.fromTrigger && src.poisonStacks > 0) pending.set(enemy,
      { generation: enemy.generation, source: src, amount: poisonOverflow(enemy.poison.stacks, src.poisonStacks, enemy.poison.ms),
        reset: enemy.poison.ms <= 0 || enemy.poison.stacks < POISON_V4.maxStacks });
    return damage;
  });
  const offHit = host.runEvents.on('hit', e => {
    const state = pending.get(e.enemy);
    if (!active || !state || state.source !== e.source || state.generation !== e.enemy.generation) return;
    pending.delete(e.enemy);
    const old = amounts.get(e.enemy);
    const total = (!state.reset && old?.generation === e.enemy.generation ? old.remainder : 0) + state.amount;
    amounts.set(e.enemy, { generation: e.enemy.generation, remainder: overflowRemainder(total) });
    const bursts = Math.floor(total / b.overflowThreshold);
    for (let i = 0; i < bursts; i++) {
      if (!consumeBudget(budget, host.elapsedMs, LIMITS.maxPoisonOverflowsPerSec)) break;
      blast(host, e.enemy, b.overflowRadius, b.overflowThreshold * b.overflowDamagePerStack, source);
      burstsOf(host).show('poison_confluence', e.enemy, b.overflowRadius, 0xaa00ff, host.elapsedMs);
    }
  });
  const offKill = host.runEvents.on('kill', ({ enemy }) => { if (enemy) { amounts.delete(enemy); organ.delete(enemy); } });
  return {
    id: 'branch:poison_confluence',
    sync(ctx) {
      active = ctx.build.main === 'poison' && ctx.build.second === 'specialist' && ctx.build.branch === 'poison_confluence'; nascent = ctx.nascent;
      poisonMask = 0;
      for (const [id, index] of Object.entries(POISON_SOURCE_INDEX)) if (ctx.catalog.techniques[id]?.school === 'poison') poisonMask |= 1 << index;
      if (!active) { amounts.clear(); pending.clear(); organ.clear(); slow.retain([], host.elapsedMs); budget.used = 0; }
    },
    update() {
      if (!active) return;
      const slowed: Enemy[] = [];
      if (nascent) for (const enemy of [...host.combat.enemies.active]) {
        if (enemy.poison.ms <= 0 || enemy.poison.stacks !== POISON_V4.maxStacks || countPoisonKinds(enemy.poison.sources, poisonMask) < 2) continue;
        if (rankOf(enemy.def) === 'boss') { slow.apply(enemy, host.elapsedMs); slowed.push(enemy); }
        const last = organ.get(enemy);
        if (last?.generation === enemy.generation && last.readyAt > host.elapsedMs) continue;
        organ.set(enemy, { generation: enemy.generation, readyAt: host.elapsedMs + b.organsIntervalMs });
        host.combat.hitEnemy(enemy, enemy.poison.stacks * b.organsDamagePerStack, organSource);
      }
      slow.retain(slowed, host.elapsedMs);
      for (const [enemy, state] of amounts) if (!host.combat.enemies.isAlive(enemy) || enemy.generation !== state.generation
        || enemy.poison.ms <= 0 || enemy.poison.stacks < POISON_V4.maxStacks) amounts.delete(enemy);
      for (const [enemy, state] of organ) if (!host.combat.enemies.isAlive(enemy) || enemy.generation !== state.generation) organ.delete(enemy);
      burstsOf(host).update(host.elapsedMs);
    },
    destroy() { offDamage(); offHit(); offKill(); amounts.clear(); pending.clear(); organ.clear(); slow.retain([], host.elapsedMs);
      if (active) burstsOf(host).clear('poison_confluence', host.elapsedMs); active = false; },
  };
}
