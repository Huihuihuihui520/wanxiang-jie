import { applyPoison, POISON_V4 } from '../../../systems/poison';
import type { Enemy } from '../../EnemyManager';
import type { EffectHost } from '../RunEffect';
import { innate, innateSource } from './shared';

export function chixieHook(host: EffectHost) {
  return innate(host, 'chixie_hook', () => {
    const empty = new WeakMap<Enemy, boolean>();
    const source = innateSource('chixie_hook', 'poison', 'direct');
    const remove = host.combat.addDamageModifier((enemy, attack, damage) => {
      if (!attack.fromTrigger && attack.id !== source.id) empty.set(enemy, enemy.poison.stacks === 0);
      return damage;
    });
    const off = host.runEvents.on('hit', event => {
      if (event.source.fromTrigger || event.source.id === source.id) return;
      const first = empty.get(event.enemy); empty.delete(event.enemy);
      if (!first || event.enemy.poison.stacks <= 0 || !host.combat.enemies.isAlive(event.enemy)) return;
      applyPoison(event.enemy.poison, 3, event.source.poisonSource, POISON_V4, host.stats.poisonDurationBonusMs);
      host.combat.hitEnemy(event.enemy, 15, source);
    });
    return { destroy() { remove(); off(); } };
  });
}
