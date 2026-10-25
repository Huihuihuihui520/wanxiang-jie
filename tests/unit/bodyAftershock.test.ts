import { describe, expect, it } from 'vitest';
import { BENGSHAN_FIST } from '../../src/data/techniques/body';
import { effectiveAttack } from '../../src/systems/attackParams';
import { aftershockSteps, reserveAftershockArea } from '../../src/systems/bodyBranches';

describe('余震元婴强化', () => {
  it('金丹保留 400ms/65%；元婴为 350ms/65% 与 700ms/85%，外圈扩大 30%', () => {
    expect(aftershockSteps(false)).toEqual([{ delayMs: 400, damageMul: 0.65, rangeMul: 1 }]);
    expect(aftershockSteps(true)).toEqual([
      { delayMs: 350, damageMul: 0.65, rangeMul: 1 },
      { delayMs: 700, damageMul: 0.85, rangeMul: 1.3 },
    ]);
    for (const nascent of [false, true]) {
      const attack = effectiveAttack(BENGSHAN_FIST, 1, { branch: 'body_aftershock', nascent, spirits: [] })!;
      expect(attack.extras).toMatchObject({ aftershock: true, aftershockNascent: nascent });
    }
  });

  it('裂地区域最多四处，替换最旧区域并归还其池对象', () => {
    const areas: number[] = [];
    const retired: number[] = [];
    for (let i = 0; i < 12; i++) {
      const old = reserveAftershockArea(areas);
      if (old !== undefined) retired.push(old);
      areas.push(i);
      expect(areas.length).toBeLessThanOrEqual(4);
    }
    expect(areas).toEqual([8, 9, 10, 11]);
    expect(retired).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
  });
});
