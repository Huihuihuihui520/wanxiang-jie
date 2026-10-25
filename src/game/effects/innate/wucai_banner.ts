import type { EffectHost } from '../RunEffect';
import { innate, SlowLease } from './shared';

export function wucaiBanner(host: EffectHost) {
  return innate(host, 'wucai_banner', () => {
    const slow = new SlowLease(0.2);
    const offKill = host.runEvents.on('kill', () => slow.retain(host.combat.enemies.active, host.elapsedMs));
    return {
      update() {
        const targets = host.combat.enemies.active.filter(e => e.poison.stacks >= 10);
        slow.retain(targets, host.elapsedMs);
        for (const enemy of targets) slow.apply(enemy, host.elapsedMs);
      },
      destroy() { offKill(); slow.retain([], host.elapsedMs); },
    };
  });
}
