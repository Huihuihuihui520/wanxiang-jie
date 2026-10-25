import { countedProc } from '../../../systems/treasureInnates';
import type { EffectHost } from '../RunEffect';
import type { Enemy } from '../../EnemyManager';
import { blast, burstsOf, innate, innateSource } from './shared';

export function wanguCauldron(host: EffectHost) {
  return innate(host, 'wangu_cauldron', () => {
    let count = 0; let ready = 0;
    const source = { ...innateSource('wangu_cauldron', 'poison', 'poison'), poisonStacks: 8 };
    // 最后一跳可能既清空到期毒层又击杀；在持续伤害结算时记住致命毒伤，避免漏记。
    const fatalDots = new WeakSet<Enemy>();
    const offDot = host.combat.enemies.addPoisonEffect({ modifyDamage(enemy, damage) {
      if (damage > 0 && damage >= enemy.hp) fatalDots.add(enemy);
      else fatalDots.delete(enemy);
      return damage;
    } });
    const off = host.runEvents.on('kill', ({ enemy, x, y }) => {
      if (!enemy || (enemy.poison.stacks <= 0 && !fatalDots.has(enemy))) return;
      fatalDots.delete(enemy);
      const step = countedProc(count, 15, host.elapsedMs, ready); count = step.count;
      if (!step.proc) return;
      ready = host.elapsedMs + 2000;
      blast(host, { x, y }, 130, 70, source);
      burstsOf(host).show('wangu_cauldron', { x, y }, 130, source.color, host.elapsedMs);
    });
    return { destroy() { off(); offDot(); burstsOf(host).clear('wangu_cauldron', host.elapsedMs); } };
  });
}
