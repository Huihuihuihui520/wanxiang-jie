import { BRANCH_PARAMS } from '../../../data/branches';
import { bloodsurgeHeal, bloodsurgeMode, type BloodsurgeMode } from '../../../systems/bodyBloodsurge';
import { attackBase } from '../../../systems/damage';
import type { AttackSource } from '../../CombatContext';
import type { EffectHost, RunEffect } from '../RunEffect';
import { innateSource } from '../innate/shared';
import { onBodyStrike } from './bodyStrike';

export function bodyBloodsurge(host: EffectHost): RunEffect {
  const b = BRANCH_PARAMS.body_bloodsurge;
  let active = false, nascent = false;
  const punches = new WeakMap<AttackSource, { mode: BloodsurgeMode; healed: number; flyingBase: number }>();
  const flying = { ...innateSource('body_bloodsurge', 'body'), id: 'body_bloodsurge:flying' };
  const offPrepare = onBodyStrike(host.combat, strike => {
    if (!active || strike.stage || strike.source.id !== 'bengshan_fist') return strike;
    const mode = bloodsurgeMode(host.hp, host.stats.maxHp);
    punches.set(strike.source, { mode, healed: 0,
      flyingBase: attackBase(strike.params.damage, 'body', strike.source.hpDamagePct, host.stats) * b.flyingDamageMul });
    if (mode === 'high') {
      host.payHp(host.hp * b.hpCostPct);
      return { ...strike, power: b.damageMul, params: { ...strike.params, range: strike.params.range * b.rangeMul } };
    }
    return mode === 'low' && nascent
      ? { ...strike, params: { ...strike.params, cooldownMs: strike.params.cooldownMs * b.lowHpCooldownMul } } : strike;
  });
  const offDamage = host.combat.addDamageModifier((_enemy, source, damage) =>
    active && punches.get(source)?.mode === 'high' ? damage * b.damageMul : damage);
  const offHit = host.runEvents.on('hit', ({ source, damage }) => {
    const punch = punches.get(source);
    if (!active || host.hp <= 0 || damage <= 0 || punch?.mode !== 'low') return;
    const amount = bloodsurgeHeal(punch.healed);
    punch.healed += amount;
    if (amount > 0) host.healPlayer(amount);
  });
  const offCast = host.runEvents.on('cast', ({ source, x, y, angle }) => {
    const punch = punches.get(source);
    if (active && nascent && punch?.mode === 'high') host.combat.projectiles.fire(flying, x, y,
      { angle, speed: b.flyingSpeed, range: b.flyingRange, damage: punch.flyingBase, pierce: 0 });
  });
  return {
    id: 'branch:body_bloodsurge',
    sync(ctx) { active = ctx.build.main === 'body' && ctx.build.branch === 'body_bloodsurge'; nascent = ctx.nascent; },
    destroy() { offPrepare(); offDamage(); offHit(); offCast(); active = false; },
  };
}
