import { rankOf } from '../../../systems/debuffs';
import { scopedVulnerability } from '../../../systems/treasureInnates';
import type { EffectHost } from '../RunEffect';
import type { Enemy } from '../../EnemyManager';
import { innate } from './shared';

export function baihongSword(host: EffectHost) {
  return innate(host, 'baihong_sword', () => {
    const until = new Map<Enemy, number>();
    const offDamage = host.combat.addDamageModifier((enemy, source, damage) =>
      !source.fromTrigger && source.source === 'direct' && host.elapsedMs < (until.get(enemy) ?? 0)
        ? scopedVulnerability(damage, enemy.debuffs.vulnMs > 0 ? enemy.debuffs.vulnPct : 0, 0.12) : damage);
    const offHit = host.runEvents.on('hit', ({ enemy, source, killed }) => {
      if (!killed && !source.fromTrigger && source.school === 'sword' && rankOf(enemy.def) !== 'normal') until.set(enemy, host.elapsedMs + 3000);
    });
    const offKill = host.runEvents.on('kill', ({ enemy }) => { if (enemy) until.delete(enemy); });
    return { destroy() { offDamage(); offHit(); offKill(); until.clear(); } };
  });
}
