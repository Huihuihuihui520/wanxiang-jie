import { missingHpBonus } from '../../../systems/treasureInnates';
import type { EffectHost } from '../RunEffect';
import { innate } from './shared';

export function qixueDrum(host: EffectHost) {
  return innate(host, 'qixue_drum', () => ({ destroy: host.combat.addDamageModifier((_enemy, source, damage) =>
    source.school === 'body' ? damage * (1 + missingHpBonus(host.hp, host.stats.maxHp)) : damage) }));
}
