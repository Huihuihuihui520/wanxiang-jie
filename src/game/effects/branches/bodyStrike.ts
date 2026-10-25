import type { SweepParams } from '../../../data/types';
import type { AttackSource, CombatContext } from '../../CombatContext';

/** 行为在目标确定后、当前拳判定前调用；只操作本拳的参数副本。 */
export interface BodyStrike {
  params: SweepParams;
  source: AttackSource;
  power: number;
  x: number;
  y: number;
  angle: number;
  stage: number;
}
type Prepare = (strike: BodyStrike) => BodyStrike;
const preparations = new WeakMap<CombatContext, Set<Prepare>>();

export function onBodyStrike(ctx: CombatContext, prepare: Prepare): () => void {
  let hooks = preparations.get(ctx);
  if (!hooks) { hooks = new Set(); preparations.set(ctx, hooks); }
  hooks.add(prepare);
  return () => { hooks.delete(prepare); if (!hooks.size) preparations.delete(ctx); };
}

export function prepareBodyStrike(ctx: CombatContext, params: SweepParams, source: AttackSource,
  x: number, y: number, angle: number, stage = 0): BodyStrike {
  let strike: BodyStrike = { params: { ...params }, source: { ...source }, power: 1, x, y, angle, stage };
  for (const prepare of preparations.get(ctx) ?? []) strike = prepare(strike);
  return strike;
}
