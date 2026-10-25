import type { EffectHost } from '../RunEffect';
import { innate, SlowLease } from './shared';

export function chitongSeal(host: EffectHost) {
  return innate(host, 'chitong_seal', () => {
    const slow = new SlowLease(0.25, 1500);
    const remove = host.combat.addKnockbackModifier((_enemy, source, distance) =>
      source.school === 'body' && !source.fromTrigger ? distance * 1.3 : distance);
    const off = host.runEvents.on('knockback', ({ enemy, source }) => {
      if (source.school === 'body' && !source.fromTrigger) slow.apply(enemy, host.elapsedMs);
    });
    const offKill = host.runEvents.on('kill', () => slow.retain(host.combat.enemies.active, host.elapsedMs));
    return { destroy() { off(); offKill(); remove(); slow.retain([], host.elapsedMs); } };
  });
}
