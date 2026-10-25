import type { EffectHost } from '../RunEffect';
import { effectiveAttack } from '../../../systems/attackParams';
import { spiritsFor } from '../../../systems/build';
import { innate } from './shared';

/** 疾风：以出手次数计数，不以单次齐射的飞行物数量计数。 */
export function liuyunSword(host: EffectHost) {
  return innate(host, 'liuyun_sword', initial => {
    let ctx = initial;
    let count = 0;
    const off = host.runEvents.on('cast', ({ source }) => {
      if (source.school !== 'sword' || source.fromTrigger) return;
      const owned = host.build.techniques.find(t => t.id === source.id);
      const def = ctx.catalog.techniques[source.id];
      // 周天转为环绕后没有发射事件；只有目录中的飞行物功法参与计数。
      if (!owned || !def || effectiveAttack(def, owned.level, {
        branch: ctx.build.branch, nascent: ctx.nascent, spirits: spiritsFor(ctx.build, def, ctx.catalog),
      })?.params.kind !== 'projectile') return;
      if (++count % 4 === 0) host.addTimedBuff({ id: 'innate:liuyun_sword', durationMs: 2000, moveSpeedPct: 0.2 });
    });
    return { sync(current) { ctx = current; }, destroy() { off(); host.removeTimedBuff('innate:liuyun_sword'); } };
  });
}
