import { BRANCH_PARAMS } from '../../../data/branches';
import { addComboMark, comboStacks, comboStages, type ComboMark } from '../../../systems/bodyCombo';
import { rankOf } from '../../../systems/debuffs';
import { passCooldown } from '../../../systems/rateLimit';
import type { AttackSource } from '../../CombatContext';
import type { Enemy } from '../../EnemyManager';
import type { EffectHost, RunEffect } from '../RunEffect';
import { innateSource } from '../innate/shared';
import { onBodyStrike } from './bodyStrike';

export function bodyCombo(host: EffectHost): RunEffect {
  const b = BRANCH_PARAMS.body_combo;
  let active = false, nascent = false;
  const marks = new Map<Enemy, ComboMark>();
  const sources = new WeakMap<AttackSource, { power: number; crit: boolean }>();
  const quake = { readyAtMs: 0 };
  const quakeSource = { ...innateSource('body_combo', 'body'), id: 'body_combo:quake' };
  const offPrepare = onBodyStrike(host.combat, strike => {
    if (!active || strike.source.id !== 'bengshan_fist') return strike;
    const stage = comboStages(nascent)[strike.stage];
    if (!stage) return strike;
    if (strike.stage > 0) strike.source.id = `bengshan_fist:combo:${strike.stage + 1}`;
    sources.set(strike.source, stage);
    return { ...strike, power: stage.power };
  });
  const offDamage = host.combat.addDamageModifier((enemy, source, damage) => {
    if (!active || source.school !== 'body') return damage;
    const stacks = comboStacks(marks.get(enemy), enemy.generation, host.elapsedMs);
    return damage * (sources.get(source)?.power ?? 1) * (1 + stacks * b.vulnerabilityPerStack);
  });
  const offCrit = host.combat.addCritOverride((_enemy, source) => active && !!sources.get(source)?.crit);
  const offHit = host.runEvents.on('hit', ({ enemy, source, damage, killed }) => {
    if (!active || !sources.has(source) || damage <= 0 || killed || !host.combat.enemies.isAlive(enemy)) return;
    const mark = addComboMark(marks.get(enemy), enemy.generation, host.elapsedMs);
    marks.set(enemy, mark);
    if (nascent && mark.stacks === b.maxStacks && rankOf(enemy.def) !== 'normal'
      && passCooldown(quake, host.elapsedMs, b.quakeIntervalMs)) host.combat.hitEnemy(enemy, b.quakeDamage, quakeSource);
  });
  const offKill = host.runEvents.on('kill', ({ enemy }) => { if (enemy) marks.delete(enemy); });
  return {
    id: 'branch:body_combo',
    sync(ctx) {
      active = ctx.build.main === 'body' && ctx.build.branch === 'body_combo'; nascent = ctx.nascent;
      if (!active) { marks.clear(); quake.readyAtMs = 0; }
    },
    update() {
      for (const [enemy, mark] of marks) {
        if (!host.combat.enemies.isAlive(enemy) || !comboStacks(mark, enemy.generation, host.elapsedMs)) marks.delete(enemy);
      }
    },
    destroy() { offPrepare(); offDamage(); offCrit(); offHit(); offKill(); marks.clear(); },
  };
}
