import { rankOf } from '../../../systems/debuffs';
import type { EffectHost } from '../RunEffect';
import { innate } from './shared';

export function youmingLamp(host: EffectHost) {
  return innate(host, 'youming_lamp', () => {
    const removeDot = host.combat.enemies.addPoisonEffect({
      modifyDamage: (enemy, damage) => rankOf(enemy.def) !== 'normal' ? damage * 1.2 : damage,
      preserve: enemy => rankOf(enemy.def) === 'boss',
    });
    const removeHit = host.combat.addDamageModifier((enemy, source, damage) =>
      source.source === 'poison' && rankOf(enemy.def) !== 'normal' ? damage * 1.2 : damage);
    return { destroy() { removeDot(); removeHit(); } };
  });
}
