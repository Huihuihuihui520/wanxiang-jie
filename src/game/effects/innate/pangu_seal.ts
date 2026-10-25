import type { EffectHost } from '../RunEffect';
import { blast, burstsOf, innate, innateSource } from './shared';

export function panguSeal(host: EffectHost) {
  return innate(host, 'pangu_seal', () => {
    let next = host.elapsedMs + 6000;
    const source = innateSource('pangu_seal', 'body');
    return {
      update() {
        if (host.elapsedMs < next) return;
        next = host.elapsedMs + 6000;
        blast(host, host.combat.player, 220, host.hp * 0.25 + 100, source);
        burstsOf(host).show('pangu_seal', host.combat.player, 220, source.color, host.elapsedMs);
      },
      destroy() { burstsOf(host).clear('pangu_seal', host.elapsedMs); },
    };
  });
}
