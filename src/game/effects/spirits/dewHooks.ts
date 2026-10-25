import type { AttackSource, CombatContext } from '../../CombatContext';
import type { Vec2 } from '../../../systems/vec';

export const dewHooks = new WeakMap<CombatContext, (source: AttackSource, at: Vec2, endAt: number) => void>();
export function poisonAreaEnds(ctx: CombatContext, source: AttackSource, at: Vec2, delayMs = 0): void {
  if (source.school === 'poison') dewHooks.get(ctx)?.(source, at, ctx.nowMs + delayMs);
}
