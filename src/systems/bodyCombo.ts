import { BRANCH_PARAMS } from '../data/branches';

export interface ComboMark { generation: number; stacks: number; untilMs: number }

export function comboStages(nascent: boolean): readonly { delayMs: number; power: number; crit: boolean }[] {
  const b = BRANCH_PARAMS.body_combo;
  const stages: { delayMs: number; power: number; crit: boolean }[] = [{ delayMs: 0, power: b.damageMul, crit: false },
    { delayMs: b.stageDelayMs, power: b.damageMul, crit: false }];
  if (nascent) stages.push({ delayMs: b.stageDelayMs * 2, power: 1, crit: true });
  return stages;
}

export function comboStacks(mark: ComboMark | undefined, generation: number, nowMs: number): number {
  return mark && mark.generation === generation && mark.untilMs > nowMs ? mark.stacks : 0;
}

export function addComboMark(mark: ComboMark | undefined, generation: number, nowMs: number): ComboMark {
  const b = BRANCH_PARAMS.body_combo;
  return { generation, stacks: Math.min(b.maxStacks, comboStacks(mark, generation, nowMs) + 1), untilMs: nowMs + b.durationMs };
}
