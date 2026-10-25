import { countedProc } from '../../../systems/treasureInnates';
import type { EffectHost } from '../RunEffect';
import type { Enemy } from '../../EnemyManager';
import { blast, burstsOf, innate, innateSource } from './shared';

export function wanguCauldron(host: EffectHost) {
  return innate(host, 'wangu_cauldron', () => {
    let count = 0; let ready = 0;
    let pending: { x: number; y: number } | null = null;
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
      // 死亡回调可能发生在敌人池遍历途中（持续毒伤致死）：只排队，下一次效果更新时再结算；最多排队一股
      pending = { x, y };
    });
    return {
      update() {
        if (!pending) return;
        const at = pending;
        pending = null;
        blast(host, at, 130, 70, source);
        burstsOf(host).show('wangu_cauldron', at, 130, source.color, host.elapsedMs);
      },
      destroy() { pending = null; off(); offDot(); burstsOf(host).clear('wangu_cauldron', host.elapsedMs); },
    };
  });
}
