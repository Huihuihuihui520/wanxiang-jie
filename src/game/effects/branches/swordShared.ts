import { effectiveAttack } from '../../../systems/attackParams';
import { spiritsFor } from '../../../systems/build';
import { attackBase } from '../../../systems/damage';
import type { EffectContext, EffectHost } from '../RunEffect';

/** 重用与 TechniqueSystem 相同的最终核心参数，不改写目录或共享对象。 */
export function coreSword(host: EffectHost, ctx: EffectContext) {
  const owned = ctx.build.techniques[0];
  const def = owned && ctx.catalog.techniques[owned.id];
  if (!def || def.id !== 'taibai_sword_art') return null;
  const heavy = ctx.build.techniques.find(t => t.id === 'chongjun_pozhen_sword');
  const chongjun = heavy && ctx.catalog.techniques[heavy.id]?.levels[heavy.level - 1]?.chongjun;
  const attack = effectiveAttack(def, owned.level, { branch: ctx.build.branch, nascent: ctx.nascent,
    spirits: spiritsFor(ctx.build, def, ctx.catalog), link: chongjun ? { chongjun } : undefined });
  if (!attack) return null;
  const data = def.levels[owned.level - 1];
  return { ...attack, base: attackBase(attack.params.damage, 'sword', (data.hpDamagePct ?? 0) + attack.extras.extraHpDamagePct, host.stats),
    native: data.attack };
}
