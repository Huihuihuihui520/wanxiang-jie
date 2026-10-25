import { highestPoisonTargets } from '../../../systems/treasureInnates';
import type { EffectHost } from '../RunEffect';
import { innate, innateSource } from './shared';

export function shennongWhip(host: EffectHost) {
  return innate(host, 'shennong_whip', () => {
    let next = host.elapsedMs + 6000;
    const source = { ...innateSource('shennong_whip', 'poison', 'poison'), poisonStacks: 20 };
    const offDot = host.combat.enemies.addPoisonEffect({ modifyDamage: (_enemy, damage) => damage * 1.3 });
    const offHit = host.combat.addDamageModifier((_enemy, attack, damage) =>
      attack.school === 'poison' && (attack.source === 'poison' || attack.id.includes('poison_detonate')) ? damage * 1.3 : damage);
    return {
      update() {
        if (host.elapsedMs < next) return;
        next = host.elapsedMs + 6000;
        for (const enemy of highestPoisonTargets(host.combat.enemies.active, host.combat.player, 250, 10)) {
          host.combat.hitEnemy(enemy, 0, source);
        }
      },
      destroy() { offDot(); offHit(); },
    };
  });
}
