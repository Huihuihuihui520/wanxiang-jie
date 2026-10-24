import type { EffectContext, EffectHost, RunEffect } from '../RunEffect';

/** 青锋铁剑·锋锐：剑修功法对满血敌人的第一次伤害 +20%（docs/techniques-v4.md 1.5 节）。也是本命神通的参考写法 */
export const FENG_RUI = { treasureId: 'qingfeng_sword', bonus: 0.2 } as const;

export function fengRui(host: EffectHost): RunEffect {
  let active = false;
  const remove = host.combat.addDamageModifier((enemy, source, damage) =>
    active && source.school === 'sword' && enemy.hp >= enemy.maxHp ? damage * (1 + FENG_RUI.bonus) : damage);
  return {
    id: 'innate:feng_rui',
    sync(ctx: EffectContext) {
      const { main, sub } = ctx.build.treasures;
      active = main.id === FENG_RUI.treasureId || sub?.id === FENG_RUI.treasureId;
    },
    destroy: remove,
  };
}
