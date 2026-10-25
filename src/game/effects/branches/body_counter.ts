import { BRANCH_PARAMS } from '../../../data/branches';
import { effectiveAttack } from '../../../systems/attackParams';
import { countPunchKnockback } from '../../../systems/bodyCounter';
import { attackBase } from '../../../systems/damage';
import { passCooldown } from '../../../systems/rateLimit';
import type { EffectContext, EffectHost, RunEffect } from '../RunEffect';
import { blast, burstsOf, innateSource } from '../innate/shared';

/** 受伤与单拳击退共享一份门闸；不把触发伤害的击退算作新的拳罡。 */
export function bodyCounter(host: EffectHost): RunEffect {
  const b = BRANCH_PARAMS.body_counter;
  const source = { ...innateSource('body_counter', 'body', 'counter'), id: 'body_counter' };
  const cd = { readyAtMs: 0 };
  const seen = new Set<string>();
  let context: EffectContext | undefined;
  function trigger(): void {
    if (!context || host.hp <= 0) return;
    const owned = context.build.techniques[0];
    const def = owned && context.catalog.techniques[owned.id];
    if (!def || def.id !== 'bengshan_fist') return;
    const data = def.levels[owned.level - 1];
    const attack = effectiveAttack(def, owned.level, { nascent: context.nascent, spirits: [] });
    if (!attack || attack.params.kind !== 'sweep' || !passCooldown(cd, host.elapsedMs, b.intervalMs)) return;
    const full = attackBase(attack.params.damage, 'body', data.hpDamagePct ?? 0, host.stats);
    blast(host, host.combat.player, attack.params.range,
      full * (context.nascent ? b.nascentDamageMul : b.damageMul), source);
    burstsOf(host).show('body_counter', host.combat.player, attack.params.range, source.color, host.elapsedMs);
    if (context.nascent) {
      host.healPlayer(b.heal);
      host.addTimedBuff({ id: 'body_counter', durationMs: b.buffMs, damageReductionPct: b.damageReductionPct });
    }
  }
  const offHurt = host.runEvents.on('hurt', ({ amount }) => { if (amount > 0) trigger(); });
  const offKnockback = host.runEvents.on('knockback', ({ enemy, source }) => {
    if (context && source.id === 'bengshan_fist' && !source.fromTrigger
      && countPunchKnockback(seen, enemy.id, enemy.generation)) trigger();
  });
  // SweepBehavior 在本拳全部击退结束后派发 cast，下一拳重新计数。
  const offCast = host.runEvents.on('cast', ({ source }) => {
    if (source.id === 'bengshan_fist' && !source.fromTrigger) seen.clear();
  });
  return {
    id: 'branch:body_counter',
    sync(ctx) {
      const enabled = ctx.build.branch === 'body_counter' && ctx.build.main === 'body';
      if (!enabled) {
        if (context) burstsOf(host).clear('body_counter', host.elapsedMs);
        context = undefined; seen.clear(); cd.readyAtMs = 0;
        host.removeTimedBuff('body_counter');
      } else context = ctx;
    },
    update() { if (context) burstsOf(host).update(host.elapsedMs); },
    destroy() {
      offHurt(); offKnockback(); offCast(); seen.clear();
      host.removeTimedBuff('body_counter');
      if (context) burstsOf(host).clear('body_counter', host.elapsedMs);
      context = undefined;
    },
  };
}
