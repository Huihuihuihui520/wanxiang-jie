import { LIMITS } from '../../../config/limits';
import { BRANCH_PARAMS } from '../../../data/branches';
import type { MissileParams } from '../../../data/types';
import type { AttackExtras } from '../../../systems/attackParams';
import { parallelOffsets, swordVolleyPlan } from '../../../systems/swordBranches';
import type { AttackSource, CombatContext } from '../../CombatContext';
import type { EffectHost, RunEffect } from '../RunEffect';

const states = new WeakMap<CombatContext, { casts: number; nascent: boolean }>();

export function swordVolley(host: EffectHost): RunEffect {
  return {
    id: 'branch:sword_volley',
    sync(ctx) {
      if (ctx.build.main !== 'sword' || ctx.build.branch !== 'sword_volley') states.delete(host.combat);
      else if (states.get(host.combat)?.nascent !== ctx.nascent) states.set(host.combat, { casts: 0, nascent: ctx.nascent });
    },
    destroy() { states.delete(host.combat); },
  };
}

/** 每波共享命中预算，所有剑气同方向、沿垂线并排；第三波只改变本波的来源副本。 */
export function fireSwordVolley(ctx: CombatContext, source: AttackSource, p: MissileParams, extras: AttackExtras,
  x: number, y: number, angle: number): boolean {
  const state = states.get(ctx);
  if (!state) return false;
  const b = BRANCH_PARAMS.sword_volley;
  state.casts = state.casts % b.curtainEvery + 1;
  const plan = swordVolleyPlan(p.count, state.casts, state.nascent);
  const src = plan.curtain ? { ...source, debuff: { ...source.debuff, rootMs: b.rootMs } } : source;
  const width = plan.curtain ? b.widthMul : 1;
  const volley = { limit: LIMITS.maxSwordVolleyHits, hits: new Map<number, number>() };
  for (const offset of parallelOffsets(plan.count, b.spacing)) ctx.projectiles.fire(src,
    x - Math.sin(angle) * offset, y + Math.cos(angle) * offset, {
      angle, speed: p.speed, range: p.range, damage: p.damage, pierce: p.pierce, volley,
      hitRadius: (p.hitRadius ?? 10) * width, scaleY: (p.scaleY ?? 1) * width,
      bounces: extras.bounces, bounceDamageMul: extras.bounceDamageMul, bounceRange: extras.bounceRange,
      returnDamageMul: extras.returnDamageMul,
    });
  return true;
}
