import type { EffectHost } from '../RunEffect';
import { innate, innateSource } from './shared';

export function zidianSword(host: EffectHost) {
  return innate(host, 'zidian_sword', () => {
    const source = innateSource('zidian_sword', 'sword');
    const off = host.runEvents.on('hit', event => {
      if (!event.crit || event.source.fromTrigger || !host.combat.enemies.isAlive(event.enemy)) return;
      if (host.combat.rng() < 0.5 && host.combat.passGate(event.enemy.id, 'innate:zidian_sword', 600)) {
        host.combat.hitEnemy(event.enemy, 45, source);
      }
    });
    return { destroy: off };
  });
}
