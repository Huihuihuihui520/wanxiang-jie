import type { EffectHost } from '../RunEffect';
import { blast, burstsOf, innate, innateSource } from './shared';

export function xuanwuArmor(host: EffectHost) {
  return innate(host, 'xuanwu_armor', () => {
    host.bodyAux.shieldRefreshBonusMs = 1000;
    let next = host.elapsedMs + 1000;
    const source = innateSource('xuanwu_armor', 'body', 'counter');
    return {
      update() {
        if (host.shield <= host.swordAux.reserved) { next = host.elapsedMs + 1000; return; }
        if (host.elapsedMs < next) return;
        next = host.elapsedMs + 1000;
        blast(host, host.combat.player, 130, 35, source);
        burstsOf(host).show('xuanwu_armor', host.combat.player, 130, source.color, host.elapsedMs);
      },
      destroy() { host.bodyAux.shieldRefreshBonusMs = 0; burstsOf(host).clear('xuanwu_armor', host.elapsedMs); },
    };
  });
}
