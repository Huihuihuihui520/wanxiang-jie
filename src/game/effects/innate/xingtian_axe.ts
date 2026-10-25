import type { EffectContext, EffectHost } from '../RunEffect';
import { rankOf } from '../../../systems/debuffs';
import { innate } from './shared';

export function xingtianAxe(host: EffectHost) {
  return innate(host, 'xingtian_axe', () => {
    let casts = 0; let hpPct = 0;
    const offCast = host.runEvents.on('cast', ({ source }) => {
      if (source.id === 'bengshan_fist' && !source.fromTrigger) casts++;
    });
    // cast 在本拳全部命中之后派发；同一拳的所有目标共同使用 casts + 1。
    const offCrit = host.combat.addCritOverride((_enemy, source) =>
      source.id === 'bengshan_fist' && source.hpDamagePct === hpPct && !source.fromTrigger && (casts + 1) % 4 === 0);
    const offDamage = host.combat.addDamageModifier((enemy, source, damage) =>
      source.id === 'bengshan_fist' && !source.fromTrigger && rankOf(enemy.def) !== 'normal' ? damage * 1.3 : damage);
    const sync = (current: EffectContext) => {
      const level = current.build.techniques.find(t => t.id === 'bengshan_fist')?.level ?? 1;
      hpPct = current.catalog.techniques.bengshan_fist?.levels[level - 1]?.hpDamagePct ?? 0;
    };
    return { sync, destroy() { offCast(); offCrit(); offDamage(); } };
  });
}
