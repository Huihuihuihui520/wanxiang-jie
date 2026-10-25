import { BRANCH_PARAMS } from '../data/branches';

export interface AftershockStep { delayMs: number; damageMul: number; rangeMul: number }

/** 金丹一段；元婴两段。每段保留自己出拳时的倍率，升境界不改写已排队的余震。 */
export function aftershockSteps(nascent: boolean): readonly AftershockStep[] {
  const b = BRANCH_PARAMS.body_aftershock;
  return nascent
    ? [{ delayMs: b.nascentDelayMs, damageMul: b.damageMul, rangeMul: 1 },
      { delayMs: b.outerDelayMs, damageMul: b.outerDamageMul, rangeMul: b.outerRangeMul }]
    : [{ delayMs: b.delayMs, damageMul: b.damageMul, rangeMul: 1 }];
}

/** 裂地带满容量时替换最旧区域；被替换的对象由调用者归还共用区域池。 */
export function reserveAftershockArea<T>(areas: T[]): T | undefined {
  return areas.length >= BRANCH_PARAMS.body_aftershock.maxActive ? areas.shift() : undefined;
}

