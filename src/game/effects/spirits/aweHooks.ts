import type { AttackSource, CombatContext } from '../../CombatContext';

export const aweHooks = new WeakMap<CombatContext, (source: AttackSource, counter: boolean) => void>();
export function beforeAweArea(ctx: CombatContext, source: AttackSource): void { aweHooks.get(ctx)?.(source, false); }
export function beforeAweCounter(ctx: CombatContext, source: AttackSource): void {
  if (source.school === 'body' && source.source === 'counter') aweHooks.get(ctx)?.(source, true);
}
